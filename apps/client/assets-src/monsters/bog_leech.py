"""Bog leech: a slick, ridged black-green leech longer than an arm, with a round mouth full of hooks."""
import math

import numpy as np

import crawls
from bodies import common
from kit import Model, noise, tube, v


def model():
    m = Model('bog_leech', voxel=0.01, tris=4200, seed=49)
    m.height = 0.52
    common(m)
    m.mat('flesh', 0x040802, 0x1c2810, 0x546434, 'skin', mottle=0x241c08)
    m.mat('belly', 0x181004, 0x4a3814, 0x8c7030, 'skin', mottle=0x281006)
    m.mat('mouth', 0x140202, 0x520c0c, 0xa02820, 'skin')
    m.mat('slime', 0x243008, 0x68802c, 0xc0d478, 'horn')
    m.mat('eye', 0x6a7a00, 0xd8f030, 0xf8ffb0, 'skin', glow=0.8)
    spine = [(0.22, 0.17, 0.13), (0.06, 0.16, 0.155), (-0.12, 0.155, 0.165), (-0.31, 0.14, 0.145), (-0.49, 0.115, 0.115), (-0.66, 0.08, 0.075), (-0.79, 0.05, 0.045)]
    m.bone('root', (0, 0, 0))
    for i in range(5):
        m.bone(f'seg{i}', (0, spine[i + 1][1], spine[i + 1][0]), 'root')
    m.bone('head', (0, 0.18, 0.28), 'seg0')
    m.bone('jaw', (0, 0.16, 0.42), 'head')
    for i, (z, y, r) in enumerate(spine):
        bone = f'seg{min(4, max(0, i - 1))}'
        nz, ny, nr = spine[min(i + 1, len(spine) - 1)]
        m.limb(bone, 'flesh', [((0, y, z), r), ((0, ny, nz), nr)], k=0.02)
        m.limb(bone, 'belly', [((0, y - r * 0.55, z), r * 0.55), ((0, ny - nr * 0.55, nz), nr * 0.55)], k=0.02)
        if i:
            for s in (-1, 1):
                m.blob(bone, 'slime', (s * r * 0.55, y + r * 0.72, z - 0.04), (0.018, 0.014, 0.026), k=0.008)
    m.limb('head', 'flesh', [((0, 0.17, 0.26), 0.12), ((0, 0.19, 0.4), 0.105), ((0, 0.2, 0.49), 0.12)], k=0.02)
    m.cut((0, 0.2, 0.59), 0.082, mat='mouth')
    for ring, rr, z, n in ((0, 0.092, 0.55, 12), (1, 0.052, 0.525, 8)):
        for i in range(n):
            a = i / n * 6.283 + ring * 0.3
            p = v(math.cos(a) * rr, 0.2 + math.sin(a) * rr, z)
            m.spike('head' if math.sin(a) > -0.3 else 'jaw', 'tooth', p, v(math.cos(a) * rr * 0.4, 0.2 + math.sin(a) * rr * 0.4, z + 0.04), 0.012, bend=(0, 0, 0.012), steps=2)
    for s in (-1, 1):
        for i in range(2):
            m.blob('head', 'eye', (s * (0.045 + i * 0.04), 0.29 - i * 0.02, 0.45 - i * 0.04), (0.017, 0.016, 0.018), k=0.004)
    groove = lambda p: -0.014 * np.clip(np.sin(p[:, 2] * 62) * 3 - 2, 0, 1) + (noise(p, 26) - 0.5) * 0.012
    m.disp(groove)
    crawls.worm(m, n=5, speed=0.85)
    return m
