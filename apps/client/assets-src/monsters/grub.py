"""Cave grub: a fat, pale, segmented larva with a horn-plated head and a ring of teeth."""
import math

import crawls
from bodies import common, eyes
from kit import Model, noise, tube, v


def model():
    m = Model('grub', voxel=0.012, tris=4200, seed=48)
    m.height = 0.72
    common(m)
    m.mat('flesh', 0x2a2414, 0x7a704c, 0xbcb490, 'skin', mottle=0x4a3424)
    m.mat('fold', 0x140e08, 0x3e3420, 0x6c6040, 'skin')
    m.mat('plate', 0x0c0804, 0x2e2012, 0x66502c, 'horn')
    m.mat('mouth', 0x140402, 0x3a0c08, 0x6a1c14, 'skin')
    m.mat('eye', 0x8a4a00, 0xffa018, 0xffe080, 'skin', glow=0.9)
    spine = [(0.3, 0.28, 0.2), (0.08, 0.25, 0.245), (-0.17, 0.23, 0.25), (-0.41, 0.2, 0.215), (-0.62, 0.155, 0.165), (-0.78, 0.1, 0.1)]
    m.bone('root', (0, 0, 0))
    for i, (z, y, r) in enumerate(spine[1:]):
        m.bone(f'seg{i}', (0, y, z), 'root')
    m.bone('head', (0, 0.34, 0.38), 'seg0')
    m.bone('jaw', (0, 0.28, 0.5), 'head')
    for i, (z, y, r) in enumerate(spine):
        bone = f'seg{max(0, i - 1)}'
        m.blob(bone, 'flesh', (0, y, z), (r, r * 0.9, 0.125 if i < 5 else 0.1), k=0.02)
        m.limb(bone, 'fold', [((0, y, z), r * 0.62), ((0, y, z - 0.13), r * 0.55)], k=0.02)
        if 0 < i < 5:   # a plate on each back, and hooked legs
            m.add(tube([(-r * 0.75, y + r * 0.55, z), (0, y + r * 0.93, z - 0.01), (r * 0.75, y + r * 0.55, z)], [0.012, 0.055, 0.012], 7, 6, flat=0.3), bone, 'plate')
        for s in (-1, 1):
            if i < 4:
                m.add(tube([(s * r * 0.6, y - r * 0.55, z + 0.02), (s * r * 1.15, y * 0.4, z + 0.05), (s * r * 1.22, 0.004, z + 0.1)], [0.036, 0.022, 0.003], 6, 4), bone, 'plate')
            if i > 0:
                m.spike(bone, 'plate', (s * r * 0.45, y + r * 0.72, z), (s * r * 0.75, y + r * 1.3, z - 0.09), 0.022, steps=3, bend=(0, 0.02, 0))
    m.limb('head', 'plate', [((0, 0.32, 0.4), 0.17), ((0, 0.36, 0.54), 0.14), ((0, 0.35, 0.63), 0.1)], k=0.02)
    m.cut((0, 0.32, 0.72), 0.075, mat='mouth')
    for i in range(12):
        a = i / 12 * 6.283
        p = v(math.cos(a) * 0.082, 0.32 + math.sin(a) * 0.072, 0.67)
        m.spike('head' if math.sin(a) > -0.2 else 'jaw', 'tooth', p, v(math.cos(a) * 0.026, 0.32 + math.sin(a) * 0.022, 0.73), 0.016, bend=(0, 0, 0.015), steps=2)
    for s in (-1, 1):
        m.add(tube([(s * 0.1, 0.28, 0.57), (s * 0.22, 0.22, 0.72), (s * 0.15, 0.2, 0.86), (s * 0.04, 0.21, 0.87)], [0.048, 0.033, 0.018, 0.001], 7, 5), 'jaw', 'plate')
        for i in range(3):
            eyes(m, 'head', 'eye', (0, 0.455 - i * 0.022, 0.585 - i * 0.012), 0.045 + i * 0.038, 0.017)
    m.disp(lambda p: (noise(p, 26) - 0.5) * 0.022)
    crawls.worm(m, n=5)
    return m
