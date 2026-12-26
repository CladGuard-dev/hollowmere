"""Deepwild poacher: a hard woodsman hooded in bark-green, bow in one fist and a skinning knife in the other."""
import math

import moves
from bodies import Biped, eyes
from kit import Model, noise, tube, v


def model():
    m = Model('deepwild_poacher', voxel=0.012, tris=5200, seed=27)
    m.height = 1.8
    m.mat('skin', 0x2a140a, 0x8a5a3c, 0xc89270, 'skin')
    m.mat('tunic', 0x140c04, 0x4a3418, 0x8c6c38, 'leather', mottle=0x1e1408)
    m.mat('hood', 0x060a02, 0x223010, 0x5c6c2a, 'cloth')
    m.mat('leg', 0x0a0604, 0x2c2014, 0x624a30, 'cloth')
    m.mat('boot', 0x080402, 0x24160a, 0x584028, 'leather')
    m.mat('pelt', 0x1a100a, 0x5c4632, 0xa48a66, 'fur', flow=(0, -1, -0.2))
    m.mat('beard', 0x0c0602, 0x382008, 0x7c5424, 'fur', flow=(0, -1, 0))
    b = Biped(m, hunch=0.08, broad=1.1, chest=1.05, waist=0.95, arm=1.1, hand=1.15, leg=1.08, head=1.1, torso='tunic', upper='tunic', fore='skin', legs='leg', boot='boot', claws=False)
    b.face(mat='skin', k=1.08, gap=0.042, brow=1.25, eye='black', jaw=1.1)
    b.beard('beard', length=0.13, n=9)
    b.hood('hood', deep=0.015)
    b.cloak('hood', length=0.42, w=0.28, ragged=0.14)
    b.skirt('tunic', hem=0.66, ragged=0.07, gap=0.0, flare=1.22)
    b.belt('strap', r=0.032)
    for side in 'LR':
        b.forearm_guard('strap', side, 0.062)
    b.pauldrons('pelt', k=1.0, both=False)
    b.quiver()
    for i in range(14):
        a = -1.8 + i * 0.27
        p = v(math.sin(a) * 0.23, 1.5 - 0.03 * abs(a), b.fwd(1.48) + math.cos(a) * 0.14 - 0.03)
        m.add(tube([p, p + v(math.sin(a) * 0.05, -0.1, math.cos(a) * 0.04)], [0.035, 0.003], 4, 1, flat=0.5), 'chest', 'pelt', lie=True)
    for x in (-0.12, -0.02, 0.09):   # snares and trophies on the belt
        m.add(tube([(x, 0.95, 0.15), (x * 1.1, 0.82, 0.18)], [0.006, 0.006], 3, 1), 'hips', 'strap')
        m.add(tube([(x * 1.1, 0.82, 0.18), (x * 1.15, 0.76, 0.19), (x * 1.2, 0.68, 0.18)], [0.02, 0.03, 0.004], 5, 2), 'hips', 'pelt')
    b.bow('L', 1.15)
    b.sword('R', length=0.34, width=0.045, curve=0.06)
    m.disp(lambda p: (noise(p, 30) - 0.5) * 0.006)
    moves.biped(m, 'blade', stoop=0.06, speed=1.05)
    return m
