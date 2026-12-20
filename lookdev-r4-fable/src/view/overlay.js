// Placement preview: paint on the ground showing what a turret would see from the tile under the cursor.
// The stage works out WHICH tiles are in range and visible (that is a game rule); this file only paints them:
//   - visible tiles: the edge of the painted area is white and fades to nothing about a tile inward
//   - tiles in range but hidden behind walls: hatched
//   - the footprint under the turret: green if it can be built there, red if not
// The mesh is rebuilt only when the preview in the draw list changes.
import * as THREE from 'three';
import { GROUND_Y, TRACK_TOP, WALL_H } from './dims.js';
import { tileAt, isWallChar } from '../core/tiles.js';

const SUB = 4; // each tile is painted as 4 x 4 cells so the fade is smooth inside a tile

export class Overlay {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.group = new THREE.Group();
    this.group.renderOrder = 6;
    scene.add(this.group);
    this.key = '';
  }

  clear() {
    for (const o of [...this.group.children]) { this.group.remove(o); o.geometry.dispose(); }
  }

  sync(list, info) {
    const p = list.preview;
    const key = p ? `${list.map.key}:${list.map.rev}:${p.x},${p.y},${p.ok},${p.visible.length},${p.hidden.length}` : '';
    if (key === this.key) return;
    this.key = key;
    this.clear();
    if (!p) return;
    const rows = list.map.rows;
    const surface = (x, y) => {
      const c = tileAt(rows, x, y);
      if (c !== ' ') return (info.floorY.get(`${x},${y}`) || 0) + 0.02;
      for (const t of list.map.tracks) if (x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1) return TRACK_TOP + 0.04;
      return GROUND_Y + 0.03;
    };
    const vis = new Set(p.visible.map(([x, y]) => `${x},${y}`));
    const has = (x, y) => vis.has(`${x},${y}`);
    // distance from a point to the nearest place that is NOT painted (in tiles)
    const edgeDist = (px, py) => {
      const tx = Math.floor(px), ty = Math.floor(py);
      let best = 9;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        if (has(tx + i, ty + j)) continue;
        const dx = Math.max(tx + i - px, 0, px - (tx + i + 1)), dy = Math.max(ty + j - py, 0, py - (ty + j + 1));
        best = Math.min(best, Math.hypot(dx, dy));
      }
      return best;
    };
    const pos = [], col = [], idx = [];
    const quad = (x0, z0, x1, z1, y, c, a) => {
      // c: rgb, a: alpha at the 4 corners [x0z0, x1z0, x1z1, x0z1]
      const k = pos.length / 3;
      pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
      for (let i = 0; i < 4; i++) col.push(c[0], c[1], c[2], a[i]);
      idx.push(k, k + 3, k + 2, k, k + 2, k + 1);
    };
    const alphaAt = (px, py) => {
      const d = edgeDist(px, py);
      return 0.025 + 0.3 * Math.pow(Math.max(0, 1 - d / 0.85), 2.0);
    };
    const white = [1, 1, 1];
    for (const [x, y] of p.visible) {
      const sy = surface(x, y);
      for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) {
        const x0 = x + i / SUB, x1 = x + (i + 1) / SUB, z0 = y + j / SUB, z1 = y + (j + 1) / SUB;
        quad(x0, z0, x1, z1, sy, white, [alphaAt(x0, z0), alphaAt(x1, z0), alphaAt(x1, z1), alphaAt(x0, z1)]);
      }
      // crisp line where the painted area ends
      const w = 0.045;
      if (!has(x + 1, y)) quad(x + 1 - w, y, x + 1, y + 1, sy + 0.004, white, [0.85, 0.85, 0.85, 0.85]);
      if (!has(x - 1, y)) quad(x, y, x + w, y + 1, sy + 0.004, white, [0.85, 0.85, 0.85, 0.85]);
      if (!has(x, y + 1)) quad(x, y + 1 - w, x + 1, y + 1, sy + 0.004, white, [0.85, 0.85, 0.85, 0.85]);
      if (!has(x, y - 1)) quad(x, y, x + 1, y + w, sy + 0.004, white, [0.85, 0.85, 0.85, 0.85]);
    }
    // footprint
    const onWall = isWallChar(tileAt(rows, p.x, p.y));
    const fy = (onWall ? WALL_H + 0.04 : surface(p.x, p.y)) + 0.012;
    const fc = p.ok ? [0.2, 1.0, 0.42] : [1.0, 0.18, 0.12];
    quad(p.x - 0.02, p.y - 0.02, p.x + 1.02, p.y + 1.02, fy, fc, [0.55, 0.55, 0.55, 0.55]);
    const w = 0.07;
    quad(p.x - 0.02, p.y - 0.02, p.x + 1.02, p.y - 0.02 + w, fy + 0.004, fc, [1, 1, 1, 1]);
    quad(p.x - 0.02, p.y + 1.02 - w, p.x + 1.02, p.y + 1.02, fy + 0.004, fc, [1, 1, 1, 1]);
    quad(p.x - 0.02, p.y - 0.02, p.x - 0.02 + w, p.y + 1.02, fy + 0.004, fc, [1, 1, 1, 1]);
    quad(p.x + 1.02 - w, p.y - 0.02, p.x + 1.02, p.y + 1.02, fy + 0.004, fc, [1, 1, 1, 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    const paint = new THREE.Mesh(g, this.mats.m.overlay);
    paint.name = 'previewPaint';
    paint.renderOrder = 6;
    this.group.add(paint);

    // hatched tiles (in range, hidden by walls)
    if (p.hidden.length) {
      const hp = [], hc = [], hu = [], hi = [];
      for (const [x, y] of p.hidden) {
        const sy = surface(x, y), k = hp.length / 3;
        hp.push(x, sy, y, x + 1, sy, y, x + 1, sy, y + 1, x, sy, y + 1);
        hu.push(x, -y, x + 1, -y, x + 1, -y - 1, x, -y - 1);
        for (let i = 0; i < 4; i++) hc.push(1, 1, 1, 0.13);
        hi.push(k, k + 3, k + 2, k, k + 2, k + 1);
      }
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
      hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 4));
      hg.setAttribute('uv', new THREE.Float32BufferAttribute(hu, 2));
      hg.setIndex(hi);
      const hatch = new THREE.Mesh(hg, this.mats.m.hatch);
      hatch.name = 'previewHatch';
      hatch.renderOrder = 6;
      this.group.add(hatch);
    }
  }
}
