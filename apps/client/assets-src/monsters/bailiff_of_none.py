"""The Bailiff of None: too tall, in a black greatcoat and tricorn, a staff of office and a handbell."""
import math

import moves
from bodies import Biped, eyes, loop
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('bailiff_of_none', voxel=0.012, tris=5600, tex=768, seed=80)
    m.height = 3.75
    m.mat('mask', 0x3a3428, 0x8e8670, 0xc8c0a6, 'wax')
    m.mat('coat', 0x040305, 0x141018, 0x3a3242, 'cloth')
    m.mat('facing', 0x140404, 0x42120e, 0x7c2c22, 'cloth')
    m.mat('black', 0x030304, 0x0e0d10, 0x2a2832, 'leather')
    m.mat('brass', 0x1c1404, 0x6a541c, 0xbc9c48, 'horn')
    m.mat('page', 0x3c3624, 0x968c68, 0xd0c69e, 'wax')
    m.mat('eye', 0x8a6a20, 0xf0d8a0, 0xfff8dc, 'skin', glow=0.9)
    b = Biped(m, hunch=0.06, broad=1.12, chest=1.0, waist=0.7, arm=0.82, reach=1.18, hand=1.15, leg=0.78, head=1.0, skin='mask', torso='coat', upper='coat', fore='coat', legs='black', boot='black', claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    m.blob('head', 'mask', (0, y - 0.005, z + 0.005), (0.095, 0.15, 0.1), k=0.02)
    m.cut((0, y + 0.018, z + 0.115), 0.0, k=0.001)
    m.add(tube([(-0.082, y + 0.022, z + 0.082), (0, y + 0.022, z + 0.108), (0.082, y + 0.022, z + 0.082)], [0.011, 0.012, 0.011], 6, 5), 'head', 'black')
    eyes(m, 'head', 'eye', (0, y + 0.024, z + 0.108), 0.038, 0.013)
    m.add(tube([(-0.035, y - 0.07, z + 0.092), (0, y - 0.074, z + 0.102), (0.035, y - 0.07, z + 0.092)], [0.003, 0.006, 0.003], 4, 3), 'head', 'black')
    # the tricorn
    crown = y + 0.11
    m.add(tube([(0, crown - 0.02, z - 0.02), (0, crown + 0.04, z - 0.02), (0, crown + 0.12, z - 0.03), (0, crown + 0.14, z - 0.03)], [0.115, 0.11, 0.08, 0.02], 12, 2), 'head', 'black')
    tri = [v(math.sin(a) * 0.25, crown, z - 0.02 + math.cos(a) * 0.25) for a in (0, 2.094, 4.189)]
    for i in range(3):
        a, c = tri[i], tri[(i + 1) % 3]
        mid = (a + c) / 2 * 0.62 + v(0, crown, z - 0.02) * 0.38 + v(0, 0.085, 0)
        mid[1] = crown + 0.085
        m.add(sheet([[v(0, crown, z - 0.02)] * 3, [a, mid, c]]), 'head', 'black')
        m.add(tube([a, mid, c], [0.012, 0.014, 0.012], 5, 7), 'head', 'brass')
    b.skirt('coat', hem=0.3, ragged=0.13, flare=2.0, top=1.0, n=25)
    b.cloak('coat', length=0.24, w=0.3, ragged=0.2)
    b.pauldrons('black', k=1.0)
    for s in (-1, 1):
        m.add(tube([(s * 0.04, 1.5, f(1.5) + 0.12), (s * 0.11, 1.33, f(1.33) + 0.175), (s * 0.04, 1.05, f(1.05) + 0.145)], [0.016, 0.046, 0.012], 5, 5, flat=0.3), 'chest', 'facing')
        for i in range(4):
            yy = 1.12 + i * 0.1
            m.add(tube([(s * 0.135, yy, f(yy) + 0.15), (s * 0.14, yy, f(yy) + 0.175)], [0.022, 0.014], 8, 1), 'chest', 'brass')
        loop(m, f'armL{"L" if s < 0 else "R"}', 'facing', b.wrist['L' if s < 0 else 'R'] + v(0, 0.07, -0.022), 0.052, 0.052, 0.026)
    b.belt('black', y=1.0, rx=0.15, rz=0.13, r=0.036, buckle='brass')
    for i, x in enumerate((-0.165, -0.055, 0.055, 0.165)):   # writs pinned to him: separate square slips, hung straight
        yy, zz = 0.95 - (0.05 if i in (1, 2) else 0), 0.235
        m.add(sheet([[(x - 0.033, yy, zz), (x + 0.033, yy, zz)], [(x - 0.033, yy - 0.12, zz + 0.012), (x + 0.033, yy - 0.12, zz + 0.012)]]), 'hips', 'page')
        m.add(tube([(x, yy - 0.012, zz), (x, yy - 0.012, zz + 0.016)], [0.014, 0.01], 7, 1), 'hips', 'facing')
    # the staff of office
    g = b.grip('R')
    bot, top = g + v(0.02, -g[1] + 0.12, 0.02), g + v(0.02, 0.95, 0.06)
    m.add(tube([bot, g, top], [0.024, 0.028, 0.026], 7, 3), 'handR', 'strap')
    head = top + v(0, 0.1, 0)
    m.add(tube([top, head + v(0, -0.06, 0), head, head + v(0, 0.08, 0), head + v(0, 0.11, 0)], [0.04, 0.055, 0.085, 0.05, 0.02], 10, 3), 'handR', 'brass')
    m.add(tube([head + v(0, 0.11, 0), head + v(0, 0.3, 0)], [0.028, 0.002], 6, 2), 'handR', 'iron')
    # the handbell
    g = b.grip('L')
    m.add(tube([g + v(0, 0.02, 0), g + v(0, -0.11, 0)], [0.022, 0.018], 6, 1), 'handL', 'strap')
    m.add(tube([g + v(0, -0.1, 0), g + v(0, -0.15, 0), g + v(0, -0.23, 0), g + v(0, -0.29, 0), g + v(0, -0.3, 0)], [0.03, 0.075, 0.095, 0.135, 0.1], 14, 2), 'handL', 'brass')
    m.disp(lambda p: (noise(p, 28) - 0.5) * 0.008)
    moves.biped(m, 'blade', stoop=0.05, speed=0.7, stride=0.28, heavy=1.2)
    return m
