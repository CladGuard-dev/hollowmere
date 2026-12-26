"""Ulgrath, the Rift Maw: a mouth with a body behind it, stood on four crooked limbs, lit from down its throat."""
import math

import crawls
from bodies import SIDES, common
from kit import Model, noise, tube, v


def model():
    m = Model('rift_maw', voxel=0.028, tris=5200, tex=768, seed=72)
    m.height = 3.65
    common(m)
    m.mat('hide', 0x0c0414, 0x2c1640, 0x66408a, 'leather', mottle=0x1c0618)
    m.mat('dark', 0x050208, 0x14081c, 0x341c48, 'horn')
    m.mat('gum', 0x1c0414, 0x641c46, 0xa84880, 'skin')
    m.mat('throat', 0x040106, 0x100414, 0x240a2c, 'skin')
    m.mat('light', 0x6a10c0, 0xd050ff, 0xf8d8ff, 'skin', glow=1.0)
    m.bone('root', (0, 0, 0))
    m.bone('chest', (0, 1.5, -0.3), 'root')
    m.bone('head', (0, 1.75, 0.1), 'chest')
    m.bone('jaw', (0, 1.3, 0.12), 'head')
    m.blob('chest', 'hide', (0, 1.55, -0.36), (0.74, 0.82, 0.56), k=0.1)
    m.blob('chest', 'hide', (0, 1.5, -0.7), (0.46, 0.5, 0.42), k=0.2)
    for i in range(7):   # spines round the back
        a = i / 6 * math.pi
        p = v(math.cos(a) * 0.62, 1.55 + math.sin(a) * 0.72, -0.48)
        d = v(math.cos(a), math.sin(a), -0.45)
        m.add(tube([p, p + d * 0.3 + v(0, 0, -0.06), p + d * 0.55 + v(0, 0.04, -0.2)], [0.1, 0.05, 0.002], 7, 5), 'chest', 'dark')
    m.cut((0, 1.62, 0.34), 0.42, k=0.05, mat='throat')
    m.blob('head', 'light', (0, 1.62, -0.02), (0.18, 0.24, 0.08), k=0.01)
    for i in range(22):
        a = i / 22 * 2 * math.pi
        x, y = math.cos(a) * 0.52, 1.62 + math.sin(a) * 0.64
        bone = 'jaw' if math.sin(a) < -0.45 else 'head'
        m.blob(bone, 'gum', (x, y, 0.16), (0.12, 0.12, 0.11), k=0.05)
        inner = 0.42 if i % 2 else 0.62
        m.add(tube([(x * 0.93, 1.62 + math.sin(a) * 0.6, 0.22), (x * (inner + 0.2), 1.62 + math.sin(a) * 0.64 * (inner + 0.16), 0.46), (x * inner, 1.62 + math.sin(a) * 0.64 * inner * 0.9, 0.5)],
                   [0.062 if i % 2 else 0.045, 0.03, 0.002], 6, 4), bone, 'tooth')
        if i % 2 == 0:   # a second ring further in
            m.add(tube([(x * 0.6, 1.62 + math.sin(a) * 0.4, 0.08), (x * 0.38, 1.62 + math.sin(a) * 0.26, 0.22)], [0.038, 0.002], 5, 3), bone, 'tooth')
    for s in (-1, 1):
        for i in range(4):   # too many eyes
            m.blob('chest', 'light', (s * (0.5 + i * 0.075), 2.2 - i * 0.14, 0.0 - i * 0.04), (0.05 - i * 0.006, 0.048 - i * 0.006, 0.045), k=0.01)
    for s, side in SIDES:
        for i, (z, reach) in enumerate(((0.1, 1.2), (-0.55, 1.02))):
            leg, foot = f'leg{i}{side}', f'foot{i}{side}'
            a, knee = v(s * 0.55, 1.2, z), v(s * reach, 1.34, z + 0.1)
            low, end = v(s * (reach + 0.1), 0.48, z + 0.22), v(s * (reach + 0.04), 0.08, z + 0.3)
            m.bone(leg, a, 'chest'), m.bone(foot, knee, leg)
            m.limb(leg, 'hide', [(a, 0.2), (knee, 0.11)], k=0.04)
            m.limb(foot, 'hide', [(knee, 0.11), (low, 0.075), (end, 0.065)], k=0.03)
            m.add(tube([knee, knee + v(s * 0.1, 0.22, -0.05), knee + v(s * 0.14, 0.34, -0.18)], [0.06, 0.03, 0.002], 6, 4), leg, 'dark')
            for k in (-1, 0, 1):
                m.add(tube([end, end + v(k * 0.09, 0.0, 0.14), end + v(k * 0.14, -0.06, 0.26)], [0.042, 0.03, 0.002], 6, 4), foot, 'bone')
    m.disp(lambda p: (noise(p, 11) - 0.5) * 0.045 + (noise(p, 26) - 0.5) * 0.018)
    crawls.spider(m, speed=0.55)
    return m
