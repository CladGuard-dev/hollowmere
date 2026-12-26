"""Bog wyrm: an old river serpent, coiled where the path narrows, finned, horned and yellow-eyed."""
import math

import crawls
from bodies import common, eyes, fangs
from kit import Model, noise, sheet, spline, tube, v


def model():
    m = Model('bog_wyrm', voxel=0.016, tris=5600, seed=50)
    m.height = 2.0
    common(m)
    m.mat('skin', 0x050a04, 0x1a2a14, 0x42562e, 'leather', mottle=0x1c1c08)
    m.mat('back', 0x030602, 0x0e1c0a, 0x2c4420, 'leather')
    m.mat('belly', 0x1a1408, 0x524622, 0x8a7a4a, 'horn')
    m.mat('fin', 0x1a0604, 0x5c180e, 0xa84428, 'cloth')
    m.mat('mouth', 0x200404, 0x5a100c, 0x902820, 'skin')
    m.mat('eye', 0x8a7a00, 0xffe018, 0xfff8a0, 'skin', glow=1.0)
    m.bone('root', (0, 0, 0))
    m.bone('seg0', (0, 0.45, 0.12), 'root')   # the raised neck
    m.bone('seg1', (0, 0.18, -0.1), 'root')
    m.bone('seg2', (0.3, 0.17, -0.2), 'root')
    m.bone('seg3', (-0.3, 0.16, -0.15), 'root')
    m.bone('seg4', (0, 0.12, -0.6), 'root')
    head = v(0, 1.34, 0.3)
    m.bone('head', head, 'seg0')
    m.bone('jaw', head + v(0, -0.08, 0.06), 'head')
    neck = [(v(0, 0.2, 0.02), 0.2), (v(0, 0.48, 0.14), 0.165), (v(0, 0.78, 0.08), 0.14), (v(0, 1.08, 0.08), 0.12), (head + v(0, -0.04, -0.06), 0.11)]
    m.limb('seg1', 'skin', neck[:2], k=0.04)
    m.limb('seg0', 'skin', neck[1:], k=0.04)
    for i, (p, r) in enumerate(neck[:-1]):
        q, s = neck[i + 1]
        m.limb('seg1' if i == 0 else 'seg0', 'belly', [(p + v(0, -0.02, r * 0.6), r * 0.62), (q + v(0, -0.02, s * 0.6), s * 0.62)], k=0.02)
    coil, rad = [], []
    for i in range(40):   # one and a half turns on the ground, thinning to the tail
        u = i / 39
        a = -math.pi / 2 + u * math.pi * 3.1
        r = 0.46 - 0.05 * u
        lift = 0.12 * max(0, 1 - u * 4) + 0.1 * max(0, u - 0.55) * (1 - u) * 6
        coil.append(v(math.cos(a) * r, 0.17 * (1 - 0.6 * u) + lift, -0.3 - math.sin(a) * r * 0.9 - 0.12 * u))
        rad.append(0.19 - 0.15 * u)
    coil = [v(0, 0.22, 0.0)] + coil + [v(0.2, 0.05, -0.96), v(0.5, 0.04, -1.06)]
    rad = [0.19] + rad + [0.03, 0.006]
    for i in range(len(coil) - 1):
        p = coil[i]
        bone = 'seg4' if p[2] < -0.55 else ('seg2' if p[0] > 0.15 else 'seg3' if p[0] < -0.15 else 'seg1')
        m.limb(bone, 'skin', [(p, rad[i]), (coil[i + 1], rad[i + 1])], k=0.012)
        if i % 3 == 0:
            m.spike(bone, 'back', p + v(0, rad[i] * 0.85, 0), p + v(0, rad[i] + 0.09, -0.04), 0.03, flat=0.5)
    m.blob('head', 'skin', head + v(0, 0.02, 0.02), (0.15, 0.115, 0.17), k=0.04)
    m.limb('head', 'skin', [(head + v(0, 0.01, 0.1), 0.1), (head + v(0, -0.035, 0.34), 0.064)], k=0.03)
    m.limb('jaw', 'belly', [(head + v(0, -0.12, 0.02), 0.085), (head + v(0, -0.16, 0.3), 0.035)], k=0.02)
    m.cut(head + v(0, -0.095, 0.27), 0.055, mat='mouth')
    fangs(m, 'head', 'jaw', head[1] - 0.08, head[2] + 0.33, 0.055, 0.085, n=4)
    eyes(m, 'head', 'eye', head + v(0, 0.065, 0.14), 0.105, 0.03, slant=0.45)
    for s in (-1, 1):
        m.add(tube([head + v(s * 0.05, 0.09, 0.22), head + v(s * 0.13, 0.13, 0.12), head + v(s * 0.15, 0.11, -0.02)], [0.02, 0.038, 0.012], 6, 4), 'head', 'back')
        m.add(tube([head + v(s * 0.08, 0.08, -0.02), head + v(s * 0.17, 0.3, -0.14), head + v(s * 0.19, 0.46, -0.32)], [0.045, 0.028, 0.002], 7, 5), 'head', 'belly')
        for i in range(4):   # gill fins
            a = head + v(s * 0.1, 0.04 - i * 0.05, -0.06)
            tip = a + v(s * (0.24 - i * 0.02), 0.1 - i * 0.07, -0.16)
            m.add(sheet([[a + v(0, 0.03, 0), a + v(0, -0.03, 0)], [(a + tip) / 2 + v(0, 0.05, 0), (a + tip) / 2 + v(0, -0.07, 0.02)], [tip, tip + v(0, -0.01, 0)]]), 'head', 'fin')
            m.add(tube([a, (a + tip) / 2 + v(0, 0.045, 0), tip], [0.012, 0.008, 0.001], 4, 3), 'head', 'back')
        m.add(tube([head + v(s * 0.06, -0.06, 0.34), head + v(s * 0.16, -0.14, 0.38), head + v(s * 0.2, -0.3, 0.32)], [0.012, 0.008, 0.001], 4, 5), 'head', 'belly')
    crest = [neck[1][0], neck[2][0], neck[3][0], head + v(0, 0.02, -0.08)]
    pts = spline(crest, [0.1] * len(crest), 4)[0]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        off = lambda p, d: p + v(0, 0.03, -d)
        m.add(sheet([[off(a, 0.11), off(b, 0.11)], [off(a, 0.3), off(b, 0.22)]]), 'seg0', 'fin')
        m.add(tube([off(a, 0.1), off(a, 0.32)], [0.012, 0.001], 4, 2), 'seg0', 'back')
    m.disp(lambda p: (noise(p, 28) - 0.5) * 0.014)
    crawls.worm(m, n=5)
    return m
