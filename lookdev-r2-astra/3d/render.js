import { RoundedBoxGeometry } from "../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js";
import * as T from "../node_modules/three/build/three.module.js";
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(1920, 1080);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateX(Math.PI / 2);
const shapes = [
  new RoundedBoxGeometry(1, 1, 1, 1, 0.083),
  cylinder,
  new T.SphereGeometry(0.5, 10, 7),
];
const materials = [
  new T.MeshStandardMaterial({ roughness: 0.74 }),
  new T.MeshBasicMaterial(),
];
export function render(ctx, f, m) {
  const { ox, oy } = f;
  const camera = new T.OrthographicCamera(
    -ox,
    1920 - ox,
    oy,
    oy - 1080,
    1,
    2000,
  );
  camera.position.z = 1000;
  const scene = new T.Scene();
  const groups = new Map();
  for (const part of m.parts) {
    const kind =
      part.k +
      ([0xff9122, 0xffc578, 0xff7420, 0xffec8a].includes(part.c) ? 3 : 0);
    const key =
      kind +
      10 * (Math.floor(part.x / 144) + 20 * Math.floor(part.y / 144) + 100);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  }
  for (const [batch, items] of groups) {
    const key = batch % 10;
    const mesh = new T.InstancedMesh(
      shapes[key % 3],
      materials[+(key >= 3)],
      items.length,
    );
    mesh.castShadow = mesh.receiveShadow = key < 3;
    const transform = new T.Object3D();
    items.forEach(({ x, y, w, h, a, c, d, z }, i) => {
      transform.position.set(x, -y, z - d / 2 + i * 0.00004);
      transform.rotation.z = -a;
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      mesh.setColorAt(i, new T.Color(c));
    });
    scene.add(mesh);
  }
  scene.add(
    new T.AmbientLight(f.night ? 0xb8cfff : 0xffefdc, f.night ? 0.34 : 0.86),
  );
  const sun = new T.DirectionalLight(
    f.night ? 0xadcfff : 0xfff3e4,
    f.night ? 0.65 : 1.4,
  );
  sun.position.set(-200, 400, 880);
  sun.target.position.set(400, -340, 0);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -800,
    right: 800,
    bottom: -800,
    top: 800,
    far: 2200,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.45;
  scene.add(sun, sun.target);
  for (let { x, y, z, r, power, col } of m.lamps) {
    const light = new T.PointLight(col, (f.raid ? 12500 : 7800) * power, r, 2);
    light.position.set(x, -y, z);
    light.castShadow = power >= 1 || !f.raid;
    light.shadow.mapSize.set(256, 256);
    light.shadow.normalBias = 0.36;
    scene.add(light);
  }
  if (f.raid)
    for (const [y, a] of [
      [m.top, 0.34],
      [m.end, -0.38],
    ]) {
      const light = new T.SpotLight(0xffb865, 23000, 284, 0.24, 0.55, 2);
      light.position.set(m.right + 15, -y, 43);
      light.target.position.set(m.right + 173, -y - 165 * Math.sin(a), 0);
      scene.add(light, light.target);
    }
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0);
  scene.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.shadow) o.shadow.dispose();
  });
}
