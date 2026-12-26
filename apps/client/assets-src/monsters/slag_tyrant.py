"""Slag tyrant: a hunched heap of cooling furnace waste, chimneys on its back, an anvil for a fist."""
import math

import numpy as np

import moves
from bodies import common
from kit import Model, noise, tube, v


def model():
    m = Model('slag_tyrant', voxel=0.022, tris=6500, tex=768, seed=71)
    m.height = 3.95
    m.crisp = True
    m.mat('crust', 0x060404, 0x1e1614, 0x50403a, 'leather', mottle=0x2a0e06)
    m.mat('crust2', 0x0a0605, 0x2e201a, 0x6a5044, 'leather', mottle=0x46180a)
    m.mat('metal', 0x08090a, 0x282a30, 0x6c727a, 'leather', mottle=0x241006)
    m.mat('melt', 0x8a1a00, 0xff5a10, 0xffa840, 'skin', glow=1.0)
    m.mat('eye', 0xa85a00, 0xffb030, 0xffe8a0, 'skin', glow=1.0)
    common(m)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.9, 0), 'root')
    m.bone('chest', (0, 1.2, 0), 'hips')
    m.bone('head', (0, 1.78, 0.34), 'chest')
    m.bone('jaw', (0, 1.78, 0.46), 'head')

    def slag(bone, mat, c, r):
        c, r = v(c), v(r)
        m.blob(bone, mat, c, r * 0.9, k=0.05)
        for _ in range(9):
            d = v(m.rng.normal(), m.rng.normal(), m.rng.normal())
            d /= np.linalg.norm(d)
            m.blob(bone, mat, c + d * r * 0.78, r * m.rng.uniform(0.22, 0.38), k=0.035)

    def vein(bone, pts, r=0.038):
        m.add(tube(pts, [r * 0.4] + [r] * (len(pts) - 2) + [r * 0.3], 5, 5), bone, 'melt')

    slag('hips', 'crust', (0, 0.98, -0.05), (0.4, 0.32, 0.36))
    slag('chest', 'crust2', (0, 1.46, -0.02), (0.62, 0.48, 0.48))
    slag('chest', 'crust', (0, 1.86, -0.24), (0.54, 0.4, 0.42))
    vein('chest', [(-0.36, 1.72, 0.42), (-0.12, 1.47, 0.53), (-0.2, 1.15, 0.45)])
    vein('chest', [(0.38, 1.64, 0.42), (0.14, 1.37, 0.53), (0.24, 1.04, 0.4)])
    vein('chest', [(-0.12, 1.47, 0.53), (0, 1.42, 0.56), (0.14, 1.37, 0.53)], 0.028)
    m.blob('chest', 'melt', (0, 1.27, 0.44), (0.16, 0.18, 0.1), k=0.02)
    for i in range(5):   # the grate across its furnace
        x = -0.12 + i * 0.06
        m.add(tube([(x, 1.47, 0.52), (x, 1.27, 0.57), (x, 1.07, 0.5)], [0.015, 0.016, 0.015], 6, 4), 'chest', 'metal')
    for x, h, lean in ((-0.3, 0.72, -0.14), (0.06, 0.95, 0.02), (0.36, 0.6, 0.18)):
        a, c = v(x, 2.0, -0.34), v(x + lean, 2.0 + h, -0.46)
        m.add(tube([a, c], [0.15, 0.115], 10, 1), 'chest', 'metal')
        m.add(tube([c + (a - c) * 0.08, c + (c - a) * 0.02], [0.14, 0.14], 10, 1), 'chest', 'metal')
        m.add(tube([c, c + v(0, 0.035, 0)], [0.085, 0.06], 9, 1), 'chest', 'melt')
    slag('head', 'crust', (0, 1.86, 0.46), (0.25, 0.2, 0.22))
    for s in (-1, 1):
        m.blob('head', 'eye', (s * 0.095, 1.92, 0.69), (0.05, 0.028, 0.035), k=0.004)
    m.blob('head', 'melt', (0, 1.77, 0.66), (0.14, 0.045, 0.05), k=0.006)
    for i in range(5):
        x = -0.1 + i * 0.05
        m.add(tube([(x, 1.82, 0.69), (x, 1.75, 0.72)], [0.024, 0.002], 5, 2), 'head', 'crust')
        m.add(tube([(x + 0.025, 1.715, 0.68), (x + 0.025, 1.775, 0.71)], [0.022, 0.002], 5, 2), 'jaw', 'crust')
    for s, side in ((-1, 'L'), (1, 'R')):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.66, 1.7, 0), v(s * 0.86, 1.28, 0.04), v(s * 0.91, 0.92, 0.1)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        slag(up, 'crust2', sh + v(s * 0.08, -0.02, 0), (0.28, 0.28, 0.3))
        m.limb(up, 'crust', [(sh, 0.17), (el, 0.14)], k=0.05)
        slag(lo, 'crust', (el + wr) / 2, (0.18, 0.28, 0.18))
        vein(lo, [(s * 0.86, 1.34, 0.22), (s * 0.98, 1.14, 0.22), (s * 0.93, 0.94, 0.26)])
        if s > 0:   # the anvil
            block = lambda c, a, b: m.add(tube([v(c) + v(0, 0, -a[2]), v(c) + v(0, 0, a[2])], [b, b], 4, 1, flat=0.75), hd, 'metal')
            block((0.94, 0.66, 0.16), (0, 0, 0.3), 0.19)
            block((0.94, 0.86, 0.12), (0, 0, 0.14), 0.13)
            m.add(tube([(0.94, 0.68, 0.45), (0.94, 0.7, 0.66), (0.94, 0.73, 0.86)], [0.11, 0.06, 0.002], 8, 3), hd, 'metal')
        else:
            slag(hd, 'crust', (-0.91, 0.72, 0.14), (0.26, 0.24, 0.26))
            for i in range(3):
                x = -0.98 + i * 0.09
                m.add(tube([(x, 0.56, 0.2), (x, 0.44 - (i % 2) * 0.1, 0.22), (x, 0.3 - (i % 2) * 0.12, 0.22)], [0.035, 0.028, 0.004], 6, 4), hd, 'melt')
        th, shn, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        hip, knee, ank = v(s * 0.3, 0.84, 0), v(s * 0.36, 0.5, 0.04), v(s * 0.4, 0.2, 0.02)
        m.bone(th, hip, 'hips'), m.bone(shn, knee, th), m.bone(ft, ank, shn)
        slag(th, 'crust', (s * 0.33, 0.66, 0), (0.22, 0.27, 0.23))
        slag(shn, 'crust2', (s * 0.39, 0.34, 0.02), (0.2, 0.23, 0.22))
        slag(ft, 'crust', (s * 0.41, 0.13, 0.1), (0.25, 0.14, 0.3))
        vein(th, [(s * 0.34, 0.82, 0.24), (s * 0.42, 0.62, 0.28), (s * 0.4, 0.46, 0.26)], 0.028)
    m.disp(lambda p: (noise(p, 9) - 0.5) * 0.07 + (noise(p, 24) - 0.5) * 0.025)
    moves.biped(m, 'heavy', speed=0.6, stride=0.28, heavy=1.3)
    return m
