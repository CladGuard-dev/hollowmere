"""Erased shade: the outline of a person mostly rubbed away: torn pale cloth over nothing, lit from inside."""
import math

import numpy as np

import moves
from bodies import Biped, SIDES
from kit import Model, keys, noise, sheet, tube, v


def model():
    m = Model('erased_shade', voxel=0.012, tris=3600, seed=78)
    m.height = 2.1
    m.mat('veil', 0x22222a, 0x62606c, 0xaaa8b4, 'cloth')
    m.mat('inner', 0x08070c, 0x1c1a24, 0x3c3848, 'cloth')
    m.mat('page', 0x3c3a30, 0x948c74, 0xd0c8ac, 'wax')
    m.mat('light', 0x5a9a80, 0xd8f0e4, 0xffffff, 'skin', glow=1.0)
    b = Biped(m, hunch=0.1, broad=0.88, chest=0.8, waist=0.62, arm=0.55, reach=1.2, hand=1.25, head=1.0, skin='inner', torso='veil', upper='veil', fore='inner', legless=True, claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    m.blob('head', 'veil', (0, y + 0.01, z - 0.02), (0.11, 0.15, 0.11), k=0.02)
    m.cut((0, y - 0.01, z + 0.1), 0.082, k=0.02, mat='inner')
    m.add(tube([(0.004, y + 0.055, z + 0.04), (-0.01, y - 0.005, z + 0.055), (0.006, y - 0.07, z + 0.03)], [0.004, 0.034, 0.004], 7, 5, flat=0.5), 'head', 'light')
    for i in range(12):   # it is coming apart at the edges
        a = i / 12 * 2 * math.pi
        p = v(math.sin(a) * 0.1, y + 0.08 + 0.03 * (i % 2), z - 0.03 + math.cos(a) * 0.09)
        m.add(tube([p, p + v(math.sin(a) * 0.08, 0.05 + (i % 3) * 0.04, -0.06), p + v(math.sin(a) * 0.12, 0.06 + (i % 3) * 0.06, -0.16)], [0.03, 0.016, 0.001], 4, 4, flat=0.25), 'head', 'veil')
    n = 23
    cols = np.linspace(0, 2 * math.pi, n)
    for top, hem, r0, r1, mat in ((1.3, 0.34, 0.16, 0.27, 'veil'), (1.1, 0.55, 0.14, 0.2, 'inner')):
        hems = [hem + m.rng.uniform(-0.08, 0.1) + (0.22 if i % 2 else -0.08) for i in range(n)]
        hems[-1] = hems[0]
        rows = [[(math.sin(a) * (r0 + (r1 - r0) * t), top + (hems[i] - top) * t, math.cos(a) * (r0 + (r1 - r0) * t) * 0.75 + f(1.0) - 0.03 - 0.14 * t * t) for i, a in enumerate(cols)] for t in (0, 0.4, 0.72, 1.0)]
        m.add(sheet(rows, [[t] * n for t in (0, 0.4, 0.72, 1.0)]), 'hips', mat)
    for i in range(14):   # scraps of the writing rubbed off it
        a = i * 2.39996
        p = v(math.sin(a) * (0.34 + (i % 3) * 0.05), 0.6 + (i % 7) * 0.17, math.cos(a) * 0.3)
        u = v(math.cos(i), math.sin(i * 1.7) * 0.6, math.sin(i)) * 0.045
        m.add(tube([p - u, p + u], [0.014, 0.014], 4, 1, flat=0.2), 'chest', 'page')
    for s, side in SIDES:
        wr = b.wrist[side]
        for i in range(4):   # long thin fingers
            a = wr + v((i - 1.5) * 0.028, -0.09, 0.03)
            m.add(tube([a, a + v((i - 1.5) * 0.015, -0.11, 0.06), a + v((i - 1.5) * 0.025, -0.23, 0.05)], [0.014, 0.009, 0.001], 4, 4), f'hand{side}', 'inner')
        for i in range(3):
            a = wr + v(s * (i - 1) * 0.025, 0.14, -0.03)
            m.add(tube([a, a + v(s * 0.03, -0.17, -0.05), a + v(s * 0.01, -0.34 - i * 0.05, -0.1)], [0.036, 0.02, 0.001], 4, 4, flat=0.25), f'armL{side}', 'veil')
    m.disp(lambda p: (noise(p, 22) - 0.5) * 0.02)
    moves.biped(m, 'claw', stoop=0.08, speed=0.8)

    def idle(t):
        b_ = math.sin(t * 2 * math.pi)
        return {'@root': (0, 0.06 + 0.05 * b_, 0), 'chest': (0.03 * b_, 0.07 * math.sin(t * 2 * math.pi + 1), 0), 'head': (0.08 * math.sin(t * 4 * math.pi), 0.12 * b_, 0.06 * math.sin(t * 6 * math.pi)),
                'armUL': (-0.15, 0, -0.35 - 0.1 * b_), 'armUR': (-0.15, 0, 0.35 + 0.1 * b_), 'armLL': (-0.35, 0, 0), 'armLR': (-0.35, 0, 0)}

    def walk(t):
        p = idle(t)
        p['chest'], p['hips'] = (0.24, 0, 0), (0.3 + 0.07 * math.sin(t * 4 * math.pi), 0, 0)
        return p

    def die(t):
        sink = keys(t, (0, 0), (0.25, -0.12), (1, 1))
        fold = keys(t, (0, 0), (0.7, 1), (1, 1))
        return {'@root': (0, -0.8 * sink, 0), 'hips': (-0.5 * fold, 0, -0.3 * fold), 'chest': (0.9 * fold, 0, -0.4 * fold), 'head': (0.6 * fold, -0.4 * fold, 0),
                'armUL': (-0.5 * fold, 0, -1.0 * fold), 'armUR': (-0.5 * fold, 0, 1.0 * fold)}

    m.clip('idle', 3.4, idle)
    m.clip('walk', 1.5, walk)
    m.clip('die', 1.1, die)
    return m
