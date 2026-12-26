"""Ancient wyrm: older than the village. A long grey-green serpent-backed beast that carries its head high, with
great swept horns, a beard of moss, a broken sail down its spine and stones grown into its hide."""
import math

import moves
from bodies import Quad, weed
from kit import Model, noise, sheet, tube, v


def model():
    m = Model('ancient_wyrm', voxel=0.014, tris=8200, tex=1024, seed=41)
    m.height = 3.9
    m.mat('skin', 0x07090a, 0x222a22, 0x50584a, 'leather', mottle=0x141008)
    m.mat('back', 0x040506, 0x12170f, 0x2e3626, 'leather')
    m.mat('belly', 0x1a1610, 0x514836, 0x8a7e62, 'horn')
    m.mat('horn', 0x181208, 0x5a5038, 0xa89c7c, 'horn')
    m.mat('sail', 0x120604, 0x3e160c, 0x74361c, 'cloth', mottle=0x140a04)
    m.mat('moss', 0x060a02, 0x1c2a0a, 0x445420, 'fur', flow=(0, -1, 0))
    m.mat('stone', 0x100e0c, 0x3a362e, 0x726c5e, 'leather')
    m.mat('eye', 0x7a5200, 0xf0b818, 0xffe890, 'skin', glow=1.0)
    q = Quad(m, tall=0.66, girth=1.0, long=1.6, wide=1.08, chest=1.2, rump=0.9, hump=0.6, neck=1.75, lift=0.42, leg=1.15, sprawl=0.18, coat='skin', back='back', under='belly', hock=False)
    q.skull(k=1.2, muzzle=0.46, thick=0.95, top='back', nose='back', jaw=1.15, brow=1.9, cheek=0.95)
    h = q.head
    for s in (-1, 1):   # two pairs of swept horns, and spurs on the cheeks
        m.add(tube([h + v(s * 0.1, 0.14, 0.02), h + v(s * 0.24, 0.32, -0.16), h + v(s * 0.34, 0.4, -0.42), h + v(s * 0.3, 0.55, -0.62)], [0.085, 0.062, 0.038, 0.002], 8, 6), 'head', 'horn')
        m.add(tube([h + v(s * 0.14, 0.04, -0.02), h + v(s * 0.34, 0.08, -0.18), h + v(s * 0.42, 0.18, -0.34)], [0.055, 0.032, 0.002], 7, 5), 'head', 'horn')
        for i in range(3):
            a = h + v(s * (0.14 - i * 0.008), -0.08 - i * 0.02, 0.06 + i * 0.07)
            m.spike('head', 'horn', a, a + v(s * 0.11, -0.02, -0.1), 0.024)
        # long whiskers
        m.add(tube([q.tip + v(s * 0.05, 0.0, -0.02), q.tip + v(s * 0.26, -0.08, -0.1), q.tip + v(s * 0.34, -0.3, -0.22), q.tip + v(s * 0.3, -0.5, -0.24)], [0.016, 0.011, 0.007, 0.001], 4, 4), 'head', 'belly')
    for i in range(11):   # the old beard of moss
        x = ((i * 0.618) % 1 - 0.5) * 0.18
        weed(m, 'jaw', 'moss', h + v(x, -0.19, 0.08 + (i % 4) * 0.08), 0.24 + (i % 3) * 0.09, w=0.03)
    nb = v(0, q.H + 0.13, q.fz + 0.18)
    for i in range(6):   # spines up the neck
        p = nb + (h - nb) * (i / 6) + v(0, 0.14, -0.08)
        m.spike('neck', 'horn', p, p + v(0, 0.2, -0.13), 0.04)
    for i in range(9):   # the sail: rags of skin between long spines
        z = q.fz + 0.08 - i * 0.14
        hgt = 0.2 + 0.36 * math.sin((i + 0.8) / 10 * math.pi)
        bone = 'chest' if z > q.hz * 0.45 else 'hips'
        base = v(0, q.H + 0.2, z)
        tip = base + v(0, hgt, -0.16)
        m.add(tube([base, base + v(0, hgt * 0.6, -0.05), tip], [0.035, 0.022, 0.002], 6, 4), bone, 'horn')
        if i < 8 and i != 4:
            m.add(sheet([[base, base + v(0, 0, -0.13)], [tip + v(0, -hgt * 0.14, 0.02), base + v(0, hgt * (0.45 if i % 2 else 0.68), -0.2)]]), bone, 'sail')
    for i, (x, z) in enumerate(((0.19, 0.18), (-0.21, 0.0), (0.17, -0.24), (-0.14, -0.52), (0.19, -0.64), (-0.2, 0.26))):
        bone = 'chest' if z > q.hz * 0.45 else 'hips'
        m.blob(bone, 'moss', (x, q.H + 0.2, z), (0.11, 0.055, 0.12), k=0.03)
        m.blob(bone, 'stone', (x * 1.22, q.H + 0.22, z - 0.04), (0.07, 0.065, 0.075), k=0.006)
    q.tail('skin', length=2.3, r=0.17, droop=0.5, bushy=0.82)
    for i in range(12):
        a, b = q.tail_pts[0], q.tail_pts[3]
        p = a + (b - a) * (i / 13) + v(0, 0.13 - i * 0.008, 0)
        bone = 'tail1' if i < 4 else 'tail2' if i < 8 else 'tail3'
        m.spike(bone, 'horn', p, p + v(0, 0.19 - i * 0.012, -0.13), 0.04 - i * 0.0022)
    end = q.tail_pts[3]   # a bone club at the end
    for d in ((0.16, 0.06, -0.08), (-0.16, 0.06, -0.08), (0.0, 0.17, -0.1), (0.0, -0.02, -0.22)):
        m.spike('tail3', 'horn', end, end + v(*d), 0.045)
    m.disp(lambda p: (noise(p, 26) - 0.5) * 0.02)
    moves.quad(m, speed=0.65, stride=0.34, sprawl=0.7)
    return m
