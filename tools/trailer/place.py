"""The place: the concrete wall, the desert floor, stones, monsters, lamps. The wall runs along x with its face at y = 0,
the desert lies on the side of negative y, the ground at z = 0."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

from kit import TILE, WALL_TOP, Shader, Solids, bezier, empty, fbm, grid, linear, load, mesh, soften, to_blender, vnoise

FORM = 2.4 * TILE  # so long is one form of the poured wall, as in concrete.js


# ---- the wall

def concrete():
    """Poured concrete, light grey and matt: cloudy tone, tiny blow holes, runs of dirt from the crown, sand on its foot."""
    s = Shader('concrete')
    p, runs = s.at(), s.at((3.2, 3.2, 0.16))
    big, mid, fine = s.noise(p, 0.55, 5), s.noise(p, 3.1, 8, 0.6), s.noise(p, 75, 5, 0.7)
    col = s.mix(s.ramp(s.add(s.mul(big, 0.55), s.mul(mid, 0.45)), 0.32, 0.68), (0.115, 0.112, 0.105), (0.255, 0.248, 0.232))
    col = s.scale(col, s.ramp(fine, 0.2, 0.8, 0.86, 1.1))
    z = s.height()
    run = s.mul(s.ramp(s.noise(runs, 1.5, 6, 0.62), 0.48, 0.68), s.ramp(z, 0.3, WALL_TOP, 0.25, 1.0))
    col = s.mix(s.mul(run, 0.62), col, (0.040, 0.036, 0.031))
    raw = s.node('Attribute', attribute_name='raw').outputs['Fac']
    col = s.mix(raw, col, s.mix(s.ramp(s.noise(p, 21, 6, 0.7), 0.35, 0.65), (0.17, 0.160, 0.145), (0.36, 0.345, 0.315)))
    foot = s.ramp(s.add(z, s.mul(s.sub(mid, 0.5), 0.9)), 0.75, 0.05)
    lie = s.math('MAXIMUM', s.mul(foot, 0.75), s.mul(s.ramp(s.up(), 0.5, 0.95), s.ramp(mid, 0.38, 0.6)))
    col = s.mix(lie, col, (0.215, 0.150, 0.095))
    holes = s.ramp(s.cells(p, 34), 0.03, 0.10)
    h = s.add(s.add(s.mul(fine, 0.25), s.mul(mid, 0.5)), s.mul(s.lerp(s.ramp(s.noise(p, 9, 2), 0.5, 0.62), 1.0, holes), 0.8))
    return s.out(col, s.ramp(mid, 0.2, 0.8, 0.82, 0.97), 0, s.bump(h, 0.0028, 0.9), 0.35)


BLOCK = 0.26, 0.20  # how far it stands before the wall, and above it


def wall(x0=-14, x1=30, hits=((-3.7, 1.35, 0.42), (4.7, 0.9, 0.36), (-8.8, 1.5, 0.5))):
    """hits: (x, height, radius) of places where the horde has broken the concrete open down to its bars."""
    mat = concrete()
    step = 0.018
    xs = np.arange(x0, x1, step)
    # Up the face, round the chamfer, over the crown to the back.
    c = 0.115
    line = [(0, z) for z in np.arange(-0.15, WALL_TOP - c, step)] + [(c * t, WALL_TOP - c + c * t) for t in np.linspace(0, 1, 9)] + [(y, WALL_TOP) for y in np.linspace(c + 0.03, TILE - 0.06, 82)] + [(TILE - 0.06 + 0.06 * t, WALL_TOP - 0.06 * t) for t in np.linspace(0.2, 1, 4)] + [(TILE, z) for z in np.linspace(WALL_TOP - 0.3, 0.5, 4)]
    line = np.array(line)
    X, L = np.meshgrid(xs, np.arange(len(line)))
    Y, Z = line[L, 0], line[L, 1]
    P = np.stack([X, Y, Z], -1)
    n = np.where((L < len(line) - 99)[..., None], np.array([0, -1.0, 0]), np.array([0, 0, 1.0]))
    chamfer = (L >= len(line) - 99) & (L < len(line) - 90)
    n[chamfer] = np.array([0, -0.707, 0.707])
    h = 0.012 * (fbm(P * 0.8, 3, 3) - 0.5) + 0.003 * (fbm(P * 7, 3, 5) - 0.5)
    face = n[..., 1] < -0.9
    # It was poured in two lifts; between the forms one can just make out an edge.
    h += face * 0.006 * np.exp(-((Z - 0.475 * TILE - 0.62) / 0.009) ** 2) * (0.4 + fbm(P * 5, 3, 8))
    k = np.abs((X + 1.3) % FORM - FORM / 2)
    h += face * 0.005 * np.exp(-((k - FORM / 2) / 0.008) ** 2)
    # The holes of the ties, plugged a little deep.
    for hz in (0.62, 1.62):
        tx = (X + 1.3 + FORM / 8) % (FORM / 4) - FORM / 8
        d = np.hypot(tx, Z - hz)
        h -= face * 0.014 * (1 - np.clip((d - 0.014) / 0.006, 0, 1))
    # Broken edges along the crown, and places struck open.
    raw = np.zeros_like(h)
    edge = np.exp(-(((Y - c / 2) ** 2 + (Z - WALL_TOP + c / 2) ** 2) / 0.10 ** 2))
    bite = np.clip((fbm(P * np.array([1.4, 3, 3]), 5, 21) - 0.56) / 0.05, 0, 1) * edge
    h -= bite * (0.018 + 0.030 * fbm(P * 16, 3, 22, ridged=True))
    raw = np.maximum(raw, bite)
    for i, (hx, hz, r) in enumerate(hits):
        ragged = 1.15 * (fbm(P * 2.1, 6, 30 + i, 0.62) - 0.5) + 0.35 * (fbm(P * 11, 4, 34 + i, 0.6) - 0.5)
        d = np.hypot((X - hx) * (1.0 - 0.3 * (i % 2)), (Z - hz) * (1.05 + 0.4 * (i % 3))) / r + ragged
        m = np.clip((0.62 - d) / 0.34, 0, 1) * face
        steps = np.round(m * 3 + 0.8 * (fbm(P * 5, 3, 37 + i) - 0.5)) / 3
        deep = np.clip(0.45 * m + 0.55 * steps, 0, 1) * (m > 0)
        h -= deep * (0.034 + 0.022 * fbm(P * 9, 5, 40 + i, 0.62, True))
        raw = np.maximum(raw, np.clip(m * 5, 0, 1))
        # claws have scored it round about: in threes, each at its own slant, breaking off and starting again
        rng = np.random.default_rng(90 + i)
        for j in range(5):
            cx, cz, a, L = hx + rng.normal(0, r * 1.3), hz + rng.normal(0.1, 0.35), -math.pi / 2 + rng.normal(0, 0.45), rng.uniform(0.16, 0.42)
            for c in range(3):
                ox, oz = cx + (c - 1) * 0.085 + rng.normal(0, 0.012), cz + rng.normal(0, 0.05)
                u = (X - ox) * math.cos(a) + (Z - oz) * math.sin(a)
                v = -(X - ox) * math.sin(a) + (Z - oz) * math.cos(a) + 0.05 * u * u + 0.012 * (fbm(P * 8, 2, 95) - 0.5)
                g = np.exp(-(v / 0.0075) ** 2) * np.clip(1.2 * (1 - (u / L) ** 2), 0, 1) * np.clip((fbm(P * 13, 2, 97 + c) - 0.32) * 5, 0, 1) * face
                h -= 0.008 * g
                raw = np.maximum(raw, 0.8 * g)
    P = P + n * h[..., None]
    # The block that carries the gun, two tiles broad, stands a hand's breadth before the wall and above it.
    out = np.clip((TILE - np.abs(X)) / 0.035, 0, 1)
    P[..., 1] -= BLOCK[0] * out * np.clip(1 - Y / 0.8, 0, 1)
    P[..., 2] += BLOCK[1] * out * np.clip((Z - 0.4) / (WALL_TOP - c - 0.4), 0, 1)
    nu, nv = len(xs), len(line)
    o = mesh('wall', P.reshape(-1, 3), grid(nu, nv), mat, True)
    o.data.attributes.new('raw', 'FLOAT', 'POINT').data.foreach_set('value', raw.astype(np.float32).ravel())
    # The block under the gun, two tiles by three, and the deck behind the wall.
    b = Solids()
    b.box((0, TILE * 1.98, (WALL_TOP + BLOCK[1]) / 2), (TILE * 2.0, TILE * 2.0, WALL_TOP + BLOCK[1] - 0.004), None, 0.05)
    b.done('block', mat, None, 30)
    f = Solids()
    for i in range(-3, 8):
        for j in range(5):
            f.box((i * 3.8 + 0.4, TILE + 1.9 + j * 3.8, 0.5), (3.78, 3.78, 0.2), None, 0.012)
    f.done('deck-floor', mat, None, 30)
    # The bars in the open places.
    s = Shader('rebar')
    p = s.at()
    a = s.noise(p, 30, 6, 0.7)
    rust = s.out(s.mix(a, (0.030, 0.012, 0.006), (0.14, 0.055, 0.022)), 0.88, 0.1, s.bump(s.add(a, s.mul(s.ramp(s.node('TexWave', {'Vector': p, 'Scale': 14}).outputs[0], 0.6, 0.9), 0.5)), 0.003))
    bars, rng = Solids(), np.random.default_rng(3)
    for hx, hz, r in hits:
        for q in np.arange(-0.6, 0.61, 0.24):
            if abs(q) < r * 0.75:
                b = rng.uniform(-0.05, 0.03)
                bars.tube([(hx + t * r * 1.3, 0.034 + b * 0.5 * (1 - t * t) + 0.01 * math.sin(t * 5 + q), hz + q * 0.9 + 0.02 * t) for t in np.linspace(-1, 1, 14)], 0.0085, 8)
                bars.tube([(hx + q, 0.048 + b * 0.5 * (1 - t * t), hz + t * r) for t in np.linspace(-1, 1, 14)], 0.0085, 8)
    bars.done('bars', rust)
    return o


# ---- the desert

def relief(x, y):
    """Height of the ground at a place."""
    p = np.stack([x, y, np.zeros_like(x)], -1)
    h = 0.55 * (fbm(p * 0.10, 3, 50) - 0.5) + 0.16 * (fbm(p * 0.55, 4, 51) - 0.5)
    h = h * np.clip(-y / 5, 0.12, 1)
    # Sand has blown up against the foot of the wall.
    h = h + 0.30 * np.exp(-np.clip(-y, 0, None) / 0.55) * (0.35 + 0.9 * fbm(np.stack([x * 0.45, y * 0 + 3, y * 0], -1), 3, 53))
    # Trodden: a field of claw marks and heaps, stronger near the wall.
    h = h + 0.075 * (fbm(p * 2.6, 5, 54, 0.55) - 0.5)
    w = p * np.array([1.0, 2.1, 1]) + 0.5 * fbm(p * 0.8, 3, 55)[..., None]
    h = h + 0.018 * (fbm(w * 3.3, 3, 56, 0.45, True) - 0.5)
    return h


def sand():
    s = Shader('sand')
    p = s.at()
    big, mid, fine, grain = s.noise(p, 0.5, 5), s.noise(p, 4, 7, 0.62), s.noise(p, 60, 6, 0.7), s.noise(p, 420, 3, 0.7)
    col = s.mix(s.ramp(s.add(s.mul(big, 0.5), s.mul(mid, 0.5)), 0.33, 0.67), (0.125, 0.078, 0.044), (0.29, 0.195, 0.118))
    col = s.scale(col, s.mul(s.ramp(fine, 0.2, 0.8, 0.72, 1.2), s.ramp(grain, 0.25, 0.75, 0.7, 1.3)))
    h = s.add(s.mul(mid, 0.6), s.add(s.mul(fine, 0.42), s.mul(grain, 0.09)))
    return s.out(col, 0.95, 0, s.bump(h, 0.022, 0.85), 0.25)


def ground(eye, far=70, fine=900):
    """One sheet, closest where the camera stands."""
    ex, ey = eye
    t = np.linspace(-1, 1, fine)
    spread = lambda e, lo, hi: np.where(t < 0, e + (lo - e) * np.abs(t) ** 2.3, e + (hi - e) * np.abs(t) ** 2.3)
    xs, ys = spread(ex, -far, far), spread(ey, -far, 0.35)
    X, Y = np.meshgrid(xs, ys)
    return mesh('ground', np.stack([X, Y, relief(X, Y)], -1).reshape(-1, 3), grid(fine, fine), sand(), True)


def boulder(seed, detail=3, sharp=0.55):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    v = np.array([p.co[:] for p in bm.verts])
    rng = np.random.default_rng(seed)
    # Cut by a few planes: broken, not rolled.
    for _ in range(11):
        n = rng.normal(size=3)
        n /= np.linalg.norm(n)
        d = rng.uniform(0.55, 0.9)
        over = np.clip(v @ n - d, 0, None)
        v = v - n * over[:, None] * (0.75 + 0.25 * sharp)
    v *= 1 + 0.16 * (fbm(v * 2.1 + seed, 4, seed)[:, None] - 0.5)
    v *= rng.uniform([0.8, 0.6, 0.45], [1.2, 1.0, 0.8])
    f = np.array([[q.index for q in p.verts] for p in bm.faces])
    bm.free()
    return v, f


def stone_look(name, dark, light, dusty=0.8):
    s = Shader(name)
    p = s.at()
    big, mid, fine = s.noise(p, 1.7, 5), s.noise(p, 8, 8, 0.65), s.noise(p, 70, 5, 0.7)
    col = s.mix(s.ramp(s.add(s.mul(big, 0.4), s.mul(mid, 0.6)), 0.3, 0.7), dark, light)
    col = s.scale(col, s.ramp(fine, 0.2, 0.8, 0.7, 1.25))
    lie = s.mul(s.ramp(s.up(), 0.3, 0.95), s.ramp(mid, 0.35, 0.6))
    col = s.mix(s.mul(lie, dusty), col, (0.17, 0.115, 0.07))
    return s.out(col, 0.9, 0, s.bump(s.add(s.mul(mid, 0.8), s.mul(fine, 0.3)), 0.012, 0.9), 0.3)


def stones(eye, count=5200, seed=5, keep=lambda x, y: True):
    """Stones of all sizes, many small and few large, in patches; one mesh."""
    rng = np.random.default_rng(seed)
    kinds = [boulder(i, 2) for i in range(14)]
    V, F, n = [], [], 0
    for i in range(count):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0, 1) ** 1.7 * 26 + 0.45
        x, y = eye[0] + math.cos(a) * d, eye[1] + math.sin(a) * d
        if y > -0.1 or not keep(x, y):
            continue
        if fbm(np.array([x * 0.7, y * 0.7, 0]), 3, 60) < 0.42 + 0.12 * rng.random():
            continue
        r = min(0.30, 0.009 * (1 - rng.random()) ** -0.62)
        if d < 1.6:
            r = min(r, 0.05)
        v, f = kinds[rng.integers(len(kinds))]
        q = rng.uniform(0, 2 * math.pi)
        R = np.array([[math.cos(q), -math.sin(q), 0], [math.sin(q), math.cos(q), 0], [0, 0, 1]])
        V.append(v @ R.T * r + np.array([x, y, float(relief(np.array(x), np.array(y))) + r * 0.12]))
        F.append(f + n)
        n += len(v)
    o = mesh('stones', np.concatenate(V), np.concatenate(F), stone_look('stones', (0.055, 0.042, 0.032), (0.19, 0.145, 0.105)))
    soften(o, 38)
    return o


# ---- the horde

def hide():
    """The monsters' stone: nearly black, dull; pale where an edge has chipped; sand in its hollows."""
    s = Shader('monster-stone')
    p = s.at()
    big, mid, fine = s.noise(p, 2.2, 5), s.noise(p, 11, 9, 0.68), s.noise(p, 85, 5, 0.7)
    point = s.node('NewGeometry').outputs['Pointiness']
    col = s.mix(s.ramp(s.add(s.mul(big, 0.5), s.mul(mid, 0.5)), 0.3, 0.7), (0.005, 0.0046, 0.0045), (0.034, 0.030, 0.028))
    col = s.mix(s.mul(s.ramp(point, 0.53, 0.62), s.ramp(mid, 0.4, 0.6)), col, (0.050, 0.046, 0.043))
    lie = s.mul(s.ramp(s.up(), 0.35, 0.95), s.ramp(mid, 0.4, 0.62))
    col = s.mix(s.mul(lie, 0.3), col, (0.045, 0.032, 0.022))
    veins = s.ramp(s.cells(p, 7, 'DISTANCE_TO_EDGE'), 0.0, 0.035)
    deep = s.mul(s.ramp(point, 0.40, 0.52, 0.12, 1.0), s.mul(s.ramp(mid, 0.34, 0.58, 0.25, 1.0), s.ramp(veins, 0, 1, 0.4, 1.0)))  # cracks and hollows hold no light
    col = s.scale(col, deep)
    h = s.add(s.add(s.mul(mid, 0.8), s.mul(fine, 0.28)), s.mul(veins, 0.35))
    return s.out(col, s.ramp(s.add(s.mul(mid, 0.5), s.mul(big, 0.5)), 0.35, 0.65, 0.42, 0.85), 0, s.bump(h, 0.014, 1.0), s.mul(deep, 0.30))


class Horde:
    def __init__(self, folder, fineness=0.020):
        self.folder, self.fine, self.hide, self.made = folder, fineness, hide(), {}
        self.all = []
        s = Shader('monster-eye')
        e = s.node('Attribute', attribute_name='gaze', attribute_type='OBJECT').outputs['Fac']
        n = s.noise(s.at(), 40, 4, 0.7)
        s.shine(s.mix(s.ramp(n, 0.3, 0.7), (1.0, 0.030, 0.006), (1.0, 0.085, 0.02)), s.mul(e, s.ramp(n, 0.25, 0.7, 0.5, 1.3)))
        self.eye = s.mat

    def body(self, name):
        """The game's broken shards, each melted into one stone and then weathered: planes, chips, pits. They stay apart,
        so that they can move against each other as in the game."""
        if name in self.made:
            return self.made[name]
        d = load(self.folder, name)
        A, tri = d['attributes'], d['index']
        bone, p = A['aBone'][:, 0].astype(int), to_blender(A['position'])
        names, parts, eyes = [b['name'] for b in d['bones']], [], None
        for b in sorted(set(bone[tri[:, 0]])):
            t = tri[bone[tri[:, 0]] == b]
            if names[b] == 'eyes':
                eyes = b, p[t].reshape(-1, 3)
                continue
            parts.append((b, self.shard(p[t].reshape(-1, 3), len(parts) + 20 * len(self.made))))
        self.made[name] = parts, eyes, {k: np.array(v) for k, v in d['poses'].items()}
        return self.made[name]

    def shard(self, corners, seed, rough=1.0, fine=None):
        o = mesh('raw', corners, np.arange(len(corners)).reshape(-1, 3))
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        bmesh.ops.holes_fill(bm, edges=bm.edges, sides=0)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
        r = o.modifiers.new('one', 'REMESH')
        r.mode, r.voxel_size = 'VOXEL', fine or self.fine
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        n = len(me.vertices)
        v, nn = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', v)
        me.vertices.foreach_get('normal', nn)
        v, nn = v.reshape(-1, 3), nn.reshape(-1, 3)
        # Broken, not rolled: every lump of it ends in planes of its own, a little tilted and set back against the next.
        rng = np.random.default_rng(seed + 11)
        area = max(0.05, sum(f.area for f in me.polygons))
        for size, deep in ((0.26 * rough ** 0.5, 0.034 * rough), (0.11 * rough ** 0.5, 0.013 * rough)):
            k = min(n, int(1.6 * area / size ** 2) + 4)
            seeds = v[rng.choice(n, k, replace=False)] + rng.normal(0, size * 0.3, (k, 3))
            t = KDTree(k)
            for i, c in enumerate(seeds):
                t.insert(c, i)
            t.balance()
            warp = v + size * 0.55 * np.stack([fbm(v * 0.9 / size + 9 * i + seed, 3, 75 + i) - 0.5 for i in range(3)], -1)
            near = np.fromiter((t.find(c)[1] for c in warp), int, n)
            mean, mid, count = np.zeros((k, 3)), np.zeros((k, 3)), np.zeros(k)
            np.add.at(mean, near, nn)
            np.add.at(mid, near, v)
            np.add.at(count, near, 1)
            mean /= np.linalg.norm(mean, axis=1)[:, None] + 1e-9
            mean += rng.normal(0, 0.16, mean.shape)
            mean /= np.linalg.norm(mean, axis=1)[:, None]
            mid /= np.maximum(count, 1)[:, None]
            off = ((v - mid[near]) * mean[near]).sum(1) + rng.uniform(0, deep, k)[near]
            v = v - mean[near] * np.clip(off * 0.8, -deep, deep * 1.6)[:, None]
        q = v + 3.7 * seed
        v = v + nn * (0.035 * rough * (fbm(q * 7, 4, 71, 0.6, True) - 0.5))[:, None]
        me.vertices.foreach_set('co', v.astype(np.float32).ravel())
        me.materials.append(self.hide)
        o = bpy.data.objects.new('tmp', me)
        soften(o, 33)
        bpy.data.objects.remove(o)
        return me

    def put(self, name, act, at, face, size=1.0, gaze=0.0, start=0, front=False, turns=None):
        """`act`: 'wait', 'walk' or 'push' and 1 or 2. `face`: where it goes, radians about z. `gaze`: how strongly its eyes
        shine. `start`: at which picture of its movement it begins. `turns`: (second, by how far) it snaps round to one side."""
        parts, eyes, poses = self.body(name)
        root = empty('monster')
        root['at'], root['face'], root['size'] = at, face, size
        moving = []
        for b, me in parts:
            o = bpy.data.objects.new('shard', me)
            bpy.context.collection.objects.link(o)
            moving.append((b, o))
        if eyes and gaze > 0:
            # Each eye is a crack or two in the stone behind which it burns, not a lamp.
            e, rng = Solids(), np.random.default_rng(int(abs(at[0] * 97 + at[1] * 31) * 10))
            b, corners = eyes
            mids = corners.reshape(-1, 3, 3).mean(1)
            for part in (mids[: len(mids) // 2], mids[len(mids) // 2:]):
                c = part.mean(0) + np.array([0.045, 0, 0.012])
                for k in range(2):
                    p = c + np.array([0, 0, 0.012 * (k - 0.5)]) + rng.normal(0, 0.004, 3)
                    d = rng.normal(0, 1, 3) * np.array([0.1, 0.1, 0.25]) + np.array([0, 1, 0])
                    d /= np.linalg.norm(d)
                    L = rng.uniform(0.018, 0.04)
                    e.tube([p - d * L, p - d * L * 0.3 + rng.normal(0, 0.004, 3), p + d * L * 0.4 + rng.normal(0, 0.004, 3), p + d * L], [0.002, 0.0075, 0.006, 0.002], 6)
            o = e.done('monster-eyes', self.eye)
            o['gaze'] = float(gaze)
            moving.append((b, o))
        for _, o in moving:
            o.rotation_mode = 'QUATERNION'
            if front:
                o['front'] = True
        self.all.append((root, moving, poses[act], start, turns))
        self.move(self.all[-1], 0)
        return root

    def move(self, one, frame):
        root, moving, pose, start, turns = one
        row = pose[min(len(pose) - 1, max(0, start + frame))]
        whole = np.array(row[:16]).reshape(4, 4).T
        (x, y), size = root['at'], root['size']
        face = root['face']
        if turns:  # not smoothly: two starts, and then it stares
            k = frame / 24 - turns[0]
            face += turns[1] * (0.35 * (1 - min(1, max(0, 1 - k / 0.12)) ** 3) + 0.65 * (1 - min(1, max(0, 1 - (k - 0.45) / 0.16)) ** 3))
        turn = np.eye(4)
        c, s = math.cos(face) * size, math.sin(face) * size
        turn[:3, :3] = [[c, -s, 0], [s, c, 0], [0, 0, size]]
        turn[:2, 3] = x, y
        on = turn @ AXES @ np.array([whole[0, 3], 0, whole[2, 3], 1])
        turn[2, 3] = float(relief(np.array(on[0]), np.array(on[1]))) - 0.02
        for b, o in moving:
            m = np.eye(4)
            m[:3] = np.array(row[16 + 12 * b: 28 + 12 * b]).reshape(3, 4)
            o.matrix_basis = Matrix(turn @ AXES @ whole @ m @ np.linalg.inv(AXES))

    def moving(self):
        return [o for one in self.all for _, o in one[1]]


# The game's axes to ours, as a matrix.
AXES = np.array([[TILE, 0, 0, 0], [0, 0, -TILE, 0], [0, TILE, 0, 0], [0, 0, 0, 1.0]])


# ---- lamps

class Searchlight:
    """A drum of sheet steel in a fork on a post, with a glass of its own; its light is a true spot."""

    def __init__(self, at, target, color=(1.0, 0.72, 0.42), power=2600, angle=9.0, size=0.21):
        self.at, self.color, self.power, self.angle = np.array(at, float), color, power, angle
        self.root = empty('searchlight', None, at)
        mat = bpy.data.materials['gun-dark']
        s = Solids()
        s.lathe((0, 0, 0), (0, 0, -1), [(size * 0.55, -0.30), (size * 0.9, -0.24), (size, -0.12), (size, 0.10), (size * 1.07, 0.10), (size * 1.07, 0.15), (size * 0.98, 0.15), (size * 0.95, 0.06)], 32)
        for a in np.arange(8) * math.pi / 4:
            s.bolt((math.cos(a) * size * 1.025, math.sin(a) * size * 1.025, -0.15), (0, 0, -1), 0.007)
        for z in (0.12, 0.17, 0.22):
            s.lathe((0, 0, z), (0, 0, 1), [(size * 0.98, 0), (size * 1.03, 0.006), (size * 1.03, 0.016), (size * 0.98, 0.022)], 32)
        self.drum = s.done('drum', mat, self.root, 35)
        f = Solids()
        for sx in (-1, 1):
            f.box((at[0] + sx * size * 1.2, at[1], at[2] - 0.12), (0.022, 0.07, 0.36), None, 0.004)
            f.lathe((at[0] + sx * size * 1.17, at[1], at[2]), (sx, 0, 0), [(0.04, 0), (0.04, 0.03), (0.03, 0.04)], 14)
        f.box((at[0], at[1], at[2] - 0.30), (size * 2.45, 0.08, 0.024), None, 0.004)
        f.lathe((at[0], at[1], WALL_TOP - 0.02), (0, 0, 1), [(0.11, 0), (0.11, 0.03), (0.045, 0.035), (0.045, at[2] - 0.30 - WALL_TOP)], 16)
        for a in np.arange(6) * math.pi / 3:
            f.bolt((at[0] + math.cos(a) * 0.085, at[1] + math.sin(a) * 0.085, WALL_TOP + 0.01), (0, 0, 1), 0.011)
        f.tube(bezier((at[0], at[1] + 0.22, at[2]), (at[0], at[1] + 0.5, at[2] - 0.1), (at[0] + 0.15, at[1] + 0.35, WALL_TOP + 0.5), (at[0] + 0.1, at[1] + 0.3, WALL_TOP), 24), 0.013, 8)
        f.done('fork', mat, None, 35)
        g = Shader(f'lamp-glass-{at[0]:.1f}')
        p = g.at()
        dirt = g.ramp(g.noise(p, 9, 6, 0.65), 0.3, 0.7, 0.55, 1.1)
        r = g.node('VectorMath', {0: p}, operation='LENGTH').outputs['Value']
        self.live = g.node('Value')
        self.live.outputs[0].default_value = 1.0
        g.shine(color, g.mul(g.mul(g.mul(dirt, g.ramp(r, size * 0.05, size * 0.9, 1.0, 0.06)), 60), self.live.outputs[0]))
        g.mat.cycles.emission_sampling = 'NONE'
        q = Solids()
        q.lathe((0, 0, 0), (0, 0, -1), [(size * 0.95, 0.075), (size * 0.6, 0.095), (size * 0.05, 0.105)], 32)
        glass = q.done('glass', g.mat, self.root)
        glass.visible_shadow = glass.visible_diffuse = glass.visible_glossy = False
        l = bpy.data.lights.new('spot', 'SPOT')
        l.color, l.energy, l.spot_size, l.spot_blend, l.shadow_soft_size = color, power * 20, math.radians(angle * 2), 0.35, size * 0.4
        self.lamp = bpy.data.objects.new('spot', l)
        bpy.context.collection.objects.link(self.lamp)
        self.lamp.parent, self.lamp.location = self.root, (0, 0, -0.16)
        self.lamp.visible_camera = False
        self.full = power
        self.aim(target)

    def dim(self, k):
        self.power, self.lamp.data.energy, self.live.outputs[0].default_value = self.full * k, self.full * 20 * k, k

    def aim(self, target):
        self.target = np.array(target, float)
        self.root.rotation_euler = Vector(self.target - self.at).to_track_quat('-Z', 'Y').to_euler()

    def beam(self):
        d = self.target - self.at
        d = d / np.linalg.norm(d)
        return {'at': self.at + d * 0.16, 'dir': d, 'angle': math.radians(self.angle), 'color': np.array(self.color) * self.power}


def cage_lamp(at, color=(1.0, 0.47, 0.14), power=95):
    """A work lamp in a wire cage on a bracket at the wall's face; it lights the concrete under it."""
    x, y, z = at
    s, mat = Solids(), bpy.data.materials['gun-dark']
    s.box((x, -0.012, z + 0.05), (0.13, 0.03, 0.2), None, 0.004)
    s.tube(bezier((x, -0.02, z + 0.1), (x, y * 0.6, z + 0.16), (x, y, z + 0.18), (x, y, z + 0.09), 18), 0.013, 10)
    s.lathe((x, y, z + 0.03), (0, 0, 1), [(0.052, 0), (0.05, 0.05), (0.03, 0.075)], 18)
    for a in np.arange(6) * math.pi / 3:
        c = np.array([math.cos(a), math.sin(a), 0])
        s.tube([np.array(at) + c * r + np.array([0, 0, h]) for r, h in ((0.05, 0.03), (0.058, -0.03), (0.055, -0.09), (0.035, -0.125), (0, -0.135))], 0.0028, 6)
    for h, r in ((-0.02, 0.0585), (-0.075, 0.0575)):
        s.tube([np.array(at) + np.array([math.cos(a) * r, math.sin(a) * r, h]) for a in np.linspace(0, 2 * math.pi, 25)], 0.0028, 6)
    s.tube(bezier((x, -0.02, z + 0.12), (x + 0.02, -0.03, z + 0.3), (x + 0.05, -0.03, z + 0.4), (x + 0.04, -0.02, WALL_TOP - 0.1), 16), 0.008, 8)
    s.done('cage', mat, None, 35)
    g = Shader('bulb')
    g.shine(color, 55)
    g.mat.cycles.emission_sampling = 'NONE'
    b = Solids()
    b.lathe((x, y, z - 0.09), (0, 0, 1), [(0.012, 0), (0.03, 0.02), (0.036, 0.05), (0.03, 0.09), (0.02, 0.12)], 16)
    o = b.done('bulb', g.mat)
    o.visible_shadow = o.visible_diffuse = o.visible_glossy = False
    l = bpy.data.lights.new('work-lamp', 'POINT')
    l.color, l.energy, l.shadow_soft_size = color, power, 0.03
    p = bpy.data.objects.new('work-lamp', l)
    p.location = (x, y, z - 0.03)
    bpy.context.collection.objects.link(p)
    return np.array(at), np.array(color) * power
