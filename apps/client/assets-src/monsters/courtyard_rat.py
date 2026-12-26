"""Courtyard rat: mangy, hunched, long in the tooth. Also the cellar rat, a size up (rigged.js)."""
import moves
from bodies import Quad, lock
from kit import Model, v


def model():
    m = Model('courtyard_rat', voxel=0.012, tris=2200, seed=5)
    m.height = 0.46
    m.mat('fur', 0x100a08, 0x3c2e26, 0x7a6250, 'fur', flow=(0, -0.3, -1), mottle=0x4a241c)
    m.mat('belly', 0x2a1c14, 0x6a503e, 0xa88a6e, 'fur', flow=(0, -0.6, -1))
    m.mat('skin', 0x2a1210, 0x8a4c46, 0xc88a7c, 'skin', mottle=0x4a2a24)
    m.mat('eye', 0x6a0800, 0xff3818, 0xffb080, 'skin', glow=1.0)
    q = Quad(m, tall=0.56, girth=0.95, long=0.9, hump=0.95, rump=1.15, neck=0.55, lift=-0.1, leg=0.72, paw='claw', coat='fur', under='belly', limb='skin')
    q.skull(k=1.05, muzzle=0.24, thick=0.8, top='fur', nose='skin', cheek=0.8)
    q.ears('skin', inner='mouth', h=0.2, w=0.11, spread=0.11)
    for s in (-1, 1):
        m.spike('head', 'tooth', q.tip + v(s * 0.018, -0.02, 0), q.tip + v(s * 0.02, -0.15, 0.015), 0.022, bend=(0, 0, 0.035))
        for i in (-1, 0, 1):
            a = q.tip + v(s * 0.04, 0.01, -0.03)
            m.add(__import__('kit').tube([a, a + v(s * 0.2, 0.02 + i * 0.05, -0.04)], [0.005, 0.001], 3, 1), 'head', 'bone')
    q.tail('skin', length=1.2, r=0.06, droop=0.42)
    q.mane('fur', k=0.72, under='belly')
    for i in range(14):
        z = q.fz - i * 0.05
        lock(m, 'chest' if z > q.hz * 0.45 else 'hips', 'fur', ((i % 3 - 1) * 0.08, q.H + 0.2, z), ((i % 3 - 1) * 0.5, 0.5, -1), 0.17, 0.028)
    moves.quad(m, speed=1.3)
    return m
