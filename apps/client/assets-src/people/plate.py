"""The sculpted plate harness of the iron set, built into body-parts.js by build.py.

Each plate is a thick shell over the body with a rolled rim; lames overlap downwards; rivets, a raised keel,
dents and scratches are part of the shape and the paint. Colours come from the metal's own look in the game.
"""
import numpy as np

from build import FEMALE, MALE, HIP, KNEE_Y, Part, ball, band, cone, ell, noise, rings, shell, smooth, unit, v

RIM, RIMW = 0.0065, 0.013


def plate(P, base, off, thick, cut, rim=True, lip=None):
    """`lip` adds a further cut the rolled rim does not follow (an edge that should stay plain)."""
    P.add('plate', shell(base, off, thick, cut if lip is None else both(cut, lip)), 0.0015)
    if rim:
        rimmed = lambda p: np.maximum(cut(p), -(cut(p) + RIMW))
        P.add('edge', shell(base, off, thick + RIM, rimmed if lip is None else both(rimmed, lip)), 0.0015)



def both(*cuts):
    def d(p):
        out = cuts[0](p)
        for c in cuts[1:]:
            out = np.maximum(out, c(p))
        return out
    return d


def side(axis, sign, at):
    """Keeps sign * (p[axis] - at) < 0."""
    return lambda p: (p[:, axis] - at) * sign


def rivet(P, at, r=0.0085, zone='edge'):
    ball(P, zone, at, (r, r, r))


def beaten(P, depth=0.0035):
    """Hammer marks and a few real dents."""
    P.disp(lambda p: -np.maximum(noise(p, 30) - 0.66, 0) * depth * 3 + (noise(p, 75) - 0.5) * 0.0016)


def forged(p, n, shade, zones):
    """Painted steel: a hard light from above and to one side, cold shadow below, scratches, pitting."""
    key = n @ unit(v(-0.45, 0.6, 0.65))
    back = n @ unit(v(0.35, 0.55, -0.75))
    shade *= 0.72 + 0.42 * smooth(-0.6, 0.9, n[:, 1])
    shade += 0.45 * smooth(0.8, 0.99, key) + 0.35 * smooth(0.8, 0.99, back)
    shade += (noise(p, 14) - 0.5) * 0.34
    scratch = smooth(0.74, 0.84, noise(p + p[:, 1:2] * 0.6, 120, (1, 0.18, 1)))
    shade += scratch * 0.35
    shade *= 1 - 0.35 * smooth(0.72, 0.84, noise(p, 90))


def edges(p, n, shade, zones):
    from build import Z
    shade[zones == Z['edge']] *= 0.98
    shade[zones == Z['deep']] *= 0.6


def finish(P, depth=0.0035):
    beaten(P, depth)
    P.paint(forged)
    P.paint(edges)


# ---------------------------------------------------------------- pieces
def helm():
    """A closed helm: a comb over the crown, a heavy brow, a dark slit, a jutting bevor and breathing holes."""
    P = Part(0.0036, 2600, 400)
    skull = ell((0, 0.176, -0.01), (0.108, 0.122, 0.116))
    jaw = cone((0, 0.02, 0.012), 0.082, (0, 0.14, 0.0), 0.108)
    P.add('plate', skull, 0.02)
    P.add('plate', both(jaw, side(1, -1, 0.018)), 0.02)
    P.add('plate', cone((0, 0.125, 0.092), 0.03, (0, 0.06, 0.098), 0.038), 0.03)          # the snout of the visor
    P.add('edge', shell(skull, 0.0, 0.01, both(band(0.183, 0.206), side(2, -1, 0.0))), 0.004)   # brow plate
    P.add('edge', cone((0, 0.19, 0.11), 0.01, (0, 0.108, 0.133), 0.009), 0.004)           # nasal bar
    P.add('edge', shell(skull, 0.0, 0.016, lambda p: np.maximum(np.abs(p[:, 0]) - 0.011, 0.2 - p[:, 1])), 0.006)  # comb
    P.add('edge', shell(jaw, 0.0, 0.008, band(0.018, 0.038)), 0.003)
    for s in (-1, 1):
        P.cut(ell((s * 0.047, 0.165, 0.108), (0.038, 0.0095, 0.036), (0, s * 0.3, s * 0.12)), 0.002, 'deep')
        for x in (0.018, 0.033):
            xs = s * x + np.array([-0.0032, 0.0, 0.0032])
            P.decal('deep', np.stack([np.broadcast_to(xs, (5, 3)), np.broadcast_to(np.linspace(0.062, 0.096, 5)[:, None], (5, 3))], 2), np.full((5, 3), 0.3), 0.001)
        rivet(P, (s * 0.106, 0.165, 0.028), 0.017, 'edge')
        for y, z in ((0.24, 0.075), (0.205, -0.1), (0.07, 0.072)):
            rivet(P, (s * 0.07, y, z), 0.0085)
    finish(P, 0.0028)
    return P, (-0.14, -0.08, -0.15), (0.14, 0.34, 0.18)


def cuirass(female):
    """Breast and back plates with a keel down each, a gorget at the throat and lames over the waist."""
    P = Part(0.0048, 3200, 520)
    tbl = FEMALE if female else MALE
    body = rings([[y, x + 0.004, z + 0.006, c] for y, x, z, c in tbl])
    bust = [ell((s * 0.066, 1.29, 0.066), (0.066, 0.064, 0.062)) for s in (-1, 1)] if female else []

    def keel(p):
        b = body(p)
        for d in bust:
            b = np.minimum(b, d(p))
        ridge = np.exp(-(p[:, 0] / 0.022) ** 2) * 0.014 * smooth(1.06, 1.16, p[:, 1])
        swell = 0.012 * np.exp(-((p[:, 1] - 1.31) / 0.09) ** 2)
        for sx in (-1, 1):
            b = np.minimum(b, cone((sx * 0.045, 1.53, -0.03), 0.04, (sx * 0.17, 1.462, -0.014), 0.036)(p))
        return b - ridge - swell

    holes = [ell((s * (0.245 if not female else 0.205), 1.405, 0.0), (0.078, 0.102, 0.11)) for s in (-1, 1)]
    armholes = lambda p: -np.minimum(holes[0](p), holes[1](p))
    throat = lambda p: (0.066 if female else 0.075) - np.hypot(p[:, 0], p[:, 2])
    plate(P, keel, 0.008, 0.016, both(band(1.075, 1.515), armholes, throat))
    # gorget
    neck = cone((0, 1.44, -0.008), 0.11 if not female else 0.094, (0, 1.6, -0.008), 0.052 if not female else 0.045)
    plate(P, neck, 0.004, 0.012, band(1.455, 1.575))
    P.add('plate', shell(keel, -0.008, 0.02, band(1.02, 1.13)), 0.002)
    # waist: a broad belt plate and three lames, each lapping the one below
    waist = tbl[1]
    under = rings([[0.86, waist[1] + 0.05, waist[2] + 0.042, 0], [1.1, waist[1] + 0.006, waist[2] + 0.006, 0]])
    P.add('plate', shell(under, -0.006, 0.014, band(0.9, 1.09)), 0.002)
    seat = rings([[0.8, waist[1] + 0.05, waist[2] + 0.05, 0], [0.93, waist[1] + 0.056, waist[2] + 0.05, 0]])
    plate(P, seat, 0.012, 0.011, both(band(0.83, 0.915), side(2, 1, -0.02)))
    for i in range(3):
        y1 = 1.085 - i * 0.063
        base = rings([[0.86, waist[1] + 0.052, waist[2] + 0.044, 0], [1.1, waist[1] + 0.008, waist[2] + 0.008, 0]])
        notch = lambda p, y0=y1 - 0.074, i=i: np.maximum(y0 - p[:, 1], 0 * p[:, 1] - 1)
        plate(P, base, 0.006 + i * 0.008, 0.011, both(band(y1 - 0.074, y1), notch))
        for s in (-1, 1):
            rivet(P, (s * (waist[1] + 0.03 + i * 0.016), y1 - 0.03, 0.05 + i * 0.006), 0.009)
    front = lambda y, x: float(np.interp(y, [r[0] for r in tbl], [r[2] + r[3] for r in tbl]))
    for s in (-1, 1):
        for x, y in ((0.13, 1.44), (0.1, 1.11), (0.15, 1.36)):
            rivet(P, (s * x * (0.85 if female else 1), y, front(y, x) * 0.86 + 0.016), 0.01)
            rivet(P, (s * x * (0.85 if female else 1), y, -front(y, x) * 0.86 - 0.02), 0.01)
    finish(P)
    return P, (-0.32, 0.86, -0.22), (0.32, 1.62, 0.24)


def pauldron():
    """+x is away from the body: a high dome, three lames down the arm, a standing neck guard and a row of rivets."""
    P = Part(0.0045, 2400, 380)
    dome = ell((0.022, 1.418, 0.0), (0.116, 0.098, 0.122), (0, 0, -0.3))
    plate(P, dome, 0.0, 0.015, both(lambda p: 1.408 - p[:, 0] * 0.35 - p[:, 1], side(0, -1, -0.06)))
    for i in range(3):
        lame = ell((0.022 + i * 0.008, 1.392 - i * 0.036, 0), (0.104 - i * 0.012, 0.094, 0.112 - i * 0.014), (0, 0, -0.3))
        cut = both(lambda p, i=i: (1.372 - i * 0.043) - p[:, 0] * 0.3 - p[:, 1], lambda p, i=i: p[:, 1] - (1.425 - i * 0.043 - p[:, 0] * 0.35), side(0, -1, -0.035))
        plate(P, lame, -0.006, 0.012, cut)
        for z in (-1, 1):
            rivet(P, (0.075 + i * 0.004, 1.372 - i * 0.04, z * (0.086 - i * 0.01)), 0.0085)
    guard = ell((0.0, 1.45, 0.0), (0.048, 0.09, 0.105), (0, 0, -0.5))
    plate(P, guard, 0.0, 0.012, both(side(0, 1, -0.005), lambda p: 1.47 - p[:, 1]))
    P.add('edge', shell(dome, 0.008, 0.014, lambda p: np.maximum(np.abs(p[:, 2]) - 0.01, 1.43 - p[:, 1])), 0.003)
    for x, y in ((0.0, 1.522), (0.065, 1.498), (0.11, 1.452)):
        rivet(P, (x, y, 0.0), 0.012)
    # rerebrace under it
    plate(P, cone((0, 1.34, 0), 0.058, (0, 1.14, 0), 0.047), 0.0, 0.012, band(1.165, 1.3))
    finish(P)
    return P, (-0.14, 1.1, -0.17), (0.2, 1.6, 0.17)


def vambrace():
    P = Part(0.0045, 950, 160)
    arm = cone((0, 1.12, -0.002), 0.052, (0, 0.89, 0.004), 0.038)
    plate(P, arm, 0.002, 0.012, band(0.935, 1.085))
    cop = ell((0, 1.125, -0.01), (0.062, 0.062, 0.064))
    plate(P, cop, 0.0, 0.012, band(1.075, 1.175))
    P.add('edge', ell((0.062, 1.122, -0.01), (0.013, 0.05, 0.044)), 0.004)                      # the fan of the elbow
    rivet(P, (0.076, 1.122, -0.01), 0.012, 'plate')
    for y in (0.96, 1.055):
        rivet(P, (0.05, y, 0.018), 0.008)
    finish(P, 0.0025)
    return P, (-0.1, 0.9, -0.12), (0.12, 1.2, 0.1)


def gauntlet():
    """A closed steel fist under a flared cuff."""
    P = Part(0.003, 1100, 200)
    cuff = cone((0, 0.955, 0.004), 0.058, (0, 0.868, 0.006), 0.035)
    plate(P, cuff, -0.002, 0.009, band(0.872, 0.95))
    P.add('plate', ell((0.0, 0.845, 0.01), (0.033, 0.046, 0.045)), 0.008)
    for i, y in enumerate((0.842, 0.815, 0.792)):
        P.add('plate', ell((-0.004 - i * 0.006, y, 0.011), (0.031 - i * 0.004, 0.017, 0.045 - i * 0.003)), 0.002)
    P.add('plate', cone((-0.008, 0.868, 0.042), 0.017, (-0.024, 0.815, 0.05), 0.012), 0.004)
    for z in (-0.02, 0.0, 0.02, 0.038):
        rivet(P, (0.026, 0.822, z), 0.0085)
        P.cut(cone((0.036, 0.812, z + 0.01), 0.0028, (0.012, 0.76, z + 0.01), 0.0028), 0.001, 'deep')
    finish(P, 0.0018)
    return P, (-0.08, 0.75, -0.08), (0.08, 0.98, 0.09)


def cuisse():
    """Thigh plate, with a pointed tasset hanging over the front of the hip."""
    P = Part(0.0048, 1400, 240)
    thigh = cone((0, HIP + 0.01, 0), 0.075, (0, KNEE_Y, 0.002), 0.056)
    plate(P, thigh, 0.006, 0.013, band(0.525, 0.875))
    hang = cone((0, 0.99, 0.0), 0.096, (0, 0.6, 0.008), 0.078)
    shield = lambda p: np.maximum(p[:, 1] - 0.92, (0.71 + np.abs(p[:, 0] - 0.012) * 0.9) - p[:, 1])
    plate(P, hang, 0.004, 0.012, shield, lip=side(2, -1, 0.005))
    for s in (-1, 1):
        rivet(P, (s * 0.048 + 0.012, 0.885, 0.091), 0.01)
    rivet(P, (0.012, 0.755, 0.098), 0.012)
    finish(P)
    return P, (-0.14, 0.48, -0.14), (0.14, 1.02, 0.15)


def greave():
    """Knee cop with its wing, a keeled shin plate and a sabaton of overlapping lames."""
    P = Part(0.0048, 1500, 240)
    K = KNEE_Y
    cop = ell((0, K + 0.005, 0.012), (0.066, 0.072, 0.07))
    plate(P, cop, 0.002, 0.013, band(K - 0.055, K + 0.07), lip=side(2, -1, -0.012))
    P.add('edge', ell((0.07, K + 0.004, 0.006), (0.014, 0.052, 0.046)), 0.004)
    rivet(P, (0.084, K + 0.004, 0.006), 0.012, 'plate')
    rivet(P, (0.0, K + 0.008, 0.092), 0.014)
    leg = cone((0, K, -0.004), 0.058, (0, 0.06, 0), 0.042)

    def keel(p):
        return leg(p) - np.exp(-(p[:, 0] / 0.014) ** 2) * 0.01 * (p[:, 2] > 0)
    plate(P, keel, 0.004, 0.013, band(0.105, K - 0.06), lip=lambda p: 0.17 - p[:, 1])
    for y in (K - 0.09,):
        for s in (-1, 1):
            rivet(P, (s * 0.052, y, 0.036), 0.0085)
    finish(P)
    return P, (-0.11, 0.04, -0.12), (0.12, 0.6, 0.14)


def sabaton():
    """Lames over the foot to a blunt steel toe, with a cuff at the ankle."""
    P = Part(0.0045, 750, 140)
    plate(P, cone((0, 0.19, -0.002), 0.052, (0, 0.07, -0.002), 0.05), 0.002, 0.012, band(0.07, 0.165), rim=False)
    P.add('strap', cone((0, 0.146, -0.002), 0.067, (0, 0.122, -0.002), 0.067), 0.002)
    P.add('plate', ell((0, 0.055, 0.012), (0.064, 0.056, 0.082)), 0.012)
    for i in range(3):
        P.add('plate', ell((0, 0.047 - i * 0.006, 0.068 + i * 0.034), (0.062 - i * 0.004, 0.044 - i * 0.004, 0.034)), 0.002)
    P.add('edge', ell((0, 0.028, 0.162), (0.036, 0.022, 0.03)), 0.003)
    P.add('deep', rings([[0.0, 0.064, 0.128, 0.04], [0.02, 0.064, 0.128, 0.04]], 2.8), 0.002)
    P.cut(rings([[-0.05, 0.2, 0.3, 0.03], [0.0, 0.2, 0.3, 0.03]]), 0.002)
    finish(P, 0.0022)
    return P, (-0.11, -0.02, -0.12), (0.12, 0.25, 0.22)


def parts():
    return {'iron_helm': helm(), 'iron_cuirass_m': cuirass(False), 'iron_cuirass_f': cuirass(True), 'iron_pauldron': pauldron(),
            'iron_vambrace': vambrace(), 'iron_gauntlet': gauntlet(), 'iron_cuisse': cuisse(), 'iron_greave': greave(), 'iron_sabaton': sabaton()}
