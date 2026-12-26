"""Bog-strider: a long-legged, frog-skinned wader with a needle-toothed head on a swan's neck."""
import math

import moves
from bodies import Quad, weed
from kit import Model, noise, sheet, v


def model():
    m = Model('bog_strider', voxel=0.012, tris=3600, seed=39)
    m.height = 1.65
    m.mat('skin', 0x060806, 0x222a1f, 0x545f44, 'skin', mottle=0x2c2919)
    m.mat('back', 0x030503, 0x121610, 0x323a2a, 'skin')
    m.mat('belly', 0x212017, 0x605d48, 0x959278, 'skin')
    m.mat('wart', 0x0a0c06, 0x3a3f27, 0x777d54, 'leather')
    m.mat('eye', 0x4a6a00, 0xc8e030, 0xfaffa0, 'skin', glow=1.0)
    q = Quad(m, tall=1.15, girth=0.82, long=0.95, wide=1.1, neck=0.85, lift=0.24, leg=0.52, sprawl=0.08, coat='skin', back='back', under='belly')
    q.skull(k=0.95, muzzle=0.34, thick=0.72, top='back', nose='back', jaw=1.0, brow=1.6, cheek=0.8)
    for s in (-1, 1):
        m.blob('head', 'wart', q.head + v(s * 0.085, 0.14, 0.1), (0.055, 0.055, 0.055), k=0.015)
        m.spike('head', 'bone', q.head + v(s * 0.08, 0.13, 0.0), q.head + v(s * 0.2, 0.36, -0.24), 0.03, bend=(0, 0.06, 0), steps=3)
    for i in range(26):
        z = q.fz - (i % 13) * 0.052
        x = ((i * 0.618) % 1 - 0.5) * 0.3
        m.blob('chest' if z > q.hz * 0.45 else 'hips', 'wart', (x, q.H + 0.19 - abs(x) * 0.3, z), (0.035, 0.03, 0.038), k=0.012)
    for i in range(10):   # a torn fin down the back
        z = q.fz + 0.05 - i * 0.065
        bone = 'chest' if z > q.hz * 0.45 else 'hips'
        h = 0.17 * math.sin((i + 1) / 11 * math.pi) + 0.03
        m.add(sheet([[(0, q.H + 0.18, z + 0.04), (0, q.H + 0.18, z - 0.04)], [(0, q.H + 0.18 + h, z - 0.05), (0, q.H + 0.17 + h * 0.6, z - 0.08)]]), bone, 'back')
    for side in 'LR':
        weed(m, f'armL{side}', 'back', v((-1 if side == 'L' else 1) * 0.27, q.H * 0.55, q.fz), 0.3)
    q.tail('skin', length=0.85, r=0.075, droop=0.45)
    m.disp(lambda p: (noise(p, 28) - 0.5) * 0.012)
    moves.quad(m, speed=0.85, stride=0.4)
    return m
