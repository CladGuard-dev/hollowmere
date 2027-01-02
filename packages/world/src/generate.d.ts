export type SettlementType = 'village' | 'town' | 'city';
export interface Settlement {
  x: number;
  y: number;
  type: SettlementType;
  name: string;
  r: number;
  rr?: number;
  capital?: boolean;
  /** Material tier (1 to 5) of the countryside around it. */
  tier: number;
}
/**
 * A world object occupying one tile. Every object blocks movement. In a decoded world the plain ones
 * (only `t` and `k`) are single frozen instances shared by every tile holding that kind: replace an
 * entry, never edit it.
 */
export interface WorldObject { t: string; k?: string; name?: string; home?: string; face?: number; lit?: boolean; look?: number; core?: number; ex?: number; master?: string; d?: string; s?: number; low?: number; roof?: number; veiled?: boolean }
/** [x0, y0, x1, y1, roofColour, kind] */
export type House = [number, number, number, number, number, string];
export interface GeneratedWorld {
  W: number;
  H: number;
  /** Tile types: 0 grass, 1 water, 2 path, 3 sand, 4 floor, 5 wall, 6 rocky, 7 bridge, 8 mud, 9 boulder, 10 road, 11 paving, 12 city wall */
  tiles: Uint8Array;
  obj: (WorldObject | null)[];
  /** Height field sampled every `landStep` tiles (row width ceil(W / landStep)); below 0.12 is open sea. */
  land: Float32Array;
  landStep: number;
  /** Land cover per tile, a REGION value. */
  region: Uint8Array;
  /** Named areas for map labels, at their centres; kind is a REGION value. */
  regions: { kind: number; name: string; x: number; y: number }[];
  /** 1 where a tile can be walked to from Hollowmere. */
  reach: Uint8Array;
  /** The Deepwild line: every tile with y < deepwildY is in the Deepwild. */
  deepwildY: number;
  /** Where the warning posts stand: [x, y]. */
  wildSigns: [number, number][];
  settlements: Settlement[];
  start: Settlement;
  houses: House[];
  /** Sheds, lean-tos and wings: x0, y0, x1, y1, the x0 and y0 of the house they stand against, and what each is. */
  annexes: [number, number, number, number, number, number, 'wing' | 'shed' | 'lean'][];
  quarry: [number, number] | null;
  warden: [number, number] | null;
  /** The four elemental shrines: [x, y, element]. */
  shrines: [number, number, 'air' | 'fire' | 'earth' | 'water'][];
  /** What the starter courtyard was laid over: [tile index, tile, object, reach]. Creature placing reads it. */
  beforeCourt: [number, number, WorldObject | null, number][];
  dirName(x: number, y: number): string;
}
export const WORLD_W: number;
export const WORLD_H: number;
export const LAND_STEP: number;
export const REGION: { readonly PLAINS: 0; readonly FOREST: 1; readonly MARSH: 2; readonly HIGHLANDS: 3; readonly LAKES: 4; readonly DEADWOOD: 5; readonly ASHLANDS: 6; readonly CRAGS: 7 };
/** Engine-independent sine and cosine, so every machine agrees to the last bit. */
export function dsin(a: number): number;
export function dcos(a: number): number;
export function dirNameFrom(x: number, y: number): (x: number, y: number) => string;
/** Builds the world from scratch: seconds of work, done at build time. Load it with decodeWorld instead. */
export function generateWorld(W?: number, H?: number): GeneratedWorld;
export declare const COURT: { dx: number; dy: number; west: number; east: number; north: number; south: number; gateDx: number; name: string };

/** Where the cellar rats come up, from their settlement's centre. */
export declare const CELLAR_RATS: { home: string; at: number[][] };
