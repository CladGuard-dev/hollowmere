"""Vault colossus: cut blocks bound in iron, the vault's own round door for a chest and a chain on one fist."""
import math

import numpy as np

import moves
from bodies import common, loop
from kit import Model, noise, tube, v


def block(m, bone, mat, at, size, turn=0.0, bevel=0.14):
    """A dressed block with chamfered edges."""
    at, (w, h, d) = v(at), [s / 2 for s in size]
    c, s = math.cos(turn), math.sin(turn)
    b = min(w, h, d) * bevel * 2
    pts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                pts += [(sx * (w - b), sy * h, sz * d), (sx * w, sy * (h - b), sz * d), (sx * w, sy * h, sz * (d - b))]
    from scipy.spatial import ConvexHull
    pts = np.array(pts)
    pts += m.rng.uniform(-b * 0.25, b * 0.25, pts.shape)
    hull = ConvexHull(pts)
    verts, faces = [], []
    mid = pts.mean(0)
    rot = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    for tri in hull.simplices:
        t = pts[tri]
        if np.dot(np.cross(t[1] - t[0], t[2] - t[0]), t.mean(0) - mid) < 0:
            t = t[::-1]
        faces.append((len(verts), len(verts) + 1, len(verts) + 2))
        verts.extend(t @ rot.T + at)
    m.add((np.array(verts), np.array(faces), np.full(len(verts), 0.5)), bone, mat)


def model():
    m = Model('vault_colossus', voxel=0.02, tris=1200, tex=768, seed=70)
    m.height = 3.4
    m.mat('stone', 0x18140e, 0x58524a, 0x9a9284, 'leather', mottle=0x201c10)
    m.mat('dark', 0x0c0a08, 0x34302a, 0x686054, 'leather')
    m.mat('metal', 0x08090a, 0x26282c, 0x60666e, 'leather', mottle=0x1c0c04)
    m.mat('brass', 0x241804, 0x6c501c, 0xc09c48, 'horn')
    m.mat('eye', 0x8a5200, 0xffb43c, 0xffe8b0, 'skin', glow=1.0)
    common(m)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 1.02, 0), 'root')
    m.bone('chest', (0, 1.28, 0), 'hips')
    m.bone('head', (0, 2.14, 0.06), 'chest')
    m.bone('jaw', (0, 2.2, 0.12), 'head')
    m.blob('hips', 'dark', (0, 1.14, 0), (0.24, 0.2, 0.18), k=0.02)
    m.blob('chest', 'dark', (0, 1.6, 0), (0.4, 0.34, 0.24), k=0.02)
    block(m, 'hips', 'dark', (0, 1.12, 0), (0.68, 0.34, 0.46))
    block(m, 'chest', 'stone', (0, 1.72, 0), (1.16, 0.84, 0.66))
    for y in (1.33, 2.11):
        block(m, 'chest', 'metal', (0, y, 0), (1.22, 0.1, 0.72), bevel=0.3)
    m.add(tube([(0, 1.72, 0.3), (0, 1.72, 0.42)], [0.35, 0.35], 20, 1), 'chest', 'metal')
    m.add(tube([(0, 1.72, 0.42), (0, 1.72, 0.455)], [0.26, 0.25], 20, 1), 'chest', 'brass')
    for i in range(4):
        a = i / 4 * math.pi
        d = v(math.cos(a), math.sin(a), 0) * 0.3
        m.add(tube([v(0, 1.72, 0.48) - d, v(0, 1.72, 0.48) + d], [0.024, 0.024], 6, 1), 'chest', 'metal')
        for s in (-1, 1):
            m.add(tube([v(0, 1.72, 0.47) + d * s, v(0, 1.72, 0.52) + d * s], [0.045, 0.02], 7, 1), 'chest', 'brass')
    m.add(tube([(0, 1.72, 0.46), (0, 1.72, 0.54)], [0.075, 0.04], 10, 1), 'chest', 'metal')
    for i in range(10):
        a = i / 10 * 2 * math.pi
        p = v(math.cos(a) * 0.31, 1.72 + math.sin(a) * 0.31, 0.42)
        m.add(tube([p, p + v(0, 0, 0.035)], [0.03, 0.014], 7, 1), 'chest', 'brass')
    block(m, 'head', 'dark', (0, 2.34, 0.04), (0.42, 0.34, 0.4))
    block(m, 'head', 'stone', (0, 2.56, 0.04), (0.52, 0.11, 0.5))
    block(m, 'head', 'eye', (0, 2.35, 0.245), (0.28, 0.055, 0.025), bevel=0.3)
    block(m, 'jaw', 'metal', (0, 2.2, 0.21), (0.34, 0.09, 0.1))
    for s, side in ((-1, 'L'), (1, 'R')):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.72, 2.0, 0), v(s * 0.83, 1.5, 0), v(s * 0.86, 1.12, 0.03)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        for bone, a, c, r in ((up, sh, el, 0.1), (lo, el, wr, 0.1)):
            m.limb(bone, 'dark', [(a, r), (c, r)], k=0.02)
        block(m, up, 'dark', (s * 0.76, 2.05, 0), (0.38, 0.4, 0.46), turn=-s * 0.14)
        block(m, up, 'stone', (s * 0.83, 1.68, 0), (0.24, 0.4, 0.28))
        block(m, lo, 'stone', (s * 0.85, 1.35, 0.01), (0.3, 0.36, 0.32))
        block(m, lo, 'metal', (s * 0.85, 1.19, 0.01), (0.34, 0.13, 0.36), bevel=0.3)
        big = 0.52 if s > 0 else 0.4
        block(m, hd, 'dark', (s * 0.88, 0.9, 0.05), (big, 0.44, big))
        for i in range(3):
            block(m, hd, 'metal', (s * 0.88 + (i - 1) * big * 0.3, 0.83, 0.05 + big / 2), (big * 0.24, 0.16, 0.07), bevel=0.3)
        if s < 0:
            for i in range(7):
                loop(m, hd, 'metal', (s * 1.1, 0.95 - i * 0.11, 0.1), 0.055 if i % 2 else 0.02, 0.02 if i % 2 else 0.055, 0.015, n=9)
        th, shn, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        hip, knee, ank = v(s * 0.3, 1.0, 0), v(s * 0.34, 0.58, 0.02), v(s * 0.36, 0.14, 0)
        m.bone(th, hip, 'hips'), m.bone(shn, knee, th), m.bone(ft, ank, shn)
        m.limb(th, 'dark', [(hip, 0.11), (knee, 0.11)], k=0.02)
        m.limb(shn, 'dark', [(knee, 0.11), (ank, 0.11)], k=0.02)
        block(m, th, 'dark', (s * 0.32, 0.78, 0), (0.34, 0.46, 0.38))
        block(m, shn, 'stone', (s * 0.35, 0.36, 0.02), (0.44, 0.44, 0.46))
        block(m, ft, 'metal', (s * 0.36, 0.07, 0.09), (0.52, 0.14, 0.6))
    m.disp(lambda p: (noise(p, 12) - 0.5) * 0.02)
    moves.biped(m, 'heavy', speed=0.6, stride=0.28, heavy=1.3)
    return m
