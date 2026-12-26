"""The Chancellor: gaunt and very tall in a chain of office, a ledger in one hand, quill-knives for fingers."""
import math

import moves
import people
from bodies import Biped, loop
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('high_chancellor', voxel=0.012, tris=4600, seed=65)
    m.height = 3.55
    m.mat('skin', 0x2c2818, 0x827a58, 0xbcb490, 'wax', mottle=0x3c2c20)
    m.mat('gown', 0x0c0308, 0x2e1220, 0x602c40, 'cloth')
    m.mat('trim', 0x140a04, 0x4c3c18, 0x8a743c, 'cloth')
    m.mat('black', 0x030204, 0x0e0a12, 0x282230, 'cloth')
    m.mat('gold', 0x2a1c04, 0x8a681c, 0xe0c060, 'horn')
    m.mat('page', 0x3a3424, 0x8c8260, 0xc8bc94, 'wax')
    m.mat('cover', 0x100604, 0x38180e, 0x6c3420, 'leather')
    m.mat('hair', 0x26241e, 0x686458, 0xaaa496, 'fur', flow=(0, -1, 0))
    m.mat('eye', 0x7a5a00, 0xe8b820, 0xfff0a0, 'skin', glow=0.9)
    b = Biped(m, hunch=0.22, broad=0.8, chest=0.8, waist=0.6, arm=0.6, reach=1.32, hand=1.25, leg=0.7, head=0.96, neck=1.0, torso='gown', upper='gown', fore='gown', legs='black', boot='black', claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=0.92, gap=0.036, brow=1.3, jaw=0.9, eye='eye')
    for i in range(12):
        a = 1.5 + i / 11 * 3.3
        top = v(math.sin(a) * 0.095, y + 0.04, z - 0.01 + math.cos(a) * 0.1)
        m.add(tube([top, top + v(math.sin(a) * 0.05, -0.12, math.cos(a) * 0.04), top + v(math.sin(a) * 0.06, -0.3, math.cos(a) * 0.03)], [0.016, 0.012, 0.001], 3, 3, flat=0.3), 'head', 'hair')
    m.add(tube([(0, y + 0.09, z - 0.02), (0, y + 0.16, z - 0.03), (0, y + 0.33, z - 0.06)], [0.105, 0.085, 0.092], 12, 3), 'head', 'black')
    loop(m, 'head', 'black', (0, y + 0.09, z - 0.02), 0.14, 0.15, 0.016)
    loop(m, 'head', 'gold', (0, y + 0.125, z - 0.024), 0.09, 0.095, 0.011)
    b.cloak('gown', length=0.14, w=0.3, ragged=0.06)
    m.add(sheet([[(-0.15, 1.5, f(1.5) - 0.08), (0, 1.52, f(1.52) - 0.1), (0.15, 1.5, f(1.5) - 0.08)], [(-0.2, 1.72, f(1.6) - 0.13), (0, 1.66, f(1.6) - 0.16), (0.2, 1.72, f(1.6) - 0.13)]]), 'chest', 'trim')
    people.robe(m, b, 'gown', hem=0.07, flare=1.55, ragged=0.04)
    b.tabard('trim', hem=0.24, w=0.075, ragged=False)
    people.chain(m, b)
    g = b.grip('L')   # the ledger
    for dx, mat, sz in ((-0.05, 'cover', 1.0), (0.0, 'page', 0.9), (0.05, 'cover', 1.0)):
        c = g + v(dx, 0.03, 0.04)
        m.add(tube([c + v(0, -0.16 * sz, -0.02), c + v(0, 0.16 * sz, 0.02)], [0.12 * sz, 0.12 * sz], 4, 1, flat=0.22 if mat == 'cover' else 0.34), 'handL', mat)
    g = b.grip('R')
    for i in range(4):
        d = (i - 1.5) * 0.026
        m.add(tube([g + v(d, -0.04, 0.0), g + v(d * 1.8, -0.2, 0.07), g + v(d * 2.4, -0.42, 0.14)], [0.014, 0.01, 0.001], 5, 4), 'handR', 'bone')
    m.add(tube([g, g + v(0, 0.06, 0.3), g + v(0, 0.14, 0.52)], [0.012, 0.03, 0.001], 5, 4, flat=0.25), 'handR', 'black')
    m.disp(lambda p: (noise(p, 28) - 0.5) * 0.012)
    moves.biped(m, 'claw', stoop=0.14, speed=0.7, stride=0.26)
    return m
