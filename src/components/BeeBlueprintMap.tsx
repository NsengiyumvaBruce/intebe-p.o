import React from 'react';
import {
  ARENA_A,
  ARENA_B,
  EVENTS,
  EventKey,
  GATES,
  SectionData,
  SeatData,
  TAU,
  TIERS,
  TierKey,
} from '../arena/blueprint';

interface BeeBlueprintMapProps {
  eventKey: EventKey;
  secList: SectionData[];
  selectedSecId: string | null;
  selectedSeat: SeatData | null;
  cartSeats?: SeatData[];
  activeTier: TierKey | 'all';
  onSelectSection: (secId: string) => void;
  onFocusZone?: (zoneId: string) => void;
}

const SCALE = 3.25;
const CX = 180;
const CY = 128;

function polarXY(th: number, d: number): [number, number] {
  return [
    CX + (ARENA_A + d) * Math.cos(th) * SCALE,
    CY + (ARENA_B + d) * Math.sin(th) * SCALE,
  ];
}

function wedgePath(th0: number, th1: number, d0: number, d1: number): string {
  const steps = 6;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const th = th0 + ((th1 - th0) * i) / steps;
    const [x, y] = polarXY(th, d1);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  for (let i = steps; i >= 0; i--) {
    const th = th0 + ((th1 - th0) * i) / steps;
    const [x, y] = polarXY(th, d0);
    pts.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  pts.push('Z');
  return pts.join(' ');
}

export const BeeBlueprintMap: React.FC<BeeBlueprintMapProps> = React.memo(
  ({
    eventKey,
    secList,
    selectedSecId,
    selectedSeat,
    cartSeats = [],
    activeTier,
    onSelectSection,
    onFocusZone,
  }) => {
    const ev = EVENTS[eventKey];

    let seatPt: [number, number] | null = null;
    let targetPt: [number, number] | null = null;
    if (selectedSeat) {
      seatPt = [CX + selectedSeat.pos.x * SCALE, CY + selectedSeat.pos.z * SCALE];
      targetPt = [CX + ev.target.x * SCALE, CY + ev.target.z * SCALE];
    }

    const [tunnelX, tunnelY] = polarXY(-Math.PI * 0.875, 2.2);
    const [mediaX, mediaY] = polarXY(Math.PI * 0.875, 2.2);
    const [cipX, cipY] = polarXY(0, 21.8);
    const [sponsorX, sponsorY] = polarXY(Math.PI, 21.8);

    return (
      <div className="rounded-xl border border-slate-800/90 bg-[#080d18] p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-medium text-slate-300">Intebe P.O Architectural Blueprint</span>
          <span>Tap section or zone</span>
        </div>

        <svg
          viewBox="0 0 360 256"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Intebe P.O 2D architectural seating blueprint"
        >
          {/* Outer Imigongo Facade Perimeter */}
          <ellipse
            cx={CX}
            cy={CY}
            rx={(ARENA_A + 36.2) * SCALE}
            ry={(ARENA_B + 36.2) * SCALE}
            fill="#0b1222"
            stroke="#253451"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />

          {/* Concourse Promenade Ring (13 Restaurants & Bars) */}
          <ellipse
            cx={CX}
            cy={CY}
            rx={(ARENA_A + 18.4) * SCALE}
            ry={(ARENA_B + 18.4) * SCALE}
            fill="none"
            stroke="#1e2d48"
            strokeWidth="3.2"
          />

          {/* 13 Concourse Cafeteria & Drink Bar Markers */}
          {Array.from({ length: 13 }).map((_, idx) => {
            const th = ((idx + 0.42) / 13) * TAU;
            const [bx, by] = polarXY(th, 18.5);
            return (
              <circle
                key={idx}
                cx={bx}
                cy={by}
                r="1.9"
                fill="#26bfa6"
                fillOpacity="0.85"
                className={onFocusZone ? 'cursor-pointer' : undefined}
                onClick={() => onFocusZone?.('concourse-dining')}
              >
                <title>Concourse Café / Bar ({idx + 1}/13)</title>
              </circle>
            );
          })}

          {/* Floor Event Blueprint: Basketball Court or Concert Stage */}
          {eventKey === 'bball' ? (
            <g>
              <rect
                x={CX - 13 * SCALE}
                y={CY - 7 * SCALE}
                width={26 * SCALE}
                height={14 * SCALE}
                rx="2"
                fill="#8f6736"
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <line
                x1={CX}
                y1={CY - 7 * SCALE}
                x2={CX}
                y2={CY + 7 * SCALE}
                stroke="#e2e8f0"
                strokeWidth="0.9"
              />
              <circle
                cx={CX}
                cy={CY}
                r={2.1 * SCALE}
                fill="#0e1a2b"
                stroke="#f5b938"
                strokeWidth="1"
              />
              <rect
                x={CX - 13 * SCALE}
                y={CY - 2.4 * SCALE}
                width={5.6 * SCALE}
                height={4.8 * SCALE}
                fill="#194a7a"
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
              <rect
                x={CX + (13 - 5.6) * SCALE}
                y={CY - 2.4 * SCALE}
                width={5.6 * SCALE}
                height={4.8 * SCALE}
                fill="#194a7a"
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
            </g>
          ) : (
            <g>
              <rect
                x={CX - 13 * SCALE}
                y={CY - 7 * SCALE}
                width={26 * SCALE}
                height={14 * SCALE}
                rx="2"
                fill="#11172a"
                stroke="#334155"
                strokeWidth="0.9"
              />
              <rect
                x={CX - 15.8 * SCALE}
                y={CY - 6.8 * SCALE}
                width={7.4 * SCALE}
                height={13.6 * SCALE}
                rx="1.5"
                fill="#4c1d95"
                stroke="#f5b938"
                strokeWidth="1.1"
              />
              <rect
                x={CX - 8.4 * SCALE}
                y={CY - 1.5 * SCALE}
                width={4.6 * SCALE}
                height={3 * SCALE}
                fill="#4c1d95"
                stroke="#f5b938"
                strokeWidth="0.9"
              />
              <text
                x={CX - 12.1 * SCALE}
                y={CY + 1}
                textAnchor="middle"
                fill="#fef3c7"
                fontSize="7"
                fontWeight="700"
              >
                STAGE
              </text>
            </g>
          )}

          {/* Seating Sections by Tier */}
          {secList.map((sec) => {
            const T = TIERS[sec.tier];
            const d0 = T.d0;
            const d1 = T.d0 + T.rows * T.dd;
            const isSelected = selectedSecId === sec.id;
            const dimByTier = activeTier !== 'all' && sec.tier !== activeTier;
            const available = sec.seats.some((s) => !s.sold && !s.blocked);
            const disabled = sec.blocked || !available;

            let fill = T.accentHex;
            let opacity = 0.74;
            if (disabled) {
              fill = '#253249';
              opacity = 0.48;
            } else if (isSelected) {
              fill = '#ff3b6b';
              opacity = 1;
            } else if (dimByTier) {
              opacity = 0.22;
            }

            const [lx, ly] = polarXY(sec.mid, (d0 + d1) * 0.5);

            return (
              <g
                key={sec.id}
                onClick={() => {
                  if (!disabled) onSelectSection(sec.id);
                }}
                className={disabled ? 'cursor-not-allowed' : 'cursor-pointer'}
              >
                <path
                  d={wedgePath(sec.th0, sec.th1, d0, d1)}
                  fill={fill}
                  fillOpacity={opacity}
                  stroke={isSelected ? '#ffffff' : '#080d18'}
                  strokeWidth={isSelected ? 1.4 : 0.7}
                />
                {sec.tier !== 'court' && (
                  <text
                    x={lx}
                    y={ly + 2.2}
                    textAnchor="middle"
                    fill={disabled ? '#64748b' : '#ffffff'}
                    fontSize={sec.tier === 'vip' ? '5.1' : '6.1'}
                    fontWeight="700"
                    pointerEvents="none"
                  >
                    {sec.id}
                  </text>
                )}
              </g>
            );
          })}

          {/* Back-of-House Player/Artist Tunnel & Media Zone Pins */}
          <g
            className={onFocusZone ? 'cursor-pointer' : undefined}
            onClick={() => onFocusZone?.('player-tunnel')}
          >
            <rect
              x={tunnelX - 5}
              y={tunnelY - 4}
              width="10"
              height="8"
              rx="2"
              fill="#0b1322"
              stroke="#38bdf8"
              strokeWidth="0.9"
            />
            <text
              x={tunnelX}
              y={tunnelY + 2}
              textAnchor="middle"
              fill="#bae6fd"
              fontSize="4.6"
              fontWeight="700"
            >
              TUN
            </text>
            <title>Player &amp; Artist Tunnel (6 Dressing Rooms)</title>
          </g>

          <g
            className={onFocusZone ? 'cursor-pointer' : undefined}
            onClick={() => onFocusZone?.('media-zone')}
          >
            <rect
              x={mediaX - 5}
              y={mediaY - 4}
              width="10"
              height="8"
              rx="2"
              fill="#0b1322"
              stroke="#94a3b8"
              strokeWidth="0.9"
            />
            <text
              x={mediaX}
              y={mediaY + 2}
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="4.4"
              fontWeight="700"
            >
              MED
            </text>
            <title>Press Conference &amp; Media Center</title>
          </g>

          {/* CIP Lounge (East) & Sponsor's Lounge (West) Badges */}
          <g
            className={onFocusZone ? 'cursor-pointer' : undefined}
            onClick={() => onFocusZone?.('cip-lounge')}
          >
            <rect
              x={cipX - 9}
              y={cipY - 5}
              width="18"
              height="10"
              rx="2.5"
              fill="#2a160c"
              stroke="#e87954"
              strokeWidth="0.9"
            />
            <text
              x={cipX}
              y={cipY + 1.8}
              textAnchor="middle"
              fill="#ffd27d"
              fontSize="4.8"
              fontWeight="700"
            >
              CIP
            </text>
            <title>CIP Event Space &amp; Lounge</title>
          </g>

          <g
            className={onFocusZone ? 'cursor-pointer' : undefined}
            onClick={() => onFocusZone?.('sponsor-lounge')}
          >
            <rect
              x={sponsorX - 9}
              y={sponsorY - 5}
              width="18"
              height="10"
              rx="2.5"
              fill="#101c33"
              stroke="#5c8ef2"
              strokeWidth="0.9"
            />
            <text
              x={sponsorX}
              y={sponsorY + 1.8}
              textAnchor="middle"
              fill="#bfdbfe"
              fontSize="4.6"
              fontWeight="700"
            >
              SPN
            </text>
            <title>Sponsor&apos;s Lounge</title>
          </g>

          {/* Cart Seats Markers */}
          {cartSeats.map((cs) => (
            <circle
              key={cs.i}
              cx={CX + cs.pos.x * SCALE}
              cy={CY + cs.pos.z * SCALE}
              r="3"
              fill="#26bfa6"
              stroke="#ffffff"
              strokeWidth="1"
              pointerEvents="none"
            />
          ))}

          {/* Sightline Line & Active Seat Marker */}
          {seatPt && targetPt && (
            <g pointerEvents="none">
              <line
                x1={seatPt[0]}
                y1={seatPt[1]}
                x2={targetPt[0]}
                y2={targetPt[1]}
                stroke="#f5b938"
                strokeWidth="1.4"
                strokeDasharray="3 2"
              />
              <circle
                cx={seatPt[0]}
                cy={seatPt[1]}
                r="4"
                fill="#ff3b6b"
                stroke="#ffffff"
                strokeWidth="1.4"
              />
            </g>
          )}

          {/* Segregated Gates A, B, C, D */}
          {GATES.map((g) => {
            const closed = ev.closedGates.includes(g.id);
            const isVip = g.id === 'B';
            const isBackstage = g.id === 'D';
            const [gx, gy] = polarXY(g.th, 38.4);
            const label = isVip ? 'B·VIP' : isBackstage ? 'D·PRO' : g.id;
            const w = isVip || isBackstage ? 30 : 20;
            const stroke = closed
              ? '#991b1b'
              : isVip
              ? '#e87954'
              : isBackstage
              ? '#38bdf8'
              : '#f5b938';
            const textFill = closed
              ? '#fca5a5'
              : isVip
              ? '#fda481'
              : isBackstage
              ? '#bae6fd'
              : '#f5b938';
            return (
              <g
                key={g.id}
                className={onFocusZone ? 'cursor-pointer' : undefined}
                onClick={() => onFocusZone?.(`gate-${g.id}`)}
              >
                <rect
                  x={gx - w / 2}
                  y={gy - 6.5}
                  width={w}
                  height="13"
                  rx="3"
                  fill={closed ? '#3b1521' : '#101b30'}
                  stroke={stroke}
                  strokeWidth="0.9"
                />
                <text
                  x={gx}
                  y={gy + 2.3}
                  textAnchor="middle"
                  fill={textFill}
                  fontSize="6"
                  fontWeight="700"
                >
                  {label}
                </text>
                <title>
                  {g.name} · {g.role} ({g.landmark})
                </title>
              </g>
            );
          })}
        </svg>

        {/* Compact Blueprint Legend */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-full bg-[#26bfa6]" />
            13 Bars &amp; Cafés
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-sm bg-[#e87954]" />
            VIP &amp; CIP
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-sm bg-[#38bdf8]" />
            Tunnel &amp; Media
          </span>
        </div>
      </div>
    );
  }
);
