"""Sculpts the bodies of players and townsfolk and writes them to apps/client/src/models/body-parts.js.

    python -m venv env && env/bin/pip install numpy scipy scikit-image fast-simplification
    env/bin/python build.py

Each part (head, trunk, arm, hand, leg, boot, hair) is flesh melted together as a signed distance field,
meshed, thinned and painted vertex by vertex: light from above, shade in the creases, highlights on the
ridges and brush strokes. The paint is stored as a zone (skin, shirt, hair...) and a shade, so the game can
still colour every part by the character's own choices and by the dye of worn gear.

Coordinates are the game's (figure.js): feet on y = 0, facing +z. Head and hair are measured from the neck
pivot; limbs are centred on x = 0 with +x away from the body.
"""
import base64
import json
import math
from pathlib import Path

import fast_simplification
import numpy as np
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

OUT = Path(__file__).resolve().parent.parent.parent / 'src' / 'models' / 'body-parts.js'
ZONES = ['skin', 'shirt', 'legs', 'boot', 'trim', 'hair', 'white', 'iris', 'lip', 'flush', 'sole', 'brow', 'vee', 'plate', 'edge', 'deep', 'strap', 'accent', 'leather']
Z = {n: i for i, n in enumerate(ZONES)}
HIP, KNEE_Y, SHOULDER, ELBOW_Y = 0.92, 0.48, 1.42, 1.12


def v(*a):
    return np.array(a, dtype=np.float64)


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


_LAT = np.random.default_rng(11).random((64, 64, 64))


def noise(p, freq, stretch=(1, 1, 1)):
    q = p * freq * np.asarray(stretch) + 17.31
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _LAT[(i[:, 0] + dx) % 64, (i[:, 1] + dy) % 64, (i[:, 2] + dz) % 64]
    return out


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- shapes
def cone(a, ra, b, rb, sq=(1, 1, 1)):
    """A round cone from a to b; sq squashes the cross-section (x, y, z)."""
    a, b, sq = v(*a), v(*b), v(*sq)

    def d(p):
        q, a2, b2 = p / sq, a / sq, b / sq
        ab = b2 - a2
        u = np.clip((q - a2) @ ab / max(ab @ ab, 1e-9), 0, 1)
        return (np.linalg.norm(q - a2 - u[:, None] * ab, axis=1) - (ra + (rb - ra) * u)) * sq.min()
    return d


def ell(c, r, tilt=(0, 0, 0)):
    c, r = v(*c), v(*r)
    rx, ry, rz = tilt
    Rx = np.array([[1, 0, 0], [0, math.cos(rx), -math.sin(rx)], [0, math.sin(rx), math.cos(rx)]])
    Ry = np.array([[math.cos(ry), 0, math.sin(ry)], [0, 1, 0], [-math.sin(ry), 0, math.cos(ry)]])
    Rz = np.array([[math.cos(rz), -math.sin(rz), 0], [math.sin(rz), math.cos(rz), 0], [0, 0, 1]])
    R = Rz @ Ry @ Rx

    def d(p):
        q = (p - c) @ R
        k0 = np.linalg.norm(q / r, axis=1)
        k1 = np.linalg.norm(q / (r * r), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return d


def rings(tbl, power=2.4):
    """A trunk through [y, half width, half depth, z] cross-sections, a little squarer than round."""
    t = np.array(tbl)

    def d(p):
        y = p[:, 1]
        rx, rz, z = (np.interp(y, t[:, 0], t[:, i]) for i in (1, 2, 3))
        k = (np.abs(p[:, 0] / rx) ** power + np.abs((p[:, 2] - z) / rz) ** power) ** (1 / power)
        side = (k - 1) * np.minimum(rx, rz)
        cap = np.maximum(t[0, 0] - y, y - t[-1, 0])
        return np.where(cap > 0, np.hypot(np.maximum(side, 0), cap), np.maximum(side, cap))
    return d


class Part:
    def __init__(self, voxel, tris, lite):
        self.voxel, self.tris, self.lite = voxel, tris, lite
        self.solids, self.cuts, self.disps, self.painters = [], [], [], []
        self.extra = []

    def add(self, zone, shape, k=0.012):
        self.solids.append((Z[zone], shape, k))

    def cut(self, shape, k=0.006, zone=None):
        self.cuts.append((shape, k, None if zone is None else Z[zone]))

    def disp(self, fn):
        self.disps.append(fn)

    def paint(self, fn):
        """fn(points, normals, shade, zones) may change shade and zones in place."""
        self.painters.append(fn)

    def build(self, lo, hi):
        h = self.voxel
        lo, hi = v(*lo), v(*hi)
        dims = np.ceil((hi - lo) / h).astype(int) + 1
        grid = np.stack(np.meshgrid(*[lo[i] + np.arange(dims[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        field = np.full(len(grid), 1.0)
        for _z, shape, k in self.solids:
            d = shape(grid)
            m = np.clip(0.5 + 0.5 * (field - d) / k, 0, 1)
            field = field * (1 - m) + d * m - k * m * (1 - m)
        for shape, k, _z in self.cuts:
            d = -shape(grid)
            m = np.clip(0.5 - 0.5 * (field - d) / k, 0, 1)
            field = field * (1 - m) + d * m + k * m * (1 - m)
        for fn in self.disps:
            near = np.abs(field) < 0.03
            field[near] -= fn(grid[near])
        field = field.reshape(dims).astype(np.float32)
        verts, faces, _n, _v = marching_cubes(field, 0.0, spacing=(h,) * 3)
        verts, faces = (verts + lo).astype(np.float32), faces[:, ::-1].astype(np.int32)

        def sample(p):
            return map_coordinates(field, ((p - lo) / h).T, order=1, mode='nearest')

        return [self._mesh(verts, faces, sample, n) for n in (int(self.tris * 0.65), self.lite // 2)]

    def _mesh(self, verts, faces, sample, target):
        V, F = fast_simplification.simplify(verts, faces, max(0.0, 1 - target / len(faces)), agg=4)
        V = V.astype(np.float64)
        e = self.voxel
        N = unit(np.stack([sample(V + d) - sample(V - d) for d in np.eye(3) * e], 1))
        tri = V[F]
        face_n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        if np.mean(np.sum(face_n * N[F[:, 0]], 1) > 0) < 0.5:
            F = F[:, ::-1]
        D = np.stack([shape(V) for _z, shape, _k in self.solids], 1)
        zones = np.array([z for z, _s, _k in self.solids])[D.argmin(1)]
        for shape, _k, z in self.cuts:
            if z is not None:
                zones[np.abs(shape(V)) < 0.004] = z
        # paint: light from above and the front, creases shaded, ridges picked out, broad brush strokes
        occ = 0
        for i, r in enumerate((0.008, 0.018, 0.035, 0.06)):
            occ = occ + np.clip((r - sample(V + N * r)) / r, 0, 1) * 0.75 ** i
        ao = np.clip(1 - occ / 2.0, 0, 1)
        c = e * 1.5
        curv = sum(sample(V + d) + sample(V - d) for d in np.eye(3) * c) - 6 * sample(V)
        curv = np.clip(curv / (c * 1.1), -1, 1)
        light = unit(v(0.2, 0.85, 0.5))
        shade = 0.94 + (N @ light) * 0.17 + curv * 0.2 + (noise(V, 26) - 0.5) * 0.2 + (noise(V, 70) - 0.5) * 0.09
        shade = shade * (0.5 + 0.5 * ao)
        for fn in self.painters:
            fn(V, N, shade, zones)
        return V, N, F, zones, np.clip(shade, 0.2, 1.55)


def ball(part, zone, c, r, tris=60):
    """A separate little solid (eyeball, iris) added after meshing."""
    part.extra.append((zone, v(*c), v(*r), tris))


def icosphere(c, r, sub):
    t = (1 + 5 ** 0.5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    V = [unit(v(*p)) for p in V]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        mid, G = {}, []

        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                mid[k] = len(V)
                V.append(unit(V[a] + V[b]))
            return mid[k]
        for a, b, d in F:
            ab, bd, da = m(a, b), m(b, d), m(d, a)
            G += [(a, ab, da), (b, bd, ab), (d, da, bd), (ab, bd, da)]
        F = G
    V = np.array(V)
    return c + V * r, unit(V / r), np.array(F)


# ---------------------------------------------------------------- the head
def head(female):
    P = Part(0.0036, 3400, 700)
    jaw = 0.76 if female else 1.0
    P.add('skin', cone((0, -0.06, -0.006), 0.037 if female else 0.056, (0, 0.085, -0.004), 0.034 if female else 0.05), 0.02)
    # skull, then the face laid on it: brow, cheekbones, muzzle, jaw and chin
    P.add('skin', ell((0, 0.172, -0.012), (0.09, 0.104, 0.098)), 0.02)
    P.add('skin', ell((0, 0.122, 0.018), (0.076 * jaw, 0.072, 0.072)), 0.024)
    if female:
        for s in (-1, 1):
            P.add('skin', ell((s * 0.036, 0.103, 0.043), (0.034, 0.04, 0.036)), 0.035)     # full cheeks: no hollows
    for s in (-1, 1):
        P.add('skin', cone((s * 0.064 * jaw, 0.09, -0.004), 0.016 if not female else 0.01, (s * 0.022 * jaw, 0.052 if not female else 0.056, 0.068), 0.01 if female else 0.018), 0.022)
        P.add('flush', ell((s * (0.05 if female else 0.047), 0.133 if female else 0.128, 0.062), (0.024, 0.017, 0.022)), 0.018)
        P.add('skin', cone((s * 0.008, 0.183, 0.082), 0.006 if female else 0.0125, (s * 0.062, 0.179, 0.062), 0.005 if female else 0.009), 0.016)
    P.add('skin', ell((0, 0.057 if female else 0.055, 0.069 if female else 0.07), (0.017 if female else 0.028, 0.017 if female else 0.022, 0.019 if female else 0.022)), 0.016)
    # eye sockets
    for s in (-1, 1):
        P.cut(ell((s * 0.033, 0.157, 0.098), (0.024, 0.017, 0.022)), 0.009)
    # nose: bridge, tip and wings
    P.add('skin', cone((0, 0.171, 0.081), 0.0055 if female else 0.0075, (0, 0.124, 0.103 if female else 0.112), 0.007 if female else 0.010), 0.008)
    P.add('flush', ell((0, 0.119 if female else 0.117, 0.1 if female else 0.108), (0.0082, 0.0075, 0.0085) if female else (0.011, 0.0095, 0.011)), 0.006)
    for s in (-1, 1):
        P.add('flush', ell((s * (0.0085 if female else 0.0115), 0.116 if female else 0.113, 0.092 if female else 0.094), (0.0062, 0.0052, 0.0068) if female else (0.0085, 0.007, 0.009)), 0.005)
    # lips and the line between them
    P.add('lip', ell((0, 0.0875, 0.087 if female else 0.089), (0.0175 if female else 0.025, 0.0036 if female else 0.0028, 0.0072 if female else 0.0075)), 0.006)
    P.add('lip', ell((0, 0.0745, 0.0845 if female else 0.087), (0.0145 if female else 0.018, 0.0048 if female else 0.0046, 0.0082)), 0.006)
    P.cut(ell((0, 0.0812, 0.1005), (0.026, 0.0015, 0.0085)), 0.002, 'lip')
    # lids over the eyes, and the eyes themselves
    for s in (-1, 1):
        P.add('skin', cone((s * 0.015, 0.1615, 0.0855), 0.0058, (s * 0.051, 0.164, 0.079), 0.005), 0.004)
        P.add('skin', cone((s * 0.019, 0.1495, 0.0835), 0.0038, (s * 0.049, 0.1515, 0.079), 0.0036), 0.004)
        ball(P, 'white', (s * 0.033, 0.156, 0.0755), (0.0142, 0.0102, 0.0105) if female else (0.0135, 0.0085, 0.0105))
        ball(P, 'iris', (s * 0.032, 0.156, 0.0852), (0.0058, 0.0056, 0.0022))
    # ears
    for s in (-1, 1):
        P.add('flush', ell((s * 0.091, 0.142, -0.008), (0.011, 0.028, 0.019), (-0.25, s * 0.35, 0)), 0.006)
        P.cut(ell((s * 0.103, 0.146, -0.003), (0.008, 0.014, 0.008)), 0.004)

    def paint(p, n, shade, zones):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        front = smooth(0.04, 0.07, z)
        # brows painted on, low over the nose: level and hard, never worried
        for s in (-1, 1):
            u = (x * s - 0.012) / 0.046
            line = (0.175 + u * 0.007 - (u - 0.62) ** 2 * 0.016) if female else (0.1705 + u * 0.0095 - (u - 0.6) ** 2 * 0.004)
            brow = (np.abs(y - line) < (0.0033 if female else 0.0075) * (1.1 - u * 0.45)) & (u > 0) & (u < 1) & (z > 0.055)
            zones[brow] = Z['brow']
            shade[brow] = (0.75 if female else 0.6) + (noise(p[brow], 160) - 0.5) * 0.6
        # warm and cold patches as a painter lays them: shade under the brow, cheeks, jaw and nostrils
        socket = np.exp(-(((np.abs(x) - 0.034) / 0.022) ** 2 + ((y - 0.157) / 0.016) ** 2)) * front
        shade *= 1 - (0.18 if female else 0.34) * socket * (zones == Z['skin'])
        shade *= 1 - 0.1 * smooth(0.175, 0.21, y)
        shade *= 1 + 0.14 * np.exp(-(((np.abs(x) - 0.046) / 0.018) ** 2 + ((y - 0.133) / 0.01) ** 2)) * front
        shade *= 1 + 0.12 * np.exp(-((x / 0.008) ** 2 + ((y - 0.142) / 0.03) ** 2)) * front
        shade *= 1 - 0.2 * smooth(0.045, 0.0, y)          # under the chin
        mouth = np.exp(-((x / 0.04) ** 2 + ((y - 0.082) / 0.026) ** 2)) * front * (zones != Z['lip'])
        shade[:] = shade + (np.maximum(shade, 0.98) - shade) * np.clip(mouth * 1.6, 0, 1)   # no shadow round the mouth
        white = zones == Z['white']
        lips = zones == Z['lip']
        shade[lips] *= 0.95
        seam = (np.abs(y - 0.0812) < 0.0018) & (np.abs(x) < 0.022)
        shade[seam] *= 1 - 0.4 * front[seam]
        shade *= 1 - 0.2 * np.exp(-((y - 0.19) / 0.011) ** 2) * front
        shade[white] = 0.72 - 0.45 * smooth(0.155, 0.163, y[white])
        iris = zones == Z['iris']
        shade[iris] = np.where(np.hypot(np.abs(x[iris]) - 0.0325, y[iris] - 0.156) < 0.0028, 0.25, 0.85)
    P.paint(paint)
    return P, (-0.13, -0.09, -0.14), (0.13, 0.3, 0.14)


def beard(long):
    """Jaw, chin and moustache in combed locks; the long one falls to the chest."""
    P = Part(0.0038, 900, 200)
    rng = np.random.default_rng(31 + long)
    for s in (-1, 1):
        P.add('hair', cone((s * 0.078, 0.122, 0.006), 0.011, (s * 0.058, 0.066, 0.05), 0.019), 0.012)
        P.add('hair', cone((s * 0.058, 0.066, 0.05), 0.019, (s * 0.012, 0.045, 0.078), 0.022), 0.012)
        P.add('hair', cone((s * 0.005, 0.098, 0.103), 0.0075, (s * 0.036, 0.078, 0.086), 0.0042), 0.004)   # moustache
    P.add('hair', ell((0, 0.044, 0.07), (0.042, 0.028, 0.032)), 0.014)
    for i in range(11):
        a = -1.0 + i * 0.2
        x, z = math.sin(a) * 0.062, 0.012 + math.cos(a) * 0.066
        drop = (0.17 if long else 0.03) * (1 - abs(a) * 0.55) + rng.random() * 0.018
        P.add('hair', cone((x, 0.062, z), 0.014, (x * (0.55 if long else 0.85), 0.05 - drop, z + (0.028 if long else 0.008)), 0.004), 0.008)
    if long:
        P.add('hair', cone((0, 0.04, 0.072), 0.034, (0, -0.1, 0.112), 0.012), 0.016)
    P.disp(lambda p: (noise(np.stack([p[:, 0] * 260, p[:, 1] * 30, p[:, 2] * 60], 1), 1.0) - 0.5) * 0.0042)

    def paint(p, n, shade, zones):
        shade += (noise(np.stack([p[:, 0] * 300, p[:, 1] * 40, p[:, 2] * 90], 1), 1.0) - 0.5) * 0.55
    P.paint(paint)
    return P, (-0.12, -0.23, -0.04), (0.12, 0.16, 0.16)


# ---------------------------------------------------------------- trunk and hips
MALE = [[0.87, 0.146, 0.102, 0], [1.02, 0.126, 0.088, 0], [1.17, 0.154, 0.102, 0.008], [1.31, 0.205, 0.122, 0.01], [1.43, 0.224, 0.108, 0], [1.497, 0.19, 0.088, -0.005], [1.55, 0.06, 0.06, 0]]
FEMALE = [[0.87, 0.168, 0.108, 0], [1.03, 0.108, 0.078, 0], [1.17, 0.128, 0.092, 0.008], [1.3, 0.166, 0.104, 0.008], [1.42, 0.186, 0.096, 0], [1.49, 0.16, 0.078, -0.005], [1.545, 0.052, 0.054, 0]]


def trunk(female):
    P = Part(0.0065, 2200, 420)
    P.add('shirt', rings(FEMALE if female else MALE), 0.02)
    if female:
        for s in (-1, 1):
            P.add('shirt', ell((s * 0.068, 1.285, 0.072), (0.062, 0.058, 0.06)), 0.035)
    else:
        for s in (-1, 1):
            P.add('shirt', ell((s * 0.086, 1.335, 0.075), (0.085, 0.055, 0.032), (0, s * 0.3, s * 0.18)), 0.05)
        P.cut(cone((0, 1.27, 0.152), 0.006, (0, 1.42, 0.14), 0.01), 0.02)
    for s in (-1, 1):
        P.add('shirt', cone((s * 0.045, 1.53, -0.03), 0.038, (s * 0.175, 1.462, -0.014), 0.034), 0.035)   # the slope of the neck to the shoulder
        P.add('shirt', ell((s * 0.075, 1.34, -0.07), (0.075, 0.09, 0.045)), 0.03)                        # shoulder blades
    P.cut(cone((0, 1.1, -0.125), 0.004, (0, 1.42, -0.138), 0.008), 0.028)

    def folds(p):
        waist = np.exp(-((p[:, 1] - 1.07) / 0.06) ** 2)
        a = np.arctan2(p[:, 0], p[:, 2])
        gather = waist * np.sin(a * 17 + noise(p, 9) * 5) * 0.0055                      # pleats pulled in by the belt
        drag = np.exp(-((p[:, 1] - (1.22 + np.abs(p[:, 0]) * 0.75)) / 0.022) ** 2) * 0.006 * (np.abs(p[:, 0]) > 0.05)  # pull from the armpits
        return gather - drag + (noise(p, 14, (1.8, 0.6, 1.8)) - 0.5) * 0.006
    P.disp(folds)

    def paint(p, n, shade, zones):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        arm = smooth(0.12, 0.2, np.abs(x)) * smooth(1.38, 1.22, y)
        shade *= 1 - 0.3 * arm                                            # under the arms
        shade *= 0.88 + 0.24 * smooth(1.0, 1.44, y)                       # darker towards the waist
        if not female:
            shade *= 1 - 0.16 * np.exp(-((y - (1.275 + np.abs(x) * 0.12)) / 0.016) ** 2) * smooth(0.05, 0.09, z) * smooth(0.2, 0.14, np.abs(x))
        shade *= 1 - 0.1 * np.exp(-(x / 0.012) ** 2) * smooth(1.33, 1.2, y)
        rx = np.interp(y, [r[0] for r in (FEMALE if female else MALE)], [r[1] for r in (FEMALE if female else MALE)])
        for line, lit in (((np.abs(x) < 0.0045) & (z < -0.05), (np.abs(x - 0.011) < 0.004) & (z < -0.05)),          # down the back
                          ((np.abs(y - 1.335 - 0.9 * x * x) < 0.0045) & (z < -0.03), (np.abs(y - 1.323 - 0.9 * x * x) < 0.004) & (z < -0.03)),  # yoke
                          ((np.abs(z) < 0.006) & (np.abs(x) > rx * 0.85) & (y < 1.3), (np.abs(z - 0.012) < 0.005) & (np.abs(x) > rx * 0.85) & (y < 1.3))):
            shade[line] *= 0.5
            shade[lit] *= 1.28
        vee = (z > 0.03) & (y > 1.415 + np.abs(x) * 2.6) & (y < 1.53)
        zones[vee] = Z['vee']
        shade[vee] *= 0.8
    P.paint(paint)
    return P, (-0.27, 0.83, -0.17), (0.27, 1.59, 0.19)


def pelvis(female):
    P = Part(0.0065, 500, 120)
    P.add('legs', rings([[0.845, 0.1, 0.072, 0], [0.9, 0.146 if female else 0.13, 0.09, 0], [0.975, 0.1 if female else 0.11, 0.074, 0]]), 0.02)
    for s in (-1, 1):
        P.add('legs', ell((s * 0.062, 0.885, -0.03), (0.062, 0.062, 0.058)), 0.03)
    return P, (-0.2, 0.8, -0.14), (0.2, 1.01, 0.14)


def shell(base, off, thick, clip):
    """A layer of cloth, leather or metal lying `off` outside `base`, kept where clip(p) < 0."""
    def d(p):
        b = base(p)
        return np.maximum(np.maximum(b - off - thick, off - b), clip(p))
    return d


def band(y0, y1):
    return lambda p: np.maximum(y0 - p[:, 1], p[:, 1] - y1)


def skirt(female):
    """The skirt of the tunic, hanging in folds from the belt to a worn, uneven hem."""
    P = Part(0.0048, 1100, 200)
    f = 0.016 if female else 0.0
    top = (0.155, 0.105) if female else (0.138, 0.1)
    base = rings([[0.76, 0.186 + f, 0.132 + f, 0], [0.9, 0.172 + f, 0.124, 0], [1.01, top[0] if not female else 0.12, top[1] if not female else 0.09, 0]])

    def folded(p):
        a = np.arctan2(p[:, 0], p[:, 2])
        depth = smooth(0.99, 0.82, p[:, 1])
        return base(p) - depth * (np.sin(a * 11 + 1.3) * 0.0075 + np.sin(a * 5) * 0.004)

    def hem(p):
        a = np.arctan2(p[:, 0], p[:, 2])
        ragged = (noise(np.stack([a * 9, a * 0, a * 0], 1), 1.0) - 0.5) * 0.03
        slit = 0.05 * np.exp(-((np.abs(a) - 1.57) / 0.07) ** 2)
        return np.maximum(0.792 + ragged + slit - p[:, 1], p[:, 1] - 1.0)
    P.add('shirt', shell(folded, 0.0, 0.011, hem), 0.002)
    P.add('trim', shell(folded, 0.004, 0.011, lambda p: np.maximum(hem(p), p[:, 1] - 0.828)), 0.002)

    def paint(p, n, shade, zones):
        a = np.arctan2(p[:, 0], p[:, 2])
        shade *= 1 + (np.sin(a * 11 + 1.3) * 0.22 + np.sin(a * 5) * 0.1) * smooth(0.99, 0.85, p[:, 1])
        stitch = (np.abs(p[:, 1] - 0.842) < 0.004) & (np.sin(a * 60) > -0.2)
        shade[stitch] *= 1.4
    P.paint(paint)
    return P, (-0.24, 0.73, -0.18), (0.24, 1.03, 0.18)


def yoke(female):
    """A leather piece over the shoulders and upper back with a standing collar: the shape seen from behind."""
    P = Part(0.0048, 1100, 200)
    tbl = rings(FEMALE if female else MALE)
    slopes = [cone((s * 0.045, 1.53, -0.03), 0.038, (s * 0.175, 1.462, -0.014), 0.034) for s in (-1, 1)]

    def base(p):
        return np.minimum(np.minimum(tbl(p), slopes[0](p)), slopes[1](p))
    w = 0.86 if female else 1.0

    def cut(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        low = np.where(z < 0, 1.345 + np.abs(x) * 0.3 - 0.07 * np.exp(-(x / 0.05) ** 2), 1.462 + np.abs(x) * 0.06)
        neck = 0.052 * w - np.hypot(x, z)                    # leave the neck clear
        front = np.where((z > 0) & (y > 1.415 + np.abs(x) * 2.6), 1.0, -1.0) * 0.01
        return np.maximum(np.maximum(np.maximum(low - y, np.abs(x) - 0.185 * w), neck), front)
    P.add('leather', shell(base, 0.007, 0.012, cut), 0.002)
    P.add('trim', shell(base, 0.012, 0.011, lambda p: np.maximum(cut(p), -(cut(p) + 0.014))), 0.002)
    collar = cone((0, 1.47, -0.006), 0.07 * w, (0, 1.58, -0.006), 0.052 * w)
    P.add('leather', shell(collar, 0.0, 0.009, lambda p: np.maximum(band(1.49, 1.562)(p), p[:, 2] - 0.04)), 0.003)
    for s in (-1, 1):
        for x, y, z in ((0.14, 1.42, -0.108), (0.07, 1.385, -0.125)):
            ball(P, 'trim', (s * x * w, y, z * w), (0.008, 0.008, 0.006))
    P.paint(lambda p, n, s, zn: s.__imul__(1 + 0.3 * smooth(1.45, 1.52, p[:, 1]) + (noise(p, 38) - 0.5) * 0.35))
    return P, (-0.23, 1.28, -0.17), (0.23, 1.6, 0.17)


# ---------------------------------------------------------------- arms
def upper_arm(bare):
    """+x is away from the body. The shoulder is a full round deltoid, then bicep and tricep."""
    P = Part(0.0048, 700, 150)
    z = 'skin' if bare else 'shirt'
    if bare:
        P.add(z, ell((0.0, 1.40, 0), (0.064, 0.068, 0.068), (0, 0, -0.25)), 0.025)
        P.add(z, cone((-0.03, 1.46, 0), 0.026, (0.006, 1.40, 0), 0.058), 0.025)
        P.add(z, cone((0.002, 1.38, 0), 0.053, (0.0, 1.10, 0), 0.042), 0.025)
        P.add(z, ell((0.0, 1.25, 0.012), (0.049, 0.084, 0.05)), 0.02)
        P.add(z, ell((0.002, 1.28, -0.018), (0.046, 0.09, 0.047)), 0.02)
    else:
        # a sleeve hangs from the shoulder seam and gathers at the elbow
        P.add(z, cone((-0.028, 1.455, 0), 0.03, (0.002, 1.39, 0), 0.058), 0.025)
        P.add(z, cone((0.002, 1.39, 0), 0.058, (0.0, 1.17, 0), 0.046), 0.02)
        P.add(z, cone((0.0, 1.17, 0), 0.048, (0.0, 1.10, 0), 0.047), 0.015)

        def folds(p):
            a = np.arctan2(p[:, 0], p[:, 2])
            gather = np.exp(-((p[:, 1] - 1.17) / 0.045) ** 2) * np.sin(p[:, 1] * 170 + np.sin(a * 2) * 2.2) * 0.0028
            hang = np.sin(a * 5 + p[:, 1] * 22) * 0.0028 * smooth(1.42, 1.34, p[:, 1])
            return gather + hang
        P.disp(folds)

        def seam(p, n, shade, zones):
            line = (np.abs(p[:, 1] - (1.405 - p[:, 0] * 0.35)) < 0.0045)
            shade[line] *= 0.45
            shade[(np.abs(p[:, 1] - (1.395 - p[:, 0] * 0.35)) < 0.004)] *= 1.3
        P.paint(seam)
    P.paint(lambda p, n, s, zn: s.__imul__((1 - 0.28 * smooth(0.0, -0.05, p[:, 0]) * smooth(1.38, 1.3, p[:, 1]))))
    return P, (-0.1, 1.06, -0.11), (0.11, 1.52, 0.11)


def forearm(bare):
    P = Part(0.0042, 600, 130)
    z = 'skin' if bare else 'shirt'
    P.add(z, cone((0, 1.145, 0), 0.043, (0, 1.055, -0.002), 0.048), 0.02)
    P.add(z, cone((0, 1.055, -0.002), 0.048, (0, 0.885, 0.004), 0.029), 0.02)
    P.add(z, ell((0.008, 1.06, 0.004), (0.044, 0.07, 0.046)), 0.02)
    if not bare:
        P.add('leather', cone((0, 0.985, 0.004), 0.046, (0, 0.89, 0.004), 0.039), 0.003)       # a laced leather cuff
        P.add('trim', cone((0, 0.987, 0.003), 0.049, (0, 0.975, 0.003), 0.048), 0.002)
        P.add('trim', cone((0, 0.925, 0.004), 0.041, (0, 0.885, 0.004), 0.039), 0.004)
        P.disp(lambda p: np.exp(-((p[:, 1] - 1.11) / 0.035) ** 2) * (noise(p, 38, (0.6, 2.4, 0.6)) - 0.5) * 0.016)
    return P, (-0.09, 0.85, -0.09), (0.09, 1.21, 0.09)


def hand():
    """A right hand hanging by the thigh, palm in (-x), fingers curled round where a grip sits."""
    P = Part(0.0026, 900, 160)
    E = ELBOW_Y
    P.add('skin', cone((0, E - 0.225, 0.004), 0.028, (0.002, E - 0.268, 0.008), 0.027, (0.82, 1, 1.15)), 0.01)
    P.add('skin', ell((0.002, E - 0.272, 0.01), (0.022, 0.036, 0.036)), 0.012)
    for i, (z, ln) in enumerate(((0.035, 0.95), (0.016, 1.06), (-0.003, 1.0), (-0.021, 0.82))):
        a, b = (0.008, E - 0.295, z), (0.006, E - 0.295 - 0.032 * ln, z * 1.04)
        c = (-0.018, E - 0.3 - 0.038 * ln, z * 1.04)
        d = (-0.028, E - 0.31 - 0.016 * ln, z)
        P.add('flush', ell((a[0] + 0.006, a[1], a[2]), (0.01, 0.01, 0.01)), 0.006)
        P.add('skin', cone(a, 0.0105, b, 0.0096), 0.004)
        P.add('skin', cone(b, 0.0096, c, 0.0088), 0.003)
        P.add('skin', cone(c, 0.0088, d, 0.0078), 0.003)
    P.add('skin', cone((-0.006, E - 0.245, 0.028), 0.017, (-0.024, E - 0.285, 0.046), 0.012), 0.008)
    P.add('skin', cone((-0.024, E - 0.285, 0.046), 0.012, (-0.032, E - 0.318, 0.04), 0.009), 0.004)
    return P, (-0.06, 0.73, -0.06), (0.06, 0.93, 0.08)


def hand_rest():
    """An empty hand: fingers together and hanging, a little bent, the thumb lying along them."""
    P = Part(0.0026, 800, 150)
    E = ELBOW_Y
    P.add('skin', cone((0, E - 0.225, 0.004), 0.028, (0.001, E - 0.268, 0.008), 0.025, (0.72, 1, 1.2)), 0.01)
    P.add('skin', ell((0.0, E - 0.275, 0.008), (0.016, 0.036, 0.034)), 0.012)
    for z, ln in ((0.03, 0.95), (0.013, 1.06), (-0.004, 1.0), (-0.02, 0.8)):
        a, b = (0.002, E - 0.3, z), (-0.003, E - 0.3 - 0.028 * ln, z)
        c = (-0.014, E - 0.3 - 0.048 * ln, z)
        P.add('skin', cone(a, 0.0098, b, 0.009), 0.005)
        P.add('skin', cone(b, 0.009, c, 0.0076), 0.004)
    P.add('skin', cone((-0.004, E - 0.25, 0.028), 0.014, (-0.01, E - 0.29, 0.042), 0.01), 0.008)
    P.add('skin', cone((-0.01, E - 0.29, 0.042), 0.01, (-0.014, E - 0.318, 0.04), 0.0082), 0.004)
    return P, (-0.06, 0.73, -0.06), (0.06, 0.93, 0.08)


# ---------------------------------------------------------------- legs
def thigh():
    P = Part(0.0055, 600, 130)
    P.add('legs', cone((0, HIP - 0.01, 0), 0.068, (0, KNEE_Y - 0.015, 0), 0.05), 0.025)
    P.add('legs', ell((0.006, 0.77, 0.008), (0.066, 0.14, 0.068)), 0.03)
    P.add('legs', ell((-0.004, 0.6, 0.014), (0.048, 0.09, 0.05)), 0.02)
    P.disp(lambda p: (np.exp(-((p[:, 1] - 0.89) / 0.05) ** 2) * (noise(p, 24, (0.8, 2.6, 0.8)) - 0.5) * 0.013
                      + np.exp(-((p[:, 1] - 0.51) / 0.04) ** 2) * (noise(p, 36, (0.6, 2.6, 0.6)) - 0.5) * 0.013))
    P.paint(lambda p, n, s, zn: s.__imul__((1 - 0.25 * smooth(0.0, -0.06, p[:, 0])) * (1 - 0.18 * smooth(0.86, 0.93, p[:, 1]))))
    return P, (-0.13, 0.4, -0.13), (0.13, 1.03, 0.13)


def shin():
    P = Part(0.005, 500, 110)
    K = KNEE_Y
    P.add('legs', cone((0, K + 0.02, 0), 0.054, (0, K - 0.14, -0.004), 0.05), 0.02)
    P.add('legs', ell((0, K - 0.11, -0.018), (0.052, 0.11, 0.055)), 0.028)
    P.add('legs', cone((0, K - 0.14, -0.004), 0.05, (0, K - 0.4, 0), 0.034), 0.022)
    P.disp(lambda p: np.exp(-((p[:, 1] - 0.3) / 0.035) ** 2) * (noise(p, 36, (0.7, 2.8, 0.7)) - 0.5) * 0.014)
    return P, (-0.1, 0.04, -0.11), (0.1, 0.57, 0.1)


def boot():
    P = Part(0.0048, 900, 180)
    K = KNEE_Y
    P.add('boot', cone((0, K - 0.21, -0.004), 0.062, (0, K - 0.34, -0.002), 0.047), 0.015)
    P.add('boot', cone((0, K - 0.34, -0.002), 0.047, (0, K - 0.425, -0.002), 0.049), 0.015)
    P.add('boot', ell((0, 0.056, 0.02), (0.058, 0.05, 0.085)), 0.022)
    P.add('boot', ell((0, 0.044, 0.096), (0.056, 0.038, 0.066)), 0.022)
    P.add('trim', cone((0, K - 0.19, -0.004), 0.07, (0, K - 0.228, -0.004), 0.068), 0.004)
    P.add('trim', cone((0, K - 0.385, 0.0), 0.053, (0, K - 0.402, 0.0), 0.054), 0.003)
    P.add('sole', rings([[0.0, 0.056, 0.118, 0.042], [0.022, 0.058, 0.122, 0.042]], 2.8), 0.003)
    P.cut(rings([[-0.05, 0.2, 0.3, 0.03], [0.0, 0.2, 0.3, 0.03]]), 0.002)
    P.disp(lambda p: np.exp(-((p[:, 1] - 0.09) / 0.02) ** 2) * (noise(p, 60, (0.6, 2.4, 0.8)) - 0.5) * 0.008 * (p[:, 2] > 0.02))
    P.paint(lambda p, n, s, zn: s.__imul__(1 + 0.25 * smooth(0.06, 0.14, p[:, 2]) * smooth(0.03, 0.07, p[:, 1])))
    return P, (-0.1, -0.02, -0.11), (0.1, 0.33, 0.19)


# ---------------------------------------------------------------- hair
def skull_cap(grow):
    return ell((0, 0.174, -0.012), (0.09 + grow, 0.108 + grow, 0.098 + grow))


def hairdo(style, female):
    """style 0: short and swept, 1: long, 2: tied up."""
    P = Part(0.0045, 1400 if style == 1 else 1100, 240)
    rng = np.random.default_rng(5 + style + 10 * female)
    P.add('hair', skull_cap(0.013), 0.01)

    def low(a):
        """The hairline: how far down the hair reaches at angle a (0 = face)."""
        f, s, b = {0: (0.232, 0.15, 0.085), 1: (0.234, 0.04, -0.06), 2: (0.238, 0.19, 0.13)}[style]
        if female:
            s, b = s - 0.06, b - 0.05
        t = np.abs(a) / (math.pi / 2)
        return np.where(t < 1, f + (s - f) * np.clip(t * 1.25 - 0.25, 0, 1) ** 0.8, s + (b - s) * (t - 1))

    def under(p):
        a = np.arctan2(p[:, 0], p[:, 2] + 0.012)
        jag = (noise(np.stack([a * 3, a * 0, a * 0], 1), 3.5) - 0.5) * 0.02
        return p[:, 1] - (low(a) + jag)                    # negative below the hairline

    def lock(a0, y0, a1, y1, r0, r1, lift=0.016):
        def at(a, y, out):
            k = math.sqrt(max(0.05, 1 - ((y - 0.174) / 0.112) ** 2)) if y > 0.174 else 1
            return (math.sin(a) * (0.09 + out) * k, y, -0.012 + math.cos(a) * (0.098 + out) * k)
        m = at((a0 + a1) / 2, (y0 + y1) / 2 + 0.012, lift + 0.006)
        s = at(a0, y0, lift * 0.6)
        e = at(a1, y1, lift)
        P.add('hair', cone(s, r0, m, (r0 + r1) / 2), 0.006)
        P.add('hair', cone(m, (r0 + r1) / 2, e, r1), 0.006)

    P.cut(lambda p: np.where((p[:, 1] > -0.03) | (np.abs(p[:, 2]) < 0.2), under(p), 1.0), 0.004)
    if style == 0:
        # a side parting, the fringe swept across the brow
        for i in range(8):
            a = -0.55 + i * 0.17
            lock(0.6, 0.285 - rng.random() * 0.008, a - 0.25, 0.232 - rng.random() * 0.012 + (0.006 if a > 0 else 0), 0.017, 0.004, 0.014)
        for i in range(16):
            a = i / 16 * 2 * math.pi + 0.2
            if abs(math.atan2(math.sin(a), math.cos(a))) < 0.8:
                continue
            lock(a * 0.9, 0.285, a + 0.15, float(low(math.atan2(math.sin(a), math.cos(a)))) + 0.012, 0.018, 0.005, 0.008)
    elif style == 1:
        for i in range(20):
            a = 0.75 + i / 19 * (2 * math.pi - 1.5)
            aa = math.atan2(math.sin(a), math.cos(a))
            end = float(low(aa)) - 0.01 - rng.random() * 0.025 - (0.1 if female and abs(aa) > 1.3 else 0)
            out = 0.014 + max(0, 0.12 - end) * 0.14
            lock(a * 0.92, 0.27, a + rng.random() * 0.14 - 0.07, end, 0.028, 0.012, out * 0.8)
        for i in range(13):
            a = 1.6 + i / 12 * (2 * math.pi - 3.2)
            aa = math.atan2(math.sin(a), math.cos(a))
            lock(a, 0.2, a, float(low(aa)) - (0.08 if female else 0.0), 0.03, 0.016, 0.01)
        for s in (-1, 1):
            lock(s * 0.08, 0.29, s * 0.95, 0.19, 0.02, 0.008, 0.014)
            lock(s * 0.5, 0.27, s * 1.15, 0.07 if female else 0.11, 0.015, 0.004, 0.018)
    else:
        for i in range(18):
            a = i / 18 * 2 * math.pi
            aa = math.atan2(math.sin(a), math.cos(a))
            lock(a, float(low(aa)) + 0.008, math.pi * 0.98 + (a - math.pi) * 0.12 if abs(aa) > 1.2 else aa * 0.5 + math.pi, 0.272, 0.012, 0.012, 0.006)
        P.add('hair', ell((0, 0.296, -0.06), (0.042, 0.037, 0.045)), 0.008)
        P.add('trim', cone((0, 0.268, -0.048), 0.028, (0, 0.28, -0.055), 0.027), 0.003)
    # strands: fine grooves running down the fall of the hair
    P.disp(lambda p: (noise(np.stack([np.arctan2(p[:, 0], p[:, 2]) * 14, p[:, 1] * 9, p[:, 2] * 0], 1), 1.0) - 0.5) * 0.006)

    def paint(p, n, shade, zones):
        a = np.arctan2(p[:, 0], p[:, 2])
        strand = noise(np.stack([a * 30, p[:, 1] * 14, a * 0], 1), 1.0) - 0.5
        shade += strand * 0.5 + 0.22 * np.exp(-((p[:, 1] - 0.262) / 0.016) ** 2)
    P.paint(paint)
    return P, (-0.18, -0.19, -0.2), (0.18, 0.35, 0.16)


# ---------------------------------------------------------------- write
def b64(a):
    return base64.b64encode(a.tobytes()).decode()


def pack(mesh, extra, sub):
    V, N, F, zones, shade = mesh
    V, N, F, zones, shade = [V], [N], [F], [zones], [shade]
    off = len(V[0])
    for zone, c, r, _t in extra:
        ev, en, ef = icosphere(c, r, sub)
        V.append(ev), N.append(en), F.append(ef + off), zones.append(np.full(len(ev), Z[zone]))
        shade.append(0.95 + en[:, 1] * 0.35)
        off += len(ev)
    V, N, F, zones, shade = map(np.concatenate, (V, N, F, zones, shade))
    for zone, c, r, _t in extra:        # the eyes are painted like the rest of the head
        on = zones == Z[zone]
        if zone == 'white':
            shade[on] = 0.72 - 0.45 * smooth(c[1] - 0.002, c[1] + 0.007, V[on, 1])
        elif zone == 'iris':
            shade[on] = np.where(np.hypot(np.abs(V[on, 0]) - abs(c[0]), V[on, 1] - c[1]) < 0.0028, 0.3, 0.8 + 0.5 * smooth(c[1], c[1] - 0.006, V[on, 1]))
    assert len(V) < 65536
    return {'p': b64(np.round(V * 10000).astype('<i2')), 'n': b64(np.round(N * 127).astype(np.int8)),
            'c': b64(np.stack([zones, np.round(shade * 160)], 1).astype(np.uint8)), 'i': b64(F.astype('<u2'))}


def main():
    parts = {}
    for s, f in (('m', False), ('f', True)):
        parts[f'head_{s}'] = head(f)
        parts[f'trunk_{s}'] = trunk(f)
        parts[f'pelvis_{s}'] = pelvis(f)
        parts[f'skirt_{s}'] = skirt(f)
        parts[f'yoke_{s}'] = yoke(f)
        for style in (0, 1, 2):
            parts[f'hair{style}_{s}'] = hairdo(style, f)
    parts.update(beard=beard(False), beard_long=beard(True))
    parts.update(uparm=upper_arm(False), uparm_bare=upper_arm(True), forearm=forearm(False), forearm_bare=forearm(True),
                 hand=hand(), hand_rest=hand_rest(), thigh=thigh(), shin=shin(), boot=boot())
    import sys
    sys.modules.setdefault('build', sys.modules[__name__])
    import plate
    parts.update(plate.parts())
    out = {}
    for name, (P, lo, hi) in parts.items():
        full, lite = P.build(lo, hi)
        out[name] = [pack(full, P.extra, 1), pack(lite, P.extra, 0)]
        print(f'{name}: {len(full[2])} / {len(lite[2])} triangles')
    OUT.write_text('/* Written by assets-src/people/build.py: the sculpted, painted body parts of players and townsfolk. */\n'
                   f'export const ZONES = {json.dumps(ZONES)};\nexport const PARTS = {json.dumps(out, separators=(",", ":"))};\n')
    print(f'{OUT.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
