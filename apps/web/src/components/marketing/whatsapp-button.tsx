import { MessageCircle } from 'lucide-react';

const NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '';

/** Floating WhatsApp support button (hidden if no number configured). */
export function WhatsAppButton() {
  if (!NUMBER) return null;
  const href = `https://wa.me/${NUMBER.replace(/\D/g, '')}?text=${encodeURIComponent(
    'Hi Mobile Planet, I need help.',
  )}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-ds-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <MessageCircle className="h-7 w-7" aria-hidden />
    </a>
  );
}
