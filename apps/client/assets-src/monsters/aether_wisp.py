"""Aether wisp: a knot of cold light in a broken glass husk, shards circling it, tails of light below."""
import math

import moves
from bodies import common, eyes
from kit import Model, keys, sheet, tube, v, wave

Y = 1.25


def model():
    m = Model('aether_wisp', voxel=0.011, tris=2200, seed=54)
    m.height = 1.85
    common(m)
    m.mat('core', 0x2a78c0, 0x9ad4ff, 0xf4fcff, 'skin', glow=1.0)
    m.mat('husk', 0x060c16, 0x1c3050, 0x4a70a0, 'horn')
    m.mat('glass', 0x10304e, 0x3f86c8, 0x9cd0f4, 'horn', glow=0.35)
    m.mat('eye', 0x04101c, 0x0a2038, 0x1c3c60, 'skin')
    m.bone('root', (0, Y, 0))
    m.bone('core', (0, Y, 0), 'root')
    m.bone('husk', (0, Y, 0), 'root')
    m.bone('orbit', (0, Y, 0), 'root')
    m.bone('tail1', (0, Y - 0.14, 0), 'root')
    m.blob('core', 'core', (0, Y, 0), (0.12, 0.17, 0.12), k=0.02)
    for s in (-1, 1):   # a suggestion of a face in the light
        m.cut((s * 0.048, Y + 0.035, 0.115), 0.028, mat='eye')
    m.cut((0, Y - 0.06, 0.115), 0.022, mat='eye')
    for i in range(14):
        a = i * 2.39996
        h = 1 - (i + 0.5) / 14 * 2
        r = math.sqrt(1 - h * h)
        d = v(math.cos(a) * r, h, math.sin(a) * r)
        if d[2] > 0.55:
            continue
        t = v(-d[2], 0, d[0]) / max(1e-6, math.hypot(d[0], d[2]))
        u = v(d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0])
        at = lambda p, q, k=0.25: v(0, Y, 0) + d * v(k, k * 1.3, k) + t * p + u * q
        pts = [at(-0.12, -0.07), at(0.11, -0.09), at(0.02, 0.15, 0.28)]
        m.add(sheet([[pts[0], pts[1]], [pts[2], pts[2] + v(0.002, 0, 0)]]), 'husk', 'glass' if i % 3 == 0 else 'husk')
        m.add(tube(pts + pts[:1], [0.012] * 4, 4, 2), 'husk', 'husk')
    for i in range(7):
        a = i / 7 * 2 * math.pi
        x, y, z, h = math.cos(a) * 0.5, Y + math.sin(a * 2) * 0.14, math.sin(a) * 0.5, 0.12 + (i % 3) * 0.045
        m.add(tube([(x, y - h, z), (x, y - h * 0.2, z), (x * 0.96, y + h, z * 0.96)], [0.002, 0.046, 0.002], 4, 3), 'orbit', 'glass')
        m.add(tube([(x, y - h * 0.55, z), (x * 1.03, y - h * 0.15, z * 1.03), (x, y + h * 0.2, z)], [0.001, 0.016, 0.001], 5, 2), 'orbit', 'core')
    for i in range(6):
        a = i / 6 * 2 * math.pi
        x, z = math.cos(a) * 0.09, math.sin(a) * 0.09
        m.add(tube([(x, Y - 0.15, z), (x * 2, Y - 0.38, z * 2 - 0.03), (x * 1.2 + 0.05, Y - 0.6, z - 0.1), (x * 1.8, Y - 0.82 - (i % 2) * 0.1, z - 0.2)], [0.04, 0.022, 0.012, 0.001], 5, 6), 'tail1', 'core' if i % 2 else 'glass')

    def spin(p, t, turns=1.0, k=1.0):
        p['orbit'] = (0.12 * wave(t, 1, 0.1), t * 2 * math.pi * turns, 0.1 * wave(t))
        p['husk'] = (0.1 * wave(t, 1, 0.3), -0.35 * wave(t) * k, 0.08 * wave(t, 1, 0.6))

    def idle(t):
        p = {'@root': (0, 0.06 * wave(t), 0), 'core': (0, 0.3 * wave(t, 1, 0.2), 0), 'tail1': (0.1 * wave(t, 1, 0.2), 0, 0.16 * wave(t)), '@core': (0, 0.015 * wave(t, 3), 0)}
        spin(p, t)
        return p

    def walk(t):
        p = {'@root': (0, 0.04 * wave(t, 2), 0), 'root': (0.22, 0, 0), 'tail1': (0.55 + 0.1 * wave(t, 2), 0, 0.1 * wave(t))}
        spin(p, t)
        return p

    def bolt(t):
        back, hit = moves.beats(t)
        p = {'@root': (0, -0.1 * hit, -0.18 * back + 0.4 * hit), '@orbit': (0, 0, -0.2 * back + 0.25 * hit), 'tail1': (-0.4 * back + 0.9 * hit, 0, 0), '@husk': (0, 0, -0.18 * hit)}
        spin(p, t)
        return p

    def flare(t):
        back, hit = moves.beats(t)
        p = {'@root': (0, 0.14 * back - 0.05 * hit, 0.14 * hit), '@husk': (0, 0.22 * hit, -0.1 * hit), '@orbit': (0, 0, 0.2 * hit), 'core': (-0.4 * back + 0.5 * hit, 0, 0)}
        spin(p, t, 2.0, 2.0)
        return p

    def wind(t):
        p = {'@root': (0, 0.14 + 0.02 * wave(t, 5), -0.1), '@husk': (0.03 * wave(t, 7), 0.14, 0), '@orbit': (0, 0.14, 0), 'tail1': (-0.3, 0, 0.2 * wave(t, 3))}
        spin(p, t, 1.0, 2.0)
        return p

    def hurt(t):
        f = moves.flinch(t)
        return {'@root': (0.06 * f, -0.04 * f, -0.18 * f), 'root': (-0.4 * f, 0, 0.3 * f), '@husk': (-0.08 * f, 0.06 * f, 0)}

    def die(t):   # the light goes out and the pieces fall
        drop = keys(t, (0, 0), (0.2, -0.05), (0.85, 1), (1, 1))
        return {'@root': (0, 0, 0), '@core': (0, -1.1 * drop, 0), '@husk': (0.1 * drop, -0.95 * drop, -0.14 * drop), '@orbit': (0, -1.05 * drop, 0),
                '@tail1': (0, -0.45 * drop, 0), 'husk': (1.4 * drop, 0.6 * drop, 0.5 * drop), 'orbit': (0.35 * drop, 1.2 * drop, 0.25 * drop), 'tail1': (1.45 * drop, 0, 0)}

    m.clip('idle', 3.0, idle, frames=24)
    m.clip('walk', 1.4, walk, frames=20)
    m.clip('attack', 0.7, bolt, frames=20)
    m.clip('attack2', 0.8, flare, frames=20)
    m.clip('wind', 0.6, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 0.95, die)
    return m
