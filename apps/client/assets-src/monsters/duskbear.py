"""Duskbear: a mountain of scarred, black-brown bear with a pale crescent on its chest."""
import moves
from bodies import Quad, lock, ring_of_fur
from kit import Model, tube, v


def model():
    m = Model('duskbear', voxel=0.017, tris=5200, seed=17)
    m.height = 1.7
    m.mat('fur', 0x0a0706, 0x2e231c, 0x6c5542, 'fur', flow=(0, -0.6, -1))
    m.mat('back', 0x050404, 0x1a1412, 0x463a32, 'fur', flow=(0, -0.4, -1))
    m.mat('crest', 0x2a1e12, 0x74603e, 0xb09c74, 'fur', flow=(0, -1, -0.2))
    m.mat('muzzle', 0x1a100a, 0x58402c, 0x9a7854, 'fur', flow=(0, -0.3, -1))
    m.mat('scar', 0x2a1410, 0x7a4a40, 0xb88478, 'skin')
    m.mat('eye', 0x7a3000, 0xff8c10, 0xffd880, 'skin', glow=1.0)
    q = Quad(m, tall=0.9, girth=1.45, long=1.05, wide=1.1, chest=1.05, rump=1.0, hump=1.1, belly=0.7, neck=0.62, lift=-0.05, leg=1.42, hind=1.25, coat='fur', back='back', hock=False)
    q.skull(k=1.35, muzzle=0.17, thick=1.1, mat='fur', top='back', nose='black', jaw=1.1, cheek=1.1)
    m.limb('head', 'muzzle', [(q.head + v(0, -0.02, 0.18), 0.1), (q.tip + v(0, 0.01, -0.01), 0.072)], k=0.015)
    for s in (-1, 1):
        m.add(tube([q.head + v(s * 0.13, 0.13, 0), q.head + v(s * 0.17, 0.22, -0.01), q.head + v(s * 0.18, 0.27, -0.02)], [0.075, 0.072, 0.02], 8, 2, flat=0.45), 'head', 'back')
    for i, s in enumerate((-1, -0.66, -0.33, 0, 0.33, 0.66, 1)):
        lock(m, 'chest', 'crest', (s * 0.2, q.H + 0.02 - 0.1 * (1 - abs(s)), q.fz + 0.38 - abs(s) * 0.07), (s * 0.3, -0.9, 0.15), 0.12, 0.03)
    for a, b in (((0.09, 0.26, 0.2), (0.3, 0.02, 0.28)), ((0.15, 0.28, 0.14), (0.35, 0.06, 0.2))):
        m.add(tube([(a[0], q.H + a[1], a[2] + q.fz), (b[0], q.H + b[1], b[2] + q.fz)], [0.004, 0.016], 4, 2), 'chest', 'scar')
    q.mane('fur', k=1.25)
    ring_of_fur(m, 'chest', 'back', (0, q.H + 0.22, q.fz - 0.05), 0.27, 0.3, 13, 0.2, 2.9, 1.0, 0.2, 0.05, 0.3)
    q.tail('fur', length=0.16, r=0.09, tip=0.03, droop=0.2)
    moves.quad(m, speed=0.8, stride=0.38)
    return m
