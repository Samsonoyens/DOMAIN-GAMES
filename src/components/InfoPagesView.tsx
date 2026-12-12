import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { AppView } from './HeaderNav';

interface InfoPagesViewProps {
  view: 'support' | 'about' | 'privacy' | 'terms' | 'refund';
}

export function InfoPagesView({ view }: InfoPagesViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [orderReference, setOrderReference] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, orderReference, message }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not submit inquiry.');
      } else {
        setTicketId(data.ticket?.id || 'Submitted');
        setName('');
        setEmail('');
        setSubject('');
        setOrderReference('');
        setMessage('');
      }
    } catch {
      setError('Network error submitting support request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (view === 'support') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
        <div className="max-w-2xl mx-auto space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Customer Support</h1>
            <p className="text-sm text-slate-400 mt-1">
              Need help with an order reference, license delivery, or platform compatibility? Reach
              our support team directly or call{' '}
              <a
                href="tel:08065344770"
                className="font-mono text-violet-300 hover:text-white underline tabular-nums"
              >
                08065344770
              </a>
              .
            </p>
          </div>

          {ticketId && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>
                Support ticket <strong className="font-mono">{ticketId}</strong> received. Our
                team will respond via email.
              </span>
            </div>
          )}

          <form
            onSubmit={handleSubmitSupport}
            className="bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-6 sm:p-8 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="sup-name" className="text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  id="sup-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sup-email" className="text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <input
                  id="sup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="sup-subject" className="text-xs font-medium text-slate-300">
                  Subject
                </label>
                <input
                  id="sup-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Order verification, key help, etc."
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sup-ref" className="text-xs font-medium text-slate-300">
                  Order Reference (Optional)
                </label>
                <input
                  id="sup-ref"
                  type="text"
                  value={orderReference}
                  onChange={(e) => setOrderReference(e.target.value)}
                  placeholder="GV-..."
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sup-msg" className="text-xs font-medium text-slate-300">
                Message
              </label>
              <textarea
                id="sup-msg"
                rows={5}
                required
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Submit Support Request'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const DOCS: Record<
    Exclude<InfoPagesViewProps['view'], 'support'>,
    { title: string; updated: string; sections: { heading: string; body: string }[] }
  > = {
    about: {
      title: 'About DOMAIN GAMES',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Authorized Digital Distribution',
          body: 'DOMAIN GAMES is a multi-platform digital marketplace delivering legitimate PC, PlayStation, Xbox, and Nintendo Switch titles alongside verified open-source releases.',
        },
        {
          heading: 'Local & Global Payments',
          body: 'Prices are denominated in Nigerian Naira (₦) with instant display conversion to USD, GBP, and EUR. All transactions are verified directly server-side through Paystack and Flutterwave before digital keys or downloads are issued.',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Account & Order Records',
          body: 'We collect only the information needed to fulfill digital licenses, deliver order receipts, and maintain your personal Digital Game Library (display name, email address, currency preference, and verified transaction references).',
        },
        {
          heading: 'Payment Security',
          body: 'Card numbers and bank credentials are never stored on DOMAIN GAMES servers. All card and bank payments are processed through PCI-DSS compliant Paystack and Flutterwave endpoints.',
        },
      ],
    },
    terms: {
      title: 'Terms and Conditions',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Digital License Grant',
          body: 'Purchased titles grant a personal, non-transferable license for the selected platform. Redistribution of serialized keys or unauthorized copies is strictly prohibited.',
        },
        {
          heading: 'Order Verification',
          body: 'Orders remain in pending status until confirmed by our payment provider verification callback or webhook. Inventory is reserved and fulfilled upon confirmed payment.',
        },
      ],
    },
    refund: {
      title: 'Refund Policy',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Eligibility Window',
          body: 'Unredeemed digital keys and direct-archive purchases may be requested for refund within 14 days of verified payment if the license manifest has not been downloaded or activated.',
        },
        {
          heading: 'Duplicate or Failed Charges',
          body: 'If a payment gateway experiences a settlement error or duplicate charge, contact Customer Support with your GV transaction reference for immediate reconciliation.',
        },
      ],
    },
  };

  const doc = DOCS[view];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
      <article className="max-w-3xl mx-auto bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-8 sm:p-10 space-y-6">
        <header className="pb-4 border-b border-white/[0.08]">
          <p className="text-xs text-slate-400">Updated {doc.updated}</p>
          <h1 className="font-display text-3xl font-bold text-white mt-1">{doc.title}</h1>
        </header>
        <div className="space-y-6">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-2">
              <h2 className="text-lg font-semibold text-white">{sec.heading}</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{sec.body}</p>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}

export function StoreFooter({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  return (
    <footer className="border-t border-white/[0.08] bg-[#06070d] mt-16">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <p className="font-display text-base font-bold text-white">DOMAIN GAMES</p>
          <p className="text-xs text-slate-400 mt-1">
            Authorized digital video game marketplace · Support:{' '}
            <a href="tel:08065344770" className="font-mono text-slate-300 hover:text-white tabular-nums">
              08065344770
            </a>
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
          {(
            [
              { view: 'about', label: 'About Us' },
              { view: 'support', label: 'Customer Support' },
              { view: 'privacy', label: 'Privacy Policy' },
              { view: 'terms', label: 'Terms & Conditions' },
              { view: 'refund', label: 'Refund Policy' },
            ] as const
          ).map((link) => (
            <button
              key={link.view}
              type="button"
              onClick={() => onNavigate(link.view)}
              className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {link.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
}
