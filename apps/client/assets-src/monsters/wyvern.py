"""Wyvern: a rust-red two-legged drake with torn leather wings, a swan neck and a barbed tail."""
import math

import moves
import wings
from bodies import SIDES, common, eyes, fangs
from kit import Model, keys, noise, tube, v, wave


def clips(m):
    def legs(p, a=0.0, b=0.0):
        for s, side in SIDES:
            moves.add(p, 'thigh' + side, a), moves.add(p, 'shin' + side, b)

    def wing(p, up, tip, fore=0.0):
        for s, side in SIDES:
            moves.add(p, 'wing' + side, 0, -s * fore, s * up), moves.add(p, 'tip' + side, 0, -s * fore, s * tip)

    def tail(p, t, k=1.0):
        for i in (1, 2, 3):
            moves.add(p, f'tail{i}', 0, k * (0.1 + 0.08 * i) * wave(t, 1, -0.18 * i))

    def idle(t):
        b = wave(t)
        p = {'@chest': (0, 0.012 * b, 0), 'neck': (0.08 * wave(t, 1, 0.2), 0.14 * wave(t, 1, 0.5), 0), 'head': (0.06 * wave(t, 1, 0.35), 0.16 * wave(t, 1, 0.65), 0),
             'jaw': (0.06 + 0.1 * max(0, wave(t, 2)), 0, 0)}
        wing(p, 0.1 * b, 0.12 * wave(t, 1, -0.2))
        tail(p, t)
        return p

    def walk(t):
        p = {'@hips': (0, 0.05 * abs(wave(t, 1, 0.25)) - 0.03, 0), 'hips': (0, 0.1 * wave(t), 0.06 * wave(t)),
             'chest': (0.04 * wave(t, 2), -0.08 * wave(t), 0), 'neck': (0.1 * wave(t, 2, 0.15), 0.06 * wave(t), 0), 'head': (-0.08 * wave(t, 2, 0.25), 0, 0)}
        for s, side in SIDES:
            off = 0.0 if side == 'L' else 0.5
            swing, lift = wave(t, 1, off), max(0.0, wave(t, 1, off + 0.25))
            p['thigh' + side] = (-0.5 * swing - 0.25 * lift, 0, 0)
            p['shin' + side] = (0.8 * lift, 0, 0)
            p['foot' + side] = (-0.3 * lift + 0.2 * swing, 0, 0)
        wing(p, 0.14 * wave(t, 2), 0.18 * wave(t, 2, -0.2))
        tail(p, t, 1.6)
        return p

    def bite(t):   # draw the neck back like a snake, then drive the head down
        back, hit = moves.beats(t)
        p = {'@root': (0, 0, -0.1 * back + 0.14 * hit), 'chest': (-0.15 * back + 0.25 * hit, 0, 0), 'neck': (-0.55 * back + 0.62 * hit, 0, 0),
             'head': (-0.1 * back - 0.25 * hit, 0.2 * wave(t, 2) * hit, 0), 'jaw': (keys(t, (0, 0.1), (0.2, 1.0), (0.33, 0.05), (0.5, 0.35), (1, 0.1)), 0, 0)}
        wing(p, 0.75 * back - 0.25 * hit, 0.5 * back, 0.2 * hit)
        legs(p, -0.2 * hit, 0.3 * back)
        tail(p, t, 2.0)
        return p

    def buffet(t):   # rear up and bring both wings round
        back, hit = moves.beats(t)
        p = {'@root': (0, 0.1 * back, 0.08 * hit), 'chest': (-0.4 * back + 0.05 * hit, 0, 0), 'neck': (0.15 * back + 0.25 * hit, 0, 0),
             'head': (0.1 * back, 0, 0), 'jaw': (0.75 * max(back, hit), 0, 0), 'thighR': (-0.9 * hit, 0, 0), 'shinR': (0.5 * hit, 0, 0)}
        wing(p, 0.85 * back - 0.15 * hit, 0.4 * back - 0.35 * hit, 1.0 * hit - 0.3 * back)
        tail(p, t, 1.5)
        return p

    def wind(t):
        p = {'@root': (0, -0.06, -0.06), 'chest': (-0.2, 0, 0.015 * wave(t, 4)), 'neck': (-0.35, 0, 0), 'head': (0.3, 0, 0.05 * wave(t, 3)), 'jaw': (0.75, 0, 0)}
        wing(p, 0.85 + 0.07 * wave(t, 3), 0.45)
        legs(p, -0.25, 0.4)
        return p

    def hurt(t):
        f = moves.flinch(t)
        p = {'@root': (0, 0, -0.12 * f), 'chest': (-0.2 * f, 0.1 * f, 0), 'neck': (-0.35 * f, 0.35 * f, 0), 'head': (-0.2 * f, 0.2 * f, 0.2 * f), 'jaw': (0.6 * max(0, f), 0, 0)}
        wing(p, 0.5 * f, 0.3 * f)
        return p

    def die(t):
        roll = keys(t, (0, 0), (0.6, 1), (0.78, 0.93), (1, 1))
        sag = keys(t, (0, 0), (0.45, 1), (1, 1))
        p = {'root': (0, 0, 1.3 * roll), '@hips': (0, -0.3 * sag, 0), '@chest': (0, -0.3 * sag, 0), 'neck': (0.9 * sag, 0.2 * sag, 0),
             'head': (-0.6 * sag, 0, 0), 'jaw': (0.5 * sag, 0, 0), 'tail1': (-0.35 * sag, 0, 0)}
        wing(p, -0.3 * sag, -0.5 * sag, -0.4 * sag)
        legs(p, -0.7 * sag, 1.0 * sag)
        return p

    m.clip('idle', 3.0, idle, frames=20)
    m.clip('walk', 1.0, walk, frames=20)
    m.clip('attack', 0.75, bite, frames=20)
    m.clip('attack2', 0.85, buffet, frames=20)
    m.clip('wind', 0.6, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 1.0, die)


def model():
    m = Model('wyvern', voxel=0.018, tris=4800, seed=45)
    m.height = 2.4
    common(m)
    m.mat('skin', 0x120604, 0x4e1a14, 0x983c28, 'leather', mottle=0x200a04)
    m.mat('back', 0x0a0302, 0x2a0c0a, 0x5c2014, 'leather')
    m.mat('belly', 0x2a1c0c, 0x7a5c34, 0xc0a068, 'horn')
    m.mat('memb', 0x100404, 0x461a10, 0x8a4426, 'cloth', mottle=0x240c06)
    m.mat('claw', 0x241c10, 0x86765a, 0xe0d4b0, 'horn')
    m.mat('mouth', 0x200404, 0x5a100c, 0x902820, 'skin')
    m.mat('eye', 0x7a4800, 0xffc12a, 0xfff0a0, 'skin', glow=1.0)
    head = v(0, 2.0, 0.78)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 1.0, -0.22), 'root')
    m.bone('chest', (0, 1.12, 0.08), 'root')
    m.bone('neck', (0, 1.32, 0.34), 'chest')
    m.bone('head', head, 'neck')
    m.bone('jaw', head + v(0, -0.08, 0.04), 'head')
    m.bone('tail1', (0, 0.94, -0.44), 'hips')
    m.bone('tail2', (0.04, 0.6, -1.08), 'tail1')
    m.bone('tail3', (0.08, 0.6, -1.5), 'tail2')
    m.blob('chest', 'skin', (0, 1.14, 0.14), (0.3, 0.33, 0.34), k=0.1)
    m.blob('chest', 'belly', (0, 1.0, 0.22), (0.2, 0.24, 0.26), k=0.07)
    m.limb('hips', 'skin', [((0, 1.05, -0.02), 0.24), ((0, 0.98, -0.3), 0.24), ((0, 0.93, -0.46), 0.15)], k=0.1)
    neck = [((0, 1.28, 0.32), 0.2), ((0, 1.55, 0.54), 0.13), ((0, 1.8, 0.56), 0.11), (head + v(0, -0.02, -0.06), 0.1)]
    m.limb('neck', 'skin', neck, k=0.05)
    m.limb('neck', 'belly', [(v(0, p[1] - 0.04, p[2] + r * 0.6), r * 0.6) for p, r in neck], k=0.03)
    m.blob('head', 'skin', head + v(0, 0.03, 0.03), (0.135, 0.11, 0.14), k=0.04)
    m.limb('head', 'skin', [(head + v(0, 0.02, 0.1), 0.085), (head + v(0, -0.03, 0.3), 0.06), (head + v(0, -0.05, 0.44), 0.045)], k=0.03)
    m.limb('jaw', 'belly', [(head + v(0, -0.11, 0.02), 0.07), (head + v(0, -0.15, 0.22), 0.045), (head + v(0, -0.14, 0.38), 0.026)], k=0.02)
    m.cut(head + v(0, -0.085, 0.3), 0.045, mat='mouth')
    fangs(m, 'head', 'jaw', head[1] - 0.075, head[2] + 0.38, 0.045, 0.06, n=4)
    eyes(m, 'head', 'eye', head + v(0, 0.065, 0.14), 0.092, 0.027, slant=0.45)
    for s in (-1, 1):
        m.add(tube([head + v(s * 0.04, 0.09, 0.2), head + v(s * 0.11, 0.12, 0.13), head + v(s * 0.13, 0.1, 0.0)], [0.02, 0.034, 0.012], 6, 4), 'head', 'back')
        m.add(tube([head + v(s * 0.07, 0.09, 0.0), head + v(s * 0.16, 0.22, -0.18), head + v(s * 0.2, 0.25, -0.44)], [0.048, 0.03, 0.002], 7, 5), 'head', 'claw')
        m.add(tube([head + v(s * 0.1, -0.02, 0.0), head + v(s * 0.22, -0.05, -0.16)], [0.03, 0.002], 6, 3), 'head', 'claw')
        for i in range(3):
            m.spike('head', 'back', head + v(s * 0.09, -0.04 - i * 0.02, 0.02 - i * 0.03), head + v(s * (0.2 - i * 0.02), -0.12 - i * 0.04, -0.12 - i * 0.04), 0.022)
    for i in range(6):   # spine
        p = v(0, 1.47 - i * 0.075, 0.24 - i * 0.14)
        m.spike('chest' if i < 3 else 'hips', 'back', p, p + v(0, 0.2 - i * 0.012, -0.13), 0.05, flat=0.5, steps=2, bend=(0, 0.03, 0))
    for i, (bone, (p, r)) in enumerate(zip(['neck'] * 3, neck[1:])):
        m.spike(bone, 'back', v(0, p[1] + 0.02, p[2] - r * 0.8), v(0, p[1] + 0.12, p[2] - r - 0.16), 0.04, flat=0.45, steps=2)
    for s, side in SIDES:
        hip, knee = v(s * 0.2, 0.98, -0.16), v(s * 0.29, 0.62, 0.1)
        ank, toe = v(s * 0.28, 0.3, -0.18), v(s * 0.28, 0.08, 0.0)
        m.bone('thigh' + side, hip, 'hips'), m.bone('shin' + side, knee, 'thigh' + side), m.bone('foot' + side, ank, 'shin' + side)
        m.blob('thigh' + side, 'skin', (hip + knee) / 2 + v(0, 0.04, -0.02), (0.13, 0.25, 0.17), k=0.05, tilt=-0.6)
        m.limb('thigh' + side, 'skin', [(hip, 0.14), (knee, 0.08)], k=0.05)
        m.limb('shin' + side, 'skin', [(knee, 0.082), (ank, 0.05)], k=0.025)
        m.limb('foot' + side, 'back', [(ank, 0.053), (toe, 0.045)], k=0.02)
        for dx, dz in ((-0.13, 0.22), (0, 0.27), (0.13, 0.22), (0, -0.17)):
            end = toe + v(dx, -0.04, dz)
            m.limb('foot' + side, 'back', [(toe, 0.042), (end, 0.028)], k=0.012)
            m.spike('foot' + side, 'claw', end + v(0, 0.01, 0), end + v(dx * 0.35, -0.035, dz * 0.4), 0.028, bend=(0, 0.05, 0), steps=3)
    tail = [((0, 0.93, -0.44), 0.16), ((0, 0.74, -0.8), 0.105), ((0.04, 0.6, -1.12), 0.068), ((0.08, 0.6, -1.5), 0.045), ((0.02, 0.82, -1.76), 0.03)]
    for bone, a, b in zip(['tail1', 'tail1', 'tail2', 'tail3'], tail, tail[1:]):
        m.limb(bone, 'skin', [a, b], k=0.02)
        m.spike(bone, 'back', v(a[0]) + v(0, a[1] * 0.8, 0), v(a[0]) + v(0, a[1] + 0.13, -0.16), 0.032, flat=0.45)
    end = v(tail[-1][0])
    m.add(tube([end, end + v(-0.03, 0.14, -0.08), end + v(-0.06, 0.32, -0.02), end + v(-0.05, 0.4, 0.12)], [0.075, 0.055, 0.025, 0.002], 7, 5, flat=0.5), 'tail3', 'claw')
    wings.bat(m, (0.2, 1.34, 0.16), (0.68, 1.74, 0.0), (1.12, 1.98, 0.12), [(2.06, 1.84, -0.04), (1.84, 1.26, -0.32), (1.34, 0.9, -0.48), (0.8, 0.82, -0.52)], (0.18, 1.04, -0.3), ('back', 'memb', 'claw'), r=0.05)
    m.disp(lambda p: (noise(p, 28) - 0.5) * 0.016)
    clips(m)
    return m
