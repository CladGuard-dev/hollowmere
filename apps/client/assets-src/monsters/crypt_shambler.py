"""Crypt shambler: a dead man long in the ground: split ribs, rotten shroud, one arm grown long."""
import math

import moves
from bodies import Biped, weed
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('crypt_shambler', voxel=0.012, tris=5200, seed=25)
    m.height = 1.72
    m.mat('skin', 0x0c0c08, 0x4a4c36, 0x98986c, 'skin', mottle=0x3a1c14)
    m.mat('rot', 0x140404, 0x4a1810, 0x86402a, 'skin')
    m.mat('shroud', 0x1a140a, 0x605238, 0xa4946c, 'cloth', mottle=0x241c0c)
    m.mat('leg', 0x080604, 0x221a10, 0x52442c, 'cloth')
    m.mat('eye', 0x8a5a00, 0xffc020, 0xfff0a0, 'skin', glow=1.0)
    b = Biped(m, hunch=0.24, broad=0.95, chest=0.85, waist=0.72, arm=0.9, reach=1.5, hand=1.6, leg=0.9, head=1.1, boot='skin', legs='leg')
    b.face(k=1.14, gap=0.043, brow=1.3, nose=False, jaw=0.9)
    y, z = b.hy, b.hz
    m.cut((0, y - 0.015, z + 0.135), 0.022, k=0.01, mat='black')
    f = b.fwd
    m.cut((0.1, 1.22, f(1.22) + 0.15), 0.1, k=0.02, mat='rot')
    m.cut((-0.11, 1.34, f(1.34) + 0.16), 0.05, k=0.02, mat='rot')
    for i in range(4):   # ribs standing out of the hole
        yy = 1.13 + i * 0.058
        m.add(tube([(0.02, yy, f(yy) + 0.075), (0.1, yy - 0.008, f(yy) + 0.135), (0.19, yy - 0.04, f(yy) + 0.04)], [0.012, 0.015, 0.01], 5, 3), 'chest', 'bone')
    for i in range(6):
        yy = 1.04 + i * 0.085
        m.spike('chest' if yy > 1.14 else 'hips', 'bone', (0, yy, f(yy) - 0.13), (0, yy + 0.035, f(yy) - 0.22), 0.028)
    for i in range(3):
        m.limb('armUL', 'rot', [((-0.29 - i * 0.015, 1.3 - i * 0.07, f(1.3) + 0.06), 0.022), ((-0.3 - i * 0.015, 1.28 - i * 0.07, f(1.3) - 0.02), 0.018)], k=0.006)
    for side in 'LR':   # nails grown in the ground, long enough to drag
        w = b.wrist[side]
        for i in (-1, 0, 1):
            a = w + v(i * 0.05, -0.2, 0.06)
            m.add(tube([a, a + v(i * 0.02, -0.13, 0.07), a + v(i * 0.035, -0.26, 0.03)], [0.018, 0.011, 0.001], 5, 3), f'hand{side}', 'bone')
    b.skirt('shroud', hem=0.34, ragged=0.22, gap=0.25, flare=1.35, n=23)
    b.belt('strap', y=0.95, rx=0.15, rz=0.125, r=0.022, buckle=None)
    for s, top, length in ((-1, 1.52, 0.62), (1, 1.5, 0.3)):   # what is left of the shroud over the shoulders
        rows = [[v(s * 0.08, top + 0.03, f(1.5) + 0.02), v(s * 0.3, top - 0.02, f(1.5))],
                [v(s * 0.09, top - 0.2, f(1.32) + 0.17), v(s * 0.27, top - 0.22, f(1.3) + 0.11)],
                [v(s * 0.07, top - length, f(1.1) + 0.14), v(s * 0.18, top - length * 0.8, f(1.15) + 0.13)]]
        m.add(sheet(rows), 'chest', 'shroud')
    b.cloak('shroud', length=0.45, w=0.22, ragged=0.2)
    for bone, a in (('head', (-0.09, y + 0.09, z + 0.03)), ('armLR', b.wrist['R'] + v(0, 0.2, 0.02)), ('chest', (-0.24, 1.47, f(1.47) + 0.05))):
        weed(m, bone, 'shroud', a, 0.3, 0.018)
    for i in range(10):
        a = 0.9 + i * 0.5
        top = v(math.sin(a) * 0.11, y + 0.1, z - 0.02 + math.cos(a) * 0.11)
        m.add(tube([top, top + v(math.sin(a) * 0.04, -0.12, math.cos(a) * 0.03), top + v(math.sin(a) * 0.05, -0.26, -0.02)], [0.008, 0.006, 0.001], 3, 2), 'head', 'shroud')
    m.disp(lambda p: (noise(p, 26) - 0.5) * 0.014)
    moves.biped(m, 'claw', stoop=0.12, speed=0.75, stride=0.36)
    return m
