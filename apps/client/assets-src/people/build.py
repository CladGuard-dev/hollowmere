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
ZONES = ['skin', 'shirt', 'legs', 'boot', 'trim', 'hair', 'white', 'iris', 'lip', 'flush', 'sole', 'brow', 'vee', 'plate', 'edge', 'deep', 'strap', 'accent', 'leather', 'cloth', 'patch', 'glow']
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
        self.decals = []
        self.keep, self.far = 0.65, 0.5      # shares of `tris` and `lite` kept in the close-up and crowd meshes

    def decal(self, zone, pts, shade, lift=0.0006, far=0.22):
        """A crisp painted patch laid on the front of the surface. pts is [rows][columns] of (x, y)."""
        self.decals.append((Z[zone], np.asarray(pts, float), np.asarray(shade, float), lift, far))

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

        def normal(p):
            return unit(np.stack([sample(p + d) - sample(p - d) for d in np.eye(3) * h], 1))

        seated = []                                   # rivets and studs are pressed into whatever they are fixed to
        for zone, c, r, t in self.extra:
            q = c[None, :].copy()
            for _ in range(10):
                q -= normal(q) * np.clip(sample(q), -0.006, 0.006)[:, None]
            if np.linalg.norm(q[0] - c) < 0.05:
                seated.append((zone, q[0] + normal(q)[0] * r.min() * 0.15, r, t))
        self.extra = seated
        meshes = [self._mesh(verts, faces, sample, n) for n in (int(self.tris * self.keep), int(self.lite * self.far))]
        return [self._lay(m, sample, normal, step) for m, step in zip(meshes, (1, 2))]

    def _lay(self, mesh, sample, normal, step):
        V, N, F, zones, shade = [[a] for a in mesh]
        off = len(mesh[0])
        for zone, pts, sh, lift, far in self.decals:
            cols = list(range(0, pts.shape[1], step))
            if cols[-1] != pts.shape[1] - 1:
                cols.append(pts.shape[1] - 1)
            pts, sh = pts[:, cols], sh[:, cols]
            rows, n = pts.shape[:2]
            flat = pts.reshape(-1, 2)
            z = np.full(len(flat), far)
            todo = np.ones(len(flat), bool)
            for _ in range(int(far * 2 / 0.001)):
                if not todo.any():
                    break
                d = sample(np.column_stack([flat[todo], z[todo]]))
                idx = np.flatnonzero(todo)
                z[idx] -= np.clip(d * 0.5, 0, 0.004) + 0.0002
                todo[idx[d <= 0.0002]] = False
                todo[z < -0.05] = False
            P3 = np.column_stack([flat, z])
            nrm = normal(P3)
            P3 = P3 + nrm * lift
            tris = []
            for r in range(rows - 1):
                for c in range(n - 1):
                    a, b, d, e = r * n + c, r * n + c + 1, (r + 1) * n + c, (r + 1) * n + c + 1
                    tris += [(a, b, e), (a, e, d)]
            tris = np.array(tris)
            face = np.cross(P3[tris[:, 1]] - P3[tris[:, 0]], P3[tris[:, 2]] - P3[tris[:, 0]])
            wrong = np.sum(face * nrm[tris[:, 0]], 1) < 0
            tris[wrong] = tris[wrong][:, ::-1]
            V.append(P3), N.append(nrm), F.append(tris + off), zones.append(np.full(len(P3), zone)), shade.append(sh.reshape(-1))
            off += len(P3)
        return tuple(map(np.concatenate, (V, N, F, zones, shade)))


    def _mesh(self, verts, faces, sample, target):
        V, F = fast_simplification.simplify(verts, faces, max(0.0, 1 - target / len(faces)), agg=4 if target > int(self.lite * self.far) else 8)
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
def patch(x, lo, hi, rows=3):
    """[rows][columns] of (x, y) between a lower and an upper edge."""
    t = np.linspace(0, 1, rows)[:, None]
    return np.stack([np.broadcast_to(x, (rows, len(x))), lo[None, :] * (1 - t) + hi[None, :] * t], 2)


def face(P, female):
    """Eyes, brows and lips, painted as clean shapes on the surface so they stay sharp at any mesh size."""
    u = np.linspace(-1, 1, 13)
    for s in (-1, 1):
        cx, cy, w = 0.033, 0.1565, 0.0152 if female else 0.0137
        ht, hb, tilt = (0.0066, 0.0042, 0.0012) if female else (0.0047, 0.0034, 0.0002)
        x = cx + u * w
        top = cy + ht * np.clip(1 - u * u, 0, 1) ** 0.7 + tilt * u
        bot = cy - hb * np.clip(1 - u * u, 0, 1) ** 0.9 + tilt * u
        P.decal('white', patch(s * x, bot, top, 4), np.stack([0.86 - 0.04 * np.abs(u), 0.8 - 0.05 * np.abs(u), 0.68 - 0.08 * np.abs(u), 0.46 + 0 * u]), 0.0007)
        for zone, r, sh, lift in (('iris', 0.0058 if female else 0.0052, 0.8, 0.001), ('iris', 0.0027, 0.24, 0.0013)):
            ix = np.linspace(cx - 0.0008 - r, cx - 0.0008 + r, 9)
            half = np.sqrt(np.clip(r * r - (ix - cx + 0.0008) ** 2, 0, None))
            uu = (ix - cx) / w
            hi = np.minimum(cy + 0.0005 + half, cy + ht * np.clip(1 - uu * uu, 0, 1) ** 0.7 + tilt * uu)
            lo = np.maximum(cy + 0.0005 - half, cy - hb * np.clip(1 - uu * uu, 0, 1) ** 0.9 + tilt * uu)
            P.decal(zone, patch(s * ix, np.minimum(lo, hi), hi, 4), np.tile(np.array([sh * 1.25, sh * 1.05, sh * 0.85, sh * 0.6])[:, None], (1, 9)), lift)
        # the lash line along the upper lid, a lid crease above it and a lit lower lid
        lash = (0.0021 if female else 0.0015) * (0.55 + 0.45 * u)
        flick = np.where(u > 0.99, 0.0008 if female else 0.0, 0.0)
        P.decal('brow', patch(s * x, top - 0.0004, top + lash + flick), np.full((3, 13), 0.55), 0.0015)
        P.decal('skin', patch(s * (cx + u * w * 1.05), top + lash + 0.0022, top + lash + 0.0022 + 0.0014 * (1 - u * u)), np.full((3, 13), 0.74), 0.0008)
        P.decal('skin', patch(s * x, bot - 0.0017 * (1 - u * u), bot + 0.0002), np.tile(np.array([1.0, 1.1, 0.8])[:, None], (1, 13)), 0.0006)
        # brows: level and hard, never worried
        t = np.linspace(0, 1, 13)
        bx = 0.012 + t * 0.045
        line = (0.1745 + t * 0.012 - np.clip(t - 0.5, 0, 1) ** 2 * 0.052) if female else (0.1695 + t * 0.0095 - np.clip(t - 0.6, 0, 1) ** 2 * 0.012)
        half = (0.0021 if female else 0.0046) * (1.1 - t * 0.75) * np.clip(t * 6 + 0.5, 0, 1)
        sh = (0.85 if female else 0.72) + (noise(np.column_stack([bx * 900, t * 0, t * 0]), 1.0) - 0.5) * 0.25
        P.decal('brow', patch(s * bx, line - half, line + half), np.stack([sh * 0.9, sh, sh * 1.15]), 0.0008)
    # lips: a bowed upper one in shade, a fuller lower one that catches the light, one clean line between
    w, hu, hl = (0.0178, 0.0052, 0.0066) if female else (0.0188, 0.0026, 0.0042)
    u = np.linspace(-1, 1, 15)
    x = u * w
    seam = 0.0812 + 0.0009 * np.cos(u * 4.7) * (1 - u * u) - 0.0005 * u * u
    top = seam + hu * np.clip(1 - u * u, 0, 1) ** 0.8 * (1 - 0.3 * np.exp(-(u / 0.18) ** 2))
    low = seam - hl * np.clip(1 - u * u, 0, 1) ** 0.75
    P.decal('lip', patch(x, seam, top, 4), np.stack([0.66 + 0 * u, 0.82 + 0 * u, 0.9 + 0 * u, 0.94 + 0 * u]), 0.0007)
    P.decal('lip', patch(x, low, seam, 4), np.stack([0.92 + 0 * u, 1.14 - 0.14 * np.abs(u), 1.04 - 0.08 * np.abs(u), 0.8 + 0 * u]), 0.0007)
    P.decal('lip', patch(x * 1.06, seam - 0.00075, seam + 0.00075), np.full((3, 15), 0.42), 0.0012)


def head(female):
    P = Part(0.0034, 3600, 700)
    jaw = 0.72 if female else 1.0
    P.add('skin', cone((0, -0.06, -0.006), 0.034 if female else 0.056, (0, 0.085, -0.004), 0.031 if female else 0.05), 0.022)
    # skull, then the face laid on it: brow, cheekbones, muzzle, jaw and chin
    P.add('skin', ell((0, 0.172, -0.012), (0.09, 0.104, 0.098)), 0.02)
    if female:
        # one smooth taper from the cheekbones to a small chin: no hollows or lumps beside the mouth
        P.add('skin', rings([[0.052, 0.019, 0.019, 0.063], [0.064, 0.035, 0.034, 0.05], [0.082, 0.047, 0.05, 0.036], [0.103, 0.056, 0.064, 0.024],
                             [0.132, 0.068, 0.076, 0.014], [0.168, 0.074, 0.076, 0.008]], 2.2), 0.024)
        for s in (-1, 1):
            P.add('skin', cone((s * 0.008, 0.183, 0.082), 0.006, (s * 0.062, 0.179, 0.062), 0.005), 0.018)
    else:
        P.add('skin', rings([[0.044, 0.03, 0.022, 0.064], [0.058, 0.051, 0.043, 0.046], [0.08, 0.061, 0.056, 0.032], [0.103, 0.069, 0.067, 0.022],
                             [0.132, 0.076, 0.076, 0.014], [0.17, 0.077, 0.076, 0.008]], 2.5), 0.026)
        for s in (-1, 1):
            P.add('skin', cone((s * 0.008, 0.183, 0.082), 0.0125, (s * 0.062, 0.179, 0.062), 0.009), 0.018)
    # eye sockets: shallow, so the painted eyes sit under the brow without a pit round them
    for s in (-1, 1):
        P.cut(ell((s * 0.033, 0.157, 0.103), (0.021, 0.013, 0.021)), 0.014)
    # nose: bridge, tip and wings
    if female:
        P.add('skin', cone((0, 0.167, 0.079), 0.0042, (0, 0.125, 0.0985), 0.0058), 0.014)
        P.add('skin', ell((0, 0.12, 0.0975), (0.0072, 0.0068, 0.0075)), 0.008)
    else:
        P.add('skin', cone((0, 0.171, 0.081), 0.0075, (0, 0.124, 0.11), 0.0095), 0.012)
        P.add('skin', ell((0, 0.117, 0.107), (0.0105, 0.009, 0.0105)), 0.007)
    for s in (-1, 1):
        P.add('skin', ell((s * (0.0075 if female else 0.0112), 0.117 if female else 0.114, 0.0905 if female else 0.094), (0.0052, 0.0045, 0.0058) if female else (0.008, 0.0065, 0.0085)), 0.007)
    # the mouth: only a gentle swell under the painted lips
    if not female:
        P.add('skin', ell((0, 0.0862, 0.0835), (0.016, 0.0045, 0.0075)), 0.012)
        P.add('skin', ell((0, 0.0755, 0.0815), (0.0135, 0.0052, 0.008)), 0.012)
    # ears
    for s in (-1, 1):
        P.add('flush', ell((s * 0.089, 0.142, -0.008), (0.01, 0.026, 0.018), (-0.25, s * 0.35, 0)), 0.006)
        P.cut(ell((s * 0.101, 0.146, -0.003), (0.008, 0.014, 0.008)), 0.004)
    face(P, female)

    def paint(p, n, shade, zones):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        front = smooth(0.04, 0.07, z)
        shade[:] = 1.0 + (shade - 1.0) * 0.38              # skin is smooth: no mottling or deep creases
        # then the few shadows a painter puts in: under the brow, nose, lip and chin
        socket = np.exp(-(((np.abs(x) - 0.034) / 0.02) ** 2 + ((y - 0.162) / 0.011) ** 2)) * front
        shade *= 1 - (0.1 if female else 0.22) * socket
        shade *= 1 - 0.14 * np.exp(-((x / 0.011) ** 2 + ((y - 0.104) / 0.0055) ** 2)) * front
        shade *= 1 - 0.1 * np.exp(-((x / 0.014) ** 2 + ((y - 0.0655) / 0.0045) ** 2)) * front
        shade *= 1 + 0.08 * np.exp(-(((np.abs(x) - 0.046) / 0.02) ** 2 + ((y - 0.134) / 0.013) ** 2)) * front
        shade *= 1 + 0.07 * np.exp(-((x / 0.008) ** 2 + ((y - 0.142) / 0.03) ** 2)) * front
        shade *= 1 - 0.24 * smooth(0.048, 0.01, y)
        shade *= 1 - 0.08 * smooth(0.185, 0.22, y)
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
        P.add('shirt', ell((s * (0.168 if female else 0.196), 1.425, 0), (0.048, 0.056, 0.062)), 0.045)   # round into the sleeve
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
        back = smooth(0.02, -0.05, z)
        shade *= 1 + back * 0.3 * np.exp(-(((np.abs(x) - 0.085) / 0.04) ** 2 + ((y - 1.335) / 0.055) ** 2))   # shoulder blades
        shade *= 1 - back * 0.34 * np.exp(-((x / 0.022) ** 2)) * smooth(1.42, 1.34, y)                         # the channel of the spine
        shade *= 1 - back * 0.3 * np.exp(-((y - 1.13) / 0.05) ** 2)                                             # the small of the back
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
        front = z + 0.008 + (noise(p, 60) - 0.5) * 0.008       # stops at the top of the shoulder
        wear = (noise(p, 60) - 0.5) * 0.012                  # a worn, soft edge
        return np.maximum(np.maximum(np.maximum(low - y + wear, np.abs(x) - 0.182 * w + wear), neck), front)
    P.add('leather', shell(base, 0.006, 0.01, cut), 0.005)
    P.add('trim', shell(base, 0.008, 0.01, lambda p: np.maximum(cut(p), -(cut(p) + 0.009))), 0.004)
    collar = cone((0, 1.47, -0.006), 0.066 * w, (0, 1.56, -0.006), 0.05 * w)
    P.add('leather', shell(collar, -0.002, 0.011, lambda p: np.maximum(band(1.488, 1.528)(p), p[:, 2] - 0.035)), 0.012)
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
        P.add(z, ell((-0.022, 1.425, 0), (0.05, 0.052, 0.062)), 0.03)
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
    P.paint(lambda p, n, s, zn: s.__imul__((1 - 0.38 * smooth(0.0, -0.05, p[:, 0]) * smooth(1.38, 1.3, p[:, 1])) * (1 + 0.24 * smooth(0.02, 0.055, p[:, 0]) * smooth(1.2, 1.3, p[:, 1]) + 0.16 * smooth(0.7, 1.0, n[:, 1])) * (1 - 0.14 * smooth(1.22, 1.13, p[:, 1]))))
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
    P.paint(lambda p, n, s, zn: s.__imul__((1 - 0.34 * smooth(0.0, -0.05, p[:, 0])) * (1 - 0.26 * smooth(0.84, 0.93, p[:, 1])) * (1 + 0.2 * smooth(0.02, 0.06, p[:, 0])) * (1 - 0.2 * np.exp(-((p[:, 1] - 0.48) / 0.04) ** 2) * (p[:, 2] < 0))))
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
    P = Part(0.0033, 4200 if style == 1 else 2600, 260)
    rng = np.random.default_rng(5 + style + 10 * female)

    def low(a):
        """The hairline: how far down the hair reaches at angle a (0 = face)."""
        f, sd, b = {0: (0.232, 0.15, 0.085), 1: (0.228, 0.05, -0.06), 2: (0.228, 0.17, 0.12)}[style]
        if female:
            sd, b = sd - 0.05, b - 0.05
        t = np.abs(a) / (math.pi / 2)
        return np.where(t < 1, f + (sd - f) * smooth(0.25, 1.05, t), sd + (b - sd) * (t - 1))

    cap = skull_cap(0.006)

    def under(p):
        return p[:, 1] - low(np.arctan2(p[:, 0], p[:, 2] + 0.012))     # negative below the hairline
    P.add('hair', lambda p: np.maximum(cap(p), -under(p)), 0.01)

    def lock(a0, y0, a1, y1, r0, r1, lift=0.016):
        def at(a, y, out):
            k = math.sqrt(max(0.05, 1 - ((y - 0.174) / 0.112) ** 2)) if y > 0.174 else 1
            return (math.sin(a) * (0.09 + out) * k, y, -0.012 + math.cos(a) * (0.098 + out) * k)
        m = at((a0 + a1) / 2, (y0 + y1) / 2 + 0.012, lift + 0.006)
        s = at(a0, y0, lift * 0.6)
        e = at(a1, y1, lift)
        P.add('hair', cone(s, r0, m, (r0 + r1) / 2), 0.011)
        P.add('hair', cone(m, (r0 + r1) / 2, e, r1), 0.011)
    # loose ends of different lengths along the hairline, so it has no cut edge
    for i in range(40):
        a = -2.3 + i / 39 * 4.6 + (rng.random() - 0.5) * 0.08
        y = float(low(math.atan2(math.sin(a), math.cos(a))))
        lock(a, y + 0.026, a + (0.1 if a > 0 else -0.1), y - 0.002 - rng.random() * 0.012, 0.0055, 0.0018, 0.002)
    if style == 0:
        # a side parting, the fringe swept across the brow
        for i in range(8):
            a = -0.55 + i * 0.17
            lock(0.6, 0.282 - rng.random() * 0.008, a - 0.25, 0.232 - rng.random() * 0.012 + (0.006 if a > 0 else 0), 0.012, 0.002, 0.008)
        for i in range(16):
            a = i / 16 * 2 * math.pi + 0.2
            if abs(math.atan2(math.sin(a), math.cos(a))) < 0.8:
                continue
            lock(a * 0.9, 0.28, a + 0.15, float(low(math.atan2(math.sin(a), math.cos(a)))) + 0.006, 0.012, 0.0025, 0.004)
    elif style == 1:
        # long locks from the crown, each a different length so the ends are soft and ragged
        for i in range(34):
            a = 1.3 + i / 33 * (2 * math.pi - 2.6)
            aa = math.atan2(math.sin(a), math.cos(a))
            behind = abs(aa) > 1.9
            end = (-0.075 if female else 0.05) if behind else (0.05 if female else 0.09)
            end += (rng.random() - 0.3) * 0.075
            lock(a * 0.96, 0.27, a + rng.random() * 0.2 - 0.1, end, 0.015, 0.002, 0.006 + max(0, 0.12 - end) * 0.09 + rng.random() * 0.006)
        P.add('hair', cone((0, 0.19, -0.052), 0.08, (0, 0.04 if female else 0.1, -0.07), 0.062, (1.1, 1, 0.5)), 0.02)
        for s in (-1, 1):
            # swept from a parting, off the brow and behind the cheek
            lock(s * 0.06, 0.286, s * 0.85, 0.232, 0.012, 0.008, 0.004)
            lock(s * 0.85, 0.232, s * 1.35, 0.13, 0.011, 0.007, 0.007)
            lock(s * 1.35, 0.13, s * 1.8, 0.045 if female else 0.09, 0.01, 0.002, 0.012)
            lock(s * 0.3, 0.282, s * 1.3, 0.17, 0.013, 0.006, 0.006)
    else:
        for i in range(18):
            a = i / 18 * 2 * math.pi
            aa = math.atan2(math.sin(a), math.cos(a))
            lock(a, float(low(aa)) + 0.006, math.pi * 0.98 + (a - math.pi) * 0.12 if abs(aa) > 1.2 else aa * 0.5 + math.pi, 0.27, 0.0085, 0.0085, 0.002)
        P.add('hair', ell((0, 0.296, -0.06), (0.042, 0.037, 0.045)), 0.008)
        P.add('trim', cone((0, 0.268, -0.048), 0.028, (0, 0.28, -0.055), 0.027), 0.003)
    # strands: fine grooves running down the fall of the hair
    P.disp(lambda p: (noise(np.stack([np.arctan2(p[:, 0], p[:, 2]) * 22, p[:, 1] * 7, p[:, 2] * 0], 1), 1.0) - 0.5) * 0.0042)

    def paint(p, n, shade, zones):
        a = np.arctan2(p[:, 0], p[:, 2])
        strand = noise(np.stack([a * 30, p[:, 1] * 14, a * 0], 1), 1.0) - 0.5
        shade[:] = 1.0 + (shade - 1.0) * 0.7 + strand * 0.75 + (noise(np.stack([a * 70, p[:, 1] * 24, a * 0], 1), 1.0) - 0.5) * 0.35 + 0.22 * np.exp(-((p[:, 1] - 0.262) / 0.016) ** 2)
    P.paint(paint)
    return P, (-0.18, -0.19, -0.2), (0.18, 0.35, 0.16)


# ---------------------------------------------------------------- write
def b64(a):
    return base64.b64encode(a.tobytes()).decode()


def pack(mesh, extra, sub):
    V, N, F, zones, shade = mesh
    V, N, F, zones, shade = [V], [N], [F], [zones], [shade]
    off = len(V[0])
    for zone, c, r, _t in (extra if sub else [e for e in extra if e[0] in ('glow', 'cloth')]):
        ev, en, ef = icosphere(c, r, sub)
        V.append(ev), N.append(en), F.append(ef + off), zones.append(np.full(len(ev), Z[zone]))
        shade.append(0.95 + en[:, 1] * 0.35)
        off += len(ev)
    V, N, F, zones, shade = map(np.concatenate, (V, N, F, zones, shade))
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
    import tiers
    parts.update(tiers.parts())
    out = {}
    for name, (P, lo, hi) in parts.items():
        if not name.startswith(('head', 'hair')):
            P.keep, P.far = 0.42, 0.3     # faces and hair keep their detail; a crowd cannot afford it on every limb and plate
        full, lite = P.build(lo, hi)
        out[name] = [pack(full, P.extra, 1), pack(lite, P.extra, 0)]
        print(f'{name}: {len(full[2])} / {len(lite[2])} triangles')
    OUT.write_text('/* Written by assets-src/people/build.py: the sculpted, painted body parts of players and townsfolk. */\n'
                   f'export const ZONES = {json.dumps(ZONES)};\nexport const PARTS = {json.dumps(out, separators=(",", ":"))};\n')
    print(f'{OUT.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
