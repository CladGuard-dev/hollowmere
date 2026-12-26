"""Tempest zealot: storm-sworn man-at-arms in blue-grey plate, winged helm, spear and round shield."""
import math

import moves
from bodies import Biped
from kit import Model, sheet, tube, v


def model():
    m = Model('tempest_zealot', voxel=0.012, tris=4800, seed=49)
    m.height = 2.3
    m.mat('skin', 0x241208, 0x7a5238, 0xb48a68, 'skin')
    m.mat('plate', 0x0a0e14, 0x34424e, 0x7e8e9c, 'metal')
    m.mat('blue', 0x040a18, 0x14284c, 0x32548a, 'cloth')
    m.mat('feather', 0x4a5058, 0xa8aeb8, 0xe4e8ee, 'horn')
    m.mat('boot', 0x080604, 0x221a12, 0x524232, 'leather')
    m.mat('spark', 0x1870a0, 0x8adcff, 0xf0fcff, 'skin', glow=1.0)
    m.crisp = True
    b = Biped(m, hunch=0.02, broad=1.15, chest=1.12, waist=0.95, arm=1.1, leg=1.1, torso='plate', upper='blue', fore='plate', legs='blue', boot='boot', claws=False)
    b.face(mat='skin', gap=0.042, eye='spark')
    b.helm('plate', trim='feather')
    y, z = b.hy, b.hz
    for s in (-1, 1):
        for i in range(4):
            a = v(s * 0.11, y + 0.04 + i * 0.025, z - 0.02)
            m.add(tube([a, a + v(s * 0.09, 0.09 + i * 0.03, -0.07), a + v(s * 0.11, 0.2 + i * 0.05, -0.19)], [0.03, 0.022, 0.001], 4, 3, flat=0.25), 'head', 'feather')
    b.pauldrons('plate', k=1.05)
    b.skirt('blue', hem=0.56, ragged=0.03, flare=1.3)
    b.tabard('blue', hem=0.52, w=0.1, ragged=False)
    b.belt('strap', r=0.032, buckle='steel')
    bolt = [v(0.02, 1.4, 0.2), v(-0.03, 1.3, 0.21), v(0.025, 1.28, 0.215), v(-0.02, 1.16, 0.2)]
    m.add(tube(bolt, [0.004, 0.014, 0.014, 0.003], 4, 1), 'chest', 'spark')
    b.shield('L', r=0.27, mat='blue', rim='steel')
    b.spear('R', length=2.0, aim=(0, 1, 0.1))
    moves.biped(m, 'blade', speed=1.0)
    return m
