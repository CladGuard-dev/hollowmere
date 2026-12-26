"""Sculpts, paints, rigs and animates a monster, and writes it as one .glb the game loads.

A monster is described in code (see thornwolf.py):
  * soft flesh: round cones and ellipsoids melted together as a signed distance field, then meshed
    and thinned, so bodies read as anatomy rather than stacked blocks;
  * hard parts: fangs, claws, thorns, blades and cloth, added as their own meshes;
  * paint: one hand-painted-style texture per monster, worked out texel by texel from the shape
    (light from above, shade in the creases, highlights on the ridges, brush strokes);
  * bones and clips: idle, walk, attack, wind and die.
Everything is in game units: feet on y = 0, facing +z.

Build:  python build.py [name ...]      needs: numpy scipy scikit-image fast-simplification meshoptimizer xatlas pillow
"""
import io
import json
import math
import struct

import fast_simplification
import meshoptimizer
import numpy as np
import xatlas
from PIL import Image
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


def v(*a):
    return np.array(a if len(a) > 1 else a[0], dtype=np.float64)


def unit(a):
    n = np.linalg.norm(a, axis=-1, keepdims=True)
    return a / np.maximum(n, 1e-9)


def mirror(p, s):
    return (p[0] * s, p[1], p[2])


# ---------------------------------------------------------------- noise
_rng = np.random.default_rng(7)
_LAT = _rng.random((64, 64, 64)).astype(np.float32)


def noise(p, freq=1.0, stretch=(1, 1, 1)):
    """Smooth value noise in 0..1 at points p (N,3)."""
    q = p * freq * np.asarray(stretch) + 11.37
    i = np.floor(q).astype(np.int64)
    f = (q - i).astype(np.float32)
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


# ---------------------------------------------------------------- paint
def rgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], dtype=np.float32) / 255


class Mat:
    """A painted material: shadow, body and lit colours, and the kind of brush work laid over them."""

    def __init__(self, dark, mid, light, style='skin', glow=0.0, mottle=None, flow=(0, 0, 1)):
        self.dark, self.mid, self.light = rgb(dark), rgb(mid), rgb(light)
        self.style, self.glow, self.flow = style, glow, unit(v(flow))
        self.mottle = None if mottle is None else rgb(mottle)


def brush(mat, p):
    """Value change (about -0.3..0.3) for the material's strokes."""
    s = mat.style
    big = noise(p, 5) - 0.5
    if s == 'fur':
        # long strokes lying along the flow: squash the noise across it, stretch it along
        f = mat.flow
        along = p @ f
        q = p - np.outer(along, f) * 0.82
        a = noise(q, 46) - 0.5
        b = noise(q, 92) - 0.5
        return a * 0.55 + b * 0.25 + big * 0.12
    if s == 'skin':
        return big * 0.3 + (noise(p, 26) - 0.5) * 0.18 - smooth(0.68, 0.8, noise(p, 17)) * 0.14
    if s == 'wax':
        run = noise(p, 30, (1, 0.14, 1)) - 0.5
        return run * 0.45 + big * 0.2
    if s == 'cloth':
        fold = noise(p, 17, (1, 0.22, 1)) - 0.5
        weave = noise(p, 85) - 0.5
        return fold * 0.5 + weave * 0.14 + big * 0.2
    if s == 'leather':
        crack = 1 - smooth(0.0, 0.05, np.abs(noise(p, 19) - 0.5))
        return big * 0.3 + (noise(p, 55) - 0.5) * 0.15 - crack * 0.16
    if s == 'horn':
        ring = np.sin(p[:, 1] * 190 + noise(p, 20) * 6)
        return ring * 0.06 + big * 0.3 + (noise(p, 60) - 0.5) * 0.14
    if s == 'metal':
        band = noise(p, 9, (1, 2.6, 1)) - 0.5
        nick = smooth(0.72, 0.8, noise(p, 70, (1, 0.25, 1)))
        return band * 0.55 + nick * 0.3
    return big * 0.3


# ---------------------------------------------------------------- hard parts
def _frame(d):
    d = unit(d)
    a = v(0, 1, 0) if abs(d[1]) < 0.9 else v(1, 0, 0)
    x = unit(np.cross(a, d))
    return x, np.cross(d, x)


def spline(points, radii, steps):
    """Catmull-Rom through the points; radii follow."""
    pts = [v(p) for p in points]
    pts = [2 * pts[0] - pts[1]] + pts + [2 * pts[-1] - pts[-2]]
    out, rad = [], []
    n = len(points) - 1
    for i in range(n):
        p0, p1, p2, p3 = pts[i:i + 4]
        for k in range(steps):
            t = k / steps
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
            rad.append(radii[i] * (1 - t) + radii[i + 1] * t)
    out.append(pts[-2])
    rad.append(radii[-1])
    return np.array(out), np.array(rad)


def tube(points, radii, sides=6, steps=3, flat=1.0):
    """A curved, tapering tube (horns, claws, fangs, straps, candles). Returns verts, faces, edge."""
    pts, rad = spline(points, radii, steps)
    verts, edge = [], []
    x = None
    for i, p in enumerate(pts):
        d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
        if x is None:
            x, y = _frame(d)
        else:
            x = unit(x - d * (x @ d))
            y = np.cross(d, x)
        for k in range(sides):
            a = k / sides * 2 * math.pi
            verts.append(p + (x * math.cos(a) + y * math.sin(a) * flat) * rad[i])
            edge.append(i / (len(pts) - 1))
    faces = []
    for i in range(len(pts) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces += [(a, b, b + sides), (a, b + sides, a + sides)]
    for end, idx, flip in ((0, 0, True), (len(pts) - 1, (len(pts) - 1) * sides, False)):
        c = len(verts)
        verts.append(pts[end])
        edge.append(0.0 if end == 0 else 1.0)
        for k in range(sides):
            a, b = idx + k, idx + (k + 1) % sides
            faces.append((c, b, a) if flip else (c, a, b))
    return np.array(verts), np.array(faces), np.array(edge)


def sheet(rows, edges=None, both=True):
    """A surface through a grid of points (cloth, hide, a flat blade); two sided."""
    rows = np.array(rows, dtype=np.float64)
    h, w, _ = rows.shape
    verts = rows.reshape(-1, 3)
    e = np.zeros(h * w) if edges is None else np.array(edges, dtype=np.float64).reshape(-1)
    faces = []
    for j in range(h - 1):
        for i in range(w - 1):
            a = j * w + i
            faces += [(a, a + w, a + 1), (a + 1, a + w, a + w + 1)]
    faces = np.array(faces)
    if not both:
        return verts, faces, e
    n = len(verts)
    return np.vstack([verts, verts]), np.vstack([faces, faces[:, ::-1] + n]), np.concatenate([e, e])


# ---------------------------------------------------------------- the model
class Model:
    def __init__(self, name, voxel=0.014, tris=5000, tex=512, seed=3):
        self.name, self.voxel, self.target, self.tex = name, voxel, tris, tex
        self.mats, self.matlist = {}, []
        self.bones, self.order = {}, []
        self.soft, self.cuts, self.hard, self.disps = [], [], [], []
        self.clips = []
        self.crisp = False   # hard-edged paint: clothes, wounds and wax read apart, with a dark line between
        self.far = 0.25      # share of the triangles kept for crowds and distance
        self.size = 1.0      # the finished monster is scaled by this, so big ones are sculpted at the same detail
        self.height = None    # or give the height it should stand in the game, and size follows
        self.rng = np.random.default_rng(seed)

    # -- description
    def mat(self, name, *a, **k):
        self.mats[name] = len(self.matlist)
        self.matlist.append(Mat(*a, **k))

    def bone(self, name, at, parent=None):
        self.bones[name] = (len(self.order), v(at), parent)
        self.order.append(name)

    def limb(self, bone, mat, chain, k=0.035):
        """chain: [(point, radius), ...] joined by round cones."""
        for (p, r), (q, s) in zip(chain, chain[1:]):
            self.soft.append(('cone', bone, self.mats[mat], v(p), v(q), r, s, k))

    def blob(self, bone, mat, c, radii, k=0.035, tilt=0.0):
        """An ellipsoid; tilt turns it about x (nose up is negative)."""
        self.soft.append(('ell', bone, self.mats[mat], v(c), v(radii), tilt, k))

    def cut(self, c, r, k=0.015, mat=None):
        self.cuts.append((v(c), r, k, None if mat is None else self.mats[mat]))

    def disp(self, fn):
        """fn(points) -> distance to push the surface out by (ribs, grooves, lumps)."""
        self.disps.append(fn)

    def add(self, mesh, bone, mat, weights=None, lie=False):
        """A hard part. weights(points) -> {bone: array} lets cloth bend between bones. `lie` shades it
        like the body under it, so that fur locks read as fur rather than as shards."""
        self.hard.append((mesh, bone, self.mats[mat], weights, lie))

    def enlarge(self, bones, about, k):
        """Scale everything on these bones about a point: bigger heads and hands read better on a phone."""
        about = v(about)
        to = lambda p: about + (p - about) * k
        for i, s in enumerate(self.soft):
            if s[1] in bones:
                if s[0] == 'cone':
                    kind, b, m, p, q, r, t, blend = s
                    self.soft[i] = (kind, b, m, to(p), to(q), r * k, t * k, blend)
                else:
                    kind, b, m, c, rad, tilt, blend = s
                    self.soft[i] = (kind, b, m, to(c), rad * k, tilt, blend)
        for i, ((hv, hf, he), bone, mat, weights, lie) in enumerate(self.hard):
            if bone in bones:
                self.hard[i] = ((to(hv), hf, he), bone, mat, weights, lie)
        self.cuts = [(to(c), r * k, blend, m) if np.linalg.norm(c - about) < 0.45 else (c, r, blend, m) for c, r, blend, m in self.cuts]
        for name in bones:
            n, at, parent = self.bones[name]
            self.bones[name] = (n, to(at), parent)

    def spike(self, bone, mat, base, tip, r, bend=(0, 0, 0), sides=4, flat=1.0, steps=1):
        base, tip = v(base), v(tip)
        mid = (base + tip) / 2 + v(bend)
        self.add(tube([base, mid, tip], [r, r * 0.62, r * 0.05], sides, steps, flat), bone, mat)

    def clip(self, name, seconds, fn, frames=16):
        """fn(t in 0..1) -> {bone: (rx, ry, rz)} and, under '@bone', an offset in units."""
        self.clips = [c for c in self.clips if c[0] != name] + [(name, seconds, frames, fn)]

    # -- sculpting
    def _field(self):
        lo, hi = v(9, 9, 9), v(-9, -9, -9)
        for s in self.soft:
            if s[0] == 'cone':
                _, _, _, p, q, r, t, k = s
                a, b = np.minimum(p, q) - max(r, t), np.maximum(p, q) + max(r, t)
            else:
                _, _, _, c, rad, tilt, k = s
                a, b = c - rad.max(), c + rad.max()
            lo, hi = np.minimum(lo, a), np.maximum(hi, b)
        pad = 0.3
        lo, hi = lo - pad, hi + pad
        h = self.voxel
        dims = np.ceil((hi - lo) / h).astype(int) + 1
        axes = [lo[i] + np.arange(dims[i]) * h for i in range(3)]
        field = np.full(dims, 1.0, dtype=np.float32)

        def box(a, b):
            sl = tuple(slice(max(0, int((a[i] - lo[i]) / h)), min(dims[i], int((b[i] - lo[i]) / h) + 2)) for i in range(3))
            g = np.meshgrid(axes[0][sl[0]], axes[1][sl[1]], axes[2][sl[2]], indexing='ij')
            return sl, np.stack(g, -1).reshape(-1, 3)

        def prim(s, p):
            if s[0] == 'cone':
                _, _, _, a, b, r, t, _k = s
                ab = b - a
                u = np.clip((p - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
                return np.linalg.norm(p - a - u[:, None] * ab, axis=1) - (r + (t - r) * u)
            _, _, _, c, rad, tilt, _k = s
            q = p - c
            if tilt:
                cs, sn = math.cos(tilt), math.sin(tilt)
                q = np.stack([q[:, 0], q[:, 1] * cs + q[:, 2] * sn, -q[:, 1] * sn + q[:, 2] * cs], 1)
            k0 = np.linalg.norm(q / rad, axis=1)
            k1 = np.linalg.norm(q / (rad * rad), axis=1)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-9)

        self._prim = prim
        for s in self.soft:
            k = s[-1]
            if s[0] == 'cone':
                _, _, _, p, q, r, t, _k = s
                a, b = np.minimum(p, q) - max(r, t), np.maximum(p, q) + max(r, t)
            else:
                _, _, _, c, rad, tilt, _k = s
                a, b = c - rad.max(), c + rad.max()
            sl, pts = box(a - pad, b + pad)
            d = prim(s, pts).astype(np.float32).reshape(field[sl].shape)
            f = field[sl]
            m = np.clip(0.5 + 0.5 * (f - d) / max(k, 1e-4), 0, 1)
            field[sl] = f * (1 - m) + d * m - k * m * (1 - m)
        for c, r, k, _m in self.cuts:
            sl, pts = box(c - r - 0.1, c + r + 0.1)
            d = -(np.linalg.norm(pts - c, axis=1) - r).astype(np.float32).reshape(field[sl].shape)
            f = field[sl]
            m = np.clip(0.5 - 0.5 * (f - d) / k, 0, 1)
            field[sl] = f * (1 - m) + d * m + k * m * (1 - m)
        if self.disps:
            near = np.argwhere(np.abs(field) < 0.08)
            pts = lo + near * h
            add = sum(fn(pts) for fn in self.disps)
            field[tuple(near.T)] -= add.astype(np.float32)
        self.field, self.lo = field, lo

    def sample(self, p):
        c = ((p - self.lo) / self.voxel).T
        return map_coordinates(self.field, c, order=1, mode='nearest')

    def _skin(self, pts):
        """Bone weights and material weights for points on the soft surface."""
        n = len(pts)
        bw = np.zeros((n, len(self.order)))
        mw = np.zeros((n, len(self.matlist)))
        D = np.stack([self._prim(s, pts) for s in self.soft], 1)
        best = D.min(1, keepdims=True)
        W = np.exp(-(D - best) / 0.028)
        M = np.exp(-(D - best) / 0.012)
        for i, s in enumerate(self.soft):
            bw[:, self.bones[s[1]][0]] += W[:, i]
            mw[:, s[2]] += M[:, i]
        mw /= mw.sum(1, keepdims=True)
        for c, r, _k, m in self.cuts:
            if m is None:
                continue
            inside = smooth(0.03, 0.0, np.abs(np.linalg.norm(pts - c, axis=1) - r))
            mw *= (1 - inside)[:, None]
            mw[:, m] += inside
        return bw, mw

    def build(self):
        self._field()
        verts, faces, _n, _val = marching_cubes(self.field, 0.0, spacing=(self.voxel,) * 3)
        verts = verts + self.lo
        faces = faces[:, ::-1]
        keep = 1 - min(1.0, self.target / len(faces))
        verts, faces = fast_simplification.simplify(verts.astype(np.float32), faces.astype(np.int32), keep, agg=5)
        verts = verts.astype(np.float64)
        # outward normals straight from the field: smoother than the thinned faces would give
        e = self.voxel
        nrm = unit(np.stack([self.sample(verts + d) - self.sample(verts - d) for d in np.eye(3) * e], 1))
        tri = verts[faces]
        if np.mean(np.sum(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]) * nrm[faces[:, 0]], 1) > 0) < 0.5:
            faces = faces[:, ::-1]
        bw, mw = self._skin(verts)
        V, F, N, BW, MW, ED, SOFT = [verts], [faces], [nrm], [bw], [mw], [np.zeros(len(verts))], [np.ones(len(verts))]
        off = len(verts)
        for (hv, hf, he), bone, mat, weights, lie in self.hard:
            tri = hv[hf]
            fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            vn = np.zeros_like(hv)
            for j in range(3):
                np.add.at(vn, hf[:, j], fn)
            w = np.zeros((len(hv), len(self.order)))
            if weights is None:
                w[:, self.bones[bone][0]] = 1
            else:
                for name, a in weights(hv).items():
                    w[:, self.bones[name][0]] += a
            m = np.zeros((len(hv), len(self.matlist)))
            m[:, mat] = 1
            own = unit(vn)
            if lie:
                under = unit(np.stack([self.sample(hv + d) - self.sample(hv - d) for d in np.eye(3) * e * 2], 1))
                own = unit(under * 0.8 + own * 0.2)
            V.append(hv), F.append(hf + off), N.append(own), BW.append(w), MW.append(m), ED.append(he), SOFT.append(np.zeros(len(hv)))
            off += len(hv)
        V, F, N, BW, MW, ED, SOFT = (np.concatenate(x) for x in (V, F, N, BW, MW, ED, SOFT))
        if self.height:
            self.size = self.height / V[:, 1].max()

        # four bones a vertex
        top = np.argsort(-BW, 1)[:, :4]
        wt = np.take_along_axis(BW, top, 1)
        wt[wt < wt[:, :1] * 0.04] = 0
        wt /= wt.sum(1, keepdims=True)
        top[wt == 0] = 0

        atlas = xatlas.Atlas()
        atlas.add_mesh(V.astype(np.float32), F.astype(np.uint32), N.astype(np.float32))
        opts = xatlas.PackOptions()
        opts.resolution, opts.padding, opts.bilinear = self.tex, 2, True
        chart = xatlas.ChartOptions()
        chart.max_cost = 8.0
        atlas.generate(chart, opts)
        vmap, F2, uv = atlas[0]
        V, N, ED, SOFT, MW, top, wt = V[vmap], N[vmap], ED[vmap], SOFT[vmap], MW[vmap], top[vmap], wt[vmap]
        F2 = F2.astype(np.int64)
        colour, emit = self._paint(V, N, F2, uv, MW, ED, SOFT)
        far = np.zeros(F2.size, np.uint32)
        count = meshoptimizer.simplify(far, F2.reshape(-1).astype(np.uint32), V.astype(np.float32),
                                       target_index_count=int(len(F2) * self.far) * 3, target_error=0.06)
        F3 = far[:count].reshape(-1, 3).astype(np.int64)
        self.stats = {'tris': len(F2), 'far': len(F3), 'verts': len(V), 'bones': len(self.order)}
        return self._write(V, N, uv, F2, F3, top, wt, colour, emit)

    def _reach(self, V, joints, weights):
        """How far in front of its feet any part gets while striking: the game stands it that far off you."""
        V, joints, weights = V[::3], joints[::3], weights[::3]
        best = float(V[:, 2].max())
        for name, _s, frames, fn in self.clips:
            if not name.startswith('attack'):
                continue
            for i in range(frames + 1):
                pose, world = fn(i / frames), []
                for bone in self.order:
                    _j, at, parent = self.bones[bone]
                    base = at - (self.bones[parent][1] if parent else 0)
                    x, y, z, w = quat(*pose.get(bone, (0, 0, 0)))
                    m = np.eye(4)
                    m[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                                 [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                                 [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
                    m[:3, 3] = base + v(pose.get('@' + bone, (0, 0, 0)))
                    world.append(world[self.bones[parent][0]] @ m if parent else m)
                skin = np.stack([w_ @ np.block([[np.eye(3), -self.bones[b][1][:, None]], [np.zeros((1, 3)), np.ones((1, 1))]]) for w_, b in zip(world, self.order)])
                p = np.concatenate([V, np.ones((len(V), 1))], 1)
                z = sum(weights[:, c] * np.einsum('nj,nj->n', skin[joints[:, c], 2], p) for c in range(4))
                best = max(best, float(z.max()))
        return best

    # -- painting
    def _paint(self, V, N, F, uv, MW, ED, SOFT):
        size = self.tex
        P = np.zeros((size, size, 3))
        Nn = np.zeros((size, size, 3))
        W = np.zeros((size, size, MW.shape[1]))
        E = np.zeros((size, size, 2))
        have = np.zeros((size, size), bool)
        px = uv * size
        for f in F:
            a, b, c = px[f]
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-9 or x1 < x0 or y1 < y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            l0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
            l1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
            l2 = 1 - l0 - l1
            m = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
            if not m.any():
                continue
            yy, xx = np.nonzero(m)
            L = np.stack([l0[m], l1[m], l2[m]], 1)
            yy, xx = yy + y0, xx + x0
            P[yy, xx], Nn[yy, xx], W[yy, xx] = L @ V[f], L @ N[f], L @ MW[f]
            E[yy, xx] = L @ np.stack([ED[f], SOFT[f]], 1)
            have[yy, xx] = True
        p, n, w = P[have], unit(Nn[have]), W[have]
        edge, soft = E[have][:, 0], E[have][:, 1] > 0.5
        line = np.ones(len(p))
        if self.crisp:
            # ask the shapes themselves at every texel, so edges are as fine as the paint, not the mesh
            at = np.nonzero(soft)[0]
            for part in np.array_split(at, max(1, len(at) // 20000)):
                m = self._skin(p[part] + (noise(p[part], 38)[:, None] - 0.5) * 0.014)[1] ** 8
                m /= m.sum(1, keepdims=True)
                line[part] = 0.42 + 0.58 * smooth(0.55, 0.97, m.max(1))
                w[part] = m

        # shade in the creases, from how close the rest of the body is along the normal
        occ = np.zeros(len(p))
        for i, r in enumerate((0.025, 0.055, 0.1, 0.17, 0.26)):
            occ += np.clip((r - self.sample(p + n * r)) / r, 0, 1) * (0.72 ** i)
        ao = np.clip(1 - occ / 2.4, 0, 1)
        e = self.voxel * 1.6
        centre = self.sample(p)
        curv = sum(self.sample(p + d) + self.sample(p - d) for d in np.eye(3) * e) - 6 * centre
        curv = np.where(soft, np.clip(curv / (e * 1.3), -1, 1), 0)

        light = unit(v(0.25, 0.85, 0.45))
        lit = n @ light
        height = smooth(0.0, max(0.6, float(p[:, 1].max())), p[:, 1])
        col = np.zeros((len(p), 3), np.float32)
        emit = np.zeros((len(p), 3), np.float32)
        for i, mat in enumerate(self.matlist):
            on = w[:, i] > 0.003
            if not on.any():
                continue
            q = p[on]
            t = 0.46 + lit[on] * 0.2 + (height[on] - 0.5) * 0.14 + curv[on] * 0.32 + brush(mat, q) * 0.9
            if mat.style == 'fur':
                t -= smooth(0.45, 1.0, n[on, 1]) * 0.13     # darker along the top of the back
            if mat.style in ('horn',):
                t += (edge[on] - 0.45) * 0.55
            if mat.style == 'metal':
                t += smooth(0.75, 1.0, edge[on]) * 0.5
            t = np.clip(t, 0, 1)[:, None]
            c = np.where(t < 0.5, mat.dark + (mat.mid - mat.dark) * (t * 2), mat.mid + (mat.light - mat.mid) * (t * 2 - 1))
            if mat.mottle is not None:
                m = smooth(0.52, 0.72, noise(q, 8) * 0.75 + noise(q, 31) * 0.25)[:, None]
                c = c * (1 - m * 0.8) + mat.mottle * (t + 0.35) * (m * 0.8)
            if mat.glow:
                emit[on] += (w[on, i] * mat.glow)[:, None] * c
            col[on] += w[on, i][:, None] * c
        # creases go towards a cold dark rather than plain black, as a painter would
        shade = np.clip(0.34 + 0.72 * ao, 0, 1.06)[:, None]
        col = col * shade + (1 - shade) * np.array([0.035, 0.02, 0.05])
        col *= line[:, None]
        if self.crisp:
            grime = smooth(0.5, 0.75, noise(p, 7) * 0.6 + noise(p, 23) * 0.4 + (0.55 - height) * 0.25)
            col *= (1 - grime * 0.45 * (emit.max(1) <= 0))[:, None]

        def finish(vals):
            img = np.zeros((size, size, 3), np.float32)
            img[have] = np.clip(vals, 0, 1)
            iy, ix = distance_transform_edt(~have, return_distances=False, return_indices=True)
            return (img[iy, ix] * 255 + 0.5).astype(np.uint8)

        return finish(col), finish(emit) if emit.max() > 0 else None

    # -- writing
    def _write(self, V, N, uv, F, Far, joints, weights, colour, emit):
        blob = bytearray()
        views, acc = [], []

        def view(data, target=None, stride=None):
            while len(blob) % 4:
                blob.append(0)
            d = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
            if target:
                d['target'] = target
            if stride:
                d['byteStride'] = stride
            blob.extend(data)
            views.append(d)
            return len(views) - 1

        def accessor(a, kind, ctype, typ, normalized=False, target=None, minmax=False, stride=None):
            count = len(a)
            d = {'bufferView': view(a.astype(kind).tobytes(), target, stride), 'componentType': ctype, 'count': count, 'type': typ}
            if normalized:
                d['normalized'] = True
            if minmax:
                a2 = a.astype(kind).reshape(count, -1)
                d['min'], d['max'] = a2.min(0).tolist(), a2.max(0).tolist()
            acc.append(d)
            return len(acc) - 1

        nb = np.zeros((len(N), 4))
        nb[:, :3] = np.clip(np.round(N * 127), -127, 127)
        w8 = np.round(weights * 255).astype(np.int64)
        w8[:, 0] += 255 - w8.sum(1)
        attrs = {
            'POSITION': accessor(V * self.size, np.float32, 5126, 'VEC3', target=34962, minmax=True),
            'NORMAL': accessor(nb, np.int8, 5120, 'VEC3', True, 34962, stride=4),
            'TEXCOORD_0': accessor(np.round(np.clip(uv, 0, 1) * 65535), np.uint16, 5123, 'VEC2', True, 34962),
            'JOINTS_0': accessor(joints, np.uint8, 5121, 'VEC4', target=34962),
            'WEIGHTS_0': accessor(w8, np.uint8, 5121, 'VEC4', True, 34962),
        }
        index = accessor(np.concatenate([F, Far]).reshape(-1), np.uint16, 5123, 'SCALAR', target=34963)

        images, textures = [], []

        def texture(img):
            out = io.BytesIO()
            Image.fromarray(img).save(out, 'WEBP', quality=84, method=6)
            images.append({'bufferView': view(out.getvalue()), 'mimeType': 'image/webp'})
            textures.append({'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}, 'sampler': 0})
            return {'index': len(textures) - 1}

        material = {'name': 'painted', 'pbrMetallicRoughness': {'baseColorTexture': texture(colour), 'metallicFactor': 0, 'roughnessFactor': 0.86}}
        if emit is not None:
            material['emissiveTexture'] = texture(emit)
            material['emissiveFactor'] = [1, 1, 1]

        nodes = []
        for name in self.order:
            _i, at, parent = self.bones[name]
            base = self.bones[parent][1] if parent else v(0, 0, 0)
            nodes.append({'name': name, 'translation': ((at - base) * self.size).tolist()})
        for i, name in enumerate(self.order):
            parent = self.bones[name][2]
            if parent:
                nodes[self.bones[parent][0]].setdefault('children', []).append(i)
        ibm = []
        for name in self.order:
            m = np.eye(4)
            m[:3, 3] = -self.bones[name][1] * self.size
            ibm.append(m.T.reshape(-1))
        ibm = accessor(np.array(ibm), np.float32, 5126, 'MAT4')
        roots = [i for i, n in enumerate(self.order) if not self.bones[n][2]]
        mesh_node = len(nodes)
        nodes.append({'name': self.name, 'mesh': 0, 'skin': 0})

        anims = []
        for name, seconds, frames, fn in self.clips:
            poses = [fn(k / frames) for k in range(frames + 1)]
            times = accessor(np.array([seconds * k / frames for k in range(frames + 1)])[:, None], np.float32, 5126, 'SCALAR', minmax=True)
            samplers, channels = [], []
            for bone in sorted({b for p in poses for b in p if b.lstrip('@') in self.bones}):
                move = bone.startswith('@')
                real = bone.lstrip('@')
                i, at, parent = self.bones[real]
                if move:
                    base = at - (self.bones[parent][1] if parent else 0)
                    data = np.array([base + v(p.get(bone, (0, 0, 0))) for p in poses]) * self.size
                    out = accessor(data, np.float32, 5126, 'VEC3')
                else:
                    quats = np.array([quat(*p.get(bone, (0, 0, 0))) for p in poses])
                    out = accessor(np.round(quats * 32767), np.int16, 5122, 'VEC4', True)
                samplers.append({'input': times, 'output': out, 'interpolation': 'LINEAR'})
                channels.append({'sampler': len(samplers) - 1, 'target': {'node': i, 'path': 'translation' if move else 'rotation'}})
            anims.append({'name': name, 'samplers': samplers, 'channels': channels})

        gltf = {
            'asset': {'version': '2.0', 'generator': 'wyrdmere monster kit'},
            'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'],
            'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp'],
            'scene': 0, 'scenes': [{'nodes': roots + [mesh_node]}], 'nodes': nodes,
            'meshes': [{'primitives': [{'attributes': attrs, 'indices': index, 'material': 0, 'extras': {'near': int(F.size), 'far': int(Far.size), 'reach': round(self._reach(V, joints, weights) * self.size, 3)}}]}],
            'skins': [{'joints': list(range(len(self.order))), 'inverseBindMatrices': ibm}],
            'materials': [material], 'images': images, 'textures': textures,
            'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
            'animations': anims, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
        }
        js = json.dumps(gltf, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        blob.extend(b'\0' * (-len(blob) % 4))
        total = 12 + 8 + len(js) + 8 + len(blob)
        return (struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js
                + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)), colour


def quat(rx=0.0, ry=0.0, rz=0.0):
    """Turn about x, then y, then z (the order three.js uses for 'XYZ')."""
    cx, sx = math.cos(rx / 2), math.sin(rx / 2)
    cy, sy = math.cos(ry / 2), math.sin(ry / 2)
    cz, sz = math.cos(rz / 2), math.sin(rz / 2)
    return (sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz)


# ---------------------------------------------------------------- shared motion
def wave(t, turns=1.0, lag=0.0):
    return math.sin((t * turns + lag) * 2 * math.pi)


def keys(t, *points):
    """Eased motion through (time, value) points."""
    if t <= points[0][0]:
        return points[0][1]
    for (a, x), (b, y) in zip(points, points[1:]):
        if t <= b:
            u = (t - a) / (b - a)
            return x + (y - x) * u * u * (3 - 2 * u)
    return points[-1][1]
