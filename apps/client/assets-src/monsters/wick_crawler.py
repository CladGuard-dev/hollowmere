"""Wick crawler: a many-legged, dark-shelled thing that wears lit candles on its back."""
import crawls
from bodies import SIDES, common, eyes
from candles import candle, mats
from kit import Model, noise, tube, v


def model():
    m = Model('wick_crawler', voxel=0.012, tris=4200, seed=74)
    m.height = 1.02
    common(m)
    mats(m)
    m.mat('shell', 0x0a0504, 0x2a1a14, 0x604434, 'horn', mottle=0x1c0804)
    m.mat('plate', 0x060302, 0x180e0a, 0x3c2a20, 'horn')
    m.mat('belly', 0x180c06, 0x4c3020, 0x8a6448, 'skin')
    m.mat('eye', 0x8a4a00, 0xffb030, 0xffe8a0, 'skin', glow=1.0)
    m.bone('root', (0, 0, 0))
    m.bone('chest', (0, 0.34, 0.02), 'root')
    m.bone('head', (0, 0.32, 0.32), 'chest')
    m.bone('jaw', (0, 0.27, 0.46), 'head')
    m.bone('tail1', (0, 0.34, -0.26), 'chest')
    for bone, z, r, ry in (('tail1', -0.46, 0.12, 0.1), ('tail1', -0.3, 0.22, 0.16), ('chest', -0.07, 0.27, 0.19), ('chest', 0.18, 0.22, 0.16)):
        m.blob(bone, 'shell', (0, 0.35, z), (r, ry, 0.16), k=0.02)
        m.blob(bone, 'belly', (0, 0.27, z), (r * 0.8, ry * 0.6, 0.13), k=0.02)
        m.add(tube([(-r * 0.9, 0.38, z), (0, 0.35 + ry * 1.06, z - 0.015), (r * 0.9, 0.38, z)], [0.012, 0.045, 0.012], 7, 6, flat=0.3), bone, 'plate')
    m.blob('head', 'shell', (0, 0.34, 0.4), (0.15, 0.12, 0.13), k=0.02)
    m.blob('head', 'mouth', (0, 0.29, 0.5), (0.07, 0.035, 0.05), k=0.008)
    for s in (-1, 1):
        m.add(tube([(s * 0.07, 0.29, 0.5), (s * 0.16, 0.23, 0.64), (s * 0.11, 0.19, 0.74), (s * 0.025, 0.18, 0.76)], [0.034, 0.024, 0.013, 0.001], 7, 5), 'jaw', 'bone')
        for x, y, z, r in ((0.06, 0.395, 0.51, 0.026), (0.115, 0.375, 0.475, 0.017)):
            eyes(m, 'head', 'eye', (0, y, z), x, r)
        m.add(tube([(s * 0.05, 0.43, 0.45), (s * 0.18, 0.58, 0.55), (s * 0.3, 0.55, 0.66)], [0.012, 0.007, 0.001], 4, 4), 'head', 'plate')
    for x, z, h in ((0.02, -0.34, 0.24), (-0.13, -0.1, 0.17), (0.13, -0.02, 0.3), (-0.04, 0.15, 0.13), (0.14, -0.29, 0.11)):
        bone = 'tail1' if z < -0.2 else 'chest'
        candle(m, bone, (x, 0.48, z), h, 0.035)
    for s, side in SIDES:
        for i in range(3):
            z = 0.2 - i * 0.24
            leg, foot = f'leg{i}{side}', f'foot{i}{side}'
            a, knee = v(s * 0.18, 0.32, z), v(s * 0.46, 0.48, z + (1 - i) * 0.09)
            end = v(s * 0.6, 0.0, z + (1 - i) * 0.19)
            m.bone(leg, a, 'chest'), m.bone(foot, knee, leg)
            m.add(tube([a, (a + knee) / 2 + v(0, 0.05, 0), knee], [0.052, 0.04, 0.034], 8, 4), leg, 'shell')
            m.add(tube([knee + v(0, -0.02, 0), knee, knee + v(0, 0.03, 0)], [0.03, 0.047, 0.02], 8, 2), leg, 'plate')
            m.add(tube([knee, v(s * 0.57, 0.25, (knee[2] + end[2]) / 2), end], [0.035, 0.024, 0.003], 8, 5), foot, 'shell')
    m.disp(lambda p: (noise(p, 28) - 0.5) * 0.016)
    crawls.spider(m, speed=1.1)
    return m
