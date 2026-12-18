import * as THREE from 'three';

function randomGenerator(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvas2d(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

function rgb(hex) {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function asTexture(canvas, renderer, repeat = null) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  return texture;
}

function marbleCanvas(base = '#e8e0d2', seed = 11, size = 512) {
  const random = randomGenerator(seed);
  const [canvas, ctx] = canvas2d(size, size);
  const [r, g, b] = rgb(base);
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (random() - 0.5) * 15;
    image.data[i] = r + grain;
    image.data[i + 1] = g + grain;
    image.data[i + 2] = b + grain * 0.85;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  for (let i = 0; i < 24; i++) {
    const y = random() * size;
    const x = random() * size * 0.35 - size * 0.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      size * (0.15 + random() * 0.2), y + (random() - 0.5) * 150,
      size * (0.55 + random() * 0.2), y + (random() - 0.5) * 180,
      size * (1.1 + random() * 0.15), y + (random() - 0.5) * 110
    );
    ctx.strokeStyle = i % 5 === 0 ? `rgba(176,143,93,${0.035 + random() * 0.05})` : `rgba(94,111,116,${0.025 + random() * 0.055})`;
    ctx.lineWidth = 0.45 + random() * 1.6;
    ctx.stroke();
  }
  const haze = ctx.createLinearGradient(0, 0, size, size);
  haze.addColorStop(0, 'rgba(255,255,255,.13)');
  haze.addColorStop(0.5, 'rgba(255,255,255,0)');
  haze.addColorStop(1, 'rgba(112,91,66,.05)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function meander(ctx, x, y, count, unit, height, color, lineWidth = 3) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  for (let i = 0; i < count; i++) {
    const left = x + i * unit;
    ctx.beginPath();
    ctx.moveTo(left, y + height);
    ctx.lineTo(left, y);
    ctx.lineTo(left + unit * 0.82, y);
    ctx.lineTo(left + unit * 0.82, y + height * 0.78);
    ctx.lineTo(left + unit * 0.27, y + height * 0.78);
    ctx.lineTo(left + unit * 0.27, y + height * 0.28);
    ctx.lineTo(left + unit * 0.60, y + height * 0.28);
    ctx.stroke();
    if (i < count - 1) {
      ctx.beginPath();
      ctx.moveTo(left + unit * 0.82, y + height);
      ctx.lineTo(left + unit, y + height);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function floorCanvas(marble) {
  const random = randomGenerator(91);
  const [canvas, ctx] = canvas2d(1024, 1024);
  ctx.drawImage(marble, 0, 0, 1024, 1024);
  const tile = 128;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 ? 'rgba(255,251,239,.10)' : 'rgba(142,112,77,.035)';
      ctx.fillRect(x * tile + 2, y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(110,91,68,.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2);
      ctx.strokeStyle = 'rgba(255,255,255,.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * tile + 4, y * tile + 4, tile - 8, tile - 8);
    }
  }
  ctx.fillStyle = 'rgba(70,63,54,.55)';
  ctx.fillRect(0, 18, 1024, 48);
  ctx.fillRect(0, 958, 1024, 48);
  ctx.fillRect(18, 0, 48, 1024);
  ctx.fillRect(958, 0, 48, 1024);
  meander(ctx, 22, 25, 32, 31, 32, '#d7b36a', 3);
  meander(ctx, 22, 965, 32, 31, 32, '#d7b36a', 3);
  ctx.save();
  ctx.translate(35, 990);
  ctx.rotate(-Math.PI / 2);
  meander(ctx, 0, 0, 31, 31, 25, '#d7b36a', 3);
  ctx.restore();
  ctx.save();
  ctx.translate(989, 35);
  ctx.rotate(Math.PI / 2);
  meander(ctx, 0, 0, 31, 31, 25, '#d7b36a', 3);
  ctx.restore();
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(85,67,47,${random() * 0.035})`;
    ctx.fillRect(random() * 1024, random() * 1024, 1 + random() * 3, 1 + random() * 3);
  }
  return canvas;
}

function mosaicCanvas() {
  const random = randomGenerator(41);
  const [canvas, ctx] = canvas2d(1024, 1024);
  const c = 512;
  ctx.fillStyle = '#d9cbb2';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, 500, 0, Math.PI * 2);
  ctx.clip();
  const wash = ctx.createRadialGradient(c, c, 20, c, c, 500);
  wash.addColorStop(0, '#eadfc8');
  wash.addColorStop(1, '#c9b797');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let x = 0; x <= 1024; x += 16) {
    ctx.strokeStyle = 'rgba(83,69,53,.09)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke();
  }
  for (let y = 0; y <= 1024; y += 16) {
    ctx.strokeStyle = 'rgba(255,255,255,.13)';
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
  }
  const rings = [
    [492, 20, '#5c6d6c'], [466, 9, '#d7b36a'], [445, 30, '#a9563d'],
    [408, 8, '#f0dfbd'], [385, 22, '#526c70'], [352, 7, '#c79b4c'],
    [325, 18, '#a9563d'], [292, 6, '#5c6d6c'], [245, 9, '#c79b4c']
  ];
  rings.forEach(([radius, width, color]) => {
    ctx.beginPath(); ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  });
  for (let i = 0; i < 48; i++) {
    const angle = i / 48 * Math.PI * 2;
    ctx.save();
    ctx.translate(c + Math.cos(angle) * 426, c + Math.sin(angle) * 426);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = i % 3 === 0 ? '#e3c77e' : (i % 2 ? '#263f46' : '#e8d7b7');
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeStyle = 'rgba(70,53,37,.25)';
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.restore();
  }
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    ctx.translate(0, -365);
    meander(ctx, -13, -12, 1, 28, 25, '#e7c77d', 3);
    ctx.restore();
  }
  for (let i = 0; i < 16; i++) {
    const angle = i / 16 * Math.PI * 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, -135, 35, 92, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? '#a9563d' : '#526c70';
    ctx.fill();
    ctx.strokeStyle = '#d8b76c';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(c, c, 74, 0, Math.PI * 2);
  ctx.fillStyle = '#c79b4c'; ctx.fill();
  ctx.lineWidth = 9; ctx.strokeStyle = '#f1dfb9'; ctx.stroke();
  ctx.translate(c, c);
  ctx.fillStyle = '#5c6d6c';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(10, -12); ctx.lineTo(0, 0); ctx.lineTo(-10, -12); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 1300; i++) {
    const x = random() * 1024, y = random() * 1024;
    ctx.fillStyle = `rgba(255,255,255,${random() * 0.08})`;
    ctx.fillRect(x, y, 3, 3);
  }
  return canvas;
}

function ceramicCanvas() {
  const random = randomGenerator(73);
  const [canvas, ctx] = canvas2d(1024, 512);
  const base = ctx.createLinearGradient(0, 0, 1024, 0);
  base.addColorStop(0, '#2b2424'); base.addColorStop(0.45, '#382824'); base.addColorStop(1, '#241f20');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 1024, 512);
  const clay = ctx.createLinearGradient(0, 0, 0, 512);
  clay.addColorStop(0, '#d18355'); clay.addColorStop(0.5, '#b85f3f'); clay.addColorStop(1, '#d08a5c');
  ctx.fillStyle = clay;
  ctx.fillRect(0, 0, 1024, 62); ctx.fillRect(0, 450, 1024, 62);
  ctx.fillStyle = '#c97550';
  ctx.fillRect(0, 103, 1024, 5); ctx.fillRect(0, 404, 1024, 5);
  meander(ctx, 12, 72, 32, 31, 25, '#d58a5c', 3);
  meander(ctx, 12, 414, 32, 31, 25, '#d58a5c', 3);
  ctx.strokeStyle = '#d58a5c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 132); ctx.lineTo(1024, 132); ctx.moveTo(0, 380); ctx.lineTo(1024, 380); ctx.stroke();

  function figure(x, y, flip = 1, spear = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    ctx.strokeStyle = '#cf7952';
    ctx.fillStyle = '#cf7952';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.arc(0, -92, 24, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-17, -65); ctx.quadraticCurveTo(-38, -5, -24, 65);
    ctx.lineTo(25, 65); ctx.quadraticCurveTo(38, -5, 17, -65); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 17;
    ctx.beginPath(); ctx.moveTo(-15, -48); ctx.lineTo(-55, -5); ctx.lineTo(-78, -38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, -48); ctx.lineTo(52, -12); ctx.lineTo(75, -55); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-13, 62); ctx.lineTo(-28, 133); ctx.lineTo(-52, 161); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 62); ctx.lineTo(30, 130); ctx.lineTo(55, 156); ctx.stroke();
    ctx.strokeStyle = '#352625'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-8, -48); ctx.quadraticCurveTo(4, 5, -7, 58); ctx.moveTo(11, -42); ctx.quadraticCurveTo(1, 10, 14, 58); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-13, -98); ctx.lineTo(12, -98); ctx.moveTo(4, -88); ctx.lineTo(13, -88); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -115, 27, Math.PI, Math.PI * 2); ctx.stroke();
    if (spear) {
      ctx.strokeStyle = '#cf7952'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(78, -170); ctx.lineTo(78, 150); ctx.stroke();
      ctx.fillStyle = '#cf7952';
      ctx.beginPath(); ctx.moveTo(78, -190); ctx.lineTo(68, -165); ctx.lineTo(88, -165); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  figure(205, 245, 1, true);
  figure(512, 245, -1, false);
  figure(820, 245, 1, true);
  for (let i = 0; i < 7; i++) {
    const x = 90 + i * 140;
    ctx.save(); ctx.translate(x, 355); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#d58a5c'; ctx.fillRect(-6, -6, 12, 12); ctx.restore();
  }
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = `rgba(238,180,125,${random() * 0.055})`;
    ctx.fillRect(random() * 1024, random() * 512, 1 + random() * 2, 1 + random() * 2);
  }
  ctx.strokeStyle = 'rgba(230,170,120,.13)'; ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const x = random() * 1024, y = random() * 512;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + random() * 30 - 15, y + 25 + random() * 55); ctx.lineTo(x + random() * 40 - 20, y + 90); ctx.stroke();
  }
  return canvas;
}

function bronzeCanvas() {
  const random = randomGenerator(19);
  const [canvas, ctx] = canvas2d(256, 256);
  const gradient = ctx.createLinearGradient(0, 0, 256, 256);
  gradient.addColorStop(0, '#6f4626'); gradient.addColorStop(0.28, '#c18a48'); gradient.addColorStop(0.52, '#8b5c2e'); gradient.addColorStop(0.78, '#d0a15a'); gradient.addColorStop(1, '#65432a');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    ctx.beginPath(); ctx.arc(random() * 256, random() * 256, 2 + random() * 13, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(54,111,96,${random() * 0.09})`; ctx.fill();
  }
  for (let i = 0; i < 80; i++) {
    ctx.strokeStyle = `rgba(255,225,165,${random() * 0.11})`;
    ctx.lineWidth = 0.5;
    const y = random() * 256;
    ctx.beginPath(); ctx.moveTo(random() * 80, y); ctx.lineTo(150 + random() * 106, y + random() * 3); ctx.stroke();
  }
  return canvas;
}

function shieldCanvas() {
  const [canvas, ctx] = canvas2d(512, 512);
  const c = 256;
  const gradient = ctx.createRadialGradient(190, 160, 20, c, c, 255);
  gradient.addColorStop(0, '#d5a65b'); gradient.addColorStop(0.5, '#a86f35'); gradient.addColorStop(1, '#62432a');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 512, 512);
  [[246, 15, '#4c352a'], [224, 7, '#e0b86b'], [204, 24, '#593c2c'], [172, 7, '#d5a65b'], [150, 18, '#6c4a30']].forEach(([r, w, color]) => {
    ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  });
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    ctx.save(); ctx.translate(c, c); ctx.rotate(a); ctx.translate(0, -188);
    meander(ctx, -10, -10, 1, 23, 20, '#e2ba6d', 2.5);
    ctx.restore();
    ctx.strokeStyle = 'rgba(66,43,29,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * 92, c + Math.sin(a) * 92); ctx.lineTo(c + Math.cos(a) * 145, c + Math.sin(a) * 145); ctx.stroke();
  }
  // Стилізована сова Афіни.
  ctx.fillStyle = '#3f3329';
  ctx.beginPath(); ctx.moveTo(256, 152); ctx.quadraticCurveTo(190, 180, 198, 275); ctx.lineTo(256, 340); ctx.lineTo(314, 275); ctx.quadraticCurveTo(322, 180, 256, 152); ctx.fill();
  ctx.beginPath(); ctx.moveTo(213, 174); ctx.lineTo(205, 140); ctx.lineTo(239, 160); ctx.moveTo(299, 174); ctx.lineTo(307, 140); ctx.lineTo(273, 160); ctx.fill();
  ctx.fillStyle = '#d8ad60';
  ctx.beginPath(); ctx.arc(230, 207, 25, 0, Math.PI * 2); ctx.arc(282, 207, 25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f3329';
  ctx.beginPath(); ctx.arc(230, 207, 10, 0, Math.PI * 2); ctx.arc(282, 207, 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(256, 215); ctx.lineTo(244, 240); ctx.lineTo(268, 240); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d8ad60'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(215, 250); ctx.lineTo(240, 300); ctx.moveTo(297, 250); ctx.lineTo(272, 300); ctx.moveTo(235, 330); ctx.lineTo(228, 350); ctx.moveTo(277, 330); ctx.lineTo(284, 350); ctx.stroke();
  return canvas;
}

function steleCanvas(marble) {
  const [canvas, ctx] = canvas2d(512, 768);
  ctx.drawImage(marble, 0, 0, 512, 768);
  ctx.strokeStyle = 'rgba(104,91,73,.35)'; ctx.lineWidth = 5; ctx.strokeRect(28, 28, 456, 712);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.strokeRect(35, 35, 442, 698);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  function carved(text, y, font) {
    ctx.font = font;
    ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.fillText(text, 258, y + 3);
    ctx.fillStyle = 'rgba(74,70,63,.78)'; ctx.fillText(text, 256, y);
  }
  carved('ΓΝΩΘΙ', 245, 'bold 67px Georgia, serif');
  carved('ΣΑΥΤΟΝ', 330, 'bold 61px Georgia, serif');
  ctx.fillStyle = 'rgba(142,106,55,.55)';
  ctx.fillRect(115, 402, 282, 3);
  carved('ΜΟΥΣΕΙΟΝ', 475, '34px Georgia, serif');
  ctx.fillStyle = 'rgba(70,63,54,.55)'; ctx.fillRect(70, 545, 372, 65);
  meander(ctx, 82, 557, 12, 29, 38, '#d7bd88', 3);
  carved('ΑΙΩΝΙΟΣ ΛΟΓΟΣ', 665, '25px Georgia, serif');
  return canvas;
}

function radialCanvas(inner, middle, size = 256) {
  const [canvas, ctx] = canvas2d(size, size);
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner); gradient.addColorStop(0.28, middle); gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
  return canvas;
}

function cloudCanvas() {
  const [canvas, ctx] = canvas2d(256, 128);
  const puffs = [[70, 76, 52], [115, 54, 58], [165, 70, 50], [200, 82, 32], [42, 88, 30]];
  puffs.forEach(([x, y, r]) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,251,238,.65)'); g.addColorStop(0.5, 'rgba(255,248,235,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  });
  return canvas;
}

function labelCanvas(exhibit) {
  const [canvas, ctx] = canvas2d(512, 256);
  ctx.fillStyle = '#f4ecdc'; ctx.fillRect(0, 0, 512, 256);
  const gradient = ctx.createLinearGradient(0, 0, 512, 256);
  gradient.addColorStop(0, 'rgba(255,255,255,.45)'); gradient.addColorStop(1, 'rgba(176,137,77,.09)');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#b78b47'; ctx.lineWidth = 5; ctx.strokeRect(10, 10, 492, 236);
  ctx.strokeStyle = 'rgba(112,83,48,.25)'; ctx.lineWidth = 2; ctx.strokeRect(19, 19, 474, 218);
  ctx.fillStyle = '#a67c3d'; ctx.font = '52px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(exhibit.number, 72, 111);
  ctx.fillStyle = 'rgba(167,124,61,.45)'; ctx.fillRect(132, 45, 2, 166);
  ctx.textAlign = 'left'; ctx.fillStyle = '#80612e'; ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(exhibit.category.toUpperCase(), 157, 54);
  ctx.fillStyle = '#41362c'; ctx.font = '31px Georgia, serif';
  const words = exhibit.shortTitle.split(' ');
  const lines = [];
  let line = '';
  words.forEach(word => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 315 && line) { lines.push(line); line = word; } else line = test;
  });
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((text, index) => ctx.fillText(text, 157, 108 + index * 39 - (lines.length - 1) * 18));
  ctx.fillStyle = '#9a8261'; ctx.font = '14px Arial, sans-serif';
  ctx.fillText('НАТИСНІТЬ, ЩОБ ДОСЛІДИТИ', 157, 205);
  return canvas;
}

export function createTextures(renderer) {
  const marbleImage = marbleCanvas('#e8e0d2', 11);
  const darkMarbleImage = marbleCanvas('#cfc4b2', 29);
  const ceramicImage = ceramicCanvas();
  const bronzeImage = bronzeCanvas();
  const textures = {
    marble: asTexture(marbleImage, renderer, [2, 3]),
    marblePlain: asTexture(marbleImage, renderer),
    darkMarble: asTexture(darkMarbleImage, renderer, [2, 2]),
    floor: asTexture(floorCanvas(marbleImage), renderer),
    mosaic: asTexture(mosaicCanvas(), renderer),
    ceramic: asTexture(ceramicImage, renderer),
    bronze: asTexture(bronzeImage, renderer, [2, 2]),
    shield: asTexture(shieldCanvas(), renderer),
    stele: asTexture(steleCanvas(marbleImage), renderer),
    glow: asTexture(radialCanvas('rgba(255,244,196,.9)', 'rgba(255,190,85,.28)', 128), renderer),
    sun: asTexture(radialCanvas('rgba(255,252,222,1)', 'rgba(255,190,105,.38)', 256), renderer),
    cloud: asTexture(cloudCanvas(), renderer)
  };
  textures.ceramic.wrapS = THREE.RepeatWrapping;
  textures.makeLabel = exhibit => asTexture(labelCanvas(exhibit), renderer);
  return textures;
}
