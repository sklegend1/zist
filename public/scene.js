// The island as seen on screen. Everything repeated (trees, bushes, fruit, grass) is drawn with
// instancing, so a rich scene costs only a few dozen draw calls. If frames still come slowly,
// quality steps down by itself.
import * as THREE from 'three';
import { beast, LEG, LIGHTS, person, TALL } from '/figures.js';
import { duet, DUETS, pose, schedule } from '/poses.js';

export const TINT = ['#e8b06a', '#7fa8e8', '#d987b5', '#9ecb74'];
export const PAINT = { purple: 0x8a4fc4, orange: 0xf08a2c, blue: 0x3f7fe0, white: 0xf4f1e6, pink: 0xf07fb0, yellow: 0xf2cf3a, red: 0xd8392f, silver: 0xdfe9f5, indigo: 0x5b5bf0, crimson: 0xf0365e, jade: 0x2fe39a, violet: 0x9a4fe0, teal: 0x2fb5a8, raw: 0xb8433f, roast: 0x7a4526 };
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

// Joins coloured parts into one geometry. A part may shade from a darker foot to its own colour.
function merge(parts) {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color(), dark = new THREE.Color();
  for (const [geo, matrix, color, foot] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      c.set(color);
      if (foot !== undefined) c.lerp(dark.set(foot), 1 - (p.getY(i) - min.y) / (max.y - min.y || 1));
      col.push(c.r, c.g, c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
// A soft uneven ball, for leaves and stones.
function blob(rough, seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + rough * (Math.sin(x * 4.1 + seed) * Math.cos(z * 3.7 - seed) + Math.sin(y * 5.3 + seed * 2) * 0.5);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  // Facets become smooth when every copy of a corner shares one normal.
  const sum = new Map(), n = g.attributes.normal, key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); (sum.get(k) || sum.set(k, V(0, 0, 0)).get(k)).add(V(n.getX(i), n.getY(i), n.getZ(i))); }
  for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

const cyl = (a, b, h, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const ball = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const leaf = [blob(0.17, 1, 1), blob(0.17, 5, 1), blob(0.19, 9, 1)];
// A crown of many small leaf clumps, brighter towards the top.
function crown(count, wide, tall, y, size, tones, foot) {
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count, up = 1 - 2 * t, round = Math.sqrt(1 - up * up) * wide, a = i * 2.4, s = size * (0.8 + hash(i, count) * 0.45);
    return [leaf[i % 3], at(Math.cos(a) * round, y + up * tall, Math.sin(a) * round, s, s * 0.86, s, 0, a, 0), tones[up > 0.35 ? 2 : up > -0.3 ? 1 : 0], foot];
  });
}
const TREES = [
  merge([ // oak
    [cyl(0.1, 0.18, 1.1), at(0, 0.5, 0), 0x7a5a3c, 0x4b3524], [cyl(0.04, 0.07, 0.6), at(0.2, 1, 0.05, 1, 1, 1, 0, 0, -0.8), 0x7a5a3c],
    ...crown(11, 0.52, 0.42, 1.62, 0.38, [0x4f8538, 0x659c40, 0x7fb24b], 0x33602c), [leaf[1], at(0, 1.6, 0, 0.55, 0.45, 0.55), 0x4f8538, 0x33602c],
  ]),
  merge([ // pine
    [cyl(0.07, 0.14, 1), at(0, 0.45, 0), 0x6b4c33, 0x412d1e],
    ...[[0.72, 0.8, 0.85], [0.62, 0.78, 1.18], [0.51, 0.74, 1.5], [0.4, 0.68, 1.82], [0.28, 0.6, 2.12], [0.16, 0.5, 2.42]].map(([r, h, y], i) => [new THREE.ConeGeometry(r, h, 9), at(0, y, 0, 1, 1, 1, 0.05 * (i % 2 ? 1 : -1), i * 1.3, 0.04), 0x4a8557, 0x1f4a34]),
  ]),
  merge([ // birch
    [cyl(0.045, 0.085, 1.7), at(0, 0.8, 0, 1, 1, 1, 0, 0, 0.05), 0xe6e1d2, 0xb5ab95], ...[0.45, 0.8, 1.1].map((y, i) => [cyl(0.068 - i * 0.006, 0.07 - i * 0.006, 0.05), at(-y * 0.05 + 0.04, y, 0), 0x55504a]),
    ...crown(10, 0.36, 0.58, 1.8, 0.26, [0x7fa63f, 0x97bb4a, 0xb0cf5e], 0x5e8a36), [leaf[2], at(0, 1.75, 0, 0.32, 0.5, 0.32), 0x7fa63f, 0x5e8a36],
  ]),
];
const BUSH = merge([[leaf[0], at(0, 0.24, 0, 0.34, 0.3, 0.34), 0x6a9c45, 0x34582b], [leaf[1], at(0.2, 0.2, 0.12, 0.22), 0x77aa4c, 0x34582b], [leaf[2], at(-0.2, 0.2, 0.08, 0.24), 0x5f9040, 0x2f5128], [leaf[1], at(0.02, 0.2, -0.22, 0.22), 0x5f9040, 0x2f5128]]);
const CROP = merge([0, 1, 2, 3, 4].map((i) => [blob(0.05, i, 1), at(Math.cos(i * 1.26) * 0.15, 0.26, Math.sin(i * 1.26) * 0.15, 0.1, 0.28, 0.05, Math.sin(i * 1.26) * 0.5, -i * 1.26, -Math.cos(i * 1.26) * 0.5), 0xa5cf5a, 0x567f33]));
const STICKS = merge([0, 1, 2].map((i) => [cyl(0.025, 0.035, 0.6, 5), at(0.4 + i * 0.02, 0.05 + i * 0.045, 0.28, 1, 1, 1, Math.PI / 2, 0, i * 0.8), 0xa07a4e]));
const SOIL = merge([[blob(0.1, 3), at(0, 0, 0, 0.44, 0.1, 0.44), 0x7a5637, 0x4d3420]]);
const SHROOM = [[0, 0, 1], [0.2, 0.1, 0.7], [-0.14, 0.17, 0.55]];
const STEM = merge(SHROOM.map(([x, z, s]) => [cyl(0.045, 0.07, 0.3), at(x, 0.14 * s, z, s), 0xf3ead6, 0xcfc2a6]));
const CAPS = merge(SHROOM.map(([x, z, s]) => [new THREE.SphereGeometry(0.19, 14, 7, 0, 6.3, 0, 1.6), at(x, 0.27 * s, z, s, s * 0.85, s), 0xffffff, 0xc8c8c8]));
const SPOTS = merge(SHROOM.flatMap(([x, z, s]) => [0, 1, 2, 3].map((i) => [ball(0.032, 6, 5), at(x + Math.cos(i * 1.9) * 0.12 * s * (i ? 1 : 0.1), (0.27 + (i ? 0.11 : 0.16)) * s, z + Math.sin(i * 1.9) * 0.12 * s * (i ? 1 : 0.1), s), 0xfffaf0])));
// The other island: trees like giant lanterns and bare coils, violet bushes, standing stones.
const helix = (turns, wide, tall, thick) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: turns * 8 + 1 }, (_, i) => { const t = i / (turns * 8); return V(Math.cos(t * turns * 6.283) * wide * (1 - t * 0.55), t * tall, Math.sin(t * turns * 6.283) * wide * (1 - t * 0.55)); })), turns * 14, thick, 6);
const FAR_TREES = [
  { body: merge([[cyl(0.09, 0.2, 2.1, 9), at(0, 1, 0, 1, 1, 1, 0, 0, 0.06), 0x6d5f86, 0x2c2440], [new THREE.SphereGeometry(0.95, 20, 8, 0, 6.3, 0, 1.45), at(-0.06, 1.75, 0, 1, 0.62, 1), 0x4b3a7e, 0x2a5f7a], [cyl(0.05, 0.09, 0.9, 7), at(0.42, 0.42, 0.2, 1, 1, 1, 0, 0, -0.12), 0x6d5f86, 0x2c2440], [new THREE.SphereGeometry(0.4, 14, 6, 0, 6.3, 0, 1.45), at(0.47, 0.75, 0.2, 1, 0.65, 1), 0x4b3a7e, 0x2a5f7a]]),
    glow: merge([...Array.from({ length: 13 }, (_, i) => [ball(0.045 + hash(i) * 0.04, 7, 5), at(-0.06 + Math.cos(i * 2.4) * (0.25 + (i % 4) * 0.19), 2.34 - (i % 4) * 0.1, Math.sin(i * 2.4) * (0.25 + (i % 4) * 0.19)), 0x7dffe6]), ...Array.from({ length: 9 }, (_, i) => [cyl(0.008, 0.012, 0.35 + hash(i, 3) * 0.3, 4), at(-0.06 + Math.cos(i * 0.7) * 0.72, 1.62, Math.sin(i * 0.7) * 0.72), 0x59d8ff])]) },
  { body: merge([[helix(2, 0.42, 2.5, 0.075), at(0, -0.1, 0), 0x51466e, 0x1f1a30], [helix(1, 0.3, 1.5, 0.05), at(0.1, -0.05, 0.1, 1, 1, 1, 0, 2.2, 0), 0x51466e, 0x1f1a30]]),
    glow: merge([[ball(0.17, 14, 10), at(0.19, 2.42, 0), 0xffb8f4], [ball(0.1, 10, 8), at(0.02, 1.46, 0.2), 0xc59bff], ...[0, 1, 2, 3].map((i) => [ball(0.05, 7, 5), at(Math.cos(i * 1.9) * 0.36, 0.5 + i * 0.4, Math.sin(i * 1.9) * 0.36), 0xffb8f4])]) },
];
const FAR_BUSH = merge([[leaf[0], at(0, 0.2, 0, 0.3, 0.26, 0.3), 0x4e3f86, 0x1d1836], ...[0, 1, 2, 3, 4, 5].map((i) => [new THREE.ConeGeometry(0.05, 0.55, 6), at(Math.cos(i * 1.05) * 0.2, 0.32, Math.sin(i * 1.05) * 0.2, 1, 1, 1, Math.sin(i * 1.05) * 0.6, 0, -Math.cos(i * 1.05) * 0.6), 0x3f7f9c, 0x231c44])]);
const MENHIR = merge([[blob(0.07, 4, 1), at(0, 0.85, 0, 0.3, 1.1, 0.22), 0x6a6f85, 0x2f3142]]);
const RUNE = merge([[new THREE.BoxGeometry(0.03, 0.8, 0.02), at(0, 0.95, 0.225), 0x7dffe6], [new THREE.BoxGeometry(0.2, 0.03, 0.02), at(0, 1.18, 0.222), 0x7dffe6], [new THREE.BoxGeometry(0.03, 0.26, 0.02), at(0.07, 0.8, 0.224, 1, 1, 1, 0, 0, 0.8), 0x7dffe6], [new THREE.BoxGeometry(0.03, 0.26, 0.02), at(-0.07, 1, 0.224, 1, 1, 1, 0, 0, -0.8), 0x7dffe6]]);
const CRYSTAL = merge([[new THREE.OctahedronGeometry(0.14), at(0, 0.24, 0, 0.7, 2.1, 0.7, 0.1, 0, 0.15), 0x8fe9ff, 0x5b4fd0], [new THREE.OctahedronGeometry(0.1), at(0.12, 0.13, 0.05, 0.7, 1.7, 0.7, 0, 0, -0.5), 0xb8a8ff, 0x5b4fd0], [new THREE.OctahedronGeometry(0.09), at(-0.1, 0.11, 0.03, 0.7, 1.6, 0.7, 0.3, 0, 0.6), 0x8fe9ff, 0x5b4fd0]]);
const PLANK = new THREE.BoxGeometry(0.27, 0.05, 0.86);
const FRUIT = {
  meat: merge([[blob(0.12, 3, 1), at(0, 0, 0, 0.13, 0.085, 0.09), 0xffffff, 0xb9b0a8], [cyl(0.018, 0.018, 0.2, 6), at(0.14, 0.01, 0, 1, 1, 1, 0, 0, 1.4), 0xffffff], [ball(0.03, 7, 5), at(0.24, 0.03, 0), 0xffffff]]),
  fan: merge([[new THREE.CylinderGeometry(0.17, 0.02, 0.05, 14, 1, false, 0, 3.6), at(0, 0.03, 0, 1, 1, 1, 1.3, 0, 0), 0xffffff, 0xbfbfbf]]), spiral: helix(2, 0.1, 0.3, 0.032).translate(0, -0.12, 0),
  lantern: merge([[ball(0.13, 12, 9), at(0, 0, 0, 0.85, 1.15, 0.85), 0xffffff, 0xd0d0d0], [cyl(0.05, 0.05, 0.05), at(0, 0.15, 0), 0x777777]]), star: merge([0, 1, 2].map((i) => [new THREE.OctahedronGeometry(0.15), at(0, 0, 0, 0.38, 1.1, 0.38, 0, 0, i * 1.047), 0xffffff, 0xd8d8d8])),
  pod: new THREE.CapsuleGeometry(0.075, 0.18, 4, 9), bulb: ball(0.135, 9, 7), cone: new THREE.ConeGeometry(0.12, 0.28, 10), knot: new THREE.TorusKnotGeometry(0.08, 0.036, 28, 5),
  gourd: new THREE.LatheGeometry([[0, -0.15], [0.12, -0.13], [0.15, -0.04], [0.08, 0.07], [0.075, 0.13], [0, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)), 11),
  bell: new THREE.LatheGeometry([[0, 0.12], [0.06, 0.1], [0.08, 0], [0.15, -0.11], [0.12, -0.11], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 11),
};
const BLADES = (() => { // one tuft of grass
  const pos = [], nor = [], col = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3, r = 0.05 + (i % 3) * 0.035, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.17 + (i % 3) * 0.05, w = 0.018;
    pos.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + Math.cos(a) * 0.07, h, z + Math.sin(a) * 0.07);
    for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    col.push(0.62, 0.66, 0.6, 0.62, 0.66, 0.6, 1, 1, 0.9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
})();
const FLOWER = merge([[cyl(0.008, 0.01, 0.2, 4), at(0, 0.1, 0), 0x5d8a3a], ...[0, 1, 2, 3, 4].map((i) => [ball(0.03, 6, 4), at(Math.cos(i * 1.257) * 0.04, 0.21, Math.sin(i * 1.257) * 0.04, 1, 0.5, 1), 0xffffff]), [ball(0.024, 6, 4), at(0, 0.22, 0), 0xf3c944]]);
const REED = merge([...Array.from({ length: 7 }, (_, i) => [cyl(0.006, 0.012, 0.5 + hash(i) * 0.4, 4), at(Math.cos(i * 2.4) * 0.13, 0.28, Math.sin(i * 2.4) * 0.13, 1, 1, 1, Math.sin(i) * 0.12, 0, Math.cos(i) * 0.12), 0x8fa457, 0x4f6b38]), ...[0, 2, 5].map((i) => [new THREE.CapsuleGeometry(0.022, 0.09, 3, 7), at(Math.cos(i * 2.4) * 0.16, 0.6 + hash(i) * 0.14, Math.sin(i * 2.4) * 0.16), 0x6b4526])]);
const FERN = merge(Array.from({ length: 7 }, (_, i) => [new THREE.OctahedronGeometry(1), at(Math.cos(i * 0.9) * 0.17, 0.14, Math.sin(i * 0.9) * 0.17, 0.2, 0.025, 0.06, 0, -i * 0.9, 0.55), 0x4f8f45, 0x2b5a30]));
const LOG = merge([[cyl(0.11, 0.13, 1, 9), at(0, 0.1, 0, 1, 1, 1, 0, 0, Math.PI / 2), 0x6d5138, 0x46331f], [cyl(0.095, 0.095, 0.01, 9), at(0.503, 0.1, 0, 1, 1, 1, 0, 0, Math.PI / 2), 0xc9a878], [leaf[0], at(-0.2, 0.2, 0, 0.2, 0.05, 0.11), 0x5f8f3d]]);
const HUT = merge([
  ...Array.from({ length: 9 }, (_, i) => i - 4).flatMap((i) => [-1, 1].map((s) => [cyl(0.03, 0.04, 1.35, 6), at(i * 0.13, 0.52, s * 0.36, 1, 1, 1, -s * 0.62, hash(i, s) * 0.2, (hash(i, s + 5) - 0.5) * 0.12), hash(i, s) > 0.5 ? 0xa57d52 : 0x8d6843, 0x5d4229])),
  [cyl(0.035, 0.035, 1.35, 6), at(0, 1.03, 0, 1, 1, 1, 0, 0, Math.PI / 2), 0x7a5838],
  // Overlapping leaf mats lie on both slopes, following the lean of the sticks.
  ...[-1, 1].flatMap((s) => [0, 1, 2].flatMap((row) => [-1, 0, 1].map((k) => [leaf[(row + k + 1) % 3], at(k * 0.4 + (row % 2) * 0.09, 0.42 + row * 0.22, s * (0.49 - row * 0.15), 0.29, 0.21, 0.05, -s * 0.62, 0, k * 0.1), [0x7f8f3c, 0x6d8a3e, 0x8a9a48][(row + k + 1) % 3], 0x4f6a30]))),
]);

const GROUNDS = [['heath', 0xc9ad58, 0xa98f45], ['wood', 0x4a7038, 0x5d7a3a], ['marsh', 0x5b6b3a, 0x46583f], ['rock', 0x8d8a84, 0x716e6b]];
const paint = (extra) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, ...extra });
const clock = { value: 0 };
// Leaves and grass lean with the wind: more the higher a point stands, each plant in its own rhythm.
function windy(material, strength, blades = false) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.vertexShader = `uniform float uTime;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
        float lean = position.y * position.y * ${strength.toFixed(3)};
        transformed.x += sin(uTime * 1.7 + phase) * lean;
        transformed.z += cos(uTime * 1.3 + phase) * lean * 0.6;
      #endif`);
    // Both sides of a blade are lit like the ground it grows from.
    if (blades) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  material.customProgramCacheKey = () => `wind${strength}${blades}`;
  return material;
}

export function createScene(view) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  view.prepend(renderer.domElement);
  const stage = new THREE.Scene();
  stage.fog = new THREE.Fog(0xffffff, 45, 130);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 400);
  const sun = new THREE.DirectionalLight(0xfff1d8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  const glow = new THREE.HemisphereLight(0xdcefff, 0x6d7a4c, 1.4);
  stage.add(sun, sun.target, glow);

  // Sky: a dome shading from horizon to zenith, with stars at night.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { low: { value: new THREE.Color() }, high: { value: new THREE.Color() } },
    vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 low, high; varying float h; void main() { gl_FragColor = vec4(mix(low, high, smoothstep(0.0, 0.55, h)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 500 }, (_, i) => { const a = hash(i) * 6.283, y = 0.08 + hash(i, 2) * 0.92, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r * 280, y * 280, Math.sin(a) * r * 280]; }).flat(), 3)),
    new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  dome.renderOrder = -2;
  stars.renderOrder = -1;
  stage.add(dome, stars);

  const waterMaterial = (color, opacity) => {
    const m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.22, metalness: 0.1 });
    m.onBeforeCompile = (s) => { // moving ripples, by tilting the surface normal only
      s.uniforms.uTime = clock;
      s.vertexShader = `varying vec2 vSea;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xz;');
      s.fragmentShader = `uniform float uTime; varying vec2 vSea;\n${s.fragmentShader}`.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 w = vec2(sin(vSea.x * 1.9 + uTime * 0.9 + sin(vSea.y * 1.3)) + sin(vSea.y * 3.1 - uTime * 1.3) * 0.5, cos(vSea.y * 2.1 + uTime * 0.8 + sin(vSea.x * 1.1)) + cos(vSea.x * 2.7 + uTime * 1.1) * 0.5);
        normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, w.y, 0.0)).xyz * 0.09);`);
    };
    m.customProgramCacheKey = () => 'water';
    return m;
  };
  const M = { solid: paint(), tree: windy(paint(), 0.012), leaf: windy(paint(), 0.09), grass: windy(paint({ side: THREE.DoubleSide }), 1.1, true), fruit: new THREE.MeshStandardMaterial({ roughness: 0.42 }), land: paint({ roughness: 1 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }), shine: new THREE.MeshBasicMaterial(), sea: waterMaterial(0x2b8a9c, 0.86), pool: waterMaterial(0x4cb8c9, 0.82) };

  // ---------- Instances ----------
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), color = new THREE.Color();
  class Batch {
    constructor(geometry, material, size, { shadow = true, receive = true } = {}) {
      this.mesh = new THREE.InstancedMesh(geometry, material, size);
      Object.assign(this.mesh, { castShadow: shadow, receiveShadow: receive, frustumCulled: false, count: 0 });
      this.size = size;
    }
    add(matrix, tint) {
      const i = this.mesh.count;
      if (i >= this.size) return -1;
      this.mesh.count++;
      this.mesh.setMatrixAt(i, matrix);
      if (tint !== undefined) this.mesh.setColorAt(i, color.set(tint));
      this.touch();
      return i;
    }
    set(i, matrix) { if (i >= 0) { this.mesh.setMatrixAt(i, matrix); this.mesh.instanceMatrix.needsUpdate = true; } }
    clear() { this.mesh.count = 0; }
    touch() { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }

  let land = null, info = null, frame = null, Y = null, pools = [];
  let wild = new Map(); // thing id -> [{ batch, index, matrix }] shown only while ripe
  let herd = null; // the beasts, one set of instances per kind
  let farm = null, grass = null, motes = null, cropKey = '', spent = null, spentKey = null;
  const place = (v) => v - (info.size - 1) / 2;
  const cell = (x, z) => {
    const cx = Math.max(0, Math.min(Y[0].length - 1, x)), cz = Math.max(0, Math.min(Y.length - 1, z));
    return Y[cz][cx] - (Math.abs(x - cx) + Math.abs(z - cz)) * 0.35; // beyond the map the ground sinks into the sea
  };
  const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  function heightAt(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z), row = (k) => cubic(cell(ix - 1, iz + k), cell(ix, iz + k), cell(ix + 1, iz + k), cell(ix + 2, iz + k), x - ix);
    return cubic(row(-1), row(0), row(1), row(2), z - iz);
  }
  // Where a thing stands: slightly off its tile, so nothing looks laid out on a grid.
  const spot = (id, x, z, loose = 0.27) => { const px = x + (hash(id, 1) - 0.5) * 2 * loose, pz = z + (hash(id, 2) - 0.5) * 2 * loose; return V(place(px), heightAt(px, pz), place(pz)); };

  // The bridge hangs in a shallow curve between its two shores.
  let span = null;
  const deck = (x) => { const t = Math.max(0, Math.min(1, (x - span.a) / (span.b - span.a))); return span.ya + (span.yb - span.ya) * t - Math.sin(t * Math.PI) * 0.16; };
  const standing = (x, z) => (span && x > span.a + 0.45 && x < span.b - 0.45 && Math.abs(z - span.z) < 0.9 ? deck(x) + 0.03 : heightAt(x, z));

  function shape() {
    const n = info.size, wide = info.tiles[0].length;
    Y = info.heights.map((row) => row.map((h) => (h - 0.05) * (h < 0.05 ? 3.2 : 1.9)));
    pools = [];
    const done = new Set();
    for (let z = 0; z < n; z++) for (let x = 0; x < wide; x++) {
      if (info.tiles[z][x] !== 'pool' || done.has(`${x},${z}`)) continue;
      const group = [[x, z]];
      done.add(`${x},${z}`);
      for (const [gx, gz] of group) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const k = `${gx + dx},${gz + dz}`;
        if (info.tiles[gz + dz]?.[gx + dx] === 'pool' && !done.has(k)) { done.add(k); group.push([gx + dx, gz + dz]); }
      }
      const cx = group.reduce((a, g) => a + g[0], 0) / group.length, cz = group.reduce((a, g) => a + g[1], 0) / group.length;
      let level = Infinity;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) level = Math.min(level, cell(Math.round(cx) + dx, Math.round(cz) + dz));
      pools.push({ x: cx, z: cz, level: Math.max(0.08, level - 0.05), group });
    }
    for (const p of pools) for (const [x, z] of p.group) Y[z][x] = p.level - 0.5;
    const b = info.bridge;
    span = b ? { ...b, ya: Math.max(0.3, heightAt(b.a, b.z)), yb: Math.max(0.3, heightAt(b.b, b.z)) } : null;
  }

  function terrain() {
    const pad = 6, step = 3, w = (info.tiles[0].length + pad * 2) * step + 1, deep = (info.tiles.length + pad * 2) * step + 1;
    const pos = new Float32Array(w * deep * 3), col = new Float32Array(w * deep * 3), index = [];
    const c = new THREE.Color(), t = new THREE.Color(), edgeTint = new THREE.Color();
    for (let j = 0; j < deep; j++) for (let i = 0; i < w; i++) {
      const x = i / step - pad, z = j / step - pad, k = (j * w + i) * 3;
      const flat = heightAt(x, z), y = flat + (hash(i, j) - 0.5) * 0.04 * THREE.MathUtils.smoothstep(flat, 0.25, 0.6);
      pos.set([place(x), y, place(z)], k);
      const patch = Math.sin(x * 0.55 + Math.sin(z * 0.4) * 1.7) * 0.5 + 0.5;
      c.set(0x7a9f45).lerp(t.set(0x56873c), patch).lerp(t.set(0x9aa850), Math.max(0, Math.min(1, y - 1.1)) * 0.6);
      // Each kind of ground has its own colour, blended across the borders.
      const g = GROUNDS.map(() => 0), gx = Math.floor(x), gz = Math.floor(z), fx = x - gx, fz = z - gz;
      for (const [dx, dz, k] of [[0, 0, (1 - fx) * (1 - fz)], [1, 0, fx * (1 - fz)], [0, 1, (1 - fx) * fz], [1, 1, fx * fz]]) { const n = GROUNDS.findIndex(([name]) => name === info.tiles[gz + dz]?.[gx + dx]); if (n >= 0) g[n] += k; }
      GROUNDS.forEach(([, a, b], n) => { if (g[n]) c.lerp(t.set(a).lerp(edgeTint.set(b), Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.5) * 0.5 + 0.5), Math.min(1, g[n] * 0.95)); });
      if (x < info.size) c.lerp(t.set(0xf2f4f2), THREE.MathUtils.smoothstep(y + (hash(i, j) - 0.5) * 0.25, 2.75, 3.15)); // a white cap on the highest ground
      const odd = x > info.size + 1.5; // beyond the strait: glowing moss in teal and violet, black dust at the shore
      if (odd) c.set(0x1f7f78).lerp(t.set(0x4a3a8c), patch).lerp(t.set(0x35b59a), Math.max(0, Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.3 - x * 0.6)) * 0.55);
      const edge = y + (hash(i * 0.37, j * 0.41) - 0.5) * 0.08;
      c.lerp(t.set(odd ? 0x3a3646 : 0xdcc48c), 1 - THREE.MathUtils.smoothstep(edge, 0.17, 0.34)); // beach
      c.lerp(t.set(odd ? 0x23202e : 0xb49a68), 1 - THREE.MathUtils.smoothstep(y, -0.04, 0.07)); // wet sand
      c.lerp(t.set(0x3f7d78), 1 - THREE.MathUtils.smoothstep(y, -1.4, -0.15)); // sea floor
      for (const p of pools) { // damp banks
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 3.4) c.lerp(t.set(odd ? (y < p.level - 0.05 ? 0x3c2f86 : 0x2c6f86) : y < p.level - 0.05 ? 0x4b6f60 : 0x7d7a48), (1 - THREE.MathUtils.smoothstep(d, 1.9, 3.4)) * 0.75);
      }
      c.multiplyScalar(0.95 + hash(j, i) * 0.1);
      col.set([c.r, c.g, c.b], k);
      if (i < w - 1 && j < deep - 1) { const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, M.land);
    m.receiveShadow = true;
    m.userData.own = true;
    return m;
  }

  function build(scene) {
    info = scene;
    if (land) { stage.remove(land); land.traverse((o) => { if (o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
    land = new THREE.Group();
    stage.add(land);
    wild = new Map();
    cropKey = '';
    shape();
    land.add(terrain());
    const sea = new THREE.Mesh(new THREE.CircleGeometry(290, 48).rotateX(-Math.PI / 2), M.sea);
    sea.userData.own = true;
    land.add(sea);
    // The open sea floor, in the colour the island's own floor fades to.
    const floor = new THREE.Mesh(new THREE.CircleGeometry(290, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3f7d78, roughness: 1 }));
    floor.position.y = -1.9;
    floor.userData.own = true;
    land.add(floor);
    for (const p of pools) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(2.7, 28).rotateX(-Math.PI / 2), M.pool);
      w.position.set(place(p.x), p.level - 0.06, place(p.z));
      w.userData.own = true;
      land.add(w);
    }
    const batches = [];
    const batch = (...a) => { const b = new Batch(...a); batches.push(b); land.add(b.mesh); return b; };
    const many = info.things.length;
    const trees = TREES.map((g) => batch(g, M.tree, many)), bushes = batch(BUSH, M.leaf, many), sticks = batch(STICKS, M.solid, many);
    const stems = batch(STEM, M.solid, many), caps = batch(CAPS, M.solid, many), spots = batch(SPOTS, M.solid, many, { shadow: false });
    const fruit = Object.fromEntries(Object.entries(FRUIT).map(([k, g]) => [k, batch(g, M.fruit, many * 5, { shadow: false })]));
    const farTrees = FAR_TREES.map((f) => [batch(f.body, M.tree, many), batch(f.glow, M.glow, many, { shadow: false, receive: false })]), farBushes = batch(FAR_BUSH, M.leaf, many);
    const menhirs = batch(MENHIR, M.solid, 12), runes = batch(RUNE, M.glow, 12, { shadow: false, receive: false }), crystals = batch(CRYSTAL, M.glow, 90, { shadow: false, receive: false });
    const shining = Object.fromEntries(['fan', 'spiral', 'lantern', 'star'].map((k) => [k, batch(FRUIT[k], M.shine, many * 5, { shadow: false, receive: false })]));
    if (span) { // planks, posts and ropes
      const count = Math.round((span.b - span.a) * 3), planks = batch(PLANK, new THREE.MeshStandardMaterial({ roughness: 0.95 }), count + 1), posts = batch(cyl(0.035, 0.045, 0.75, 6), new THREE.MeshStandardMaterial({ color: 0x5b4431 }), 60);
      for (let i = 0; i <= count; i++) { const x = span.a + i / 3; planks.add(at(place(x), deck(x), place(span.z), 1, 1, 0.94 + hash(i) * 0.12, 0, (hash(i, 2) - 0.5) * 0.07, 0), color.setHSL(0.08, 0.3, 0.3 + hash(i, 3) * 0.12)); }
      for (const side of [-0.42, 0.42]) {
        for (let x = span.a; x <= span.b + 0.01; x += (span.b - span.a) / Math.max(2, Math.round((span.b - span.a) / 2.5))) posts.add(at(place(x), deck(x) + 0.3, place(span.z + side)));
        const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const x = span.a + (span.b - span.a) * i / 24; return V(place(x), deck(x) + 0.6 - Math.abs(Math.sin(i / 24 * Math.PI * Math.max(2, Math.round((span.b - span.a) / 2.5)))) * 0.1, place(span.z + side)); })), 72, 0.016, 5), new THREE.MeshStandardMaterial({ color: 0xa8916a }));
        rope.userData.own = true;
        land.add(rope);
      }
    }
    const taken = new Set();
    for (const t of info.things) {
      taken.add(`${t.x},${t.z}`);
      const p = spot(t.id, t.x, t.z), turn = hash(t.id, 3) * 6.283, size = 0.85 + hash(t.id, 4) * 0.4;
      const loose = []; // the parts that vanish when used
      const put = (b, m, tint) => loose.push({ batch: b, index: b.add(m, tint), matrix: m });
      if (t.kind === 'stone') { // the ring faces its own middle
        const m = at(p.x, p.y - 0.1, p.z, 1, 0.9 + hash(t.id, 6) * 0.35, 1, 0, Math.atan2(place(info.east.x) - p.x, place(info.east.z) - p.z), (hash(t.id, 8) - 0.5) * 0.12);
        menhirs.add(m); runes.add(m);
        continue;
      }
      if (t.kind === 'tree' && t.far) {
        const m = at(p.x, p.y - 0.05, p.z, size, size * (0.85 + hash(t.id, 6) * 0.4), size, 0, turn, 0);
        for (const b of farTrees[hash(t.id, 5) < 0.62 ? 0 : 1]) b.add(m);
        put(sticks, at(p.x, p.y, p.z, 1, 1, 1, 0, turn, 0));
      } else if (t.kind === 'tree') {
        // Pines like the heights, birches the shore.
        const kind = p.y > 1.15 ? (hash(t.id, 5) < 0.75 ? 1 : 0) : p.y < 0.55 ? (hash(t.id, 5) < 0.6 ? 2 : 0) : Math.floor(hash(t.id, 5) * 3);
        trees[kind].add(at(p.x, p.y - 0.05, p.z, size, size * (0.92 + hash(t.id, 6) * 0.22), size, 0, turn, 0), color.setHSL(0.1, 0.25, 0.82 + hash(t.id, 7) * 0.16));
        put(sticks, at(p.x, p.y, p.z, 1, 1, 1, 0, turn, 0));
      } else {
        const s = info.species[t.species];
        if (s.form === 'bud') {
          const m = at(p.x, p.y, p.z, 1.15, 1.15, 1.15, 0, turn, 0);
          put(stems, m); put(caps, m, PAINT[s.color]); put(spots, m);
        } else {
          (s.far ? farBushes : bushes).add(at(p.x, p.y - 0.02, p.z, size * 1.12, size * 1.12, size * 1.12, 0, turn, 0));
          for (let i = 0; i < 5; i++) {
            const a = turn + i * 1.257, r = 0.31 * size;
            put((s.far ? shining : fruit)[s.form], at(p.x + Math.cos(a) * r, p.y + (0.32 + (i % 2) * 0.13) * size, p.z + Math.sin(a) * r, 1, 1, 1, Math.sin(a) * 0.5, i, -Math.cos(a) * 0.5), PAINT[s.color]);
          }
        }
      }
      wild.set(t.id, { loose, gone: false });
    }
    // Grass, flowers and stones are only for the eye. Their places come from the map, so they never move.
    grass = batch(BLADES, M.grass, 15000, { shadow: false });
    const reeds = batch(REED, M.leaf, 700, { shadow: false }), ferns = batch(FERN, M.leaf, 500, { shadow: false }), logs = batch(LOG, M.solid, 40), rocks = batch(blob(0.2, 7, 1), new THREE.MeshStandardMaterial({ roughness: 0.95 }), 320);
    const flowers = batch(FLOWER, M.leaf, 260, { shadow: false }), stones = batch(blob(0.16, 2, 1), new THREE.MeshStandardMaterial({ roughness: 0.95 }), 130);
    const n = info.size, wide = info.tiles[0].length;
    for (let z = 0; z < n; z++) for (let x = 0; x < wide; x++) {
      const tile = info.tiles[z][x];
      if (tile === 'pool' || tile === 'sea' || tile === 'bridge') continue;
      const odd = tile === 'moss' || tile === 'dust', wood = tile !== 'sand' && tile !== 'dust' && tile !== 'rock', bare = taken.has(`${x},${z}`), blades = { grass: 6, heath: 6, marsh: 3, wood: 3 }[tile] ?? 5;
      if (odd && hash(x * 2.9, z * 1.9) > 0.87 && !taken.has(`${x},${z}`)) crystals.add(at(place(x), heightAt(x, z) - 0.03, place(z), 0.7 + hash(x, z) * 0.9, undefined, undefined, 0, hash(z, x) * 6.28, 0));
      const spin = hash(z * 3.1, x * 1.3) * 6.28, ground = heightAt(x, z);
      if (tile === 'marsh' && !bare && hash(x * 3.3, z * 2.7) < 0.4) for (let k = 0; k < 2; k++) { const rx = x + hash(x, z + k * 9) - 0.5, rz = z + hash(z, x + k * 9) - 0.5; reeds.add(at(place(rx), heightAt(rx, rz) - 0.02, place(rz), 0.8 + hash(rx, rz) * 0.6, undefined, undefined, 0, spin + k, 0)); }
      if (tile === 'wood' && !bare && hash(x * 2.1, z * 4.1) < 0.55) ferns.add(at(place(x), ground, place(z), 0.8 + hash(x, z) * 0.7, undefined, undefined, 0, spin, 0));
      if (tile === 'wood' && !bare && hash(x * 5.3, z * 1.1) > 0.955) logs.add(at(place(x), ground - 0.02, place(z), 0.9, 0.9, 0.9, 0, spin, 0));
      if (tile === 'rock') for (let k = 0; k < 2; k++) if (hash(x * 1.9 + k, z * 3.7) < 0.42) { const rx = x + hash(x, z + k * 5) - 0.5, rz = z + hash(z, x + k * 5) - 0.5, s = 0.1 + hash(rx, rz) ** 3 * 0.55; rocks.add(at(place(rx), heightAt(rx, rz) + s * 0.25, place(rz), s * 1.25, s * (0.8 + hash(rz, rx) * 0.7), s, hash(rx) * 0.4, spin + k, 0), color.setHSL(0.08, 0.04, 0.42 + hash(rx, 4) * 0.2)); }
      for (let k = 0; wood && k < blades; k++) {
        const gx = x - 0.5 + hash(x + k * 7.3, z), gz = z - 0.5 + hash(z + k * 3.1, x + 50), y = heightAt(gx, gz);
        if (y < 0.3 || hash(gx, gz) < 0.12) continue;
        const s = 0.7 + hash(gz, gx) * 0.8;
        grass.add(at(place(gx), y - 0.02, place(gz), s, s, s, 0, hash(gx, k) * 6.28, 0), odd ? color.setHSL(0.47 + hash(gx, 9) * 0.26, 0.5, 0.36 + hash(gz, 9) * 0.14) : tile === 'heath' ? color.setHSL(0.125 + hash(gx, 9) * 0.03, 0.5, 0.5 + hash(gz, 9) * 0.12) : tile === 'marsh' ? color.setHSL(0.19 + hash(gx, 9) * 0.04, 0.35, 0.3 + hash(gz, 9) * 0.1) : color.setHSL(0.22 + hash(gx, 9) * 0.05, 0.45, 0.34 + hash(gz, 9) * 0.1));
      }
      const h = hash(x * 1.7, z * 2.3);
      if (wood && !odd && h < 0.11) for (let k = 0; k < 2; k++) { const fx = x + (hash(x, z + k) - 0.5), fz = z + (hash(z, x + k) - 0.5); flowers.add(at(place(fx), heightAt(fx, fz), place(fz), 0.9 + hash(fx, 2) * 0.5, undefined, undefined, 0, h * 60, 0), [0xffffff, 0xffe9a8, 0xe7d3ff][Math.floor(hash(x, z) * 3)]); }
      if (!odd && h > 0.955 && !taken.has(`${x},${z}`)) { const s = 0.12 + hash(z, x) * 0.22; stones.add(at(place(x), heightAt(x, z) + s * 0.2, place(z), s * 1.3, s * 0.8, s, 0, h * 90, 0), color.setHSL(0.1, 0.05, 0.5 + hash(x, 4) * 0.2)); }
    }
    motes = null;
    if (info.bridge) {
      const at0 = Array.from({ length: 170 }, (_, i) => { const a = hash(i, 11) * 6.283, d = Math.sqrt(hash(i, 12)) * 12; const x = info.east.x + Math.cos(a) * d, z = info.east.z + Math.sin(a) * d; return [place(x), Math.max(0.2, heightAt(x, z)) + 0.3 + hash(i, 13) * 2.4, place(z)]; });
      motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at0.flat(), 3)), new THREE.PointsMaterial({ color: 0x9dffe9, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      motes.userData.own = true;
      motes.frustumCulled = false;
      land.add(motes);
    }
    spentKey = null;
    spent = batch(merge([[blob(0.08, 6, 1), at(0, 0, 0, 0.66, 0.05, 0.66), 0x9b958a, 0x7d776c]]), M.solid, 1200, { shadow: false });
    farm = {
      soil: batch(SOIL, M.solid, 400, { shadow: false }), leaf: batch(CROP, M.leaf, 400), pole: batch(cyl(0.015, 0.015, 0.62, 5), new THREE.MeshStandardMaterial({ color: 0x9a744a }), 400), flag: batch(new THREE.BoxGeometry(0.2, 0.12, 0.015), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 400),
      fruit: Object.fromEntries(Object.entries(FRUIT).map(([k, g]) => [k, batch(g, M.fruit, 1200, { shadow: false })])),
    };
    herd = { shown: new Map(), kinds: info.beasts.map(({ coat }, k) => { const shape = beast(k, coat, merge); return { shape, trunk: batch(shape.trunk, M.solid, 24), head: batch(shape.head, M.solid, 24), leg: batch(shape.leg, M.solid, 96) }; }) };
    for (const b of batches) b.touch();
    grass.mesh.visible = quality < 2;
  }

  // Crops change rarely, so their instances are rebuilt only when something did.
  function showCrops(crops) {
    const key = crops.map((c) => `${c.id}:${c.left}:${Math.floor(c.grown * 12)}`).join();
    if (key === cropKey) return;
    cropKey = key;
    const all = [farm.soil, farm.leaf, farm.pole, farm.flag, ...Object.values(farm.fruit)];
    for (const b of all) b.clear();
    for (const c of crops) {
      const p = spot(c.id, c.x, c.z, 0.14), s = info.species[c.species], size = 0.35 + c.grown * 0.95, turn = hash(c.id) * 6.283;
      farm.soil.add(at(p.x, p.y, p.z));
      farm.leaf.add(at(p.x, p.y + 0.02, p.z, size, size, size, 0, turn, 0));
      farm.pole.add(at(p.x + 0.36, p.y + 0.28, p.z + 0.32));
      farm.flag.add(at(p.x + 0.46, p.y + 0.52, p.z + 0.32), TINT[c.planter]);
      if (c.grown >= 1) for (let i = 0; i < c.left; i++) farm.fruit[s.form]?.add(at(p.x + Math.cos(turn + i * 2.1) * 0.2, p.y + 0.42, p.z + Math.sin(turn + i * 2.1) * 0.2, 1.15), PAINT[s.color]);
    }
    for (const b of all) b.touch();
  }

  // ---------- Two together ----------
  const actor = (r) => (r.beast !== undefined ? herd.shown.get(r.beast) : beings[r.being]);
  const whereIs = (o) => o.group?.position || o.p;
  function startDuets(list, speed) {
    const now = performance.now();
    for (const d of schedule(list).list) {
      const a = actor(d.from), b = actor(d.to);
      if (!a || !b) continue;
      const start = now + 90 + d.start * 1000 / speed, end = now + 90 + d.end * 1000 / speed;
      // How far apart they are is measured once, so both sides walk the same way at the same time.
      const both = { kind: d.kind, item: d.item, start, end, speed, hit: start + DUETS[d.kind].hit * 1000 / speed };
      (a.plays ||= []).push({ ...both, side: 'from', mate: b });
      (b.plays ||= []).push({ ...both, side: 'to', mate: a });
      if (['strike', 'bite'].includes(d.kind) && b.group) b.hit = both.hit;
    }
  }
  // What this one is doing with another right now, if anything.
  function playing(o, now) {
    while (o.plays?.length && o.plays[0].end <= now) o.plays.shift();
    const d = o.plays?.[0];
    if (!d || d.start > now) return null;
    const me = whereIs(o), it = whereIs(d.mate), def = DUETS[d.kind], t = (now - d.start) * d.speed / 1000;
    const p = duet(d.kind, d.side, !o.group, t), reach = (x) => (x.group ? 0.06 : herd.kinds[x.kind].shape.front);
    const room = Math.hypot(it.x - me.x, it.z - me.z) - def.gap - reach(o) - reach(d.mate);
    return { ...p, t, item: d.item, face: Math.atan2(it.x - me.x, it.z - me.z), walk: room * def.share[d.side === 'from' ? 0 : 1] * p.near - p.back };
  }
  // A blow that kills is seen to land before anyone falls.
  const fallen = (o, now) => !(o.plays || []).some((d) => d.side === 'to' && now < d.hit);
  // Those near a speaker turn towards it, and it towards the nearest of them.
  function hearing(i) {
    const c = beings[i], until = c.talk;
    let close = null, d = 9.5;
    beings.forEach((o, k) => { const far = o === c ? 99 : o.target.distanceTo(c.target); if (far > 9 || frame.beings[k].dead) return; o.listen = { to: c, until }; if (far < d) { d = far; close = o; } });
    c.listen = close && { to: close, until };
  }

  // ---------- Beasts ----------
  function showBeasts(list, dead, jump) {
    const f0 = frame;
    const live = new Set();
    for (const [b, down] of [...list.map((b) => [b, false]), ...dead.map((b) => [b, true])]) {
      live.add(b.id);
      let a = herd.shown.get(b.id);
      const x = b.x + (hash(b.id, 1) - 0.5) * 0.3, z = b.z + (hash(b.id, 2) - 0.5) * 0.3, to = V(place(x), heightAt(x, z), place(z));
      if (!a) herd.shown.set(b.id, a = { p: to.clone(), to: to.clone(), turn: hash(b.id) * 6.28, facing: hash(b.id) * 6.28, low: 0, lie: 0, fall: 0 });
      if (jump) a.p.copy(to);
      if (Math.hypot(to.x - a.to.x, to.z - a.to.z) > 0.5) a.facing = Math.atan2(to.x - a.to.x, to.z - a.to.z);
      const prey = b.prey === undefined ? null : f0.beings[b.prey];
      Object.assign(a, { kind: b.kind, doing: b.doing, down, eye: prey ? Math.atan2(place(prey.x) - to.x, place(prey.z) - to.z) : undefined });
      a.to.copy(to);
    }
    for (const id of herd.shown.keys()) if (!live.has(id)) herd.shown.delete(id);
  }
  const whole = new THREE.Matrix4(), piece = new THREE.Matrix4(), turnTo = new THREE.Euler(), quat = new THREE.Quaternion(), one = V(1, 1, 1), local = new THREE.Matrix4();
  function moveBeasts(now, dt) {
    for (const k of herd.kinds) for (const b of [k.trunk, k.head, k.leg]) b.clear();
    for (const [id, a] of herd.shown) {
      const k = herd.kinds[a.kind], { shape } = k, moving = !a.down && Math.hypot(a.p.x - a.to.x, a.p.z - a.to.z) > 0.08, soft = 1 - Math.exp(-dt * 7);
      const act = playing(a, now), down = a.down && fallen(a, now), rush = a.doing === 'chasing', creep = /^(creeping|circling)/.test(a.doing);
      a.p.lerp(a.to, 1 - Math.exp(-dt * (rush ? 11 : creep ? 5 : 8)));
      // Someone it means to bite, or circles, stays in its eye.
      const watch = act ? act.face : !moving && creep && a.eye !== undefined ? a.eye : a.facing;
      a.turn += Math.atan2(Math.sin(watch - a.turn), Math.cos(watch - a.turn)) * Math.min(1, dt * (act ? 14 : 7));
      a.sneak = (a.sneak || 0) + ((creep ? 1 : 0) - (a.sneak || 0)) * soft;
      a.low += ((!moving && /^(grazing|eating)/.test(a.doing) ? 1 : 0) - a.low) * soft;
      a.lie += ((a.doing === 'lying down' && !a.down ? 1 : 0) - a.lie) * soft;
      a.fall += ((down ? 1.45 : 0) - a.fall) * soft;
      const beat = now * (rush ? 0.026 : creep ? 0.009 : 0.016) + id, hop = moving ? Math.abs(Math.sin(beat)) * (a.kind === 0 ? 0.12 : rush ? 0.09 : 0.03) : 0, walk = act?.walk || 0;
      whole.compose(V(a.p.x + Math.sin(a.turn) * walk, a.p.y + hop + (act?.rise || 0) - a.lie * shape.hip * 0.72 - a.sneak * shape.hip * 0.22 + (down ? 0.1 : 0), a.p.z + Math.cos(a.turn) * walk), quat.setFromEuler(turnTo.set((act?.pitch || 0) + (rush && moving ? Math.sin(beat * 2) * 0.09 : 0), a.turn, a.fall + (act?.roll || 0), 'YXZ')), one);
      k.trunk.add(whole);
      const dip = a.low * (0.95 + Math.sin(now * 0.006 + id) * 0.08) + a.lie * 0.25;
      piece.multiplyMatrices(whole, local.compose(shape.base, quat.setFromEuler(turnTo.set(dip * shape.graze + a.sneak * 0.35 + (act?.dip || 0) + (moving ? Math.sin(beat * 2) * 0.05 : 0), a.down ? 0 : act ? act.shake || 0 : a.sneak > 0.4 ? 0 : Math.sin(now * 0.0007 + id * 3) * 0.4 * (1 - a.low), 0)), one));
      k.head.add(piece);
      shape.feet.forEach((f, n) => {
        const swing = act?.pitch < -0.1 ? (n < 2 ? -1 : 0.5) : moving ? (rush ? Math.sin(beat + (n < 2 ? 0 : 2.4) + (n % 2) * 0.35) * 0.95 : Math.sin(beat + (n === 0 || n === 3 ? 0 : Math.PI)) * 0.6) : a.lie * (n < 2 ? -1.4 : 1.4);
        k.leg.add(piece.multiplyMatrices(whole, local.compose(f, quat.setFromEuler(turnTo.set(swing, 0, 0)), one)));
      });
    }
  }

  // Worn-out ground lies grey until it has rested.
  function showSpent(tiles) {
    const key = tiles.join(';');
    if (key === spentKey) return;
    spentKey = key;
    spent.clear();
    for (const k of tiles) { const [x, z] = k.split(',').map(Number); if (hash(x * 3.7, z * 5.1) < 0.42) continue; const p = spot(x * 97 + z, x, z, 0.12); spent.add(at(p.x, p.y + 0.015, p.z, 0.9 + hash(x, z) * 0.25, 1, 0.9 + hash(z, x) * 0.25, 0, hash(x, z + 3) * 6, 0)); }
    spent.touch();
  }

  // ---------- Fire ----------
  const flames = [0, 1, 2].map(() => {
    const g = new THREE.Group(), cone = (r, h, c, o) => new THREE.Mesh(new THREE.ConeGeometry(r, h, 9, 1, true).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const logs = new THREE.Mesh(merge([0, 1, 2, 3].map((i) => [cyl(0.04, 0.05, 0.5, 6), at(Math.cos(i * 1.57) * 0.12, 0.08, Math.sin(i * 1.57) * 0.12, 1, 1, 1, Math.sin(i * 1.57) * 1.1, 0, -Math.cos(i * 1.57) * 1.1), 0x5a3f28, 0x20140c])), M.solid);
    // The lights always exist and are only dimmed: adding one would recompile every material.
    const light = new THREE.PointLight(0xff9440, 0, 10);
    light.position.y = 0.8;
    g.add(logs, cone(0.2, 0.62, 0xff6a1a, 0.75), cone(0.12, 0.42, 0xffc04a, 0.9), light);
    // Smoke rises high enough to be seen across the island.
    const smoke = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(leaf[1], new THREE.MeshLambertMaterial({ color: 0xc3c6c4, transparent: true, depthWrite: false })); g.add(m); return m; });
    g.visible = true;
    g.position.y = -50;
    stage.add(g);
    return { g, light, smoke, on: false };
  });

  // ---------- Shelters ----------
  const huts = new Map();
  function showShelters(list) {
    const live = new Set();
    for (const s of list) {
      const key = `${s.x},${s.z},${s.by}`;
      live.add(key);
      let h = huts.get(key);
      if (!h) {
        h = new THREE.Group();
        const body = new THREE.Mesh(HUT, M.solid);
        body.castShadow = body.receiveShadow = true;
        const pole = new THREE.Mesh(cyl(0.015, 0.015, 0.5, 5), M.solid), flag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.015), new THREE.MeshStandardMaterial({ color: TINT[s.by] }));
        pole.position.set(0.6, 1.22, 0);
        flag.position.set(0.73, 1.38, 0);
        h.add(body, pole, flag);
        h.position.set(place(s.x), heightAt(s.x, s.z), place(s.z));
        h.rotation.y = hash(s.x, s.z) * 1.6 - 0.8;
        h.scale.setScalar(0.01);
        stage.add(h);
        huts.set(key, h);
      }
      h.userData.size = 1.05;
    }
    for (const [key, h] of huts) if (!live.has(key)) { stage.remove(h); huts.delete(key); }
  }

  // ---------- Creatures ----------
  const signs = Object.fromEntries([['♥', '#ff7fa3'], ['♪', '#fff3c4'], ['z', '#dfe9ff']].map(([text, fill]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    Object.assign(g, { font: 'bold 50px "Segoe UI Symbol", sans-serif', textAlign: 'center', textBaseline: 'middle', fillStyle: fill, strokeStyle: 'rgba(20,30,30,.55)', lineWidth: 5 });
    g.strokeText(text, 32, 34);
    g.fillText(text, 32, 34);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return [text, t];
  }));
  const beings = [];
  function makeBeing(i) {
    const group = new THREE.Group(), figure = person(i, frame?.beings[i]?.sex, TINT[i]), { body } = figure;
    // What it holds, and the small signs that float up from it.
    const hand = new THREE.Group();
    const held = { fruit: new THREE.Mesh(FRUIT.bulb, new THREE.MeshStandardMaterial({ roughness: 0.45 })), stick: new THREE.Mesh(cyl(0.022, 0.03, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x9a744a })), pebble: new THREE.Mesh(ball(0.05, 9, 7), new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.8 })) };
    held.stick.rotation.z = 1.2;
    for (const m of Object.values(held)) { m.visible = false; m.castShadow = true; hand.add(m); }
    body.add(hand);
    const puffs = [0, 1, 2].map(() => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); p.visible = false; group.add(p); return p; });
    group.add(body);
    // Drifting rings, seen only while the mushroom is at work.
    const halo = new THREE.Group();
    for (let k = 0; k < 3; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3 + k * 0.11, 0.013, 6, 36), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); ring.position.y = TALL + 0.1 + k * 0.1; halo.add(ring); }
    halo.visible = false;
    group.add(halo);
    stage.add(group);
    const tag = document.createElement('div'), name = document.createElement('b'), words = document.createElement('span');
    tag.className = 'tag';
    words.className = 'en';
    tag.append(name, words);
    tag.style.setProperty('--tint', TINT[i]);
    view.append(tag);
    return { group, ...figure, halo, hand, held, puffs, now: { ...pose('', 0) }, since: 0, act: '', sex: frame?.beings[i]?.sex, tag, name, words, target: V(0, 0, 0), facing: 0, hit: 0, until: 0, health: 100 };
  }

  function apply(f, jump) {
    frame = { ...f, duets: undefined };
    if (!info) return;
    const gone = new Set(f.gone);
    for (const [id, w] of wild) if (w.gone !== gone.has(id)) { w.gone = gone.has(id); for (const p of w.loose) p.batch.set(p.index, w.gone ? zero : p.matrix); }
    f.beings.forEach((b, i) => {
      const c = (beings[i] ||= makeBeing(i));
      // Two creatures on one tile stand side by side instead of inside each other.
      const crowd = f.beings.some((o, k) => k !== i && o.x === b.x && o.z === b.z) ? (i % 2 ? 0.34 : -0.34) : 0;
      const next = V(place(b.x) + crowd, standing(b.x + crowd, b.z), place(b.z));
      if (Math.hypot(next.x - c.target.x, next.z - c.target.z) > 0.5 && !jump) c.facing = Math.atan2(next.x - c.target.x, next.z - c.target.z);
      const struckNow = (f.duets || []).some((d) => d.to.being === i && ['strike', 'bite'].includes(d.kind)); // its flash comes with the blow
      if (c.health > b.health + 8 && !jump && !struckNow) c.hit = performance.now();
      c.health = b.health;
      const act = `${b.turns ?? ''}${b.doing}`;
      if (act !== c.act) { c.act = act; c.since = performance.now(); }
      c.target.copy(next);
      c.name.textContent = b.name;
      if (jump) { c.group.position.copy(next); c.fall = 0; c.words.textContent = ''; }
    });
    beings.forEach((c, i) => { if (f.beings[i] && c.sex !== f.beings[i].sex) { stage.remove(c.group); c.tag.remove(); beings[i] = makeBeing(i); const n = beings[i]; n.target.copy(c.target); n.group.position.copy(c.target); n.name.textContent = f.beings[i].name; } });
    while (beings.length > f.beings.length) { const c = beings.pop(); stage.remove(c.group); c.tag.remove(); }
    if (who !== null && !beings[who]) setView(null);
    showBeasts(f.beasts || [], f.carcasses || [], jump);
    if (f.duets?.length && !jump) startDuets(f.duets, f.speed || 1);
    showCrops(f.crops);
    showSpent(f.tired || []);
    showShelters(f.shelters || []);
    flames.forEach((x, i) => {
      const fire = f.fires.at(-1 - i); // the newest ones, if there are more than the lights allow
      x.on = !!fire;
      if (fire) x.g.position.set(place(fire.x) + 0.6, heightAt(fire.x + 0.6, fire.z + 0.35), place(fire.z) + 0.35);
      else x.g.position.y = -50;
    });
    if (jump) { const m = V(0, 0, 0); for (const c of beings) m.addScaledVector(c.target, 1 / beings.length); eye.copy(m); }
  }
  const say = (i, text) => { const c = beings[i]; if (c) { c.talk = performance.now() + 1500 + text.length * 45; hearing(i); c.words.textContent = text; c.until = performance.now() + 3500 + text.length * 60; } };

  // ---------- View ----------
  // Either the whole island (who = null) or the eyes of one creature.
  let who = null, blend = 1, turn = 0, nod = 0, wide = 72, touched = 0;
  const from = { p: V(0, 0, 0), q: new THREE.Quaternion(), fov: 42 }, goal = new THREE.PerspectiveCamera();
  function setView(i) {
    const next = Number.isInteger(i) && beings[i] ? i : null, free = i === 'free';
    if (next === who && free === roam) return;
    from.p.copy(camera.position);
    from.q.copy(camera.quaternion);
    from.fov = camera.fov;
    if (free) { // start from what is on screen now
      focus.copy(who === null ? eye : beings[who].group.position);
      if (who === null) zoom = reach; else zoom = 9;
      eye.copy(focus);
    } else if (roam) zoom = 15;
    who = next;
    roam = free;
    blend = turn = nod = 0;
    wide = 72;
    view.dispatchEvent(new Event('viewchange'));
  }
  // The free camera: any spot on the map can be the centre, whoever is there or not.
  let roam = false;
  const focus = V(0, 0, 0), ray = new THREE.Raycaster(), level = new THREE.Plane(V(0, 1, 0), -0.6), hitAt = V(0, 0, 0), keys = new Set();
  function pointAt(e) {
    const box = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    return ray.ray.intersectPlane(level, hitAt);
  }
  function settle() {
    const half = (info.size - 1) / 2, w = info.tiles[0].length;
    focus.x = Math.max(-half - 4, Math.min(w - half + 4, focus.x));
    focus.z = Math.max(-half - 4, Math.min(half + 4, focus.z));
    focus.y = Math.max(0, heightAt(focus.x + half, focus.z + half));
  }
  function pan(right, ahead) { // in tiles, as seen from the camera
    if (who !== null || !info) return;
    if (!roam) setView('free');
    focus.x += Math.cos(orbit) * right - Math.sin(orbit) * ahead;
    focus.z += -Math.sin(orbit) * right - Math.cos(orbit) * ahead;
    settle();
  }
  let orbit = 0.7, tilt = 0.62, zoom = 15, drag = null, spread = 0, reach = 15, shown = 0.2, quality = 0;
  function resize() {
    const { clientWidth: w, clientHeight: h } = view;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality ? 1 : 1.5));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(view);
  const el = renderer.domElement;
  // One finger or the left button turns the view; two fingers, the right button or Shift move it.
  const fingers = new Map();
  let sliding = false;
  const spanOf = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; };
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); sliding = e.button === 2 || e.button === 1 || e.shiftKey; drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!drag || !fingers.has(e.pointerId)) return;
    if (fingers.size === 2 && who === null) {
      const was = spanOf();
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      const is = spanOf(), k = reach * 0.0017;
      pan((was.x - is.x) * k, (is.y - was.y) * k);
      if (was.d > 10 && is.d > 10) zoom = Math.min(95, Math.max(2.5, zoom * was.d / is.d));
      drag = [e.clientX, e.clientY];
      return;
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    drag = [e.clientX, e.clientY];
    if (who !== null) { // look around; the gaze returns by itself a little later
      turn = Math.max(-2.4, Math.min(2.4, turn + dx * 0.005));
      nod = Math.max(-1.1, Math.min(1.1, nod + dy * 0.004));
      touched = performance.now();
    } else if (sliding) pan(-dx * reach * 0.0017, dy * reach * 0.0017);
    else {
      orbit -= dx * 0.006;
      tilt = Math.min(1.45, Math.max(0.1, tilt + dy * 0.005));
    }
  });
  for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, (e) => { fingers.delete(e.pointerId); if (!fingers.size) drag = null; });
  el.addEventListener('dblclick', (e) => { // fly to the clicked spot
    if (who !== null || !info || !pointAt(e)) return;
    const to = hitAt.clone();
    setView('free');
    focus.copy(to);
    settle();
    zoom = Math.min(zoom, 9);
  });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (who !== null) { wide = Math.min(90, Math.max(30, wide * (1 + e.deltaY * 0.0006))); return; }
    const old = zoom;
    zoom = Math.min(95, Math.max(roam ? 2.5 : 5, zoom * (1 + e.deltaY * 0.001)));
    // The free camera closes in on whatever is under the pointer.
    if (roam && pointAt(e)) { focus.lerp(hitAt, Math.max(-0.5, Math.min(0.5, 1 - zoom / old))); settle(); }
  }, { passive: false });
  const MOVES = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  addEventListener('keydown', (e) => { if (MOVES[e.code] && who === null && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { keys.add(e.code); e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // Slow frames lower the quality one step at a time: sharpness, then grass and shadow detail.
  let slow = 0, counted = 0;
  function pace(ms) {
    if (document.hidden || ms > 400) return;
    counted++;
    if (ms > 45) slow++; // under about 22 frames a second
    if (counted < 150) return;
    if (slow > 90 && quality < 2) {
      quality++;
      resize();
      if (quality === 2) { if (grass) grass.mesh.visible = false; sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    }
    slow = counted = 0;
  }

  const DAY = { low: new THREE.Color(0xcfe9ee), high: new THREE.Color(0x5fa9d8) }, DUSK = { low: new THREE.Color(0xf3a56b), high: new THREE.Color(0x6a6aa8) }, NIGHT = { low: new THREE.Color(0x1c3152), high: new THREE.Color(0x0a1226) };
  const eye = V(0, 0, 0), middle = V(0, 0, 0), above = V(0, 0, 0);
  const smooth = THREE.MathUtils.smoothstep;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    pace(now - last);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock.value = now / 1000;
    if (frame) {
      frame.beings.forEach((b, i) => {
        const c = beings[i], g = c.group, far = Math.hypot(g.position.x - c.target.x, g.position.z - c.target.z), act = playing(c, now), walking = !act && far > 0.06;
        g.position.lerp(c.target, 1 - Math.exp(-dt * 9));
        const dead = b.dead && fallen(c, now), living = !dead, t = (now - c.since) / 1000, p = c.now;
        // Gestures between two are drawn only as duets, never by one alone.
        const talks = !act && !walking && living && c.talk > now && (!b.doing || b.doing === 'rest' || DUETS[b.doing]);
        const want = act || (talks ? { ...pose('', 0), nod: Math.sin(now * 0.006) * 0.07, left: -0.35 + Math.sin(now * 0.0043) * 0.25, right: -0.75 + Math.sin(now * 0.0058) * 0.4 } : pose(living && !walking && !DUETS[b.doing] ? b.doing : '', t));
        // It looks at what it is dealing with: a creature, a plant, the water's edge.
        const mate = b.at && beings.find((x, k) => k !== i && frame.beings[k].x === b.at[0] && frame.beings[k].z === b.at[1]);
        if (act) c.facing = act.face;
        else if (!walking && living && c.listen?.until > now && !['sky', 'dance'].includes(b.doing)) { const o = c.listen.to.group.position; c.facing = Math.atan2(o.x - g.position.x, o.z - g.position.z); }
        else if (!walking && living && b.at) {
          const tx = mate ? mate.group.position.x : place(b.at[0]), tz = mate ? mate.group.position.z : place(b.at[1]);
          if (Math.hypot(tx - c.target.x, tz - c.target.z) > 0.2) c.facing = Math.atan2(tx - c.target.x, tz - c.target.z);
        }
        g.rotation.y += Math.atan2(Math.sin(c.facing - g.rotation.y), Math.cos(c.facing - g.rotation.y)) * Math.min(1, dt * (act ? 14 : 9));
        const soft = 1 - Math.exp(-dt * (act ? 26 : 13));
        for (const k of ['y', 'lean', 'roll', 'spin', 'nod', 'tilt', 'left', 'right', 'wide', 'legs', 'up']) p[k] += (want[k] - p[k]) * soft;
        const near = mate ? Math.max(0, Math.hypot(mate.group.position.x - g.position.x, mate.group.position.z - g.position.z) - want.gap) : 0;
        p.step = act ? act.walk : p.step + (want.step * Math.min(0.9, near) - p.step) * soft;
        const beat = now * 0.013;
        // Bent legs lower the body by as much as they no longer reach.
        const fold = p.y < -0.06 ? LEG * (1 - Math.cos(p.legs)) * 0.92 : 0;
        c.body.position.set(0, Math.max(p.y, 0) - fold + (walking ? Math.abs(Math.sin(beat)) * 0.035 : 0) + (dead ? 0.09 : 0), p.step);
        c.body.rotation.set(p.lean, p.spin, 0);
        c.fall = (c.fall || 0) + ((dead ? 1.5 : 0) - (c.fall || 0)) * Math.min(1, dt * 4);
        c.body.rotation.z = c.fall + p.roll;
        c.legs.forEach((l, k) => {
          const swing = Math.sin(beat + k * Math.PI);
          l.rotation.x = walking ? swing * 0.62 : p.legs * (b.doing === 'dance' && k ? -1 : 1);
          l.userData.bend.rotation.x = walking ? Math.max(0, Math.cos(beat + k * Math.PI)) * 0.85 : p.legs < -0.5 && p.legs > -1.2 ? 1.5 : 0;
        });
        c.arms.forEach((m, k) => { m.rotation.x = walking ? Math.sin(beat + (1 - k) * Math.PI) * 0.6 : k ? p.right : p.left; m.rotation.z = (k ? 1 : -1) * p.wide * 0.55; m.userData.bend.rotation.x = walking ? -0.5 : -0.18 - Math.max(0, -m.rotation.x - 0.3) * 0.22; });
        c.torso.scale.z = 1 * (1 + Math.sin(now * 0.0024 + i) * 0.035 * (living ? 1 : 0));
        c.skirt.rotation.x = walking ? Math.sin(beat * 2) * 0.09 : p.legs * 0.3; // the cloth follows the knees
        // Tail, braid and ears follow the mood: quick when walking or happy, flat ears when hurt.
        const lively = want.puff && want.puff !== 'z', hurt = now > c.hit && now - c.hit < 900;
        c.tail.rotation.set((walking ? 0.35 : 0.05) + (p.legs < -1 ? 0.75 : 0) + Math.max(0, p.lean) * -0.6, 0, living ? Math.sin(now * (lively ? 0.007 : walking ? 0.0065 : 0.0021) + i * 2) * (lively ? 0.6 : 0.38) : 0);
        c.braid.rotation.x = -p.lean * 0.7 - p.nod * 0.8 + (walking ? 0.12 + Math.sin(beat * 2) * 0.07 : 0);
        for (const e of c.ears) { const twitch = Math.max(0, Math.sin(now * 0.0011 + i * 3 + e.userData.side) - 0.93) * 3, back = hurt || act?.shut === true && !lively ? 0.75 : 0; e.rotation.x += (-0.1 - back - e.rotation.x) * soft; e.rotation.z = -e.userData.side * (1.02 + back * 0.45 + twitch * 0.5); }
        c.head.rotation.set(p.nod, 0, p.tilt);
        const shut = dead || want.shut || (now + i * 900) % 3700 < 120;
        for (const e of c.eyes) e.scale.y = shut ? 0.1 : e.userData.open;
        const holding = { fruit: 'fruit', gift: (act ? act.item : b.using) == null ? 'stick' : 'fruit', weapon: b.sticks ? 'stick' : null, stick: 'stick', pebble: 'pebble' }[want.hold] || null;
        for (const [k, m] of Object.entries(c.held)) m.visible = k === holding;
        if (holding === 'fruit') {
          const s = info.species[act ? act.item : b.using], m = c.held.fruit;
          if (s && m.userData.of !== s.name) { m.userData.of = s.name; m.geometry = FRUIT[s.form] || CAPS; m.scale.setScalar(FRUIT[s.form] ? 1 : 0.5); m.material.color.set(PAINT[s.color]); }
          c.hand.scale.setScalar(want.size ?? 1);
        } else c.hand.scale.setScalar(1);
        c.hand.position.set(want.hold === 'weapon' || want.hold === 'stick' ? 0.15 : 0, 0.92 + p.up, 0.42);
        c.puffs.forEach((m, k) => {
          const u = (t * 0.55 + k / 3) % 1;
          m.visible = !!want.puff && t * 0.55 > k / 3;
          if (!m.visible) return;
          if (m.material.map !== signs[want.puff]) { m.material.map = signs[want.puff]; m.material.needsUpdate = true; }
          m.position.set(Math.sin(u * 5 + k * 2) * 0.16 + 0.12, TALL + u * 0.7, 0.1 + p.step);
          m.scale.setScalar(0.2 + u * 0.16);
          m.material.opacity = Math.min(1, u * 5) * (1 - u);
        });
        const haze = b.dead ? 0 : b.haze || 0;
        c.halo.visible = haze > 0;
        if (haze) { // colours run and the body sways
          c.skin.color.set(c.tone).lerp(color.setHSL((now * 0.00025) % 1, 0.85, 0.62), haze * 0.75);
          c.halo.children.forEach((r, k) => { r.rotation.set(1.3 + Math.sin(now * 0.0011 + k * 2) * 0.5, now * 0.0007 * (k + 1), 0); r.material.color.setHSL((now * 0.0003 + k * 0.33) % 1, 0.9, 0.65); r.material.opacity = haze * 0.8; });
          c.body.rotation.x += Math.sin(now * 0.0016) * 0.13 * haze;
        } else c.skin.color.set(dead ? 0x8b9096 : c.tone);
        c.skin.emissive.set(now >= c.hit && now - c.hit < 260 ? 0x6a1008 : 0);
      });
      middle.set(0, 0, 0);
      const seen = beings.filter((c, i) => !frame.beings[i].dead), watch = seen.length ? seen : beings;
      for (const c of watch) middle.addScaledVector(c.group.position, 1 / watch.length);
      spread = Math.max(...watch.map((c) => c.group.position.distanceTo(middle)));
      moveBeasts(now, dt);
      for (const h of huts.values()) h.scale.lerp(above.setScalar(h.userData.size), Math.min(1, dt * 5));

      shown += Math.atan2(Math.sin((frame.light - shown) * 6.283), Math.cos((frame.light - shown) * 6.283)) / 6.283 * Math.min(1, dt * 8);
      shown = ((shown % 1) + 1) % 1;
      const dark = smooth(shown, 0.55, 0.7) * (1 - smooth(shown, 0.92, 1)), dusk = Math.max(0, 1 - Math.abs(shown - 0.6) / 0.1) * 0.85;
      for (const k of ['low', 'high']) dome.material.uniforms[k].value.copy(DAY[k]).lerp(NIGHT[k], dark).lerp(DUSK[k], dusk);
      stage.fog.color.copy(dome.material.uniforms.low.value);
      stars.material.opacity = dark;
      LIGHTS.color.setRGB(0.28 + dark * 0.75, 0.6 + dark * 1.0, 0.85 + dark * 1.1);
      if (motes) { motes.material.opacity = 0.35 + dark * 0.6; motes.position.set(Math.sin(now * 0.0003) * 0.6, Math.sin(now * 0.0007) * 0.25, Math.cos(now * 0.00025) * 0.6); }
      sun.intensity = 2.9 * (1 - dark) + 0.55;
      sun.color.set(0xfff1d8).lerp(color.set(0xff9d5c), dusk).lerp(color.set(0x8fb0ff), dark);
      glow.intensity = 1.05 * (1 - dark) + 0.6;
      const a = 0.35 + Math.min(1, shown / 0.65) * 2.3;
      const lit = roam ? focus : who === null ? middle : beings[who].group.position;
      sun.target.position.copy(lit);
      sun.position.set(lit.x + Math.cos(a) * 28, 12 + Math.sin(a) * 24, lit.z + 14);
      // Through its eyes the distance blurs, sooner at night, roughly as far as it can make things out.
      const near = who === null ? 45 + reach : 9 - dark * 5, far = who === null ? 130 + reach * 1.6 : 46 - dark * 28, k = Math.min(1, dt * 3);
      stage.fog.near += (near - stage.fog.near) * k;
      stage.fog.far += (far - stage.fog.far) * k;
      for (const x of flames) {
        const flick = 1 + Math.sin(now * 0.017 + x.g.position.x) * 0.12 + Math.sin(now * 0.031) * 0.08;
        x.light.intensity = x.on ? (5 + dark * 9) * flick : 0;
        x.smoke.forEach((m, k) => {
          const t = (now * 0.00009 + k / x.smoke.length) % 1;
          m.position.set(Math.sin(t * 5 + k) * 0.25 + t * t * 2.2, 0.9 + t * 7.5, Math.cos(t * 4 + k) * 0.2 + t * t);
          m.scale.setScalar(0.07 + t * 0.4);
          m.material.opacity = Math.min(1, t * 6) * (1 - t) * 0.45;
        });
        x.g.children[1].scale.set(1, flick, 1);
        x.g.children[2].scale.set(1, 2 - flick, 1);
      }
    }
    for (const k of keys) pan(MOVES[k][0] * dt * (4 + reach * 0.7), MOVES[k][1] * dt * (4 + reach * 0.7));
    eye.lerp(roam ? focus : middle, 1 - Math.exp(-dt * (roam ? 10 : 4)));
    // Pull back far enough to keep everyone in view.
    reach += (Math.min(95, roam ? zoom : zoom + spread * 1.5) - reach) * (1 - Math.exp(-dt * (roam ? 9 : 3)));
    let filter = '';
    if (who === null) {
      goal.position.set(eye.x + Math.sin(orbit) * Math.cos(tilt) * reach, eye.y + Math.sin(tilt) * reach, eye.z + Math.cos(orbit) * Math.cos(tilt) * reach);
      if (Y && info) goal.position.y = Math.max(goal.position.y, 0.6 + Math.max(0, heightAt(goal.position.x + (info.size - 1) / 2, goal.position.z + (info.size - 1) / 2)));
      goal.lookAt(eye.x, eye.y + 0.6, eye.z);
      goal.fov = 42;
    } else {
      const c = beings[who], b = frame.beings[who], haze = b.dead ? 0 : b.haze || 0;
      if (!drag && now - touched > 2500) { turn *= Math.exp(-dt * 2.5); nod *= Math.exp(-dt * 2.5); }
      const walking = Math.hypot(c.group.position.x - c.target.x, c.group.position.z - c.target.z) > 0.06;
      const y = b.dead ? 0.22 : b.doing === 'rest' ? 0.7 : 1.26, face = c.group.rotation.y + turn;
      goal.position.copy(c.group.position);
      goal.position.y += y + (walking ? Math.sin(now * 0.013) * 0.025 : 0);
      const down = 0.12 - nod + Math.sin(now * 0.0011) * 0.05 * haze; // eyes rest slightly below the horizon
      above.set(Math.sin(face) * Math.cos(down), -Math.sin(down), Math.cos(face) * Math.cos(down)).add(goal.position);
      goal.up.set(0, 1, 0);
      goal.lookAt(above);
      goal.rotateZ(b.dead ? 1.1 : Math.sin(now * 0.0009) * 0.07 * haze);
      goal.fov = wide + Math.sin(now * 0.0013) * 7 * haze;
      // For the person watching only: colours drift with the mushroom and drain away at death.
      if (b.dead) filter = 'grayscale(0.9) brightness(0.7)';
      else if (haze) filter = `hue-rotate(${Math.round(Math.sin(now * 0.0005) * 70 * haze)}deg) saturate(${(1 + haze * 0.7).toFixed(2)})`;
    }
    if (el.style.filter !== filter) el.style.filter = filter;
    blend = Math.min(1, blend + dt / 0.9);
    const ease = blend * blend * (3 - 2 * blend);
    camera.position.lerpVectors(from.p, goal.position, ease);
    camera.quaternion.slerpQuaternions(from.q, goal.quaternion, ease);
    const fov = from.fov + (goal.fov - from.fov) * ease, close = who === null ? 0.3 : 0.06;
    if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== close) { camera.fov = fov; camera.near = close; camera.updateProjectionMatrix(); }
    beings.forEach((c, i) => { c.group.visible = i !== who || blend < 0.75; });
    dome.position.copy(camera.position);
    stars.position.copy(camera.position);
    renderer.render(stage, camera);

    const tags = beings.map((c, i) => {
      if (c.until && now > c.until) { c.until = 0; c.words.textContent = ''; }
      above.copy(c.group.position).setY(c.group.position.y + TALL + 0.2).project(camera);
      const w = c.tag.offsetWidth, h = c.tag.offsetHeight, half = w / 2 + 6;
      // Its own words appear low in the middle, like a subtitle. Nothing behind the eyes
      // or too far to make out is labelled.
      const own = i === who, behind = !own && (above.z > 1 || (roam && Math.max(Math.abs(above.x), Math.abs(above.y)) > 1.05) || (who !== null && c.group.position.distanceTo(camera.position) > stage.fog.far * 0.4));
      c.tag.style.visibility = behind || (own && !c.words.textContent) ? 'hidden' : '';
      if (own) return { c, w, h, x: view.clientWidth / 2, y: view.clientHeight - 150 };
      if (behind) return { c, w: 0, h: 0, x: -999, y: -999 };
      return { c, w, h, x: Math.min(view.clientWidth - half, Math.max(half, (above.x + 1) / 2 * view.clientWidth)), y: (1 - above.y) / 2 * view.clientHeight };
    }).sort((a, b) => b.y - a.y);
    // From the lowest up: a tag that would cover one already placed moves above it.
    tags.forEach((t, i) => {
      for (const o of tags.slice(0, i)) if (Math.abs(t.x - o.x) < (t.w + o.w) / 2 && t.y > o.y - o.h - 4 && t.y - t.h < o.y) t.y = o.y - o.h - 4;
      t.y = Math.max(t.h + 6, t.y);
      t.c.tag.style.transform = `translate(${t.x}px, ${t.y}px) translate(-50%, -100%)`;
    });
  });

  // For measuring only: turn parts of the picture off and see what they cost.
  const probe = (o) => { if ('shadow' in o) sun.castShadow = o.shadow; if ('grass' in o) grass.mesh.visible = o.grass; if ('ratio' in o) renderer.setPixelRatio(o.ratio); };
  return { build, apply, say, probe, setView, view: () => (roam ? 'free' : who), stats: () => ({ ...renderer.info.render, quality }) };
}
