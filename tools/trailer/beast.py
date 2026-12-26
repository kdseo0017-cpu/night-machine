"""The monsters for a near view. From above they are slabs of broken stone on hooked claws; from a man's height that is a heap
of rock. So the same stuff is put up as a body that is read from its outline: high hunched shoulders, a head carried low in
front of them, elbows that stand out, long hooked forelimbs, broken blades along the back. It moves as in the game: it stands,
snaps, stands. An interpretation for the trial, not a decided design."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from kit import Solids, empty
from place import Horde, relief

V = lambda *p: np.array(p, float)


def hull(points):
    """Corners of the triangles round some points."""
    bm = bmesh.new()
    for p in points:
        bm.verts.new(tuple(p))
    bmesh.ops.convex_hull(bm, input=bm.verts)
    out = np.array([[v.co[:] for v in f.verts] for f in bm.faces if len(f.verts) == 3])
    bm.free()
    return out.reshape(-1, 3)


def lump(rng, c, r, n=15):
    d = rng.normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    return hull(c + d * r * rng.uniform(0.86, 1.12, (n, 1)))


def bone(rng, pts, radii, n=5):
    """A limb of broken stone along two or three points, each stretch a shard of its own."""
    out = []
    for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:]):
        w = (b - a) / np.linalg.norm(b - a)
        u = np.cross(w, V(0.3, 0.2, 1))
        u /= np.linalg.norm(u)
        v = np.cross(w, u)
        ring = lambda c, r, o: [c + (u * math.cos(t) + v * math.sin(t)) * r * rng.uniform(0.78, 1.2) for t in o + np.arange(n) * 2 * math.pi / n]
        o = rng.uniform(0, 6)
        out.append(hull([*ring(a - w * ra * 0.35, ra * 0.8, o), *ring(a + (b - a) * 0.3, max(ra, rb) * 1.12, o + 0.3), *ring(b, rb, o)]))
    return np.concatenate(out)


def blade(rng, a, m, tip, r):
    """A broken blade that bends once and ends in a point."""
    return bone(rng, [a, m, tip], [r, r * 0.62, 0.006], 4)


class Beast(Horde):
    """Bodies are made once for each kind (0..4) and stood up as often as they are wanted."""
    KINDS = [  # height, breadth, length of the arms left and right, thickness of the arms left and right, blades
        (1.00, 1.00, 1.00, 1.05, 1.0, 1.15, 4), (1.22, 0.90, 1.12, 0.98, 0.85, 0.9, 3), (0.80, 1.12, 0.95, 1.0, 1.1, 1.45, 5), (1.08, 0.86, 1.0, 1.15, 0.8, 1.0, 5), (0.90, 0.95, 1.05, 0.9, 0.9, 0.75, 3)]

    def make(self, kind):
        if kind in self.made:
            return self.made[kind]
        tall, broad, la, ra, ta, tb, blades = self.KINDS[kind]
        rng = np.random.default_rng(300 + kind)
        S = V(1, broad, tall)
        P = {}  # name: (parent, pivot, mesh corners, how rough)
        body = [lump(rng, V(0.16, 0, 1.10) * S, V(0.33, 0.43, 0.29) * S, 16), lump(rng, V(-0.16, 0.05, 0.98) * S, V(0.36, 0.33, 0.26) * S), lump(rng, V(-0.50, 0, 0.76) * S, V(0.28, 0.23, 0.20) * S, 13)]
        for i in range(blades):
            u = i / max(1, blades - 1)
            x, y, L = 0.22 - 0.72 * u, rng.uniform(-0.2, 0.2), rng.uniform(0.24, 0.46) * (1 - 0.4 * u)
            z = 1.32 - 0.42 * u ** 1.4
            body.append((blade(rng, V(x, y, z - 0.08) * S, V(x - 0.10, y * 1.25, z + L * 0.55) * S, V(x - 0.34 * L / 0.4, y * 1.3 + rng.uniform(-.05, .05), z + L * 0.95) * S, 0.075), 0.22))
        P['body'] = (None, V(-0.1, 0, 0.7) * S, body, 0.75)
        neck = V(0.40, 0, (1.20, 1.27, 1.10, 1.16, 1.24)[kind]) * S
        o = neck + V(0.02, 0, -0.02)
        skull = hull([o + p for p in (V(-0.10, 0.12, 0.10), V(-0.10, -0.13, 0.08), V(-0.08, 0.10, -0.10), V(-0.08, -0.10, -0.11), V(0.20, 0.135, 0.075), V(0.21, -0.125, 0.085), V(0.14, 0.02, 0.15), V(0.44, 0.045, -0.07), V(0.45, -0.05, -0.06), V(0.38, 0.055, -0.125), V(0.38, -0.05, -0.13), V(0.12, 0.10, -0.09), V(0.12, -0.10, -0.09))])
        brow = [hull([o + V(x, s * y, z) for x, y, z in ((0.02, 0.05, 0.13), (0.02, 0.19, 0.12), (0.27, 0.03, 0.085), (0.29, 0.155, 0.075), (0.10, 0.06, 0.19), (0.05, 0.20, 0.16), (0.24, 0.13, 0.115))]) for s in (-1, 1)]
        jaw = [hull([o + p for p in (V(0.0, 0.09, -0.15), V(0.0, -0.09, -0.15), V(0.04, 0.07, -0.21), V(0.04, -0.07, -0.21), V(0.34, 0.04, -0.235), V(0.34, -0.04, -0.23), V(0.36, 0.0, -0.19))])]
        crest = [blade(rng, o + V(-0.02, s * 0.12, 0.10), o + V(-0.16, s * 0.21, 0.23), o + V(-0.33, s * 0.24, 0.27 + 0.08 * rng.random()), 0.05) for s in (-1, 1)]
        P['head'] = ('body', neck, [skull, *brow, *jaw, *crest], 0.35)
        self.eyes_at = [o + V(0.245, s * 0.098, 0.045) for s in (-1, 1)]
        for n, s, L, T in (('l', 1, la, ta), ('r', -1, ra, tb)):
            sh, el, wr = V(0.20, s * 0.36, 1.12) * S, V(0.10, s * 0.76 * L, 1.20 * L ** 0.5) * S, V(0.52, s * 0.66 * L, 0.26 * S[2])
            P['up' + n] = ('body', sh, [bone(rng, [sh, el], [0.20 * T, 0.085 * T])], 0.5)
            hook = [bone(rng, [el, wr], [0.125 * T, 0.055 * T])]
            for k in (-1, 0, 1):
                root = wr + V(0.0, 0.05 * k, 0.03)
                hook.append(blade(rng, root, wr + V(0.15, 0.085 * k, -0.02), V(wr[0] + 0.27 + 0.03 * (k == 0), wr[1] + 0.13 * k, 0.005), 0.042 * T ** 0.5))
            hook.append(blade(rng, el + V(0.02, 0, -0.03), el + V(-0.09, s * 0.05, 0.07), el + V(-0.22, s * 0.08, 0.12), 0.05))  # the elbow ends in a spur
            P['low' + n] = ('up' + n, el, hook, 0.3)
            hip, kn, ft = V(-0.46, s * 0.17, 0.76) * S, V(-0.30, s * 0.46, 0.60) * S, V(-0.66, s * 0.43, 0.10)
            P['leg' + n] = ('body', hip, [bone(rng, [hip, kn], [0.16, 0.075])], 0.45)
            P['shin' + n] = ('leg' + n, kn, [bone(rng, [kn, ft], [0.095, 0.042]), blade(rng, ft, ft + V(0.10, 0.03, 0.0), V(ft[0] + 0.24, ft[1] + 0.05, 0.0), 0.04), blade(rng, ft, ft + V(0.09, -0.05, 0.0), V(ft[0] + 0.19, ft[1] - 0.10, 0.0), 0.035)], 0.3)
        parts = {}
        for k, (name, (parent, pivot, shards, rough)) in enumerate(P.items()):
            parts[name] = parent, pivot, [self.shard(c, 40 * kind + 5 * k + j, r, 0.020 if r > 0.6 else 0.011) for j, (c, r) in enumerate(q if isinstance(q, tuple) else (q, rough) for q in shards)]
        self.made[kind] = parts, list(self.eyes_at)
        return self.made[kind]

    def put(self, kind, act, at, face, size=1.0, gaze=5.0, front=False, look=None, seed=1):
        """`act`: 'wait', 'stalk' (goes slowly) or 'rear' (stands up on its hind legs). `look`: (second, angle): it snaps its
        head round over the shoulder; seconds below 0 = it looks there from the beginning."""
        parts, eyes = self.make(kind)
        objects = {}
        for name, (_, _, meshes) in parts.items():
            for me in meshes:
                o = bpy.data.objects.new('beast-' + name, me)
                bpy.context.collection.objects.link(o)
                objects.setdefault(name, []).append(o)
        rng, e = np.random.default_rng(seed + 50), Solids()
        for c in eyes:  # a crack or two under the brow, behind which it burns
            for k in range(2):
                p = c + V(0.012, 0, -0.014 * k) + rng.normal(0, 0.003, 3)
                L, d = 0.030 - 0.010 * k, V(0.5, np.sign(c[1]) * 0.55, 0.32)
                d /= np.linalg.norm(d)
                e.tube([p - d * L, p - d * L * 0.3, p + d * L * 0.4, p + d * L], [0.002, 0.0085 - 0.003 * k, 0.007 - 0.003 * k, 0.002], 6)
        o = e.done('beast-eyes', self.eye)
        o['gaze'] = float(gaze)
        objects['head'].append(o)
        for os in objects.values():
            for o in os:
                o.rotation_mode = 'QUATERNION'
                if front:
                    o['front'] = True
        self.all.append(dict(parts=parts, objects=objects, act=act, at=at, face=face, size=size, look=look, seed=seed))
        self.move(self.all[-1], 0)

    light = None  # (where it is, when they begin to see it)
    blow = None  # (where the line starts, its direction, when)

    def move(self, b, frame):
        t, act, seed = frame / 24, b['act'], b['seed']
        h = lambda n, k: float(np.random.default_rng([seed, int(n) + 99, k]).random()) - 0.5
        since = t - self.blow[2] if self.blow else -1
        if since > -0.3:  # before the shot everything holds its breath
            t = t - since - 0.3 + 0.04 * min(1, (since + 0.3) / 0.3)
        rate = {'wait': 1.1, 'stalk': 1.75, 'rear': 1.4}[act] * (1 + 0.4 * h(0, 1))
        beat = t * rate + 10 * (h(0, 2) + 0.5)
        n, u = math.floor(beat), beat % 1
        e = 1 - (1 - min(1, u / 0.34)) ** 3  # nearly all of the way at once, then still
        j = lambda k: h(n - 1, k) + (h(n, k) - h(n - 1, k)) * e
        breath = math.sin(t * 4.1 + seed * 2)
        R = {k: [0.0, 0.0, 0.0] for k in b['parts']}  # turns about x (roll), y (pitch: + is head down), z (yaw)
        go, up = 0.0, 0.012 * breath
        R['body'] = [0.10 * j(3), 0.05 * j(4) + 0.012 * breath, 0.16 * j(5)]
        R['head'] = [0.25 * j(6), 0.10 + 0.35 * j(7), 0.75 * j(8)]
        for s, k in (('l', 1), ('r', -1)):
            R['up' + s] = [k * 0.10 * j(10 + k), 0.12 * j(13 + k), 0]
            R['low' + s] = [0, 0.10 * j(16 + k), 0]
        if act == 'stalk':
            # One forelimb carries while the other is thrown forward; the weight falls on it, the shoulders sink over it, the
            # head follows late; the hind legs come after, out of step with the arms.
            step, ease = 0.24, lambda v: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, v)))
            go = step * (beat - 10 * (h(0, 2) + 0.5) - 0.85 * math.sin(2 * math.pi * u) / (2 * math.pi))
            fall = math.exp(-((u - 0.10) / 0.13) ** 2) + math.exp(-((u - 1.10) / 0.13) ** 2)
            planted = 1 if (n + 1) % 2 else -1  # the side that came down last
            hind = (beat - 0.38) % 1, math.floor(beat - 0.38)
            for s, k in (('l', 1), ('r', -1)):
                swing = (n + (k > 0)) % 2
                v = ease(u / 0.92)
                lift = math.sin(math.pi * min(1, u / 0.92)) if swing else 0
                R['up' + s] = [k * 0.32 * lift, (0.30 if swing else -0.30) * (0.5 - (v if swing else u)) * 1.0, 0]
                R['low' + s] = [0, -0.50 * lift + 0.10 * fall * (k == planted), 0]
                back = (hind[1] + (k > 0)) % 2
                R['leg' + s] = [0, (0.34 if back else -0.34) * (0.5 - (ease(hind[0]) if back else hind[0])), 0]
            R['body'] = [0.05 * h(0, 3) - planted * 0.075 * (fall - 0.4), 0.045 * fall + 0.012 * breath, planted * 0.06 * math.cos(math.pi * u)]
            late = math.exp(-((u - 0.26) / 0.15) ** 2)
            R['head'] = [0.05 * planted * late, 0.10 + 0.14 * late + 0.10 * h(0, 7), 0.25 * h(0, 8) + 0.05 * math.sin(beat * 1.9)]
            up -= 0.045 * fall
        if self.light and not b['look']:
            # Each turns to the light in its own time, slowly, and not all.
            q = min(1, max(0, (t - self.light[1] - 1.3 * (h(0, 30) + 0.5)) / 0.55))
            q = q * q * (3 - 2 * q) * (1.0 if h(0, 31) < 0.3 else 0.35)
            to = math.atan2(self.light[0][1] - b['at'][1], self.light[0][0] - b['at'][0]) - b['face']
            to = max(-0.95, min(0.95, (to + math.pi) % (2 * math.pi) - math.pi))
            R['head'] = [R['head'][0] * (1 - q), R['head'][1] * (1 - q) - 0.42 * q, R['head'][2] * (1 - q) + to * q]
        if act == 'rear':
            R['body'][1] -= 0.55
            R['head'][1] += 0.42
            for s, k in (('l', 1), ('r', -1)):
                R['up' + s] = [k * (0.25 + 0.25 * j(20 + k)), -0.35 + 0.4 * j(22 + k), 0]
                R['low' + s] = [0, -0.55 + 0.5 * j(24 + k), 0]
                R['leg' + s] = [0, 0.50, 0]
        lift = 0.0
        if b['look']:
            when, angle = b['look']
            k = min(1, max(0, (t - when) / 0.17))
            k = 1 - (1 - k) ** 3
            R['head'] = [R['head'][0] * (1 - k), R['head'][1] * (1 - k) + 0.12 * k, R['head'][2] * (1 - k) + angle * 0.74 * k + 0.05 * j(9)]
            R['body'][2] += angle * 0.16 * k
            lift = 0.17 * k
        thrown = Matrix.Identity(4)
        if since > 0:
            (ox, oy), (dx, dy), _ = self.blow
            px, py = b['at'][0] - ox, b['at'][1] - oy
            along, off = px * dx + py * dy, px * dy - py * dx
            away = 1 if off > 0 else -1
            q = math.exp(-(off / 2.9) ** 2) * (1 if along > 0 else math.exp(-(along / 2.5) ** 2))
            v = max(0.0, since - 0.012 * abs(off))
            limp = min(1, max(0, (v - 0.22 - 0.25 * (h(0, 50) + 0.5)) / 0.75)) * min(1, 1.5 * q)
            limp = limp * limp * (3 - 2 * limp)
            for s, k in (('l', 1), ('r', -1)):  # it is torn off its limbs, or ducks; then the thrown limbs lose their strength and fold
                w = (1 - math.exp(-9 * v)) * min(1, 1.5 * q + 0.25)
                R['up' + s] = [R['up' + s][0] + k * 0.75 * w * (0.6 + h(0, 40 + k)) * (1 - 0.8 * limp), R['up' + s][1] + 0.9 * w * h(0, 43 + k) + 0.55 * limp, 0]
                R['low' + s] = [0, R['low' + s][1] - 0.8 * w * (0.7 + h(0, 46 + k)) - 0.95 * limp, 0]
            R['head'] = [R['head'][0], R['head'][1] + 0.35 * w, R['head'][2] - 0.5 * w * h(0, 48)]
            up -= 0.16 * w * (1 - q)
            over = min(1.45, 2.3 * q) * (1 - math.exp(-(v / 0.24) ** 2)) + 0.05 * math.sin(v * 13) * math.exp(-3 * v) * q
            slide, rise = 2.6 * q * (1 - math.exp(-2.8 * v)), max(0.0, q * (3.4 * v - 6.5 * v * v)) + 0.33 * b['size'] * math.sin(over)
            side = (dy * away, -dx * away, 0)
            thrown = Matrix.Translation((side[0] * slide, side[1] * slide, rise)) @ Matrix.Translation((*b['at'], 0)) @ Matrix.Rotation(over, 4, (-side[1], side[0], 0)) @ Matrix.Translation((-b['at'][0], -b['at'][1], 0))
        c, s = math.cos(b['face']), math.sin(b['face'])
        x, y = b['at'][0] + c * go * b['size'], b['at'][1] + s * go * b['size']
        root = thrown @ Matrix.Translation((x, y, float(relief(np.array(x), np.array(y))) + up)) @ Matrix.Rotation(b['face'], 4, 'Z') @ Matrix.Scale(b['size'], 4)
        done = {}
        for name, (parent, pivot, _) in b['parts'].items():
            p = Matrix.Translation(pivot)
            turn = Matrix.Rotation(R[name][2], 4, 'Z') @ Matrix.Rotation(R[name][1], 4, 'Y') @ Matrix.Rotation(R[name][0], 4, 'X')
            m = (done[parent] if parent else root) @ p @ turn @ p.inverted()
            if name == 'head':
                m = Matrix.Translation((0, 0, lift * b['size'])) @ m
            done[name] = m
            for o in b['objects'][name]:
                o.matrix_basis = m

    def moving(self):
        return [o for b in self.all for os in b['objects'].values() for o in os]
