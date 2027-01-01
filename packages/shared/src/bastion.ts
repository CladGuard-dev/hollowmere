/**
 * Bastion defence: hold the Wyrdstone Core against what comes up the lane. The server decides all of it
 * (apps/server/src/bastion/); these are the numbers both sides must agree on.
 */
import type { WarbandKind } from './warband.js';

export const BASTION_COMMAND = '/bastion';
export const BASTION_HP = 100;
export const BASTION_CORE_HP = 300;
/** Seconds to get ready, and between waves. The war horn cuts either short. */
export const BASTION_PREP_S = 40;
export const BASTION_LULL_S = 20;
/** The beasts lent to the first slice, one of each kind. */
export const BASTION_SQUAD: readonly WarbandKind[] = ['dire_boar', 'ash_wolf', 'cinder_wisp'];
export const BASTION_TIMBER = 10;

export type BuildableKind = 'spike_barricade';
export interface BuildableDef {
  name: string;
  timber: number;
  hp: number;
  /** Done to whatever strikes it. */
  spikes: number;
}
export const BUILDABLES: Record<BuildableKind, BuildableDef> = {
  spike_barricade: { name: 'Spike Barricade', timber: 5, hp: 120, spikes: 4 },
};

export type BastionHow = 'held' | 'core' | 'quit';
