import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, MapPin, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import {
  createAddress,
  deleteAddress,
  fetchAddresses,
  setDefaultAddress,
  updateAddress
} from '../services/addressService';
import type { SavedAddress } from '../services/addressService';

const inputClass =
  'w-full bg-[#071A36] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-[#F8F3E8]/80 mb-1.5';
const cardClass = 'bg-[#0B2545]/60 border border-[#C99A3E]/25 rounded-3xl p-5 sm:p-6 shadow-xl';

interface AddressForm {
  label: string;
  name: string;
  phone: string;
  address: string;
  isDefault: boolean;
}

const emptyForm: AddressForm = { label: '', name: '', phone: '', address: '', isDefault: false };

/**
 * Saved delivery addresses section for the Account page. Self-contained:
 * loads the user's addresses, and handles add / edit / delete / set-default
 * through addressService. Fails soft with a migration note until the
 * customer_addresses table exists.
 */
export const SavedAddresses: React.FC<{ userId: string }> = ({ userId }) => {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  // Which user's addresses are loaded; loading is derived so switching
  // accounts never flashes the previous user's addresses.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loading = loadedFor !== userId;
  const [tableMissing, setTableMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await fetchAddresses(userId);
    setAddresses(result.addresses);
    setTableMissing(result.tableMissing === true);
    setLoadError(result.tableMissing ? null : (result.error ?? null));
    setLoadedFor(userId);
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    fetchAddresses(userId).then((result) => {
      if (cancelled) return;
      setAddresses(result.addresses);
      setTableMissing(result.tableMissing === true);
      setLoadError(result.tableMissing ? null : (result.error ?? null));
      setLoadedFor(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const openAddForm = () => {
    setEditingId(null);
    // First saved address becomes the default automatically.
    setForm({ ...emptyForm, isDefault: addresses.length === 0 });
    setFeedback(null);
    setFormOpen(true);
  };

  const openEditForm = (saved: SavedAddress) => {
    setEditingId(saved.id);
    setForm({
      label: saved.label,
      name: saved.name,
      phone: saved.phone,
      address: saved.address,
      isDefault: saved.is_default
    });
    setFeedback(null);
    setConfirmDeleteId(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const input = {
      label: form.label,
      name: form.name,
      phone: form.phone,
      address: form.address,
      is_default: form.isDefault
    };
    const result = editingId
      ? await updateAddress(editingId, input)
      : await createAddress(userId, input);
    setSaving(false);
    if (result.success) {
      setFeedback({ ok: true, text: editingId ? 'Address updated.' : 'Address saved.' });
      closeForm();
    } else {
      setFeedback({ ok: false, text: result.error ?? 'Could not save this address.' });
      if (result.tableMissing) setTableMissing(true);
    }
    // Reload either way so the list shows the true default state, including
    // after a partial failure where the old default was cleared.
    await load();
  };

  const handleSetDefault = async (saved: SavedAddress) => {
    setBusyId(saved.id);
    setFeedback(null);
    const result = await setDefaultAddress(userId, saved.id);
    setBusyId(null);
    setFeedback(
      result.success
        ? { ok: true, text: `${saved.label || 'This address'} is now your default address.` }
        : { ok: false, text: result.error ?? 'Could not set the default address.' }
    );
    if (result.tableMissing) setTableMissing(true);
    await load();
  };

  const handleDelete = async (saved: SavedAddress) => {
    setBusyId(saved.id);
    setFeedback(null);
    const result = await deleteAddress(saved.id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (result.success) {
      setFeedback({ ok: true, text: 'Address deleted.' });
      if (editingId === saved.id) closeForm();
    } else {
      setFeedback({ ok: false, text: result.error ?? 'Could not delete this address.' });
      if (result.tableMissing) setTableMissing(true);
    }
    await load();
  };

  return (
    <section className={cardClass}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="flex items-center gap-2 font-serif-display text-lg font-bold text-white">
          <MapPin className="w-5 h-5 text-[#C99A3E]" /> Saved addresses
        </h2>
        {!loading && !tableMissing && !formOpen && (
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] px-4 py-2 rounded-full transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add address
          </button>
        )}
      </div>

      {feedback && (
        <div
          aria-live="polite"
          className={`mb-4 p-3 rounded-xl text-xs border ${
            feedback.ok
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/60 border-red-500/40 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-400 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading addresses...
        </p>
      ) : tableMissing ? (
        <p className="text-sm text-gray-400 leading-relaxed">
          Saved addresses are not switched on yet — run 20261204030000 migration in Supabase to
          enable them.
        </p>
      ) : (
        <>
          {loadError && addresses.length === 0 && (
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              Could not load your saved addresses: {loadError}
            </p>
          )}

          {addresses.length === 0 && !formOpen ? (
            <p className="text-sm text-gray-400 leading-relaxed">
              No saved addresses yet. Add one and it will be filled in for you at checkout.
            </p>
          ) : (
            <ul className="space-y-3">
              {addresses.map((saved) => (
                <li
                  key={saved.id}
                  className="bg-[#071A36] border border-white/10 rounded-2xl p-4"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="text-sm font-bold text-white">{saved.label || 'Address'}</span>
                    {saved.is_default && (
                      <span className="text-[11px] font-bold uppercase tracking-wide bg-[#C99A3E]/15 text-[#C99A3E] border border-[#C99A3E]/30 px-2.5 py-1 rounded-full">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-200">{saved.name}</p>
                  <p className="text-xs text-gray-400">{saved.phone}</p>
                  <p className="text-sm text-gray-300 whitespace-pre-line mt-1">{saved.address}</p>

                  {confirmDeleteId === saved.id ? (
                    <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-white/5">
                      <span className="text-xs text-gray-300 mr-1">
                        Delete this address?
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(saved)}
                        disabled={busyId === saved.id}
                        className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#C2185B] hover:bg-[#a8154f] disabled:opacity-50 text-white px-3 py-2 rounded-full transition-colors"
                      >
                        {busyId === saved.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Yes, delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={busyId === saved.id}
                        className="text-xs font-semibold text-gray-200 hover:text-white bg-[#0B2545] border border-white/10 hover:border-[#C99A3E]/50 disabled:opacity-50 px-3 py-2 rounded-full transition-colors"
                      >
                        Keep it
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-white/5">
                      {!saved.is_default && (
                        <button
                          type="button"
                          onClick={() => handleSetDefault(saved)}
                          disabled={busyId !== null}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C99A3E] hover:text-[#E5BA55] bg-[#0B2545] border border-[#C99A3E]/30 hover:border-[#C99A3E]/60 disabled:opacity-50 px-3 py-2 rounded-full transition-colors"
                        >
                          {busyId === saved.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Star className="w-3.5 h-3.5" />
                          )}
                          Set as default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditForm(saved)}
                        disabled={busyId !== null}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-200 hover:text-white bg-[#0B2545] border border-white/10 hover:border-[#C99A3E]/50 disabled:opacity-50 px-3 py-2 rounded-full transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(saved.id)}
                        disabled={busyId !== null}
                        aria-label={`Delete ${saved.label || 'address'}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-[#C2185B] bg-[#0B2545] border border-white/10 hover:border-[#C2185B]/50 disabled:opacity-50 px-3 py-2 rounded-full transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {formOpen && (
            <form
              onSubmit={handleSave}
              className="grid sm:grid-cols-2 gap-4 mt-4 bg-[#071A36] border border-white/10 rounded-2xl p-4"
            >
              <div className="sm:col-span-2 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  {editingId ? 'Edit address' : 'Add a new address'}
                </h3>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close address form"
                  className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label htmlFor="saved-address-label" className={labelClass}>
                  Label
                </label>
                <input
                  id="saved-address-label"
                  type="text"
                  placeholder="Home, Shop, Office..."
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="saved-address-name" className={labelClass}>
                  Name
                </label>
                <input
                  id="saved-address-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="saved-address-phone" className={labelClass}>
                  Phone / WhatsApp
                </label>
                <input
                  id="saved-address-phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="saved-address-address" className={labelClass}>
                  Address
                </label>
                <textarea
                  id="saved-address-address"
                  autoComplete="street-address"
                  rows={3}
                  required
                  placeholder="House / street / area for delivery"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className={inputClass}
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2.5 text-sm text-gray-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                  className="w-4 h-4 accent-[#C99A3E]"
                />
                Use as my default address
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98] text-sm"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingId ? 'Save changes' : 'Save address'}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="text-sm font-semibold text-gray-200 hover:text-white bg-[#0B2545] border border-white/10 hover:border-[#C99A3E]/50 disabled:opacity-50 px-5 py-3 rounded-xl transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
};

export default SavedAddresses;
