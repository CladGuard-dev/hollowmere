"""Mudling: a knee-high heap of river mud that got up, with stones for shoulders and reeds still growing."""
import math

import moves
from bodies import Biped, fangs, eyes, weed
from kit import Model, noise, tube, v


def model():
    m = Model('mudling', voxel=0.016, tris=4200, seed=19)
    m.height = 1.22
    m.mat('skin', 0x0e0804, 0x3e2812, 0x7e5a30, 'wax', mottle=0x1e1206)
    m.mat('wet', 0x070402, 0x22160a, 0x5c4222, 'wax')
    m.mat('stone', 0x14120e, 0x504c42, 0x948e7c, 'leather')
    m.mat('reed', 0x141004, 0x5a4c1c, 0xb09a46, 'horn')
    m.mat('eye', 0x8a4400, 0xffa628, 0xffe0a0, 'skin', glow=1.0)
    b = Biped(m, hunch=0.34, broad=1.35, chest=1.35, waist=1.5, belly=1.5, arm=1.75, reach=1.12, hand=1.9, leg=1.7, neck=1.9, boot='wet', claws=False, legs='wet')
    y, z = b.hy - 0.03, b.hz - 0.02
    m.blob('head', 'skin', (0, y, z), (0.15, 0.13, 0.14), k=0.09)
    m.blob('head', 'wet', (0, y + 0.075, z + 0.09), (0.15, 0.045, 0.08), k=0.03)
    eyes(m, 'head', 'eye', (0, y + 0.015, z + 0.135), 0.06, 0.024, socket='black')
    m.blob('head', 'mouth', (0, y - 0.075, z + 0.09), (0.085, 0.022, 0.06), k=0.01)
    m.limb('jaw', 'wet', [((0, y - 0.1, z), 0.09), ((0, y - 0.14, z + 0.1), 0.055)], k=0.02)
    for i in range(6):
        x = -0.07 + i * 0.028
        m.spike('head', 'bone', (x, y - 0.062, z + 0.145), (x + 0.006, y - 0.108 - (i % 2) * 0.012, z + 0.158), 0.014)
        m.spike('jaw', 'bone', (x + 0.012, y - 0.135, z + 0.14), (x + 0.012, y - 0.088 - (i % 2) * 0.01, z + 0.15), 0.013)
    for bone, at, r in (('chest', (-0.3, 1.52, -0.02), 0.15), ('chest', (0.28, 1.5, -0.1), 0.12), ('chest', (0.05, 1.58, -0.14), 0.11), ('hips', (-0.2, 1.0, 0.1), 0.07), ('armLR', (0.44, 1.02, 0.1), 0.08)):
        m.blob(bone, 'stone', at, (r, r * 0.8, r * 0.9), k=0.006)
    for x, zz, h, lean in ((0.12, -0.14, 0.45, 0.12), (-0.06, -0.2, 0.38, -0.1), (0.24, -0.08, 0.28, 0.2), (-0.2, -0.12, 0.3, -0.16), (0.02, -0.1, 0.52, 0.04)):
        m.add(tube([(x, 1.5, zz), (x + lean * 0.5, 1.5 + h * 0.6, zz - 0.04), (x + lean, 1.5 + h, zz - 0.14)], [0.018, 0.012, 0.002], 4, 2), 'chest', 'reed')
    for i in range(16):   # mud running off him
        a = m.rng.uniform(0, 2 * math.pi)
        bone, c, r = (('chest', v(0, 1.3, 0.12), 0.27), ('hips', v(0, 1.0, 0.06), 0.24), ('head', v(0, y - 0.04, z), 0.13))[i % 3]
        top = c + v(math.cos(a) * r, 0, math.sin(a) * r * 0.75)
        m.add(tube([top + v(0, 0.04, 0), top + v(0, -0.07, 0.01), top + v(0, -0.14 - 0.08 * (i % 2), 0.01)], [0.035, 0.014, 0.022], 5, 2), bone, 'wet')
    for side in 'LR':
        weed(m, f'armL{side}', 'reed', b.wrist[side] + v(0, 0.12, 0.03), 0.26, 0.015)
    m.disp(lambda p: (noise(p, 11) - 0.5) * 0.045)
    moves.biped(m, 'heavy', stoop=0.14, speed=0.85, stride=0.36, heavy=1.1)
    return m
