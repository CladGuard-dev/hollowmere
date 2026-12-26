"""Shared anatomy and gear. A monster script picks a body, sets its build, then hangs on what makes it itself.
Everything is authored at about human size; Model.size scales the finished thing to its height in the game."""
import math

import numpy as np

from kit import mirror, sheet, tube, unit, v

SIDES = ((-1, 'L'), (1, 'R'))


# ------------------------------------------------------------------ paints every body can call on
def common(m):
    """Teeth, claws, mouth and glowing eyes; a script sets its own colours first to change any of them."""
    for name, args, kw in (('mouth', (0x100204, 0x3a0a0e, 0x6e2420, 'skin'), {}), ('tooth', (0x4e4428, 0xb8a878, 0xeee4c4, 'horn'), {}),
                           ('claw', (0x0a0806, 0x2a221a, 0x80705a, 'horn'), {}), ('iron', (0x0a0a0c, 0x34343c, 0x80848e, 'metal'), {}),
                           ('steel', (0x26282e, 0x767e88, 0xe8f0fa, 'metal'), {}), ('wood', (0x0e0804, 0x34200f, 0x76522e, 'leather'), {}),
                           ('bone', (0x3e3220, 0x9a8c68, 0xded2ac, 'horn'), {}), ('black', (0x020202, 0x0c0808, 0x241c1c, 'skin'), {}),
                           ('strap', (0x0a0604, 0x2a1a10, 0x64462c, 'leather'), {}), ('eye', (0x8a3a00, 0xffa418, 0xffe890, 'skin'), {'glow': 1.0})):
        if name not in m.mats:
            m.mat(name, *args, **kw)


def loop(m, bone, mat, centre, rx, rz, r, n=17, weights=None, tilt=0.0):
    c = v(centre)
    pts = [c + v(math.sin(a) * rx, math.cos(a) * tilt, math.cos(a) * rz) for a in np.linspace(0, 2 * math.pi, n)]
    m.add(tube(pts, [r] * n, 5, 1), bone, mat, weights=weights)


def eyes(m, bone, mat, at, gap, r, slant=0.3, socket=None):
    for s in (-1, 1):
        x, y, z = s * gap, at[1], at[2]
        if socket:
            m.cut((x, y, z), r * 1.9, k=r * 0.5, mat=socket)
            z -= r * 0.5
        m.add(tube([(x - s * r * 1.1, y - r * slant, z), (x, y, z + r * 0.5), (x + s * r * 1.2, y + r * slant, z - r * 0.4)], [r * 0.3, r, r * 0.25], 6, 2), bone, mat)


def fangs(m, head, jaw, y, z, w, length, n=5, tusk=False):
    """An upper row on the head and a lower on the jaw, biggest at the corners."""
    for s in (-1, 1):
        m.spike(head, 'tooth', (s * w, y, z), (s * w * 1.1, y - length, z + length * 0.2), length * 0.22, bend=(0, 0, length * 0.2))
        up = length * (1.7 if tusk else 0.75)
        m.spike(jaw, 'tooth', (s * w * 0.8, y - length * 1.25, z - 0.015), (s * w * (1.25 if tusk else 0.9), y - length * 1.25 + up, z + 0.01), length * 0.2, bend=(0, 0, length * 0.25))
    for i in range(n):
        x = (i / max(1, n - 1) - 0.5) * w * 1.4
        m.spike(head, 'tooth', (x, y, z + 0.012), (x, y - length * (0.32 + 0.1 * (i % 2)), z + 0.02), length * 0.11)
        m.spike(jaw, 'tooth', (x * 0.9, y - length * 1.15, z - 0.004), (x * 0.9, y - length * (0.85 - 0.1 * (i % 2)), z + 0.004), length * 0.1)


def lock(m, bone, mat, at, way, length, width, droop=0.3):
    at, way = v(at), unit(v(way))
    tip = at + way * length + v(0, -length * droop, 0)
    m.add(tube([at - way * width * 0.6, at + way * length * 0.45 + v(0, length * 0.06, 0), tip], [width * 1.8, width * 1.25, 0.002], 4, 1, flat=0.6), bone, mat, lie=True)


def ring_of_fur(m, bone, mat, centre, rx, ry, n, a0, a1, back, length, width, out=0.5):
    for i in range(n):
        a = a0 + (a1 - a0) * i / max(1, n - 1) + m.rng.uniform(-0.08, 0.08)
        x, y = math.cos(a), math.sin(a)
        at = (centre[0] + x * rx * 0.93, centre[1] + y * ry * 0.93, centre[2] + m.rng.uniform(-0.025, 0.025))
        lock(m, bone, mat, at, (x * out * 1.15, y * out * 1.15, -back), length * m.rng.uniform(1.0, 1.55), width)


def weed(m, bone, mat, at, length, w=0.022):
    x, y, z = at
    side = v(w, 0, w * 0.5)
    rows = [[v(x, y, z) + v(0.025 * math.sin(k * 2.1 + x * 9), -length * k / 3, 0.02 * k / 3) - side * (1 - k / 3.2),
             v(x, y, z) + v(0.025 * math.sin(k * 2.1 + x * 9), -length * k / 3, 0.02 * k / 3) + side * (1 - k / 3.2)] for k in range(4)]
    m.add(sheet(rows), bone, mat)


# ------------------------------------------------------------------ two legs
class Biped:
    """Bones: root hips chest neck head jaw, armU/armL/hand L R, thigh/shin/foot L R."""

    def __init__(self, m, hunch=0.06, broad=1.0, chest=1.0, waist=1.0, belly=0.0, arm=1.0, reach=1.0, hand=1.0, leg=1.0, head=1.0,
                 skin='skin', torso=None, upper=None, fore=None, legs=None, boot=None, legless=False, claws=True, neck=1.0):
        common(m)
        self.m, self.hunch, self.broad, self.chest_k = m, hunch, broad, chest
        self.waist_k = waist
        torso, upper, fore = torso or skin, upper or torso or skin, fore or skin
        legs, boot = legs or skin, boot or skin
        self.skin = skin
        f = self.fwd
        m.bone('root', (0, 0, 0))
        m.bone('hips', (0, 0.92, -0.02), 'root')
        m.bone('chest', (0, 1.14, f(1.14) - 0.02), 'hips')
        m.bone('neck', (0, 1.48, f(1.48)), 'chest')
        hy = 1.56 + 0.04 * (head - 1)
        m.bone('head', (0, hy, f(hy) + 0.02), 'neck')
        m.bone('jaw', (0, hy + 0.02, f(hy) + 0.04), 'head')
        self.hz, self.hy = f(hy) + 0.03, hy + 0.11
        # trunk
        m.blob('hips', legs, (0, 0.93, -0.02), (0.165 * waist, 0.12, 0.125 * waist), k=0.06)
        m.limb('hips', torso, [((0, 0.96, -0.02), 0.13 * waist), ((0, 1.14, f(1.14) - 0.03), 0.125 * waist)], k=0.08)
        m.blob('chest', torso, (0, 1.3, f(1.3) - 0.01), (0.22 * broad, 0.2 * chest, 0.155 * chest), k=0.09)
        for s in (-1, 1):
            m.blob('chest', torso, (s * 0.095 * broad, 1.33, f(1.33) + 0.075 * chest), (0.1 * broad, 0.08, 0.07 * chest), k=0.045)
            m.blob('chest', torso, (s * 0.13 * broad, 1.42, f(1.42) - 0.075), (0.11 * broad, 0.085, 0.085), k=0.06)
        m.limb('chest', torso, [((-0.21 * broad, 1.42, f(1.42)), 0.092 * chest), ((0.21 * broad, 1.42, f(1.42)), 0.092 * chest)], k=0.07)
        if belly:
            m.blob('hips', torso, (0, 1.06, f(1.06) + 0.04 * belly), (0.15 * belly, 0.15 * belly, 0.13 * belly), k=0.08)
        m.limb('neck', skin, [((0, 1.42, f(1.42)), 0.075 * neck), ((0, hy + 0.04, f(hy) + 0.02), 0.062 * neck)], k=0.045)
        # arms
        self.shoulder, self.wrist = {}, {}
        for s, side in SIDES:
            up, lo, hd = f'armU{side}', f'armL{side}', f'hand{side}'
            sh = v(s * 0.27 * broad, 1.42, f(1.42) - 0.01)
            el = sh + v(s * 0.085, -0.3 * reach, -0.035)
            wr = el + v(s * 0.035, -0.28 * reach, 0.085)
            self.shoulder[side], self.wrist[side] = sh, wr
            m.bone(up, sh, 'chest')
            m.bone(lo, el, up)
            m.bone(hd, wr, lo)
            m.blob(up, upper, sh, (0.095 * arm, 0.1 * arm, 0.095 * arm), k=0.045)
            m.limb(up, upper, [(sh, 0.078 * arm), ((sh + el) / 2 + v(0, 0, 0.01), 0.073 * arm), (el, 0.05 * arm)], k=0.035)
            m.limb(lo, fore, [(el, 0.052 * arm), (el + (wr - el) * 0.3, 0.064 * arm), (wr, 0.034 * arm)], k=0.025)
            palm = wr + v(0, -0.055 * hand, 0.015)
            m.blob(hd, fore, palm, (0.045 * hand, 0.065 * hand, 0.038 * hand), k=0.022)
            for i in range(3):
                x = palm[0] + (i - 1) * 0.033 * hand
                a = (x, palm[1] - 0.04 * hand, palm[2] + 0.012)
                b = (x + (i - 1) * 0.008, palm[1] - 0.095 * hand, palm[2] + 0.045 * hand)
                c = (b[0], palm[1] - 0.135 * hand, palm[2] + 0.025 * hand)
                m.limb(hd, fore, [(a, 0.019 * hand), (b, 0.015 * hand), (c, 0.011 * hand)], k=0.007)
                if claws:
                    m.spike(hd, 'claw', c, (c[0], c[1] - 0.06 * hand, c[2] + 0.005), 0.011 * hand, bend=(0, 0, 0.016))
            m.limb(hd, fore, [((palm[0] - s * 0.035 * hand, palm[1], palm[2] + 0.015), 0.021 * hand), ((palm[0] - s * 0.05 * hand, palm[1] - 0.065 * hand, palm[2] + 0.055), 0.012 * hand)], k=0.008)
        # legs
        if not legless:
            for s, side in SIDES:
                th, sh_, ft = f'thigh{side}', f'shin{side}', f'foot{side}'
                hip, knee, ankle = v(s * 0.11 * waist, 0.91, -0.02), v(s * 0.135 * waist, 0.5, 0.03), v(s * 0.15 * waist, 0.1, -0.02)
                m.bone(th, hip, 'hips')
                m.bone(sh_, knee, th)
                m.bone(ft, ankle, sh_)
                m.limb(th, legs, [(hip, 0.1 * leg), ((hip + knee) / 2 + v(0, 0, 0.012), 0.084 * leg), (knee, 0.058 * leg)], k=0.03)
                m.limb(sh_, legs, [(knee, 0.06 * leg), (knee + (ankle - knee) * 0.3 + v(0, 0, -0.015), 0.07 * leg), (ankle, 0.042 * leg)], k=0.02)
                m.limb(sh_, boot, [(knee + (ankle - knee) * 0.55, 0.064 * leg), (ankle, 0.055 * leg)], k=0.008)
                m.limb(ft, boot, [(ankle, 0.056 * leg), ((s * 0.155 * waist, 0.052, 0.13), 0.05 * leg)], k=0.02)

    def fwd(self, y):
        return max(0.0, y - 0.9) * self.hunch

    def drape(self, p):
        """weights for cloth hanging from the waist: it follows the thighs as it falls."""
        low = np.clip((0.92 - p[:, 1]) / 0.5, 0, 1)
        left = np.clip(0.5 - p[:, 0] / 0.25, 0, 1)
        return {'hips': 1 - low * 0.6, 'thighL': low * 0.6 * left, 'thighR': low * 0.6 * (1 - left)}

    # ---- heads
    def face(self, mat=None, k=1.0, gap=0.045, brow=1.0, nose=True, muzzle=0.0, jaw=1.0, eye='eye', ears=0.0):
        """A bare head: skull, brow, sockets, cheek bones and a hinged jaw with teeth. muzzle pushes the face out."""
        m, mat, y, z = self.m, mat or self.skin, self.hy, self.hz
        m.blob('head', mat, (0, y + 0.02 * k, z - 0.01), (0.1 * k, 0.11 * k, 0.11 * k), k=0.035)
        m.blob('head', mat, (0, y + 0.045 * k, z + 0.07 * k), (0.092 * k, 0.03 * k * brow, 0.045 * k), k=0.022)
        m.blob('head', mat, (0, y - 0.04 * k, z + 0.055 * k), (0.07 * k, 0.048 * k, 0.062 * k + muzzle * 0.4), k=0.03)
        if muzzle:
            m.limb('head', mat, [((0, y - 0.025 * k, z + 0.06 * k), 0.055 * k), ((0, y - 0.04 * k, z + 0.09 * k + muzzle), 0.034 * k)], k=0.025)
        for s in (-1, 1):
            m.blob('head', mat, (s * 0.063 * k, y - 0.022 * k, z + 0.065 * k), (0.033 * k, 0.026 * k, 0.03 * k), k=0.016)
            if ears:
                m.add(tube([(s * 0.09 * k, y + 0.01, z - 0.02), (s * (0.09 * k + ears * 0.6), y + 0.05 + ears * 0.3, z - 0.05), (s * (0.09 * k + ears), y + 0.07 + ears * 0.6, z - 0.1)],
                           [0.034 * k, 0.02 * k, 0.002], 5, 2, flat=0.4), 'head', mat)
        eyes(m, 'head', eye, (0, y + 0.012 * k, z + 0.102 * k), gap * k, 0.017 * k, socket='black')
        if nose:
            m.blob('head', mat, (0, y - 0.022 * k, z + 0.112 * k + muzzle), (0.022 * k, 0.028 * k, 0.022 * k), k=0.014)
        mz = z + 0.08 * k + muzzle
        m.blob('head', 'mouth', (0, y - 0.068 * k, mz - 0.025), (0.042 * k, 0.014 * k, 0.05 * k), k=0.008)
        m.limb('jaw', mat, [((0, y - 0.075 * k, z + 0.01), 0.055 * k * jaw), ((0, y - 0.11 * k, mz - 0.012), 0.033 * k * jaw)], k=0.016)
        m.limb('jaw', 'mouth', [((0, y - 0.078 * k, z + 0.03), 0.022 * k), ((0, y - 0.092 * k, mz - 0.02), 0.014 * k)], k=0.006)
        fangs(m, 'head', 'jaw', y - 0.063 * k, mz + 0.008, 0.032 * k, 0.034 * k)

    def hair(self, mat, length=0.22, n=14):
        m, y, z = self.m, self.hy, self.hz
        for i in range(n):
            a = 0.75 + (2 * math.pi - 1.5) * i / (n - 1)
            x, c = math.sin(a) * 0.095, math.cos(a) * 0.1
            top = v(x, y + 0.085, z + c - 0.02)
            l = length * m.rng.uniform(0.7, 1.3)
            m.add(tube([top, top + v(x * 0.35, -l * 0.45, c * 0.25 - 0.02), top + v(x * 0.45, -l, c * 0.2 - 0.04)], [0.03, 0.022, 0.003], 4, 2, flat=0.45), 'head', mat)
        m.blob('head', mat, (0, y + 0.075, z - 0.025), (0.102, 0.065, 0.11), k=0.012)

    def beard(self, mat, length=0.22, n=7):
        m, y, z = self.m, self.hy, self.hz
        for i in range(n):
            u = i / (n - 1) * 2 - 1
            top = v(u * 0.062, y - 0.085 - 0.01 * (1 - abs(u)), z + 0.1 - 0.05 * u * u)
            l = length * (1 - 0.4 * u * u) * m.rng.uniform(0.85, 1.2)
            m.add(tube([top, top + v(u * 0.02, -l * 0.55, 0.03), top + v(u * 0.01, -l, 0.01)], [0.026, 0.02, 0.002], 4, 2, flat=0.5), 'jaw', mat)

    def hood(self, mat, deep=0.0):
        m, y, z = self.m, self.hy, self.hz
        m.blob('head', mat, (0, y + 0.075, z - 0.03), (0.128, 0.078, 0.14), k=0.014)
        m.blob('head', mat, (0, y - 0.01, z - 0.085), (0.12, 0.13, 0.075), k=0.016)
        f = z + 0.085 + deep
        m.add(tube([(-0.11, y - 0.1, z + 0.02), (-0.12, y + 0.03, f - 0.02), (-0.07, y + 0.11, f + 0.02), (0, y + 0.135, f + 0.035),
                    (0.07, y + 0.11, f + 0.02), (0.12, y + 0.03, f - 0.02), (0.11, y - 0.1, z + 0.02)], [0.022, 0.028, 0.032, 0.034, 0.032, 0.028, 0.022], 6, 3, flat=0.6), 'head', mat)
        m.add(tube([(0, y + 0.1, z - 0.08), (0, y + 0.08, z - 0.19), (0, y - 0.05, z - 0.21)], [0.07, 0.035, 0.003], 6, 3, flat=0.6), 'head', mat)

    def helm(self, mat, trim='strap', crest=None, slit=False):
        m, y, z = self.m, self.hy, self.hz
        m.blob('head', mat, (0, y + 0.075, z - 0.01), (0.122, 0.082, 0.132), k=0.01)
        loop(m, 'head', trim, (0, y + 0.045, z - 0.008), 0.12, 0.13, 0.012)
        for s in (-1, 1):
            m.add(tube([(s * 0.115, y + 0.04, z + 0.02), (s * 0.108, y - 0.05, z + 0.055), (s * 0.085, y - 0.095, z + 0.08)], [0.035, 0.028, 0.006], 5, 2, flat=0.3), 'head', mat)
        m.add(tube([(0, y + 0.08, z + 0.12), (0, y - 0.035, z + 0.145)], [0.014, 0.01], 5, 1, flat=0.6), 'head', mat)
        if slit:
            m.add(tube([(-0.11, y - 0.005, z + 0.085), (-0.05, y - 0.02, z + 0.14), (0.05, y - 0.02, z + 0.14), (0.11, y - 0.005, z + 0.085)], [0.038, 0.042, 0.042, 0.038], 6, 2, flat=0.35), 'head', mat)
            eyes(m, 'head', 'eye', (0, y + 0.02, z + 0.135), 0.042, 0.014)
        if crest:
            for i in range(8):
                a = i / 7 * 2.6 - 1.1
                p = v(0, y + 0.075 + math.cos(a) * 0.08, z - 0.01 - math.sin(a) * 0.13)
                m.add(tube([p, p + v(0, math.cos(a) * 0.1 + 0.02, -math.sin(a) * 0.08 - 0.04)], [0.026, 0.003], 4, 1, flat=0.35), 'head', crest)

    def horns(self, mat, size=1.0, sweep='ram'):
        m, y, z = self.m, self.hy, self.hz
        for s in (-1, 1):
            a = v(s * 0.08, y + 0.06, z + 0.01)
            if sweep == 'ram':
                pts = [a, a + v(s * 0.12, 0.08, -0.05) * size, a + v(s * 0.2, -0.03, -0.09) * size, a + v(s * 0.18, -0.12, 0.02) * size, a + v(s * 0.22, -0.11, 0.1) * size]
            elif sweep == 'up':
                pts = [a, a + v(s * 0.1, 0.09, -0.02) * size, a + v(s * 0.13, 0.22, 0.0) * size, a + v(s * 0.09, 0.33, 0.08) * size]
            else:  # back
                pts = [a, a + v(s * 0.07, 0.1, -0.08) * size, a + v(s * 0.1, 0.16, -0.2) * size, a + v(s * 0.1, 0.17, -0.34) * size]
            r = [0.036 * size] + [0.036 * size * (1 - i / (len(pts) - 1)) + 0.003 for i in range(1, len(pts))]
            m.add(tube(pts, r, 6, 3), 'head', mat)

    # ---- clothes
    def skirt(self, mat, hem=0.45, ragged=0.1, gap=0.0, flare=1.3, top=0.94, rx=0.19, rz=0.15, n=19, seed=4):
        m = self.m
        r = np.random.default_rng(seed)
        cols = np.linspace(gap, 2 * math.pi - gap, n)
        hems = [hem + (r.uniform(-0.02, ragged) if i % 2 else r.uniform(-ragged * 0.6, 0.02)) for i in range(n)]
        rows, edge = [], []
        for t, k in ((0.0, 1.0), (0.45, (1 + flare) / 2), (1.0, flare)):
            rows.append([(math.sin(a) * rx * self.waist_k * k * (1 + 0.07 * math.sin(a * 9) * t), top + (hems[i] - top) * t, math.cos(a) * rz * self.waist_k * k - 0.015) for i, a in enumerate(cols)])
            edge.append([t] * n)
        m.add(sheet(rows, edge), 'hips', mat, weights=self.drape)

    def belt(self, mat='strap', y=0.96, rx=0.18, rz=0.15, r=0.028, buckle='iron'):
        m = self.m
        loop(m, 'hips', mat, (0, y, self.fwd(y) - 0.012), rx * self.waist_k, rz * self.waist_k, r)
        if buckle:
            z = rz * self.waist_k + self.fwd(y) - 0.005
            m.add(tube([(-0.035, y, z + 0.02), (0, y, z + 0.034), (0.035, y, z + 0.02)], [0.026, 0.03, 0.026], 6, 1, flat=0.5), 'hips', buckle)

    def tabard(self, mat, hem=0.5, w=0.11, ragged=True):
        m, f = self.m, self.fwd
        for z, front in ((0.17 * self.chest_k, 1), (-0.17 * self.chest_k, -1)):
            rows = []
            for j, y in enumerate((1.45, 1.2, 0.95, 0.75, hem)):
                rows.append([(u * w * (1 + 0.12 * j), y + (0.05 * (i % 2) if j == 4 and ragged else 0),
                              z * (0.7 if j == 0 else 1.0 if j < 2 else 0.95 + 0.1 * (j - 2)) + f(min(y, 1.45))) for i, u in enumerate((-1, -0.5, 0, 0.5, 1))])

            def weights(p):
                up = np.clip((p[:, 1] - 0.98) / 0.25, 0, 1)
                d = self.drape(p)
                return {'chest': up, **{b: a * (1 - up) for b, a in d.items()}}

            m.add(sheet(rows), 'chest', mat, weights=weights)

    def cloak(self, mat, length=0.2, w=0.3, ragged=0.12, seed=9):
        m = self.m
        r = np.random.default_rng(seed)
        rows, edge = [], []
        for j in range(7):
            t = j / 6
            y = 1.47 + (length - 1.47) * t
            row = []
            for i in range(9):
                u = i / 8 * 2 - 1
                jag = r.uniform(-ragged, ragged) if j == 6 else 0
                row.append((u * w * self.broad * (0.9 + 0.35 * t), y + jag - (0.02 if abs(u) == 1 else 0),
                            -0.19 - 0.1 * t + abs(u) * 0.1 * (1 - t) + 0.025 * math.sin(i * 2.4) * t + self.fwd(y) * (1 - t)))
            rows.append(row)
            edge.append([t] * 9)

        def weights(p):
            up = np.clip((p[:, 1] - 0.85) / 0.4, 0, 1)
            return {'chest': up, 'hips': 1 - up}

        m.add(sheet(rows, edge), 'chest', mat, weights=weights)
        for s in (-1, 1):
            m.add(tube([(s * 0.04, 1.47, self.fwd(1.47) + 0.08), (s * 0.14 * self.broad, 1.5, self.fwd(1.5) + 0.01), (s * 0.19 * self.broad, 1.47, self.fwd(1.47) - 0.1)], [0.018, 0.022, 0.016], 5, 3), 'chest', mat)

    def pauldrons(self, mat='iron', k=1.0, spikes=0, spike='bone', both=True):
        m = self.m
        for s, side in SIDES:
            if side == 'L' and not both:
                continue
            c = self.shoulder[side] + v(s * 0.025, 0.045, 0)
            m.add(tube([c + v(-s * 0.09, 0.025, 0) * k, c + v(s * 0.02, 0.055, 0) * k, c + v(s * 0.1, -0.02, 0) * k, c + v(s * 0.13, -0.09, 0) * k],
                       [0.05 * k, 0.11 * k, 0.09 * k, 0.01], 8, 2), f'armU{side}', mat)
            loop(m, f'armU{side}', 'strap', c + v(s * 0.07, -0.02, 0) * k, 0.022 * k, 0.1 * k, 0.012 * k, tilt=0.0)
            for i in range(spikes):
                b = c + v(s * (0.0 + 0.045 * i), 0.1 - 0.02 * i, 0.03 - 0.03 * i) * k
                m.spike(f'armU{side}', spike, b, b + v(s * (0.05 + 0.04 * i), 0.13 - 0.02 * i, -0.02) * k, 0.028 * k)

    def harness(self, plate, trim):
        """Full war plate over the bare shape: gorget, ribbed breast, waist lames, tassets, knee and elbow cops,
        greaves and vambraces, each edged in the trim so it reads from across a field."""
        m, f = self.m, self.fwd
        k, b = self.chest_k, self.broad
        loop(m, 'chest', trim, (0, 1.47, f(1.47)), 0.11 * b, 0.11, 0.028)
        for s in (-1, 1):
            m.add(tube([(0, 1.25, f(1.25) + 0.165 * k), (s * 0.11 * b, 1.31, f(1.31) + 0.165 * k), (s * 0.2 * b, 1.42, f(1.42) + 0.1)], [0.014, 0.018, 0.01], 5, 4), 'chest', trim)
        m.add(tube([(0, 1.46, f(1.46) + 0.12), (0, 1.33, f(1.33) + 0.165 * k), (0, 1.2, f(1.2) + 0.135)], [0.012, 0.02, 0.012], 5, 4), 'chest', trim)
        for i, y in enumerate((1.15, 1.08, 1.01)):
            loop(m, 'hips' if y < 1.1 else 'chest', trim if i == 2 else plate, (0, y, f(y) - 0.02), 0.15 * self.waist_k + 0.008 * i, 0.135 * self.waist_k + 0.008 * i, 0.022)
        for s, side in SIDES:
            for i in range(3):
                top = v(s * (0.17 + 0.012 * i), 0.98 - 0.1 * i, 0.08 - 0.004 * i)
                m.add(tube([top, top + v(s * 0.02, -0.13, 0.015)], [0.085 - 0.008 * i, 0.07 - 0.008 * i], 7, 2, flat=0.3), f'thigh{side}', plate)
                m.add(tube([top + v(s * 0.02 - 0.07, -0.13, 0.03), top + v(s * 0.02 + 0.07, -0.13, 0.03)], [0.012, 0.012], 4, 2), f'thigh{side}', trim)
            knee, ankle = m.bones[f'shin{side}'][1], m.bones[f'foot{side}'][1]
            m.add(tube([knee + v(0, 0.07, 0.04), knee + v(0, 0.0, 0.085), knee + v(0, -0.07, 0.04)], [0.03, 0.065, 0.02], 7, 3), f'shin{side}', trim)
            m.spike(f'shin{side}', trim, knee + v(0, 0.01, 0.1), knee + v(0, 0.09, 0.19), 0.028)
            m.add(tube([knee + v(0, -0.07, 0.01), knee + (ankle - knee) * 0.5 + v(0, 0, 0.012), ankle + v(0, 0.02, 0)], [0.078, 0.072, 0.06], 8, 3), f'shin{side}', plate)
            m.add(tube([knee + v(0, -0.09, 0.09), ankle + v(0, 0.04, 0.072)], [0.014, 0.01], 5, 2), f'shin{side}', trim)
            el, wr = m.bones[f'armL{side}'][1], self.wrist[side]
            self.forearm_guard(plate, side, r=0.072)
            for u in (0.18, 0.92):
                loop(m, f'armL{side}', trim, el + (wr - el) * u, 0.07 - 0.02 * u, 0.07 - 0.02 * u, 0.012)
            m.spike(f'armL{side}', trim, el + v(0, 0.02, -0.04), el + v(s * 0.05, 0.09, -0.17), 0.032)

    def wraps(self, mat, bone, a, b, r, turns=3):
        a, b = v(a), v(b)
        for i in range(turns):
            p = a + (b - a) * (i + 0.5) / turns
            loop(self.m, bone, mat, p, r, r, 0.011, n=11, tilt=0.02)

    def forearm_guard(self, mat, side='L', r=0.07):
        m = self.m
        el = self.m.bones[f'armL{side}'][1]
        wr = self.wrist[side]
        m.add(tube([el + (wr - el) * 0.12, el + (wr - el) * 0.55, el + (wr - el) * 0.95], [r * 1.05, r, r * 0.65], 8, 2), f'armL{side}', mat)

    # ---- things held: all point forward and up out of the fist
    def grip(self, side='R'):
        return self.wrist[side] + v(0, -0.085, 0.035)

    def sword(self, side='R', length=0.62, width=0.05, blade='steel', curve=0.0):
        m, g, h = self.m, self.grip(side), f'hand{side}'
        d = unit(v(0, 0.35, 0.94))
        m.add(tube([g - d * 0.1, g + d * 0.04], [0.019, 0.019], 6, 1), h, 'strap')
        m.add(tube([g - d * 0.12, g - d * 0.095], [0.028, 0.02], 6, 1), h, 'iron')
        c = g + d * 0.055
        m.add(tube([c + v(-0.09, 0.02, 0), c, c + v(0.09, 0.02, 0)], [0.012, 0.022, 0.012], 5, 2), h, 'iron')
        up = unit(np.cross(d, v(1, 0, 0)))
        pts = [c + d * (length * t) + up * (curve * t * t) for t in (0, 0.35, 0.7, 1.0)]
        m.add(tube(pts, [width * 0.8, width, width * 0.85, 0.003], 6, 3, flat=0.22), h, blade)

    def axe(self, side='R', length=0.5, k=1.0, double=False, head='steel'):
        m, g, h = self.m, self.grip(side), f'hand{side}'
        d = unit(v(0, 0.55, 0.83))
        m.add(tube([g - d * 0.2, g + d * length], [0.022, 0.026], 7, 2), h, 'wood')
        top = g + d * (length - 0.07)
        up = unit(np.cross(d, v(1, 0, 0)))
        if up[1] < 0:
            up = -up
        for s in ((-1, 1) if double else (-1,)):
            n = up * s
            rows = [[top - d * 0.03 * k, top + d * 0.03 * k], [top + n * 0.1 * k - d * 0.09 * k, top + n * 0.1 * k + d * 0.09 * k],
                    [top + n * 0.19 * k - d * 0.15 * k, top + n * 0.19 * k + d * 0.13 * k]]
            for dx in (-0.012, 0.012):
                m.add(sheet([[p + v(dx * (1 - j * 0.45), 0, 0) for p in r] for j, r in enumerate(rows)], [[0.2] * 2, [0.6] * 2, [1.0] * 2]), h, head)
        loop(m, h, 'strap', top, 0.03, 0.03, 0.012, n=9)

    def club(self, side='R', length=0.62, k=1.0, mat='wood', studs='iron'):
        m, g, h = self.m, self.grip(side), f'hand{side}'
        d = unit(v(0, 0.5, 0.86))
        m.add(tube([g - d * 0.14, g + d * length * 0.5, g + d * length * 0.8, g + d * length], [0.024 * k, 0.038 * k, 0.085 * k, 0.05 * k], 8, 3), h, mat)
        for i in range(8):
            a = i * 2.4
            x, y = _perp(d)
            out = x * math.cos(a) + y * math.sin(a)
            p = g + d * length * (0.68 + 0.28 * (i % 3) / 2) + out * 0.07 * k
            m.spike(h, studs, p, p + out * 0.07 * k, 0.022 * k)

    def staff(self, side='R', length=1.5, top='orb', glow='eye', mat='wood'):
        m, g, h = self.m, self.grip(side), f'hand{side}'
        b, t = g + v(0, -g[1] + 0.12, -0.02), g + v(0, length - g[1] + 0.12, 0.08)
        m.add(tube([b, g, g + (t - g) * 0.55 + v(0.015, 0, 0.012), t], [0.018, 0.026, 0.022, 0.028], 7, 4), h, mat)
        if top == 'orb':
            c = t + v(0, 0.08, 0)
            m.add(tube([c + v(0, -0.05, 0), c, c + v(0, 0.055, 0)], [0.012, 0.055, 0.008], 8, 3), h, glow)
            for i in range(4):
                a = i * math.pi / 2 + 0.6
                o = v(math.cos(a), 0, math.sin(a))
                m.add(tube([t - v(0, 0.02, 0), t + o * 0.085 + v(0, 0.05, 0), c + o * 0.06 + v(0, 0.05, 0), c + o * 0.012 + v(0, 0.12, 0)], [0.018, 0.015, 0.01, 0.002], 4, 3), h, 'iron')
        elif top == 'ring':
            c = t + v(0, 0.12, 0)
            pts = [c + v(math.cos(a) * 0.13, math.sin(a) * 0.13, 0) for a in np.linspace(0, 2 * math.pi, 17)]
            m.add(tube(pts, [0.02] * 17, 6, 1), h, 'brass' if 'brass' in m.mats else 'iron')
            m.add(tube([c + v(0, -0.06, 0), c, c + v(0, 0.06, 0)], [0.01, 0.045, 0.01], 8, 3), h, glow)
        elif top == 'skull':
            c = t + v(0, 0.06, 0.01)
            m.add(tube([c + v(0, 0.07, -0.01), c, c + v(0, -0.07, 0.025)], [0.035, 0.068, 0.022], 9, 3), h, 'bone')
            for s in (-1, 1):
                m.add(tube([c + v(s * 0.03, 0.005, 0.055), c + v(s * 0.028, 0.005, 0.072)], [0.016, 0.006], 6, 1), h, glow)

    def spear(self, side='R', length=1.7, aim=(0, 0.32, 0.95)):
        m, g, h = self.m, self.grip(side), f'hand{side}'
        d = unit(v(*aim))
        m.add(tube([g - d * length * 0.42, g + d * length * 0.5], [0.02, 0.018], 6, 2), h, 'wood')
        t = g + d * length * 0.5
        m.add(tube([t, t + d * 0.07, t + d * 0.24], [0.02, 0.05, 0.002], 6, 3, flat=0.3), h, 'steel')

    def bow(self, side='L', length=1.0):
        m, g, h = self.m, self.grip(side), f'hand{side}'
        pts = [g + v(0, t * length / 2, 0.1 - 0.22 * t * t + (0.06 if abs(t) > 0.9 else 0)) for t in (-1, -0.93, -0.55, 0, 0.55, 0.93, 1)]
        m.add(tube(pts, [0.008, 0.014, 0.02, 0.027, 0.02, 0.014, 0.008], 6, 3), h, 'wood')
        m.add(tube([pts[0], pts[-1]], [0.004, 0.004], 3, 1), h, 'bone')

    def quiver(self, mat='strap'):
        m = self.m
        a, b = v(-0.13, 1.0, -0.2), v(0.12, 1.45, -0.24)
        m.add(tube([a, b], [0.05, 0.065], 8, 2), 'chest', mat)
        for i in range(5):
            p = b + v((i - 2) * 0.022, 0, (i % 2) * 0.025 - 0.012)
            t = p + v(0.07, 0.19, 0)
            m.add(tube([p, t], [0.006, 0.006], 3, 1), 'chest', 'wood')
            m.spike('chest', 'bone', t, t + v(0.03, 0.08, 0), 0.02, sides=3, flat=0.3)

    def shield(self, side='L', r=0.24, mat='wood', rim='iron'):
        m, h = self.m, f'armL{side}'
        s = -1 if side == 'L' else 1
        c = self.wrist[side] + v(s * 0.06, 0.08, 0.09)
        pts = lambda k, d: [c + v(s * d, math.sin(a) * r * k, math.cos(a) * r * k) * 1.0 for a in np.linspace(0, 2 * math.pi, 13)]
        rows = [pts(1.0, 0.0), pts(0.6, 0.035), pts(0.05, 0.055)]
        rows = [[c + (p - c) for p in row] for row in rows]
        m.add(sheet(rows, both=True), h, mat)
        m.add(tube(pts(1.0, 0.005), [0.022] * 13, 5, 1), h, rim)
        m.add(tube([c + v(s * 0.05, 0, 0), c + v(s * 0.11, 0, 0)], [0.055, 0.012], 8, 2), h, rim)


def _perp(d):
    d = unit(d)
    a = v(1, 0, 0) if abs(d[0]) < 0.9 else v(0, 1, 0)
    x = unit(np.cross(d, a))
    return x, np.cross(d, x)


# ------------------------------------------------------------------ four legs
class Quad:
    """Bones: root hips chest neck head jaw, tail1 2 3, armU/armL/paw L R (front), thigh/shin/foot L R (hind)."""

    def __init__(self, m, tall=1.0, girth=1.0, long=1.0, wide=1.0, chest=1.0, rump=1.0, hump=0.0, belly=0.0, neck=1.0, lift=0.0,
                 leg=1.0, hind=1.0, paw='claw', coat='fur', back=None, under=None, limb=None, sprawl=0.0, hock=True):
        common(m)
        back, under, limb = back or coat, under or coat, limb or coat
        self.m, self.coat = m, coat
        H = 0.84 * tall
        self.H = H
        fz, hz = 0.16 * long, -0.46 * long
        self.fz, self.hz = fz, hz
        m.bone('root', (0, 0, 0))
        m.bone('hips', (0, H - 0.05, hz * 0.9), 'root')
        m.bone('chest', (0, H + 0.02, 0.05 * long), 'root')
        nb = v(0, H + 0.13, fz + 0.18)
        head = v(0, H + 0.2 + lift, fz + 0.18 + 0.24 * neck)
        self.head = head
        m.bone('neck', nb, 'chest')
        m.bone('head', head, 'neck')
        m.bone('jaw', head + v(0, -0.08, 0.08), 'head')
        g = girth
        m.blob('chest', coat, (0, H + 0.02, fz), (0.25 * g * wide * chest, 0.29 * g * chest, 0.29 * chest), k=0.09)
        if hump:
            m.blob('chest', back, (0, H + 0.19 * g, fz - 0.01), (0.2 * g * wide * hump, 0.19 * g * hump, 0.25 * hump), k=0.09)
        m.blob('chest', under, (0, H - 0.15 * g, fz + 0.05), (0.16 * g * wide, 0.15 * g, 0.22), k=0.08)
        m.limb('chest', coat, [((0, H + 0.01, fz - 0.14), 0.2 * g * wide), ((0, H - 0.03, hz * 0.45), 0.16 * g * wide)], k=0.1)
        m.limb('hips', coat, [((0, H - 0.03, hz * 0.45), 0.16 * g * wide), ((0, H - 0.03, hz), 0.19 * g * wide * rump)], k=0.1)
        m.limb('hips', back, [((0, H + 0.08 * g, hz * 0.35), 0.09 * g), ((0, H + 0.08 * g, hz - 0.06), 0.1 * g * rump)], k=0.09)
        if belly:
            m.blob('chest', under, (0, H - 0.13 * belly, hz * 0.35), (0.2 * belly * wide, 0.16 * belly, 0.26 * belly), k=0.1)
        m.limb('neck', coat, [(v(0, H + 0.05, fz + 0.1), 0.19 * g), (head + v(0, -0.03, -0.05), 0.125 * g)], k=0.09)
        m.limb('neck', under, [(v(0, H - 0.08, fz + 0.18), 0.11 * g), (head + v(0, -0.13, -0.01), 0.075 * g)], k=0.07)
        for s, side in SIDES:
            fu, fl, fp = f'armU{side}', f'armL{side}', f'paw{side}'
            hu, hl, hf = f'thigh{side}', f'shin{side}', f'foot{side}'
            x1, x2 = s * (0.2 * wide * g + sprawl), s * (0.23 * wide * g + sprawl * 1.6)
            sh, el, wr = v(x1, H, fz + 0.07), v(x2, H * 0.54, fz + 0.01), v(x2 + s * sprawl * 0.2, 0.15, fz + 0.1)
            hip, knee = v(x1 * 0.85, H - 0.02, hz + 0.02), v(x1 * 1.05 + s * sprawl * 0.6, H * 0.6, hz + 0.17)
            ank = v(x2 * 0.96, H * 0.3 if hock else 0.16, hz - 0.11 if hock else hz)
            m.bone(fu, sh, 'chest'), m.bone(fl, el, fu), m.bone(fp, wr, fl)
            m.bone(hu, hip, 'hips'), m.bone(hl, knee, hu), m.bone(hf, ank, hl)
            m.blob(fu, coat, sh + v(0, 0.02, -0.02), (0.13 * g * leg, 0.22 * g, 0.17 * g), k=0.055)
            m.limb(fu, coat, [(sh + v(0, -0.07, -0.01), 0.108 * leg), (el, 0.064 * leg)], k=0.045)
            m.limb(fl, limb, [(el, 0.066 * leg), ((el + wr) / 2 + v(0, 0.02, 0.008), 0.068 * leg), (wr, 0.047 * leg)], k=0.02)
            m.blob(hu, coat, hip + v(0, -0.1, 0.02), (0.11 * g * leg * hind, 0.2 * g, 0.165 * g * rump), k=0.055, tilt=0.45)
            m.limb(hu, coat, [(hip + v(s * 0.02, -0.11, 0.06), 0.105 * leg * hind), (knee, 0.068 * leg * hind)], k=0.04)
            m.limb(hl, limb, [(knee, 0.068 * leg * hind), (ank, 0.047 * leg * hind)], k=0.025)
            toe = v(ank[0], 0.09, ank[2] + 0.09)
            m.limb(hf, limb, [(ank, 0.049 * leg * hind), (toe, 0.047 * leg * hind)], k=0.015)
            for bone, at in ((fp, wr), (hf, toe)):
                z = at[2] + 0.05
                if paw == 'hoof':
                    m.limb(bone, limb, [((at[0], at[1], at[2]), 0.045 * leg), ((at[0], 0.09, z - 0.015), 0.042 * leg)], k=0.01)
                    m.add(tube([(at[0], 0.095, z - 0.015), (at[0], 0.0, z)], [0.042 * leg, 0.062 * leg], 9, 2), bone, 'claw')
                    continue
                m.blob(bone, limb, (at[0], 0.065, z), (0.082 * leg, 0.062 * leg, 0.1 * leg), k=0.03)
                for i in (-1.5, -0.5, 0.5, 1.5):
                    x = at[0] + i * 0.038 * leg
                    tz = z + 0.085 * leg - abs(i) * 0.012
                    m.blob(bone, limb, (x, 0.04, tz), (0.025 * leg, 0.03 * leg, 0.038 * leg), k=0.008)
                    m.spike(bone, 'claw', (x, 0.045, tz + 0.02), (x + i * 0.007, 0.0, tz + 0.085), 0.015 * leg, bend=(0, 0.024, 0.008))

    def skull(self, k=1.0, muzzle=0.3, thick=1.0, mat=None, top=None, jaw=1.0, eye='eye', nose='black', teeth=True, brow=1.0, cheek=1.0, tusk=False, gape=0.0, shut=False):
        """Head with a muzzle of length `muzzle`, a hinged jaw and two rows of teeth."""
        m, h = self.m, self.head
        mat, top = mat or self.coat, top or mat or self.coat
        y, z = h[1], h[2]
        m.blob('head', mat, (0, y + 0.02 * k, z + 0.04 * k), (0.15 * k, 0.135 * k, 0.15 * k), k=0.05)
        tip = z + 0.08 * k + muzzle
        m.limb('head', mat, [((0, y + 0.005 * k, z + 0.1 * k), 0.095 * k * thick), ((0, y - 0.035 * k, tip), 0.056 * k * thick)], k=0.04)
        m.limb('head', top, [((0, y + 0.06 * k, z + 0.1 * k), 0.052 * k * thick), ((0, y + 0.0 * k, tip - 0.03), 0.038 * k * thick)], k=0.025)
        for s in (-1, 1):
            m.blob('head', top, (s * 0.07 * k, y + 0.095 * k, z + 0.12 * k), (0.062 * k, 0.038 * k * brow, 0.07 * k), k=0.025, tilt=0.25)
            m.blob('head', mat, (s * 0.11 * k * cheek, y - 0.03 * k, z + 0.07 * k), (0.072 * k * cheek, 0.085 * k, 0.09 * k), k=0.035)
        eyes(m, 'head', eye, (0, y + 0.052 * k, z + 0.195 * k), 0.082 * k, 0.022 * k, slant=0.5, socket=nose)
        m.blob('head', nose, (0, y - 0.015 * k, tip + 0.045 * k * thick), (0.05 * k * thick, 0.04 * k * thick, 0.036 * k), k=0.012)
        if shut:   # a grazer: lips together, no red showing
            m.limb('jaw', mat, [((0, y - 0.08 * k, z + 0.1 * k), 0.06 * k * jaw), ((0, y - 0.085 * k, tip - 0.035), 0.036 * k * jaw)], k=0.03)
            self.tip = v(0, y - 0.035 * k, tip)
            return
        m.blob('head', 'mouth', (0, y - 0.074 * k, z + 0.08 * k + muzzle * 0.55), (0.05 * k * thick, 0.028 * k, muzzle * 0.45), k=0.012)
        m.blob('jaw', mat, (0, y - 0.135 * k, z + 0.11 * k), (0.09 * k * jaw, 0.05 * k * jaw, 0.11 * k), k=0.02, tilt=0.18)
        m.limb('jaw', mat, [((0, y - 0.135 * k, z + 0.1 * k), 0.06 * k * jaw), ((0, y - 0.19 * k - gape, tip - 0.04), 0.034 * k * jaw)], k=0.02)
        m.limb('jaw', 'mouth', [((0, y - 0.1 * k, z + 0.12 * k), 0.032 * k), ((0, y - 0.16 * k - gape, tip - 0.05), 0.02 * k)], k=0.008)
        if teeth:
            for s in (-1, 1):
                m.spike('head', 'tooth', (s * 0.046 * k * thick, y - 0.06 * k, tip - 0.015), (s * 0.055 * k * thick, y - 0.16 * k, tip + 0.01), 0.019 * k, bend=(0, 0, 0.022 * k))
                m.spike('jaw', 'tooth', (s * 0.034 * k * jaw, y - 0.18 * k - gape, tip - 0.045), (s * (0.075 if tusk else 0.038) * k, y - (0.02 if tusk else 0.095) * k - gape, tip + (0.06 if tusk else -0.02)), (0.026 if tusk else 0.015) * k, bend=(s * (0.04 if tusk else 0), 0, 0.02 * k))
                for i in range(5):
                    u = tip - 0.055 - i * muzzle * 0.14
                    m.spike('head', 'tooth', (s * (0.046 + i * 0.006) * k * thick, y - 0.062 * k, u), (s * (0.05 + i * 0.006) * k * thick, y - (0.1 - (i % 2) * 0.012) * k, u + 0.006), 0.01 * k)
                    m.spike('jaw', 'tooth', (s * (0.032 + i * 0.006) * k * jaw, y - (0.175 - i * 0.012) * k - gape * (1 - i * 0.2), u - 0.02), (s * (0.035 + i * 0.006) * k * jaw, y - (0.135 - i * 0.01) * k - gape * (1 - i * 0.2), u - 0.014), 0.008 * k)
        self.tip = v(0, y - 0.035 * k, tip)

    def ears(self, mat, inner='mouth', h=0.22, w=0.062, spread=0.09, droop=0.0, k=1.0):
        m, at = self.m, self.head
        for s in (-1, 1):
            a = at + v(s * spread * k, 0.11 * k, 0.02)
            b = a + v(s * (h * 0.22 + droop * h * 0.6), h * 0.55 * (1 - droop), -0.05)
            c = a + v(s * (h * 0.36 + droop * h), h * (1 - droop * 1.5), -0.13 * min(1, h * 5))
            m.add(tube([a, b, c], [w, w * 0.65, 0.003], 6, 2, flat=0.42), 'head', mat)
            if inner:
                m.add(tube([a + v(0, 0.01, 0.022), b + v(0, -0.008, 0.024), c + v(0, -0.03, 0.028)], [w * 0.55, w * 0.36, 0.002], 4, 1, flat=0.3), 'head', inner)

    def tail(self, mat=None, length=0.62, r=0.105, tip=0.012, droop=0.35, bushy=1.0, under=None):
        m, H, hz = self.m, self.H, self.hz
        mat = mat or self.coat
        a = v(0, H + 0.04, hz - 0.13)
        pts = [a, a + v(0, -droop * 0.35, -length * 0.35), a + v(0, -droop * 0.75, -length * 0.66), a + v(0, -droop, -length)]
        m.bone('tail1', pts[0], 'hips'), m.bone('tail2', pts[1], 'tail1'), m.bone('tail3', pts[2], 'tail2')
        m.limb('tail1', mat, [(pts[0], r * 0.8), (pts[1], r * bushy)], k=0.04)
        m.limb('tail2', mat, [(pts[1], r * bushy), (pts[2], r * 0.75 * bushy)], k=0.04)
        m.limb('tail3', under or mat, [(pts[2], r * 0.75 * bushy), (pts[3], tip)], k=0.04)
        self.tail_pts = pts

    def mane(self, mat, leg_mat=None, k=1.0, under=None):
        """Thick locks round the neck, shoulders and haunches that break up the outline."""
        m, H, fz = self.m, self.H, self.fz
        h = self.head
        mid = (v(0, H + 0.05, fz + 0.1) + h) / 2
        ring_of_fur(m, 'neck', mat, mid, 0.2 * k, 0.22 * k, 12, -0.65, math.pi + 0.65, 1.0, 0.18 * k, 0.04 * k, 0.55)
        ring_of_fur(m, 'chest', mat, (0, H + 0.07, fz + 0.09), 0.25 * k, 0.27 * k, 10, -0.2, math.pi + 0.2, 1.0, 0.2 * k, 0.042 * k, 0.42)
        ring_of_fur(m, 'neck', under or mat, mid + v(0, -0.05, 0.05), 0.15 * k, 0.19 * k, 7, math.pi + 0.5, 2 * math.pi - 0.5, 0.55, 0.16 * k, 0.034 * k, 0.5)
        ring_of_fur(m, 'chest', mat, (0, H, fz - 0.14), 0.22 * k, 0.25 * k, 9, -0.5, math.pi + 0.5, 1.0, 0.15 * k, 0.036 * k, 0.28)
        ring_of_fur(m, 'hips', mat, (0, H - 0.02, self.hz), 0.2 * k, 0.2 * k, 8, 0.1, math.pi - 0.1, 1.0, 0.15 * k, 0.036 * k, 0.25)
        for s, side in SIDES:
            for i in range(3):
                lock(m, f'armL{side}', leg_mat or mat, (s * 0.24, H * 0.54 - i * 0.055, fz - 0.05), (s * 0.3, -0.35, -1), (0.12 - i * 0.015) * k, 0.024 * k)
                lock(m, f'thigh{side}', mat, (s * (0.24 - i * 0.02), H * 0.8 - i * 0.08, self.hz - 0.08), (s * 0.2, -0.5, -1), 0.13 * k, 0.03 * k)

    def spine_row(self, mat, n=9, h=0.12, r=0.03, lean=0.5, z0=None, z1=None, lift=0.24):
        m, H = self.m, self.H
        z0, z1 = self.fz + 0.14 if z0 is None else z0, self.hz - 0.08 if z1 is None else z1
        for i in range(n):
            t = i / max(1, n - 1)
            z = z0 + (z1 - z0) * t
            bone = 'chest' if z > self.hz * 0.45 else 'hips'
            y = H + lift - 0.09 * t
            k = h * (1 - 0.45 * t) * (1.0 if i % 2 == 0 else 0.7)
            m.spike(bone, mat, (0, y, z), (0, y + k, z - k * lean), r * (1 - 0.3 * t), bend=(0, k * 0.15, 0), sides=5, steps=2)
