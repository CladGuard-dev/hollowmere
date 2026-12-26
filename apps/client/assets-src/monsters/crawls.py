"""How legless and many-legged things move: spiders, grubs, leeches, serpents and toadstools."""
import moves
from bodies import SIDES
from kit import keys, wave


def spider(m, speed=1.0):
    """Bones: chest, head, jaw, tail1 (abdomen), and leg{0..3}{L,R} with foot{0..3}{L,R}."""

    def legs(p, lift=lambda i, side: 0.0, swing=lambda i, side: 0.0, bend=lambda i, side: 0.0):
        for s, side in SIDES:
            for i in range(4):
                moves.add(p, f'leg{i}{side}', 0, -s * swing(i, side), s * lift(i, side))
                moves.add(p, f'foot{i}{side}', 0, 0, s * bend(i, side))

    def idle(t):
        p = {'@chest': (0, 0.012 * wave(t), 0), 'head': (0.05 * wave(t, 1, 0.3), 0.12 * wave(t, 1, 0.6), 0), 'jaw': (0.12 + 0.14 * max(0, wave(t, 3)), 0, 0),
             'tail1': (0.07 * wave(t, 1, 0.2), 0, 0)}
        legs(p, lift=lambda i, side: 0.35 * max(0, wave(t, 2, 0.1)) if (i, side) == (0, 'R') else 0.0)
        return p

    def walk(t):
        step = lambda i, side: ((i + (side == 'R')) % 2) * 0.5   # diagonal sets of four
        p = {'@chest': (0, 0.02 * wave(t, 2), 0), 'chest': (0, 0.05 * wave(t), 0), 'tail1': (0, -0.1 * wave(t), 0), 'jaw': (0.15, 0, 0)}
        legs(p, lift=lambda i, side: 0.32 * max(0, wave(t, 1, step(i, side) + 0.25)), swing=lambda i, side: 0.26 * wave(t, 1, step(i, side)))
        return p

    def pounce(t):
        back, hit = moves.beats(t)
        p = {'@root': (0, 0.12 * back + 0.05 * hit, -0.16 * back + 0.26 * hit), 'chest': (-0.3 * back + 0.25 * hit, 0, 0), 'tail1': (0.2 * back - 0.3 * hit, 0, 0),
             'jaw': (keys(t, (0, 0.1), (0.2, 1.1), (0.34, 0.0), (0.55, 0.4), (1, 0.1)), 0, 0)}
        legs(p, lift=lambda i, side: (1.0 * back + 0.2 * hit) if i == 0 else (-0.12 * back), swing=lambda i, side: (0.5 * hit if i < 2 else -0.3 * hit))
        return p

    def stab(t):   # one long foreleg, then the fangs
        back, hit = moves.beats(t)
        p = {'@root': (0, 0, -0.06 * back + 0.14 * hit), 'chest': (-0.15 * back + 0.2 * hit, -0.25 * back + 0.3 * hit, 0), 'jaw': (0.8 * hit, 0, 0), 'head': (0, 0.2 * hit, 0)}
        legs(p, lift=lambda i, side: (1.25 * back - 0.1 * hit) if (i, side) == (0, 'L') else 0.0, swing=lambda i, side: (0.8 * hit) if (i, side) == (0, 'L') else 0.0,
             bend=lambda i, side: (-0.9 * back + 0.5 * hit) if (i, side) == (0, 'L') else 0.0)
        return p

    def wind(t):
        p = {'@root': (0, 0.06, -0.1), 'chest': (-0.45, 0, 0.02 * wave(t, 4)), 'jaw': (1.0, 0, 0), 'tail1': (0.3, 0, 0)}
        legs(p, lift=lambda i, side: 1.15 + 0.12 * wave(t, 3, 0.5 * (side == 'R')) if i == 0 else (0.45 if i == 1 else -0.1))
        return p

    def hurt(t):
        f = moves.flinch(t)
        p = {'@root': (0, -0.04 * f, -0.14 * f), 'chest': (-0.2 * f, 0.15 * f, 0.12 * f), 'jaw': (0.7 * max(0, f), 0, 0)}
        legs(p, bend=lambda i, side: -0.2 * f)
        return p

    def die(t):   # over on its back, legs curling in
        roll = keys(t, (0, 0), (0.6, 1), (0.75, 0.94), (1, 1))
        curl = keys(t, (0, 0), (0.45, 0.3), (1, 1))
        p = {'root': (0, 0, 3.14 * roll), '@root': (0, 0.5 * roll, 0), 'jaw': (0.6 * curl, 0, 0)}
        legs(p, lift=lambda i, side: -0.2 * curl + 0.2 * wave(t, 4, i * 0.2) * (1 - curl), bend=lambda i, side: -1.3 * curl)
        return p

    m.clip('idle', 2.4, idle, frames=20)
    m.clip('walk', 0.6 / speed, walk, frames=16)
    m.clip('attack', 0.7, pounce, frames=20)
    m.clip('attack2', 0.75, stab, frames=20)
    m.clip('wind', 0.6, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 0.9, die)


def worm(m, n=5, speed=1.0):
    """Bones: head, jaw, and seg0 (front) .. seg{n-1} (tail), all on the ground."""

    def body(p, fn):
        for i in range(n):
            x, y, z, up = fn(i)
            moves.add(p, f'seg{i}', x, y, z)
            p[f'@seg{i}'] = (0, up, 0)

    def idle(t):
        p = {'head': (0.1 * wave(t, 1, 0.2), 0.2 * wave(t, 1, 0.55), 0), 'jaw': (0.1 + 0.2 * max(0, wave(t, 2)), 0, 0)}
        body(p, lambda i: (0, 0.06 * wave(t, 1, -0.15 * i), 0, 0.012 * wave(t, 2, -0.17 * i)))
        return p

    def walk(t):   # a hump running from tail to head
        p = {'head': (0.08 * wave(t, 2), 0.1 * wave(t), 0), 'jaw': (0.15, 0, 0)}
        body(p, lambda i: (-0.16 * wave(t, 1, 0.2 * i + 0.25), 0.12 * wave(t, 1, 0.18 * i), 0, 0.07 * max(0, wave(t, 1, 0.2 * i))))
        return p

    def lunge(t):   # rear and strike
        back, hit = moves.beats(t)
        p = {'head': (-0.55 * back + 0.45 * hit, 0, 0), 'jaw': (keys(t, (0, 0.1), (0.2, 1.0), (0.34, 0.05), (0.55, 0.4), (1, 0.1)), 0, 0),
             '@head': (0, 0.14 * back, -0.14 * back + 0.2 * hit)}
        body(p, lambda i: (-0.4 * back + 0.2 * hit if i == 0 else 0.0, 0, 0, max(0, 0.13 - i * 0.07) * back))
        return p

    def lash(t):   # sweep the whole front round
        back, hit = moves.beats(t)
        turn = -0.75 * back + 0.8 * hit
        p = {'head': (-0.15 * back, turn * 0.6, 0), 'jaw': (0.7 * max(back, hit), 0, 0), '@head': (0, 0.05 * back, 0.14 * hit)}
        body(p, lambda i: (0, turn * (0.55, 0.3, -0.15, -0.3, -0.3, -0.2)[min(i, 5)], 0, 0))
        return p

    def wind(t):
        p = {'head': (-0.75, 0, 0.06 * wave(t, 3)), 'jaw': (0.95, 0, 0), '@head': (0, 0.2, -0.16)}
        body(p, lambda i: (-0.45 if i == 0 else 0.0, 0.05 * wave(t, 4, -0.2 * i), 0, max(0, 0.17 - i * 0.09)))
        return p

    def hurt(t):
        f = moves.flinch(t)
        p = {'head': (-0.4 * f, 0.35 * f, 0), 'jaw': (0.6 * max(0, f), 0, 0), '@head': (0, 0.04 * f, -0.12 * f)}
        body(p, lambda i: (0, 0.18 * f * (-1) ** i, 0, 0.03 * max(0, f)))
        return p

    def die(t):
        roll = keys(t, (0, 0), (0.7, 1), (1, 1))
        p = {'head': (0.25 * roll, 0.4 * roll, 1.2 * roll), 'jaw': (0.55 * roll, 0, 0)}
        thrash = wave(t, 3) * (1 - roll)
        body(p, lambda i: (0, 0.35 * thrash * (-1) ** i + 0.22 * roll * (-1) ** (i // 2), 1.25 * roll, 0))
        return p

    m.clip('idle', 2.8, idle, frames=20)
    m.clip('walk', 0.9 / speed, walk, frames=16)
    m.clip('attack', 0.72, lunge, frames=20)
    m.clip('attack2', 0.85, lash, frames=20)
    m.clip('wind', 0.6, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 0.95, die)
