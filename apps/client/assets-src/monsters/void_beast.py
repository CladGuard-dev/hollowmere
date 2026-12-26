"""Void beast: a horned hulk the colour of a moonless sky, split by cold light, with far too many eyes."""
import math

import moves
from bodies import Quad, eyes
from kit import Model, noise, tube, v


def model():
    m = Model('void_beast', voxel=0.016, tris=6000, tex=1024, seed=43)
    m.height = 2.6
    m.mat('hide', 0x030408, 0x141a30, 0x3a4878, 'leather', mottle=0x1c0a30)
    m.mat('plate', 0x05060a, 0x1e2030, 0x585e80, 'horn')
    m.mat('rift', 0x0a6a70, 0x2fe0d0, 0xc8fff4, 'skin', glow=1.0)
    m.mat('eye', 0x0a7a80, 0x50ffe8, 0xe8fffc, 'skin', glow=1.0)
    q = Quad(m, tall=1.05, girth=1.25, long=1.08, chest=1.15, rump=0.78, hump=1.25, neck=0.55, lift=0.02, leg=1.2, coat='hide', under='plate')
    q.skull(k=1.3, muzzle=0.2, thick=1.15, top='plate', nose='plate', jaw=1.3, brow=1.8, tusk=True)
    h = q.head
    for s in (-1, 1):
        m.add(tube([h + v(s * 0.14, 0.13, 0.04), h + v(s * 0.42, 0.3, -0.06), h + v(s * 0.52, 0.55, 0.06), h + v(s * 0.38, 0.68, 0.28)], [0.085, 0.065, 0.04, 0.003], 8, 5), 'head', 'plate')
        eyes(m, 'head', 'eye', h + v(0, 0.13, 0.2), s * 0.0 + 0.06, 0.018)
        for i in range(5):
            y, z = q.H + 0.14 - (i % 2) * 0.1, q.fz + 0.12 - i * 0.17
            m.add(tube([(s * 0.29, y + 0.08, z), (s * 0.34, y - 0.06, z - 0.05), (s * 0.28, y - 0.2, z + 0.02)], [0.005, 0.024, 0.004], 4, 3), 'chest' if z > q.hz * 0.45 else 'hips', 'rift')
    q.spine_row('plate', n=9, h=0.34, r=0.085, lean=0.6, lift=0.36)
    q.spine_row('rift', n=8, h=0.14, r=0.03, lean=1.4, z0=q.fz + 0.08, lift=0.33)
    for side, s in (('L', -1), ('R', 1)):
        for i in range(3):
            p = v(s * 0.3, q.H + 0.02 - i * 0.1, q.fz + 0.05)
            m.spike(f'armU{side}', 'plate', p, p + v(s * 0.2, 0.14, -0.12), 0.055)
    q.tail('hide', length=1.0, r=0.1, droop=0.3)
    m.add(tube([q.tail_pts[3], q.tail_pts[3] + v(0, 0.02, -0.16), q.tail_pts[3] + v(0, 0.14, -0.3)], [0.02, 0.07, 0.002], 5, 3, flat=0.3), 'tail3', 'rift')
    m.disp(lambda p: (noise(p, 14) - 0.5) * 0.035)
    moves.quad(m, speed=0.8)
    return m
