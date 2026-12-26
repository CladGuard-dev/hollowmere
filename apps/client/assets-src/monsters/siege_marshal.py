"""The Flayed Marshal: a soldier with the skin off him, in what is left of his plate, a notched greatsword in hand."""
import moves
from bodies import Biped
from kit import Model, noise, tube, v


def model():
    m = Model('siege_marshal', voxel=0.012, tris=6000, seed=69)
    m.height = 3.6
    m.crisp = True
    m.mat('skin', 0x1a0404, 0x641a16, 0xa84438, 'skin', mottle=0x2c0a10)
    m.mat('sinew', 0x4a241c, 0xa86454, 0xdcac98, 'skin')
    m.mat('leg', 0x0e0302, 0x36100c, 0x6c2c20, 'leather')
    m.mat('tabard', 0x100202, 0x42100e, 0x7c2820, 'cloth')
    m.mat('plate', 0x0c0e10, 0x363a40, 0x848a92, 'leather', mottle=0x2a1408)
    m.mat('blade', 0x20242a, 0x767e88, 0xd0d8e0, 'metal')
    m.mat('rust', 0x140704, 0x48220e, 0x8a4c24, 'leather')
    m.mat('eye', 0x8a5a00, 0xffb040, 0xffe8a8, 'skin', glow=1.0)
    b = Biped(m, hunch=0.14, broad=1.2, chest=1.1, waist=0.9, arm=1.12, hand=1.2, leg=1.08, head=1.05, torso='skin', upper='skin', fore='skin', legs='leg', boot='plate', claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=1.04, gap=0.042, brow=1.2, nose=False, jaw=1.15, eye='eye')
    m.blob('head', 'plate', (0.035, y + 0.085, z - 0.025), (0.09, 0.07, 0.115), k=0.006)
    m.add(tube([(0.075, y + 0.12, z), (0.16, y + 0.2, z - 0.02), (0.2, y + 0.3, z - 0.05)], [0.03, 0.018, 0.001], 6, 3), 'head', 'rust')
    for i in range(4):   # ribs on the bare side, sinews over them
        yy = 1.34 - i * 0.065
        m.add(tube([(-0.01, yy, f(yy) + 0.16), (-0.12, yy - 0.01, f(yy) + 0.15), (-0.22, yy + 0.03, f(yy) + 0.05)], [0.016, 0.015, 0.006], 6, 5), 'chest', 'bone')
    for a, c in (((-0.12, 1.47), (-0.04, 1.34)), ((0.02, 1.15), (0.08, 1.02)), ((-0.15, 1.12), (-0.09, 1.0))):
        m.add(tube([(a[0], a[1], f(a[1]) + 0.165), (c[0], c[1], f(c[1]) + 0.15)], [0.012, 0.007], 5, 3), 'chest', 'sinew')
    # half a breastplate on the other side, one great pauldron
    m.blob('chest', 'plate', (0.11, 1.31, f(1.31) + 0.085), (0.13, 0.16, 0.07), k=0.006)
    m.blob('chest', 'plate', (0.09, 1.14, f(1.14) + 0.07), (0.1, 0.09, 0.055), k=0.006)
    sh = b.shoulder['R']
    m.blob('armUR', 'plate', sh + v(0.04, 0.05, 0), (0.17, 0.12, 0.15), k=0.01)
    for dz in (-0.06, 0.05):
        m.add(tube([sh + v(0.08, 0.13, dz), sh + v(0.17, 0.26, dz), sh + v(0.2, 0.36, dz)], [0.03, 0.018, 0.001], 6, 3), 'armUR', 'rust')
    b.belt('strap', r=0.038)
    b.tabard('tabard', hem=0.48, w=0.11)
    for side in 'LR':
        b.forearm_guard('plate', side, 0.075) if side == 'R' else b.wraps('tabard', 'armLL', b.shoulder['L'] + v(-0.09, -0.34, -0.02), b.wrist['L'], 0.058, turns=4)
    # the greatsword
    g = b.grip('R')
    d = v(0, 0.36, 0.93)
    up = v(0, 0.93, -0.36)
    m.add(tube([g - d * 0.2, g + d * 0.09], [0.026, 0.026], 6, 1), 'handR', 'strap')
    m.add(tube([g - d * 0.25, g - d * 0.2], [0.045, 0.03], 7, 1), 'handR', 'rust')
    c = g + d * 0.11
    m.add(tube([c + v(-0.17, 0, 0), c, c + v(0.17, 0, 0)], [0.016, 0.038, 0.016], 6, 2), 'handR', 'rust')
    m.add(tube([c, c + d * 0.45, c + d * 0.62 - up * 0.03, c + d * 0.7, c + d * 1.0, c + d * 1.18 + up * 0.05], [0.1, 0.105, 0.065, 0.098, 0.074, 0.002], 6, 4, flat=0.16), 'handR', 'blade')
    for i in range(9):   # saw teeth down the cutting edge
        p = c + d * (0.1 + i * 0.11) - up * 0.012
        m.spike('handR', 'blade', p, p - up * 0.085 + d * 0.06, 0.042, sides=4, flat=0.3)
    m.add(tube([c + d * 0.05, c + d * 0.95], [0.02, 0.01], 4, 1, flat=1.0), 'handR', 'tabard')
    m.disp(lambda p: (noise(p, 34, (1, 0.35, 1)) - 0.5) * 0.016)
    moves.biped(m, 'blade', stoop=0.1, speed=0.8, stride=0.36, heavy=1.2)
    return m
