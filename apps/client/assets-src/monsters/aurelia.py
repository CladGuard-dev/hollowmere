"""Aurelia, the Dawn-Warden: a tall knight in tarnished gold, a sun standing behind her helm, shield and burning blade."""
import math

import moves
from bodies import Biped, eyes, loop
from kit import Model, sheet, tube, v


def model():
    m = Model('aurelia', voxel=0.011, tris=7800, tex=1024, seed=51)
    m.height = 3.2
    m.mat('gold', 0x100800, 0x5c3e0a, 0xc89830, 'metal')
    m.mat('trim', 0x0a0604, 0x2c1a08, 0x8a6424, 'metal')
    m.mat('white', 0x14100c, 0x665c48, 0xbcb094, 'cloth', mottle=0x341e10)
    m.mat('rust', 0x140402, 0x501808, 0x902c10, 'cloth')
    m.mat('fire', 0x9a2800, 0xffa418, 0xfff0a0, 'skin', glow=1.0)
    m.mat('skin', 0x2a140a, 0x9a6a50, 0xd4a488, 'skin')
    b = Biped(m, hunch=0.0, broad=1.05, chest=1.02, waist=0.82, arm=0.98, leg=1.0, torso='gold', upper='white', fore='gold', legs='white', boot='gold', claws=False)
    y, z = b.hy, b.hz
    b.face(mat='skin', gap=0.038, eye='fire', jaw=0.85)
    b.helm('gold', crest='fire')
    for i in range(16):   # the sun behind her
        a = i / 16 * 2 * math.pi
        long = 0.25 if i % 2 else 0.37
        c = v(0, y + 0.02, z - 0.14)
        d = v(math.cos(a), math.sin(a), 0)
        m.add(tube([c + d * 0.17, c + d * long], [0.028, 0.002], 4, 1, flat=0.4), 'head', 'gold' if i % 2 else 'fire')
    loop(m, 'head', 'gold', (0, y + 0.02, z - 0.14), 0.17, 0.001, 0.016, tilt=0.0)
    m.add(tube([v(math.cos(a) * 0.17, y + 0.02 + math.sin(a) * 0.17, z - 0.14) for a in [i / 16 * 6.283 for i in range(17)]], [0.018] * 17, 5, 1), 'head', 'gold')
    b.pauldrons('gold', k=1.45, spikes=3, spike='gold')
    b.harness('gold', 'trim')
    b.skirt('white', hem=0.3, ragged=0.04, flare=1.45)
    b.tabard('white', hem=0.34, w=0.1)
    b.belt('gold', r=0.03, buckle='gold')
    b.cloak('rust', length=0.1, w=0.34, ragged=0.08)
    m.add(tube([v(0, 1.3, 0.165), v(0, 1.3, 0.19), v(0, 1.3, 0.2)], [0.055, 0.04, 0.005], 10, 1), 'chest', 'fire')
    b.shield('L', r=0.3, mat='white', rim='gold')
    g = b.wrist['L'] + v(-0.12, 0.08, 0.1)
    for i in range(8):
        a = i / 8 * 2 * math.pi
        d = v(0, math.sin(a), math.cos(a))
        m.add(tube([g + d * 0.07, g + d * 0.25], [0.03, 0.002], 4, 1, flat=0.35), 'armLL', 'gold')
    b.sword('R', length=0.95, width=0.06, blade='fire')
    moves.biped(m, 'blade', speed=1.0, heavy=1.1)
    return m
