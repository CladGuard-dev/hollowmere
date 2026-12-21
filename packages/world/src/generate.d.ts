export type SettlementType = 'village' | 'town' | 'city';
export interface Settlement { x: number; y: number; type: SettlementType; name: string; r: number; rr?: number }
/** A world object occupying one tile. Every object blocks movement. */
export interface WorldObject { t: string; k?: string; name?: string; home?: string; face?: number; lit?: boolean; look?: number }
/** [x0, y0, x1, y1, roofColour, kind] */
export type House = [number, number, number, number, number, string];
export interface GeneratedWorld {
  W: number;
  H: number;
  /** Tile types: 0 grass, 1 water, 2 path, 3 sand, 4 floor, 5 wall, 6 rocky, 7 bridge, 8 mud, 9 boulder, 10 road, 11 paving, 12 city wall */
  tiles: Uint8Array;
  obj: (WorldObject | null)[];
  land: Float32Array;
  settlements: Settlement[];
  start: Settlement;
  houses: House[];
  quarry: [number, number] | null;
  warden: [number, number] | null;
  /** The four elemental shrines: [x, y, element]. */
  shrines: [number, number, 'air' | 'fire' | 'earth' | 'water'][];
  dirName(x: number, y: number): string;
}
export function generateWorld(W?: number, H?: number): GeneratedWorld;
