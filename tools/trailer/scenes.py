"""Quick stills to choose scenes by: composition, light and mood; not finished pictures.
   python scenes.py --models M --work W --air air.so --shot s1 [--width 960] [--samples 24]
The base, its tracks, the plates and the wreck are stand-ins made of plain boxes; the gun, the monsters and the otter are the game's."""
import argparse
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import cv2  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import picture  # noqa: E402
import place  # noqa: E402
import shots  # noqa: E402
from beast import Beast  # noqa: E402
from gun import Railgun, plain, steel  # noqa: E402
from kit import TILE, WALL_TOP, Shader, Solids, empty, fbm, grid, linear, mesh, to_blender  # noqa: E402
from shots import AMBER, lamp  # noqa: E402
from stage import Stage  # noqa: E402

WHITE = (0.80, 0.90, 1.0)
UP = math.pi / 2


class Beam:
    """A light without a body: only the cone."""
    def __init__(self, at, target, color, power, angle, size=0.08):
        self.at, self.target, self.color, self.power, self.angle = np.array(at, float), np.array(target, float), color, power, angle
        self.root = empty('beam', None, at)
        self.root.rotation_euler = Vector(self.target - self.at).to_track_quat('-Z', 'Y').to_euler()
        l = bpy.data.lights.new('spot', 'SPOT')
        l.color, l.energy, l.spot_size, l.spot_blend, l.shadow_soft_size = color, power * 20, math.radians(angle * 2), 0.35, size
        o = bpy.data.objects.new('spot', l)
        bpy.context.collection.objects.link(o)
        o.parent, o.visible_camera = self.root, False

    beam = place.Searchlight.beam


def shine(name, color, power):
    s = Shader(name)
    s.shine(color, power)
    return s.mat


def land(eye, far=230, fine=800):
    ex, ey = eye
    t = np.linspace(-1, 1, fine)
    axis = lambda e: e + np.sign(t) * np.abs(t) ** 2.8 * far
    X, Y = np.meshgrid(axis(ex), axis(ey))
    return mesh('land', np.stack([X, Y, place.relief(X, Y)], -1).reshape(-1, 3), grid(fine, fine), place.sand(), True)


def statues(folder):
    """A few monsters, each frozen into one body, so that hundreds can stand in a picture. Kept on disk."""
    path = os.path.join(folder, 'statues.npz')
    H = Beast(folder)
    if not os.path.exists(path):
        out, ground = {}, float(place.relief(np.array(0.0), np.array(0.0)))
        for n, (kind, act) in enumerate([(0, 'wait'), (1, 'stalk'), (3, 'wait'), (4, 'rear'), (2, 'stalk'), (1, 'wait'), (0, 'stalk')]):
            H.put(kind, act, (0, 0), 0.0, seed=5 + 7 * n)
            V, F, E, k = [], [], [], 0
            for os_ in H.all[-1]['objects'].values():
                for o in os_:
                    me = o.data
                    me.calc_loop_triangles()
                    v, f = np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.loop_triangles) * 3, np.int32)
                    me.vertices.foreach_get('co', v)
                    me.loop_triangles.foreach_get('vertices', f)
                    M = np.array(o.matrix_basis)
                    V.append(v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3] - [0, 0, ground])
                    F.append(f.reshape(-1, 3) + k)
                    E.append(np.full(len(f) // 3, o.name.startswith('beast-eyes')))
                    k += len(v) // 3
                    bpy.data.objects.remove(o)
            out |= {f'v{n}': np.concatenate(V).astype(np.float32), f'f{n}': np.concatenate(F), f'e{n}': np.concatenate(E)}
        np.savez(path[:-4] + '.tmp.npz', **out)
        os.replace(path[:-4] + '.tmp.npz', path)
    Z, made = np.load(path), []
    for n in range(7):
        o = mesh('statue', Z[f'v{n}'], Z[f'f{n}'], H.hide)
        o.data.materials.append(H.eye)
        o.data.polygons.foreach_set('material_index', Z[f'e{n}'].astype(np.int32))
        made.append(o.data)
        bpy.data.objects.remove(o)
    return made


class Scene(shots.Shot):
    haze, exposure = 0.17, 1.85
    lens = 28
    wind = (0.018, 4.5, 0.8, 3.4, 40, 0.9, 0.25)

    def __init__(self, stage):
        self.models, self.gun, self.beams, self.extra = stage.a.models, None, [], []
        self.pack = Beast(self.models)
        self.pack.all = []
        steel('gun-dark', linear('#2b3035'), worn=0.35, dust=0.5)
        self.build()
        if not self.beams:  # the air wants at least one cone
            self.beams = [Beam((0, 0, -60), (0, 0, -90), WHITE, 0.001, 5)]

    def moon(self, power=0.3, color=(0.62, 0.76, 1.0), turn=(-52, 24, 0), soft=0.02):
        l = bpy.data.lights.new('moon', 'SUN')
        l.color, l.energy, l.angle = color, power, soft
        o = bpy.data.objects.new('moon', l)
        o.rotation_euler = [math.radians(v) for v in turn]
        bpy.context.collection.objects.link(o)

    def sun(self, toward, power, color, soft=0.02):
        self.moon(power, color, (0, 0, 0), soft)
        bpy.data.objects['moon'].rotation_euler = Vector(toward).to_track_quat('-Z', 'Y').to_euler()

    def herd(self, places, gaze=5.0):
        """places: (x, y, way, size)"""
        made = statues(self.models)
        rng = np.random.default_rng(3)
        for x, y, way, size in places:
            o = bpy.data.objects.new('one', made[rng.integers(len(made))])
            bpy.context.collection.objects.link(o)
            o.location = (x, y, float(place.relief(np.array(x), np.array(y))) - 0.03)
            o.rotation_euler, o.scale = (0, 0, way), (size,) * 3
            o['gaze'] = float(gaze(x, y) if callable(gaze) else gaze)

    def lit(self, at, color, power, glow, size=0.15, reach=6.0, core=1.0):
        lamp(at, color, power, size)
        self.extra.append([*at, *(np.array(color) * glow), core, 0.95, reach])

    def move(self, t):
        if self.gun:
            self.gun.pose(self.turn, self.charge, time=t)

    def moving(self):
        return []

    def air(self, t):
        return self.wind

    def glows(self, t):
        g = list(self.extra)
        if self.gun and self.charge > 0:
            at = np.array([o.matrix_world.translation for o, _ in self.gun.glow])
            k = [self.gun.burning(u, self.charge) * self.blue for _, u in self.gun.glow]
            for i in np.linspace(0, len(at) - 1, 40):
                v = np.interp(i, range(len(at)), k)
                g.append([*(np.interp(i, range(len(at)), at[:, c]) for c in range(3)), 0.05 * v, 0.3 * v, v, 0.18, 0.95, 0.7])
        return g or [[0, 0, -50, 0, 0, 0, 1, 0.5, 1]]

    def base(self, at, half=(13, 9), top=2.5, guns=True):
        """STAND-IN: a ring of wall with towers and lamps, for views from far away."""
        x, y = at
        s, dark, amber = Solids(), Solids(), Solids()
        a, b = half
        for cx, cy, w, d in ((0, -b, 2 * a, 1.9), (0, b, 2 * a, 1.9), (-a, 0, 1.9, 2 * b), (a, 0, 1.9, 2 * b)):
            s.box((x + cx, y + cy, top / 2), (w + (1.9 if d == 1.9 else 0), d, top), None, 0.08)
        rng = np.random.default_rng(4)
        for i in range(9):  # what stands inside and looks over the wall
            w, h = rng.uniform(1.2, 3.4), rng.uniform(2.2, 4.4)
            c = (x + rng.uniform(-a + 3, a - 3), y + rng.uniform(-b + 3, b - 3))
            dark.box((*c, h / 2), (w, rng.uniform(1.5, 3), h), None, 0.05)
            if i % 3 == 0:
                dark.tube([(c[0] + 0.4, c[1], h), (c[0] + 0.4, c[1], h + rng.uniform(1.2, 2.6))], 0.05, 6)
        s.done('wall', place.concrete())
        dark.done('inside', bpy.data.materials['gun-dark'])
        if guns:
            for cx, turn in ((-a, 0.5), (0, 0.1), (a, -0.5)):
                g = Railgun(self.models, (x + cx, y - b, top), -UP, fine=False)
                g.pose(turn, 0)
        for cx, cy in ((-a * 0.55, -2), (a * 0.1, 3), (a * 0.7, -1)):
            self.lit((x + cx, y + cy, top + 1.4), AMBER, 900, 420, 0.2, 14, 1.6)
        for cx in (-a * 0.8, -a * 0.35, a * 0.3, a * 0.75):
            p = (x + cx, y - b - 1.25, top - 0.5)
            amber.box(p, (0.16, 0.1, 0.16), None, 0.01)
            self.lit(p, AMBER, 160, 9, 0.05, 3, 0.25)
        o = amber.done('bulbs', shine('bulb', AMBER, 60))
        o.visible_shadow = False


class S1(Scene):
    """A black horizon, one small lit base far away, from ground level."""
    lens, haze, exposure = 27, 0.17, 2.2
    wind = (0.006, 5.0, 0.8, 7.0, 40, 0.9, 0.25)

    def build(self):
        self.eye = (0, -88)
        land(self.eye)
        place.stones(self.eye, 2600)
        self.base((7, 9))
        self.beams = [Beam((-4, -1, 4.2), (-34, -26, 1.5), (1, .72, .42), 5000, 4.0), Beam((18, -1, 4.2), (44, -30, 3.0), (1, .72, .42), 4000, 4.0)]
        self.moon(0.16)

    def camera(self, t):
        z = float(place.relief(np.array(0.0), np.array(-88.0)))
        return (0, -88, z + 0.42), (0, 0, 5.6), self.lens, 4, 60


class S2(Scene):
    """Hundreds of red eyes low over the ground, the light of the base behind them."""
    haze, exposure = 0.15, 1.9
    wind = (0.013, 3.2, 0.8, 3.4, 40, 0.9, 0.25)

    def build(self):
        land((0, -40))
        self.base((3, 9))
        rng, at = np.random.default_rng(12), []
        while len(at) < 300:
            y = -35 + 32 * rng.random() ** 0.85
            x = rng.uniform(-1, 1) * (5 + (y + 41) * 0.95)
            if all((x - q[0]) ** 2 + (y - q[1]) ** 2 > 2.6 for q in at):
                at.append((x, y, -UP + rng.normal(0, 0.35), rng.uniform(0.75, 1.2)))
        self.herd(at, lambda x, y: 6 + 2.6 * (y + 41))
        self.beams = [Beam((-9, -1.0, 4.4), (-5, -30, 0), (1, .74, .46), 2600, 9), Beam((7, -1.0, 4.4), (10, -30, 0), (1, .74, .46), 2600, 9)]
        self.moon(0.10)

    def camera(self, t):
        return (0, -44, 3.0), (0.6, 0, 1.3), 32, 4, 12


class S3(Scene):
    """An otter's back on the wall, small, looking out into the dark."""
    turn, charge, haze, exposure = 0.55, 0.0, 0.15, 2.0
    wind = (0.010, 4.0, 0.8, 5, 40, 0.9, 0.25)

    def build(self):
        place.wall(-9, 12)
        land((0, -9))
        self.gun = Railgun(self.models, (-3.6, TILE, WALL_TOP - 0.01), -UP)
        d = json.load(open(f'{self.models}/otter.json'))
        p = to_blender(np.array(d['position']).reshape(-1, 3))
        o = mesh('otter', p, np.arange(len(p)).reshape(-1, 3))
        layer = o.data.color_attributes.new('paint', 'FLOAT_COLOR', 'CORNER')
        layer.data.foreach_set('color', np.concatenate([np.array(d['color']).reshape(-1, 3), np.ones((len(p), 1))], 1).astype(np.float32).ravel())
        s = Shader('otter')
        col = s.node('Attribute', attribute_name='paint').outputs['Color']
        o.data.materials.append(s.out(s.mix(0.8, s.scale(col, 0.10), (0.020, 0.018, 0.015)), 0.9))
        o.location, o.rotation_euler = (2.7, 0.75, WALL_TOP), (0, 0, -UP - 0.12)
        rng = np.random.default_rng(5)
        self.herd([(rng.uniform(-42, 40), rng.uniform(-75, -19), UP + rng.normal(0, .4), rng.uniform(.9, 1.2)) for _ in range(230)], 34)
        self.beams = [Beam((15, -1.5, WALL_TOP + 1.2), (-22, -13, WALL_TOP - 0.2), (1, .74, .46), 9000, 4.5), place.Searchlight((8.6, 0.75, WALL_TOP + 0.95), (12, -40, 0), power=4200, angle=5.0)]
        lamp((7.5, 6.0, WALL_TOP + 1.2), AMBER, 14, 0.2)
        self.extra.append([-3.5, -17, 2.4, *(np.array((1, .74, .46)) * 150), 3, .9, 15])
        self.moon(0.5, turn=(-60, -10, 0))

    def camera(self, t):
        return (4.4, 10.8, WALL_TOP + 1.05), (0.7, 0, WALL_TOP + 1.6), 32, 4, 12


class S4(Scene):
    """The great gun from below, half lit."""
    turn, charge, haze, exposure = 0.30, 0.0, 0.17, 1.9

    def build(self):
        place.wall(-8, 10)
        land((1.2, -5))
        self.gun = Railgun(self.models, (0, TILE, WALL_TOP - 0.01), -UP)
        self.works = place.cage_lamp((-1.75, -0.2, WALL_TOP - 0.42))
        self.extra.append([-1.75, -0.2, WALL_TOP - 0.42, 1.1, .55, .18, 0.1, 0.8, 1.6])
        self.beams = [Beam((-9, -5, 1.0), (0.5, -1.6, WALL_TOP + 1.3), (1, .72, .42), 900, 13), Beam((8, 7, 5), (2, -9, 5.5), (1, .72, .42), 1300, 9)]
        self.lit((3.5, 7.0, WALL_TOP + 1.0), AMBER, 420, 70, 0.15)
        self.moon(0.22)

    def camera(self, t):
        return (2.7, -5.6, 0.55), (0.1, -0.9, WALL_TOP + 1.15), 22, 4, 5.5


class S5(Scene):
    """Light breaking from a crack between two armour plates, close."""
    haze, exposure = 0.30, 1.7
    fog = (0.0004, 0.0005, 0.0008)
    wind = (0.009, 40, 0.8, 0.8, 40, 0.3, 0.1)

    def build(self):
        paint = plain('plate', (0.085, 0.092, 0.098), 0.42, 0.7, 22, 0.006, 0.0)
        z = np.linspace(-1.6, 1.6, 420)
        edge = 0.09 * (fbm(np.stack([z * 1.1, z * 0, z * 0], -1), 5, 7, 0.6) - 0.5) + 0.018 * (fbm(np.stack([z * 14, z * 0, z * 0], -1), 3, 9) - 0.5)
        wide = 0.012 + 0.045 * np.exp(-((z + 0.1) / 0.5) ** 2) + 0.02 * fbm(np.stack([z * 5, z * 0 + 3, z * 0], -1), 3, 4)
        for side in (-1, 1):  # sheets of 9 cm, torn along their joint and bent outward by what is behind
            u = np.concatenate([[0, 0, 0.006, 0.03], np.linspace(0.05, 2.2, 160)])
            U, Z = np.meshgrid(u, z)
            X = edge[:, None] + side * (wide[:, None] / 2 + U)
            bend = 0.16 * np.exp(-U / 0.20) * np.exp(-((Z + 0.1) / 0.55) ** 2) * (1.0 if side < 0 else 0.45)
            Y = -bend + 0.004 * (fbm(np.stack([X * 2, Z * 2, X * 0], -1), 3, 6) - 0.5)
            Y[:, 0] += 0.09
            Y[:, 2] -= 0.004
            o = mesh('plate', np.stack([X, Y, Z], -1).reshape(-1, 3), grid(len(u), len(z)), paint, True)
            s = Solids()
            for q in np.arange(-1.5, 1.6, 0.28):
                s.bolt((side * 0.42 + 0.02, -0.005, q), (0, -1, 0), 0.026)
            s.done('bolts', paint)
        rib = Solids()
        rib.box((1.35, -0.03, 0), (0.12, 0.07, 3.4), None, 0.008)
        rib.box((-1.2, -0.03, 0), (0.12, 0.07, 3.4), None, 0.008)
        rib.done('rib', paint)
        q = mesh('fire', [(-1, 0.5, -1.6), (1, 0.5, -1.6), (1, 0.5, 1.6), (-1, 0.5, 1.6)], [(0, 1, 2, 3)], shine('white', WHITE, 26))
        q.visible_shadow = False
        self.beams = [Beam((-0.10, 1.1, -0.25), (0.05, -1.5, 0.1), WHITE, 210, 42, 0.02), Beam((0.35, 1.0, 0.5), (-0.4, -1.5, -0.5), WHITE, 90, 42, 0.02)]
        for k in range(0, 420, 12):
            v = 9 * wide[k] * 18
            self.extra.append([edge[k], -0.06, z[k], *(np.array(WHITE) * v * 0.022), 0.05, 0.9, 0.4])
        for q in np.linspace(-1.3, 1.3, 14):  # the light that leaves the crack and runs along the plates
            lamp((np.interp(q, z, edge), -0.20, q), WHITE, 2.8, 0.05)
        lamp((-2.4, -2.2, 1.6), AMBER, 60, 0.3)

    def camera(self, t):
        return (1.05, -1.35, -0.42), (0.10, 0, 0.02), 28, 4, 1.7


class S6(Scene):
    """The white beam seen from far over the plain; the land lit white, long shadows of the monsters toward us."""
    haze, exposure = 0.17, 1.45
    wind = (0.006, 6.0, 0.8, 7.0, 40, 0.9, 0.25)

    def build(self):
        land((8, -46))
        self.base((-34, 7))
        s = Solids()
        s.tube([(-33, -3.2, 4.3), (190, -14, 4.6)], 0.16, 16)
        s.done('beam', shine('beam', WHITE, 420))
        for u in np.linspace(0, 1, 110) ** 1.25:
            k = 95 * (1 + 3 * u)
            self.extra.append([-33 + 223 * u, -3.2 - 10.8 * u, 4.3 + 0.3 * u, *(np.array(WHITE) * k), 0.5 + u, 0.9, 7 + 10 * u])
        rng, at = np.random.default_rng(2), []
        while len(at) < 330:
            x, y = rng.uniform(-28, 75), -9 - 40 * rng.random() ** 1.1
            if all((x - q[0]) ** 2 + (y - q[1]) ** 2 > 2 for q in at):
                at.append((x, y, math.atan2(3 - y, -34 - x) + rng.normal(0, .5), rng.uniform(.85, 1.25)))
        self.herd(at, 9)
        self.sun((0.12, -1, -0.17), 7, WHITE, 0.03)  # the beam's light, gathered, so that the shadows are long and clear

    def camera(self, t):
        return (2, -60, 7.5), (-3, 0, 1.6), 25, 8, 40


class S7(Scene):
    """The wreck at first light, smoke, one lamp still burning."""
    turn, charge, haze, exposure = 0.0, 0.0, 0.10, 1.35
    sky = ((0.52, 0.28, 0.15), (0.004, 0.035, 0.085))
    fog = (0.030, 0.030, 0.034)
    wind = (0.0016, 2.5, 0.8, 5.0, 40, 0.9, 0.25)

    def build(self):
        land((0, -12))
        place.stones((0, -12), 2500)
        mat, dark = place.concrete(), bpy.data.materials['gun-dark']
        rng = np.random.default_rng(14)
        for i in range(15):  # STAND-IN: pieces of the wall, thrown about
            w, h = rng.uniform(1.2, 3.6), rng.uniform(1.2, 2.5)
            s = Solids()
            s.box((0, 0, 0), (w, 1.5, h), None, 0.05)
            o = s.done('piece', mat)
            v = np.array([p.co[:] for p in o.data.vertices])
            o.location = (-14 + 2.1 * i + rng.uniform(-.5, .5), rng.uniform(-1.5, 3.5), h * rng.uniform(0.15, 0.42))
            o.rotation_euler = (rng.normal(0, .28), rng.normal(0, .32), rng.normal(0, .4))
        bar = Solids()
        for i in range(46):  # bent bars and beams standing out of it
            x, y = rng.uniform(-13, 14), rng.uniform(-1, 3)
            d = rng.normal(0, .6, 3) + [0, 0, 1.0]
            L = rng.uniform(.5, 1.7)
            bar.tube([(x, y, .6), (x + d[0] * L * .5, y + d[1] * L * .5, .6 + d[2] * L * .7), (x + d[0] * L * 1.2, y + d[1] * L, .6 + d[2] * L)], 0.02 if i % 5 else 0.09, 6)
        bar.done('bars', dark)
        V, F, n = [], [], 0
        for i in range(700):
            v, f = place.boulder(i % 12, 2)
            r = min(.55, .05 * (1 - rng.random()) ** -.6)
            x, y = rng.normal(0, 7), rng.normal(-1, 2.3)
            V.append(v * r + [x, y, float(place.relief(np.array(x), np.array(y))) + r * .2])
            F.append(f + n)
            n += len(v)
        mesh('rubble', np.concatenate(V), np.concatenate(F), mat)
        g = self.gun = Railgun(self.models, (0.9, 0.9, 1.15), -0.3)
        g.root.rotation_euler = (math.radians(16), math.radians(11), -0.32)
        self.lit((-3.1, -2.2, 1.55), AMBER, 130, 5, 0.04, 3, 0.2)
        p = Solids()
        p.tube([(-3.1, -2.0, -.2), (-3.16, -2.05, 1.2), (-3.12, -2.18, 1.72)], 0.03, 8)
        p.done('post', dark)
        b = Solids()
        b.box((-3.1, -2.2, 1.55), (.09, .09, .13), None, .02)
        b.done('bulb', shine('bulb', AMBER, 60)).visible_shadow = False
        self.sun((-0.55, -1, -0.10), 1.6, (1.0, .60, .34), 0.03)

    def camera(self, t):
        return (-1.2, -12.5, 1.25), (0.2, 0, 1.75), 27, 4, 11

    def over(self, img):
        """STAND-IN: smoke painted into the finished picture, three columns leaning with the wind."""
        h, w = img.shape[:2]
        X, Y = np.meshgrid(np.linspace(0, 1.78, w), np.linspace(1, 0, h))
        for i, (x, y, k) in enumerate(((0.33, .38, .8), (1.02, .42, 1.0), (1.55, .40, .6))):
            up = np.clip(Y - y, 0, None)
            mid = x + 0.34 * up ** 1.5 + 0.05 * (fbm(np.stack([Y * 5, Y * 0 + i, Y * 0], -1), 3, 5) - .5)
            r = 0.022 + 0.27 * up
            q = np.stack([(X - mid) * 5 / (1 + 2 * up), Y * 5 / (1 + up), X * 0 + 9 * i], -1)
            d = np.exp(-((X - mid) / r) ** 2) * np.clip((fbm(q + 0.8 * fbm(q * 1.3, 4, 8)[..., None], 6, 12, .58) - .24) * 4.2, 0, 1)
            a = np.clip(d * k * np.clip((Y - y) / .04, 0, 1) * np.exp(-up * .6), 0, .95)[..., None]
            img = img * (1 - a) + a * (np.array([.022, .018, .018]) + np.array([.07, .036, .016]) * np.clip((X - mid) / r, 0, 1)[..., None])
        return img


class S8(Scene):
    """The base on its tracks from low in front: dust, headlamps."""
    turn, charge, haze, exposure = 0.12, 0.0, 0.13, 2.3
    wind = (0.040, 2.2, 0.9, 3.0, 40, 0.9, 0.25)
    LIFT = 3.0

    def build(self):
        before = set(bpy.data.objects)
        place.wall(-8.5, 8.5)
        self.gun = Railgun(self.models, (-2.2, TILE, WALL_TOP - 0.01), -UP)
        for o in set(bpy.data.objects) - before:
            if o.parent is None:
                o.location.z += self.LIFT - (0 if o.name.startswith('railgun') else 0)
        paint, dark = steel('hull', linear('#3c4144'), worn=0.6, dust=0.9), bpy.data.materials['gun-dark']
        s = Solids()  # STAND-IN: the hull that carries the wall
        s.box((0, 4.5, 2.35), (17.2, 9.4, 1.5), None, 0.04)
        for x in np.arange(-8.1, 8.2, 1.35):
            s.box((x, -0.26, 2.35), (0.16, 0.12, 1.5), None, 0.012)
            for z in (1.8, 2.35, 2.9):
                s.bolt((x + .35, -0.21, z), (0, -1, 0), 0.035)
                s.bolt((x - .35, -0.21, z), (0, -1, 0), 0.035)
        s.box((0, -0.35, 1.62), (17.2, 0.3, 0.18), None, 0.02)
        s.done('hull', paint)
        for x in (-6.2, -2.2, 2.2, 6.2):  # STAND-IN: its tracks, plates over two wheels, seen from in front
            t, R, w = Solids(), 1.02, 2.0
            pts = [(-0.55 + R * math.cos(a), 0.98 + R * math.sin(a), a) for a in np.linspace(UP, 3 * UP, 13)]
            pts += [(-0.55 + .33 * i, 0.98 - R, 3 * UP) for i in range(1, 26)] + [(-0.55 + .33 * i, 0.98 + R, UP) for i in range(1, 26)]
            for y, z, a in pts:
                n = np.array([0, math.cos(a), math.sin(a)])
                ax = [np.array([1.0, 0, 0]), n, np.cross([1, 0, 0], n)]
                t.box(np.array([x, y, z]), (w, 0.07, 0.25), ax, 0.01)
                t.box(np.array([x, y, z]) + n * 0.06, (w * 0.96, 0.10, 0.06), ax, 0.01)
                for sx in (-1, 1):
                    t.box(np.array([x + sx * w * .28, y, z]) + n * 0.05, (.16, 0.09, 0.2), ax, 0.01)
            for y in (-0.55, 1.6, 3.6, 5.6):
                t.lathe((x - w * .46, y, .98), (1, 0, 0), [(.3, 0), (.86, .02), (.86, w * .92), (.3, w * .92)], 28)
            t.done('track', dark)
        land((1.5, -9))
        place.stones((1.5, -9), 2600, keep=lambda x, y: (x - 1.2) ** 2 + (y + 8) ** 2 > 7)
        bulbs, cans = Solids(), Solids()
        for x, tx in ((-7.4, -8.6), (-4.2, -6.0), (4.2, 6.9), (7.4, 10.5)):
            at = (x, -0.62, 2.75)
            cans.lathe((x, -0.25, 2.75), (0, -1, 0), [(.14, 0), (.22, .06), (.24, .30), (.22, .30)], 24)
            bulbs.lathe((x, -0.50, 2.75), (0, -1, 0), [(.21, 0), (.12, .03), (.01, .04)], 24)
            self.beams.append(Beam(at, (tx, -15, 0.2), (1, .74, .46), 1500, 11))
            self.extra.append([*at, *(np.array(AMBER) * 7), .22, .9, 2.4])
        cans.done('cans', dark)
        o = bulbs.done('bulbs', shine('bulb', (1, .74, .46), 45))
        o.visible_shadow = False
        lamp((0, -4.5, .5), (1, .72, .45), 45, .8)
        lamp((7.5, -11, 3.4), (.70, .80, 1.0), 520, 1.2)
        for x, k in ((-7.6, 11), (-4.2, 8), (-.2, 5), (4.2, 8), (8.4, 13)):  # dust thrown up by the tracks, in the light of the lamps
            self.extra.append([x, -1.6, .7, *(np.array((1, .70, .44)) * k), 1.6, .6, 4.5])
        self.lit((-6, 8, 6.8), AMBER, 500, 60, .2)
        self.lit((6, 8, 6.6), AMBER, 400, 40, .2)
        self.moon(0.35)

    def camera(self, t):
        return (1.7, -9.6, 0.55), (-0.2, 0, 3.25), 21, 5, 9


def ashlar(size, seed, mat, at, turn=(0, 0, 0), rough=0.055, parent=None):
    """One dressed block of granite: its edges are worked straight, within them the face is left as the wedge broke it."""
    L, D, H = size
    rng, V, F, n = np.random.default_rng(seed), [], [], 0
    for axis in range(3):
        for s in (-1, 1):
            a, b = [k for k in range(3) if k != axis]
            ha, hb = size[a] / 2, size[b] / 2
            fine = 0.055 if axis != 2 or s > 0 else 0.3
            ua, ub = (np.linspace(-h, h, max(3, int(2 * h / fine) + 1)) for h in (ha, hb))
            A, B = np.meshgrid(ua, ub)
            p = np.zeros((*A.shape, 3))
            p[..., a], p[..., b], p[..., axis] = A, B, s * size[axis] / 2
            q = p + rng.uniform(0, 1) * 0 + seed * 3.7
            rim = np.minimum(ha - np.abs(A), hb - np.abs(B))
            k = np.clip((rim - 0.035) / 0.09, 0, 1)
            k = k * k * (3 - 2 * k)
            broken = np.round(fbm(q * 1.5, 3, 11) * 7) / 7 * 0.6 + fbm(q * 2.6, 4, 12, 0.55, True) * 0.4
            p[..., axis] += s * k * (rough if axis != 2 else 0.012) * (0.35 + 1.3 * broken - 0.45)
            chip = np.clip((fbm(q * 3.1, 3, 13) - 0.56) * 6, 0, 1) * np.clip(1 - rim / 0.05, 0, 1)
            p *= 1 - (0.018 + 0.05 * chip)[..., None] * np.array([0.6 / L, 0.6 / D, 0.6 / H]) * (rim < 0.05)[..., None]
            f = grid(len(ua), len(ub)) + n
            if s * (1 if axis != 1 else -1) < 0:
                f = f[:, ::-1]
            V.append(p.reshape(-1, 3)), F.append(f)
            n += p.shape[0] * p.shape[1]
    o = mesh('ashlar', np.concatenate(V), np.concatenate(F), mat, False, parent)
    from kit import soften
    soften(o, 32)
    o.location, o.rotation_euler = at, turn
    return o


def course(a, b, z, seed, mat, along, high, thick, parent=None, rough=0.055):
    """A run of blocks of uneven length from a to b (points of the middle line)."""
    rng = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    n = max(1, round(L / 1.95))
    cuts = np.cumsum(rng.uniform(0.72, 1.28, n))
    cuts = np.concatenate([[0], cuts / cuts[-1] * L])
    d = (b - a) / L
    for i in range(n):
        m = a + d * (cuts[i] + cuts[i + 1]) / 2
        ashlar((cuts[i + 1] - cuts[i] - 0.014, thick, high - 0.012), seed * 50 + i, mat, (m[0] + rng.normal(0, .006), m[1] + rng.normal(0, .006), z), (0, 0, along + rng.normal(0, .004)), rough, parent)


def thing(folder, name, at, face=0.0, mat=None, parent=None, scale=1.0, fire=None):
    """A model of the game (export-base.mjs), its triangles welded into plates."""
    import bmesh
    from kit import soften
    t = json.load(open(f'{folder}/{name}.json'))
    p, c, glow = to_blender(np.array(t['position']).reshape(-1, 3)), np.array(t['color']).reshape(-1, 3), np.array(t['glow'])
    o = mesh(name, p, np.arange(len(p)).reshape(-1, 3), mat, False, parent)
    o.data.color_attributes.new('paint', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    if fire:
        o.data.materials.append(fire)
        o.data.polygons.foreach_set('material_index', (glow > 0).astype(np.int32))
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    bm.to_mesh(o.data)
    bm.free()
    soften(o, 34)
    o.location, o.rotation_euler, o.scale = at, (0, 0, face), (scale,) * 3
    return o


def torn(rng, y, wide, way, mat, parent=None, z=0.0, x=0.0):
    """The rest of a deck plate where the hull was ripped apart: it bends away and ends in rags."""
    nu, nv = 26, 30
    U, W = np.meshgrid(np.linspace(0, 1, nu), np.linspace(-0.5, 0.5, nv))
    q = np.stack([U * 0, W * 5 + y * 3, U * 0], -1)
    long = 0.35 + 2.3 * fbm(q, 4, 61, 0.7) ** 1.7
    bend = rng.uniform(-1.1, 1.7) + 1.4 * (fbm(q * 0.3, 2, 62) - 0.5)
    a = U ** 1.4 * bend
    P = np.stack([x + way * U * long * np.cos(a * 0.7), y + W * wide, z + U * long * np.sin(a) * 0.8 + 0.05 * (fbm(np.stack([U * 4, W * 6 + y, U * 0], -1), 3, 63) - 0.5)], -1)
    o = mesh('rag', P.reshape(-1, 3), grid(nu, nv), mat, True, parent)
    m = o.modifiers.new('thick', 'SOLIDIFY')
    m.thickness = 0.035
    return o


class Base(Scene):
    """The starting base of the game (`beginning` in the battle config): two modules side by side, nine tiles each; the right one
    walled on three sides, the seam between them torn; the left one bare, with its stacks. The generator, the lever, the doors,
    the steps, the turret, the goods and the otters are the game's models; hull, tracks, deck and the stones are not."""
    FLOOR = 1.75

    def spot(self, x, y, z=0.0):  # middle of a tile of the game
        return x * TILE, -y * TILE, self.FLOOR + z

    def looks(self):
        self.granite = place.stone_look('granite', (0.085, 0.084, 0.082), (0.235, 0.228, 0.215), 0.45)
        self.hull, self.deck = steel('hull', linear('#3c4144'), worn=0.6, dust=0.9), plain('deck', (0.085, 0.086, 0.088), 0.55, 0.4, 30, 0.004, 0.8)
        self.game, self.dark = steel('game-steel', worn=0.35, dust=0.45), bpy.data.materials['gun-dark']
        s = Shader('goods')
        c = s.node('Attribute', attribute_name='paint').outputs['Color']
        grey = s.node('RGBToBW', {0: c}).outputs[0]
        c = s.mix(0.72, c, s.scale((1.0, 0.93, 0.84), grey))  # weathered: the game's colours are made for a view from above
        self.goods = s.out(s.scale(c, s.ramp(s.noise(s.at(), 5, 6, 0.6), 0.25, 0.75, 0.30, 0.62)), 0.85, 0, s.bump(s.noise(s.at(), 40, 5, 0.6), 0.004), 0.3)

    def module(self, x0, parent=None):
        h, d, m = Solids(), Solids(), Solids()
        c = ((x0 + 4) * TILE, -4 * TILE)
        h.box((*c, self.FLOOR - 0.45), (9 * TILE - 0.12, 9 * TILE, 0.8), None, 0.05)
        for k in range(9):
            h.box((c[0] + (k - 4) * TILE, c[1] - 4.5 * TILE - 0.03, self.FLOOR - 0.45), (0.14, 0.09, 0.84), None, 0.02)
            for j in range(9):
                d.box((*self.spot(x0 + k, j)[:2], self.FLOOR - 0.03), (TILE - 0.02, TILE - 0.02, 0.06), None, 0.01)
        for tx in (1.2, 6.8):  # STAND-IN: tracks
            for a in np.arange(-8.4, 8.5, 0.42):
                m.box(((x0 + tx) * TILE, c[1] + a, 0.12), (2.1, 0.36, 0.14), None, 0.02)
            m.box(((x0 + tx) * TILE, c[1], 0.62), (1.7, 16.4, 0.9), None, 0.2)
        d.done('deck', self.deck, parent), h.done('hull', self.hull, parent), m.done('tracks', self.dark, parent)

    def walls(self, north=True, south=True, east=True):
        Q, H, F = TILE, 2.5, self.FLOOR
        for c in range(3):
            z, own = F + H / 3 * (c + 0.5), c % 2 == 0
            end, start = 8.5 if own else 7.5, -0.5 if c == 0 else (0.35 if c == 1 else 1.1)
            for row, there in ((0, north), (8, south)):
                if there:
                    course((start * Q, -row * Q), (end * Q, -row * Q), z, 10 * c + row + 1, self.granite, 0.0, H / 3, Q - 0.04)
            if east:
                for a, b in ((0.5 if own else -0.5, 3.5), (4.5, 7.5 if own else 8.5)):
                    course((8 * Q, -a * Q), (8 * Q, -b * Q), z, 10 * c + int(a * 2) + 5, self.granite, -math.pi / 2, H / 3, Q - 0.04)
        if east:
            thing(self.models, 'door', self.spot(8, 4), math.pi / 2, self.goods, scale=1.12)

    def heart(self, power=520, over=0.12):
        fire = shine('fire', (1.0, 0.36, 0.08), 26)
        fire.cycles.emission_sampling = 'NONE'
        self.made = thing(self.models, 'heart', self.spot(4, 4), 0.0, self.game, fire=fire)
        self.eye = np.array(self.spot(4 - 0.5, 4, 1.02 * TILE))
        self.lit(self.eye + [0, 0, over], (1.0, 0.42, 0.12), power, 7, 0.16, 4.5, 0.4)


class S9(Base):
    """The last picture, at first light."""
    FLOOR = 1.12  # it has sunk into the sand
    fog = (0.120, 0.086, 0.068)
    wind = (0.0034, 3.0, 1.0, 1.8, 40, 0.9, 0.25)
    exposure, sky = 1.35, ((0.38, 0.23, 0.15), (0.010, 0.030, 0.075))

    def build(self):
        self.looks()
        eye, rng = (-24, -29), np.random.default_rng(6)
        land(eye)
        place.stones(eye, 3000)
        self.module(0)
        left = empty('left', None, (0, 0, 0))  # the bare half has sunk a little and stands off
        left.rotation_euler, left.location = (0.006, 0.020, 0.012), (-0.45, 0.1, 0.02)
        self.module(-9, left)
        for y in range(9):
            for half, way, parent in ((-0.5, -1, None), (-0.5, 1, left)):
                torn(rng, -(y + rng.uniform(-.1, .1)) * TILE, TILE * rng.uniform(.7, 1.05), way, self.hull, parent, self.FLOOR - rng.uniform(-0.05, 0.4), half * TILE + 0.02 * way)
        ribs = Solids()
        for y in range(18):
            p = np.array(self.spot(-0.5, y / 2 - 0.25 + rng.uniform(-.1, .1), -rng.uniform(.15, .75)))
            v = np.array([rng.normal(0, .30), rng.normal(0, .15), rng.normal(0, .25)])
            ribs.tube([p, p + v * .6, p + v * [1.3, 1, 1.5]], rng.choice([0.02, 0.03, 0.05]), 7)
        ribs.done('ribs', self.dark)
        self.walls()
        for k, (x, y, z, a) in enumerate(((-0.1, 0.75, .40, .5), (0.55, 7.0, .42, -.7), (-0.15, 6.3, .36, 1.1))):  # fallen out of the torn ends
            ashlar((1.35 - .2 * k, 1.1, .8), 900 + k, self.granite, self.spot(x, y, z), (0.09 * (k - 1), .06, a))
        self.heart(420)
        lever, step = (6.4, 6.0), ((1, 1), (7, 1), (1, 7), (7, 7))
        thing(self.models, 'lever', self.spot(*lever), 0, self.game)
        for x, y in step:
            thing(self.models, 'step', self.spot(x, y), {1: 0, 7: math.pi}[y], self.game)
        t = json.load(open(f'{self.models}/turret.json'))
        p = to_blender(np.array(t['position']).reshape(-1, 3))
        o = mesh('turret', p, np.arange(len(p)).reshape(-1, 3), self.hull)
        o.location, o.rotation_euler = self.spot(8, 0, 2.5), (0, 0, 0.6)
        for kind, x0, y0, wide, high in (('stone', -4, 1, 4, 1), ('steel', -8, 1, 3, 1), ('preservedMeal', -8, 6, 3, 1)):
            for i in range(wide):
                thing(self.models, f'{kind}{i % 3}', self.spot(x0 + i, y0), rng.integers(4) * math.pi / 2, self.goods, left)
        fur = plain('fur', (0.030, 0.022, 0.016), 0.9, 0, 80, 0.002, 0.2)
        for i, (x, y, face) in enumerate(((2, 2, 2.6), (1, 4, 3.0), (2, 6, 2.2))):
            thing(self.models, 'otter-idle', self.spot(x, y), face, fur, scale=0.85)
        self.sun((-0.80, 0.55, -0.125), 8.5, (1.0, .62, .36), 0.012)

    def camera(self, t):
        return (-18.5, -33.0, 7.2), (-3.3, -8.6, 2.5), 26, 8, 34


class S10(Base):
    """The generator by its own fire, at night; one otter before it, only an outline."""
    fog = (0.0010, 0.0012, 0.0018)
    wind = (0.020, 2.0, 1.4, 4.0, 40, 0.4, 0.2)
    haze, exposure, sky = 0.17, 1.9, ((0.0011, 0.0016, 0.0027), (0.0003, 0.0005, 0.0010))

    def build(self):
        self.looks()
        self.module(0)
        self.walls(south=False)
        self.heart(900, 0.75)
        thing(self.models, 'lever', self.spot(6.6, 5.4), 0.3, self.game)
        thing(self.models, 'step', self.spot(7, 1), 0, self.game)
        for i, (k, x, y) in enumerate((('steel0', 1.2, 1.1), ('steel1', 2.2, 1.0), ('stone1', 6.9, 2.6), ('stone2', 7.0, 6.6))):
            thing(self.models, k, self.spot(x, y), i * 1.57, self.goods)
        fur = plain('fur', (0.012, 0.010, 0.008), 0.95, 0, 80, 0.003, 0.1)
        x, y = 1.05, 5.25
        thing(self.models, 'otter-idle', self.spot(x, y), math.atan2(-(4 - y), 3.4 - x) + 0.12, fur, scale=0.78)
        self.moon(0.16, turn=(-48, -28, 0))
        # Cables along the floor and up the wall
        s = Solids()
        for k in range(3):
            a, b = np.array(self.spot(5.4, 3.0 - .1 * k, .05)), np.array(self.spot(7.35, 1.6 - .12 * k, .05))
            s.tube([*np.array([a + (b - a) * t + [0, .18 * math.sin(t * 5 + k), 0] for t in np.linspace(0, 1, 20)]), b + [.12, 0, .3], b + [.13, 0, 2.2]], 0.045, 10)
        s.done('cables', plain('rubber', (0.016, 0.0155, 0.015), 0.7))

    def camera(self, t):
        return (-1.3 * TILE, -7.7 * TILE, self.FLOOR + 2.0), (3.6 * TILE, -3.2 * TILE, self.FLOOR + 1.75), 30, 2.4, 9.0


shots.SHOTS.update({f's{i}': c for i, c in enumerate((S1, S2, S3, S4, S5, S6, S7, S8, S9, S10), 1)})

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    for k, v in dict(models=None, work=None, air=None, shot='s1', width=960, samples=24, noise=0.05, step=1).items():
        p.add_argument('--' + k, default=v, type=type(v) if v is not None else str)
    a = p.parse_args()
    a.blur, a.again, a.only = False, True, ''
    if a.shot == 'statues':
        statues(a.models)
        sys.exit()
    stage = Stage(a)
    compose, over = picture.compose, getattr(stage.shot, 'over', None)

    def painted(L, lib, seed, **k):
        img = compose(L, lib, seed, linear=True)
        return picture.develop(over(img) if over else img, float(L['exposure']), seed)
    picture.compose = painted
    stage.run(0, 0)
