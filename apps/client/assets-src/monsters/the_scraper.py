"""The Scraper: gaunt, very tall, bent under his own stretching frame, a half-moon blade in each long hand."""
import math

import numpy as np

from kit import Model, keys, sheet, tube, unit, v, wave


def model():
    m = Model('the_scraper', voxel=0.018, tris=7000, tex=1024, seed=23)
    m.mat('flesh', 0x140c0c, 0x55463e, 0x968470, 'skin', mottle=0x5a2c28)
    m.mat('pale', 0x2a1e1a, 0x7c6a58, 0xbcac90, 'skin')
    m.mat('seam', 0x1a0606, 0x4a1c18, 0x8a463a, 'skin')
    m.mat('apron', 0x120604, 0x3c180e, 0x80442a, 'leather', mottle=0x140404)
    m.mat('strap', 0x0c0806, 0x2c1c12, 0x6a4c30, 'leather')
    m.mat('trousers', 0x060505, 0x1c1614, 0x4a3c34, 'cloth')
    m.mat('hood', 0x070303, 0x1e0a08, 0x4e2018, 'leather')
    m.mat('wood', 0x0e0805, 0x34200f, 0x7a5630, 'leather')
    m.mat('hide', 0x3e2c18, 0x9a7e56, 0xdcc498, 'leather', mottle=0x6a3820)
    m.mat('page', 0x5a4a30, 0xb8a880, 0xeee2bc, 'cloth', mottle=0x8a6c40)
    m.mat('iron', 0x0a0a0c, 0x3a3a42, 0x8a8c98, 'metal')
    m.mat('steel', 0x14161c, 0x646c78, 0xdfe8f2, 'metal', mottle=0x3a2014)
    m.mat('brass', 0x1e1204, 0x7a5a20, 0xe8c870, 'metal')
    m.mat('bone', 0x4a3c24, 0xb0a078, 0xece0bc, 'horn')
    m.mat('black', 0x030202, 0x100a0a, 0x2a2020, 'skin')
    m.mat('lens', 0xc07010, 0xffc850, 0xfff4c8, 'skin', glow=1.0)

    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 1.5, -0.08), 'root')
    m.bone('spine', (0, 1.82, -0.1), 'hips')
    m.bone('chest', (0, 2.2, -0.04), 'spine')
    m.bone('neck', (0, 2.6, 0.2), 'chest')
    m.bone('head', (0, 2.68, 0.42), 'neck')
    m.bone('frame', (0, 2.2, -0.36), 'chest')

    # ---- the body: pinched waist, a huge stooped rib cage, every knuckle of the spine standing out
    m.blob('hips', 'trousers', (0, 1.5, -0.08), (0.22, 0.16, 0.16), k=0.06)
    m.limb('spine', 'flesh', [((0, 1.56, -0.08), 0.13), ((0, 1.9, -0.11), 0.11), ((0, 2.08, -0.06), 0.17)], k=0.08)
    m.blob('chest', 'flesh', (0, 2.33, 0.0), (0.38, 0.34, 0.27), k=0.1, tilt=0.35)
    m.blob('chest', 'flesh', (0, 2.5, -0.07), (0.34, 0.23, 0.23), k=0.09, tilt=0.45)
    for s in (-1, 1):
        m.blob('chest', 'flesh', (s * 0.36, 2.51, 0.0), (0.16, 0.13, 0.14), k=0.07)
        m.limb('chest', 'pale', [((s * 0.07, 2.47, 0.2), 0.032), ((s * 0.34, 2.56, 0.1), 0.038)], k=0.035)        # collar bones
        for i in range(4):
            y = 2.07 + i * 0.095
            m.limb('spine' if i < 1 else 'chest', 'pale', [((s * 0.05, y + 0.03, 0.17 + i * 0.028), 0.02), ((s * (0.22 + i * 0.033), y, 0.15 + i * 0.03), 0.026),
                                                          ((s * (0.29 + i * 0.026), y - 0.04, -0.02), 0.018)], k=0.022)
    for i in range(9):
        y = 1.66 + i * 0.11
        z = -0.23 - 0.075 * math.sin(i / 8 * math.pi * 0.9)
        bone = 'spine' if y < 2.2 else 'chest'
        m.blob(bone, 'pale', (0, y, z), (0.042, 0.038, 0.05), k=0.025)
        m.spike(bone, 'bone', (0, y, z - 0.02), (0, y + 0.05, z - 0.13 - 0.03 * math.sin(i / 8 * math.pi)), 0.028, bend=(0, 0.025, 0), sides=5, steps=2)
    m.limb('neck', 'flesh', [((0, 2.5, 0.08), 0.12), ((0, 2.7, 0.34), 0.078)], k=0.06)
    for s in (-1, 1):
        m.limb('neck', 'pale', [((s * 0.05, 2.52, 0.19), 0.022), ((s * 0.075, 2.68, 0.38), 0.02)], k=0.018)

    # ---- head: long, hairless jaw under a leather hood; goggles; a mouth sewn shut
    m.blob('head', 'pale', (0, 2.77, 0.48), (0.135, 0.165, 0.14), k=0.04)
    m.limb('head', 'pale', [((0, 2.7, 0.52), 0.095), ((0, 2.55, 0.57), 0.05)], k=0.045)
    for s in (-1, 1):
        m.blob('head', 'pale', (s * 0.082, 2.71, 0.55), (0.048, 0.035, 0.045), k=0.018)    # cheekbones
        m.cut((s * 0.09, 2.645, 0.57), 0.042, k=0.02, mat='flesh')                          # sunken cheeks
    m.blob('head', 'hood', (0, 2.87, 0.42), (0.185, 0.14, 0.19), k=0.018)
    m.blob('head', 'hood', (0, 2.75, 0.35), (0.165, 0.19, 0.13), k=0.02)
    m.add(tube([(-0.15, 2.66, 0.44), (-0.17, 2.82, 0.54), (-0.09, 2.91, 0.62), (0, 2.93, 0.64), (0.09, 2.91, 0.62), (0.17, 2.82, 0.54), (0.15, 2.66, 0.44)],
               [0.024, 0.03, 0.034, 0.036, 0.034, 0.03, 0.024], 6, 3, flat=0.6), 'head', 'hood')
    for s in (-1, 1):
        c = v(s * 0.072, 2.79, 0.6)
        ring = [c + v(math.cos(a) * 0.056, math.sin(a) * 0.056, 0.012) for a in np.linspace(0, 2 * math.pi, 11)]
        m.add(tube(ring, [0.017] * 11, 5, 1), 'head', 'brass')
        m.add(tube([c + v(0, 0, -0.05), c + v(0, 0, 0.012)], [0.056, 0.056], 10, 1), 'head', 'brass')
        m.add(tube([c + v(0, 0, 0.008), c + v(0, 0, 0.022), c + v(0, 0, 0.03)], [0.043, 0.035, 0.008], 10, 1), 'head', 'lens')
        m.add(tube([c + v(s * 0.05, 0, 0), (s * 0.15, 2.8, 0.52), (s * 0.16, 2.8, 0.4)], [0.014, 0.014, 0.012], 4, 2), 'head', 'strap')
    m.add(tube([(-0.02, 2.79, 0.612), (0.02, 2.79, 0.612)], [0.012, 0.012], 5, 1), 'head', 'brass')
    m.add(tube([(-0.075, 2.625, 0.6), (-0.03, 2.617, 0.63), (0.03, 2.62, 0.63), (0.075, 2.63, 0.595)], [0.005, 0.012, 0.012, 0.005], 5, 3), 'head', 'black')
    for i in range(-2, 3):
        x = i * 0.026
        z = 0.64 - abs(i) * 0.009
        m.add(tube([(x - 0.008, 2.655, z - 0.008), (x, 2.62, z + 0.006), (x + 0.008, 2.585, z - 0.012)], [0.005, 0.006, 0.004], 4, 2), 'head', 'iron')

    # ---- legs: stilt-long, knees forward
    for s, side in ((-1, 'L'), (1, 'R')):
        th, sh, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        m.bone(th, (s * 0.16, 1.47, -0.08), 'hips')
        m.bone(sh, (s * 0.27, 0.82, 0.14), th)
        m.bone(ft, (s * 0.3, 0.17, -0.1), sh)
        m.limb(th, 'trousers', [((s * 0.15, 1.46, -0.08), 0.12), ((s * 0.22, 1.14, 0.02), 0.092), ((s * 0.27, 0.82, 0.14), 0.072)], k=0.035)
        m.blob(sh, 'trousers', (s * 0.27, 0.82, 0.16), (0.085, 0.095, 0.085), k=0.025)
        m.limb(sh, 'trousers', [((s * 0.27, 0.82, 0.14), 0.072), ((s * 0.3, 0.2, -0.09), 0.048)], k=0.02)
        m.limb(sh, 'strap', [((s * 0.283, 0.55, 0.04), 0.072), ((s * 0.3, 0.14, -0.1), 0.068)], k=0.012)     # tall boots
        m.blob(ft, 'strap', (s * 0.31, 0.085, 0.03), (0.095, 0.082, 0.2), k=0.025)
        for y in (0.3, 0.46):
            c = v(s * 0.3 - s * 0.012 * (y - 0.3) / 0.16, y, -0.1 + (y - 0.14) * 0.34)
            m.add(tube([c + v(math.cos(a) * 0.078, 0, math.sin(a) * 0.078) for a in np.linspace(0, 2 * math.pi, 9)], [0.012] * 9, 4, 1), sh, 'iron')
        for i in (-1, 0, 1):
            m.spike(ft, 'iron', (s * 0.31 + i * 0.045, 0.05, 0.19), (s * 0.31 + i * 0.065, 0.0, 0.3), 0.022, bend=(0, 0.035, 0), steps=2)

    # ---- the long arms: stitched at the elbow, forearms heavy from a lifetime of the same stroke
    def hand(bone, s, at, k, fingers=4):
        at = v(at)
        m.blob(bone, 'flesh', at, (0.062 * k, 0.078 * k, 0.062 * k), k=0.02)
        for i in range(fingers):
            a = at + v((i - (fingers - 1) / 2) * 0.036 * k, -0.035 * k, 0.025 * k)
            b = a + v(0, -0.085 * k, 0.085 * k)
            c = a + v(0, -0.18 * k, 0.085 * k)
            m.limb(bone, 'flesh', [(at, 0.028 * k), (a, 0.022 * k), (b, 0.019 * k), (c, 0.013 * k)], k=0.008)
            m.spike(bone, 'bone', c, c + v(0, -0.11 * k, -0.035 * k), 0.013 * k, bend=(0, 0, 0.035 * k), steps=2)

    for s, side in ((-1, 'L'), (1, 'R')):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.42, 2.5, 0.0), v(s * 0.82, 1.99, -0.12), v(s * 0.83, 1.42, 0.34)
        m.bone(up, sh, 'chest')
        m.bone(lo, el, up)
        m.bone(hd, wr, lo)
        m.limb(up, 'flesh', [(sh, 0.105), ((sh + el) / 2, 0.066), (el, 0.052)], k=0.03)
        m.blob(up, 'flesh', sh + v(s * 0.08, -0.08, -0.01), (0.085, 0.13, 0.085), k=0.04, tilt=0)
        m.blob(lo, 'pale', el, (0.072, 0.072, 0.072), k=0.02)
        m.spike(lo, 'bone', el + v(0, 0, -0.04), el + v(s * 0.06, 0.06, -0.19), 0.035, sides=5, steps=2)
        m.limb(lo, 'flesh', [(el, 0.056), (el * 0.6 + wr * 0.4, 0.098), (wr, 0.042)], k=0.022)
        for t in (0.22, 0.29):
            c = sh * (1 - t) + el * t
            c = el * 0.9 + sh * 0.1 if t > 0.25 else c
            x = unit(np.cross(el - sh, (0, 0, 1)))
            y = unit(np.cross(el - sh, x))
            m.add(tube([c + x * math.cos(a) * 0.072 + y * math.sin(a) * 0.072 for a in np.linspace(0, 2 * math.pi, 9)], [0.009] * 9, 4, 1), up, 'seam')
        for t in (0.66, 0.84):
            c = el * (1 - t) + wr * t
            x = unit(np.cross(wr - el, (1, 0, 0)))
            y = unit(np.cross(wr - el, x))
            r = 0.084 if t < 0.7 else 0.064
            m.add(tube([c + x * math.cos(a) * r + y * math.sin(a) * r for a in np.linspace(0, 2 * math.pi, 9)], [0.017] * 9, 4, 1), lo, 'strap')
        hand(hd, s, wr + v(0, -0.06, 0.03), 1.2)

        # the half-moon blade: a haft through the fist and a broad edge turned down and out
        grip = wr + v(0, -0.08, 0.075)
        m.add(tube([grip + v(0, 0.34, -0.02), grip, grip + v(0, -0.2, 0.01)], [0.034, 0.038, 0.034], 7, 2), hd, 'wood')
        m.add(tube([grip + v(0, 0.33, -0.02), grip + v(0, 0.4, -0.022)], [0.05, 0.03], 7, 1), hd, 'brass')
        hub = grip + v(0, -0.2, 0.012)
        rows, edge = [], []
        angles = np.linspace(math.pi * 0.93, math.pi * 2.07, 19)
        for ring, (rx, ry) in enumerate(((0.07, 0.05), (0.3, 0.27), (0.43, 0.4), (0.5, 0.47))):
            row = []
            for i, a in enumerate(angles):
                nick = 0.93 if ring == 3 and i in (5, 12) else 1.0
                tip = 1.09 if i in (0, 18) and ring > 1 else 1.0
                row.append(hub + v(math.cos(a) * rx * nick * tip, math.sin(a) * ry * nick + 0.04, 0.0))
            rows.append(row)
            edge.append([0.0, 0.15, 0.45, 1.0][ring:ring + 1] * len(angles))
        for dz in (-0.011, 0.011):
            m.add(sheet([[p + v(0, 0, dz * (1 - j / 3.3)) for p in row] for j, row in enumerate(rows)], edge), hd, 'steel')
        rim = [p for p in rows[3]]
        m.add(tube(rim, [0.012] * len(rim), 4, 1), hd, 'steel')
        m.add(tube([hub + v(-0.24, 0.02, 0), hub + v(0, 0.075, 0), hub + v(0.24, 0.02, 0)], [0.02, 0.034, 0.02], 6, 3), hd, 'iron')

        # two thin lower hands that never stop working
        bu, bl = f'littleU{side}', f'littleL{side}'
        a, b, c = v(s * 0.2, 2.1, 0.14), v(s * 0.46, 1.78, 0.34), v(s * 0.13, 1.82, 0.66)
        m.bone(bu, a, 'chest')
        m.bone(bl, b, bu)
        m.limb(bu, 'flesh', [(a, 0.055), (b, 0.033)], k=0.025)
        m.limb(bl, 'pale', [(b, 0.036), (b * 0.55 + c * 0.45, 0.04), (c, 0.022)], k=0.015)
        hand(bl, s, c, 0.72)
    # what the little hands work at: a skull-pale scrap held between them
    m.add(sheet([[(-0.12, 1.83, 0.71), (0.12, 1.83, 0.71)], [(-0.09, 1.66, 0.74), (0.02, 1.7, 0.75)], [(-0.1, 1.55, 0.72), (-0.05, 1.53, 0.72)]]), 'littleLL', 'hide')

    # ---- the apron, the belt of tools and the rags
    def apron(p):
        low = np.clip((1.5 - p[:, 1]) / 0.7, 0, 1)
        left = np.clip(0.5 - p[:, 0] / 0.3, 0, 1)
        high = np.clip((p[:, 1] - 1.6) / 0.35, 0, 1)
        return {'hips': (1 - low * 0.5) * (1 - high), 'spine': (1 - low * 0.5) * high, 'thighL': low * 0.5 * left, 'thighR': low * 0.5 * (1 - left)}

    rows, edge = [], []
    for j, (y, w, z) in enumerate(((2.02, 0.12, 0.14), (1.82, 0.16, 0.1), (1.6, 0.21, 0.13), (1.36, 0.26, 0.18), (1.06, 0.3, 0.2), (0.78, 0.34, 0.24))):
        row = []
        for i in range(9):
            u = i / 8 * 2 - 1
            ragged = (0.09 if i % 2 else 0.0) * (j == 5)
            row.append((u * w, y + ragged, z - u * u * 0.09 + 0.014 * math.sin(i * 2.3 + j)))
        rows.append(row)
        edge.append([j / 5] * 9)
    m.add(sheet(rows, edge), 'hips', 'apron', weights=apron)
    for s in (-1, 1):
        m.add(tube([(s * 0.12, 2.02, 0.15), (s * 0.2, 2.3, 0.27), (s * 0.27, 2.56, 0.13), (s * 0.2, 2.62, -0.06)], [0.026, 0.026, 0.026, 0.026], 5, 4, flat=0.5), 'chest', 'strap')
    belt = [(math.sin(a) * 0.225, 1.55, math.cos(a) * 0.18 - 0.07 + 0.04 * max(0, math.cos(a))) for a in np.linspace(0, 2 * math.pi, 17)]
    m.add(tube(belt, [0.042] * 17, 6, 1), 'hips', 'strap')
    for i, x in enumerate((-0.15, -0.05, 0.06, 0.16)):
        m.add(tube([(x, 1.55, 0.18), (x, 1.43, 0.215)], [0.018, 0.018], 5, 1), 'hips', 'wood')
        tip = (x + 0.01 * (i - 1.5), 1.2 - (i % 2) * 0.07, 0.25)
        m.add(tube([(x, 1.43, 0.215), (x, 1.32, 0.235), tip], [0.022, 0.016 + 0.006 * (i % 2), 0.002], 4, 2, flat=0.35), 'hips', 'steel')
    for i, a in enumerate(np.linspace(1.2, 5.1, 11)):
        x, z = math.sin(a) * 0.23, math.cos(a) * 0.19 - 0.08
        length = 0.45 + 0.25 * ((i * 5) % 3) / 2
        out = v(math.sin(a), 0, math.cos(a))
        side = v(math.cos(a), 0, -math.sin(a)) * 0.065
        m.add(sheet([[v(x, 1.53, z) - side, v(x, 1.53, z) + side], [v(x, 1.53 - length * 0.6, z) + out * 0.07 - side * 0.8, v(x, 1.53 - length * 0.55, z) + out * 0.07 + side * 0.8],
                     [v(x, 1.53 - length, z) + out * 0.11 - side * 0.1, v(x, 1.53 - length * 0.9, z) + out * 0.11 + side * 0.1]]), 'hips', 'trousers' if i % 2 else 'apron', weights=apron)

    # ---- the frame on his back, taller and wider than he is, with what he has finished laced to it
    def beam(a, b, r, bend=0.0):
        a, b = v(a), v(b)
        mid = (a + b) / 2 + v(0, 0, -bend)
        m.add(tube([a, mid, b], [r * 1.15, r, r * 0.85], 7, 4), 'frame', 'wood')

    for s in (-1, 1):
        beam((s * 0.2, 1.7, -0.42), (s * 1.08, 3.9, -0.66), 0.06, 0.05)
        m.spike('frame', 'iron', (s * 1.08, 3.9, -0.66), (s * 1.17, 4.14, -0.69), 0.05, sides=5)
    beam((-1.22, 3.66, -0.66), (1.22, 3.66, -0.66), 0.05, -0.03)
    beam((-0.98, 2.62, -0.55), (0.98, 2.62, -0.55), 0.045, 0.04)
    for s in (-1, 1):
        for y, x, z in ((3.66, 0.98, -0.66), (2.62, 0.58, -0.55)):
            for k in (-1, 0, 1):
                m.add(tube([(s * x - 0.07, y + k * 0.035 - 0.05, z + 0.06), (s * x + 0.07, y + k * 0.035 + 0.05, z + 0.06)], [0.012, 0.012], 4, 1), 'frame', 'strap')
        m.add(tube([(s * 0.24, 1.86, -0.44), (s * 0.3, 2.3, -0.26), (s * 0.27, 2.56, -0.1)], [0.03, 0.028, 0.026], 5, 4, flat=0.55), 'frame', 'strap')

    def stretched(cx, top, w, h, z, mat, seed):
        r = np.random.default_rng(seed)
        rows, edge = [], []
        for j in range(6):
            t = j / 5
            waist = 1 - 0.24 * math.sin(t * math.pi) + r.uniform(-0.04, 0.04)
            row = []
            for i in range(7):
                u = i / 6 * 2 - 1
                sag = (0.1 * u * u if j == 0 else 0) - (r.uniform(0, 0.16) if j == 5 else 0)
                flare = 1.16 if j in (0, 5) and abs(u) == 1 else 1.0
                row.append((cx + u * w * waist * flare, top - t * h - sag, z + 0.03 * math.sin(t * math.pi) * (1 - u * u)))
            rows.append(row)
            edge.append([t] * 7)
        m.add(sheet(rows, edge), 'frame', mat)
        for i in (0, 6):
            for j in (0, 5):
                p = v(rows[j][i])
                anchor = v(p[0] + (0.1 if i else -0.1) * (1 if cx >= 0 else 1), 3.66 if j == 0 else 2.62, z - 0.05)
                if j == 5 and h < 0.8:
                    anchor = v(p[0] + (0.2 if i else -0.2), p[1] - 0.14, z - 0.05)
                m.add(tube([p, anchor], [0.008, 0.008], 3, 1), 'frame', 'strap')
        for k in range(3):                      # ruled lines of writing
            y = top - h * (0.28 + k * 0.17)
            if mat == 'page':
                m.add(tube([(cx - w * 0.5, y, z + 0.035), (cx + w * (0.2 + 0.15 * (k % 2)), y - 0.012, z + 0.04)], [0.009, 0.006], 3, 1), 'frame', 'black')

    stretched(-0.66, 3.55, 0.26, 0.88, -0.6, 'hide', 1)
    stretched(0.01, 3.55, 0.28, 0.6, -0.61, 'page', 2)
    stretched(0.67, 3.55, 0.25, 0.96, -0.6, 'hide', 3)
    for s in (-1, 1):
        for i in range(3):
            x, y = s * (1.04 + i * 0.05), 3.6 - i * 0.34
            end = v(x + s * 0.07, y - 0.22, -0.6)
            m.add(tube([(x, y, -0.66), end], [0.006, 0.006], 3, 1), 'frame', 'iron')
            tilt = v(s * 0.02 * i, 0, 0)
            m.add(sheet([[end + v(-0.08, 0, 0), end + v(0.08, 0, 0)], [end + v(-0.07, -0.21, 0) + tilt, end + v(0.07, -0.19, 0) + tilt]]), 'frame', 'page')

    # ---- movement: slow and stilted; the blades cross as he strikes
    def arms(pose, up, low, hand_=0.0, out=0.0):
        for s, side in ((-1, 'L'), (1, 'R')):
            pose[f'armU{side}'] = (up, 0, s * out)
            pose[f'armL{side}'] = (low, 0, 0)
            pose[f'hand{side}'] = (hand_, 0, 0)

    def fidget(pose, t, turns=2.0, lift=0.0):
        for s, side, lag in ((-1, 'L', 0.0), (1, 'R', 0.5)):
            pose[f'littleU{side}'] = (-lift + 0.09 * wave(t, turns, lag), s * 0.12 * wave(t, turns, lag + 0.25), 0)
            pose[f'littleL{side}'] = (0.16 * wave(t, turns, lag + 0.3), 0, 0)

    def idle(t):
        b = wave(t)
        pose = {'spine': (0.02 * b, 0, 0), 'chest': (0.028 * b, 0, 0), '@chest': (0, 0.012 * b, 0), 'neck': (0.05 * wave(t, 1, 0.2), 0.12 * wave(t, 1, 0.55), 0),
                'head': (0.05 * wave(t, 1, 0.3), 0.18 * wave(t, 1, 0.65), 0.1 * wave(t, 2)), 'frame': (0.012 * wave(t, 1, -0.15), 0, 0)}
        arms(pose, 0.04 * b, -0.04 * b, 0.02 * b, 0.02 * b)
        fidget(pose, t, 3.0)
        return pose

    def walk(t):
        pose = {'@hips': (0.04 * wave(t), 0.055 * abs(math.cos(t * 2 * math.pi)) - 0.035, 0), 'hips': (0, 0.07 * wave(t), 0.05 * wave(t)),
                'spine': (0.05 * wave(t, 2), -0.08 * wave(t), -0.03 * wave(t)), 'chest': (0.03 * wave(t, 2, 0.15), 0, 0),
                'neck': (0.06 * wave(t, 2, 0.25), 0, 0), 'head': (-0.04 * wave(t, 2, 0.35), 0.08 * wave(t), 0), 'frame': (0.035 * wave(t, 2, -0.2), 0, 0.02 * wave(t, 1, -0.2))}
        for s, side, lag in ((-1, 'L', 0.0), (1, 'R', 0.5)):
            swing, lift = wave(t, 1, lag), max(0.0, wave(t, 1, lag + 0.25))
            pose[f'thigh{side}'] = (-0.4 * swing - 0.18 * lift, 0, 0)
            pose[f'shin{side}'] = (0.75 * lift, 0, 0)
            pose[f'foot{side}'] = (-0.3 * lift + 0.2 * swing, 0, 0)
            pose[f'armU{side}'] = (0.24 * wave(t, 1, lag + 0.5), 0, s * 0.03)
            pose[f'armL{side}'] = (-0.14 - 0.08 * wave(t, 1, lag + 0.6), 0, 0)
        fidget(pose, t, 2.0)
        return pose

    def attack(t):
        up = keys(t, (0, 0), (0.34, 1), (0.52, 0.0), (1, 0))
        cut = keys(t, (0, 0), (0.34, 0), (0.52, 1), (0.7, 0.85), (1, 0))
        pose = {'@root': (0, 0, 0.3 * cut), 'spine': (-0.14 * up + 0.3 * cut, 0, 0), 'chest': (-0.18 * up + 0.24 * cut, 0, 0),
                'neck': (-0.2 * up - 0.3 * cut, 0, 0), 'head': (-0.15 * cut, 0, 0.25 * up), 'frame': (0.14 * up - 0.16 * cut, 0, 0),
                'thighL': (-0.4 * cut, 0, 0), 'shinL': (0.45 * cut, 0, 0), 'thighR': (0.15 * cut, 0, 0)}
        for s, side in ((-1, 'L'), (1, 'R')):
            pose[f'armU{side}'] = (-1.7 * up - 0.75 * cut, -s * 0.45 * cut, s * (0.35 * up - 0.2 * cut))
            pose[f'armL{side}'] = (-0.55 * up - 0.1 * cut, -s * 0.3 * cut, 0)
            pose[f'hand{side}'] = (-0.3 * up + 0.35 * cut, 0, 0)
        fidget(pose, t, 2.0, 0.3 * cut)
        return pose

    def wind(t):
        shake = wave(t, 4)
        pose = {'spine': (-0.16, 0, 0), 'chest': (-0.2, 0, 0.012 * shake), 'neck': (-0.1, 0, 0), 'head': (0.12, 0, 0.1 * wave(t, 2)), 'frame': (0.14, 0, 0.02 * shake)}
        for s, side in ((-1, 'L'), (1, 'R')):
            pose[f'armU{side}'] = (-2.0, 0, s * 0.5)
            pose[f'armL{side}'] = (-0.55 + 0.04 * shake, 0, 0)
            pose[f'hand{side}'] = (-0.35, 0, 0)
        fidget(pose, t, 4.0, 0.45)
        return pose

    def die(t):
        knees = keys(t, (0, 0), (0.4, 1), (1, 1))
        fall = keys(t, (0, 0), (0.35, 0), (0.85, 1), (0.93, 0.96), (1, 1))
        pose = {'@hips': (0, -0.55 * knees, 0), 'root': (1.0 * fall, 0, 0.14 * fall), '@root': (0, -0.05 * fall, 0),
                'spine': (0.28 * knees + 0.1 * fall, 0, 0), 'chest': (0.15 * knees, 0, 0), 'neck': (0.35 * knees - 0.6 * fall, 0.4 * fall, 0),
                'head': (0.3 * knees, 0.3 * fall, 0.4 * fall), 'frame': (-0.2 * knees + 0.34 * fall, 0, 0.16 * fall)}
        for s, side in ((-1, 'L'), (1, 'R')):
            pose[f'thigh{side}'] = (-0.95 * knees * (1 - 0.6 * fall), 0, s * 0.12 * knees)
            pose[f'shin{side}'] = (1.75 * knees * (1 - 0.45 * fall), 0, 0)
            pose[f'foot{side}'] = (-0.5 * knees, 0, 0)
            pose[f'armU{side}'] = (-1.25 * fall + 0.2 * knees * (1 - fall), 0, s * 0.55 * fall)
            pose[f'armL{side}'] = (-0.3 * knees, 0, 0)
        fidget(pose, t * (1 - t), 4.0, 0.2 * knees)
        return pose

    m.clip('idle', 4.2, idle, frames=28)
    m.clip('walk', 1.5, walk, frames=24)
    m.clip('attack', 0.9, attack, frames=20)
    m.clip('wind', 0.8, wind, frames=12)
    m.clip('die', 0.9, die)
    return m
