"""Wraith: a hooded, legless shade in rotted cloth, a long pale skull, bare ribs and bone hands, hung in the air."""
import math

import numpy as np

import moves
from bodies import Biped, SIDES, eyes
from kit import Model, keys, noise, sheet, tube, v


def model(name='wraith', height=2.25):
    m = Model(name, voxel=0.013, tris=4200, seed=53)
    m.height = height
    m.mat('skin', 0x262830, 0x6a6e7c, 0xb0b6c4, 'wax')
    m.mat('cloth', 0x04050a, 0x151a28, 0x343e56, 'cloth')
    m.mat('rag', 0x080a10, 0x222a3c, 0x4c5872, 'cloth')
    m.mat('glow', 0x1a5a9a, 0x8ad0ff, 0xe8f8ff, 'skin', glow=1.0)
    m.mat('eye', 0x1a5a9a, 0x9fd8ff, 0xf0fcff, 'skin', glow=1.0)
    b = Biped(m, hunch=0.12, broad=0.95, chest=0.85, waist=0.7, arm=0.72, reach=1.12, hand=1.3, head=1.05, torso='cloth', upper='cloth', fore='skin', legless=True)
    y, z, f = b.hy, b.hz, b.fwd
    # the skull and hood
    m.blob('head', 'skin', (0, y - 0.005, z + 0.015), (0.075, 0.098, 0.08), k=0.02)
    m.blob('head', 'skin', (0, y - 0.075, z + 0.035), (0.048, 0.055, 0.052), k=0.025)
    for s in (-1, 1):
        m.cut((s * 0.036, y + 0.005, z + 0.1), 0.028, mat='black')
    m.cut((0, y - 0.09, z + 0.095), 0.022, mat='black')
    eyes(m, 'head', 'eye', (0, y + 0.004, z + 0.075), 0.036, 0.014)
    m.limb('jaw', 'skin', [((0, y - 0.115, z - 0.005), 0.028), ((0, y - 0.15, z + 0.06), 0.02)], k=0.008)
    rows = []
    for t, (yy, r, open_) in enumerate(((y - 0.2, 0.2, 0.62), (y - 0.04, 0.155, 0.85), (y + 0.1, 0.15, 0.8), (y + 0.17, 0.09, 0.35), (y + 0.19, 0.012, 0.05))):
        rows.append([(math.sin(a) * r, yy - 0.04 * math.cos(a) * (t == 0), z - 0.02 + math.cos(a) * r * 1.05) for a in np.linspace(open_, 2 * math.pi - open_, 17)])
    m.add(sheet(rows, [[t / 4] * 17 for t in range(5)]), 'head', 'cloth')
    m.add(tube([(0, y + 0.17, z - 0.06), (0, y + 0.1, z - 0.24), (0, y - 0.08, z - 0.3)], [0.085, 0.04, 0.002], 8, 5, flat=0.6), 'head', 'cloth')
    # ribs over the chest, a cold light behind them
    for i in range(5):
        yy = 1.38 - i * 0.055
        for s in (-1, 1):
            m.add(tube([(0, yy, f(yy) + 0.15), (s * 0.1, yy - 0.025, f(yy) + 0.135), (s * 0.165, yy + 0.015, f(yy) + 0.06)], [0.013, 0.012, 0.004], 5, 4), 'chest', 'bone')
    m.add(tube([(0, 1.45, f(1.45) + 0.155), (0, 1.12, f(1.12) + 0.14)], [0.018, 0.012], 6, 2), 'chest', 'bone')
    m.add(tube([(0, 1.3, f(1.3) + 0.14), (0, 1.25, f(1.25) + 0.165), (0, 1.2, f(1.2) + 0.14)], [0.004, 0.035, 0.004], 8, 4), 'chest', 'glow')
    # the robe: layered, torn, thinning into the air
    for layer, (top, hem, r0, r1, mat, n) in enumerate(((1.16, 0.42, 0.14, 0.3, 'cloth', 25), (1.02, 0.56, 0.15, 0.33, 'rag', 19))):
        cols = np.linspace(0, 2 * math.pi, n)
        hems = [hem + m.rng.uniform(-0.06, 0.1) + (0.16 if i % 2 else -0.06) for i in range(n)]
        hems[-1] = hems[0]
        rows = [[(math.sin(a) * (r0 + (r1 - r0) * t) * (1 + 0.09 * math.sin(a * 7 + layer) * t), top + (hems[i] - top) * t, math.cos(a) * (r0 + (r1 - r0) * t) * 0.8 + f(1.0) - 0.04 - 0.16 * t * t)
                 for i, a in enumerate(cols)] for t in (0, 0.4, 0.72, 1.0)]
        m.add(sheet(rows, [[t] * n for t in (0, 0.4, 0.72, 1.0)]), 'hips', mat)
    for i in range(9):
        a = i / 9 * 2 * math.pi
        p = v(math.sin(a) * 0.22, 0.56, math.cos(a) * 0.17 - 0.12)
        m.add(tube([p, p + v(math.sin(a) * 0.07, -0.24, -0.08), p + v(math.sin(a) * 0.03, -0.42 - (i % 3) * 0.07, -0.2)], [0.045, 0.028, 0.001], 4, 4, flat=0.3), 'hips', 'rag' if i % 2 else 'cloth')
    for s, side in SIDES:
        sh, wr = b.shoulder[side], b.wrist[side]
        m.blob(f'armL{side}', 'cloth', wr + v(0, 0.1, -0.02), (0.075, 0.11, 0.075), k=0.04)
        for i in range(3):
            a = wr + v(s * (i - 1) * 0.03, 0.08, -0.04)
            m.add(tube([a, a + v(s * 0.03, -0.18, -0.06), a + v(s * 0.02, -0.36 - i * 0.05, -0.12)], [0.04, 0.022, 0.001], 4, 4, flat=0.3), f'armL{side}', 'rag')
        for i in range(4):
            a = sh + v(s * (0.02 + i * 0.015), 0.05 - i * 0.05, -0.05 - i * 0.02)
            m.add(tube([a, a + v(s * 0.1, -0.14, -0.1), a + v(s * 0.1, -0.34 - i * 0.04, -0.14)], [0.055, 0.035, 0.001], 4, 4, flat=0.25), f'armU{side}', 'rag' if i % 2 else 'cloth')
    m.disp(lambda p: (noise(p, 24) - 0.5) * 0.016)
    moves.biped(m, 'claw', stoop=0.12, speed=0.7)

    def idle(t):
        b_ = math.sin(t * 2 * math.pi)
        return {'@root': (0, 0.07 + 0.05 * b_, 0), 'chest': (0.04 * b_, 0.05 * math.sin(t * 2 * math.pi + 1), 0), 'head': (0.06 * math.sin(t * 2 * math.pi + 2), 0.2 * b_, 0),
                'jaw': (0.12 + 0.1 * b_, 0, 0), 'armUL': (-0.35, 0, -0.3 - 0.08 * b_), 'armUR': (-0.35, 0, 0.3 + 0.08 * b_), 'armLL': (-0.5, 0, 0), 'armLR': (-0.5, 0, 0),
                'hips': (0.05 * math.sin(t * 2 * math.pi + 0.7), 0, 0)}

    def walk(t):
        p = idle(t)
        p['chest'], p['hips'] = (0.28, 0.06 * math.sin(t * 2 * math.pi), 0), (0.35 + 0.08 * math.sin(t * 4 * math.pi), 0, 0)
        p['head'] = (-0.18, 0, 0)
        return p

    def die(t):   # the cloth empties and sinks
        sink = keys(t, (0, 0), (0.25, -0.15), (1, 1))
        fold = keys(t, (0, 0), (0.7, 1), (1, 1))
        return {'@root': (0, -0.95 * sink, 0), 'hips': (-0.5 * fold, 0, 0.3 * fold), 'chest': (1.0 * fold, 0, 0.3 * fold), 'head': (0.6 * fold, 0.4 * fold, 0),
                'jaw': (0.7 * fold, 0, 0), 'armUL': (-0.6 * fold, 0, -0.9 * fold), 'armUR': (-0.6 * fold, 0, 0.9 * fold)}

    m.clip('idle', 3.2, idle)
    m.clip('walk', 1.4, walk)
    m.clip('die', 1.1, die)
    return m
