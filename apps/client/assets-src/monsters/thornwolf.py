"""Thornwolf: a wolf built like a battering ram, with bramble grown through its hackles."""
import math

import numpy as np

from kit import Model, keys, mirror, sheet, tube, v, wave


def model():
    m = Model('thornwolf', voxel=0.012, tris=3200, tex=512)
    m.mat('fur', 0x17120f, 0x4a3d33, 0x8a765e, 'fur', flow=(0, -0.35, -1))
    m.mat('back', 0x08070a, 0x1c181d, 0x4e4454, 'fur', flow=(0, -0.3, -1))
    m.mat('belly', 0x3a2e20, 0x8a775a, 0xd0bc92, 'fur', flow=(0, -0.8, -0.5))
    m.mat('leg', 0x0f0c0b, 0x342b25, 0x75644f, 'fur', flow=(0, -1, -0.1))
    m.mat('nose', 0x050404, 0x141010, 0x4a3a3a, 'leather')
    m.mat('mouth', 0x140305, 0x420c10, 0x732824, 'skin')
    m.mat('tooth', 0x5e5236, 0xc4b58c, 0xf4ead0, 'horn')
    m.mat('claw', 0x0c0908, 0x2e2620, 0x8a7a64, 'horn')
    m.mat('thorn', 0x0e0a07, 0x2e2216, 0x7a6040, 'horn')
    m.mat('leafy', 0x0c1608, 0x2c421a, 0x6f8a36, 'leather')
    m.mat('eye', 0x8a3a00, 0xffa418, 0xffe890, 'skin', glow=1.0)

    m.bone('root', (0, 0, 0))
    m.bone('hips', (0, 0.78, -0.42), 'root')
    m.bone('chest', (0, 0.86, 0.05), 'root')
    m.bone('neck', (0, 1.0, 0.36), 'chest')
    m.bone('head', (0, 1.07, 0.58), 'neck')
    m.bone('jaw', (0, 0.99, 0.66), 'head')
    m.bone('tail1', (0, 0.86, -0.62), 'hips')
    m.bone('tail2', (0, 0.72, -0.9), 'tail1')

    # ---- trunk: a deep chest and huge shoulders falling away to lean, high haunches
    m.blob('chest', 'fur', (0, 0.86, 0.14), (0.27, 0.31, 0.3), k=0.09)
    m.blob('chest', 'back', (0, 1.08, 0.14), (0.23, 0.2, 0.28), k=0.09)          # the hump
    m.blob('chest', 'belly', (0, 0.68, 0.2), (0.17, 0.17, 0.22), k=0.08)         # brisket
    m.limb('chest', 'fur', [((0, 0.86, 0.0), 0.2), ((0, 0.82, -0.24), 0.15)], k=0.1)
    m.limb('hips', 'fur', [((0, 0.82, -0.24), 0.15), ((0, 0.82, -0.48), 0.19)], k=0.1)
    m.limb('hips', 'back', [((0, 0.93, -0.18), 0.09), ((0, 0.93, -0.55), 0.09)], k=0.09)
    # ---- neck and ruff
    m.limb('neck', 'fur', [((0, 0.9, 0.28), 0.22), ((0, 1.05, 0.52), 0.15)], k=0.09)
    m.limb('neck', 'back', [((0, 1.07, 0.26), 0.13), ((0, 1.17, 0.5), 0.085)], k=0.07)
    m.limb('neck', 'belly', [((0, 0.78, 0.34), 0.12), ((0, 0.93, 0.55), 0.08)], k=0.07)
    # ---- head: broad skull, heavy brow, long square muzzle
    m.blob('head', 'fur', (0, 1.1, 0.62), (0.15, 0.135, 0.15), k=0.05)
    m.limb('head', 'fur', [((0, 1.08, 0.68), 0.092), ((0, 1.048, 0.95), 0.056)], k=0.04)
    m.limb('head', 'back', [((0, 1.14, 0.68), 0.052), ((0, 1.09, 0.93), 0.038)], k=0.025)
    for s in (-1, 1):
        m.blob('head', 'back', (s * 0.07, 1.175, 0.71), (0.062, 0.038, 0.07), k=0.025, tilt=0.25)   # brows
        m.blob('head', 'fur', (s * 0.115, 1.05, 0.65), (0.072, 0.085, 0.09), k=0.035)               # cheeks
        m.cut((s * 0.075, 1.128, 0.775), 0.036, k=0.012, mat='nose')                                # eye sockets
    m.blob('head', 'nose', (0, 1.066, 0.995), (0.05, 0.04, 0.038), k=0.012)
    m.blob('head', 'mouth', (0, 1.006, 0.82), (0.05, 0.028, 0.15), k=0.012)
    m.blob('jaw', 'leg', (0, 0.935, 0.74), (0.09, 0.05, 0.11), k=0.02, tilt=0.18)
    m.limb('jaw', 'belly', [((0, 0.935, 0.72), 0.062), ((0, 0.875, 0.93), 0.034)], k=0.02)
    m.limb('jaw', 'mouth', [((0, 0.975, 0.74), 0.032), ((0, 0.91, 0.92), 0.02)], k=0.008)

    # ---- legs
    for s, side in ((-1, 'L'), (1, 'R')):
        fu, fl, fp = f'armU{side}', f'armL{side}', f'paw{side}'
        hu, hl, hp = f'thigh{side}', f'shin{side}', f'foot{side}'
        m.bone(fu, (s * 0.21, 0.86, 0.22), 'chest')
        m.bone(fl, (s * 0.245, 0.48, 0.17), fu)
        m.bone(fp, (s * 0.25, 0.14, 0.27), fl)
        m.bone(hu, (s * 0.17, 0.84, -0.44), 'hips')
        m.bone(hl, (s * 0.21, 0.52, -0.27), hu)
        m.bone(hp, (s * 0.22, 0.27, -0.55), hl)
        m.blob(fu, 'fur', (s * 0.22, 0.88, 0.19), (0.155, 0.23, 0.18), k=0.055)                        # shoulder
        m.limb(fu, 'fur', [((s * 0.22, 0.8, 0.2), 0.115), ((s * 0.245, 0.48, 0.17), 0.065)], k=0.045)
        m.limb(fl, 'leg', [((s * 0.245, 0.48, 0.17), 0.068), ((s * 0.247, 0.33, 0.215), 0.072), ((s * 0.25, 0.14, 0.27), 0.046)], k=0.02)
        m.blob(fp, 'leg', (s * 0.253, 0.07, 0.33), (0.095, 0.068, 0.12), k=0.035)
        m.blob(hu, 'fur', (s * 0.17, 0.74, -0.42), (0.115, 0.2, 0.17), k=0.055, tilt=0.45)          # haunch
        m.limb(hu, 'fur', [((s * 0.19, 0.72, -0.37), 0.11), ((s * 0.21, 0.52, -0.27), 0.068)], k=0.04)
        m.limb(hl, 'leg', [((s * 0.21, 0.52, -0.27), 0.07), ((s * 0.22, 0.27, -0.55), 0.038)], k=0.025)
        m.limb(hp, 'leg', [((s * 0.22, 0.27, -0.55), 0.042), ((s * 0.22, 0.09, -0.46), 0.042)], k=0.015)
        m.blob(hp, 'leg', (s * 0.22, 0.055, -0.41), (0.082, 0.056, 0.11), k=0.025)
        for i in (-1.5, -0.5, 0.5, 1.5):
            x = s * 0.253 + i * 0.044
            m.blob(fp, 'leg', (x, 0.045, 0.425 - abs(i) * 0.014), (0.028, 0.034, 0.042), k=0.008)
            m.spike(fp, 'claw', (x, 0.05, 0.45 - abs(i) * 0.014), (x + i * 0.008, 0.0, 0.515 - abs(i) * 0.015), 0.018, bend=(0, 0.028, 0.008))
            x = s * 0.22 + i * 0.038
            m.blob(hp, 'leg', (x, 0.035, -0.32 - abs(i) * 0.012), (0.024, 0.028, 0.036), k=0.008)
            m.spike(hp, 'claw', (x, 0.038, -0.3 - abs(i) * 0.012), (x + i * 0.006, 0.0, -0.245 - abs(i) * 0.012), 0.014, bend=(0, 0.02, 0.006))

    # ---- tail
    m.limb('tail1', 'fur', [((0, 0.9, -0.6), 0.09), ((0, 0.8, -0.76), 0.12), ((0, 0.72, -0.9), 0.115)], k=0.04)
    m.limb('tail2', 'back', [((0, 0.72, -0.9), 0.115), ((0, 0.6, -1.06), 0.075), ((0, 0.55, -1.2), 0.012)], k=0.04)

    # ---- fur clumps: thick pointed locks that break up the outline
    rng = m.rng

    def lock(bone, mat, at, way, length, width):
        at, way = v(at), v(way)
        way = way / np.linalg.norm(way)
        tip = at + way * length + v(0, -length * 0.3, 0)
        m.add(tube([at - way * width * 0.6, at + way * length * 0.45 + v(0, length * 0.06, 0), tip],
                   [width * 1.8, width * 1.25, 0.002], 4, 2, flat=0.6), bone, mat, lie=True)

    def ring(bone, mat, centre, rx, ry, n, a0, a1, back, length, width, out=0.5):
        for i in range(n):
            a = a0 + (a1 - a0) * i / (n - 1) + rng.uniform(-0.08, 0.08)
            x, y = math.cos(a), math.sin(a)
            at = (centre[0] + x * rx * 0.93, centre[1] + y * ry * 0.93, centre[2] + rng.uniform(-0.025, 0.025))
            lock(bone, mat, at, (x * out * 1.15, y * out * 1.15, -back), length * rng.uniform(1.0, 1.6), width)

    ring('neck', 'back', (0, 0.94, 0.37), 0.21, 0.23, 12, -0.65, math.pi + 0.65, 1.0, 0.19, 0.04, 0.55)
    ring('chest', 'back', (0, 0.93, 0.25), 0.25, 0.27, 10, -0.2, math.pi + 0.2, 1.0, 0.21, 0.042, 0.42)
    ring('neck', 'belly', (0, 0.9, 0.44), 0.15, 0.19, 7, math.pi + 0.5, 2 * math.pi - 0.5, 0.55, 0.17, 0.034, 0.5)
    ring('head', 'fur', (0, 1.07, 0.6), 0.16, 0.13, 6, -0.7, 0.25, 1.0, 0.13, 0.03, 0.8)
    ring('head', 'fur', (0, 1.07, 0.6), 0.16, 0.13, 6, math.pi - 0.25, math.pi + 0.7, 1.0, 0.13, 0.03, 0.8)
    ring('chest', 'fur', (0, 0.86, 0.02), 0.22, 0.25, 9, -0.5, math.pi + 0.5, 1.0, 0.16, 0.036, 0.28)
    ring('hips', 'back', (0, 0.84, -0.46), 0.2, 0.2, 8, 0.1, math.pi - 0.1, 1.0, 0.16, 0.036, 0.25)
    for s, side in ((-1, 'L'), (1, 'R')):
        for i in range(3):
            lock(f'armL{side}', 'leg', (s * 0.25, 0.46 - i * 0.055, 0.12), (s * 0.3, -0.35, -1), 0.13 - i * 0.017, 0.024)
        for i in range(3):
            lock(f'thigh{side}', 'fur', (s * (0.25 - i * 0.02), 0.68 - i * 0.08, -0.54), (s * 0.2, -0.5, -1), 0.14, 0.03)
    for i in range(9):
        a = i * 2.4
        z = -0.7 - (i % 6) * 0.07
        y = 0.83 - (i % 6) * 0.055
        lock('tail1' if z > -0.9 else 'tail2', 'back' if i % 2 else 'fur', (math.cos(a) * 0.08, y + math.sin(a) * 0.08, z),
             (math.cos(a) * 0.4, math.sin(a) * 0.4 - 0.35, -1), 0.17, 0.034)

    # ---- ears: tall, cupped, torn
    for s in (-1, 1):
        m.add(tube([(s * 0.09, 1.19, 0.6), (s * 0.135, 1.31, 0.55), (s * 0.165, 1.42, 0.47)], [0.062, 0.04, 0.003], 7, 3, flat=0.42), 'head', 'back')
        m.add(tube([(s * 0.092, 1.2, 0.622), (s * 0.133, 1.3, 0.574), (s * 0.158, 1.385, 0.5)], [0.034, 0.022, 0.002], 6, 2, flat=0.3), 'head', 'mouth')

    # ---- eyes, fangs and teeth
    for s in (-1, 1):
        m.add(tube([(s * 0.052, 1.118, 0.772), (s * 0.08, 1.134, 0.783), (s * 0.108, 1.148, 0.763)], [0.006, 0.022, 0.004], 6, 3), 'head', 'eye')
        m.spike('head', 'tooth', (s * 0.047, 1.015, 0.935), (s * 0.056, 0.915, 0.958), 0.019, bend=(0, 0, 0.022))
        m.spike('jaw', 'tooth', (s * 0.033, 0.89, 0.91), (s * 0.038, 0.975, 0.93), 0.015, bend=(0, 0, 0.018))
        for i in range(5):
            z = 0.9 - i * 0.042
            m.spike('head', 'tooth', (s * (0.047 + i * 0.006), 1.01, z), (s * (0.05 + i * 0.006), 0.972 + (i % 2) * 0.012, z + 0.006), 0.01)
            m.spike('jaw', 'tooth', (s * (0.032 + i * 0.006), 0.9 + i * 0.016, z - 0.02), (s * (0.035 + i * 0.006), 0.938 + i * 0.012, z - 0.014), 0.008)
    for i in (-1, 0, 1):
        m.spike('head', 'tooth', (i * 0.022, 1.02, 0.962), (i * 0.024, 0.978, 0.975), 0.008)

    # ---- bramble: hooked thorns and a few dark leaves grown through the back
    stations = [('neck', 1.19, 0.44, 0.15), ('neck', 1.21, 0.32, 0.22), ('chest', 1.19, 0.19, 0.27), ('chest', 1.17, 0.05, 0.24),
                ('chest', 1.08, -0.1, 0.19), ('hips', 1.0, -0.24, 0.15), ('hips', 1.0, -0.38, 0.13), ('hips', 1.0, -0.52, 0.11)]
    for i, (bone, y, z, h) in enumerate(stations):
        for s in (-1, 1):
            x = s * (0.05 + (i % 3) * 0.028)
            h = stations[i][3] * (1.0 if (i + (s > 0)) % 3 else 0.62)
            m.add(tube([(x * 0.6, y - 0.08, z), (x * 1.7, y + h * 0.55, z - 0.03), (x * 2.3, y + h * 0.9, z - h * 0.55), (x * 2.2, y + h * 0.8, z - h * 0.95)],
                       [0.034, 0.024, 0.012, 0.001], 4, 2), bone, 'thorn')
            m.spike(bone, 'thorn', (x * 1.7, y + h * 0.55, z - 0.03), (x * 2.6, y + h * 0.66, z + 0.05), 0.011)
            if (i + (s > 0)) % 2 == 0:
                a, b = v(x * 1.5, y + 0.02, z - 0.03), v(x * 4.4, y + 0.07, z - 0.17)
                side = v(0, 0.012, 0.055)
                m.add(sheet([[a, a], [(a + b) / 2 - side, (a + b) / 2 + side], [b, b + v(0.001, 0, 0)]]), bone, 'leafy')
    for s in (-1, 1):
        m.add(tube([(s * 0.19, 1.0, 0.3), (s * 0.3, 0.96, 0.12), (s * 0.31, 0.83, -0.02), (s * 0.22, 0.74, -0.14)], [0.02, 0.017, 0.012, 0.004], 4, 2), 'chest', 'thorn')
        for i, (y, z) in enumerate(((0.99, 0.18), (0.92, 0.07), (0.84, -0.01))):
            m.spike('chest', 'thorn', (s * 0.3, y, z), (s * 0.41, y + 0.04 - i * 0.02, z - 0.04), 0.012)

    m.enlarge(('head', 'jaw'), (0, 1.05, 0.6), 1.17)
    m.enlarge(('pawL', 'pawR'), (0, 0.0, 0.3), 1.0)

    # ---- movement
    def idle(t):
        b = wave(t)
        return {
            '@chest': (0, 0.008 * b, 0), 'chest': (0.012 * b, 0, 0), 'neck': (0.05 * wave(t, 1, 0.2), 0, 0),
            'head': (0.04 * wave(t, 1, 0.35), 0.1 * wave(t, 1, 0.6), 0), 'jaw': (0.08 + 0.08 * max(0, wave(t, 2)), 0, 0),
            'tail1': (0, 0.14 * b, 0), 'tail2': (0, 0.2 * wave(t, 1, -0.18), 0),
        }

    def walk(t):
        pose = {'@chest': (0, 0.022 * wave(t, 2), 0), '@hips': (0, 0.022 * wave(t, 2, 0.25), 0),
                'chest': (0.03 * wave(t, 2), 0, 0.03 * wave(t)), 'hips': (-0.03 * wave(t, 2), 0, -0.03 * wave(t)),
                'neck': (0.09 + 0.05 * wave(t, 2, 0.1), 0, 0), 'head': (-0.05 * wave(t, 2, 0.2), 0, 0), 'jaw': (0.12, 0, 0),
                'tail1': (0.18, 0.16 * wave(t), 0), 'tail2': (0, 0.24 * wave(t, 1, -0.2), 0)}
        # a trot: each front leg moves with the hind leg across from it
        for side, lag in (('L', 0.0), ('R', 0.5)):
            swing, lift = wave(t, 1, lag), max(0.0, wave(t, 1, lag + 0.25))
            pose[f'armU{side}'] = (-0.46 * swing, 0, 0)
            pose[f'armL{side}'] = (0.75 * lift, 0, 0)
            pose[f'paw{side}'] = (0.35 * lift + 0.2 * swing, 0, 0)
            swing, lift = wave(t, 1, lag + 0.5), max(0.0, wave(t, 1, lag + 0.75))
            pose[f'thigh{side}'] = (-0.42 * swing, 0, 0)
            pose[f'shin{side}'] = (0.5 * lift, 0, 0)
            pose[f'foot{side}'] = (-0.45 * lift + 0.15 * swing, 0, 0)
        return pose

    def attack(t):
        rear = keys(t, (0, 0), (0.28, 1), (0.5, -0.6), (1, 0))
        bite = keys(t, (0, 0.1), (0.3, 0.85), (0.5, 0.0), (0.7, 0.2), (1, 0.1))
        lunge = keys(t, (0, 0), (0.28, -0.1), (0.5, 0.26), (1, 0))
        pose = {'@root': (0, 0, lunge), 'chest': (-0.16 * rear, 0, 0), 'neck': (-0.28 * rear, 0, 0),
                'head': (-0.22 * rear, 0.12 * keys(t, (0, 0), (0.55, 1), (0.7, -1), (1, 0)), 0), 'jaw': (bite, 0, 0),
                'tail1': (-0.3 * rear, 0, 0)}
        for side in 'LR':
            pose[f'armU{side}'] = (-0.35 * rear, 0, 0)
            pose[f'armL{side}'] = (0.45 * max(0, rear), 0, 0)
            pose[f'thigh{side}'] = (0.18 * rear, 0, 0)
        return pose

    def wind(t):
        return {'@root': (0, -0.07, -0.05), 'chest': (0.1, 0, 0), 'neck': (0.2, 0, 0), 'head': (-0.18 + 0.03 * wave(t, 3), 0, 0),
                'jaw': (0.55, 0, 0), 'armUL': (-0.25, 0, -0.05), 'armUR': (-0.25, 0, 0.05), 'armLL': (0.35, 0, 0), 'armLR': (0.35, 0, 0)}

    def die(t):
        roll = keys(t, (0, 0), (0.55, 1), (0.75, 0.93), (1, 1))
        sag = keys(t, (0, 0), (0.45, 1), (1, 1))
        pose = {'@root': (0, -0.5 * roll, 0), 'root': (0, 0, 1.35 * roll), 'neck': (0.3 * sag, 0.2 * sag, 0),
                'head': (-0.45 * keys(t, (0, 0), (0.2, 1), (0.6, -0.4), (1, -0.4)), 0, 0), 'jaw': (0.45 * sag, 0, 0), 'tail1': (-0.3 * sag, 0, 0)}
        for side in 'LR':
            pose[f'armU{side}'] = (-0.5 * sag, 0, 0)
            pose[f'armL{side}'] = (0.7 * sag, 0, 0)
            pose[f'thigh{side}'] = (0.45 * sag, 0, 0)
            pose[f'shin{side}'] = (0.3 * sag, 0, 0)
        return pose

    m.clip('idle', 3.0, idle)
    m.clip('walk', 0.72, walk)
    m.clip('attack', 0.62, attack)
    m.clip('wind', 0.5, wind, frames=8)
    m.clip('die', 0.85, die)
    return m
