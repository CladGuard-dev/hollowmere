"""The Bell Widow: a tall woman in black, veiled to the knees, wearing the broken lip of the bell like a yoke."""
import math

import numpy as np

import moves
import people
from bodies import Biped, eyes
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('bell_widow', voxel=0.012, tris=4400, seed=64)
    m.height = 3.55
    m.mat('skin', 0x2c343c, 0x7a848c, 0xbcc4cc, 'wax')
    m.mat('gown', 0x030204, 0x110e18, 0x2e2a3a, 'cloth')
    m.mat('veil', 0x080610, 0x221e30, 0x4a4460, 'cloth')
    m.mat('bronze', 0x140e04, 0x4a3a1a, 0x94783c, 'leather', mottle=0x0e2418)
    m.mat('verdigris', 0x061410, 0x1e3c30, 0x4c7460, 'leather')
    m.mat('hair', 0x26262c, 0x686874, 0xb0b0bc, 'fur', flow=(0, -1, 0))
    m.mat('eye', 0x1a5a9a, 0x9fd8ff, 0xf0fcff, 'skin', glow=1.0)
    b = Biped(m, hunch=0.14, broad=0.84, chest=0.86, waist=0.66, arm=0.72, reach=1.3, hand=1.25, leg=0.75, head=1.0, torso='gown', upper='gown', fore='skin', legs='gown', boot='gown')
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=0.93, gap=0.038, brow=0.8, nose=True, jaw=0.82, eye='eye')
    for i in range(9):
        u = i / 8 * 2 - 1
        top = v(u * 0.085, y + 0.075, z + 0.03 - 0.06 * u * u)
        m.add(tube([top, top + v(u * 0.07, -0.14, 0.02 - abs(u) * 0.03), top + v(u * 0.09, -0.42 - (i % 3) * 0.06, 0.0)], [0.022, 0.018, 0.001], 4, 4, flat=0.35), 'head', 'hair')
    # the veil, from the crown to the knees, open at the face
    rows = []
    for t, (yy, r) in enumerate(((y + 0.17, 0.03), (y + 0.13, 0.13), (y - 0.04, 0.16), (1.3, 0.34), (0.95, 0.36), (0.6, 0.38))):
        open_ = (0.1, 0.8, 1.05, 1.2, 1.35, 1.5)[t]
        rows.append([(math.sin(a) * r, yy + (0.11 * (i % 2) - 0.05 if t == 5 else 0), math.cos(a) * r * 0.85 - 0.02 + f(min(yy, y))) for i, a in enumerate(np.linspace(open_, 2 * math.pi - open_, 19))])
    edge = [[t / 5] * 19 for t in range(6)]

    def weights(p):
        head = np.clip((p[:, 1] - 1.4) / 0.15, 0, 1)
        chest = np.clip((p[:, 1] - 0.85) / 0.4, 0, 1) * (1 - head)
        return {'head': head, 'chest': chest, 'hips': 1 - head - chest}
    m.add(sheet(rows, edge), 'chest', 'veil', weights=weights)
    # the bell's lip round her shoulders, a piece torn out of the front
    for yy, r, mat, thick in ((1.55, 0.15, 'verdigris', 0.03), (1.48, 0.24, 'bronze', 0.05), (1.4, 0.32, 'bronze', 0.042)):
        pts = [v(math.sin(a) * r, yy + 0.012 * math.sin(a * 5), f(yy) + math.cos(a) * r * 0.72 - 0.02) for a in np.linspace(0.42, 2 * math.pi - 0.42, 25)]
        m.add(tube(pts, [thick * 0.4] + [thick] * 23 + [thick * 0.4], 7, 2, flat=0.55), 'chest', mat)
    for i in range(11):
        a = 0.6 + i * 0.5
        p = v(math.sin(a) * 0.325, 1.385, f(1.4) + math.cos(a) * 0.235 - 0.02)
        m.add(tube([p, p + v(0, -0.06 - (i % 3) * 0.03, 0)], [0.02, 0.004], 5, 2), 'chest', 'verdigris')
    people.robe(m, b, 'gown', hem=0.08, flare=1.9)
    people.strands(m, 'veil', 'hips', 0.62, 0.24, 14, 0.55)
    # the clapper on its chain
    g = b.grip('R')
    m.add(tube([g, g + v(0.02, -0.18, 0.02), g + v(0.02, -0.36, 0.03)], [0.012, 0.012, 0.012], 5, 4), 'handR', 'iron')
    c = g + v(0.02, -0.44, 0.03)
    m.add(tube([c + v(0, 0.09, 0), c + v(0, 0.02, 0), c + v(0, -0.06, 0), c + v(0, -0.09, 0)], [0.02, 0.075, 0.085, 0.01], 10, 4), 'handR', 'bronze')
    m.disp(lambda p: (noise(p, 26) - 0.5) * 0.012)
    moves.biped(m, 'blade', stoop=0.08, speed=0.7, stride=0.26)
    return m
