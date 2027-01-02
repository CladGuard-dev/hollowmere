import { describe, expect, it } from 'vitest';
import { WARBAND, warbandCap, warbandSquad } from '@hollowmere/shared';
import { Warband, far, type Battlefield, type Foe, type Point } from '../src/warband/warband.js';

/** An open field with straight-line ways, and walls where asked. */
function field() {
  const foes = new Map<number, Foe>(), walls = new Set<string>(), blows: [number, number, number][] = [];
  const f = {
    tick: 0,
    open: (x: number, y: number) => !walls.has(`${x},${y}`),
    path(from: Point, to: Point) {
      const out: Point[] = [];
      let { x, y } = from;
      while (x !== to.x || y !== to.y) {
        x += Math.sign(to.x - x);
        y += Math.sign(to.y - y);
        if (walls.has(`${x},${y}`)) return [];
        out.push({ x, y });
      }
      return out;
    },
    foes: () => foes.values(),
    foe: (id: number) => foes.get(id),
    strike(u, foe, damage) {
      blows.push([u.id, foe.id, damage]);
      foe.hp -= damage;
      if (foe.hp <= 0) foes.delete(foe.id);
    },
  } satisfies Battlefield;
  return { f, foes, walls, blows };
}
const make = () => {
  const t = field();
  const squad = new Warband(['dire_boar', 'ash_wolf', 'cinder_wisp'], { x: 50, y: 50 }, t.f, () => 0.5);
  const leader = { x: 50, y: 50, down: false };
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      t.f.tick++;
      squad.tick(leader);
    }
  };
  const foe = (id: number, x: number, y: number, hp = 1000) => t.foes.set(id, { id, x, y, hp });
  return { ...t, squad, leader, run, foe };
};
const apart = (list: Point[]) => new Set(list.map((u) => `${u.x},${u.y}`)).size === list.length;

describe('warband', () => {
  it('has the squad sizes John asked for', () => {
    expect([1, 24, 25, 49, 50, 74, 75, 98, 99].map((l) => warbandCap(l, true))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
    expect(warbandCap(80, false)).toBe(3);
  });

  it('follows its master, never two on a tile', () => {
    const w = make();
    for (let i = 0; i < 20; i++) {
      w.leader.x += 2;
      w.run(1);
      expect(apart(w.squad.units)).toBe(true);
    }
    w.run(6);
    for (const u of w.squad.units) expect(far(u, w.leader)).toBeLessThanOrEqual(WARBAND.heel);
    expect(w.squad.units.every((u) => u.state === 'IDLE')).toBe(true);
  });

  it('attacks the foe it is set on, and comes back when it dies', () => {
    const w = make();
    w.squad.setStance('PASSIVE');
    w.foe(9, 62, 50, 30);
    w.run(3);
    expect(w.blows).toEqual([]);
    expect(w.squad.attack(9)).toBe(true);
    w.run(30);
    expect(w.foes.size).toBe(0);
    expect(new Set(w.blows.map((b) => b[0])).size).toBeGreaterThan(1);
    w.run(20);
    for (const u of w.squad.units) expect(far(u, w.leader)).toBeLessThanOrEqual(WARBAND.heel);
    expect(w.squad.attack(9)).toBe(false);
  });

  it('holds where it stands and never strays past the tether', () => {
    const w = make();
    w.run(2);
    const posts = w.squad.units.map((u) => ({ x: u.x, y: u.y }));
    w.squad.hold();
    w.leader.x += 15;
    w.foe(9, 60, 50);
    w.squad.attack(9);
    w.run(20);
    w.squad.units.forEach((u, i) => {
      expect(u.state).toBe('HOLD_POSITION');
      expect(far(u, posts[i]!)).toBeLessThanOrEqual(WARBAND.tether);
    });
    expect(w.blows).toEqual([]);
    w.foe(10, posts[0]!.x + 2, posts[0]!.y);
    w.run(8);
    expect(w.blows.some((b) => b[1] === 10)).toBe(true);
    w.squad.units.forEach((u, i) => expect(far(u, posts[i]!)).toBeLessThanOrEqual(WARBAND.tether));
  });

  it('breaks off past the leash, even when holding', () => {
    const w = make();
    w.squad.hold();
    w.leader.x += WARBAND.leash + 5;
    w.run(1);
    expect(w.squad.units.every((u) => u.state === 'RETREAT' && u.post === null)).toBe(true);
    w.run(40);
    for (const u of w.squad.units) expect(far(u, w.leader)).toBeLessThanOrEqual(WARBAND.heel);
  });

  it('retreats when its master goes down, and follows once they are up', () => {
    const w = make();
    w.foe(9, 56, 50);
    w.squad.setStance('AGGRESSIVE');
    w.run(6);
    w.leader.down = true;
    w.run(1);
    expect(w.squad.units.every((u) => u.state === 'RETREAT' && u.target === null)).toBe(true);
    expect(w.squad.ordered).toBeNull();
    const blows = w.blows.length;
    w.run(5);
    expect(w.blows.length).toBe(blows);
    w.leader.down = false;
    w.foes.clear();
    w.run(8);
    expect(w.squad.units.every((u) => u.state === 'IDLE')).toBe(true);
  });

  it('is set down beside its master when it cannot get there', () => {
    const w = make();
    // walled in where they stand
    for (let y = 46; y <= 54; y++) for (let x = 46; x <= 54; x++) if (Math.max(Math.abs(x - 50), Math.abs(y - 50)) === 4) w.walls.add(`${x},${y}`);
    w.leader.x = 70;
    w.run(WARBAND.stuckTicks + 1);
    for (const u of w.squad.units) expect(far(u, w.leader)).toBeLessThanOrEqual(2); // beside, then out to its place in the spread
  });

  it('only a defensive squad waits to be provoked, and a fallen beast gets up', () => {
    const w = make();
    w.foe(9, 57, 50);
    w.run(5);
    expect(w.blows).toEqual([]);
    const boar = w.squad.units[0]!;
    w.squad.hurt(boar, 10_000);
    expect(boar.hp).toBe(0);
    w.run(WARBAND.downTicks + 1);
    expect(boar.hp).toBe(boar.max);
  });
});

describe('warband orders', () => {
  it('goes round the far side when told to flank, and hits harder from there', () => {
    const { squad, run, foe, blows } = make();
    expect(squad.flank()).toBe(false);
    foe(9, 53, 50);
    squad.attack(9);
    run(1);
    expect(squad.flank()).toBe(true);
    run(12);
    const wolf = squad.units[1]!;
    expect(far(wolf, { x: 50, y: 50 })).toBeGreaterThan(far({ x: 53, y: 50 }, { x: 50, y: 50 }));
    expect(Math.max(...blows.filter((b) => b[0] === wolf.id).map((b) => b[2]))).toBe(Math.round(8 * (1 + WARBAND.flank.more)));
  });
  it('scatters away from its master and one another, then comes back', () => {
    const { squad, run } = make();
    squad.scatter();
    run(4);
    expect(squad.units.every((u) => u.state === 'FLANK_SCATTER' && far(u, { x: 50, y: 50 }) >= 3)).toBe(true);
    expect(apart(squad.units)).toBe(true);
    run(12);
    expect(squad.units.every((u) => far(u, { x: 50, y: 50 }) <= WARBAND.heel)).toBe(true);
  });
  it('goes all in once, then is spent until it has rested', () => {
    const { squad, run, foe, blows } = make();
    squad.setStance('PASSIVE');
    foe(9, 54, 50);
    expect(squad.allIn()).toBe(true);
    expect(squad.allIn()).toBe(false);
    run(6);
    expect(blows.length).toBeGreaterThan(0);
    run(WARBAND.allIn.rest);
    expect(squad.allIn()).toBe(true);
  });
  it('lets only the kinds a level allows be chosen, and fills the rest', () => {
    expect(warbandSquad(['bone_golem', 'ash_wolf'], 1, 2)).toEqual(['ash_wolf', 'ash_wolf']);
    expect(warbandSquad(['bone_golem', 'nonsense'], 40, 3)).toEqual(['bone_golem', 'ash_wolf', 'cinder_wisp']);
  });
});
