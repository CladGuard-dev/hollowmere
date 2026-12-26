"""Gloomdrake: a heavy violet-black dragon, horned and crested, with light leaking through its hide."""
import moves
import wings
from bodies import Quad
from kit import Model, noise, tube, v


def model():
    m = Model('gloomdrake', voxel=0.022, tris=6500, seed=46)
    m.height = 2.85
    m.mat('skin', 0x06040c, 0x1e1634, 0x4c3c78, 'leather', mottle=0x120a20)
    m.mat('back', 0x040308, 0x120c22, 0x30244e, 'leather')
    m.mat('belly', 0x16121e, 0x443a56, 0x847498, 'horn')
    m.mat('memb', 0x080410, 0x261844, 0x50347c, 'cloth', mottle=0x140c26)
    m.mat('ivory', 0x241c14, 0x827460, 0xd8ccae, 'horn')
    m.mat('glow', 0x5a2ab0, 0xb080ff, 0xecdcff, 'skin', glow=1.0)
    m.mat('eye', 0x5a2ab0, 0xc090ff, 0xf4e8ff, 'skin', glow=1.0)
    q = Quad(m, tall=1.22, girth=1.3, long=1.3, wide=1.1, chest=1.08, rump=0.95, neck=1.55, lift=0.42, leg=1.1, hind=1.15, coat='skin', back='back', under='belly')
    q.skull(k=1.3, muzzle=0.42, thick=0.95, top='back', nose='back', jaw=1.3, brow=1.7, cheek=0.85)
    h, nb = q.head, v(0, q.H + 0.13, q.fz + 0.18)
    for s in (-1, 1):
        m.add(tube([h + v(s * 0.1, 0.14, -0.02), h + v(s * 0.28, 0.34, -0.22), h + v(s * 0.36, 0.38, -0.54), h + v(s * 0.3, 0.54, -0.74)], [0.075, 0.052, 0.03, 0.002], 8, 6), 'head', 'ivory')
        m.add(tube([h + v(s * 0.15, 0.04, -0.02), h + v(s * 0.36, 0.05, -0.24), h + v(s * 0.45, 0.14, -0.42)], [0.05, 0.026, 0.002], 6, 5), 'head', 'ivory')
        for i in range(3):
            m.spike('head', 'back', h + v(s * 0.13, -0.06 - i * 0.02, 0.06 - i * 0.07), h + v(s * (0.3 - i * 0.02), -0.18 - i * 0.05, -0.1 - i * 0.09), 0.032, steps=2)
        for i in range(4):   # light through cracks in the flank
            p = v(s * 0.34 - s * i * 0.012, q.H + 0.06 - i * 0.02, q.fz + 0.04 - i * 0.16)
            m.add(tube([p + v(-s * 0.012, 0.08, 0.03), p + v(s * 0.014, 0, 0), p + v(-s * 0.02, -0.09, -0.05)], [0.004, 0.016, 0.003], 5, 4), 'chest' if i < 3 else 'hips', 'glow')
    for i in range(6):   # neck crest
        t = i / 5
        p = nb + (h - nb) * t + v(0, 0.14 - 0.02 * t, -0.08)
        m.spike('neck', 'back' if i % 2 else 'glow', p, p + v(0, 0.2 - 0.05 * t, -0.19), 0.055, flat=0.4, steps=3, bend=(0, 0.04, 0))
    q.spine_row('back', n=10, h=0.3, r=0.065, lean=0.7, z1=q.hz - 0.1, lift=0.3)
    q.tail('skin', length=1.9, r=0.2, droop=0.34, bushy=0.85)
    for i in range(9):
        a, b = q.tail_pts[1], q.tail_pts[3]
        p = a + (b - a) * (i / 9) + v(0, 0.12 - i * 0.01, 0)
        m.spike('tail2' if i < 5 else 'tail3', 'back' if i % 2 else 'glow', p, p + v(0, 0.19 - i * 0.012, -0.15), 0.042 - i * 0.002)
    end = q.tail_pts[3]
    for s in (-1, 1):
        m.add(tube([end, end + v(s * 0.2, 0.02, -0.14), end + v(s * 0.06, 0.02, -0.38)], [0.04, 0.045, 0.002], 5, 4, flat=0.25), 'tail3', 'memb')
    wings.bat(m, (0.28, q.H + 0.34, q.fz - 0.02), (1.0, q.H + 0.96, -0.12), (1.56, q.H + 1.3, 0.06), [(2.8, q.H + 1.14, -0.2), (2.54, q.H + 0.44, -0.62), (1.84, q.H + 0.02, -0.84), (1.06, q.H - 0.06, -0.9)], (0.24, q.H + 0.14, -0.5), ('back', 'memb', 'ivory'), r=0.065)
    m.disp(lambda p: (noise(p, 24) - 0.5) * 0.022)
    moves.quad(m, speed=0.75, stride=0.34)
    return m
