"""Wings, and how things in the air move. Bones: chest, wingL/R at the shoulder, tipL/R at the wrist."""
import numpy as np

import moves
from bodies import SIDES
from kit import keys, sheet, tube, v, wave


def bones(m, shoulder, wrist, parent='chest'):
    for s, side in SIDES:
        m.bone('wing' + side, (s * shoulder[0], shoulder[1], shoulder[2]), parent)
        m.bone('tip' + side, (s * wrist[0], wrist[1], wrist[2]), 'wing' + side)


def _bend(side, at):
    """Weights across the wrist, so the membrane folds there without tearing."""
    def weights(p):
        t = np.clip((np.abs(p[:, 0]) - at + 0.12) / 0.24, 0, 1)
        return {'wing' + side: 1 - t, 'tip' + side: t}
    return weights


def bat(m, shoulder, elbow, wrist, tips, root, mats, r=0.05):
    """A leather wing: arm and finger bones with skin slung between them. tips run from the point of the wing
    inwards, root is where the skin meets the body."""
    arm, skin, claw = mats
    bones(m, shoulder, wrist)
    for s, side in SIDES:
        flip = lambda p: v(s * p[0], p[1], p[2])
        sh, el, wr, rt = flip(shoulder), flip(elbow), flip(wrist), flip(root)
        ends = [flip(t) for t in tips]
        w = _bend(side, wrist[0])
        m.add(tube([sh, el, wr], [r * 1.7, r * 1.2, r * 0.9], 8, 5), 'wing' + side, arm, weights=w)
        for e in ends:
            mid = wr + (e - wr) * 0.5 + v(0, 0.06, 0.03)
            m.add(tube([wr, mid, e], [r * 0.7, r * 0.45, 0.004], 5, 5), 'tip' + side, arm, weights=w)
        m.add(tube([wr, wr + v(s * 0.02, 0.1, 0.1), wr + v(s * 0.02, 0.08, 0.2)], [r * 0.6, r * 0.4, 0.002], 5, 3), 'tip' + side, claw)
        hem = [wr] + ends + [rt]

        def lead(u):   # the spar the skin hangs from: body, elbow, wrist, then the wrist again for each finger
            return (sh + (el - sh) * u * 2) if u < 0.5 else (el + (wr - el) * (u - 0.5) * 2)
        for i in range(len(hem) - 1):
            a, b = hem[i], hem[i + 1]
            if i == 0:
                continue
            sag = [a + (b - a) * u + (wr - (a + b) / 2) * 0.22 * np.sin(u * np.pi) for u in np.linspace(0, 1, 7)]
            if i == len(hem) - 2:
                top = [wr + (lead(1 - u) - wr) for u in np.linspace(0, 1, 7)]
                rows = [top, [(p + q) / 2 + v(0, -0.02, 0) for p, q in zip(top, sag)], sag]
            else:
                rows = [[wr + (p - wr) * k for p in sag] for k in (0.02, 0.4, 0.7, 1.0)]
            m.add(sheet(rows, [[j / (len(rows) - 1)] * 7 for j in range(len(rows))]), 'tip' + side, skin, weights=w)


def feathers(m, shoulder, wrist, tip, mats, chord=0.3, n=15):
    """A bird's wing: a bony leading edge, long primaries past the wrist, a row of coverts over them."""
    cover, flight, dark = mats
    bones(m, shoulder, wrist)
    for s, side in SIDES:
        sh, wr, tp = (v(s * p[0], p[1], p[2]) for p in (shoulder, wrist, tip))
        w = _bend(side, wrist[0])
        m.add(tube([sh, (sh + wr) / 2 + v(0, 0.04, 0.03), wr, tp], [0.06, 0.045, 0.03, 0.008], 7, 5), 'wing' + side, cover, weights=w)
        for i in range(n):
            u = i / (n - 1)
            top = sh + (wr - sh) * min(1, u * 1.7) if u < 0.59 else wr + (tp - wr) * (u - 0.59) / 0.41 * 0.7
            out = max(0.0, u - 0.55) / 0.45
            end = top + v(s * chord * 1.5 * out ** 1.3, -0.02, -chord * (1.0 + 0.5 * np.sin(u * np.pi) - 0.45 * out))
            m.add(tube([top, (top + end) / 2 + v(0, 0.012, 0), end], [0.04, 0.046, 0.004], 5, 4, flat=0.22), 'tip' + side, dark if i % 3 == 2 else flight, weights=w)
            mid = top + (end - top) * 0.5
            m.add(tube([top + v(0, 0.025, 0.01), (top + mid) / 2 + v(0, 0.03, 0), mid], [0.036, 0.036, 0.003], 4, 3, flat=0.3), 'tip' + side, cover, weights=w)


def flyer(m, hover, beat=2, big=0.55, speed=1.0):
    """Clips for something that stays in the air until it dies. hover: height of the body, unscaled."""

    def flap(p, t, amp, turns):
        a, b = amp * wave(t, turns), amp * 0.8 * wave(t, turns, -0.16)
        for s, side in SIDES:
            moves.add(p, 'wing' + side, 0, 0, s * a)
            moves.add(p, 'tip' + side, 0, 0, s * b)
        p.setdefault('@root', (0, 0, 0))
        moves.add(p, '@root', 0, -0.05 * amp * wave(t, turns, 0.1), 0)

    def legs(p, a):
        moves.add(p, 'legL', a), moves.add(p, 'legR', a)

    def idle(t):
        p = {'head': (0.06 * wave(t, 1, 0.3), 0.14 * wave(t, 1, 0.6), 0), 'jaw': (0.08, 0, 0),
             'tail1': (0.08 * wave(t, 1, 0.2), 0.2 * wave(t), 0), 'tail2': (0, 0.25 * wave(t, 1, -0.2), 0), 'tail3': (0, 0.3 * wave(t, 1, -0.4), 0)}
        flap(p, t, big * 0.8, beat)
        legs(p, 0.12 * wave(t, 1, 0.4))
        return p

    def walk(t):
        p = {'chest': (0.18, 0, 0.05 * wave(t)), 'head': (-0.14, 0, 0), 'tail1': (0.1, 0.25 * wave(t), 0), 'tail2': (0, 0.3 * wave(t, 1, -0.2), 0)}
        flap(p, t, big, beat)
        legs(p, 0.45)
        return p

    def strike(side_on):
        def fn(t):
            back, hit = moves.beats(t)
            turn = (-0.5 * back + 0.7 * hit) if side_on else 0.0
            p = {'@root': (0, hover * (0.1 * back - 0.18 * hit), -0.14 * back + 0.24 * hit), 'chest': (-0.35 * back + 0.35 * hit, turn, -0.4 * turn),
                 'head': (-0.2 * back + 0.1 * hit, -0.5 * turn, 0), 'jaw': (0.75 * max(back, hit), 0, 0), 'tail1': (-0.4 * back + 0.5 * hit, turn, 0)}
            for s, side in SIDES:
                a = 0.9 * back - 0.55 * hit
                moves.add(p, 'wing' + side, 0, -s * 0.35 * hit, s * a)
                moves.add(p, 'tip' + side, 0, -s * 0.25 * hit, s * a * 0.8)
            legs(p, 0.3 * back - 1.2 * hit)
            return p
        return fn

    def wind(t):
        p = {'@root': (0, 0.08 * hover, -0.08), 'chest': (-0.3, 0, 0.02 * wave(t, 4)), 'head': (0.15, 0, 0.06 * wave(t, 3)), 'jaw': (0.7, 0, 0), 'tail1': (0.4, 0, 0)}
        for s, side in SIDES:
            moves.add(p, 'wing' + side, 0, 0, s * (0.85 + 0.08 * wave(t, 3)))
            moves.add(p, 'tip' + side, 0, 0, s * 0.45)
        legs(p, -0.8)
        return p

    def hurt(t):
        f = moves.flinch(t)
        p = {'@root': (0, 0.05 * f, -0.14 * f), 'chest': (-0.35 * f, 0.15 * f, 0.2 * f), 'head': (-0.35 * f, 0.2 * f, 0), 'jaw': (0.55 * max(0, f), 0, 0)}
        for s, side in SIDES:
            moves.add(p, 'wing' + side, 0, 0, s * 0.6 * f)
        return p

    def die(t):
        drop = keys(t, (0, 0), (0.15, -0.02), (0.6, 1), (0.72, 0.94), (1, 1))
        fold = keys(t, (0, 0), (0.55, 1), (1, 1))
        p = {'@root': (0, -hover * 0.82 * drop, 0), 'root': (0.35 * fold, 0, 1.1 * fold), 'head': (0.4 * fold, 0.3 * fold, 0), 'jaw': (0.45 * fold, 0, 0),
             'tail1': (-0.3 * fold, 0, 0)}
        for s, side in SIDES:
            moves.add(p, 'wing' + side, 0, -s * 0.9 * fold, -s * 0.15 * fold)
            moves.add(p, 'tip' + side, 0, -s * 0.8 * fold, -s * 0.2 * fold)
        legs(p, -0.6 * fold)
        return p

    m.clip('idle', 2.0, idle, frames=24)
    m.clip('walk', 1.1 / speed, walk, frames=20)
    m.clip('attack', 0.72, strike(False), frames=20)
    m.clip('attack2', 0.8, strike(True), frames=20)
    m.clip('wind', 0.6, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 0.95, die)
