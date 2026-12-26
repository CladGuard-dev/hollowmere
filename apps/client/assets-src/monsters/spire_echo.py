"""Spire echo: what is left of the archmage: a horned violet shade, taller than a door, still speaking."""
import wraith
from kit import Mat, tube, v


def model():
    m = wraith.model('spire_echo', height=4.15)
    for name, args, kw in (('cloth', (0x080312, 0x241048, 0x503080, 'cloth'), {}), ('rag', (0x0e0620, 0x341c64, 0x6c4aa8, 'cloth'), {}),
                           ('skin', (0x2a2436, 0x6c6488, 0xb4acd0, 'wax'), {}), ('glow', (0x4a20b0, 0xa078ff, 0xe8dcff, 'skin'), {'glow': 1.0}),
                           ('eye', (0x4a20b0, 0xb090ff, 0xf4ecff, 'skin'), {'glow': 1.0})):
        m.matlist[m.mats[name]] = Mat(*args, **kw)
    hy = m.bones['head'][1]
    y, z = hy[1] + 0.11, hy[2] + 0.02
    for s in (-1, 1):
        m.add(tube([(s * 0.1, y + 0.1, z), (s * 0.24, y + 0.2, z - 0.04), (s * 0.29, y + 0.36, z + 0.03), (s * 0.22, y + 0.46, z + 0.12)], [0.042, 0.03, 0.018, 0.002], 7, 5), 'head', 'bone')
    for i in range(7):   # the last words, still circling
        import math
        a = i / 7 * 6.283
        p = v(math.cos(a) * 0.5, 1.2 + math.sin(a * 2) * 0.16, math.sin(a) * 0.4)
        m.add(tube([p + v(0, -0.05, 0), p, p + v(0.012, 0.055, 0)], [0.002, 0.02, 0.002], 4, 2), 'chest', 'glow')
        m.add(tube([p + v(-0.025, 0.012, 0), p + v(0.03, -0.004, 0)], [0.004, 0.004], 4, 1), 'chest', 'glow')
    return m
