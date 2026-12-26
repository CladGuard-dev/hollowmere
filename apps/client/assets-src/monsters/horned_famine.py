"""Horned Famine: a starved giant bear with bull's horns, every rib showing, hide the colour of dry clay."""
import moves
from bodies import Quad, lock
from kit import Model, noise, tube, v


def model():
    m = Model('horned_famine', voxel=0.016, tris=5600, seed=63)
    m.height = 3.1
    m.mat('fur', 0x070403, 0x1c120b, 0x3a2a1c, 'fur', flow=(0, -0.7, -1))
    m.mat('dark', 0x040201, 0x100a06, 0x24180f, 'fur', flow=(0, -0.8, -0.6))
    m.mat('skin', 0x0e0806, 0x2c1d14, 0x543c2c, 'leather')
    m.mat('rib', 0x241a12, 0x66523e, 0xa89478, 'horn')
    m.mat('horn', 0x1c140a, 0x64523a, 0xc0ac84, 'horn')
    q = Quad(m, tall=1.14, girth=0.9, long=1.08, wide=1.1, chest=1.26, rump=0.72, hump=1.5, neck=0.9, lift=-0.04, leg=1.3, coat='fur', back='dark', under='skin', limb='dark')
    q.skull(k=1.12, muzzle=0.3, thick=0.92, top='dark', jaw=1.2, brow=1.5, cheek=0.7, gape=0.02)
    q.ears('dark', h=0.14, w=0.06, spread=0.12)
    H, h = q.H, q.head
    for s in (-1, 1):
        m.add(tube([h + v(s * 0.1, 0.12, -0.02), h + v(s * 0.34, 0.2, -0.04), h + v(s * 0.5, 0.36, 0.08), h + v(s * 0.46, 0.54, 0.24)], [0.085, 0.064, 0.038, 0.002], 9, 6), 'head', 'horn')
        for i in range(6):   # ribs, standing out of the hide
            z = q.fz + 0.1 - i * 0.092
            top = v(s * 0.23, H + 0.19 - i * 0.012, z)
            m.add(tube([top, top + v(s * 0.1 - s * i * 0.008, -0.16, -0.025), top + v(s * 0.01, -0.36 + i * 0.022, -0.035)], [0.018, 0.024, 0.01], 5, 5), 'chest' if i < 5 else 'hips', 'rib')
    for i in range(36):   # mangy tufts
        a, z = -1.3 + (i % 6) * 0.52, q.fz + 0.16 - (i // 6) * 0.12
        import math
        p = v(math.sin(a) * 0.2, H + 0.08 + abs(math.cos(a)) * 0.22, z)
        lock(m, 'chest' if z > q.hz * 0.45 else 'hips', 'dark' if i % 3 else 'fur', p, (math.sin(a) * 0.3, -0.5, -1), 0.17, 0.04)
    q.spine_row('horn', n=8, h=0.13, r=0.035, lean=0.6, z1=q.hz, lift=0.28)
    q.tail('fur', length=0.2, r=0.07, tip=0.03)
    m.disp(lambda p: (noise(p, 24) - 0.5) * 0.022)
    moves.quad(m, 'bite', speed=0.8, stride=0.4)
    return m
