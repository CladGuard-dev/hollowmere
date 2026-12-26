"""Loom horror: a blood-red weavespider with a crown of horns, spinning something the shape of a person."""
import crawls
import weavespider
from kit import Model, noise, tube, v


def model():
    m = Model('loom_horror', voxel=0.016, tris=3600, seed=62)
    m.height = 2.3
    weavespider.mats(m)
    m.mat('skin', 0x0e0204, 0x3c0c16, 0x7c2432, 'leather', mottle=0x14040a)
    m.mat('dark', 0x060203, 0x1c080c, 0x46181e, 'horn')
    m.mat('band', 0x242018, 0x7c7260, 0xc8bea6, 'cloth')
    m.mat('silk', 0x3c3830, 0x90887a, 0xd8d0bc, 'cloth')
    weavespider.build(m, legs=1.0, knee=1.06)
    for s in (-1, 1):
        m.add(tube([(s * 0.09, 0.66, 0.34), (s * 0.24, 0.84, 0.36), (s * 0.29, 1.06, 0.48), (s * 0.2, 1.18, 0.62)], [0.052, 0.036, 0.022, 0.002], 8, 6), 'head', 'bone')
        m.add(tube([(s * 0.05, 0.68, 0.3), (s * 0.09, 0.86, 0.24), (s * 0.08, 0.98, 0.28)], [0.03, 0.02, 0.002], 6, 4), 'head', 'bone')
    # the bundle it is weaving, slung under its belly
    m.blob('tail1', 'silk', (0, 0.36, -0.52), (0.13, 0.14, 0.24), k=0.03)
    m.blob('tail1', 'silk', (0, 0.37, -0.24), (0.085, 0.085, 0.09), k=0.03)
    for i in range(6):
        z = -0.68 + i * 0.07
        m.add(tube([(-0.13, 0.37, z), (0, 0.22, z + 0.02), (0.13, 0.37, z), (0.03, 0.6, z - 0.03)], [0.008] * 4, 4, 4), 'tail1', 'silk')
    m.disp(lambda p: (noise(p, 20) - 0.5) * 0.02)
    crawls.spider(m, speed=0.9)
    return m
