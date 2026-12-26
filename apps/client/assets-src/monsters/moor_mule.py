"""Moor mule: rawboned, long in the ear, with a black mane and a chewed rope halter."""
import moves
from bodies import Quad, lock, loop
from kit import Model, tube, v


def model():
    m = Model('moor_mule', voxel=0.014, tris=3800, seed=31)
    m.height = 1.75
    m.mat('coat', 0x140c08, 0x4c3a2c, 0x8e745a, 'fur', flow=(0, -0.6, -1))
    m.mat('pale', 0x3a2e22, 0x8a765c, 0xc4b092, 'fur', flow=(0, -0.6, -1))
    m.mat('mane', 0x030202, 0x14100c, 0x40342a, 'fur', flow=(0, -1, -0.3))
    q = Quad(m, tall=1.12, girth=0.92, long=1.12, neck=0.9, lift=0.3, leg=0.72, paw='hoof', coat='coat', under='pale')
    q.skull(k=0.95, muzzle=0.34, thick=1.0, top='coat', nose='pale', teeth=False, shut=True, brow=0.7, cheek=0.8, eye='black')
    q.ears('coat', h=0.38, w=0.07, spread=0.09)
    h, nb = q.head, v(0, q.H + 0.13, q.fz + 0.18)
    for i in range(14):
        t = i / 13
        p = nb + (h - nb) * t + v(0, 0.13, -0.08)
        lock(m, 'neck', 'mane', p, (0, 0.6, -1), 0.17, 0.028)
    for y, z, rx in ((0.0, 0.3, 0.09), (-0.01, 0.12, 0.13)):
        loop(m, 'head', 'strap', h + v(0, y, z), rx, 0.02, 0.014, tilt=0.0)
        m.add(tube([h + v(-rx, y, z), h + v(0, y + 0.11, z + 0.01), h + v(rx, y, z)], [0.013] * 3, 5, 4), 'head', 'strap')
    m.add(tube([h + v(0.09, -0.03, 0.27), h + v(0.15, -0.27, 0.2), h + v(0.18, -0.4, 0.02), h + v(0.19, -0.33, -0.19), h + v(0.17, -0.16, -0.32), h + v(0.1, -0.03, -0.36)], [0.012] * 6, 5, 6), 'head', 'strap')
    q.tail('coat', length=0.6, r=0.038, droop=0.55)
    for i in range(14):
        a = i * 2.4
        import math
        p = q.tail_pts[2] + v(math.cos(a) * 0.035, 0.05 - (i % 4) * 0.04, math.sin(a) * 0.035)
        lock(m, 'tail3', 'mane', p, (math.cos(a) * 0.2, -1, -0.3), 0.26, 0.026, droop=0)
    moves.quad(m, speed=0.9)
    return m
