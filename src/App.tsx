import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Compass,
  Eye,
  Footprints,
  Info,
  Map as MapIcon,
  Palette,
  Ticket,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ArenaEngine,
  CameraMode,
  RealViewPreset,
  SeatColorMode,
  WalkHudState,
} from './arena/arenaScene';
import {
  EVENTS,
  EventKey,
  SavedTicket,
  SeatData,
  SectionData,
  TierKey,
  formatRwf,
} from './arena/blueprint';
import { AboutProjectModal } from './components/AboutProjectModal';
import { BookingPanel, BookingStep } from './components/BookingPanel';
import {
  CREATOR_LOGO_URL,
  CREATOR_NAME,
  CreatorModal,
} from './components/CreatorModal';
import { RealViewsModal } from './components/RealViewsModal';

const STORAGE_KEY = 'bk_arena_tickets_v1';

function loadSavedTickets(): SavedTicket[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ArenaEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [glError, setGlError] = useState<string | null>(null);

  const [eventKey, setEventKey] = useState<EventKey>('bball');
  const [step, setStep] = useState<BookingStep>('pick');
  const [tierFilter, setTierFilter] = useState<TierKey | 'all'>('all');
  const [selectedSecId, setSelectedSecId] = useState<string | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<SeatData | null>(null);
  const [cartSeats, setCartSeats] = useState<SeatData[]>([]);

  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [areaOn, setAreaOn] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [showCrowd, setShowCrowd] = useState(true);
  const [seatColorMode, setSeatColorMode] = useState<SeatColorMode>('authentic');
  const [realViewsOpen, setRealViewsOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<1 | 1.8>(1);

  const [walkHud, setWalkHud] = useState<WalkHudState>({
    active: false,
    caption: '',
    progress: 0,
    fadeOpacity: 0,
  });
  const tooltipElRef = useRef<HTMLDivElement | null>(null);
  const tooltipTitleRef = useRef<HTMLDivElement | null>(null);
  const tooltipSubRef = useRef<HTMLDivElement | null>(null);
  const lastTooltipSeatIdxRef = useRef<number | null>(null);
  const cameraModeRef = useRef<CameraMode>('orbit');
  const areaOnRef = useRef<boolean>(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  // Checkout & Wallet State
  const [payMethod, setPayMethod] = useState<'momo' | 'airtel' | 'card'>('momo');
  const [holderName, setHolderName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paying, setPaying] = useState(false);
  const [latestBatch, setLatestBatch] = useState<SavedTicket[]>([]);
  const [savedTickets, setSavedTickets] = useState<SavedTicket[]>(loadSavedTickets);

  // Blueprint snapshots from engine
  const [secList, setSecList] = useState<SectionData[]>([]);
  const [secsMap, setSecsMap] = useState<Record<string, SectionData>>({});
  const [seatsList, setSeatsList] = useState<SeatData[]>([]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2400);
  };

  useEffect(() => {
    const mount = viewportRef.current;
    if (!mount) return;

    const hideTooltip = () => {
      lastTooltipSeatIdxRef.current = null;
      if (tooltipElRef.current) {
        tooltipElRef.current.style.opacity = '0';
      }
    };

    try {
      const engine = new ArenaEngine(mount, {
        onSelectSection: (secId) => {
          setSelectedSecId(secId);
          setSelectedSeat(null);
          setStep('seats');
          hideTooltip();
        },
        onSelectSeat: (seat) => {
          setSelectedSecId(seat.secId);
          setSelectedSeat(seat);
          setStep('seat');
          hideTooltip();
        },
        onHoverSeat: (seat, x, y) => {
          const el = tooltipElRef.current;
          if (!el) return;
          if (!seat || cameraModeRef.current !== 'orbit' || areaOnRef.current) {
            if (lastTooltipSeatIdxRef.current !== null) {
              lastTooltipSeatIdxRef.current = null;
              el.style.opacity = '0';
            }
            return;
          }
          if (lastTooltipSeatIdxRef.current !== seat.i) {
            lastTooltipSeatIdxRef.current = seat.i;
            if (tooltipTitleRef.current) {
              tooltipTitleRef.current.textContent = `Section ${seat.secId} · Row ${seat.r + 1} · Seat ${seat.n + 1}`;
            }
            if (tooltipSubRef.current) {
              tooltipSubRef.current.textContent = seat.blocked
                ? 'Blocked by concert stage'
                : seat.sold
                ? 'Seat taken'
                : formatRwf(seat.price);
            }
          }
          const tx = Math.min(x + 14, window.innerWidth - 220);
          const ty = Math.max(60, y - 54);
          el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
          el.style.opacity = '1';
        },
        onToast: showToast,
        onModeChange: (mode, isArea) => {
          cameraModeRef.current = mode;
          areaOnRef.current = isArea;
          if (mode !== 'orbit' || isArea) hideTooltip();
          setCameraMode(mode);
          setAreaOn(isArea);
        },
        onWalkProgress: (w) => {
          setWalkHud(w);
        },
        onReady: () => {
          setReady(true);
        },
        onError: (msg) => {
          setGlError(msg);
        },
      });

      engineRef.current = engine;
      setSecList([...engine.secList]);
      setSecsMap({ ...engine.secs });
      setSeatsList([...engine.seats]);

      // Apply previously booked seats from localStorage
      savedTickets.forEach((t) => {
        if (t.event === 'bball') engine.markSeatBooked(t.seatIndex);
      });

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setGlError('WebGL 3D rendering is unavailable in this browser.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchEvent = (next: EventKey) => {
    if (next === eventKey) return;
    setEventKey(next);
    setSelectedSecId(null);
    setSelectedSeat(null);
    setCartSeats([]);
    setTierFilter('all');
    setStep('pick');
    setPaying(false);
    setZoomLevel(1);
    engineRef.current?.applyEvent(next, true);
    savedTickets.forEach((t) => {
      if (t.event === next) engineRef.current?.markSeatBooked(t.seatIndex);
    });
  };

  const handleSelectSection = (secId: string) => {
    setSelectedSecId(secId);
    setSelectedSeat(null);
    setStep('seats');
    setAreaOn(false);
    engineRef.current?.focusSection(secId);
  };

  const handleSelectSeat = (seat: SeatData) => {
    setSelectedSecId(seat.secId);
    setSelectedSeat(seat);
    setStep('seat');
    engineRef.current?.selectSeat(seat, false);
  };

  const handleQuickBestSeat = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const candidates = engine.seats.filter(
      (s) =>
        !s.sold &&
        !s.blocked &&
        (tierFilter === 'all' || s.tier === tierFilter)
    );
    if (candidates.length === 0) {
      showToast('No seats available in this tier.');
      return;
    }
    // Score candidates: prefer lower rows, near center-court/stage sightline, middle of row
    const target = EVENTS[eventKey].target;
    let best = candidates[0];
    let bestScore = Infinity;
    for (const s of candidates) {
      const dist = Math.hypot(s.eye.x - target.x, s.eye.z - target.z);
      const tierBias =
        tierFilter === 'all'
          ? s.tier === 'lower'
            ? 0
            : s.tier === 'vip'
            ? 4
            : s.tier === 'court'
            ? 5
            : 14
          : 0;
      const score = dist + s.r * 1.1 + tierBias;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    setSelectedSecId(best.secId);
    setSelectedSeat(best);
    setStep('seat');
    setZoomLevel(1);
    engine.setZoomLevel(1);
    engine.selectSeat(best, true);
  };

  const handleToggleCartSeat = (seat: SeatData) => {
    setCartSeats((prev) => {
      const exists = prev.some((c) => c.i === seat.i);
      if (exists) {
        return prev.filter((c) => c.i !== seat.i);
      }
      if (prev.length >= 4) {
        showToast('Up to 4 seats per group order.');
        return prev;
      }
      return [...prev, seat];
    });
  };

  const handleRemoveCartSeat = (seatIndex: number) => {
    setCartSeats((prev) => prev.filter((c) => c.i !== seatIndex));
  };

  const handleFocusZone = (zoneId: string) => {
    engineRef.current?.focusZone(zoneId);
    if (window.innerWidth < 768) {
      setPanelCollapsed(true);
    }
  };

  const handleSeeSeatView = () => {
    if (!selectedSeat) return;
    setZoomLevel(1);
    engineRef.current?.setZoomLevel(1);
    engineRef.current?.enterSeatView();
    if (window.innerWidth < 768) {
      setPanelCollapsed(true);
    }
  };

  const handleStartWalkIn = () => {
    if (!selectedSeat) return;
    setZoomLevel(1);
    engineRef.current?.startWalkIn();
    if (window.innerWidth < 768) {
      setPanelCollapsed(true);
    }
  };

  const handleToggleZoom = () => {
    const next = zoomLevel === 1 ? 1.8 : 1;
    setZoomLevel(next);
    engineRef.current?.setZoomLevel(next);
  };

  const handleToggleCrowd = () => {
    const next = !showCrowd;
    setShowCrowd(next);
    engineRef.current?.setShowCrowd(next);
  };

  const handleToggleSeatColorMode = () => {
    const next: SeatColorMode = seatColorMode === 'authentic' ? 'tiers' : 'authentic';
    setSeatColorMode(next);
    engineRef.current?.setSeatColorMode(next);
  };

  const handleJumpToRealPreset = (preset: RealViewPreset) => {
    const engine = engineRef.current;
    if (!engine) return;
    setZoomLevel(1);
    engine.setZoomLevel(1);
    engine.flyToRealPreset(preset);

    if (preset === 'exterior') {
      setAreaOn(true);
      setSelectedSecId(null);
      setSelectedSeat(null);
      setStep('pick');
    } else if (preset === 'basketball') {
      setEventKey('bball');
      setAreaOn(false);
      const seat = engine.secs['104']?.seats[6 * 16 + 8] ?? null;
      if (seat) {
        setSelectedSecId('104');
        setSelectedSeat(seat);
        setStep('seat');
      }
    } else if (preset === 'vip') {
      setEventKey('bball');
      setAreaOn(false);
      const seat = engine.secs['V2']?.seats[4] ?? null;
      if (seat) {
        setSelectedSecId('V2');
        setSelectedSeat(seat);
        setStep('seat');
      }
    } else if (preset === 'concert') {
      setEventKey('concert');
      setAreaOn(false);
      const seat = engine.secs['101']?.seats[4 * 16 + 7] ?? null;
      if (seat) {
        setSelectedSecId('101');
        setSelectedSeat(seat);
        setStep('seat');
      }
    }
  };

  const handleSubmitPay = () => {
    const orderSeats =
      cartSeats.length > 0 ? cartSeats : selectedSeat ? [selectedSeat] : [];
    if (orderSeats.length === 0) return;
    const digits = phoneNumber.replace(/\D/g, '');
    if (digits.length < 9) {
      showToast('Enter a valid 9+ digit phone number.');
      return;
    }
    setPaying(true);
    window.setTimeout(() => {
      const ev = EVENTS[eventKey];
      const nowIso = new Date().toISOString();
      const batch: SavedTicket[] = orderSeats.map((s) => {
        const ref = `IPO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        const sec = secsMap[s.secId];
        return {
          ref,
          event: eventKey,
          eventTitle: ev.title,
          eventSub: ev.subtitle,
          secId: s.secId,
          tier: s.tier,
          tierName: ev.tierNames[s.tier],
          row: s.r + 1,
          seatNum: s.n + 1,
          seatIndex: s.i,
          gateId: sec.gate.id,
          price: s.price,
          holder: holderName.trim() || 'Guest',
          method: payMethod,
          purchasedAt: nowIso,
        };
      });

      const updated = [...batch, ...savedTickets];
      setSavedTickets(updated);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota
      }
      batch.forEach((p) => engineRef.current?.markSeatBooked(p.seatIndex));
      setSelectedSeat(orderSeats[0]);
      setSelectedSecId(orderSeats[0].secId);
      setCartSeats([]);
      setLatestBatch(batch);
      setPaying(false);
      setStep('done');
    }, 850);
  };

  const handleOpenSavedTicket = (t: SavedTicket, action: 'view' | 'walk') => {
    if (t.event !== eventKey) {
      setEventKey(t.event);
      engineRef.current?.applyEvent(t.event, false);
    }
    const seat = engineRef.current?.seats[t.seatIndex];
    if (!seat) return;
    setSelectedSecId(seat.secId);
    setSelectedSeat(seat);
    setStep('seat');
    engineRef.current?.selectSeat(seat, false);
    if (action === 'view') {
      engineRef.current?.enterSeatView();
    } else {
      engineRef.current?.startWalkIn();
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#070b14]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={viewportRef} className="absolute inset-0 h-full w-full" />

      {/* Walk-In Transition Fade Scrim */}
      {walkHud.fadeOpacity > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 bg-[#050811]"
          style={{ opacity: walkHud.fadeOpacity }}
        />
      )}

      {/* Boot / Error Overlay */}
      {!ready && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[#070b14] px-6 text-center">
          <div className="max-w-sm space-y-2">
            <div className="font-display text-xl font-bold text-[#f5b938]">
              Intebe P.O
            </div>
            <p className="text-sm text-slate-400">
              {glError ?? 'Constructing 3D architectural blueprint and seating bowl…'}
            </p>
          </div>
        </div>
      )}

      {/* Top Navigation Bar (2 compact rows on mobile, single 3-zone row on desktop) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-1.5 bg-gradient-to-b from-[#070b14]/95 via-[#070b14]/80 to-transparent px-3 pt-2.5 pb-3 md:flex-row md:items-center md:justify-between md:gap-4 md:px-6 md:py-3">
        <div className="flex items-center justify-between gap-2 md:contents">
          <div className="pointer-events-auto flex items-center gap-2 whitespace-nowrap shrink-0">
            <span className="font-display text-base font-bold tracking-tight text-slate-50 md:text-lg">
              Intebe P.O
            </span>
            <button
              type="button"
              onClick={() => setCreatorOpen(true)}
              aria-label="Creator NSENGIYUMVA BRUCE — Contact & Portfolio"
              className="flex items-center gap-1 rounded-full border border-slate-700/80 bg-[#0b1222]/90 py-0.5 pr-2 pl-0.5 text-[10px] font-medium text-slate-200 hover:border-[#f5b938]/70 md:hidden"
            >
              <img
                src={CREATOR_LOGO_URL}
                alt="Bruce Digital 360 logo"
                className="h-5 w-5 rounded-full bg-white object-cover"
              />
              <span className="text-[#f5b938]">Bruce</span>
            </button>
          </div>

          <div
            className="pointer-events-auto hidden items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1222]/95 p-1 md:flex"
            role="group"
            aria-label="Select event"
          >
            {(['bball', 'concert'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => switchEvent(k)}
                aria-pressed={eventKey === k}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  eventKey === k
                    ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {EVENTS[k].shortLabel}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1222]/95 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-[#f5b938]/70 hover:text-white whitespace-nowrap shrink-0 md:gap-1.5 md:px-3 md:text-xs"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#f5b938]" />
              <span>About</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPanelCollapsed(false);
                if (areaOn) {
                  setAreaOn(false);
                  engineRef.current?.goOverview();
                }
                setStep(step === 'guide' && !areaOn ? 'pick' : 'guide');
              }}
              className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 md:flex ${
                step === 'guide' && !areaOn
                  ? 'border-[#f5b938] bg-[#f5b938] text-[#1b1300] font-semibold'
                  : 'border-slate-800 bg-[#0b1222]/95 text-slate-200 hover:border-[#f5b938]/70 hover:text-white'
              }`}
            >
              <Info className="h-3.5 w-3.5" />
              <span>Inside &amp; Access</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPanelCollapsed(false);
                if (areaOn) {
                  setAreaOn(false);
                  engineRef.current?.goOverview();
                }
                setStep(step === 'tickets' && !areaOn ? 'pick' : 'tickets');
              }}
              className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1222]/95 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-[#f5b938]/70 hover:text-white whitespace-nowrap shrink-0 md:gap-1.5 md:px-3 md:text-xs"
            >
              <Ticket className="h-3.5 w-3.5 text-[#f5b938]" />
              <span>
                <span className="hidden sm:inline">My </span>Passes
              </span>
              <span className="font-mono-num text-[#f5b938]">({savedTickets.length})</span>
            </button>
          </div>
        </div>

        {/* Mobile Second Row: Event Switcher + Seat Colors + Real Photos */}
        <div className="flex items-center justify-between gap-2 md:hidden">
          <div
            className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-slate-800 bg-[#0b1222]/95 p-0.5"
            role="group"
            aria-label="Select event mobile"
          >
            {(['bball', 'concert'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => switchEvent(k)}
                aria-pressed={eventKey === k}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  eventKey === k
                    ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {EVENTS[k].shortLabel}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleSeatColorMode}
              className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1222]/95 px-2.5 py-1 text-[11px] font-medium text-slate-200 whitespace-nowrap shrink-0"
            >
              <Palette className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span>{seatColorMode === 'authentic' ? 'Real Seats' : 'Tier Colors'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRealViewsOpen(true)}
              className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#16223b]/95 px-2.5 py-1 text-[11px] font-semibold text-[#f5b938] whitespace-nowrap shrink-0"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Photos</span>
            </button>
          </div>
        </div>
      </header>

      {/* Walk-In Cinematic Caption Banner */}
      {walkHud.active && (
        <div className="fixed top-[92px] left-1/2 z-30 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl border border-slate-800 bg-[#0a101e]/95 px-4 py-3 text-center shadow-2xl md:top-16">
          <div className="font-display text-sm font-semibold text-slate-100">
            {walkHud.caption}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-[#f5b938] transition-[width] duration-150"
              style={{ width: `${Math.round(walkHud.progress * 100)}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => engineRef.current?.skipWalkIn()}
            className="mt-2 text-xs font-medium text-slate-400 underline hover:text-slate-100"
          >
            Skip to my seat
          </button>
        </div>
      )}

      {/* Desktop Hover Seat Preview Tooltip (imperatively positioned for zero re-renders) */}
      <div
        ref={tooltipElRef}
        className="pointer-events-none fixed top-0 left-0 z-30 hidden rounded-xl border border-slate-700/90 bg-[#090f1d]/95 px-3 py-2 text-xs shadow-xl transition-opacity duration-75 will-change-transform md:block"
        style={{ opacity: 0 }}
      >
        <div ref={tooltipTitleRef} className="font-display font-semibold text-slate-100" />
        <div ref={tooltipSubRef} className="mt-0.5 font-mono-num text-[11px] text-[#f5b938]" />
      </div>

      {/* Contextual Seat-View Controls (Shown when sitting in your seat) */}
      {cameraMode === 'seat' && selectedSeat && (
        <div className="fixed top-[92px] left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0a101e]/95 px-3 py-2 text-xs shadow-xl md:top-16 md:right-auto md:left-4 md:justify-start">
          <span className="font-medium text-slate-200">
            Sec {selectedSeat.secId} · Row {selectedSeat.r + 1} · Seat{' '}
            {selectedSeat.n + 1}
          </span>
          <span className="hidden text-slate-600 md:inline">|</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleZoom}
              className="inline-flex items-center gap-1 rounded-lg bg-[#141f38] px-2.5 py-1.5 font-mono-num text-[11px] font-medium text-slate-100 hover:text-[#f5b938] md:py-1"
            >
              {zoomLevel === 1 ? (
                <ZoomIn className="h-3.5 w-3.5 text-[#f5b938]" />
              ) : (
                <ZoomOut className="h-3.5 w-3.5 text-[#f5b938]" />
              )}
              {zoomLevel === 1 ? '1.0x' : '1.8x'}
            </button>
            <button
              type="button"
              onClick={handleToggleCrowd}
              className="inline-flex items-center gap-1 rounded-lg bg-[#141f38] px-2.5 py-1.5 text-[11px] font-medium text-slate-100 hover:text-[#f5b938] md:py-1"
            >
              <Users className="h-3.5 w-3.5 text-[#26bfa6]" />
              {showCrowd ? 'Crowd On' : 'Empty Seats'}
            </button>
          </div>
        </div>
      )}

      {/* Centered Bottom Camera Dock */}
      <nav
        aria-label="Camera views"
        className="fixed bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1 rounded-2xl border border-slate-800 bg-[#0a101e]/95 p-1.5 shadow-2xl md:flex"
      >
        <button
          type="button"
          onClick={() => {
            setAreaOn(false);
            if (selectedSecId && step !== 'pick') {
              engineRef.current?.focusSection(selectedSecId, Boolean(selectedSeat));
            } else {
              engineRef.current?.goOverview();
            }
          }}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
            cameraMode === 'orbit' && !areaOn
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Arena Bowl
        </button>
        <button
          type="button"
          disabled={!selectedSeat}
          onClick={handleSeeSeatView}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
            cameraMode === 'seat'
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          My Seat View
        </button>
        <button
          type="button"
          disabled={!selectedSeat}
          onClick={handleStartWalkIn}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
            cameraMode === 'walk'
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Footprints className="h-3.5 w-3.5" />
          Walk In
        </button>
        <button
          type="button"
          onClick={() => {
            setPanelCollapsed(false);
            engineRef.current?.goArea();
          }}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
            areaOn
              ? 'bg-[#f5b938] text-[#1b1300] font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          Precinct
        </button>
        <span className="mx-0.5 h-4 w-px bg-slate-800" aria-hidden="true" />
        <button
          type="button"
          onClick={handleToggleSeatColorMode}
          className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap"
          title="Switch between authentic Intebe P.O blue/charcoal seats and tier price colors"
        >
          <Palette className="h-3.5 w-3.5 text-[#38bdf8]" />
          {seatColorMode === 'authentic' ? 'Real Seats' : 'Tier Colors'}
        </button>
        <button
          type="button"
          onClick={() => setRealViewsOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-[#16223b] px-3 py-2 text-xs font-semibold text-[#f5b938] transition-colors hover:bg-[#1e2d4d] whitespace-nowrap"
        >
          <Camera className="h-3.5 w-3.5" />
          Real Views
        </button>
      </nav>

      {/* Subtle Bottom-Left Creator Signature & Orbit Hint */}
      {!walkHud.active && (
        <div className="pointer-events-none fixed bottom-4 left-4 z-10 hidden flex-col items-start gap-1.5 md:flex">
          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-800/90 bg-[#0a101e]/90 px-2.5 py-1.5 text-left shadow-lg transition-colors hover:border-[#f5b938]/60"
            title="Created by NSENGIYUMVA BRUCE — Click to view brand & send a message"
          >
            <img
              src={CREATOR_LOGO_URL}
              alt="Bruce Digital 360 logo"
              className="h-6 w-6 shrink-0 rounded-full border border-[#f5b938]/50 bg-white object-cover"
            />
            <div className="leading-tight">
              <div className="font-display text-[11px] font-bold tracking-tight text-slate-100">
                {CREATOR_NAME}
              </div>
              <div className="text-[9px] text-[#f5b938]">
                Bruce Digital 360 · Contact
              </div>
            </div>
          </button>
          {!panelCollapsed && (
            <div className="pl-0.5 text-[11px] text-slate-400">
              {cameraMode === 'seat'
                ? 'Drag anywhere to look around from your seat'
                : 'Drag to orbit · Scroll or pinch to zoom · Click any seat'}
            </div>
          )}
        </div>
      )}

      {/* Booking & Blueprint Drawer */}
      <BookingPanel
        eventKey={eventKey}
        secList={secList}
        secs={secsMap}
        seats={seatsList}
        step={step}
        tierFilter={tierFilter}
        selectedSecId={selectedSecId}
        selectedSeat={selectedSeat}
        cartSeats={cartSeats}
        areaOn={areaOn}
        collapsed={panelCollapsed}
        payMethod={payMethod}
        holderName={holderName}
        phoneNumber={phoneNumber}
        paying={paying}
        latestBatch={latestBatch}
        savedTickets={savedTickets}
        onToggleCollapse={() => setPanelCollapsed((c) => !c)}
        onChangeStep={(nextStep) => {
          setAreaOn(false);
          setStep(nextStep);
        }}
        onTierFilter={setTierFilter}
        onSelectSection={handleSelectSection}
        onSelectSeat={handleSelectSeat}
        onQuickBestSeat={handleQuickBestSeat}
        onToggleCartSeat={handleToggleCartSeat}
        onRemoveCartSeat={handleRemoveCartSeat}
        onFocusZone={handleFocusZone}
        onBackToSections={() => {
          setSelectedSecId(null);
          setSelectedSeat(null);
          setStep('pick');
          engineRef.current?.goOverview();
        }}
        onBackToSeatGrid={() => {
          setSelectedSeat(null);
          setStep('seats');
          if (selectedSecId) engineRef.current?.focusSection(selectedSecId);
        }}
        onBackToSeatCard={() => setStep('seat')}
        onSeeSeatView={handleSeeSeatView}
        onStartWalkIn={handleStartWalkIn}
        onGoCheckout={() => {
          setStep('pay');
          if (cameraMode === 'orbit' && selectedSeat) handleSeeSeatView();
        }}
        onPayMethodChange={setPayMethod}
        onHolderChange={setHolderName}
        onPhoneChange={setPhoneNumber}
        onSubmitPay={handleSubmitPay}
        onRestart={() => {
          setSelectedSecId(null);
          setSelectedSeat(null);
          setCartSeats([]);
          setStep('pick');
          setPaying(false);
          engineRef.current?.goOverview();
        }}
        onBackToArenaFromArea={() => {
          setAreaOn(false);
          if (selectedSecId && step !== 'pick') {
            engineRef.current?.focusSection(selectedSecId, Boolean(selectedSeat));
          } else {
            engineRef.current?.goOverview();
          }
        }}
        onOpenArea={() => engineRef.current?.goArea()}
        onOpenRealViews={() => setRealViewsOpen(true)}
        onOpenCreator={() => setCreatorOpen(true)}
        onOpenSavedTicket={handleOpenSavedTicket}
        cameraMode={cameraMode}
      />

      {/* Mobile Fullscreen Bottom Bar (shown when booking sheet is minimized) */}
      {panelCollapsed && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 px-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] md:hidden">
          {!walkHud.active && (
            <div className="pointer-events-none rounded-full border border-slate-800/80 bg-[#070b14]/85 px-3 py-1 text-[10px] text-slate-300">
              {cameraMode === 'seat'
                ? 'Swipe anywhere to look around from your seat'
                : 'Drag to spin · Pinch to zoom · Tap any seat'}
            </div>
          )}
          <nav
            aria-label="Mobile navigation"
            className="grid w-full grid-cols-5 gap-1 rounded-2xl border border-slate-800 bg-[#0a101e]/95 p-1.5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                setAreaOn(false);
                if (selectedSecId && step !== 'pick') {
                  engineRef.current?.focusSection(selectedSecId, Boolean(selectedSeat));
                } else {
                  engineRef.current?.goOverview();
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium ${
                cameraMode === 'orbit' && !areaOn
                  ? 'bg-[#16223b] text-[#f5b938] font-semibold'
                  : 'text-slate-300'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Arena</span>
            </button>
            <button
              type="button"
              disabled={!selectedSeat}
              onClick={handleSeeSeatView}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium disabled:opacity-35 ${
                cameraMode === 'seat'
                  ? 'bg-[#16223b] text-[#f5b938] font-semibold'
                  : 'text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>My View</span>
            </button>
            <button
              type="button"
              disabled={!selectedSeat}
              onClick={handleStartWalkIn}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium disabled:opacity-35 ${
                cameraMode === 'walk'
                  ? 'bg-[#16223b] text-[#f5b938] font-semibold'
                  : 'text-slate-300'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" />
              <span>Walk In</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.goArea()}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium ${
                areaOn
                  ? 'bg-[#16223b] text-[#f5b938] font-semibold'
                  : 'text-slate-300'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Precinct</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#f5b938] py-1.5 text-[10px] font-bold text-[#1b1300]"
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>
                {cartSeats.length > 0
                  ? `Cart (${cartSeats.length})`
                  : selectedSeat
                  ? `Sec ${selectedSeat.secId}`
                  : 'Tickets'}
              </span>
            </button>
          </nav>
        </div>
      )}

      <RealViewsModal
        open={realViewsOpen}
        onClose={() => setRealViewsOpen(false)}
        onJumpTo3D={handleJumpToRealPreset}
      />

      <CreatorModal
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onToast={showToast}
      />

      <AboutProjectModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenCreator={() => setCreatorOpen(true)}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-[92px] left-1/2 z-40 max-w-[90vw] -translate-x-1/2 rounded-full bg-slate-100 px-4 py-2 text-center text-xs font-semibold text-[#070b14] shadow-lg md:top-16 md:whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
