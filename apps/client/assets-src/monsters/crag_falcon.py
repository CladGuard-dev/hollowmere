"""Crag falcon: a slate-backed bird of prey big enough to lift a lamb."""
import math

import wings
from bodies import SIDES, eyes
from kit import Model, noise, tube, v


def model():
    Y = 1.0
    m = Model('crag_falcon', voxel=0.012, tris=3000, seed=44)
    m.height = 1.45
    m.mat('back', 0x07080a, 0x23262e, 0x565c68, 'fur', flow=(0, -0.3, -1))
    m.mat('breast', 0x2a1e10, 0x786040, 0xc0a878, 'fur', flow=(0, -1, -0.3), mottle=0x1c140a)
    m.mat('flight', 0x0a0a0e, 0x2e303a, 0x6a6e7c, 'horn')
    m.mat('dark', 0x040406, 0x141418, 0x36363e, 'horn')
    m.mat('beak', 0x241c08, 0x7a641c, 0xd8c060, 'horn')
    m.mat('eye', 0x7a4800, 0xffb010, 0xffe890, 'skin', glow=0.9)
    m.bone('root', (0, Y, 0))
    m.bone('chest', (0, Y, 0), 'root')
    m.bone('head', (0, Y + 0.14, 0.2), 'chest')
    m.bone('jaw', (0, Y + 0.12, 0.3), 'head')
    m.bone('tail1', (0, Y - 0.04, -0.26), 'chest')
    for s, side in SIDES:
        m.bone('leg' + side, (s * 0.09, Y - 0.1, -0.02), 'chest')
    m.blob('chest', 'back', (0, Y + 0.02, -0.04), (0.15, 0.15, 0.3), k=0.05, tilt=-0.25)
    m.blob('chest', 'breast', (0, Y - 0.02, 0.08), (0.13, 0.15, 0.17), k=0.04)
    m.limb('head', 'back', [((0, Y + 0.08, 0.14), 0.11), ((0, Y + 0.17, 0.24), 0.085)], k=0.04)
    m.blob('head', 'back', (0, Y + 0.19, 0.27), (0.092, 0.085, 0.105), k=0.03)
    m.blob('head', 'breast', (0, Y + 0.13, 0.29), (0.06, 0.05, 0.07), k=0.02)
    m.add(tube([(0, Y + 0.19, 0.35), (0, Y + 0.185, 0.44), (0, Y + 0.14, 0.475), (0, Y + 0.095, 0.46)], [0.045, 0.034, 0.018, 0.002], 8, 4), 'head', 'beak')
    m.add(tube([(0, Y + 0.13, 0.34), (0, Y + 0.12, 0.42), (0, Y + 0.13, 0.445)], [0.026, 0.016, 0.003], 7, 3), 'jaw', 'beak')
    eyes(m, 'head', 'eye', (0, Y + 0.21, 0.335), 0.062, 0.02, slant=0.4)
    for s, side in SIDES:
        m.add(tube([(s * 0.03, Y + 0.255, 0.35), (s * 0.085, Y + 0.245, 0.3), (s * 0.11, Y + 0.26, 0.2)], [0.014, 0.018, 0.002], 5, 3, flat=0.5), 'head', 'dark')
        m.add(tube([(s * 0.07, Y + 0.19, 0.33), (s * 0.075, Y + 0.11, 0.32)], [0.018, 0.004], 5, 2, flat=0.3), 'head', 'dark')
        hip = v(s * 0.09, Y - 0.1, -0.02)
        knee, foot = hip + v(s * 0.02, -0.14, 0.05), hip + v(s * 0.03, -0.28, 0.0)
        m.add(tube([hip, knee, foot], [0.06, 0.038, 0.024], 7, 4), 'leg' + side, 'breast')
        for dx, dz in ((-0.06, 0.09), (0, 0.11), (0.06, 0.09), (0, -0.08)):
            m.add(tube([foot, foot + v(dx * 0.7, -0.035, dz * 0.7), foot + v(dx, -0.09, dz), foot + v(dx, -0.13, dz * 0.8)], [0.02, 0.017, 0.01, 0.001], 5, 3), 'leg' + side, 'dark')
    for i in range(9):   # tail fan
        a = (i - 4) / 4
        p = v(a * 0.05, Y - 0.05, -0.27)
        end = p + v(a * 0.2, -0.1, -0.42 + 0.06 * a * a)
        m.add(tube([p, (p + end) / 2, end], [0.03, 0.04, 0.012], 5, 4, flat=0.22), 'tail1', 'dark' if i % 2 else 'flight')
    for i in range(20):   # barred breast
        a, y = -1.0 + (i % 5) * 0.5, Y + 0.04 - (i // 5) * 0.045
        p = v(math.sin(a) * 0.125, y, 0.09 + math.cos(a) * 0.14)
        m.add(tube([p, p + v(math.sin(a) * 0.02, -0.06, 0)], [0.022, 0.002], 4, 2, flat=0.35), 'chest', 'breast', lie=True)
    wings.feathers(m, (0.11, Y + 0.09, 0.05), (0.55, Y + 0.2, 0.07), (0.98, Y + 0.24, -0.02), ('back', 'flight', 'dark'), chord=0.32)
    m.disp(lambda p: (noise(p, 40) - 0.5) * 0.01)
    wings.flyer(m, Y, beat=3, big=0.55, speed=1.2)
    return m
