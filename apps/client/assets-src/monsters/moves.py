"""How monsters move, shared by body shape. A pose for a bone a model lacks is simply dropped (kit.py).

The game plays `attack` / `attack2` (in turn) the moment the server says a blow landed, so both draw back
fast, strike by about a quarter of a second and follow through. `wind` is the warning before a boss's big
blow, `hurt` a short flinch when you hit it. None of this changes when or how hard anything hits."""
from kit import keys, wave

SIDES = ((-1, 'L'), (1, 'R'))


def beats(t):
    """anticipation, strike and follow-through weights for a blow, each 0..1."""
    back = keys(t, (0, 0), (0.15, 1), (0.28, 0), (1, 0))
    hit = keys(t, (0, 0), (0.15, 0), (0.3, 1.12), (0.4, 1), (0.6, 0.85), (1, 0))
    return back, hit


def add(pose, bone, x=0.0, y=0.0, z=0.0):
    a = pose.get(bone, (0, 0, 0))
    pose[bone] = (a[0] + x, a[1] + y, a[2] + z)


def flinch(t):
    return keys(t, (0, 0), (0.22, 1), (0.5, -0.25), (1, 0))


def falls(t):
    return (keys(t, (0, 0), (0.5, 1), (1, 1)), keys(t, (0, 0), (0.28, 0.08), (0.8, 1), (0.9, 0.93), (1, 1)))


# ------------------------------------------------------------------ two legs
def biped(m, style='claw', stoop=0.08, speed=1.0, stride=0.45, heavy=1.0):
    """style: claw (both hands), blade (right hand weapon), heavy (two hands overhead), caster."""

    def arms(p, l=0.0, r=0.0, lb=0.0, rb=0.0, out=0.0):
        add(p, 'armUL', l, 0, -out), add(p, 'armUR', r, 0, out), add(p, 'armLL', lb), add(p, 'armLR', rb)

    def idle(t):
        b = wave(t)
        p = {'@chest': (0, 0.009 * b, 0), 'chest': (0.03 * b, 0, 0), 'hips': (0, 0.04 * wave(t, 1, 0.3), 0),
             'head': (0.04 * wave(t, 1, 0.3), 0.18 * wave(t, 1, 0.6), 0), 'jaw': (0.08 + 0.08 * max(0, wave(t, 2)), 0, 0)}
        arms(p, 0.03 * b, 0.03 * wave(t, 1, 0.2), -0.1 - 0.03 * b, -0.1, 0.02 + 0.02 * b)
        add(p, 'tail1', 0, 0.2 * b), add(p, 'tail2', 0, 0.25 * wave(t, 1, -0.2))
        add(p, 'wingL', 0, 0.12 * b, 0.05 * b), add(p, 'wingR', 0, -0.12 * b, -0.05 * b)
        return p

    def walk(t):
        p = {'@hips': (0.028 * wave(t), 0.035 * abs(wave(t, 1, 0.25)) - 0.02, 0), 'hips': (0, 0.1 * wave(t), 0.05 * wave(t)),
             'chest': (stoop + 0.04 * wave(t, 2), -0.16 * wave(t), -0.03 * wave(t)), 'head': (-stoop * 0.7 + 0.04 * wave(t, 2, 0.3), 0.06 * wave(t), 0),
             'jaw': (0.12, 0, 0), 'tail1': (0, 0.3 * wave(t), 0), 'tail2': (0, 0.35 * wave(t, 1, -0.2), 0)}
        for s, side in SIDES:
            lag = 0.0 if side == 'L' else 0.5
            swing, lift = wave(t, 1, lag), max(0.0, wave(t, 1, lag + 0.25))
            p[f'thigh{side}'] = (-stride * swing - 0.12 * lift, 0, 0)
            p[f'shin{side}'] = (0.85 * lift, 0, 0)
            p[f'foot{side}'] = (-0.3 * lift + 0.18 * swing, 0, 0)
        # arms counter the legs; a weapon arm is held ready and swings less
        r = 0.18 if style in ('blade', 'caster', 'heavy') else 0.42
        arms(p, 0.42 * wave(t), -r * wave(t), -0.25 - 0.15 * max(0, -wave(t)), -0.25 - 0.1 * max(0, wave(t)), 0.05)
        return p

    def strike_over(t):   # the main blow: draw back over the shoulder, chop down through the target
        back, hit = beats(t)
        wings = (0.55 * back - 0.3 * hit)
        p = {'wingL': (0, wings, wings * 0.6), 'wingR': (0, -wings, -wings * 0.6), '@root': (0, 0, -0.08 * back + 0.14 * hit), '@hips': (0, -0.07 * hit, 0),
             'hips': (0, 0.25 * back - 0.25 * hit, 0), 'chest': (-0.3 * back + 0.45 * hit, 0.45 * back - 0.5 * hit, 0),
             'head': (-0.1 * back - 0.25 * hit, -0.3 * back + 0.25 * hit, 0), 'jaw': (0.6 * max(back, hit), 0, 0),
             'thighL': (-0.55 * hit, 0, 0), 'shinL': (0.55 * hit, 0, 0), 'thighR': (0.3 * hit, 0, 0), 'tail1': (-0.4 * hit, 0, 0)}
        if style == 'heavy':
            arms(p, -2.7 * back - 0.75 * hit, -2.7 * back - 0.75 * hit, -0.7 * back, -0.7 * back, 0.12 * back)
        elif style == 'caster':
            arms(p, -1.2 * back - 1.5 * hit, -2.4 * back - 1.35 * hit, -0.6 * back, -0.3 * back - 0.1 * hit, 0.35 * back)
        else:
            arms(p, 0.5 * back - 0.5 * hit, -2.8 * back - 0.8 * hit, -0.6 * hit, -1.0 * back - 0.1 * hit, 0.25 * back)
        return p

    def strike_side(t):   # the second: wind the body round and sweep across
        back, hit = beats(t)
        p = {'wingL': (0, -0.5 * hit + 0.3 * back, 0), 'wingR': (0, 0.5 * hit - 0.3 * back, 0), '@root': (0, 0, -0.05 * back + 0.12 * hit), '@hips': (0, -0.05 * hit, 0),
             'hips': (0, -0.45 * back + 0.4 * hit, 0), 'chest': (0.05 * back + 0.2 * hit, -0.75 * back + 0.8 * hit, 0),
             'head': (-0.1 * hit, 0.55 * back - 0.5 * hit, 0), 'jaw': (0.55 * max(back, hit), 0, 0),
             'thighR': (-0.5 * hit, 0, 0), 'shinR': (0.45 * hit, 0, 0), 'thighL': (0.25 * hit, 0, 0), 'tail1': (0, -0.8 * back + 0.9 * hit, 0)}
        if style == 'heavy':
            arms(p, -1.3 * back - 1.45 * hit, -1.3 * back - 1.45 * hit, -0.5 * back, -0.5 * back, 0.1)
        elif style == 'claw':
            arms(p, -1.5 * back - 1.6 * hit, -0.6 * back - 0.3 * hit, -0.9 * back, -0.3, 0.55 * back - 0.25 * hit)
        else:
            add(p, 'armUR', -1.35 * back - 1.5 * hit, 0, 0.9 * back - 0.5 * hit), add(p, 'armLR', -0.8 * back)
            add(p, 'armUL', 0.3 * hit, 0, -0.35 * back), add(p, 'armLL', -0.5 * hit)
        return p

    def wind(t):
        shake = wave(t, 4)
        p = {'@hips': (0, -0.1, 0), 'chest': (-0.3, 0.012 * shake, 0.014 * shake), 'head': (0.12, 0, 0.08 * wave(t, 2)), 'jaw': (0.65, 0, 0),
             'thighL': (-0.4, 0, -0.08), 'shinL': (0.55, 0, 0), 'thighR': (-0.1, 0, 0.08), 'shinR': (0.4, 0, 0)}
        arms(p, -2.3 if style in ('heavy', 'caster') else -1.2, -2.6, -0.6 + 0.05 * shake, -0.7 + 0.05 * shake, 0.45)
        return p

    def hurt(t):
        f = flinch(t)
        p = {'@root': (0, 0, -0.12 * f), 'chest': (-0.3 * f, 0.18 * f, 0), 'head': (-0.35 * f, -0.2 * f, 0), 'jaw': (0.45 * max(0, f), 0, 0),
             'thighR': (0.25 * f, 0, 0), 'shinL': (0.2 * max(0, f), 0, 0)}
        arms(p, 0.35 * f, 0.25 * f, -0.4 * f, -0.3 * f, 0.3 * f)
        return p

    def die(t):
        knees, fall = falls(t)
        stand = 1 - 0.75 * fall
        p = {'root': (-1.42 * fall, 0, 0.1 * fall), '@hips': (0, -0.2 * knees * stand, 0), 'chest': (0.3 * knees * stand - 0.15 * fall, 0.2 * fall, 0),
             'head': (0.45 * knees - 0.7 * fall, 0.6 * fall, 0.2 * fall), 'jaw': (0.55 * knees, 0, 0), 'tail1': (0.4 * fall, 0.3 * fall, 0)}
        for s, side in SIDES:
            p[f'thigh{side}'] = (-0.8 * knees * stand, 0, s * 0.14 * fall)
            p[f'shin{side}'] = (1.35 * knees * stand, 0, 0)
        arms(p, -0.5 * fall, -0.9 * fall, -0.35 * knees, -0.2 * knees, 1.1 * fall)
        return p

    m.clip('idle', 3.0, idle)
    m.clip('walk', 1.0 / speed, walk, frames=20)
    m.clip('attack', 0.8 * heavy, strike_over, frames=20)
    m.clip('attack2', 0.8 * heavy, strike_side, frames=20)
    m.clip('wind', 0.6, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 0.9, die)


# ------------------------------------------------------------------ four legs
def quad(m, style='bite', speed=1.0, stride=0.46, sprawl=0.0):
    """style: bite (lunge and snap / forepaw swipe) or horns (charge with head down / toss upward)."""

    def legs(p, fu=0.0, fl=0.0, hu=0.0, hl=0.0):
        for _s, side in SIDES:
            add(p, f'armU{side}', fu), add(p, f'armL{side}', fl), add(p, f'thigh{side}', hu), add(p, f'shin{side}', hl)

    def idle(t):
        b = wave(t)
        return {'@chest': (0, 0.008 * b, 0), 'chest': (0.012 * b, 0, 0), 'neck': (0.06 * wave(t, 1, 0.2), 0.08 * wave(t, 1, 0.5), 0),
                'head': (0.05 * wave(t, 1, 0.35), 0.12 * wave(t, 1, 0.6), 0), 'jaw': (0.05 + 0.08 * max(0, wave(t, 2)), 0, 0),
                'tail1': (0, 0.16 * b, 0), 'tail2': (0, 0.24 * wave(t, 1, -0.18), 0), 'tail3': (0, 0.3 * wave(t, 1, -0.34), 0),
                'wingL': (0, 0, 0.07 * b), 'wingR': (0, 0, -0.07 * b), 'tipL': (0, 0, -0.08 * wave(t, 1, -0.2)), 'tipR': (0, 0, 0.08 * wave(t, 1, -0.2))}

    def walk(t):
        p = {'@chest': (0, 0.022 * wave(t, 2), 0), '@hips': (0, 0.022 * wave(t, 2, 0.25), 0),
             'chest': (0.03 * wave(t, 2), 0.05 * sprawl * wave(t), 0.035 * wave(t)), 'hips': (-0.03 * wave(t, 2), -0.12 * sprawl * wave(t), -0.035 * wave(t)),
             'neck': (0.08 + 0.05 * wave(t, 2, 0.1), 0, 0), 'head': (-0.05 * wave(t, 2, 0.2), 0, 0), 'jaw': (0.1, 0, 0),
             'tail1': (0.15, 0.2 * wave(t), 0), 'tail2': (0, 0.3 * wave(t, 1, -0.2), 0), 'tail3': (0, 0.36 * wave(t, 1, -0.4), 0),
             'wingL': (0, 0, 0.1 * wave(t, 2)), 'wingR': (0, 0, -0.1 * wave(t, 2))}
        for side, lag in (('L', 0.0), ('R', 0.5)):   # each front leg goes with the hind leg across from it
            for up, low, foot, off, k in (('armU', 'armL', 'paw', 0.0, 1.6), ('thigh', 'shin', 'foot', 0.5, 1.0)):
                swing, lift = wave(t, 1, lag + off), max(0.0, wave(t, 1, lag + off + 0.25))
                p[f'{up}{side}'] = (-stride * swing * (1 - sprawl), stride * swing * sprawl * (1 if side == 'R' else -1), 0)
                p[f'{low}{side}'] = (0.5 * lift * k, 0, 0)
                p[f'{foot}{side}'] = ((0.35 if up == 'armU' else -0.45) * lift + 0.18 * swing, 0, 0)
        return p

    def main(t):
        back, hit = beats(t)
        if style == 'horns':   # drop the head and drive through
            p = {'@root': (0, 0, -0.16 * back + 0.28 * hit), 'chest': (0.12 * hit, 0, 0), 'neck': (0.35 * back + 0.55 * hit, 0, 0),
                 'head': (0.25 * back + 0.35 * hit, 0.15 * hit, 0), 'tail1': (-0.5 * hit, 0, 0)}
            legs(p, 0.25 * back - 0.4 * hit, 0.3 * back, 0.1 * back + 0.45 * hit, 0.35 * back)
        else:                  # coil, spring and snap
            p = {'@root': (0, 0.14 * hit, -0.14 * back + 0.22 * hit), '@hips': (0, -0.08 * back, 0), 'chest': (0.1 * back - 0.2 * hit, 0, 0),
                 'neck': (-0.3 * back + 0.22 * hit, 0, 0), 'head': (-0.25 * back + 0.1 * hit, 0.2 * wave(t, 2) * hit, 0),
                 'jaw': (keys(t, (0, 0.1), (0.2, 1.0), (0.32, 0.02), (0.5, 0.3), (1, 0.1)), 0, 0), 'tail1': (-0.3 * back - 0.45 * hit, 0, 0)}
            legs(p, -0.95 * hit + 0.2 * back, 0.3 * back, 0.55 * hit - 0.2 * back, 0.4 * back)
        add(p, 'wingL', 0, 0, 0.7 * back - 0.45 * hit), add(p, 'wingR', 0, 0, -0.7 * back + 0.45 * hit)
        return p

    def second(t):
        back, hit = beats(t)
        if style == 'horns':   # hook upward and throw
            p = {'@root': (0, 0.05 * hit, 0.16 * hit), 'neck': (0.55 * back - 0.65 * hit, 0, 0), 'head': (0.4 * back - 0.55 * hit, -0.4 * hit, 0.25 * hit),
                 'chest': (0.1 * back - 0.25 * hit, 0, 0), 'jaw': (0.45 * hit, 0, 0)}
            legs(p, -0.55 * hit, 0.7 * hit, 0.2 * hit, 0.1 * back)
        else:                  # rear up and rake with a forepaw
            p = {'@root': (0, 0.1 * back + 0.04 * hit, 0.12 * hit), 'chest': (-0.34 * back - 0.05 * hit, -0.3 * back + 0.4 * hit, 0),
                 'neck': (0.1 * back + 0.12 * hit, 0.3 * back - 0.3 * hit, 0), 'head': (0.2 * back, 0, -0.2 * hit), 'jaw': (0.7 * max(back, hit), 0, 0),
                 'armUR': (-1.7 * back - 0.55 * hit, 0, 0.55 * back - 0.45 * hit), 'armLR': (0.9 * back - 0.25 * hit, 0, 0), 'pawR': (0.6 * back - 0.3 * hit, 0, 0),
                 'armUL': (-0.3 * back, 0, 0), 'armLL': (0.6 * back, 0, 0), 'thighL': (0.28 * back, 0, 0), 'thighR': (0.28 * back, 0, 0), 'tail1': (-0.4 * back, 0.3 * hit, 0)}
        add(p, 'wingL', 0, 0, 0.55 * back - 0.6 * hit), add(p, 'wingR', 0, 0, -0.55 * back + 0.6 * hit)
        return p

    def wind(t):
        p = {'@root': (0, -0.08, -0.08), 'chest': (0.08, 0, 0.012 * wave(t, 4)), 'neck': (0.22, 0, 0), 'head': (-0.2 + 0.04 * wave(t, 3), 0, 0),
             'jaw': (0.65, 0, 0), 'tail1': (-0.5, 0.2 * wave(t, 3), 0), 'wingL': (0, 0, 0.6), 'wingR': (0, 0, -0.6)}
        legs(p, -0.28, 0.45, -0.2, 0.35)
        return p

    def hurt(t):
        f = flinch(t)
        p = {'@root': (0, -0.03 * f, -0.14 * f), 'chest': (-0.14 * f, 0, 0.1 * f), 'neck': (-0.22 * f, 0.3 * f, 0), 'head': (-0.25 * f, 0.2 * f, 0.2 * f),
             'jaw': (0.55 * max(0, f), 0, 0), 'tail1': (0.4 * f, 0, 0)}
        legs(p, 0.18 * f, 0.15 * f, -0.2 * f, 0.3 * f)
        return p

    def die(t):
        roll = keys(t, (0, 0), (0.55, 1), (0.75, 0.93), (1, 1))
        sag = keys(t, (0, 0), (0.45, 1), (1, 1))
        p = {'@root': (0, 0, 0), 'root': (0, 0, 1.4 * roll), '@hips': (0, -0.12 * sag, 0), '@chest': (0, -0.12 * sag, 0), 'neck': (0.3 * sag, 0.2 * sag, 0),
             'head': (-0.45 * keys(t, (0, 0), (0.2, 1), (0.6, -0.4), (1, -0.4)), 0, 0), 'jaw': (0.45 * sag, 0, 0), 'tail1': (-0.3 * sag, 0, 0),
             'wingL': (0, 0, -0.5 * sag), 'wingR': (0, 0, 0.9 * sag)}
        legs(p, -0.5 * sag, 0.7 * sag, 0.45 * sag, 0.3 * sag)
        return p

    m.clip('idle', 3.0, idle)
    m.clip('walk', 0.8 / speed, walk)
    m.clip('attack', 0.72, main, frames=20)
    m.clip('attack2', 0.8, second, frames=20)
    m.clip('wind', 0.55, wind, frames=10)
    m.clip('hurt', 0.34, hurt, frames=10)
    m.clip('die', 0.85, die)
