// Скопировано из GenesisTools/gtools.js при сборке сайта; не править здесь.
// GTools: граф всех тем программы (как первая страница веб-версии) и страница темы типа «Страница».
// Программа (GTools.vb) присылает gtInit({themes, types, topics, icons, current}) и gtStatus({text, error});
// страница отвечает сообщениями ready, open, pin, create, delete, move, resize, resetSize, resetLayout, rename, editImage, clearImage, spacesInit, spaceSave, spaceDelete, labelSave, labelDelete, storySave, storyDelete, saveAll, openWeb, abbr. Режим «Страница» — если задан window.GT_PAGE.
(function () {
  const post = (m) => window.chrome && window.chrome.webview && window.chrome.webview.postMessage(JSON.stringify(m))
  // своя вкладка темы (как ThemeHasTab программы): у системных — всегда, у своих — по настройке, без неё — по типу
  const themeHasTab = (t) => !!t && (t.builtin || (t.hasTab != null ? !!t.hasTab : t.type !== 'graph'))
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const baseCss = `
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; overflow: hidden; background: #1e1e1e; color: #e0e0e0; font: 13px 'Segoe UI', sans-serif; }
  .gt-float { position: fixed; z-index: 20; background: rgba(37,37,38,0.94); border: 1px solid rgba(255,255,255,0.08);
    border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.5); backdrop-filter: blur(10px); }
  .gt-btn { font: inherit; font-size: 12.5px; color: #ddd; background: #333; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 5px; padding: 5px 12px; cursor: pointer; }
  .gt-btn:hover { border-color: #6ec6ff; color: #fff; }
  .gt-btn.primary { background: #2e7d4f; border-color: #3a9463; color: #fff; font-weight: 600; }
  .gt-btn.primary:hover { background: #37935d; }
  input.gt-in, select.gt-in, textarea.gt-in { font: inherit; color: #eee; background: #1f1f22; border: 1px solid rgba(255,255,255,0.12);
    border-radius: 5px; padding: 6px 8px; outline: none; width: 100%; }
  .gt-in:focus { border-color: #6ec6ff; }
  #gt-toast { left: 50%; bottom: 20px; transform: translateX(-50%); padding: 8px 14px; display: none; }
  #gt-toast.err { border-color: rgba(224,106,95,0.6); color: #ffc2bb; }
  `
  const style = document.createElement('style')
  style.textContent = baseCss
  document.head.appendChild(style)

  const toastEl = document.createElement('div')
  toastEl.id = 'gt-toast'
  toastEl.className = 'gt-float'
  document.body.appendChild(toastEl)
  let toastT = null
  function toast(text, err) {
    toastEl.textContent = text || ''
    toastEl.classList.toggle('err', !!err)
    toastEl.style.display = 'block'
    clearTimeout(toastT)
    toastT = setTimeout(() => { toastEl.style.display = 'none' }, 4000)
  }
  window.gtStatus = (m) => toast(m && m.text, m && m.error)

  if (window.GT_PAGE) return pageMode(window.GT_PAGE)
  graphMode()

  // ═══════════════════════════════════════════════════════════════ граф тем
  function graphMode() {
    const CARD_W = 210, CARD_H = 232, PIC_H = 118, GX = 22, GY = 22, PAD = 24, HEAD = 30, BETWEEN = 90
    // размер карточки меняется уголком; подпись снизу постоянной высоты, картинка — всё остальное
    const BODY_H = CARD_H - PIC_H, MIN_W = 150, MIN_H = BODY_H + 50, MAX_W = 720, MAX_H = 640
    const sizeOf = (t) => ({ w: Number.isFinite(t.w) ? t.w : CARD_W, h: Number.isFinite(t.h) ? t.h : CARD_H })
    const GROUPS = { 1: 'Основа', 2: 'Корпуса', 3: 'Другие темы', 4: 'Уточняется', 0: 'Служебные' }
    const GROUPS_EN = { 1: 'Core', 2: 'Corpora', 3: 'Other themes', 4: 'To be defined', 0: 'Service' }
    const TYPE_LABELS = {
      images: 'картинки', page: 'страница', graph: 'граф', 'text-corpus': 'корпус по главам', interlinear: 'подстрочник',
      'page-corpus': 'страницы корпуса', 'entity-list': 'список', 'compare-table': 'таблица', tool: 'инструмент',
    }
    const TYPE_LABELS_EN = {
      images: 'images', page: 'page', graph: 'graph', 'text-corpus': 'corpus by chapters', interlinear: 'interlinear',
      'page-corpus': 'corpus pages', 'entity-list': 'list', 'compare-table': 'table', tool: 'tool',
    }
    // Два языка карточек: русское — основное поле (title, text), английское — titleEn, textEn; без перевода — русское.
    // Язык — язык интерфейса программы (переключатель RU | EN слева вверху, как на вкладке «Система»)
    // язык — своя переменная, объявленная раньше всего, что строится при загрузке (подсказка «?»): data объявлена ниже
    let uiLang = 'ru'
    const isEn = () => uiLang === 'en'
    const loc = (o, f) => (o && ((isEn() && o[f + 'En']) || o[f])) || ''
    // надписи интерфейса: T(рус, англ) — для того, что строится при показе (меню, сообщения, подсказки карточек);
    // постоянные элементы — data-en (текст), data-en-ph (подсказка в поле), data-en-title (всплывающая подсказка):
    // applyStaticLang переписывает их при смене языка
    const T = (ru, en) => (isEn() ? en : ru)
    function applyStaticLang() {
      document.querySelectorAll('[data-en]').forEach((el) => {
        if (el.dataset.ru == null) el.dataset.ru = el.textContent
        el.textContent = isEn() ? el.dataset.en : el.dataset.ru
      })
      document.querySelectorAll('[data-en-ph]').forEach((el) => {
        if (el.dataset.ruPh == null) el.dataset.ruPh = el.placeholder
        el.placeholder = isEn() ? el.dataset.enPh : el.dataset.ruPh
      })
      document.querySelectorAll('[data-en-title]').forEach((el) => {
        if (el.dataset.ruTitle == null) el.dataset.ruTitle = el.title
        el.title = isEn() ? el.dataset.enTitle : el.dataset.ruTitle
      })
      if (typeof renderHelp === 'function') renderHelp()
    }
    function setLoc(o, f, v) {
      if (isEn()) {
        o[f + 'En'] = v
        if (!o[f]) o[f] = v      // новое, созданное в английском режиме, — и русское пока то же
      } else o[f] = v
    }
    // Кадры topics.png — те же, что у иконок тем на графе (graph.js, TOPICS_SPRITE)
    const SPRITE = { url: '../graph/topics.png', y: 319, h: 93, frames: [
      [31, 78], [138, 96], [276, 103], [417, 100], [543, 138], [710, 107], [842, 112], [989, 88], [1111, 118], [1248, 146],
      [1423, 88], [1548, 98], [1672, 86], [1773, 111], [1897, 78], [1998, 65], [2082, 74]] }
    const sprite = new Image()
    sprite.onload = () => drawIcons()
    sprite.src = SPRITE.url

    document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
    #gt-canvas { position: fixed; inset: 0; cursor: grab; background-color: #1e1e1e;
      background-image: radial-gradient(circle, rgba(255,255,255,0.09) 1px, transparent 1.3px); background-size: 26px 26px; }
    #gt-canvas.drag { cursor: grabbing; }
    #gt-world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
    .gt-space { position: absolute; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; background: rgba(45,45,48,0.5); cursor: move; }
    .gt-space.moving { border-color: rgba(110,198,255,0.6); }
    .gt-space-head { position: absolute; left: 0; right: 0; top: 0; height: 30px; padding: 0 16px; display: flex; align-items: center;
      font: 600 11px/1 'Segoe UI', sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #8d8d95; cursor: move;
      border-radius: 12px 12px 0 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gt-space-head:hover { background: rgba(255,255,255,0.04); color: #cfcfd4; }
    .gt-srs { position: absolute; right: 0; bottom: 0; width: 18px; height: 18px; cursor: nwse-resize; opacity: 0;
      background: linear-gradient(135deg, transparent 50%, rgba(110,198,255,0.7) 50%, rgba(110,198,255,0.7) 58%, transparent 58%,
        transparent 70%, rgba(110,198,255,0.7) 70%, rgba(110,198,255,0.7) 78%, transparent 78%); }
    .gt-space:hover .gt-srs, .gt-space.moving .gt-srs { opacity: 1; }
    #gt-menu button:disabled { opacity: .4; cursor: default; background: none; }
    #gt-edges { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
    #gt-edges path { fill: none; stroke: rgba(255,255,255,0.14); stroke-width: 1.4; }
    #gt-edges path.sub { stroke: rgba(156,220,254,0.5); stroke-dasharray: 5 4; }
    #gt-edges path.on { stroke: #6ec6ff; stroke-width: 2; }
    #gt-edges path.dim { opacity: .3; }
    .gt-card { position: absolute; z-index: 1; display: flex; flex-direction: column;
      background: #252526; border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; overflow: hidden; cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.35); user-select: none; transition: border-color .12s, opacity .12s; }
    .gt-card:hover, .gt-card.sel { border-color: #6ec6ff; }
    .gt-card.moving { cursor: grabbing; z-index: 5; box-shadow: 0 12px 28px rgba(0,0,0,0.6); transition: none; }
    .gt-card.cur { box-shadow: 0 0 0 2px rgba(110,198,255,0.75), 0 2px 8px rgba(0,0,0,0.35); }
    .gt-card.dim { opacity: .4; }
    .gt-card.sub { background: #222226; border-style: dashed; }
    .gt-pic { position: relative; flex: 1 1 auto; min-height: 40px; background: #1c1c1f; border-bottom: 1px solid rgba(255,255,255,0.06); }
    .gt-pic canvas { display: block; width: 100%; height: 100%; }
    .gt-abbr { position: absolute; top: 5px; left: 5px; max-width: calc(100% - 10px); padding: 2px 7px; border-radius: 4px;
      background: rgba(20,20,22,0.75); color: #9cdcfe; font: 600 13px/18px 'Segoe UI', sans-serif; white-space: nowrap; overflow: hidden;
      text-overflow: ellipsis; backdrop-filter: blur(4px); }
    .gt-body { flex: none; height: ${BODY_H}px; padding: 7px 10px 7px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .gt-rs { position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; cursor: nwse-resize; z-index: 3; opacity: 0;
      background: linear-gradient(135deg, transparent 50%, rgba(110,198,255,0.8) 50%, rgba(110,198,255,0.8) 58%, transparent 58%,
        transparent 70%, rgba(110,198,255,0.8) 70%, rgba(110,198,255,0.8) 78%, transparent 78%); }
    .gt-card:hover .gt-rs, .gt-card.resizing .gt-rs { opacity: 1; }
    .gt-card.resizing { z-index: 5; transition: none; border-color: #6ec6ff; }
    .gt-card.big { z-index: 2; }                 /* увеличенная карточка — поверх соседних */
    .gt-card:hover { z-index: 4; }
    .gt-title { font: 600 28px/1.15 'Segoe UI', sans-serif; color: #eee; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .gt-meta { margin-top: auto; font-size: 19px; color: #8d8d95; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    /* кнопки — как у графа (graph.js, drawUiBtn / SAVE_BTN): 64×28, скругление 6, жирный 14px, белый текст */
    .gt-ui { position: fixed; z-index: 20; height: 28px; width: 64px; padding: 0; border: 0; border-radius: 6px; cursor: pointer;
      color: #fff; font: bold 14px/28px 'Segoe UI', sans-serif; text-align: center; box-shadow: 0 0 6px rgba(0,0,0,0.35); }
    .gt-lang { position: fixed; z-index: 20; display: flex; height: 28px; border-radius: 6px; overflow: hidden; box-shadow: 0 0 6px rgba(0,0,0,0.35); }
    .gt-lang button { width: 38px; height: 28px; padding: 0; border: 0; cursor: pointer; background: #333338; color: #9a9aa3;
      font: bold 13px/28px 'Segoe UI', sans-serif; }
    .gt-lang button + button { border-left: 1px solid #1e1e1e; }
    .gt-lang button:hover { color: #fff; background: #44444b; }
    .gt-lang button.on { background: #3f5566; color: #fff; }
    #gt-find { right: 84px; display: none; padding: 6px; width: 280px; }
    #gt-find .gt-in { padding: 4px 8px; }
    #gt-labels .gt-label { position: absolute; z-index: 6; font-family: 'Segoe UI', sans-serif; font-weight: bold; line-height: 1.15;
      color: #e6e6e6; white-space: pre; cursor: move; user-select: none; border-radius: 4px; }
    #gt-labels .gt-label:hover, #gt-labels .gt-label.sel { outline: 1px dashed rgba(110,198,255,0.6); outline-offset: 4px; }
    #gt-labels .gt-label.empty { color: #6a6a72; }
    .gt-story { position: absolute; z-index: 3; background: #243544; border: 1.5px solid transparent; border-radius: 10px; padding: 10px 12px 12px;
      box-shadow: 0 0 6px rgba(0,0,0,0.4); cursor: move; user-select: none; }
    .gt-story:hover { border-color: rgba(110,198,255,0.5); z-index: 4; }
    .gt-story.sel { border-color: #fff; }
    /* выделенный блок (как на графе): правая кнопка по полю — рамка, Shift+нажатие — добавить или убрать */
    .gt-card.msel, .gt-story.msel { box-shadow: 0 0 0 2px #6ec6ff, 0 2px 8px rgba(0,0,0,0.35); }
    #gt-labels .gt-label.msel { outline: 2px solid #6ec6ff; outline-offset: 4px; }
    .gt-selrect { position: absolute; border: 1px dashed #6ec6ff; background: rgba(110,198,255,0.08); pointer-events: none; z-index: 50; }
    .gt-story.moving { z-index: 5; box-shadow: 0 12px 28px rgba(0,0,0,0.6); }
    .gt-story-t { font: 600 15px/1.25 'Segoe UI', sans-serif; color: #eee; margin-bottom: 4px; overflow-wrap: anywhere; }
    .gt-story-x { font-size: 13px; line-height: 1.45; color: #c9d4de; white-space: pre-wrap; overflow-wrap: anywhere; }
    .gt-story-x:empty::before { content: 'new story'; color: #7890a4; }
    .gt-story .gt-rs { width: 12px; height: 100%; top: 0; bottom: 0; cursor: ew-resize; background: none; }
    .gt-story .gt-rs::after { content: ""; position: absolute; right: 3px; top: 50%; width: 3px; height: 26px; margin-top: -13px;
      border-radius: 2px; background: rgba(110,198,255,0.8); }
    .gt-story:hover .gt-rs, .gt-story.resizing .gt-rs { opacity: 1; }
    #gt-dlg textarea.gt-in { min-height: 130px; resize: vertical; line-height: 1.45; }
    #gt-tools { right: 12px; bottom: 12px; display: flex; flex-direction: column; overflow: hidden; }
    #gt-tools button { border: 0; border-radius: 0; background: transparent; width: 34px; height: 32px; color: #ccc; font-size: 16px; cursor: pointer; }
    #gt-tools button + button { border-top: 1px solid rgba(255,255,255,0.07); }
    #gt-tools button:hover { background: rgba(255,255,255,0.06); color: #fff; }
    /* подсказка — кнопкой «?» в углу; список действий — при наведении или нажатии */
    #gt-help { left: 12px; bottom: 12px; width: 30px; height: 30px; padding: 0; border-radius: 50%; cursor: help;
      display: grid; place-items: center; font: 600 15px 'Segoe UI', sans-serif; color: #8d8d95; user-select: none; }
    #gt-help:hover, #gt-help.open { color: #e6e6e6; border-color: rgba(110,198,255,0.5); }
    #gt-help-pop { position: fixed; left: 12px; bottom: 50px; max-width: 420px; padding: 8px 12px; display: none; z-index: 21;
      font-size: 12px; line-height: 1.6; color: #b8b8be; }
    #gt-help-pop div { white-space: nowrap; }
    #gt-help-pop b { color: #e0e0e0; font-weight: 600; }
    #gt-help:hover + #gt-help-pop, #gt-help.open + #gt-help-pop { display: block; }
    /* логотипы компаний, поддержавших проект: неподвижно внизу слева, рядом с «?» (поверх графа, как кнопки) */
    #gt-sponsors { left: 52px; bottom: 12px; display: flex; align-items: center; gap: 10px; padding: 4px 10px; height: 30px;
      box-sizing: border-box; user-select: none; }
    #gt-sponsors .cap { font: 11px 'Segoe UI', sans-serif; color: #8d8d95; white-space: nowrap; }
    #gt-sponsors a, #gt-sponsors span.logo { display: flex; align-items: center; height: 22px; opacity: 0.8; }
    #gt-sponsors a:hover { opacity: 1; }
    #gt-sponsors img, #gt-sponsors svg { height: 22px; width: auto; display: block; }
    #gt-menu { position: fixed; z-index: 60; display: none; min-width: 190px; padding: 4px; }
    #gt-menu button { display: block; width: 100%; text-align: left; font: inherit; color: #ddd; background: none; border: 0;
      border-radius: 5px; padding: 6px 10px; cursor: pointer; }
    #gt-menu button:hover { background: rgba(110,198,255,0.14); color: #fff; }
    #gt-menu button.danger:hover { background: rgba(224,106,95,0.18); color: #ffc2bb; }
    #gt-menu .sep { height: 1px; margin: 4px 6px; background: rgba(255,255,255,0.08); }
    #gt-dlg-ov { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,0.45); display: none; place-items: start center; padding-top: 12vh; }
    #gt-dlg { position: relative; width: min(460px, calc(100vw - 32px)); padding: 16px 18px 18px; }
    #gt-dlg h2 { margin: 0 0 14px; font: 600 16px/1.3 'Segoe UI', sans-serif; }
    #gt-dlg label { display: block; font-size: 11px; color: #8d8d95; margin: 10px 0 4px; letter-spacing: .03em; }
    #gt-dlg .row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
    #gt-dlg .note { font-size: 12px; color: #8d8d95; margin-top: 6px; line-height: 1.45; }
    ` }))

    const canvasEl = document.createElement('div')
    canvasEl.id = 'gt-canvas'
    const world = document.createElement('div')
    world.id = 'gt-world'
    const groupsEl = document.createElement('div')
    const svgNS = 'http://www.w3.org/2000/svg'
    const edgesEl = document.createElementNS(svgNS, 'svg')
    edgesEl.id = 'gt-edges'
    const cardsEl = document.createElement('div')
    const labelsEl = document.createElement('div')
    labelsEl.id = 'gt-labels'
    const storiesEl = document.createElement('div')
    world.append(groupsEl, edgesEl, storiesEl, cardsEl, labelsEl)   // подписи — поверх всего полотна, как на графе
    canvasEl.appendChild(world)
    document.body.appendChild(canvasEl)

    // ── кнопки — те же и там же, что у графа: справа сверху столбиком Save, Story, Space, Label, Search, Theme;
    //    слева сверху — переход на граф и Web ──
    const UI = { w: 64, h: 28, margin: 12, gap: 8 }
    // на сайте (GT_WEB_HOST, public/gtools-host) — просмотр: без правки тем, подложек, подписей, историй и без запуска
    // веб-версии; меню ПКМ нет, тема открывается нажатием
    const WEB = !!window.GT_WEB_HOST
    const uiBtns = []
    function uiBtn(label, fill, fillHover, title, place, onClick) {
      const b = document.createElement('button')
      b.className = 'gt-ui'
      b.textContent = label
      // подсказка — строка или [рус, англ]
      if (Array.isArray(title)) { b.title = title[0]; b.dataset.enTitle = title[1] } else b.title = title
      b.style.background = fill
      b.onmouseenter = () => { b.style.background = fillHover }
      b.onmouseleave = () => { b.style.background = fill }
      Object.assign(b.style, place)
      b.addEventListener('click', onClick)
      document.body.appendChild(b)
      uiBtns.push(b)
      return b
    }
    const stackTop = (i) => (UI.margin + i * (UI.h + UI.gap)) + 'px'
    const right = { right: UI.margin + 'px' }
    if (!WEB) uiBtn('Save', '#2e7d4f', '#4a9e6b', ['Сохранить всё: подложки, подписи, истории и места карточек', 'Save all: spaces, labels, stories and card positions'], { ...right, top: stackTop(0) }, () => saveAll())
    const storyBtn = WEB ? null : uiBtn('Story', '#3d5a80', '#4a6d99', ['Новая история — карточка с заголовком и текстом', 'New story — a card with a title and text'], { ...right, top: stackTop(1) }, () => addStory())
    if (!WEB) uiBtn('Space', '#4a4a58', '#5c5c6c', ['Новая подложка — область с подписью; карточки кладутся на неё', 'New space — a captioned area; cards are placed on it'], { ...right, top: stackTop(2) }, () => addSpace())
    if (!WEB) uiBtn('Label', '#3f5f55', '#4f7468', ['Новая подпись — крупный текст на поле', 'New label — large text on the field'], { ...right, top: stackTop(3) }, () => addLabel())
    const searchBtn = uiBtn('Search', '#3f5566', '#4c677b', ['Поиск темы', 'Find a theme'], { ...right, top: stackTop(WEB ? 0 : 4) }, () => toggleFind())
    if (!WEB) uiBtn('Theme', '#5a3d6e', '#6e4c86', ['Новая тема — со своей папкой и вкладкой', 'New theme — with its own folder and tab'], { ...right, top: stackTop(5) }, () => openDialog())
    const graphBtn = uiBtn('Graph', '#5a3d6e', '#6e4c86', 'Открыть граф', { left: UI.margin + 'px', top: UI.margin + 'px', width: '104px' }, () => post({ type: 'open', id: 'graph' }))
    if (!WEB) uiBtn('Web', '#2a5578', '#35689a', ['Запустить веб-версию', 'Start the web version'], { left: (UI.margin + 104 + 8) + 'px', top: UI.margin + 'px' }, () => post({ type: 'openWeb' }))
    // язык карточек и интерфейса: RU | EN (на сайте — язык сайта)
    const langBox = document.createElement('div')
    langBox.className = 'gt-lang'
    langBox.style.left = (UI.margin + 104 + 8 + (WEB ? 0 : UI.w + 8)) + 'px'
    langBox.style.top = UI.margin + 'px'
    langBox.innerHTML = '<button data-l="ru" title="Русский">RU</button><button data-l="en" title="English">EN</button>'
    langBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-l]')
      if (!b || b.dataset.l === (isEn() ? 'en' : 'ru')) return
      data.lang = uiLang = b.dataset.l
      showLang()
      build()
      post({ type: 'lang', v: data.lang })
    })
    document.body.appendChild(langBox)
    function showLang() {
      langBox.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('on', b.dataset.l === (isEn() ? 'en' : 'ru')))
      graphBtn.textContent = 'Graph'
      graphBtn.title = isEn() ? 'Open the graph' : 'Открыть граф'
      applyStaticLang()
    }

    // поиск — поле слева от кнопки Search
    const find = document.createElement('div')
    find.id = 'gt-find'
    find.className = 'gt-float'
    find.style.top = (UI.margin + 4 * (UI.h + UI.gap) - 6) + 'px'
    find.innerHTML = '<input class="gt-in" type="search" placeholder="Поиск темы · Enter — к первой" data-en-ph="Find a theme · Enter — to the first">'
    document.body.appendChild(find)
    const search = find.querySelector('input')
    search.addEventListener('input', () => applyHighlight())
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); search.value = ''; applyHighlight(); toggleFind(false) }
      if (e.key === 'Enter') { e.preventDefault(); focusFirstHit() }
    })
    function toggleFind(on) {
      const show = on ?? find.style.display !== 'block'
      find.style.display = show ? 'block' : 'none'
      if (show) { search.focus(); search.select() }
    }
    function focusFirstHit() {
      const el = cardsEl.querySelector('.gt-card:not(.dim)')
      const n = el && nodes.get(el.dataset.id)
      if (!n || !search.value.trim()) return
      view.x = innerWidth / 2 - (n.x + n.w / 2) * view.k
      view.y = innerHeight / 2 - (n.y + n.h / 2) * view.k
      userView = true
      applyView()
      selected = n.t.id
      applyHighlight()
    }

    const tools = document.createElement('div')
    tools.id = 'gt-tools'
    tools.className = 'gt-float'
    tools.innerHTML = '<button title="Крупнее" data-en-title="Zoom in">+</button><button title="Мельче" data-en-title="Zoom out">−</button>' +
      '<button title="Показать всё" data-en-title="Show all">⤢</button>' +
      '<button title="Разложить карточки по умолчанию (сбросить перемещения)" data-en-title="Default card layout (reset moves)">⟲</button>'
    document.body.appendChild(tools)
    const [bIn, bOut, bFit, bReset] = tools.querySelectorAll('button')
    bIn.onclick = () => zoomAt(innerWidth / 2, innerHeight / 2, 1.25)
    bOut.onclick = () => zoomAt(innerWidth / 2, innerHeight / 2, 0.8)
    bFit.onclick = () => fit()
    let resetArmed = null
    bReset.onclick = () => {
      if (!resetArmed) {
        toast(T('Нажмите ⟲ ещё раз, чтобы разложить карточки по умолчанию', 'Press ⟲ again to restore the default card layout'))
        resetArmed = setTimeout(() => { resetArmed = null }, 3000)
        return
      }
      clearTimeout(resetArmed)
      resetArmed = null
      post({ type: 'resetLayout' })
    }

    // Подсказка: кнопка «?»; список действий всплывает при наведении (нажатие — закрепить)
    const help = document.createElement('div')
    help.id = 'gt-help'
    help.className = 'gt-float'
    help.textContent = '?'
    help.title = ''
    const helpPop = document.createElement('div')
    helpPop.id = 'gt-help-pop'
    helpPop.className = 'gt-float'
    function renderHelp() {
      helpPop.innerHTML = (isEn() ? [
        ['Double click', 'open a theme, edit a label or a story'],
        ['Drag', 'move; on the field — pan'],
        ['Right click', 'menu'],
        ['Right-drag on the field', 'select a block'],
        ['Shift + click', 'add to or remove from the block'],
        ['Delete', 'delete a label or a story'],
        ['Wheel', 'zoom'],
      ] : [
        ['Двойное нажатие', 'открыть тему, изменить подпись или историю'],
        ['Перетаскивание', 'переставить; по полю — сдвиг'],
        ['ПКМ', 'меню'],
        ['Протянуть ПКМ по полю', 'выделить блок'],
        ['Shift + нажатие', 'в блок или из блока'],
        ['Delete', 'удалить подпись или историю'],
        ['Колесо', 'масштаб'],
      ]).map(([k, v]) => '<div><b>' + esc(k) + '</b> — ' + esc(v) + '</div>').join('')
    }
    renderHelp()
    document.body.appendChild(help)
    document.body.appendChild(helpPop)

    // Логотипы компаний, поддержавших проект: { name, src (картинка) или svg, url }. Пока — один условный логотип.
    const SPONSORS = [
      { name: 'Компания (условный логотип)', url: '', svg:
        '<svg viewBox="0 0 96 22" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<rect x="0.5" y="0.5" width="21" height="21" rx="5" fill="none" stroke="#b9b9c2"/>' +
        '<path d="M6 15 L11 6 L16 15 Z" fill="#b9b9c2"/>' +
        '<text x="28" y="15.5" font-family="Segoe UI, sans-serif" font-size="12" font-weight="600" fill="#c9c9d0">LOGO</text>' +
        '<text x="64" y="15.5" font-family="Segoe UI, sans-serif" font-size="12" fill="#8d8d95">corp</text></svg>' },
    ]
    const sponsors = document.createElement('div')
    sponsors.id = 'gt-sponsors'
    sponsors.className = 'gt-float'
    const cap = document.createElement('span')
    cap.className = 'cap'
    cap.textContent = 'При поддержке'
    cap.dataset.en = 'Supported by'
    sponsors.appendChild(cap)
    for (const sp of SPONSORS) {
      const el = document.createElement(sp.url ? 'a' : 'span')
      if (sp.url) { el.href = sp.url; el.target = '_blank'; el.rel = 'noopener' } else el.className = 'logo'
      el.title = sp.name
      if (sp.src) { const img = document.createElement('img'); img.src = sp.src; img.alt = sp.name; el.appendChild(img) }
      else el.innerHTML = sp.svg
      sponsors.appendChild(el)
    }
    // нажатия по логотипам не уходят в граф (сдвиг поля, меню)
    ;['mousedown', 'contextmenu', 'wheel', 'dblclick'].forEach((ev) => sponsors.addEventListener(ev, (e) => e.stopPropagation()))
    document.body.appendChild(sponsors)
    applyStaticLang()
    help.addEventListener('click', (e) => { e.stopPropagation(); help.classList.toggle('open') })
    addEventListener('mousedown', (e) => { if (!e.target.closest('#gt-help, #gt-help-pop')) help.classList.remove('open') }, true)

    // ── данные ──
    let data = { themes: [], types: [], topics: [], icons: {}, current: null, spaces: null, labels: [], stories: [] }
    let spaces = []           // подложки: { id, title, x, y, w, h } — создаются кнопкой, как пространства графа
    let nodes = new Map()        // id → { t, x, y }
    let edges = []
    let view = { x: 0, y: 0, k: 1 }
    let fitted = false
    let userView = false         // вид задан вручную или восстановлен из сохранённого — при смене размера окна не подгонять
    let selected = null
    let labels = []            // подписи: { id, text, x, y, fontSize } — как Label графа
    let stories = []           // истории: { id, title, text, x, y, w } — как Story графа
    let selNote = null         // выбранная подпись или история (Delete — удалить)

    // Темы, уже показанные на странице: новая тема (из подписи графа, картинки или своя) без места
    // ставится в центр того, что сейчас видно, а не в ячейку сетки своей группы
    let knownThemes = null
    let viewW = innerWidth, viewH = innerHeight   // размер видимой страницы (скрытая вкладка сжимается почти до нуля)
    function placeNewThemes(themes) {
      if (knownThemes) {
        let i = 0
        for (const t of themes) {
          if (knownThemes.has(t.id) || (Number.isFinite(t.x) && Number.isFinite(t.y))) continue
          const { w, h } = sizeOf(t)
          t.x = (viewW / 2 - view.x) / view.k - w / 2 + i * 30
          t.y = (viewH / 2 - view.y) / view.k - h / 2 + i * 30
          i++
          post({ type: 'move', id: t.id, x: t.x, y: t.y })
        }
      }
      knownThemes = new Set(themes.map((t) => t.id))
    }

    window.gtInit = function (d) {
      data = d || data
      uiLang = data.lang === 'en' ? 'en' : 'ru'
      showLang()
      labels = Array.isArray(data.labels) ? data.labels : []
      stories = Array.isArray(data.stories) ? data.stories : []
      placeNewThemes(data.themes || [])
      build()
      // Подложек ещё не было — один раз начальные из групп раскладки по умолчанию, дальше они только свои
      if (!Array.isArray(data.spaces)) {
        spaces = groupBoxes().map((g) => ({ id: 'SP-' + g.g + '-' + Math.random().toString(36).slice(2, 8),
          title: GROUPS[g.g] ?? 'Группа ' + g.g, titleEn: GROUPS_EN[g.g] ?? 'Group ' + g.g, x: g.x, y: g.y, w: g.w, h: g.h }))
        data.spaces = spaces
        post({ type: 'spacesInit', spaces })
        geometry()
      }
      if (!fitted) {
        if (data.view && Number.isFinite(data.view.k) && data.view.k > 0) restoreView(data.view)
        else fit()
        fitted = true
      }
    }

    function edgesOf(themes) {
      const ids = new Set(themes.map((t) => t.id))
      const out = []
      const seen = new Set()
      for (const t of themes) {
        for (const l of t.links || []) {
          if (!ids.has(l) || l === t.id) continue
          const k = [t.id, l].sort().join('|')
          if (seen.has(k)) continue
          seen.add(k)
          out.push({ a: t.id, b: l, sub: false })
        }
        if (t.parent && ids.has(t.parent)) out.push({ a: t.parent, b: t.id, sub: true })
      }
      return out
    }

    const groupOf = (t) => t.group ?? 3

    // Места по умолчанию, как у веб-версии: сетка внутри группы, группы блоками; подтемы — сразу за родителем.
    // Перемещённые карточки стоят там, куда их поставили (x, y в реестре).
    function placeAll(themes) {
      const top = themes.filter((t) => !t.parent)
      const byGroup = new Map()
      for (const t of top) {
        if (!byGroup.has(groupOf(t))) byGroup.set(groupOf(t), [])
        byGroup.get(groupOf(t)).push(t)
      }
      const blocks = new Map()
      for (const [g, list] of byGroup) {
        list.sort((p, q) => (p.order || 0) - (q.order || 0))
        const order = []
        for (const t of list) {
          order.push(t)
          themes.filter((s) => s.parent === t.id).sort((p, q) => loc(p, 'title').localeCompare(loc(q, 'title'))).forEach((s) => order.push(s))
        }
        const cols = order.length > 6 ? 3 : Math.min(2, order.length)
        const cells = order.map((t, i) => ({ t, x: PAD + (i % cols) * (CARD_W + GX), y: PAD + HEAD + Math.floor(i / cols) * (CARD_H + GY) }))
        const rows = Math.ceil(order.length / cols)
        blocks.set(g, { w: 2 * PAD + cols * CARD_W + (cols - 1) * GX, h: 2 * PAD + HEAD + rows * CARD_H + (rows - 1) * GY, cells })
      }
      const b = (g) => blocks.get(g) || { w: 0, h: 0, cells: [] }
      const at = new Map()
      at.set(1, { x: 0, y: 0 })
      at.set(2, { x: -BETWEEN - b(2).w, y: 0 })
      at.set(3, { x: b(1).w + BETWEEN, y: 0 })
      at.set(4, { x: b(1).w + BETWEEN, y: b(3).h + 48 })
      at.set(0, { x: 0, y: b(1).h + 48 })
      let extra = Math.max(...[...at.entries()].map(([g, o]) => o.y + b(g).h), 0) + 48
      for (const g of [...blocks.keys()].sort((p, q) => p - q)) if (!at.has(g)) { at.set(g, { x: 0, y: extra }); extra += b(g).h + 48 }
      const out = new Map()
      for (const [g, blk] of blocks) {
        const o = at.get(g)
        blk.cells.forEach((c) => {
          const moved = Number.isFinite(c.t.x) && Number.isFinite(c.t.y)
          out.set(c.t.id, { t: c.t, x: moved ? c.t.x : o.x + c.x, y: moved ? c.t.y : o.y + c.y, ...sizeOf(c.t) })
        })
      }
      return out
    }

    // Область группы — по её карточкам (идёт за перемещёнными)
    function groupBoxes() {
      const by = new Map()
      for (const n of nodes.values()) {
        const top = n.t.parent ? data.themes.find((x) => x.id === n.t.parent) : n.t
        const g = groupOf(top || n.t)
        if (!by.has(g)) by.set(g, [])
        by.get(g).push(n)
      }
      return [...by.entries()].map(([g, ns]) => {
        const x0 = Math.min(...ns.map((n) => n.x)) - PAD, y0 = Math.min(...ns.map((n) => n.y)) - PAD - HEAD
        const x1 = Math.max(...ns.map((n) => n.x + n.w)) + PAD, y1 = Math.max(...ns.map((n) => n.y + n.h)) + PAD
        return { g, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
      })
    }

    function bounds() {
      const rs = [...[...nodes.values()].map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h })), ...spaces,
        ...[...labelsEl.children, ...storiesEl.children].map((el) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }))]
      if (!rs.length) return { x: 0, y: 0, w: 1, h: 1 }
      const bx = Math.min(...rs.map((r) => r.x)), by = Math.min(...rs.map((r) => r.y))
      return { x: bx, y: by, w: Math.max(...rs.map((r) => r.x + r.w)) - bx, h: Math.max(...rs.map((r) => r.y + r.h)) - by }
    }

    function iconOf(t) {
      if (t.image) return { own: t.image }
      if (t.id === 'graph') return { frame: 0 }
      return (t.topic && data.icons && data.icons[t.topic]) || null
    }

    function edgePath(e) {
      let p = nodes.get(e.a), q = nodes.get(e.b)
      if (!p || !q) return ''
      if (p.x < q.x + q.w && q.x < p.x + p.w) {
        if (p.y > q.y) [p, q] = [q, p]
        const x1 = p.x + p.w / 2, y1 = p.y + p.h, x2 = q.x + q.w / 2, y2 = q.y, dy = Math.max(24, (y2 - y1) / 2)
        return `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`
      }
      if (p.x > q.x) [p, q] = [q, p]
      const x1 = p.x + p.w, y1 = p.y + p.h / 2, x2 = q.x, y2 = q.y + q.h / 2, dx = Math.max(40, (x2 - x1) * 0.45)
      return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`
    }

    // Геометрия: области групп, рёбра, места карточек (при перетаскивании — заново на каждом шаге)
    function geometry() {
      spaces = Array.isArray(data.spaces) ? data.spaces : spaces
      groupsEl.innerHTML = spaces.map((sp) =>
        `<div class="gt-space${drag && drag.space === sp ? ' moving' : ''}" data-space="${esc(sp.id)}" style="left:${sp.x}px;top:${sp.y}px;width:${sp.w}px;height:${sp.h}px">` +
        `<div class="gt-space-head" title="${esc(T('Перетащите — подложка едет вместе с тем, что на ней; за край — одна · двойное нажатие — название · ПКМ — меню', 'Drag — the space moves with what is on it; by the edge — alone · double click — title · right click — menu'))}">${esc(loc(sp, 'title'))}</div>` +
        `<div class="gt-srs" title="${T('Потяните, чтобы изменить размер', 'Drag to resize')}"></div></div>`).join('')
      edgesEl.innerHTML = edges.map((e, i) => `<path data-e="${i}" class="${e.sub ? 'sub' : ''}" d="${edgePath(e)}"/>`).join('')
      cardsEl.querySelectorAll('.gt-card').forEach((el) => {
        const n = nodes.get(el.dataset.id)
        if (n) {
          el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; el.style.width = n.w + 'px'; el.style.height = n.h + 'px'
          el.classList.toggle('big', n.w > CARD_W || n.h > CARD_H)
        }
      })
    }

    // ── подписи и истории (как Label и Story графа) ──
    const LABEL_FONT_DEFAULT = 64, LABEL_FONT_SIZES = [24, 32, 48, 64, 96, 128, 192, 256], LABEL_FONT_MIN = 12, LABEL_FONT_MAX = 384
    const STORY_W = 300, STORY_MIN_W = 160, STORY_MAX_W = 900
    const labelSize = (l) => Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, l.fontSize || LABEL_FONT_DEFAULT))
    function renderNotes() {
      labelsEl.innerHTML = labels.map((l) =>
        `<div class="gt-label${loc(l, 'text') ? '' : ' empty'}${selNote === l ? ' sel' : ''}" data-label="${esc(l.id)}" ` +
        `style="left:${l.x}px;top:${l.y}px;font-size:${labelSize(l)}px" title="${T('Двойное нажатие — текст · ПКМ — размер, удаление', 'Double click — text · right click — size, delete')}">${esc(loc(l, 'text') || (isEn() ? 'Label' : 'Подпись'))}</div>`).join('')
      storiesEl.innerHTML = stories.map((st) =>
        `<div class="gt-story${selNote === st ? ' sel' : ''}" data-story="${esc(st.id)}" style="left:${st.x}px;top:${st.y}px;width:${st.w || STORY_W}px" ` +
        `title="${T('Двойное нажатие — изменить · ПКМ — меню', 'Double click — edit · right click — menu')}">` +
        (loc(st, 'title') ? `<div class="gt-story-t">${esc(loc(st, 'title'))}</div>` : '') + `<div class="gt-story-x">${esc(loc(st, 'text'))}</div>` +
        `<div class="gt-rs" title="${T('Потяните, чтобы изменить ширину', 'Drag to change the width')}"></div></div>`).join('')
      if (multi.length) markMulti()   // выделенный блок — после перерисовки подписей и историй
    }
    const noteEl = (o) => o && (labels.includes(o)
      ? labelsEl.querySelector(`[data-label="${CSS.escape(o.id)}"]`) : storiesEl.querySelector(`[data-story="${CSS.escape(o.id)}"]`))
    const labelOf = (el) => el && labels.find((x) => x.id === el.dataset.label)
    const storyOf = (el) => el && stories.find((x) => x.id === el.dataset.story)
    const saveNote = (o) => (o._saved = true) && labels.includes(o) ? post({ type: 'labelSave', label: o }) : post({ type: 'storySave', story: o })
    const worldAt = (sx, sy) => ({ x: (sx - view.x) / view.k, y: (sy - view.y) / view.k })
    const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

    function addLabel() {
      const c = worldAt(innerWidth / 2, innerHeight / 2)
      const l = { id: newId('LABEL-'), text: '', x: Math.round(c.x - LABEL_FONT_DEFAULT * 2), y: Math.round(c.y - LABEL_FONT_DEFAULT / 2), fontSize: LABEL_FONT_DEFAULT }
      labels.push(l)
      selNote = l
      renderNotes()
      editLabel(l, true)
    }
    function editLabel(l, isNew) {
      openText({ heading: T('Текст подписи', 'Label text (EN)'), text: loc(l, 'text'),
        note: T('Подпись — крупный текст на поле; Shift+Enter — новая строка.', 'A label is large text on the field; Shift+Enter — new line.'),
        done: (r) => {
          if (!r.text) { if (isNew) removeNote(l, true); return }
          setLoc(l, 'text', r.text)
          renderNotes()
          saveNote(l)
        },
        cancel: () => { if (isNew) removeNote(l, true) } })
    }
    function setLabelSize(l, dir) {
      const cur = labelSize(l)
      l.fontSize = dir > 0 ? (LABEL_FONT_SIZES.find((z) => z > cur) ?? Math.round(cur * 1.25))
        : ([...LABEL_FONT_SIZES].reverse().find((z) => z < cur) ?? Math.round(cur / 1.25))
      l.fontSize = Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, l.fontSize))
      renderNotes()
      saveNote(l)
    }

    // История появляется слева от кнопки Story, как на графе; следующие — чуть ниже
    function addStory() {
      const r = storyBtn.getBoundingClientRect()
      const w = worldAt(r.left - 16, r.top)
      const st = { id: newId('STORY-'), title: '', text: '', x: Math.round(w.x - STORY_W), y: Math.round(w.y + (stories.length % 8) * 36), w: STORY_W }
      stories.push(st)
      selNote = st
      renderNotes()
      editStory(st, true)
    }
    function editStory(st, isNew) {
      openText({ heading: isNew ? T('Новая история', 'New story (EN)') : T('История', 'Story (EN)'), title: loc(st, 'title'), text: loc(st, 'text'), withTitle: true,
        note: T('Заголовок и текст истории; Ctrl+Enter — сохранить.', 'Story title and text; Ctrl+Enter — save.'),
        done: (r) => {
          if (!r.title && !r.text) { if (isNew) removeNote(st, true); return }
          setLoc(st, 'title', r.title)
          setLoc(st, 'text', r.text)
          renderNotes()
          saveNote(st)
        },
        cancel: () => { if (isNew) removeNote(st, true) } })
    }
    function removeNote(o, silent) {
      const isLabel = labels.includes(o)
      if (isLabel) labels = labels.filter((x) => x !== o)
      else stories = stories.filter((x) => x !== o)
      data.labels = labels
      data.stories = stories
      if (selNote === o) selNote = null
      renderNotes()
      if (silent && !o._saved) return
      post(isLabel ? { type: 'labelDelete', id: o.id } : { type: 'storyDelete', id: o.id })
      if (!silent) toast(isLabel ? T('Подпись удалена', 'Label deleted') : T('История удалена', 'Story deleted'))
    }
    function selectNote(o) {
      selNote = o
      labelsEl.querySelectorAll('.gt-label').forEach((el) => el.classList.toggle('sel', labelOf(el) === o))
      storiesEl.querySelectorAll('.gt-story').forEach((el) => el.classList.toggle('sel', storyOf(el) === o))
    }
    function saveAll() {
      // вид (сдвиг и масштаб) — вместе с размером страницы, при котором он был: центр вида восстанавливается при любом окне
      post({ type: 'saveAll', spaces, labels, stories, view: { x: view.x, y: view.y, k: view.k, w: viewW, h: viewH } })
    }

    function build() {
      const themes = data.themes || []
      nodes = placeAll(themes)
      edges = edgesOf(themes)
      cardsEl.innerHTML = [...nodes.values()].map(({ t }) => {
        const parent = t.parent ? loc(themes.find((x) => x.id === t.parent), 'title') : ''
        const meta = t.parent
          ? (isEn() ? 'subtheme · ' : 'подтема · ') + esc(parent) +
            (t.targetKind === 'label' ? (isEn() ? ' · graph area' : ' · область графа') : (isEn() ? ' · image' : ' · картинка'))
          : esc((isEn() ? TYPE_LABELS_EN : TYPE_LABELS)[t.type] || t.type || '') + (t.topic ? ' · ' + esc(t.topic) : '')
        const cls = ['gt-card', t.parent ? 'sub' : '', t.pinned && !t.parent ? 'pinned' : '', t.id === data.current ? 'cur' : ''].join(' ')
        return `<div class="${cls}" data-id="${esc(t.id)}" title="${esc(loc(t, 'title'))}">` +
          `<div class="gt-pic"><canvas></canvas>` +
          (t.abbr && !t.parent ? `<div class="gt-abbr" title="${T('Сокращение — подпись вкладки', 'Abbreviation — the tab caption')}">${esc(t.abbr)}</div>` : '') +
          `</div><div class="gt-body"><div class="gt-title">${esc(loc(t, 'title'))}</div><div class="gt-meta">${meta}</div></div>` +
          `<div class="gt-rs" data-act="resize" title="${T('Потяните, чтобы изменить размер', 'Drag to resize')}"></div></div>`
      }).join('')
      // выделенный блок переживает перерисовку: карточки — по теме, подписи и истории — по номеру
      multi = multi.map((m) => m.kind === 'card' ? { kind: 'card', o: nodes.get(m.o.t.id) }
        : { kind: 'note', o: labels.find((x) => x.id === m.o.id) || stories.find((x) => x.id === m.o.id) }).filter((m) => m.o)
      geometry()
      renderNotes()
      drawIcons()
      applyView()
      applyHighlight()
      markMulti()
    }

    // Картинка темы — на всю верхнюю часть карточки: кадр topics.png, своя картинка или буква
    const imgCache = new Map()
    function cachedImage(src, onReady) {
      let im = imgCache.get(src)
      if (!im) {
        im = new Image()
        im.onload = () => { im._ok = true; drawIcons() }
        im.src = src
        imgCache.set(src, im)
      }
      return im._ok ? im : null
    }
    function drawIcons() {
      cardsEl.querySelectorAll('.gt-card').forEach(drawIcon)
    }
    function drawIcon(el) {
      const t = (data.themes || []).find((x) => x.id === el.dataset.id)
      const n = nodes.get(el.dataset.id)
      const c = el.querySelector('canvas')
      if (!t || !c || !n) return
      const W = Math.max(2, Math.round(n.w * 2)), H = Math.max(2, Math.round((n.h - BODY_H) * 2))
      if (c.width !== W) c.width = W
      if (c.height !== H) c.height = H
      const ctx = c.getContext('2d')
      ctx.clearRect(0, 0, W, H)
      const drawFit = (img, sx, sy, sw, sh, cover) => {
        const k = cover ? Math.max(W / sw, H / sh) : Math.min((W - 8) / sw, (H - 8) / sh)
        ctx.drawImage(img, sx, sy, sw, sh, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k)
      }
      const ic = iconOf(t)
      if (ic && (ic.own || ic.img)) {
        const src = ic.own ? window.GT_ICON_URL(ic.own, t.imageRev || 0)
          : window.GT_ASSET_URL(ic.img)
        const im = cachedImage(src)
        if (im) drawFit(im, 0, 0, im.naturalWidth, im.naturalHeight, true)
        return
      }
      const fr = ic && ic.frame != null ? SPRITE.frames[ic.frame] : null
      if (fr && sprite.complete && sprite.naturalWidth) {
        drawFit(sprite, fr[0], SPRITE.y, fr[1], SPRITE.h, false)
        return
      }
      ctx.fillStyle = t.parent ? '#9cdcfe' : '#6a6a72'
      ctx.font = 'bold ' + Math.round(Math.min(W, H) * 0.47) + 'px Segoe UI'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText((loc(t, 'title') || '?').charAt(0).toUpperCase(), W / 2, H / 2 + 6)
    }

    function applyHighlight() {
      const q = search.value.trim().toLowerCase()
      const linked = new Set()
      if (selected) edges.forEach((e) => { if (e.a === selected) linked.add(e.b); if (e.b === selected) linked.add(e.a) })
      cardsEl.querySelectorAll('.gt-card').forEach((el) => {
        const t = data.themes.find((x) => x.id === el.dataset.id)
        const hit = !q || (t && ((t.title || '').toLowerCase().includes(q) || (t.titleEn || '').toLowerCase().includes(q) ||
          (t.topic || '').toLowerCase().includes(q)))
        const off = (selected && el.dataset.id !== selected && !linked.has(el.dataset.id)) || !hit
        el.classList.toggle('dim', off)
        el.classList.toggle('sel', el.dataset.id === selected)
      })
      edgesEl.querySelectorAll('path').forEach((p) => {
        const e = edges[+p.dataset.e]
        const on = selected && (e.a === selected || e.b === selected)
        p.classList.toggle('on', !!on)
        p.classList.toggle('dim', !!selected && !on)
      })
    }

    // ── вид: сдвиг, масштаб ──
    function applyView() { world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})` }
    function fit() {
      const B = bounds()
      const top = 70, bottom = 50
      // скрытая вкладка (WebView2 сжимает окно почти до нуля) — не пересчитывать: иначе масштаб уходит
      // в минус или в огромный, и этот кадр виден, пока открывается другая вкладка
      if (document.hidden || innerWidth < 200 || innerHeight < top + bottom + 100) return
      viewW = innerWidth
      viewH = innerHeight
      const k = Math.max(0.15, Math.min((innerWidth - 48) / B.w, (innerHeight - top - bottom) / B.h, 1))
      view = { k, x: (innerWidth - B.w * k) / 2 - B.x * k, y: top + (innerHeight - top - bottom - B.h * k) / 2 - B.y * k }
      userView = false
      applyView()
    }
    // Сохранённый вид: тот же центр и масштаб. Скрытая вкладка (окно сжато) — вид как был,
    // а центр поправит resize, когда страница станет видна
    function restoreView(v) {
      const w = Number.isFinite(v.w) && v.w > 0 ? v.w : innerWidth
      const h = Number.isFinite(v.h) && v.h > 0 ? v.h : innerHeight
      view = { k: Math.min(2.2, Math.max(0.15, v.k)), x: v.x, y: v.y }
      viewW = w
      viewH = h
      userView = true
      if (!document.hidden && innerWidth >= 200) {
        view.x += (innerWidth - w) / 2
        view.y += (innerHeight - h) / 2
        viewW = innerWidth
        viewH = innerHeight
      }
      applyView()
    }
    function zoomAt(cx, cy, f) {
      const k = Math.min(2.2, Math.max(0.15, view.k * f))
      const r = k / view.k
      view = { k, x: cx - (cx - view.x) * r, y: cy - (cy - view.y) * r }
      userView = true
      applyView()
    }
    canvasEl.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)) }, { passive: false })

    // ── выделенный блок, как на графе: правая кнопка по полю — рамка выделения (без сдвига мыши — прежнее меню),
    // Shift+нажатие на карточку, подпись или историю — добавить в блок или убрать; блок перетаскивается целиком ──
    let multi = []             // { kind: 'card' | 'note', o } — карточка (узел) или подпись / история
    let rsel = null            // рамка выделения: начало (экран) и её элемент
    let noCtx = false          // рамку тянули — меню правой кнопки после неё не показывать
    const itemEl = (it) => it.kind === 'card' ? cardsEl.querySelector('.gt-card[data-id="' + CSS.escape(it.o.t.id) + '"]') : noteEl(it.o)
    function markMulti() {
      world.querySelectorAll('.msel').forEach((el) => el.classList.remove('msel'))
      for (const it of multi) { const el = itemEl(it); if (el) el.classList.add('msel') }
    }
    function clearMulti() { if (multi.length) { multi = []; markMulti() } }
    function itemOfDom(dom) {
      if (!dom) return null
      if (dom.classList.contains('gt-card')) { const n = nodes.get(dom.dataset.id); return n ? { kind: 'card', o: n } : null }
      const o = labelOf(dom) || storyOf(dom)
      return o ? { kind: 'note', o } : null
    }
    const inMulti = (it) => it && multi.some((m) => m.o === it.o)
    function toggleMulti(it) {
      const i = multi.findIndex((m) => m.o === it.o)
      if (i >= 0) multi.splice(i, 1)
      else multi.push(it)
      markMulti()
    }
    // Что попадает в рамку (мировые координаты): карточки, подписи и истории, задетые рамкой
    function itemsInRect(r) {
      const hit = (x, y, w, h) => x + w > r.x && x < r.x + r.w && y + h > r.y && y < r.y + r.h
      const out = []
      for (const n of nodes.values()) if (hit(n.x, n.y, n.w, n.h)) out.push({ kind: 'card', o: n })
      for (const o of labels.concat(stories)) {
        const el = noteEl(o)
        const w = el ? el.offsetWidth : (o.w || STORY_W), h = el ? el.offsetHeight : 30
        if (hit(o.x, o.y, w, h)) out.push({ kind: 'note', o })
      }
      return out
    }
    canvasEl.addEventListener('contextmenu', (e) => {
      if (WEB) { e.preventDefault(); return }
      if (!noCtx) return
      noCtx = false
      e.preventDefault()
      e.stopImmediatePropagation()
    }, true)

    // Перетаскивание: поле — сдвиг вида; карточка — перестановка (место сохраняется в реестре тем)
    let drag = null
    canvasEl.addEventListener('mousedown', (e) => {
      if (e.button === 2) {
        // правая кнопка по полю или подложке — рамка выделения (меню карточки, подписи, истории — как прежде)
        if (e.target.closest('.gt-card, .gt-label, .gt-story, [data-act]')) return
        rsel = { x: e.clientX, y: e.clientY, el: null, moved: false }
        return
      }
      if (e.button !== 0) return
      const rs = e.target.closest('.gt-rs')
      if (rs) {
        const card = rs.closest('.gt-card')
        const n = nodes.get(card.dataset.id)
        drag = { resize: true, card, n, x: e.clientX, y: e.clientY, w0: n.w, h0: n.h, moved: false }
        card.classList.add('resizing')
        e.preventDefault()
        return
      }
      if (e.target.closest('[data-act]')) return
      const itDom = e.target.closest('.gt-card, .gt-label, .gt-story')
      const it = itemOfDom(itDom)
      if (it && e.shiftKey) {
        // Shift+нажатие: в блок или из блока (уже выбранная карточка становится первой в блоке)
        if (!multi.length && selected && it.kind === 'card' && selected !== it.o.t.id) {
          const n0 = nodes.get(selected)
          if (n0) multi.push({ kind: 'card', o: n0 })
        }
        toggleMulti(it)
        if (itDom.classList.contains('gt-card')) { itDom._justMoved = true; setTimeout(() => { itDom._justMoved = false }, 0) }
        e.preventDefault()
        return
      }
      if (it && inMulti(it) && multi.length >= 2) {
        // нажатие на элемент блока — перетаскивается весь блок
        drag = { group: true, x: e.clientX, y: e.clientY, moved: false,
          items: multi.map((m) => ({ kind: m.kind, o: m.o, x: m.o.x, y: m.o.y })) }
        e.preventDefault()
        return
      }
      if (multi.length && !it) clearMulti()
      const noteDom = e.target.closest('.gt-label, .gt-story')
      if (noteDom) {
        const o = labelOf(noteDom) || storyOf(noteDom)
        selectNote(o)
        const widen = noteDom.classList.contains('gt-story') && !!e.target.closest('.gt-rs')
        drag = { note: o, el: noteDom, widen, x: e.clientX, y: e.clientY, ox: o.x, oy: o.y, ow: o.w || STORY_W, moved: false }
        e.preventDefault()
        return
      }
      if (selNote) selectNote(null)
      const spEl = e.target.closest('.gt-space')
      if (spEl) {
        const sp = spaces.find((x) => x.id === spEl.dataset.space)
        const spResize = !!e.target.closest('.gt-srs')
        const r = spEl.getBoundingClientRect(), EDGE = 8
        const onEdge = e.clientX - r.left < EDGE || r.right - e.clientX < EDGE || e.clientY - r.top < EDGE || r.bottom - e.clientY < EDGE
        drag = { space: sp, spResize, x: e.clientX, y: e.clientY, sx: sp.x, sy: sp.y, sw: sp.w, sh: sp.h, moved: false,
          items: spResize || onEdge ? [] : spaceItems(sp) }
        e.preventDefault()
        return
      }
      const card = e.target.closest('.gt-card')
      if (card) {
        const n = nodes.get(card.dataset.id)
        drag = { card, n, x: e.clientX, y: e.clientY, nx: n.x, ny: n.y, moved: false }
      } else {
        drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }
        canvasEl.classList.add('drag')
      }
    })
    addEventListener('mousemove', (e) => {
      if (rsel) {
        const dxr = e.clientX - rsel.x, dyr = e.clientY - rsel.y
        if (!rsel.moved && Math.abs(dxr) + Math.abs(dyr) > 4) {
          rsel.moved = true
          rsel.el = document.createElement('div')
          rsel.el.className = 'gt-selrect'
          world.appendChild(rsel.el)
          hideMenu()
        }
        if (rsel.moved) {
          const a = worldAt(rsel.x, rsel.y), b = worldAt(e.clientX, e.clientY)
          rsel.r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
          Object.assign(rsel.el.style, { left: rsel.r.x + 'px', top: rsel.r.y + 'px', width: rsel.r.w + 'px', height: rsel.r.h + 'px' })
        }
        return
      }
      if (!drag) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) {
        drag.moved = true
        if (drag.card) drag.card.classList.add('moving')
      }
      if (!drag.moved) return
      if (drag.group) {
        const mx = Math.round(dx / view.k), my = Math.round(dy / view.k)
        for (const it of drag.items) {
          it.o.x = it.x + mx
          it.o.y = it.y + my
          if (it.kind === 'note') { const el = noteEl(it.o); if (el) { el.style.left = it.o.x + 'px'; el.style.top = it.o.y + 'px' } }
        }
        geometry()
        applyHighlight()
        return
      }
      if (drag.note) {
        const o = drag.note
        if (drag.widen) {
          o.w = Math.round(Math.max(STORY_MIN_W, Math.min(STORY_MAX_W, drag.ow + dx / view.k)))
          drag.el.style.width = o.w + 'px'
        } else {
          o.x = Math.round(drag.ox + dx / view.k)
          o.y = Math.round(drag.oy + dy / view.k)
          drag.el.style.left = o.x + 'px'
          drag.el.style.top = o.y + 'px'
          drag.el.classList.add('moving')
        }
        return
      }
      if (drag.space) {
        const sp = drag.space
        if (drag.spResize) {
          sp.w = Math.round(Math.max(200, drag.sw + dx / view.k))
          sp.h = Math.round(Math.max(90, drag.sh + dy / view.k))
        } else {
          const mx = Math.round(dx / view.k), my = Math.round(dy / view.k)
          sp.x = drag.sx + mx
          sp.y = drag.sy + my
          for (const it of drag.items) {
            it.o.x = it.x + mx
            it.o.y = it.y + my
            if (it.kind === 'note') { const el = noteEl(it.o); if (el) { el.style.left = it.o.x + 'px'; el.style.top = it.o.y + 'px' } }
          }
        }
        geometry()
        return
      }
      if (drag.resize) {
        drag.n.w = Math.round(Math.max(MIN_W, Math.min(MAX_W, drag.w0 + dx / view.k)))
        drag.n.h = Math.round(Math.max(MIN_H, Math.min(MAX_H, drag.h0 + dy / view.k)))
        geometry()
        drawIcon(drag.card)
        return
      }
      if (drag.card) {
        drag.n.x = Math.round(drag.nx + dx / view.k)
        drag.n.y = Math.round(drag.ny + dy / view.k)
        geometry()
        applyHighlight()
      } else {
        view.x = drag.vx + dx
        view.y = drag.vy + dy
        userView = true
        applyView()
      }
    })
    addEventListener('mouseup', (e) => {
      if (rsel && e.button === 2) {
        const r = rsel
        rsel = null
        if (r.moved) {
          if (r.el) r.el.remove()
          noCtx = true
          multi = r.r ? itemsInRect(r.r) : []
          markMulti()
        }
        return
      }
      if (!drag) return
      const d = drag
      drag = null
      canvasEl.classList.remove('drag')
      if (d.group) {
        if (d.moved) {
          for (const it of d.items) {
            if (it.kind === 'note') saveNote(it.o)
            else {
              it.o.t.x = it.o.x
              it.o.t.y = it.o.y
              post({ type: 'move', id: it.o.t.id, x: it.o.x, y: it.o.y })
              const el = itemEl(it)
              if (el) { el._justMoved = true; setTimeout(() => { el._justMoved = false }, 0) }
            }
          }
        }
        return
      }
      if (d.note) {
        d.el.classList.remove('moving')
        if (d.moved) saveNote(d.note)
        return
      }
      if (d.space) {
        if (d.moved) {
          post({ type: 'spaceSave', space: d.space })
          for (const it of d.items) {
            if (it.kind === 'space') post({ type: 'spaceSave', space: it.o })
            else if (it.kind === 'note') saveNote(it.o)
            else {
              it.o.t.x = it.o.x
              it.o.t.y = it.o.y
              post({ type: 'move', id: it.o.t.id, x: it.o.x, y: it.o.y })
            }
          }
        }
        geometry()
        return
      }
      if (d.resize) {
        d.card.classList.remove('resizing')
        if (d.moved) {
          d.n.t.w = d.n.w
          d.n.t.h = d.n.h
          post({ type: 'resize', id: d.n.t.id, w: d.n.w, h: d.n.h })
        }
        d.card._justMoved = true
        setTimeout(() => { d.card._justMoved = false }, 0)
        return
      }
      if (d.card) {
        d.card.classList.remove('moving')
        if (d.moved) {
          d.n.t.x = d.n.x
          d.n.t.y = d.n.y
          post({ type: 'move', id: d.n.t.id, x: d.n.x, y: d.n.y })
          d.card._justMoved = true
          setTimeout(() => { d.card._justMoved = false }, 0)
        }
      } else if (!d.moved) {
        selected = null
        clearMulti()
        applyHighlight()
      }
    })
    // размер окна меняется и при уходе на другую вкладку — вид пересчитывается, только когда страница видна
    let fitSize = innerWidth + 'x' + innerHeight
    addEventListener('resize', () => {
      if (document.hidden || innerWidth < 200) return
      const size = innerWidth + 'x' + innerHeight
      if (userView) {
        // свой вид не подгоняется под окно: сохраняется его центр
        view.x += (innerWidth - viewW) / 2
        view.y += (innerHeight - viewH) / 2
        viewW = innerWidth
        viewH = innerHeight
        fitSize = size
        applyView()
        return
      }
      viewW = innerWidth
      viewH = innerHeight
      if (size === fitSize) return
      fitSize = size
      fit()
    })

    // ── карточки: выбор, открытие (закрепление и удаление — в меню ПКМ) ──
    cardsEl.addEventListener('click', (e) => {
      const card = e.target.closest('.gt-card')
      if (!card || card._justMoved) return
      const id = card.dataset.id
      selected = selected === id ? null : id
      applyHighlight()
    })
    cardsEl.addEventListener('dblclick', (e) => {
      const card = e.target.closest('.gt-card')
      if (!card || e.target.closest('[data-act]')) return
      post({ type: 'open', id: card.dataset.id })
    })

    // ── ПКМ по карточке: название и картинка ──
    const menu = document.createElement('div')
    menu.id = 'gt-menu'
    menu.className = 'gt-float'
    document.body.appendChild(menu)
    let menuFor = null
    function hideMenu() { menu.style.display = 'none'; menuFor = null }
    cardsEl.addEventListener('contextmenu', (e) => {
      if (WEB) { e.preventDefault(); return }
      const card = e.target.closest('.gt-card')
      if (!card) return
      e.preventDefault()
      const t = data.themes.find((x) => x.id === card.dataset.id)
      if (!t) return
      menuFor = t
      menu.innerHTML = '<button data-m="rename">' + T('✎ Переименовать…', '✎ Rename…') + '</button>' +
        (t.parent ? '' : '<button data-m="abbr">' + T('✎ Сокращение…', '✎ Abbreviation…') + '</button>') +
        '<button data-m="image">' + T('▣ Картинка…', '▣ Image…') + '</button>' +
        (t.image ? '<button data-m="noimage" class="danger">' + T('Убрать картинку', 'Remove image') + '</button>' : '') +
        '<div class="sep"></div><button data-m="resetSize"' + (Number.isFinite(t.w) || Number.isFinite(t.h) ? '' : ' disabled') +
        '>' + T('↺ Исходный размер', '↺ Default size') + '</button>' +
        '<div class="sep"></div><button data-m="open">' + T('→ Открыть тему', '→ Open theme') + '</button>' +
        (t.parent || !themeHasTab(t) ? '' : '<button data-m="pin">' + (t.pinned ? T('⊖ Открепить вкладку', '⊖ Unpin tab')
          : T('⊕ Закрепить вкладкой', '⊕ Pin as a tab')) + '</button>') +
        // пространство графа: своя вкладка — по желанию (без неё тема сразу открывает граф)
        (t.type === 'graph' && !t.builtin && !t.parent ? '<button data-m="hasTab">' + (themeHasTab(t)
          ? T('✕ Убрать вкладку темы', '✕ Remove theme tab') : T('+ Создать вкладку темы', '+ Create theme tab')) + '</button>' : '') +
        // тема с топиком — иконкой в меню графа (карточка темы на графе, избранное)
        (t.topic && !t.parent ? '<button data-m="graphPin">' + ((data.graphPins || []).includes(t.topic)
          ? T('⊖ Открепить от меню графа', '⊖ Unpin from graph menu') : T('⊕ Закрепить в меню графа', '⊕ Pin to graph menu')) + '</button>' : '') +
        // темы, созданные не системой (свои темы и подтемы), можно удалить; программа переспросит
        (t.builtin ? '' : '<div class="sep"></div><button data-m="delete" class="danger">' + T('✕ Удалить тему…', '✕ Delete theme…') + '</button>')
      menu.style.display = 'block'
      const r = menu.getBoundingClientRect()
      menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px'
      menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px'
    })
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]')
      if (!b || !menuFor) return
      const t = menuFor
      hideMenu()
      if (t.isLabel || t.isStory) {
        const o = t.o, m = b.dataset.m
        if (m === 'nText') t.isLabel ? editLabel(o) : editStory(o)
        else if (m === 'nBig') setLabelSize(o, 1)
        else if (m === 'nSmall') setLabelSize(o, -1)
        else if (m === 'nReset') {
          if (t.isLabel) o.fontSize = LABEL_FONT_DEFAULT
          else o.w = STORY_W
          renderNotes()
          saveNote(o)
        } else if (m === 'nDel') removeNote(o)
        return
      }
      if (t.isSpace) {
        if (b.dataset.m === 'spRename') renameSpace(t.sp)
        else if (b.dataset.m === 'spDelete') deleteSpace(t.sp)
        return
      }
      if (b.dataset.m === 'rename') openRename(t)
      else if (b.dataset.m === 'abbr') openRename({ title: t.abbr || '' }, {
        heading: T('Сокращение темы', 'Theme abbreviation'), allowEmpty: true, placeholder: t.title,
        note: T('Подпись вкладки темы в верхнем ряду; полное название — в подсказке. Пусто — вкладка подписана названием.',
          'Caption of the theme tab in the top row; the full title is in the tooltip. Empty — the tab shows the title.'),
        done: (ab) => post({ type: 'abbr', id: t.id, abbr: ab }) })
      else if (b.dataset.m === 'image') post({ type: 'editImage', id: t.id })
      else if (b.dataset.m === 'noimage') post({ type: 'clearImage', id: t.id })
      else if (b.dataset.m === 'resetSize') post({ type: 'resetSize', id: t.id })
      else if (b.dataset.m === 'open') post({ type: 'open', id: t.id })
      else if (b.dataset.m === 'pin') post({ type: 'pin', id: t.id, on: !t.pinned })
      else if (b.dataset.m === 'hasTab') post({ type: 'hasTab', id: t.id, on: !themeHasTab(t) })
      else if (b.dataset.m === 'graphPin') post({ type: 'graphPin', id: t.id, on: !(data.graphPins || []).includes(t.topic) })
      else if (b.dataset.m === 'delete') post({ type: 'delete', id: t.id, ask: true })
    })
    addEventListener('mousedown', (e) => { if (menu.style.display === 'block' && !e.target.closest('#gt-menu')) hideMenu() }, true)
    function showMenuAt(e, html) {
      menu.innerHTML = html
      menu.style.display = 'block'
      const r = menu.getBoundingClientRect()
      menu.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px'
      menu.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px'
    }
    groupsEl.addEventListener('contextmenu', (e) => {
      if (WEB) { e.preventDefault(); return }
      const spEl = e.target.closest('.gt-space')
      if (!spEl) return
      e.preventDefault()
      const sp = spaces.find((x) => x.id === spEl.dataset.space)
      if (!sp) return
      menuFor = { isSpace: true, sp }
      showMenuAt(e, '<button data-m="spRename">' + T('✎ Название подложки…', '✎ Space title…') + '</button><div class="sep"></div>' +
        '<button data-m="spDelete" class="danger">' + T('✕ Удалить подложку', '✕ Delete space') + '</button>')
    })
    const onNoteDbl = (e) => {
      const l = labelOf(e.target.closest('.gt-label'))
      if (l) return editLabel(l)
      const st = storyOf(e.target.closest('.gt-story'))
      if (st) editStory(st)
    }
    labelsEl.addEventListener('dblclick', onNoteDbl)
    storiesEl.addEventListener('dblclick', onNoteDbl)
    labelsEl.addEventListener('contextmenu', (e) => {
      if (WEB) { e.preventDefault(); return }
      const l = labelOf(e.target.closest('.gt-label'))
      if (!l) return
      e.preventDefault()
      selectNote(l)
      menuFor = { isLabel: true, o: l }
      const cur = labelSize(l)
      showMenuAt(e, '<button data-m="nText">' + T('✎ Текст подписи…', '✎ Label text…') + '</button><div class="sep"></div>' +
        `<button data-m="nBig"${cur >= LABEL_FONT_MAX ? ' disabled' : ''}>${T('A+ Крупнее', 'A+ Larger')}</button>` +
        `<button data-m="nSmall"${cur <= LABEL_FONT_MIN ? ' disabled' : ''}>${T('A− Мельче', 'A− Smaller')}</button>` +
        `<button data-m="nReset"${cur === LABEL_FONT_DEFAULT ? ' disabled' : ''}>${T('↺ Исходный размер', '↺ Default size')}</button><div class="sep"></div>` +
        '<button data-m="nDel" class="danger">' + T('✕ Удалить подпись', '✕ Delete label') + '</button>')
    })
    storiesEl.addEventListener('contextmenu', (e) => {
      if (WEB) { e.preventDefault(); return }
      const st = storyOf(e.target.closest('.gt-story'))
      if (!st) return
      e.preventDefault()
      selectNote(st)
      menuFor = { isStory: true, o: st }
      showMenuAt(e, '<button data-m="nText">' + T('✎ Изменить историю…', '✎ Edit story…') + '</button>' +
        `<button data-m="nReset"${(st.w || STORY_W) === STORY_W ? ' disabled' : ''}>${T('↺ Исходный размер', '↺ Default size')}</button><div class="sep"></div>` +
        '<button data-m="nDel" class="danger">' + T('✕ Удалить историю', '✕ Delete story') + '</button>')
    })
    groupsEl.addEventListener('dblclick', (e) => {
      const head = e.target.closest('.gt-space-head')
      if (!head) return
      const sp = spaces.find((x) => x.id === head.parentElement.dataset.space)
      if (sp) renameSpace(sp)
    })

    // ── подложки: создание, название, удаление ──
    // Что лежит на подложке и едет вместе с ней: карточки и истории — по центру, подписи — по левому верхнему углу,
    // вложенные подложки — целиком внутри
    function spaceItems(sp) {
      const inside = (x, y) => x >= sp.x && x <= sp.x + sp.w && y >= sp.y && y <= sp.y + sp.h
      const out = []
      for (const o of spaces) if (o !== sp && o.x >= sp.x && o.y >= sp.y && o.x + o.w <= sp.x + sp.w && o.y + o.h <= sp.y + sp.h) out.push({ kind: 'space', o })
      for (const n of nodes.values()) if (inside(n.x + n.w / 2, n.y + n.h / 2)) out.push({ kind: 'card', o: n })
      for (const st of stories) {
        const el = noteEl(st)
        if (inside(st.x + (st.w || STORY_W) / 2, st.y + (el ? el.offsetHeight : 40) / 2)) out.push({ kind: 'note', o: st })
      }
      for (const l of labels) if (inside(l.x, l.y)) out.push({ kind: 'note', o: l })
      return out.map((it) => ({ ...it, x: it.o.x, y: it.o.y }))
    }

    function addSpace() {
      const W = 720, H = 440
      const cx = (innerWidth / 2 - view.x) / view.k, cy = (innerHeight / 2 - view.y) / view.k
      const sp = { id: 'SP-' + Date.now().toString(36), title: 'Подложка', titleEn: 'Space', x: Math.round(cx - W / 2), y: Math.round(cy - H / 2), w: W, h: H }
      spaces.push(sp)
      data.spaces = spaces
      geometry()
      post({ type: 'spaceSave', space: sp })
      renameSpace(sp)
    }
    function renameSpace(sp) {
      openRename({ title: loc(sp, 'title') }, {
        heading: T('Название подложки', 'Space title (EN)'), note: T('Подпись в левом верхнем углу подложки.', 'Caption in the top left corner of the space.'),
        done: (title) => { setLoc(sp, 'title', title); geometry(); post({ type: 'spaceSave', space: sp }) },
      })
    }
    function deleteSpace(sp) {
      spaces = spaces.filter((x) => x !== sp)
      data.spaces = spaces
      geometry()
      post({ type: 'spaceDelete', id: sp.id })
      toast(T('Подложка «' + loc(sp, 'title') + '» удалена; карточки остались на местах',
        'Space «' + loc(sp, 'title') + '» deleted; the cards stay in place'))
    }

    // переименование — небольшое окно
    const rov = document.createElement('div')
    rov.id = 'gt-dlg-ov'
    rov.style.zIndex = 55
    rov.innerHTML = `<div id="gt-dlg" class="gt-float" role="dialog" aria-label="Название">
      <h2 data-r="head">Название темы</h2><input class="gt-in" data-r="title" type="text">
      <div class="note" data-r="note">Название меняется и у вкладки темы в верхнем ряду.</div>
      <div class="row"><button class="gt-btn" data-r="cancel" data-en="Cancel">Отмена</button><button class="gt-btn primary" data-r="ok" data-en="Save">Сохранить</button></div></div>`
    document.body.appendChild(rov)
    let renameFor = null
    let renameOpt = null
    const rIn = rov.querySelector('[data-r="title"]')
    function openRename(t, opt) {
      renameFor = t
      renameOpt = opt || null
      rov.querySelector('[data-r="head"]').textContent = opt ? opt.heading : (isEn() ? 'Название темы (EN)' : 'Название темы')
      rov.querySelector('[data-r="note"]').textContent = opt ? opt.note
        : (isEn() ? 'Английское название карточки; вкладка в верхнем ряду подписана русским названием или сокращением.'
          : 'Название меняется и у вкладки темы в верхнем ряду.')
      rIn.value = opt ? t.title : loc(t, 'title')
      rIn.placeholder = (opt && opt.placeholder) || ''
      rov.style.display = 'grid'
      rIn.focus()
      rIn.select()
    }
    function closeRename() { rov.style.display = 'none'; renameFor = null; renameOpt = null }
    rov.querySelector('[data-r="cancel"]').onclick = closeRename
    rov.addEventListener('mousedown', (e) => { if (e.target === rov) closeRename() })
    rov.querySelector('[data-r="ok"]').onclick = () => {
      const title = rIn.value.trim()
      if (!title && !(renameOpt && renameOpt.allowEmpty)) { rIn.focus(); return }
      if (renameOpt) { if (title !== renameFor.title) renameOpt.done(title) }
      else if (renameFor && title !== loc(renameFor, 'title')) post({ type: 'rename', id: renameFor.id, title, lang: isEn() ? 'en' : 'ru' })
      closeRename()
    }
    rIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); rov.querySelector('[data-r="ok"]').click() }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRename() }
    })

    // ── окно текста подписи / истории ──
    const tov = document.createElement('div')
    tov.id = 'gt-dlg-ov'
    tov.style.zIndex = 55
    tov.innerHTML = `<div id="gt-dlg" class="gt-float" role="dialog" aria-label="Текст">
      <h2 data-t="head">Текст</h2>
      <div data-t="twrap"><label data-en="Title">Заголовок</label><input class="gt-in" data-t="title" type="text" placeholder="Например: Путь Авраама" data-en-ph="For example: Abraham's path"></div>
      <label data-t="xlab" data-en="Text">Текст</label><textarea class="gt-in" data-t="text"></textarea>
      <div class="note" data-t="note"></div>
      <div class="row"><button class="gt-btn" data-t="cancel" data-en="Cancel">Отмена</button><button class="gt-btn primary" data-t="ok" data-en="Save">Сохранить</button></div></div>`
    document.body.appendChild(tov)
    const tq = (k) => tov.querySelector(`[data-t="${k}"]`)
    let textOpt = null
    function openText(opt) {
      textOpt = opt
      tq('head').textContent = opt.heading
      tq('note').textContent = opt.note || ''
      tq('twrap').style.display = opt.withTitle ? '' : 'none'
      tq('xlab').style.display = opt.withTitle ? '' : 'none'
      tq('title').value = opt.title || ''
      tq('text').value = opt.text || ''
      tq('text').style.minHeight = opt.withTitle ? '130px' : '70px'
      tov.style.display = 'grid'
      const first = opt.withTitle ? tq('title') : tq('text')
      first.focus()
      first.select()
    }
    function closeText(ok) {
      const o = textOpt
      tov.style.display = 'none'
      textOpt = null
      if (!o) return
      if (ok) o.done({ title: tq('title').value.trim(), text: tq('text').value.replace(/\s+$/, '') })
      else if (o.cancel) o.cancel()
    }
    tq('cancel').onclick = () => closeText(false)
    tq('ok').onclick = () => closeText(true)
    tov.addEventListener('mousedown', (e) => { if (e.target === tov) closeText(false) })
    tov.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeText(false); return }
      if (e.key !== 'Enter' || !textOpt) return
      const inText = e.target === tq('text')
      // подпись: Enter — сохранить, Shift+Enter — строка; история: в тексте Enter — строка, Ctrl+Enter — сохранить
      if (!inText || e.ctrlKey || (!textOpt.withTitle && !e.shiftKey)) { e.preventDefault(); closeText(true) }
    })

    // ── новая тема ──
    const ov = document.createElement('div')
    ov.id = 'gt-dlg-ov'
    ov.innerHTML = `<div id="gt-dlg" class="gt-float" role="dialog" aria-label="Новая тема">
      <h2 data-en="New theme">Новая тема</h2>
      <label data-en="Title">Название</label><input class="gt-in" data-f="title" type="text" placeholder="Например: Хеттские тексты" data-en-ph="For example: Hittite texts">
      <label data-en="Abbreviation (tab caption)">Сокращение (подпись вкладки)</label><input class="gt-in" data-f="abbr" type="text" placeholder="Например: Хетт — пусто, вкладка подписана названием" data-en-ph="For example: Hitt — empty: the tab shows the title">
      <label data-en="Display type">Тип отображения</label><select class="gt-in" data-f="type"></select>
      <label>Topic</label><input class="gt-in" data-f="topic" type="text" list="gt-topics" placeholder="Например: HB, EGYPT или новый" data-en-ph="For example: HB, EGYPT or a new one">
      <datalist id="gt-topics"></datalist>
      <label data-en="Group on the graph">Группа на графе</label><select class="gt-in" data-f="group">
        <option value="2" data-en="Corpora">Корпуса</option><option value="3" selected data-en="Other themes">Другие темы</option><option value="1" data-en="Core">Основа</option></select>
      <div class="note" data-en="A folder Themes\\<title> is created next to the program. The topic sets the icon (as the graph theme with the same topic), image labels and the graph space.">Под тему создаётся папка Themes\\&lt;название&gt; рядом с программой. Topic задаёт иконку (как у темы графа
        с тем же топиком), метки картинок и пространство графа.</div>
      <div class="row"><button class="gt-btn" data-f="cancel" data-en="Cancel">Отмена</button><button class="gt-btn primary" data-f="ok" data-en="Create">Создать</button></div>
    </div>`
    document.body.appendChild(ov)
    const f = (k) => ov.querySelector(`[data-f="${k}"]`)
    function openDialog() {
      f('type').innerHTML = (data.types || []).map((x) => `<option value="${esc(x.key)}">${esc((isEn() && x.labelEn) || x.label)}</option>`).join('')
      ov.querySelector('#gt-topics').innerHTML = (data.topics || []).map((x) => `<option value="${esc(x)}">`).join('')
      f('title').value = ''
      f('abbr').value = ''
      f('topic').value = ''
      ov.style.display = 'grid'
      f('title').focus()
    }
    function closeDialog() { ov.style.display = 'none' }
    f('cancel').onclick = closeDialog
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeDialog() })
    f('ok').onclick = () => {
      const title = f('title').value.trim()
      if (!title) { f('title').focus(); toast(T('Задайте название темы.', 'Enter the theme title.'), true); return }
      post({ type: 'create', title, abbr: f('abbr').value.trim(), themeType: f('type').value, topic: f('topic').value.trim(), group: +f('group').value })
      closeDialog()
    }
    addEventListener('keydown', (e) => {
      if (ov.style.display === 'grid') {
        if (e.key === 'Escape') closeDialog()
        if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') f('ok').click()
      } else if (tov.style.display === 'grid' || rov.style.display === 'grid') { /* окна сами разбирают клавиши */
      } else if (e.key === 'Delete' && selNote && !/INPUT|TEXTAREA/.test(e.target.tagName)) { removeNote(selNote)
      } else if (e.key === 'Escape' && menu.style.display === 'block') { hideMenu()
      } else if (e.key === 'Escape' && selNote) { selectNote(null)
      } else if (e.key === 'Escape' && multi.length) { clearMulti()
      } else if (e.key === 'Escape' && selected) { selected = null; applyHighlight() }
    })

    post({ type: 'ready' })
  }

  // ═══════════════════════════════════════════════════════════════ тема «Страница»
  function pageMode(pg) {
    document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
    html, body { overflow: auto; }
    #gt-page { max-width: 820px; margin: 0 auto; padding: 32px 36px 80px; line-height: 1.65; font-size: 15px; }
    #gt-page h1 { font: 600 28px/1.25 'Segoe UI', sans-serif; margin: 0 0 16px; }
    #gt-page h2 { font: 600 20px/1.3 'Segoe UI', sans-serif; margin: 28px 0 8px; }
    #gt-page h3 { font: 600 16px/1.3 'Segoe UI', sans-serif; margin: 22px 0 6px; }
    #gt-page a { color: #6ec6ff; }
    #gt-page code { background: #2a2a2e; padding: 1px 5px; border-radius: 4px; }
    #gt-edit { width: 100%; min-height: calc(100vh - 160px); line-height: 1.55; font: 14px/1.55 Consolas, monospace; }
    #gt-pbar { right: 16px; top: 12px; display: flex; gap: 8px; padding: 6px; }
    #gt-folder { color: #8d8d95; font-size: 12px; margin-top: 40px; }
    ` }))
    let text = pg.text || ''
    let editing = false
    const PT = (ru, en) => (pg.lang === 'en' ? en : ru)
    const page = document.createElement('div')
    page.id = 'gt-page'
    document.body.appendChild(page)
    const bar = document.createElement('div')
    bar.id = 'gt-pbar'
    bar.className = 'gt-float'
    bar.innerHTML = '<button class="gt-btn" data-a="edit">' + PT('Править', 'Edit') + '</button><button class="gt-btn primary" data-a="save" style="display:none">' +
      PT('Сохранить', 'Save') + '</button>'
    document.body.appendChild(bar)
    const bEdit = bar.querySelector('[data-a="edit"]')
    const bSave = bar.querySelector('[data-a="save"]')

    function inline(s) {
      return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
        .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank">$1</a>')
    }
    function md(src) {
      const out = []
      let para = [], list = null
      const flush = () => {
        if (para.length) out.push('<p>' + inline(para.join(' ')) + '</p>')
        para = []
        if (list) { out.push('<ul>' + list.map((x) => '<li>' + inline(x) + '</li>').join('') + '</ul>'); list = null }
      }
      for (const line of src.replace(/\r\n?/g, '\n').split('\n')) {
        const h = /^(#{1,3})\s+(.*)$/.exec(line)
        const li = /^\s*[-*]\s+(.*)$/.exec(line)
        if (h) { flush(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`) }
        else if (li) { if (para.length) flush(); (list = list || []).push(li[1]) }
        else if (!line.trim()) flush()
        else { if (list) flush(); para.push(line.trim()) }
      }
      flush()
      return out.join('')
    }
    function render() {
      if (editing) {
        page.innerHTML = '<textarea id="gt-edit" class="gt-in"></textarea>'
        page.querySelector('textarea').value = text
        page.querySelector('textarea').focus()
      } else {
        page.innerHTML = md(text) + `<div id="gt-folder">${PT('Папка темы', 'Theme folder')}: ${esc(pg.folder)}</div>`
      }
      bEdit.textContent = editing ? PT('Отмена', 'Cancel') : PT('Править', 'Edit')
      bSave.style.display = editing ? '' : 'none'
    }
    bEdit.onclick = () => { editing = !editing; render() }
    bSave.onclick = () => {
      text = page.querySelector('textarea').value
      post({ type: 'saveMd', text })
    }
    window.gtPageSaved = () => { editing = false; render(); toast(PT('Сохранено', 'Saved')) }
    addEventListener('keydown', (e) => {
      if (editing && (e.ctrlKey || e.metaKey) && (e.code === 'KeyS')) { e.preventDefault(); bSave.click() }
      if (editing && e.key === 'Escape') { editing = false; render() }
    })
    render()
  }
})()
