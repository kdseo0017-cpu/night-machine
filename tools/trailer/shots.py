"""The framings. Each builds what it needs and says for every moment where the camera is, how the gun stands, how the air is."""
import math

import bpy
import numpy as np
from mathutils import Vector

import place
from beast import Beast
from gun import Railgun
from kit import TILE, WALL_TOP, Shader, Solids, fbm, mesh, vnoise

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
        self.gun = Railgun(a.models, (0, TILE, WALL_TOP + place.BLOCK[1] - 0.01), -math.pi / 2)
        place.wall()
        place.ground(self.eye0)
        place.stones(self.eye0)
        self.beams = [place.Searchlight((*at, WALL_TOP + 0.95), to, power=power, angle=angle) for at, to, angle, power in self.lights]
        self.works = [place.cage_lamp((-2.5, -0.2, WALL_TOP - 0.42)), place.cage_lamp((6.0, -0.2, WALL_TOP - 0.42))]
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

    def blown(self, t):  # dust of a shot: seconds since, where its line begins, its direction, how thick
        return -1.0, 0, 0, 0, 1, 0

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


def bolt(rng, a, b, r):
    """A small arc: a torn thread between two points."""
    n = 9
    t = np.linspace(0, 1, n)[:, None]
    p = a + (b - a) * t + rng.normal(0, 0.045, (n, 3)) * np.sin(np.pi * t) + np.array([0, 0, 0.10]) * np.sin(np.pi * t) * rng.uniform(0.2, 1)
    s = Solids()
    s.tube(p, r * (0.6 + 0.8 * rng.random(n)), 5)
    return s


class Fire(Low):
    """The same framing to its end: the charge climbs coil by coil, everything holds its breath, the shot, and the dark after it."""
    SHOT, REST = 77 / 24, 0.21  # seconds; where the gun has come to rest
    LINE = (1.0, 0.55, 0.24)  # how bright the line is in its three frames

    def horde(self, H):
        super().horde(H)
        up = math.pi / 2
        for kind, act, at, face, size, seed in ((2, 'stalk', (7.6, -3.0), 0.5, 1.0, 61), (0, 'stalk', (5.2, -2.0), 0.3, 1.0, 64), (3, 'wait', (9.3, -4.9), 0.6, 1.1, 67), (1, 'wait', (-6.4, -3.6), -0.3, 1.0, 71), (4, 'stalk', (8.4, -6.6), 0.75, 1.0, 74), (2, 'wait', (10.6, -2.4), 0.5, 1.0, 78)):
            H.put(kind, act, at, up + face, size, seed=seed)
        way = -math.pi / 2 + self.REST
        self.way = np.array([math.cos(way), math.sin(way), 0])
        self.mouth = np.array([0, TILE, WALL_TOP + place.BLOCK[1] - 0.01 + 1.12 * TILE]) + self.way * 3.62 * TILE
        H.light, H.blow = ((0.9, -2.5), 1.35), (self.mouth[:2], self.way[:2], self.SHOT)

    def more(self):
        rng = np.random.default_rng(12)
        self.starts = np.array([1.05 + 1.62 * (max(0.0, i + 0.9 * (rng.random() - 0.5)) / 20) ** 0.85 for i in range(20)])
        # A breath of cold light from behind, on the gun alone, so that its outline is read in the first second.
        only = bpy.data.collections.new('gun-alone')
        for o in [*self.gun.root.children_recursive]:
            if o.type == 'MESH':
                only.objects.link(o)
        self.rims = []
        for at, power, size in (((-6.5, 9.5, 9.5), 620, 2.5), ((8.5, 7.0, 10.5), 420, 2.5)):
            l = bpy.data.lights.new('rim', 'AREA')
            l.color, l.energy, l.size = (0.62, 0.78, 1.0), power, size
            o = bpy.data.objects.new('rim', l)
            bpy.context.collection.objects.link(o)
            o.location, o.rotation_mode, o.visible_camera = at, 'QUATERNION', False
            o.rotation_quaternion = (Vector((0, -1, 5)) - Vector(at)).to_track_quat('-Z', 'Y')
            o.light_linking.receiver_collection = only
            self.rims.append((l, power))
        # The searchlights would turn the hind legs right before the lens to chalk: they pass the nearest ones by.
        near = bpy.data.collections.new('nearest')
        for o in [o for o in bpy.data.objects if o.get('front')]:
            near.objects.link(o)
        for b in self.beams:
            b.lamp.light_linking.receiver_collection = near
        for q in near.collection_objects:
            q.light_linking.link_state = 'EXCLUDE'
        # The line itself, uneven like everything that burns.
        s = Solids()
        x = np.concatenate([np.linspace(0, 12, 60), np.linspace(12.5, 160, 40)])
        r = 0.035 * (0.7 + 0.7 * fbm(np.stack([x * 1.3, x * 0, x * 0], -1), 4, 77)) * np.clip(x / 0.6 + 0.5, 0, 1)
        s.tube(self.mouth + self.way * (x[:, None] - 0.9), r, 10)
        m = Shader('line')
        self.burn = m.node('Value')
        m.shine((0.30, 0.60, 1.0), m.mul(self.burn.outputs[0], 900))
        m.mat.cycles.emission_sampling = 'NONE'
        self.line = s.done('line', m.mat)
        self.line.visible_shadow = self.line.visible_diffuse = False
        self.flash = []
        for along, power, size in ((6.2, 11500, 0.04), (1.0, 1300, 0.10), (15.0, 8000, 0.3)):
            o = lamp(self.mouth + self.way * along + np.array([0, 0, 0.0]), (0.24, 0.50, 1.0), 0, size)
            o.visible_camera = False
            self.flash.append((o, power))
        # Small arcs across the gap, each for a frame or two, more of them the higher the charge.
        a = Shader('arc')
        a.shine((0.35, 0.62, 1.0), 26)
        a.mat.cycles.emission_sampling = 'NONE'
        self.arcs = []
        for k in range(15):
            f = int(self.SHOT * 24 - 8 - 26 * rng.random() ** 1.6) if k < 12 else int(self.SHOT * 24 + 5 + 4 * (k - 12))
            u = rng.uniform(0.1, 0.95) * min(1.0, 0.35 + (f - 42) / 40 if k < 12 else 1)
            x, z, y = (0.75 + 2.55 * u) * TILE, 1.12 * TILE + rng.uniform(-0.16, 0.34), 0.22 * TILE
            o = bolt(rng, np.array([x, -y, z]), np.array([x + rng.normal(0, 0.16), y, z + rng.normal(0, 0.08)]), 0.0042).done('arc', a.mat, self.gun.gun)
            o.visible_shadow = False
            self.arcs.append((o, f, f + int(rng.integers(0, 2))))
        # Clods and grit that the shot tears off the ground.
        look, self.grit = place.stone_look('clods', (0.055, 0.042, 0.032), (0.19, 0.145, 0.105)), []
        kinds = [mesh(f'clod{i}', *place.boulder(200 + i, 2), look) for i in range(6)]
        for o in kinds:
            o.hide_render = True
        side = np.array([self.way[1], -self.way[0], 0])
        for i in range(420):
            o = bpy.data.objects.new('clod', kinds[i % 6].data)
            bpy.context.collection.objects.link(o)
            off, along = rng.normal(0, 0.8), rng.uniform(-1.5, 7.5)
            at = self.mouth + self.way * along + side * off
            at[2] = float(place.relief(np.array(at[0]), np.array(at[1]))) - 0.05
            v = side * (np.sign(off) * rng.gamma(2, 1.0) + rng.normal(0, 0.6)) + self.way * rng.normal(0.8, 0.9) + np.array([0, 0, rng.gamma(3.0, 1.25)])
            o.scale, o.rotation_mode = (min(0.075, 0.011 * (1 - rng.random()) ** -0.62),) * 3, 'XYZ'
            self.grit.append((o, at, v, rng.normal(0, 6, 3), rng.uniform(0, 0.05)))

    def levels(self, t):
        """How brightly each coil burns: they catch one after the other, flare, gutter, and rise together at the end."""
        T, i, sm = self.SHOT, np.arange(20), lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
        a = t - self.starts
        k = np.where(a < 0, 0, 0.50 + 1.7 * np.exp(-np.maximum(a, 0) / 0.075) + 2.3 * sm((t - 2.1) / 0.85) * (0.6 + 0.4 * i / 19))
        gutter = vnoise(np.stack([i * 0.55, np.full(20, t * 11.0), np.zeros(20)], -1), 31)
        k = k * (0.45 + 1.1 * gutter) * (1 + 0.16 * sm((t - 1.9) / 0.9) * np.sin(t * 95 + i * 1.7))
        calm = float(sm((t - (T - 0.26)) / 0.14))  # it draws in: even, low, without a tremor
        k = k * (1 - calm) + calm * (0.62 + 0.5 * i / 19)
        return k * (1 - 0.0) if t < T - 0.02 else np.full(20, 16.0) * self.strike(t)

    def strike(self, t):
        """The light of the shot: three frames, and a last glimmer."""
        n = round((t - self.SHOT) * 24)
        return 0.0 if n < 0 or n > 9 else self.LINE[n] if n < 3 else 0.20 * 0.58 ** (n - 2)

    def at(self, t):
        super().at(t)
        s = t - self.SHOT
        self.turn = self.turn + 0.0011 * min(1, max(0, (t - 1.6) / 1.2)) * math.sin(t * 83) * (s < -0.22)
        # The gun takes all there is: the lamps sink as it draws, and go out with the shot.
        draw = 1 - 0.30 * smooth((t - 1.3) / 1.6)
        live = draw * (0.88 + 0.24 * float(vnoise(np.array([t * 9, 0, 0]), 41)) if t > 1.6 else 1) if s < 0 else 0.06 + 0.65 * math.exp(-s / 0.07) + 0.85 * smooth((s - 0.22) / 0.75) * (0.75 + 0.5 * float(vnoise(np.array([t * 13, 5, 0]), 43)))
        for b in self.beams:
            b.dim(live)
        self.beams[1].aim((4.1 + 0.2 * t, -7.7 + 0.15 * t, 0))
        for l, p in self.rims:
            l.energy = p * (1 - 0.6 * smooth((t - 0.9) / 1.2)) * (1 if s < 0 else 0.6)

    def move(self, t):
        self.at(t)
        s, f = t - self.SHOT, self.strike(t)
        kick = 0.0 if s < -0.01 else min(1.0, (s + 0.021) / 0.05) * (1 - smooth((s - 0.25) / 1.5))
        self.gun.fire(self.turn, self.levels(t), math.exp(-s / 1.25) if s > 0.10 else 0.0, kick, t)
        for one in self.pack.all:
            self.pack.move(one, t * 24)
        self.burn.outputs[0].default_value = f
        self.line.hide_render = not 0 <= round(s * 24) < 3
        for o, p in self.flash:
            o.data.energy = p * f
        n = round(t * 24)
        for o, a, b in self.arcs:
            o.hide_render = not a <= n <= b
        for o, at, v, spin, late in self.grit:
            u = max(0.0, s - 0.02 - late)
            p = at + v * (1 - math.exp(-0.9 * u)) / 0.9 + np.array([0, 0, -4.9 * u * u])
            o.location, o.rotation_euler = p, tuple(spin * min(u, 1.0))
            low = at[2] + 0.055
            if u > 0.1 and p[2] < low:
                o.location[2] = low

    def moving(self):
        return [*super().moving(), self.gun.gun, *(g[0] for g in self.grit)]

    def air(self, t):
        return 0.018, 4.5, 0.8, 3.4, t + 40, 0.9, 0.25

    def blown(self, t):
        return max(-1.0, t - self.SHOT + 0.03), *self.mouth[:2], *self.way[:2], 1.15

    def glows(self, t):
        s, f, heat = t - self.SHOT, self.strike(t), self.gun.ember.outputs[0].default_value
        self.blue, keep = 0, self.blue
        g = Shot.glows(self, t)[:4]
        self.blue = keep
        dim = 1.0 if s < 0 else 0.30 + 0.7 * math.exp(-s / 0.08)
        for q in g[2:]:
            q[3:6] = [v * dim for v in q[3:6]]
        if s > 0:  # in the thick dust every lamp has a wide court
            k = min(1, s / 0.12) * math.exp(-0.25 * s)
            for (x, y, z), light in self.works:
                g.append([x, y - 0.7, z - 0.2, *(light * 0.20 * k), 0.5, 1.0, 3.4])
            g.append([*(self.mouth - self.way * 2.6 - np.array([0, 0, 1.5])), *(np.array((1.0, 0.32, 0.08)) * 9.0 * k * math.exp(-s / 0.8)), 0.8, 1.0, 3.2])
        at = np.array([o.matrix_world.translation for o, _ in self.gun.glow])
        hot = math.exp(-s / 1.25) if heat else 0
        tint, k = ((1.0, 0.20, 0.035), np.linspace(0.12, 0.45, len(at)) * hot ** 2) if heat else ((0.05, 0.30, 1.0), np.minimum(self.gun.now, 9) * self.blue)
        n, x = 30, np.arange(len(at))
        for i, u in enumerate(np.linspace(0, len(at) - 1, n)):
            torn = 0.45 + 1.1 * float(vnoise(np.array([i * 0.33, t * 6.0, 2.5]), 9))
            v = np.interp(u, x, k) * torn
            g.append([*(np.interp(u, x, at[:, c]) - (0.05 if c == 2 else 0) for c in range(3)), *(c * v * 1.1 for c in tint), 0.12, 0.95, 0.45])
            if i % 3 == 0:
                g.append([*(np.interp(u, x, at[:, c]) for c in range(3)), *(c * v for c in tint), 0.24, 0.9, 0.85])
        if f > 0.002:
            for i, a in enumerate(np.concatenate([np.arange(0.2, 8, 0.8), np.arange(8.5, 40, 2.5)])):
                v, w = f * (0.6 + 0.8 * float(vnoise(np.array([a * 0.7, 0, 0]), 15))), 0.8 if a < 8 else 2.5
                p = self.mouth + self.way * a
                g.append([*p, *(c * v * 40 * w for c in (0.10, 0.36, 1.0)), 0.30, 0.55, 3.2])
        return g

    def camera(self, t):
        eye, to, lens, stop, focus = super().camera(min(t, self.SHOT) + 0.35 * max(0, t - self.SHOT))
        s = t - self.SHOT
        if s > 0:  # the blow goes through the ground
            k = math.exp(-5.5 * s)
            to = to[0] + 0.10 * k * math.sin(s * 71), to[1], to[2] + 0.16 * k * math.sin(s * 88 + 0.6)
        return eye, to, lens, stop, focus


SHOTS = {'low': Low, 'fire': Fire, 'crown': Crown, 'barrels': Barrels}
