"""The railgun for a near view: the game's own body (tools/range/rail/guns.js), welded into whole plates with true bevels,
and on it what the view from above never needed: weld beads, bolts, hinges, clamps, pipes, hoses, the teeth of the ring."""
import math

import bmesh
import bpy
import numpy as np

from kit import TILE, Shader, Solids, bezier, empty, fbm, linear, load, mesh, soften, to_blender, vnoise

BREECH, CHIPS, SEAMS, TIP, EDGE = 21, 22, 23, 24, 23
UP, MOUTH, GAP = 1.12, 3.7, 0.25  # tiles, as in guns.js


def g(x, y, z):
    return to_blender(np.array([x, y, z], float))


def steel(name, tint=None, worn=0.5, dust=0.6, metal=0.0, fine=1.0, hot=False):
    """Painted armour steel: matt paint of uneven tone, rubbed to bare metal along the edges and in patches, brown where water
    got under the paint, dust on whatever looks up, dark runs below."""
    s = Shader(name)
    p, long = s.at(), s.at((0.35, 3.2, 3.2))
    runs = s.at((5.0, 5.0, 0.5))
    base = s.node('Attribute', attribute_name='paint').outputs['Color'] if tint is None else tint
    big, mid, small = s.noise(p, 0.9, 4), s.noise(p, 5.5, 7, 0.62), s.noise(p, 46 * fine, 6, 0.68)
    col = s.scale(base, s.mul(s.ramp(big, 0.25, 0.75, 0.72, 1.2), s.ramp(mid, 0.2, 0.8, 0.8, 1.14)))
    # the edge: where a rounded normal leaves the flat one
    round_ = s.node('Bevel', {'Radius': 0.016}, samples=4).outputs[0]
    flat = s.node('NewGeometry').outputs['Normal']
    edge = s.math('SUBTRACT', 1.0, s.node('VectorMath', {0: round_, 1: flat}, operation='DOT_PRODUCT').outputs['Value'])
    rub = s.ramp(s.add(s.mul(s.ramp(edge, 0.0, 0.12), 0.62), s.mul(s.sub(s.add(s.mul(mid, 0.6), s.mul(small, 0.5)), 0.5), 1.2)), 0.62 - 0.2 * worn, 0.7 - 0.2 * worn)
    chips = s.ramp(s.add(s.mul(s.noise(p, 9, 9, 0.72), 0.7), s.mul(mid, 0.3)), 0.70 - 0.05 * worn, 0.715 - 0.05 * worn)
    scratch = s.ramp(s.noise(s.at((1.2, 30, 30), turn=(0.0, 0.05, 0.1)), 4.5, 3, 0.6), 0.71, 0.75)
    scratch = s.mul(scratch, s.ramp(big, 0.45, 0.65))
    bare = s.math('MINIMUM', s.math('MAXIMUM', s.math('MAXIMUM', rub, chips), s.mul(scratch, 0.6)), 1.0)
    rust = s.mul(s.ramp(s.add(s.mul(s.ramp(edge, 0, 0.2), 0.4), s.mul(mid, 0.75)), 0.5, 0.72), s.ramp(small, 0.35, 0.6))
    col = s.mix(s.mul(rust, 0.55), col, s.mix(small, (0.055, 0.022, 0.010), (0.13, 0.055, 0.022)))
    col = s.scale(col, s.ramp(s.noise(runs, 2.4, 5, 0.6), 0.40, 0.66, 1.08, 0.42))
    # Grease and soot wiped about by hands and weather.
    col = s.scale(col, s.ramp(s.noise(s.at((1, 1, 1), shift=(3, 8, 1)), 2.6, 8, 0.7, 0.8), 0.46, 0.62, 1.0, 0.5))
    weep = s.mul(s.ramp(s.noise(s.at((7.0, 7.0, 0.42), shift=(5, 2, 0)), 1.9, 5, 0.6), 0.56, 0.72), s.ramp(small, 0.2, 0.6, 0.5, 1.0))
    col = s.mix(s.mul(weep, 0.62), col, s.mix(mid, (0.050, 0.023, 0.012), (0.115, 0.052, 0.024)))
    iron = s.mix(small, (0.16, 0.16, 0.165), (0.34, 0.335, 0.33))
    col = s.mix(bare, col, iron)
    if hot:  # burnt by the current: straw, brown, blue, toward the inner faces
        q = s.noise(long, 2.2, 5, 0.6)
        col = s.mix(s.ramp(q, 0.35, 0.7, 0.15, 0.8), col, s.mix(s.ramp(mid, 0.4, 0.62), (0.045, 0.030, 0.024), (0.030, 0.036, 0.058)))
        # Toward the mouth every shot has laid soot and torn at the paint; it was flung back in tongues.
        x = s.node('SeparateXYZ', {0: p}).outputs[0]
        tongue = s.noise(s.at((0.7, 5, 5)), 3.0, 7, 0.65)
        blown = s.ramp(s.add(x, s.mul(s.sub(tongue, 0.5), 2.6)), 2.9 * TILE, 3.55 * TILE)
        col = s.mix(s.mul(blown, 0.86), col, s.mix(s.ramp(s.noise(p, 17, 7, 0.7), 0.42, 0.68), (0.010, 0.0095, 0.010), (0.105, 0.088, 0.072)))
        # Between the rails everything is sooted and pitted by what has burnt there.
        y = s.math('ABSOLUTE', s.node('SeparateXYZ', {0: p}).outputs[1])
        soot = s.mul(s.ramp(s.add(y, s.mul(s.sub(mid, 0.5), 0.16)), (GAP + 0.10) * TILE, (GAP - 0.03) * TILE), s.ramp(small, 0.25, 0.6, 0.55, 1.0))
        col = s.mix(s.mul(soot, 0.88), col, s.mix(s.ramp(s.noise(p, 28, 7, 0.7), 0.4, 0.66), (0.012, 0.011, 0.011), (0.085, 0.075, 0.066)))
    rough = s.lerp(bare, s.ramp(mid, 0.2, 0.8, 0.52, 0.82), s.ramp(small, 0.3, 0.7, 0.26, 0.5))
    lie = s.mul(s.ramp(s.up(), 0.25, 0.95), s.ramp(s.add(s.mul(big, 0.5), s.mul(small, 0.55)), 0.62 - 0.35 * dust, 0.95 - 0.35 * dust))
    col = s.mix(s.mul(lie, 0.85), col, s.mix(mid, (0.16, 0.105, 0.062), (0.23, 0.16, 0.10)))
    rough = s.lerp(lie, rough, 0.95)
    h = s.add(s.mul(small, 0.4), s.add(s.mul(s.noise(p, 13, 4, 0.6), 1.5), s.mul(bare, -0.3)))
    if hot:
        h = s.add(h, s.mul(soot, s.mul(s.ramp(s.cells(p, 55), 0.05, 0.3), 1.1)))
        # The ribs are stacks of sheets, as in every machine that carries such currents: fine joints lying one over the other.
        z = s.node('SeparateXYZ', {0: p}).outputs[2]
        sheet = s.math('PINGPONG', s.add(z, s.mul(s.sub(mid, 0.5), 0.004)), 0.0065)
        joint = s.mul(s.ramp(sheet, 0.0, 0.0016), 1.0)
        inner = s.ramp(y, (GAP + 0.02) * TILE, (GAP - 0.01) * TILE)
        h = s.add(h, s.mul(s.mul(inner, joint), 0.7))
        col = s.scale(col, s.lerp(inner, 1.0, s.ramp(joint, 0, 1, 0.62, 1.0)))
        # and burnt spots where the current leapt
        burn = s.ramp(s.noise(p, 6.5, 9, 0.75), 0.52, 0.6)
        col = s.scale(col, s.lerp(s.mul(inner, burn), 1.0, 0.22))
    n = s.bump(h, 0.0026, 0.9, round_)
    light = power = None
    if hot:  # after a shot the faces between the rails glow as iron does, in spots, and cool from the edges
        heat = s.node('Value')
        heat.name = heat.label = 'heat'
        heat.outputs[0].default_value = 0.0
        # Iron shows its heat only where it is hottest: broad and soft, toward the mouth, and dark steel behind.
        spots = s.mul(s.ramp(s.noise(p, 1.3, 1, 0.4), 0.30, 0.70, 0.45, 1.0), s.ramp(s.node('SeparateXYZ', {0: p}).outputs[0], 1.0 * TILE, 3.7 * TILE, 0.10, 1.0))
        spots = s.mul(spots, s.mul(s.ramp(joint, 0, 1, 0.75, 1.0), s.ramp(mid, 0.3, 0.65, 0.80, 1.0)))
        k = s.mul(s.mul(s.ramp(y, (GAP + 0.05) * TILE, (GAP - 0.02) * TILE), spots), heat.outputs[0])
        light, power = s.mix(s.ramp(k, 0.05, 0.9), (1.0, 0.16, 0.018), (1.0, 0.31, 0.055)), s.mul(s.math('POWER', k, 2.2), 0.42)
        s.mat.cycles.emission_sampling = 'NONE'
    return s.out(col, rough, s.lerp(s.mul(bare, s.inv(lie)), metal, 1.0), n, 0.45, light, power)


def plain(name, col, rough, metal=0.0, grain=60, lift=0.0012, dust=0.5):
    s = Shader(name)
    p = s.at()
    a, b = s.noise(p, 4, 6), s.noise(p, grain, 5, 0.65)
    lie = s.mul(s.ramp(s.up(), 0.2, 0.95), s.ramp(s.add(s.mul(a, 0.5), s.mul(b, 0.5)), 0.75 - 0.4 * dust, 1.0 - 0.4 * dust))
    c = s.mix(s.mul(lie, 0.8), s.scale(col, s.ramp(a, 0.2, 0.8, 0.6, 1.3)), (0.19, 0.13, 0.08))
    return s.out(c, s.lerp(lie, s.ramp(b, 0.2, 0.8, rough - 0.12, rough + 0.12), 0.95), s.mul(s.inv(lie), metal), s.bump(b, lift))


class Railgun:
    def __init__(self, folder, at, heading, fine=True):
        """`at`: the middle of its ring on the wall; `heading`: where it looks at rest, radians about z (0 = along +x)."""
        self.data = load(folder, 'railgun')
        self.root = empty('railgun', None, at)
        self.root.rotation_euler = (0, 0, heading)
        self.table = empty('table', self.root)
        self.gun = empty('gun', self.table)
        self.paint = steel('gun-steel', worn=0.45)
        self.dark = steel('gun-dark', linear('#2b3035'), worn=0.35, dust=0.5)
        self.rail = steel('gun-rail', linear('#3a4046'), worn=0.75, dust=0.35, hot=True)
        self.bare = plain('gun-bolts', (0.075, 0.078, 0.082), 0.5, 0.75, 90)
        self.weld = plain('gun-weld', (0.05, 0.050, 0.052), 0.62, 0.35, 70, 0.002)
        self.rubber = plain('gun-rubber', (0.016, 0.0155, 0.015), 0.72, 0, 45, 0.0008, 0.7)
        self.copper = plain('gun-copper', (0.105, 0.088, 0.075), 0.45, 0.85, 60, 0.0008, 0.4)
        self.hose = plain('gun-insulator', (0.026, 0.021, 0.017), 0.6, 0, 60, 0.0008, 0.4)
        self.bodies()
        self.lamps()
        if fine:
            self.house()
            self.rails()
            self.ring()
            self.belly()
            self.deck()
            self.foot()

    # ---- the game's body

    def bodies(self):
        d = self.data
        A, idx, names = d['attributes'], d['index'], [b['name'] for b in d['bones']]
        bone, mat = A['aBone'][:, 0].astype(int), A['aMat']
        f_bone, light, tint = bone[idx[:, 0]], np.round(mat[idx[:, 0], 2]).astype(int), np.round(mat[idx[:, 0], 3]).astype(int)
        rubbed = (tint == EDGE) & (light == 0)  # drawn edges: here the edges wear by themselves
        fire = np.array([names[b].startswith('fire') for b in f_bone])
        cells = (light >= 1) & (light <= 20) & ~fire
        slug = np.array([names[b] == 'slug' for b in f_bone])
        parts = {
            'base': (np.isin(f_bone, [names.index(n) for n in ['base', 'deck'] + [f'chip{i}' for i in range(6)]]), self.root, self.paint),
            'cables': (f_bone == names.index('cables'), self.root, self.rubber),
            'table': (f_bone == names.index('table'), self.table, self.paint),
            'rails': ((f_bone == names.index('gun')) & ~cells & (light != BREECH), self.gun, self.rail),
            'slug': (slug, self.gun, self.bare),
        }
        pos, col = to_blender(A['position']), A['color']
        for name, (which, parent, material) in parts.items():
            which = which & ~rubbed & (light != SEAMS) & (light != CHIPS)
            self.plates(name, pos, col, idx[which], parent, material)
        # The cells between the ribs: they shine, each as brightly as the current in it.
        s = Shader('gun-cells')
        k = s.node('Attribute', attribute_name='burn').outputs['Fac']
        p = s.at((1, 1, 1))
        # Torn, not even: it burns in shreds, and lower in the gap more than at its rim.
        z = s.node('SeparateXYZ', {0: p}).outputs[2]
        flick = s.mul(s.ramp(s.noise(s.at((0.5, 1, 1)), 15, 6, 0.75), 0.42, 0.72, 0.02, 1.6), s.ramp(z, (UP - 0.24) * TILE, (UP + 0.16) * TILE, 1.25, 0.12))
        self.ember = s.node('Value')
        self.ember.outputs[0].default_value = 0.0
        s.shine(s.mix(self.ember.outputs[0], s.mix(s.ramp(k, 0.8, 5), (0.02, 0.17, 1.0), (0.30, 0.62, 1.0)), (1.0, 0.20, 0.03)), s.mul(k, flick))
        s.mat.cycles.emission_sampling = 'NONE'
        tri = idx[cells]
        self.cells = mesh('cells', pos[tri].reshape(-1, 3), np.arange(len(tri) * 3).reshape(-1, 3), s.mat, parent=self.gun)
        self.cell_of = light[cells] - 1
        self.cells.data.attributes.new('burn', 'FLOAT', 'FACE')

    def plates(self, name, pos, col, tri, parent, material):
        """Triangles welded into whole plates; the edges between plates get a true bevel."""
        o = mesh(name, pos[tri].reshape(-1, 3), np.arange(len(tri) * 3).reshape(-1, 3), material, parent=parent)
        layer = o.data.color_attributes.new('paint', 'FLOAT_COLOR', 'CORNER')
        c = np.concatenate([col[tri].reshape(-1, 3), np.ones((len(tri) * 3, 1))], 1).astype(np.float32)
        layer.data.foreach_set('color', c.ravel())
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0006)
        if name != 'cables':
            bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.6), verts=bm.verts, edges=bm.edges)
        bm.to_mesh(o.data)
        bm.free()
        if name in ('table', 'rails', 'base'):
            b = o.modifiers.new('bevel', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit, b.use_clamp_overlap = 0.005 if name == 'rails' else 0.009, 2, 'ANGLE', math.radians(28), True
            b.harden_normals = True
            soften(o, 14)
        else:
            soften(o, 40)

    # ---- the current

    def lamps(self):
        self.glow = []
        for i, x in enumerate(np.linspace(0.75, 3.35, 9)):
            l = bpy.data.lights.new(f'gap{i}', 'POINT')
            l.color, l.shadow_soft_size = (0.10, 0.36, 1.0), 0.16
            o = bpy.data.objects.new(f'gap{i}', l)
            bpy.context.collection.objects.link(o)
            o.parent, o.location = self.gun, g(x, UP - 0.02, 0)
            o.visible_camera = False
            self.glow.append((o, (x - 0.62) / 2.78))

    @staticmethod
    def burning(u, charge):
        """As in guns.js before the shot: it fills from the root, then gathers there and runs to the mouth."""
        if charge <= 0:
            return 0.0
        sm = lambda v: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, v)))
        on = sm((charge / 0.34 - u) * 2)
        still = on * (0.25 + 1.75 * sm(charge / 0.64)) * (1 - 0.55 * u)
        f = max(0.0, (charge - 0.64) / 0.36) ** 2.4
        late, d = sm((charge - 0.64) / 0.1), f - u
        run = 1.5 + 4.5 * math.exp(-d / 0.22) if d > 0 else 6 * math.exp(d / 0.05)
        return still * (1 - 0.35 * late) + late * run * (0.35 + 0.65 * sm((charge - 0.64) / 0.3))

    def pose(self, turn=0.0, charge=0.0, lift=0.0, bright=1.0, time=0.0):
        self.table.rotation_euler = (0, 0, turn)
        self.gun.rotation_euler = (0, 0, 0)
        hum = lambda i: 1 + 0.10 * math.sin(time * 71 + i * 2.1) * math.sin(time * 43 + i)
        # One long fire from end to end, uneven and strongest toward the breech; not a light for each cell.
        torn = (0.35 + 1.3 * vnoise(np.stack([np.arange(20) * 0.16, np.full(20, time * 5.0), np.zeros(20)], -1), 7)) * np.linspace(1.35, 0.55, 20)
        k = np.array([self.burning((i + 0.5) / 20, charge) * hum(i) for i in range(20)]) * bright * torn
        k[18:] *= (0.4, 0.0)  # the last cell lies open to the eye
        self.cells.data.attributes['burn'].data.foreach_set('value', (k[self.cell_of] * 0.13).astype(np.float32))
        self.cells.data.update()
        for i, (o, u) in enumerate(self.glow):
            o.data.energy = 30 * self.burning(u, charge) * bright * hum(i) * (1.35 - 0.8 * u) * (0.6 + 0.8 * float(vnoise(np.array([u * 3.2, time * 5.0, 0]), 7)))

    def fire(self, turn, levels, heat, kick, time):
        """For the shot itself: how brightly each of the twenty coils burns, how hot the rails are, how far they are thrown back."""
        self.table.rotation_euler, self.gun.location = (0, 0, turn), (-0.5 * TILE * kick, 0, 0)
        torn = 0.35 + 1.3 * vnoise(np.stack([np.arange(20) * 0.16, np.full(20, time * 5.0), np.zeros(20)], -1), 7)
        k = levels * torn * np.linspace(1.35, 0.7, 20) * 0.13
        self.ember.outputs[0].default_value = 1.0 if heat > 0 else 0.0
        if heat > 0:
            k = heat ** 1.6 * 0.025 * (0.2 + 1.5 * vnoise(np.stack([np.arange(20) * 0.4, np.full(20, 3.0), np.zeros(20)], -1), 5))
        k[18:] *= (0.4, 0.0)
        self.cells.data.attributes['burn'].data.foreach_set('value', k[self.cell_of].astype(np.float32))
        self.cells.data.update()
        self.rail.node_tree.nodes['heat'].outputs[0].default_value = heat
        self.now = np.interp([u * 19 for _, u in self.glow], np.arange(20), levels)
        for (o, u), v in zip(self.glow, self.now):
            o.data.color = (1.0, 0.22, 0.04) if heat > 0 else (0.10, 0.36, 1.0)
            o.data.energy = 0.55 * heat ** 2 * (0.2 + 0.8 * u) if heat > 0 else 30 * v * (1.35 - 0.8 * u)

    # ---- what a near view needs

    def foot(self):
        """It sits broad on its block: a skirt of eight thick plates that stands fast, and on it the drum that turns."""
        skirt, drum, bolts, turning = Solids(), Solids(), Solids(), Solids()
        T, wide = TILE, 1 / math.cos(math.pi / 8)
        skirt.lathe((0, 0, 0), (0, 0, 1), [(r * T * wide, h * T) for r, h in ((0.985, 0.02), (0.985, 0.13), (0.965, 0.15), (0.865, 0.43), (0.835, 0.45), (0.76, 0.45))], 8, math.pi / 8)
        for i in range(8):
            a = i * math.pi / 4
            d, e = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            up = np.array([0, 0, 0.28]) - d * 0.10
            up /= np.linalg.norm(up)
            n = np.cross(e, up)
            for s in np.linspace(-0.66, 0.66, 6):
                for v in (0.175, 0.405):
                    r = 0.965 - 0.10 * (v - 0.15) / 0.28
                    bolts.bolt(d * r * T + e * s * r * 0.80 + np.array([0, 0, v * T]), n, 0.017, s)
            c = (d * 0.915 + np.array([0, 0, 0.29])) * T  # a rib over every corner, a cover on every plate
            skirt.box(c + n * 0.012, (0.62, 0.30, 0.03), (e, up, n), 0.008)
            b = a + math.pi / 8
            f, g_ = np.array([math.cos(b), math.sin(b), 0]), np.array([-math.sin(b), math.cos(b), 0])
            lo, hi = f * 0.975 * wide * T + np.array([0, 0, 0.14 * T]), f * 0.865 * wide * T + np.array([0, 0, 0.44 * T])
            w = (hi - lo) / np.linalg.norm(hi - lo)
            skirt.box((lo + hi) / 2, (0.11, np.linalg.norm(hi - lo), 0.07), (g_, w, np.cross(g_, w)), 0.01)
        drum.lathe((0, 0, 0), (0, 0, 1), [(r * T, h * T) for r, h in ((0.80, 0.455), (0.80, 0.50), (0.755, 0.515), (0.755, 0.70), (0.80, 0.73), (0.80, 0.79))], 64)
        for i in range(24):
            a = i * math.pi / 12
            d, e = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            drum.box(d * 0.775 * T + np.array([0, 0, 0.61 * T]), (0.075, 0.035, 0.36), (d, e, np.array([0, 0, 1.0])), 0.006)
            turning.bolt(d * 0.80 * T + e * 0.19 + np.array([0, 0, 0.76 * T]), d, 0.014, i)
        skirt.done('skirt', self.dark, self.root, 30)
        bolts.done('skirt-bolts', self.bare, self.root)
        drum.done('drum', self.dark, self.table, 30)
        turning.done('drum-bolts', self.bare, self.table)

    def house(self):
        weld, bolts, plates = Solids(), Solids(), Solids()
        foot = [[0.8, 0.78, .27], [0.76, 0.78, 0.7], [0.22, 0.78, 0.92], [-0.7, 0.78, 0.86], [-0.98, 0.78, 0.5], [-0.98, 0.78, .27]]
        belt = [[1.0, 1.1, .27], [0.92, 1.1, 0.78], [0.24, 1.1, 1.06], [-0.78, 1.14, 0.98], [-1.1, 1.14, 0.56], [-1.1, 1.14, .27]]
        roof = [[0.42, 1.52, .27], [0.38, 1.52, 0.46], [0.06, 1.55, 0.6], [-0.48, 1.6, 0.56], [-0.66, 1.6, 0.36], [-0.66, 1.6, .27]]
        rng = np.random.default_rng(4)
        for s in (-1, 1):
            F, B, R = ([g(x, y, s * z) for x, y, z in q] for q in (foot, belt, roof))
            def bead(a, b, r=0.011, seed=0):
                n = max(4, int(np.linalg.norm(b - a) / 0.013))
                t = np.linspace(0, 1, n)[:, None]
                p = a + (b - a) * t + rng.normal(0, 0.0012, (n, 3))
                weld.tube(p, r, 7, 0.22, seed)
            for i in range(1, 5):
                bead(F[i], B[i], seed=i)
                bead(B[i], R[i], seed=10 + i)
            for i in range(5):
                bead(R[i], R[i + 1], 0.009, 20 + i)
                n = np.cross(B[i + 1] - B[i], R[i] - B[i])
                n /= np.linalg.norm(n)
                if np.dot(n, B[i] - g(0, 1, 0)) < 0:
                    n = -n
                # a row of bolts above the belt, not evenly kept: one is missing
                L = np.linalg.norm(B[i + 1] - B[i])
                k = int(L / 0.17)
                for j in range(k):
                    t = (j + 0.5) / k
                    q = B[i] * (1 - t) + B[i + 1] * t
                    up = (R[i] * (1 - t) + R[i + 1] * t) - q
                    if rng.random() > 0.06:
                        bolts.bolt(q + up / np.linalg.norm(up) * 0.075, n, 0.0125, rng.random())
            for i in range(5):
                a, b, c, d = F[i], F[i + 1], B[i + 1], B[i]
                n = np.cross(b - a, d - a)
                n = n / np.linalg.norm(n) * (1 if np.dot(n, (a + b + c + d) / 4 - g(0, 1, 0)) > 0 else -1)
                x = (b - a) / np.linalg.norm(b - a)
                y = np.cross(n, x) * (1 if np.cross(n, x)[2] > 0 else -1)
                at = lambda u, v: (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
                L = np.linalg.norm(b - a)
                k = max(2, int(L / 0.15))
                for j in range(k):
                    for v in (0.13, 0.87):
                        if rng.random() > 0.05:
                            bolts.bolt(at((j + 0.5) / k, v), n, 0.0125, rng.random())
                if L > 0.7:  # long plates are made of two, with a strap over the joint, and carry a door for whoever greases the ring
                    m = at(0.47, 0.5)
                    H = np.linalg.norm(at(0.47, 1) - at(0.47, 0))
                    plates.box(m + n * 0.008, (0.085, H * 0.94, 0.018), (x, y, n), 0.004)
                    for v in np.linspace(-0.4, 0.4, 5):
                        for e in (-0.026, 0.026):
                            bolts.bolt(m + n * 0.017 + y * v * H + x * e, n, 0.0095, rng.random())
                    m = at(0.74, 0.5)
                    plates.box(m + n * 0.012, (0.40, H * 0.52, 0.026), (x, y, n), 0.007)
                    for u in (-0.13, 0.13):
                        bolts.tube([m + n * 0.03 + y * H * 0.27 + x * (u - 0.045), m + n * 0.03 + y * H * 0.27 + x * (u + 0.045)], 0.014, 12)
                    bolts.lathe(m + n * 0.024 - y * H * 0.14, n, [(0.036, 0), (0.036, 0.014), (0.026, 0.02)], 16)
                    bolts.box(m + n * 0.052 - y * H * 0.14, (0.13, 0.018, 0.016), (x, y, n), 0.004)
                    m = at(0.22, 0.5)
                    for j in range(4):
                        plates.box(m + y * (j - 1.5) * 0.055 + n * 0.012, (0.32, 0.014, 0.036), (x, (y + n * 0.8) / 1.28, (n - y * 0.8) / 1.28), 0.003)
            # an access plate on the long flank, with hinges and a handle
            i = 2
            a, b, c, d = B[2], B[3], R[3], R[2]
            at = lambda u, v: (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
            x, y = at(0.75, 0.45) - at(0.2, 0.45), at(0.5, 0.8) - at(0.5, 0.2)
            n = np.cross(x, y)
            n = n / np.linalg.norm(n) * (1 if np.dot(n, at(.5, .5) - g(0, 1, 0)) > 0 else -1)
            x /= np.linalg.norm(x)
            y = np.cross(n, x)
            mid = at(0.52, 0.42)
            plates.box(mid + n * 0.012, (0.92, 0.46, 0.03), (x, y, n), 0.007)
            for u in (-0.36, -0.12, 0.12, 0.36):
                for v in (-0.19, 0.19):
                    bolts.bolt(mid + n * 0.027 + x * u * 1.12 + y * v, n, 0.0115, rng.random())
            for u in (-0.3, 0.3):
                bolts.tube([mid + n * 0.036 + y * 0.245 + x * (u - 0.06), mid + n * 0.036 + y * 0.245 + x * (u + 0.06)], 0.016, 12)
            h = [mid + n * z + x * u + y * -0.08 for u, z in ((-0.1, 0.02), (-0.1, 0.07), (-0.085, 0.085), (0.085, 0.085), (0.1, 0.07), (0.1, 0.02))]
            bolts.tube(h, 0.0095, 10)
            # lifting eyes on the roof, a grab rail along it
            for q in (R[1], R[3]):
                c0 = q * 0.86 + g(-0.12, 1.57, 0) * 0.14
                bolts.lathe(c0, (0, 0, 1), [(0.05, -0.01), (0.05, 0.012), (0.035, 0.02)], 16)
                ang = np.linspace(-0.4, math.pi + 0.4, 16)
                bolts.tube([c0 + np.array([math.cos(t) * 0.045, 0, 0.05 + math.sin(t) * 0.045]) for t in ang], 0.012, 8)
            rail = [R[2] * (1 - t) + R[3] * t + n * 0.03 + np.array([0, 0, 0.0]) for t in np.linspace(0.12, 0.88, 5)]
            bolts.tube([p + np.array([0, 0, 0.085]) for p in rail], 0.013, 10)
            for p in rail:
                bolts.tube([p - n * 0.05, p + np.array([0, 0, 0.085])], 0.010, 8)
            # slots of a grille low on the rear flank
            a, b, c, d = B[3], B[4], R[4], R[3]
            n = np.cross(b - a, d - a)
            n = n / np.linalg.norm(n) * (1 if np.dot(n, a - g(0, 1, 0)) > 0 else -1)
            x = (b - a) / np.linalg.norm(b - a)
            y = np.cross(n, x)
            mid = (a + b + c + d) / 4
            for j in range(9):
                plates.box(mid + y * (j - 4) * 0.036 + n * 0.012, (0.42, 0.010, 0.032), (x, (y + n * 0.8) / 1.28, (n - y * 0.8) / 1.28), 0.002)
            plates.box(mid + n * 0.002, (0.5, 0.37, 0.012), (x, y, n), 0.004)
        weld.done('welds', self.weld, self.table, 60)
        bolts.done('bolts', self.bare, self.table)
        plates.done('covers', self.dark, self.table, 30)
        # hoses from the back of the roof down to the neck
        hoses = Solids()
        for s, k in ((1, 0), (1, 1), (-1, 0)):
            a, b = g(-0.95, 1.36, s * (0.16 + 0.1 * k)), g(-1.0, 0.82, s * (0.34 + 0.1 * k))
            hoses.tube(bezier(a, a + np.array([-0.35, 0, 0.05]), b + np.array([-0.4, 0, -0.05]), b, 30), 0.026, 12)
        hoses.done('hoses', self.rubber, self.table)

    def rails(self):
        bolts, clamps, pipes, blocks, weld, leads = (Solids() for _ in range(6))
        rng = np.random.default_rng(9)
        lerp = lambda a, b, t: a + (b - a) * min(1, max(0, t))
        def at(x):  # inner side, width, top, bottom, as in guns.js
            u = (x - 0.5) / 3.2
            return GAP, lerp(.35, .24, u), UP + lerp(.29, .22, u), UP - lerp(.29, .21, u)
        for s in (-1, 1):
            # Straps that hold the halves of each rail against the push of the current.
            for x in (1.15, 1.78, 2.36, 2.9):
                q, w, t, b = at(x)
                o = q + w
                m = 0.004 + (0.045 if x < 1.4 else 0)
                loop = [(b - 0.004, q + 0.05), (b - 0.004, o - 0.055), (b + 0.05, o + m), (t + m - 0.12, o + m), (t + m, o - 0.11), (t + m, q + 0.05)]
                for (y0, z0), (y1, z1) in zip(loop, loop[1:]):
                    p0, p1 = g(x, y0, s * z0), g(x, y1, s * z1)
                    d = p1 - p0
                    L = np.linalg.norm(d)
                    d /= L
                    ax = np.array([1.0, 0, 0])
                    clamps.box((p0 + p1) / 2, (0.13, L + 0.012, 0.024), (ax, d, np.cross(ax, d)), 0.005)
                for dx in (-0.018, 0.018):
                    bolts.bolt(g(x + dx, (b + t) / 2 - 0.06, s * (o + m + 0.006)), (0, -s, 0), 0.0155, rng.random())
                    bolts.bolt(g(x + dx, t - 0.16, s * (o + m + 0.006)), (0, -s, 0), 0.0155, rng.random())
                    bolts.bolt(g(x + dx, t + m + 0.006, s * (q + 0.13)), (0, 0, 1), 0.0135, rng.random())
            # Blocks of insulator between strap and rail, and their screws along the top.
            for x in np.arange(0.95, 3.1, 0.155):
                q, w, t, b = at(x)
                bolts.bolt(g(x, t + 0.001, s * (q + 0.055)), (0, 0, 1), 0.0085, rng.random())
            # Every rib is held by a bolt with a strap of copper under it that carries the current on to the next.
            for i in range(20):
                u = i / 20
                x = self.data['ribs'][i]
                q, w, t, b = at(x)
                top = t + 0.05 - 0.11 * u
                bolts.bolt(g(x, top, s * (q - 0.045)), (0, 0, 1), 0.0125, rng.random())
                if i < 19:
                    x1 = self.data['ribs'][i + 1]
                    q1, _, t1, _ = at(x1)
                    a, c = g(x, top + 0.003, s * (q - 0.012)), g(x1, t1 + 0.05 - 0.11 * (i + 1) / 20 + 0.003, s * (q1 - 0.012))
                    leads.tube(bezier(a, a + (c - a) * 0.3 - np.array([0, 0, 0.035]), c - (c - a) * 0.3 - np.array([0, 0, 0.035]), c, 9), 0.0075, 7)
            for x in (1.12, 1.70, 2.28, 2.86):
                q, w, t, b = at(x)
                blocks.box(g(x, b - 0.004, s * (q + w * 0.45)), (1.085, 0.25, 0.020), None, 0.005)
                for dx in (-0.24, -0.08, 0.08, 0.24):
                    for z in (0.25, 0.68):
                        bolts.bolt(g(x + dx, b - 0.009, s * (q + w * z)), (0, 0, -1), 0.011, rng.random())
            # Two pipes for what cools it, low along the outside, held by clips; at the front they turn into the rail.
            for k, (dy, r) in enumerate(((0.10, 0.021), (0.045, 0.015))):
                pts = []
                for x in np.linspace(0.55, 2.98, 40):
                    q, w, t, b = at(x)
                    pts.append(g(x, b + dy, s * (q + w + 0.028 + 0.004 * k)) + np.array([0, 0, 0.0022 * math.sin(x * 9 + k)]))
                q, w, t, b = at(3.05)
                pts += [g(3.03, b + dy, s * (q + w + 0.02)), g(3.05, b + dy, s * (q + w - 0.01))]
                pipes.tube(pts, r, 12)
            for x in np.arange(0.8, 2.95, 0.29):
                q, w, t, b = at(x)
                clamps.box(g(x, b + 0.075, s * (q + w + 0.034)), (0.035, 0.05, 0.215), None, 0.004)
                bolts.bolt(g(x, b + 0.145, s * (q + w + 0.048)), (0, -s, 0), 0.009, rng.random())
            # Heavy leads from the house into the root of the rail.
            for k in range(3):
                a = g(0.62 - 0.05 * k, 0.9 + 0.05 * k, s * (0.62 + 0.05 * k))
                b = g(1.08 + 0.1 * k, UP - 0.12, s * (at(1.1)[0] + at(1.1)[1] + 0.02))
                blocks.lathe(b, (0, -s, 0), [(0.045, -0.03), (0.045, 0.03), (0.036, 0.045)], 14)
                pipes.tube(bezier(a, a + np.array([0.25, -s * 0.12, -0.02]), b + np.array([-0.05, -s * 0.26, -0.10]), b + np.array([0, -s * 0.04, 0]), 26), 0.027, 12)
            # The face of the casing: a ring plate with bolts; it is cut aslant, the outer side stopping earlier.
            q, w, t, b = at(3.38)
            n = np.array([1.0, -s * 0.35, 0])
            n /= np.linalg.norm(n)
            across = np.array([-n[1], n[0], 0])
            for y, z in ((t - 0.05, 0.05), (t - 0.05, 0.12), (t - 0.17, w - 0.035), (UP - 0.02, w - 0.035), (b + 0.06, w - 0.06), (b + 0.05, 0.05)):
                bolts.bolt(g(3.384 - 0.35 * z, y, s * (q + z)), n, 0.0165, rng.random())
            # The tip: a liner of copper and tungsten on the side the slug runs on, held from outside by a clamp plate.
            blocks_y = UP + 0.0
            leads.box(g(3.44, blocks_y - 0.02, s * (q - 0.008)), (0.50 * TILE, 0.026, 0.25 * TILE), None, 0.005)
            for x in (3.26, 3.40, 3.54, 3.66):
                for y in (UP - 0.10, UP + 0.055):
                    bolts.lathe(g(x, y, s * (q - 0.0155)), (0, s, 0), [(0.013, -0.003), (0.013, 0.0015), (0.009, 0.003)], 14)
            clamps.box(g(3.36, UP - 0.03, s * (q + 0.178)), (0.26 * TILE, 0.022, 0.20 * TILE), None, 0.004)
            for x in (3.27, 3.36, 3.45):
                for y in (UP - 0.095, UP + 0.035):
                    bolts.bolt(g(x, y, s * (q + 0.185)), (0, -s, 0), 0.0125, rng.random())
            for y in (UP - 0.10, UP + 0.03):
                bolts.bolt(g(3.7015, y, s * (q + 0.045)), (1, 0, 0), 0.012, rng.random())
            # The seam where the tip is let into the rail.
            q, w, t, b = at(3.2)
            n = 26
            p = np.linspace(0, 1, n)[:, None]
            a, c = g(3.215, t - 0.095, s * (q + 0.015)), g(3.215, t - 0.095, s * (q + 0.165))
            weld.tube(a + (c - a) * p + rng.normal(0, 0.0012, (n, 3)), 0.009, 7, 0.25, 3)
        bolts.done('rail-bolts', self.bare, self.gun)
        clamps.done('straps', self.dark, self.gun, 30)
        leads.done('leads', self.copper, self.gun)
        pipes.done('pipes', self.rubber, self.gun)
        blocks.done('insulators', self.hose, self.gun, 30)
        weld.done('tip-weld', self.weld, self.gun, 60)

    def ring(self):
        teeth, bolts = Solids(), Solids()
        for i in range(96):
            a = i * 2 * math.pi / 96
            d = np.array([math.cos(a), math.sin(a), 0])
            teeth.box(d * 0.71 * TILE + np.array([0, 0, 0.262 * TILE]), (0.075, 0.05, 0.085), (d, np.array([-d[1], d[0], 0]), np.array([0, 0, 1.0])), 0.006)
        for i in range(40):
            a = (i + 0.5) * 2 * math.pi / 40
            bolts.bolt((math.cos(a) * 0.905 * TILE, math.sin(a) * 0.905 * TILE, 0.212 * TILE), (0, 0, 1), 0.019, i * 0.7)
        teeth.done('teeth', self.bare, self.root, 30)
        bolts.done('ring-bolts', self.bare, self.root)

    def belly(self):
        webs, bolts, pipes = Solids(), Solids(), Solids()
        for i in range(18):
            a = (i + 0.5) * 2 * math.pi / 18
            d, e = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            q = [(0.50, 0.47), (0.50, 0.66), (0.63, 0.735), (0.80, 0.772), (0.80, 0.745), (0.62, 0.66), (0.545, 0.56)]
            pts = [d * r * TILE + np.array([0, 0, h * TILE]) + e * s * 0.011 for s in (-1, 1) for r, h in q]
            n = len(q)
            webs.add(pts, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)])
            bolts.bolt(d * 0.565 * TILE + e * 0.13 + np.array([0, 0, 0.70 * TILE]), d * 0.6 + np.array([0, 0, -0.8]), 0.014, i)
        for k, h in enumerate((0.60, 0.565)):  # what turns with the house is fed by two pipes round its neck
            pipes.tube([(math.cos(a) * (0.525 + 0.01 * k) * TILE, math.sin(a) * (0.525 + 0.01 * k) * TILE, h * TILE) for a in np.linspace(0, 2 * math.pi, 60)], 0.017, 10)
        webs.done('gussets', self.dark, self.table, 30)
        bolts.done('belly-bolts', self.bare, self.table)
        pipes.done('ring-pipes', self.rubber, self.table)

    def deck(self):
        bolts = Solids()
        for x in np.linspace(-1.88, 0.86, 12):
            for s in (-1, 1):
                bolts.bolt(g(x, 0.102, s * 0.885), (0, 0, 1), 0.02, x)
        bolts.done('deck-bolts', self.bare, self.root)
