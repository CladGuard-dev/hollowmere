"""Blank townsman: a man in a long buttoned coat and a hat, with a smooth blank where his face should be."""
import moves
from bodies import Biped, loop
from kit import Model, noise, tube, v


def model():
    m = Model('blank_townsman', voxel=0.011, tris=5200, seed=75)
    m.height = 2.02
    m.mat('blank', 0x3c362a, 0x968e78, 0xd0c8ae, 'wax')
    m.mat('coat', 0x08080a, 0x222028, 0x4c4854, 'cloth')
    m.mat('cuff', 0x140c08, 0x3c281e, 0x70503c, 'cloth')
    m.mat('black', 0x030304, 0x0e0d10, 0x282630, 'cloth')
    m.mat('brass', 0x1c1404, 0x5c4a1c, 0xac9048, 'horn')
    b = Biped(m, hunch=0.05, broad=0.96, chest=0.92, waist=0.82, arm=0.86, hand=1.0, leg=0.9, head=1.0, skin='blank', torso='coat', upper='coat', fore='coat', legs='black', boot='black', claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    m.blob('head', 'blank', (0, y + 0.0, z + 0.0), (0.105, 0.14, 0.11), k=0.03)
    m.blob('head', 'blank', (0, y - 0.07, z + 0.02), (0.075, 0.075, 0.08), k=0.04)
    for s in (-1, 1):   # where the eyes were
        m.cut((s * 0.042, y + 0.005, z + 0.125), 0.02, k=0.02)
    loop(m, 'head', 'black', (0, y + 0.095, z - 0.01), 0.17, 0.175, 0.016)
    loop(m, 'head', 'black', (0, y + 0.092, z - 0.01), 0.135, 0.14, 0.018)
    m.add(tube([(0, y + 0.085, z - 0.01), (0, y + 0.12, z - 0.01), (0, y + 0.25, z - 0.025), (0, y + 0.265, z - 0.025)], [0.112, 0.108, 0.094, 0.04], 14, 2), 'head', 'black')
    loop(m, 'head', 'cuff', (0, y + 0.125, z - 0.012), 0.106, 0.11, 0.012)
    b.skirt('coat', hem=0.46, ragged=0.025, flare=1.4, top=1.0)
    for s in (-1, 1):   # lapels
        m.add(tube([(s * 0.05, 1.5, f(1.5) + 0.11), (s * 0.085, 1.36, f(1.36) + 0.17), (s * 0.015, 1.14, f(1.14) + 0.15)], [0.012, 0.04, 0.006], 5, 4, flat=0.3), 'chest', 'cuff')
    for i in range(5):
        yy = 0.82 + i * 0.13
        bone, z_ = ('chest', f(yy) + (0.17 if yy > 1.1 else 0.15)) if yy > 1.0 else ('hips', 0.175 - (yy - 0.82) * 0.1)
        m.add(tube([(0, yy, z_), (0, yy, z_ + 0.014)], [0.018, 0.012], 8, 1), bone, 'brass')
    b.belt('black', y=0.99, rx=0.17, rz=0.14, r=0.02, buckle=None)
    for side in 'LR':
        b.wraps('cuff', f'armL{side}', b.wrist[side] + v(0, 0.06, -0.018), b.wrist[side], 0.044, turns=3)
    m.disp(lambda p: (noise(p, 30) - 0.5) * 0.005)
    moves.biped(m, 'claw', stoop=0.03, speed=0.85, stride=0.36)
    return m
