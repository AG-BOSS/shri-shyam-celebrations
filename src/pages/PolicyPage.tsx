import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Phone } from 'lucide-react';

export type PolicyVariant = 'privacy' | 'terms' | 'refund' | 'delivery';

interface PolicySection {
  heading: string;
  body: string[];
}

const CONTACT_NOTE =
  'Shri Shyam Celebrations is located opposite Agarwal & Sons Grocery. You can reach us on 9800312493 or 8927688237, or enquire on WhatsApp.';

const POLICIES: Record<PolicyVariant, { title: string; intro: string; sections: PolicySection[] }> = {
  privacy: {
    title: 'Privacy Policy',
    intro:
      'This policy explains what information Shri Shyam Celebrations collects when you use this website and how we use it.',
    sections: [
      {
        heading: 'Information we collect',
        body: [
          'If you create a customer account, we store the name, phone number, email address and any delivery address you choose to save in your profile.',
          'When you send an enquiry or place an order while logged in, we save the items, quantities and any payment reference (such as a UPI UTR number) you provide, so you can see your past orders in your account.',
          'Your cart and wishlist may be saved on your device and, when you are logged in, in your account so they are available on your next visit.'
        ]
      },
      {
        heading: 'How we use your information',
        body: [
          'We use your information only to respond to your enquiries, confirm availability and prices, arrange pickup or local delivery as agreed with you on WhatsApp, and verify UPI payments manually before confirming an order.',
          'We do not sell your personal information.'
        ]
      },
      {
        heading: 'WhatsApp and payments',
        body: [
          'Enquiries are sent through WhatsApp, so the details you share there are also subject to WhatsApp\u2019s own privacy terms. UPI payments are made through your own payment app; please never share your UPI PIN, card details or passwords with us \u2014 we will never ask for them.'
        ]
      },
      {
        heading: 'Your choices',
        body: [
          'You can update your saved profile details from your account page at any time. If you would like us to correct or delete information we hold about you, please contact us using the details below and we will help.'
        ]
      },
      { heading: 'Contact us', body: [CONTACT_NOTE] }
    ]
  },
  terms: {
    title: 'Terms & Conditions',
    intro:
      'By using this website and enquiring or ordering from Shri Shyam Celebrations, you agree to the following terms.',
    sections: [
      {
        heading: 'Products, prices and availability',
        body: [
          'Product images are for illustration; colours and packaging may vary slightly from the item supplied. Items marked \u201cPrice on Request\u201d do not have a confirmed price on the website \u2014 please enquire on WhatsApp for the current price.',
          'Availability shown on the website is indicative. Stock and prices are confirmed when we reply to your enquiry, before your order is confirmed.'
        ]
      },
      {
        heading: 'Enquiries and orders',
        body: [
          'Adding items to the enquiry cart and sending them on WhatsApp is an enquiry, not a confirmed order. Your order is confirmed only after we confirm availability and price with you.',
          'Where UPI payment is taken, payment is verified manually by us before the order is confirmed. Please share the UTR / transaction reference if asked, so we can match your payment.'
        ]
      },
      {
        heading: 'Pickup and delivery',
        body: [
          'Orders are collected from the store or delivered locally, as arranged with you on WhatsApp. Please see our Delivery Policy for details.'
        ]
      },
      {
        heading: 'Accounts',
        body: [
          'If you create an account, please keep your login details safe and let us know if you believe your account has been used without your permission.'
        ]
      },
      { heading: 'Contact us', body: [CONTACT_NOTE] }
    ]
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    intro:
      'We want you to be happy with your celebration supplies. This policy explains cancellations and refunds at Shri Shyam Celebrations.',
    sections: [
      {
        heading: 'Cancelling an enquiry or order',
        body: [
          'You may cancel an enquiry at any time before your order is confirmed \u2014 just message us on WhatsApp.',
          'If you have already paid by UPI and need to cancel before pickup or delivery is arranged, please contact us as soon as possible on WhatsApp or by phone so we can help.'
        ]
      },
      {
        heading: 'Damaged or incorrect items',
        body: [
          'Please check your items at pickup or when they are delivered. If an item is damaged or we have supplied the wrong item, tell us on WhatsApp with a photo where possible, and we will arrange a replacement or a refund for that item, as agreed with you.'
        ]
      },
      {
        heading: 'How refunds are made',
        body: [
          'Approved refunds for UPI payments are returned to the payer through UPI after we verify the original payment manually. Refund timing can depend on your bank or payment app.',
          'Items that have been used, or opened packs that cannot be resold for hygiene reasons (such as disposable tableware), may not be eligible for a refund unless they were damaged or incorrect when supplied.'
        ]
      },
      { heading: 'Contact us', body: [CONTACT_NOTE] }
    ]
  },
  delivery: {
    title: 'Delivery & Pickup Policy',
    intro:
      'Shri Shyam Celebrations offers store pickup and local delivery, arranged with you directly on WhatsApp.',
    sections: [
      {
        heading: 'Store pickup',
        body: [
          'You can collect your confirmed order from our store, opposite Agarwal & Sons Grocery. Please wait for our confirmation on WhatsApp before coming to collect, so your items are ready.'
        ]
      },
      {
        heading: 'Local delivery',
        body: [
          'Local delivery may be available depending on your location and the size of your order. Delivery options, timing and any delivery charge are confirmed with you on WhatsApp before your order is confirmed \u2014 nothing is charged for delivery unless we have agreed it with you first.'
        ]
      },
      {
        heading: 'Payment and confirmation',
        body: [
          'Where payment is made by UPI, it is verified manually by us before the order is confirmed for pickup or delivery. Please keep your UTR / transaction reference handy in case we need it to match your payment.'
        ]
      },
      {
        heading: 'Checking your order',
        body: [
          'Please check your items at pickup or on delivery and let us know straight away on WhatsApp if anything is missing, damaged or incorrect.'
        ]
      },
      { heading: 'Contact us', body: [CONTACT_NOTE] }
    ]
  }
};

export const PolicyPage: React.FC<{ variant: PolicyVariant }> = ({ variant }) => {
  const policy = POLICIES[variant];
  return (
    <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
      <header className="max-w-3xl mx-auto px-4 sm:px-6 py-5">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-[#F8F3E8]/80 hover:text-[#C99A3E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to shop
        </Link>
      </header>
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pb-16">
        <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-white mb-3">
          {policy.title}
        </h1>
        <p className="text-sm text-gray-300 leading-relaxed mb-8">{policy.intro}</p>
        <div className="space-y-7">
          {policy.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="font-serif-display text-lg font-bold text-[#C99A3E] mb-2">
                {section.heading}
              </h2>
              {section.body.map((paragraph, i) => (
                <p key={i} className="text-sm text-gray-300 leading-relaxed mb-2">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <a
            href="https://wa.me/919800312493"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-sm px-5 py-3 rounded-xl transition-colors"
          >
            <MessageSquare className="w-4 h-4" /> WhatsApp us
          </a>
          <a
            href="tel:+919800312493"
            className="inline-flex items-center gap-2 bg-[#0B2545] border border-[#C99A3E]/40 text-white font-semibold text-sm px-5 py-3 rounded-xl transition-colors"
          >
            <Phone className="w-4 h-4 text-[#C99A3E]" /> 9800312493
          </a>
          <a
            href="tel:+918927688237"
            className="inline-flex items-center gap-2 bg-[#0B2545] border border-[#C99A3E]/40 text-white font-semibold text-sm px-5 py-3 rounded-xl transition-colors"
          >
            <Phone className="w-4 h-4 text-[#C99A3E]" /> 8927688237
          </a>
        </div>
        <nav className="mt-10 pt-6 border-t border-white/10 flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-400">
          <Link to="/privacy" className="hover:text-[#C99A3E]">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-[#C99A3E]">Terms &amp; Conditions</Link>
          <Link to="/refund" className="hover:text-[#C99A3E]">Refund &amp; Cancellation</Link>
          <Link to="/delivery" className="hover:text-[#C99A3E]">Delivery &amp; Pickup</Link>
        </nav>
      </main>
    </div>
  );
};

export default PolicyPage;
