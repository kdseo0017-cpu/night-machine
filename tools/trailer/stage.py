"""Builds the scene of a shot and computes it, one frame at a time.
   python stage.py --models M --work W --air air.so --shot low --frame 0 [--width 1280] [--samples 64]
Every frame leaves its layers in the work folder (<shot>/<frame>-*.npz) and a finished picture beside them; what is there
already is not computed again, so a broken run goes on where it stopped."""
import argparse
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import cv2  # noqa: E402
import numpy as np  # noqa: E402
import OpenEXR  # noqa: E402
from mathutils import Vector  # noqa: E402

import picture  # noqa: E402
import shots  # noqa: E402

FAR = 160.0


class Stage:
    def __init__(self, a):
        self.a = a
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = sc = bpy.context.scene
        sc.render.engine = 'CYCLES'
        c = sc.cycles
        c.device, c.use_denoising, c.denoiser = 'CPU', True, 'OPENIMAGEDENOISE'
        c.use_adaptive_sampling, c.adaptive_threshold, c.adaptive_min_samples = True, a.noise, 12
        c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 3, 2, 2, 4
        c.sample_clamp_indirect, c.sample_clamp_direct = 4, 0
        c.caustics_reflective = c.caustics_refractive = False
        sc.render.use_persistent_data = True
        sc.render.image_settings.file_format = 'OPEN_EXR'
        sc.render.image_settings.color_depth = '32'
        w = sc.world = bpy.data.worlds.new('night')
        w.use_nodes = True
        t = w.node_tree
        bg = t.nodes['Background']
        bg.inputs[1].default_value = 1.0
        self.shot = shots.SHOTS[a.shot](self)
        sky = self.shot.sky
        n = t.nodes.new('ShaderNodeSeparateXYZ')
        t.links.new(t.nodes.new('ShaderNodeTexCoord').outputs['Generated'], n.inputs[0])
        r = t.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*sky[0], 1), (*sky[1], 1)
        r.color_ramp.elements[1].position = 0.6
        t.links.new(n.outputs[2], r.inputs[0])
        t.links.new(r.outputs[0], bg.inputs[0])
        c = bpy.data.cameras.new('eye')
        self.cam = bpy.data.objects.new('eye', c)
        sc.collection.objects.link(self.cam)
        sc.camera = self.cam
        c.sensor_width, c.clip_start, c.clip_end = 36, 0.05, 400
        lc = bpy.data.cameras.new('lamp-eye')
        self.lamp_cam = bpy.data.objects.new('lamp-eye', lc)
        lc.clip_start, lc.clip_end = 0.25, 400
        sc.collection.objects.link(self.lamp_cam)
        m = bpy.data.materials.new('distance')
        m.use_nodes = True
        m.node_tree.nodes.clear()
        e, o, d = (m.node_tree.nodes.new('ShaderNode' + k) for k in ('Emission', 'OutputMaterial', 'CameraData'))
        m.node_tree.links.new(d.outputs['View Z Depth'], e.inputs['Strength'])
        m.node_tree.links.new(e.outputs[0], o.inputs[0])
        m.cycles.emission_sampling = 'NONE'  # else every triangle of the scene would count as a lamp
        self.distance = m
        self.front = [o for o in bpy.data.objects if o.get('front')]
        self.back = [o for o in bpy.data.objects if o.type == 'MESH' and not o.get('front')]

    def shoot(self, w, h, samples, camera=None, depth=False, only=None):
        """One rendering, as numbers. only: 'back' = what stands in front is felt but not seen; 'front' = nothing else is seen."""
        sc, c = self.scene, self.scene.cycles
        sc.camera = camera or self.cam
        sc.render.resolution_x, sc.render.resolution_y = w, h
        c.samples, c.use_denoising, c.use_adaptive_sampling = samples, not depth, not depth
        bpy.context.view_layer.material_override = self.distance if depth else None
        for o in self.front:
            o.visible_camera = only != 'back'
        for o in self.back:
            o.is_holdout = only == 'front'
        sc.render.film_transparent = depth or only == 'front'
        sc.render.use_motion_blur = bool(self.a.blur) and not depth
        dof, self.cam.data.dof.use_dof = self.cam.data.dof.use_dof, self.cam.data.dof.use_dof and not depth
        path = os.path.join(self.a.work, f'tmp-{os.getpid()}.exr')
        sc.render.filepath = path
        sc.render.image_settings.color_mode = 'RGBA'
        bpy.ops.render.render(write_still=True)
        self.cam.data.dof.use_dof = dof
        with OpenEXR.File(path) as f:
            x = np.array(f.channels()['RGBA'].pixels, np.float32)
        os.remove(path)
        return np.where(x[..., 3] < 0.5, FAR, x[..., 0]).astype(np.float32) if depth else x

    def aim(self, frame):
        eye, target, lens, stop, focus = self.shot.camera(frame / 24)
        cam = self.cam
        cam.location, cam.rotation_mode = eye, 'QUATERNION'
        cam.rotation_quaternion = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y')
        cam.data.lens = lens
        cam.data.dof.use_dof, cam.data.dof.aperture_fstop, cam.data.dof.focus_distance, cam.data.dof.aperture_blades = True, stop, focus, 9

    def key(self, lo, hi):
        """Write down where everything is in every frame, for the blur of what moves."""
        for f in range(lo - 1, hi + 2):
            self.shot.move(f / 24)
            self.aim(f)
            for o in [self.cam, *self.shot.moving()]:
                o.keyframe_insert('location', frame=f)
                o.keyframe_insert('rotation_quaternion' if o.rotation_mode == 'QUATERNION' else 'rotation_euler', frame=f)

    def place(self, frame):
        self.scene.frame_set(frame)
        self.shot.move(frame / 24)
        self.aim(frame)
        bpy.context.view_layer.update()

    def layer(self, name, lo, hi):
        """One layer of all frames in a row: nothing but the movement changes in between, so little is sent anew."""
        a, w, h = self.a, self.a.width, self.a.width * 9 // 16
        k = 2 if w > 700 else 1
        for i in range(lo, hi + 1, a.step):
            path = f'{self.folder}/{i:04d}-{name}.npy'
            if os.path.exists(path) and not a.again:
                continue
            t = time.time()
            self.place(i)
            if name.startswith('lamp'):
                l = self.shot.beams[int(name[4:])]
                b = l.beam()
                self.lamp_cam.location, self.lamp_cam.rotation_euler = b['at'], l.root.rotation_euler
                self.lamp_cam.data.angle = 2 * b['angle'] * 1.08
                x = np.flipud(self.shoot(512, 512, 1, camera=self.lamp_cam, depth=True))
            elif name.endswith('_z'):
                x = self.shoot(w * k, h * k, 1, depth=True, only=name[:-2])
            else:
                x = self.shoot(w, h, a.samples if name == 'back' else max(12, a.samples // 2), only=name).astype(np.float16)
            np.save(path + '.tmp.npy', x)
            os.replace(path + '.tmp.npy', path)
            print(f'{name} {i}: {time.time() - t:.1f} s', flush=True)

    def run(self, lo, hi):
        a = self.a
        self.folder = os.path.join(a.work, f'{a.shot}-{a.width}')
        os.makedirs(self.folder, exist_ok=True)
        lamps = [f'lamp{i}' for i in range(len(self.shot.beams))]
        names = ['back', *(['front'] if self.front else []), 'back_z', *(['front_z'] if self.front else []), *lamps]
        for n in names:
            if not a.only or n in a.only.split(','):
                self.layer(n, lo, hi)
        for i in range(lo, hi + 1, a.step):
            files = {n: f'{self.folder}/{i:04d}-{n}.npy' for n in names}
            if not all(map(os.path.exists, files.values())):
                continue
            self.place(i)
            facts = self.facts(i)
            np.savez(f'{self.folder}/{i:04d}-facts.npz', **facts)
            t = time.time()
            picture.save(f'{self.folder}/{i:04d}.png', picture.compose(picture.gather(self.folder, i), a.air, i))
            print(f'film {i}: {time.time() - t:.1f} s', flush=True)

    def facts(self, i):
        """What the air of this frame depends on besides the layers."""
        s, cam = self.shot, self.cam
        R, tx = np.array(cam.matrix_world.to_3x3()), 18 / cam.data.lens
        spots = []
        for l in s.beams:
            b = l.beam()
            spots.append([*b['at'], *b['dir'], math.cos(b['angle']), math.cos(b['angle'] * 0.62), *b['color'], math.tan(b['angle'] * 1.08), 0.06])
        return dict(view=np.concatenate([np.array(cam.location), R[:, 0], R[:, 1], -R[:, 2], [tx, tx * 9 / 16]]),
                    spots=np.array(spots, np.float32).reshape(-1, 13), glows=np.array(s.glows(i / 24), np.float32).reshape(-1, 9),
                    par=np.array([*s.air(i / 24), FAR, *s.blown(i / 24)], np.float32), fog=np.array(s.fog, np.float32), haze=s.haze, exposure=s.exposure, bodies=s.bodies)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    for k, v in dict(models=None, work=None, air=None, shot='low', frame='0', only='', width=1280, samples=64, noise=0.03, step=1, chunk=12).items():
        p.add_argument('--' + k, default=v, type=type(v) if v is not None else str)
    p.add_argument('--again', action='store_true')
    p.add_argument('--blur', action='store_true')
    a = p.parse_args()
    t = time.time()
    stage = Stage(a)
    print(f'scene {time.time() - t:.1f} s', flush=True)
    if ',' in a.frame:  # single frames
        for f in map(int, a.frame.split(',')):
            stage.run(f, f)
        sys.exit()
    lo, _, hi = a.frame.partition('-')
    lo, hi = int(lo), int(hi or lo)
    if a.blur:
        t = time.time()
        stage.scene.render.fps = 24
        stage.scene.render.motion_blur_shutter = 0.5
        stage.key(lo, hi)
        print(f'movement {time.time() - t:.1f} s', flush=True)
    for first in range(lo, hi + 1, a.chunk * a.step):  # in pieces: each is finished before the next begins
        stage.run(first, min(hi, first + (a.chunk - 1) * a.step))
