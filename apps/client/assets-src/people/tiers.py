"""One outline per metal tier: helm, shoulders, chest and knees, plain and battered at the bottom, showier with every step up.

The iron set (plate.py) is tier 3. The arms, hands, legs and boots under these are the iron shapes in each metal's
own colours; what tells the tiers apart at a glance is built here.
"""
import numpy as np

from build import FEMALE, MALE, KNEE_Y, Part, ball, band, cone, ell, noise, rings, shell, smooth
from plate import beaten, both, edges, forged, plate, rivet, side


def box(c, half, tilt=(0, 0, 0), round_=0.006):
    c, half = np.array(c, float), np.array(half, float)
    rx, ry, rz = tilt
    Rx = np.array([[1, 0, 0], [0, np.cos(rx), -np.sin(rx)], [0, np.sin(rx), np.cos(rx)]])
    Ry = np.array([[np.cos(ry), 0, np.sin(ry)], [0, 1, 0], [-np.sin(ry), 0, np.cos(ry)]])
    Rz = np.array([[np.cos(rz), -np.sin(rz), 0], [np.sin(rz), np.cos(rz), 0], [0, 0, 1]])
    R = Rz @ Ry @ Rx

    def d(p):
        q = np.abs((p - c) @ R) - half + round_
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - round_
    return d


def horn(P, zone, pts, radii, k=0.004):
    for a, b, ra, rb in zip(pts[:-1], pts[1:], radii[:-1], radii[1:]):
        P.add(zone, cone(a, ra, b, rb), k)


def finish(P, depth=0.0025):
    beaten(P, depth)
    P.paint(forged)
    P.paint(edges)

    def lit(p, n, shade, zones):
        from build import Z
        shade[zones == Z['glow']] = 1.25
    P.paint(lit)


def slit(P, y0, y1, x0, x1, zone='deep', shade=0.3, tilt=0.0):
    """A dark (or lit) opening painted on the front of a helm; mirrored by the caller."""
    xs = np.linspace(x0, x1, 7)
    t = (xs - x0) / (x1 - x0)
    ys = np.linspace(0, 1, 3)[:, None] * (y1 - y0) + y0 + t[None, :] * tilt
    P.decal(zone, np.stack([np.broadcast_to(xs, (3, 7)), ys], 2), np.full((3, 7), shade), 0.0014)


def slots(P, xs, y0, y1):
    for x in xs:
        for s in (-1, 1):
            slit(P, y0, y1, s * x - 0.003, s * x + 0.003)


# ---------------------------------------------------------------- helms (head origin; the skull's middle is at y .172)
def helm(t):
    P = Part(0.0042, 1500, 260)
    skull = ell((0, 0.176, -0.01), (0.108, 0.122, 0.116))
    jaw = cone((0, 0.02, 0.012), 0.082, (0, 0.14, 0.0), 0.108)
    low = side(1, -1, 0.018)

    def closed(k=0.02):
        P.add('plate', skull, k)
        P.add('plate', both(jaw, low), k)

    def eyes(y=0.158, h=0.014, zone='deep', shade=0.25, tilt=0.0):
        for s in (-1, 1):
            slit(P, y, y + h, s * 0.012, s * 0.072, zone, shade, tilt)

    if t == 1:            # a dented cooking pot with a patch: flat top, one slit, nothing on it
        pot = cone((0, 0.02, 0), 0.098, (0, 0.285, -0.008), 0.108)
        P.add('plate', both(pot, band(0.025, 0.285)), 0.01)
        P.add('edge', shell(pot, 0.0, 0.009, band(0.255, 0.287)), 0.003)
        P.add('patch', shell(pot, 0.002, 0.009, lambda p: np.maximum(box((0.045, 0.23, 0.08), (0.05, 0.045, 0.08), (0, 0, 0.3))(p), 0.0)), 0.001)
        slit(P, 0.152, 0.172, -0.072, 0.072)
        for x, y in ((0.02, 0.212), (0.078, 0.215), (0.028, 0.258), (0.08, 0.256), (-0.07, 0.07), (0.07, 0.07)):
            rivet(P, (x, y, 0.108), 0.009)
    elif t == 2:          # open-cheeked antique helm with a tall horsehair crest from brow to nape
        closed()
        P.cut(both(box((0, 0.09, 0.14), (0.02, 0.085, 0.09)), lambda p: -p[:, 2]), 0.004, 'deep')
        eyes(0.156, 0.022)
        P.add('edge', shell(skull, 0.0, 0.01, both(band(0.19, 0.212), side(2, -1, -0.01))), 0.003)
        crest = lambda p: np.maximum.reduce([ell((0, 0.19, -0.02), (0.2, 0.17, 0.17))(p), np.abs(p[:, 0]) - 0.017, -ell((0, 0.17, -0.012), (0.11, 0.12, 0.118))(p), 0.17 - p[:, 1] - 0.4 * np.maximum(-p[:, 2], 0)])
        P.add('cloth', crest, 0.002)
        P.add('edge', shell(skull, 0.0, 0.014, lambda p: np.maximum(np.abs(p[:, 0]) - 0.022, 0.21 - p[:, 1])), 0.003)
        P.disp(lambda p: (noise(np.stack([p[:, 2] * 260, p[:, 1] * 50, p[:, 0] * 40], 1), 1.0) - 0.5) * 0.006 * (p[:, 1] > 0.3))
    elif t == 4:          # hard facets, a wedge visor thrust forward, two short spikes raked back
        P.add('plate', box((0, 0.2, -0.015), (0.098, 0.09, 0.1), round_=0.035), 0.004)
        P.add('plate', box((0, 0.085, 0.0), (0.086, 0.07, 0.09), round_=0.02), 0.004)
        P.add('plate', cone((0, 0.11, 0.06), 0.07, (0, 0.085, 0.19), 0.004), 0.004)
        P.add('edge', cone((0, 0.2, 0.09), 0.012, (0, 0.09, 0.188), 0.008), 0.002)
        P.add('edge', box((0, 0.19, 0.085), (0.105, 0.012, 0.012), (0.1, 0, 0)), 0.002)
        for s in (-1, 1):
            horn(P, 'edge', [(s * 0.085, 0.21, -0.02), (s * 0.15, 0.27, -0.07), (s * 0.19, 0.35, -0.1)], [0.026, 0.016, 0.003])
            slit(P, 0.152, 0.168, s * 0.01, s * 0.078, tilt=0.012)
            for y in (0.25, 0.12):
                rivet(P, (s * 0.1, y, 0.06), 0.012, 'accent')
    elif t == 5:          # a smooth armet under a high fin of a crest, brass discs at the temples
        closed()
        fin = lambda p: np.maximum.reduce([ell((0, 0.205, -0.03), (0.2, 0.19, 0.165))(p), np.abs(p[:, 0]) - 0.011, -ell((0, 0.17, -0.012), (0.1, 0.112, 0.108))(p), 0.19 - p[:, 1]])
        P.add('accent', fin, 0.003)
        P.add('plate', shell(skull, 0.0, 0.012, lambda p: np.maximum(np.abs(p[:, 0]) - 0.03, 0.2 - p[:, 1])), 0.006)
        P.add('plate', cone((0, 0.125, 0.09), 0.04, (0, 0.07, 0.1), 0.045), 0.03)
        P.add('accent', shell(skull, 0.0, 0.012, both(band(0.178, 0.198), side(2, -1, -0.02))), 0.003)
        P.add('accent', shell(jaw, 0.0, 0.01, band(0.018, 0.042)), 0.003)
        eyes(0.152, 0.016)
        slots(P, (0.016, 0.034), 0.064, 0.098)
        for s in (-1, 1):
            P.add('accent', ell((s * 0.108, 0.15, 0.0), (0.016, 0.042, 0.042)), 0.003)
            rivet(P, (s * 0.125, 0.15, 0.0), 0.016, 'edge')
    elif t == 6:          # a tall ceremonial helm ringed by a crown of blades, a red stone on the brow
        closed()
        P.add('plate', cone((0, 0.24, -0.012), 0.09, (0, 0.39, -0.014), 0.012), 0.02)
        P.add('accent', ell((0, 0.4, -0.014), (0.014, 0.028, 0.014)), 0.003)
        P.add('accent', shell(skull, 0.0, 0.012, band(0.19, 0.22)), 0.003)
        for i in range(-3, 4):
            a = i * 0.62
            h = (0.17, 0.12, 0.14, 0.09)[abs(i)]
            base = (np.sin(a) * 0.104, 0.21, -0.01 + np.cos(a) * 0.112)
            tip = (np.sin(a) * 0.165, 0.21 + h, -0.01 + np.cos(a) * 0.15)
            horn(P, 'edge', [base, tuple((np.array(base) + tip) / 2), tip], [0.018, 0.013, 0.0025])
        ball(P, 'cloth', (0, 0.205, 0.12), (0.018, 0.022, 0.012))
        P.add('edge', cone((0, 0.19, 0.11), 0.008, (0, 0.06, 0.112), 0.006), 0.003)
        eyes(0.15, 0.012, tilt=0.008)
    elif t == 7:          # a block of cut stone under two great curled horns
        P.add('plate', box((0, 0.19, -0.015), (0.102, 0.098, 0.105), (0, 0, 0.06), 0.018), 0.003)
        P.add('plate', box((0, 0.085, 0.004), (0.084, 0.072, 0.092), (0, 0, -0.04), 0.012), 0.003)
        P.add('patch', box((0, 0.207, 0.085), (0.11, 0.024, 0.024), (0.15, 0, 0.09), 0.004), 0.002)
        P.add('patch', box((-0.03, 0.29, -0.02), (0.045, 0.028, 0.06), (0, 0.4, 0.5), 0.004), 0.002)
        for s in (-1, 1):
            horn(P, 'deep', [(s * 0.085, 0.22, -0.01), (s * 0.18, 0.25, -0.03), (s * 0.23, 0.19, 0.0), (s * 0.22, 0.1, 0.06), (s * 0.18, 0.07, 0.12)],
                 [0.044, 0.038, 0.03, 0.019, 0.004])
            slit(P, 0.148, 0.168, s * 0.016, s * 0.07, tilt=0.008)
        P.disp(lambda p: (np.abs(noise(p, 22) - 0.5) - 0.12) * 0.012 + (np.sin(np.linalg.norm(p - [0.1, 0.2, 0], axis=1) * 420) * 0.0016) * (np.abs(p[:, 0]) > 0.11))
    else:                 # a narrow split helm, a blade of a crest, long horns swept up and back, a lit visor
        P.add('plate', ell((0, 0.18, -0.012), (0.098, 0.128, 0.116)), 0.012)
        P.add('plate', cone((0, 0.02, 0.04), 0.045, (0, 0.14, 0.01), 0.1), 0.03)
        for s in (-1, 1):
            horn(P, 'plate', [(s * 0.075, 0.2, 0.0), (s * 0.15, 0.28, -0.05), (s * 0.19, 0.39, -0.13), (s * 0.18, 0.5, -0.19)], [0.03, 0.022, 0.012, 0.0025])
            horn(P, 'edge', [(s * 0.085, 0.14, 0.02), (s * 0.16, 0.16, -0.05), (s * 0.23, 0.22, -0.11)], [0.018, 0.011, 0.0025])
            slit(P, 0.146, 0.166, s * 0.008, s * 0.07, 'glow', 1.2, tilt=0.022)
        horn(P, 'edge', [(0, 0.28, 0.06), (0, 0.37, 0.02), (0, 0.43, -0.07)], [0.014, 0.01, 0.002])
        P.cut(box((0, 0.07, 0.11), (0.0035, 0.07, 0.04)), 0.002, 'deep')
        slit(P, 0.19, 0.245, -0.004, 0.004, 'glow', 1.2)
    P.add('deep', cone((0, -0.075, -0.006), 0.062, (0, 0.06, -0.004), 0.066), 0.004)     # mail up the neck: no daylight under the helm
    finish(P)
    return P, (-0.27, -0.08, -0.24), (0.27, 0.53, 0.22)


# ---------------------------------------------------------------- shoulders (+x is away from the body)
def lames(P, n, x, y, rx, ry, rz, drop, tilt=-0.3, zone='plate'):
    for i in range(n):
        lame = ell((x + i * 0.008, y - i * drop, 0), (rx - i * 0.008, ry, rz - i * 0.01), (0, 0, tilt))
        cut = both(lambda p, i=i: (y - 0.02 - i * (drop + 0.006)) - p[:, 0] * 0.3 - p[:, 1], lambda p, i=i: p[:, 1] - (y + 0.035 - i * (drop + 0.006) - p[:, 0] * 0.35), side(0, -1, -0.035))
        plate(P, lame, -0.006, 0.012, cut)


def shoulder(t):
    P = Part(0.0046, 1300, 220)
    under = cone((0, 1.34, 0), 0.058, (0, 1.2, 0), 0.05)
    if t == 1:            # one small dented cap on a strap
        cap = ell((0.012, 1.405, 0), (0.078, 0.07, 0.084), (0, 0, -0.35))
        plate(P, cap, 0.0, 0.012, lambda p: 1.39 - p[:, 0] * 0.4 - p[:, 1], rim=False)
        P.add('strap', shell(under, 0.008, 0.012, band(1.29, 1.32)), 0.002)
        for z in (-0.05, 0.05):
            rivet(P, (0.06, 1.405, z), 0.012)
    elif t == 2:          # squared rows of bronze scales over leather, flat and wide
        P.add('strap', box((0.05, 1.45, 0), (0.07, 0.018, 0.092), (0, 0, -0.3), 0.012), 0.002)
        for i in range(4):
            y = 1.475 - i * 0.052
            P.add('plate', box((0.045 + i * 0.024, y - 0.008, 0), (0.05, 0.012, 0.104 - i * 0.008), (0, 0, -0.45 - i * 0.14), 0.006), 0.001)
            P.add('edge', box((0.085 + i * 0.022, y - 0.035 - i * 0.004, 0), (0.008, 0.01, 0.106 - i * 0.008), (0, 0, -0.5), 0.004), 0.001)
            for z in (-0.06, 0, 0.06):
                rivet(P, (0.05 + i * 0.024, y + 0.012, z), 0.01)
    elif t == 4:          # angular slabs with two spikes
        P.add('plate', box((0.035, 1.455, 0), (0.092, 0.04, 0.11), (0, 0, -0.32), 0.012), 0.002)
        P.add('plate', box((0.085, 1.39, 0), (0.06, 0.022, 0.104), (0, 0, -0.75), 0.006), 0.002)
        P.add('plate', box((0.1, 1.335, 0), (0.048, 0.018, 0.09), (0, 0, -1.0), 0.006), 0.002)
        P.add('edge', box((0.05, 1.5, 0), (0.084, 0.008, 0.016), (0, 0, -0.32), 0.004), 0.002)
        for z in (-0.055, 0.055):
            horn(P, 'edge', [(0.05, 1.47, z), (0.1, 1.55, z * 1.2), (0.13, 1.6, z * 1.3)], [0.026, 0.013, 0.0025])
            rivet(P, (0.11, 1.43, z * 1.6), 0.014, 'accent')
        plate(P, under, 0.0, 0.012, band(1.17, 1.29))
    elif t == 5:          # great globes with a standing flange by the neck and brass-bound lames
        dome = ell((0.04, 1.43, 0), (0.135, 0.115, 0.14), (0, 0, -0.3))
        plate(P, dome, 0.0, 0.016, both(lambda p: 1.415 - p[:, 0] * 0.35 - p[:, 1], side(0, -1, -0.06)))
        lames(P, 3, 0.04, 1.39, 0.118, 0.1, 0.128, 0.036)
        P.add('accent', box((-0.035, 1.54, 0), (0.009, 0.055, 0.095), (0, 0, 0.3), 0.008), 0.003)
        for a in (-0.7, 0, 0.7):
            P.add('accent', shell(dome, 0.014, 0.008, lambda p, a=a: np.maximum(np.abs(p[:, 2] - np.sin(a) * 0.1) - 0.008, 1.44 - p[:, 1])), 0.002)
    elif t == 6:          # broad plates that sweep up and out into three gilded feathers
        dome = ell((0.035, 1.43, 0), (0.12, 0.09, 0.13), (0, 0, -0.25))
        plate(P, dome, 0.0, 0.015, both(lambda p: 1.41 - p[:, 0] * 0.3 - p[:, 1], side(0, -1, -0.06)))
        lames(P, 3, 0.035, 1.39, 0.11, 0.094, 0.12, 0.038)
        for i, (z, ln) in enumerate(((0.0, 1.0), (-0.065, 0.74), (0.065, 0.74))):
            horn(P, 'edge', [(0.08, 1.46, z), (0.08 + 0.1 * ln, 1.48 + 0.03 * ln, z * 1.3), (0.09 + 0.17 * ln, 1.5 + 0.11 * ln, z * 1.6)], [0.03, 0.022, 0.0025])
            horn(P, 'accent', [(0.07, 1.43, z), (0.08 + 0.09 * ln, 1.42, z * 1.3), (0.1 + 0.13 * ln, 1.44 + 0.03 * ln, z * 1.5)], [0.018, 0.012, 0.0025])
        ball(P, 'cloth', (0.07, 1.51, 0.05), (0.02, 0.02, 0.02))
    elif t == 7:          # crags: stacked stone blocks with teeth of rock standing out of them
        P.add('plate', box((0.05, 1.45, 0), (0.1, 0.066, 0.12), (0.1, 0.25, -0.38), 0.012), 0.002)
        P.add('patch', box((0.09, 1.52, -0.03), (0.062, 0.04, 0.07), (-0.2, -0.4, -0.6), 0.006), 0.002)
        P.add('plate', box((0.1, 1.37, 0.01), (0.05, 0.045, 0.098), (0, -0.2, -0.85), 0.008), 0.002)
        for a, b, r in (((0.04, 1.5, 0.05), (0.07, 1.66, 0.08), 0.036), ((0.12, 1.5, 0.0), (0.24, 1.6, -0.01), 0.04), ((0.1, 1.48, -0.07), (0.17, 1.58, -0.13), 0.03)):
            horn(P, 'deep', [a, b], [r, 0.004])
        P.disp(lambda p: (np.abs(noise(p, 24) - 0.5) - 0.12) * 0.014)
    else:                 # three swept tiers of black plate, long blades and a seam of light under each
        for i in range(3):
            y, x = 1.45 - i * 0.055, 0.04 + i * 0.03
            P.add('plate', ell((x, y, 0), (0.12 - i * 0.012, 0.04 - i * 0.004, 0.128 - i * 0.016), (0, 0, -0.28 - i * 0.22)), 0.002)
            horn(P, 'edge', [(x + 0.07, y + 0.0, 0), (x + 0.16, y + 0.04, -0.03), (x + 0.21 - i * 0.02, y + 0.15 - i * 0.02, -0.07)], [0.028, 0.017, 0.002])
            horn(P, 'glow', [(x - 0.01, y - 0.032, 0.11 - i * 0.012), (x + 0.085, y - 0.055 - i * 0.012, 0.085 - i * 0.012)], [0.0065, 0.004], 0.001)
        for z in (-0.07, 0.07):
            horn(P, 'plate', [(0.02, 1.47, z), (0.055, 1.58, z * 1.3), (0.1, 1.66, z * 1.5)], [0.026, 0.014, 0.002])
        ball(P, 'glow', (0.04, 1.497, 0.06), (0.018, 0.014, 0.018))
    finish(P)
    return P, (-0.14, 1.1, -0.22), (0.36, 1.72, 0.22)


# ---------------------------------------------------------------- chests (body space)
def chest(t):
    P = Part(0.0048 if t == 2 else 0.0056, 3200 if t == 2 else 2000, 340)
    tbl = MALE
    body = rings([[y, x + 0.004, z + 0.006, c] for y, x, z, c in tbl])
    slopes = [cone((s * 0.045, 1.53, -0.03), 0.04, (s * 0.17, 1.462, -0.014), 0.036) for s in (-1, 1)]
    holes = [ell((s * 0.245, 1.405, 0.0), (0.078, 0.102, 0.11)) for s in (-1, 1)]
    armholes = lambda p: -np.minimum(holes[0](p), holes[1](p))
    throat = lambda p: 0.075 - np.hypot(p[:, 0], p[:, 2])
    front = lambda y: float(np.interp(y, [r[0] for r in tbl], [r[2] + r[3] for r in tbl]))
    waist = tbl[1]
    hips = rings([[0.86, waist[1] + 0.052, waist[2] + 0.044, 0], [1.1, waist[1] + 0.008, waist[2] + 0.008, 0]])

    def round_(p):
        b = np.minimum(np.minimum(body(p), slopes[0](p)), slopes[1](p))
        return b - 0.012 * np.exp(-((p[:, 1] - 1.31) / 0.09) ** 2)

    def backing(y0=0.9):
        P.add('deep', shell(hips, -0.006, 0.012, band(y0, 1.1)), 0.002)

    def fauld(n, step, zone='plate', trim=True):
        for i in range(n):
            y1 = 1.085 - i * step
            plate(P, hips, 0.006 + i * 0.008, 0.011, band(y1 - step - 0.012, y1), rim=trim)

    def neck(h=1.575, r=0.11):
        plate(P, cone((0, 1.44, -0.008), r, (0, 1.6, -0.008), 0.052), 0.004, 0.012, band(1.455, h))

    def belt(zone='strap', y=1.04):
        P.add(zone, shell(hips, 0.03, 0.012, band(y - 0.022, y + 0.022)), 0.002)
        P.add('accent', box((0, y, waist[2] + 0.052), (0.035, 0.032, 0.012), round_=0.006), 0.002)

    if t == 1:            # sheets of scrap riveted and strapped over a padded coat
        plate(P, body, 0.008, 0.012, both(band(1.08, 1.45), armholes), rim=False)
        neck(1.575, 0.1)
        backing(0.88)
        fauld(2, 0.072)
        for x, y, w, h, a, z in ((-0.07, 1.36, 0.075, 0.07, 0.22, 'patch'), (0.08, 1.19, 0.085, 0.062, -0.15, 'patch'), (0.07, 1.4, 0.055, 0.045, -0.4, 'edge')):
            P.add(z, shell(body, 0.018, 0.012, box((x, y, 0.12), (w, h, 0.1), (0, 0, a))), 0.001)
            for dx, dy in ((-0.7, -0.7), (0.7, 0.7), (-0.7, 0.7), (0.7, -0.7)):
                rivet(P, (x + dx * w * 0.85, y + dy * h * 0.85, front(y) + 0.03), 0.01)
        for y in (1.12, 1.27):
            P.add('strap', shell(body, 0.02, 0.012, band(y - 0.02, y + 0.02)), 0.002)
        belt()
    elif t == 2:          # rows of lamellae with a round chest disc and broad leather straps
        P.add('deep', shell(round_, 0.0, 0.012, both(band(1.08, 1.49), armholes, throat)), 0.002)
        for i in range(6):
            y0 = 1.05 + i * 0.07
            flare = lambda p, y0=y0: round_(p) - 0.01 * np.clip((y0 + 0.075 - p[:, 1]) / 0.075, 0, 1)
            P.add('plate' if i % 2 else 'patch', shell(flare, 0.004, 0.02, both(band(y0, y0 + 0.078), armholes, throat)), 0.001)
            P.add('edge', shell(flare, 0.012, 0.018, both(band(y0, y0 + 0.014), armholes, throat)), 0.001)
        for s in (-1, 1):
            P.add('strap', shell(round_, 0.024, 0.014, both(lambda p, s=s: np.abs(p[:, 0] - s * 0.115) - 0.028, band(1.34, 1.49))), 0.002)
        P.add('edge', ell((0, 1.31, front(1.31) + 0.035), (0.075, 0.075, 0.02)), 0.003)
        P.add('accent', ell((0, 1.31, front(1.31) + 0.055), (0.028, 0.028, 0.014)), 0.003)
        for i in range(10):
            a = (i + 0.5) / 10 * 2 * np.pi
            P.add('strap', box((np.sin(a) * 0.185, 0.93, np.cos(a) * 0.14), (0.028, 0.085, 0.008), (0, a, 0), 0.004), 0.001)
            P.add('plate', box((np.sin(a) * 0.19, 0.855, np.cos(a) * 0.145), (0.028, 0.026, 0.011), (0, a, 0), 0.006), 0.001)
        belt()
    elif t == 4:          # a keeled four-faced breast, a high wing of a collar and oxblood cloth
        keel = lambda p: round_(p) - np.maximum(0.05 - np.abs(p[:, 0]) * 0.34, 0) * smooth(1.1, 1.3, p[:, 1]) * (p[:, 2] > 0)
        plate(P, keel, 0.01, 0.018, both(band(1.09, 1.5), armholes, throat))
        for s in (-1, 1):
            P.add('plate', box((s * 0.1, 1.55, -0.02), (0.008, 0.06, 0.075), (0, 0, -s * 0.45), 0.006), 0.003)
            P.add('cloth', shell(keel, 0.028, 0.008, both(lambda p, s=s: np.abs(p[:, 1] - (1.3 + s * p[:, 0] * 1.2 - 0.05)) - 0.018, lambda p, s=s: -s * p[:, 0], side(2, -1, 0.0))), 0.001)
            for y, x in ((1.43, 0.17), (1.15, 0.1)):
                rivet(P, (s * x, y, front(y) + 0.02), 0.018, 'accent')
        backing()
        fauld(3, 0.06)
        P.add('cloth', box((0, 0.86, 0.175), (0.066, 0.19, 0.008), (-0.06, 0, 0), 0.004), 0.002)
        P.add('edge', box((0, 0.69, 0.186), (0.07, 0.016, 0.01), (-0.06, 0, 0), 0.004), 0.002)
        belt()
    elif t == 5:          # a globed, fluted breast bound in brass, with a guarded neck
        globe = lambda p: round_(p) - 0.024 * np.exp(-((p[:, 1] - 1.3) / 0.11) ** 2) * (p[:, 2] > 0)
        flute = lambda p: globe(p) - np.abs(np.sin(np.arctan2(p[:, 0], p[:, 2] + 0.06) * 13)) * 0.009 * smooth(1.1, 1.2, p[:, 1]) * smooth(1.46, 1.38, p[:, 1])
        plate(P, flute, 0.008, 0.016, both(band(1.075, 1.51), armholes, throat))
        for y in (1.09, 1.462):
            P.add('accent', shell(globe, 0.026, 0.012, both(band(y - 0.014, y + 0.014), armholes, throat)), 0.002)
        neck(1.59, 0.12)
        P.add('accent', shell(cone((0, 1.44, -0.008), 0.12, (0, 1.6, -0.008), 0.052), 0.016, 0.01, band(1.565, 1.59)), 0.002)
        backing()
        fauld(4, 0.052)
        for y in (0.92, 0.985):
            P.add('accent', shell(hips, 0.04, 0.008, band(y - 0.007, y + 0.007)), 0.001)
        P.add('cloth', box((0, 0.79, 0.17), (0.09, 0.13, 0.008), (-0.05, 0, 0), 0.004), 0.002)
        belt('strap')
    elif t == 6:          # a sunburst on the breast, a scalloped gold collar and a long ceremonial fall
        plate(P, round_, 0.008, 0.016, both(band(1.08, 1.5), armholes, throat))
        z = front(1.3) + 0.04
        for i in range(12):
            a = i / 12 * 2 * np.pi
            r = 0.14 if i % 3 == 0 else 0.1
            horn(P, 'edge', [(0, 1.3, z + 0.004), (np.sin(a) * r, 1.3 + np.cos(a) * r, z - 0.012 - 0.02 * abs(np.sin(a)))], [0.022, 0.003])
        P.add('accent', ell((0, 1.3, z + 0.012), (0.046, 0.046, 0.02)), 0.003)
        ball(P, 'cloth', (0, 1.3, z + 0.032), (0.024, 0.024, 0.016))
        for x in (-0.15, -0.075, 0.0, 0.075, 0.15):
            P.add('edge', shell(round_, 0.022, 0.012, lambda p, x=x: np.maximum.reduce([np.hypot(p[:, 0] - x, (p[:, 1] - 1.49) * 0.9) - 0.043, -p[:, 2], throat(p)])), 0.002)
        neck(1.62, 0.12)
        backing()
        fauld(2, 0.06)
        for s, zz in ((1, 0.17), (-1, -0.155)):
            P.add('cloth', box((0, 0.76, zz), (0.085 if s > 0 else 0.11, 0.25, 0.008), (-0.05 * s, 0, 0), 0.004), 0.002)
            for x in (-0.085, 0.085):
                P.add('edge', box((x * (1 if s > 0 else 1.3), 0.76, zz + s * 0.004), (0.01, 0.25, 0.01), (-0.05 * s, 0, 0), 0.004), 0.002)
            P.add('edge', box((0, 0.52, zz + s * 0.016), (0.095 if s > 0 else 0.12, 0.018, 0.012), (0, 0, 0), 0.004), 0.002)
        belt('accent')
    elif t == 7:          # thick plates of carved stone that fit together, a violet stone set where they meet
        keel = lambda p: round_(p) - np.maximum(0.03 - np.abs(p[:, 0]) * 0.22, 0) * smooth(1.12, 1.3, p[:, 1]) * (p[:, 2] > 0)

        def grooves(p):
            x, y = np.abs(p[:, 0]), p[:, 1]
            seams = np.minimum.reduce([x + np.where((y > 1.33) | (y < 1.26), 0, 1), np.abs(y - (1.385 - x * 0.55)), np.abs(y - (1.235 + x * 0.3)), np.abs(y - 1.14) + np.where(x < 0.2, 0, 1)])
            return 0.0055 - seams
        plate(P, keel, 0.012, 0.022, both(band(1.08, 1.5), armholes, throat, grooves), rim=False)
        P.add('deep', shell(keel, 0.004, 0.012, both(band(1.08, 1.5), armholes, throat)), 0.001)
        for s in (-1, 1):
            horn(P, 'edge', [(s * 0.03, 1.4, front(1.4) + 0.05), (s * 0.1, 1.36, front(1.36) + 0.03), (s * 0.15, 1.3, front(1.3))], [0.009, 0.007, 0.003], 0.001)
            for y, x in ((1.45, 0.14), (1.19, 0.12), (1.11, 0.15)):
                rivet(P, (s * x, y, front(y)), 0.016, 'patch')
        ball(P, 'glow', (0.0, 1.31, front(1.31) + 0.05), (0.026, 0.036, 0.018))
        neck(1.58, 0.12)
        backing(0.88)
        fauld(3, 0.062, 'patch')
        belt()
        P.disp(lambda p: (noise(p, 40) - 0.5) * 0.006)
    else:                 # a breastplate split down the middle, light in the gap, blades standing off the collar
        gap = lambda p: (0.006 + 0.02 * np.exp(-((p[:, 1] - 1.31) / 0.05) ** 2)) - np.abs(p[:, 0] + 0.006 * np.sin(p[:, 1] * 50)) * np.where(p[:, 2] > 0, 1, 10)
        P.add('deep', shell(round_, -0.002, 0.012, both(band(1.08, 1.49), armholes, throat)), 0.002)
        wing = lambda p: round_(p) - np.maximum(0.038 - np.abs(np.abs(p[:, 0]) - 0.09) * 0.36, 0) * smooth(1.2, 1.36, p[:, 1]) * (p[:, 2] > 0)
        plate(P, wing, 0.01, 0.018, both(band(1.18, 1.5), armholes, throat, gap))
        for i in range(3):
            y1 = 1.175 - i * 0.055
            P.add('plate' if i % 2 == 0 else 'patch', shell(round_, 0.01 + i * 0.002, 0.014, both(lambda p, y1=y1: np.abs(p[:, 1] - (y1 - 0.022 + np.abs(p[:, 0]) * 0.45)) - 0.022, gap)), 0.001)
        seam = [(0.004, 1.47), (-0.008, 1.4), (0.008, 1.31), (-0.005, 1.22), (0.002, 1.12)]
        horn(P, 'glow', [(x, y, front(y) + 0.022) for x, y in seam], [0.008, 0.008, 0.01, 0.008, 0.006], 0.001)
        ball(P, 'glow', (0.0, 1.31, front(1.31) + 0.034), (0.03, 0.042, 0.022))
        for s in (-1, 1):
            for path in (((0.02, 1.32), (0.07, 1.36), (0.11, 1.43), (0.17, 1.44)), ((0.03, 1.3), (0.09, 1.27), (0.12, 1.21)), ((0.015, 1.22), (0.06, 1.14), (0.1, 1.12))):
                horn(P, 'glow', [(s * x, y, front(y) * np.sqrt(max(0.2, 1 - (x / 0.22) ** 2)) + 0.032) for x, y in path], [0.0058] * (len(path) - 1) + [0.002], 0.001)
        for s in (-1, 1):
            horn(P, 'edge', [(s * 0.018, 1.31, front(1.31) + 0.04), (s * 0.05, 1.37, front(1.37) + 0.038), (s * 0.02, 1.4, front(1.4) + 0.03)], [0.01, 0.007, 0.002])
            horn(P, 'plate', [(s * 0.07, 1.47, -0.05), (s * 0.13, 1.57, -0.07), (s * 0.15, 1.68, -0.08)], [0.026, 0.016, 0.002])
        neck(1.59, 0.11)
        backing(0.88)
        fauld(2, 0.055, 'patch')
        # a skirt torn to ribbons behind and at the sides, with light caught in its hem
        for i in range(9):
            a = np.pi * 0.42 + i / 8 * np.pi * 1.16
            drop = 0.34 + 0.16 * ((i * 7) % 5) / 4
            mid = (np.sin(a) * 0.2, 0.94 - drop * 0.55, np.cos(a) * 0.175)
            horn(P, 'cloth', [(np.sin(a) * 0.165, 0.98, np.cos(a) * 0.13), mid, (np.sin(a) * 0.235, 0.94 - drop, np.cos(a) * 0.21)], [0.036, 0.03, 0.003])
            if i % 2 == 0:
                horn(P, 'glow', [(np.sin(a) * 0.228, 1.0 - drop * 0.6 - 0.04, np.cos(a) * 0.205), mid], [0.006, 0.004], 0.001)
        for i in range(9):
            a = (i + 0.5) / 9 * 2 * np.pi
            horn(P, 'plate', [(np.sin(a) * 0.15, 1.01, np.cos(a) * 0.11), (np.sin(a) * 0.205, 0.89, np.cos(a) * 0.158), (np.sin(a) * 0.215, 0.76, np.cos(a) * 0.17)], [0.034, 0.028, 0.002])
        belt()
    finish(P)
    return P, (-0.32, 0.46, -0.24), (0.32, 1.72, 0.25)


# ---------------------------------------------------------------- knees (leg space; the joint is at y .48)
def knee(t):
    P = Part(0.0042, 320, 70)
    K = KNEE_Y
    if t == 2:
        P.add('edge', ell((0.0, K + 0.005, 0.086), (0.042, 0.042, 0.016)), 0.002)
        P.add('accent', ell((0.0, K + 0.005, 0.102), (0.014, 0.014, 0.01)), 0.002)
    elif t == 4:
        horn(P, 'edge', [(0, K, 0.075), (0, K + 0.035, 0.135), (0, K + 0.09, 0.16)], [0.028, 0.015, 0.002])
    elif t == 5:
        for i, (y, l) in enumerate(((0.05, 0.075), (0.012, 0.09), (-0.028, 0.07))):
            horn(P, 'accent', [(0.055, K + y * 0.4, 0.02), (0.055 + l, K + y * 1.8, 0.0)], [0.024, 0.003])
        P.add('edge', ell((0.0, K + 0.008, 0.09), (0.03, 0.04, 0.016)), 0.002)
    elif t == 6:
        for i in range(8):
            a = i / 8 * 2 * np.pi
            horn(P, 'edge', [(0, K + 0.005, 0.092), (np.sin(a) * 0.065, K + 0.005 + np.cos(a) * 0.072, 0.072)], [0.02, 0.003])
        ball(P, 'cloth', (0.0, K + 0.005, 0.11), (0.018, 0.018, 0.012))
    elif t == 7:
        P.add('patch', box((0, K + 0.012, 0.082), (0.052, 0.058, 0.03), (0.1, 0.1, 0.25), 0.008), 0.002)
        horn(P, 'deep', [(0.02, K + 0.04, 0.08), (0.05, K + 0.13, 0.11)], [0.024, 0.003])
    else:
        horn(P, 'plate', [(0, K - 0.02, 0.07), (0, K + 0.06, 0.12), (0.01, K + 0.17, 0.13)], [0.036, 0.022, 0.002])
        horn(P, 'edge', [(0.05, K, 0.02), (0.12, K + 0.05, -0.01), (0.15, K + 0.12, -0.03)], [0.022, 0.012, 0.002])
        ball(P, 'glow', (0.0, K + 0.012, 0.11), (0.015, 0.018, 0.012))
    finish(P, 0.0015)
    return P, (-0.1, 0.34, -0.08), (0.19, 0.68, 0.2)


# ---------------------------------------------------------------- over the arms, legs and boots (black steel up)
def forearm(t):
    """+x is away from the body; the elbow is at y 1.12."""
    P = Part(0.0045, 260, 50)
    if t == 4:          # a long elbow spike and a ridged bracer
        horn(P, 'edge', [(0.05, 1.12, -0.02), (0.11, 1.17, -0.07), (0.14, 1.24, -0.09)], [0.024, 0.013, 0.002])
        P.add('edge', box((0.052, 1.0, 0), (0.012, 0.085, 0.02), round_=0.006), 0.002)
    elif t == 5:        # a fluted, flaring cuff bound in brass
        P.add('accent', cone((0, 0.965, 0.004), 0.085, (0, 0.92, 0.004), 0.05), 0.003)
        P.cut(cone((0, 1.0, 0.004), 0.06, (0, 0.9, 0.004), 0.048), 0.002)
        horn(P, 'accent', [(0.04, 1.12, -0.01), (0.12, 1.15, -0.03)], [0.034, 0.004])
    elif t == 6:        # three gilded feathers along the forearm
        for i, y in enumerate((1.09, 1.03, 0.975)):
            horn(P, 'edge', [(0.045, y - 0.03, 0), (0.09, y + 0.02, -0.02), (0.125 - i * 0.012, y + 0.085 - i * 0.012, -0.03)], [0.022, 0.015, 0.002])
    elif t == 7:        # a slab of stone lashed to the arm, a tooth at the elbow
        P.add('patch', box((0.055, 1.01, 0), (0.028, 0.085, 0.052), (0, 0, -0.08), 0.008), 0.002)
        horn(P, 'deep', [(0.05, 1.11, -0.02), (0.13, 1.2, -0.06)], [0.032, 0.003])
    else:               # hooked blades and a line of light
        for i, y in enumerate((1.12, 1.05, 0.98)):
            horn(P, 'edge', [(0.042, y - 0.02, -0.01), (0.105 - i * 0.012, y + 0.035, -0.05), (0.13 - i * 0.02, y + 0.13 - i * 0.02, -0.075)], [0.022, 0.013, 0.002])
        horn(P, 'glow', [(0.056, 1.1, 0.012), (0.05, 1.0, 0.022), (0.044, 0.93, 0.02)], [0.0065, 0.0065, 0.004], 0.001)
    finish(P, 0.0012)
    return P, (-0.11, 0.86, -0.14), (0.2, 1.3, 0.11)


def thigh(t):
    """+x is away from the body; the hip is at y .92, the knee at .48."""
    P = Part(0.0048, 300, 60)
    if t == 4:          # a stepped tasset of three blackened points
        for i in range(3):
            P.add('edge' if i == 2 else 'plate', box((0.078 + i * 0.008, 0.86 - i * 0.075, 0), (0.014, 0.05, 0.07 - i * 0.012), (0, 0, 0.22), 0.006), 0.001)
        horn(P, 'edge', [(0.09, 0.72, 0), (0.12, 0.64, 0)], [0.02, 0.002])
    elif t == 5:        # broad rounded lames down the outside, rimmed in brass
        for i in range(3):
            P.add('plate', ell((0.07 + i * 0.002, 0.85 - i * 0.085, 0), (0.03, 0.062, 0.085 - i * 0.01), (0, 0, 0.12)), 0.001)
            P.add('accent', ell((0.09 + i * 0.002, 0.81 - i * 0.085, 0), (0.012, 0.012, 0.08 - i * 0.01)), 0.001)
    elif t == 6:        # long hanging plates like folded wings
        for z, ln in ((0.0, 1.0), (0.055, 0.78), (-0.055, 0.78)):
            horn(P, 'edge', [(0.08, 0.9, z), (0.115, 0.9 - 0.14 * ln, z * 1.2), (0.12, 0.9 - 0.3 * ln, z * 1.3)], [0.034, 0.028, 0.002])
        ball(P, 'cloth', (0.11, 0.875, 0), (0.02, 0.022, 0.022))
    elif t == 7:        # two squared blocks of dressed stone
        P.add('plate', box((0.075, 0.82, 0), (0.028, 0.07, 0.072), (0, 0, 0.14), 0.008), 0.001)
        P.add('patch', box((0.082, 0.68, 0), (0.024, 0.055, 0.056), (0, 0, 0.06), 0.008), 0.001)
    else:               # swept blades from the hip and a vein of light down the thigh
        for i, (y, ln) in enumerate(((0.9, 1.0), (0.8, 0.8), (0.7, 0.6))):
            horn(P, 'plate', [(0.07, y, -0.01), (0.07 + 0.11 * ln, y - 0.03, -0.05), (0.08 + 0.14 * ln, y - 0.14 * ln, -0.08)], [0.03, 0.02, 0.002])
        horn(P, 'glow', [(0.02, 0.86, 0.094), (0.035, 0.74, 0.09), (0.01, 0.62, 0.078), (0.014, 0.55, 0.07)], [0.007, 0.007, 0.006, 0.003], 0.001)
    finish(P, 0.0012)
    return P, (-0.06, 0.5, -0.14), (0.25, 0.97, 0.13)


def shin(t):
    """Over the greave and the foot: the ankle is near y .09."""
    P = Part(0.0045, 300, 60)
    if t == 4:          # a bladed shin and a spur
        horn(P, 'edge', [(0, 0.38, 0.062), (0, 0.27, 0.1), (0, 0.15, 0.056)], [0.008, 0.014, 0.006])
        horn(P, 'edge', [(0, 0.09, -0.05), (0, 0.11, -0.12)], [0.018, 0.002])
        horn(P, 'edge', [(0, 0.035, 0.16), (0, 0.055, 0.225)], [0.022, 0.002])
    elif t == 5:        # a flared, brass-bound boot top and a winged heel
        P.add('accent', cone((0, 0.25, 0), 0.085, (0, 0.215, 0), 0.066), 0.003)
        P.cut(cone((0, 0.3, 0), 0.064, (0, 0.18, 0), 0.058), 0.002)
        for s in (-1, 1):
            horn(P, 'accent', [(s * 0.052, 0.12, -0.02), (s * 0.085, 0.2, -0.085)], [0.026, 0.002])
    elif t == 6:        # sun-rayed boot tops and gilded toe caps
        for i in range(5):
            a = (i - 2) * 0.55
            horn(P, 'edge', [(np.sin(a) * 0.062, 0.2, np.cos(a) * 0.062), (np.sin(a) * 0.095, 0.3 - abs(i - 2) * 0.02, np.cos(a) * 0.095)], [0.022, 0.002])
        P.add('edge', ell((0, 0.045, 0.158), (0.05, 0.034, 0.04)), 0.003)
    elif t == 7:        # a stone block on the shin and a square stone toe
        P.add('patch', box((0, 0.24, 0.056), (0.042, 0.1, 0.022), (-0.05, 0, 0), 0.008), 0.001)
        P.add('plate', box((0, 0.04, 0.13), (0.07, 0.04, 0.058), round_=0.012), 0.001)
    else:               # greaves that rise into fins, clawed toes, light along the shin
        for s in (-1, 1):
            horn(P, 'plate', [(s * 0.05, 0.12, -0.02), (s * 0.1, 0.24, -0.07), (s * 0.12, 0.4, -0.1)], [0.03, 0.019, 0.002])
            horn(P, 'edge', [(s * 0.035, 0.035, 0.13), (s * 0.055, 0.03, 0.205)], [0.022, 0.002])
        horn(P, 'edge', [(0, 0.04, 0.14), (0, 0.035, 0.235)], [0.026, 0.002])
        horn(P, 'glow', [(0, 0.42, 0.074), (0, 0.3, 0.076), (0.008, 0.2, 0.068), (0, 0.13, 0.062)], [0.007, 0.007, 0.006, 0.003], 0.001)
    finish(P, 0.0012)
    return P, (-0.16, -0.01, -0.16), (0.16, 0.46, 0.27)


def parts():
    out = {}
    for t in (1, 2, 4, 5, 6, 7, 8):
        out[f't{t}_helm'], out[f't{t}_shoulder'], out[f't{t}_chest'] = helm(t), shoulder(t), chest(t)
        if t > 1:
            out[f't{t}_knee'] = knee(t)
        if t > 3:
            out[f't{t}_fore'], out[f't{t}_thigh'], out[f't{t}_shin'] = forearm(t), thigh(t), shin(t)
    return out
