"""Pumice scribe: hunched at its work for a very long time: hood, apron, a curved blade and a lump of pumice."""
import moves
from bodies import Biped, eyes, loop
from kit import Model, noise, tube, v


def model():
    m = Model('pumice_scribe', voxel=0.011, tris=5200, seed=77)
    m.height = 1.72
    m.mat('skin', 0x26221a, 0x767060, 0xaea690, 'wax', mottle=0x3c2c22)
    m.mat('robe', 0x0c0a08, 0x2a241e, 0x584c40, 'cloth')
    m.mat('apron', 0x1a1008, 0x503a26, 0x8c6c48, 'leather', mottle=0x1c0c06)
    m.mat('page', 0x3c3624, 0x968c68, 0xd0c69e, 'wax')
    m.mat('pumice', 0x2a2822, 0x767266, 0xb4b0a0, 'leather')
    m.mat('brass', 0x1c1404, 0x5c4a1c, 0xac9048, 'horn')
    m.mat('eye', 0x4a8a70, 0xc8e8d8, 0xf4fff8, 'skin', glow=0.8)
    b = Biped(m, hunch=0.46, broad=0.9, chest=0.9, waist=0.8, arm=0.82, reach=1.12, hand=1.3, leg=0.82, head=1.0, torso='robe', upper='robe', fore='skin', legs='robe', boot='robe')
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=0.94, gap=0.043, brow=1.1, jaw=0.85, eye='eye')
    for s in (-1, 1):   # thick round spectacles
        loop(m, 'head', 'brass', (s * 0.042, y + 0.012, z + 0.122), 0.03, 0.002, 0.007, n=13)
        pts = [v(s * 0.042 + 0.03 * __import__('math').cos(a), y + 0.012 + 0.03 * __import__('math').sin(a), z + 0.125) for a in [i / 12 * 6.2832 for i in range(13)]]
        m.add(tube(pts, [0.007] * 13, 4, 1), 'head', 'brass')
    b.hood('robe', deep=0.035)
    b.skirt('robe', hem=0.14, ragged=0.08, flare=1.5)
    b.tabard('apron', hem=0.34, w=0.12, ragged=False)
    b.belt('strap', r=0.026)
    for i in range(3):   # rolled pages tucked in his belt
        x = 0.14 + i * 0.035
        m.add(tube([(x, 0.98, 0.13 - i * 0.04), (x + 0.04, 0.72, 0.17 - i * 0.04)], [0.026, 0.024], 7, 1), 'hips', 'page')
    g = b.grip('R')
    m.add(tube([g + v(0, 0, -0.06), g + v(0, 0, 0.07)], [0.02, 0.02], 6, 1), 'handR', 'strap')
    m.add(tube([g + v(0, 0, 0.07), g + v(-0.015, 0.03, 0.2), g + v(-0.08, 0.02, 0.3), g + v(-0.17, -0.04, 0.33)], [0.02, 0.042, 0.035, 0.002], 6, 5, flat=0.22), 'handR', 'steel')
    g = b.grip('L')
    for dx, dy, dz, r in ((0, -0.02, 0.01, 0.065), (0.04, 0.01, 0.03, 0.045), (-0.03, -0.03, 0.04, 0.04)):
        c = g + v(dx, dy, dz)
        m.add(tube([c + v(0, -r, 0), c + v(0, -r * 0.6, 0), c, c + v(0, r * 0.6, 0), c + v(0, r, 0)], [0.006, r * 0.82, r, r * 0.75, 0.004], 8, 1), 'handL', 'pumice')
    m.disp(lambda p: (noise(p, 30) - 0.5) * 0.008)
    moves.biped(m, 'blade', stoop=0.12, speed=0.9, stride=0.34)
    return m
