"""Quarry golem: cut stone walking: slabs for shoulders, fists like querns, a cold light in the cracks."""
import math

import numpy as np
from scipy.spatial import ConvexHull

import moves
from bodies import common, eyes
from kit import Model, noise, tube, v


_I = np.arange(28) + 0.5
_SPHERE = np.stack([np.sin(np.arccos(1 - _I / 14)) * np.cos(_I * 2.39996), 1 - _I / 14, np.sin(np.arccos(1 - _I / 14)) * np.sin(_I * 2.39996)], 1)


def model(name='quarry_golem', height=1.75, rock=((0x14100c, 0x56504a, 0x9a9286), (0x0e0c0a, 0x383430, 0x706860)), seam=(0x10606a, 0x46c8d8, 0xd0fcff), seed=57, tris=4600, tex=512):
    m = Model(name, voxel=0.018, tris=tris, tex=tex, seed=seed)
    m.height = height
    m.mat('rock', *rock[0], 'leather')
    m.mat('dark', *rock[1], 'leather')
    m.mat('eye', *seam, 'skin', glow=1.0)
    common(m)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.66, 0), 'root')
    m.bone('chest', (0, 0.9, 0), 'hips')
    m.bone('head', (0, 1.44, 0.2), 'chest')
    m.bone('jaw', (0, 1.38, 0.22), 'head')

    def stone(bone, mat, c, r, n=3):
        """One boulder: broken faces meeting at hard edges, with a few chips set on, over a smaller core."""
        m.blob(bone, mat, c, v(r) * 0.68, k=0.02)

        def rock(at, rad):
            hull = ConvexHull(_SPHERE * (1 + m.rng.uniform(-0.2, 0.12, len(_SPHERE)))[:, None])
            turn, _ = np.linalg.qr(m.rng.normal(size=(3, 3)))
            pts = v(at) + (hull.points @ turn) * v(rad)
            verts, faces = [], []
            for tri, eq in zip(hull.simplices, hull.equations):
                t = pts[tri]
                if np.dot(np.cross(t[1] - t[0], t[2] - t[0]), t.mean(0) - v(at)) < 0:
                    t = t[::-1]
                faces.append((len(verts), len(verts) + 1, len(verts) + 2))
                verts.extend(t)
            m.add((np.array(verts), np.array(faces), np.full(len(verts), 0.5)), bone, mat)

        rock(c, r)
        for _ in range(n):
            d = v(m.rng.uniform(-1, 1), m.rng.uniform(-0.7, 1), m.rng.uniform(-1, 1))
            d /= np.linalg.norm(d)
            rock(v(c) + d * v(r) * 0.8, v(r) * m.rng.uniform(0.4, 0.58))

    stone('hips', 'dark', (0, 0.68, 0), (0.25, 0.17, 0.2))
    stone('chest', 'rock', (0, 1.14, 0.0), (0.44, 0.34, 0.3), 5)
    stone('chest', 'rock', (-0.33, 1.42, -0.06), (0.22, 0.18, 0.21))
    stone('chest', 'dark', (0.32, 1.4, -0.1), (0.19, 0.16, 0.18))
    stone('head', 'dark', (0, 1.47, 0.25), (0.17, 0.14, 0.15), 1)
    m.blob('head', 'rock', (0, 1.55, 0.34), (0.2, 0.055, 0.09), k=0.008)
    stone('jaw', 'rock', (0, 1.34, 0.3), (0.14, 0.065, 0.11), 1)
    eyes(m, 'head', 'eye', (0, 1.475, 0.4), 0.065, 0.028, socket='black')
    for s, side in ((-1, 'L'), (1, 'R')):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.52, 1.3, 0), v(s * 0.66, 0.9, 0.02), v(s * 0.68, 0.6, 0.12)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        stone(up, 'rock', sh, (0.22, 0.2, 0.2))
        stone(up, 'dark', (sh + el) / 2 + v(s * 0.01, -0.02, 0), (0.12, 0.17, 0.12), 1)
        stone(lo, 'rock', (el + wr) / 2, (0.17, 0.2, 0.17))
        stone(hd, 'rock', wr + v(0, -0.13, 0.03), (0.2, 0.19, 0.2), 4)
        th, shn, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
        hip, knee, ank = v(s * 0.21, 0.62, 0), v(s * 0.25, 0.36, 0.03), v(s * 0.27, 0.12, 0)
        m.bone(th, hip, 'hips'), m.bone(shn, knee, th), m.bone(ft, ank, shn)
        stone(th, 'dark', (hip + knee) / 2, (0.14, 0.17, 0.14), 1)
        stone(shn, 'rock', (knee + ank) / 2, (0.16, 0.16, 0.16), 2)
        stone(ft, 'rock', (s * 0.28, 0.09, 0.07), (0.18, 0.11, 0.21), 2)
    for pts in ([(0.02, 1.34, 0.3), (-0.03, 1.22, 0.32), (0.07, 1.14, 0.31), (0.0, 1.0, 0.29)], [(-0.14, 1.24, 0.29), (-0.06, 1.16, 0.32), (-0.15, 1.04, 0.29)], [(0.2, 1.26, 0.27), (0.12, 1.18, 0.31)]):
        m.add(tube(pts, [0.008] + [0.022] * (len(pts) - 2) + [0.004], 4, 2), 'chest', 'eye')
    m.stone = stone
    moves.biped(m, 'heavy', speed=0.75, stride=0.34, heavy=1.2)
    return m
