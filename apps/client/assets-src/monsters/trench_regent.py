"""The Regent Below: a drowned king, crowned and barnacled, in sea-dark robes with a trident."""
import math

import moves
import people
from bodies import Biped, loop
from kit import Model, noise, tube, v


def model():
    m = Model('trench_regent', voxel=0.013, tris=5200, seed=68)
    m.height = 4.05
    m.mat('skin', 0x102420, 0x4c706c, 0x8cb0a8, 'wax', mottle=0x16302c)
    m.mat('gown', 0x020a0e, 0x0a2a32, 0x245a62, 'cloth')
    m.mat('cape', 0x020608, 0x081c26, 0x1a4450, 'cloth')
    m.mat('mail', 0x041010, 0x1c403c, 0x4c7c70, 'leather', mottle=0x0c2014)
    m.mat('beard', 0x0c201c, 0x34584e, 0x74988a, 'fur', flow=(0, -1, 0))
    m.mat('weed', 0x031008, 0x123828, 0x2c7050, 'leather')
    m.mat('gold', 0x1c1804, 0x6c5c1c, 0xc0aa54, 'horn', mottle=0x1c3820)
    m.mat('shell', 0x2c3028, 0x7c8470, 0xc0c4a8, 'horn')
    m.mat('eye', 0x007a5a, 0x4affd0, 0xd8fff4, 'skin', glow=1.0)
    b = Biped(m, hunch=0.07, broad=1.18, chest=1.12, waist=0.95, arm=0.96, hand=1.15, head=1.08, torso='mail', upper='gown', fore='skin', legs='gown', boot='cape')
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=1.05, gap=0.044, brow=1.35, jaw=1.1, eye='eye')
    b.beard('beard', length=0.42, n=13)
    b.hair('beard', length=0.34, n=14)
    loop(m, 'head', 'gold', (0, y + 0.095, z - 0.012), 0.118, 0.125, 0.02)
    for i in range(9):
        a = i / 9 * 2 * math.pi
        p = v(math.sin(a) * 0.118, y + 0.1, z - 0.012 + math.cos(a) * 0.125)
        if i != 3:
            m.add(tube([p, p + v(math.sin(a) * 0.03, 0.1 if i % 2 else 0.18, math.cos(a) * 0.03)], [0.026, 0.002], 6, 2, flat=0.5), 'head', 'gold' if i % 2 == 0 else 'shell')
    b.pauldrons('shell', k=1.15, spikes=3, spike='gold')
    for i in range(26):   # barnacles
        a = i * 2.39996
        s = -1 if i % 2 else 1
        p = b.shoulder['L' if s < 0 else 'R'] + v(s * (0.02 + (i % 4) * 0.025), 0.11 - (i % 5) * 0.02, math.sin(a) * 0.09)
        m.add(tube([p, p + v(0, 0.035, 0)], [0.026, 0.012], 6, 1), f'armU{"L" if s < 0 else "R"}', 'shell')
    b.cloak('cape', length=0.1, w=0.38, ragged=0.16)
    people.robe(m, b, 'gown', hem=0.12, flare=1.75, ragged=0.11)
    people.strands(m, 'weed', 'hips', 0.74, 0.25, 16, 0.6)
    people.chain(m, b)
    b.belt('gold', r=0.026)
    # the trident
    g = b.grip('R')
    bot, top = g + v(0.02, -g[1] + 0.1, 0.0), g + v(0.02, 1.0, 0.06)
    m.add(tube([bot, g, top], [0.024, 0.028, 0.024], 7, 3), 'handR', 'mail')
    m.add(tube([top + v(-0.16, 0.04, 0), top, top + v(0.16, 0.04, 0)], [0.022, 0.032, 0.022], 6, 3), 'handR', 'gold')
    for dx in (-0.16, 0.0, 0.16):
        a = top + v(dx, 0.04 if dx else 0, 0)
        tip = a + v(dx * 0.08, 0.4 if dx == 0 else 0.3, 0)
        m.add(tube([a, a + (tip - a) * 0.6, tip], [0.026, 0.02, 0.002], 6, 3), 'handR', 'shell')
        m.add(tube([a + (tip - a) * 0.72, a + (tip - a) * 0.5 + v(0.05 if dx >= 0 else -0.05, 0, 0)], [0.014, 0.001], 4, 2), 'handR', 'shell')
    m.disp(lambda p: (noise(p, 26) - 0.5) * 0.014)
    moves.biped(m, 'blade', stoop=0.04, speed=0.7, stride=0.3, heavy=1.15)
    return m
