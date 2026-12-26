"""Umbral zealot: a stooped shape in violet-black, faceless under a peaked hood, a hooked knife in each hand."""
import moves
from bodies import Biped, eyes
from kit import Model, tube, v


def model():
    m = Model('umbral_zealot', voxel=0.012, tris=4600, seed=47)
    m.height = 2.1
    m.mat('skin', 0x0e0a14, 0x4a4256, 0x8a82a0, 'skin')
    m.mat('robe', 0x04020a, 0x181026, 0x40305c, 'cloth', mottle=0x08040e)
    m.mat('sash', 0x10061c, 0x341a50, 0x684098, 'cloth')
    m.mat('void', 0x000000, 0x040208, 0x0c0814, 'skin')
    m.mat('eye', 0x50109a, 0xb070ff, 0xecd8ff, 'skin', glow=1.0)
    b = Biped(m, hunch=0.24, broad=0.92, chest=0.9, waist=0.85, arm=0.9, reach=1.15, torso='robe', upper='robe', fore='skin', legs='robe', boot='robe', claws=True)
    y, z = b.hy, b.hz
    m.blob('head', 'void', (0, y, z + 0.01), (0.09, 0.11, 0.09), k=0.02)
    eyes(m, 'head', 'eye', (0, y + 0.012, z + 0.1), 0.04, 0.018, slant=0.6)
    b.hood('robe', deep=0.035)
    m.add(tube([v(0, y + 0.12, z), v(0, y + 0.24, z - 0.06), v(0, y + 0.3, z - 0.19)], [0.09, 0.045, 0.002], 7, 4, flat=0.6), 'head', 'robe')
    b.skirt('robe', hem=0.2, ragged=0.18, flare=1.45, n=23)
    b.cloak('robe', length=0.22, w=0.34, ragged=0.22)
    b.tabard('sash', hem=0.45, w=0.07)
    b.belt('sash', r=0.026, buckle=None)
    for side in 'LR':
        a, w = m.bones[f'armL{side}'][1], b.wrist[side]
        m.add(tube([a, a + (w - a) * 0.5, a + (w - a) * 0.75 + v(0, -0.1, 0)], [0.075, 0.09, 0.12], 9, 2), f'armL{side}', 'robe')
        b.sword(side, length=0.36, width=0.04, curve=0.2)
    moves.biped(m, 'claw', stoop=0.14, speed=1.15)
    return m
