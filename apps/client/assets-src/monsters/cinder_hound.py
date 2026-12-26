"""Cinder-hound: a lean coal-black hunting beast, cracked all over with live fire."""
import math

import numpy as np

import moves
from bodies import Quad
from kit import Model, noise, smooth, tube, v


def model():
    m = Model('cinder_hound', voxel=0.012, tris=3600, seed=37)
    m.height = 1.35
    m.mat('char', 0x040302, 0x18120f, 0x4e403a, 'leather')
    m.mat('ash', 0x0e0c0c, 0x302a28, 0x766a62, 'leather')
    m.mat('fire', 0x4a0c00, 0xc83c00, 0xf88018, 'skin', glow=0.9)
    m.mat('flame', 0x380800, 0x9c2800, 0xe05c08, 'skin', glow=0.8)
    m.mat('ember', 0x100200, 0x3a0a00, 0x78200a, 'skin', glow=0.5)
    m.mat('eye', 0xb04000, 0xffb018, 0xfff0b0, 'skin', glow=1.0)
    q = Quad(m, tall=1.0, girth=0.86, long=1.06, chest=1.12, rump=0.82, neck=0.8, lift=0.08, leg=0.74, coat='char', under='ash')
    q.skull(k=1.02, muzzle=0.3, thick=0.85, top='char', nose='black', jaw=1.1, brow=1.4)
    q.ears('char', inner='fire', h=0.26, w=0.055, spread=0.09)
    for s in (-1, 1):   # cracks of fire down the flanks
        for k in range(5):
            z = q.fz + 0.08 - k * 0.15
            pts = [(s * (0.2 + 0.025 * math.sin(j)), q.H + 0.13 - j * 0.085, z + 0.05 * (j % 2) - j * 0.015) for j in range(4)]
            bone = 'chest' if z > q.hz * 0.45 else 'hips'
            m.add(tube(pts, [0.006, 0.02, 0.016, 0.004], 4, 2), bone, 'fire')
    for i in range(13):   # a mane of flame along the spine
        t = i / 12
        z = q.fz + 0.28 - t * 0.9
        bone = 'neck' if t < 0.2 else 'chest' if z > q.hz * 0.45 else 'hips'
        y = q.H + 0.2 + 0.08 * math.sin(min(1, t * 2.5) * math.pi) - 0.05 * t
        hgt = (0.32 - 0.14 * t) * (1 if i % 2 else 0.65)
        mid = v(0.012 * (-1) ** i, y + hgt * 0.55, z - hgt * 0.3)
        m.add(tube([(0, y, z), mid], [0.05, 0.032], 6, 2, flat=0.45), bone, 'flame')
        m.add(tube([mid, (0, y + hgt, z - hgt * 0.85)], [0.032, 0.002], 6, 2, flat=0.45), bone, 'ember')
    q.tail('char', length=0.7, r=0.04, droop=0.15)
    m.add(tube([q.tail_pts[3], q.tail_pts[3] + v(0, 0.08, -0.12), q.tail_pts[3] + v(0, 0.24, -0.18)], [0.02, 0.075, 0.002], 7, 4), 'tail3', 'flame')
    m.disp(lambda p: (noise(p, 24) - 0.5) * 0.018)
    moves.quad(m, speed=1.25)
    return m
