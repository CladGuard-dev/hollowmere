"""Solari zealot: a sun-burnt fanatic in rust robes and a wide brass hat, bearing a flame on a pole."""
import math

import moves
from bodies import Biped, loop
from kit import Model, tube, v


def model():
    m = Model('solari_zealot', voxel=0.012, tris=4600, seed=45)
    m.height = 2.2
    m.mat('skin', 0x2a120a, 0x8a4e30, 0xc48660, 'skin')
    m.mat('robe', 0x140602, 0x56240c, 0x9a5220, 'cloth', mottle=0x200c04)
    m.mat('sash', 0x3a2c16, 0x8a764a, 0xc8b484, 'cloth')
    m.mat('brass', 0x1e1204, 0x7a5a20, 0xd8b050, 'metal')
    m.mat('fire', 0x9a2800, 0xff8a10, 0xffe890, 'skin', glow=1.0)
    m.mat('boot', 0x080402, 0x24160a, 0x584028, 'leather')
    m.crisp = True
    b = Biped(m, hunch=0.04, broad=0.95, chest=0.95, waist=0.95, torso='robe', upper='robe', fore='skin', legs='robe', boot='boot', claws=False)
    b.face(mat='skin', gap=0.04, brow=1.2, eye='fire')
    y, z = b.hy, b.hz
    # the hat: a broad beaten disc with a crown
    m.add(tube([v(0, y + 0.085, z - 0.01), v(0, y + 0.1, z - 0.01), v(0, y + 0.12, z - 0.01)], [0.27, 0.2, 0.1], 16, 1), 'head', 'brass')
    m.add(tube([v(0, y + 0.11, z - 0.01), v(0, y + 0.19, z - 0.015), v(0, y + 0.27, z - 0.02)], [0.105, 0.07, 0.005], 10, 2), 'head', 'brass')
    b.skirt('robe', hem=0.14, ragged=0.04, flare=1.55)
    b.tabard('sash', hem=0.36, w=0.085)
    b.belt('brass', r=0.022)
    for side in 'LR':
        a, w = m.bones[f'armL{side}'][1], b.wrist[side]
        m.add(tube([a, a + (w - a) * 0.6, a + (w - a) * 0.85 + v(0, -0.06, 0)], [0.07, 0.085, 0.1], 9, 2), f'armL{side}', 'robe')
    for i in range(9):   # prayer strips
        a = -2.2 + i * 0.55
        p = v(math.sin(a) * 0.2, 0.94, math.cos(a) * 0.17 + 0.02)
        m.add(tube([p, p + v(math.sin(a) * 0.05, -0.2 - 0.08 * (i % 2), math.cos(a) * 0.05)], [0.016, 0.012], 4, 1, flat=0.25), 'hips', 'sash', weights=b.drape)
    g = b.grip('R')
    m.add(tube([g + v(0, -0.62, -0.02), g, g + v(0, 0.95, 0.06)], [0.02, 0.024, 0.022], 7, 4), 'handR', 'wood')
    top = g + v(0, 0.98, 0.062)
    loop(m, 'handR', 'brass', top, 0.085, 0.085, 0.018)
    for i in range(5):
        a = i * 1.26
        o = v(math.cos(a) * 0.05, 0, math.sin(a) * 0.05)
        m.add(tube([top + o, top + o * 1.3 + v(0, 0.13, 0), top + v(0, 0.24 + 0.06 * (i % 2), 0)], [0.045, 0.035, 0.002], 5, 3), 'handR', 'fire')
    moves.biped(m, 'caster', speed=1.0)
    return m
