import React from 'react';
import {
  BookOpen,
  Compass,
  DoorOpen,
  Eye,
  Sparkles,
  Ticket,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CREATOR_BRAND,
  CREATOR_LOGO_URL,
  CREATOR_NAME,
} from './CreatorModal';

interface AboutProjectModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCreator: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Ticket,
    title: 'BK Arena Ticket-Selling Project',
    description:
      'Created to make buying tickets for BK Arena events transparent and visual—helping fans choose the right section, row, and price tier with confidence.',
  },
  {
    icon: Eye,
    title: 'True 3D Sightlines & Walk-In',
    description:
      'Sit inside any seat in the 3D bowl, zoom in 1.8x toward the basketball court or concert stage, and preview a cinematic walk-in from your gate.',
  },
  {
    icon: DoorOpen,
    title: 'Full Venue Blueprint & 4 Gates',
    description:
      'Includes Gates A–D, VIP Suites (V1–V8), CIP & Sponsor Lounges, 13 concourse food and drink bars, the player/artist tunnel, and the media zone.',
  },
  {
    icon: Compass,
    title: 'Smart Booking & Digital Passes',
    description:
      'Features Best Seat Finder, 1–4 seat group cart, Mobile Money & Card checkout simulation, and instant QR passes saved in My Passes.',
  },
];

export const AboutProjectModal: React.FC<AboutProjectModalProps> = ({
  open,
  onClose,
  onOpenCreator,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070e]/85 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="About Intebe P.O — BK Arena Ticket Selling Project"
    >
      <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0a101e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#f5b938]/40 bg-[#151e34] text-[#f5b938]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f5b938]">
                About This Project
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-50 md:text-xl">
                Intebe P.O · BK Arena Ticket Project
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#121c33] text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="arena-scroll space-y-5 overflow-y-auto p-5">
          {/* Origin Story */}
          <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#121d36] to-[#0b1222] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#f5b938]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>How This Project Came To Be</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-200 md:text-[13px]">
              <strong>Intebe P.O</strong> is a dedicated{' '}
              <strong>BK Arena project for selling tickets</strong> in 3D. When buying tickets
              for major basketball games, concerts, and national events in Kigali, fans often pick
              a section code without knowing how close it is, which gate to enter, or what the
              angle looks like from that row.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-400 md:text-[13px]">
              Inspired by the real 10,000-seat architectural blueprint in Remera—and named after{' '}
              <em>&ldquo;Intebe&rdquo;</em> (the Kinyarwanda word for seat)—this project brings the
              entire arena online so every buyer can inspect the venue, explore hospitality
              lounges and refreshments, preview their exact seat sightline, and book digital
              passes seamlessly.
            </p>
          </section>

          {/* Key Pillars */}
          <section>
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-400">
              Everything Included in This Ticket Platform
            </h3>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-[#f5b938]" />
                      <h4 className="font-display text-xs font-bold text-slate-100">
                        {item.title}
                      </h4>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Venue Specs Summary */}
          <section className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-[#0d1527] p-3.5 text-center sm:grid-cols-4">
            <div>
              <div className="font-mono-num text-sm font-bold text-[#f5b938]">10,000</div>
              <div className="text-[10px] text-slate-400">Arena Capacity</div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-bold text-[#26bfa6]">4 Gates</div>
              <div className="text-[10px] text-slate-400">Gates A, B, C &amp; D</div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-bold text-[#38bdf8]">8 Suites</div>
              <div className="text-[10px] text-slate-400">VIP &amp; CIP Lounges</div>
            </div>
            <div>
              <div className="font-mono-num text-sm font-bold text-slate-100">13 Bars</div>
              <div className="text-[10px] text-slate-400">Concourse Refreshments</div>
            </div>
          </section>

          {/* Creator Attribution */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#10182b] px-4 py-3">
            <div className="flex items-center gap-3">
              <img
                src={CREATOR_LOGO_URL}
                alt="Bruce Digital 360 brand logo"
                className="h-10 w-10 shrink-0 rounded-full border border-[#f5b938]/50 bg-white object-cover"
              />
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#f5b938]">
                  Project Creator
                </div>
                <div className="font-display text-xs font-bold text-slate-100">
                  {CREATOR_NAME}
                </div>
                <div className="text-[11px] text-slate-400">{CREATOR_BRAND}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreator();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#16223b] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#f5b938]/70 hover:text-white"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#f5b938]" />
                Contact Creator
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#f5b938] px-3.5 py-1.5 text-xs font-semibold text-[#1b1300] transition-colors hover:bg-[#f7c659]"
              >
                Explore Tickets
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
