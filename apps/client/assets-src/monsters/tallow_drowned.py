"""Tallow-drowned: drowned, then dipped. Bloated, hunched, one arm swollen under a crust of yellow wax."""
import math

import numpy as np

from kit import Model, keys, sheet, tube, v, wave


def model():
    m = Model('tallow_drowned', voxel=0.012, tris=3000, tex=512, seed=11)
    m.mat('skin', 0x080a06, 0x3a4230, 0x7e8464, 'skin', mottle=0x2c1016)
    m.mat('belly', 0x100e08, 0x57523a, 0x9c9068, 'skin', mottle=0x3a1418)
    m.mat('coat', 0x050303, 0x221a13, 0x5c4a3a, 'cloth')
    m.mat('rope', 0x100a04, 0x52401e, 0x9c8452, 'leather')
    m.mat('leg', 0x030303, 0x100e0c, 0x2a241e, 'cloth')
    m.mat('boot', 0x040302, 0x150f0a, 0x3e3022, 'leather')
    m.mat('wax', 0x140c04, 0x4c3a1a, 0x94804c, 'wax', mottle=0x2a1808)
    m.mat('wound', 0x120101, 0x3e0806, 0x7e2418, 'skin')
    m.mat('mouth', 0x040202, 0x1a0808, 0x4a2020, 'skin')
    m.mat('tooth', 0x4a4022, 0x9a8c58, 0xd8cc98, 'horn')
    m.mat('nail', 0x0c0a08, 0x342c1c, 0x8a7a4c, 'horn')
    m.mat('weed', 0x040c06, 0x14301a, 0x46702c, 'leather')
    m.mat('eye', 0x4a7a5a, 0xc8f0c0, 0xffffff, 'skin', glow=1.0)
    m.mat('flame', 0xc03c00, 0xffa020, 0xfff0a0, 'skin', glow=1.0)

    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.78, -0.02), 'root')
    m.bone('spine', (0, 0.98, 0.0), 'hips')
    m.bone('chest', (0, 1.28, 0.04), 'spine')
    m.bone('head', (0, 1.54, 0.24), 'chest')
    m.bone('jaw', (0, 1.55, 0.33), 'head')

    # ---- a sack of a body: sagging gut, round back, shoulders up round the ears
    m.blob('hips', 'coat', (0, 0.82, -0.02), (0.23, 0.17, 0.18), k=0.07)
    m.blob('spine', 'belly', (0.01, 0.99, 0.11), (0.25, 0.23, 0.21), k=0.08)
    m.blob('spine', 'coat', (0, 1.02, -0.04), (0.25, 0.24, 0.17), k=0.07)
    m.blob('chest', 'coat', (0, 1.31, -0.01), (0.33, 0.26, 0.21), k=0.09)
    m.blob('chest', 'coat', (-0.04, 1.47, -0.07), (0.27, 0.2, 0.19), k=0.1)     # the hump
    m.limb('chest', 'skin', [((0, 1.45, 0.06), 0.11), ((0, 1.53, 0.21), 0.085)], k=0.06)
    # the gut shows through the open coat
    m.blob('spine', 'belly', (0, 1.03, 0.2), (0.13, 0.2, 0.11), k=0.05)
    m.blob('chest', 'skin', (0, 1.28, 0.16), (0.14, 0.14, 0.08), k=0.04)

    m.crisp = True
    # ragged slashes, not holes: a line of small bites
    for p, q, r in (((0.14, 1.11, 0.3), (0.02, 0.99, 0.32), 0.02), ((-0.16, 1.33, 0.22), (-0.07, 1.26, 0.25), 0.017),
                    ((-0.47, 1.06, 0.1), (-0.48, 0.96, 0.13), 0.016), ((-0.11, 1.74, 0.38), (-0.06, 1.7, 0.41), 0.01)):
        for i in range(6):
            u = i / 5
            m.cut(tuple(a + (b - a) * u for a, b in zip(p, q)), r * (0.6 + 0.6 * math.sin(math.pi * (0.1 + 0.8 * u))), k=0.006, mat='wound')

    # ---- head: swollen, hairless, mouth hanging open
    m.blob('head', 'skin', (0, 1.66, 0.28), (0.135, 0.145, 0.135), k=0.04)
    m.blob('head', 'skin', (0, 1.705, 0.36), (0.115, 0.045, 0.06), k=0.03, tilt=0.15)   # brow
    m.blob('head', 'skin', (0, 1.645, 0.42), (0.032, 0.038, 0.032), k=0.018)
    for s in (-1, 1):
        m.blob('head', 'skin', (s * 0.085, 1.62, 0.34), (0.06, 0.055, 0.06), k=0.025)
        m.cut((s * 0.056, 1.668, 0.42), 0.033, k=0.012, mat='mouth')
    m.cut((0, 1.565, 0.43), 0.052, k=0.014, mat='mouth')
    m.blob('jaw', 'skin', (0, 1.52, 0.34), (0.095, 0.05, 0.085), k=0.02, tilt=0.35)
    m.blob('jaw', 'mouth', (0, 1.557, 0.37), (0.055, 0.02, 0.05), k=0.008)
    for s in (-1, 1):
        m.add(tube([(s * 0.038, 1.668, 0.392), (s * 0.058, 1.67, 0.408), (s * 0.078, 1.668, 0.39)], [0.005, 0.019, 0.004], 6, 3), 'head', 'eye')
    for i in range(-3, 4):
        m.spike('head', 'tooth', (i * 0.017, 1.605, 0.405 - abs(i) * 0.006), (i * 0.018, 1.577 + (i % 2) * 0.01, 0.412 - abs(i) * 0.006), 0.008)
        if i % 2:
            m.spike('jaw', 'tooth', (i * 0.017, 1.53, 0.408 - abs(i) * 0.006), (i * 0.018, 1.562, 0.415 - abs(i) * 0.006), 0.008)

    # ---- legs: short, bowed, ending in waterlogged boots
    for s, side in ((-1, 'L'), (1, 'R')):
        th, sh, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        m.bone(th, (s * 0.14, 0.76, -0.01), 'hips')
        m.bone(sh, (s * 0.2, 0.43, 0.05), th)
        m.bone(ft, (s * 0.2, 0.11, -0.01), sh)
        m.limb(th, 'leg', [((s * 0.13, 0.76, -0.01), 0.125), ((s * 0.2, 0.43, 0.05), 0.082)], k=0.04)
        m.limb(sh, 'leg', [((s * 0.2, 0.43, 0.05), 0.085), ((s * 0.2, 0.16, 0.0), 0.062)], k=0.025)
        m.limb(sh, 'boot', [((s * 0.2, 0.26, 0.02), 0.082), ((s * 0.2, 0.1, -0.01), 0.078)], k=0.012)
        m.blob(ft, 'boot', (s * 0.21, 0.07, 0.07), (0.095, 0.07, 0.165), k=0.025)

    # ---- arms: the left thin and long, the right bloated and dragging under its wax
    for s, side, big in ((-1, 'L', 0.8), (1, 'R', 1.45)):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh = (s * 0.32, 1.4, 0.0)
        el = (s * (0.5 if s > 0 else 0.46), 1.06, 0.03)
        wr = (s * (0.55 if s > 0 else 0.48), 0.72, 0.2)
        m.bone(up, sh, 'chest')
        m.bone(lo, el, up)
        m.bone(hd, wr, lo)
        m.blob(up, 'coat', (s * 0.3, 1.39, 0.0), (0.14, 0.13, 0.13), k=0.06)
        m.limb(up, 'coat', [(sh, 0.105), (el, 0.068 * max(1, big * 0.9))], k=0.035)
        m.limb(lo, 'skin', [(el, 0.062 * big), ((s * (abs(el[0]) + abs(wr[0])) / 2, 0.88, 0.1), 0.082 * big), (wr, 0.045 * big)], k=0.025)
        palm = (wr[0], wr[1] - 0.07 * big, wr[2] + 0.025)
        m.blob(hd, 'skin', palm, (0.06 * big, 0.085 * big, 0.05 * big), k=0.025)
        for i in range(4):
            x = palm[0] + (i - 1.5) * 0.033 * big
            a = (x, palm[1] - 0.05 * big, palm[2] + 0.015)
            b = (x + (i - 1.5) * 0.008, palm[1] - 0.13 * big, palm[2] + 0.055 * big)
            c = (b[0], palm[1] - 0.195 * big, palm[2] + 0.045 * big)
            m.limb(hd, 'skin', [(a, 0.022 * big), (b, 0.016 * big), (c, 0.012 * big)], k=0.007)
            m.spike(hd, 'nail', c, (c[0], c[1] - 0.055 * big, c[2] + 0.012), 0.011 * big, bend=(0, 0, 0.014))
        m.limb(hd, 'skin', [((palm[0] - s * 0.05 * big, palm[1], palm[2] + 0.02), 0.026 * big), ((palm[0] - s * 0.075 * big, palm[1] - 0.09 * big, palm[2] + 0.07), 0.014 * big)], k=0.008)

    # ---- wax: poured over the right shoulder and arm, running down and hanging in fingers
    rng = m.rng
    for c, r, bone in (((0.31, 1.49, 0.0), (0.19, 0.11, 0.17), 'armUR'), ((0.21, 1.55, -0.07), (0.16, 0.09, 0.15), 'chest'),
                       ((0.41, 1.36, 0.02), (0.12, 0.13, 0.13), 'armUR'), ((0.51, 0.99, 0.08), (0.11, 0.075, 0.11), 'armLR'),
                       ((0.02, 1.75, 0.24), (0.11, 0.055, 0.11), 'head'), ((-0.26, 1.49, -0.06), (0.1, 0.055, 0.11), 'chest'),
                       ((0.1, 1.52, -0.17), (0.13, 0.11, 0.1), 'chest')):
        m.blob(bone, 'wax', c, r, k=0.022)
        for _ in range(5):
            a = rng.uniform(0, 2 * math.pi)
            x, z = c[0] + math.cos(a) * r[0] * 0.86, c[2] + math.sin(a) * r[2] * 0.86
            top = c[1] - r[1] * 0.2
            length = rng.uniform(0.07, 0.2) if bone != 'head' else rng.uniform(0.04, 0.1)
            if bone == 'head' and z > c[2] and abs(x) < 0.1:
                length *= 0.4
            end = (x + math.cos(a) * 0.015, top - length, z + math.sin(a) * 0.015)
            m.add(tube([(x, top + 0.025, z), (x + math.cos(a) * 0.012, top - length * 0.55, z + math.sin(a) * 0.012), end], [0.026, 0.012, 0.015], 4, 2), bone, 'wax', lie=False)
    m.disp(lambda p: (np.sin(p[:, 0] * 37 + np.sin(p[:, 2] * 29) * 2) * np.sin(p[:, 2] * 33 + p[:, 1] * 11)) * 0.006
           * np.clip((p[:, 1] - 0.3) * 3, 0, 1))

    # ---- candles burning on the shoulder
    for bone, x, y, z, h, r in (('armUR', 0.35, 1.55, -0.01, 0.17, 0.034), ('chest', 0.2, 1.61, -0.1, 0.1, 0.028), ('armUR', 0.43, 1.45, -0.06, 0.08, 0.024)):
        m.add(tube([(x, y - 0.04, z), (x + 0.006, y + h * 0.5, z), (x, y + h, z)], [r * 1.35, r, r * 0.92], 7, 2), bone, 'wax')
        m.add(tube([(x, y + h, z), (x, y + h + r * 1.7, z), (x + 0.008, y + h + r * 4.6, z)], [r * 0.35, r * 0.78, 0.002], 6, 3), bone, 'flame')

    # ---- the rotted coat: a torn skirt, lapels and a rope belt
    def skirt(a0, a1, n, seed):
        r = np.random.default_rng(seed)
        cols = np.linspace(a0, a1, n)
        rows, edge = [], []
        hem = [0.42 + r.uniform(-0.04, 0.17) if i % 2 else 0.34 + r.uniform(-0.05, 0.06) for i in range(n)]
        for j, (t, rad) in enumerate(((0.0, 1.0), (0.45, 1.16), (1.0, 1.32))):
            rows.append([(math.sin(a) * 0.235 * rad * (1 + 0.07 * math.sin(a * 9)), 0.92 + (hem[i] - 0.92) * t, math.cos(a) * 0.185 * rad - 0.015) for i, a in enumerate(cols)])
            edge.append([t] * n)
        return sheet(rows, edge)

    def drape(p):
        low = np.clip((0.9 - p[:, 1]) / 0.45, 0, 1)
        left = np.clip(0.5 - p[:, 0] / 0.25, 0, 1)
        return {'hips': 1 - low * 0.55, 'thighL': low * 0.55 * left, 'thighR': low * 0.55 * (1 - left)}

    m.add(skirt(0.55, 2 * math.pi - 0.55, 19, 4), 'hips', 'coat', weights=drape)
    for i, a in enumerate(np.linspace(-0.55, 0.55, 5)):      # rags hanging in front
        x, z = math.sin(a) * 0.23, math.cos(a) * 0.18 + 0.05
        m.add(sheet([[(x - 0.05, 0.9, z), (x + 0.05, 0.9, z)], [(x * 1.2 - 0.02, 0.62 - (i % 2) * 0.1, z + 0.04), (x * 1.2 + 0.02, 0.66 - (i % 2) * 0.08, z + 0.04)]]), 'hips', 'coat', weights=drape)
    ring = [(math.sin(a) * 0.262, 0.905 + 0.018 * math.sin(a * 2), math.cos(a) * 0.245 + 0.028) for a in np.linspace(0, 2 * math.pi, 17)]
    m.add(tube(ring, [0.027] * 17, 5, 1), 'spine', 'rope')
    m.add(tube([(0.08, 0.91, 0.27), (0.11, 0.78, 0.29), (0.1, 0.62, 0.28)], [0.022, 0.019, 0.026], 5, 3), 'hips', 'rope', weights=drape)
    for s in (-1, 1):                                          # lapels
        m.add(tube([(s * 0.09, 1.44, 0.17), (s * 0.19, 1.27, 0.225), (s * 0.17, 1.07, 0.245), (s * 0.13, 0.94, 0.25)],
                   [0.02, 0.055, 0.045, 0.015], 6, 3, flat=0.3), 'chest', 'coat',
              weights=lambda p: {'chest': np.clip((p[:, 1] - 1.0) / 0.3, 0, 1), 'spine': 1 - np.clip((p[:, 1] - 1.0) / 0.3, 0, 1)})
    # ---- weed caught on it
    for bone, x, y, z, length in (('chest', -0.3, 1.45, 0.08, 0.42), ('head', -0.11, 1.74, 0.29, 0.25), ('armLL', -0.52, 0.93, 0.13, 0.3),
                                  ('chest', -0.19, 1.5, 0.12, 0.3), ('head', 0.12, 1.72, 0.22, 0.2), ('chest', 0.04, 1.58, -0.22, 0.45)):
        side = v(0.022, 0, 0.012)
        rows = [[v(x, y, z) + v(0.025 * math.sin(k * 2.1), -length * k / 3, 0.02 * k / 3) - side * (1 - k / 3.2),
                 v(x, y, z) + v(0.025 * math.sin(k * 2.1), -length * k / 3, 0.02 * k / 3) + side * (1 - k / 3.2)] for k in range(4)]
        m.add(sheet(rows), bone, 'weed')

    # ---- movement: a wet, lurching walk with the heavy arm swinging behind
    def arms(pose, l, r, lb=0.0, rb=0.0):
        pose['armUL'], pose['armUR'] = l, r
        pose['armLL'], pose['armLR'] = (lb, 0, 0), (rb, 0, 0)

    def idle(t):
        b = wave(t)
        pose = {'spine': (0.03 * b, 0, 0.02 * wave(t, 1, 0.25)), 'chest': (0.035 * b, 0, 0), '@chest': (0, 0.008 * b, 0),
                'head': (0.06 * wave(t, 1, 0.3), 0.14 * wave(t, 1, 0.55), 0.16 + 0.05 * b), 'jaw': (0.1 + 0.12 * max(0, wave(t, 2)), 0, 0)}
        arms(pose, (0.02 * b, 0, -0.04), (0.02 * wave(t, 1, 0.2), 0, 0.05), -0.08, -0.03)
        return pose

    def walk(t):
        pose = {'@hips': (0.035 * wave(t), 0.03 * abs(math.cos(t * 2 * math.pi)) - 0.02, 0), 'hips': (0, 0.08 * wave(t), 0.08 * wave(t)),
                'spine': (0.12, -0.1 * wave(t), -0.05 * wave(t)), 'chest': (0.05 * wave(t, 2), -0.06 * wave(t), 0),
                'head': (-0.08 + 0.07 * wave(t, 2, 0.3), 0, 0.16 - 0.06 * wave(t)), 'jaw': (0.2, 0, 0)}
        for side, lag, drag in (('L', 0.0, 1.0), ('R', 0.5, 0.7)):
            swing, lift = wave(t, 1, lag), max(0.0, wave(t, 1, lag + 0.25))
            pose[f'thigh{side}'] = (-0.42 * swing * drag, 0, 0)
            pose[f'shin{side}'] = (0.62 * lift * drag, 0, 0)
            pose[f'foot{side}'] = (-0.2 * lift, 0, 0)
        arms(pose, (0.34 * wave(t, 1, 0.5), 0, -0.06), (0.16 * wave(t, 1, -0.12), 0, 0.06), -0.3, -0.12)
        return pose

    def attack(t):
        up = keys(t, (0, 0), (0.36, 1), (0.55, 0.1), (1, 0))
        down = keys(t, (0, 0), (0.36, 0), (0.55, 1), (0.72, 0.8), (1, 0))
        pose = {'@root': (0, 0, 0.2 * down), 'spine': (-0.18 * up + 0.3 * down, 0.3 * up - 0.3 * down, 0), 'chest': (-0.12 * up + 0.2 * down, 0, 0),
                'head': (-0.15 * up - 0.1 * down, 0, 0.12), 'jaw': (0.5 * max(up, down), 0, 0), 'thighL': (-0.3 * down, 0, 0), 'shinL': (0.3 * down, 0, 0)}
        arms(pose, (-0.6 * up + 0.3 * down, 0, -0.1), (-2.55 * up - 0.95 * down, 0, 0.18 * up), -0.4 * up, -0.55 * up)
        return pose

    def wind(t):
        pose = {'spine': (-0.16, 0.25, 0), 'chest': (-0.14, 0, 0), 'head': (-0.16, 0, 0.1 + 0.04 * wave(t, 3)), 'jaw': (0.55, 0, 0)}
        arms(pose, (-1.5, 0, -0.45), (-2.5, 0, 0.45), -0.5, -0.45)
        return pose

    def die(t):
        fall = keys(t, (0, 0), (0.25, 0.1), (0.8, 1), (0.9, 0.95), (1, 1))
        knees = keys(t, (0, 0), (0.45, 1), (1, 0.6))
        pose = {'@root': (0, -0.12 * knees - 0.0, 0.0), 'root': (1.42 * fall, 0, 0), '@hips': (0, -0.12 * knees, 0),
                'spine': (0.2 * knees - 0.15 * fall, 0, 0.1 * fall), 'head': (0.5 * knees - 0.8 * fall, 0.5 * fall, 0.2), 'jaw': (0.6 * knees, 0, 0),
                'thighL': (-0.5 * knees * (1 - fall), 0, 0), 'thighR': (-0.5 * knees * (1 - fall), 0, 0),
                'shinL': (0.9 * knees * (1 - fall * 0.8), 0, 0), 'shinR': (0.9 * knees * (1 - fall * 0.8), 0, 0)}
        arms(pose, (-1.8 * fall, 0, -0.35 * fall), (-1.5 * fall, 0, 0.45 * fall), -0.3 * knees, -0.3 * knees)
        return pose

    m.clip('idle', 3.4, idle)
    m.clip('walk', 1.25, walk, frames=20)
    m.clip('attack', 0.78, attack)
    m.clip('wind', 0.6, wind, frames=8)
    m.clip('die', 0.88, die)
    return m
