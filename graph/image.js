// Скопировано из GenesisTools/image.js при сборке сайта; не править здесь.
// ─────────────────────────────────────────────
//  STATE
// ─────────────────────────────────────────────
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const tooltip = document.getElementById('tooltip');

let img = null;
let imgBackground = null;   // цвет фона картинки по краю (null — фон страницы)
let offsetX = 0;
let offsetY = 0;
let scale = 1.0;
let minScale = 0.1;
let currentImageKey = '';
const imageViewStates = new Map();
// Картинка вписана (при открытии или кнопкой «Вписать») и с тех пор не увеличена и не сдвинута:
// при изменении размера окна она вписывается заново
let viewFitted = false;

let markers = [];
let showMarkers = true;   // «Подписи» на панели инструментов

// Заголовки — как подписи графа: текст в несколько строк, размер и выравнивание; координаты и размер шрифта —
// в пикселях картинки (масштабируются вместе с ней). Хранит программа (по картинке), панель шлёт весь список.
let labels = [];
let selLabel = null;          // выбранный заголовок (рамка, Delete — удалить)
let dragLabel = null;         // { l, dx, dy, moved }
let labelMenuFor = null;      // заголовок, чьё меню (ПКМ) открыто, — только он обведён рамкой
const LABEL_LH = 1.25;
// Размер шрифта — как у подписей графа: ряд размеров, «Крупнее» / «Мельче» — к соседнему, новый — последний выбранный
const LABEL_FONT_SIZES = [48, 64, 96, 128, 192, 256, 384, 512];
const LABEL_FONT_DEFAULT = 192, LABEL_FONT_MIN = 8, LABEL_FONT_MAX = 512;

let penLight = true;

let mode = 'pan';
let isPanning = false;
let isSelecting = false;
let isMovingRect = false;
let isResizing = false;
let resizeCorner = null; // 'nw'|'ne'|'sw'|'se'

let dragStartX = 0, dragStartY = 0;
// Точка нажатия левой кнопки: при перетаскивании поля dragStartX/Y идут за курсором,
// поэтому щелчок от перетаскивания отличаем по ней (сдвиг — не щелчок, объект не открывается)
let downX = 0, downY = 0, downMoved = false;
// Окно имени открывается только целевым коротким щелчком: отпущено на месте, быстро
const CLICK_MS = 400;
let downTime = 0;
let pendingMarkerClick = null;   // уголок метки нажат — щелчок по нему отправляется при отпускании
// Перенос метки за уголок: без рамки выделения и без окна объекта; метка едет сразу, положение сохраняет программа
let dragMarker = null;           // { m, dx, dy, x0, y0 }
const shortClick = (e) => !downMoved && Math.abs(e.clientX - downX) <= 4 && Math.abs(e.clientY - downY) <= 4 &&
  performance.now() - downTime <= CLICK_MS;

let selRect = null;
let moveRect = null;
let resizeRect = null;
let moveAnchorX = 0, moveAnchorY = 0;

const HANDLE_R = 6;  // радиус угловой ручки (перетаскивание)
const RESIZE_R = 6;  // половина стороны квадратика (изменение размера)

// Подписи меток — как карточки на графе: размер задан в точках картинки и растёт с ней линейно, без поправок.
// Образец — Палетка Нармера на графе (тема NP): картинка 2566×1808 в масштабе 3.7 единицы графа на точку, шрифт
// карточек 30 — то есть 30 / 3.7 точки палетки. Другие картинки — в той же доле своего размера (корень из площади),
// а множитель текста картинки (textScale, по умолчанию 1; регулировка — «A−» / «A+») увеличивает или уменьшает его.
const MARKER_FONT_REF = 30 / 3.7;
const MARKER_REF_SIZE = Math.sqrt(2566 * 1808);
const MARKER_LH = 1.35;            // высота строки — как у карточек графа
const MARKER_TEXT_W = 8;           // ширина текста — в размерах шрифта (у графа 240 при шрифте 30)
const TEXT_SCALES = [0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 2.8, 4, 5.6, 8];
let textScale = 1;

// ─────────────────────────────────────────────
//  ФОН КАРТИНКИ ПО КРАЮ
// ─────────────────────────────────────────────
// Самый частый цвет кромки картинки (полоса в 2% стороны по периметру): цвета грубо делятся на группы
// (по 16 уровней на канал), берётся самая многочисленная группа и её средний цвет — так рамка, тень
// или предмет у края не перекрашивают фон. Прозрачная кромка (больше половины точек) — без своей подложки.
function edgeColor(image) {
  try {
    const k = Math.min(1, 400 / Math.max(image.width, image.height));
    const w = Math.max(1, Math.round(image.width * k)), h = Math.max(1, Math.round(image.height * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    const band = Math.max(1, Math.round(Math.min(w, h) * 0.02));
    const groups = new Map();
    let total = 0, clear = 0;
    for (let y = 0; y < h; y++) {
      const edgeRow = y < band || y >= h - band;
      for (let x = 0; x < w; x++) {
        if (!edgeRow && x >= band && x < w - band) { x = w - band - 1; continue; }
        const i = (y * w + x) * 4;
        total++;
        if (px[i + 3] < 128) { clear++; continue; }
        const key = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | (px[i + 2] >> 4);
        const gr = groups.get(key) || { n: 0, r: 0, g: 0, b: 0 };
        gr.n++; gr.r += px[i]; gr.g += px[i + 1]; gr.b += px[i + 2];
        groups.set(key, gr);
      }
    }
    if (!total || clear * 2 > total) return null;
    let best = null;
    for (const gr of groups.values()) if (!best || gr.n > best.n) best = gr;
    if (!best) return null;
    return 'rgb(' + Math.round(best.r / best.n) + ',' + Math.round(best.g / best.n) + ',' + Math.round(best.b / best.n) + ')';
  } catch (e) {
    return null;   // картинку нельзя прочитать (чужой адрес) — фон страницы
  }
}

// ─────────────────────────────────────────────
//  RESIZE CANVAS
// ─────────────────────────────────────────────
function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  ctx.scale(dpr, dpr);
  if (typeof img !== 'undefined' && img) {
    if (viewFitted) fitToFreeArea();
  }
  redraw();
}
window.addEventListener('resize', resize);
resize();

// ─────────────────────────────────────────────
//  DRAW
// ─────────────────────────────────────────────
function redraw() {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (!img) return;
  // подложка — цвет фона картинки по её краю: картинка не выделяется прямоугольником на чужом фоне
  if (imgBackground) {
    ctx.fillStyle = imgBackground;
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  }

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  ctx.restore();

  drawOverlay();
}

function penColor() {
  return penLight ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.90)';
}
function penColorBright() {
  return penLight ? '#000' : '#fff';
}

// ─────────────────────────────────────────────
//  OVERLAY
// ─────────────────────────────────────────────
function drawOverlay() {
  if (!img) return;

  // ── markers ──────────────────────────────
  if (showMarkers && markers.length > 0) {
    const fontSize = markerFontPx();
    const lineW = Math.max(1, fontSize * 0.2);
    const tick = markerTick();

    ctx.lineWidth = lineW;
    ctx.font = fontSize + 'px Segoe UI, sans-serif';

    for (const m of markers) {
      const sx = Math.round(m.x * scale + offsetX);
      const sy = Math.round(m.y * scale + offsetY);

      const label = buildLabel(m);
      // уголок — только у объекта без подписи (у подписанного за него служит начало подписи: нажатие, перенос)
      if (!label) {
        ctx.strokeStyle = penColor();
        ctx.beginPath();
        ctx.moveTo(sx + tick, sy);
        ctx.lineTo(sx, sy);
        ctx.lineTo(sx, sy + tick);
        ctx.stroke();
      }

      if (label) {
        ctx.fillStyle = penColorBright();
        drawMultilineText(ctx, label, sx + lineW + fontSize * 0.25, sy + fontSize * 0.25, fontSize,
          fontSize * MARKER_TEXT_W, !!m.name);
      }
    }
  }

  // ── заголовки ────────────────────────────
  for (const l of labels) drawLabel(l);

  // ── selection rectangle ───────────────────
  const r = isResizing ? resizeRect : (isMovingRect ? moveRect : selRect);
  if (r) {
    drawSelectionRect(r);
  }
}

// Заголовок: жирный текст цветом пера; строки выравниваются по самой длинной (слева, по центру, справа)
function labelLines(l) { return String(l.text || '').split('\n'); }
function labelBox(l) {
  const fs = Math.max(4, (l.size || 24) * scale);
  ctx.save();
  ctx.font = 'bold ' + fs + 'px Segoe UI, sans-serif';
  const lines = labelLines(l);
  const w = Math.max(...lines.map((t) => ctx.measureText(t).width), 4);
  ctx.restore();
  return { x: l.x * scale + offsetX, y: l.y * scale + offsetY, w, h: lines.length * fs * LABEL_LH, fs, lines };
}
function drawLabel(l) {
  const b = labelBox(l);
  ctx.save();
  ctx.font = 'bold ' + b.fs + 'px Segoe UI, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = penColorBright();
  ctx.shadowColor = penLight ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = Math.max(2, b.fs * 0.15);
  b.lines.forEach((t, i) => {
    const tw = ctx.measureText(t).width;
    const dx = l.align === 'center' ? (b.w - tw) / 2 : l.align === 'right' ? b.w - tw : 0;
    ctx.fillText(t, Math.round(b.x + dx), Math.round(b.y + i * b.fs * LABEL_LH));
  });
  ctx.restore();
  if (l === labelMenuFor) {
    ctx.save();
    ctx.strokeStyle = penLight ? 'rgba(0,80,200,0.9)' : 'rgba(120,200,255,0.9)';
    ctx.setLineDash([5, 3]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x - 4, b.y - 3, b.w + 8, b.h + 6);
    ctx.restore();
  }
}
function labelAt(sx, sy) {
  for (let i = labels.length - 1; i >= 0; i--) {
    const b = labelBox(labels[i]);
    if (sx >= b.x - 4 && sx <= b.x + b.w + 4 && sy >= b.y - 3 && sy <= b.y + b.h + 3) return labels[i];
  }
  return null;
}
function sendLabels() {
  sendToHost({ type: 'labels', key: currentImageKey, labels: labels.map((l) => ({ id: l.id, text: l.text, x: Math.round(l.x),
    y: Math.round(l.y), size: Math.round(l.size), align: l.align || 'left' })) });
}

function drawSelectionRect(r) {
  const rx = Math.round(r.x * scale + offsetX);
  const ry = Math.round(r.y * scale + offsetY);
  const rw = Math.round(r.w * scale);
  const rh = Math.round(r.h * scale);

  // рамка
  ctx.strokeStyle = penLight ? 'rgba(0,80,200,0.9)' : 'rgba(120,200,255,0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.strokeRect(rx, ry, rw, rh);
  ctx.setLineDash([]);

  // заливка
  ctx.fillStyle = penLight ? 'rgba(0,80,200,0.06)' : 'rgba(120,200,255,0.08)';
  ctx.fillRect(rx, ry, rw, rh);

  // ── ручки ────────────────────────────────
  const corners = getCorners(rx, ry, rw, rh);

  // NW — круглая ручка перетаскивания
  drawCircleHandle(corners.nw.x, corners.nw.y);

  // SE — квадратная ручка изменения размера
  drawSquareHandle(corners.se.x, corners.se.y);
}

function drawCircleHandle(x, y) {
  ctx.beginPath();
  ctx.arc(x, y, HANDLE_R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,100,220,0.9)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawSquareHandle(x, y) {
  ctx.fillStyle = 'rgba(0,100,220,0.9)';
  ctx.fillRect(x - RESIZE_R, y - RESIZE_R, RESIZE_R * 2, RESIZE_R * 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - RESIZE_R, y - RESIZE_R, RESIZE_R * 2, RESIZE_R * 2);
}

// углы прямоугольника в экранных координатах
function getCorners(rx, ry, rw, rh) {
  return {
    nw: { x: rx, y: ry },
    ne: { x: rx + rw, y: ry },
    sw: { x: rx, y: ry + rh },
    se: { x: rx + rw, y: ry + rh }
  };
}

// ─────────────────────────────────────────────
//  HIT TEST HANDLES
// ─────────────────────────────────────────────
function hitCircleHandle(mx, my, r) {
  const rx = Math.round(r.x * scale + offsetX);
  const ry = Math.round(r.y * scale + offsetY);
  const rw = Math.round(r.w * scale);
  const rh = Math.round(r.h * scale);
  const c = getCorners(rx, ry, rw, rh);
  const d = Math.hypot(mx - c.nw.x, my - c.nw.y);
  return d <= HANDLE_R + 4 ? 'nw' : null;
}

function hitSquareHandle(mx, my, r) {
  const rx = Math.round(r.x * scale + offsetX);
  const ry = Math.round(r.y * scale + offsetY);
  const rw = Math.round(r.w * scale);
  const rh = Math.round(r.h * scale);
  const c = getCorners(rx, ry, rw, rh);
  const se = c.se;
  if (mx >= se.x - RESIZE_R - 4 && mx <= se.x + RESIZE_R + 4 &&
    my >= se.y - RESIZE_R - 4 && my <= se.y + RESIZE_R + 4) {
    return 'se';
  }
  return null;
}

// ─────────────────────────────────────────────
//  LABELS / TEXT
// ─────────────────────────────────────────────
// Подпись: имя, под ним — смысл (поле описания имени — то же, что смысл карточки имени на графе), без скобок
function buildLabel(m) {
  let s = m.name || '';
  if (m.desc) s += '\n' + m.desc;
  return s.trim();
}

// Подпись маркера: строки (перенос по словам в maxW). Первая строка — имя (поле «имя» и перевод) — на лёгкой
// полупрозрачной подложке, описание под ним — без неё. Подложка противоположна цвету пера: под тёмным текстом
// светлая, под светлым — тёмная.
function drawMultilineText(ctx, text, x, y, fontSize, maxW, hasName = true) {
  const rows = [];
  const lh = fontSize * MARKER_LH;
  let dy = fontSize;
  let line0 = hasName;   // строки из первой строки подписи — имя (без имени подложки нет)
  for (const line of text.split('\n')) {
    if (!line.trim()) { dy += fontSize * 0.5; continue; }
    let row = '';
    for (const w of line.split(' ')) {
      const test = row ? row + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && row) {
        rows.push({ text: row, dy, name: line0 });
        dy += lh;
        row = w;
      } else {
        row = test;
      }
    }
    if (row) { rows.push({ text: row, dy, name: line0 }); dy += lh; }
    line0 = false;
  }
  if (!rows.length) return;

  const named = rows.filter((r) => r.name);
  if (!named.length) {
    for (const row of rows) ctx.fillText(row.text, Math.round(x), Math.round(y + row.dy));
    return;
  }
  const padX = fontSize * 0.35;
  const padY = fontSize * 0.2;
  const w = Math.max(...named.map((r) => ctx.measureText(r.text).width));
  const top = y + named[0].dy - fontSize * 0.85 - padY;
  const bottom = y + named[named.length - 1].dy + fontSize * 0.25 + padY;
  const bx = Math.round(x - padX);
  const by = Math.round(top);
  const bw = Math.round(w + 2 * padX);
  const bh = Math.round(bottom - top);
  const r = Math.min(fontSize * 0.5, bh / 2);

  const textColor = ctx.fillStyle;
  ctx.save();
  ctx.fillStyle = penLight ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, r);
  else ctx.rect(bx, by, bw, bh);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = textColor;
  for (const row of rows) ctx.fillText(row.text, Math.round(x), Math.round(y + row.dy));
}

// ─────────────────────────────────────────────
//  COORDINATE HELPERS
// ─────────────────────────────────────────────
function toImg(sx, sy) {
  return { x: (sx - offsetX) / scale, y: (sy - offsetY) / scale };
}

// ─────────────────────────────────────────────
//  MOUSE EVENTS
// ─────────────────────────────────────────────
canvas.addEventListener('mousedown', e => {
  if (e.button === 1) return;

  const p = toImg(e.clientX, e.clientY);
  if (e.button === 0) {
    downX = e.clientX;
    downY = e.clientY;
    downMoved = false;
    downTime = performance.now();
    pendingMarkerClick = null;
  }

  // заголовок: левая кнопка — выбрать и перетаскивать
  if (e.button === 0) {
    const hl = labelAt(e.clientX, e.clientY);
    if (hl) {
      selLabel = hl;
      dragLabel = { l: hl, dx: p.x - hl.x, dy: p.y - hl.y, moved: false };
      redraw();
      return;
    }
    if (selLabel) { selLabel = null; redraw(); }
  }

  if (e.button === 2) {
    const ml = labelAt(e.clientX, e.clientY);
    if (ml) {
      e.preventDefault();
      selLabel = ml;
      redraw();
      ui.labelMenu(ml, e.clientX, e.clientY);
      return;
    }
    isSelecting = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    selRect = { x: p.x, y: p.y, w: 0, h: 0 };
    e.preventDefault();
    return;
  }

  // ── клик на уголок маркера → показать прямоугольник ──
  if (showMarkers && markers.length > 0) {
    const tick = markerTick();
    for (const m of markers) {
      const sx = Math.round(m.x * scale + offsetX);
      const sy = Math.round(m.y * scale + offsetY);
      if (e.clientX >= sx - 4 && e.clientX <= sx + tick + 4 &&
        e.clientY >= sy - 4 && e.clientY <= sy + tick + 4) {
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        // окно имени — при отпускании, если это короткий щелчок (не начало перетаскивания)
        pendingMarkerClick = { x: Math.round(m.x + 1), y: Math.round(m.y + 1) };
        // рамка выделения — этого объекта (открыт), если стоит на его месте
        const sel = !!selRect && Math.abs(selRect.x - m.x) < 1 && Math.abs(selRect.y - m.y) < 1 &&
          Math.abs(selRect.w - m.w) < 1 && Math.abs(selRect.h - m.h) < 1;
        dragMarker = { m, dx: p.x - m.x, dy: p.y - m.y, x0: m.x, y0: m.y, sel };
        return;
      }
    }
  }

  // Left button — сначала проверяем ручки
  if (selRect) {

    // квадратик SE — изменение размера
    const resizeHit = hitSquareHandle(e.clientX, e.clientY, selRect);
    if (resizeHit) {
      isResizing = true;
      resizeCorner = resizeHit;
      resizeRect = { ...selRect };
      dragStartX = e.clientX;  // ← уже есть
      dragStartY = e.clientY;  // ← уже есть
      return;
    }

    // круг NW — перетаскивание
    const moveHit = hitCircleHandle(e.clientX, e.clientY, selRect);
    if (moveHit) {
      isMovingRect = true;
      moveRect = { ...selRect };
      moveAnchorX = p.x - selRect.x;
      moveAnchorY = p.y - selRect.y;
      dragStartX = e.clientX;  // ← добавить
      dragStartY = e.clientY;  // ← добавить
      return;
    }
  }

  // pan
  isPanning = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  selRect = null;  // ← добавить
  canvas.classList.add('dragging');

  // нажатие в пустое место (нет объекта под курсором) — закрыть карточку открытого объекта
  if (!findSmallestMarkerAt(p.x, p.y)) ui.closeOpenObject();
});

canvas.addEventListener('mousemove', e => {

  if (dragLabel) {
    const p = toImg(e.clientX, e.clientY);
    if (Math.abs(e.clientX - downX) > 3 || Math.abs(e.clientY - downY) > 3) dragLabel.moved = true;
    if (dragLabel.moved) {
      dragLabel.l.x = p.x - dragLabel.dx;
      dragLabel.l.y = p.y - dragLabel.dy;
      redraw();
    }
    canvas.style.cursor = 'move';
    return;
  }

  if (isSelecting) {
    const p = toImg(e.clientX, e.clientY);
    selRect.w = p.x - selRect.x;
    selRect.h = p.y - selRect.y;
    redraw();
    return;
  }

  if (isResizing) {
    const p = toImg(e.clientX, e.clientY);
    // SE угол — меняем ширину и высоту
    resizeRect.w = Math.max(4, p.x - resizeRect.x);
    resizeRect.h = Math.max(4, p.y - resizeRect.y);
    redraw();
    return;
  }

  if (dragMarker) {
    if (Math.abs(e.clientX - downX) > 4 || Math.abs(e.clientY - downY) > 4) downMoved = true;
    if (downMoved) {
      const p = toImg(e.clientX, e.clientY);
      dragMarker.m.x = p.x - dragMarker.dx;
      dragMarker.m.y = p.y - dragMarker.dy;
      // рамка открытого объекта едет вместе с его меткой
      if (dragMarker.sel && selRect) { selRect.x = dragMarker.m.x; selRect.y = dragMarker.m.y; }
      redraw();
    }
    canvas.style.cursor = 'move';
    return;
  }

  if (isMovingRect) {
    if (Math.abs(e.clientX - downX) > 4 || Math.abs(e.clientY - downY) > 4) downMoved = true;
    const p = toImg(e.clientX, e.clientY);
    moveRect.x = p.x - moveAnchorX;
    moveRect.y = p.y - moveAnchorY;
    redraw();
    return;
  }

  if (isPanning) {
    if (!downMoved && (Math.abs(e.clientX - downX) > 4 || Math.abs(e.clientY - downY) > 4)) {
      downMoved = true;
      ui.closeOpenObject();   // картинку двигают — окно имени закрывается
    }
    if (e.clientX !== dragStartX || e.clientY !== dragStartY) viewFitted = false;
    offsetX += e.clientX - dragStartX;
    offsetY += e.clientY - dragStartY;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    selRect = null;
    saveCurrentView();
    redraw();
    return;
  }

  // ── курсор — одно место, приоритет сверху вниз ──
  let cursor = 'crosshair'; // по умолчанию

  if (selRect) {
    if (hitSquareHandle(e.clientX, e.clientY, selRect)) {
      cursor = 'nwse-resize';
    } else if (hitCircleHandle(e.clientX, e.clientY, selRect)) {
      cursor = 'move';
    }
  }

  if (cursor === 'crosshair' && labelAt(e.clientX, e.clientY)) cursor = 'move';

  if (cursor === 'crosshair' && showMarkers && markers.length > 0) {
    const tick = markerTick();
    for (const m of markers) {
      const sx = Math.round(m.x * scale + offsetX);
      const sy = Math.round(m.y * scale + offsetY);
      if (e.clientX >= sx - 4 && e.clientX <= sx + tick + 4 &&
        e.clientY >= sy - 4 && e.clientY <= sy + tick + 4) {
        cursor = 'pointer';
        break;
      }
    }
  }

  canvas.style.cursor = cursor;


  // tooltip
  if (!showMarkers && markers.length > 0) {
    const p = toImg(e.clientX, e.clientY);
    const hit = findSmallestMarkerAt(p.x, p.y);
    if (hit) {
      tooltip.style.display = 'block';
      tooltip.style.left = (e.clientX + 14) + 'px';
      tooltip.style.top = (e.clientY + 14) + 'px';
      tooltip.textContent = buildLabel(hit);
    } else {
      tooltip.style.display = 'none';
    }
  } else {
    tooltip.style.display = 'none';
  }
});

canvas.addEventListener('mouseup', e => {

  if (dragLabel) {
    if (dragLabel.moved) sendLabels();
    dragLabel = null;
    return;
  }

  if (e.button === 2 && isSelecting) {
    isSelecting = false;
    if (!selRect || Math.abs(selRect.w) < 3 || Math.abs(selRect.h) < 3) {
      selRect = null;
      redraw();
      return;
    }
    const r = normaliseRect(selRect);
    selRect = r;
    redraw();
    sendToHost({
      type: 'selection', x: Math.round(r.x), y: Math.round(r.y),
      w: Math.round(r.w), h: Math.round(r.h)
    });
    return;
  }

  if (isResizing) {
    isResizing = false;
    selRect = normaliseRect({ ...resizeRect });
    resizeRect = null;
    redraw();
    sendToHost({
      type: 'selectionResized', x: Math.round(selRect.x), y: Math.round(selRect.y),
      w: Math.round(selRect.w), h: Math.round(selRect.h)
    });
    return;
  }

  if (dragMarker) {
    const dm = dragMarker
    dragMarker = null
    const clickAt = pendingMarkerClick
    pendingMarkerClick = null
    if (!downMoved) {
      // короткий щелчок по уголку — окно объекта
      if (clickAt && e.button === 0 && shortClick(e)) sendToHost({ type: 'click', x: clickAt.x, y: clickAt.y })
      return
    }
    // вместе с местом — вырезка (картинка якоря объекта переписывается)
    const mr = { x: Math.round(dm.m.x), y: Math.round(dm.m.y), w: Math.round(dm.m.w), h: Math.round(dm.m.h) }
    sendToHost({ type: 'markerMoved', id: dm.m.id, x: mr.x, y: mr.y, w: mr.w, h: mr.h, image: cropJpegBase64(mr) })
    return
  }

  if (isMovingRect) {
    isMovingRect = false;
    const clickAt = pendingMarkerClick;
    pendingMarkerClick = null;
    // короткий щелчок по уголку метки — открыть её окно; рамку при этом не двигали
    if (clickAt && e.button === 0 && shortClick(e)) {
      moveRect = null;
      redraw();
      sendToHost({ type: 'click', x: clickAt.x, y: clickAt.y });
      return;
    }
    selRect = { ...moveRect };
    moveRect = null;
    redraw();
    const r = normaliseRect(selRect);
    sendToHost({
      type: 'selectionMoved', x: Math.round(r.x), y: Math.round(r.y),
      w: Math.round(r.w), h: Math.round(r.h)
    });
    return;
  }

  if (isPanning) {
    isPanning = false;
    canvas.classList.remove('dragging');
    return;
  }
});

canvas.addEventListener('click', e => {
  if (e.button !== 0) return;
  // поле перетаскивали или держали долго — это не щелчок по объекту
  if (!shortClick(e)) return;
  if (Math.abs(e.clientX - dragStartX) > 4 || Math.abs(e.clientY - dragStartY) > 4) return;

  if (labelAt(e.clientX, e.clientY)) return;   // заголовок — свои действия (выбор, перенос, двойное нажатие)

  // не трогаем selRect если кликнули на ручки или внутрь прямоугольника
  if (selRect) {
    if (hitCircleHandle(e.clientX, e.clientY, selRect)) return;
    if (hitSquareHandle(e.clientX, e.clientY, selRect)) return;
    const rx = Math.round(selRect.x * scale + offsetX);
    const ry = Math.round(selRect.y * scale + offsetY);
    const rw = Math.round(selRect.w * scale);
    const rh = Math.round(selRect.h * scale);
    if (e.clientX >= rx && e.clientX <= rx + rw &&
      e.clientY >= ry && e.clientY <= ry + rh) return;
  }

  // не отправляем click если кликнули на уголок маркера — mousedown уже обработал
  if (showMarkers && markers.length > 0) {
    const tick = markerTick();
    for (const m of markers) {
      const sx = Math.round(m.x * scale + offsetX);
      const sy = Math.round(m.y * scale + offsetY);
      if (e.clientX >= sx - 4 && e.clientX <= sx + tick + 4 &&
        e.clientY >= sy - 4 && e.clientY <= sy + tick + 4) {
        return;
      }
    }
  }

  const p = toImg(e.clientX, e.clientY);
  redraw();
  sendToHost({ type: 'click', x: Math.round(p.x), y: Math.round(p.y) });
});

// scroll wheel zoom
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.35 : 1 / 1.35;
  const newScale = Math.max(minScale, Math.min(5.0, scale * factor));

  const cx = e.clientX;
  const cy = e.clientY;
  const imgX = (cx - offsetX) / scale;
  const imgY = (cy - offsetY) / scale;

  scale = newScale;
  offsetX = cx - imgX * scale;
  offsetY = cy - imgY * scale;
  viewFitted = false;

  selRect = null;
  saveCurrentView();
  redraw();
  sendToHost({ type: 'scaleChanged', scale });
}, { passive: false });

canvas.addEventListener('contextmenu', e => e.preventDefault());

// двойное нажатие по заголовку — правка
canvas.addEventListener('dblclick', e => {
  const l = labelAt(e.clientX, e.clientY);
  if (l) ui.editLabel(l);
});

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function normaliseRect(r) {
  return {
    x: r.w < 0 ? r.x + r.w : r.x,
    y: r.h < 0 ? r.y + r.h : r.y,
    w: Math.abs(r.w),
    h: Math.abs(r.h)
  };
}

function findSmallestMarkerAt(ix, iy) {
  let best = null, bestArea = Infinity;
  for (const m of markers) {
    if (ix >= m.x && ix <= m.x + m.w && iy >= m.y && iy <= m.y + m.h) {
      const a = m.w * m.h;
      if (a < bestArea) { bestArea = a; best = m; }
    }
  }
  return best;
}

function getFitScaleFor(width, height) {
  if (!width || !height) return 1;
  return Math.min(canvas.width / width, canvas.height / height) * 0.35;
}

// Шрифт подписей меток на экране: в точках картинки — доля её размера (как на графе у Палетки Нармера) с множителем
// текста картинки; на экране — линейно с увеличением
function markerFontPx() {
  if (!img) return 0;
  return MARKER_FONT_REF * textScale * Math.sqrt(img.width * img.height) / MARKER_REF_SIZE * scale;
}

// Уголок метки — от размера подписи, но не меньше 8 точек экрана (чтобы попадать мышью) и не больше 30
function markerTick() {
  return Math.max(8, Math.min(30, 1.5 * markerFontPx()));
}

function saveCurrentView() {
  if (!currentImageKey || !img) return;
  imageViewStates.set(currentImageKey, { scale, offsetX, offsetY, fitted: viewFitted });
}

function restoreViewOrFit(imageKey, fitScale) {
  const saved = imageKey ? imageViewStates.get(imageKey) : null;

  if (saved && !saved.fitted && Number.isFinite(saved.scale) &&
    Number.isFinite(saved.offsetX) &&
    Number.isFinite(saved.offsetY)) {
    scale = Math.max(minScale, Math.min(5.0, saved.scale));
    offsetX = saved.offsetX;
    offsetY = saved.offsetY;
    viewFitted = false;
    return;
  }

  fitToFreeArea();
}

// Свободное поле — между списком картинок, панелью инструментов и карточкой — и масштаб, вписывающий в него картинку
function freeAreaFit() {
  if (!img) return null;
  const list = document.getElementById('ip-list');
  const card = document.getElementById('ip-card');
  const left = list ? list.getBoundingClientRect().right + 16 : 16;
  const tools = document.getElementById('ip-tools');
  const toolsLeft = tools ? tools.getBoundingClientRect().left : window.innerWidth;
  const cardLeft = card && !card.classList.contains('hidden') ? card.getBoundingClientRect().left : window.innerWidth;
  const right = window.innerWidth - Math.min(toolsLeft, cardLeft) + 16;
  const top = 16, bottom = 52;
  const w = Math.max(100, window.innerWidth - left - right);
  const h = Math.max(100, window.innerHeight - top - bottom);
  return { left, top, w, h, scale: Math.min(w / img.width, h / img.height) };
}

// Вписать картинку в свободное поле
function fitToFreeArea() {
  const f = freeAreaFit();
  if (!f) return;
  scale = Math.max(minScale, Math.min(5.0, f.scale));
  offsetX = f.left + (f.w - img.width * scale) / 2;
  offsetY = f.top + (f.h - img.height * scale) / 2;
  viewFitted = true;
}

// ─────────────────────────────────────────────
//  HOST ↔ JS API
// ─────────────────────────────────────────────
// Вырезка прямоугольника картинки (в её пикселях) — JPEG base64 без префикса; картинки нет — пусто
function cropJpegBase64(r) {
  if (!img || !r || !(r.w > 0) || !(r.h > 0)) return '';
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.w));
  c.height = Math.max(1, Math.round(r.h));
  c.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  const s = c.toDataURL('image/jpeg', 0.92);
  return s.slice(s.indexOf('base64,') + 7);
}

function sendToHost(obj) {
  ui.onSend(obj);
  if (window.chrome && window.chrome.webview) {
    window.chrome.webview.postMessage(JSON.stringify(obj));
  }
}

window.handleCommand = function (cmd) {
  switch (cmd.type) {

    case 'loadImage': {
      saveCurrentView();
      const imageKey = cmd.imageKey || '';
      labels = (cmd.labels || []).map((l) => ({ id: l.id, text: l.text || '', x: +l.x || 0, y: +l.y || 0, size: +l.size || 24, align: l.align || 'left' }));
      selLabel = null;
      const i = new Image();
      i.onload = () => {
        img = i;
        imgBackground = edgeColor(i);
        document.body.style.background = imgBackground || '';
        currentImageKey = imageKey;
        const fitScale = getFitScaleFor(img.width, img.height);
        minScale = fitScale * (0.2 / 0.35);
        textScale = +cmd.textScale > 0 ? +cmd.textScale : 1;
        ui.setTextScale(textScale);
        restoreViewOrFit(currentImageKey, fitScale);
        selRect = null;
        redraw();
      };
      i.src = cmd.url || ('data:' + cmd.mime + ';base64,' + cmd.base64);
      if (window.ipSetSubtheme) window.ipSetSubtheme(cmd.subtheme);
      break;
    }

    case 'subtheme':
      if (window.ipSetSubtheme) window.ipSetSubtheme(cmd.value);
      break;

    case 'setMarkers':
      markers = cmd.markers || [];
      redraw();
      break;

    case 'showMarkers':
      showMarkers = !!cmd.value;
      redraw();
      break;

    case 'setPenLight':
      penLight = !!cmd.value;
      redraw();
      break;

    case 'setMode':
      mode = cmd.mode;
      canvas.className = 'mode-' + mode;
      break;

    case 'setSelection':
      selRect = { x: cmd.x, y: cmd.y, w: cmd.w, h: cmd.h };
      redraw();
      break;

    case 'clearSelection':
      selRect = null;
      redraw();
      break;

    case 'invalidate':
      redraw();
      break;

    default:
      ui.command(cmd);
  }
};

// ─────────────────────────────────────────────
//  ПАНЕЛЬ: список картинок, инструменты, карточка объекта
//  Всё управление — здесь, в стиле графа (плавающие панели поверх картинки);
//  программа только хранит данные: картинки, namesSet, якоря.
// ─────────────────────────────────────────────
const ui = (() => {
  const css = `
  .ip-float { position: fixed; z-index: 20; background: rgba(37,37,38,0.94); color: #e0e0e0;
    border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.5);
    backdrop-filter: blur(10px); font: 13px 'Segoe UI', sans-serif; }
  .ip-float * { box-sizing: border-box; }
  .ip-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid rgba(255,255,255,0.07);
    font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #9a9aa3; }
  .ip-head .grow { flex: 1; }
  .ip-btn { font: inherit; font-size: 12.5px; color: #ddd; background: #333; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 5px; padding: 4px 10px; cursor: pointer; }
  .ip-btn:hover { border-color: #6ec6ff; color: #fff; }
  .ip-btn.on { background: rgba(110,198,255,0.16); border-color: #6ec6ff; color: #fff; }
  .ip-btn.primary { background: #2e7d4f; border-color: #3a9463; color: #fff; font-weight: 600; }
  .ip-btn.primary:hover { background: #37935d; color: #fff; }
  .ip-btn.danger:hover { border-color: #e06a5f; color: #ffb0a8; }
  .ip-btn.armed { background: rgba(224,106,95,0.22); border-color: #e06a5f; color: #ffd0cb; }
  .ip-btn:disabled { opacity: .4; cursor: default; border-color: rgba(255,255,255,0.12); color: #ddd; }
  .ip-icon { width: 26px; height: 24px; padding: 0; display: inline-grid; place-items: center; font-size: 14px; line-height: 1; }

  #ip-list { left: 12px; top: 12px; bottom: 12px; width: 230px; display: flex; flex-direction: column; }
  #ip-list.collapsed { bottom: auto; width: auto; }
  #ip-list.collapsed .ip-search, #ip-list.collapsed .ip-items, #ip-list.collapsed .ip-toggles { display: none; }
  .ip-toggles { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 10px 2px; }
  .ip-toggles .ip-btn { flex: 1; }
  #ip-list.collapsed .ip-head { border-bottom: 0; }
  .ip-search { margin: 8px 10px 6px; }
  .ip-search input, .ip-field input, .ip-field textarea {
    width: 100%; font: inherit; color: #eee; background: #1f1f22; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 5px; padding: 5px 8px; outline: none; }
  .ip-search input:focus, .ip-field input:focus, .ip-field textarea:focus { border-color: #6ec6ff; }
  .ip-items { flex: 1; overflow-y: auto; padding: 2px 6px 8px; scrollbar-width: thin; scrollbar-color: #444 transparent; }
  .ip-item { display: block; width: 100%; text-align: left; font: inherit; color: #bbb; background: none; border: 0;
    border-radius: 5px; padding: 5px 8px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ip-item:hover { background: rgba(255,255,255,0.05); color: #fff; }
  .ip-item.on { background: rgba(110,198,255,0.12); color: #fff; box-shadow: inset 3px 0 0 #6ec6ff; }


  /* кнопки — колонкой справа, как у графа: цветные, белый жирный текст, тень */
  #ip-tools { position: fixed; z-index: 20; right: 12px; top: 12px; display: flex; flex-direction: column; align-items: stretch; gap: 8px; width: 90px; }   /* ширина постоянная: смена подписи кнопки её не меняет */
  .ip-gbtn { height: 28px; min-width: 64px; padding: 0 12px; border: 0; border-radius: 6px; color: #fff;
    font: bold 14px 'Segoe UI', sans-serif; cursor: pointer; box-shadow: 0 0 6px rgba(0,0,0,0.35); white-space: nowrap; }
  .ip-tsrow { display: flex; gap: 2px; height: 24px; }
  .ip-tsrow button { border: 0; border-radius: 5px; color: #fff; background: #3d5a80; font: bold 12px 'Segoe UI', sans-serif;
    cursor: pointer; box-shadow: 0 0 6px rgba(0,0,0,0.35); padding: 0; }
  .ip-tsrow button:hover { filter: brightness(1.18); }
  .ip-tsbtn { width: 24px; }
  .ip-tsval { flex: 1; background: #2e3f55 !important; font-weight: 600 !important; }
  .ip-gbtn.on { box-shadow: 0 0 6px rgba(0,0,0,0.35), inset 0 0 0 2px rgba(255,255,255,0.55); }
  #ip-ldlg { left: 50%; top: 18vh; transform: translateX(-50%); width: 420px; padding: 12px; display: none; z-index: 40; }
  #ip-ldlg textarea { width: 100%; min-height: 90px; font: inherit; color: #eee; background: #1f1f22; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 5px; padding: 6px 8px; outline: none; resize: vertical; }
  #ip-ldlg .row { display: flex; align-items: center; gap: 6px; margin-top: 8px; color: #9a9aa3; font-size: 12px; }
  #ip-ldlg .row input { width: 64px; font: inherit; color: #eee; background: #1f1f22; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 5px; padding: 3px 6px; }
  #ip-ldlg .grow { flex: 1; }
  #ip-lmenu { display: none; z-index: 45; min-width: 170px; padding: 4px; }
  .ip-mi { display: block; width: 100%; text-align: left; font: inherit; color: #ddd; background: none; border: 0; border-radius: 4px;
    padding: 4px 10px; cursor: pointer; white-space: pre; }
  .ip-mi:hover { background: rgba(255,255,255,0.08); color: #fff; }
  .ip-mi.danger:hover { color: #ffb0a8; }
  .ip-mi.current { background: #33433a; color: #b9d8c5; font-weight: 600; }   /* текущий размер — как в меню графа */
  .ip-msep { height: 1px; background: rgba(255,255,255,0.1); margin: 4px 2px; }
  #ip-ldlg .ip-btn { white-space: nowrap; }
  #ip-card.hidden { display: none; }
  #ip-card .ip-close { border: 0; background: none; color: #9a9aa3; width: 24px; height: 22px; padding: 0; margin-right: -4px;
    font-size: 18px; line-height: 1; border-radius: 4px; cursor: pointer; }
  #ip-card .ip-close:hover { background: rgba(255,255,255,0.08); color: #fff; }
  #ip-card { right: 12px; top: 12px; width: 320px; max-height: calc(100vh - 24px); display: flex; flex-direction: column; }
  #ip-card .ip-body { padding: 10px 12px 12px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #444 transparent; }
  #ip-card .ip-idchip { font: 600 11px/1 'Segoe UI', sans-serif; letter-spacing: .02em; text-transform: none; color: #9cdcfe;
    border: 1px solid rgba(156,220,254,0.35); border-radius: 4px; padding: 3px 6px; }
  .ip-hint { color: #8d8d95; line-height: 1.5; font-size: 12.5px; }
  .ip-preview { display: none; margin: 0 0 10px; border-radius: 6px; overflow: hidden; background: #111;
    border: 1px solid rgba(255,255,255,0.08); text-align: center; }
  /* вырезка — постоянной высоты: картинка вписывается в неё с сохранением пропорций */
  .ip-preview img { display: block; width: 100%; height: 120px; object-fit: contain; margin: 0 auto; }
  .ip-field { margin: 0 0 8px; }
  .ip-field label { display: block; font-size: 11px; color: #8d8d95; margin: 0 0 3px; letter-spacing: .03em; }
  .ip-field textarea { resize: vertical; min-height: 54px; line-height: 1.4; }
  .ip-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .ip-actions .grow { flex: 1; }
  .ip-status { margin-top: 8px; font-size: 12px; color: #8fd19e; min-height: 16px; }
  .ip-status.err { color: #ff9b91; }
  #ip-toast { left: 50%; bottom: 52px; transform: translateX(-50%); padding: 8px 14px; display: none; z-index: 30; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v)
      else if (v !== undefined && v !== null) n.setAttribute(k, v)
    }
    for (const k of kids) n.append(k)
    return n
  }

  // ── список картинок ──────────────────────
  let items = []
  let current = -1
  const listItems = el('div', { class: 'ip-items' })
  const search = el('input', { type: 'search', placeholder: 'Поиск картинки', oninput: () => renderList() })
  const count = el('span', { class: 'grow' }, 'Картинки')
  const collapse = el('button', { class: 'ip-btn ip-icon', title: 'Свернуть список', onclick: () => {
    list.classList.toggle('collapsed')
    collapse.textContent = list.classList.contains('collapsed') ? '›' : '‹'
  } }, '‹')
  const list = el('div', { id: 'ip-list', class: 'ip-float' },
    el('div', { class: 'ip-head' }, count, collapse),
    el('div', { class: 'ip-search' }, search),
    listItems)
  function renderList() {
    const q = search.value.trim().toLowerCase()
    listItems.replaceChildren(...items.map((name, i) => ({ name, i })).filter((x) => !q || x.name.toLowerCase().includes(q))
      .map(({ name, i }) => el('button', { class: 'ip-item' + (i === current ? ' on' : ''), title: name,
        onclick: () => { if (i !== current) sendToHost({ type: 'selectImage', index: i }) } }, name)))
    count.textContent = 'Картинки · ' + items.length
    listItems.querySelector('.ip-item.on')?.scrollIntoView({ block: 'nearest' })
  }

  // ── переключатели (в левом блоке) ──
  const gbtn = (label, color, title, onclick) => {
    const b = el('button', { class: 'ip-gbtn', title, onclick }, label)
    b.style.background = color
    b.addEventListener('mouseenter', () => { b.style.filter = 'brightness(1.18)' })
    b.addEventListener('mouseleave', () => { b.style.filter = '' })
    return b
  }
  const btnLabels = gbtn('Captions', '#3d5a80', 'Показать подписи меток на картинке', () => {
    showMarkers = !showMarkers
    btnLabels.classList.toggle('on', showMarkers)
    redraw()
  })
  btnLabels.classList.add('on')
  let inverse = false
  const btnInverse = gbtn('Invert', '#4a4a58', 'Инвертировать цвет подписей', () => {
    inverse = !inverse
    btnInverse.classList.toggle('on', inverse)
    sendToHost({ type: 'inverse', value: inverse })
  })
  const btnLabel = gbtn('Label', '#3f5566', 'Новый заголовок на картинке (двойное нажатие по заголовку — правка, перетаскивание — перенос)',
    () => newLabel())
  // Картинка уже подтема — кнопка так и подписана и ведёт на главную страницу (её карточка там)
  let isSubtheme = false
  const btnSub = gbtn('Subtheme', '#3f5f55', 'Сделать текущую картинку подтемой — карточкой на графе тем GTools',
    () => sendToHost({ type: isSubtheme ? 'openSubtheme' : 'makeSubtheme' }))
  window.ipSetSubtheme = (on) => {
    isSubtheme = !!on
    btnSub.textContent = 'Subtheme'   // подтема — только рамкой (класс on)
    btnSub.classList.toggle('on', isSubtheme)
    btnSub.title = isSubtheme ? 'Картинка уже подтема: её карточка — на главной странице (нажатие откроет её)'
      : 'Сделать текущую картинку подтемой — карточкой на графе тем GTools'
  }
  // Размер подписей меток этой картинки: множитель к образцу (1 — как Палетка Нармера на графе); хранит программа
  const fmtScale = (v) => '×' + (Math.round(v * 100) / 100).toString().replace('.', ',')
  const tsVal = el('button', { class: 'ip-tsval', title: 'Размер подписей этой картинки (нажатие — 1, как Палетка Нармера на графе)',
    onclick: () => setTs(1) }, fmtScale(1))
  function setTs(v) {
    textScale = v
    tsVal.textContent = fmtScale(v)
    sendToHost({ type: 'textScale', key: currentImageKey, value: v })
    redraw()
  }
  function stepTs(dir) {
    const next = dir > 0 ? (TEXT_SCALES.find((v) => v > textScale + 1e-6) ?? textScale)
      : ([...TEXT_SCALES].reverse().find((v) => v < textScale - 1e-6) ?? textScale)
    if (next !== textScale) setTs(next)
  }
  const tsRow = el('div', { class: 'ip-tsrow' },
    el('button', { class: 'ip-tsbtn', title: 'Подписи меток мельче (для этой картинки)', onclick: () => stepTs(-1) }, 'A−'),
    tsVal,
    el('button', { class: 'ip-tsbtn', title: 'Подписи меток крупнее (для этой картинки)', onclick: () => stepTs(1) }, 'A+'))
  const tools = el('div', { id: 'ip-tools' }, btnLabel, btnLabels, tsRow, btnInverse, btnSub)

  // ── заголовки: окно правки (как у графа: Enter — OK, Shift+Enter — новая строка) ──
  const LAST_SIZE_KEY = 'gt.image.labelFontSize'
  const lastSize = () => { try { return +localStorage.getItem(LAST_SIZE_KEY) || 0 } catch (e) { return 0 } }
  function setLabelSize(l, size) {
    l.size = Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, Math.round(size)))
    try { localStorage.setItem(LAST_SIZE_KEY, String(l.size)) } catch (e) { /* не запомнится */ }
    sendLabels()
    redraw()
  }
  function stepLabelSize(l, dir) {
    const cur = l.size || LABEL_FONT_DEFAULT
    const next = dir > 0 ? (LABEL_FONT_SIZES.find((sz) => sz > cur) ?? Math.round(cur * 1.25))
      : ([...LABEL_FONT_SIZES].reverse().find((sz) => sz < cur) ?? Math.round(cur / 1.25))
    setLabelSize(l, next)
  }
  // меню заголовка по ПКМ — как у подписи графа
  const lmenu = el('div', { id: 'ip-lmenu', class: 'ip-float' })
  function hideLabelMenu() { if (lmenu.style.display !== 'none') { lmenu.style.display = 'none'; labelMenuFor = null; redraw() } }
  function labelMenu(l, x, y) {
    labelMenuFor = l
    redraw()
    // текущий размер — ближайший из ряда (у заголовка с размером вне ряда — ближайший к нему)
    const size = l.size || LABEL_FONT_DEFAULT
    const cur = LABEL_FONT_SIZES.reduce((a, b) => Math.abs(b - size) < Math.abs(a - size) ? b : a)
    const items = [['✎ Текст…', () => openLd(l, false)], null, ['+ Крупнее', () => stepLabelSize(l, 1)], ['− Мельче', () => stepLabelSize(l, -1)]]
    LABEL_FONT_SIZES.forEach((sz) => items.push([(sz === cur ? '✓ ' : '    ') + 'Шрифт ' + sz, () => setLabelSize(l, sz), false, sz === cur]))
    items.push(null, ['✕ Удалить', () => { labels = labels.filter((x) => x !== l); if (selLabel === l) selLabel = null; sendLabels(); redraw() }, true])
    lmenu.replaceChildren(...items.map((it) => it ? el('button', { class: 'ip-mi' + (it[2] ? ' danger' : '') + (it[3] ? ' current' : ''), onclick: () => { hideLabelMenu(); it[1]() } }, it[0])
      : el('div', { class: 'ip-msep' })))
    lmenu.style.display = 'block'
    lmenu.style.left = Math.min(x, window.innerWidth - lmenu.offsetWidth - 8) + 'px'
    lmenu.style.top = Math.min(y, window.innerHeight - lmenu.offsetHeight - 8) + 'px'
  }
  window.addEventListener('mousedown', (e) => { if (!lmenu.contains(e.target)) hideLabelMenu() }, true)
  const ldText = el('textarea', { spellcheck: 'false' })
  let ldAlign = 'left', ldLabel = null, ldNew = false
  // выравнивание — значками (строки разной длины), как у подписи графа
  const ALIGN_ICON = {
    left: '<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2h12M2 5.5h8M2 9h12M2 12.5h7"/></svg>',
    center: '<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2h12M4 5.5h8M2 9h12M4.5 12.5h7"/></svg>',
    right: '<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2h12M6 5.5h8M2 9h12M7 12.5h7"/></svg>'
  }
  const alignBtns = ['left', 'center', 'right'].map((a) => {
    const b = el('button', { class: 'ip-btn ip-icon', title: { left: 'Слева', center: 'По центру', right: 'Справа' }[a],
      onclick: () => { ldAlign = a; markAlign() } })
    b.innerHTML = ALIGN_ICON[a]
    return b
  })
  alignBtns.forEach((b, i) => { b.dataset.a = ['left', 'center', 'right'][i] })
  const markAlign = () => alignBtns.forEach((b) => b.classList.toggle('on', b.dataset.a === ldAlign))
  const ldDel = el('button', { class: 'ip-btn danger', onclick: () => {
    if (ldLabel && !ldNew) { labels = labels.filter((x) => x !== ldLabel); if (selLabel === ldLabel) selLabel = null; sendLabels(); redraw() }
    closeLd()
  } }, 'Удалить')
  const ldOk = el('button', { class: 'ip-btn primary', onclick: () => commitLd() }, 'OK')
  const ldCancel = el('button', { class: 'ip-btn', onclick: () => closeLd() }, 'Отмена')
  const ldlg = el('div', { id: 'ip-ldlg', class: 'ip-float' },
    el('div', { class: 'ip-head', style: 'margin:-12px -12px 10px' }, el('span', { class: 'grow' }, 'Заголовок')),
    ldText,
    el('div', { class: 'row' }, el('span', {}, 'Выравнивание'), ...alignBtns),
    el('div', { class: 'row' }, el('span', {}, 'Shift+Enter — новая строка'), el('span', { class: 'grow' }), ldDel, ldCancel, ldOk))
  ldText.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitLd() }
    else if (e.key === 'Escape') { e.preventDefault(); closeLd() }
    e.stopPropagation()
  })
  function openLd(l, isNew) {
    ldLabel = l; ldNew = isNew
    ldText.value = l.text || ''
    ldAlign = l.align || 'left'
    markAlign()
    ldDel.style.display = isNew ? 'none' : ''
    ldlg.style.display = 'block'
    ldText.focus()
  }
  function closeLd() { ldlg.style.display = 'none'; ldLabel = null }
  function commitLd() {
    const l = ldLabel
    if (!l) return
    const text = ldText.value.replace(/\s+$/, '')
    if (!text.trim()) { if (!ldNew) labels = labels.filter((x) => x !== l); closeLd(); sendLabels(); redraw(); return }
    l.text = text
    l.align = ldAlign
    if (ldNew) labels.push(l)
    selLabel = l
    closeLd()
    sendLabels()
    redraw()
  }
  // новый заголовок — в середине видимой части картинки; размер — последний выбранный (доля высоты картинки)
  function newLabel() {
    if (!img) return
    const c = toImg(window.innerWidth / 2, window.innerHeight / 3)
    const size = lastSize() || LABEL_FONT_DEFAULT
    openLd({ id: 'L' + Date.now().toString(36), text: '', x: c.x, y: c.y, size, align: 'left' }, true)
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' && selLabel && ldlg.style.display !== 'block' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
      labels = labels.filter((x) => x !== selLabel)
      selLabel = null
      sendLabels()
      redraw()
    }
  })

  // Короткое сообщение внизу (ответы программы, когда карточка объекта закрыта)
  const toastEl = el('div', { id: 'ip-toast', class: 'ip-float' })
  let toastT = null
  function toast(text) {
    toastEl.textContent = text || ''
    toastEl.style.display = 'block'
    clearTimeout(toastT)
    toastT = setTimeout(() => { toastEl.style.display = 'none' }, 3500)
  }

  // ── карточка объекта ─────────────────────
  let obj = null          // { id, isNew }
  const idChip = el('span', { class: 'ip-idchip' })
  const cardTitle = el('span', { class: 'grow' }, 'Объект')
  const previewImg = el('img', { alt: '' })
  const preview = el('div', { class: 'ip-preview' }, previewImg)
  const field = (label, input) => el('div', { class: 'ip-field' }, el('label', {}, label), input)
  const fName = el('input', { type: 'text' })
  // «Смысл» — поле описания имени: на графе оно же — смысл карточки имени (перевод имени здесь не правится)
  const fMeaning = el('textarea', { rows: '8' })
  const status = el('div', { class: 'ip-status' })
  const btnSave = el('button', { class: 'ip-btn primary', title: 'Сохранить (Ctrl+S)', onclick: () => save() }, 'Сохранить')
  let delArmed = null
  const btnDel = el('button', { class: 'ip-btn danger', title: 'Удалить объект', onclick: () => {
    if (!obj || !obj.id) return
    if (!delArmed) {
      btnDel.classList.add('armed')
      btnDel.textContent = 'Точно удалить?'
      delArmed = setTimeout(disarm, 3000)
      return
    }
    disarm()
    sendToHost({ type: 'delete', id: obj.id })
  } }, 'Удалить')
  function disarm() {
    clearTimeout(delArmed)
    delArmed = null
    btnDel.classList.remove('armed')
    btnDel.textContent = 'Удалить'
  }
  const btnAnchor = el('button', { class: 'ip-btn', title: 'Сделать объект якорем графа (картинка — вырезка)', onclick: () => {
    if (!obj || !obj.id) return
    sendToHost({ type: 'addAnchor', id: obj.id, image: previewJpeg() })
  } }, '⚓ Якорь')
  const btnUnanchor = el('button', { class: 'ip-btn danger', title: 'Убрать якорь графа', onclick: () => {
    if (obj && obj.id) sendToHost({ type: 'removeAnchor', id: obj.id })
  } }, 'Убрать якорь')
  const form = el('div', {},
    preview,
    field('Имя', fName), field('Смысл', fMeaning),
    el('div', { class: 'ip-actions' }, btnSave, btnAnchor, btnUnanchor, el('span', { class: 'grow' }), btnDel),
    status)
  const btnClose = el('button', { class: 'ip-close', title: 'Закрыть (Esc)', 'aria-label': 'Закрыть', onclick: () => closeCard() }, '×')
  const card = el('div', { id: 'ip-card', class: 'ip-float hidden' },
    el('div', { class: 'ip-head' }, cardTitle, idChip, btnClose),
    el('div', { class: 'ip-body' }, form))

  document.body.append(list, tools, card, toastEl, ldlg, lmenu)
  // карточка объекта — под колонкой кнопок
  function placeCard() {
    const top = tools.getBoundingClientRect().bottom + 12
    card.style.top = top + 'px'
    card.style.maxHeight = 'calc(100vh - ' + Math.round(top + 12) + 'px)'
  }
  placeCard()
  window.addEventListener('resize', placeCard)

  function setCard(o, data = {}) {
    obj = o
    disarm()
    card.classList.toggle('hidden', !o)
    idChip.style.display = o && o.id ? '' : 'none'
    idChip.textContent = o && o.id ? o.id : ''
    cardTitle.textContent = !o ? 'Объект' : o.id ? 'Объект' : 'Новый объект'
    fName.value = data.name || ''
    fMeaning.value = data.description || ''
    btnDel.disabled = !(o && o.id)
    btnAnchor.style.display = o && o.id && !data.hasAnchor ? '' : 'none'
    btnUnanchor.style.display = o && o.id && data.hasAnchor ? '' : 'none'
  }
  setCard(null)

  // Вырезка: картинка-якорь, если она уже есть, иначе — прямоугольник с картинки
  let previewFromHost = false
  function showPreview(rect, hostBase64) {
    previewFromHost = !!hostBase64
    if (hostBase64) previewImg.src = 'data:image/jpeg;base64,' + hostBase64
    else if (rect && img && rect.w > 0 && rect.h > 0) previewImg.src = crop(rect)
    else { preview.style.display = 'none'; return }
    preview.style.display = 'block'
  }
  function crop(r) {
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(r.w))
    c.height = Math.max(1, Math.round(r.h))
    c.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.92)
  }
  function previewJpeg() {
    const src = previewImg.getAttribute('src') || ''
    const i = src.indexOf('base64,')
    return i >= 0 ? src.slice(i + 7) : ''
  }

  function save() {
    if (!obj) return
    sendToHost({ type: 'save', id: obj.id || '', name: fName.value, description: fMeaning.value })
  }
  // Закрыть карточку: кнопка «×» или Esc — карточка и рамка выделения убираются
  function closeCard() {
    if (card.classList.contains('hidden')) return
    setCard(null)
    preview.style.display = 'none'
    setStatus('')
    selRect = null
    redraw()
  }

  window.addEventListener('keydown', (e) => {
    if (ldlg.style.display === 'block') return
    if (e.key === 'Escape' && !card.classList.contains('hidden')) {
      e.preventDefault()
      closeCard()
      return
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'ы' || e.code === 'KeyS')) {
      e.preventDefault()
      save()
    }
  })

  function setStatus(text, err) {
    status.textContent = text || ''
    status.classList.toggle('err', !!err)
  }

  return {
    editLabel(l) { selLabel = l; redraw(); openLd(l, false) },
    labelMenu(l, x, y) { labelMenu(l, x, y) },
    setTextScale(v) { tsVal.textContent = fmtScale(v) },
    // Нажатие в пустое место поля закрывает карточку открытого объекта. Карточку нового, ещё не
    // сохранённого объекта (выделение правой кнопкой) не трогаем — иначе пропадёт набранное.
    closeOpenObject() {
      if (obj && obj.id) closeCard()
    },
    // сообщения рисования: новое выделение — новый объект; сдвиг и размер — та же вырезка заново
    onSend(m) {
      if (m.type === 'selection') {
        setCard({ id: '' })
        setStatus('')
        showPreview(m)
      } else if ((m.type === 'selectionMoved' || m.type === 'selectionResized') && obj && obj.id) {
        // рамка открытого объекта: новое место и размер сохраняются сразу, вырезка — в картинку якоря
        showPreview(m)
        sendToHost({ type: 'objectRect', id: obj.id, x: m.x, y: m.y, w: m.w, h: m.h, image: cropJpegBase64(m) })
      } else if ((m.type === 'selectionMoved' || m.type === 'selectionResized') && !previewFromHost) {
        showPreview(m)
      } else if (m.type === 'markerMoved' && obj && obj.id === m.id) {
        showPreview(m)
      }
    },
    command(cmd) {
      switch (cmd.type) {
        case 'setImages':
          items = cmd.items || []
          current = cmd.current ?? -1
          renderList()
          break
        case 'showObject':
          setCard({ id: cmd.id }, cmd)
          setStatus('')
          showPreview({ x: cmd.x, y: cmd.y, w: cmd.w, h: cmd.h }, cmd.anchorImage)
          // рамка объекта с ручками: круг — перенос, квадрат — размер
          if (cmd.w > 0 && cmd.h > 0) { selRect = { x: cmd.x, y: cmd.y, w: cmd.w, h: cmd.h }; redraw() }
          break
        case 'clearObject':
          setCard(null)
          preview.style.display = 'none'
          break
        case 'saved':
          // сохранено — окно объекта закрывается (без сообщения)
          closeCard()
          break
        case 'deleted':
          setCard(null)
          preview.style.display = 'none'
          setStatus('')
          break
        case 'anchorState':
          btnAnchor.style.display = obj && obj.id && !cmd.has ? '' : 'none'
          btnUnanchor.style.display = obj && obj.id && cmd.has ? '' : 'none'
          if (cmd.text) setStatus(cmd.text, cmd.error)
          break
        case 'status':
          setStatus(cmd.text, cmd.error)
          break
        case 'toast':
          toast(cmd.text)
          break
        case 'setInverse':
          inverse = !!cmd.value
          btnInverse.classList.toggle('on', inverse)
          break
      }
    },
  }
})()

window.addEventListener('load', () => {
  sendToHost({ type: 'ready' });
});
