import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const ARENA_A = 18.5;
export const ARENA_B = 11.0;
export const AISLE_GAP = 0.055;

export type TierKey = 'court' | 'lower' | 'vip' | 'upper';
export type EventKey = 'bball' | 'concert';

export interface TierSpec {
  key: TierKey;
  sections: number;
  rows: number;
  per: number;
  d0: number;
  dd: number;
  y0: number;
  dy: number;
  color: number;
  accentHex: string;
  baseNumber?: number;
  prefix?: string;
}

export interface GateSpec {
  id: 'A' | 'B' | 'C' | 'D';
  name: string;
  role: string;
  landmark: string;
  serves: string;
  th: number;
}

export interface ArenaZoneSpec {
  id: string;
  label: string;
  shortLabel: string;
  category: 'vip' | 'dining' | 'backstage' | 'access';
  level: string;
  th: number;
  d: number;
  y: number;
  summary: string;
}

export interface SectionData {
  id: string;
  tier: TierKey;
  idx: number;
  th0: number;
  th1: number;
  mid: number;
  aisle: number;
  dm: number;
  center: THREE.Vector3;
  seats: SeatData[];
  blocked: boolean;
  gate: GateSpec;
}

export interface SeatData {
  i: number;
  tier: TierKey;
  secId: string;
  r: number;
  n: number;
  th: number;
  d: number;
  y: number;
  w: number;
  rot: number;
  pos: THREE.Vector3;
  eye: THREE.Vector3;
  sold: boolean;
  blocked: boolean;
  hasSpectator: boolean;
  price: number;
}

export interface EventSpec {
  key: EventKey;
  title: string;
  shortLabel: string;
  subtitle: string;
  venueLine: string;
  noun: string;
  seed: number;
  target: THREE.Vector3;
  tierNames: Record<TierKey, string>;
  closedGates: Array<GateSpec['id']>;
  price: Record<TierKey, (row: number) => number>;
  soldRate: Record<TierKey, number>;
  isSectionBlocked: (sec: SectionData) => boolean;
}

export interface SightlineReport {
  distanceMeters: number;
  elevationMeters: number;
  viewAngleDeg: number;
  clarityLabel: string;
  notes: string[];
}

export interface SavedTicket {
  ref: string;
  event: EventKey;
  eventTitle: string;
  eventSub: string;
  secId: string;
  tier: TierKey;
  tierName: string;
  row: number;
  seatNum: number;
  seatIndex: number;
  gateId: GateSpec['id'];
  price: number;
  holder: string;
  method: string;
  purchasedAt: string;
}

export const TIERS: Record<TierKey, TierSpec> = {
  court: {
    key: 'court',
    sections: 8,
    rows: 2,
    per: 10,
    d0: 2.4,
    dd: 1.05,
    y0: 0.28,
    dy: 0.2,
    color: 0xf5b938,
    accentHex: '#f5b938',
    prefix: 'C',
  },
  lower: {
    key: 'lower',
    sections: 12,
    rows: 12,
    per: 16,
    d0: 5.2,
    dd: 1.0,
    y0: 1.0,
    dy: 0.56,
    color: 0x26bfa6,
    accentHex: '#26bfa6',
    baseNumber: 100,
  },
  vip: {
    key: 'vip',
    sections: 8,
    rows: 2,
    per: 10,
    d0: 19.6,
    dd: 1.15,
    y0: 8.4,
    dy: 0.62,
    color: 0xe87954,
    accentHex: '#e87954',
    prefix: 'V',
  },
  upper: {
    key: 'upper',
    sections: 12,
    rows: 12,
    per: 22,
    d0: 22.5,
    dd: 0.98,
    y0: 11.1,
    dy: 0.84,
    color: 0x5c8ef2,
    accentHex: '#5c8ef2',
    baseNumber: 200,
  },
};

/**
 * Verified BK Arena segregated access gates around the Remera plaza
 */
export const GATES: GateSpec[] = [
  {
    id: 'A',
    name: 'Gate A',
    role: 'Main Public Entrance',
    landmark: 'KG 17 Ave Main Plaza',
    serves: 'Lower & Upper Public Concourses (North & West Bowls)',
    th: -Math.PI / 2,
  },
  {
    id: 'B',
    name: 'Gate B',
    role: 'VIP & CIP Hospitality Entrance',
    landmark: 'East VIP Drop-Off & CIP Core',
    serves: 'VIP Suites (V1–V8), CIP Event Lounge & Sponsor Lounge',
    th: 0,
  },
  {
    id: 'C',
    name: 'Gate C',
    role: 'South Bowl Public Entrance',
    landmark: 'Amahoro Stadium Walkway',
    serves: 'Lower & Upper Public Concourses (South & East Bowls)',
    th: Math.PI / 2,
  },
  {
    id: 'D',
    name: 'Gate D',
    role: 'Players, Artists & Media Access',
    landmark: 'Back-of-House & Press Bay',
    serves: '6 Dressing Rooms, Coaching Rooms, Media Center & Courtside Tunnel',
    th: Math.PI,
  },
];

/**
 * Verified architectural zones inside BK Arena (Yazgan Design Architecture / Summa blueprint)
 */
export const ARENA_ZONES: ArenaZoneSpec[] = [
  {
    id: 'vip-suites',
    label: 'Private VIP Hospitality Suites (V1–V8)',
    shortLabel: 'VIP Suites',
    category: 'vip',
    level: 'Mezzanine Level',
    th: -Math.PI / 4,
    d: 20.8,
    y: 9.8,
    summary:
      'Enclosed glass-fronted executive suites overlooking the arena bowl with plush seating and 5-star food & beverage service.',
  },
  {
    id: 'cip-lounge',
    label: 'CIP Event Space & Cocktail Lounge',
    shortLabel: 'CIP Lounge',
    category: 'vip',
    level: 'VIP Entrance Level · Gate B',
    th: 0,
    d: 21.0,
    y: 9.6,
    summary:
      'Adjacent to the Gate B VIP entrance; hosts 250+ guests for banquets, receptions, and pre-show cocktails.',
  },
  {
    id: 'sponsor-lounge',
    label: "Sponsor's Hospitality Lounge",
    shortLabel: "Sponsor's Lounge",
    category: 'vip',
    level: 'Mezzanine West Flank',
    th: Math.PI,
    d: 21.0,
    y: 9.6,
    summary:
      'Dedicated corporate hospitality lounge with private bar counter and elevated sightlines across the bowl.',
  },
  {
    id: 'concourse-dining',
    label: '13 Restaurants, Cafeterias & Drink Bars',
    shortLabel: 'Bars & Cafés (13)',
    category: 'dining',
    level: 'Lower & Upper Concourses',
    th: Math.PI / 2,
    d: 18.6,
    y: 8.4,
    summary:
      '13 cafeterias, food stalls, and beverage counters lining the Lower & Upper Public Concourses around all 4 sides.',
  },
  {
    id: 'player-tunnel',
    label: 'Player & Artist Tunnel · 6 Dressing Rooms',
    shortLabel: 'Players & Artists',
    category: 'backstage',
    level: 'Floor & Lower Back-of-House',
    th: -Math.PI * 0.85,
    d: 4.0,
    y: 1.4,
    summary:
      'Direct floor-level tunnel connecting to 6 team/artist dressing rooms, coaching staff rooms, and the Press Conference room.',
  },
  {
    id: 'media-zone',
    label: 'Press Conference Room & Media Broadcast',
    shortLabel: 'Media Center',
    category: 'backstage',
    level: 'Event Floor North-West',
    th: Math.PI * 0.85,
    d: 4.5,
    y: 1.5,
    summary:
      'Dedicated broadcast control rooms and post-game press conference zone linked to Gate D.',
  },
];

export const BK_ARENA_FACTS = {
  architect: 'Yazgan Design Architecture',
  contractor: 'Summa',
  capacity: '10,000 seats',
  landArea: '51,693 m²',
  builtArea: '28,620 m²',
  address: 'KG 17 Ave, Remera, Gasabo District, Kigali',
  facade: 'Double-skin Imigongo geometric aluminum shell over glazed concourses',
  directions: [
    {
      title: 'From Kigali International Airport (KGL)',
      detail: '10–15 min drive west along Airport Road (RN4) straight to Remera / KG 17 Ave.',
    },
    {
      title: 'From Downtown Kigali & Nyabugogo',
      detail: 'Head east via Kimihurura or Kacyiru toward Remera / Giporoso and turn onto KG 17 Ave.',
    },
    {
      title: 'Public Transit (Bus & Moto)',
      detail: 'Take any public bus or moto-taxi to Remera or Amahoro Stadium (2-min walk to Gate A/C).',
    },
    {
      title: 'Parking & Event-Day Protocol',
      detail: '600+ precinct bays beside Amahoro Stadium & Petit Stade. On major event nights, immediate perimeter access is reserved for VIP/CIP & accredited passes.',
    },
  ],
};

export const round50 = (n: number): number => Math.round(n / 50) * 50;

export const EVENTS: Record<EventKey, EventSpec> = {
  bball: {
    key: 'bball',
    title: 'Intebe P.O Hoops Night',
    shortLabel: 'Basketball',
    subtitle: 'Sat 20 Feb 2027 · 19:00',
    venueLine: 'Intebe P.O · Remera, Kigali',
    noun: 'center court',
    seed: 19,
    target: new THREE.Vector3(0, 1.35, 0),
    tierNames: {
      court: 'Courtside',
      lower: 'Lower Bowl',
      vip: 'VIP Suites',
      upper: 'Upper Bowl',
    },
    closedGates: [],
    price: {
      court: (r) => round50(48000 - r * 3500),
      lower: (r) => round50(19500 - r * 480),
      vip: (r) => round50(36000 - r * 2000),
      upper: (r) => round50(9000 - r * 180),
    },
    soldRate: {
      court: 0.56,
      lower: 0.42,
      vip: 0.48,
      upper: 0.28,
    },
    isSectionBlocked: () => false,
  },
  concert: {
    key: 'concert',
    title: 'Intebe P.O Live Tour',
    shortLabel: 'Concert',
    subtitle: 'Sat 27 Mar 2027 · 20:00',
    venueLine: 'Intebe P.O · End-Stage Blueprint',
    noun: 'the main stage',
    seed: 37,
    target: new THREE.Vector3(-12.2, 4.4, 0),
    tierNames: {
      court: 'Golden Circle',
      lower: 'Lower Bowl',
      vip: 'VIP Suites',
      upper: 'Upper Bowl',
    },
    closedGates: ['D'],
    price: {
      court: (r) => round50(72000 - r * 5000),
      lower: (r) => round50(42000 - r * 900),
      vip: (r) => round50(58000 - r * 3000),
      upper: (r) => round50(24000 - r * 420),
    },
    soldRate: {
      court: 0.62,
      lower: 0.46,
      vip: 0.54,
      upper: 0.31,
    },
    isSectionBlocked: (sec) => Math.abs(wrapAngle(sec.mid - Math.PI)) < 0.85,
  },
};

export function ellipsePos(th: number, d: number, y: number, out?: THREE.Vector3): THREE.Vector3 {
  const x = (ARENA_A + d) * Math.cos(th);
  const z = (ARENA_B + d) * Math.sin(th);
  if (out) {
    out.set(x, y, z);
    return out;
  }
  return new THREE.Vector3(x, y, z);
}

export function ellipseNormal(th: number, d: number): [number, number] {
  const nx = Math.cos(th) / (ARENA_A + d);
  const nz = Math.sin(th) / (ARENA_B + d);
  const len = Math.hypot(nx, nz) || 1;
  return [nx / len, nz / len];
}

export function wrapAngle(a: number): number {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatRwf(n: number): string {
  return `${Math.round(n).toLocaleString('en-US')} RWF`;
}

export function buildArenaBlueprint(): {
  seats: SeatData[];
  secs: Record<string, SectionData>;
  secList: SectionData[];
} {
  const seats: SeatData[] = [];
  const secs: Record<string, SectionData> = {};
  const secList: SectionData[] = [];

  (Object.keys(TIERS) as TierKey[]).forEach((tierKey) => {
    const T = TIERS[tierKey];
    const step = TAU / T.sections;

    for (let s = 0; s < T.sections; s++) {
      const id = T.prefix
        ? `${T.prefix}${s + 1}`
        : String((T.baseNumber ?? 100) + s + 1);
      const th0 = s * step + AISLE_GAP * 0.5;
      const th1 = (s + 1) * step - AISLE_GAP * 0.5;
      const mid = (th0 + th1) * 0.5;
      const dm = T.d0 + (T.rows * T.dd) * 0.5;
      const ym = T.y0 + (T.rows * T.dy) * 0.5;

      const sec: SectionData = {
        id,
        tier: tierKey,
        idx: s,
        th0,
        th1,
        mid,
        aisle: s * step,
        dm,
        center: ellipsePos(mid, dm, ym),
        seats: [],
        blocked: false,
        gate: GATES[0],
      };

      for (let r = 0; r < T.rows; r++) {
        for (let n = 0; n < T.per; n++) {
          const th = th0 + ((n + 0.5) / T.per) * (th1 - th0);
          const d = T.d0 + r * T.dd + T.dd * 0.5;
          const y = T.y0 + r * T.dy;
          const halfArc = (th1 - th0) / T.per * 0.5;
          const arcSpan = ellipsePos(th - halfArc, d, 0).distanceTo(
            ellipsePos(th + halfArc, d, 0)
          );
          const w = Math.min(0.76, Math.max(0.32, arcSpan * 0.84));
          const nrm = ellipseNormal(th, d);
          const rot = Math.atan2(-nrm[0], -nrm[1]);

          const seat: SeatData = {
            i: seats.length,
            tier: tierKey,
            secId: id,
            r,
            n,
            th,
            d,
            y,
            w,
            rot,
            pos: ellipsePos(th, d, y),
            eye: ellipsePos(th, d, y + 1.18),
            sold: false,
            blocked: false,
            hasSpectator: false,
            price: 0,
          };

          seats.push(seat);
          sec.seats.push(seat);
        }
      }

      secs[id] = sec;
      secList.push(sec);
    }
  });

  return { seats, secs, secList };
}

export function applyEventToBlueprint(
  eventKey: EventKey,
  secList: SectionData[],
  seats: SeatData[],
  secs: Record<string, SectionData>,
  bookedIndices: Set<number>
): void {
  const ev = EVENTS[eventKey];
  const rnd = mulberry32(ev.seed);

  secList.forEach((sec) => {
    sec.blocked = ev.isSectionBlocked(sec);
    if (sec.tier === 'vip') {
      // VIP Suite holders always enter via dedicated Gate B VIP & CIP Entrance
      sec.gate = GATES[1];
      return;
    }
    let bestDelta = 99;
    let bestGate = GATES[0];
    GATES.forEach((g) => {
      // Gate D is Back-of-House / Players, Artists & Media during events; public enters Gates A, B, or C
      if (g.id === 'D' || ev.closedGates.includes(g.id)) return;
      const diff = Math.abs(wrapAngle(sec.mid - g.th));
      if (diff < bestDelta) {
        bestDelta = diff;
        bestGate = g;
      }
    });
    sec.gate = bestGate;
  });

  seats.forEach((seat) => {
    const sec = secs[seat.secId];
    const roll = rnd();
    const specRoll = rnd();
    seat.blocked = sec.blocked;
    seat.sold = (!seat.blocked && roll < ev.soldRate[seat.tier]) || bookedIndices.has(seat.i);
    seat.hasSpectator = seat.sold && specRoll < 0.72;
    seat.price = ev.price[seat.tier](seat.r);
  });
}

export function computeSightline(seat: SeatData, eventKey: EventKey): SightlineReport {
  const ev = EVENTS[eventKey];
  const horiz = Math.hypot(seat.eye.x - ev.target.x, seat.eye.z - ev.target.z);
  const elev = Math.max(0.2, seat.eye.y - ev.target.y);
  const dist = Math.hypot(horiz, elev);
  const angle = Math.round((Math.atan2(elev, horiz) * 180) / Math.PI);

  let clarityLabel = 'Panoramic';
  if (seat.tier === 'court') clarityLabel = 'Front-Row Immersive';
  else if (seat.tier === 'vip') clarityLabel = 'VIP Suite Private Box';
  else if (seat.tier === 'lower' && seat.r < 6) clarityLabel = 'Prime Sideline';
  else if (seat.tier === 'lower') clarityLabel = 'Elevated Lower Bowl';
  else if (seat.r < 4) clarityLabel = 'Front Upper Balcony';

  const notes: string[] = [];
  if (seat.tier === 'vip') {
    notes.push('Private VIP suite terrace with lounge seating, 5-star catering & Gate B CIP access');
  } else if (seat.r === 0 && seat.tier === 'upper') {
    notes.push('Row 1 glass safety balustrade directly ahead with unobstructed sightline');
  } else if (seat.r === 0 && seat.tier === 'court') {
    notes.push('Unobstructed floor-level access with zero rows in front');
  } else {
    notes.push(`Raked ${seat.tier === 'upper' ? 'steep' : 'tiered'} sightline over Row ${seat.r}`);
  }

  const T = TIERS[seat.tier];
  if (seat.n === 0 || seat.n === T.per - 1) {
    notes.push('Aisle seat with fast access to concourse bars, cafeterias & restrooms');
  } else {
    notes.push(`${Math.min(seat.n, T.per - 1 - seat.n)} seats from radial aisle stairs`);
  }

  if (eventKey === 'bball') {
    const absCos = Math.abs(Math.cos(seat.th));
    notes.push(absCos < 0.45 ? 'Center-court sideline perspective' : 'Baseline / corner basket angle');
  } else {
    const angleFromStage = Math.abs(wrapAngle(seat.th));
    notes.push(angleFromStage < 0.7 ? 'Head-on center stage sightline' : 'Angled side-stage & IMAG screen view');
  }

  return {
    distanceMeters: Math.round(dist),
    elevationMeters: Number(seat.eye.y.toFixed(1)),
    viewAngleDeg: angle,
    clarityLabel,
    notes,
  };
}
