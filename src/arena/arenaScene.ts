import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ARENA_A,
  ARENA_B,
  ARENA_ZONES,
  EVENTS,
  EventKey,
  GATES,
  SectionData,
  SeatData,
  TAU,
  TIERS,
  applyEventToBlueprint,
  buildArenaBlueprint,
  ellipseNormal,
  ellipsePos,
  mulberry32,
  wrapAngle,
} from './blueprint';
import {
  buildSeatFrameGeometry,
  buildSeatShellGeometry,
  buildSpectatorGeometry,
} from './seatGeometry';
import {
  createConcertStageTextures,
  createConcourseGlassTexture,
  createImigongoTexture,
  createMapleCourtTextures,
  createRibbonTexture,
  createSpriteLabel,
} from './textures';

export type CameraMode = 'orbit' | 'fly' | 'seat' | 'walk';
export type SeatColorMode = 'authentic' | 'tiers';
export type RealViewPreset = 'exterior' | 'basketball' | 'vip' | 'concert';

export interface WalkHudState {
  active: boolean;
  caption: string;
  progress: number;
  fadeOpacity: number;
}

export interface ArenaCallbacks {
  onSelectSection: (secId: string) => void;
  onSelectSeat: (seat: SeatData) => void;
  onHoverSeat: (seat: SeatData | null, screenX: number, screenY: number) => void;
  onToast: (message: string) => void;
  onModeChange: (mode: CameraMode, areaOn: boolean) => void;
  onWalkProgress: (walk: WalkHudState) => void;
  onReady: () => void;
  onError: (msg: string) => void;
}

interface WalkPhase {
  caption: string;
  curve?: THREE.CatmullRomCurve3;
  settle?: boolean;
  dur: number;
}

interface WalkState {
  i: number;
  t: number;
  phases: WalkPhase[];
  total: number;
  look: THREE.Vector3;
  dir: THREE.Vector3;
  last: THREE.Vector3;
  seat: SeatData;
}

// Pre-allocated math helpers for zero-GC animation ticks
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _v3d = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const COLOR_PICK = 0xff3b6b;
const COLOR_SOLD = 0x243147;

function clamp(x: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, x));
}

function easeCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ArenaEngine {
  private container: HTMLElement;
  private callbacks: ArenaCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  public seats: SeatData[] = [];
  public secs: Record<string, SectionData> = {};
  public secList: SectionData[] = [];

  private eventKey: EventKey = 'bball';
  private activeSecId: string | null = null;
  private activeSeat: SeatData | null = null;
  private bookedIndices = new Set<number>();
  private showCrowd = true;
  private seatColorMode: SeatColorMode = 'authentic';
  private areaOn = false;
  private zoomLevel = 1; // 1 or 1.8 in seat view

  // Scene groups & instanced meshes
  private gBball = new THREE.Group();
  private gConcert = new THREE.Group();
  private gArea = new THREE.Group();
  private gRoof = new THREE.Group();
  private seatShellMesh!: THREE.InstancedMesh;
  private seatFrameMesh!: THREE.InstancedMesh;
  private seatPickProxy!: THREE.InstancedMesh;
  private spectatorMesh!: THREE.InstancedMesh;
  private beaconGroup = new THREE.Group();
  private beaconRing!: THREE.Mesh;
  private jumboGroup = new THREE.Group();
  private jumboCanvas!: HTMLCanvasElement;
  private jumboTex!: THREE.CanvasTexture;
  private ribbonTex!: THREE.CanvasTexture;
  private facadeTex!: THREE.CanvasTexture;
  private glassTex!: THREE.CanvasTexture;
  private gateDoors: Record<string, THREE.Mesh> = {};

  // Animated court/stage actors
  private bballBall: THREE.Mesh | null = null;
  private concertBeams: THREE.Mesh[] = [];

  // Camera state (smoothed current + input targets)
  private mode: CameraMode = 'orbit';
  private camPos = new THREE.Vector3();
  private camTgt = new THREE.Vector3();
  private orbit = {
    target: new THREE.Vector3(0, 5, 0),
    theta: 0.85,
    phi: 0.94,
    r: 124,
  };
  private orbitTarget = {
    target: new THREE.Vector3(0, 5, 0),
    theta: 0.85,
    phi: 0.94,
    r: 124,
  };
  private lk = { yaw: 0, pitch: 0, byaw: 0, bpitch: 0 };
  private lkTarget = { yaw: 0, pitch: 0 };
  private tween: {
    p0: THREE.Vector3;
    t0: THREE.Vector3;
    p1: THREE.Vector3;
    t1: THREE.Vector3;
    s: number;
    dur: number;
    done?: () => void;
  } | null = null;
  private walk: WalkState | null = null;
  private lastWalkHudEmit = 0;
  private lastWalkPhase = -1;
  private interacted = false;
  private reduceMotion = false;

  // Input state
  private ptrs = new Map<number, { x: number; y: number }>();
  private down: { x: number; y: number; t: number; moved: number } | null = null;
  private pinchD = 0;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private lastHoveredId: number | null = null;

  // Loop
  private rafId = 0;
  private timeoutId = 0;
  private lastTime = performance.now();
  private disposed = false;

  // Cleanup listeners
  private cleanupFns: Array<() => void> = [];

  constructor(container: HTMLElement, callbacks: ArenaCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.reduceMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const bp = buildArenaBlueprint();
    this.seats = bp.seats;
    this.secs = bp.secs;
    this.secList = bp.secList;

    this.initRendererAndScene();
    this.buildBowlAndArchitecture();
    this.buildSeatsAndSpectators();
    this.buildEvents();
    this.buildSurroundingPrecinct();
    this.bindEvents();

    this.applyEvent('bball', false);
    this.handleResize();

    if (this.camera.aspect < 0.92) {
      const portraitScale = clamp(0.95 / Math.max(0.46, this.camera.aspect), 1, 1.55);
      this.orbit.r = 124 * portraitScale;
      this.orbitTarget.r = this.orbit.r;
      this.orbit.target.y = -6;
      this.orbitTarget.target.y = -6;
    }

    this.computeOrbitPos(this.orbit, this.camPos);
    this.camTgt.copy(this.orbit.target);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTgt);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.callbacks.onReady();
    this.scheduleNextTick();
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = detectSoftwareGl();

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute(
      'aria-label',
      'Interactive 3D blueprint of Intebe P.O. Drag to rotate, scroll or pinch to zoom.'
    );
    this.container.appendChild(canvas);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 260, 1450);

    // Studio IBL reflections for realistic maple lacquer, glass balustrades, & brushed steel
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(54, 1, 0.15, 2200);

    // Raycaster strictly tests layer 1 (low-poly invisible seat bounding proxy)
    this.raycaster.layers.set(1);

    // 3-point stadium lighting rig (warm key + cool hemisphere + overhead arena rig)
    const hemi = new THREE.HemisphereLight(0xc7daff, 0x0b1120, 0.9);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.08);
    keyLight.position.set(35, 85, 28);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.42);
    rimLight.position.set(-45, 50, -35);
    this.scene.add(rimLight);

    const arenaLamp = new THREE.PointLight(0xffebd2, 1.2, 160, 1.35);
    arenaLamp.position.set(0, 27, 0);
    this.scene.add(arenaLamp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onError('3D graphics context paused. Restoring...');
    };
    const onContextRestored = () => {
      this.renderer.setSize(
        this.container.clientWidth,
        this.container.clientHeight,
        false
      );
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    this.cleanupFns.push(() => {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
    });
  }

  private sweepRing(
    pts: Array<[number, number]>,
    cols: THREE.Color[],
    seg = 96,
    roughness = 0.78,
    metalness = 0.08
  ): THREE.Mesh {
    const pos: number[] = [];
    const col: number[] = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const p = pts[k];
      const q = pts[k + 1];
      const c = cols[k];
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * TAU;
        const a1 = ((i + 1) / seg) * TAU;
        const v = [
          ellipsePos(a0, p[0], p[1]),
          ellipsePos(a1, p[0], p[1]),
          ellipsePos(a1, q[0], q[1]),
          ellipsePos(a0, q[0], q[1]),
        ];
        [0, 1, 2, 0, 2, 3].forEach((j) => {
          pos.push(v[j].x, v[j].y, v[j].z);
          col.push(c.r, c.g, c.b);
        });
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness,
        metalness,
        side: THREE.DoubleSide,
      })
    );
  }

  private buildBowlAndArchitecture(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const prof: Array<[number, number]> = [[0, 0]];
    const pc: THREE.Color[] = [];

    const addPt = (d: number, y: number, hex: number) => {
      const last = prof[prof.length - 1];
      if (Math.abs(last[0] - d) < 1e-4 && Math.abs(last[1] - y) < 1e-4) return;
      prof.push([d, y]);
      pc.push(new THREE.Color(hex));
    };

    const addTier = (
      T: typeof TIERS.lower,
      treadHex: number,
      riserHex: number
    ) => {
      for (let i = 0; i < T.rows; i++) {
        const d = T.d0 + i * T.dd;
        const y = T.y0 + i * T.dy;
        addPt(d, y - T.dy, riserHex);
        addPt(d, y, riserHex);
        addPt(d + T.dd, y, treadHex);
      }
    };

    addPt(2.1, 0, 0x0b1220);
    addTier(TIERS.court, 0x1a263d, 0x11192b);
    addPt(5.0, 0.72, 0x142136);
    addTier(TIERS.lower, 0x15293f, 0x0e1d2e);

    // Mid-bowl Concourse Promenade
    addPt(19.4, 7.72, 0x20314b);
    addPt(19.6, 8.38, 0x172236);

    // VIP Suites & Balcony Ring
    addTier(TIERS.vip, 0x232d42, 0x151d2e);
    addPt(22.4, 10.95, 0x121928);

    // Upper Bowl
    addTier(TIERS.upper, 0x18243c, 0x0f182a);
    addPt(35.8, 21.18, 0x131d32);
    addPt(36.2, 23.6, 0x0e1524);

    const bowlMesh = this.sweepRing(prof, pc, 96, 0.82, 0.06);
    this.scene.add(bowlMesh);

    // Ground & Forecourt Plaza
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1900, 48),
      new THREE.MeshStandardMaterial({ color: 0x08101e, roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    this.scene.add(ground);

    const plaza = this.sweepRing(
      [
        [36.3, 0.03],
        [56, 0.03],
      ],
      [new THREE.Color(0x152238)],
      96,
      0.88,
      0.04
    );
    this.scene.add(plaza);

    // Double-Skin Exterior Facade (Inner Warm-Lit Glazed Curtain Wall + Outer Cutout Imigongo Screen)
    this.glassTex = createConcourseGlassTexture(maxAniso);
    this.facadeTex = createImigongoTexture(maxAniso);
    const seg = 96;
    const buildDrum = (d: number, H: number, rep: number) => {
      const pos: number[] = [];
      const uv: number[] = [];
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * TAU;
        const a1 = ((i + 1) / seg) * TAU;
        const p = [
          ellipsePos(a0, d, 0),
          ellipsePos(a1, d, 0),
          ellipsePos(a1, d, H),
          ellipsePos(a0, d, H),
        ];
        const u0 = (i / seg) * rep;
        const u1 = ((i + 1) / seg) * rep;
        const uvs = [
          [u0, 0],
          [u1, 0],
          [u1, 1],
          [u0, 1],
        ];
        [0, 1, 2, 0, 2, 3].forEach((j) => {
          pos.push(p[j].x, p[j].y, p[j].z);
          uv.push(uvs[j][0], uvs[j][1]);
        });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    };

    const innerGlass = new THREE.Mesh(
      buildDrum(35.6, 23.4, 56),
      new THREE.MeshStandardMaterial({
        map: this.glassTex,
        emissiveMap: this.glassTex,
        emissive: new THREE.Color(0xffb547),
        emissiveIntensity: 0.72,
        roughness: 0.2,
        metalness: 0.35,
        side: THREE.DoubleSide,
      })
    );
    this.scene.add(innerGlass);

    const outerImigongo = new THREE.Mesh(
      buildDrum(36.35, 23.8, 72),
      new THREE.MeshStandardMaterial({
        map: this.facadeTex,
        alphaTest: 0.42,
        roughness: 0.48,
        metalness: 0.55,
        side: THREE.DoubleSide,
      })
    );
    this.scene.add(outerImigongo);

    // Overhanging perforated roof crown ring (signature BK Arena eave)
    const crownOverhang = this.sweepRing(
      [
        [36.2, 23.85],
        [39.0, 24.3],
      ],
      [new THREE.Color(0x28354f)],
      96,
      0.45,
      0.65
    );
    this.scene.add(crownOverhang);

    // Main Entrance Illuminated "INTEBE P.O" Marquee at Gate A
    const marquee = createSpriteLabel('INTEBE P.O', {
      bg: '#0b1222',
      border: '#f5b938',
      color: '#ffffff',
      w: 11.5,
      size: 62,
      wide: true,
    });
    marquee.position.copy(ellipsePos(-Math.PI / 2, 39.2, 5.8));
    this.scene.add(marquee);

    // 360-degree Mezzanine LED Ribbon Board (above VIP suites)
    this.ribbonTex = createRibbonTexture(maxAniso, EVENTS.bball.title);
    const rPos: number[] = [];
    const rUv: number[] = [];
    const rSeg = 96;
    for (let i = 0; i < rSeg; i++) {
      const a0 = (i / rSeg) * TAU;
      const a1 = ((i + 1) / rSeg) * TAU;
      const p = [
        ellipsePos(a0, 22.15, 9.72),
        ellipsePos(a1, 22.15, 9.72),
        ellipsePos(a1, 22.15, 10.75),
        ellipsePos(a0, 22.15, 10.75),
      ];
      const u0 = i / rSeg;
      const u1 = (i + 1) / rSeg;
      const uvs = [
        [u0, 0],
        [u1, 0],
        [u1, 1],
        [u0, 1],
      ];
      [0, 1, 2, 0, 2, 3].forEach((j) => {
        rPos.push(p[j].x, p[j].y, p[j].z);
        rUv.push(uvs[j][0], uvs[j][1]);
      });
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    rGeo.computeVertexNormals();
    const ribbonMesh = new THREE.Mesh(
      rGeo,
      new THREE.MeshBasicMaterial({
        map: this.ribbonTex,
        side: THREE.DoubleSide,
      })
    );
    this.scene.add(ribbonMesh);

    // Tempered Glass Balustrades & Brushed Aluminum Top Rails (VIP Front & Upper Bowl Front)
    this.buildBalustrade(19.48, 8.38, 1.02);
    this.buildBalustrade(22.36, 11.08, 1.02);

    // VIP Hospitality Suites (V1-V8), CIP Event Lounge, Sponsor Lounge, & 13 Concourse F&B Bars
    this.buildHospitalityAndConcourseDetails();

    // Radial Aisle Steps, Illuminated Step Markers, & Handrails
    this.buildAislesAndVomitories();

    // Architectural Roof Truss Ring, Radial Ribs, & Center-Hung Jumbotron
    this.buildRoofAndJumbotron();

    // 4 Segregated BK Arena Gate Portals (Public A & C, VIP/CIP B, Players/Artists/Media D)
    GATES.forEach((g) => {
      const nrm = ellipseNormal(g.th, 36.2);
      const pos = ellipsePos(g.th, 36.4, 2.2);
      const isVip = g.id === 'B';
      const isBackstage = g.id === 'D';
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 4.4, 0.7),
        new THREE.MeshStandardMaterial({
          color: isVip ? 0xe87954 : isBackstage ? 0x38bdf8 : 0xf5b938,
          emissive: isVip ? 0x42190c : isBackstage ? 0x0b2942 : 0x3b2904,
          roughness: 0.35,
          metalness: 0.4,
        })
      );
      door.position.copy(pos);
      door.rotation.y = Math.atan2(nrm[0], nrm[1]);
      this.scene.add(door);
      this.gateDoors[g.id] = door;

      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.35, 3.2),
        new THREE.MeshStandardMaterial({
          color: 0x1c2942,
          roughness: 0.35,
          metalness: 0.7,
        })
      );
      const cPos = ellipsePos(g.th, 37.6, 4.6);
      canopy.position.copy(cPos);
      canopy.rotation.y = Math.atan2(nrm[0], nrm[1]);
      this.scene.add(canopy);

      const badgeColor = isVip ? '#e87954' : isBackstage ? '#38bdf8' : '#f5b938';
      const gateTag = isVip
        ? `GATE B · VIP & CIP`
        : isBackstage
        ? `GATE D · PLAYERS & MEDIA`
        : `GATE ${g.id} · PUBLIC`;
      const lb = createSpriteLabel(gateTag, {
        bg: '#0b1322',
        border: badgeColor,
        color: badgeColor,
        w: 10.4,
        size: 38,
        wide: true,
      });
      lb.position.copy(ellipsePos(g.th, 37.5, 6.8));
      this.scene.add(lb);
    });

    // Section Number Markers
    this.secList.forEach((sec) => {
      const T = TIERS[sec.tier];
      const d =
        sec.tier === 'court'
          ? 1.9
          : sec.tier === 'vip'
          ? T.d0 + T.rows * T.dd + 0.5
          : T.d0 + T.rows * T.dd + 0.65;
      const y =
        sec.tier === 'court'
          ? 1.3
          : T.y0 + T.rows * T.dy + 1.25;
      const lb = createSpriteLabel(sec.id, {
        color: sec.tier === 'vip' ? '#f9b199' : '#d8e6ff',
        w: sec.tier === 'court' || sec.tier === 'vip' ? 2.8 : 4.2,
        size: 66,
      });
      lb.position.copy(ellipsePos(sec.mid, d, y));
      this.scene.add(lb);
    });

    // Selected Seat 3D Beacon
    const beaconMat = new THREE.MeshStandardMaterial({
      color: COLOR_PICK,
      emissive: 0x9e183d,
      roughness: 0.25,
    });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 8), beaconMat);
    pole.position.y = 3.2;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), beaconMat);
    orb.position.y = 6.5;
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.7, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf5b938,
        side: THREE.DoubleSide,
      })
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.08;
    this.beaconGroup.add(pole, orb, this.beaconRing);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
  }

  private buildBalustrade(d: number, yBase: number, height: number): void {
    const seg = 84;
    const pos: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU;
      const a1 = ((i + 1) / seg) * TAU;
      const p = [
        ellipsePos(a0, d, yBase),
        ellipsePos(a1, d, yBase),
        ellipsePos(a1, d, yBase + height),
        ellipsePos(a0, d, yBase + height),
      ];
      [0, 1, 2, 0, 2, 3].forEach((j) => pos.push(p[j].x, p[j].y, p[j].z));
    }
    const glassGeo = new THREE.BufferGeometry();
    glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    glassGeo.computeVertexNormals();
    const glass = new THREE.Mesh(
      glassGeo,
      new THREE.MeshStandardMaterial({
        color: 0x9fd0ff,
        transparent: true,
        opacity: 0.22,
        roughness: 0.12,
        metalness: 0.15,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    glass.renderOrder = 4;
    this.scene.add(glass);

    // Top brushed aluminum handrail tube
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= seg; i++) {
      railPts.push(ellipsePos((i / seg) * TAU, d, yBase + height + 0.03));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts, true);
    const railGeo = new THREE.TubeGeometry(railCurve, 84, 0.055, 5, true);
    const rail = new THREE.Mesh(
      railGeo,
      new THREE.MeshStandardMaterial({
        color: 0xc2ccd9,
        metalness: 0.85,
        roughness: 0.22,
      })
    );
    this.scene.add(rail);
  }

  private buildHospitalityAndConcourseDetails(): void {
    // 1. VIP Suites (V1-V8): glass suite dividers, warm back counters & cove strips
    const divMat = new THREE.MeshStandardMaterial({
      color: 0x9fd0ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.15,
      metalness: 0.25,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const suiteDividerIm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 1.55, 2.35),
      divMat,
      8
    );
    const suiteCounterIm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.4, 0.92, 0.65),
      new THREE.MeshStandardMaterial({
        color: 0x2a1d19,
        roughness: 0.38,
        metalness: 0.25,
      }),
      8
    );
    const suiteCoveIm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.4, 0.12, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xf5b938 }),
      8
    );

    for (let s = 0; s < 8; s++) {
      const divTh = (s * TAU) / 8;
      const dn = ellipseNormal(divTh, 20.6);
      const dyaw = Math.atan2(-dn[0], -dn[1]);
      ellipsePos(divTh, 20.75, 9.25, _v3a);
      _euler.set(0, dyaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_v3a, _quat, _scale);
      suiteDividerIm.setMatrixAt(s, _mat4);

      const midTh = ((s + 0.5) * TAU) / 8;
      const mn = ellipseNormal(midTh, 21.75);
      const myaw = Math.atan2(-mn[0], -mn[1]);
      _euler.set(0, myaw, 0);
      _quat.setFromEuler(_euler);

      ellipsePos(midTh, 21.72, 9.35, _v3a);
      _mat4.compose(_v3a, _quat, _scale);
      suiteCounterIm.setMatrixAt(s, _mat4);

      ellipsePos(midTh, 21.65, 10.65, _v3a);
      _mat4.compose(_v3a, _quat, _scale);
      suiteCoveIm.setMatrixAt(s, _mat4);
    }
    suiteDividerIm.instanceMatrix.needsUpdate = true;
    suiteCounterIm.instanceMatrix.needsUpdate = true;
    suiteCoveIm.instanceMatrix.needsUpdate = true;
    this.scene.add(suiteDividerIm, suiteCounterIm, suiteCoveIm);

    // CIP Event Space (East Gate B Mezzanine) & Sponsor's Lounge (West Mezzanine) portals
    const cipPortal = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 2.2, 6.2),
      new THREE.MeshStandardMaterial({
        color: 0xffd27d,
        emissive: 0x995b0d,
        roughness: 0.28,
        metalness: 0.4,
      })
    );
    cipPortal.position.copy(ellipsePos(0, 21.95, 9.6));
    this.scene.add(cipPortal);

    const cipLabel = createSpriteLabel('CIP LOUNGE', {
      bg: '#160e08',
      border: '#e87954',
      color: '#ffd27d',
      w: 5.0,
      size: 46,
      wide: true,
    });
    cipLabel.position.copy(ellipsePos(0, 21.2, 11.4));
    this.scene.add(cipLabel);

    const sponsorPortal = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 2.2, 5.4),
      new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0x1e3a8a,
        roughness: 0.28,
        metalness: 0.4,
      })
    );
    sponsorPortal.position.copy(ellipsePos(Math.PI, 21.95, 9.6));
    this.scene.add(sponsorPortal);

    const sponsorLabel = createSpriteLabel("SPONSOR'S LOUNGE", {
      bg: '#0b1322',
      border: '#5c8ef2',
      color: '#bfdbfe',
      w: 6.2,
      size: 40,
      wide: true,
    });
    sponsorLabel.position.copy(ellipsePos(Math.PI, 21.2, 11.4));
    this.scene.add(sponsorLabel);

    // 2. 13 Restaurants, Cafeterias & Drink Bars lining the Mid-Bowl Public Concourse
    const barCount = 13;
    const barBaseIm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.5, 1.0, 0.85),
      new THREE.MeshStandardMaterial({
        color: 0x162238,
        roughness: 0.45,
        metalness: 0.3,
      }),
      barCount
    );
    const barCanopyIm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.6, 0.22, 0.95),
      new THREE.MeshBasicMaterial({ color: 0xf5b938 }),
      barCount
    );
    for (let i = 0; i < barCount; i++) {
      // Offset away from the 12 radial aisle angles
      const th = ((i + 0.42) / barCount) * TAU;
      const nrm = ellipseNormal(th, 18.6);
      const yaw = Math.atan2(-nrm[0], -nrm[1]);
      _euler.set(0, yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);

      ellipsePos(th, 18.75, 8.22, _v3a);
      _mat4.compose(_v3a, _quat, _scale);
      barBaseIm.setMatrixAt(i, _mat4);

      ellipsePos(th, 18.75, 9.12, _v3a);
      _mat4.compose(_v3a, _quat, _scale);
      barCanopyIm.setMatrixAt(i, _mat4);
    }
    barBaseIm.instanceMatrix.needsUpdate = true;
    barCanopyIm.instanceMatrix.needsUpdate = true;
    this.scene.add(barBaseIm, barCanopyIm);

    // Key Concourse Bar & Café Signposts
    [Math.PI / 2, -Math.PI / 2].forEach((th, idx) => {
      const barTag = createSpriteLabel(idx === 0 ? 'CAFÉ & BARS' : 'FOOD & DRINKS', {
        bg: '#0b1222',
        border: '#26bfa6',
        color: '#a7f3d0',
        w: 4.8,
        size: 40,
        wide: true,
      });
      barTag.position.copy(ellipsePos(th + 0.16, 18.5, 9.75));
      this.scene.add(barTag);
    });

    // 3. Player & Artist Tunnel (links to 6 Dressing Rooms & Coaches' Rooms) + Media Zone
    const tunnelTh = -Math.PI * 0.875;
    const tn = ellipseNormal(tunnelTh, 2.2);
    const tyaw = Math.atan2(-tn[0], -tn[1]);

    const tunnelGroup = new THREE.Group();
    const tunnelFrame = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.5, 1.4),
      new THREE.MeshStandardMaterial({
        color: 0x050912,
        emissive: 0x0f1b30,
        roughness: 0.85,
      })
    );
    const tunnelArch = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.18, 1.5),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    tunnelArch.position.y = 1.28;
    tunnelGroup.add(tunnelFrame, tunnelArch);
    tunnelGroup.position.copy(ellipsePos(tunnelTh, 2.2, 1.25));
    tunnelGroup.rotation.y = tyaw;
    this.scene.add(tunnelGroup);

    const tunnelLabel = createSpriteLabel('PLAYER & ARTIST TUNNEL', {
      bg: '#0b1222',
      border: '#38bdf8',
      color: '#bae6fd',
      w: 5.4,
      size: 36,
      wide: true,
    });
    tunnelLabel.position.copy(ellipsePos(tunnelTh, 2.4, 3.25));
    this.scene.add(tunnelLabel);

    // Media & Press Broadcast Zone (North-West floor apron leading to Gate D)
    const mediaTh = Math.PI * 0.875;
    const mn = ellipseNormal(mediaTh, 2.0);
    const mediaDesk = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.95, 0.85),
      new THREE.MeshStandardMaterial({
        color: 0x101c33,
        emissive: 0x172554,
        roughness: 0.4,
      })
    );
    mediaDesk.position.copy(ellipsePos(mediaTh, 2.0, 0.48));
    mediaDesk.rotation.y = Math.atan2(-mn[0], -mn[1]);
    this.scene.add(mediaDesk);

    const mediaLabel = createSpriteLabel('PRESS & MEDIA ZONE', {
      bg: '#0b1222',
      border: '#94a3b8',
      color: '#e2e8f0',
      w: 4.8,
      size: 38,
      wide: true,
    });
    mediaLabel.position.copy(ellipsePos(mediaTh, 2.2, 2.2));
    this.scene.add(mediaLabel);
  }

  private buildAislesAndVomitories(): void {
    // 12 radial aisle stairways across Lower & Upper bowls with amber step lights + rails
    const aisleAngles: number[] = [];
    for (let s = 0; s < 12; s++) {
      aisleAngles.push((s * TAU) / 12);
    }

    const stepCount = aisleAngles.length * (12 * 2 + 12 * 2);
    const stepGeo = new THREE.BoxGeometry(0.95, 0.06, 0.42);
    const stepMat = new THREE.MeshStandardMaterial({
      color: 0xf5b938,
      emissive: 0x8a5b08,
      roughness: 0.4,
    });
    const stepIm = new THREE.InstancedMesh(stepGeo, stepMat, stepCount);
    stepIm.frustumCulled = false;

    const railCount = aisleAngles.length * 2;
    const railGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xbac6d8,
      metalness: 0.85,
      roughness: 0.25,
    });
    const railIm = new THREE.InstancedMesh(railGeo, railMat, railCount);
    railIm.frustumCulled = false;

    let si = 0;
    let ri = 0;

    aisleAngles.forEach((th) => {
      const nrm = ellipseNormal(th, 12);
      const yaw = Math.atan2(-nrm[0], -nrm[1]);

      // Lower bowl steps (2 steps per row)
      for (let r = 0; r < TIERS.lower.rows; r++) {
        for (let sub = 0; sub < 2; sub++) {
          const d = TIERS.lower.d0 + (r + sub * 0.5) * TIERS.lower.dd + 0.15;
          const y = TIERS.lower.y0 + (r + sub * 0.5) * TIERS.lower.dy + 0.03;
          ellipsePos(th, d, y, _v3a);
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _scale.set(1, 1, 1);
          _mat4.compose(_v3a, _quat, _scale);
          stepIm.setMatrixAt(si++, _mat4);
        }
      }

      // Upper bowl steps (2 steps per row)
      for (let r = 0; r < TIERS.upper.rows; r++) {
        for (let sub = 0; sub < 2; sub++) {
          const d = TIERS.upper.d0 + (r + sub * 0.5) * TIERS.upper.dd + 0.15;
          const y = TIERS.upper.y0 + (r + sub * 0.5) * TIERS.upper.dy + 0.03;
          ellipsePos(th, d, y, _v3a);
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _scale.set(1, 1, 1);
          _mat4.compose(_v3a, _quat, _scale);
          stepIm.setMatrixAt(si++, _mat4);
        }
      }

      // Handrail along Lower & Upper aisle
      [TIERS.lower, TIERS.upper].forEach((T) => {
        const p0 = ellipsePos(th, T.d0 + 0.3, T.y0 + 0.9);
        const p1 = ellipsePos(
          th,
          T.d0 + T.rows * T.dd - 0.3,
          T.y0 + T.rows * T.dy + 0.9
        );
        const mid = _v3a.copy(p0).add(p1).multiplyScalar(0.5);
        const dir = _v3b.copy(p1).sub(p0);
        const len = dir.length();
        dir.normalize();
        _quat.setFromUnitVectors(_v3c.set(0, 1, 0), dir);
        _scale.set(1, len, 1);
        _mat4.compose(mid, _quat, _scale);
        railIm.setMatrixAt(ri++, _mat4);
      });

      // Vomitory Tunnel Portal at mid-bowl concourse
      const vomPos = ellipsePos(th + TAU / 24, 18.8, 8.75);
      const vnrm = ellipseNormal(th + TAU / 24, 18.8);
      const vom = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 2.2, 1.4),
        new THREE.MeshStandardMaterial({
          color: 0x060a13,
          emissive: 0x142138,
          roughness: 0.9,
        })
      );
      vom.position.copy(vomPos);
      vom.rotation.y = Math.atan2(-vnrm[0], -vnrm[1]);
      this.scene.add(vom);
    });

    stepIm.count = si;
    stepIm.instanceMatrix.needsUpdate = true;
    railIm.count = ri;
    railIm.instanceMatrix.needsUpdate = true;
    this.scene.add(stepIm, railIm);
  }

  private buildRoofAndJumbotron(): void {
    this.scene.add(this.gRoof);

    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x2c3954,
      metalness: 0.82,
      roughness: 0.32,
    });

    // Outer compression ring & inner tension ring trusses
    const outerPts: THREE.Vector3[] = [];
    const innerPts: THREE.Vector3[] = [];
    const seg = 48;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU;
      outerPts.push(ellipsePos(a, 35.5, 24.4));
      innerPts.push(ellipsePos(a, 13.0, 28.4));
    }
    const outerRing = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outerPts, true), 96, 0.38, 6, true),
      trussMat
    );
    const innerRing = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerPts, true), 64, 0.28, 6, true),
      trussMat
    );
    this.gRoof.add(outerRing, innerRing);

    // 12 radial steel roof ribs + stadium floodlight fixtures
    const floodMat = new THREE.MeshBasicMaterial({ color: 0xfff3db });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const pOut = ellipsePos(a, 35.5, 24.4);
      const pIn = ellipsePos(a, 13.0, 28.4);
      const curve = new THREE.CatmullRomCurve3([
        pOut,
        ellipsePos(a, 24.0, 27.6),
        pIn,
      ]);
      const rib = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 12, 0.22, 5, false),
        trussMat
      );
      this.gRoof.add(rib);

      // Floodlight pod on inner ring
      const pod = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.6), floodMat);
      pod.position.copy(pIn).add(new THREE.Vector3(0, -0.5, 0));
      pod.lookAt(0, 0, 0);
      this.gRoof.add(pod);
    }

    // Center-hung 4-sided Jumbotron + suspension cables
    this.jumboCanvas = document.createElement('canvas');
    this.jumboCanvas.width = 1024;
    this.jumboCanvas.height = 320;
    this.jumboTex = new THREE.CanvasTexture(this.jumboCanvas);
    this.jumboTex.colorSpace = THREE.SRGBColorSpace;
    this.jumboTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const screenMat = new THREE.MeshBasicMaterial({ map: this.jumboTex });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0d1526,
      metalness: 0.75,
      roughness: 0.35,
    });
    const jBox = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 3.8, 9.6),
      [screenMat, screenMat, frameMat, frameMat, screenMat, screenMat]
    );
    this.jumboGroup.add(jBox);

    const lowerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.2, 0.65, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf5b938, side: THREE.DoubleSide })
    );
    lowerRing.position.y = -2.35;
    this.jumboGroup.add(lowerRing);

    const upperCap = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 0.45, 10.2),
      frameMat
    );
    upperCap.position.y = 2.15;
    this.jumboGroup.add(upperCap);

    // 4 steel suspension cables up to ceiling
    [
      [-3.5, -3.5],
      [3.5, -3.5],
      [-3.5, 3.5],
      [3.5, 3.5],
    ].forEach(([cx, cz]) => {
      const cable = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 10, 5),
        trussMat
      );
      cable.position.set(cx, 7.1, cz);
      this.jumboGroup.add(cable);
    });

    this.jumboGroup.position.set(0, 25.4, 0);
    this.scene.add(this.jumboGroup);
  }

  private buildSeatsAndSpectators(): void {
    const shellGeo = buildSeatShellGeometry();
    const frameGeo = buildSeatFrameGeometry();
    const specGeo = buildSpectatorGeometry();
    const pickGeo = new THREE.BoxGeometry(0.95, 1.0, 0.85);
    pickGeo.translate(0, 0.5, 0);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.12,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1b2436,
      roughness: 0.32,
      metalness: 0.82,
    });
    const specMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
    });
    const pickMat = new THREE.MeshBasicMaterial();

    const count = this.seats.length;
    this.seatShellMesh = new THREE.InstancedMesh(shellGeo, shellMat, count);
    this.seatFrameMesh = new THREE.InstancedMesh(frameGeo, frameMat, count);
    this.spectatorMesh = new THREE.InstancedMesh(specGeo, specMat, count);
    this.seatPickProxy = new THREE.InstancedMesh(pickGeo, pickMat, count);
    // Layer 1 is invisible to the camera (layer 0) but queried by Raycaster for O(1)-box picking
    this.seatPickProxy.layers.set(1);

    this.seatShellMesh.frustumCulled = false;
    this.seatFrameMesh.frustumCulled = false;
    this.spectatorMesh.frustumCulled = false;
    this.seatPickProxy.frustumCulled = false;

    const specPalette = [
      0x1e293b, 0x334155, 0x7c2d12, 0x1e3a8a, 0x0f766e, 0x991b1b, 0xb45309,
      0x4c1d95,
    ];
    const rnd = mulberry32(808);

    this.seats.forEach((s) => {
      const depthScale = s.tier === 'court' || s.tier === 'vip' ? 1.15 : 0.95;
      const heightScale = s.tier === 'court' || s.tier === 'vip' ? 1.08 : 0.95;
      _euler.set(0, s.rot, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s.w, heightScale, depthScale);
      _mat4.compose(s.pos, _quat, _scale);

      this.seatShellMesh.setMatrixAt(s.i, _mat4);
      this.seatFrameMesh.setMatrixAt(s.i, _mat4);
      this.seatPickProxy.setMatrixAt(s.i, _mat4);
      this.seatShellMesh.setColorAt(s.i, _color.setHex(0xffffff));

      // Spectator color tint
      const sc = specPalette[Math.floor(rnd() * specPalette.length)];
      this.spectatorMesh.setColorAt(s.i, _color.setHex(sc));
    });

    this.seatShellMesh.instanceMatrix.needsUpdate = true;
    this.seatFrameMesh.instanceMatrix.needsUpdate = true;
    this.seatPickProxy.instanceMatrix.needsUpdate = true;
    this.seatPickProxy.computeBoundingSphere();
    if (this.spectatorMesh.instanceColor) {
      this.spectatorMesh.instanceColor.needsUpdate = true;
    }

    this.scene.add(
      this.seatFrameMesh,
      this.seatShellMesh,
      this.spectatorMesh,
      this.seatPickProxy
    );
  }

  private buildEvents(): void {
    this.scene.add(this.gBball, this.gConcert);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // -------- BASKETBALL NIGHT --------
    const courtTex = createMapleCourtTextures(maxAniso);
    const courtFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 15.6),
      new THREE.MeshStandardMaterial({
        map: courtTex.map,
        roughnessMap: courtTex.roughnessMap,
        roughness: 0.24,
        metalness: 0.06,
      })
    );
    courtFloor.rotation.x = -Math.PI / 2;
    courtFloor.position.y = 0.02;
    this.gBball.add(courtFloor);

    // Detailed Basketball Stanchions (6-part assembly)
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x26344d,
      metalness: 0.72,
      roughness: 0.3,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x13284a,
      roughness: 0.75,
    });
    const glassBoardMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.1,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.35,
      metalness: 0.5,
    });
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      wireframe: true,
    });

    [-1, 1].forEach((side) => {
      const stanchion = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.1), padMat);
      base.position.set(side * 14.3, 0.45, 0);

      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.32), steelMat);
      mast.position.set(side * 13.8, 1.9, 0);

      const boom = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.22), steelMat);
      boom.position.set(side * 12.85, 3.5, 0);

      const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.08, 1.82), glassBoardMat);
      board.position.set(side * 11.85, 3.48, 0);

      // White shooter square frame on backboard
      const boardRim = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 1.12, 1.86),
        new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true })
      );
      boardRim.position.copy(board.position);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 8, 22), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(side * 11.55, 3.05, 0);

      const net = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.13, 0.42, 10, 2, true),
        netMat
      );
      net.position.set(side * 11.55, 2.82, 0);

      const shotClock = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.45, 0.65),
        new THREE.MeshBasicMaterial({ color: 0x111827 })
      );
      shotClock.position.set(side * 11.85, 4.28, 0);

      stanchion.add(base, mast, boom, board, boardRim, rim, net, shotClock);
      this.gBball.add(stanchion);
    });

    // Scorer's Table & LED Ad Board + Team Benches along North sideline
    const scorerTable = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.85, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x101c33,
        emissive: 0x261a04,
        roughness: 0.4,
      })
    );
    scorerTable.position.set(0, 0.42, -7.8);
    this.gBball.add(scorerTable);

    [-6.6, 6.6].forEach((bx, idx) => {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.45, 0.7),
        new THREE.MeshStandardMaterial({
          color: idx === 0 ? 0x1e3a8a : 0x92400e,
          roughness: 0.6,
        })
      );
      bench.position.set(bx, 0.25, -7.9);
      this.gBball.add(bench);
    });

    // 10 Players on court + animated basketball
    const playerPositions: Array<[number, number, number]> = [
      [-8.5, -1.8, 0xf5b938],
      [-7.2, 2.1, 0xf5b938],
      [-3.5, 0.2, 0xf5b938],
      [-5.1, -3.4, 0xf5b938],
      [1.8, 2.6, 0xf5b938],
      [-9.2, -1.2, 0x26bfa6],
      [-7.9, 1.5, 0x26bfa6],
      [-4.2, 0.6, 0x26bfa6],
      [-5.8, -2.9, 0x26bfa6],
      [0.6, 1.9, 0x26bfa6],
    ];
    const contactShadowGeo = new THREE.CircleGeometry(0.32, 10);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      color: 0x050811,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    playerPositions.forEach(([px, pz, col]) => {
      const player = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 1.35, 8),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      body.position.y = 0.85;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.7 })
      );
      head.position.y = 1.66;
      const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      player.add(body, head, shadow);
      player.position.set(px, 0.02, pz);
      this.gBball.add(player);
    });

    this.bballBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
    );
    this.bballBall.position.set(-4, 2.2, 0.2);
    this.gBball.add(this.bballBall);

    // -------- CONCERT NIGHT --------
    const cTex = createConcertStageTextures(maxAniso);
    const cFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 15.6),
      new THREE.MeshStandardMaterial({
        map: cTex.floorMap,
        roughness: 0.5,
        metalness: 0.15,
      })
    );
    cFloor.rotation.x = -Math.PI / 2;
    cFloor.position.y = 0.02;
    this.gConcert.add(cFloor);

    // Stage Deck + Thrust Runway + Front Steps
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0x161d30,
      roughness: 0.42,
      metalness: 0.35,
    });
    const stage = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.65, 14.4), stageMat);
    stage.position.set(-12.4, 0.82, 0);
    this.gConcert.add(stage);

    const runway = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.55, 2.8), stageMat);
    runway.position.set(-6.2, 0.78, 0);
    this.gConcert.add(runway);

    // Glowing stage edge trim
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xf5b938 });
    const stageEdge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 14.4), edgeMat);
    stageEdge.position.set(-8.2, 1.66, 0);
    this.gConcert.add(stageEdge);

    // Main LED Video Wall Backdrop + Side IMAG Screens
    const ledWall = new THREE.Mesh(
      new THREE.PlaneGeometry(14.2, 6.8),
      new THREE.MeshBasicMaterial({ map: cTex.ledBackdrop, side: THREE.DoubleSide })
    );
    ledWall.rotation.y = Math.PI / 2;
    ledWall.position.set(-16.1, 5.1, 0);
    this.gConcert.add(ledWall);

    [-1, 1].forEach((side) => {
      const imag = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 4.2),
        new THREE.MeshBasicMaterial({ map: cTex.imagMap, side: THREE.DoubleSide })
      );
      imag.rotation.y = Math.PI / 2 - side * 0.25;
      imag.position.set(-11.2, 4.8, side * 9.2);
      this.gConcert.add(imag);

      const speakerCluster = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 3.6, 1.5),
        new THREE.MeshStandardMaterial({
          color: 0x0e131f,
          roughness: 0.45,
          metalness: 0.5,
        })
      );
      speakerCluster.position.set(-8.8, 5.2, side * 7.6);
      this.gConcert.add(speakerCluster);
    });

    // Overhead Stage Lighting Truss + Sweeping Volumetric Light Cones
    const sTruss = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.5, 16),
      new THREE.MeshStandardMaterial({ color: 0x8b98ae, metalness: 0.85, roughness: 0.25 })
    );
    sTruss.position.set(-9.2, 9.6, 0);
    this.gConcert.add(sTruss);

    const beamColors = [0xf5b938, 0x8b5cf6, 0xec4899, 0x38bdf8];
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 11, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: beamColors[i],
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      cone.position.set(-9.2, 4.5, -4.5 + i * 3);
      this.gConcert.add(cone);
      this.concertBeams.push(cone);
    }

    // Concert floor standing crowd in Golden Circle / GA
    const gaRnd = mulberry32(991);
    const gaCount = 120;
    const gaMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.2, 1.45, 7),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      gaCount
    );
    for (let i = 0; i < gaCount; i++) {
      const gx = -2.2 + gaRnd() * 12.5;
      const gz = (gaRnd() - 0.5) * 11.2;
      _v3a.set(gx, 0.74, gz);
      _quat.identity();
      _scale.set(1, 0.92 + gaRnd() * 0.16, 1);
      _mat4.compose(_v3a, _quat, _scale);
      gaMesh.setMatrixAt(i, _mat4);
      gaMesh.setColorAt(
        i,
        _color.setHex(gaRnd() > 0.5 ? 0x334155 : 0x475569)
      );
    }
    gaMesh.instanceMatrix.needsUpdate = true;
    if (gaMesh.instanceColor) gaMesh.instanceColor.needsUpdate = true;
    this.gConcert.add(gaMesh);

    const cLightL = new THREE.PointLight(0xec4899, 1.4, 52);
    cLightL.position.set(-9, 8.2, 5.5);
    const cLightR = new THREE.PointLight(0x38bdf8, 1.4, 52);
    cLightR.position.set(-9, 8.2, -5.5);
    this.gConcert.add(cLightL, cLightR);
  }

  private buildSurroundingPrecinct(): void {
    this.gArea.visible = false;
    this.scene.add(this.gArea);

    const rnd = mulberry32(77);
    const SC = { x: 70, z: 235 };

    const ringAt = (
      cx: number,
      cz: number,
      a: number,
      b: number,
      pts: Array<[number, number]>,
      cols: number[],
      seg = 84
    ) => {
      const pos: number[] = [];
      const col: number[] = [];
      const P = (t: number, d: number, y: number): [number, number, number] => [
        cx + (a + d) * Math.cos(t),
        y,
        cz + (b + d) * Math.sin(t),
      ];
      for (let k = 0; k < pts.length - 1; k++) {
        const c = new THREE.Color(cols[k]);
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * TAU;
          const a1 = ((i + 1) / seg) * TAU;
          const v = [
            P(a0, pts[k][0], pts[k][1]),
            P(a1, pts[k][0], pts[k][1]),
            P(a1, pts[k + 1][0], pts[k + 1][1]),
            P(a0, pts[k + 1][0], pts[k + 1][1]),
          ];
          [0, 1, 2, 0, 2, 3].forEach((j) => {
            pos.push(v[j][0], v[j][1], v[j][2]);
            col.push(c.r, c.g, c.b);
          });
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      return new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.78,
          side: THREE.DoubleSide,
        })
      );
    };

    const roofAt = (
      cx: number,
      cz: number,
      a: number,
      b: number,
      y: number,
      hex: number
    ) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(1, 64),
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.55,
          metalness: 0.2,
          side: THREE.DoubleSide,
        })
      );
      m.scale.set(a, b, 1);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, y, cz);
      return m;
    };

    const flat = (cx: number, cz: number, w: number, h: number, y: number, hex: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, y, cz);
      return m;
    };

    // Bee Arena roof dome cap (shown when zooming out to precinct)
    this.gArea.add(roofAt(0, 0, ARENA_A + 36.2, ARENA_B + 36.2, 24.0, 0x1e2942));
    this.gArea.add(
      ringAt(
        0,
        0,
        ARENA_A,
        ARENA_B,
        [
          [36.2, 23.8],
          [37.6, 24.5],
          [36.2, 25.1],
        ],
        [0x566482, 0x566482]
      )
    );

    // Amahoro Stadium (45,000 seats)
    this.gArea.add(
      ringAt(
        SC.x,
        SC.z,
        62,
        46,
        [
          [0, 0],
          [8, 0],
          [8, 4],
          [22, 11],
          [36, 19],
          [48, 27],
          [48, 31],
        ],
        [0x2b3750, 0x6b7691, 0x7d88a3, 0x8f9ab4, 0xa2adc6, 0xa2adc6]
      )
    );
    this.gArea.add(
      ringAt(
        SC.x,
        SC.z,
        62,
        46,
        [
          [18, 30],
          [56, 32.5],
        ],
        [0xe3e8f2]
      )
    );

    const pc = document.createElement('canvas');
    pc.width = 512;
    pc.height = 330;
    const px = pc.getContext('2d')!;
    for (let i = 0; i < 12; i++) {
      px.fillStyle = i % 2 ? '#2f8a4a' : '#3a9955';
      px.fillRect((i * 512) / 12, 0, 512 / 12 + 1, 330);
    }
    px.strokeStyle = '#ffffffcc';
    px.lineWidth = 3;
    px.strokeRect(12, 12, 488, 306);
    px.beginPath();
    px.moveTo(256, 12);
    px.lineTo(256, 318);
    px.stroke();
    px.beginPath();
    px.arc(256, 165, 38, 0, TAU);
    px.stroke();
    const pTex = new THREE.CanvasTexture(pc);
    pTex.colorSpace = THREE.SRGBColorSpace;
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(105, 68),
      new THREE.MeshBasicMaterial({ map: pTex })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(SC.x, 0.12, SC.z);
    this.gArea.add(pitch);

    // Amahoro Indoor (Petit Stade)
    this.gArea.add(roofAt(-170, 200, 30, 24, 15.1, 0x56627f));
    const petitWall = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 28, 15, 32),
      new THREE.MeshStandardMaterial({ map: this.facadeTex, roughness: 0.7 })
    );
    petitWall.scale.set(1.08, 1, 0.85);
    petitWall.position.set(-170, 7.5, 200);
    this.gArea.add(petitWall);

    // Parking Lots + Cars
    const addLot = (cx: number, cz: number, w: number, h: number, keep: number) => {
      this.gArea.add(flat(cx, cz, w, h, 0.04, 0x111a2a));
      const cols = Math.floor(w / 5.8);
      const rows = Math.floor(h / 2.6);
      const list: Array<[number, number]> = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rnd() < keep) {
            list.push([cx - w / 2 + 3 + c * 5.8 + (c % 2 ? 1.2 : 0), cz - h / 2 + 2 + r * 2.6]);
          }
        }
      }
      const im = new THREE.InstancedMesh(
        new THREE.BoxGeometry(4.4, 1.4, 1.9),
        new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.45 }),
        list.length
      );
      const pal = [0xdfe4ee, 0x2b3447, 0x8b1e2d, 0x3a6ea5, 0x9aa3b5, 0x141b2d, 0xc9b037];
      list.forEach((p, i) => {
        _mat4.makeTranslation(p[0], 0.8, p[1]);
        im.setMatrixAt(i, _mat4);
        im.setColorAt(i, _color.setHex(pal[Math.floor(rnd() * pal.length)]));
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.gArea.add(im);
    };
    addLot(175, -25, 100, 100, 0.9);
    addLot(-175, -20, 70, 60, 0.72);

    // Roads
    this.gArea.add(flat(0, -120, 1800, 16, 0.03, 0x1b2336));
    this.gArea.add(flat(0, -120, 1800, 0.5, 0.05, 0x9c8233));
    this.gArea.add(flat(0, -91, 14, 58, 0.03, 0x1b2336));
    this.gArea.add(flat(-95, 60, 14, 420, 0.03, 0x1b2336));

    // Town blocks & trees
    const blocks: Array<[number, number, number, number, number]> = [];
    for (let n = 0; n < 850 && blocks.length < 160; n++) {
      const ang = rnd() * TAU;
      const rr = 260 + rnd() * 520;
      const bx = Math.cos(ang) * rr;
      const bz = Math.sin(ang) * rr + 60;
      if (Math.abs(bz + 120) < 24 || Math.abs(bx + 95) < 20) continue;
      if (Math.hypot(bx - SC.x, (bz - SC.z) * 1.1) < 190) continue;
      if (Math.hypot(bx + 170, bz - 200) < 70) continue;
      blocks.push([bx, bz, 8 + rnd() * 16, 5 + rnd() * 22, 8 + rnd() * 16]);
    }
    const bl = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      blocks.length
    );
    const bc = [0x1d2942, 0x24324f, 0x2a3a5a, 0x33415f];
    blocks.forEach((b, i) => {
      _v3a.set(b[0], b[3] / 2, b[1]);
      _scale.set(b[2], b[3], b[4]);
      _quat.identity();
      _mat4.compose(_v3a, _quat, _scale);
      bl.setMatrixAt(i, _mat4);
      bl.setColorAt(i, _color.setHex(bc[Math.floor(rnd() * bc.length)]));
    });
    bl.instanceMatrix.needsUpdate = true;
    if (bl.instanceColor) bl.instanceColor.needsUpdate = true;
    this.gArea.add(bl);

    const trees: Array<[number, number, number]> = [];
    for (let t = 0; t < 1100 && trees.length < 280; t++) {
      const ta = rnd() * TAU;
      const tr = 75 + rnd() * 320;
      const tx = Math.cos(ta) * tr;
      const tz = Math.sin(ta) * tr + 60;
      if (Math.hypot(tx / (ARENA_A + 55), tz / (ARENA_B + 55)) < 1.05) continue;
      if (Math.abs(tz + 120) < 14 || Math.abs(tx + 95) < 12) continue;
      if (Math.abs(tx - 175) < 56 && Math.abs(tz + 25) < 56) continue;
      if (Math.hypot((tx - SC.x) / 122, (tz - SC.z) / 106) < 1) continue;
      trees.push([tx, tz, 0.8 + rnd() * 0.9]);
    }
    const tm = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.4, 7, 6),
      new THREE.MeshStandardMaterial({ color: 0x1d4a3a, roughness: 0.88 }),
      trees.length
    );
    trees.forEach((t, i) => {
      _v3a.set(t[0], 3.5 * t[2], t[1]);
      _scale.setScalar(t[2]);
      _quat.identity();
      _mat4.compose(_v3a, _quat, _scale);
      tm.setMatrixAt(i, _mat4);
    });
    tm.instanceMatrix.needsUpdate = true;
    this.gArea.add(tm);

    // Kigali rolling hills
    const hm = new THREE.MeshStandardMaterial({ color: 0x0f2d29, roughness: 0.95 });
    for (let h = 0; h < 14; h++) {
      const ha = (h / 14) * TAU + rnd() * 0.3;
      const hr = 920 + rnd() * 400;
      const rx = 260 + rnd() * 220;
      const ry = 55 + rnd() * 65;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), hm);
      hill.scale.set(rx, ry, rx * (0.7 + rnd() * 0.5));
      hill.position.set(Math.cos(ha) * hr, -ry * 0.25, Math.sin(ha) * hr + 60);
      this.gArea.add(hill);
    }

    const addTag = (text: string, x: number, y: number, z: number, w: number) => {
      const lb = createSpriteLabel(text, {
        bg: '#0b1322e8',
        border: '#f5b938',
        color: '#f5b938',
        w,
        size: 42,
        wide: true,
      });
      lb.position.set(x, y, z);
      this.gArea.add(lb);
    };
    addTag('INTEBE P.O · 10,000', 0, 38, 0, 62);
    addTag('AMAHORO STADIUM · 45,000', SC.x, 48, SC.z, 76);
    addTag('AMAHORO INDOOR · 2,500', -170, 25, 200, 56);
    addTag('PARKING · 600+ CARS', 175, 11, -25, 50);
    addTag('KG 17 AVE', 250, 9, -120, 34);
  }

  // ---------- Event & Seat Updates ----------

  public applyEvent(eventKey: EventKey, resetSelection = true): void {
    this.eventKey = eventKey;
    const ev = EVENTS[eventKey];
    this.gBball.visible = eventKey === 'bball';
    this.gConcert.visible = eventKey === 'concert';

    applyEventToBlueprint(
      eventKey,
      this.secList,
      this.seats,
      this.secs,
      this.bookedIndices
    );

    GATES.forEach((g) => {
      const closed = ev.closedGates.includes(g.id);
      const door = this.gateDoors[g.id];
      if (door) {
        (door.material as THREE.MeshStandardMaterial).color.setHex(
          closed ? 0x5e1b29 : 0xf5b938
        );
      }
    });

    this.paintJumbotron();
    this.paintRibbon(ev.title);

    if (resetSelection) {
      this.activeSecId = null;
      this.activeSeat = null;
      this.goOverview();
    }
    this.paintSeats();
  }

  public markSeatBooked(seatIndex: number): void {
    this.bookedIndices.add(seatIndex);
    const s = this.seats[seatIndex];
    if (s) {
      s.sold = true;
      s.hasSpectator = true;
    }
    this.paintSeats();
  }

  public setShowCrowd(show: boolean): void {
    this.showCrowd = show;
    if (!show) {
      this.spectatorMesh.visible = false;
    } else {
      this.paintSeats(true);
    }
  }

  public setSeatColorMode(mode: SeatColorMode): void {
    this.seatColorMode = mode;
    this.paintSeats(true);
  }

  public setZoomLevel(z: number): void {
    this.zoomLevel = z;
  }

  private paintJumbotron(): void {
    const ev = EVENTS[this.eventKey];
    const x = this.jumboCanvas.getContext('2d')!;
    x.fillStyle = '#08101f';
    x.fillRect(0, 0, 1024, 320);

    x.fillStyle = '#f5b938';
    x.fillRect(0, 0, 1024, 12);
    x.fillRect(0, 308, 1024, 12);

    if (this.eventKey === 'bball') {
      // Live BAL-style Basketball Scoreboard HUD
      x.fillStyle = '#132445';
      x.fillRect(48, 34, 928, 150);

      x.fillStyle = '#f5b938';
      x.font = '700 32px Outfit, system-ui, sans-serif';
      x.textAlign = 'center';
      x.fillText('INTEBE P.O · CHAMPIONSHIP NIGHT', 512, 68);

      // Left Team
      x.fillStyle = '#38bdf8';
      x.font = '700 44px Outfit, system-ui, sans-serif';
      x.textAlign = 'left';
      x.fillText('REG', 110, 134);
      x.fillStyle = '#ffffff';
      x.font = '700 72px "JetBrains Mono", monospace';
      x.fillText('84', 240, 140);

      // Center Clock
      x.fillStyle = '#f5b938';
      x.font = '700 42px "JetBrains Mono", monospace';
      x.textAlign = 'center';
      x.fillText('Q4  02:14', 512, 134);

      // Right Team
      x.fillStyle = '#ffffff';
      x.font = '700 72px "JetBrains Mono", monospace';
      x.textAlign = 'right';
      x.fillText('79', 784, 140);
      x.fillStyle = '#fb923c';
      x.font = '700 44px Outfit, system-ui, sans-serif';
      x.fillText('APR', 914, 134);

      x.fillStyle = '#cbd5e1';
      x.font = '500 30px "DM Sans", system-ui, sans-serif';
      x.textAlign = 'center';
      x.fillText(ev.subtitle, 512, 232);

      x.fillStyle = '#64748b';
      x.font = '600 24px "JetBrains Mono", monospace';
      x.fillText('KIGALI · 10,000 CAPACITY', 512, 276);
    } else {
      x.fillStyle = '#f5b938';
      x.font = '700 84px Outfit, system-ui, sans-serif';
      x.textAlign = 'center';
      x.fillText(ev.title.toUpperCase(), 512, 132);

      x.fillStyle = '#cbd5e1';
      x.font = '500 42px "DM Sans", system-ui, sans-serif';
      x.fillText(ev.subtitle, 512, 212);

      x.fillStyle = '#64748b';
      x.font = '600 28px "JetBrains Mono", monospace';
      x.fillText('INTEBE P.O · KIGALI', 512, 270);
    }
    this.jumboTex.needsUpdate = true;
  }

  private paintRibbon(title: string): void {
    const tex = createRibbonTexture(
      this.renderer.capabilities.getMaxAnisotropy(),
      title
    );
    this.ribbonTex.image = tex.image;
    this.ribbonTex.needsUpdate = true;
    tex.dispose();
  }

  public paintSeats(updateSpectators = true): void {
    const crowdActive =
      this.showCrowd && (this.mode !== 'orbit' || this.seatColorMode === 'authentic');
    this.spectatorMesh.visible = crowdActive;
    const syncSpecs = updateSpectators && crowdActive;

    for (let idx = 0; idx < this.seats.length; idx++) {
      const s = this.seats[idx];
      let hex: number;
      let k = 1;
      if (this.activeSeat === s) {
        hex = COLOR_PICK;
        k = 1.3;
      } else if (this.seatColorMode === 'authentic') {
        if (s.blocked) {
          hex = 0x151b26;
          k = 0.7;
        } else if (s.tier === 'court') {
          hex = s.sold ? 0x1e222e : 0x2a3140;
          k = this.activeSecId && s.secId !== this.activeSecId ? 0.55 : 1.0;
        } else if (s.tier === 'vip') {
          hex = s.sold ? 0x332722 : 0x4b362b;
          k = this.activeSecId && s.secId !== this.activeSecId ? 0.55 : 1.05;
        } else {
          // Real BK Arena Lower & Upper Bowl Royal Blue & Charcoal mosaic pattern
          const isCharcoalBand = s.r >= 9 || (s.r % 4 === 0 && s.n % 3 === 0);
          const isBrightBlue = (s.n + s.r) % 5 === 0;
          hex = isCharcoalBand
            ? 0x202a3b
            : isBrightBlue
            ? 0x2370db
            : 0x1856b8;
          if (s.sold) k = 0.78;
          if (this.activeSecId && s.secId !== this.activeSecId) k *= 0.45;
        }
      } else {
        if (s.sold || s.blocked) {
          hex = COLOR_SOLD;
          k = this.activeSecId && s.secId !== this.activeSecId ? 0.55 : 0.92;
        } else {
          hex = TIERS[s.tier].color;
          k = this.activeSecId ? (s.secId === this.activeSecId ? 1.05 : 0.35) : 0.9;
        }
      }
      _color.setHex(hex).multiplyScalar(k);
      this.seatShellMesh.setColorAt(s.i, _color);

      if (syncSpecs) {
        const showSpec =
          s.hasSpectator && this.activeSeat !== s && !s.blocked;
        if (showSpec) {
          _euler.set(0, s.rot, 0);
          _quat.setFromEuler(_euler);
          _scale.set(s.w, 1, 1);
        } else {
          _quat.identity();
          _scale.set(0, 0, 0);
        }
        _mat4.compose(s.pos, _quat, _scale);
        this.spectatorMesh.setMatrixAt(s.i, _mat4);
      }
    }

    if (this.seatShellMesh.instanceColor) {
      this.seatShellMesh.instanceColor.needsUpdate = true;
    }
    if (syncSpecs) {
      this.spectatorMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.activeSeat) {
      this.beaconGroup.position.copy(this.activeSeat.pos);
      this.beaconGroup.visible = this.mode === 'orbit' || this.mode === 'fly';
    } else {
      this.beaconGroup.visible = false;
    }
  }

  // ---------- Camera Navigation ----------

  private setAreaVisible(on: boolean): void {
    this.areaOn = on;
    this.gArea.visible = on;
    this.gRoof.visible = !on;
    this.jumboGroup.visible = !on;
  }

  private computeOrbitPos(
    o: { target: THREE.Vector3; theta: number; phi: number; r: number },
    out = new THREE.Vector3()
  ): THREE.Vector3 {
    return out.set(
      o.target.x + o.r * Math.sin(o.phi) * Math.cos(o.theta),
      o.target.y + o.r * Math.cos(o.phi),
      o.target.z + o.r * Math.sin(o.phi) * Math.sin(o.theta)
    );
  }

  private syncOrbitTargets(
    target: THREE.Vector3,
    theta: number,
    phi: number,
    r: number
  ): void {
    this.orbit.target.copy(target);
    this.orbit.theta = theta;
    this.orbit.phi = phi;
    this.orbit.r = r;
    this.orbitTarget.target.copy(target);
    this.orbitTarget.theta = theta;
    this.orbitTarget.phi = phi;
    this.orbitTarget.r = r;
  }

  private flyTo(
    pos: THREE.Vector3,
    tgt: THREE.Vector3,
    dur: number,
    done?: () => void
  ): void {
    this.tween = {
      p0: this.camPos.clone(),
      t0: this.camTgt.clone(),
      p1: pos.clone(),
      t1: tgt.clone(),
      s: performance.now(),
      dur: this.reduceMotion ? 10 : dur * 1000,
      done,
    };
    this.mode = 'fly';
    this.callbacks.onModeChange('fly', this.areaOn);
  }

  private flyOrbit(
    target: THREE.Vector3,
    theta: number,
    phi: number,
    r: number,
    dur: number
  ): void {
    const dest = this.computeOrbitPos({ target, theta, phi, r });
    this.flyTo(dest, target, dur, () => {
      this.syncOrbitTargets(target, theta, phi, r);
      this.mode = 'orbit';
      this.paintSeats(true);
      this.callbacks.onModeChange('orbit', this.areaOn);
    });
  }

  public goOverview(): void {
    this.setAreaVisible(false);
    this.walk = null;
    this.zoomLevel = 1;
    this.activeSecId = null;
    this.callbacks.onWalkProgress({
      active: false,
      caption: '',
      progress: 0,
      fadeOpacity: 0,
    });
    this.paintSeats(true);
    const isPortrait = this.camera.aspect < 0.92;
    const portraitScale = isPortrait
      ? clamp(0.95 / Math.max(0.46, this.camera.aspect), 1, 1.55)
      : 1;
    this.flyOrbit(
      new THREE.Vector3(0, isPortrait ? -6 : 5, 0),
      this.orbitTarget.theta,
      0.94,
      124 * portraitScale,
      1.1
    );
  }

  public goArea(): void {
    this.setAreaVisible(true);
    this.walk = null;
    this.zoomLevel = 1;
    this.callbacks.onWalkProgress({
      active: false,
      caption: '',
      progress: 0,
      fadeOpacity: 0,
    });
    this.flyOrbit(new THREE.Vector3(60, 0, 110), -2.3, 0.82, 620, 1.9);
  }

  public flyToRealPreset(preset: RealViewPreset): void {
    this.walk = null;
    this.zoomLevel = 1;
    this.callbacks.onWalkProgress({
      active: false,
      caption: '',
      progress: 0,
      fadeOpacity: 0,
    });

    if (preset === 'exterior') {
      this.setAreaVisible(true);
      this.activeSecId = null;
      this.paintSeats(true);
      this.flyOrbit(new THREE.Vector3(0, 11, 0), -Math.PI / 2 + 0.16, 1.32, 98, 1.35);
    } else if (preset === 'basketball') {
      if (this.eventKey !== 'bball') this.applyEvent('bball', false);
      this.setAreaVisible(false);
      const sec = this.secs['104'];
      const seat = sec?.seats[6 * 16 + 8];
      if (seat) {
        this.selectSeat(seat, true);
      }
    } else if (preset === 'vip') {
      if (this.eventKey !== 'bball') this.applyEvent('bball', false);
      this.setAreaVisible(false);
      const sec = this.secs['V2'];
      const seat = sec?.seats[4];
      if (seat) {
        this.selectSeat(seat, true);
      }
    } else if (preset === 'concert') {
      if (this.eventKey !== 'concert') this.applyEvent('concert', false);
      this.setAreaVisible(false);
      const sec = this.secs['101'];
      const seat = sec?.seats[4 * 16 + 7];
      if (seat) {
        this.selectSeat(seat, true);
      }
    }
  }

  public focusZone(zoneId: string): void {
    this.walk = null;
    this.zoomLevel = 1;
    this.callbacks.onWalkProgress({
      active: false,
      caption: '',
      progress: 0,
      fadeOpacity: 0,
    });

    // Gate exterior inspection
    const gate = GATES.find((g) => `gate-${g.id}` === zoneId);
    if (gate) {
      this.setAreaVisible(true);
      this.activeSecId = null;
      this.paintSeats(true);
      const t = ellipsePos(gate.th, 36.4, 3.6);
      this.flyOrbit(t, gate.th, 1.24, 34, 1.2);
      return;
    }

    const zone = ARENA_ZONES.find((z) => z.id === zoneId);
    if (!zone) return;
    this.setAreaVisible(false);
    this.activeSecId = null;
    this.paintSeats(true);

    const tgt = ellipsePos(zone.th, zone.d, zone.y);
    // Look from slightly inward/above so user clearly sees the architectural feature
    const inwardTh = zone.th + 0.14;
    const dist = zone.category === 'backstage' ? 18 : 26;
    this.flyOrbit(tgt, inwardTh + Math.PI, 1.18, dist, 1.2);
  }

  public focusSection(secId: string, preserveSeat = false): void {
    const sec = this.secs[secId];
    if (!sec) return;
    this.setAreaVisible(false);
    this.walk = null;
    this.zoomLevel = 1;
    this.activeSecId = secId;
    if (!preserveSeat) {
      this.activeSeat = null;
    }
    this.paintSeats();

    const t = sec.center.clone();
    const inward = new THREE.Vector3(-t.x, 0, -t.z).normalize();
    const portraitDist = this.camera.aspect < 0.85 ? 1.25 : 1;
    const pos = t
      .clone()
      .add(
        inward.multiplyScalar(
          (sec.tier === 'court' || sec.tier === 'vip' ? 14 : 21) * portraitDist
        )
      )
      .add(new THREE.Vector3(0, (sec.tier === 'upper' ? 14 : 10) * portraitDist, 0));
    const d = pos.clone().sub(t);
    const th = Math.atan2(d.z, d.x);
    const r = d.length();
    const ph = Math.acos(clamp(d.y / r, -1, 1));
    this.flyOrbit(t, th, ph, r, 1.25);
  }

  public selectSeat(seat: SeatData, enterView = false): void {
    this.activeSecId = seat.secId;
    this.activeSeat = seat;
    this.paintSeats(true);
    if (enterView) {
      this.enterSeatView();
    }
  }

  private baseLook(seat: SeatData): { yaw: number; pitch: number } {
    const dir = _v3a.copy(EVENTS[this.eventKey].target).sub(seat.eye).normalize();
    return { yaw: Math.atan2(dir.z, dir.x), pitch: Math.asin(dir.y) };
  }

  private dirOf(
    yaw: number,
    pitch: number,
    out = new THREE.Vector3()
  ): THREE.Vector3 {
    return out.set(
      Math.cos(pitch) * Math.cos(yaw),
      Math.sin(pitch),
      Math.cos(pitch) * Math.sin(yaw)
    );
  }

  public enterSeatView(): void {
    if (!this.activeSeat) return;
    this.setAreaVisible(false);
    this.walk = null;
    this.callbacks.onWalkProgress({
      active: false,
      caption: '',
      progress: 0,
      fadeOpacity: 0,
    });
    const b = this.baseLook(this.activeSeat);
    this.lk.byaw = b.yaw;
    this.lk.bpitch = b.pitch;
    this.lk.yaw = 0;
    this.lk.pitch = 0;
    this.lkTarget.yaw = 0;
    this.lkTarget.pitch = 0;

    const lookTarget = this.activeSeat.eye
      .clone()
      .add(this.dirOf(b.yaw, b.pitch, _v3b).multiplyScalar(12));

    this.flyTo(this.activeSeat.eye, lookTarget, 1.35, () => {
      this.mode = 'seat';
      this.paintSeats(true);
      this.callbacks.onModeChange('seat', false);
    });
  }

  public startWalkIn(): void {
    if (!this.activeSeat) return;
    this.setAreaVisible(false);
    this.tween = null;
    this.zoomLevel = 1;
    this.walk = this.buildWalk(this.activeSeat);
    this.lastWalkHudEmit = 0;
    this.lastWalkPhase = -1;
    this.mode = 'walk';
    this.paintSeats(true);

    const p0 = this.walk.phases[0].curve!.getPointAt(0);
    this.walk.look.copy(this.walk.phases[0].curve!.getPointAt(0.05));
    this.camPos.copy(p0);
    this.camTgt.copy(this.walk.look);

    this.callbacks.onModeChange('walk', false);
    this.callbacks.onWalkProgress({
      active: true,
      caption: this.walk.phases[0].caption,
      progress: 0,
      fadeOpacity: 1,
    });
  }

  public skipWalkIn(): void {
    if (!this.walk || !this.activeSeat) return;
    this.walk = null;
    const b = this.baseLook(this.activeSeat);
    this.lk.byaw = b.yaw;
    this.lk.bpitch = b.pitch;
    this.lk.yaw = 0;
    this.lk.pitch = 0;
    this.lkTarget.yaw = 0;
    this.lkTarget.pitch = 0;
    this.camPos.copy(this.activeSeat.eye);
    this.dirOf(b.yaw, b.pitch, _v3a);
    this.camTgt.copy(this.activeSeat.eye).addScaledVector(_v3a, 12);
    this.mode = 'seat';
    this.paintSeats(true);
    this.callbacks.onWalkProgress({
      active: false,
      caption: '',
      progress: 1,
      fadeOpacity: 0,
    });
    this.callbacks.onModeChange('seat', false);
  }

  private buildWalk(seat: SeatData): WalkState {
    const sec = this.secs[seat.secId];
    const g = sec.gate;
    const th = g.th;
    const eyeW = 1.66;
    const phases: WalkPhase[] = [];

    const curveOf = (pts: THREE.Vector3[]) =>
      new THREE.CatmullRomCurve3(pts, false, 'centripetal');

    phases.push({
      caption: `Arriving at ${g.name} (${g.landmark})`,
      curve: curveOf([
        ellipsePos(th, 62, 5.2),
        ellipsePos(th, 49, 2.6),
        ellipsePos(th, 43, 2.0),
        ellipsePos(th, 38.5, 1.7),
      ]),
      dur: 4.5,
    });

    const thA =
      seat.tier === 'court' || seat.tier === 'vip'
        ? Math.round(seat.th / (TAU / 12)) * (TAU / 12)
        : sec.aisle;
    const diff = wrapAngle(thA - th);
    const pts: THREE.Vector3[] = [];
    if (Math.abs(diff) < 0.12) {
      pts.push(ellipsePos(thA, 19.2, 9.2), ellipsePos(thA, 17.5, 9.2));
    } else {
      const n = Math.max(2, Math.ceil(Math.abs(diff) / 0.1) + 1);
      for (let i = 0; i < n; i++) {
        pts.push(ellipsePos(th + (diff * i) / (n - 1), 18.4, 9.2));
      }
    }
    const cc = curveOf(pts);
    phases.push({
      caption: `Inside Intebe P.O: walking the concourse to Section ${sec.id}`,
      curve: cc,
      dur: clamp(cc.getLength() / 9.5, 2.5, 6.5),
    });

    const aislePts: THREE.Vector3[] = [];
    const rowPt = (TT: typeof TIERS.lower, k: number, th2: number) =>
      ellipsePos(th2, TT.d0 + k * TT.dd + TT.dd * 0.5, TT.y0 + k * TT.dy + eyeW);

    if (seat.tier === 'upper') {
      aislePts.push(
        ellipsePos(thA, 18.4, 9.2),
        ellipsePos(thA, 20.4, 8.8 + eyeW),
        ellipsePos(thA, 22.2, 10.6 + eyeW)
      );
      for (let k = 0; k <= seat.r; k++) aislePts.push(rowPt(TIERS.upper, k, thA));
    } else if (seat.tier === 'vip') {
      aislePts.push(ellipsePos(thA, 18.4, 9.2), ellipsePos(thA, 19.4, 8.6 + eyeW));
      for (let k = 0; k <= seat.r; k++) aislePts.push(rowPt(TIERS.vip, k, thA));
    } else {
      aislePts.push(ellipsePos(thA, 18.4, 9.2), ellipsePos(thA, 17.2, 8.9));
      const stop = seat.tier === 'lower' ? seat.r : 0;
      for (let k = TIERS.lower.rows - 1; k >= stop; k--) {
        aislePts.push(rowPt(TIERS.lower, k, thA));
      }
      if (seat.tier === 'court') {
        for (let k = 0; k <= seat.r; k++) {
          aislePts.push(rowPt(TIERS.court, k, thA));
        }
      }
    }

    [1, 2].forEach((j) => {
      const t = j / 3;
      const p = ellipsePos(
        thA + (seat.th - thA) * t,
        seat.d,
        seat.y + eyeW + (1.18 - eyeW) * t
      );
      if (p.distanceTo(aislePts[aislePts.length - 1]) > 0.05) {
        aislePts.push(p);
      }
    });
    if (seat.eye.distanceTo(aislePts[aislePts.length - 1]) > 0.05) {
      aislePts.push(seat.eye.clone());
    }

    const ac = curveOf(aislePts);
    const dirVerb =
      seat.tier === 'upper' || seat.tier === 'vip'
        ? 'Stepping up to'
        : 'Heading down the aisle to';
    phases.push({
      caption: `${dirVerb} Row ${seat.r + 1}`,
      curve: ac,
      dur: clamp(ac.getLength() / 4.4, 3.5, 7.5),
    });

    phases.push({
      caption: `Seat ${seat.n + 1}, Row ${seat.r + 1} · Your exact view`,
      settle: true,
      dur: 2.0,
    });

    const total = phases.reduce((acc, p) => acc + p.dur, 0);
    return {
      i: 0,
      t: 0,
      phases,
      total,
      look: new THREE.Vector3(),
      dir: new THREE.Vector3(1, 0, 0),
      last: new THREE.Vector3(),
      seat,
    };
  }

  private stepWalk(dt: number, now: number): void {
    const w = this.walk;
    if (!w) return;
    w.t += dt;
    let ph = w.phases[w.i];
    if (w.t >= ph.dur) {
      w.i++;
      w.t = 0;
      if (w.i >= w.phases.length) {
        this.skipWalkIn();
        return;
      }
      ph = w.phases[w.i];
    }

    const u = clamp(w.t / ph.dur, 0, 1);
    let fade = 0;
    if (ph.curve) {
      ph.curve.getPointAt(u, _v3a);
      ph.curve.getPointAt(Math.min(u + 0.035, 1), _v3b);
      _v3c.copy(_v3b).sub(_v3a);
      if (_v3c.lengthSq() > 0.0004) {
        _v3c.normalize();
        _v3c.y = clamp(_v3c.y, -0.22, 0.22);
        w.dir.copy(_v3c.normalize());
      }
      _v3d.copy(_v3a).addScaledVector(w.dir, 12);
      w.look.lerp(_v3d, 1 - Math.exp(-dt * 5.2));
      this.camPos.copy(_v3a);
      w.last.copy(w.look);
    } else {
      this.camPos.copy(w.seat.eye);
      const b = this.baseLook(w.seat);
      this.dirOf(b.yaw, b.pitch, _v3a);
      _v3b.copy(w.seat.eye).addScaledVector(_v3a, 12);
      w.look.lerpVectors(w.last, _v3b, easeCubic(u));
    }
    this.camTgt.copy(w.look);

    if (w.i === 0) fade = Math.max(1 - w.t / 0.65, (w.t - (ph.dur - 0.65)) / 0.65);
    if (w.i === 1) fade = Math.max(0, 1 - w.t / 0.65);

    if (w.i !== this.lastWalkPhase || now - this.lastWalkHudEmit > 60) {
      this.lastWalkPhase = w.i;
      this.lastWalkHudEmit = now;
      let done = 0;
      for (let i = 0; i < w.i; i++) done += w.phases[i].dur;
      this.callbacks.onWalkProgress({
        active: true,
        caption: ph.caption,
        progress: clamp((done + w.t) / w.total, 0, 1),
        fadeOpacity: clamp(fade, 0, 1),
      });
    }
  }

  // ---------- Input & Picking ----------

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.style.touchAction = 'none';

    const pdist = () => {
      const vals = Array.from(this.ptrs.values());
      return Math.hypot(vals[0].x - vals[1].x, vals[0].y - vals[1].y);
    };

    const onPointerDown = (e: PointerEvent) => {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture issues on synthetic pointers
      }
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      if (this.ptrs.size === 2) this.pinchD = pdist();
      this.interacted = true;
      if (this.lastHoveredId !== null) {
        this.lastHoveredId = null;
        this.callbacks.onHoverSeat(null, 0, 0);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = this.ptrs.get(e.pointerId);
      if (p) {
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (this.ptrs.size === 1 && this.down) {
          this.down.moved += Math.abs(dx) + Math.abs(dy);
          if (this.mode === 'orbit') {
            this.orbitTarget.theta += dx * 0.0062;
            this.orbitTarget.phi = clamp(this.orbitTarget.phi - dy * 0.005, 0.14, 1.48);
          } else if (this.mode === 'seat') {
            this.lkTarget.yaw = clamp(this.lkTarget.yaw - dx * 0.0042, -1.45, 1.45);
            this.lkTarget.pitch = clamp(this.lkTarget.pitch + dy * 0.0042, -0.75, 0.75);
          }
        } else if (this.ptrs.size === 2 && this.mode === 'orbit') {
          const nd = pdist();
          if (nd > 1 && this.pinchD > 1) {
            this.orbitTarget.r = clamp(
              (this.orbitTarget.r * this.pinchD) / nd,
              20,
              this.areaOn ? 950 : 260
            );
          }
          this.pinchD = nd;
        }
        return;
      }

      if (e.pointerType === 'touch') return;

      // Throttled hover raycast on desktop when in idle orbit mode
      const now = performance.now();
      if (
        this.mode === 'orbit' &&
        !this.areaOn &&
        this.tween === null &&
        now - this.lastHoverRaycast > 40
      ) {
        this.lastHoverRaycast = now;
        const hitSeat = this.raycastSeat(e.clientX, e.clientY);
        const hitId = hitSeat ? hitSeat.i : null;
        if (hitId !== this.lastHoveredId) {
          this.lastHoveredId = hitId;
          canvas.style.cursor = hitSeat ? 'pointer' : 'grab';
        }
        this.callbacks.onHoverSeat(hitSeat, e.clientX, e.clientY);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const had = this.ptrs.delete(e.pointerId);
      const tapSlop = e.pointerType === 'mouse' ? 6 : 16;
      const tapTime = e.pointerType === 'mouse' ? 500 : 650;
      if (
        had &&
        this.down &&
        this.ptrs.size === 0 &&
        this.down.moved < tapSlop &&
        performance.now() - this.down.t < tapTime &&
        this.mode === 'orbit' &&
        !this.areaOn
      ) {
        const s = this.raycastSeat(e.clientX, e.clientY);
        if (s) {
          if (s.blocked) {
            this.callbacks.onToast('Stage production blocks the view from this section.');
          } else if (s.sold) {
            this.callbacks.onToast('That seat is already taken.');
          } else if (this.activeSecId !== s.secId) {
            this.focusSection(s.secId);
            this.callbacks.onSelectSection(s.secId);
          } else {
            this.selectSeat(s, false);
            this.callbacks.onSelectSeat(s);
          }
        }
      }
      if (this.ptrs.size === 0) this.down = null;
    };

    const onPointerCancel = (e: PointerEvent) => {
      this.ptrs.delete(e.pointerId);
      this.down = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (this.mode === 'orbit') {
        e.preventDefault();
        this.orbitTarget.r = clamp(
          this.orbitTarget.r * Math.exp(e.deltaY * 0.0012),
          20,
          this.areaOn ? 950 : 230
        );
        this.interacted = true;
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', this.handleResize);

    this.cleanupFns.push(() => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', this.handleResize);
    });
  }

  private raycastSeat(cx: number, cy: number): SeatData | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.set(
      ((cx - rect.left) / rect.width) * 2 - 1,
      -((cy - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObject(this.seatPickProxy, false);
    if (!hits.length) return null;
    const idx = hits[0].instanceId;
    if (idx === undefined) return null;
    return this.seats[idx] ?? null;
  }

  public handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  // ---------- Render Loop ----------

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter?.(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync?.(sync);
          this.timeoutId = window.setTimeout(this.tick, 60);
        }
      };
      this.timeoutId = window.setTimeout(poll, 5);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const elapsed = now * 0.001;

    // Smooth camera transitions & critically damped user controls
    if (this.tween) {
      const u = clamp((now - this.tween.s) / this.tween.dur, 0, 1);
      const e = easeCubic(u);
      this.camPos.lerpVectors(this.tween.p0, this.tween.p1, e);
      this.camTgt.lerpVectors(this.tween.t0, this.tween.t1, e);
      if (u >= 1) {
        const done = this.tween.done;
        this.tween = null;
        if (done) done();
      }
    } else if (this.mode === 'orbit') {
      if (!this.interacted && !this.reduceMotion && !this.activeSecId && !this.areaOn) {
        this.orbitTarget.theta += dt * 0.055;
      }
      if (this.reduceMotion) {
        this.orbit.theta = this.orbitTarget.theta;
        this.orbit.phi = this.orbitTarget.phi;
        this.orbit.r = this.orbitTarget.r;
        this.orbit.target.copy(this.orbitTarget.target);
      } else {
        const damp = 18;
        this.orbit.theta = THREE.MathUtils.damp(this.orbit.theta, this.orbitTarget.theta, damp, dt);
        this.orbit.phi = THREE.MathUtils.damp(this.orbit.phi, this.orbitTarget.phi, damp, dt);
        this.orbit.r = THREE.MathUtils.damp(this.orbit.r, this.orbitTarget.r, damp, dt);
        this.orbit.target.lerp(this.orbitTarget.target, 1 - Math.exp(-damp * dt));
      }
      this.computeOrbitPos(this.orbit, this.camPos);
      this.camTgt.copy(this.orbit.target);
    } else if (this.mode === 'seat' && this.activeSeat) {
      if (this.reduceMotion) {
        this.lk.yaw = this.lkTarget.yaw;
        this.lk.pitch = this.lkTarget.pitch;
      } else {
        this.lk.yaw = THREE.MathUtils.damp(this.lk.yaw, this.lkTarget.yaw, 20, dt);
        this.lk.pitch = THREE.MathUtils.damp(this.lk.pitch, this.lkTarget.pitch, 20, dt);
      }
      this.camPos.copy(this.activeSeat.eye);
      this.dirOf(
        this.lk.byaw + this.lk.yaw,
        clamp(this.lk.bpitch + this.lk.pitch, -1.2, 1.2),
        _v3a
      );
      this.camTgt.copy(this.activeSeat.eye).addScaledVector(_v3a, 12);
    } else if (this.mode === 'walk' && this.walk) {
      this.stepWalk(dt, now);
    }

    // Smooth FOV zoom damping for 1.0x vs 1.8x Seat View
    const targetFov = this.mode === 'seat' ? 54 / this.zoomLevel : 54;
    if (this.camera.fov !== targetFov) {
      if (Math.abs(this.camera.fov - targetFov) > 0.02) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      } else {
        this.camera.fov = targetFov;
      }
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTgt);

    // Subtle live venue animations
    if (!this.reduceMotion) {
      this.jumboGroup.rotation.y += dt * 0.14;
      this.ribbonTex.offset.x = (this.ribbonTex.offset.x + dt * 0.03) % 1;

      if (this.beaconGroup.visible) {
        const s = 1 + Math.sin(elapsed * 4) * 0.14;
        this.beaconRing.scale.set(s, s, 1);
      }

      if (this.bballBall && this.eventKey === 'bball') {
        const t = (elapsed * 0.55) % 2;
        const arc = t <= 1 ? t : 2 - t;
        this.bballBall.position.x = THREE.MathUtils.lerp(-4.2, -11.45, arc);
        this.bballBall.position.y = 1.6 + Math.sin(arc * Math.PI) * 2.8;
        this.bballBall.position.z = THREE.MathUtils.lerp(0.25, 0, arc);
      }

      if (this.eventKey === 'concert') {
        this.concertBeams.forEach((cone, idx) => {
          cone.rotation.z = Math.sin(elapsed * 0.8 + idx * 1.1) * 0.28;
          cone.rotation.x = Math.cos(elapsed * 0.6 + idx * 0.7) * 0.14;
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    this.cleanupFns.forEach((fn) => fn());

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
