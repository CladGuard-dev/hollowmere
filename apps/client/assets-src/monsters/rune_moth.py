"""Rune moth: a ragged night moth the width of a door, furred, red-eyed, with script burning on its wings."""
import math

import numpy as np

import wings
from bodies import SIDES, eyes
from kit import Model, noise, sheet, tube, v

FORE = [(0.1, 0.12), (0.45, 0.36), (0.94, 0.44), (1.08, 0.26), (0.86, 0.14), (0.96, -0.02), (0.64, -0.1), (0.1, -0.02)]
HIND = [(0.1, -0.02), (0.56, -0.12), (0.76, -0.34), (0.58, -0.42), (0.52, -0.66), (0.36, -0.46), (0.16, -0.42)]


def model(name='rune_moth', k=1.0, height=1.95, palette=((0x0c0810, 0x32223e, 0x6a5478), (0x0a0810, 0x241c30, 0x4c3c60), (0x5a2ab0, 0xb98cff, 0xe8d8ff)), tris=2600, hover=1.2, size=None):
    Y = hover
    m = Model(name, voxel=0.012, tris=tris, seed=43)
    if size:
        m.size = size
    else:
        m.height = height
    m.mat('fur', 0x0e0a08, 0x362c26, 0x7a6a5a, 'fur', flow=(0, -0.3, -1))
    m.mat('dark', 0x08060a, 0x1c161e, 0x4a3c4c, 'horn')
    m.mat('wing', *palette[0], 'cloth')
    m.mat('wing2', *palette[1], 'cloth')
    m.mat('rim', 0x1c160e, 0x52452f, 0x9a8660, 'fur', flow=(1, 0, 0))
    m.mat('rune', *palette[2], 'skin', glow=1.0)
    m.mat('eye', 0x3a0806, 0xd03018, 0xffa070, 'skin', glow=0.8)
    m.bone('root', (0, Y, 0))
    m.bone('chest', (0, Y, 0), 'root')
    m.bone('head', (0, Y + 0.08, 0.18), 'chest')
    m.bone('tail1', (0, Y - 0.02, -0.12), 'chest')
    m.blob('chest', 'fur', (0, Y + 0.02, 0.02), (0.17, 0.16, 0.2), k=0.05)
    m.limb('tail1', 'fur', [((0, Y - 0.02, -0.14), 0.13), ((0, Y - 0.1, -0.3), 0.11), ((0, Y - 0.19, -0.44), 0.075), ((0, Y - 0.28, -0.55), 0.012)], k=0.02)
    for i in range(5):   # banded belly
        m.cut((0, Y - 0.02 - i * 0.055, -0.18 - i * 0.085), 0.0, k=0.001)
        m.add(tube([(-0.12 + i * 0.018, Y - 0.01 - i * 0.05, -0.18 - i * 0.08), (0, Y + 0.1 - i * 0.065, -0.18 - i * 0.082), (0.12 - i * 0.018, Y - 0.01 - i * 0.05, -0.18 - i * 0.08)], [0.012, 0.022, 0.012], 5, 4), 'tail1', 'dark')
    m.cuts.clear()
    m.blob('head', 'fur', (0, Y + 0.09, 0.24), (0.11, 0.1, 0.1), k=0.02)
    for i in range(46):   # the ruff
        a, z = i * 2.39996, 0.1 - (i % 7) * 0.035
        p = v(math.cos(a) * 0.14, Y + 0.03 + math.sin(a) * 0.13, z)
        m.add(tube([p, p + v(math.cos(a) * 0.07, math.sin(a) * 0.06, -0.06), p + v(math.cos(a) * 0.09, math.sin(a) * 0.07, -0.15)], [0.028, 0.016, 0.002], 4, 2, flat=0.5), 'chest', 'fur', lie=True)
    eyes(m, 'head', 'eye', (0, Y + 0.11, 0.31), 0.07, 0.042, slant=0.2)
    for s, side in SIDES:
        base = v(s * 0.04, Y + 0.17, 0.27)   # feathered feelers
        pts = [base + v(s * u * 0.32, math.sin(u * 2.1) * 0.3, u * 0.13) for u in np.linspace(0, 1, 6)]
        m.add(tube(pts, list(np.linspace(0.016, 0.003, 6)), 5, 3), 'head', 'rim')
        for p in pts[1:]:
            for d in (v(s * 0.03, -0.09, -0.02), v(-s * 0.06, 0.06, -0.02)):
                m.add(tube([p, p + d], [0.008, 0.001], 3, 2), 'head', 'rim')
        m.add(tube([(s * 0.03, Y + 0.03, 0.32), (s * 0.08, Y - 0.06, 0.36), (s * 0.02, Y - 0.1, 0.34)], [0.02, 0.014, 0.001], 5, 4), 'head', 'dark')
        for i in range(3):
            z = 0.1 - i * 0.1
            m.add(tube([(s * 0.1, Y - 0.08, z), (s * 0.24, Y - 0.18, z + 0.05), (s * 0.23, Y - 0.38, z + 0.1), (s * 0.26, Y - 0.46, z + 0.16)], [0.028, 0.018, 0.008, 0.001], 5, 4), 'chest', 'dark')
    wings.bones(m, (0.1, Y + 0.08, 0.0), (0.55, Y + 0.2, 0.0))
    for s, side in SIDES:
        w = wings._bend(side, 0.55)

        def at(x, z, lift):
            return v(s * x * k, Y + 0.07 + lift + x * 0.28, z * k)

        for pts, mat, lift in ((FORE, 'wing', 0.014), (HIND, 'wing2', -0.014)):
            c = np.mean(pts, axis=0)
            ring = []
            for a, b in zip(pts, pts[1:] + pts[:1]):
                for u in (0, 0.25, 0.5, 0.75):
                    q = np.array(a) + (np.array(b) - np.array(a)) * u
                    ring.append(c + (q - c) * (1 + 0.035 * ((len(ring) % 2) * 2 - 1)))
            ring.append(ring[0])
            rows = [[at(*(c + (q - c) * t), lift) for q in ring] for t in (0.05, 0.4, 0.72, 1.0)]
            m.add(sheet(rows, [[t] * len(ring) for t in (0, 0.3, 0.7, 1.0)]), 'wing' + side, mat, weights=w)
            m.add(tube([at(*(c + (np.array(q) - c) * 0.97), lift + 0.004) for q in pts + pts[:1]], [0.012] * (len(pts) + 1), 4, 3), 'wing' + side, 'rim', weights=w)
            for q in pts[1:-1]:   # veins
                m.add(tube([at(0.1, 0.02, lift + 0.006), at(*(c + (np.array(q) - c) * 0.55), lift + 0.008), at(*(c + (np.array(q) - c) * 0.93), lift + 0.006)], [0.016, 0.008, 0.002], 4, 4), 'wing' + side, 'dark', weights=w)
        for x, z, r, lift in ((0.68, 0.18, 0.12, 0.03), (0.44, -0.27, 0.09, 0.004)):   # a ringed sigil and strokes
            m.add(tube([at(x + math.cos(a) * r, z + math.sin(a) * r, lift) for a in np.linspace(0, 6.1, 13)], [0.014] * 13, 4, 2), 'wing' + side, 'rune', weights=w)
            m.add(tube([at(x, z + r * 0.5, lift), at(x + r * 0.35, z - r * 0.3, lift), at(x - r * 0.35, z - r * 0.3, lift), at(x, z + r * 0.5, lift)], [0.01] * 4, 4, 2), 'wing' + side, 'rune', weights=w)
            for dz in (-0.025, 0.03):
                m.add(tube([at(x - r * 2.2, z + dz, lift), at(x - r * 1.35, z + dz * 2, lift)], [0.01, 0.006], 4, 2), 'wing' + side, 'rune', weights=w)
    m.disp(lambda p: (noise(p, 34) - 0.5) * 0.014)
    wings.flyer(m, Y, beat=4, big=0.5)
    return m
