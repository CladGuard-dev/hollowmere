"""Caelor, Storm-Caller: an eagle-headed lord on taloned legs, great pale wings folded out, a trident of storm."""
import math

import moves
from bodies import Biped, eyes, lock
from kit import Model, sheet, tube, unit, v


def model():
    m = Model('caelor', voxel=0.012, tris=7800, tex=1024, seed=55)
    m.height = 3.9
    m.mat('plate', 0x05070c, 0x2c3644, 0x8c98a8, 'metal')
    m.mat('blue', 0x040a18, 0x142a50, 0x325890, 'cloth')
    m.mat('gold', 0x1e1002, 0x7c5812, 0xd8ac40, 'metal')
    m.mat('feather', 0x1a1e28, 0x727a88, 0xd6dce4, 'horn')
    m.mat('down', 0x262a32, 0x848c98, 0xdce2ea, 'fur', flow=(0, -1, -0.3))
    m.mat('skin', 0x2a1c08, 0x7a5a24, 0xc09c54, 'leather')
    m.mat('spark', 0x1870a0, 0x8adcff, 0xf0fcff, 'skin', glow=1.0)
    b = Biped(m, hunch=0.04, broad=1.15, chest=1.15, waist=0.85, arm=1.05, leg=1.0, torso='plate', upper='plate', fore='skin', legs='skin', boot='skin', claws=True)
    y, z = b.hy, b.hz
    m.blob('head', 'down', (0, y + 0.02, z), (0.125, 0.13, 0.14), k=0.04)
    m.limb('neck', 'down', [((0, 1.44, 0.02), 0.13), ((0, y - 0.02, z - 0.02), 0.11)], k=0.05)
    m.add(tube([v(0, y + 0.03, z + 0.1), v(0, y + 0.015, z + 0.22), v(0, y - 0.05, z + 0.27), v(0, y - 0.11, z + 0.25)], [0.07, 0.052, 0.028, 0.002], 8, 4, flat=0.8), 'head', 'gold')
    m.add(tube([v(0, y - 0.05, z + 0.1), v(0, y - 0.07, z + 0.19), v(0, y - 0.085, z + 0.22)], [0.04, 0.024, 0.002], 6, 3, flat=0.6), 'jaw', 'gold')
    for s in (-1, 1):
        eyes(m, 'head', 'spark', (s * 0.02, y + 0.045, z + 0.125), 0.055, 0.016, slant=0.5)
        for i in range(4):
            a = v(s * 0.07, y + 0.1 - i * 0.03, z - 0.04)
            m.add(tube([a, a + v(s * 0.04, 0.07, -0.13), a + v(s * 0.06, 0.1 - i * 0.02, -0.3 + i * 0.02)], [0.032, 0.024, 0.001], 4, 3, flat=0.3), 'head', 'feather')
    for i in range(18):
        a = i / 18 * 2 * math.pi
        lock(m, 'chest', 'down', (math.sin(a) * 0.16, 1.5, math.cos(a) * 0.13), (math.sin(a) * 0.5, -1, math.cos(a) * 0.5), 0.17, 0.034, droop=0)
    for s, side in ((-1, 'L'), (1, 'R')):
        bone = f'wing{side}'
        root = v(s * 0.16, 1.4, -0.16)
        m.bone(bone, root, 'chest')
        arm = [root, root + v(s * 0.36, 0.42, -0.12), root + v(s * 0.82, 0.56, -0.18), root + v(s * 1.02, 0.4, -0.18)]
        m.add(tube(arm, [0.065, 0.048, 0.03, 0.012], 7, 4), bone, 'down')
        for i in range(17):
            t = i / 16
            j = min(2, int(t * 3))
            a = arm[j] + (arm[j + 1] - arm[j]) * (t * 3 - j)
            l = 0.55 + 0.5 * math.sin(t * 2.7) + 0.05 * (i % 2)
            tip = a + v(s * l * t * 0.45, -l, -0.04 - 0.01 * (i % 2))
            m.add(tube([a, (a + tip) / 2 + v(s * 0.02, 0, 0.015), tip], [0.035, 0.07, 0.003], 5, 3, flat=0.16), bone, 'feather' if i % 3 else 'down')
            m.add(tube([a + v(0, 0, 0.03), a + (tip - a) * 0.42 + v(0, 0, 0.04)], [0.06, 0.012], 5, 2, flat=0.2), bone, 'down')
    b.pauldrons('gold', k=1.35, spikes=3, spike='gold')
    b.harness('plate', 'gold')
    b.skirt('blue', hem=0.42, ragged=0.08, flare=1.35)
    b.tabard('blue', hem=0.46, w=0.1)
    b.belt('gold', r=0.03, buckle='gold')
    m.add(tube([v(0, 1.31, 0.19), v(0, 1.31, 0.215), v(0, 1.31, 0.225)], [0.05, 0.035, 0.004], 10, 1), 'chest', 'spark')
    g = b.grip('R')
    m.add(tube([g + v(0, -0.6, -0.02), g, g + v(0, 0.8, 0.06)], [0.022, 0.028, 0.026], 7, 4), 'handR', 'plate')
    t = g + v(0, 0.8, 0.06)
    m.add(tube([t + v(-0.14, 0, 0), t, t + v(0.14, 0, 0)], [0.022, 0.035, 0.022], 6, 2), 'handR', 'gold')
    for dx in (-0.14, 0, 0.14):
        h = 0.34 if dx == 0 else 0.25
        m.add(tube([t + v(dx, 0, 0), t + v(dx * 1.15, h * 0.6, 0), t + v(dx, h, 0)], [0.022, 0.026, 0.001], 6, 3, flat=0.5), 'handR', 'plate')
    zig = [t + v(-0.14, 0.2, 0), t + v(-0.05, 0.27, 0.02), t + v(-0.02, 0.18, 0), t + v(0.07, 0.29, 0.02), t + v(0.14, 0.2, 0)]
    m.add(tube(zig, [0.004, 0.012, 0.01, 0.012, 0.004], 4, 1), 'handR', 'spark')
    moves.biped(m, 'blade', speed=0.95, heavy=1.1)
    return m
