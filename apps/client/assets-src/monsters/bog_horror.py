"""Bog horror: the bog stood up: a great stooped shape hung with moss and weed, black spines, long pale claws."""
import math

import moves
from bodies import Biped, eyes, fangs, weed
from kit import Model, noise, tube, v


def model():
    m = Model('bog_horror', voxel=0.016, tris=6000, seed=51)
    m.height = 2.2
    m.mat('skin', 0x080a04, 0x262e14, 0x566030, 'wax', mottle=0x1c1406)
    m.mat('moss', 0x060a02, 0x1c2a0a, 0x445420, 'fur', flow=(0, -1, 0))
    m.mat('weed', 0x040602, 0x141c08, 0x34441a, 'leather')
    m.mat('wet', 0x040402, 0x141408, 0x383418, 'wax')
    b = Biped(m, hunch=0.34, broad=1.5, chest=1.4, waist=1.15, belly=0.7, arm=1.55, reach=1.5, hand=1.75, leg=1.35, head=1.1, neck=1.3, skin='skin', torso='skin', upper='skin', fore='wet', legs='wet', boot='wet')
    y, z = b.hy, b.hz
    m.blob('chest', 'moss', (0, 1.46, b.fwd(1.46) - 0.12), (0.4, 0.24, 0.24), k=0.09)
    m.blob('head', 'moss', (0, y + 0.06, z - 0.05), (0.14, 0.09, 0.14), k=0.04)
    m.blob('head', 'wet', (0, y - 0.01, z + 0.04), (0.11, 0.1, 0.1), k=0.03)
    m.cut((0, y - 0.075, z + 0.13), 0.052, mat='mouth')
    eyes(m, 'head', 'eye', (0, y + 0.012, z + 0.135), 0.05, 0.022, slant=0.4)
    m.limb('jaw', 'wet', [((0, y - 0.11, z), 0.07), ((0, y - 0.14, z + 0.11), 0.042)], k=0.02)
    fangs(m, 'head', 'jaw', y - 0.055, z + 0.135, 0.045, 0.055)
    for i in range(46):   # hanging weed over shoulders, back and arms
        a = i * 2.39996
        p = v(math.cos(a) * (0.16 + (i % 5) * 0.075), 1.56 - (i % 4) * 0.06, b.fwd(1.45) - 0.08 + math.sin(a) * 0.2)
        if p[2] > b.fwd(1.45) + 0.06 and abs(p[0]) < 0.2:
            continue
        weed(m, 'chest', 'weed' if i % 3 else 'moss', p, 0.22 + (i % 6) * 0.05, w=0.034)
    for side, s in (('L', -1), ('R', 1)):
        sh, wr = b.shoulder[side], b.wrist[side]
        for i in range(6):
            weed(m, f'armU{side}', 'moss', sh + v(s * (0.02 + i * 0.012), -i * 0.045, -0.05 + (i % 3) * 0.04), 0.22, w=0.034)
        for i in range(4):
            weed(m, f'armL{side}', 'weed', wr + v(s * 0.02, 0.1 + i * 0.045, -0.04), 0.18, w=0.028)
        for i in range(3):   # long claws
            a = wr + v((i - 1) * 0.055, -0.17, 0.08)
            m.add(tube([a, a + v(0, -0.12, 0.05), a + v(0, -0.22, 0.03)], [0.022, 0.014, 0.001], 5, 4), f'hand{side}', 'bone')
    for i in range(7):   # black spines up the back
        p = v(((i % 3) - 1) * 0.14, 1.62 - (i // 3) * 0.14, b.fwd(1.5) - 0.24)
        m.add(tube([p, p + v(p[0] * 0.4, 0.2, -0.12), p + v(p[0] * 0.6, 0.38 - (i % 2) * 0.08, -0.14)], [0.04, 0.02, 0.001], 5, 4), 'chest', 'black')
    m.disp(lambda p: (noise(p, 16) - 0.5) * 0.05 + (noise(p, 40) - 0.5) * 0.014)
    moves.biped(m, 'claw', stoop=0.1, speed=0.75, stride=0.34, heavy=1.15)
    return m
