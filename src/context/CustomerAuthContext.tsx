import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { fetchCustomerProfile, upsertCustomerProfile } from '../services/customerService';
import type { CustomerProfile } from '../types';
import { claimReferral } from '../services/loyaltyService';
import {
  captureReferralFromUrl,
  clearStoredReferralCode,
  getStoredReferralCode
} from '../lib/referral';

interface AuthResult {
  success: boolean;
  error?: string;
  /** True when sign-up succeeded but the customer must confirm their email first. */
  needsEmailConfirmation?: boolean;
}

interface CustomerAuthContextType {
  user: User | null;
  session: Session | null;
  profile: CustomerProfile | null;
  loading: boolean;
  configured: boolean;
  /** Display name: profile name, else sign-up name, else email prefix. */
  displayName: string | null;
  signUp: (input: {
    name: string;
    phone: string;
    email: string;
    password: string;
    marketingConsent?: boolean;
  }) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  updateProfile: (fields: {
    name?: string | null;
    phone?: string | null;
    address?: string | null;
    marketing_consent?: boolean;
  }) => Promise<AuthResult>;
  refreshProfile: () => Promise<void>;
}

const CustomerAuthContext = createContext<CustomerAuthContextType | undefined>(undefined);

const NOT_CONFIGURED_MSG =
  'Customer accounts are not set up yet. Please enquire on WhatsApp and we will help you.';

export const CustomerAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);

  const claimAttemptedRef = useRef<string | null>(null);

  const loadProfile = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      return;
    }
    // Fail soft: profile row may not exist yet if the migration has not run.
    let loaded = await fetchCustomerProfile(currentUser.id);
    // Referral: a ?ref=CODE visit (stored) or the code saved in sign-up
    // metadata is claimed once the customer is signed in. The server
    // refuses if they were already referred or already have orders.
    const metadataRef =
      typeof currentUser.user_metadata?.referral_code === 'string'
        ? currentUser.user_metadata.referral_code
        : null;
    const pendingRef = getStoredReferralCode() || metadataRef;
    if (pendingRef && !loaded?.referred_by) {
      const attemptKey = `${currentUser.id}:${pendingRef.toUpperCase()}`;
      if (claimAttemptedRef.current !== attemptKey) {
        claimAttemptedRef.current = attemptKey;
        const status = await claimReferral(pendingRef);
        if (status !== 'error') {
          clearStoredReferralCode();
          if (status === 'claimed') {
            loaded = (await fetchCustomerProfile(currentUser.id)) ?? loaded;
          }
        }
      }
    }
    setProfile(loaded);
  }, []);

  useEffect(() => {
    captureReferralFromUrl();
    if (!configured) {
      setLoading(false);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then(async ({ data: { session: current } }) => {
      if (!mounted) return;
      setSession(current);
      setUser(current?.user ?? null);
      await loadProfile(current?.user ?? null);
      if (mounted) setLoading(false);
    });
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);
      setLoading(false);
      // Defer profile fetch: calling Supabase inside the auth callback can deadlock.
      const nextUser = newSession?.user ?? null;
      setTimeout(() => {
        if (mounted) void loadProfile(nextUser);
      }, 0);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured, loadProfile]);

  const signUp: CustomerAuthContextType['signUp'] = async ({ name, phone, email, password, marketingConsent }) => {
    if (!configured) return { success: false, error: NOT_CONFIGURED_MSG };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          name: name.trim(),
          phone: phone.trim(),
          marketing_consent: Boolean(marketingConsent),
          // Kept in metadata so the referral still claims after email
          // confirmation, when there is no session at sign-up time.
          ...(getStoredReferralCode()
            ? { referral_code: getStoredReferralCode() }
            : {})
        },
        emailRedirectTo: `${window.location.origin}/account`
      }
    });
    if (error) return { success: false, error: error.message };
    if (!data.session) {
      // Email confirmation is on: account created, no session yet.
      return { success: true, needsEmailConfirmation: true };
    }
    // Session active immediately; make sure the profile row has name/phone
    // even if the DB trigger has not been installed yet.
    if (data.user) {
      const { profile: saved } = await upsertCustomerProfile(data.user.id, {
        name: name.trim(),
        phone: phone.trim(),
        marketing_consent: Boolean(marketingConsent)
      });
      if (saved) setProfile(saved);
      const pendingRef = getStoredReferralCode();
      if (pendingRef && !saved?.referred_by) {
        const status = await claimReferral(pendingRef);
        if (status !== 'error') {
          clearStoredReferralCode();
          if (status === 'claimed') {
            setProfile((await fetchCustomerProfile(data.user.id)) ?? saved);
          }
        }
      }
    }
    return { success: true };
  };

  const signIn: CustomerAuthContextType['signIn'] = async (email, password) => {
    if (!configured) return { success: false, error: NOT_CONFIGURED_MSG };
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password
    });
    if (error) {
      const msg = /email not confirmed/i.test(error.message)
        ? 'Please confirm your email first — check your inbox for the confirmation link.'
        : error.message;
      return { success: false, error: msg };
    }
    return { success: true };
  };

  const signOut = async () => {
    try {
      if (configured) await supabase.auth.signOut();
    } finally {
      setUser(null);
      setSession(null);
      setProfile(null);
    }
  };

  const resetPassword: CustomerAuthContextType['resetPassword'] = async (email) => {
    if (!configured) return { success: false, error: NOT_CONFIGURED_MSG };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  };

  const signInWithGoogle: CustomerAuthContextType['signInWithGoogle'] = async () => {
    if (!configured) return { success: false, error: NOT_CONFIGURED_MSG };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/account` }
    });
    if (error) {
      const msg = /provider|not enabled|disabled|unsupported/i.test(error.message)
        ? 'Google login is not available yet. Please log in with your email and password instead.'
        : error.message;
      return { success: false, error: msg };
    }
    return { success: true };
  };

  const updateProfile: CustomerAuthContextType['updateProfile'] = async (fields) => {
    if (!user) return { success: false, error: 'Please log in first.' };
    const { profile: saved, error } = await upsertCustomerProfile(user.id, fields);
    if (error || !saved) return { success: false, error: error ?? 'Could not save profile.' };
    setProfile(saved);
    return { success: true };
  };

  const refreshProfile = useCallback(async () => {
    await loadProfile(user);
  }, [loadProfile, user]);

  const metadataName =
    typeof user?.user_metadata?.name === 'string' ? user.user_metadata.name : null;
  const displayName =
    profile?.name || metadataName || (user?.email ? user.email.split('@')[0] : null);

  return (
    <CustomerAuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        configured,
        displayName,
        signUp,
        signIn,
        signOut,
        resetPassword,
        signInWithGoogle,
        updateProfile,
        refreshProfile
      }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
};

export const useCustomerAuth = (): CustomerAuthContextType => {
  const context = useContext(CustomerAuthContext);
  if (!context) {
    throw new Error('useCustomerAuth must be used within a CustomerAuthProvider');
  }
  return context;
};
