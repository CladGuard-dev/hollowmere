"""Sporeling: a waist-high toadstool that walks, its wine-dark cap split and weeping, a sour face under the brim."""
import math

import moves
from bodies import SIDES, common, eyes
from kit import Model, noise, tube, unit, v


def model():
    m = Model('sporeling', voxel=0.01, tris=4200, seed=52)
    m.height = 1.02
    common(m)
    m.mat('stalk', 0x241c10, 0x70603c, 0xb4a478, 'wax', mottle=0x3c2c18)
    m.mat('cap', 0x0e0203, 0x380a10, 0x681c24, 'leather', mottle=0x24040a)
    m.mat('gill', 0x180c08, 0x4a2c20, 0x8a5c44, 'skin')
    m.mat('wart', 0x3a3018, 0x9a8c5c, 0xdcd0a0, 'wax')
    m.mat('spore', 0x5a7a10, 0xb8e040, 0xf0ffa0, 'skin', glow=0.8)
    m.mat('eye', 0x8a6a00, 0xffd030, 0xfff0a0, 'skin', glow=1.0)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.22, 0), 'root')
    m.bone('chest', (0, 0.34, 0), 'hips')
    m.bone('head', (0, 0.58, 0), 'chest')
    m.bone('jaw', (0, 0.4, 0.11), 'head')
    m.limb('hips', 'stalk', [((0, 0.21, 0), 0.155), ((0, 0.34, 0), 0.135)], k=0.05)
    m.limb('chest', 'stalk', [((0, 0.34, 0), 0.135), ((0, 0.52, 0), 0.115), ((0, 0.62, 0), 0.13)], k=0.05)
    m.blob('head', 'cap', (0, 0.73, -0.01), (0.34, 0.14, 0.34), k=0.02)
    m.blob('head', 'cap', (0, 0.8, -0.02), (0.22, 0.12, 0.22), k=0.05)
    m.cut((0, 0.55, 0), 0.0, k=0.001)
    for i in range(28):   # gills under the brim
        a = i / 28 * 2 * math.pi
        d = v(math.cos(a), 0, math.sin(a))
        m.add(tube([v(0, 0.64, 0) + d * 0.1, v(0, 0.66, -0.01) + d * 0.22, v(0, 0.685, -0.01) + d * 0.325], [0.012, 0.016, 0.004], 3, 3, flat=0.4), 'head', 'gill')
        m.add(tube([v(0, 0.69, -0.01) + d * 0.32, v(0, 0.64 - (i % 4) * 0.012, -0.01) + d * 0.352], [0.022, 0.002], 4, 2, flat=0.5), 'head', 'cap')
    for i in range(13):
        a, r = i * 2.4, 0.07 + (i % 5) * 0.052
        y = 0.73 + 0.14 * math.sqrt(max(0, 1 - (r / 0.34) ** 2)) + (0.045 if r < 0.15 else 0)
        m.blob('head', 'wart', (math.cos(a) * r, y, math.sin(a) * r - 0.02), (0.03 + (i % 3) * 0.008, 0.018, 0.03), k=0.008)
    m.cut((0, 0.415, 0.15), 0.052, mat='black')
    eyes(m, 'head', 'eye', (0, 0.505, 0.112), 0.05, 0.027, slant=0.55, socket='black')
    m.add(tube([(-0.11, 0.55, 0.095), (0, 0.525, 0.14), (0.11, 0.55, 0.095)], [0.016, 0.028, 0.016], 6, 4), 'head', 'stalk')
    m.limb('jaw', 'stalk', [((0, 0.375, 0.07), 0.05), ((0, 0.365, 0.125), 0.028)], k=0.015)
    for i in range(5):
        x = -0.044 + i * 0.022
        m.spike('head', 'bone', (x, 0.45, 0.128), (x, 0.405 + (i % 2) * 0.012, 0.135), 0.01)
        m.spike('jaw', 'bone', (x + 0.01, 0.385, 0.132), (x + 0.01, 0.42, 0.138), 0.009)
    for i in range(9):   # the torn skirt of the stalk
        a = i / 9 * 2 * math.pi
        d = v(math.cos(a), 0, math.sin(a))
        m.add(tube([v(0, 0.34, 0) + d * 0.125, v(0, 0.27, 0) + d * 0.175, v(0, 0.19 - (i % 3) * 0.025, 0) + d * 0.18], [0.035, 0.028, 0.002], 4, 3, flat=0.3), 'hips', 'wart')
    for s, side in SIDES:
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.11, 0.42, 0), v(s * 0.23, 0.33, 0.02), v(s * 0.27, 0.22, 0.09)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        m.limb(up, 'stalk', [(sh, 0.048), (el, 0.034)], k=0.02)
        m.limb(lo, 'stalk', [(el, 0.035), (wr, 0.042)], k=0.015)
        for i in (-1, 0, 1):
            a = wr + v(i * 0.028, -0.015, 0.02)
            m.add(tube([wr, a, a + v(i * 0.015, -0.055, 0.045)], [0.024, 0.016, 0.003], 5, 3), hd, 'stalk')
        th, shn, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        hip, knee, ank = v(s * 0.085, 0.2, 0), v(s * 0.11, 0.12, 0.03), v(s * 0.12, 0.05, 0)
        m.bone(th, hip, 'hips'), m.bone(shn, knee, th), m.bone(ft, ank, shn)
        m.limb(th, 'stalk', [(hip, 0.07), (knee, 0.058)], k=0.03)
        m.limb(shn, 'stalk', [(knee, 0.058), (ank, 0.056)], k=0.02)
        m.limb(ft, 'gill', [(ank, 0.06), (ank + v(s * 0.01, -0.012, 0.09), 0.042)], k=0.02)
    for i in range(10):   # drifting spores
        a = i * 2.4
        p = v(math.cos(a) * 0.3, 0.52 - (i % 4) * 0.07, math.sin(a) * 0.3)
        m.add(tube([p + v(0, -0.014, 0), p, p + v(0, 0.014, 0)], [0.001, 0.012, 0.001], 5, 1), 'head', 'spore')
    m.disp(lambda p: (noise(p, 34) - 0.5) * 0.012)
    moves.biped(m, 'claw', stoop=0.02, speed=1.3, stride=0.55)
    return m
