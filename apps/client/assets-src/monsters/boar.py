"""Woodland boar: all shoulder, with a ridge of black bristle and yellow tusks."""
import math

import moves
from bodies import Quad, lock
from kit import Model, tube, v


def model():
    m = Model('boar', voxel=0.012, tris=3600, seed=13)
    m.height = 1.15
    m.mat('fur', 0x140c08, 0x432c1c, 0x87603c, 'fur', flow=(0, -0.4, -1))
    m.mat('back', 0x040302, 0x16100c, 0x4a3a2c, 'fur', flow=(0, -0.2, -1))
    m.mat('hide', 0x1c100c, 0x543628, 0x96705a, 'leather', mottle=0x2a1410)
    m.mat('snout', 0x241010, 0x6e4038, 0xb07a6c, 'skin')
    m.mat('eye', 0x6a0c00, 0xff5010, 0xffc080, 'skin', glow=1.0)
    q = Quad(m, tall=0.82, girth=1.18, long=0.98, chest=1.08, rump=0.85, hump=1.15, neck=0.45, lift=-0.18, leg=0.82, paw='hoof', coat='fur', limb='hide')
    q.skull(k=1.18, muzzle=0.27, thick=1.15, mat='fur', top='back', nose='snout', tusk=True, jaw=1.15, brow=1.3)
    m.add(tube([q.tip + v(0, 0, 0.02), q.tip + v(0, 0, 0.11)], [0.07, 0.078], 10, 1), 'head', 'snout')
    for s in (-1, 1):
        m.add(tube([q.tip + v(s * 0.03, 0.005, 0.111), q.tip + v(s * 0.03, -0.012, 0.112)], [0.018, 0.018], 6, 1), 'head', 'black')
        m.spike('head', 'tooth', q.tip + v(s * 0.08, -0.05, -0.08), q.tip + v(s * 0.17, 0.08, 0.02), 0.028, bend=(s * 0.04, -0.03, 0.02), sides=6, steps=3)
    q.ears('hide', h=0.21, w=0.075, spread=0.12)
    for i in range(30):   # the bristle ridge
        t = i / 29
        z = q.fz + 0.3 - t * 0.95
        bone = 'neck' if t < 0.18 else 'chest' if z > q.hz * 0.45 else 'hips'
        y = q.H + 0.3 + 0.1 * math.sin(min(1, t * 2.2) * math.pi) - 0.14 * t
        lock(m, bone, 'back', ((i % 3 - 1) * 0.035, y - 0.05, z), ((i % 3 - 1) * 0.25, 0.9, -0.7), 0.24 - 0.1 * t, 0.026, droop=0.05)
    q.mane('fur', k=0.8)
    q.tail('hide', length=0.3, r=0.03, droop=0.3)
    lock(m, 'tail3', 'back', q.tail_pts[3], (0, -0.6, -1), 0.14, 0.035)
    moves.quad(m, 'horns', speed=1.1, stride=0.4)
    return m
