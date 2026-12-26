"""Rot-Mother: the weavespider grown huge and sick-green, egg sacs sunk in her back, her web holding the old trees."""
import crawls
import weavespider
from kit import Model, noise, tube, v


def model():
    m = Model('rot_mother', voxel=0.016, tris=3800, seed=61)
    m.height = 2.45
    weavespider.mats(m)
    m.mat('skin', 0x080a02, 0x242c0a, 0x525c1c, 'leather', mottle=0x1a1004)
    m.mat('dark', 0x040502, 0x14180a, 0x38401c, 'horn')
    m.mat('band', 0x141002, 0x48400a, 0x8a7c20, 'leather')
    m.mat('eye', 0x4a7a04, 0xb8f020, 0xf0ffa0, 'skin', glow=1.0)
    m.mat('sac', 0x202408, 0x626c2c, 0xaab460, 'wax', mottle=0x3a2808)
    m.mat('egg', 0x3a5a04, 0x8ab820, 0xd0f060, 'skin', glow=0.6)
    weavespider.build(m, legs=1.06)
    for x, y, z, r in ((-0.19, 0.95, -0.42, 0.17), (0.2, 0.94, -0.48, 0.15), (0.02, 1.05, -0.66, 0.19), (-0.26, 0.82, -0.72, 0.13), (0.26, 0.84, -0.74, 0.12), (0.06, 0.93, -0.9, 0.13)):
        m.blob('tail1', 'sac', (x, y, z), (r, r * 0.85, r), k=0.015)
        m.blob('tail1', 'egg', (x, y + r * 0.6, z), (r * 0.45, r * 0.34, r * 0.45), k=0.008)
        for i in range(5):   # veins over each sac
            import math
            a = i * 1.256
            m.add(tube([(x + math.cos(a) * r * 1.02, y - 0.01, z + math.sin(a) * r * 1.02), (x + math.cos(a) * r * 0.78, y + r * 0.6, z + math.sin(a) * r * 0.78), (x, y + r * 0.93, z)], [0.014, 0.008, 0.001], 4, 4), 'tail1', 'dark')
    m.disp(lambda p: (noise(p, 20) - 0.5) * 0.022)
    crawls.spider(m, speed=0.7)
    return m
