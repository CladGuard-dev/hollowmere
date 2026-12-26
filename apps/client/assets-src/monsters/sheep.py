"""Sheep: a filthy hill ewe under a mat of wool, black-faced, curl-horned and in no mood."""
import math

import moves
from bodies import Quad, lock
from kit import Model, noise, tube, v


def model():
    m = Model('sheep', voxel=0.014, tris=3600, seed=11)
    m.height = 1.02
    m.mat('wool', 0x1e1812, 0x6e6250, 0xaca088, 'wax', mottle=0x32240e)
    m.mat('face', 0x050404, 0x18120e, 0x54453a, 'skin')
    m.mat('leg', 0x070504, 0x221a14, 0x605040, 'skin')
    m.mat('horn', 0x2a2014, 0x7a6440, 0xc8b084, 'horn')
    m.mat('eye', 0x6a4400, 0xd8a020, 0xfff0a0, 'skin', glow=0.5)
    q = Quad(m, tall=0.82, girth=1.12, long=1.05, wide=1.05, rump=1.1, belly=1.0, neck=0.6, lift=-0.02, leg=0.6, paw='hoof', coat='wool', limb='leg')
    for i in range(110):   # tufts all over the fleece
        a = m.rng.uniform(-0.5, math.pi + 0.5)
        z = m.rng.uniform(q.hz - 0.08, q.fz + 0.12)
        bone = 'chest' if z > q.hz * 0.45 else 'hips'
        p = v(math.cos(a) * 0.26, q.H + math.sin(a) * 0.27, z)
        m.blob(bone, 'wool', p, (0.078, 0.07, 0.085), k=0.02)
    m.disp(lambda p: (noise(p, 24) - 0.5) * 0.05 * (p[:, 1] > 0.45) * (p[:, 2] < q.fz + 0.16))
    q.skull(k=0.9, muzzle=0.2, thick=0.95, mat='face', nose='black', teeth=False, cheek=0.85)
    for i in range(-3, 4):
        m.blob('head', 'wool', q.head + v(i * 0.04, 0.12 - abs(i) * 0.012, 0.0), (0.05, 0.05, 0.055), k=0.015)
    q.ears('face', inner=None, h=0.17, w=0.05, spread=0.12, droop=0.55)
    for s in (-1, 1):
        c = q.head + v(s * 0.13, 0.09, 0.02)
        pts = [c + v(s * (0.02 + 0.05 * t), math.cos(t * 4.6) * (0.14 - 0.06 * t) - 0.04, -math.sin(t * 4.6) * (0.14 - 0.06 * t)) for t in [i / 7 for i in range(8)]]
        m.add(tube(pts, [0.055 * (1 - i / 8.5) for i in range(8)], 7, 2), 'head', 'horn')
    for i in range(34):   # dirty locks dragging under the belly
        z = m.rng.uniform(q.hz, q.fz)
        s = 1 if i % 2 else -1
        lock(m, 'chest' if z > q.hz * 0.45 else 'hips', 'wool', (s * m.rng.uniform(0.14, 0.27), q.H - 0.17, z), (s * 0.3, -1, -0.3), 0.14, 0.03)
    q.tail('wool', length=0.24, r=0.1, tip=0.05, droop=0.2)
    moves.quad(m, 'horns', speed=1.0, stride=0.36)
    return m
