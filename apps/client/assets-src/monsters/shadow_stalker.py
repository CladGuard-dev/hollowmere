"""Shadow stalker: a starved hunting cat of darkness, ribs showing, violet-eyed, hooked forelimbs and a bladed tail."""
import moves
from bodies import Quad
from kit import Model, noise, tube, v


def model():
    m = Model('shadow_stalker', voxel=0.011, tris=5000, seed=55)
    m.height = 1.55
    m.mat('skin', 0x030206, 0x100c1a, 0x30264a, 'leather', mottle=0x0a0614)
    m.mat('back', 0x020104, 0x0a0810, 0x221a34, 'leather')
    m.mat('rib', 0x0e0a18, 0x2c2440, 0x5c5078, 'horn')
    m.mat('barb', 0x181424, 0x4c4468, 0x9a90b8, 'horn')
    m.mat('glow', 0x5a2ab0, 0xa66cff, 0xe0c8ff, 'skin', glow=1.0)
    m.mat('eye', 0x6a2ac0, 0xb880ff, 0xf0e0ff, 'skin', glow=1.0)
    q = Quad(m, tall=1.08, girth=0.66, long=1.12, wide=0.85, chest=1.22, rump=0.82, neck=1.15, lift=-0.06, leg=0.72, coat='skin', back='back', under='back')
    q.skull(k=0.95, muzzle=0.34, thick=0.68, top='back', nose='back', jaw=1.1, brow=1.3, cheek=0.7, gape=0.0)
    H, h = q.H, q.head
    for s in (-1, 1):
        m.add(tube([h + v(s * 0.07, 0.08, -0.02), h + v(s * 0.17, 0.22, -0.2), h + v(s * 0.23, 0.25, -0.46)], [0.038, 0.022, 0.002], 6, 5, flat=0.5), 'head', 'back')
        m.add(tube([h + v(s * 0.08, 0.02, -0.03), h + v(s * 0.2, 0.05, -0.22)], [0.028, 0.002], 5, 3, flat=0.5), 'head', 'back')
        for i in range(4):   # ribs
            z = q.fz + 0.08 - i * 0.09
            m.add(tube([(s * 0.1, H + 0.14 - i * 0.015, z), (s * 0.19, H - 0.02, z - 0.02), (s * 0.11, H - 0.2 + i * 0.02, z - 0.01)], [0.017, 0.015, 0.006], 5, 4), 'chest', 'rib')
        sh = v(s * 0.16, H + 0.18, q.fz + 0.08)
        m.add(tube([sh, sh + v(s * 0.1, 0.18, -0.14), sh + v(s * 0.15, 0.22, -0.34)], [0.045, 0.026, 0.002], 6, 4), 'chest', 'back')
        el = v(s * 0.2, H * 0.54, q.fz + 0.01)
        m.add(tube([el, el + v(s * 0.08, 0.1, -0.12), el + v(s * 0.1, 0.2, -0.22)], [0.028, 0.016, 0.001], 5, 4), f'armL{"L" if s < 0 else "R"}', 'barb')
        m.add(tube([(s * 0.03, H + 0.2, q.fz + 0.1), (s * 0.02, H + 0.24, -0.1), (s * 0.015, H + 0.1, q.hz)], [0.004, 0.011, 0.003], 4, 6), 'chest', 'glow')
    q.spine_row('barb', n=11, h=0.17, r=0.03, lean=0.8, z1=q.hz - 0.08, lift=0.22)
    q.tail('skin', length=1.35, r=0.065, tip=0.016, droop=0.3, bushy=0.6)
    end = q.tail_pts[3]
    m.add(tube([end, end + v(0, 0.12, -0.02), end + v(0, 0.3, 0.1), end + v(0, 0.34, 0.24)], [0.03, 0.085, 0.045, 0.002], 6, 5, flat=0.25), 'tail3', 'barb')
    m.disp(lambda p: (noise(p, 26) - 0.5) * 0.012)
    moves.quad(m, speed=1.15, stride=0.55)
    return m
