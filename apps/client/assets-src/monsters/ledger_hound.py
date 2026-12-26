"""Ledger hound: a lean grey hound with a sealed writ hung from its studded red collar."""
import math

import moves
from bodies import Quad
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('ledger_hound', voxel=0.011, tris=5000, seed=76)
    m.height = 1.3
    m.mat('fur', 0x0c0a0a, 0x34302e, 0x6c6660, 'fur', flow=(0, -0.5, -1))
    m.mat('dark', 0x050406, 0x17141a, 0x383440, 'fur', flow=(0, -0.7, -0.6))
    m.mat('collar', 0x140604, 0x4c1a12, 0x8a3828, 'leather')
    m.mat('page', 0x3c3624, 0x968c68, 0xd0c69e, 'wax')
    m.mat('seal', 0x1c0202, 0x6a100c, 0xb03428, 'wax')
    m.mat('eye', 0x7a1400, 0xe04020, 0xffb090, 'skin', glow=1.0)
    q = Quad(m, tall=0.9, girth=0.68, long=1.0, wide=0.85, chest=1.22, rump=0.82, neck=1.05, lift=0.05, leg=0.7, coat='fur', back='dark', under='fur')
    q.skull(k=0.86, muzzle=0.34, thick=0.66, top='dark', nose='black', jaw=1.05, brow=1.2, cheek=0.7)
    q.ears('dark', h=0.24, w=0.05, spread=0.09, droop=0.1)
    H, h = q.H, q.head
    nb = v(0, H + 0.13, q.fz + 0.18)
    c = nb + (h - nb) * 0.4
    d = (h - nb) / math.dist(h, nb)
    side = v(1, 0, 0)
    up = v(0, d[2], -d[1])
    ring = [c + side * math.cos(a) * 0.135 + up * math.sin(a) * 0.14 for a in [i / 16 * 2 * math.pi for i in range(17)]]
    m.add(tube(ring, [0.028] * 17, 6, 1), 'neck', 'collar')
    for i in (2, 4, 6, 10, 12, 14):
        p = ring[i]
        m.spike('neck', 'iron', p, p + (p - c) * 0.45, 0.018)
    top = c - up * 0.17 + v(0, 0, 0.05)
    m.add(sheet([[top + v(-0.08, 0, 0), top + v(0.08, 0, 0)], [top + v(-0.085, -0.12, 0.035), top + v(0.085, -0.12, 0.035)], [top + v(-0.08, -0.22, 0.02), top + v(0.08, -0.23, 0.02)]]), 'neck', 'page')
    for i in range(3):
        m.add(tube([top + v(-0.055, -0.05 - i * 0.035, 0.022 + i * 0.008), top + v(0.055, -0.05 - i * 0.035, 0.022 + i * 0.008)], [0.004, 0.004], 4, 1), 'neck', 'black')
    m.add(tube([top + v(0.02, -0.18, 0.03), top + v(0.02, -0.18, 0.05)], [0.036, 0.024], 9, 1), 'neck', 'seal')
    q.spine_row('dark', n=9, h=0.13, r=0.024, lean=0.7, z1=q.hz, lift=0.24)
    q.tail('dark', length=0.62, r=0.05, tip=0.008, droop=0.45, bushy=0.6)
    m.disp(lambda p: (noise(p, 32) - 0.5) * 0.012)
    moves.quad(m, speed=1.2, stride=0.55)
    return m
