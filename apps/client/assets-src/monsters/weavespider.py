"""Weavespider: a hunched, bristling spider the size of a cart, banded in dried-blood red, eight red eyes."""
import math

import crawls
from bodies import SIDES, common, eyes
from kit import Model, noise, tube, v

REACH = ((0.42, 0.95, 0.55), (0.82, 0.55, 0.14), (0.86, 0.05, -0.26), (0.62, -0.45, -0.72))   # spread x, along z, knee dir


def build(m, mats=('skin', 'dark', 'band', 'bristle'), legs=1.0, knee=0.92):
    skin, dark, band, bristle = mats
    m.bone('root', (0, 0, 0))
    m.bone('chest', (0, 0.55, 0.05), 'root')
    m.bone('head', (0, 0.55, 0.3), 'chest')
    m.bone('jaw', (0, 0.49, 0.42), 'head')
    m.bone('tail1', (0, 0.62, -0.18), 'chest')
    m.blob('chest', dark, (0, 0.56, 0.08), (0.24, 0.16, 0.27), k=0.05)
    m.blob('head', skin, (0, 0.56, 0.33), (0.15, 0.125, 0.12), k=0.04)
    m.blob('tail1', skin, (0, 0.75, -0.57), (0.36, 0.31, 0.44), k=0.02, tilt=-0.2)
    m.limb('tail1', dark, [((0, 0.6, -0.14), 0.07), ((0, 0.68, -0.28), 0.13)], k=0.04)
    for z, w in ((-0.78, 0.1), (-0.62, 0.16), (-0.45, 0.1)):   # the chevrons on its back
        y = 0.75 + 0.31 * math.sqrt(max(0, 1 - ((z + 0.57) / 0.44) ** 2)) + 0.005 + (-0.2) * (z + 0.57) * 0.2
        m.add(tube([(-w, y - 0.05, z + 0.02), (0, y + 0.012, z - 0.08), (w, y - 0.05, z + 0.02)], [0.012, 0.034, 0.012], 5, 5, flat=0.35), 'tail1', band)
    for i in range(60):   # bristles
        a, b = i * 2.39996, -0.2 + (i % 11) / 11 * 1.25
        d = v(math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b))
        p = v(0, 0.75, -0.57) + d * v(0.34, 0.3, 0.42)
        m.add(tube([p, p + d * 0.09 + v(0, 0.02, -0.06)], [0.01, 0.001], 3, 2), 'tail1', bristle)
    for x, y, z, r in ((0.04, 0.625, 0.43, 0.03), (0.1, 0.61, 0.39, 0.02), (0.052, 0.672, 0.385, 0.018), (0.122, 0.655, 0.345, 0.014)):
        eyes(m, 'head', 'eye', (0, y, z), x, r)
    for s in (-1, 1):
        m.add(tube([(s * 0.06, 0.52, 0.41), (s * 0.085, 0.45, 0.5), (s * 0.075, 0.36, 0.5)], [0.052, 0.042, 0.024], 8, 5), 'jaw', dark)
        m.add(tube([(s * 0.075, 0.365, 0.5), (s * 0.065, 0.27, 0.49), (s * 0.02, 0.22, 0.47)], [0.022, 0.014, 0.001], 7, 5), 'jaw', 'claw')
        m.add(tube([(s * 0.12, 0.52, 0.38), (s * 0.19, 0.48, 0.52), (s * 0.17, 0.33, 0.6), (s * 0.13, 0.22, 0.6)], [0.035, 0.03, 0.022, 0.004], 6, 5), 'head', skin)
    for s, side in SIDES:
        for i, (x, z, sz) in enumerate(REACH):
            root = v(s * 0.17, 0.55, 0.24 - i * 0.12)
            up = root + v(s * x * 0.55, knee - 0.55 + (0.08 if i in (0, 3) else 0), sz * 0.45) * legs
            low = v(s * (0.17 + x * 0.93 * legs), 0.3, root[2] + sz * 0.82 * legs)
            end = v(s * (0.17 + x * 1.05 * legs), 0.0, root[2] + sz * legs)
            leg, foot = f'leg{i}{side}', f'foot{i}{side}'
            m.bone(leg, root, 'chest'), m.bone(foot, up, leg)
            m.add(tube([root, (root + up) / 2 + v(0, 0.06, 0), up], [0.065, 0.048, 0.042], 8, 4), leg, dark)
            m.add(tube([up, low, end], [0.043, 0.027, 0.004], 8, 6), foot, dark)
            m.add(tube([up + v(0, -0.03, 0), up, up + v(0, 0.035, 0)], [0.042, 0.058, 0.035], 8, 2), leg, band)
            m.add(tube([low + v(0, 0.05, 0), low + v(0, -0.01, 0)], [0.031, 0.036], 8, 2), foot, band)
            for k in range(3):
                p = root + (up - root) * (0.35 + 0.22 * k)
                m.add(tube([p, p + v(s * 0.02, 0.11, -0.03)], [0.012, 0.001], 3, 2), leg, bristle)


def mats(m):
    common(m)
    m.mat('skin', 0x0a0610, 0x221832, 0x4c3c64, 'leather', mottle=0x1a0a18)
    m.mat('dark', 0x040306, 0x140e1c, 0x3a2e4a, 'horn')
    m.mat('band', 0x1c0408, 0x581a24, 0x9a4048, 'leather')
    m.mat('bristle', 0x1c1820, 0x565060, 0x9a92a4, 'fur', flow=(0, 0, -1))
    m.mat('eye', 0x8a0c04, 0xff3020, 0xffb090, 'skin', glow=1.0)


def model():
    m = Model('weavespider', voxel=0.016, tris=3200, seed=47)
    m.height = 1.2
    mats(m)
    build(m)
    m.disp(lambda p: (noise(p, 22) - 0.5) * 0.018)
    crawls.spider(m)
    return m
