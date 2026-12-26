"""Ashen fox: a thin, soot-grey fox with a great smoke-tipped brush and ember eyes."""
import moves
from bodies import Quad
from kit import Model, v


def model():
    m = Model('ashen_fox', voxel=0.012, tris=2800, seed=33)
    m.height = 0.78
    m.mat('fur', 0x14100e, 0x55483e, 0x9e8a76, 'fur', flow=(0, -0.3, -1))
    m.mat('back', 0x0c0a0a, 0x302a28, 0x6a5e56, 'fur', flow=(0, -0.3, -1))
    m.mat('ruff', 0x403830, 0xa09484, 0xe0d4c0, 'fur', flow=(0, -0.8, -0.5))
    m.mat('sock', 0x040303, 0x14100e, 0x40342c, 'fur', flow=(0, -1, 0))
    m.mat('ember', 0x501000, 0xd85010, 0xffb050, 'fur', glow=0.7, flow=(0, 0, -1))
    m.mat('eye', 0x8a2800, 0xff7010, 0xffd070, 'skin', glow=1.0)
    q = Quad(m, tall=0.86, girth=0.72, long=1.0, rump=0.95, neck=0.85, lift=0.05, leg=0.62, coat='fur', back='back', under='ruff', limb='sock')
    q.skull(k=0.92, muzzle=0.26, thick=0.62, top='back', nose='black', cheek=1.0)
    q.ears('back', h=0.3, w=0.09, spread=0.09)
    q.mane('fur', leg_mat='sock', k=0.75, under='ruff')
    q.tail('fur', length=0.85, r=0.14, droop=0.3, bushy=1.15, under='ember', tip=0.02)
    for i in range(12):
        import math
        a = i * 2.1
        p = q.tail_pts[1] + (q.tail_pts[3] - q.tail_pts[1]) * (i / 14) + v(math.cos(a) * 0.1, math.sin(a) * 0.1, 0)
        from bodies import lock
        lock(m, 'tail2' if i < 7 else 'tail3', 'back' if i < 9 else 'ember', p, (math.cos(a) * 0.3, math.sin(a) * 0.3, -1), 0.2, 0.035)
    moves.quad(m, speed=1.3)
    return m
