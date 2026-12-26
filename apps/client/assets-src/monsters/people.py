"""Pieces shared by the two-legged quest bosses."""
import math

import numpy as np

import moves
from bodies import SIDES, loop
from kit import sheet, tube, v


def robe(m, b, mat, hem=0.12, flare=1.9, ragged=0.09, seed=4):
    b.skirt(mat, hem=hem, ragged=ragged, flare=flare, top=0.99, n=23, seed=seed)


def chain(m, b, mat='gold'):
    pts = [(-0.2, 1.46, b.fwd(1.46) + 0.1), (-0.11, 1.3, b.fwd(1.3) + 0.185), (0, 1.23, b.fwd(1.23) + 0.2), (0.11, 1.3, b.fwd(1.3) + 0.185), (0.2, 1.46, b.fwd(1.46) + 0.1)]
    m.add(tube(pts, [0.017] * 5, 6, 6), 'chest', mat)
    m.add(tube([(0, 1.24, b.fwd(1.24) + 0.2), (0, 1.16, b.fwd(1.16) + 0.215), (0, 1.09, b.fwd(1.09) + 0.19)], [0.015, 0.055, 0.006], 9, 3, flat=0.4), 'chest', mat)


def strands(m, mat, bone, y, r, n, length, z=0.0):
    """Weed or rags hanging all round at one height."""
    for i in range(n):
        a = i / n * 2 * math.pi
        p = v(math.sin(a) * r, y + (i % 3) * 0.03, math.cos(a) * r * 0.75 + z)
        l = length * (0.6 + 0.4 * ((i * 7) % 5) / 4)
        m.add(tube([p, p + v(math.sin(a) * 0.03, -l * 0.5, math.cos(a) * 0.04), p + v(math.sin(a) * 0.02, -l, math.cos(a) * 0.02)], [0.03, 0.02, 0.001], 4, 4, flat=0.3), bone, mat)
