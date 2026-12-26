"""Basilisk: a low, broad lizard the length of a cart, plated, crested and yellow-eyed."""
import math

import moves
from bodies import Quad
from kit import Model, noise, sheet, v


def model(name='basilisk', colours=((0x040c0a, 0x17322c, 0x446658), (0x020605, 0x0b1a16, 0x233e34), (0x1c1c0e, 0x5c5832, 0x969066)), height=1.0, spikes='bone'):
    m = Model(name, voxel=0.012, tris=4600, seed=41)
    m.height = height
    m.mat('skin', *colours[0], 'leather', mottle=0x20300c)
    m.mat('back', *colours[1], 'leather')
    m.mat('belly', *colours[2], 'horn')
    m.mat('crest', 0x2a0806, 0x8a2c14, 0xd8703c, 'leather')
    m.mat('eye', 0x8a6a00, 0xffd818, 0xfff8a0, 'skin', glow=1.0)
    q = Quad(m, tall=0.56, girth=1.05, long=1.35, wide=1.15, neck=0.7, lift=-0.05, leg=0.85, sprawl=0.16, coat='skin', back='back', under='belly', hock=False)
    q.skull(k=1.15, muzzle=0.28, thick=1.05, top='back', nose='back', jaw=1.2, brow=1.7, cheek=0.9)
    for s in (-1, 1):
        for i in range(3):
            a = q.head + v(s * (0.1 + i * 0.015), 0.1 - i * 0.07, 0.02 - i * 0.03)
            m.spike('head', spikes, a, a + v(s * (0.14 - i * 0.02), 0.13 - i * 0.05, -0.2), 0.035 - i * 0.006, bend=(0, 0.03, 0), steps=3)
    for i in range(6):   # the crown frill
        a = -1.1 + i * 0.44
        p = q.head + v(math.sin(a) * 0.1, 0.12, -0.02)
        m.add(sheet([[p + v(-0.035, 0, 0), p + v(0.035, 0, 0)], [p + v(math.sin(a) * 0.14, 0.2 * math.cos(a), -0.13), p + v(math.sin(a) * 0.15, 0.19 * math.cos(a), -0.14)]]), 'head', 'crest')
    q.spine_row(spikes, n=13, h=0.19, r=0.045, lean=0.7, z1=q.hz - 0.1, lift=0.24)
    for s in (-1, 1):
        q.spine_row  # flank plates below the ridge
        for i in range(8):
            z = q.fz + 0.1 - i * 0.12
            p = v(s * 0.24, q.H + 0.08 - 0.01 * i, z)
            m.spike('chest' if z > q.hz * 0.45 else 'hips', 'back', p, p + v(s * 0.08, 0.05, -0.07), 0.05, sides=4, flat=0.5)
    q.tail('skin', length=1.35, r=0.15, droop=0.4, bushy=0.85)
    for i in range(7):
        a, b = q.tail_pts[1], q.tail_pts[3]
        p = a + (b - a) * (i / 8) + v(0, 0.1 - i * 0.011, 0)
        m.spike('tail2' if i < 4 else 'tail3', spikes, p, p + v(0, 0.13 - i * 0.012, -0.09), 0.03 - i * 0.002)
    m.disp(lambda p: (noise(p, 30) - 0.5) * 0.016)
    moves.quad(m, speed=0.8, stride=0.36, sprawl=0.7)
    return m
