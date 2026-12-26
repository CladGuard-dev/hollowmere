"""Old Sallow, the Guild Knife: hooded, stooped, a long knife in each hand and a row of them across the chest."""
import moves
from bodies import Biped
from kit import Model, noise, tube, v


def model():
    m = Model('guild_knife', voxel=0.012, tris=5000, seed=66)
    m.height = 2.95
    m.mat('skin', 0x2a140a, 0x80543a, 0xbc8c68, 'skin')
    m.mat('leather', 0x040503, 0x121810, 0x2c3420, 'leather')
    m.mat('hood', 0x040602, 0x101808, 0x2c381c, 'cloth')
    m.mat('cloak', 0x03060e, 0x10203c, 0x28446c, 'cloth')
    m.mat('leg', 0x060504, 0x1a1612, 0x44382c, 'cloth')
    m.mat('boot', 0x050302, 0x180e06, 0x402c18, 'leather')
    m.mat('beard', 0x1c1814, 0x5c544a, 0xa49c90, 'fur', flow=(0, -1, 0))
    m.mat('eye', 0x5a4a10, 0xd0b840, 0xfff0b0, 'skin', glow=0.6)
    b = Biped(m, hunch=0.2, broad=1.06, chest=1.0, waist=0.9, arm=1.0, hand=1.15, leg=1.0, head=1.08, torso='leather', upper='leather', fore='leather', legs='leg', boot='boot', claws=False)
    y, z, f = b.hy, b.hz, b.fwd
    b.face(k=1.04, gap=0.04, brow=1.35, jaw=1.05, eye='eye')
    # the cloth over mouth and nose
    m.blob('head', 'hood', (0, y - 0.085, z + 0.045), (0.1, 0.075, 0.095), k=0.012)
    m.add(tube([(-0.11, y - 0.035, z + 0.04), (0, y - 0.04, z + 0.15), (0.11, y - 0.035, z + 0.04)], [0.02, 0.028, 0.02], 6, 5, flat=0.5), 'head', 'hood')
    b.hood('hood', deep=0.02)
    b.cloak('cloak', length=0.3, w=0.3, ragged=0.16)
    b.skirt('leather', hem=0.56, ragged=0.1, flare=1.3)
    b.belt('strap', r=0.032)
    for side in 'LR':
        b.forearm_guard('strap', side, 0.064)
        g = b.grip(side)
        d = v(0, -0.12, 0.99)
        m.add(tube([g - d * 0.09, g + d * 0.05], [0.022, 0.022], 6, 1), f'hand{side}', 'strap')
        m.add(tube([g + d * 0.05 + v(-0.07, 0, 0), g + d * 0.06, g + d * 0.05 + v(0.07, 0, 0)], [0.012, 0.022, 0.012], 5, 2), f'hand{side}', 'brass' if 'brass' in m.mats else 'iron')
        s = -1 if side == 'L' else 1
        m.add(tube([g + d * 0.07, g + d * 0.32 + v(s * 0.012, -0.012, 0), g + d * 0.56 + v(s * 0.035, 0.02, 0)], [0.036, 0.03, 0.002], 6, 5, flat=0.22), f'hand{side}', 'steel')
    for i in range(6):   # throwing knives across the chest
        u = i / 5
        p = v(-0.15 + u * 0.3, 1.42 - u * 0.34, 0)
        p[2] = f(p[1]) + 0.175
        m.add(tube([p + v(-0.035, 0.05, 0), p], [0.014, 0.016], 6, 1), 'chest', 'bone')
        m.add(tube([p, p + v(0.045, -0.065, 0)], [0.022, 0.001], 5, 2, flat=0.25), 'chest', 'steel')
    m.add(tube([(-0.19, 1.47, f(1.47) + 0.13), (0, 1.25, f(1.25) + 0.165), (0.18, 1.04, f(1.04) + 0.13)], [0.02, 0.02, 0.02], 5, 4, flat=0.4), 'chest', 'strap')
    m.disp(lambda p: (noise(p, 30) - 0.5) * 0.008)
    moves.biped(m, 'claw', stoop=0.16, speed=1.15, stride=0.48)
    return m
