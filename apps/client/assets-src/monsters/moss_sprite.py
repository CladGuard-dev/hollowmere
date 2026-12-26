"""Moss sprite: a small spiteful thing of roots and leaf, antlered with twigs."""
import math

import moves
from bodies import Biped, eyes, fangs, lock, weed
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('moss_sprite', voxel=0.012, tris=3200, seed=21)
    m.height = 0.98
    m.mat('skin', 0x0c0a04, 0x3a3014, 0x7c6a34, 'leather', mottle=0x1c3008)
    m.mat('moss', 0x081002, 0x2c480e, 0x7a9a2c, 'fur', flow=(0, -1, 0))
    m.mat('leaf', 0x0a1604, 0x33520f, 0x86a830, 'leather')
    m.mat('dead', 0x201004, 0x6a3c10, 0xb07c2c, 'leather')
    m.mat('twig', 0x0a0603, 0x2a1a0a, 0x6e5030, 'horn')
    m.mat('eye', 0x3a6a00, 0xc8ff40, 0xf8ffc0, 'skin', glow=1.0)
    b = Biped(m, hunch=0.2, broad=0.82, chest=0.85, waist=0.7, arm=0.85, reach=1.3, hand=1.5, leg=0.8, head=1.7, neck=1.0, boot='skin')
    b.face(k=1.5, gap=0.042, brow=1.3, muzzle=0.02, ears=0.2, eye='eye')
    y, z = b.hy, b.hz
    m.blob('head', 'moss', (0, y + 0.1, z - 0.04), (0.17, 0.11, 0.17), k=0.03)
    m.blob('chest', 'moss', (0, 1.45, b.fwd(1.45) - 0.08), (0.24, 0.14, 0.14), k=0.05)
    for s in (-1, 1):   # twig antlers
        a = v(s * 0.1, y + 0.14, z - 0.02)
        pts = [a, a + v(s * 0.14, 0.12, -0.02), a + v(s * 0.17, 0.27, 0.03), a + v(s * 0.29, 0.36, -0.01)]
        m.add(tube(pts, [0.033, 0.024, 0.014, 0.002], 5, 3), 'head', 'twig')
        for i, d in ((1, (s * 0.14, 0.04, 0.06)), (2, (-s * 0.04, 0.14, -0.05))):
            m.spike('head', 'twig', pts[i], pts[i] + v(d), 0.016, bend=(0, 0.02, 0))
    for i in range(46):   # a ragged cape and kilt of leaves
        hips = i % 2
        a = m.rng.uniform(0, 2 * math.pi)
        r = 0.16 if hips else 0.24
        yy = 0.98 if hips else 1.45
        if not hips and math.cos(a) > 0.35:
            continue
        top = v(math.sin(a) * r, yy, math.cos(a) * r * 0.75 + b.fwd(yy) - 0.02)
        out = v(math.sin(a), 0, math.cos(a))
        side = v(math.cos(a), 0, -math.sin(a)) * 0.055
        l = m.rng.uniform(0.18, 0.34)
        mid = top + out * 0.07 + v(0, -l * 0.55, 0)
        tip = top + out * 0.11 + v(0, -l, 0)
        m.add(sheet([[top - side * 0.2, top + side * 0.2], [mid - side, mid + side], [tip, tip + v(0.001, 0, 0)]]), 'hips' if hips else 'chest', ('leaf', 'leaf', 'dead')[i % 3],
              weights=b.drape if hips else None)
    for side in 'LR':
        weed(m, f'armL{side}', 'moss', b.wrist[side] + v(0, 0.14, 0.02), 0.24, 0.03)
    for i in range(12):
        lock(m, 'chest', 'moss', ((i % 4 - 1.5) * 0.09, 1.5 - (i // 4) * 0.07, b.fwd(1.45) - 0.17), ((i % 4 - 1.5) * 0.2, -0.5, -0.6), 0.16, 0.03)
    m.disp(lambda p: (noise(p, 22) - 0.5) * 0.022)
    moves.biped(m, 'claw', stoop=0.12, speed=1.3, stride=0.6, heavy=0.9)
    return m
