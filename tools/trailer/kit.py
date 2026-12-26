"""Shared helpers: a short way to write shaders, meshes from numpy, noise. All lengths in metres; one tile of the game is
TILE metres, so that a concrete wall (one tile, and the drop from the deck to the ground) is two and a half metres high."""
import json
import math

import bmesh
import bpy
import numpy as np

TILE = 1.9
WALL_TOP = 1.32 * TILE  # over the ground: the deck lies 0.32 tiles above it, the wall is one tile high


class Shader:
    """`s = Shader('steel'); n = s.noise(p, 4); s.out(color=..., rough=...)`: sockets go in as they come out."""

    def __init__(self, name):
        self.mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.tree.nodes.clear()
        self.output = self.tree.nodes.new('ShaderNodeOutputMaterial')

    def put(self, socket, value):
        if value is None:
            return
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif isinstance(value, (tuple, list)):
            n = len(socket.default_value)
            socket.default_value = tuple(value)[:n] + (1.0,) * (n - len(value))
        elif hasattr(socket.default_value, '__len__'):
            n = len(socket.default_value)
            socket.default_value = ((value,) * 3 + (1.0,))[:n]
        else:
            socket.default_value = value

    def node(self, kind, inputs=None, **props):
        n = self.tree.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.put(n.inputs[k], v)
        return n

    def at(self, scale=(1, 1, 1), where='Object', shift=(0, 0, 0), turn=(0, 0, 0)):
        c = self.node('TexCoord').outputs[where]
        return self.node('Mapping', {'Vector': c, 'Scale': scale, 'Location': shift, 'Rotation': turn}).outputs[0]

    def noise(self, at, scale, detail=6, rough=0.55, distort=0.0, kind='FBM'):
        return self.node('TexNoise', {'Vector': at, 'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': distort}, noise_type=kind, normalize=True).outputs[0]

    def cells(self, at, scale, feature='F1', out='Distance', random=1.0):
        return self.node('TexVoronoi', {'Vector': at, 'Scale': scale, 'Randomness': random}, feature=feature).outputs[out]

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.node('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.put(n.inputs[i], v)
        return n.outputs[0]

    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def add(self, a, b): return self.math('ADD', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)
    def inv(self, a): return self.math('SUBTRACT', 1.0, a)

    def ramp(self, v, lo, hi, a=0.0, b=1.0, smooth=True):
        return self.node('MapRange', {'Value': v, 'From Min': lo, 'From Max': hi, 'To Min': a, 'To Max': b}, interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR').outputs[0]

    def mix(self, f, a, b, how='MIX'):
        n = self.tree.nodes.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', how
        self.put(n.inputs[0], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def scale(self, col, k):
        """A colour times a number."""
        return self.node('VectorMath', {0: col, 'Scale': k}, operation='SCALE').outputs[0]

    def lerp(self, f, a, b):
        n = self.tree.nodes.new('ShaderNodeMix')
        self.put(n.inputs[0], f)
        self.put(n.inputs[2], a)
        self.put(n.inputs[3], b)
        return n.outputs[0]

    def up(self, normal=None):
        """How far a surface looks at the sky, -1..1."""
        n = normal or self.node('NewGeometry').outputs['Normal']
        return self.node('SeparateXYZ', {0: n}).outputs[2]

    def height(self):
        """Height over the ground of the world."""
        return self.node('SeparateXYZ', {0: self.node('NewGeometry').outputs['Position']}).outputs[2]

    def bump(self, h, distance, strength=1.0, normal=None):
        return self.node('Bump', {'Height': h, 'Distance': distance, 'Strength': strength, 'Normal': normal}).outputs[0]

    def out(self, color=(0.5, 0.5, 0.5), rough=0.6, metal=0.0, normal=None, spec=None, light=None, power=0.0):
        b = self.node('BsdfPrincipled', {'Base Color': color, 'Roughness': rough, 'Metallic': metal, 'Normal': normal, 'Specular IOR Level': spec, 'Emission Color': light, 'Emission Strength': power})
        self.tree.links.new(b.outputs[0], self.output.inputs[0])
        return self.mat

    def shine(self, color, power):
        self.tree.links.new(self.node('Emission', {'Color': color, 'Strength': power}).outputs[0], self.output.inputs[0])
        return self.mat


def linear(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def mesh(name, verts, faces, mat=None, smooth=False, parent=None):
    me = bpy.data.meshes.new(name)
    verts = np.asarray(verts, np.float32)
    if isinstance(faces, np.ndarray):
        k = faces.shape[1]
        me.vertices.add(len(verts))
        me.vertices.foreach_set('co', verts.ravel())
        me.loops.add(faces.size)
        me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
        me.polygons.add(len(faces))
        me.polygons.foreach_set('loop_start', np.arange(0, faces.size, k, dtype=np.int32))
        me.update(calc_edges=True)
    else:
        me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(f) for f in faces])
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    if parent:
        o.parent = parent
    return o


def empty(name, parent=None, at=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    o.location = at
    o.parent = parent
    bpy.context.collection.objects.link(o)
    return o


def grid(nu, nv):
    """Faces of a grid of nu x nv points, stored row by row (v the slow one)."""
    i = np.arange((nv - 1) * (nu - 1)).reshape(nv - 1, nu - 1)
    i = i + np.arange(nv - 1)[:, None]
    return np.stack([i, i + 1, i + nu + 1, i + nu], -1).reshape(-1, 4)


class Solids:
    """Collects boxes, bolts, tubes and rings into one mesh with true small bevels: what a gun carries on its plates."""

    def __init__(self):
        self.v, self.f = [], []

    def add(self, verts, faces):
        o = len(self.v)
        self.v += [tuple(p) for p in verts]
        self.f += [tuple(o + i for i in f) for f in faces]

    @staticmethod
    def frame(axis):
        w = np.asarray(axis, float)
        w = w / np.linalg.norm(w)
        a = np.array([0, 0, 1.0]) if abs(w[2]) < 0.9 else np.array([1.0, 0, 0])
        u = np.cross(a, w)
        u /= np.linalg.norm(u)
        return u, np.cross(w, u), w

    def lathe(self, at, axis, profile, n=12, turn=0.0):
        """profile: [(radius, along the axis)]; closed at both ends."""
        u, v, w = self.frame(axis)
        at = np.asarray(at, float)
        ring = lambda r, h: [at + w * h + (u * math.cos(a) + v * math.sin(a)) * r for a in (turn + np.arange(n) * 2 * math.pi / n)]
        verts = [p for r, h in profile for p in ring(r, h)]
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(profile) - 1) for j in range(n)]
        faces += [tuple(range(n))[::-1], tuple((len(profile) - 1) * n + j for j in range(n))]
        self.add(verts, faces)

    def bolt(self, at, axis, r=0.014, turn=0.3):
        """A hexagon head on a washer."""
        self.lathe(at, axis, [(r * 1.5, -0.002), (r * 1.5, r * 0.22), (r * 1.42, r * 0.3)], 14)
        self.lathe(at, axis, [(r, r * 0.25), (r, r * 0.95), (r * 0.86, r * 1.12)], 6, turn)

    def box(self, at, size, axes=None, bevel=0.004):
        x, y, z = (np.asarray(a, float) for a in (axes or np.eye(3)))
        at, (a, b, c) = np.asarray(at, float), (s / 2 for s in size)
        k = min(bevel, a * 0.6, b * 0.6, c * 0.6)
        verts, idx = [], {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for which in range(3):
                        d = [k, k, k]
                        d[which] = 0
                        idx[sx, sy, sz, which] = len(verts)
                        verts.append(at + x * sx * (a - d[0]) + y * sy * (b - d[1]) + z * sz * (c - d[2]))
        faces = []
        s2 = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        for which in range(3):
            for s in (-1, 1):
                corner = lambda p, q: tuple(np.insert([p, q], which, s))
                faces.append([idx[(*corner(p, q), which)] for p, q in s2])
        for along in range(3):  # edges
            o = [i for i in range(3) if i != along]
            for p, q in s2:
                corner = lambda e: tuple(np.insert([p, q], along, e))
                faces.append([idx[(*corner(-1), o[0])], idx[(*corner(1), o[0])], idx[(*corner(1), o[1])], idx[(*corner(-1), o[1])]])
        for c3 in {key[:3] for key in idx}:
            faces.append([idx[(*c3, w)] for w in range(3)])
        self.add(verts, faces)

    def tube(self, pts, r, n=10, wobble=0.0, seed=0):
        """Along a list of points; `r` one radius or one for each point. Weld beads take a wobble."""
        pts = np.asarray(pts, float)
        rng = np.random.default_rng(seed)
        r = np.broadcast_to(r, (len(pts),)) * (1 + wobble * rng.uniform(-1, 1, len(pts)))
        t = np.gradient(pts, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12
        u, _, _ = self.frame(t[0])
        verts = []
        for p, d, q in zip(pts, t, r):
            u = u - d * np.dot(u, d)
            u /= np.linalg.norm(u) + 1e-12
            v = np.cross(d, u)
            verts += [p + (u * math.cos(a) + v * math.sin(a)) * q for a in np.arange(n) * 2 * math.pi / n]
        m = len(pts)
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)]
        faces += [tuple(range(n))[::-1], tuple((m - 1) * n + j for j in range(n))]
        self.add(verts, faces)

    def done(self, name, mat, parent=None, smooth=40):
        o = mesh(name, self.v, self.f, mat, False, parent)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
        if smooth:
            soften(o, smooth)
        return o


def soften(o, degrees):
    """Smooth shading but for edges sharper than so many degrees."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    lim = math.radians(degrees)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < lim
    bm.to_mesh(o.data)
    bm.free()


def bezier(a, b, c, d, n=24):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d


# ---- noise for shapes (numpy): value noise on a hashed lattice, smooth, any dimension of 2 or 3

def _hash(i, j, k, seed):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def vnoise(p, seed=0):
    """p: (..., 3) -> 0..1"""
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
                out = out + w * _hash(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, seed)
    return out


def fbm(p, octaves=5, seed=0, gain=0.5, ridged=False):
    p = np.asarray(p, np.float64)
    s, a, n = 0, 1.0, 0
    for o in range(octaves):
        v = vnoise(p * 2 ** o + 17.3 * o, seed + o)
        s = s + a * (1 - np.abs(2 * v - 1) if ridged else v)
        n += a
        a *= gain
    return s / n


def load(folder, name):
    d = json.load(open(f'{folder}/{name}.json'))
    d['attributes'] = {k: np.array(v['data'], np.float64).reshape(-1, v['size']) for k, v in d['attributes'].items()}
    d['index'] = np.array(d['index']).reshape(-1, 3)
    return d


def to_blender(p):
    """The game's axes (x, y up, z) to ours, in metres."""
    p = np.asarray(p)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1) * TILE
