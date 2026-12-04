import React from 'react';
import { IndianRupee, MessageCircle, Truck, ClipboardList } from 'lucide-react';

const ITEMS = [
  {
    icon: IndianRupee,
    title: 'UPI Payment',
    text: 'Pay easily with GPay, PhonePe and other UPI apps.'
  },
  {
    icon: MessageCircle,
    title: 'WhatsApp Support',
    text: 'Chat with us on WhatsApp for help with your order.'
  },
  {
    icon: Truck,
    title: 'Pickup & Delivery',
    text: 'Collect from the shop or get your items delivered.'
  },
  {
    icon: ClipboardList,
    title: 'Easy Enquiry',
    text: 'Add items to your cart and send your enquiry in minutes.'
  }
] as const;

/** Genuine service highlights — no invented numbers or ratings. */
export const TrustStrip: React.FC = () => (
  <section aria-label="Why shop with us" className="py-8 sm:py-10">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {ITEMS.map(({ icon: Icon, title, text }) => (
          <div
            key={title}
            className="rounded-2xl bg-[#071A36] border border-[#C99A3E]/20 px-4 py-5 sm:px-5 flex flex-col items-start gap-2.5"
          >
            <span className="w-10 h-10 rounded-full bg-[#C99A3E]/10 border border-[#C99A3E]/30 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5 text-[#C99A3E]" aria-hidden="true" />
            </span>
            <h3 className="text-sm sm:text-base font-bold text-white leading-snug">{title}</h3>
            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default TrustStrip;
