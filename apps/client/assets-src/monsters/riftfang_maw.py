"""The Maw of the Riftfang: a great worm reared out of broken ground, its head opening in four fanged jaws."""
import math

import numpy as np

import crawls
from bodies import common
from kit import Model, noise, spline, tube, v


def model():
    m = Model('riftfang_maw', voxel=0.026, tris=5600, tex=768, seed=73)
    m.height = 4.1
    common(m)
    m.mat('scale', 0x140204, 0x501018, 0x982c34, 'leather', mottle=0x1c0608)
    m.mat('dark', 0x080204, 0x200a0e, 0x481c22, 'horn')
    m.mat('belly', 0x2a140c, 0x7c4c34, 0xc08c68, 'horn')
    m.mat('rock', 0x100c0a, 0x36302a, 0x6c6458, 'leather')
    m.mat('gum', 0x2a0408, 0x74141c, 0xc04440, 'skin')
    m.mat('light', 0x8a3a00, 0xffa030, 0xffe0a0, 'skin', glow=1.0)
    m.bone('root', (0, 0, 0))
    m.bone('seg4', (0, 0.1, -0.3), 'root')
    m.bone('seg1', (0, 0.75, -0.46), 'root')
    m.bone('seg0', (0, 1.35, -0.3), 'root')
    m.bone('head', (0, 1.96, 0.24), 'seg0')
    m.bone('jaw', (0, 1.9, 0.5), 'head')
    for i in range(13):   # the ground it broke through
        a, r = i / 13 * 2 * math.pi, 0.72 + (i % 3) * 0.1
        h = 0.14 + (i % 4) * 0.08
        c = v(math.cos(a) * r, h * 0.6, math.sin(a) * r - 0.2)
        m.add(tube([c + v(0, -h * 0.7, 0), c, c + v(math.cos(a) * 0.1, h, math.sin(a) * 0.1)], [0.22, 0.2, 0.03], 5, 1), 'root', 'rock')
    path = [(0, 0.05, -0.3), (0, 0.55, -0.46), (0, 1.1, -0.36), (0, 1.6, -0.06), (0, 1.98, 0.3)]
    rad = [0.52, 0.43, 0.39, 0.35, 0.3]
    for i, bone in enumerate(('seg4', 'seg1', 'seg0', 'seg0')):
        m.limb(bone, 'scale', [(path[i], rad[i]), (path[i + 1], rad[i + 1])], k=0.03)
    pts, rr = spline(path, rad, 4)
    for i in range(1, len(pts) - 1):
        p, r = pts[i], rr[i]
        d = pts[i + 1] - pts[i - 1]
        d /= np.linalg.norm(d)
        front = np.cross(v(1, 0, 0), d)
        if front[2] < 0:
            front = -front
        bone = 'seg4' if p[1] < 0.4 else 'seg1' if p[1] < 1.0 else 'seg0'
        ring = [p + (v(math.sin(a), 0, 0) + front * math.cos(a)) * r * 0.98 for a in np.linspace(-1.0, 1.0, 9)]
        m.add(tube(ring, [0.012] + [0.052] * 7 + [0.012], 6, 2, flat=0.6), bone, 'belly')
        if i % 2:
            back = p - front * r * 0.9
            m.add(tube([back, back - front * 0.2 + v(0, 0.12, 0), back - front * 0.3 + v(0, 0.3, 0)], [0.09, 0.045, 0.002], 7, 4, flat=0.5), bone, 'dark')
    m.blob('head', 'scale', (0, 2.08, 0.42), (0.33, 0.31, 0.29), k=0.08)
    m.cut((0, 2.1, 0.76), 0.2, k=0.04, mat='gum')
    m.blob('head', 'light', (0, 2.1, 0.55), (0.14, 0.14, 0.06), k=0.006)
    for dx, dy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):   # four jaws, open like a split pod
        bone = 'jaw' if dy < 0 else 'head'
        spine = [v(dx * 0.17, 2.1 + dy * 0.17, 0.54), v(dx * 0.44, 2.1 + dy * 0.44, 0.82), v(dx * 0.42, 2.1 + dy * 0.44, 1.04), v(dx * 0.3, 2.1 + dy * 0.34, 1.2)]
        m.add(tube(spine, [0.17, 0.11, 0.065, 0.006], 8, 6, flat=0.7), bone, 'scale')
        lining = [p - v(dx * 0.07, dy * 0.07, -0.02) for p in spine]
        m.add(tube(lining, [0.1, 0.07, 0.04, 0.003], 6, 6, flat=0.5), bone, 'gum')
        for i in range(5):
            u = i / 4
            p = v(dx * (0.16 + 0.2 * u), 2.1 + dy * (0.16 + 0.2 * u), 0.66 + 0.42 * u)
            m.add(tube([p, p + v(-dx * 0.1, -dy * 0.07, 0.05), p + v(-dx * 0.14, -dy * 0.14, 0.11)], [0.034, 0.02, 0.001], 5, 3), bone, 'tooth')
        m.blob('head', 'light', (dx * 0.26, 2.1 + dy * 0.24, 0.5), (0.05, 0.05, 0.05), k=0.008)
    m.disp(lambda p: (noise(p, 14) - 0.5) * 0.035 + (noise(p, 30) - 0.5) * 0.014)
    crawls.worm(m, n=5, speed=0.7)
    return m
