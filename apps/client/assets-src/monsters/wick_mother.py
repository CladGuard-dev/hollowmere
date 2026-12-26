"""The Wick-Mother: a vast woman sunk in her own wax, crowned with candles, arms spread to keep her children in."""
import math

import moves
from bodies import common, eyes, fangs
from candles import candle, mats
from kit import Model, keys, noise, tube, v, wave


def model():
    m = Model('wick_mother', voxel=0.02, tris=8000, tex=768, seed=79)
    m.height = 3.75
    common(m)
    mats(m)
    m.mat('skin', 0x241c14, 0x766a54, 0xb4a890, 'wax', mottle=0x3c2618)
    m.mat('dress', 0x0c0605, 0x2a1a16, 0x58403a, 'cloth', mottle=0x46361c)
    m.mat('eye', 0xa84a00, 0xffa028, 0xffe890, 'skin', glow=1.0)
    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.6, 0), 'root')
    m.bone('chest', (0, 1.05, 0), 'hips')
    m.bone('head', (0, 1.72, 0.08), 'chest')
    m.bone('jaw', (0, 1.84, 0.12), 'head')
    m.blob('root', 'wax', (0, 0.07, 0), (0.64, 0.11, 0.64), k=0.1)
    m.limb('root', 'wax', [((0, 0.13, 0), 0.12), ((0, 0.3, 0), 0.46)], k=0.08)
    m.limb('hips', 'dress', [((0, 0.25, 0), 0.52), ((0, 0.65, 0), 0.36), ((0, 1.0, 0), 0.25)], k=0.08)
    for i in range(24):   # wax pooled and run out from her
        a, r = i * 2.39996, 0.55 + (i % 4) * 0.13
        m.blob('root', 'wax', (math.cos(a) * r, 0.04, math.sin(a) * r), (0.2 - (i % 3) * 0.03, 0.06, 0.2), k=0.06)
    for i in range(22):   # runs of wax down the skirt
        a = i * 0.286 * 1.0 + 0.1
        top = 0.45 + (i % 5) * 0.11
        r = 0.52 - 0.28 * min(1, max(0, (top - 0.25) / 0.75))
        m.add(tube([(math.cos(a) * r, top, math.sin(a) * r), (math.cos(a) * (r + 0.14), top * 0.55, math.sin(a) * (r + 0.14)), (math.cos(a) * 0.68, 0.06, math.sin(a) * 0.68)], [0.035, 0.05, 0.085], 6, 4), 'hips', 'wax')
    for i in range(9):
        a = i * 0.7
        candle(m, 'root', (math.cos(a) * 0.78, 0.05, math.sin(a) * 0.78), 0.18 + (i % 3) * 0.1, 0.045)
    m.blob('chest', 'dress', (0, 1.36, 0.02), (0.33, 0.32, 0.22), k=0.1)
    m.limb('chest', 'dress', [((0, 1.0, 0), 0.24), ((0, 1.35, 0.02), 0.24)], k=0.1)
    for s in (-1, 1):
        m.blob('chest', 'dress', (s * 0.13, 1.4, 0.14), (0.15, 0.13, 0.13), k=0.05)
        m.blob('chest', 'wax', (s * 0.33, 1.57, -0.03), (0.17, 0.09, 0.16), k=0.04)
        for i in range(3):
            candle(m, 'chest', (s * (0.27 + i * 0.09), 1.6 - i * 0.035, -0.07), 0.1 + i * 0.07, 0.032)
    m.limb('chest', 'skin', [((0, 1.6, 0.04), 0.095), ((0, 1.76, 0.08), 0.08)], k=0.05)
    y, z = 1.9, 0.1
    m.blob('head', 'skin', (0, y, z), (0.18, 0.215, 0.175), k=0.04)
    m.blob('head', 'skin', (0, y + 0.045, z + 0.13), (0.15, 0.045, 0.06), k=0.03)
    m.blob('head', 'skin', (0, y - 0.03, z + 0.165), (0.03, 0.05, 0.035), k=0.02)
    m.blob('head', 'wax', (0, y + 0.14, z - 0.05), (0.23, 0.13, 0.21), k=0.03)
    eyes(m, 'head', 'eye', (0, y + 0.01, z + 0.165), 0.068, 0.029, socket='black')
    m.blob('head', 'mouth', (0, y - 0.1, z + 0.14), (0.065, 0.028, 0.05), k=0.008)
    m.limb('jaw', 'skin', [((0, y - 0.13, z + 0.04), 0.085), ((0, y - 0.175, z + 0.13), 0.045)], k=0.02)
    fangs(m, 'head', 'jaw', y - 0.078, z + 0.165, 0.052, 0.05)
    for i in range(14):   # hair of running wax
        a = 0.9 + i / 13 * 4.5
        p = v(math.sin(a) * 0.18, y + 0.14, z - 0.05 + math.cos(a) * 0.17)
        m.add(tube([p, p + v(math.sin(a) * 0.08, -0.22, math.cos(a) * 0.05), p + v(math.sin(a) * 0.1, -0.46 - (i % 4) * 0.08, math.cos(a) * 0.04)], [0.04, 0.026, 0.012], 5, 5), 'head', 'wax')
    for i in range(7):
        a = i / 7 * 6.283
        candle(m, 'head', (math.cos(a) * 0.155, y + 0.21, z - 0.05 + math.sin(a) * 0.14), 0.15 + (i % 3) * 0.11, 0.03)
    for s, side in ((-1, 'L'), (1, 'R')):
        up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
        sh, el, wr = v(s * 0.36, 1.48, 0.04), v(s * 0.8, 1.22, 0.16), v(s * 1.06, 1.02, 0.52)
        m.bone(up, sh, 'chest'), m.bone(lo, el, up), m.bone(hd, wr, lo)
        m.limb(up, 'dress', [(sh, 0.13), (el, 0.08)], k=0.05)
        m.limb(lo, 'skin', [(el, 0.075), (wr, 0.052)], k=0.03)
        m.blob(hd, 'skin', wr + v(s * 0.02, -0.02, 0.06), (0.09, 0.055, 0.1), k=0.03)
        for i in range(4):
            a = wr + v(s * 0.02 + (i - 1.5) * 0.052, -0.03, 0.12)
            m.add(tube([a, a + v((i - 1.5) * 0.04, -0.06, 0.13), a + v((i - 1.5) * 0.06, -0.21, 0.18), a + v((i - 1.5) * 0.06, -0.34, 0.15)], [0.028, 0.022, 0.013, 0.001], 6, 5), hd, 'wax')
        for i in range(6):   # sleeves of hanging wax
            u = 0.12 + i * 0.16
            p = sh + (el - sh) * min(1, u * 2) if u < 0.5 else el + (wr - el) * (u - 0.5) * 2
            m.add(tube([p + v(0, -0.05, 0), p + v(0, -0.18 - (i % 3) * 0.08, 0.01), p + v(0, -0.3 - (i % 3) * 0.14, 0.01)], [0.052, 0.03, 0.006], 6, 5), up if u < 0.5 else lo, 'wax')
    m.disp(lambda p: (noise(p, 16) - 0.5) * 0.03 + (noise(p, 36) - 0.5) * 0.01)
    moves.biped(m, 'claw', speed=0.6, heavy=1.3)

    def idle(t):
        b = wave(t)
        return {'chest': (0.03 * b, 0.05 * wave(t, 1, 0.2), 0.02 * wave(t, 1, 0.4)), 'head': (0.08 * wave(t, 1, 0.3), 0.18 * wave(t, 1, 0.6), 0.08 * b),
                'jaw': (0.1 + 0.12 * max(0, wave(t, 2)), 0, 0), 'armUL': (-0.06 * b, 0, -0.07 * b), 'armUR': (-0.06 * b, 0, 0.07 * b),
                'armLL': (0.1 * wave(t, 1, 0.3), 0, 0), 'armLR': (0.1 * wave(t, 1, 0.8), 0, 0)}

    def walk(t):
        p = idle(t)
        p['@root'], p['hips'] = (0.04 * wave(t), 0.02 * abs(wave(t)), 0), (0.05 * wave(t, 2), 0, 0.07 * wave(t))
        return p

    def die(t):   # she slumps down into the pool
        sag = keys(t, (0, 0), (0.7, 1), (1, 1))
        return {'@hips': (0, -0.34 * sag, 0), 'hips': (0.25 * sag, 0, 0.15 * sag), '@chest': (0, -0.2 * sag, 0), 'chest': (0.75 * sag, 0.2 * sag, 0.25 * sag),
                'head': (0.55 * sag, 0.4 * sag, 0.25 * sag), 'jaw': (0.7 * sag, 0, 0), 'armUL': (-0.2 * sag, 0, 0.7 * sag), 'armUR': (-0.2 * sag, 0, -0.7 * sag)}

    m.clip('idle', 3.6, idle)
    m.clip('walk', 1.8, walk)
    m.clip('die', 1.4, die)
    return m
