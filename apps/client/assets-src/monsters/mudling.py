"""Mudling: a squat heap of river mud that got up: wider than a man, head sunk in its shoulders, fists dragging."""
import math

import moves
from bodies import common, eyes, weed
from kit import Model, noise, tube, v


def model():
    m = Model('mudling', voxel=0.016, tris=4200, seed=19)
    m.height = 1.25
    m.mat('skin', 0x0e0804, 0x3a2410, 0x74522a, 'wax', mottle=0x1e1206)
    m.mat('wet', 0x070402, 0x20140a, 0x523a1e, 'wax')
    m.mat('stone', 0x14120e, 0x46423a, 0x847e6e, 'leather')
    m.mat('reed', 0x141004, 0x5a4c1c, 0xb09a46, 'horn')
    m.mat('eye', 0x8a4400, 0xffa628, 0xffe0a0, 'skin', glow=1.0)
    common(m)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.42, 0), 'root')
    m.bone('chest', (0, 0.62, 0), 'hips')
    m.bone('head', (0, 0.93, 0.28), 'chest')
    m.bone('jaw', (0, 0.86, 0.3), 'head')
    m.blob('hips', 'wet', (0, 0.42, -0.02), (0.36, 0.26, 0.3), k=0.1)
    m.blob('chest', 'skin', (0, 0.8, -0.05), (0.52, 0.4, 0.38), k=0.12, tilt=0.25)
    m.blob('chest', 'skin', (0, 1.0, -0.14), (0.38, 0.26, 0.3), k=0.1)
    m.blob('head', 'skin', (0, 0.93, 0.3), (0.19, 0.15, 0.17), k=0.07)
    m.blob('head', 'wet', (0, 1.02, 0.41), (0.19, 0.055, 0.09), k=0.03)
    eyes(m, 'head', 'eye', (0, 0.955, 0.46), 0.075, 0.03, socket='black')
    m.blob('head', 'mouth', (0, 0.84, 0.43), (0.12, 0.028, 0.07), k=0.01)
    m.limb('jaw', 'wet', [((0, 0.8, 0.3), 0.13), ((0, 0.76, 0.43), 0.08)], k=0.02)
    for i in range(6):
        x = -0.09 + i * 0.036
        m.spike('head', 'bone', (x, 0.86, 0.485), (x + 0.008, 0.8 - (i % 2) * 0.016, 0.5), 0.018)
        m.spike('jaw', 'bone', (x + 0.015, 0.785, 0.485), (x + 0.015, 0.845 - (i % 2) * 0.012, 0.495), 0.017)
    for s, side in ((-1, 'L'), (1, 'R')):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.46, 0.92, -0.02), v(s * 0.7, 0.55, 0.05), v(s * 0.68, 0.24, 0.24)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        m.blob(up, 'skin', sh, (0.2, 0.2, 0.2), k=0.07)
        m.limb(up, 'skin', [(sh, 0.15), (el, 0.11)], k=0.05)
        m.limb(lo, 'skin', [(el, 0.11), (wr, 0.14)], k=0.04)
        m.blob(hd, 'wet', wr + v(0, -0.08, 0.04), (0.16, 0.14, 0.16), k=0.04)
        for i in (-1, 0, 1):
            a = wr + v(i * 0.085, -0.14, 0.12)
            m.limb(hd, 'wet', [(a, 0.048), (a + v(i * 0.02, -0.04, 0.12), 0.03)], k=0.015)
        th, shn, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        hip, knee, ank = v(s * 0.2, 0.4, 0), v(s * 0.27, 0.24, 0.07), v(s * 0.29, 0.1, 0)
        m.bone(th, hip, 'hips'), m.bone(shn, knee, th), m.bone(ft, ank, shn)
        m.limb(th, 'wet', [(hip, 0.15), (knee, 0.12)], k=0.04)
        m.limb(shn, 'wet', [(knee, 0.12), (ank, 0.11)], k=0.03)
        m.blob(ft, 'wet', (s * 0.3, 0.07, 0.08), (0.15, 0.085, 0.18), k=0.04)
        weed(m, lo, 'reed', (el + wr) / 2 + v(0, 0.02, 0.08), 0.28, 0.016)
    for bone, at, r in (('chest', (-0.38, 1.14, -0.1), 0.19), ('chest', (0.34, 1.12, -0.2), 0.15), ('chest', (0.04, 1.22, -0.22), 0.14), ('hips', (-0.24, 0.55, 0.22), 0.09), ('armLR', (0.73, 0.55, 0.08), 0.11)):
        m.blob(bone, 'stone', at, (r, r * 0.8, r * 0.9), k=0.006)
    for x, z, h, lean in ((0.14, -0.22, 0.45, 0.12), (-0.08, -0.3, 0.38, -0.1), (0.28, -0.14, 0.28, 0.2), (-0.24, -0.2, 0.3, -0.16), (0.02, -0.16, 0.52, 0.04)):
        m.add(tube([(x, 1.14, z), (x + lean * 0.5, 1.14 + h * 0.6, z - 0.04), (x + lean, 1.14 + h, z - 0.14)], [0.022, 0.014, 0.002], 4, 2), 'chest', 'reed')
    for i in range(20):   # mud running off it
        a = m.rng.uniform(0, 2 * math.pi)
        bone, c, rx, rz = (('chest', v(0, 0.76, -0.04), 0.5, 0.36), ('hips', v(0, 0.42, -0.02), 0.34, 0.28), ('head', v(0, 0.9, 0.3), 0.17, 0.15))[i % 3]
        top = c + v(math.cos(a) * rx, 0, math.sin(a) * rz)
        m.add(tube([top + v(0, 0.05, 0), top + v(0, -0.08, 0.01), top + v(0, -0.16 - 0.08 * (i % 2), 0.01)], [0.045, 0.018, 0.028], 5, 2), bone, 'wet')
    m.disp(lambda p: (noise(p, 10) - 0.5) * 0.055)
    moves.biped(m, 'heavy', stoop=0.08, speed=0.8, stride=0.34, heavy=1.1)
    return m
