"""The Stone Warden: an old colossus of dark stone, moss on its shoulders, a stolen ember caged in its chest."""
import math

from kit import tube, v
from quarry_golem import model as golem


def model():
    m = golem('warden', height=2.8, rock=((0x0c0a08, 0x413c36, 0x7e766a), (0x070605, 0x24201c, 0x4e4842)), seam=(0x8a2400, 0xff6a14, 0xffd070), seed=59, tris=6200, tex=1024)
    m.mat('moss', 0x060a02, 0x2c3a14, 0x667a30, 'fur', flow=(0, -1, 0))
    for i in range(13):
        a = i * 2.4
        m.blob('chest', 'moss', (math.cos(a) * 0.42, 1.54 - (i % 3) * 0.04 - abs(math.cos(a)) * 0.05, -0.1 + math.sin(a) * 0.2), (0.11, 0.045, 0.1), k=0.02)
    for x, z, h in ((-0.28, -0.24, 0.45), (0.22, -0.3, 0.34), (0.0, -0.3, 0.58)):
        m.add(tube([(x, 1.4, z), (x * 1.15, 1.4 + h * 0.6, z - 0.06), (x * 1.25, 1.4 + h, z - 0.14)], [0.11, 0.075, 0.008], 6, 2), 'chest', 'dark')
    m.cut((0, 1.14, 0.34), 0.15, k=0.03, mat='black')
    m.add(tube([(0, 1.06, 0.19), (0, 1.12, 0.22), (0, 1.2, 0.19)], [0.02, 0.1, 0.008], 10, 4), 'chest', 'eye')
    for i in range(-2, 3):
        m.add(tube([(i * 0.07, 0.99, 0.27), (i * 0.078, 1.14, 0.33), (i * 0.07, 1.29, 0.27)], [0.018, 0.022, 0.018], 5, 4), 'chest', 'dark')
    return m
