"""Vaelen, Eclipse-Keeper: black iron, ram horns, a ragged pall and a crescent halberd lit violet."""
import math

import moves
from bodies import Biped, eyes
from kit import Model, sheet, tube, unit, v


def model():
    m = Model('vaelen', voxel=0.012, tris=6400, tex=1024, seed=53)
    m.height = 3.9
    m.mat('iron', 0x040306, 0x1c1826, 0x625a7a, 'metal')
    m.mat('pall', 0x030206, 0x100a1a, 0x302248, 'cloth')
    m.mat('violet', 0x10061c, 0x341a54, 0x66409a, 'cloth')
    m.mat('glow', 0x3a0a7a, 0xa050ff, 0xe8d0ff, 'skin', glow=1.0)
    m.mat('void', 0x000000, 0x040208, 0x0c0814, 'skin')
    b = Biped(m, hunch=0.06, broad=1.25, chest=1.15, waist=0.85, arm=1.1, leg=1.05, skin='iron', torso='iron', upper='iron', fore='iron', legs='iron', boot='iron', claws=True)
    y, z = b.hy, b.hz
    m.blob('head', 'void', (0, y, z), (0.09, 0.1, 0.09), k=0.02)
    b.helm('iron', trim='iron', slit=False)
    eyes(m, 'head', 'glow', (0, y - 0.005, z + 0.1), 0.042, 0.018, slant=0.6)
    b.horns('iron', size=1.25, sweep='up')
    b.pauldrons('iron', k=1.35, spikes=3, spike='iron')
    b.skirt('pall', hem=0.14, ragged=0.16, flare=1.5, n=23)
    b.tabard('violet', hem=0.36, w=0.095)
    b.cloak('pall', length=0.06, w=0.4, ragged=0.2)
    b.belt('strap', r=0.032, buckle='iron')
    m.add(tube([v(0, 1.3, 0.19), v(0, 1.3, 0.22), v(0, 1.3, 0.23)], [0.05, 0.035, 0.004], 10, 1), 'chest', 'glow')
    g = b.grip('R')
    m.add(tube([g + v(0, -0.6, -0.02), g, g + v(0, 0.85, 0.06)], [0.022, 0.028, 0.026], 7, 4), 'handR', 'wood')
    c = g + v(0, 0.76, 0.06)
    arc = [c + v(0, math.sin(a) * 0.27, math.cos(a) * 0.27) for a in [-1.35 + i * 0.3 for i in range(10)]]
    for dx in (-0.01, 0.01):
        m.add(sheet([[c + v(dx, (i - 4.5) * 0.02, 0.03) for i in range(10)], [p + v(dx * 0.2, 0, 0) for p in arc]]), 'handR', 'iron')
    m.add(tube(arc, [0.004] + [0.016] * 8 + [0.002], 5, 2), 'handR', 'glow')
    m.spike('handR', 'glow', g + v(0, 0.85, 0.06), g + v(0, 1.14, 0.08), 0.04)
    moves.biped(m, 'heavy', speed=0.85, heavy=1.15)
    return m
