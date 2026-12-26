"""Fernwick stag: an old red stag, its antlers hung with rotting velvet, scarred and short of temper."""
import math

import moves
from bodies import Quad, lock
from kit import Model, tube, v


def model():
    m = Model('fernwick_stag', voxel=0.014, tris=3800, seed=35)
    m.height = 2.15
    m.mat('coat', 0x140804, 0x4e2c1a, 0x94603a, 'fur', flow=(0, -0.6, -1))
    m.mat('pale', 0x4a3824, 0x9a8262, 0xd4c09a, 'fur', flow=(0, -0.8, -0.6))
    m.mat('ruff', 0x0a0604, 0x2a1a10, 0x66462c, 'fur', flow=(0, -1, -0.3))
    m.mat('antler', 0x24180c, 0x6e5636, 0xbca878, 'horn')
    m.mat('velvet', 0x140606, 0x4a1c16, 0x8a3c2c, 'cloth')
    q = Quad(m, tall=1.08, girth=0.9, long=1.02, chest=1.12, rump=0.9, neck=0.72, lift=0.36, leg=0.66, paw='hoof', coat='coat', under='pale')
    q.skull(k=0.92, muzzle=0.28, thick=0.82, top='coat', nose='black', teeth=False, shut=True, brow=0.8, cheek=0.85)
    q.ears('coat', h=0.22, w=0.06, spread=0.12, droop=0.3)
    h = q.head
    for s in (-1, 1):
        main = [h + v(s * 0.08, 0.13, 0.0), h + v(s * 0.22, 0.35, -0.12), h + v(s * 0.42, 0.52, -0.2), h + v(s * 0.5, 0.74, -0.12), h + v(s * 0.44, 0.92, 0.04)]
        m.add(tube(main, [0.048, 0.04, 0.032, 0.022, 0.003], 7, 4), 'head', 'antler')
        for i, d in ((0, (s * 0.03, 0.12, 0.3)), (1, (s * 0.04, 0.2, 0.19)), (2, (s * 0.22, 0.18, 0.08)), (3, (-s * 0.06, 0.2, 0.14))):
            a = main[i] + (main[i + 1] - main[i]) * 0.15
            m.add(tube([a, a + v(d) * 0.55 + v(0, -0.02, 0.03), a + v(d)], [0.028, 0.018, 0.002], 6, 3), 'head', 'antler')
        for i in (1, 3):
            for k in range(3):
                a = main[i] + v(0, -0.02, k * 0.03)
                m.add(tube([a, a + v(s * 0.02, -0.1, 0), a + v(s * 0.0, -0.2 - k * 0.05, -0.02)], [0.012, 0.009, 0.001], 3, 2, flat=0.3), 'head', 'velvet')
    nb = v(0, q.H + 0.13, q.fz + 0.18)
    for i in range(26):
        t = (i % 9) / 8
        p = nb + (h - nb) * t * 0.85 + v(((i // 9) - 1) * 0.08, -0.1, 0.02)
        lock(m, 'neck', 'ruff', p, (((i // 9) - 1) * 0.3, -1, 0.1), 0.2, 0.032, droop=0.1)
    q.mane('coat', k=0.6)
    q.tail('pale', length=0.2, r=0.06, tip=0.03, droop=0.1)
    moves.quad(m, 'horns', speed=1.0, stride=0.42)
    return m
