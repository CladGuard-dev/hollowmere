"""Ancient wyrm: a basilisk older than the village, moss-backed and yellow-crested, the length of a house."""
import basilisk
from kit import tube, v


def model():
    m = basilisk.model('ancient_wyrm', colours=((0x0a0c02, 0x262c0c, 0x505820), (0x060702, 0x14180a, 0x30361a), (0x1c1808, 0x5a4c22, 0x94824a)), height=2.35, spikes='bone')
    m.mat('moss', 0x060a02, 0x1c2a0a, 0x445420, 'fur', flow=(0, -1, 0))
    m.mat('stone', 0x12100c, 0x423e34, 0x7c7666, 'leather')
    m.target = 5600
    m.tex = 768
    H = m.bones['hips'][1][1] + 0.05
    for i, (x, z) in enumerate(((0.12, 0.2), (-0.14, 0.02), (0.1, -0.2), (-0.08, -0.38), (0.14, -0.46), (-0.15, 0.24))):
        bone = 'chest' if z > -0.2 else 'hips'
        m.blob(bone, 'moss', (x, H + 0.2, z), (0.1, 0.05, 0.11), k=0.03)
        m.blob(bone, 'stone', (x * 1.25, H + 0.22, z - 0.04), (0.055, 0.05, 0.06), k=0.006)
    head = m.bones['head'][1]
    for s in (-1, 1):
        m.add(tube([head + v(s * 0.09, 0.12, -0.02), head + v(s * 0.22, 0.26, -0.18), head + v(s * 0.24, 0.3, -0.4)], [0.05, 0.03, 0.002], 7, 5), 'head', 'bone')
        for i in range(4):
            m.add(tube([head + v(s * 0.08, -0.12, 0.04 + i * 0.05), head + v(s * 0.1, -0.24 - (i % 2) * 0.05, 0.03 + i * 0.05)], [0.013, 0.001], 3, 2), 'jaw', 'moss')
    return m
