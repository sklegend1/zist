// The shapes of the creatures and the beasts. Creatures are tall, slender, blue forest folk with tails,
// built from joints, so poses.js can move them;
// beasts are drawn as instances, three pieces per kind, so a whole herd costs a few draw calls.
import * as THREE from 'three';

// Skin, its darker stripes, and hair, one row per creature. Beads and cloth carry its own colour.
const HUES = [[0x3f86b8, 0x1f4f7c], [0x3a6fc4, 0x1d3f86], [0x6a78cf, 0x3b4191], [0x2f94a0, 0x17586a]];
const HAIR = [0x1d1613, 0x15131a, 0x2a1a1c, 0x1a1c18];
const ball = new THREE.SphereGeometry(1, 20, 14), small = new THREE.SphereGeometry(1, 10, 8);
export const LEG = 0.66; // hip to ground
export const TALL = 1.5;
// Small lights on the skin, shared by all and turned up by the scene as it gets dark.
export const LIGHTS = new THREE.MeshBasicMaterial({ color: 0x9fe8ff });

// The head is one surface, pushed out and in around the nose, cheekbones, brow and eyes.
const HEAD = [0.103, 0.136, 0.116], bump = (d, x, y, z, r) => Math.exp(-((d.x - x) ** 2 + (d.y - y) ** 2 + (d.z - z) ** 2) / (r * r));
const step = THREE.MathUtils.smoothstep;
export function face(d, out = 0) { // the point of the head in direction d
  const s = Math.sign(d.x) || 1, low = Math.max(0, -d.y);
  let grow = out + 0.013 * bump(d, s * 0.62, -0.2, 0.72, 0.3) - 0.017 * bump(d, s * 0.46, 0.13, 0.86, 0.25) + 0.021 * bump(d, 0, -0.58, 0.8, 0.36) + 0.019 * bump(d, 0, -0.87, 0.5, 0.33) + 0.006 * bump(d, s * 0.42, 0.42, 0.8, 0.22);
  const bridge = Math.exp(-((d.x / 0.17) ** 2)) * step(d.z, 0.3, 0.8) * step(d.y, -0.45, -0.25) * (1 - step(d.y, 0.05, 0.5));
  const v = new THREE.Vector3(d.x * HEAD[0] * (1 - 0.3 * low ** 1.4), d.y * HEAD[1], d.z * HEAD[2] * (1 - 0.1 * low)).addScaledVector(d, grow);
  v.z += bridge * 0.011 + 0.01 * bump(d, 0, -0.29, 0.95, 0.17) + 0.005 * bump(d, s * 0.17, -0.31, 0.93, 0.1);
  return v;
}
// Shapes a sphere point by point and paints it; colours multiply the colour of the skin.
function sculpt(shape, colour) {
  const g = new THREE.SphereGeometry(1, 64, 48), p = g.attributes.position, col = [], d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); const v = shape(d); p.setXYZ(i, v.x, v.y, v.z); if (colour) col.push(...colour(d)); }
  if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const mixed = (a, b, k) => a.map((v, n) => v + (b[n] - v) * k);
const DARK = [0.42, 0.45, 0.55], LIGHT = [1.75, 1.45, 1.2], ROSE = [2.5, 1.15, 0.95];
const FACE = sculpt((d) => face(d), (d) => {
  const side = Math.abs(d.x), line = step(Math.sin(d.y * 17 + side * 5.5 - d.z * 2), 0.45, 0.8) * step(side, 0.34, 0.6) * (1 - bump(d, Math.sign(d.x) * 0.46, 0.13, 0.86, 0.3));
  let c = mixed([1, 1, 1], LIGHT, 0.55 * Math.exp(-((d.x / 0.2) ** 2)) * step(d.z, 0.4, 0.85) * step(d.y, -0.6, -0.2));
  c = mixed(c, DARK, 0.85 * line);
  c = mixed(c, DARK, 0.8 * step(Math.sin(side * 24 + 0.6), 0.5, 0.85) * step(d.y, 0.33, 0.48) * step(d.z, 0.3, 0.6)); // marks above the brow
  return mixed(c, ROSE, 0.75 * bump(d, 0, -0.31, 0.95, 0.17));
});
// Hair covers the head behind a line that runs from high on the brow to low on the neck.
const MANE = sculpt((d) => face(d, -0.014 + 0.021 * step(d.y - 0.78 * d.z - 0.02, -0.05, 0.05)));
// Dark bands across the back and sides of the trunk, a pale front.
const bands = (g) => {
  const p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)) / 0.1, y = p.getY(i), z = p.getZ(i) / 0.1; const front = step(z, 0.35, 0.95); col.push(...mixed(mixed([1, 1, 1], LIGHT, 0.4 * front), DARK, 0.8 * (1 - front) * step(Math.sin(y * 78 + x * 2.4 + Math.sin(y * 31) * 0.7), 0.35, 0.8))); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
};

// Everything on one joint is joined into a single mesh, its colours painted onto the corners, so a
// whole body costs about twenty draw calls instead of a hundred. Lights keep their own material.
function join(meshes, coat) {
  const groups = new Map();
  for (const o of meshes) { const k = `${o.parent.id}/${o.material === LIGHTS}`; groups.set(k, [...(groups.get(k) || []), o]); }
  for (const list of groups.values()) {
    const pos = [], nor = [], col = [], own = list[0].material === LIGHTS;
    for (const o of list) {
      o.updateMatrix();
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix), { color } = o.material, paint = g.attributes.color?.array;
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      if (!own) for (let k = 0; k < g.attributes.position.count; k++) col.push(color.r * (paint ? paint[k * 3] : 1), color.g * (paint ? paint[k * 3 + 1] : 1), color.b * (paint ? paint[k * 3 + 2] : 1));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (!own) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const one = new THREE.Mesh(g, own ? LIGHTS : coat);
    one.castShadow = list.some((o) => o.castShadow);
    list[0].parent.add(one);
    for (const o of list) o.removeFromParent();
  }
}

// Everything a pose turns: body, head, ears, shoulders, elbows, hips, knees, braid and tail.
export function person(i, sex, tint) {
  const body = new THREE.Group(), loose = [], woman = sex === 'female';
  const mat = (color, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
  const surface = (x, y, out = 0) => face(new THREE.Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))), out);
  const [blue, stripe] = HUES[i % 4], pale = new THREE.Color(blue).lerp(new THREE.Color(0xbfe6ee), 0.35);
  const skin = mat(blue, 0.55), mark = mat(stripe, 0.6), light = mat(pale, 0.6), hair = mat(HAIR[i % 4], 0.75), cloth = mat(tint, 0.85), leather = mat(0x4b3323, 0.9);
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xf6c62f, roughness: 0.2, emissive: 0x7a5200, emissiveIntensity: 0.55 }), black = mat(0x120d0a, 0.2), nose = mat(new THREE.Color(blue).lerp(new THREE.Color(0xc4708f), 0.45), 0.5);
  const put = (to, g, m, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.castShadow = g !== small && [skin, hair, cloth].includes(m); to.add(o); loose.push(o); return o; };
  const joint = (to, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); return g; };
  const lathe = (points, rows = 40) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(rows).map((v) => new THREE.Vector2(Math.max(0.001, v.x), v.y)), 32);
  const curve = (points, thick, steps = 16) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q))), steps, thick, 7);
  // A stripe hugging a round limb: a thin arc over its outer side.
  const band = (to, y, r, tilt = 0, turn = 0, flat = 1) => put(to, new THREE.TorusGeometry(r, r * 0.1, 4, 14, 2.5), mark, 0, y, 0, 1, 1, flat, Math.PI / 2 + tilt, turn, 0);

  // Trunk: narrow waist, wide shoulders, long neck.
  const w = woman ? 0.92 : 1.06;
  const torso = joint(body, 0, 0, 0); // breathes
  put(torso, bands(lathe([[0.001, 0.6], [0.088, 0.615], [woman ? 0.104 : 0.096, 0.67], [0.078, 0.76], [0.086, 0.85], [0.112, 0.95], [0.118, 1.01], [0.085, 1.065], [0.036, 1.085], [0.031, 1.16], [0.001, 1.165]], 90)), skin, 0, 0, 0, w * 1.12, 1, 0.76);
  if (woman) put(body, lathe([[0.1, 0.915], [0.121, 0.95], [0.125, 0.99], [0.112, 1.02]]), cloth, 0, 0, 0, w * 1.12, 1, 0.86);
  else put(body, curve([[-0.13, 1.03, 0.03], [-0.03, 0.95, 0.1], [0.07, 0.84, 0.088], [0.112, 0.75, 0.01], [0.06, 0.8, -0.075], [-0.06, 0.95, -0.09], [-0.13, 1.03, -0.02]], 0.011, 30), leather, 0, 0, 0);
  // Necklace of beads in its own colour, and a feather.
  for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 2.5; put(body, small, k % 2 ? cloth : leather, Math.sin(a) * 0.082, 1.045 - Math.cos(a) * 0.028, Math.cos(a) * 0.078, k === 4 ? 0.02 : 0.013); }
  // Belt with a cloth in front and behind.
  put(body, new THREE.TorusGeometry(0.1, 0.012, 6, 22), leather, 0, 0.665, 0, w * 1.1, 0.86, 1, Math.PI / 2);
  const skirt = joint(body, 0, 0.665, 0);
  const flap = new THREE.CylinderGeometry(0.052, 0.034, woman ? 0.27 : 0.23, 10, 1).translate(0, woman ? -0.13 : -0.11, 0);
  put(skirt, flap, cloth, 0, 0, 0.083, 1, 1, 0.22, -0.08);
  put(skirt, flap, cloth, 0, 0, -0.085, 1.05, 1.1, 0.22, 0.1);
  for (const s of [-1, 1]) put(skirt, small, leather, s * 0.03, -0.19, 0.095, 0.011, 0.035, 0.011);

  const head = joint(body, 0, 1.245, 0.012);
  put(head, FACE, skin, 0, 0, 0);
  const lips = surface(0, -0.6, -0.002);
  put(head, ball, nose, lips.x, lips.y, lips.z, 0.026, 0.0045, 0.006);
  put(head, ball, nose, lips.x, lips.y - 0.0085, lips.z - 0.002, 0.021, 0.0055, 0.0065);
  const eyes = [], ears = [];
  for (const s of [-1, 1]) {
    const nostril = surface(s * 0.09, -0.39, -0.0005);
    put(head, small, mark, nostril.x, nostril.y, nostril.z, 0.0055, 0.003, 0.004);
    const at = surface(s * 0.45, 0.12, -0.004), eye = joint(head, at.x, at.y, at.z); // closes as a whole
    eye.rotation.set(-0.05, s * 0.44, s * 0.24);
    put(eye, ball, black, 0, 0, -0.003, 0.0305, 0.0212, 0.0125);
    put(eye, ball, amber, 0, -0.0005, 0, 0.0275, 0.0182, 0.0125);
    put(eye, ball, mat(0x7a4a10, 0.3), 0, 0, 0.0088, 0.0118, 0.0122, 0.0044);
    put(eye, ball, black, 0, 0, 0.0112, 0.0068, 0.0092, 0.0032);
    put(eye, small, mat(0xffffff, 0.2), 0.0042, 0.0048, 0.0136, 0.0022);
    eyes.push(eye);
    eye.userData.open = 1.4;
    eye.scale.setScalar(1.4);
    for (const [x, y] of [[0.1, 0.52], [0.24, 0.6], [0.38, 0.56], [0.52, 0.48], [0.3, -0.12], [0.42, -0.2], [0.54, -0.24], [0.24, -0.72]]) { const q = surface(s * x, y, 0.0005); put(head, small, LIGHTS, q.x, q.y, q.z, 0.0027); }
    // Long ears, set wide, that turn with the mood.
    const ear = joint(head, s * 0.1, 0.03, -0.01);
    const shell = lathe([[0.012, -0.01], [0.03, 0.025], [0.037, 0.06], [0.027, 0.11], [0.001, 0.175]], 18);
    put(ear, shell, skin, 0, 0, 0, 1, 1, 0.45);
    put(ear, shell, nose, 0, 0.006, 0.0075, 0.66, 0.78, 0.3);
    ear.rotation.set(-0.1, s * 0.5, -s * 1.02);
    ear.userData.side = s;
    ears.push(ear);
  }
  // Hair: a cap drawn back from the brow, thin plaits with beads, and the long braid behind.
  put(head, MANE, hair, 0, 0, 0);
  for (const s of [-1, 1]) for (let k = 0; k < (woman ? 5 : 3); k++) {
    const x = s * (0.078 + k * 0.007), z = 0.036 - k * 0.026, long = (woman ? 0.27 : 0.17) + (k % 2) * 0.03;
    put(head, curve([[x * 0.9, 0.07, z], [x * 1.22, 0, z - 0.004], [x * 1.18, -long * 0.5, z - 0.012], [x * 1.12, -long, z - 0.004]], 0.0078, 9), hair, 0, 0, 0);
    if (k % 2 === 0) put(head, small, cloth, x * 1.13, -long * 0.8, z - 0.006, 0.0125);
  }
  if (woman) for (const s of [0, 1]) put(head, ball, s ? cloth : light, 0.1, 0.085 + s * 0.022, -0.03 - s * 0.014, 0.008, 0.055, 0.017, -0.5, -0.55 - s * 0.2); // feathers
  const braid = joint(head, 0, 0.03, -0.112);
  put(braid, curve([[0, 0.02, 0.02], [0, -0.05, -0.05], [0, -0.2, -0.058], [0, -0.38, -0.05], [0, -0.52, -0.066]], 0.02, 18), hair, 0, 0, 0);
  for (let k = 0; k < 3; k++) put(braid, new THREE.TorusGeometry(0.021, 0.0062, 5, 12), k % 2 ? leather : cloth, 0, -0.13 - k * 0.14, -0.057, 1, 1, 1, Math.PI / 2);
  put(braid, ball, light, 0, -0.55, -0.07, 0.014, 0.042, 0.014);

  const upper = new THREE.CapsuleGeometry(0.027, 0.2, 4, 10).translate(0, -0.115, 0), fore = new THREE.CapsuleGeometry(0.022, 0.19, 4, 10).translate(0, -0.11, 0);
  const arms = [-1, 1].map((s) => {
    const shoulder = joint(body, s * 0.137 * w, 1.02, 0);
    put(shoulder, ball, skin, 0, -0.006, 0, 0.04, 0.042, 0.038);
    put(shoulder, upper, skin, 0, 0, 0, woman ? 0.92 : 1.12, 1, woman ? 0.92 : 1.12);
    for (let k = 0; k < 3; k++) band(shoulder, -0.06 - k * 0.055, 0.029, 0.25, s > 0 ? 0 : Math.PI);
    if (s > 0) put(shoulder, new THREE.TorusGeometry(0.032, 0.0085, 5, 16), cloth, 0, -0.1, 0, 1, 1, 1, Math.PI / 2);
    const elbow = joint(shoulder, 0, -0.235, 0);
    put(elbow, fore, skin, 0, 0, 0);
    for (let k = 0; k < 3; k++) band(elbow, -0.05 - k * 0.045, 0.0235, -0.2, s > 0 ? 0 : Math.PI);
    put(elbow, new THREE.CylinderGeometry(0.0265, 0.0245, 0.05, 12), leather, 0, -0.182, 0);
    put(elbow, ball, skin, 0, -0.243, 0.004, 0.024, 0.034, 0.015);
    for (let k = -1; k <= 1; k++) put(elbow, small, skin, k * 0.0135, -0.283, 0.006, 0.0066, 0.03, 0.0066, 0, k * 0.12);
    put(elbow, small, skin, -s * 0.024, -0.25, 0.012, 0.0068, 0.022, 0.0068, -0.3, -s * 0.6);
    for (let k = 0; k < 3; k++) put(shoulder, small, LIGHTS, s * 0.029, -0.04 - k * 0.055, 0.012, 0.0036);
    shoulder.userData.bend = elbow;
    return shoulder;
  });
  const thigh = new THREE.CapsuleGeometry(0.044, 0.23, 4, 12).translate(0, -0.14, 0), shin = new THREE.CapsuleGeometry(0.03, 0.24, 4, 12).translate(0, -0.14, 0);
  const legs = [-1, 1].map((s) => {
    const hip = joint(body, s * 0.058, LEG, 0);
    put(hip, thigh, skin, 0, 0, 0, 1.02, 1, 1.1);
    for (let k = 0; k < 4; k++) band(hip, -0.09 - k * 0.06, 0.0465 - k * 0.001, 0.25, s > 0 ? 0 : Math.PI, 1);
    const knee = joint(hip, 0, -0.315, 0);
    put(knee, shin, skin, 0, 0, 0);
    put(knee, ball, skin, 0, -0.1, -0.014, 0.031, 0.075, 0.03); // calf
    for (let k = 0; k < 3; k++) band(knee, -0.09 - k * 0.055, 0.0325 - k * 0.001, -0.2, s > 0 ? 0 : Math.PI);
    put(knee, new THREE.TorusGeometry(0.031, 0.0065, 5, 14), s > 0 ? cloth : leather, 0, -0.27, 0, 1, 1, 1, Math.PI / 2);
    put(knee, ball, skin, 0, -0.327, 0.036, 0.033, 0.019, 0.074);
    for (let k = -1; k <= 1; k++) put(knee, small, skin, k * 0.02, -0.333, 0.103, 0.0115, 0.011, 0.02);
    hip.userData.bend = knee;
    return hip;
  });
  // The tail swings from the hips and ends in a dark tuft.
  const tail = joint(body, 0, 0.665, -0.066);
  put(tail, curve([[0, 0, 0.02], [0, -0.03, -0.08], [0, -0.17, -0.19], [0, -0.35, -0.22], [0, -0.45, -0.3], [0, -0.42, -0.4]], 0.0145, 24), skin, 0, 0, 0);
  for (let k = 0; k < 4; k++) put(tail, new THREE.TorusGeometry(0.0145, 0.004, 4, 10), mark, 0, -0.13 - k * 0.065, -0.17 - k * 0.0165, 1, 1, 1, Math.PI / 2 - 0.35);
  put(tail, ball, hair, 0, -0.405, -0.425, 0.024, 0.026, 0.058, 0.35);
  join(loose, coat);
  return { body, head, ears, torso, skirt, braid, tail, arms, legs, eyes, skin: coat, tone: 0xffffff };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const FUR = { striped: [0xb9803f, 0x3a2616], spotted: [0xd0b184, 0x5d3b23], dusky: [0x55504d, 0x35302e], pale: [0xe6dfd0, 0xb8ad99] };
// Sizes of each build: height of the hip, length and girth of the trunk, head, and what it wears.
const BUILDS = [
  { hip: 0.15, long: 0.2, girth: 0.13, head: 0.085, neck: [0.17, 0.12], ears: 'long', tail: 'tuft', leg: 0.022 },
  { hip: 0.42, long: 0.36, girth: 0.2, head: 0.105, neck: [0.34, 0.3], ears: 'side', tail: 'tuft', horns: true, leg: 0.036 },
  { hip: 0.25, long: 0.27, girth: 0.12, head: 0.09, neck: [0.27, 0.1], ears: 'sharp', tail: 'bush', snout: true, leg: 0.026 },
  { hip: 0.38, long: 0.42, girth: 0.2, head: 0.14, neck: [0.42, 0.12], ears: 'sharp', tail: 'bush', snout: true, mane: true, leg: 0.044 },
];

// Returns { trunk, head, leg, hip, feet, neck } for one kind; `merge` joins coloured parts.
export function beast(kind, coat, merge) {
  const b = BUILDS[kind], [fur, mark] = FUR[coat], under = new THREE.Color(fur).lerp(new THREE.Color(0xfff4e0), 0.45).getHex();
  const y = b.hip + b.girth * 0.5, trunk = [[ball, at(0, y, 0, b.girth * 0.92, b.girth, b.long), fur, mark], [ball, at(0, y - b.girth * 0.3, 0, b.girth * 0.8, b.girth * 0.75, b.long * 0.85), under]];
  // The neck belongs to the head piece and both turn at the shoulders; `graze` brings the mouth to the ground.
  const base = V(0, y + b.girth * 0.15, b.long * 0.62), n = V(0, b.neck[1], b.neck[0] - b.long * 0.62 + b.girth * 0.5), len = n.length(), rest = Math.atan2(n.z, n.y);
  const graze = Math.min(1.5, Math.acos(Math.max(-1, Math.min(1, (b.head * 1.1 - base.y) / len))) - rest);
  if (b.mane) trunk.push([ball, at(0, y + 0.07, b.long * 0.55, b.girth * 1.08, b.girth * 1.12, b.girth), mark]);
  if (coat === 'striped') for (let i = -2; i <= 2; i++) trunk.push([new THREE.TorusGeometry(1, 0.07, 5, 18, Math.PI), at(0, y, i * b.long * 0.3, b.girth * 0.95 * Math.sqrt(1 - (i * 0.3) ** 2), b.girth * 1.02 * Math.sqrt(1 - (i * 0.3) ** 2), 0.35), mark]);
  if (coat === 'spotted') for (let i = 0; i < 18; i++) { const a = -0.3 + ((i * 0.618) % 1) * 3.74, t = ((i * 0.37) % 1) * 1.5 - 0.75, k = Math.sqrt(1 - t * t); trunk.push([small, at(Math.cos(a) * b.girth * 0.9 * k, y + Math.sin(a) * b.girth * 0.97 * k, t * b.long, b.girth * 0.17, b.girth * 0.17, b.girth * 0.2), mark]); }
  if (b.tail === 'tuft') trunk.push([ball, at(0, y + b.girth * 0.35, -b.long * 0.98, b.girth * 0.3), under]);
  else trunk.push([ball, at(0, y + 0.02, -b.long * 1.28, b.girth * 0.33, b.girth * 0.33, b.long * 0.5, 0.45), fur], [ball, at(0, y - b.long * 0.14, -b.long * 1.62, b.girth * 0.2, b.girth * 0.2, b.long * 0.16, 0.45), mark]);

  const h = b.head, head = [[ball, at(0, 0, 0, h * 0.92, h * 0.95, h), fur], [ball, at(0, -h * 0.28, h * (b.snout ? 1 : 0.75), h * (b.snout ? 0.45 : 0.6), h * 0.42, h * (b.snout ? 0.72 : 0.6)), under], [small, at(0, -h * 0.12, h * (b.snout ? 1.66 : 1.3), h * 0.17, h * 0.13, h * 0.12), 0x1a1412]];
  for (const s of [-1, 1]) {
    head.push([small, at(s * h * 0.62, h * 0.2, h * 0.66, h * 0.15, h * 0.17, h * 0.13), 0x15100d], [small, at(s * h * 0.66, h * 0.27, h * 0.76, h * 0.05), 0xffffff]);
    if (b.ears === 'long') head.push([ball, at(s * h * 0.38, h * 1.7, -h * 0.25, h * 0.22, h * 1.05, h * 0.13, -0.2, 0, -s * 0.16), fur, mark]);
    if (b.ears === 'side') head.push([ball, at(s * h * 1.1, h * 0.55, -h * 0.25, h * 0.55, h * 0.2, h * 0.3, 0, 0, s * 0.35), fur]);
    if (b.ears === 'sharp') head.push([new THREE.ConeGeometry(h * 0.36, h * 0.85, 9), at(s * h * 0.52, h * 1.05, -h * 0.2, 1, 1, 0.55, -0.1, 0, -s * 0.2), fur, mark]);
    if (b.horns) head.push([new THREE.TorusGeometry(h * 1.05, h * 0.11, 7, 14, 2.2), at(s * h * 0.42, h * 1.5, -h * 0.85, 1, 1, 1, 0.2, s * 1.2 + Math.PI / 2, 0.3), 0xd8cbb0, 0x8a7a60]);
  }
  const leg = merge([[new THREE.CylinderGeometry(b.leg * 1.35, b.leg * 0.8, b.hip, 8), at(0, -b.hip / 2, 0), fur, mark], [small, at(0, -b.hip + b.leg * 0.6, b.leg * 0.4, b.leg * 1.05, b.leg * 0.75, b.leg * 1.35), mark]]);
  for (const part of head) part[1].premultiply(at(0, n.y, n.z));
  head.push([new THREE.CylinderGeometry(b.head * 0.72, b.girth * 0.7, len, 10), at(0, n.y * 0.45, n.z * 0.45, 1, 1, 1, rest), fur]);
  return { trunk: merge(trunk), head: merge(head), leg, hip: b.hip, base, graze, front: base.z + n.z + b.head * (b.snout ? 1.6 : 1.2), feet: [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => V(s * b.girth * 0.52, b.hip + 0.02, f * b.long * 0.62)) };
}
