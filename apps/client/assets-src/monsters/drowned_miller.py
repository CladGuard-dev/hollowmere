"""The Drowned Miller: swollen with sluice water, a millstone roped to his back and the gate wheel in his fist."""
import math

import numpy as np

import moves
import people
from bodies import Biped, weed
from kit import Model, noise, tube, v


def model():
    m = Model('drowned_miller', voxel=0.015, tris=6000, seed=67)
    m.height = 3.05
    m.mat('skin', 0x101c16, 0x46604e, 0x849c88, 'wax', mottle=0x26200e)
    m.mat('smock', 0x10120c, 0x363c2e, 0x6c7258, 'cloth', mottle=0x14180a)
    m.mat('apron', 0x141208, 0x403c28, 0x787054, 'leather', mottle=0x1a2008)
    m.mat('weed', 0x040802, 0x16260e, 0x3c5624, 'leather')
    m.mat('mill', 0x14120e, 0x46423a, 0x847e6e, 'leather')
    m.mat('rope', 0x1c140a, 0x544424, 0x9a8454, 'cloth')
    m.mat('rust', 0x120603, 0x46200e, 0x8a4a20, 'leather', mottle=0x1c1410)
    m.mat('eye', 0x4a7a50, 0xa8f0b0, 0xf0fff0, 'skin', glow=0.9)
    b = Biped(m, hunch=0.16, broad=1.45, chest=1.4, waist=1.5, belly=1.5, arm=1.45, reach=1.05, hand=1.45, leg=1.45, head=1.1, neck=1.6, torso='smock', upper='skin', fore='skin', legs='smock', boot='apron', claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=1.08, gap=0.045, brow=1.1, jaw=1.25, eye='eye')
    b.beard('weed', length=0.3, n=11)
    b.hair('weed', length=0.24, n=14)
    m.blob('hips', 'skin', (0, 1.04, f(1.04) + 0.14), (0.22, 0.17, 0.16), k=0.05)
    for x, yy, zz, r, bone in ((0.3, 1.46, 0.08, 0.085, 'chest'), (-0.34, 1.3, 0.05, 0.1, 'chest'), (0.36, 1.13, 0.0, 0.07, 'chest')):
        m.blob(bone, 'skin', (x, yy, f(yy) + zz), (r, r, r), k=0.02)
    b.tabard('apron', hem=0.45, w=0.2)
    b.belt('rope', y=0.98, rx=0.26, rz=0.22, r=0.028, buckle=None)
    # the millstone on his back
    c = v(0, 1.3, f(1.3) - 0.42)
    m.add(tube([c + v(0, 0, 0.09), c + v(0, 0, -0.09)], [0.44, 0.44], 20, 1), 'chest', 'mill')
    m.add(tube([c + v(0, 0, -0.085), c + v(0, 0, -0.1)], [0.09, 0.09], 8, 1), 'chest', 'black')
    for i in range(10):
        a = i / 10 * 2 * math.pi
        m.add(tube([c + v(math.cos(a) * 0.11, math.sin(a) * 0.11, -0.095), c + v(math.cos(a + 0.35) * 0.42, math.sin(a + 0.35) * 0.42, -0.095)], [0.012, 0.016], 4, 1), 'chest', 'black')
    for s in (-1, 1):
        m.add(tube([(s * 0.28, 1.56, f(1.5) - 0.3), (s * 0.3, 1.55, f(1.5) + 0.08), (-s * 0.06, 1.2, f(1.2) + 0.27), (-s * 0.3, 1.06, f(1.06) + 0.06)], [0.026] * 4, 6, 6), 'chest', 'rope')
    people.strands(m, 'weed', 'hips', 0.98, 0.34, 18, 0.45)
    for i in range(12):
        a = i * 2.4
        weed(m, 'chest', 'weed', v(math.sin(a) * 0.3, 1.52 - (i % 3) * 0.05, f(1.45) + math.cos(a) * 0.2 - 0.05), 0.2 + (i % 4) * 0.05, w=0.03)
    # the sluice wheel
    g = b.grip('R') + v(0.07, -0.05, 0.1)
    R = 0.3
    ring = [g + v(0, math.sin(a) * R, math.cos(a) * R) for a in np.linspace(0, 2 * math.pi, 25)]
    m.add(tube(ring, [0.034] * 25, 7, 1), 'handR', 'rust')
    for i in range(3):
        a = i / 3 * math.pi
        d = v(0, math.sin(a) * R, math.cos(a) * R)
        m.add(tube([g - d * 1.22, g, g + d * 1.22], [0.022, 0.028, 0.022], 6, 1), 'handR', 'iron')
    m.disp(lambda p: (noise(p, 20) - 0.5) * 0.022)
    moves.biped(m, 'blade', stoop=0.08, speed=0.7, stride=0.3, heavy=1.2)
    return m
