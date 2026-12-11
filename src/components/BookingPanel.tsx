import React, { useEffect, useRef } from 'react';
import {
  Car,
  ChevronDown,
  ChevronLeft,
  Coffee,
  Compass,
  DoorOpen,
  Eye,
  Footprints,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  Wine,
  X,
} from 'lucide-react';
import {
  ARENA_ZONES,
  BK_ARENA_FACTS,
  EVENTS,
  EventKey,
  GATES,
  SavedTicket,
  SectionData,
  SeatData,
  TIERS,
  TierKey,
  computeSightline,
  formatRwf,
  mulberry32,
} from '../arena/blueprint';
import { BeeBlueprintMap } from './BeeBlueprintMap';
import {
  CREATOR_BRAND,
  CREATOR_LOGO_URL,
  CREATOR_NAME,
} from './CreatorModal';

export type BookingStep = 'pick' | 'seats' | 'seat' | 'pay' | 'done' | 'tickets' | 'guide';

interface BookingPanelProps {
  eventKey: EventKey;
  secList: SectionData[];
  secs: Record<string, SectionData>;
  seats: SeatData[];
  step: BookingStep;
  tierFilter: TierKey | 'all';
  selectedSecId: string | null;
  selectedSeat: SeatData | null;
  cartSeats: SeatData[];
  areaOn: boolean;
  collapsed: boolean;
  payMethod: 'momo' | 'airtel' | 'card';
  holderName: string;
  phoneNumber: string;
  paying: boolean;
  latestBatch: SavedTicket[];
  savedTickets: SavedTicket[];
  onToggleCollapse: () => void;
  onChangeStep: (step: BookingStep) => void;
  onTierFilter: (tier: TierKey | 'all') => void;
  onSelectSection: (secId: string) => void;
  onSelectSeat: (seat: SeatData) => void;
  onQuickBestSeat: () => void;
  onToggleCartSeat: (seat: SeatData) => void;
  onRemoveCartSeat: (seatIndex: number) => void;
  onFocusZone: (zoneId: string) => void;
  onBackToSections: () => void;
  onBackToSeatGrid: () => void;
  onBackToSeatCard: () => void;
  onSeeSeatView: () => void;
  onStartWalkIn: () => void;
  onGoCheckout: () => void;
  onPayMethodChange: (m: 'momo' | 'airtel' | 'card') => void;
  onHolderChange: (v: string) => void;
  onPhoneChange: (v: string) => void;
  onSubmitPay: () => void;
  onRestart: () => void;
  onBackToArenaFromArea: () => void;
  onOpenArea: () => void;
  onOpenRealViews: () => void;
  onOpenCreator: () => void;
  onOpenSavedTicket: (t: SavedTicket, action: 'view' | 'walk') => void;
  cameraMode: string;
}

function drawTicketQr(canvas: HTMLCanvasElement | null, seed: string): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const n = 25;
  const m = canvas.width / n;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const rnd = mulberry32(h);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0b1222';
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (rnd() > 0.5) ctx.fillRect(a * m, b * m, m, m);
    }
  }
  [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ].forEach(([ox, oy]) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect((ox - 1) * m, (oy - 1) * m, 9 * m, 9 * m);
    ctx.fillStyle = '#0b1222';
    ctx.fillRect(ox * m, oy * m, 7 * m, 7 * m);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect((ox + 1) * m, (oy + 1) * m, 5 * m, 5 * m);
    ctx.fillStyle = '#0b1222';
    ctx.fillRect((ox + 2) * m, (oy + 2) * m, 3 * m, 3 * m);
  });
}

export const BookingPanel: React.FC<BookingPanelProps> = (props) => {
  const {
    eventKey,
    secList,
    secs,
    step,
    tierFilter,
    selectedSecId,
    selectedSeat,
    cartSeats,
    areaOn,
    collapsed,
    payMethod,
    holderName,
    phoneNumber,
    paying,
    latestBatch,
    savedTickets,
    onToggleCollapse,
    onChangeStep,
    onTierFilter,
    onSelectSection,
    onSelectSeat,
    onQuickBestSeat,
    onToggleCartSeat,
    onRemoveCartSeat,
    onFocusZone,
    onBackToSections,
    onBackToSeatGrid,
    onBackToSeatCard,
    onSeeSeatView,
    onStartWalkIn,
    onGoCheckout,
    onPayMethodChange,
    onHolderChange,
    onPhoneChange,
    onSubmitPay,
    onRestart,
    onBackToArenaFromArea,
    onOpenArea,
    onOpenRealViews,
    onOpenCreator,
    onOpenSavedTicket,
    cameraMode,
  } = props;

  const ev = EVENTS[eventKey];
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const primaryPass = latestBatch[0] ?? null;

  useEffect(() => {
    if (step === 'done' && primaryPass) {
      drawTicketQr(qrCanvasRef.current, primaryPass.ref);
    }
  }, [step, primaryPass]);

  const secStats = (sec: SectionData) => {
    const avail = sec.seats.filter((s) => !s.sold && !s.blocked);
    return {
      count: avail.length,
      minPrice: avail.length ? Math.min(...avail.map((s) => s.price)) : 0,
    };
  };

  const checkoutSeats =
    cartSeats.length > 0 ? cartSeats : selectedSeat ? [selectedSeat] : [];
  const checkoutTotal = checkoutSeats.reduce((sum, s) => sum + s.price, 0);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        className="fixed bottom-20 right-4 z-20 hidden items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0b1222]/95 px-4 py-2.5 text-sm font-medium text-slate-100 shadow-xl transition-colors hover:border-[#f5b938]/70 hover:text-[#f5b938] whitespace-nowrap md:flex"
      >
        <Ticket className="h-4 w-4 text-[#f5b938]" />
        <span>
          {cartSeats.length > 0
            ? `Order (${cartSeats.length}) · ${formatRwf(
                cartSeats.reduce((sum, s) => sum + s.price, 0)
              )}`
            : selectedSeat
            ? `Sec ${selectedSeat.secId} · Row ${selectedSeat.r + 1} · Seat ${selectedSeat.n + 1}`
            : 'Open Ticket Panel'}
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Intebe P.O ticket selection and venue guide"
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[54dvh] flex-col rounded-t-2xl border-t border-slate-800 bg-[#0a101e]/95 px-3.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl md:inset-x-auto md:top-16 md:right-4 md:bottom-20 md:max-h-none md:w-[392px] md:rounded-2xl md:border md:px-4 md:pt-3 md:pb-3"
    >
      {/* Mobile Sheet Grab Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label="Minimize panel to view 3D arena"
        className="mx-auto mb-1.5 flex w-24 justify-center py-1 md:hidden"
      >
        <span className="h-1 w-10 rounded-full bg-slate-700" />
      </button>

      {/* Header */}
      <div className="flex items-start justify-between gap-2.5 border-b border-slate-800/80 pb-2.5">
        <div className="min-w-0">
          <h1 className="font-display truncate text-sm font-bold tracking-tight text-slate-50 md:text-base">
            {areaOn ? 'Remera Sports Precinct' : ev.title}
          </h1>
          <p className="mt-0.5 truncate text-[11px] text-slate-400 md:text-xs">
            {areaOn
              ? BK_ARENA_FACTS.address
              : `${ev.subtitle} · ${ev.venueLine}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Hide ticket panel"
          className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#121c33] px-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white md:w-8 md:px-0"
        >
          <span className="text-[11px] text-[#f5b938] md:hidden">View 3D</span>
          <ChevronDown className="h-4 w-4 md:hidden" />
          <X className="hidden h-4 w-4 md:block" />
        </button>
      </div>

      {/* Primary Panel Mode Tabs */}
      {!areaOn && (
        <div
          className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-[#080d18] p-1"
          role="tablist"
          aria-label="Panel sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={step !== 'guide' && step !== 'tickets'}
            onClick={() =>
              onChangeStep(selectedSeat ? 'seat' : selectedSecId ? 'seats' : 'pick')
            }
            className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              step !== 'guide' && step !== 'tickets'
                ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Buy Tickets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 'guide'}
            onClick={() => onChangeStep('guide')}
            className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              step === 'guide'
                ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Inside &amp; Access
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 'tickets'}
            onClick={() => onChangeStep('tickets')}
            className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              step === 'tickets'
                ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Passes ({savedTickets.length})
          </button>
        </div>
      )}

      {/* Mobile Camera Switcher */}
      <div
        className="mt-2 grid grid-cols-5 gap-1 rounded-xl border border-slate-800 bg-[#080d18] p-1 md:hidden"
        role="group"
        aria-label="Mobile camera views"
      >
        <button
          type="button"
          onClick={onBackToArenaFromArea}
          className={`rounded-lg py-1.5 text-[11px] font-medium whitespace-nowrap ${
            cameraMode === 'orbit' && !areaOn
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300'
          }`}
        >
          Arena
        </button>
        <button
          type="button"
          disabled={!selectedSeat}
          onClick={onSeeSeatView}
          className={`rounded-lg py-1.5 text-[11px] font-medium whitespace-nowrap disabled:opacity-40 ${
            cameraMode === 'seat'
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300'
          }`}
        >
          My View
        </button>
        <button
          type="button"
          disabled={!selectedSeat}
          onClick={onStartWalkIn}
          className={`rounded-lg py-1.5 text-[11px] font-medium whitespace-nowrap disabled:opacity-40 ${
            cameraMode === 'walk'
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300'
          }`}
        >
          Walk In
        </button>
        <button
          type="button"
          onClick={onOpenArea}
          className={`rounded-lg py-1.5 text-[11px] font-medium whitespace-nowrap ${
            areaOn
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300'
          }`}
        >
          Precinct
        </button>
        <button
          type="button"
          onClick={onOpenRealViews}
          className="rounded-lg py-1.5 text-[11px] font-medium text-[#f5b938] whitespace-nowrap"
        >
          Photos
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="arena-scroll mt-3 min-h-0 flex-1 overflow-y-auto pr-1 pb-2">
        {areaOn ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#f5b938]">
                Intebe P.O Blueprint Specs
              </h2>
              <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
                <dt className="text-slate-400">Architect</dt>
                <dd className="text-right font-medium text-slate-100">
                  {BK_ARENA_FACTS.architect}
                </dd>
                <dt className="text-slate-400">Footprint</dt>
                <dd className="text-right font-mono-num text-slate-100">
                  {BK_ARENA_FACTS.landArea} ({BK_ARENA_FACTS.builtArea} built)
                </dd>
                <dt className="text-slate-400">Capacity</dt>
                <dd className="text-right font-mono-num text-slate-100">
                  {BK_ARENA_FACTS.capacity}
                </dd>
                <dt className="text-slate-400">Next Door</dt>
                <dd className="text-right font-medium text-slate-100">
                  Amahoro Stadium (45,000)
                </dd>
                <dt className="text-slate-400">Indoor Annex</dt>
                <dd className="text-right font-medium text-slate-100">
                  Petit Stade (2,500)
                </dd>
                <dt className="text-slate-400">Parking</dt>
                <dd className="text-right font-mono-num text-slate-100">
                  600+ vehicles
                </dd>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Car className="h-3.5 w-3.5 text-[#f5b938]" />
                How to Get Here
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs">
                {BK_ARENA_FACTS.directions.map((d) => (
                  <li key={d.title} className="rounded-lg bg-[#0a1120] p-2.5">
                    <div className="font-semibold text-slate-100">{d.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      {d.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={onBackToArenaFromArea}
              className="w-full rounded-xl bg-[#f5b938] px-4 py-2.5 text-sm font-semibold text-[#1b1300] transition-colors hover:bg-[#f7c659]"
            >
              Return Inside Intebe P.O
            </button>
          </div>
        ) : step === 'guide' ? (
          <div className="space-y-3.5">
            {/* 1. 4 Segregated Entrances */}
            <section className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#f5b938]">
                <DoorOpen className="h-3.5 w-3.5" />
                4 Segregated Entrances &amp; Gates
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Intebe P.O separates public concourses, VIP/CIP hospitality, and athletes/artists/media.
              </p>
              <div className="mt-2.5 space-y-2">
                {GATES.map((g) => {
                  const closed = ev.closedGates.includes(g.id);
                  return (
                    <div
                      key={g.id}
                      className="rounded-xl border border-slate-800/80 bg-[#0b1222] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-bold text-slate-100">
                          {g.name} · {g.role}
                        </span>
                        <button
                          type="button"
                          onClick={() => onFocusZone(`gate-${g.id}`)}
                          className="rounded-lg bg-[#16223b] px-2 py-1 text-[10px] font-semibold text-[#f5b938] hover:bg-[#1e2e4f] whitespace-nowrap"
                        >
                          View in 3D
                        </button>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        {g.landmark} — {g.serves}
                        {closed ? ' (Restricted during concert setup)' : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 2. VIP Suites, CIP Lounge, 13 Bars & Backstage */}
            <section className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#26bfa6]">
                <Wine className="h-3.5 w-3.5" />
                VIP Suites, Lounges, 13 Bars &amp; Tunnels
              </div>
              <div className="mt-2.5 space-y-2">
                {ARENA_ZONES.map((z) => (
                  <div
                    key={z.id}
                    className="rounded-xl border border-slate-800/80 bg-[#0b1222] p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-xs font-bold text-slate-100">
                          {z.label}
                        </div>
                        <div className="text-[10px] font-medium text-[#f5b938]">
                          {z.level}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFocusZone(z.id)}
                        className="shrink-0 rounded-lg bg-[#16223b] px-2 py-1 text-[10px] font-semibold text-slate-100 hover:text-[#f5b938] whitespace-nowrap"
                      >
                        Fly 3D
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {z.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. How to Get to Intebe P.O */}
            <section className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
                  <MapPin className="h-3.5 w-3.5 text-[#f5b938]" />
                  How to Get to Intebe P.O
                </span>
                <button
                  type="button"
                  onClick={onOpenArea}
                  className="rounded-lg bg-[#f5b938] px-2.5 py-1 text-[10px] font-semibold text-[#1b1300] hover:bg-[#f7c659] whitespace-nowrap"
                >
                  Open Precinct 3D
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {BK_ARENA_FACTS.address}
              </p>
              <div className="mt-2.5 space-y-2">
                {BK_ARENA_FACTS.directions.map((d) => (
                  <div key={d.title} className="rounded-lg bg-[#0b1222] p-2.5">
                    <div className="text-xs font-semibold text-slate-100">{d.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      {d.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Creator Attribution & Direct Contact */}
            <button
              type="button"
              onClick={onOpenCreator}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#10182b] p-3 text-left transition-colors hover:border-[#f5b938]/60"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={CREATOR_LOGO_URL}
                  alt="Bruce Digital 360 logo"
                  className="h-9 w-9 shrink-0 rounded-full border border-[#f5b938]/40 bg-white object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-bold text-slate-100">
                    {CREATOR_NAME}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">
                    {CREATOR_BRAND}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-[#16223b] px-2.5 py-1 text-[10px] font-semibold text-[#f5b938]">
                Contact
              </span>
            </button>
          </div>
        ) : step === 'tickets' ? (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              My Purchased Passes ({savedTickets.length})
            </h2>
            {savedTickets.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#10182b] p-4 text-center text-xs text-slate-400">
                No tickets purchased yet. Select any seat on the 3D bowl or blueprint to preview the sightline and book.
              </div>
            ) : (
              <div className="space-y-2.5">
                {savedTickets.map((t) => (
                  <div
                    key={t.ref}
                    className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-semibold text-slate-100">
                          {t.eventTitle}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          Sec {t.secId} · Row {t.row} · Seat {t.seatNum} · Gate {t.gateId}
                          {t.tier === 'vip' ? ' (VIP & CIP)' : ''}
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#f5b938]">
                        {t.ref}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenSavedTicket(t, 'view')}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#16223b] px-2.5 py-2 text-xs font-medium text-slate-100 hover:border-[#f5b938]/60"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#f5b938]" />
                        Seat View
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSavedTicket(t, 'walk')}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#16223b] px-2.5 py-2 text-xs font-medium text-slate-100 hover:border-[#f5b938]/60"
                      >
                        <Footprints className="h-3.5 w-3.5 text-[#26bfa6]" />
                        Walk In
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : step === 'pick' ? (
          <div className="space-y-3">
            {/* Tier Filter Tabs */}
            <div
              className="grid grid-cols-5 gap-1 rounded-xl border border-slate-800 bg-[#080d18] p-1"
              role="group"
              aria-label="Filter sections by tier"
            >
              {(
                [
                  ['all', 'All'],
                  ['court', eventKey === 'bball' ? 'Court' : 'Floor'],
                  ['lower', 'Lower'],
                  ['vip', 'VIP'],
                  ['upper', 'Upper'],
                ] as Array<[TierKey | 'all', string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onTierFilter(k)}
                  aria-pressed={tierFilter === k}
                  className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    tierFilter === k
                      ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Quick Best Available Finder */}
            <button
              type="button"
              onClick={onQuickBestSeat}
              className="flex w-full items-center justify-between rounded-xl border border-[#f5b938]/40 bg-[#141f36] px-3.5 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:border-[#f5b938] hover:bg-[#192642]"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#f5b938]" />
                Find Best Available Seat
              </span>
              <span className="text-[11px] font-medium text-[#f5b938]">
                Instant 3D View
              </span>
            </button>

            {/* Interactive Intebe P.O Blueprint */}
            <BeeBlueprintMap
              eventKey={eventKey}
              secList={secList}
              selectedSecId={selectedSecId}
              selectedSeat={selectedSeat}
              cartSeats={cartSeats}
              activeTier={tierFilter}
              onSelectSection={onSelectSection}
              onFocusZone={onFocusZone}
            />

            {/* Section Cards */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Available Sections
                </h2>
                <span className="text-[11px] text-slate-500">Prices in RWF</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {secList
                  .filter((sec) => tierFilter === 'all' || sec.tier === tierFilter)
                  .map((sec) => {
                    const stats = secStats(sec);
                    const disabled = sec.blocked || stats.count === 0;
                    const T = TIERS[sec.tier];
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectSection(sec.id)}
                        className="group rounded-xl border border-slate-800 bg-[#10182b] p-2.5 text-left transition-colors hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-sm font-bold text-slate-100">
                            {sec.id}
                          </span>
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: T.accentHex }}
                          />
                        </div>
                        <div className="mt-1 font-mono-num text-[11px] text-slate-400">
                          {sec.blocked
                            ? 'Stage rear'
                            : stats.count === 0
                            ? 'Sold out'
                            : `${stats.minPrice.toLocaleString('en-US')}+`}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        ) : step === 'seats' && selectedSecId && secs[selectedSecId] ? (
          (() => {
            const sec = secs[selectedSecId];
            const T = TIERS[sec.tier];
            return (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onBackToSections}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  All sections
                </button>
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-base font-bold text-slate-50">
                    Section {sec.id} · {ev.tierNames[sec.tier]}
                  </h2>
                  <span className="text-xs text-[#f5b938]">
                    Gate {sec.gate.id}
                    {sec.tier === 'vip' ? ' (VIP/CIP)' : ''}
                  </span>
                </div>

                {sec.tier === 'vip' && (
                  <div className="rounded-xl border border-[#e87954]/40 bg-[#221512] px-3 py-2 text-[11px] text-[#ffd2b8]">
                    Includes Gate B VIP entrance, CIP Lounge access &amp; 5-star suite service.
                  </div>
                )}

                <div className="rounded-xl border border-slate-800 bg-[#080d18] p-3">
                  <div className="mb-2 text-center text-[11px] font-medium text-[#f5b938]">
                    Front · Closest to {ev.noun}
                  </div>
                  <div className="arena-scroll overflow-x-auto pb-1.5">
                    <div className="flex w-max flex-col gap-1.5 md:gap-1">
                      {Array.from({ length: T.rows }).map((_, r) => (
                        <div key={r} className="flex items-center gap-1.5 md:gap-1">
                          <span className="w-5 shrink-0 pr-1 text-right font-mono-num text-[10px] text-slate-500">
                            {r + 1}
                          </span>
                          {Array.from({ length: T.per }).map((__, n) => {
                            const s = sec.seats[r * T.per + n];
                            const off = s.sold || s.blocked;
                            const isSel = selectedSeat?.i === s.i;
                            const inCart = cartSeats.some((c) => c.i === s.i);
                            return (
                              <button
                                key={s.i}
                                type="button"
                                disabled={off}
                                onClick={() => onSelectSeat(s)}
                                title={`Row ${r + 1}, Seat ${n + 1} · ${formatRwf(s.price)}`}
                                aria-label={`Row ${r + 1} seat ${n + 1}${
                                  off ? ' unavailable' : `, ${formatRwf(s.price)}`
                                }`}
                                className={`h-7 w-7 shrink-0 rounded-t-md rounded-b-sm transition-transform md:h-[18px] md:w-[18px] ${
                                  off
                                    ? 'cursor-not-allowed bg-slate-800 opacity-50'
                                    : isSel
                                    ? 'scale-110 bg-[#ff3b6b] ring-2 ring-white'
                                    : inCart
                                    ? 'scale-105 bg-[#26bfa6] ring-1 ring-white'
                                    : 'hover:scale-110'
                                }`}
                                style={
                                  !off && !isSel && !inCart
                                    ? { backgroundColor: T.accentHex }
                                    : undefined
                                }
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <i
                        className="inline-block h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: T.accentHex }}
                      />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#26bfa6]" />
                      In Order
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <i className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-800" />
                      Taken
                    </span>
                  </div>
                </div>
              </div>
            );
          })()
        ) : step === 'seat' && selectedSeat ? (
          (() => {
            const sec = secs[selectedSeat.secId];
            const report = computeSightline(selectedSeat, eventKey);
            const inCart = cartSeats.some((c) => c.i === selectedSeat.i);
            return (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onBackToSeatGrid}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Change seat in Section {sec.id}
                </button>

                <div className="rounded-xl border border-slate-800 bg-[#10182b] p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-display text-2xl font-bold font-mono-num text-slate-50">
                      {formatRwf(selectedSeat.price)}
                    </div>
                    <span className="text-xs font-medium text-[#f5b938]">
                      {report.clarityLabel}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Section {sec.id} · {ev.tierNames[sec.tier]} · Row {selectedSeat.r + 1} · Seat{' '}
                    {selectedSeat.n + 1}
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-800/90 pt-3 text-center">
                    <div>
                      <dt className="text-[11px] text-slate-400">Distance</dt>
                      <dd className="mt-0.5 font-mono-num text-sm font-semibold text-slate-100">
                        {report.distanceMeters} m
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Elevation</dt>
                      <dd className="mt-0.5 font-mono-num text-sm font-semibold text-slate-100">
                        {report.elevationMeters} m
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Entrance</dt>
                      <dd className="mt-0.5 font-mono-num text-sm font-semibold text-[#f5b938]">
                        Gate {sec.gate.id}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-800/80 bg-[#0d1424] p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Compass className="h-3.5 w-3.5 text-[#f5b938]" />
                    Real Sightline &amp; Access Notes
                  </div>
                  <ul className="space-y-1 text-xs text-slate-400">
                    {report.notes.map((note, idx) => (
                      <li key={idx}>· {note}</li>
                    ))}
                    <li className="flex items-center gap-1.5 text-[#26bfa6]">
                      <Coffee className="h-3 w-3 shrink-0" />
                      {sec.tier === 'vip'
                        ? 'VIP Suite Catering + CIP Event Lounge'
                        : 'Near 13 Concourse Cafés, Bars & Snack Kiosks'}
                    </li>
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onSeeSeatView}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#141f38] px-3 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:border-[#f5b938]"
                  >
                    <Eye className="h-4 w-4 text-[#f5b938]" />
                    See My View
                  </button>
                  <button
                    type="button"
                    onClick={onStartWalkIn}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#141f38] px-3 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:border-[#26bfa6]"
                  >
                    <Footprints className="h-4 w-4 text-[#26bfa6]" />
                    Walk Me In
                  </button>
                </div>

                <div className="grid grid-cols-[auto_1fr] gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleCartSeat(selectedSeat)}
                    className={`flex items-center justify-center gap-1 rounded-xl border px-3 py-3 text-xs font-semibold transition-colors ${
                      inCart
                        ? 'border-[#26bfa6] bg-[#102b28] text-[#a7f3d0]'
                        : 'border-slate-700 bg-[#121c33] text-slate-200 hover:border-slate-500'
                    }`}
                    title="Add multiple seats (up to 4) for friends or family"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {inCart ? 'Added' : 'Group'}
                  </button>
                  <button
                    type="button"
                    onClick={onGoCheckout}
                    className="w-full rounded-xl bg-[#f5b938] px-4 py-3 text-sm font-semibold text-[#1b1300] transition-colors hover:bg-[#f7c659]"
                  >
                    {cartSeats.length > 0
                      ? `Checkout (${cartSeats.length})`
                      : 'Buy This Seat'}
                  </button>
                </div>
              </div>
            );
          })()
        ) : step === 'pay' && checkoutSeats.length > 0 ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onBackToSeatCard}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back to seat view
            </button>

            <div className="rounded-xl border border-slate-800 bg-[#10182b] p-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-slate-300">
                  {ev.title} ({checkoutSeats.length}{' '}
                  {checkoutSeats.length === 1 ? 'seat' : 'seats'})
                </span>
                <span className="font-mono-num text-sm font-bold text-[#f5b938]">
                  {formatRwf(checkoutTotal)}
                </span>
              </div>

              <ul className="mt-2 space-y-1.5 border-t border-slate-800 pt-2">
                {checkoutSeats.map((cs) => (
                  <li
                    key={cs.i}
                    className="flex items-center justify-between text-xs text-slate-300"
                  >
                    <span>
                      Sec {cs.secId} · R{cs.r + 1} · S{cs.n + 1} · Gate{' '}
                      {secs[cs.secId]?.gate.id}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-slate-100">
                        {formatRwf(cs.price)}
                      </span>
                      {cartSeats.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveCartSeat(cs.i)}
                          aria-label="Remove seat from order"
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Payment Method
              </span>
              {(
                [
                  ['momo', 'MTN Mobile Money'],
                  ['airtel', 'Airtel Money'],
                  ['card', 'Visa / Mastercard'],
                ] as const
              ).map(([val, label]) => (
                <label
                  key={val}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                    payMethod === val
                      ? 'border-[#f5b938] bg-[#16213a] text-white'
                      : 'border-slate-800 bg-[#10182b] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="pm"
                    value={val}
                    checked={payMethod === val}
                    onChange={() => onPayMethodChange(val)}
                    className="accent-[#f5b938]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs text-slate-400">
                Full name on ticket
                <input
                  type="text"
                  value={holderName}
                  onChange={(e) => onHolderChange(e.target.value)}
                  placeholder="e.g. Aline Uwase"
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070b14] px-3 py-2.5 text-base text-slate-100 placeholder:text-slate-600 focus:border-[#f5b938] focus:outline-none md:py-2 md:text-sm"
                />
              </label>
              <label className="block text-xs text-slate-400">
                {payMethod === 'card' ? 'Contact phone number' : 'Mobile money number'}
                <input
                  type="tel"
                  inputMode="tel"
                  value={phoneNumber}
                  onChange={(e) => onPhoneChange(e.target.value)}
                  placeholder="078 000 0000"
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#070b14] px-3 py-2.5 text-base font-mono-num text-slate-100 placeholder:text-slate-600 focus:border-[#f5b938] focus:outline-none md:py-2 md:text-sm"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={paying}
              onClick={onSubmitPay}
              className="w-full rounded-xl bg-[#f5b938] px-4 py-3 text-sm font-semibold text-[#1b1300] transition-colors hover:bg-[#f7c659] disabled:cursor-wait disabled:opacity-60"
            >
              {paying
                ? 'Confirming booking…'
                : `Confirm & Pay ${formatRwf(checkoutTotal)}`}
            </button>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#26bfa6]" />
              Simulation checkout · Passes saved locally in My Passes with Gate QR.
            </p>
          </div>
        ) : step === 'done' && primaryPass ? (
          <div className="space-y-3">
            <div className="rounded-2xl border border-dashed border-[#4e6a9c] bg-gradient-to-br from-[#142038] to-[#0b1222] p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#f5b938]">
                <span>
                  Confirmed Intebe P.O{' '}
                  {latestBatch.length > 1 ? `(${latestBatch.length} Passes)` : 'Pass'}
                </span>
                <span className="font-mono-num">{primaryPass.ref}</span>
              </div>
              <div className="mt-1.5 font-display text-lg font-bold text-slate-50">
                {ev.title}
              </div>
              <div className="text-xs text-slate-400">
                {ev.subtitle} · {BK_ARENA_FACTS.address}
              </div>

              <div className="mt-3 space-y-1.5 border-t border-slate-800/80 pt-2.5 text-xs">
                {latestBatch.map((p) => (
                  <div
                    key={p.ref}
                    className="flex items-center justify-between text-slate-200"
                  >
                    <span>
                      Sec {p.secId} · Row {p.row} · Seat {p.seatNum}
                    </span>
                    <span className="font-semibold text-[#f5b938]">
                      Gate {p.gateId}
                      {p.tier === 'vip' ? ' (VIP)' : ''}
                    </span>
                  </div>
                ))}
              </div>

              <canvas
                ref={qrCanvasRef}
                width={125}
                height={125}
                aria-label="Ticket verification QR matrix"
                className="mx-auto mt-3 block rounded-lg bg-white p-1"
              />
              <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-slate-400">
                <MapPin className="h-3 w-3 text-[#f5b938]" />
                Present at Gate {primaryPass.gateId} ·{' '}
                {GATES.find((g) => g.id === primaryPass.gateId)?.landmark}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onStartWalkIn}
                className="rounded-xl border border-slate-700 bg-[#141f38] px-3 py-2.5 text-xs font-semibold text-slate-100 hover:border-[#26bfa6]"
              >
                Replay Walk In
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="rounded-xl bg-[#f5b938] px-3 py-2.5 text-xs font-semibold text-[#1b1300] hover:bg-[#f7c659]"
              >
                Buy More Seats
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Compact Sticky Cart Bar when adding group seats */}
      {!areaOn &&
        cartSeats.length > 0 &&
        (step === 'pick' || step === 'seats') && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#26bfa6]/50 bg-[#0d2224] px-3 py-2">
            <div className="text-xs">
              <span className="font-semibold text-[#a7f3d0]">
                {cartSeats.length} {cartSeats.length === 1 ? 'seat' : 'seats'} selected
              </span>
              <div className="font-mono-num text-[11px] text-slate-300">
                {formatRwf(cartSeats.reduce((sum, s) => sum + s.price, 0))}
              </div>
            </div>
            <button
              type="button"
              onClick={onGoCheckout}
              className="rounded-lg bg-[#f5b938] px-3 py-1.5 text-xs font-semibold text-[#1b1300] hover:bg-[#f7c659] whitespace-nowrap"
            >
              Checkout
            </button>
          </div>
        )}
    </aside>
  );
};
