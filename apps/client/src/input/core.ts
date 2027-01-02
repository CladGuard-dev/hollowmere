/**
 * Input, before it touches the game. Keyboard and mouse, touch and a controller all say what they mean as a
 * WyrdmereAction on one bus. Nothing here knows about the page or the server, so that all of it can be tested.
 * It only ever chooses WHAT to ask for: the server decides everything, exactly as it does for a tap.
 */
export type InputMode = 'KEYBOARD_MOUSE' | 'TOUCH' | 'GAMEPAD';
export type InputContext = 'WORLD' | 'COMBAT_DEEPWILD' | 'CRUCIBLE' | 'WARBAND';
export type WyrdmereAction =
  | 'MOVE_VECTOR' | 'CAMERA_VECTOR' | 'PRIMARY_ACTION' | 'SECONDARY_CANCEL' | 'SPECIAL_ATTACK_1' | 'SPECIAL_ATTACK_2'
  | 'TOGGLE_MOUNT' | 'USE_LANTERN_OR_WICK' | 'CYCLE_HOTBAR_PREV' | 'CYCLE_HOTBAR_NEXT' | 'CYCLE_TARGET'
  | 'OPEN_RADIAL_SATCHEL' | 'OPEN_RADIAL_BEAST_TRIAD' | 'TOGGLE_DEEDS_JOURNAL' | 'TOGGLE_MAP_OR_GLOOM'
  | 'FORFEIT_CRUCIBLE' | 'DROP_ITEM_RISK' | 'TOGGLE_STREAMER_PRIVACY'
  | 'WARBAND_ATTACK' | 'WARBAND_HOLD' | 'WARBAND_FOLLOW' | 'WARBAND_WHEEL';

export interface NormalizedStick { x: number; y: number; magnitude: number }
export interface ControllerProfileConfig {
  deadzoneInner: number;
  deadzoneOuter: number;
  triggerThreshold: number;
  triggerRelease: number;
  holdConfirmMs: number;
  vibrationEnabled: boolean;
  invertCameraY: boolean;
  bindings: Record<InputContext, Record<string, WyrdmereAction>>;
}
export interface HoldConfirmState { action: WyrdmereAction; startedAtMs: number; durationMs: number; progress: number; cancelled: boolean }
export interface InputActionEvent {
  action: WyrdmereAction;
  source: InputMode;
  context: InputContext;
  vector?: NormalizedStick;
  phase: 'PRESSED' | 'HELD' | 'RELEASED' | 'CONFIRMED';
  timestampMs: number;
}

export type PadButton = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'VIEW' | 'MENU' | 'LS' | 'RS' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
/** The browser's "standard" layout, by index. */
export const PAD_BUTTONS: readonly PadButton[] = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
/** What any controller hands over, whether from a browser or a desktop shell. */
export interface RawPad { axes: readonly number[]; buttons: readonly number[] }

/* The two triggers keep one action each in every layout; what the layer holds depends on the context. */
const TRIGGERS = { LT: 'OPEN_RADIAL_SATCHEL', RT: 'OPEN_RADIAL_BEAST_TRIAD' } as const;
const SHARED = { A: 'PRIMARY_ACTION', B: 'SECONDARY_CANCEL', LB: 'CYCLE_HOTBAR_PREV', RB: 'CYCLE_HOTBAR_NEXT', ...TRIGGERS } as const;
export const DEFAULT_PROFILE: ControllerProfileConfig = {
  deadzoneInner: 0.16, deadzoneOuter: 0.96, triggerThreshold: 0.35, triggerRelease: 0.25,
  holdConfirmMs: 750, vibrationEnabled: true, invertCameraY: false,
  bindings: {
    WORLD: { ...SHARED, X: 'USE_LANTERN_OR_WICK', Y: 'TOGGLE_MOUNT', VIEW: 'TOGGLE_DEEDS_JOURNAL' },
    COMBAT_DEEPWILD: { ...SHARED, X: 'SPECIAL_ATTACK_1', Y: 'SPECIAL_ATTACK_2', RS: 'CYCLE_TARGET', VIEW: 'TOGGLE_MAP_OR_GLOOM' },
    CRUCIBLE: { ...SHARED, X: 'USE_LANTERN_OR_WICK', RS: 'CYCLE_TARGET', VIEW: 'TOGGLE_MAP_OR_GLOOM', MENU: 'FORFEIT_CRUCIBLE' },
    /* a warband arena lends its own arms, so the pack's buttons rest and the D-pad commands the beasts */
    WARBAND: { A: 'PRIMARY_ACTION', B: 'SECONDARY_CANCEL', UP: 'WARBAND_ATTACK', DOWN: 'WARBAND_HOLD', LEFT: 'WARBAND_FOLLOW', RIGHT: 'WARBAND_WHEEL', RS: 'CYCLE_TARGET' },
  },
};

/** Buttons that open a menu, use a slot or turn the camera: conveniences of the pad, with no shared action. */
export type PadExtra = 'SETTINGS' | 'FOLLOW_BEACON' | 'SNAP_CAMERA' | 'QUICK_HEAL' | 'SLOT_UP' | 'SLOT_DOWN' | 'SLOT_LEFT' | 'SLOT_RIGHT';
const SLOTS = { UP: 'SLOT_UP', DOWN: 'SLOT_DOWN', LEFT: 'SLOT_LEFT', RIGHT: 'SLOT_RIGHT' } as const;
export const EXTRA: Record<InputContext, Partial<Record<PadButton, PadExtra>>> = {
  WORLD: { ...SLOTS, MENU: 'SETTINGS', LS: 'FOLLOW_BEACON', RS: 'SNAP_CAMERA' },
  COMBAT_DEEPWILD: { ...SLOTS, MENU: 'SETTINGS', LS: 'SNAP_CAMERA' },
  CRUCIBLE: { ...SLOTS, Y: 'QUICK_HEAL', LS: 'SNAP_CAMERA' },
  WARBAND: { MENU: 'SETTINGS', LS: 'SNAP_CAMERA' },
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Saved settings, made safe: anything missing or out of range falls back or is pulled in. */
export function cleanProfile(saved: unknown): ControllerProfileConfig {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof ControllerProfileConfig, unknown>>;
  const d = DEFAULT_PROFILE;
  const num = (v: unknown, def: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : def);
  const flag = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  const triggerThreshold = num(s.triggerThreshold, d.triggerThreshold, 0.15, 0.9);
  return {
    deadzoneInner: num(s.deadzoneInner, d.deadzoneInner, 0.05, 0.4),
    deadzoneOuter: num(s.deadzoneOuter, d.deadzoneOuter, 0.7, 1),
    triggerThreshold,
    triggerRelease: Math.min(num(s.triggerRelease, d.triggerRelease, 0.05, 0.8), triggerThreshold - 0.05),
    holdConfirmMs: num(s.holdConfirmMs, d.holdConfirmMs, 400, 2000),
    vibrationEnabled: flag(s.vibrationEnabled, d.vibrationEnabled),
    invertCameraY: flag(s.invertCameraY, d.invertCameraY),
    bindings: d.bindings,
  };
}

/**
 * LB held out in the world with a warband out: the D-pad commands it instead of the quick slots. LB on its own
 * still changes weapon or beacon, but only as it is let go.
 */
export class WarbandChord {
  private held = false;
  private used = false;
  /** True if this press is the chord's to keep. */
  press(b: PadButton, warbandOut: boolean): WyrdmereAction | 'KEEP' | null {
    if (b === 'LB' && warbandOut) { this.held = true; this.used = false; return 'KEEP'; }
    if (!this.held) return null;
    const action = ({ UP: 'WARBAND_ATTACK', DOWN: 'WARBAND_HOLD', LEFT: 'WARBAND_FOLLOW', RIGHT: 'WARBAND_WHEEL' } as const)[b as 'UP'];
    if (!action) return null;
    this.used = true;
    return action;
  }
  /** True if LB has come up having commanded nothing, so that its own work is due. */
  release(b: PadButton) {
    if (b !== 'LB' || !this.held) return false;
    this.held = false;
    return !this.used;
  }
  clear() { this.held = this.used = false; }
}

/** A round dead zone: direction is kept exactly, and only the length of the push is rescaled. */
export function radialDeadzone(x: number, y: number, inner: number, outer: number): NormalizedStick {
  const m = Math.hypot(x, y);
  if (!(m > inner)) return { x: 0, y: 0, magnitude: 0 };
  const magnitude = Math.min(1, (m - inner) / (outer - inner));
  return { x: (x / m) * magnitude, y: (y / m) * magnitude, magnitude };
}

/** A trigger that has to come well back up before it counts as let go, so that a resting finger cannot flicker it. */
export class TriggerLatch {
  down = false;
  press: number;
  release: number;
  constructor(press: number, release: number) { this.press = press; this.release = release; }
  update(v: number) {
    this.down = this.down ? v >= this.release : v >= this.press;
    return this.down;
  }
}

/** Turns a pad's raw state, read every frame, into sticks and the moments buttons went down and came up. */
export class PadReader {
  held = new Set<PadButton>();
  private lt: TriggerLatch;
  private rt: TriggerLatch;
  private profile: ControllerProfileConfig;
  constructor(profile: ControllerProfileConfig) {
    this.profile = profile;
    this.lt = new TriggerLatch(profile.triggerThreshold, profile.triggerRelease);
    this.rt = new TriggerLatch(profile.triggerThreshold, profile.triggerRelease);
  }
  configure(profile: ControllerProfileConfig) {
    this.profile = profile;
    for (const t of [this.lt, this.rt]) { t.press = profile.triggerThreshold; t.release = profile.triggerRelease; }
  }
  read(raw: RawPad) {
    const p = this.profile, pressed: PadButton[] = [], released: PadButton[] = [];
    PAD_BUTTONS.forEach((b, i) => {
      const v = raw.buttons[i] ?? 0;
      const on = b === 'LT' ? this.lt.update(v) : b === 'RT' ? this.rt.update(v) : v > 0.5;
      if (on === this.held.has(b)) return;
      if (on) { this.held.add(b); pressed.push(b); } else { this.held.delete(b); released.push(b); }
    });
    const stick = (i: number) => radialDeadzone(raw.axes[i] ?? 0, raw.axes[i + 1] ?? 0, p.deadzoneInner, p.deadzoneOuter);
    return { pressed, released, left: stick(0), right: stick(2) };
  }
  /** The pad has gone, or the page is hidden: everything held comes up. */
  clear(): PadButton[] {
    const up = [...this.held];
    this.held.clear();
    this.lt.down = this.rt.down = false;
    return up;
  }
}

/** One hold at a time. Nothing is done until the full time has passed, and letting go first does nothing at all. */
export class HoldConfirm {
  state: HoldConfirmState | null = null;
  private yes: () => void = () => {};
  private no: () => void = () => {};
  start(action: WyrdmereAction, now: number, durationMs: number, yes: () => void, no: () => void = () => {}) {
    this.release();
    this.yes = yes;
    this.no = no;
    return (this.state = { action, startedAtMs: now, durationMs, progress: 0, cancelled: false });
  }
  update(now: number) {
    const s = this.state;
    if (!s) return;
    s.progress = clamp((now - s.startedAtMs) / s.durationMs, 0, 1);
    if (s.progress < 1) return;
    this.state = null;
    this.yes();
  }
  release() {
    const s = this.state;
    if (!s) return;
    this.state = null;
    s.cancelled = true;
    this.no();
  }
}

type Listener = (e: InputActionEvent) => void;
export class InputActionBus {
  context: InputContext = 'WORLD';
  lastActiveInputMode: InputMode | null = null;
  private listeners = new Map<WyrdmereAction, Listener[]>();
  private modeListeners: ((m: InputMode) => void)[] = [];
  private last = new Map<WyrdmereAction, number>();
  private tickMs: number;
  constructor(tickMs: number) { this.tickMs = tickMs; }

  on(action: WyrdmereAction, fn: Listener) { this.listeners.set(action, [...(this.listeners.get(action) ?? []), fn]); }
  onMode(fn: (m: InputMode) => void) { this.modeListeners.push(fn); }
  used(mode: InputMode) {
    if (mode === this.lastActiveInputMode) return;
    this.lastActiveInputMode = mode;
    this.modeListeners.forEach((fn) => fn(mode));
  }
  emit(action: WyrdmereAction, source: InputMode, phase: InputActionEvent['phase'], timestampMs: number, vector?: NormalizedStick) {
    this.used(source);
    const e: InputActionEvent = { action, source, context: this.context, phase, timestampMs, ...(vector ? { vector } : {}) };
    this.listeners.get(action)?.forEach((fn) => fn(e));
  }
  /** A press the server acts on at its next tick: asking twice before then could undo it, so the second is dropped. */
  press(action: WyrdmereAction, source: InputMode, now: number) {
    if (now - (this.last.get(action) ?? -Infinity) < this.tickMs) { this.used(source); return false; }
    this.last.set(action, now);
    this.emit(action, source, 'PRESSED', now);
    return true;
  }
}

/** How long the fighting layout stays after the last blow, so that the buttons do not change mid-fight. */
export const FIGHT_LINGERS_MS = 6000;
export function chooseContext(at: { warband?: boolean; crucible?: boolean; deepwild?: boolean; fighting?: boolean }, now: number, lastFight: number): InputContext {
  if (at.warband) return 'WARBAND';
  if (at.crucible) return 'CRUCIBLE';
  return at.deepwild || at.fighting || now - lastFight < FIGHT_LINGERS_MS ? 'COMBAT_DEEPWILD' : 'WORLD';
}

export interface Target { id: number; kind: 'monster' | 'player' | 'wanderer'; x: number; y: number; threat: boolean; stagger: number }
/** Whoever is on you first, nearest first, the lower Stagger bar breaking a tie. Wanderers are never in it. */
export function rankTargets(list: readonly Target[], px: number, py: number) {
  const far = (t: Target) => Math.max(Math.abs(t.x - px), Math.abs(t.y - py));
  const rank = (t: Target) => (t.threat ? 0 : t.kind === 'player' ? 2 : 1);
  return list.filter((t) => t.kind !== 'wanderer').sort((a, b) => rank(a) - rank(b) || far(a) - far(b) || a.stagger - b.stagger || a.id - b.id);
}
export function cycleTarget(list: readonly Target[], current: number | null, px: number, py: number): number | null {
  const r = rankTargets(list, px, py);
  if (!r.length) return null;
  return r[(r.findIndex((t) => t.id === current) + 1) % r.length]!.id;
}

/** The thing A would use: near, and ahead of (dx, dy). Things within a step count whichever way you face. Lower weight wins ties. */
export function frontPick<T extends { x: number; y: number; weight: number }>(things: readonly T[], px: number, py: number, dx: number, dy: number, reach: number): T | null {
  const len = Math.hypot(dx, dy) || 1;
  let best: T | null = null, score = Infinity;
  for (const t of things) {
    const vx = t.x - px, vy = t.y - py, d = Math.hypot(vx, vy);
    if (d > reach) continue;
    const facing = d ? (vx * dx + vy * dy) / (d * len) : 1;
    if (facing < 0.45 && Math.max(Math.abs(vx), Math.abs(vy)) > 1) continue;
    const s = d + (1 - facing) * 2 + t.weight;
    if (s < score) { score = s; best = t; }
  }
  return best;
}

/** A stick push as a direction on the ground. The camera stands at (sin yaw, cos yaw) from the player. */
export const steer = (x: number, y: number, yaw: number) => ({ x: x * Math.cos(yaw) + y * Math.sin(yaw), y: -x * Math.sin(yaw) + y * Math.cos(yaw) });

/**
 * The tile to walk to when pushing (dx, dy): up to `reach` clear steps that way, sliding along whatever is in
 * the way. Null when there is nowhere to go. `open` says whether one step can be taken.
 */
export function steerGoal(px: number, py: number, dx: number, dy: number, reach: number, open: (x0: number, y0: number, x1: number, y1: number) => boolean): [number, number] | null {
  const len = Math.hypot(dx, dy);
  if (!len) return null;
  const ux = dx / len, uy = dy / len;
  let x = px, y = py, fx = px, fy = py, steps = 0;
  for (let i = 0; i < reach * 2 && steps < reach; i++) {
    fx += ux; fy += uy;
    const sx = Math.sign(Math.round(fx) - x), sy = Math.sign(Math.round(fy) - y);
    if (!sx && !sy) continue;
    const along: [number, number][] = Math.abs(ux) >= Math.abs(uy) ? [[sx, sy], [sx, 0], [0, sy]] : [[sx, sy], [0, sy], [sx, 0]];
    const go = along.find(([a, b]) => (a || b) && open(x, y, x + a, y + b)) ?? [0, 0];
    x += go[0]; y += go[1];
    if (go[0] || go[1]) steps++;
    /* a way that is shut is given up from here, so that the rest of the push slides along it */
    if (go[0] !== sx) fx = x;
    if (go[1] !== sy) fy = y;
  }
  return x === px && y === py ? null : [x, y];
}

/** Which slice of a wheel the stick points at: 0 is the top, clockwise. -1 while it rests. */
export function wheelSlice(s: NormalizedStick, slices: number) {
  if (s.magnitude < 0.45) return -1;
  const turn = (Math.atan2(s.x, -s.y) / (Math.PI * 2) + 1) % 1;
  return Math.round(turn * slices) % slices;
}
