import * as THREE from 'three';
import { EXHIBITS, TOUR_POSITIONS, TOUR_TARGETS } from './data.js';

const TAU = Math.PI * 2;

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function addMesh(parent, geometry, material, position = null, shadows = true) {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.set(...position);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}

function box(parent, size, position, material, shadows = true) {
  return addMesh(parent, new THREE.BoxGeometry(...size), material, position, shadows);
}

function cylinder(parent, radii, height, position, material, segments = 32, shadows = true) {
  return addMesh(parent, new THREE.CylinderGeometry(radii[0], radii[1], height, segments), material, position, shadows);
}

function tubeBetween(parent, start, end, radius, material, segments = 12) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const mesh = addMesh(parent, new THREE.CylinderGeometry(radius, radius * 0.92, direction.length(), segments), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function flutedShaftGeometry(height = 4.15, bottom = 0.38, top = 0.31, flutes = 20) {
  const radial = flutes * 4;
  const rows = 12;
  const positions = [], uvs = [], indices = [];
  for (let y = 0; y <= rows; y++) {
    const t = y / rows;
    for (let x = 0; x <= radial; x++) {
      const u = x / radial;
      const angle = u * TAU;
      const groove = Math.pow(0.5 + 0.5 * Math.cos(angle * flutes), 2);
      const entasis = Math.sin(t * Math.PI) * 0.018;
      const radius = THREE.MathUtils.lerp(bottom, top, t) * (1 - groove * 0.065) + entasis;
      positions.push(Math.cos(angle) * radius, t * height, Math.sin(angle) * radius);
      uvs.push(u, t);
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < radial; x++) {
      const a = y * (radial + 1) + x;
      const b = a + radial + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildMuseum(scene, renderer, textures) {
  const random = seeded(2026);
  const exhibits = new Map();
  const pickMeshes = [];
  const exhibitLight = new THREE.PointLight(0xffc77d, 0, 5, 2);
  scene.add(exhibitLight);
  const flames = [];
  const clouds = [];
  const spinners = [];
  const shaftGeometry = flutedShaftGeometry();

  const materials = {
    marble: new THREE.MeshStandardMaterial({ map: textures.marble, color: 0xfffdf5, roughness: 0.72, metalness: 0.02 }),
    marblePlain: new THREE.MeshStandardMaterial({ map: textures.marblePlain, color: 0xfffdf7, roughness: 0.67, metalness: 0.02 }),
    darkMarble: new THREE.MeshStandardMaterial({ map: textures.darkMarble, color: 0xe2d7c5, roughness: 0.8 }),
    floor: new THREE.MeshStandardMaterial({ map: textures.floor, color: 0xfffbef, roughness: 0.82, metalness: 0.01 }),
    mosaic: new THREE.MeshStandardMaterial({ map: textures.mosaic, color: 0xfff8e8, roughness: 0.76 }),
    bronze: new THREE.MeshStandardMaterial({ map: textures.bronze, color: 0xd7b077, roughness: 0.3, metalness: 0.72 }),
    darkBronze: new THREE.MeshStandardMaterial({ map: textures.bronze, color: 0x806043, roughness: 0.42, metalness: 0.65 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc99b4a, roughness: 0.3, metalness: 0.7 }),
    terracotta: new THREE.MeshStandardMaterial({ map: textures.ceramic, color: 0xffffff, roughness: 0.46, metalness: 0.02 }),
    clay: new THREE.MeshStandardMaterial({ color: 0xa9563d, roughness: 0.58 }),
    darkClay: new THREE.MeshStandardMaterial({ color: 0x4b3029, roughness: 0.7 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x66784c, roughness: 0.92, flatShading: true }),
    leafLight: new THREE.MeshStandardMaterial({ color: 0x7f8d5b, roughness: 0.9, flatShading: true }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x405c45, roughness: 0.95, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x75604a, roughness: 1, flatShading: true }),
    earth: new THREE.MeshStandardMaterial({ color: 0x7f8560, roughness: 1 }),
    ground: new THREE.MeshStandardMaterial({ color: 0x9a9b73, roughness: 1 }),
    mountain: new THREE.MeshStandardMaterial({ color: 0x87978e, roughness: 1, flatShading: false })
  };

  // Небо, сонце та легенька димка.
  scene.fog = new THREE.Fog(0xe6d5ba, 45, 120);
  const sky = addMesh(scene, new THREE.SphereGeometry(110, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x69a9d2) },
      horizonColor: { value: new THREE.Color(0xf3c98f) },
      lowerColor: { value: new THREE.Color(0xe8d7bd) }
    },
    vertexShader: `varying vec3 vPosition; void main(){ vPosition = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 lowerColor; varying vec3 vPosition;
      void main(){
        vec3 dir = normalize(vPosition);
        float h = dir.y;
        vec3 color = mix(horizonColor, topColor, smoothstep(-0.04, 0.06, h));
        color = mix(lowerColor, color, smoothstep(-0.25, -0.04, h));
        float sunGlow = pow(max(dot(dir, normalize(vec3(-0.42, 0.28, -0.86))), 0.0), 42.0);
        color += vec3(1.0, 0.48, 0.18) * sunGlow * 0.32;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }), null, false);
  sky.renderOrder = -10;

  const sunMaterial = new THREE.SpriteMaterial({ map: textures.sun, color: 0xffd69a, transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const sun = new THREE.Sprite(sunMaterial);
  sun.position.set(-38, 24, -72);
  sun.scale.set(19, 19, 1);
  scene.add(sun);

  for (let i = 0; i < 7; i++) {
    const material = new THREE.SpriteMaterial({ map: textures.cloud, transparent: true, opacity: 0.24 + random() * 0.18, depthWrite: false, fog: false, color: 0xfff7e8 });
    const cloud = new THREE.Sprite(material);
    cloud.position.set(-48 + random() * 96, 15 + random() * 15, -35 - random() * 45);
    cloud.scale.set(15 + random() * 15, 5 + random() * 4, 1);
    cloud.userData.speed = 0.08 + random() * 0.08;
    scene.add(cloud); clouds.push(cloud);
  }

  scene.add(new THREE.HemisphereLight(0xd7e9ff, 0x8b6b47, 1.45));
  scene.add(new THREE.AmbientLight(0xffedd4, 0.22));
  const sunlight = new THREE.DirectionalLight(0xffd09a, 2.35);
  sunlight.position.set(-14, 22, 12);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(window.innerWidth < 760 ? 1024 : 2048, window.innerWidth < 760 ? 1024 : 2048);
  sunlight.shadow.camera.left = -20; sunlight.shadow.camera.right = 20;
  sunlight.shadow.camera.top = 20; sunlight.shadow.camera.bottom = -20;
  sunlight.shadow.camera.near = 1; sunlight.shadow.camera.far = 65;
  sunlight.shadow.bias = -0.00035; sunlight.shadow.normalBias = 0.035;
  scene.add(sunlight);
  const fill = new THREE.DirectionalLight(0xbcd9f2, 0.55);
  fill.position.set(12, 9, -12); scene.add(fill);

  // Пагорб, далекі силуети та мармурова основа галереї.
  const ground = addMesh(scene, new THREE.CircleGeometry(90, 64), materials.ground, [0, -3.56, 0]);
  ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
  const hill = cylinder(scene, [24, 31], 3, [0, -2.05, 0], materials.earth, 64);
  hill.castShadow = false;
  function mountainRing(radius, baseHeight, variation, phase, color) {
    const segments = 128, positions = [], indices = [];
    const material = materials.mountain.clone(); material.color.setHex(color); material.side = THREE.DoubleSide;
    for (let i = 0; i <= segments; i++) {
      const angle = i / segments * TAU;
      const wave = 0.55 + 0.25 * Math.sin(angle * 3 + phase) + 0.15 * Math.sin(angle * 7 + phase * 2) + 0.05 * Math.sin(angle * 17 + phase);
      const height = baseHeight + variation * wave;
      [[-9, 0], [-3, 0.45], [0, 1]].forEach(([offset, level]) => {
        const r = radius + offset;
        positions.push(Math.cos(angle) * r, -3.45 + height * level, Math.sin(angle) * r);
      });
    }
    for (let i = 0; i < segments; i++) {
      for (let ring = 0; ring < 2; ring++) {
        const a = i * 3 + ring, b = (i + 1) * 3 + ring;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const mesh = addMesh(scene, geometry, material, null, false); mesh.receiveShadow = false;
  }
  mountainRing(58, 2.4, 5.2, 0.7, 0x87978e);
  mountainRing(76, 4.2, 6.5, 2.1, 0x9aa69b);
  box(scene, [24.5, 0.6, 19.5], [0, -0.25, 0], materials.darkMarble);
  box(scene, [24, 0.3, 19], [0, 0.17, 0], materials.marble);
  const floor = addMesh(scene, new THREE.PlaneGeometry(24, 19), materials.floor, [0, 0.325, 0]);
  floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  const mosaic = addMesh(scene, new THREE.CircleGeometry(4.15, 96), materials.mosaic, [0, 0.337, 0]);
  mosaic.rotation.x = -Math.PI / 2; mosaic.castShadow = false;
  const mosaicRing = addMesh(scene, new THREE.TorusGeometry(4.17, 0.045, 8, 96), materials.gold, [0, 0.355, 0]);
  mosaicRing.rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const top = 0.32 - i * 0.16;
    const height = top + 0.55;
    box(scene, [12 + i * 0.6, height, 0.78], [0, (top - 0.55) / 2, 9.85 + i * 0.72], materials.marblePlain);
  }

  function createColumn(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0.32, z); scene.add(group);
    box(group, [0.94, 0.16, 0.94], [0, 0.08, 0], materials.marblePlain);
    cylinder(group, [0.47, 0.52], 0.18, [0, 0.25, 0], materials.marblePlain);
    addMesh(group, shaftGeometry, materials.marble, [0, 0.34, 0]);
    cylinder(group, [0.48, 0.34], 0.26, [0, 4.62, 0], materials.marblePlain);
    box(group, [0.94, 0.18, 0.94], [0, 4.84, 0], materials.marblePlain);
    return group;
  }

  [-10.5, -5.25, 0, 5.25, 10.5].forEach(x => createColumn(x, -8.2));
  [-3.8, 0.7, 5.2].forEach(z => { createColumn(-10.5, z); createColumn(10.5, z); });
  // Антаблемент без даху — галерея лишається просто неба.
  box(scene, [22.2, 0.3, 0.85], [0, 5.4, -8.2], materials.marblePlain);
  box(scene, [22.2, 0.55, 0.72], [0, 5.825, -8.2], materials.darkMarble);
  box(scene, [22.8, 0.2, 1.05], [0, 6.2, -8.2], materials.marblePlain);
  [-10.5, 10.5].forEach(x => {
    box(scene, [0.85, 0.3, 14.6], [x, 5.4, -1.5], materials.marblePlain);
    box(scene, [0.72, 0.55, 14.6], [x, 5.825, -1.5], materials.darkMarble);
    box(scene, [1.05, 0.2, 15.2], [x, 6.2, -1.5], materials.marblePlain);
  });
  for (let i = 0; i < 20; i++) {
    const x = -10.45 + i * 1.1;
    box(scene, [0.26, 0.46, 0.08], [x, 5.82, -7.8], materials.marblePlain);
    if (i % 2 === 0) {
      const rosette = cylinder(scene, [0.11, 0.11], 0.055, [x + 0.53, 5.82, -7.77], materials.gold, 12);
      rosette.rotation.x = Math.PI / 2;
    }
  }

  function createOlive(x, z, scale = 1) {
    const group = new THREE.Group(); group.position.set(x, -0.55, z); group.scale.setScalar(scale); scene.add(group);
    tubeBetween(group, [0, 0, 0], [0.08, 2.25, 0], 0.18, materials.trunk, 9);
    const branchEnds = [[-0.85, 2.85, 0.15], [0.8, 3.0, 0.25], [0.1, 3.25, -0.65], [-0.35, 3.15, 0.75]];
    branchEnds.forEach(end => tubeBetween(group, [0.05, 1.55, 0], end, 0.085, materials.trunk, 8));
    const crowns = [[-0.8, 3.0, 0.1], [0.75, 3.15, 0.2], [0.05, 3.55, -0.55], [-0.3, 3.4, 0.7], [0.1, 3.1, 0.1], [-1.1, 2.75, -0.35], [1.05, 2.8, -0.25]];
    crowns.forEach((p, i) => {
      const crown = addMesh(group, new THREE.IcosahedronGeometry(0.85 + random() * 0.25, 1), i % 3 === 0 ? materials.leafLight : materials.leaf, p);
      crown.scale.set(1.25, 0.72, 1); crown.rotation.set(random(), random(), random());
    });
  }

  function createCypress(x, z, scale = 1) {
    const group = new THREE.Group(); group.position.set(x, -0.55, z); group.scale.setScalar(scale); scene.add(group);
    cylinder(group, [0.13, 0.2], 2.2, [0, 1.1, 0], materials.trunk, 9);
    const lower = addMesh(group, new THREE.ConeGeometry(1.05, 3.8, 12), materials.leafDark, [0, 2.6, 0]);
    const middle = addMesh(group, new THREE.ConeGeometry(0.8, 3.4, 12), materials.leaf, [0, 4.15, 0]);
    const top = addMesh(group, new THREE.ConeGeometry(0.5, 2.8, 12), materials.leafDark, [0, 5.55, 0]);
    lower.rotation.y = middle.rotation.y = top.rotation.y = random() * TAU;
  }

  createOlive(-17.5, 1.5, 1.05); createOlive(17.8, 0.5, 1.1);
  createOlive(-13.8, 11.5, 0.9); createOlive(14.2, 11.8, 0.95);
  createOlive(-12.5, -13.5, 0.9); createOlive(13, -13.8, 0.95);
  createCypress(-15.2, -7.5, 0.95); createCypress(15.4, -7.8, 1.05);
  createCypress(-16.5, 7.5, 0.85); createCypress(16.5, 8, 0.9);
  createCypress(-9.5, -15.5, 0.8); createCypress(9.5, -15.5, 0.85);

  function registerFlame(mesh, phase, light = null, baseIntensity = 0) {
    flames.push({ mesh, phase, light, baseIntensity, baseY: mesh.scale.y, baseX: mesh.scale.x });
  }

  function flameCluster(parent, position, scale = 1, withLight = false, lightIntensity = 14) {
    const group = new THREE.Group(); group.position.set(...position); group.scale.setScalar(scale); parent.add(group);
    const colors = [0xff7b32, 0xffb52e, 0xffe3a0, 0xff8a35, 0xffc85a];
    for (let i = 0; i < 5; i++) {
      const material = new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: i === 2 ? 0.72 : 0.50, depthWrite: false, blending: THREE.NormalBlending, toneMapped: false });
      const flame = addMesh(group, new THREE.ConeGeometry(0.13 + (i % 2) * 0.035, 0.55 + (i % 3) * 0.13, 10), material,
        [(i - 2) * 0.095, 0.25 + (i % 2) * 0.07, (i % 2 ? 1 : -1) * 0.055], false);
      flame.rotation.z = (i - 2) * -0.09;
      registerFlame(flame, i * 1.7 + random() * 2);
    }
    let light = null;
    if (withLight) {
      light = new THREE.PointLight(0xffa64d, lightIntensity, 6.5, 2);
      light.position.set(0, 0.65, 0); group.add(light);
      registerFlame(group.children[0], random() * 5, light, lightIntensity);
    }
    return group;
  }

  function createBrazier(x, z, withLight = false, y = 0.32, scale = 1) {
    const group = new THREE.Group(); group.position.set(x, y, z); group.scale.setScalar(scale); scene.add(group);
    cylinder(group, [0.34, 0.43], 0.12, [0, 0.06, 0], materials.darkBronze);
    cylinder(group, [0.065, 0.09], 1.05, [0, 0.63, 0], materials.bronze, 16);
    const profile = [new THREE.Vector2(0.12, 0), new THREE.Vector2(0.28, 0.05), new THREE.Vector2(0.48, 0.24), new THREE.Vector2(0.58, 0.43), new THREE.Vector2(0.54, 0.48), new THREE.Vector2(0.45, 0.30), new THREE.Vector2(0.16, 0.12)];
    const bowlMaterial = materials.bronze.clone(); bowlMaterial.side = THREE.DoubleSide;
    addMesh(group, new THREE.LatheGeometry(profile, 40), bowlMaterial, [0, 1.12, 0]);
    const rim = addMesh(group, new THREE.TorusGeometry(0.56, 0.035, 8, 40), materials.gold, [0, 1.55, 0]); rim.rotation.x = Math.PI / 2;
    flameCluster(group, [0, 1.52, 0], 0.85, withLight, 13);
    return group;
  }

  createBrazier(-8.8, 7.2, true); createBrazier(8.8, 7.2, true);
  createBrazier(-8.8, -6.8, false); createBrazier(8.8, -6.8, false);
  createBrazier(-13.2, 9.5, false, -0.55, 1.15); createBrazier(13.2, 9.5, false, -0.55, 1.15);

  function createPedestal(root, data) {
    const [width, depth, height] = data.pedestal;
    box(root, [width + 0.24, 0.18, depth + 0.24], [0, 0.09, 0], materials.darkMarble);
    box(root, [width, height, depth], [0, 0.18 + height / 2, 0], materials.marble);
    box(root, [width + 0.18, 0.16, depth + 0.18], [0, height + 0.26, 0], materials.marblePlain);
    box(root, [width + 0.2, 0.035, depth + 0.2], [0, height + 0.17, 0], materials.gold);
    const topY = height + 0.34;
    const labelWidth = Math.min(width * 0.88, 2.25);
    const labelHeight = labelWidth * 0.43;
    const labelY = Math.min(0.78, height * 0.55);
    box(root, [labelWidth + 0.09, labelHeight + 0.09, 0.055], [0, labelY, depth / 2 + 0.035], materials.darkBronze);
    const label = addMesh(root, new THREE.PlaneGeometry(labelWidth, labelHeight), new THREE.MeshBasicMaterial({ map: textures.makeLabel(data), toneMapped: false }), [0, labelY, depth / 2 + 0.066], false);
    label.castShadow = false; label.receiveShadow = false;
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xe7bd62, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const radius = Math.max(width, depth) * 0.58;
    const ring = addMesh(root, new THREE.RingGeometry(radius, radius + 0.055, 64), ringMaterial, [0, 0.022, 0], false);
    ring.rotation.x = -Math.PI / 2; ring.castShadow = false; ring.receiveShadow = false;
    const glowMaterial = new THREE.SpriteMaterial({ map: textures.glow, color: 0xffd68a, transparent: true, opacity: 0.025, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const glow = new THREE.Sprite(glowMaterial); glow.position.set(0, topY + 1.05, 0); glow.scale.set(3.4, 3.4, 1); root.add(glow);
    const stripMaterial = new THREE.MeshBasicMaterial({ color: 0xffd78a, transparent: true, opacity: 0.48, toneMapped: false });
    box(root, [Math.min(width * 0.65, 1.6), 0.025, 0.035], [0, height + 0.12, depth / 2 + 0.11], stripMaterial, false);
    return { topY, ring, glow, label };
  }

  function buildAmphora(artifact) {
    const profile = [
      [0.28, 0], [0.34, 0.06], [0.34, 0.14], [0.25, 0.20], [0.38, 0.35], [0.62, 0.65],
      [0.72, 1.0], [0.68, 1.30], [0.52, 1.55], [0.32, 1.72], [0.27, 1.95], [0.30, 2.05],
      [0.40, 2.08], [0.40, 2.18], [0.28, 2.20]
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const vaseMaterial = materials.terracotta.clone(); vaseMaterial.side = THREE.DoubleSide;
    addMesh(artifact, new THREE.LatheGeometry(profile, 72), vaseMaterial);
    [-1, 1].forEach(sign => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.28, 1.95, 0), new THREE.Vector3(sign * 0.65, 1.85, 0),
        new THREE.Vector3(sign * 0.84, 1.48, 0), new THREE.Vector3(sign * 0.72, 1.18, 0),
        new THREE.Vector3(sign * 0.55, 1.12, 0)
      ]);
      addMesh(artifact, new THREE.TubeGeometry(curve, 36, 0.072, 9, false), materials.clay);
    });
    [[0.31, 0.08], [0.34, 2.15], [0.29, 1.76]].forEach(([radius, y]) => {
      const ring = addMesh(artifact, new THREE.TorusGeometry(radius, 0.035, 8, 48), materials.darkClay, [0, y, 0]); ring.rotation.x = Math.PI / 2;
    });
    cylinder(artifact, [0.265, 0.265], 0.025, [0, 2.08, 0], materials.darkClay, 40);
    artifact.rotation.y = -0.35;
    return 0.17;
  }

  function buildStatue(artifact) {
    cylinder(artifact, [0.67, 0.74], 0.12, [0, 0.06, 0], materials.darkMarble, 40);
    const robeProfile = [[0.50, 0.10], [0.64, 0.22], [0.57, 0.72], [0.46, 1.22], [0.60, 1.46], [0.40, 1.64]].map(([x, y]) => new THREE.Vector2(x, y));
    addMesh(artifact, new THREE.LatheGeometry(robeProfile, 40), materials.marblePlain);
    const shoulders = addMesh(artifact, new THREE.SphereGeometry(0.55, 24, 16), materials.marblePlain, [0, 1.48, 0]); shoulders.scale.set(1.25, 0.48, 0.72);
    cylinder(artifact, [0.17, 0.19], 0.28, [0, 1.72, 0], materials.marblePlain, 24);
    const head = addMesh(artifact, new THREE.SphereGeometry(0.36, 32, 20), materials.marblePlain, [0, 2.08, 0]); head.scale.set(0.86, 1.08, 0.90);
    const nose = addMesh(artifact, new THREE.ConeGeometry(0.065, 0.18, 8), materials.marblePlain, [0, 2.08, 0.34]); nose.rotation.x = Math.PI / 2;
    box(artifact, [0.38, 0.045, 0.055], [0, 2.22, 0.29], materials.darkMarble);
    [-1, 1].forEach(sign => {
      const eye = addMesh(artifact, new THREE.SphereGeometry(0.025, 8, 6), materials.darkMarble, [sign * 0.11, 2.17, 0.315], false);
      eye.scale.z = 0.45;
    });
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * TAU;
      const curl = addMesh(artifact, new THREE.SphereGeometry(0.09 + random() * 0.025, 10, 8), i % 3 ? materials.marblePlain : materials.darkMarble,
        [Math.cos(angle) * 0.28, 2.34 + Math.sin(angle * 2) * 0.045, Math.sin(angle) * 0.25]);
      curl.scale.y = 0.85;
    }
    const beard = addMesh(artifact, new THREE.SphereGeometry(0.25, 20, 14), materials.darkMarble, [0, 1.82, 0.20]); beard.scale.set(0.9, 1.15, 0.65);
    const beardTip = addMesh(artifact, new THREE.ConeGeometry(0.18, 0.38, 16), materials.darkMarble, [0, 1.58, 0.18]); beardTip.rotation.z = Math.PI;
    tubeBetween(artifact, [-0.52, 1.48, 0], [-0.70, 1.02, 0.16], 0.11, materials.marblePlain);
    tubeBetween(artifact, [-0.70, 1.02, 0.16], [-0.16, 1.08, 0.52], 0.095, materials.marblePlain);
    tubeBetween(artifact, [0.52, 1.48, 0], [0.70, 1.03, 0.12], 0.11, materials.marblePlain);
    tubeBetween(artifact, [0.70, 1.03, 0.12], [0.24, 1.28, 0.52], 0.095, materials.marblePlain);
    addMesh(artifact, new THREE.SphereGeometry(0.12, 12, 8), materials.marblePlain, [-0.13, 1.08, 0.53]);
    addMesh(artifact, new THREE.SphereGeometry(0.12, 12, 8), materials.marblePlain, [0.22, 1.28, 0.53]);
    const sashCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.42, 1.47, 0.34), new THREE.Vector3(-0.1, 1.20, 0.49), new THREE.Vector3(0.35, 0.72, 0.43)]);
    addMesh(artifact, new THREE.TubeGeometry(sashCurve, 24, 0.065, 8, false), materials.darkMarble);
    const scrollMaterial = new THREE.MeshStandardMaterial({ color: 0xd9be83, roughness: 0.9 });
    const scroll = cylinder(artifact, [0.085, 0.085], 0.58, [0.03, 1.30, 0.61], scrollMaterial, 20); scroll.rotation.z = Math.PI / 2;
    [-1, 1].forEach(sign => {
      const roll = addMesh(artifact, new THREE.TorusGeometry(0.09, 0.025, 8, 20), scrollMaterial, [0.03 + sign * 0.29, 1.30, 0.61]); roll.rotation.y = Math.PI / 2;
    });
    artifact.rotation.y = 0.18;
    return 0.075;
  }

  function buildMilitary(artifact) {
    box(artifact, [2.85, 0.10, 0.72], [0.05, 0.05, 0], materials.darkBronze);
    // Аспіс.
    const shieldGroup = new THREE.Group(); shieldGroup.position.set(0.65, 1.25, 0); artifact.add(shieldGroup);
    const shieldBody = cylinder(shieldGroup, [1.05, 1.05], 0.12, [0, 0, 0], materials.darkBronze, 64); shieldBody.rotation.x = Math.PI / 2;
    addMesh(shieldGroup, new THREE.CircleGeometry(1.01, 64), new THREE.MeshStandardMaterial({ map: textures.shield, roughness: 0.38, metalness: 0.52 }), [0, 0, 0.068]);
    addMesh(shieldGroup, new THREE.TorusGeometry(1.04, 0.055, 10, 64), materials.bronze, [0, 0, 0.085]);
    const boss = addMesh(shieldGroup, new THREE.SphereGeometry(0.18, 20, 12), materials.bronze, [0, 0, 0.13]); boss.scale.z = 0.48;
    tubeBetween(artifact, [0.30, 0.10, -0.06], [0.38, 0.83, -0.06], 0.045, materials.darkBronze);
    tubeBetween(artifact, [1.0, 0.10, -0.06], [0.92, 0.83, -0.06], 0.045, materials.darkBronze);
    // Шолом.
    const helmet = new THREE.Group(); helmet.position.set(-0.88, 0, 0.03); artifact.add(helmet);
    cylinder(helmet, [0.52, 0.62], 0.10, [0, 0.10, 0], materials.darkBronze, 32);
    cylinder(helmet, [0.07, 0.09], 0.72, [0, 0.48, 0], materials.darkBronze, 16);
    const domeMaterial = materials.bronze.clone(); domeMaterial.side = THREE.DoubleSide;
    const dome = addMesh(helmet, new THREE.SphereGeometry(0.48, 32, 18, 0, TAU, 0, Math.PI * 0.58), domeMaterial, [0, 1.23, 0]); dome.scale.y = 1.12;
    const band = addMesh(helmet, new THREE.TorusGeometry(0.46, 0.04, 8, 40), materials.darkBronze, [0, 1.19, 0]); band.rotation.x = Math.PI / 2;
    [-1, 1].forEach(sign => {
      const cheek = box(helmet, [0.16, 0.52, 0.12], [sign * 0.31, 0.99, 0.26], materials.bronze);
      cheek.rotation.z = sign * -0.17;
    });
    box(helmet, [0.085, 0.36, 0.08], [0, 1.10, 0.45], materials.darkBronze);
    const neck = box(helmet, [0.64, 0.12, 0.34], [0, 0.91, -0.18], materials.bronze); neck.rotation.x = -0.18;
    const crestCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.62, -0.48), new THREE.Vector3(0, 1.93, 0), new THREE.Vector3(0, 1.62, 0.48)]);
    addMesh(helmet, new THREE.TubeGeometry(crestCurve, 24, 0.045, 8, false), materials.darkBronze);
    for (let i = 0; i < 13; i++) {
      const z = -0.48 + i * 0.08;
      const arch = 1 - Math.pow(z / 0.52, 2);
      const bristle = box(helmet, [0.17, 0.30 + arch * 0.24, 0.075], [0, 1.76 + arch * 0.18, z], i % 3 === 0 ? materials.darkClay : materials.clay);
      bristle.rotation.x = z * 0.35;
    }
    artifact.rotation.y = -0.22;
    return 0.09;
  }

  function buildOlympic(artifact) {
    const wreath = new THREE.Group(); wreath.position.set(-0.58, 1.43, 0); artifact.add(wreath);
    addMesh(wreath, new THREE.TorusGeometry(0.61, 0.045, 8, 64), materials.gold);
    const leafGeometry = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 24; i++) {
      const angle = i / 24 * TAU;
      [-1, 1].forEach(side => {
        const leaf = addMesh(wreath, leafGeometry, i % 4 === 0 ? materials.gold : (i % 2 ? materials.leaf : materials.leafLight),
          [Math.cos(angle) * 0.61 + Math.cos(angle + Math.PI / 2) * side * 0.07, Math.sin(angle) * 0.61 + Math.sin(angle + Math.PI / 2) * side * 0.07, side * 0.025]);
        leaf.scale.set(0.065, 0.17, 0.035); leaf.rotation.z = angle + side * 0.55;
      });
      if (i % 4 === 0) addMesh(wreath, new THREE.SphereGeometry(0.045, 8, 6), materials.gold, [Math.cos(angle) * 0.61, Math.sin(angle) * 0.61, 0.07]);
    }
    cylinder(artifact, [0.38, 0.48], 0.10, [-0.58, 0.05, 0], materials.darkBronze, 32);
    cylinder(artifact, [0.035, 0.045], 0.78, [-0.58, 0.47, 0], materials.bronze, 12);
    const bowl = new THREE.Group(); bowl.position.set(0.65, 0.08, 0); artifact.add(bowl);
    cylinder(bowl, [0.30, 0.38], 0.12, [0, 0.06, 0], materials.darkBronze, 32);
    const profile = [[0.16, 0.10], [0.30, 0.14], [0.48, 0.30], [0.58, 0.50], [0.54, 0.55], [0.45, 0.37], [0.18, 0.20]].map(([x, y]) => new THREE.Vector2(x, y));
    const bowlMaterial = materials.bronze.clone(); bowlMaterial.side = THREE.DoubleSide;
    addMesh(bowl, new THREE.LatheGeometry(profile, 48), bowlMaterial);
    const rim = addMesh(bowl, new THREE.TorusGeometry(0.56, 0.035, 8, 48), materials.gold, [0, 0.61, 0]); rim.rotation.x = Math.PI / 2;
    flameCluster(bowl, [0, 0.58, 0], 1.15, true, 17);
    artifact.userData.wreath = wreath;
    artifact.rotation.y = 0.12;
    return 0.055;
  }

  function miniColumn(parent, x, z) {
    const group = new THREE.Group(); group.position.set(x, 0, z); parent.add(group);
    box(group, [0.27, 0.07, 0.27], [0, 0.375, 0], materials.marblePlain);
    const shaft = addMesh(group, shaftGeometry, materials.marblePlain, [0, 0.41, 0]); shaft.scale.set(0.30, 0.30, 0.30);
    box(group, [0.29, 0.09, 0.29], [0, 1.70, 0], materials.marblePlain);
  }

  function buildParthenon(artifact) {
    const model = new THREE.Group(); artifact.add(model); artifact.userData.model = model;
    box(model, [3.55, 0.12, 2.35], [0, 0.06, 0], materials.darkMarble);
    box(model, [3.30, 0.12, 2.10], [0, 0.17, 0], materials.marblePlain);
    box(model, [3.05, 0.12, 1.90], [0, 0.28, 0], materials.marblePlain);
    box(model, [2.15, 1.18, 1.20], [0, 0.93, -0.10], materials.darkMarble);
    const xs = [-1.15, -0.821, -0.493, -0.164, 0.164, 0.493, 0.821, 1.15];
    xs.forEach(x => { miniColumn(model, x, 0.76); miniColumn(model, x, -0.76); });
    [-0.38, 0, 0.38].forEach(z => { miniColumn(model, -1.15, z); miniColumn(model, 1.15, z); });
    box(model, [3.0, 0.18, 1.95], [0, 1.84, 0], materials.marblePlain);
    box(model, [3.08, 0.22, 1.92], [0, 2.04, 0], materials.darkMarble);
    for (let i = 0; i < 12; i++) box(model, [0.12, 0.18, 0.05], [-1.38 + i * 0.25, 2.04, 0.985], materials.marblePlain);
    const pedimentShape = new THREE.Shape(); pedimentShape.moveTo(-1.55, 0); pedimentShape.lineTo(1.55, 0); pedimentShape.lineTo(0, 0.68); pedimentShape.closePath();
    const pedimentGeometry = new THREE.ExtrudeGeometry(pedimentShape, { depth: 0.12, bevelEnabled: false });
    addMesh(model, pedimentGeometry, materials.marblePlain, [0, 2.15, 0.88]);
    const backPediment = addMesh(model, pedimentGeometry, materials.marblePlain, [0, 2.15, -1.0]); backPediment.rotation.y = Math.PI;
    const roofAngle = Math.atan2(0.68, 1.55);
    const leftRoof = box(model, [1.72, 0.10, 2.08], [-0.77, 2.50, 0], materials.marble); leftRoof.rotation.z = roofAngle;
    const rightRoof = box(model, [1.72, 0.10, 2.08], [0.77, 2.50, 0], materials.marble); rightRoof.rotation.z = -roofAngle;
    const tympanum = addMesh(model, new THREE.CircleGeometry(0.18, 24), materials.gold, [0, 2.43, 1.015]); tympanum.scale.y = 0.72;
    model.rotation.y = -0.24;
    return 0.045;
  }

  function buildStele(artifact) {
    box(artifact, [1.65, 0.14, 0.55], [0, 0.07, 0], materials.darkMarble);
    const shape = new THREE.Shape();
    shape.moveTo(-0.72, 0.12); shape.lineTo(0.72, 0.12); shape.lineTo(0.72, 1.85);
    shape.quadraticCurveTo(0.72, 2.25, 0, 2.35); shape.quadraticCurveTo(-0.72, 2.25, -0.72, 1.85); shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 2 });
    addMesh(artifact, geometry, materials.marblePlain, [0, 0, -0.09]);
    const inscription = addMesh(artifact, new THREE.PlaneGeometry(1.22, 1.85), new THREE.MeshStandardMaterial({ map: textures.stele, roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2 }), [0, 1.15, 0.137]);
    inscription.castShadow = false;
    const rosette = cylinder(artifact, [0.065, 0.065], 0.025, [0, 2.13, 0.14], materials.gold, 16); rosette.rotation.x = Math.PI / 2;
    return 0;
  }

  const builders = { amphora: buildAmphora, statue: buildStatue, military: buildMilitary, olympic: buildOlympic, parthenon: buildParthenon, stele: buildStele };
  EXHIBITS.forEach(data => {
    const root = new THREE.Group(); root.position.fromArray(data.position); root.name = `Експонат ${data.number}: ${data.title}`; scene.add(root);
    const pedestal = createPedestal(root, data);
    const artifact = new THREE.Group(); artifact.position.y = pedestal.topY; root.add(artifact);
    const speed = builders[data.id](artifact);
    root.userData = { data, artifact, ...pedestal, hovered: false, selected: false, baseLight: 2.2 };
    root.traverse(object => {
      if (object.isMesh) {
        object.userData.exhibitId = data.id;
        pickMeshes.push(object);
      }
    });
    exhibits.set(data.id, root);
    spinners.push({ root, artifact, speed, phase: random() * TAU });
  });

  // Пилок у теплому повітрі.
  const dustPositions = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    dustPositions[i * 3] = (random() - 0.5) * 25;
    dustPositions[i * 3 + 1] = 0.8 + random() * 7;
    dustPositions[i * 3 + 2] = (random() - 0.5) * 20;
  }
  const dustGeometry = new THREE.BufferGeometry(); dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.035, transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  const tourCurve = new THREE.CatmullRomCurve3(TOUR_POSITIONS.map(p => new THREE.Vector3(...p)), true, 'catmullrom', 0.35);
  const tourTargetCurve = new THREE.CatmullRomCurve3(TOUR_TARGETS.map(p => new THREE.Vector3(...p)), true, 'catmullrom', 0.35);

  function update(time, delta, reducedMotion) {
    if (!reducedMotion) {
      spinners.forEach(({ artifact, speed, phase, root }) => {
        if (root.userData.data.id === 'stele') artifact.rotation.y = Math.sin(time * 0.42 + phase) * 0.075;
        else artifact.rotation.y += delta * speed;
      });
      const wreath = exhibits.get('olympic').userData.artifact.userData.wreath;
      if (wreath) wreath.rotation.z += delta * 0.11;
      clouds.forEach(cloud => {
        cloud.position.x += delta * cloud.userData.speed;
        if (cloud.position.x > 58) cloud.position.x = -58;
      });
      dust.rotation.y += delta * 0.006;
      dust.position.y = Math.sin(time * 0.18) * 0.12;
    }
    flames.forEach(({ mesh, phase, light, baseIntensity, baseY, baseX }) => {
      if (!reducedMotion) {
        mesh.scale.y = baseY * (0.90 + Math.sin(time * 8.2 + phase) * 0.13 + Math.sin(time * 13.7 + phase) * 0.07);
        mesh.scale.x = baseX * (0.94 + Math.sin(time * 6.4 + phase) * 0.08);
        mesh.rotation.y += delta * 0.35;
      }
      if (light) light.intensity = baseIntensity * (0.90 + Math.sin(time * 9 + phase) * 0.10);
    });
  }

  return { exhibits, pickMeshes, tourCurve, tourTargetCurve, update, materials, sunlight, exhibitLight };
}
