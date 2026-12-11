import React, { useState } from 'react';
import { Compass, Eye, MapPin, X } from 'lucide-react';
import { RealViewPreset } from '../arena/arenaScene';
import exteriorImg from '../assets/images/bk_arena_exterior_kigali_1796986529794.jpg';
import basketballImg from '../assets/images/bk_arena_basketball_bowl_1796986532729.jpg';
import vipImg from '../assets/images/bk_arena_vip_suite_view_1796986531640.jpg';
import concertImg from '../assets/images/bk_arena_concert_stage_1796986532059.jpg';

interface RealViewsModalProps {
  open: boolean;
  onClose: () => void;
  onJumpTo3D: (preset: RealViewPreset) => void;
}

interface RealViewCard {
  id: RealViewPreset;
  title: string;
  location: string;
  description: string;
  imageUrl: string;
  buttonLabel: string;
}

const REAL_VIEWS: RealViewCard[] = [
  {
    id: 'exterior',
    title: 'Imigongo Double-Skin Facade & Gate A Plaza',
    location: 'Remera, Kigali · KG 17 Ave',
    description:
      'Designed by Yazgan Design Architecture, Intebe P.O pairs an inner warm-lit concourse glass curtain wall with outer perforated Imigongo geometric aluminum panels.',
    imageUrl: exteriorImg,
    buttonLabel: 'Fly to Exterior 3D View',
  },
  {
    id: 'basketball',
    title: 'Championship Basketball Bowl (10,000 Seats)',
    location: 'Lower Bowl · Section 104 · Row 7',
    description:
      'Authentic royal blue and charcoal tiered seating surrounding the regulation FIBA/BAL maple court, beneath the four-sided center-hung LED cube and steel roof truss.',
    imageUrl: basketballImg,
    buttonLabel: 'Match Sec 104 in 3D',
  },
  {
    id: 'vip',
    title: 'VIP Hospitality Balcony & Glass Rail Suites',
    location: 'Mezzanine Level · Suite V2',
    description:
      'Elevated private club level between the Lower and Upper bowls with tempered glass safety balustrades, plush armchairs, and direct sightlines to the scoreboard.',
    imageUrl: vipImg,
    buttonLabel: 'Match VIP V2 in 3D',
  },
  {
    id: 'concert',
    title: 'End-Stage Live Concert Production',
    location: 'Lower Bowl · Section 101 · Row 5',
    description:
      'West-end stage rig with panoramic LED backdrop, side IMAG screens, line-array audio hangs, and sweeping spotlights across the Golden Circle floor.',
    imageUrl: concertImg,
    buttonLabel: 'Match Concert in 3D',
  },
];

export const RealViewsModal: React.FC<RealViewsModalProps> = ({
  open,
  onClose,
  onJumpTo3D,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070e]/85 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Real views of Intebe P.O"
    >
      <div className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0a101e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-50 md:text-xl">
              Real Views of Intebe P.O
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Architectural &amp; event perspectives from Kigali · Click any view to fly the 3D camera there
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close real views gallery"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#121c33] text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Grid */}
        <div className="arena-scroll grid gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {REAL_VIEWS.map((card) => {
            const isBroken = Boolean(failedImages[card.id]);
            return (
              <article
                key={card.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#10182b]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#080d18]">
                  {isBroken ? (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#13203b] via-[#0b1324] to-[#1a2238] p-4 text-center">
                      <Compass className="h-7 w-7 text-[#f5b938]" />
                      <span className="mt-2 font-display text-sm font-semibold text-slate-200">
                        {card.title}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={card.imageUrl}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [card.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#10182b] to-transparent" />
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 pt-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#f5b938]">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span>{card.location}</span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-50">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {card.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onJumpTo3D(card.id);
                      onClose();
                    }}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5b938] px-4 py-2.5 text-xs font-semibold text-[#1b1300] transition-colors hover:bg-[#f7c659]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {card.buttonLabel}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
