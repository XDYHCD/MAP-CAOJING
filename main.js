/*
 * 漕泾五古互动地图 V8.1
 * 升级点：文字 PNG 独立高清浮层、惯性拖动、边界吸附、建筑慢跟随缩放、iframe 游戏层稳定返回。
 */
(() => {
  'use strict';

  const MAP_W = 1615;
  const MAP_H = 891;
  const MAX_ZOOM = 2.5;
  const FLOAT_ZOOM_POWER = 0.78;
  const TAP_TOLERANCE = 14;
  const EDGE_EASE = 0.34;

  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const viewport = $('mapViewport');
  const world = $('mapWorld');
  const spots = Array.from(document.querySelectorAll('.spot'));
  const labels = Array.from(document.querySelectorAll('.mapLabel'));
  const loadingPage = $('loadingPage');
  const infoModal = $('infoModal');
  const modalTitle = $('modalTitle');
  const modalText = $('modalText');
  const guidePanel = $('guidePanel');
  const guideImage = $('guideImage');
  const backMapBtn = $('backMapBtn');
  const zoomIn = $('zoomIn');
  const zoomOut = $('zoomOut');
  const modalClose = $('modalClose');
  const gameLayer = $('gameLayer');
  const gameFrame = $('gameFrame');
  const gameBackBtn = $('gameBackBtn');

  viewport.style.touchAction = 'none';
  viewport.style.userSelect = 'none';
  document.body.style.touchAction = 'none';
  document.documentElement.style.overscrollBehavior = 'none';
  document.body.style.overscrollBehavior = 'none';

  const start2ByKey = {
    yantian: './public/start2-yan.png',
    xianzhi: './public/start2-xian.png',
    gangshen: './public/start2-gang.png'
  };

  const infoText = {
    haiguan: '古海关见证漕泾港口贸易、海防往来与水上交通的历史。这里暂作为文化介绍点，后续可继续扩展互动内容。',
    haitang: '古海塘记录了漕泾先民克服自然困境、筑堤护岸的智慧与勇气。从古代抵御潮水、守护家园的海塘，到今天化身绿地与公共空间，它延续着人与水相处中“人定胜天”的精神。',
    yantian: '古盐田记录了漕泾因海而生、晒盐成业的生活记忆。',
    xianzhi: '古县治承载着地方治理、市镇兴起与水乡生活的历史线索。',
    gangshen: '古冈身是海陆变迁留下的自然遗迹，也是漕泾考古发现的重要线索。'
  };


  // V8.1：统一在 main.js 中维护小游戏入口网址，避免只改 HTML 时遗漏。
  const gameUrls = {
    yantian: 'https://xdyhcd.github.io/CAOJING-SALT-MAKING-V2/',
    gangshen: 'https://xdyhcd.github.io/CAOJING-AECHAEOLOGY-V2/',
    xianzhi: 'https://xdyhcd.github.io/CAOJING-TOWN-RULE-V2/'
  };

  function applyGameUrls() {
    spots.forEach((spot) => {
      const url = gameUrls[spot.dataset.key];
      if (url) {
        spot.dataset.type = 'game';
        spot.dataset.url = url;
      }
    });
  }

  const spotMeta = new Map();

  function readPercent(value, fallback) {
    const n = parseFloat(String(value).replace('%', ''));
    return Number.isFinite(n) ? n / 100 : fallback;
  }

  function initSpotMeta() {
    spots.forEach((spot) => {
      const key = spot.dataset.key;
      const x = readPercent(spot.style.getPropertyValue('--x'), 0.5);
      const y = readPercent(spot.style.getPropertyValue('--y'), 0.5);
      const w = parseFloat(spot.style.getPropertyValue('--w')) || 200;
      spotMeta.set(key, { x, y, w });
    });
  }

  const state = {
    baseScale: 1,
    zoom: 1,
    x: 0,
    y: 0,
    pointers: new Map(),
    dragStart: null,
    pinchStart: null,
    moved: false,
    selectedSpot: null,
    guideStep: 0,
    spotTap: null,
    velocityX: 0,
    velocityY: 0,
    lastMove: null,
    raf: 0,
    settling: false
  };

  const totalScale = () => state.baseScale * state.zoom;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

  function vpPoint(clientX, clientY) {
    const rect = viewport.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function getBounds(scale = totalScale()) {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const sw = MAP_W * scale;
    const sh = MAP_H * scale;
    return { minX: Math.min(0, vw - sw), minY: Math.min(0, vh - sh), sw, sh, vw, vh };
  }

  function clampValue(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function clamp(hard = true) {
    const b = getBounds();
    const targetX = b.sw <= b.vw ? (b.vw - b.sw) / 2 : clampValue(state.x, b.minX, 0);
    const targetY = b.sh <= b.vh ? (b.vh - b.sh) / 2 : clampValue(state.y, b.minY, 0);
    if (hard) {
      state.x = targetX;
      state.y = targetY;
    } else {
      state.x += (targetX - state.x) * EDGE_EASE;
      state.y += (targetY - state.y) * EDGE_EASE;
    }
  }

  function render() {
    const s = totalScale();
    world.style.transformOrigin = '0 0';
    world.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) scale(${s.toFixed(5)})`;

    // 建筑仍保留“慢跟随缩放”的悬浮感。
    const buildingFloat = Math.pow(state.zoom, FLOAT_ZOOM_POWER - 1);
    spots.forEach((spot) => {
      spot.style.setProperty('--float-scale', buildingFloat.toFixed(5));
    });

    // V7.2：文字说明在独立屏幕层定位，不再随 mapWorld 缩放，避免 PNG 文字发糊。
    labels.forEach((label) => {
      const meta = spotMeta.get(label.dataset.key);
      if (!meta) return;
      const screenX = state.x + MAP_W * meta.x * s;
      const screenY = state.y + MAP_H * meta.y * s;
      const buildingScreenW = meta.w * state.baseScale * Math.pow(state.zoom, FLOAT_ZOOM_POWER);
      const labelOffsetY = buildingScreenW * 0.34;
      label.style.transform = `translate3d(${screenX.toFixed(2)}px, ${(screenY + labelOffsetY).toFixed(2)}px, 0) translate(-50%, 0)`;
    });
  }

  function cancelMotion() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
    state.velocityX = 0;
    state.velocityY = 0;
    state.settling = false;
  }

  function animateInertia() {
    state.x += state.velocityX;
    state.y += state.velocityY;
    state.velocityX *= 0.92;
    state.velocityY *= 0.92;
    clamp(false);
    render();

    if (Math.abs(state.velocityX) > 0.08 || Math.abs(state.velocityY) > 0.08) {
      state.raf = requestAnimationFrame(animateInertia);
    } else {
      settleToBounds();
    }
  }

  function settleToBounds() {
    if (state.settling) return;
    state.settling = true;
    const startX = state.x;
    const startY = state.y;
    clamp(true);
    const endX = state.x;
    const endY = state.y;
    state.x = startX;
    state.y = startY;
    const start = performance.now();
    const dur = 260;

    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const k = easeOutCubic(t);
      state.x = startX + (endX - startX) * k;
      state.y = startY + (endY - startY) * k;
      render();
      if (t < 1) state.raf = requestAnimationFrame(step);
      else {
        state.settling = false;
        state.raf = 0;
      }
    }
    state.raf = requestAnimationFrame(step);
  }

  function setZoom(nextZoom, center = { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 }) {
    cancelMotion();
    const oldScale = totalScale();
    const mapX = (center.x - state.x) / oldScale;
    const mapY = (center.y - state.y) / oldScale;
    state.zoom = clampValue(nextZoom, 1, MAX_ZOOM);
    const newScale = totalScale();
    state.x = center.x - mapX * newScale;
    state.y = center.y - mapY * newScale;
    clamp(true);
    render();
  }

  function fitInitial() {
    cancelMotion();
    state.baseScale = Math.max(viewport.clientWidth / MAP_W, viewport.clientHeight / MAP_H);
    state.zoom = Math.max(1, Math.min(MAX_ZOOM, state.zoom || 1));
    if (state.zoom === 1) {
      const s = totalScale();
      state.x = (viewport.clientWidth - MAP_W * s) * 0.42;
      state.y = (viewport.clientHeight - MAP_H * s) * 0.52;
    }
    clamp(true);
    render();
  }

  function distance(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
  function midpoint(a, b) { return vpPoint((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); }

  function clearGesture() {
    state.pointers.clear();
    state.dragStart = null;
    state.pinchStart = null;
    state.lastMove = null;
    viewport.classList.remove('dragging');
  }

  function rebuildGestureFromPointers() {
    const points = Array.from(state.pointers.values());
    if (points.length === 1) {
      const p = points[0];
      state.dragStart = { clientX: p.clientX, clientY: p.clientY, x: state.x, y: state.y };
      state.pinchStart = null;
      state.lastMove = { x: p.clientX, y: p.clientY, time: performance.now() };
      return;
    }
    if (points.length >= 2) {
      const [a, b] = points;
      const c = midpoint(a, b);
      const s = totalScale();
      state.dragStart = null;
      state.pinchStart = { distance: distance(a, b), zoom: state.zoom, mapX: (c.x - state.x) / s, mapY: (c.y - state.y) / s };
    }
  }

  viewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.zoomPanel,.guidePanel,.modal,.loadingPage,.spot,.backMapBtn')) return;
    e.preventDefault();
    cancelMotion();
    if (e.pointerType === 'mouse' || (state.pointers.size > 0 && !Array.from(state.pointers.values()).some(p => p.buttons || p.pressure > 0))) clearGesture();
    state.pointers.set(e.pointerId, e);
    viewport.classList.add('dragging');
    state.moved = false;
    rebuildGestureFromPointers();
  }, { passive: false });

  window.addEventListener('pointermove', (e) => {
    if (!state.pointers.has(e.pointerId)) return;
    e.preventDefault();
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      state.pointers.delete(e.pointerId);
      if (state.pointers.size === 0) clearGesture();
      return;
    }
    state.pointers.set(e.pointerId, e);
    const points = Array.from(state.pointers.values());

    if (points.length === 1 && state.dragStart) {
      const p = points[0];
      const dx = p.clientX - state.dragStart.clientX;
      const dy = p.clientY - state.dragStart.clientY;
      if (Math.hypot(dx, dy) > TAP_TOLERANCE) state.moved = true;
      state.x = state.dragStart.x + dx;
      state.y = state.dragStart.y + dy;

      const now = performance.now();
      if (state.lastMove) {
        const dt = Math.max(16, now - state.lastMove.time);
        state.velocityX = (p.clientX - state.lastMove.x) / dt * 16;
        state.velocityY = (p.clientY - state.lastMove.y) / dt * 16;
      }
      state.lastMove = { x: p.clientX, y: p.clientY, time: now };
      clamp(false);
      render();
      return;
    }

    if (points.length >= 2 && state.pinchStart) {
      const [a, b] = points;
      const c = midpoint(a, b);
      const ratio = distance(a, b) / Math.max(1, state.pinchStart.distance);
      state.zoom = clampValue(state.pinchStart.zoom * ratio, 1, MAX_ZOOM);
      const s = totalScale();
      state.x = c.x - state.pinchStart.mapX * s;
      state.y = c.y - state.pinchStart.mapY * s;
      state.moved = true;
      state.velocityX = 0;
      state.velocityY = 0;
      clamp(false);
      render();
    }
  }, { passive: false });

  function onPointerEnd(e) {
    if (state.pointers.has(e.pointerId)) state.pointers.delete(e.pointerId);
    if (state.pointers.size === 0) {
      state.dragStart = null;
      state.pinchStart = null;
      viewport.classList.remove('dragging');
      const speed = Math.hypot(state.velocityX, state.velocityY);
      if (state.moved && speed > 0.6) state.raf = requestAnimationFrame(animateInertia);
      else settleToBounds();
      setTimeout(() => { state.moved = false; }, 60);
      return;
    }
    rebuildGestureFromPointers();
  }

  window.addEventListener('pointerup', onPointerEnd, { passive: true });
  window.addEventListener('pointercancel', onPointerEnd, { passive: true });
  window.addEventListener('blur', () => { clearGesture(); cancelMotion(); settleToBounds(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearGesture(); cancelMotion(); } });

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = vpPoint(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(state.zoom * factor, p);
  }, { passive: false });

  zoomIn?.addEventListener('click', (e) => { e.stopPropagation(); setZoom(state.zoom * 1.18); });
  zoomOut?.addEventListener('click', (e) => { e.stopPropagation(); setZoom(state.zoom / 1.18); });

  function setGuide(step, key) {
    state.guideStep = step;
    guidePanel.classList.remove('fromBottom', 'show', 'pulse');
    if (step === 0) { guideImage.src = './public/explain.png'; guideImage.alt = '双指缩放，单指移动'; return; }
    if (step === 1) { guideImage.src = './public/start1.png'; guideImage.alt = '点击建筑模块开启故事'; return; }
    guideImage.src = start2ByKey[key] || './public/start2.png';
    guideImage.alt = '进入互动游戏';
    guidePanel.classList.add('fromBottom');
    requestAnimationFrame(() => guidePanel.classList.add('show', 'pulse'));
  }

  function selectSpot(spot) {
    spots.forEach(s => s.classList.remove('selected'));
    spot.classList.add('selected');
    state.selectedSpot = spot;
    if (spot.dataset.type === 'game') setGuide(2, spot.dataset.key);
    else { setGuide(1); showInfo(spot.dataset.key, spot.dataset.name); }
  }

  spots.forEach((spot) => {
    spot.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); cancelMotion();
      state.spotTap = { id: e.pointerId, x: e.clientX, y: e.clientY, spot };
    }, { passive: false });
    spot.addEventListener('pointerup', (e) => {
      e.preventDefault(); e.stopPropagation();
      const tap = state.spotTap; state.spotTap = null;
      if (!tap || tap.id !== e.pointerId || tap.spot !== spot) return;
      if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= TAP_TOLERANCE) selectSpot(spot);
    }, { passive: false });
    spot.addEventListener('click', (e) => e.stopPropagation());
  });

  viewport.addEventListener('click', (e) => {
    if (state.moved || e.target.closest('.spot')) return;
    if (state.guideStep === 0) setGuide(1);
  });

  guidePanel?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.guideStep === 0) { setGuide(1); return; }
    if (state.guideStep !== 2 || !state.selectedSpot) return;
    const spot = state.selectedSpot;
    if (spot.dataset.type === 'game') openGameInLayer(spot.dataset.url);
  });

  function showLoading() {
    loadingPage.classList.remove('hidden');
    loadingPage.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => loadingPage.classList.add('active'));
  }
  function hideLoading() {
    loadingPage.classList.remove('active');
    loadingPage.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => loadingPage.classList.add('hidden'), 520);
  }

  function openGameInLayer(url) {
    if (!url || !gameLayer || !gameFrame) return;
    sessionStorage.setItem('caojingLastGame', url);
    showLoading();
    app?.classList.add('game-open');
    let iframeLoaded = false, minTimePassed = false, done = false;
    const finish = () => {
      if (done || !iframeLoaded || !minTimePassed) return;
      done = true;
      gameLayer.classList.remove('hidden');
      gameLayer.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => {
        gameLayer.classList.add('active');
        window.setTimeout(hideLoading, 260);
      });
    };
    gameFrame.onload = () => { iframeLoaded = true; finish(); };
    gameFrame.src = 'about:blank';
    window.setTimeout(() => { iframeLoaded = false; gameFrame.src = url; }, 80);
    window.setTimeout(() => { minTimePassed = true; finish(); }, 1500);
    window.setTimeout(() => { if (!done) { iframeLoaded = true; minTimePassed = true; finish(); } }, 6500);
  }

  function showInfo(key, name) {
    if (!infoModal) return;
    modalTitle.textContent = name;
    modalText.textContent = infoText[key] || '这里将展示点位介绍。';
    infoModal.classList.remove('hidden');
    infoModal.setAttribute('aria-hidden', 'false');
  }
  modalClose?.addEventListener('click', () => { infoModal.classList.add('hidden'); infoModal.setAttribute('aria-hidden', 'true'); });
  infoModal?.addEventListener('click', (e) => { if (e.target === infoModal) modalClose?.click(); });

  function closeGameLayer() {
    if (!gameLayer || !gameFrame) return;
    showLoading();
    gameLayer.classList.remove('active');
    gameLayer.setAttribute('aria-hidden', 'true');
    app?.classList.remove('game-open');
    sessionStorage.removeItem('caojingLastGame');
    window.setTimeout(() => {
      gameFrame.onload = null;
      gameFrame.src = 'about:blank';
      gameLayer.classList.add('hidden');
      hideLoading();
    }, 520);
  }

  gameBackBtn?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); closeGameLayer(); setGuide(1); });

  function resetMapView() {
    spots.forEach(s => s.classList.remove('selected'));
    state.selectedSpot = null;
    state.zoom = 1;
    fitInitial();
    setGuide(1);
  }
  backMapBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    resetMapView();
    backMapBtn.classList.add('hidden');
    sessionStorage.removeItem('caojingLastGame');
    history.replaceState(null, '', location.pathname);
  });

  window.addEventListener('resize', fitInitial);
  window.addEventListener('orientationchange', () => setTimeout(fitInitial, 300));
  window.addEventListener('pageshow', () => setTimeout(fitInitial, 80));

  initSpotMeta();
  applyGameUrls();
  fitInitial();
  setGuide(0);
})();
