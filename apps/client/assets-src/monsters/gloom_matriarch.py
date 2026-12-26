"""Gloom matriarch: an old blood-dark wyvern, ragged with brass buttons from the watch she ate."""
import wyvern
from kit import Mat, tube, v


def model():
    m = wyvern.model()
    m.name, m.height = 'gloom_matriarch', 4.2
    for name, args, kw in (('skin', (0x0c0303, 0x381210, 0x70302a, 'leather'), {'mottle': 0x180806}), ('back', (0x060202, 0x1c0908, 0x421a16, 'leather'), {}),
                           ('belly', (0x1e140c, 0x5c4228, 0x9c7a50, 'horn'), {}), ('memb', (0x0e0303, 0x34100e, 0x682420, 'cloth'), {'mottle': 0x1a0606}),
                           ('eye', (0x7a1a00, 0xff5a18, 0xffc080, 'skin'), {'glow': 1.0})):
        m.matlist[m.mats[name]] = Mat(*args, **kw)
    m.mat('brass', 0x2a1c04, 0x8a681c, 0xe0c060, 'horn')
    head = v(0, 2.0, 0.78)
    for s in (-1, 1):
        m.add(tube([head + v(s * 0.1, 0.1, -0.04), head + v(s * 0.3, 0.3, -0.2), head + v(s * 0.34, 0.54, -0.14), head + v(s * 0.28, 0.66, 0.04)], [0.06, 0.042, 0.026, 0.002], 8, 6), 'head', 'claw')
        for i in range(3):
            m.add(tube([head + v(s * 0.05, -0.16, 0.06 + i * 0.08), head + v(s * 0.07, -0.3 - i * 0.02, 0.04 + i * 0.08)], [0.015, 0.001], 4, 2), 'jaw', 'back')
    for i in range(14):   # buttons caught in her hide
        x, y, z = ((i % 5) - 2) * 0.085, 1.22 - (i // 5) * 0.11, 0.42 - (i // 5) * 0.05 - abs((i % 5) - 2) * 0.04
        m.add(tube([(x, y, z), (x * 1.04, y, z + 0.028)], [0.03, 0.022], 8, 1), 'chest', 'brass')
    return m
