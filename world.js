// ============================================================
// VOLERY — 3D world
// Dark chamber + central monolithic core + scrolling camera path
// ============================================================
import * as THREE from 'three';

const canvas = document.getElementById('world');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06070a);
scene.fog = new THREE.Fog(0x06070a, 10, 55);

const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  300
);
camera.position.set(0, 2.4, 11);

const clock = new THREE.Clock();

// ---- color tokens ----
const C = {
  bg: new THREE.Color(0x06070a),
  graphite: new THREE.Color(0x11141a),
  steel: new THREE.Color(0x2a2f38),
  steelEdge: new THREE.Color(0x3a4047),
  bone: new THREE.Color(0xe8e6df),
  signal: new THREE.Color(0xff5b1f),
  sodium: new THREE.Color(0xd18a3a),
  ember: new THREE.Color(0xc44a16),
};

// ============================================================
// LIGHTS — minimal, additive shader handles most of the look
// ============================================================
scene.add(new THREE.AmbientLight(0x222630, 0.6));

const key = new THREE.DirectionalLight(0xfff0e0, 0.45);
key.position.set(5, 8, 6);
scene.add(key);

const rim = new THREE.DirectionalLight(0xff5b1f, 0.5);
rim.position.set(-6, 3, -4);
scene.add(rim);

const fill = new THREE.PointLight(0xff7a3a, 1.8, 14, 2.0);
fill.position.set(0, 2, 0);
scene.add(fill);

// ============================================================
// FLOOR — dark plane with subtle radial fade + hex grid
// ============================================================
const floorMat = new THREE.ShaderMaterial({
  uniforms: {
    uColorA: { value: new THREE.Color(0x0a0c10) },
    uColorB: { value: new THREE.Color(0x16191f) },
    uColorLine: { value: new THREE.Color(0x282d36) },
    uColorSignal: { value: C.signal },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform vec3 uColorLine;
    uniform vec3 uColorSignal;
    uniform float uTime;
    varying vec2 vUv;
    varying vec3 vWorldPos;

    // hex grid distance
    float hexDist(vec2 p) {
      p = abs(p);
      float c = dot(p, normalize(vec2(1.0, 1.732)));
      c = max(c, p.x);
      return c;
    }

    void main() {
      float d = length(vWorldPos.xz);
      // radial fade
      float radial = smoothstep(45.0, 1.0, d);

      // hex grid
      vec2 p = vWorldPos.xz * 0.5;
      vec2 r = vec2(1.0, 1.732);
      vec2 h = r * 0.5;
      vec2 a = mod(p, r) - h;
      vec2 b = mod(p - h, r) - h;
      vec2 gv = (dot(a, a) < dot(b, b)) ? a : b;
      float hd = hexDist(gv);
      float grid = smoothstep(0.49, 0.5, hd);

      // pulsing rings sweeping out
      float ring = 0.0;
      for (int i = 0; i < 3; i++) {
        float t = mod(uTime * 0.06 + float(i) * 0.33, 1.0);
        float r0 = t * 32.0;
        ring += exp(-pow((d - r0) * 1.5, 2.0)) * (1.0 - t) * 0.6;
      }

      vec3 col = mix(uColorA, uColorB, radial * 0.6);
      col = mix(col, uColorLine, grid * 0.4 * radial);
      col += uColorSignal * ring * 0.08;

      // hard fade at edge
      col *= radial;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120, 1, 1), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.8;
scene.add(floor);

// ============================================================
// CORE — octagonal monolith with custom shader
// ============================================================
const CORE_HEIGHT = 7.6;
const CORE_Y = 2.0;

const coreGeom = new THREE.CylinderGeometry(0.92, 1.08, CORE_HEIGHT, 8, 80, false);

const coreMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uColorBase: { value: new THREE.Color(0x121519) },
    uColorEdge: { value: new THREE.Color(0x3a4047) },
    uColorSignal: { value: C.signal },
    uColorAmber: { value: C.sodium },
    uCameraPos: { value: new THREE.Vector3() },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormalW;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vNormalW = normalize(mat3(modelMatrix) * normal);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform float uTime;
    uniform float uProgress;
    uniform vec3 uColorBase;
    uniform vec3 uColorEdge;
    uniform vec3 uColorSignal;
    uniform vec3 uColorAmber;
    uniform vec3 uCameraPos;
    varying vec2 vUv;
    varying vec3 vNormalW;
    varying vec3 vWorldPos;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    void main() {
      float u = vUv.x;
      float v = vUv.y;

      // base steel
      vec3 col = uColorBase;

      // brushed: very fine vertical streaks
      float streak = hash(vec2(floor(u * 1600.0), floor(v * 6.0)));
      col += vec3(0.012) * (streak - 0.5);

      // facet seams — dark line every 1/8 around (octagonal feel)
      float face = u * 8.0;
      float facet = fract(face);
      float seam = 1.0 - smoothstep(0.0, 0.012, abs(facet - 0.5)) * smoothstep(0.0, 0.012, 1.0 - abs(facet - 0.5));
      // seam at edges (facet near 0 or 1)
      float edgeSeam = (1.0 - smoothstep(0.0, 0.025, facet)) + (1.0 - smoothstep(0.0, 0.025, 1.0 - facet));
      col *= 1.0 - edgeSeam * 0.65;

      // horizontal engraved micro-lines (every 0.02)
      float micro = fract(v * 50.0);
      float microLine = smoothstep(0.42, 0.5, micro) - smoothstep(0.5, 0.58, micro);
      col -= vec3(0.03) * microLine;

      // larger bands every 1/8 of height — physical step
      float big = fract(v * 8.0);
      float bigLine = smoothstep(0.95, 0.98, big);
      col = mix(col, uColorEdge * 0.55, bigLine * 0.7);
      // shadow under each band
      float bigShadow = smoothstep(0.0, 0.04, big);
      col *= mix(0.5, 1.0, bigShadow);

      // data scroll — alternating faces show flowing amber "text" cells
      float faceIdx = floor(face);
      float onFace = step(0.5, mod(faceIdx, 2.0));
      // text cell field
      vec2 cell = vec2(floor((u * 8.0 - faceIdx) * 24.0), floor(v * 260.0 - uTime * 4.0));
      float cellOn = step(0.36, hash(cell));
      // mask to certain horizontal strips
      float strip = step(0.72, fract(v * 6.0 + uTime * 0.03));
      // within strip, also mask by mid-portion of face
      float faceMid = smoothstep(0.12, 0.22, facet) * smoothstep(0.12, 0.22, 1.0 - facet);
      col += uColorAmber * cellOn * strip * onFace * faceMid * 0.55;

      // secondary: sparse signal blips on the other faces
      float onFaceB = 1.0 - onFace;
      vec2 cellB = vec2(floor((u * 8.0 - faceIdx) * 6.0), floor(v * 30.0 - uTime * 0.8));
      float blip = step(0.92, hash(cellB + 17.0)) * step(0.4, fract(v * 6.0));
      col += uColorSignal * blip * onFaceB * faceMid * 0.9;

      // moving signal ring (orange) climbing the obelisk
      float ringPos = mod(uTime * 0.045, 1.0);
      float ring = exp(-pow((v - ringPos) * 70.0, 2.0));
      col += uColorSignal * ring * 1.6;

      // progress marker — pinned orange band that tracks scroll
      float progBand = exp(-pow((v - uProgress) * 50.0, 2.0));
      col += uColorSignal * progBand * 0.55;

      // fresnel rim
      vec3 V = normalize(uCameraPos - vWorldPos);
      float fres = pow(1.0 - max(dot(V, vNormalW), 0.0), 2.2);
      col += uColorEdge * fres * 0.45;
      col += uColorSignal * fres * 0.05;

      // soft fade at very top/bottom
      float endFade = smoothstep(0.0, 0.04, v) * smoothstep(0.0, 0.04, 1.0 - v);
      col *= mix(0.6, 1.0, endFade);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

const core = new THREE.Mesh(coreGeom, coreMat);
core.position.y = CORE_Y;
scene.add(core);

// caps (dark metal)
const capMat = new THREE.MeshStandardMaterial({
  color: 0x14171c,
  roughness: 0.42,
  metalness: 0.9,
});
const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.18, 8), capMat);
topCap.position.y = CORE_Y + CORE_HEIGHT / 2 + 0.09;
scene.add(topCap);

const topCap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.92, 0.12, 8), capMat);
topCap2.position.y = CORE_Y + CORE_HEIGHT / 2 + 0.18 + 0.06;
scene.add(topCap2);

const botCap = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.22, 0.32, 8), capMat);
botCap.position.y = CORE_Y - CORE_HEIGHT / 2 - 0.16;
scene.add(botCap);

const botBase = new THREE.Mesh(
  new THREE.CylinderGeometry(1.6, 1.8, 0.18, 8),
  new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.6, metalness: 0.7 })
);
botBase.position.y = CORE_Y - CORE_HEIGHT / 2 - 0.32 - 0.09;
scene.add(botBase);

// top antenna spire
const spire = new THREE.Mesh(
  new THREE.CylinderGeometry(0.025, 0.06, 1.2, 8),
  new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.4, metalness: 0.95 })
);
spire.position.y = CORE_Y + CORE_HEIGHT / 2 + 0.6;
scene.add(spire);

const spireTip = new THREE.Mesh(
  new THREE.SphereGeometry(0.04, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0xff5b1f })
);
spireTip.position.y = CORE_Y + CORE_HEIGHT / 2 + 1.2;
scene.add(spireTip);

// group everything that should rotate with core
const coreGroup = new THREE.Group();
scene.add(coreGroup);
coreGroup.add(core);
coreGroup.add(topCap);
coreGroup.add(topCap2);
coreGroup.add(botCap);
coreGroup.add(botBase);
coreGroup.add(spire);
coreGroup.add(spireTip);

// ============================================================
// SATELLITES — small geometric objects orbiting the core
// ============================================================
const satellites = [];
const satGeoms = [
  new THREE.BoxGeometry(0.18, 0.18, 0.18),
  new THREE.BoxGeometry(0.12, 0.32, 0.12),
  new THREE.TorusGeometry(0.16, 0.018, 8, 24),
  new THREE.OctahedronGeometry(0.14, 0),
];
const satMat = new THREE.MeshStandardMaterial({
  color: 0x2c3138,
  roughness: 0.38,
  metalness: 0.85,
  emissive: 0xff5b1f,
  emissiveIntensity: 0.0,
});

for (let i = 0; i < 14; i++) {
  const g = satGeoms[i % satGeoms.length];
  const m = new THREE.Mesh(g, satMat.clone());
  const ring = Math.floor(i / 7); // 0 or 1
  const angle = (i / 7) * Math.PI * 2 + Math.random() * 0.3;
  const radius = 2.4 + ring * 1.6 + Math.random() * 0.4;
  const y = 1.0 + Math.random() * 4.0;
  m.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  m.userData = {
    angle,
    radius,
    y0: y,
    speed: 0.04 + Math.random() * 0.05,
    spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.6),
  };
  scene.add(m);
  satellites.push(m);
}

// ============================================================
// PARTICLES — drifting dust / data motes
// ============================================================
const PARTICLE_COUNT = 1800;
const pGeom = new THREE.BufferGeometry();
const pPos = new Float32Array(PARTICLE_COUNT * 3);
const pPhase = new Float32Array(PARTICLE_COUNT);
const pSize = new Float32Array(PARTICLE_COUNT);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  // shell around origin
  const r = 3 + Math.random() * 22;
  const a = Math.random() * Math.PI * 2;
  const h = (Math.random() - 0.4) * 18;
  pPos[i * 3 + 0] = Math.cos(a) * r;
  pPos[i * 3 + 1] = h;
  pPos[i * 3 + 2] = Math.sin(a) * r;
  pPhase[i] = Math.random() * 1000;
  pSize[i] = Math.random();
}
pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeom.setAttribute('phase', new THREE.BufferAttribute(pPhase, 1));
pGeom.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));

const pMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uSignal: { value: C.signal },
    uBone: { value: C.bone },
  },
  vertexShader: `
    attribute float phase;
    attribute float aSize;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vFade;
    varying float vMix;
    void main() {
      vec3 p = position;
      // gentle drift
      p.y += sin(uTime * 0.2 + phase) * 0.4;
      p.x += sin(uTime * 0.13 + phase * 0.7) * 0.25;
      vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float dist = length(mv.xyz);
      gl_PointSize = (aSize * 2.4 + 0.6) * uPixelRatio * (8.0 / dist);
      vFade = smoothstep(40.0, 6.0, dist);
      vMix = step(0.96, fract(phase * 0.31)); // ~4% are signal-colored
    }
  `,
  fragmentShader: `
    uniform vec3 uSignal;
    uniform vec3 uBone;
    varying float vFade;
    varying float vMix;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float a = (1.0 - d * 2.0);
      a = pow(a, 2.0);
      vec3 c = mix(uBone, uSignal, vMix);
      gl_FragColor = vec4(c, a * vFade * (vMix > 0.5 ? 0.9 : 0.45));
    }
  `,
});

const particles = new THREE.Points(pGeom, pMat);
scene.add(particles);

// ============================================================
// NETWORK — appears around section 4 (portfolio)
// A grid of small node-cubes connected with thin emissive lines
// ============================================================
const networkGroup = new THREE.Group();
networkGroup.visible = true;
scene.add(networkGroup);

const nodePositions = [];
const NODE_RING_R = 6.5;
const NODE_RING2_R = 10.5;
// inner ring (10 nodes)
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2 + 0.1;
  nodePositions.push(new THREE.Vector3(
    Math.cos(a) * NODE_RING_R,
    0.2 + Math.sin(i * 1.7) * 0.5,
    Math.sin(a) * NODE_RING_R
  ));
}
// outer ring (16 nodes)
for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2 + 0.3;
  nodePositions.push(new THREE.Vector3(
    Math.cos(a) * NODE_RING2_R,
    -0.3 + Math.sin(i * 0.9) * 0.7,
    Math.sin(a) * NODE_RING2_R
  ));
}

const nodeMat = new THREE.MeshStandardMaterial({
  color: 0x1d2128,
  roughness: 0.45,
  metalness: 0.9,
  emissive: 0xff5b1f,
  emissiveIntensity: 0,
});
const nodeMatHot = new THREE.MeshStandardMaterial({
  color: 0x1d2128,
  roughness: 0.45,
  metalness: 0.9,
  emissive: 0xff5b1f,
  emissiveIntensity: 0,
});
const nodeGeom = new THREE.BoxGeometry(0.32, 0.32, 0.32);
const nodes = [];
nodePositions.forEach((p, i) => {
  const m = new THREE.Mesh(nodeGeom, i % 5 === 0 ? nodeMatHot : nodeMat.clone());
  m.position.copy(p);
  m.userData.basePos = p.clone();
  m.userData.phase = Math.random() * 6;
  networkGroup.add(m);
  nodes.push(m);
});

// line connections between random nearby nodes
const linePositions = [];
for (let i = 0; i < nodes.length; i++) {
  for (let j = i + 1; j < nodes.length; j++) {
    const d = nodes[i].position.distanceTo(nodes[j].position);
    if (d < 5.5 && Math.random() < 0.18) {
      linePositions.push(
        nodes[i].position.x, nodes[i].position.y, nodes[i].position.z,
        nodes[j].position.x, nodes[j].position.y, nodes[j].position.z
      );
    }
  }
  // some nodes connect to the core
  if (i % 3 === 0) {
    linePositions.push(
      nodes[i].position.x, nodes[i].position.y, nodes[i].position.z,
      0, 2.0, 0
    );
  }
}
const lineGeom = new THREE.BufferGeometry();
lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
const lineMat = new THREE.LineBasicMaterial({
  color: 0xff5b1f,
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const lines = new THREE.LineSegments(lineGeom, lineMat);
networkGroup.add(lines);

// ============================================================
// CAMERA PATH — keyframes driven by scroll progress 0..1
// ============================================================
const waypoints = [
  // [progress, posX, posY, posZ, lookX, lookY, lookZ, fov]
  // Camera path: monolith is biased to RIGHT of frame for content sections
  // (text on left of page, monolith on right behind data panels)
  { p: 0.00, pos: [0.0,  2.4, 11.0], look: [ 0.0, 2.4, 0], fov: 42 },  // hero — wide, centered
  { p: 0.18, pos: [0.5,  3.2,  5.4], look: [-2.8, 3.2, 0], fov: 38 },  // index — close, monolith right
  { p: 0.38, pos: [-1.8, 2.2,  4.6], look: [-4.0, 2.2, 0], fov: 36 },  // decide — orbit left, monolith right
  { p: 0.58, pos: [3.0,  6.0,  9.0], look: [-2.5, 2.0, 0], fov: 42 },  // portfolio — pull back high, monolith right
  { p: 0.78, pos: [-2.5, 8.0,  6.5], look: [-3.5, 1.2, 0], fov: 40 },  // ops — above-left, looking down-right
  { p: 1.00, pos: [0.0,  2.6, 16.0], look: [ 0.0, 2.0, 0], fov: 36 },  // firm — far back, centered
];

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const lookTarget = new THREE.Vector3(0, 2.4, 0);

function smoothstep(a, b, t) {
  t = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function applyCameraPath(p) {
  // find segment
  let i = 0;
  for (; i < waypoints.length - 1; i++) {
    if (p <= waypoints[i + 1].p) break;
  }
  i = Math.min(i, waypoints.length - 2);
  const w0 = waypoints[i];
  const w1 = waypoints[i + 1];
  const local = (p - w0.p) / (w1.p - w0.p);
  const t = smoothstep(0, 1, Math.max(0, Math.min(1, local)));

  camera.position.set(
    w0.pos[0] + (w1.pos[0] - w0.pos[0]) * t,
    w0.pos[1] + (w1.pos[1] - w0.pos[1]) * t,
    w0.pos[2] + (w1.pos[2] - w0.pos[2]) * t
  );
  lookTarget.set(
    w0.look[0] + (w1.look[0] - w0.look[0]) * t,
    w0.look[1] + (w1.look[1] - w0.look[1]) * t,
    w0.look[2] + (w1.look[2] - w0.look[2]) * t
  );
  camera.fov = w0.fov + (w1.fov - w0.fov) * t;
  camera.updateProjectionMatrix();
  camera.lookAt(lookTarget);
}

// ============================================================
// STATE / scroll progress (driven by main thread via window.world)
// ============================================================
let targetProgress = 0;
let currentProgress = 0;
let mouseX = 0, mouseY = 0;
let mouseTX = 0, mouseTY = 0;

window.world = {
  setProgress(p) {
    targetProgress = Math.max(0, Math.min(1, p));
  },
  getProgress() { return currentProgress; },
};

// subtle parallax on pointer
window.addEventListener('pointermove', (e) => {
  mouseTX = (e.clientX / window.innerWidth - 0.5) * 2;
  mouseTY = (e.clientY / window.innerHeight - 0.5) * 2;
}, { passive: true });

// ============================================================
// RESIZE
// ============================================================
function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

// ============================================================
// ANIMATE
// ============================================================
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  const dt = clock.getDelta();

  // pull latest scroll progress from the scroll controller each frame
  if (window.__scrollTick) window.__scrollTick();

  // ease scroll progress
  currentProgress += (targetProgress - currentProgress) * 0.08;

  // shader uniforms
  coreMat.uniforms.uTime.value = t;
  coreMat.uniforms.uProgress.value = currentProgress;
  coreMat.uniforms.uCameraPos.value.copy(camera.position);
  floorMat.uniforms.uTime.value = t;
  pMat.uniforms.uTime.value = t;

  // core rotation — slow base, speeds up slightly with progress
  const rotSpeed = 0.06 + currentProgress * 0.12;
  coreGroup.rotation.y += rotSpeed * 0.016;

  // satellites
  const satReveal = smoothstep(0.10, 0.25, currentProgress) * (1.0 - smoothstep(0.62, 0.78, currentProgress));
  satellites.forEach((s, i) => {
    const u = s.userData;
    u.angle += u.speed * 0.016;
    s.position.x = Math.cos(u.angle) * u.radius;
    s.position.z = Math.sin(u.angle) * u.radius;
    s.position.y = u.y0 + Math.sin(t * 0.4 + i) * 0.12;
    s.rotation.x += u.spin.x * 0.016;
    s.rotation.y += u.spin.y * 0.016;
    s.rotation.z += u.spin.z * 0.016;
    s.scale.setScalar(satReveal * 1.0 + 0.01);
    s.material.emissiveIntensity = (i % 4 === 0 ? 1.4 : 0.0) * satReveal;
  });

  // network reveal
  const netReveal = smoothstep(0.42, 0.62, currentProgress);
  const netFade = 1.0 - smoothstep(0.88, 1.0, currentProgress);
  const netVis = netReveal * netFade;
  nodes.forEach((n, i) => {
    n.scale.setScalar(0.001 + netVis);
    n.material.emissiveIntensity = (i % 5 === 0 ? 1.6 : (i % 3 === 0 ? 0.6 : 0.05)) * netVis;
    n.position.y = n.userData.basePos.y + Math.sin(t * 0.6 + n.userData.phase) * 0.08;
    n.rotation.y += 0.004 + (i % 3) * 0.001;
  });
  lineMat.opacity = 0.28 * netVis;

  // pointer parallax — tiny camera offset
  mouseX += (mouseTX - mouseX) * 0.05;
  mouseY += (mouseTY - mouseY) * 0.05;

  applyCameraPath(currentProgress);
  // overlay parallax
  camera.position.x += mouseX * 0.15;
  camera.position.y += -mouseY * 0.10;
  camera.lookAt(lookTarget);

  renderer.render(scene, camera);
}

animate();

// signal ready
window.dispatchEvent(new Event('world:ready'));
