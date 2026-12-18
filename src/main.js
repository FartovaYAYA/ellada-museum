import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EXHIBITS, VIEWS, TOUR_CAPTIONS } from './data.js';
import { createTextures } from './textures.js';
import { buildMuseum } from './museum.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const exhibitById = new Map(EXHIBITS.map(exhibit => [exhibit.id, exhibit]));
const quizExhibits = EXHIBITS.filter(exhibit => exhibit.quiz);
const categoryViews = { amphora: 'ceramics', military: 'military', olympic: 'olympic', parthenon: 'architecture' };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  $('loadingScreen').innerHTML = '<div class="loading-emblem">!</div><strong>Не вдалося відкрити 3D-галерею</strong><span>Спробуйте оновити браузер і увімкнути апаратне прискорення.</span>';
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.5 : 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.setClearColor(0xe6d5ba, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(window.innerWidth / window.innerHeight < 0.75 ? 58 : 42, window.innerWidth / window.innerHeight, 0.1, 180);
camera.position.set(0, 10.8, 24);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 2, -0.5);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.78;
controls.panSpeed = 0.55;
controls.minDistance = 3.1;
controls.maxDistance = 70;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = Math.PI * 0.485;
controls.autoRotateSpeed = 1.25;
controls.screenSpacePanning = true;
controls.update();

const textures = createTextures(renderer);
const museum = buildMuseum(scene, renderer, textures);

const STORAGE_KEY = 'museum-ellada-progress-v1';
const validIds = new Set(EXHIBITS.map(exhibit => exhibit.id));
const validQuizIds = new Set(quizExhibits.map(exhibit => exhibit.id));
function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const visited = new Set((saved.visited || []).filter(id => validIds.has(id)));
    const correct = new Set((saved.correct || []).filter(id => validQuizIds.has(id)));
    return { visited, correct, completed: Boolean(saved.completed) || (visited.size === 6 && correct.size === 5) };
  } catch (_) {
    return { visited: new Set(), correct: new Set(), completed: false };
  }
}
let progress = loadProgress();
function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ visited: [...progress.visited], correct: [...progress.correct], completed: progress.completed }));
  } catch (_) { /* Музей працює й без localStorage, наприклад у приватному режимі. */ }
}

let currentId = null;
let hoveredId = null;
let activeDrawer = null;
let cameraTween = null;
let tour = null;
let pendingOrbit = false;
let toastTimer = null;
let firstFrame = true;
let elapsedTime = 0;
let lastShadowUpdate = 0;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clock = new THREE.Clock();

function resolveView(view, overview = false) {
  const target = new THREE.Vector3(...view.target);
  const position = new THREE.Vector3(...view.position);
  if (camera.aspect < 0.8) {
    const factor = overview ? 1.95 : 1.18;
    position.sub(target).multiplyScalar(factor).add(target);
    position.y += 0.45;
  }
  return { position, target };
}

function updateCameraViewOffset() {
  const card = $('infoCard');
  if (window.innerWidth < 760 && currentId && card.classList.contains('open')) {
    const bottom = parseFloat(getComputedStyle(card).bottom) || 10;
    const cardTop = window.innerHeight - bottom - card.offsetHeight;
    const safeTop = 76;
    const visibleCenter = (safeTop + Math.max(safeTop + 70, cardTop - 8)) / 2;
    const offset = THREE.MathUtils.clamp(window.innerHeight / 2 - visibleCenter, 0, window.innerHeight * 0.36);
    camera.setViewOffset(window.innerWidth, window.innerHeight, 0, offset, window.innerWidth, window.innerHeight);
  } else {
    camera.clearViewOffset();
  }
}

function setActiveNav(name) {
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === name));
}

function setNavCollapsed(collapsed) {
  if (collapsed && $('navigation').contains(document.activeElement)) $('menuToggle').focus({ preventScroll: true });
  document.body.classList.toggle('nav-collapsed', collapsed);
  $('menuToggle').setAttribute('aria-expanded', String(!collapsed));
  $('menuToggle').setAttribute('aria-label', collapsed ? 'Розгорнути меню' : 'Згорнути меню');
}

function showToast(message) {
  clearTimeout(toastTimer);
  $('toastText').textContent = message;
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3400);
}

function flyTo(view, duration = 1500, onComplete = null) {
  controls.autoRotate = false;
  // Прибираємо залишковий інерційний рух перед програмним польотом.
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = damping;
  cameraTween = {
    started: performance.now(),
    duration: reducedMotionQuery.matches ? 1 : duration,
    fromPosition: camera.position.clone(),
    toPosition: view.position.clone(),
    fromTarget: controls.target.clone(),
    toTarget: view.target.clone(),
    onComplete
  };
  controls.enabled = false;
  hideTooltip();
}

function updateOrbitButton() {
  const active = controls.autoRotate || pendingOrbit;
  $('orbitButton').classList.toggle('active', active);
  $('orbitButton').querySelector('span').textContent = active ? 'Зупинити обертання' : 'Оглянути з усіх боків';
  $('orbitButton').disabled = !currentId;
}

function updateResearchButton() {
  if (!currentId) return;
  const researched = progress.visited.has(currentId);
  $('researchButton').disabled = researched;
  $('researchButton').classList.toggle('researched', researched);
  $('researchButton').querySelector('span').textContent = researched ? 'Досліджено' : 'Дослідити експонат';
}

function renderQuiz(data) {
  const block = $('quizBlock');
  if (!data.quiz) { block.hidden = true; return; }
  block.hidden = false;
  $('quizQuestion').textContent = data.quiz.question;
  $('quizOptions').innerHTML = '';
  const solved = progress.correct.has(data.id);
  $('quizStatus').textContent = solved ? 'Виконано' : '1 бал';
  $('quizStatus').classList.toggle('done', solved);
  $('quizFeedback').className = 'quiz-feedback';
  $('quizFeedback').textContent = '';
  data.quiz.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.className = 'quiz-option';
    button.textContent = option;
    button.dataset.option = String(index);
    if (solved) {
      button.disabled = true;
      if (index === data.quiz.answer) button.classList.add('correct');
    }
    button.addEventListener('click', () => answerQuiz(data, index, button));
    $('quizOptions').appendChild(button);
  });
  if (solved) {
    $('quizFeedback').className = 'quiz-feedback visible success';
    $('quizFeedback').textContent = data.quiz.explanation;
  }
}

function answerQuiz(data, selected, button) {
  if (progress.correct.has(data.id)) return;
  if (selected === data.quiz.answer) {
    progress.correct.add(data.id);
    saveProgress();
    renderQuiz(data);
    updateProgress();
    showToast('Завдання виконано! Знахідку додано до вашої колекції.');
    checkCompletion();
  } else {
    button.classList.add('wrong');
    button.disabled = true;
    $('quizStatus').textContent = 'Спробуй ще';
    $('quizFeedback').className = 'quiz-feedback visible error';
    $('quizFeedback').textContent = `Поки що ні. Підказка: ${data.quiz.hint}`;
  }
}

function selectExhibit(id, fly = true) {
  const data = exhibitById.get(id);
  if (!data) return;
  stopTour(false);
  closeDrawers();
  pendingOrbit = false;
  controls.autoRotate = false;
  currentId = id;
  $('cardNumber').textContent = `ЕКСПОНАТ ${data.number}`;
  $('cardCategory').textContent = data.category;
  $('cardTitle').textContent = data.title;
  $('cardDate').textContent = data.date;
  $('cardDescription').textContent = data.description;
  $('cardFact').textContent = data.fact;
  $('cardQuestion').textContent = data.question;
  renderQuiz(data);
  updateResearchButton();
  updateOrbitButton();
  $('infoCard').classList.add('open');
  $('infoCard').setAttribute('aria-hidden', 'false');
  $('infoCard').scrollTop = 0;
  document.body.classList.add('card-open');
  updateCameraViewOffset();
  setActiveNav(categoryViews[id] || null);
  if (window.innerWidth < 760) setNavCollapsed(true);
  if (fly) flyTo(resolveView(data.view), 1550);
}

function closeInfo() {
  if ($('infoCard').contains(document.activeElement)) canvas.focus({ preventScroll: true });
  $('infoCard').classList.remove('open');
  $('infoCard').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('card-open');
  currentId = null;
  pendingOrbit = false;
  controls.autoRotate = false;
  updateOrbitButton();
  updateCameraViewOffset();
}

function updateProgress() {
  const visited = progress.visited.size;
  const correct = progress.correct.size;
  const total = visited + correct;
  $('progressText').textContent = `${visited}/6`;
  $('progressBar').style.width = `${visited / 6 * 100}%`;
  $('questCount').textContent = `${correct}/5`;
  $('questRing').style.setProperty('--progress', `${total / 11 * 360}deg`);
  $('questRingText').textContent = String(total);
  $('questProgressDetail').textContent = `${visited}/6 експонатів · ${correct}/5 завдань`;
  $('questMiniBar').style.width = `${total / 11 * 100}%`;
  $('questProgressTitle').textContent = total === 0 ? 'Подорож починається' : total < 5 ? 'Перші знахідки' : total < 11 ? 'Майже вся Еллада досліджена' : 'Еллада підкорилася!';
  $('completionBanner').hidden = !progress.completed;
  document.querySelectorAll('.collection-item').forEach(button => {
    const done = progress.visited.has(button.dataset.exhibit);
    button.classList.toggle('visited', done);
    button.querySelector('.collection-item-status').textContent = done ? '✓' : '→';
    button.setAttribute('aria-label', `${exhibitById.get(button.dataset.exhibit).title}${done ? ', досліджено' : ''}`);
  });
  document.querySelectorAll('.quest-item').forEach(button => {
    const done = progress.correct.has(button.dataset.exhibit);
    button.classList.toggle('done', done);
    button.querySelector('.quest-item-state').textContent = done ? '✓ Виконано' : 'Відкрити →';
  });
}

function checkCompletion() {
  if (progress.visited.size === 6 && progress.correct.size === 5 && !progress.completed) {
    progress.completed = true;
    saveProgress();
    updateProgress();
    setTimeout(() => { if (progress.completed) showWelcome(); }, 750);
  }
}

function createConfetti() {
  const container = $('confetti');
  container.innerHTML = '';
  const colors = ['#c49a4a', '#b76040', '#e5c77e', '#6f8b72', '#f7e7bd'];
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('i');
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.setProperty('--duration', `${3.5 + Math.random() * 3}s`);
    piece.style.setProperty('--delay', `${-Math.random() * 5}s`);
    piece.style.setProperty('--drift', `${-100 + Math.random() * 200}px`);
    container.appendChild(piece);
  }
}

function showWelcome() {
  closeDrawers();
  closeInfo();
  stopTour(false);
  $('certificateDate').textContent = `${new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())} • Музей Еллади`;
  $('welcomeModal').hidden = false;
  createConfetti();
  setTimeout(() => $('continueExploring').focus({ preventScroll: true }), 100);
}

function hideWelcome() {
  $('welcomeModal').hidden = true;
  $('confetti').innerHTML = '';
  canvas.focus({ preventScroll: true });
}

function resetQuest(force = false) {
  if (!force && (progress.visited.size || progress.correct.size) && !window.confirm('Скинути весь прогрес мініквесту й почати заново?')) return;
  progress = { visited: new Set(), correct: new Set(), completed: false };
  saveProgress();
  updateProgress();
  hideWelcome();
  closeInfo();
  closeDrawers();
  if (currentId) renderQuiz(exhibitById.get(currentId));
  showToast('Прогрес скинуто. Нова подорож Елладою починається!');
}

function openDrawer(name) {
  if (activeDrawer === name) { closeDrawers(); return; }
  closeDrawers();
  activeDrawer = name;
  const panel = name === 'collection' ? $('collectionPanel') : $('questPanel');
  panel.classList.add('open');
  panel.setAttribute('aria-hidden', 'false');
  $('panelShade').hidden = false;
  hideTooltip();
  updateProgress();
  setTimeout(() => panel.querySelector('.drawer-close').focus({ preventScroll: true }), 150);
}

function closeDrawers() {
  if (['collectionPanel', 'questPanel'].some(id => $(id).contains(document.activeElement))) canvas.focus({ preventScroll: true });
  ['collectionPanel', 'questPanel'].forEach(id => {
    $(id).classList.remove('open');
    $(id).setAttribute('aria-hidden', 'true');
  });
  $('panelShade').hidden = true;
  activeDrawer = null;
}

function updateTourCaption(t) {
  if (!tour) return;
  const index = Math.max(0, TOUR_CAPTIONS.findIndex(caption => t < caption.until));
  if (index !== tour.captionIndex) {
    tour.captionIndex = index;
    $('tourTitle').textContent = TOUR_CAPTIONS[index].title;
    $('tourText').textContent = TOUR_CAPTIONS[index].text;
  }
}

function startTour() {
  closeInfo();
  closeDrawers();
  pendingOrbit = false;
  controls.autoRotate = false;
  const startTarget = controls.target.clone();
  tour = {
    active: true, paused: false, elapsed: 0, duration: reducedMotionQuery.matches ? 28 : 48,
    startPosition: camera.position.clone(), startTarget,
    lookTarget: startTarget.clone(), captionIndex: -1
  };
  controls.enabled = false;
  $('tourBar').hidden = false;
  $('tourBar').classList.remove('paused');
  $('tourPause').setAttribute('aria-label', 'Призупинити екскурсію');
  document.body.classList.add('tour-active');
  setActiveNav('tour');
  updateTourCaption(0);
  if (window.innerWidth < 760) setNavCollapsed(true);
}

function stopTour(message = false) {
  if (!tour) {
    $('tourBar').hidden = true;
    document.body.classList.remove('tour-active');
    return;
  }
  const lookTarget = tour.lookTarget.clone();
  tour = null;
  $('tourBar').hidden = true;
  document.body.classList.remove('tour-active');
  controls.enabled = true;
  controls.target.copy(lookTarget);
  camera.lookAt(lookTarget);
  controls.update();
  setActiveNav(null);
  if (message) showToast('Екскурсію зупинено. Досліджуйте галерею у власному темпі.');
}

function updateTour(delta) {
  if (!tour) return;
  if (!tour.paused) tour.elapsed += delta;
  const t = Math.min(tour.elapsed / tour.duration, 1);
  const desiredPosition = museum.tourCurve.getPointAt(t % 1);
  const desiredTarget = museum.tourTargetCurve.getPointAt(t % 1);
  if (tour.elapsed < 2.2 && !reducedMotionQuery.matches) {
    const x = THREE.MathUtils.clamp(tour.elapsed / 2.2, 0, 1);
    const blend = x * x * (3 - 2 * x);
    camera.position.lerpVectors(tour.startPosition, desiredPosition, blend);
    tour.lookTarget.lerpVectors(tour.startTarget, desiredTarget, blend);
  } else {
    camera.position.copy(desiredPosition);
    tour.lookTarget.copy(desiredTarget);
  }
  camera.lookAt(tour.lookTarget);
  $('tourProgress').style.width = `${t * 100}%`;
  updateTourCaption(t);
  if (tour.elapsed >= tour.duration) {
    stopTour(false);
    setActiveNav('overview');
    showToast('Екскурсію завершено. Тепер оберіть експонат для уважного огляду.');
    flyTo(resolveView(VIEWS.overview, true), 1800);
  }
}

function handleView(name) {
  if (name === 'tour') { startTour(); return; }
  stopTour(false);
  closeInfo();
  closeDrawers();
  pendingOrbit = false;
  const view = VIEWS[name] || VIEWS.overview;
  setActiveNav(name);
  flyTo(resolveView(view, name === 'overview'), name === 'overview' ? 1700 : 1450);
  if (window.innerWidth < 760) setNavCollapsed(true);
}

function hitTest(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(museum.pickMeshes, false);
  return hits.length ? hits[0].object.userData.exhibitId : null;
}

function positionTooltip(event) {
  const left = Math.max(8, Math.min(event.clientX, window.innerWidth - 255));
  const top = Math.max(8, Math.min(event.clientY, window.innerHeight - 95));
  $('tooltip').style.left = `${left}px`;
  $('tooltip').style.top = `${top}px`;
}

function hideTooltip() {
  hoveredId = null;
  canvas.classList.remove('is-hovering');
  $('tooltip').classList.remove('visible');
  $('tooltip').setAttribute('aria-hidden', 'true');
}

canvas.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch') return;
  const id = hitTest(event);
  hoveredId = id;
  canvas.classList.toggle('is-hovering', Boolean(id));
  $('tooltip').classList.toggle('visible', Boolean(id));
  $('tooltip').setAttribute('aria-hidden', String(!id));
  if (id) {
    $('tooltipTitle').textContent = exhibitById.get(id).title;
    positionTooltip(event);
  }
});
canvas.addEventListener('pointerleave', hideTooltip);
canvas.addEventListener('contextmenu', event => event.preventDefault());
let pointerDown = null;
canvas.addEventListener('pointerdown', event => {
  pointerDown = { x: event.clientX, y: event.clientY, time: performance.now(), button: event.button };
});
canvas.addEventListener('pointerup', event => {
  if (!pointerDown || pointerDown.button !== 0) { pointerDown = null; return; }
  const distance = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  const duration = performance.now() - pointerDown.time;
  pointerDown = null;
  if (distance < 7 && duration < 700) {
    const id = hitTest(event);
    if (id) selectExhibit(id);
  }
});

controls.addEventListener('start', () => {
  if (tour) return;
  pendingOrbit = false;
  controls.autoRotate = false;
  updateOrbitButton();
  setActiveNav(null);
  hideTooltip();
});

// Кнопки навігації та панелей.
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => handleView(button.dataset.view)));
$('brandButton').addEventListener('click', () => handleView('overview'));
$('resetView').addEventListener('click', () => handleView('overview'));
$('menuToggle').addEventListener('click', () => setNavCollapsed(!document.body.classList.contains('nav-collapsed')));
$('cardClose').addEventListener('click', closeInfo);
$('collectionButton').addEventListener('click', () => openDrawer('collection'));
$('questButton').addEventListener('click', () => openDrawer('quest'));
$('questOpen').addEventListener('click', () => openDrawer('quest'));
$('panelShade').addEventListener('click', closeDrawers);
document.querySelectorAll('.drawer-close').forEach(button => button.addEventListener('click', closeDrawers));

$('collectionList').innerHTML = EXHIBITS.map(exhibit => `
  <button class="collection-item" data-exhibit="${exhibit.id}">
    <span class="collection-number">${exhibit.number}</span>
    <span class="collection-item-copy"><strong>${exhibit.title}</strong><small>${exhibit.category}</small></span>
    <span class="collection-item-status">→</span>
  </button>`).join('');
$('questList').innerHTML = quizExhibits.map((exhibit, index) => `
  <button class="quest-item" data-exhibit="${exhibit.id}">
    <span class="quest-item-number">${String(index + 1).padStart(2, '0')}</span>
    <span class="quest-item-copy"><strong>${exhibit.quiz.question}</strong><small>${exhibit.title}</small></span>
    <span class="quest-item-state">Відкрити →</span>
  </button>`).join('');

[$('collectionList'), $('questList')].forEach(list => list.addEventListener('click', event => {
  const button = event.target.closest('[data-exhibit]');
  if (button) selectExhibit(button.dataset.exhibit);
}));

$('researchButton').addEventListener('click', () => {
  if (!currentId || progress.visited.has(currentId)) return;
  const data = exhibitById.get(currentId);
  progress.visited.add(currentId);
  saveProgress();
  updateResearchButton();
  updateProgress();
  showToast(`«${data.shortTitle}» досліджено — артефакт у вашій колекції!`);
  if (data.quiz && !progress.correct.has(currentId)) {
    setTimeout(() => $('quizBlock').scrollIntoView({ behavior: reducedMotionQuery.matches ? 'auto' : 'smooth', block: 'nearest' }), 220);
  }
  checkCompletion();
});

$('orbitButton').addEventListener('click', () => {
  if (!currentId) return;
  if (controls.autoRotate || pendingOrbit) {
    pendingOrbit = false;
    controls.autoRotate = false;
    updateOrbitButton();
    showToast('Автоматичне обертання зупинено.');
    return;
  }
  const id = currentId;
  pendingOrbit = true;
  updateOrbitButton();
  flyTo(resolveView(exhibitById.get(id).view), 1250, () => {
    if (currentId === id && pendingOrbit) {
      controls.autoRotate = true;
      pendingOrbit = false;
      updateOrbitButton();
    }
  });
});

$('tourPause').addEventListener('click', () => {
  if (!tour) return;
  tour.paused = !tour.paused;
  $('tourBar').classList.toggle('paused', tour.paused);
  $('tourPause').setAttribute('aria-label', tour.paused ? 'Продовжити екскурсію' : 'Призупинити екскурсію');
});
$('tourStop').addEventListener('click', () => stopTour(true));
$('resetProgress').addEventListener('click', () => resetQuest(false));
$('showCertificate').addEventListener('click', showWelcome);
$('continueExploring').addEventListener('click', () => {
  hideWelcome();
  handleView('overview');
  showToast('Галерея відкрита. Приємного подальшого дослідження!');
});
$('restartFromWelcome').addEventListener('click', () => resetQuest(true));

$('fullscreenButton').addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (_) {
    showToast('Повноекранний режим недоступний у цьому браузері.');
  }
});
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  $('fullscreenButton').setAttribute('aria-label', active ? 'Вийти з повноекранного режиму' : 'Увімкнути повноекранний режим');
  $('fullscreenButton').title = active ? 'Вийти з повноекранного режиму' : 'Повноекранний режим';
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (!$('welcomeModal').hidden) hideWelcome();
    else if (activeDrawer) closeDrawers();
    else if (tour) stopTour(true);
    else if (currentId) closeInfo();
    else if (window.innerWidth < 760) setNavCollapsed(true);
  }
  if (event.key === 'Tab') {
    const container = !$('welcomeModal').hidden ? $('welcomeModal') : activeDrawer ? $(activeDrawer === 'collection' ? 'collectionPanel' : 'questPanel') : null;
    if (!container) return;
    const focusable = [...container.querySelectorAll('button:not(:disabled), [href], [tabindex="0"]')].filter(element => element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 0.75 ? 58 : 42;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.5 : 1.8));
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateCameraViewOffset();
  if (window.innerWidth < 760) setNavCollapsed(true);
});

const lightPosition = new THREE.Vector3();
function updateHighlights(delta) {
  const blend = 1 - Math.exp(-delta * 8);
  museum.exhibits.forEach((root, id) => {
    const hovered = hoveredId === id;
    const selected = currentId === id;
    const data = root.userData;
    data.ring.material.opacity = THREE.MathUtils.lerp(data.ring.material.opacity, hovered ? 0.68 : selected ? 0.44 : 0.16, blend);
    const idleGlow = id === 'stele' ? 0.035 + Math.sin(elapsedTime * 1.4) * 0.012 : 0.025;
    data.glow.material.opacity = THREE.MathUtils.lerp(data.glow.material.opacity, hovered ? 0.22 : selected ? 0.12 : idleGlow, blend);
  });
  const activeId = hoveredId || currentId;
  const activeRoot = activeId ? museum.exhibits.get(activeId) : null;
  if (activeRoot) {
    const data = activeRoot.userData;
    lightPosition.set(0, data.topY + 1.25, 1.05);
    activeRoot.localToWorld(lightPosition);
    museum.exhibitLight.position.copy(lightPosition);
  }
  const targetIntensity = activeRoot ? (hoveredId ? 5 : 3.4) : 0;
  museum.exhibitLight.intensity = THREE.MathUtils.lerp(museum.exhibitLight.intensity, targetIntensity, blend);
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  elapsedTime += delta;
  if (cameraTween) {
    const tween = cameraTween;
    const t = THREE.MathUtils.clamp((performance.now() - tween.started) / tween.duration, 0, 1);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(tween.fromPosition, tween.toPosition, eased);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
    camera.lookAt(controls.target);
    if (t >= 1) {
      cameraTween = null;
      controls.enabled = true;
      controls.update();
      if (tween.onComplete) tween.onComplete();
    }
  } else if (tour) {
    updateTour(delta);
  } else {
    controls.update();
  }
  museum.update(elapsedTime, delta, reducedMotionQuery.matches);
  updateHighlights(delta);
  const frameNow = performance.now();
  if (frameNow - lastShadowUpdate > 600) { renderer.shadowMap.needsUpdate = true; lastShadowUpdate = frameNow; }
  renderer.render(scene, camera);
  if (firstFrame) {
    firstFrame = false;
    setTimeout(() => $('loadingScreen').classList.add('done'), 350);
  }
}

// Початковий стан.
const initialView = resolveView(VIEWS.overview, true);
camera.position.copy(initialView.position);
controls.target.copy(initialView.target);
controls.update();
setNavCollapsed(window.innerWidth < 760);
updateProgress();
updateOrbitButton();
animate();
