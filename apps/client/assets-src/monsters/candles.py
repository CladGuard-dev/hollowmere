"""A lit candle stub, for Palehythe's wax-bound things."""
from kit import tube, v


def mats(m):
    m.mat('wax', 0x4a3c1c, 0xa89464, 0xdcd0a4, 'wax', mottle=0x6a4818)
    m.mat('flame', 0xc04a00, 0xffa028, 0xffe890, 'skin', glow=1.0)


def candle(m, bone, at, h, r=0.03):
    at = v(at)
    top = at + v(0, h, 0)
    m.add(tube([at, at + v(0, h * 0.5, 0), top], [r * 1.35, r, r * 1.05], 8, 2), bone, 'wax')
    for i in range(3):   # runs of wax down the side
        d = v(r * (1 if i == 0 else -0.6), 0, r * (0 if i == 0 else 0.8 * (1 if i == 1 else -1)))
        m.add(tube([top + d, top + d * 1.25 + v(0, -h * (0.35 + 0.18 * i), 0)], [r * 0.34, r * 0.22], 4, 1), bone, 'wax')
    m.add(tube([top, top + v(0, r * 0.7, 0)], [r * 0.12, r * 0.1], 3, 1), bone, 'black')
    f = top + v(0, r * 0.9, 0)
    m.add(tube([f, f + v(0, r * 1.2, 0), f + v(r * 0.25, r * 4.2, 0)], [r * 0.35, r * 0.75, 0.002], 6, 4), bone, 'flame')
