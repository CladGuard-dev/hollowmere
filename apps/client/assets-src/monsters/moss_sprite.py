"""Moss sprite: a spiteful round bundle of moss and leaf on root legs, twig arms, two eyes deep in the green."""
import math

import moves
from bodies import common, eyes, lock
from kit import Model, noise, sheet, tube, unit, v


def model():
    m = Model('moss_sprite', voxel=0.012, tris=3000, seed=21)
    m.height = 0.98
    m.mat('moss', 0x040802, 0x1a2a0a, 0x485e1a, 'fur', flow=(0, -1, 0))
    m.mat('deep', 0x040802, 0x142408, 0x3a5416, 'fur', flow=(0, -1, 0))
    m.mat('leaf', 0x070e03, 0x1e3009, 0x4a601c, 'leather')
    m.mat('dead', 0x100803, 0x342008, 0x604016, 'leather')
    m.mat('root', 0x0a0603, 0x2a1a0a, 0x72522e, 'horn')
    m.mat('eye', 0x3a6a00, 0xc8ff40, 0xf8ffc0, 'skin', glow=1.0)
    common(m)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.34, 0), 'root')
    m.bone('chest', (0, 0.5, 0), 'hips')
    m.bone('head', (0, 0.72, 0.04), 'chest')
    m.bone('jaw', (0, 0.46, 0.24), 'head')
    m.blob('hips', 'deep', (0, 0.4, 0), (0.19, 0.17, 0.18), k=0.08)
    m.blob('chest', 'moss', (0, 0.6, -0.01), (0.31, 0.3, 0.28), k=0.09)
    m.blob('head', 'moss', (0, 0.76, -0.03), (0.22, 0.15, 0.21), k=0.08)
    for i in range(30):   # clumps, so the outline is ragged and soft
        a, up = i * 2.4, m.rng.uniform(-0.5, 0.9)
        r = math.sqrt(max(0, 1 - up * up * 0.8))
        p = v(math.cos(a) * 0.28 * r, 0.6 + up * 0.26, math.sin(a) * 0.25 * r - 0.02)
        if p[2] > 0.16 and abs(p[1] - 0.6) < 0.17:
            continue
        m.blob('head' if p[1] > 0.74 else 'chest', 'moss' if i % 3 else 'deep', p, (0.08, 0.07, 0.08), k=0.022)
    m.cut((0, 0.6, 0.33), 0.14, k=0.04, mat='black')
    eyes(m, 'head', 'eye', (0, 0.635, 0.232), 0.07, 0.037, slant=0.45)
    for i in range(5):
        x = -0.07 + i * 0.035
        m.spike('head', 'root', (x, 0.555, 0.24), (x + 0.004, 0.515 - (i % 2) * 0.01, 0.255), 0.012)
        m.spike('jaw', 'root', (x + 0.016, 0.47, 0.245), (x + 0.016, 0.512, 0.258), 0.012)
    for i in range(58):   # leaves all round, turned down like thatch
        a, up = m.rng.uniform(0, 2 * math.pi), m.rng.uniform(-0.6, 0.75)
        r = math.sqrt(max(0, 1 - up * up * 0.8))
        out = v(math.cos(a) * r, up, math.sin(a) * r)
        if out[2] > 0.55 and abs(up) < 0.5:
            continue
        at = v(out[0] * 0.3, 0.6 + out[1] * 0.3, out[2] * 0.27 - 0.01)
        side = unit(v(-math.sin(a), 0, math.cos(a))) * 0.05
        way = unit(out * 0.7 + v(0, -0.8, 0))
        l = m.rng.uniform(0.12, 0.22)
        m.add(sheet([[at - side * 0.2, at + side * 0.2], [at + way * l * 0.5 - side + out * 0.03, at + way * l * 0.5 + side + out * 0.03], [at + way * l + out * 0.02, at + way * l + out * 0.02 + v(0.001, 0, 0)]]),
              'head' if at[1] > 0.74 else 'chest', ('leaf', 'leaf', 'leaf', 'dead')[i % 4])
    for s, side in ((-1, 'L'), (1, 'R')):
        a = v(s * 0.1, 0.87, -0.04)   # twig horns
        pts = [a, a + v(s * 0.11, 0.13, -0.02), a + v(s * 0.1, 0.27, 0.03), a + v(s * 0.2, 0.36, 0.0)]
        m.add(tube(pts, [0.033, 0.024, 0.014, 0.002], 5, 3), 'head', 'root')
        m.spike('head', 'root', pts[1], pts[1] + v(s * 0.16, 0.05, 0.04), 0.017, bend=(0, 0.03, 0))
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.26, 0.58, 0.02), v(s * 0.46, 0.4, 0.04), v(s * 0.49, 0.22, 0.16)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        m.limb(up, 'root', [(sh, 0.045), (el, 0.034)], k=0.02)
        m.limb(lo, 'root', [(el, 0.038), (wr, 0.03)], k=0.015)
        for i in (-1, 0, 1):
            m.add(tube([wr, wr + v(i * 0.07, -0.07, 0.06), wr + v(i * 0.1, -0.17, 0.08)], [0.026, 0.016, 0.001], 5, 3), hd, 'root')
        for k in range(4):
            p = sh + (el - sh) * (k / 4)
            lock(m, up, 'moss', p, (s * 0.2, -1, 0), 0.13, 0.026, droop=0)
        th, shn, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        hip, knee, ank = v(s * 0.11, 0.34, 0), v(s * 0.2, 0.2, 0.08), v(s * 0.19, 0.07, 0)
        m.bone(th, hip, 'hips'), m.bone(shn, knee, th), m.bone(ft, ank, shn)
        m.limb(th, 'root', [(hip, 0.06), (knee, 0.045)], k=0.02)
        m.limb(shn, 'root', [(knee, 0.047), (ank, 0.038)], k=0.015)
        for i, d in enumerate(((s * 0.1, 0.1), (-s * 0.04, 0.16), (s * 0.02, -0.09))):
            m.add(tube([ank, ank + v(d[0] * 0.5, -0.02, d[1] * 0.5), v(ank[0] + d[0], 0.0, ank[2] + d[1])], [0.035, 0.022, 0.003], 5, 3), ft, 'root')
    m.disp(lambda p: (noise(p, 24) - 0.5) * 0.03)
    moves.biped(m, 'claw', stoop=0.06, speed=1.4, stride=0.6, heavy=0.9)
    return m
