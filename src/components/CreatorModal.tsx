import React, { useState } from 'react';
import { Briefcase, Check, Copy, ExternalLink, Mail, X } from 'lucide-react';

export const CREATOR_LOGO_URL = `${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_45p1fm45p1fm45p1_0c4eeca9.jpeg`;
export const CREATOR_NAME = 'NSENGIYUMVA BRUCE';
export const CREATOR_BRAND = 'Bruce Digital 360 · Creative Studio';
export const CREATOR_EMAIL = 'brucericch91@gmail.com';
export const CREATOR_LINKEDIN =
  'https://www.linkedin.com/in/nsengiyumva-bruce-abab3a386';

interface CreatorModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const CreatorModal: React.FC<CreatorModalProps> = ({
  open,
  onClose,
  onToast,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CREATOR_EMAIL);
      setCopied(true);
      onToast('Email copied to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast(CREATOR_EMAIL);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070e]/85 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="About the creator NSENGIYUMVA BRUCE"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-[#0a101e] shadow-2xl">
        {/* Header with Brand Logo */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3.5">
            <img
              src={CREATOR_LOGO_URL}
              alt="Bruce Digital 360 brand logo"
              className="h-14 w-14 shrink-0 rounded-full border border-[#f5b938]/50 bg-white object-cover shadow-md"
            />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f5b938]">
                Created &amp; Engineered By
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-50">
                {CREATOR_NAME}
              </h2>
              <p className="text-xs text-slate-400">{CREATOR_BRAND}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator contact dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#121c33] text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3.5 p-5">
          <p className="text-xs leading-relaxed text-slate-400">
            Reach out directly by email or explore other projects on LinkedIn from{' '}
            <span className="font-semibold text-slate-200">{CREATOR_NAME}</span>.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#10182b] px-3.5 py-3">
            <a
              href={`mailto:${CREATOR_EMAIL}`}
              className="flex items-center gap-2 text-xs font-medium text-slate-100 hover:text-[#f5b938]"
            >
              <Mail className="h-4 w-4 shrink-0 text-[#f5b938]" />
              <span className="font-mono-num underline decoration-[#f5b938]/60 underline-offset-4">
                {CREATOR_EMAIL}
              </span>
            </a>
            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#16223b] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-[#f5b938]/70 hover:text-white"
            >
              {copied ? (
                <Check className="h-3 w-3 text-[#26bfa6]" />
              ) : (
                <Copy className="h-3 w-3 text-[#f5b938]" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <a
            href={`mailto:${CREATOR_EMAIL}?subject=${encodeURIComponent(
              'Intebe P.O 3D Inquiry'
            )}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5b938] px-4 py-3 text-xs font-semibold text-[#1b1300] transition-colors hover:bg-[#f7c659]"
          >
            <Mail className="h-4 w-4" />
            <span>Open Email App to Message Bruce</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <a
            href={CREATOR_LINKEDIN}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#121c33] px-4 py-3 text-xs font-semibold text-slate-100 transition-colors hover:border-[#38bdf8] hover:text-white"
          >
            <Briefcase className="h-4 w-4 text-[#38bdf8]" />
            <span>View Other Projects on LinkedIn</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </a>
        </div>
      </div>
    </div>
  );
};
