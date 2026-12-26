"""The framings. Each builds what it needs and says for every moment where the camera is, how the gun stands, how the air is."""
import math

import bpy
import numpy as np

import place
from beast import Beast
from gun import Railgun
from kit import TILE, WALL_TOP, vnoise

AMBER = (1.0, 0.50, 0.17)
smooth = lambda t: (lambda k: k * k * k * (k * (k * 6 - 15) + 10))(min(1.0, max(0.0, t)))


def lamp(at, color, power, size=0.15):
    l = bpy.data.lights.new('lamp', 'POINT')
    l.color, l.energy, l.shadow_soft_size = color, power, size
    o = bpy.data.objects.new('lamp', l)
    o.location = at
    bpy.context.collection.objects.link(o)
    return o


class Shot:
    """What the framings share: night, the wall with the gun on it, two searchlights, lamps behind the wall."""
    sky = ((0.0011, 0.0016, 0.0027), (0.0003, 0.0005, 0.0010))
    fog = (0.0016, 0.0021, 0.0032)  # light of the night sky in the dust
    haze, exposure, bodies = 0.17, 1.85, 1.0
    eye0 = (-3.4, -10.6)

    lights = (((-4.3, 0.75), (2.6, -7.2, 0.0), 6.5, 2000), ((7.2, 0.75), (1.2, -8.4, 0.0), 6.0, 900))

    def __init__(self, stage):
        a = stage.a
        self.gun = Railgun(a.models, (0, TILE, WALL_TOP - 0.01), -math.pi / 2)
        place.wall()
        place.ground(self.eye0)
        place.stones(self.eye0)
        self.beams = [place.Searchlight((*at, WALL_TOP + 0.95), to, power=power, angle=angle) for at, to, angle, power in self.lights]
        self.works = [place.cage_lamp((-1.75, -0.2, WALL_TOP - 0.42)), place.cage_lamp((6.0, -0.2, WALL_TOP - 0.42))]
        self.fires = [lamp((-2.6, 6.4, WALL_TOP + 1.1), AMBER, 420), lamp((5.5, 8.0, WALL_TOP + 0.9), AMBER, 300)]
        moon = bpy.data.lights.new('moon', 'SUN')
        moon.color, moon.energy, moon.angle = (0.62, 0.76, 1.0), 0.30, 0.02
        o = bpy.data.objects.new('moon', moon)
        o.rotation_euler = (math.radians(-52), math.radians(24), 0)
        bpy.context.collection.objects.link(o)
        self.pack = self.breed(a.models)
        self.horde(self.pack)
        self.more()
        self.time = 0

    def crowd(self, H, places, seed=1):
        rng = np.random.default_rng(seed)
        names = [f'monster{i}' for i in range(6)] + ['shelled0', 'shelled2']
        for x, y in places:
            H.put(names[rng.integers(len(names))], ['push1', 'push2', 'wait1', 'wait2', 'walk1', 'walk2'][rng.integers(6 if y < -5 else 4)], (x + rng.uniform(-.3, .3), y + rng.uniform(-.3, .3)),
                  math.pi / 2 + rng.uniform(-0.6, 0.6), rng.uniform(0.85, 1.2), start=int(rng.integers(0, 24)))

    breed = place.Horde  # the game's own bodies

    def more(self):
        pass

    charge = turn = 0.0
    blue = 5.0  # how strongly the light of the rails stands in the dust

    def at(self, t):
        """Set self.turn, self.charge and the aim of the lamps for a moment."""

    def move(self, t):
        """All that is keyed, so that it blurs."""
        self.at(t)
        self.gun.pose(self.turn, self.charge, time=t)
        for one in self.pack.all:
            self.pack.move(one, round(t * 24))

    def moving(self):
        return [self.gun.table, *(b.root for b in self.beams), *self.pack.moving()]

    def air(self, t):  # thick, low, height, rough, time, wind
        return 0.018, 4.5, 0.8, 3.4, t + 40, 0.9, 0.25

    def glows(self, t):
        """Lamps behind the wall that shine up into the dust, and the light between the rails."""
        g = [[-2.6, 7.5, WALL_TOP + 0.7, *(np.array(AMBER) * 70), 1.4, 0.95, 6.5], [5.5, 9.0, WALL_TOP + 0.5, *(np.array(AMBER) * 40), 1.2, 0.95, 5.0]]
        for at, light in self.works:
            g.append([*at, *(light * 0.012), 0.10, 0.8, 1.6])
        at = np.array([o.matrix_world.translation for o, _ in self.gun.glow])
        k = np.array([self.gun.burning(u, self.charge) for _, u in self.gun.glow]) * self.blue
        for p, v in zip(at, k):
            g.append([*p, 0.05 * v, 0.30 * v, 1.0 * v, 0.24, 0.9, 0.85])
        # and closer in, one torn band of light from end to end, so that the ribs do not cut it into windows
        n, x = 30, np.arange(len(at))
        for i, u in enumerate(np.linspace(0, len(at) - 1, n)):
            torn = 0.45 + 1.1 * float(vnoise(np.array([i * 0.33, t * 6.0, 2.5]), 9))
            v = np.interp(u, x, k) * 1.1 * torn
            g.append([*(np.interp(u, x, at[:, c]) - (0.05 if c == 2 else 0) for c in range(3)), 0.05 * v, 0.30 * v, 1.0 * v, 0.12, 0.95, 0.45])
        return g


class Low(Shot):
    """Between the monsters, from the height of their backs, up at the gun."""
    breed = Beast
    turn, charge = 0.36, 0.5

    def horde(self, H):
        up = math.pi / 2
        # kind, act, place, way, size: few and apart, so that each has an outline of its own
        H.put(0, 'wait', (-3.98, -6.55), up - 0.30, 0.98, front=True, seed=3)
        H.put(1, 'stalk', (0.235, -7.7), up + 0.24, 1.055, front=True, seed=8)
        H.put(3, 'wait', (-1.70, -5.2), up + 0.05, 1.0, look=(0.75, 2.45), seed=5)
        H.put(2, 'stalk', (-2.75, -2.5), up - 0.35, 1.05, seed=12)
        H.put(4, 'rear', (2.55, -2.3), up + 0.15, 1.1, seed=21)
        H.put(0, 'wait', (3.9, -4.4), up + 0.45, 1.0, look=(-1, 2.2), seed=31)
        H.put(1, 'stalk', (-5.0, -1.9), up - 0.2, 0.95, seed=17)
        H.put(3, 'rear', (-1.0, -1.55), up, 0.95, seed=44)
        H.put(4, 'stalk', (6.0, -5.6), up + 0.3, 1.1, look=(1.5, -2.3), seed=51)

    def at(self, t):
        # It is already on its way, comes to rest like the many tons it is, and only then draws its charge.
        T, a, b = 1.75, 0.72, 0.21
        k = min(1.0, t / T)
        slow = 1 - (1 - k) ** 2.2
        self.turn = a + (b - a) * slow - (0.010 * math.exp(-(t - T) * 5) * math.sin((t - T) * 17) if t > T else 0)
        self.charge = 0.97 * max(0.0, (t - 1.05) / 1.95) ** 1.15
        self.beams[0].aim((2.6 - 0.35 * t, -7.2 + 0.1 * t, 0))
        self.beams[1].aim((1.2 + 0.25 * t, -8.4 + 0.15 * t, 0))

    def camera(self, t):
        return (-3.4 + 0.12 * t, -10.6 + 0.16 * t, 0.80 + 0.025 * t), (0.45 - 0.05 * t, 0, 3.42 + 0.05 * t), 26, 2.0, 11.5


class Crown(Shot):
    """Along the crown of the wall, past the gun, into the dark."""
    eye0 = (1.5, -5.0)
    lights = (((13.5, 0.75), (9.0, -13.0, 0.0), 6.0, 2300), ((7.2, 0.75), (3.5, -12.0, 0.0), 6.0, 1900))
    turn, charge = 0.10, 0.45

    def horde(self, H):
        rng = np.random.default_rng(8)
        self.crowd(H, [(rng.uniform(-2, 16), rng.uniform(-9, -1.4)) for i in range(26)])
        for i in range(16):
            H.put(f'monster{i % 6}', f'wait{1 + i % 2}', (rng.uniform(6, 34), rng.uniform(-30, -9)), rng.uniform(2.2, 4.0), 1.1, gaze=rng.uniform(6, 14))

    def more(self):
        lamp((-3.4, 5.2, WALL_TOP + 0.5), AMBER, 330, 0.10)

    def camera(self, t):
        return (-7.6 + 0.1 * t, 0.35, WALL_TOP + 1.72), (3.0, -0.75, WALL_TOP + 1.25), 29, 2.8, 7.5


class Barrels(Shot):
    """Close on the mouths of the two rails, along them back to the house; the lamps of the base out of focus behind."""
    eye0 = (1.4, -8.5)
    turn, charge = 0.0, 0.56
    lights = (((-4.3, 0.75), (-5.5, -11.0, 0.0), 6.5, 2000), ((7.2, 0.75), (3.0, -14.0, 0.0), 6.0, 1500))

    blue = 2.2

    def horde(self, H):
        pass

    def more(self):
        # What the lit sand before the wall throws back up: broad, weak and warm.
        l = bpy.data.lights.new('sand-light', 'AREA')
        l.color, l.energy, l.size = (1.0, 0.70, 0.44), 85, 3.5
        o = bpy.data.objects.new('sand-light', l)
        o.location, o.rotation_euler = (3.6, -10.5, 0.4), (math.radians(125), 0, math.radians(35))
        bpy.context.collection.objects.link(o)
        o.visible_camera = False

    def camera(self, t):
        return (1.30, -7.35, WALL_TOP + 1.66), (-0.02, -3.6, WALL_TOP + 2.0), 36, 2.0, 2.5


SHOTS = {'low': Low, 'crown': Crown, 'barrels': Barrels}
