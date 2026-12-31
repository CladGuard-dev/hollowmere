// The Ember Hour: a few hours each evening, UK time, when training and gathering pay a little more. The
// clock is Europe/London's, so it keeps to 4pm through both GMT and British Summer Time. Everything here
// is a pure sum over the time given, so a restart in the middle of the window changes nothing.

export interface KindledWatchConfig {
  eventId: string;
  name: string;
  timezone: 'Europe/London';
  startHourLocal: number;
  endHourLocal: number;
  xpMultiplier: number;
  /** For accounts under NEW_ACCOUNT_DAYS old, multiplied on top of xpMultiplier. */
  newPlayerBonusXpMultiplier: number;
  progressionDropMultiplier: number;
  gatheringYieldMultiplier: number;
  crucibleMarksMultiplier: number;
  affectRareTradeableUniques: boolean;
}

export interface KindledWatchStatus {
  isActive: boolean;
  secondsUntilStart: number;
  secondsUntilEnd: number;
  activeBeatLabel?: string;
}

export const EMBER_HOUR: KindledWatchConfig = {
  eventId: 'ember_hour',
  name: 'The Ember Hour',
  timezone: 'Europe/London',
  startHourLocal: 16,
  endHourLocal: 20,
  xpMultiplier: 1.3,
  newPlayerBonusXpMultiplier: 1.15,
  progressionDropMultiplier: 1.2,
  gatheringYieldMultiplier: 1.15,
  crucibleMarksMultiplier: 1.5,
  affectRareTradeableUniques: false,
};

export const NEW_ACCOUNT_DAYS = 7;

/** What drops more often in the window: the makings of sigils, spells and Wardens' work, none of it rare gear. */
export const EMBER_DROPS: ReadonlySet<string> = new Set(['raw_aether', 'tide_shard', 'stone_shard', 'ember_shard', 'gale_shard', 'astral_shard', 'sigil_blank', 'monster_trophy']);
/** What a gatherer now and then gets two of: timber, Gloomstone and wild herbs. */
export const emberGathers = (item: string) => item.endsWith('_logs') || item === 'gloomstone_ore' || item.startsWith('herb_');

export type EmberBeatId = 'timber' | 'ward' | 'crucible' | 'winddown';
export interface EmberBeat { id: EmberBeatId; hour: number; minute: number; label: string }
export const EMBER_BEATS: readonly EmberBeat[] = [
  { id: 'timber', hour: 16, minute: 30, label: 'Timber Rush' },
  { id: 'ward', hour: 17, minute: 30, label: 'Ward Alert' },
  { id: 'crucible', hour: 18, minute: 30, label: 'Crucible call' },
  { id: 'winddown', hour: 19, minute: 30, label: 'Last watch' },
];
/** A beat starts in the first few minutes of its time (so a restart can still catch it) and is named for half an hour. */
export const BEAT_START_MS = 10 * 60_000;
export const BEAT_LABEL_MS = 30 * 60_000;

const formats = new Map<string, Intl.DateTimeFormat>();
/** What the clock on the wall says in a timezone at an instant. */
function wallClock(at: number, zone: string) {
  let f = formats.get(zone);
  if (!f) formats.set(zone, (f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })));
  const part: Record<string, number> = {};
  for (const p of f.formatToParts(at)) if (p.type !== 'literal') part[p.type] = Number(p.value);
  return { year: part.year!, month: part.month!, day: part.day!, hour: part.hour!, minute: part.minute!, second: part.second! };
}

/** The instant a timezone's wall clock reads hour:minute, `days` after the day `at` falls on there. Not for the hour the clocks jump. */
export function zonedInstant(at: number, zone: string, hour: number, minute = 0, days = 0) {
  const d = wallClock(at, zone);
  const wanted = Date.UTC(d.year, d.month - 1, d.day + days, hour, minute);
  const seen = wallClock(wanted, zone);
  return wanted - (Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute) - wanted);
}

export function emberStatus(at: number, config: KindledWatchConfig = EMBER_HOUR): KindledWatchStatus {
  const start = zonedInstant(at, config.timezone, config.startHourLocal), end = zonedInstant(at, config.timezone, config.endHourLocal);
  const isActive = at >= start && at < end;
  const next = at < start ? start : zonedInstant(at, config.timezone, config.startHourLocal, 0, 1);
  const beat = isActive ? [...EMBER_BEATS].reverse().find((b) => {
    const t = zonedInstant(at, config.timezone, b.hour, b.minute);
    return at >= t && at < t + BEAT_LABEL_MS;
  }) : undefined;
  return {
    isActive,
    secondsUntilStart: isActive ? 0 : Math.ceil((next - at) / 1000),
    secondsUntilEnd: isActive ? Math.ceil((end - at) / 1000) : 0,
    ...(beat ? { activeBeatLabel: beat.label } : {}),
  };
}
