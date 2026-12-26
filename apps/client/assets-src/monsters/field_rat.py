"""Field rat: leaner and browner than the courtyard's, with a torn ear and burrs in its coat."""
import moves
from bodies import Quad, lock
from kit import Model, v


def model():
    m = Model('field_rat', voxel=0.012, tris=2200, seed=9)
    m.height = 0.46
    m.mat('fur', 0x140c04, 0x564022, 0xa88a52, 'fur', flow=(0, -0.3, -1))
    m.mat('back', 0x0a0602, 0x2c200e, 0x66502c, 'fur', flow=(0, -0.3, -1))
    m.mat('belly', 0x3a2c1a, 0x8a744c, 0xd4bc88, 'fur', flow=(0, -0.6, -1))
    m.mat('skin', 0x2a140e, 0x8c5a44, 0xc89478, 'skin')
    m.mat('burr', 0x10140a, 0x3c4a1c, 0x8a9a42, 'horn')
    m.mat('eye', 0x1a0a00, 0xc87810, 0xffe0a0, 'skin', glow=0.8)
    q = Quad(m, tall=0.6, girth=0.82, long=1.0, rump=1.1, neck=0.6, lift=-0.06, leg=0.68, coat='fur', back='back', under='belly', limb='skin')
    q.skull(k=1.0, muzzle=0.3, thick=0.72, top='back', nose='skin', cheek=0.75)
    q.ears('skin', h=0.23, w=0.1, spread=0.1)
    for s in (-1, 1):
        m.spike('head', 'tooth', q.tip + v(s * 0.016, -0.02, 0), q.tip + v(s * 0.018, -0.13, 0.012), 0.019, bend=(0, 0, 0.03))
    q.tail('skin', length=1.3, r=0.048, droop=0.42)
    q.mane('back', leg_mat='fur', k=0.6, under='belly')
    for i in range(11):
        a = m.rng.uniform(0.4, 2.7)
        z = m.rng.uniform(q.hz, q.fz)
        import math
        p = v(math.cos(a) * 0.2, q.H + math.sin(a) * 0.23, z)
        m.spike('chest' if z > q.hz * 0.45 else 'hips', 'burr', p, p + v(math.cos(a) * 0.07, math.sin(a) * 0.07, 0), 0.024)
    moves.quad(m, speed=1.4)
    return m
