// Скопировано из GenesisTools/panel.js при сборке сайта; не править здесь.
// Панели текста в новом виде: вся панель — одна страница WebView2 с двумя раскладками.
//   wp — веб-панель корпусов и богов (WebPanel.vb): слева книги, пункты и примитивы, справа блок имени;
//   tp — текстовая панель (TextPanel.vb, вкладки «HB Meaning» и «Sumerian Texts»): слева книги, главы
//        (или словарь знаков), примитивы / варианты перевода, справа блок имени, варианты и план.
//   hb — разбор стиха (вкладка «Hebrew Bible»); gm — гематрия (digits.vb): своя страница без колонок и фрейма,
//        ввод — поля программы, вывод (TextBoxGenatriaH / G) — таблицей.
// Центр общий: текст во встроенном фрейме. Раскладки повторяют прежние формы (положения и доли окон).
//
// Пока логика панели остаётся в программе: страница показывает состояние её элементов (поля, флажки,
// списки, кнопки) и передаёт действия — правку поля, выбор пункта, нажатие кнопки. Текст страницы —
// во встроенном фрейме с тем же webView2.js, что и в окне текста программы: его сообщения (нажатие на слово,
// «В историю», прокрутка) идут в программу как прежде. Так же — окно сведений об имени (родство, значения).
//
// Программа -> страница (postMessage):
//   {t:'init', script, lang, layout} webView2.js для фреймов текста, язык интерфейса (en, ru), раскладка
//   {t:'lang', lang}              смена языка интерфейса
//   {t:'layout', v}               раскладка: wp или tp
//   {t:'state', c:{имя: состояние}} изменившиеся элементы
//   {t:'content', html}           текст страницы
//   {t:'nameInfo', html}          сведения об имени
// Страница -> программа: {__ui:'ready'|'set'|'select'|'click'|'variants'|'primLine'|'mouse'|'contentLoaded'|
//   'content'|'nameinfo'|'link', ...}; 'mouse' — нажатие в поле (выделение и события мыши поля программы)
// Для выполнения скриптов во фрейме текста программа вызывает window.__wpExec(js).
(function () {
  'use strict'

  const host = window.chrome && window.chrome.webview
  const post = (m) => { if (host) host.postMessage(m) }

  // ── оформление ──
  const css = `
  :root { --bg:#eef0f3; --panel:#f7f8fa; --line:#d5d9e0; --text:#1f2328; --muted:#6a7280; --accent:#2f6fb0;
    --accent-soft:#e3eefa; --warn:#b3261e; --ok:#2e7d32; --field:#fff; --radius:6px; }
  * { box-sizing:border-box; }
  html, body { margin:0; height:100%; background:var(--bg); color:var(--text); font:13px/1.35 "Segoe UI", "Segoe UI Historic", system-ui, sans-serif; overflow:hidden; }
  #wp { display:grid; height:100%; grid-template-columns: var(--left,23%) 4px minmax(0,1fr) 4px var(--right,28%); }
  .col { min-width:0; min-height:0; display:flex; flex-direction:column; gap:3px; padding:3px; overflow:auto; }
  .split { cursor:col-resize; background:transparent; }
  .split:hover, .split.drag { background:var(--accent-soft); }
  #center { padding:0; background:#fff; border-left:1px solid var(--line); border-right:1px solid var(--line); display:flex; flex-direction:column; position:relative; }
  .pane { flex:1; min-height:0; display:flex; flex-direction:column; gap:3px; }
  #right .pane { gap:2px; }
  #RichTextBoxTranslation { position:absolute; inset:0; width:100%; height:100%; resize:none; border:0; border-radius:0; z-index:2; }
  #content { flex:1; border:0; width:100%; background:#fff; }
  .box { background:var(--panel); border:1px solid var(--line); border-radius:4px; padding:3px; display:flex; flex-direction:column; gap:3px; min-height:0; }
  .box > .h { font-size:10px; line-height:1.2; font-weight:600; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); display:flex; align-items:center; gap:4px; }
  .box > .h .sp { flex:1; }
  .list { overflow:auto; flex:1; min-height:40px; background:var(--field); border:1px solid var(--line); border-radius:4px; }
  .list div { padding:1px 5px; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; border-left:3px solid transparent; }
  .list div:hover { background:#f0f4f9; }
  .list div.sel { background:var(--accent-soft); border-left-color:var(--accent); }
  .list div.sep { height:0; padding:0; margin:4px 5px; border-left:0; border-top:1px solid var(--muted); cursor:default; }
  .list div.sep:hover { background:none; }
  /* подсказки поля имени: выпадающий список под полем */
  .namesug { position:absolute; z-index:50; max-height:260px; overflow:auto; background:#fff; border:1px solid var(--line);
    border-radius:4px; box-shadow:0 4px 14px rgba(0,0,0,.18); font-size:13px; }
  .namesug div { padding:2px 8px; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .namesug div .o { color:var(--muted); margin-left:8px; font-size:12px; }
  .namesug div.on, .namesug div:hover { background:#eef0f3; }
  .namesug div.last { font-weight:600; }
  /* поле «Оригинал» с выбором из слов стиха/абзаца — значок списка справа */
  input.has-choices { background-image:linear-gradient(45deg, transparent 50%, #8d8d95 50%), linear-gradient(135deg, #8d8d95 50%, transparent 50%);
    background-position:calc(100% - 11px) 50%, calc(100% - 6px) 50%; background-size:5px 5px; background-repeat:no-repeat; padding-right:18px; }
  input[type=text], textarea { width:100%; min-width:0; font:inherit; color:inherit; background:var(--field); border:1px solid var(--line); border-radius:3px; padding:2px 4px; }
  input[type=text]:focus, textarea:focus { outline:2px solid var(--accent-soft); border-color:var(--accent); }
  input[readonly], textarea[readonly] { background:#f2f3f5; color:var(--muted); }
  textarea { resize:vertical; }
  .nowrap { flex-wrap:nowrap; }
  button { font:inherit; color:var(--text); background:#fff; border:1px solid var(--line); border-radius:3px; padding:1px 6px; cursor:pointer; white-space:nowrap; }
  button:hover { border-color:var(--accent); }
  button.on { background:#d6d9de; border-color:#9aa1ab; }   /* отметка кнопки, как DarkGray прежней формы */
  button.dirty, button.dirty.on, button.dirty:hover { background:#ffc94d; border-color:#b07800; color:#3a2a00; }   /* поля изменены, не сохранены */
  #right { padding:0 2px; gap:2px; }
  /* блок имени: элементы на местах прежней формы */
  .abs { position:relative; flex:none; }
  .abs > *, .abs .sub > * { position:absolute; margin:0; }
  #rtop { height:267px; }
  #tptop { height:184px; }
  /* ряд кнопок блока имени: кнопки одного размера, подпись или сообщение занимает остаток */
  /* ряд кнопок: сообщение | var (у веб-панели 🔙) ⚓ ✕ 🗨 +↓ ✔ ✕ — у обеих панелей одна сетка */
  .brow, .ntbar { display:flex; align-items:center; gap:3px; flex:none; min-width:0; }
  .brow { min-height:25px; flex-wrap:wrap; row-gap:2px; }
  .abs > .brow { height:22.5px; min-height:0; flex-wrap:nowrap; }
  .ntbar { height:24px; }
  .brow > button, .ntbar > button { flex:0 1 34px; min-width:22px; height:22.5px; padding:0; text-align:center; color:#333; }
  .brow > button.wide { flex:0 0 auto; min-width:50px; padding:0 5px; }
  .brow > button.save { flex-basis:46px; }
  .brow > button.narrow { flex:0 0 17px; min-width:17px; }
  .brow > .g, .ntbar > .g { margin-left:8px; }   /* начало группы кнопок */
  .brow > .msg { flex:1 1 40px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .side > .brow { flex-wrap:nowrap; }   /* кнопки имени — одной строкой: сообщение и подсказка якоря сжимаются */
  .brow > .ahint { flex:1 1 40px; max-width:11em; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px; color:#8fb4d8; margin-right:2px; }
  .ntbar > .lbl, .ntbar > input { flex:1 1 0; min-width:0; margin-left:8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .ntbar > input { height:22.5px; }
  .invisible { visibility:hidden !important; }
  /* контурный значок (комментарий) */
  svg.ico { width:15px; height:15px; vertical-align:middle; fill:none; stroke:currentColor; stroke-width:1.2; stroke-linejoin:round; }
  /* картинка имени и флажки шумерских текстов — одним рядом */
  .namerow { display:flex; align-items:flex-start; gap:8px; flex:none; }
  .namerow > .side { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; }
  #PanelSumerCheckBoxes.tpcbs { display:flex; flex-wrap:wrap; gap:2px 12px; min-height:20px; align-items:center; }
  .nosrc { display:none !important; }
  /* разбор стиха */
  select { font:inherit; color:inherit; background:var(--field); border:1px solid var(--line); border-radius:3px; height:24px; min-width:0; padding:0 2px; }
  #leftHB .hbpick { flex:none; height:230px; align-items:stretch; }
  #leftHB .hbpick > .list { min-height:0; height:100%; }
  #leftHB .hbpick { overflow:hidden; }
  #leftHB > .box, #leftHB > .brow, #leftHB > .msg { flex:none; }   /* верх не сжимается — место уступает окно сведений */
  #RichTextBoxInfo { min-height:80px; }
  #ComboBox8 { flex:1 1 0; }
  #ComboBox2, #ComboBox3 { flex:0 0 26%; }
  #ComboBox4 { flex:none; width:100%; }
  #leftHB textarea { resize:vertical; }
  .heb { font:20px/1.45 "SBL Hebrew", "Ezra SIL", "Times New Roman", serif; }
  .brow > .ref { font-weight:600; color:var(--text); }
  .brow > input.search { flex:1 1 0; min-width:60px; margin-left:8px; height:22.5px; }
  .brow > .cb { flex:none; margin-left:4px; }
  .hbmsg { min-height:0; }
  #RichTextBoxInfo { tab-size:4; cursor:text; }
  /* карточка слова (разбор стиха) */
  #RichTextBoxInfo.card { white-space:normal; padding:6px 10px; cursor:default; }
  .hbw { font-size:13px; line-height:1.45; }
  .hbw-head { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; }
  .hbw .sid { font:600 11px/1.6 Consolas, monospace; color:var(--accent); background:var(--accent-soft); border-radius:3px; padding:0 5px; }
  .hbw .hw { font:26px/1.2 "SBL Hebrew", "Ezra SIL", "Times New Roman", serif; }
  .hbw .cons { font:17px/1.2 "SBL Hebrew", "Ezra SIL", "Times New Roman", serif; color:var(--muted); }
  .hbw .mas { font-size:10px; font-weight:600; color:var(--muted); border:1px solid var(--line); border-radius:3px; padding:0 4px; }
  .hbw .pron { color:var(--muted); margin:1px 0 4px; }
  .hbw .trn { margin:4px 0; }
  .hbw .trn.en { color:var(--muted); font-size:12px; }
  .hbw .marks { display:flex; flex-wrap:wrap; gap:3px; margin-bottom:2px; }
  .hbw .mk { font-size:11px; background:#eef0f3; border:1px solid var(--line); border-radius:9px; padding:0 6px; }
  .hbw .stem { padding-left:2px; }
  .hbw .sk { display:inline-block; min-width:52px; font:600 11px Consolas, monospace; color:var(--accent); }
  .hbw .sec { margin:10px 0 3px; font-size:10px; font-weight:600; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); border-bottom:1px solid var(--line); }
  .hbw table.morph { border-collapse:collapse; width:100%; }
  .hbw table.morph td { vertical-align:top; padding:2px 6px 2px 0; border-bottom:1px solid #f0f1f4; }
  .hbw td.lb { color:var(--muted); font-size:11px; width:28px; }
  .hbw td.cd { font:12px Consolas, monospace; white-space:nowrap; width:1%; }
  .hbw .mp .pc { display:inline-block; min-width:44px; font:11px Consolas, monospace; color:var(--muted); }
  .hbw .stems div { margin:1px 0; }
  .hbw .src, .hbw .root, .hbw .mean { margin:2px 0; }
  .hbw .mean { color:#333; }
  /* значки без цвета: однотонные символы вместо цветных эмодзи; без рамки фокуса после нажатия */
  button { filter:grayscale(1); font-variant-emoji:text; font-family:"Segoe UI Symbol", "Segoe UI", "Segoe UI Historic", sans-serif; }
  button:focus, button:focus-visible { outline:none; }
  button:focus:not(:hover) { border-color:var(--line); }
  .abs button { padding:0; text-align:center; color:#333; }
  .abs button.danger:hover { color:#333; border-color:#9aa1ab; }
  .abs textarea { resize:none; }
  .tbar button { padding:0 4px; }
  .tbar input { width:auto; min-width:40px; }
  .hist { font-family:"Segoe UI Historic", "Segoe UI", sans-serif; }
  input[type=text].cw, .cw { font-size:34px; line-height:1; height:52px; padding:0 4px; }
  .stack { display:flex; flex-direction:column; gap:2px; }
  #PanelSumDic textarea { resize:none; min-height:30px; }
  /* значения знаков слова: знак — значение (правится), выбранная строка — описание знака */
  .signtab { overflow:auto; background:#fff; border:1px solid var(--line); border-radius:3px; min-height:30px; }
  .signtab table { width:100%; border-collapse:collapse; }
  .signtab td { border-bottom:1px solid #eef0f3; padding:0 4px; vertical-align:middle; line-height:1.2; }
  .signtab td.sg { width:1%; white-space:nowrap; font-size:20px; line-height:1; cursor:pointer; user-select:none; padding:0 6px; }
  .signtab th { font-weight:normal; color:var(--muted); font-size:11px; text-align:left; padding:1px 4px; border-bottom:1px solid var(--line); position:sticky; top:0; background:#fff; }
  .signtab td.tl { width:1%; max-width:4.5em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--muted); font-size:12px; }
  .signtab td.tr { white-space:nowrap; }
  .signtab td.tr input:placeholder-shown, .signtab td.tr input::placeholder { color:#9aa1ab; }
  .signtab td input:disabled { color:var(--muted); }
  /* нижнее поле (примитивы знака, список примитивов): плотнее, знаки мельче, транслитерация уже */
  #trSumPrim td { padding:0 4px; }
  #trSumPrim td.sg { font-size:15px; padding:0 4px; }
  #trSumPrim td.tl { max-width:4.5em; overflow:hidden; text-overflow:ellipsis; }
  #trSumPrim td input { padding:0 2px; }
  .signtab td input { width:100%; border:1px solid transparent; border-radius:3px; background:transparent; padding:0 2px; font:inherit; line-height:1.2; text-overflow:ellipsis; }
  .signtab td input::placeholder { text-overflow:ellipsis; }
  .signtab td textarea { display:block; width:100%; border:1px solid transparent; border-radius:3px; background:transparent; padding:0 2px; font:inherit; line-height:1.2; resize:none; overflow:hidden; white-space:pre-wrap; }
  .signtab td textarea:hover { border-color:var(--line); }
  .signtab td textarea:focus { outline:none; border-color:#9aa1ab; background:#fff; }
  .signtab td input:hover { border-color:var(--line); }
  .signtab td input:focus { outline:none; border-color:#9aa1ab; background:#fff; }
  .signtab tr.sel td { background:#f0f1f3; }
  /* элементы знаков слова: знак слова — заголовок своей группы (черта сверху), его элементы — с отступом */
  .signtab tr:has(+ tr.hd) td { border-bottom:1px solid #b3b9c3; }
  .signtab:has(tr.hd) tr:not(.hd) td.sg { padding-left:14px; }
  /* знак слова и его детали различаются: знак — крупно, на тонированной строке, транслитерация тёмная;
     детали — мельче и бледнее, с линией-отводом слева */
  .signtab tr.hd td { background:#f3efe4; }
  .signtab tr.hd.sel td { background:#e9e3d2; }
  .signtab tr.hd td.sg { font-size:24px; }
  .signtab tr.hd td.tl { color:#2b2f36; font-weight:600; }
  .signtab:has(tr.hd) tr:not(.hd) td.sg { font-size:15px; position:relative; padding-left:22px; }
  .signtab:has(tr.hd) tr:not(.hd) td.sg::before { content:''; position:absolute; left:9px; top:0; bottom:0; border-left:1px solid #c9b98f; }
  .signtab:has(tr.hd) tr:not(.hd) td.sg::after { content:''; position:absolute; left:9px; top:50%; width:8px; border-top:1px solid #c9b98f; }
  .signtab:has(tr.hd) tr:not(.hd) td.tl { font-size:11px; }
  .signtab:has(tr.hd) tr:not(.hd) td.tr, .signtab:has(tr.hd) tr:not(.hd) td.v { font-size:0.9em; color:#5b616b; }
  .signtab:has(tr.hd) tr:not(.hd) td input, .signtab:has(tr.hd) tr:not(.hd) td textarea { color:inherit; }
  .signtab tr:hover td.sg { background:#f3f4f6; }
  .signtab .empty { color:var(--muted); padding:4px 6px; font-size:12px; }
  #trBox textarea { flex:1; resize:none; }
  .rtf { overflow:auto; background:#fff; border:1px solid var(--line); border-radius:3px; padding:2px 6px; white-space:pre-wrap; font-size:13px; line-height:1.35; min-height:30px; }
  .rtf .small { font-size:85%; }
  .rtf .italic { font-style:italic; }
  .rtf img { max-width:100%; }
  .lbl { color:var(--muted); font-size:12px; line-height:20px; white-space:nowrap; }
  .lbl.link { cursor:pointer; text-decoration:underline dotted; }
  .cb { display:flex; align-items:center; gap:2px; font-size:12px; cursor:pointer; user-select:none; white-space:nowrap; }
  /* значки у флажков (👍 🔓 и др.) — однотонные символы, как на кнопках */
  .cb { font-variant-emoji:text; font-family:"Segoe UI Symbol", "Segoe UI", "Segoe UI Historic", sans-serif; color:#333; }
  .cb input { margin:0; }
  /* флажки — приглушённый серо-голубой вместо яркого синего */
  input[type=checkbox], input[type=radio] { accent-color:#6b8199; }
  .cbs { display:flex; flex-direction:column; justify-content:space-between; }
  .mdbox { min-height:40px; display:flex; flex-direction:column; gap:2px; }
  #variantsBox { flex:848 1 0; }
  #tpVariantsBox { flex:2 1 0; }
  /* картинка комментария — над текстом; × убирает её (сохраняется с комментарием) */
  .comimg { position:relative; flex:0 0 auto; }
  .comimg img { display:block; max-width:100%; max-height:240px; border-radius:3px; border:1px solid var(--line); }
  .comimg button { position:absolute; top:3px; right:3px; padding:0 6px; line-height:18px; opacity:.85; }
  .mdbox textarea { flex:1; resize:none; font:12px/1.4 Consolas, "Segoe UI", monospace; }
  .md { flex:1; overflow:auto; background:#fff; border:1px solid var(--line); border-radius:3px; padding:2px 6px; cursor:text; font-size:13px; line-height:1.4; }
  .md p, .md ul, .md ol, .md blockquote { margin:0 0 4px; }
  .md ul, .md ol { padding-left:18px; }
  .md h3, .md h4, .md h5, .md h6 { margin:4px 0 2px; font-size:14px; }
  .md h3 { font-size:15px; }
  .md blockquote { border-left:3px solid var(--line); padding-left:6px; color:var(--muted); }
  .md code { background:#f2f3f5; padding:0 3px; border-radius:2px; }
  .md hr { border:0; border-top:1px solid var(--line); margin:4px 0; }
  .md .ph { color:var(--muted); }
  .md.plain { white-space:pre-wrap; tab-size:4; }
  .md.plain .ph { white-space:normal; }
  #nameInfo { flex:525 1 0; min-height:40px; }
  /* что затрагивает смысл примитива: слой вместо нижнего окна панели, пока примитив выделен или правится */
  #wpPrimImpact { flex:525 1 0; }
  .under-impact { display:none !important; }
  button.danger:hover { border-color:var(--warn); color:var(--warn); }
  button:disabled { opacity:.45; cursor:default; }
  .row { display:flex; gap:3px; align-items:center; flex-wrap:wrap; }
  .grid { display:grid; grid-template-columns: auto minmax(0,1fr); gap:2px 4px; align-items:center; }
  .grid label { color:var(--muted); font-size:12px; text-align:right; }
  .grid .full { grid-column:1 / -1; }
  .chip { display:inline-flex; align-items:center; gap:3px; padding:0 6px; border:1px solid var(--line); border-radius:999px; background:#fff; cursor:pointer; user-select:none; }
  .chip input { margin:0; }
  .chip:has(input:checked) { background:var(--accent-soft); border-color:var(--accent); color:var(--accent); }
  .msg { color:var(--muted); font-size:12px; min-height:0; text-transform:none; letter-spacing:0; font-weight:400; }
  .msg.err { color:var(--warn); }
  .primwrap { flex:1; min-height:60px; overflow:auto; background:var(--field); border:1px solid var(--line); border-radius:4px; }
  table.prim { width:100%; border-collapse:collapse; }
  table.prim td { padding:0 4px; border-bottom:1px solid #eef0f3; vertical-align:middle; line-height:1.15; }
  table.prim td.letter { width:2.2em; text-align:center; font-size:14px; cursor:pointer; white-space:nowrap; }
  table.prim td.word { width:1%; color:var(--muted); cursor:pointer; }   /* по ширине слова: остальное — смыслу */
  table.prim td.word .w { width:max-content; max-width:9em; white-space:normal; overflow-wrap:anywhere; }
  table.prim tr:hover td.letter, table.prim tr:hover td.word { background:#f0f4f9; }
  table.prim td.mean input { width:100%; border:1px solid transparent; background:transparent; padding:0 3px; line-height:1.15; font:inherit; color:inherit; border-radius:3px; }
  table.prim td.mean input:hover { border-color:var(--line); background:#fff; }
  table.prim td.mean input:focus { border-color:var(--accent); background:#fff; outline:none; }
  table.prim tr.dirty td.mean input { background:#fff8e1; border-color:#e0c46c; }   /* правка не сохранена (Enter) */
  table.prim tr.extra td.letter { color:var(--warn); }
  /* египетский иероглиф — крупно (шрифт Windows с иероглифами); код Гардинера, функция и чтение — в подсказке */
  table.prim td.letter.eg { width:1%; font-size:22px; line-height:1; padding:1px 2px; font-family:'Segoe UI Historic','Noto Sans Egyptian Hieroglyphs',sans-serif; }
  table.prim .pdesc { font-size:11px; color:#8d8d95; white-space:normal; line-height:1.25; }
  table.prim tr.sep td { padding:0; height:7px; border-bottom:1px solid #b9c0ca; }
  table.prim tr.sep.lang td { height:9px; border-bottom:2px solid #8a94a3; }   /* иврит | Септуагинта */
  table.prim tr.lxx td { padding:2px 4px; color:var(--muted); white-space:normal; }
  table.prim tr.lxx td b { font-size:14px; font-weight:normal; color:initial; }
  #nameInfo { border:1px solid var(--line); border-radius:3px; background:#fff; width:100%; }
  .hidden { display:none !important; }
  .grow { flex:1; }
  /* гематрия: ряды общие для двух колонок — однотипные поля иврита и греческого на одной высоте,
     окна результатов одного размера; примитивы (для всех языков) — справа наверху, вывод — в левое окно */
  #gm { display:grid; height:100%; grid-template-columns:minmax(0,1fr) minmax(0,1fr);
    grid-template-rows:auto auto minmax(0,1fr); gap:6px; padding:6px; }
  #gm .gin { display:grid; grid-template-columns:9.5em minmax(0,1fr); gap:3px 6px; align-items:center; }
  #gm .gin > label { color:var(--muted); font-size:12px; text-align:right; }
  #gm .gpair { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:3px; }
  #gm .gpair .sub { color:var(--muted); font-size:11px; text-align:center; }
  #gm input.heb { font:20px/1.2 "SBL Hebrew", "Ezra SIL", "Times New Roman", serif; text-align:center; padding:1px 4px; }
  #gm .numrow { display:flex; gap:3px; align-items:center; }
  #gm .gout { min-height:0; overflow:auto; background:var(--field); border:1px solid var(--line); border-radius:4px; }
  #gm .gout .empty { color:var(--muted); padding:6px 8px; }
  #gm .gprim { align-self:start; }   /* под полем примитивов — пусто */
  table.gmt { border-collapse:collapse; width:100%; }
  table.gmt td { padding:1px 8px 1px 6px; border-bottom:1px solid #eef0f3; vertical-align:top; white-space:normal; }
  table.gmt td.he, table.gmt td.el, table.gmt td.dim { white-space:nowrap; }
  /* столбцы текста — по ширине своего текста (до 22em, длиннее — перенос); остаток ширины — последнему */
  table.gmt td:not(:last-child) { width:1%; }
  table.gmt td .c { width:max-content; max-width:22em; white-space:normal; }
  table.gmt td:last-child { width:100%; min-width:14em; }
  table.gmt td.he { font:18px/1.3 "SBL Hebrew", "Ezra SIL", "Times New Roman", serif; }
  table.gmt td.el { font-size:15px; }
  table.gmt td.dim { color:var(--muted); }
  table.gmt tr.h td { color:var(--muted); font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:.05em;
    background:var(--panel); padding-top:4px; }
  table.gmt tr.big td { font:22px/1.4 "SBL Hebrew", "Ezra SIL", "Segoe UI", serif; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)

  // ── язык интерфейса: английский или русский (настройка «Система» программы) ──
  const I18N = {
    gmHeb: ['Hebrew', 'Иврит'],
    gmGr: ['Greek', 'Греческий'],
    gmHebNumber: ['Hebrew: number → letters', 'Иврит: число → буквы'],
    gmPrimAll: ['Primitives — all languages', 'Примитивы — все языки'],
    gmNumber: ['number → letters', 'число → буквы'],
    gmNumberTip: ['A number up to 4 digits: its letters in normal and reverse order and words with them', 'Число до 4 цифр: его буквы в прямом и обратном порядке и слова с ними'],
    gmClearTip: ['Clear', 'Очистить'],
    gmNormal: ['normal', 'прямой'],
    gmReverse: ['reverse', 'обратный'],
    gmCorrected: ['corrected', 'исправленный'],
    gmCorrectedTip: ['Final letter forms put in place (only when they differ)', 'Конечные формы букв на своих местах (только если отличаются)'],
    gmNumbers: ['numbers → letters', 'числа → буквы'],
    gmNumbersTip: ['Numbers separated by spaces', 'Числа через пробел'],
    gmValue: ['gematria → words', 'гематрия → слова'],
    gmValueHebTip: ['Words with this gematria value (classic and gadol)', 'Слова с этим значением гематрии (классическая и гадоль)'],
    gmValueGrTip: ['Words with this gematria value', 'Слова с этим значением гематрии'],
    gmPrim: ['primitives', 'примитивы'],
    gmPrimTip: ['A word or a text in any script: its breakdown by primitives', 'Слово или текст на любом письме: разбор по примитивам'],
    gmEmpty: ['Enter a value above', 'Введите значение выше'],
    book: ['Book', 'Книга'],
    pages: ['Pages', 'Страницы'],
    meanList: ['≡ meaning', '≡ смысл'],
    meanListTip: ['Chapter list by meaning', 'Список глав по смыслу'],
    find: ['Find in the list', 'Найти в списке'],
    primitives: ['Primitives', 'Примитивы'],
    primAll: ['𒁹 all', '𒁹 все'],
    primAllTip: ['Full list of primitives', 'Полный список примитивов'],
    save: ['Save', 'Сохранить'],
    primSaveTip: ['Save primitives', 'Сохранить примитивы'],
    primTip: ['Click a line to highlight names with this primitive; meaning: Enter — save, Esc — cancel', 'Нажмите на строку — подсветить имена с этим примитивом; смысл: Enter — сохранить, Esc — отменить'],
    fromFile: ['from file', 'из файла'],
    fromFileTip: ['Take pages from a file', 'Брать страницы из файла'],
    contentTip: ['Page text', 'Текст страницы'],
    explain: ['Notes in the text', 'Пояснения в тексте'],
    original: ['original', 'оригинал'],
    translation: ['translation', 'перевод'],
    primitivesOpt: ['primitives', 'примитивы'],
    meaning: ['meaning', 'смысл'],
    pickName: ['pick name', 'выбор имени'],
    pickNameTip: ['Clicking a word picks the name (otherwise the word is copied)', 'Выделять имена по нажатию на слово (иначе слово копируется)'],
    name: ['Name', 'Имя'],
    fOriginal: ['Original', 'Оригинал'],
    fType: ['Type', 'Тип'],
    fTypeTip: ['Click — special field mode', 'Нажмите — особый вид поля'],
    fName: ['Name', 'Имя'],
    fForms: ['Forms', 'Формы'],
    fFormsTip: ['forms separated by spaces', 'формы через пробел'],
    fTranslation: ['Translation', 'Перевод'],
    fMeaning: ['Meaning', 'Смысл'],
    fBrain: ['Brain anchor', 'Якорь Мозга'],
    fLink: ['Link', 'Ссылка'],
    open: ['Open', 'Открыть'],
    openTip: ['Open the page by link', 'Открыть страницу по ссылке'],
    fFile: ['File', 'Файл'],
    load: ['Load', 'Загрузить'],
    loadTip: ['Load the page from a file', 'Загрузить страницу из файла'],
    inGods: ['in gods list', 'в списке богов'],
    inGodsTip: ['The name is in the gods list', 'Имя в списке богов'],
    sure: ['confident', 'уверенно'],
    sureTip: ['Confident interpretation', 'Уверенность в трактовке'],
    saveNameTip: ['Save the name', 'Сохранить имя'],
    del: ['Delete', 'Удалить'],
    delTip: ['Delete the name', 'Удалить имя'],
    askAi: ['Ask AI', 'Спросить ИИ'],
    askAiTip: ['Ask AI about the meaning of the name', 'Запрос к ИИ о значении имени'],
    image: ['📷 Image', '📷 Картинка'],
    imageTip: ['Name image', 'Картинка имени'],
    paragraph: ['Paragraph', 'Абзац'],
    paraKeyTip: ['Paragraph key', 'Ключ абзаца'],
    back: ['← Back', '← Назад'],
    backTip: ['Back to the previous page', 'Назад, к прежней странице'],
    anchor: ['⚓ Anchor', '⚓ Якорь'],
    anchorTip: ['Go to the anchor on the graph; if there is none, create it (for the name, or for the paragraph / verse if no name is saved)', 'Перейти к якорю на графе; если его нет — создать (для имени, а если имя не сохранено — для абзаца / стиха)'],
    anchorDel: ['✕ Anchor', '✕ Якорь'],
    anchorDelTip: ['Remove the anchor from the graph', 'Убрать якорь с графа'],
    comment: ['Comment', 'Комментарий'],
    commentTip: ['Save the paragraph comment', 'Сохранить комментарий абзаца'],
    paraKey: ['+ paragraph key', '+ ключ абзаца'],
    paraKeyInsTip: ['Insert the paragraph key into the notes', 'Вставить ключ абзаца в варианты'],
    notes: ['Variants and notes (Markdown)', 'Варианты и заметки (Markdown)'],
    origChoicesTip: ['Click — choose from the words of the verse / paragraph', 'Нажмите — выбор из слов стиха или абзаца'],
    notesTip: ['Click to edit (Markdown); Esc or click outside — done', 'Нажмите, чтобы править (Markdown); Esc или нажатие мимо — готово'],
    nameInfoTip: ['About the name', 'Сведения об имени'],
    // текстовая панель
    autoIdTip: ['Do not pick the id automatically', 'Не выбирать id автоматически'],
    cutIdTip: ['Cut the last part of the original and id', 'Отрезать последнюю часть оригинала и id'],
    toHBTip: ['Open the name in the Hebrew Bible tab', 'Открыть имя на вкладке «Hebrew Bible»'],
    doubtTip: ['Doubtful word', 'Слово под сомнением'],
    showNamesTip: ['Show names in the text', 'Показывать имена в тексте'],
    onePerVerseTip: ['One name per verse', 'Одно имя на стих'],
    shortTip: ['Short name description', 'Краткое описание имени'],
    lfTip: ['Line breaks', 'Переносы строк'],
    numbersTip: ['Show for numbers', 'Показывать для чисел'],
    keepClrTip: ['Do not clear the text', 'Не очищать текст'],
    hebVariantsTip: ['Add translation variants of the name', 'Добавить варианты перевода имени'],
    chapterTitle: ['Chapter', 'Глава'],
    verseTitle: ['Verse', 'Стих'],
    chapterTitleTip: ['Save the notes as the chapter title', 'Сохранить варианты как заголовок главы'],
    verseTitleTip: ['Save the notes as the verse title', 'Сохранить варианты как заголовок стиха'],
    imgToComTip: ['Insert the image into the notes', 'Вставить картинку в варианты'],
    imgDelTip: ['Remove the image', 'Убрать картинку'],
    boldTip: ['Bold (selection in the notes)', 'Жирный (выделение в вариантах)'],
    boldMdTip: ['Bold: **…** around the selection in the notes', 'Жирный: **…** вокруг выделения в заметках'],
    translationBoxTip: ['Show the translation box', 'Показать поле перевода'],
    saveTranslationTip: ['Save the translation', 'Сохранить перевод'],
    findBook: ['Find a text', 'Найти текст'],
    pinTip: ['Pin the text', 'Закрепить текст'],
    etcslTTip: ['ETCSL: translation', 'ETCSL: перевод'],
    etcslCTip: ['ETCSL: composite text', 'ETCSL: составной текст'],
    bookmarksTip: ['Bookmarks', 'Закладки'],
    bookmarkAddTip: ['Add a bookmark', 'Добавить закладку'],
    bookmarkDelTip: ['Delete the bookmark', 'Удалить закладку'],
    signBackTip: ['Back', 'Назад'],
    signMeanTip: ['Show sign meanings in the text', 'Показывать смыслы знаков в тексте'],
    signsFromComTip: ['Signs from the comment', 'Знаки из комментария'],
    comImgDelTip: ['Remove the image from the comment', 'Убрать картинку из комментария'],
    signsEmpty: ['Select a word to see its signs', 'Выберите слово — здесь будут его знаки'],
    signShowTip: ['Highlight the sign in the text', 'Выделять знак в тексте'],
    signWord: ['Sign', 'Знак'],
    signComment: ['Sign primitives', 'Примитивы знака'],
    signColSign: ['sign', 'знак'],
    signColTl: ['translit.', 'транслит.'],
    signColTr: ['translation', 'перевод'],
    signColMean: ['meaning', 'смысл'],
    signMeaning: ['Sign meaning', 'Смысл знака'],
    signMeans: ['Meanings in the text (click to choose)', 'Смыслы в тексте (нажмите для выбора)'],
    signLines: ['Lines (click to choose)', 'Строки (нажмите для выбора)'],
    trVariants: ['Translation variants (click to choose)', 'Варианты перевода (нажмите для выбора)'],
    translationBox: ['Translation text (paste and save)', 'Текст перевода (вставьте и сохраните)'],
    plan: ['Plan', 'План'],
    // разбор стиха (Hebrew Bible)
    hbBookTip: ['Book', 'Книга'],
    hbChapterTip: ['Chapter', 'Глава'],
    hbVerseTip: ['Verse', 'Стих'],
    prevVerseTip: ['Previous verse', 'Предыдущий стих'],
    nextVerseTip: ['Next verse', 'Следующий стих'],
    historyBackTip: ['Back to the previous verse or text', 'Назад, к прежнему стиху или тексту'],
    aiAskTip: ['Copy an AI translation request for the selection (or the verse)', 'Скопировать запрос ИИ на перевод выделенного (или стиха)'],
    clearVerseTip: ['Clear the text', 'Очистить текст'],
    hebText: ['Hebrew text (verse or any phrase)', 'Текст на иврите (стих или любая фраза)'],
    classicTr: ['Classic translation', 'Классический перевод'],
    rashiTip: ['Rashi commentary on the verse', 'Комментарий Раши к стиху'],
    charsTip: ['Characters from the book start to the verse', 'Символы от начала книги до стиха'],
    charsAutoTip: ['Count characters for every verse', 'Считать символы для каждого стиха'],
    wordSearch: ['Search a word in translations', 'Поиск слова в переводах'],
    hbInfoTip: ['Word: translation and morphology; click a reference (Gen.1.1) — its translation', 'Слово: перевод и морфология; нажатие на ссылку (Gen.1.1) — её перевод'],
    hbWordTip: ['Word number in the verse', 'Номер слова в стихе'],
    hbSplitTip: ['Word split variants; below — translation variants of its parts', 'Варианты разбиения слова; ниже — варианты перевода его частей'],
  }
  let lang = 'en'
  const T = (k) => (I18N[k] ? I18N[k][lang === 'ru' ? 1 : 0] : k)
  function applyLang() {
    document.documentElement.lang = lang
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T(el.dataset.t) })
    document.querySelectorAll('[data-tt]').forEach((el) => { el.title = T(el.dataset.tt) })
    document.querySelectorAll('[data-tp]').forEach((el) => { el.placeholder = T(el.dataset.tp) })
    const lt = state.LabelType
    if (lt) apply('LabelType', { value: lt.value })
    renderAllMd()
  }

  // ── разметка ──
  document.body.innerHTML = `
  <div id="wp">
    <div class="col" id="left">
      <div class="pane" id="leftWP">
        <div class="box" id="booksBox" style="flex:270 1 0"><div class="list" id="ListBoxWPBooks"></div></div>
        <div class="box" style="flex:954 1 0">
          <div class="row nowrap"><input type="text" class="grow" id="itemsFilter" data-tp="find">
            <button id="ButtonWPChaptersMeanList" data-t="meanList" data-tt="meanListTip"></button></div>
          <div class="list" id="ListBoxItems"></div>
        </div>
        <div class="box" style="flex:453 1 0">
          <div id="RichTextBoxWPprimitives" class="primwrap" data-tt="primTip"></div>
        </div>
      </div>
      <div class="pane hidden" id="leftHB">
        <div class="box">
          <div class="row nowrap hbpick">
            <div class="list" id="ComboBox8" data-tt="hbBookTip"></div>
            <div class="list" id="ComboBox2" data-tt="hbChapterTip"></div>
            <div class="list" id="ComboBox3" data-tt="hbVerseTip"></div>
          </div>
          <div class="brow">
            <button id="Button18" data-tt="prevVerseTip">◀</button>
            <button id="Button23" data-tt="nextVerseTip">▶</button>
            <button id="Button30" class="g" data-tt="historyBackTip">↶</button>
            <span id="Label24" class="msg ref"></span>
            <button id="Button5" data-tt="aiAskTip">?</button>
            <button id="Label20" class="danger" data-tt="clearVerseTip">✕</button>
          </div>
          <textarea id="TextBoxHebText" class="heb" dir="rtl" rows="2" spellcheck="false" data-tp="hebText"></textarea>
          <textarea id="TextBox23" rows="4" data-tp="classicTr"></textarea>
        </div>
        <div class="brow">
          <button id="Button25" data-tt="charsTip">Σ</button>
          <label class="cb" data-tt="charsAutoTip"><input type="checkbox" id="CheckBoxCharsStats">Σ↻</label>
          <input type="text" id="TextBox12" class="search" data-tp="wordSearch">
        </div>
        <span id="LabelHebMsg" class="msg hbmsg"></span>
        <div id="RichTextBoxInfo" class="rtf" style="flex:1 1 0" data-mouse data-tt="hbInfoTip"></div>
      </div>
      <div class="pane hidden" id="leftTP">
        <div class="box" id="booksTPBox" style="flex:384 1 0"><div class="list" id="ListBoxBooks"></div></div>
        <div class="row nowrap tbar">
          <span id="PanelSumerKeys" class="row nowrap grow">
            <button id="ButtonShowBox" data-tt="translationBoxTip">r</button>
            <button id="Button48" data-tt="saveTranslationTip">💾</button>
            <input type="text" id="TextBox24" class="grow" data-tp="findBook">
            <button id="Button45" data-tt="pinTip">📌</button>
            <button id="Button46" data-tt="etcslTTip">t</button>
            <button id="Button61" data-tt="etcslCTip">c</button>
          </span>
          <button id="ButtonTPBM" data-tt="bookmarksTip"><svg class="ico" viewBox="0 0 16 16"><path d="M4.5 2.5h7v11l-3.5-2.6-3.5 2.6z"/></svg></button>
          <button id="ButtonTPBMAdd" data-tt="bookmarkAddTip">+</button>
          <button id="ButtonTPBMDel" data-tt="bookmarkDelTip">−</button>
          <button id="ButtonPrimitives" data-tt="primAllTip">𒁹</button>
          <input type="text" id="chaptersFilter" class="grow" data-local data-tp="find">
        </div>
        <div class="box" id="chaptersBox" style="flex:840 1 0"><div class="list" id="ListBoxChapters"></div></div>
        <div class="box" id="PanelSumDic" style="flex:870 1 0">
          <div class="row nowrap"><input type="text" id="TextBoxCWord" class="grow hist cw" data-tp="signWord">
            <button id="Button1" data-tt="signBackTip">🔙</button>
            <label class="cb" data-tt="signMeanTip"><input type="checkbox" id="CheckBoxShowCMean">𒁾</label>
            <span id="Label31" class="lbl hist"></span></div>
          <div class="row nowrap"><textarea id="TextBoxComment" class="grow hist" rows="2" data-mouse data-tp="signComment"></textarea>
            <div class="stack"><button id="Button64" data-tt="signsFromComTip">↰</button>
              <label class="cb" data-tt="signShowTip"><input type="checkbox" id="CheckBoxShowSelectedSign"></label></div></div>
          <div id="TextBoxMean" class="signtab" style="flex:578 1 0" data-tp="signMeans"></div>
        </div>
        <div class="box" id="trBox" style="flex:651 1 0">
          <div id="trPrim" class="primwrap hidden" data-tt="primTip"></div>
          <div id="trSumPrim" class="signtab hidden" style="flex:1 1 0"></div>
          <textarea id="RichTextBoxTrVariants" class="hist" spellcheck="false" data-mouse data-tp="trVariants"></textarea>
        </div>
      </div>
    </div>
    <div class="split" data-side="left"></div>
    <div class="col" id="center"><iframe id="content" name="content" data-tt="contentTip"></iframe>
      <textarea id="RichTextBoxTranslation" class="hidden" spellcheck="false" data-tp="translationBox"></textarea></div>
    <div class="split" data-side="right"></div>
    <div class="col" id="right">
      <div class="pane" id="rightWP">
        <div id="rtop" class="abs">
          <label class="cb" style="left:0.28%;top:2.5px;width:8.90%;height:25.0px;" data-tt="inGodsTip"><input type="checkbox" id="CheckBoxInGodsList">𒀭</label>
          <input type="text" id="TextBoxWPID" style="left:9.66%;top:4.5px;width:26.99%;height:22.5px;" placeholder="ID">
          <input type="text" id="TextBoxGodsNameOriginal" style="left:37.22%;top:4.5px;width:24.05%;height:22.5px;" data-tp="fOriginal">
          <span id="LabelType" class="lbl" style="left:62.59%;top:6.0px;width:7.67%;height:19.5px;" data-tt="fTypeTip"></span>
          <input type="text" id="TextBoxGodsType" style="left:70.83%;top:4.5px;width:28.50%;height:22.5px;" data-tp="fType">
          <label class="cb" style="left:0.28%;top:30.5px;width:8.81%;height:21.5px;" data-tt="sureTip"><input type="checkbox" id="CheckBoxGodsConfidence">👍</label>
          <input type="text" id="TextBoxWPName" style="left:9.66%;top:32.5px;width:40.91%;height:22.5px;" data-tp="fName">
          <span class="lbl" style="left:51.14%;top:36.5px;width:5.87%;height:19.5px;">cut</span>
          <input type="text" id="TextBoxWPNameCut" style="left:57.77%;top:32.5px;width:41.57%;height:22.5px;" data-tp="fFormsTip">
          <button id="ButtonGodsNameAsk" style="left:0.00%;top:57.0px;width:8.90%;height:22.5px;" data-tt="askAiTip">?</button>
          <textarea id="TextBoxGodsNameTranslate" style="left:9.66%;top:61.5px;width:89.11%;height:42.0px;" data-tp="fTranslation"></textarea>
          <div class="cbs" style="left:0.28%;top:82.5px;width:8.81%;height:102.0px;">
            <label class="cb" data-tt="pickNameTip"><input type="checkbox" id="CheckBoxSelectionOn">🔓</label>
            <label class="cb" data-tt="original"><input type="checkbox" id="CheckBoxWPOriginalName">o</label>
            <label class="cb" data-tt="translation"><input type="checkbox" id="CheckBoxWPtranslate">tr</label>
            <label class="cb" data-tt="primitivesOpt"><input type="checkbox" id="CheckBoxWPprimitives">pr</label>
            <label class="cb" data-tt="meaning"><input type="checkbox" id="CheckBoxWPMean">m</label>
          </div>
          <textarea id="TextBoxGodsNameDesc" style="left:9.94%;top:107.5px;width:89.11%;height:45.5px;" data-tp="fMeaning"></textarea>
          <input type="text" data-ro id="TextBoxWPBrainAnchor" style="left:9.66%;top:155.5px;width:89.11%;height:26.5px;" readonly data-tp="fBrain">
          <button id="ButtonURL" style="left:0.19%;top:185.0px;width:8.90%;height:22.5px;" data-tt="openTip">url</button>
          <input type="text" id="TextBoxWPURL" style="left:9.66%;top:186.0px;width:89.11%;height:22.5px;" data-tp="fLink">
          <button id="ButtonGodsLoadFromFile" style="left:0.19%;top:213.5px;width:8.90%;height:22.5px;" data-tt="loadTip">file</button>
          <input type="text" id="TextBoxGodsFile" style="left:9.66%;top:213.5px;width:89.11%;height:22.5px;" data-tp="fFile">
          <div class="brow" style="left:0;top:242.5px;width:99.3%;">
            <button id="ButtonGodsBack" data-tt="backTip">🔙</button>
            <span id="LabelGodsMsg" class="msg"></span>
            <button id="ButtonWPAnchor" class="g" data-tt="anchorTip">⚓</button>
            <button id="ButtonWPAnchorDel" class="danger" data-keep data-tt="anchorDelTip">✕</button>
            <button id="ButtonWPSetComment" class="g" data-tt="commentTip"><svg class="ico" viewBox="0 0 16 16"><path d="M2.5 3h11v7.5h-6.5l-3 2.5v-2.5h-1.5z"/></svg></button>
            <button id="ButtonWPSetName" class="save" data-tt="saveNameTip">✔</button>
            <button id="ButtonGodsDelNameR" class="danger narrow" data-tt="delTip">✕</button>
          </div>
        </div>
        <div id="variantsBox" class="mdbox">
          <div class="ntbar">
            <button class="mdbold" data-for="RichTextBoxGodsComment" data-tt="boldMdTip"><b>B</b></button>
            <button id="ButtonGodsAddComment" class="g" data-tt="paraKeyInsTip">+↓</button>
            <input type="text" data-ro id="TextBoxParagraphId" readonly data-tt="paraKeyTip">
          </div>
          <div id="variantsView" class="md" data-tt="notesTip"></div><textarea id="RichTextBoxGodsComment" class="hidden" spellcheck="false" data-md data-tp="notes"></textarea></div>
        <iframe id="nameInfo" name="nameInfo" data-tt="nameInfoTip"></iframe>
        <div id="wpPrimImpact" class="rtf hidden"></div>
      </div>
      <div class="pane hidden" id="rightHB">
        <select id="ComboBox4" data-sel data-tt="hbWordTip"></select>
        <div class="box" style="flex:270 1 0" data-tt="hbSplitTip"><div class="list" id="ListBox1"></div></div>
        <div class="box" style="flex:422 1 0"><div class="list" id="ListBox3"></div></div>
        <div class="box" style="flex:422 1 0"><div class="list" id="ListBox4"></div></div>
        <div class="box" style="flex:384 1 0"><div class="list" id="ListBox5"></div></div>
        <div class="box" style="flex:346 1 0"><div class="list" id="ListBox6"></div></div>
      </div>
      <div class="pane hidden" id="rightTP">
        <div id="tptop" class="abs">
          <label class="cb" style="left:0.28%;top:2.5px;width:8.90%;height:25.0px;" data-tt="autoIdTip"><input type="checkbox" id="CheckBoxAutoChoiceIdOff">a</label>
          <input type="text" id="TextBoxTPID" style="left:9.66%;top:4.5px;width:26.99%;height:22.5px;" placeholder="ID">
          <input type="text" id="TextBoxNameOriginal" style="left:37.22%;top:4.5px;width:49.40%;height:22.5px;" data-tp="fOriginal">
          <button id="Button42" style="left:87.31%;top:4.5px;width:5.97%;height:22.5px;" data-tt="cutIdTip">/x</button>
          <button id="ButtonSwitchTabForTranslate" style="left:93.84%;top:4.5px;width:5.21%;height:22.5px;" data-tt="toHBTip">›</button>
          <label class="cb" style="left:0.28%;top:30.5px;width:8.81%;height:21.5px;" data-tt="doubtTip"><input type="checkbox" id="CheckBox7">?</label>
          <input type="text" id="TextBoxName" style="left:9.66%;top:32.5px;width:40.91%;height:22.5px;" data-tp="fName">
          <span class="lbl" style="left:51.14%;top:36.5px;width:5.87%;height:19.5px;">cut</span>
          <input type="text" id="TextBoxNameCut" style="left:57.77%;top:32.5px;width:41.57%;height:22.5px;" data-tp="fFormsTip">
          <label class="cb" style="left:0.28%;top:57.0px;width:8.81%;height:22.5px;" data-tt="showNamesTip"><input type="checkbox" id="CheckBoxShowNames">nm</label>
          <textarea id="TextBoxNameTranslate" style="left:9.66%;top:61.5px;width:89.11%;height:42.0px;" data-tp="fTranslation"></textarea>
          <div class="cbs" style="left:0.28%;top:82.5px;width:8.81%;height:102.0px;">
            <label class="cb" data-tt="onePerVerseTip"><input type="checkbox" id="CheckBoxOnePerVerse">①</label>
            <label class="cb" data-tt="original"><input type="checkbox" id="CheckBoxOriginalName">o</label>
            <label class="cb" data-tt="translation"><input type="checkbox" id="CheckBoxNameMean">tr</label>
            <label class="cb" data-tt="primitivesOpt"><input type="checkbox" id="CheckBoxPrimitives">pr</label>
            <label class="cb" data-tt="meaning"><input type="checkbox" id="CheckBoxDesc">m</label>
          </div>
          <textarea id="TextBoxNameDesc" style="left:9.94%;top:107.5px;width:89.11%;height:45.5px;" data-tp="fMeaning"></textarea>
          <input type="text" data-ro id="TextBoxTPBrainAnchor" style="left:9.66%;top:155.5px;width:89.11%;height:26.5px;" readonly data-tp="fBrain">
        </div>
        <div class="namerow">
          <div class="side">
            <span id="PanelSumerCheckBoxes" class="tpcbs">
              <label class="cb" data-tt="shortTip"><input type="checkbox" id="CheckBoxShortNameDesc">short</label>
              <label class="cb" data-tt="lfTip"><input type="checkbox" id="CheckBoxLF">↲</label>
              <label class="cb" data-tt="numbersTip"><input type="checkbox" id="CheckBoxShowForNumbers">7</label>
              <label class="cb" data-tt="keepClrTip"><input type="checkbox" id="CheckBoxNotClrSumText">{}</label>
            </span>
            <div class="brow">
              <span id="LabelMsg" class="msg"></span>
              <button id="Button4" class="wide" data-t="chapterTitle" data-tt="chapterTitleTip"></button>
              <button id="Button14" class="wide" data-t="verseTitle" data-tt="verseTitleTip"></button>
              <button id="ButtonTPAnchor" class="g" data-tt="anchorTip">⚓</button>
              <button id="ButtonTPAnchorDel" class="danger" data-keep data-tt="anchorDelTip">✕</button>
              <button id="ButtonTBSetComment" class="g" data-tt="commentTip"><svg class="ico" viewBox="0 0 16 16"><path d="M2.5 3h11v7.5h-6.5l-3 2.5v-2.5h-1.5z"/></svg></button>
              <button id="ButtonSetName" class="save" data-tt="saveNameTip">✔</button>
              <button id="ButtonTPNameDel" class="danger narrow" data-tt="delTip">✕</button>
            </div>
            <div class="ntbar">
              <button id="ButtonSetBold" data-tt="boldTip"><b>B</b></button>
              <button id="Button41" class="g" data-tt="hebVariantsTip">var</button>
              <span id="LabelKey" class="lbl"></span>
            </div>
          </div>
        </div>
        <div id="tpVariantsBox" class="mdbox">
          <div id="tpComImg" class="comimg hidden"><img alt=""><button type="button" data-tt="comImgDelTip">×</button></div>
          <div id="tpVariantsView" class="md" data-tt="notesTip"></div><textarea id="RichTextBoxNameComment" class="hidden" spellcheck="false" data-md data-tp="notes"></textarea></div>
        <div id="RichTextBoxPlan" class="rtf" style="flex:1 1 0" data-tt="plan"></div>
        <div id="tpPrimImpact" class="rtf hidden" style="flex:1 1 0"></div>
      </div>
    </div>
  </div>
  <div id="gm" class="hidden">
    <div class="box">
      <div class="h" data-t="gmHebNumber"></div>
      <div class="gin">
        <label data-t="gmNumber" data-tt="gmNumberTip"></label>
        <div class="numrow"><input type="text" id="TextBox1" class="grow" inputmode="numeric" data-tt="gmNumberTip">
          <button id="Label19" class="danger" data-tt="gmClearTip">✕</button></div>
        <label></label>
        <div class="gpair"><span class="sub" data-t="gmNormal"></span><span class="sub" data-t="gmReverse"></span></div>
        <label></label>
        <div class="gpair"><input type="text" id="TextBox2" class="heb" dir="rtl" readonly data-ro>
          <input type="text" id="TextBox3" class="heb" dir="rtl" readonly data-ro></div>
        <label data-t="gmCorrected" data-tt="gmCorrectedTip"></label>
        <div class="gpair"><input type="text" id="TextBox9" class="heb" dir="rtl" readonly data-ro>
          <input type="text" id="TextBox8" class="heb" dir="rtl" readonly data-ro></div>
      </div>
    </div>
    <div class="box gprim">
      <div class="h" data-t="gmPrimAll"></div>
      <input type="text" id="TextBoxGemPrimitives" data-tp="gmPrimTip" data-tt="gmPrimTip">
    </div>
    <div class="box">
      <div class="h" data-t="gmHeb"></div>
      <div class="gin">
        <label data-t="gmNumbers" data-tt="gmNumbersTip"></label>
        <input type="text" id="TextBox20" data-tt="gmNumbersTip" placeholder="1 200 40">
        <label data-t="gmValue" data-tt="gmValueHebTip"></label>
        <input type="text" id="TextBox15" inputmode="numeric" data-tt="gmValueHebTip">
      </div>
    </div>
    <div class="box">
      <div class="h" data-t="gmGr"></div>
      <div class="gin">
        <label data-t="gmNumbers" data-tt="gmNumbersTip"></label>
        <input type="text" id="TextBox16" data-tt="gmNumbersTip" placeholder="1 200 40">
        <label data-t="gmValue" data-tt="gmValueGrTip"></label>
        <input type="text" id="TextBox19" inputmode="numeric" data-tt="gmValueGrTip">
      </div>
    </div>
    <div class="gout" id="TextBoxGenatriaH"></div>
    <div class="gout" id="TextBoxGenatriaG"></div>
  </div>`

  const $ = (id) => document.getElementById(id)

  // ── раскладка и размеры колонок: перетаскивание, запоминаются для каждой раскладки ──
  const wp = $('wp')
  let layout = 'wp'
  // Доли колонок — как у веб-панели (у каждой раскладки свои запомненные ширины)
  // разбор стиха: прежние доли — слева разбор и сведения, справа варианты (1562 / 630 из 3782)
  // текстовая панель шумерских текстов (tps) — левая колонка с таблицей знаков шире, за счёт текста
  const WIDTHS = { wp: ['23%', '28%'], tp: ['23%', '28%'], tps: ['26%', null], hb: ['36%', '17%'], gm: ['23%', '28%'] }
  let sumer = false
  const widthKey = () => (layout === 'tp' && sumer ? 'tps' : layout)
  const layoutKey = () => (layout === 'wp' ? 'wp.layout' : 'wp.layout.' + widthKey())
  const savedWidths = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}') } catch (e) { return {} } }
  function loadWidths() {
    const def = WIDTHS[widthKey()]
    // у шумерских текстов правая колонка — как у текстовой панели
    const tpSaved = widthKey() === 'tps' ? savedWidths('wp.layout.tp') : {}
    wp.style.setProperty('--left', def[0])
    wp.style.setProperty('--right', def[1] || (tpSaved.right ? tpSaved.right + 'px' : WIDTHS.tp[1]))
    const saved = savedWidths(layoutKey())
    if (saved.left) wp.style.setProperty('--left', saved.left + 'px')
    if (saved.right) wp.style.setProperty('--right', saved.right + 'px')
  }
  function setSumer(v) {
    if (sumer === v) return
    sumer = v
    loadWidths()
  }
  function setLayout(v) {
    layout = v === 'tp' || v === 'hb' || v === 'gm' ? v : 'wp'
    wp.dataset.layout = layout
    // гематрия — своя страница без колонок и фрейма текста
    wp.classList.toggle('hidden', layout === 'gm')
    $('gm').classList.toggle('hidden', layout !== 'gm')
    ;['leftWP', 'rightWP'].forEach((id) => $(id).classList.toggle('hidden', layout !== 'wp'))
    ;['leftTP', 'rightTP'].forEach((id) => $(id).classList.toggle('hidden', layout !== 'tp'))
    ;['leftHB', 'rightHB'].forEach((id) => $(id).classList.toggle('hidden', layout !== 'hb'))
    if (layout !== 'tp') $('RichTextBoxTranslation').classList.add('hidden')
    loadWidths()
  }
  loadWidths()
  document.querySelectorAll('.split').forEach((sp) => {
    sp.addEventListener('mousedown', (e) => {
      e.preventDefault()
      sp.classList.add('drag')
      const side = sp.dataset.side
      const frames = document.querySelectorAll('iframe')
      frames.forEach((f) => (f.style.pointerEvents = 'none'))
      const move = (ev) => {
        const w = side === 'left' ? ev.clientX : innerWidth - ev.clientX
        wp.style.setProperty('--' + side, Math.max(180, Math.min(innerWidth * 0.45, w)) + 'px')
      }
      const up = () => {
        sp.classList.remove('drag')
        frames.forEach((f) => (f.style.pointerEvents = ''))
        removeEventListener('mousemove', move)
        removeEventListener('mouseup', up)
        try {
          localStorage.setItem(layoutKey(), JSON.stringify({
            left: parseInt(getComputedStyle(wp).getPropertyValue('--left')) || 300,
            right: parseInt(getComputedStyle(wp).getPropertyValue('--right')) || 380 }))
        } catch (e) { /* не запомнится */ }
      }
      addEventListener('mousemove', move)
      addEventListener('mouseup', up)
    })
  })

  // ── состояние элементов программы ──
  const state = {}
  const focused = (el) => document.activeElement === el

  const LIST_SEPARATOR = '─'.repeat(12)   // BooksSeparator программы (ExtraBooks)
  function applyList(id, s) {
    const el = $(id)
    if (s.items) {
      el.innerHTML = ''
      s.items.forEach((text, i) => {
        const d = document.createElement('div')
        if (text === LIST_SEPARATOR) {
          // черта между книгами Танаха и дополнительными — не выбирается (без data-i)
          d.className = 'sep'
          el.appendChild(d)
          return
        }
        d.textContent = text
        d.title = text
        d.dataset.i = i
        el.appendChild(d)
      })
      const f = LIST_FILTER[id]
      if (f) applyFilter(id, f)
    }
    el.querySelectorAll('div.sel').forEach((d) => d.classList.remove('sel'))
    const cur = el.querySelector(`div[data-i="${s.sel}"]`)
    if (cur) {
      cur.classList.add('sel')
      if (s.items || s.selChanged) cur.scrollIntoView({ block: 'nearest' })
    }
  }

  // Таблица знаков: строка — знак, транслитерация, перевод, смысл. Перевод (заданный; без него — серым
  // перевод из базы) и смысл правятся и сохраняются по вводу (signEdit), выход из поля — пересчёт перевода
  // слова (signCommit). Таблица слова: нажатие на знак — его примитивы внизу, на остальную строку — варианты
  // перевода (signSelect). Таблица примитивов: нажатие на знак — разбор этого знака (signOpen).
  const WORD_TABLE = {
    empty: 'signsEmpty',
    pick: (r, i, onSign) => post({ __ui: 'signSelect', s: r.s, i, part: onSign ? 'sign' : 'row' }),
  }
  const PRIM_TABLE = {
    empty: '',
    pick: (r, i, onSign) => { if (onSign) post({ __ui: 'signOpen', s: r.s }) },
  }
  let signEditT = 0, signEditPending = null
  function flushSignEdit() {
    clearTimeout(signEditT)
    if (signEditPending) { post(Object.assign({ __ui: 'signEdit' }, signEditPending)); signEditPending = null }
  }
  function fillSignRow(tr, r) {
    const tri = tr.querySelector('td.tr input'), vi = tr.querySelector('td.v input, td.v textarea')
    if (tri && tri !== document.activeElement) { tri.value = r.trg ? r.tr : ''; tri.placeholder = r.trg ? '' : (r.tr || '') }
    if (vi !== document.activeElement && vi.value !== (r.v || '')) vi.value = r.v || ''
    const tl = tr.querySelector('td.tl'); tl.textContent = r.tl || ''; tl.title = r.tl || ''
  }
  // Поле таблицы знаков: не влезший текст — с многоточием, при наведении — целиком подсказкой
  document.addEventListener('mouseover', (e) => {
    const el = e.target
    if (!el.matches || !el.matches('.signtab td input')) return
    const full = el.value || el.placeholder || ''
    signMeasureCtx = signMeasureCtx || document.createElement('canvas').getContext('2d')
    const cs = getComputedStyle(el)
    signMeasureCtx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
    el.title = full && (el.scrollWidth > el.clientWidth + 1 || signMeasureCtx.measureText(full).width > inner + 0.5) ? full : ''
  })
  // Столбцы перевода и смысла делят место таблицы: всё влезает — перевод по самому длинному переводу целиком;
  // тесно — перевод не уже своей доли (половина, сколько надо смыслу — смыслу); не влезший — подсказкой при наведении
  let signMeasureCtx = null
  function sizeSignTrCol(el) {
    const inps = [...el.querySelectorAll('td.tr input')]
    if (!inps.length) return
    signMeasureCtx = signMeasureCtx || document.createElement('canvas').getContext('2d')
    const font = (x) => { const c = getComputedStyle(x); return c.fontStyle + ' ' + c.fontWeight + ' ' + c.fontSize + ' ' + c.fontFamily }
    const cs = getComputedStyle(inps[0])
    const textW = (x) => { signMeasureCtx.font = font(x); return signMeasureCtx.measureText((x.value || x.placeholder || '').trim()).width }
    signMeasureCtx.font = font(inps[0])
    const minW = signMeasureCtx.measureText('ммм').width
    const needTr = Math.max(minW, ...inps.map(textW))
    const needV = Math.max(0, ...[...el.querySelectorAll('td.v input, td.v textarea')].map(textW))
    // место под перевод и смысл: ширина таблицы без столбцов знака и транслитерации и без отступов ячеек
    const row = el.querySelector('tbody tr')
    const pad = (td) => td ? parseFloat(getComputedStyle(td).paddingLeft) + parseFloat(getComputedStyle(td).paddingRight) : 0
    const tdTr = row && row.querySelector('td.tr'), tdV = row && row.querySelector('td.v')
    const fixed = row ? [...row.children].filter((td) => td !== tdTr && td !== tdV).reduce((s, td) => s + td.offsetWidth, 0) : 0
    const extra = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2
    const avail = el.clientWidth - fixed - pad(tdTr) - pad(tdV) - 2 * extra
    let w = needTr
    if (avail > 0 && needTr + needV > avail) w = Math.max(minW, Math.min(needTr, Math.max(avail * 0.5, avail - needV)))
    signMeasureCtx.font = font(inps[0])
    const px = Math.ceil(w + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2) + 'px'
    inps.forEach((inp) => {
      inp.style.width = px
      const full = inp.value || inp.placeholder || ''
      inp.title = inp.scrollWidth > inp.clientWidth + 1 || signMeasureCtx.measureText(full).width > w + 1 ? full : ''
    })
  }
  // ширина таблицы меняется (разделители колонок, окно) — столбцы делят место заново
  const signResize = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => es.forEach((e) => sizeSignTrCol(e.target))) : null
  function renderSignTable(el, st, opts) {
    if (signResize && !el._ro) { el._ro = true; signResize.observe(el) }
    const rows = st.rows || []
    const sig = rows.map((r) => (r.hd ? '#' : '') + r.s).join('\u0001')
    const editing = el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT'
    const mark = () => el.querySelectorAll('tbody tr').forEach((tr, i) => tr.classList.toggle('sel', i === st.seli))
    if (el._sig === sig && el.querySelector('table')) {
      // те же знаки: обновить значения (кроме поля в правке) и выбор
      el.querySelectorAll('tbody tr').forEach((tr, i) => rows[i] && fillSignRow(tr, rows[i]))
      sizeSignTrCol(el)
      fitSignAreas(el)
      mark()
      return
    }
    if (editing && el._sig === sig) return
    el._sig = sig
    el.innerHTML = ''
    if (!rows.length) { el.innerHTML = opts.empty ? '<div class="empty">' + (T(opts.empty) || '') + '</div>' : ''; return }
    // нижняя таблица (примитивы): у строк нет перевода — столбца перевода нет; смысл — целиком, с переносом строк
    const prim = opts === PRIM_TABLE
    const noTr = prim && rows.every((r) => !r.tr && !r.trg)
    const tb = document.createElement('table')
    tb.innerHTML = '<thead><tr><th>' + T('signColSign') + '</th><th>' + T('signColTl') + '</th>' +
      (noTr ? '' : '<th>' + T('signColTr') + '</th>') + '<th>' + T('signColMean') + '</th></tr></thead>'
    const body = document.createElement('tbody')
    rows.forEach((r, i) => {
      const tr = document.createElement('tr')
      tr.dataset.s = r.s
      if (r.hd) tr.classList.add('hd')     // знак слова — заголовок группы своих элементов
      const td = (cls) => { const c = document.createElement('td'); c.className = cls; tr.appendChild(c); return c }
      td('sg').textContent = r.s
      td('tl')
      ;(noTr ? [['v', 'v']] : [['tr', 'tr'], ['v', 'v']]).forEach(([cls, f]) => {
        const area = prim && f === 'v'
        const inp = document.createElement(area ? 'textarea' : 'input')
        if (area) { inp.rows = 1; inp.addEventListener('input', () => fitSignAreas(el)) } else inp.type = 'text'
        inp.spellcheck = false
        inp.disabled = r.ed === false
        inp.addEventListener('input', () => {
          // тот же знак в других строках — то же значение
          body.querySelectorAll('tr').forEach((o) => { if (o !== tr && o.dataset.s === r.s) { const x = o.querySelector('td.' + cls + ' input, td.' + cls + ' textarea'); if (x) x.value = inp.value } })
          if (signEditPending && (signEditPending.s !== r.s || signEditPending.f !== f)) flushSignEdit()
          // программе — по окончании правки (blur → flushSignEdit), набор её не пересчитывает
          signEditPending = { s: r.s, f, v: inp.value }
        })
        inp.addEventListener('blur', () => { flushSignEdit(); post({ __ui: 'signCommit' }) })
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur() } })
        td(cls).appendChild(inp)
      })
      fillSignRow(tr, r)
      tr.addEventListener('mousedown', (e) => opts.pick(r, i, !!e.target.closest('td.sg')))
      body.appendChild(tr)
    })
    tb.appendChild(body)
    el.appendChild(tb)
    sizeSignTrCol(el)
    fitSignAreas(el)
    mark()
  }
  // смысл в нижней таблице — по высоте текста
  function fitSignAreas(el) {
    el.querySelectorAll('textarea').forEach((ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' })
  }

  function apply(name, s) {
    const prev = state[name] || {}
    state[name] = Object.assign(prev, s)
    const st = state[name]
    // другое имя (ID сменила программа) — прежние правки к нему не относятся
    if (name === 'TextBoxTPID' && 'value' in s && s.value !== prev._lastId) {
      prev._lastId = s.value
      tpNameDirty(false)
    }
    // новый текст поля заметок от программы, пока поле не правится, — другой стих или имя: прежняя правка не относится
    if (name === 'RichTextBoxNameComment' && 'value' in s && document.activeElement !== $('RichTextBoxNameComment')) tpComDirty(false)
    if (name === 'ComboBox6') {
      // своего элемента нет: пункты — выпадающим списком поля «Оригинал» (showOrigChoices)
      const orig = $('TextBoxNameOriginal')
      const has = !!(st.items && st.items.length)
      if (orig) {
        orig.classList.toggle('has-choices', has)
        orig.title = has ? T('origChoicesTip') : ''
      }
      return
    }
    const el = $(name)
    if (!el) return
    const wrap = el.closest('label') || el
    if ('visible' in s) {
      const targets = VIS_TARGETS[name] ? VIS_TARGETS[name].map($) : [wrap]
      const cls = el.hasAttribute('data-keep') ? 'invisible' : 'hidden'
      targets.forEach((t) => t && t.classList.toggle(cls, !s.visible))
    }
    if ('enabled' in s && 'disabled' in el) el.disabled = !s.enabled
    if (name === 'PanelSumDic' && 'visible' in s) setSumer(!!s.visible)
    switch (st.kind) {
      case 'list':
        applyList(name, s)
        break
      case 'check':
        if ('value' in s) el.checked = !!s.value
        break
      case 'signs':
        el.classList.toggle('hidden', st.visible === false)
        renderSignTable(el, st, WORD_TABLE)
        break
      case 'text':
        if (name === 'RichTextBoxNameComment' && 'img' in s) {
          const box = $('tpComImg')
          box.classList.toggle('hidden', !s.img)
          const im = box.querySelector('img')
          if (s.img && im.src !== s.img) im.src = s.img
          if (!s.img) im.removeAttribute('src')
        }
        if (name === 'TextBoxGenatriaH' || name === 'TextBoxGenatriaG') {
          if ('value' in s) renderGmOut(el, s.value)
          break
        }
        if (name === 'RichTextBoxWPprimitives') {
          if ('value' in s) renderPrimTable(el, s.value)
          break
        }
        if (name === 'RichTextBoxTrVariants') {
          // у шумерских текстов — примитивы выбранного знака (таблица) или варианты перевода (поле)
          const sp = !!st.sumPrim
          const primData = { rows: st.primRows || [], seli: -1 }
          $('trSumPrim').classList.toggle('hidden', !sp)
          if (sp) renderSignTable($('trSumPrim'), primData, PRIM_TABLE)
          if (sp) {
            el.classList.add('hidden')
            $('trPrim').classList.add('hidden')
            break
          }
          // у иврита — таблица примитивов, у шумерских текстов — варианты перевода (поле)
          const prim = !!st.prim
          $('trPrim').classList.toggle('hidden', !prim)
          el.classList.toggle('hidden', prim)
          if (prim) {
            if ('value' in s || 'prim' in s) renderPrimTable($('trPrim'), st.value)
            break
          }
        }
        if ('value' in s && !focused(el) && el.value !== s.value) {
          el.value = s.value
          if (el.hasAttribute('data-md')) renderMd(name)
        }
        if ('readOnly' in s && !el.hasAttribute('data-ro')) el.readOnly = !!s.readOnly
        break
      case 'combo':
        if (el.classList.contains('list')) {   // поле со списком в виде видимого списка
          applyList(name, s)
          break
        }
        if (el.tagName === 'SELECT') {
          if (s.items) {
            el.innerHTML = ''
            s.items.forEach((t, i) => { const o = document.createElement('option'); o.value = i; o.textContent = t; el.appendChild(o) })
          }
          if ('sel' in s || s.items) el.selectedIndex = st.sel
          break
        }
        if (s.items) {
          const dl = $(name + '_dl')
          dl.innerHTML = ''
          s.items.forEach((t) => { const o = document.createElement('option'); o.value = t; dl.appendChild(o) })
        }
        if ('value' in s && !focused(el) && el.value !== s.value) el.value = s.value
        break
      case 'image':
        if ('src' in s) {
          if (s.src) el.src = s.src
          else el.removeAttribute('src')
          el.classList.toggle('nosrc', !s.src)   // без картинки — без пустого места
        }
        break
      case 'rtf':
        // карточка (html) — оформленный вывод программы; иначе — цветной текст поля (RTF)
        if ('html' in s || 'value' in s) {
          const card = !!st.html
          el.classList.toggle('card', card)
          el.innerHTML = card ? st.html : rtfToHtml(st.value)
        }
        break
      case 'html':
        // оформленный вывод программы (план: оглавление, слова со знаком) — новый текст с начала
        if ('html' in s && el._html !== s.html) { el._html = s.html; el.innerHTML = s.html; el.scrollTop = 0 }
        break
      case 'button':
        if ('active' in s) el.classList.toggle('on', !!s.active)
        if ('hint' in s) {
          // кнопка якоря: что она создаст («+») или к чему перейдёт («→») при текущем выборе в тексте — рядом и в подсказке
          if (!el._hint) {
            el._hint = document.createElement('span')
            el._hint.className = 'ahint'
            el.parentNode.insertBefore(el._hint, el)
          }
          el._hint.textContent = s.hint || ''
          el._hint.style.display = s.hint ? '' : 'none'
          el.title = (s.hint ? s.hint + ' — ' : '') + T(el.dataset.tt)
        }
        break
      case 'label':
        if (el.tagName === 'BUTTON') break   // подпись-кнопка (Label19 — очистить): свой значок
        if ('value' in s) {
          if (name === 'LabelType') {
            el.textContent = s.value || 'type'
            el.classList.toggle('link', /^CF/.test(s.value || ''))   // шумерские корпуса: имя — на вкладку «Шумерские тексты»
          }
          else el.textContent = s.value === '-' ? '' : s.value
          if (name === 'LabelGodsMsg') el.classList.toggle('err', /^set |err|не /i.test(s.value || ''))
        }
        break
    }
  }

  // Вывод гематрии (поля TextBoxGenatriaH / G): строки программы через TAB — таблицей.
  // Строка без TAB: «reverse:», «----- Gadol -----» — заголовок, «-----» / «_____» — разделитель,
  // иначе — буквы (числа → буквы) крупно.
  function renderGmOut(el, text) {
    const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
    const lines = String(text || '').replace(/\r/g, '').split('\n')
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
    if (!lines.length) {
      el.innerHTML = `<div class="empty" data-t="gmEmpty">${esc(T('gmEmpty'))}</div>`
      return
    }
    const n = Math.max(1, ...lines.map((l) => l.split('\t').length))
    // слово иврита или греческого — ячейка без букв других алфавитов (перевод со вставками остаётся текстом)
    const other = /[A-Za-zЀ-ӿ]/
    const cls = (c) => (other.test(c) ? '' : /[֐-׿]/.test(c) ? 'he' : /[Ͱ-Ͽἀ-῿]/.test(c) ? 'el' : /^\s*\d+\s*$/.test(c) ? 'dim' : '')
    let html = '<table class="gmt"><tbody>'
    for (const line of lines) {
      const flat = line.replace(/\t/g, '').trim()
      if (!flat) continue
      if (/^[-_]{3,}$/.test(flat)) { html += `<tr class="h"><td colspan="${n}"></td></tr>`; continue }
      if (!line.includes('\t')) {
        const head = /^-{3,}.*-{3,}$/.test(flat) || /:$/.test(flat)
        if (head) html += `<tr class="h"><td colspan="${n}">${esc(flat.replace(/^-+\s*|\s*-+$/g, '').replace(/:$/, ''))}</td></tr>`
        else html += `<tr class="big"><td colspan="${n}" dir="auto">${esc(flat)}</td></tr>`
        continue
      }
      const cells = line.split('\t')
      while (cells.length < n) cells.push('')
      html += '<tr>' + cells.map((c, i) => {
        const k = cls(c)
        // текст не последнего столбца — в обёртке: ширина по тексту, перенос только длиннее предела
        const body = !k && i < cells.length - 1 ? `<div class="c">${esc(c)}</div>` : esc(c)
        return `<td class="${k}" dir="auto">${body}</td>`
      }).join('') + '</tr>'
    }
    el.innerHTML = html + '</tbody></table>'
    el.scrollTop = 0
  }

  // Что прячется вместе с элементом программы (его блок на странице)
  const VIS_TARGETS = {
    ListBoxWPBooks: ['booksBox'], RichTextBoxGodsComment: ['variantsBox'],
    ListBoxBooks: ['booksTPBox'], ListBoxChapters: ['chaptersBox', 'chaptersFilter'], RichTextBoxTrVariants: ['trBox'],
    RichTextBoxNameComment: ['tpVariantsBox'],
  }

  // ── действия: правка полей, выбор, нажатия ──
  // Правка поля уходит в программу с задержкой; перед нажатием в поле — сразу (flushSet)
  const pendingSet = {}
  function flushSet(id) {
    const f = pendingSet[id]
    if (f) { delete pendingSet[id]; f() }
  }
  // Однострочные поля в многострочной рамке: перевод имени встаёт в текст блоком ==(…)==, который
  // не переносит строк — Enter не вводится, переводы строк из вставки становятся пробелами
  const ONE_LINE = new Set(['TextBoxNameTranslate', 'TextBoxGodsNameTranslate'])
  ONE_LINE.forEach((id) => {
    const el = $(id)
    if (!el) return
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault() })
    el.addEventListener('input', () => {
      if (!/[\r\n]/.test(el.value)) return
      const pos = el.selectionStart
      const before = el.value.slice(0, pos).replace(/\s*[\r\n]+\s*/g, ' ')
      el.value = (before + el.value.slice(pos).replace(/\s*[\r\n]+\s*/g, ' '))
      el.setSelectionRange(before.length, before.length)
    })
  })
  document.querySelectorAll('input[type=text][id], textarea[id]').forEach((el) => {
    if (el.hasAttribute('data-md') || el.hasAttribute('data-local') || el.readOnly) return
    let t = 0
    const send = () => { delete pendingSet[el.id]; post({ __ui: 'set', c: el.id, v: el.value }) }
    el.addEventListener('input', () => { clearTimeout(t); pendingSet[el.id] = () => { clearTimeout(t); send() }; t = setTimeout(send, 250) })
    el.addEventListener('change', () => { clearTimeout(t); send() })
  })
  // Поле имени: набор — правка имени (остальные поля не трогаются); подсказки — выпадающим списком имён темы,
  // переход на имя — только выбором из списка (стрелки и Enter или щелчок), Escape — закрыть список
  const nameSug = { el: null, box: null, items: [], on: -1, t: 0 }
  function closeNameSug() {
    if (nameSug.box) nameSug.box.remove()
    nameSug.box = null; nameSug.items = []; nameSug.on = -1
  }
  function pickNameSug(i) {
    const it = nameSug.items[i], el = nameSug.el
    closeNameSug()
    if (!it || !el) return
    // в поле — выбранное имя (а не набранный кусок): отложенная отправка набора уходит уже с ним;
    // поле теряет фокус, чтобы его заполнила программа вместе с остальными полями имени
    el.value = it.name || el.value
    flushSet(el.id)
    post({ __ui: 'namePick', c: el.id, id: it.id })
    el.blur()
  }
  function showNameSug(m) {
    const el = nameSug.el
    if (!el || m.c !== el.id || document.activeElement !== el || m.q !== el.value.trim()) return
    closeNameSug()
    if (!m.items || !m.items.length) return
    nameSug.items = m.items
    const box = document.createElement('div')
    box.className = 'namesug'
    box.style.left = el.offsetLeft + 'px'
    box.style.top = (el.offsetTop + el.offsetHeight + 2) + 'px'
    box.style.minWidth = el.offsetWidth + 'px'
    m.items.forEach((it, i) => {
      const d = document.createElement('div')
      d.textContent = it.name || it.id
      if (it.orig) { const o = document.createElement('span'); o.className = 'o'; o.textContent = it.orig; d.appendChild(o) }
      d.title = (it.name || '') + (it.orig ? ' · ' + it.orig : '')
      d.addEventListener('mousedown', (ev) => { ev.preventDefault(); pickNameSug(i) })
      box.appendChild(d)
    })
    el.offsetParent.appendChild(box)
    nameSug.box = box
  }
  function markNameSug(i) {
    if (!nameSug.box) return
    nameSug.on = Math.max(0, Math.min(nameSug.items.length - 1, i))
    ;[...nameSug.box.children].forEach((d, k) => d.classList.toggle('on', k === nameSug.on))
    nameSug.box.children[nameSug.on]?.scrollIntoView({ block: 'nearest' })
  }
  // Текстовая панель: правка полей имени — подсветка кнопки сохранения ✔ (ButtonSetName) до сохранения или
  // перехода к другому имени (смены ID программой). Пишет программа значения сама — правкой это не считается:
  // подсветку зажигает только ввод пользователя.
  const TP_NAME_FIELDS = ['TextBoxName', 'TextBoxNameCut', 'TextBoxNameOriginal', 'TextBoxNameTranslate', 'TextBoxNameDesc']
  const tpNameDirty = (on) => { const b = $('ButtonSetName'); if (b) b.classList.toggle('dirty', on) }
  TP_NAME_FIELDS.forEach((id) => { const el = $(id); if (el) el.addEventListener('input', () => tpNameDirty(true)) })
  $('ButtonSetName')?.addEventListener('click', () => tpNameDirty(false))
  // Перевод и смысл: Enter — сохранить имя (как ✔), Shift+Enter — перевод строки в смысле
  ;['TextBoxNameTranslate', 'TextBoxNameDesc'].forEach((id) => {
    const el = $(id)
    if (!el) return
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
      e.preventDefault()
      flushSet(id)
      $('ButtonSetName')?.click()
      el.blur()   // Enter — сохранить и выйти из правки
    })
  })
  // Поле заметок: при выбранном имени — заметки имени (подсветка ✔), без имени — комментарий стиха (подсветка кнопки
  // комментария до её нажатия или перехода к другому стиху); выбран заголовок главы или стиха — правится заголовок,
  // кнопка комментария не подсвечивается
  const tpComDirty = (on) => { const b = $('ButtonTBSetComment'); if (b) b.classList.toggle('dirty', on) }
  const tpTitleSel = () => !!((state.Button4 && state.Button4.active) || (state.Button14 && state.Button14.active))
  $('RichTextBoxNameComment')?.addEventListener('input', () => {
    if ((state.TextBoxTPID && state.TextBoxTPID.value) || '') tpNameDirty(true)
    else if (!tpTitleSel()) tpComDirty(true)
  })
  $('ButtonTBSetComment')?.addEventListener('click', () => tpComDirty(false))
  // Картинка из буфера (Ctrl+V) в поле комментария — картинка комментария стиха (программа сохранит её с комментарием)
  ;['RichTextBoxNameComment', 'tpVariantsView'].forEach((id) => {
    $(id)?.addEventListener('paste', (e) => {
      const items = (e.clipboardData && e.clipboardData.items) || []
      const img = [...items].find((it) => it.kind === 'file' && /^image\//.test(it.type))
      if (!img) return
      e.preventDefault()
      const fr = new FileReader()
      fr.onload = () => { post({ __ui: 'commentImagePaste', data: String(fr.result || '') }); tpComDirty(true) }
      fr.readAsDataURL(img.getAsFile())
    })
  })

  // Поле «Оригинал» текстовой панели: слово не нашлось — выбор из слов стиха (иврит — номера Стронга с переводом)
  // или абзаца (шумерский) выпадающим списком при нажатии на поле; пункты — ComboBox6 программы
  function showOrigChoices() {
    const el = $('TextBoxNameOriginal'), st = state.ComboBox6
    const items = (st && st.items) || []
    if (!el || !items.length) return
    closeNameSug()
    nameSug.el = el
    nameSug.items = items.map((t, i) => ({ i, t }))
    const box = document.createElement('div')
    box.className = 'namesug'
    box.style.left = el.offsetLeft + 'px'
    box.style.top = (el.offsetTop + el.offsetHeight + 2) + 'px'
    box.style.minWidth = el.offsetWidth + 'px'
    items.forEach((t, i) => {
      const d = document.createElement('div')
      const last = /\s\+{3,}$/.test(t)          // выбиравшееся последним
      d.textContent = t.replace(/\s\+{3,}$/, '')
      if (last) d.classList.add('last')
      d.title = d.textContent
      d.addEventListener('mousedown', (ev) => {
        ev.preventDefault()
        closeNameSug()
        el.blur()   // поле в фокусе панель не перезаписывает — иначе оригинал, проставленный программой, не появится
        post({ __ui: 'select', c: 'ComboBox6', i })
      })
      box.appendChild(d)
    })
    const par = el.offsetParent
    par.appendChild(box)
    // список не выходит за край панели: не шире её, при нехватке места справа — сдвиг влево
    const pw = par.clientWidth
    box.style.maxWidth = Math.max(160, pw - 4) + 'px'
    if (box.offsetLeft + box.offsetWidth > pw - 2) box.style.left = Math.max(2, pw - box.offsetWidth - 2) + 'px'
    nameSug.box = box
  }
  {
    const el = $('TextBoxNameOriginal')
    if (el) {
      el.addEventListener('mousedown', () => setTimeout(showOrigChoices, 0))
      el.addEventListener('keydown', (e) => {
        if (nameSug.el !== el) return
        if (e.key === 'ArrowDown' && !nameSug.box) { e.preventDefault(); showOrigChoices(); markNameSug(0); return }
        if (!nameSug.box) return
        if (e.key === 'ArrowDown') { e.preventDefault(); markNameSug(nameSug.on + 1) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); markNameSug(nameSug.on - 1) }
        else if (e.key === 'Enter' && nameSug.on >= 0) { e.preventDefault(); const k = nameSug.on; closeNameSug(); e.target.blur(); post({ __ui: 'select', c: 'ComboBox6', i: k }) }
        else if (e.key === 'Escape') { e.preventDefault(); closeNameSug() }
      })
      el.addEventListener('focus', () => { nameSug.el = el })
      el.addEventListener('blur', () => setTimeout(() => { if (nameSug.el === el) closeNameSug() }, 150))
    }
  }

  ;['TextBoxWPName', 'TextBoxName'].forEach((id) => {
    const el = $(id)
    if (!el) return
    el.addEventListener('input', () => {
      nameSug.el = el
      clearTimeout(nameSug.t)
      const q = el.value.trim()
      if (!q) { closeNameSug(); return }
      nameSug.t = setTimeout(() => post({ __ui: 'nameSuggest', c: id, q }), 200)
    })
    el.addEventListener('keydown', (e) => {
      if (!nameSug.box || nameSug.el !== el) return
      if (e.key === 'ArrowDown') { e.preventDefault(); markNameSug(nameSug.on + 1) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); markNameSug(nameSug.on - 1) }
      else if (e.key === 'Enter' && nameSug.on >= 0) { e.preventDefault(); pickNameSug(nameSug.on) }
      else if (e.key === 'Escape') { e.preventDefault(); closeNameSug() }
    })
    el.addEventListener('blur', () => setTimeout(() => { if (nameSug.el === el) closeNameSug() }, 150))
  })

  // Нажатия в полях, чьи обработчики в программе читают выделение или место нажатия (MouseUp, DoubleClick).
  // У оформленного текста (окно сведений) место — по тексту блока: он совпадает с текстом поля программы.
  function textOffset(el, node, off) {
    const r = document.createRange()
    r.setStart(el, 0)
    try { r.setEnd(node, off) } catch (e) { return 0 }
    return r.toString().length
  }
  function divSelection(el, ev) {
    const sel = getSelection()
    if (sel && !sel.isCollapsed && el.contains(sel.anchorNode) && el.contains(sel.focusNode)) {
      const a = textOffset(el, sel.anchorNode, sel.anchorOffset)
      const b = textOffset(el, sel.focusNode, sel.focusOffset)
      return [Math.min(a, b), Math.max(a, b)]
    }
    const c = document.caretRangeFromPoint && document.caretRangeFromPoint(ev.clientX, ev.clientY)
    const o = c && el.contains(c.startContainer) ? textOffset(el, c.startContainer, c.startOffset) : 0
    return [o, o]
  }
  document.querySelectorAll('[data-mouse]').forEach((el) => {
    const send = (ev, kind) => {
      if (el.classList.contains('card')) return   // у карточки места в тексте поля нет
      flushSet(el.id)
      const [a, b] = 'selectionStart' in el ? [el.selectionStart, el.selectionEnd] : divSelection(el, ev)
      post({ __ui: 'mouse', c: el.id, ev: kind, s: a, e: b })
    }
    el.addEventListener('mouseup', (ev) => send(ev, 'up'))
    el.addEventListener('dblclick', (ev) => send(ev, 'dbl'))
  })
  document.querySelectorAll('select[data-sel]').forEach((el) => {
    el.addEventListener('change', () => post({ __ui: 'select', c: el.id, i: el.selectedIndex }))
  })
  document.querySelectorAll('input[type=checkbox][id], input[type=radio][id]').forEach((el) => {
    el.addEventListener('change', () => post({ __ui: 'set', c: el.id, v: el.checked }))
  })
  // Выделение в полях заметок: кнопки B, +↓ и т. п. работают с ним
  let notesSel = null
  const mdSel = {}
  ;['RichTextBoxNameComment', 'RichTextBoxGodsComment'].forEach((id) => {
    const el = $(id)
    const keep = () => {
      mdSel[id] = { s: el.selectionStart, e: el.selectionEnd }
      if (id === 'RichTextBoxNameComment') notesSel = { c: el.id, s: el.selectionStart, e: el.selectionEnd }
    }
    ;['select', 'keyup', 'mouseup', 'blur'].forEach((ev) => el.addEventListener(ev, keep))
  })
  document.querySelectorAll('button.mdbold').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.for
      const el = $(id)
      const sel = mdSel[id]
      if (!sel || sel.e <= sel.s) return
      const v = el.value
      const mid = v.slice(sel.s, sel.e)
      const bold = /^\*\*[\s\S]*\*\*$/.test(mid)
      el.value = v.slice(0, sel.s) + (bold ? mid.slice(2, -2) : '**' + mid + '**') + v.slice(sel.e)
      mdSel[id] = { s: sel.s, e: sel.e + (bold ? -4 : 4) }
      MD_BOXES[id].send(el.value)
      renderMd(id)
    })
  })
  document.querySelectorAll('button[id]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = { __ui: 'click', c: el.id }
      if (layout === 'tp' && notesSel) m.sel = notesSel
      post(m)
    })
  })
  $('LabelType').addEventListener('click', () => { if ($('LabelType').classList.contains('link')) post({ __ui: 'click', c: 'LabelType' }) })
  ;['ListBoxWPBooks', 'ListBoxItems', 'ListBoxBooks', 'ListBoxChapters',
    'ListBox1', 'ListBox3', 'ListBox4', 'ListBox5', 'ListBox6', 'ComboBox8', 'ComboBox2', 'ComboBox3'].forEach((id) => {
    $(id).addEventListener('click', (e) => {
      const d = e.target.closest('div[data-i]')
      if (d) post({ __ui: 'select', c: id, i: Number(d.dataset.i) })
    })
  })

  // Поиск по списку страниц (глав) — только на странице, программа не меняется
  const LIST_FILTER = { ListBoxItems: 'itemsFilter', ListBoxChapters: 'chaptersFilter' }
  function applyFilter(listId, filterId) {
    const q = $(filterId).value.trim().toLowerCase()
    $(listId).querySelectorAll('div').forEach((d) => d.classList.toggle('hidden', !!q && !d.textContent.toLowerCase().includes(q)))
  }
  for (const [listId, filterId] of Object.entries(LIST_FILTER)) $(filterId).addEventListener('input', () => applyFilter(listId, filterId))

  // Варианты (Markdown): по умолчанию — оформленный вид (как прежнее поле с форматированием), нажатие —
  // правка исходного Markdown. Программа переводит его в своё поле и обратно при сохранении имени.
  function mdInline(t) {
    t = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    t = t.replace(/&lt;(\/?)(b|i|u)&gt;/gi, '<$1$2>')   // теги выделения, которые ставит программа (bold)
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>')
    t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/__([^_]+)__/g, '<b>$1</b>')
    t = t.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>').replace(/(^|\W)_([^_\s][^_]*?)_(?!\w)/g, '$1<i>$2</i>')
    t = t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    return t
  }
  function mdToHtml(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n')
    let out = ''
    let para = []
    const lists = []   // открытые списки: {tag, indent}
    const flushPara = () => { if (para.length) { out += '<p>' + para.map(mdInline).join('<br>') + '</p>'; para = [] } }
    const closeLists = (indent) => {
      while (lists.length && lists[lists.length - 1].indent >= indent) out += '</' + lists.pop().tag + '>'
    }
    for (const raw of lines) {
      const line = raw.replace(/\t/g, '    ')
      if (!line.trim()) { flushPara(); closeLists(-1); continue }
      let m
      if ((m = /^\s*(#{1,6})\s+(.*)$/.exec(line))) {
        flushPara(); closeLists(-1)
        const n = Math.min(6, m[1].length + 2)
        out += `<h${n}>${mdInline(m[2])}</h${n}>`
      } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
        flushPara(); closeLists(-1); out += '<hr>'
      } else if ((m = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(line))) {
        flushPara()
        const indent = m[1].length
        const tag = /\d/.test(m[2]) ? 'ol' : 'ul'
        closeLists(indent + 1)
        if (!lists.length || lists[lists.length - 1].indent < indent) {
          lists.push({ tag, indent })
          out += '<' + tag + '>'
        }
        out += '<li>' + mdInline(m[3]) + '</li>'
      } else if ((m = /^\s*>\s?(.*)$/.exec(line))) {
        flushPara(); closeLists(-1)
        out += '<blockquote>' + mdInline(m[1]) + '</blockquote>'
      } else {
        closeLists(-1)
        para.push(line.trim())
      }
    }
    flushPara(); closeLists(-1)
    return out
  }
  // Веб-панель: варианты — Markdown (программа переводит его в своё поле с форматированием);
  // текстовая панель: варианты — простой текст поля программы (столбцы через табуляцию, пустые строки),
  // он показывается как есть, с выделением <b>, <i>, <u>, которое ставит программа
  const MD_BOXES = {
    RichTextBoxGodsComment: { view: 'variantsView', send: (v) => post({ __ui: 'variants', md: v }) },
    RichTextBoxNameComment: { view: 'tpVariantsView', plain: true, send: (v) => post({ __ui: 'set', c: 'RichTextBoxNameComment', v }) },
  }
  function plainToHtml(t) {
    t = String(t || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '')
    t = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return t.replace(/&lt;(\/?)(b|i|u)&gt;/gi, '<$1$2>')
  }
  function renderMd(id) {
    const box = MD_BOXES[id]
    $(box.view).classList.toggle('plain', !!box.plain)
    const html = box.plain ? plainToHtml($(id).value) : mdToHtml($(id).value)
    $(MD_BOXES[id].view).innerHTML = html || `<p class="ph">${T('notes')}</p>`
  }
  function renderAllMd() { Object.keys(MD_BOXES).forEach(renderMd) }

  // Видимые символы исходника: позиции непробельных символов, которые показывает оформленный вид
  // (служебная разметка Markdown и теги <b>/<i>/<u> пропускаются). По ним щелчок и выделение
  // в оформленном виде переводятся в позиции исходного текста — без конфликта с разметкой.
  function visibleMap(src, plain) {
    const vis = []
    const tagAt = (i) => { const m = /^<\/?(b|i|u)>/i.exec(src.slice(i, i + 4)); return m ? m[0].length : 0 }
    if (plain) {
      for (let i = 0; i < src.length; i++) {
        const tl = src[i] === '<' ? tagAt(i) : 0
        if (tl) { i += tl - 1; continue }
        if (!/\s/.test(src[i])) vis.push(i)
      }
      return vis
    }
    let pos = 0
    for (const line of src.split('\n')) {
      const lineStart = pos
      pos += line.length + 1
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) continue                       // черта
      const pre = /^\s*#{1,6}\s+/.exec(line) || /^\s*([-*•]|\d+[.)])\s+/.exec(line) || /^\s*>\s?/.exec(line)
      let i = pre ? pre[0].length : 0
      while (i < line.length) {
        const ch = line[i]
        if (ch === '<') { const tl = tagAt(lineStart + i); if (tl) { i += tl; continue } }
        if (ch === '[') {
          const m = /^\[([^\]]+)\]\((https?:[^)\s]+)\)/.exec(line.slice(i))
          if (m) {                                                                 // ссылка: виден только текст
            for (let k = 0; k < m[1].length; k++) if (!/\s/.test(m[1][k])) vis.push(lineStart + i + 1 + k)
            i += m[0].length
            continue
          }
        }
        if (ch === '*' || ch === '_' || ch === '`') { i++; continue }              // выделение и код
        if (!/\s/.test(ch)) vis.push(lineStart + i)
        i++
      }
    }
    return vis
  }
  // Сколько непробельных символов видно в оформленном виде до точки (node, offset); и пробел ли перед ней
  function visibleBefore(view, node, offset) {
    const r = document.createRange()
    r.setStart(view, 0)
    try { r.setEnd(node, offset) } catch (e) { return { n: 0, gap: false } }
    const t = r.toString()
    // начало блока (абзац, пункт списка, заголовок, цитата) — тоже «после пробела»: курсор перед следующим символом
    let gap = /\s$/.test(t)
    const el = node.nodeType === 1 ? node : node.parentElement
    const block = el && el.closest ? el.closest('p,li,h1,h2,h3,h4,h5,h6,blockquote') : null
    if (!gap && block && view.contains(block)) {
      const rb = document.createRange()
      rb.setStart(block, 0)
      try { rb.setEnd(node, offset); gap = !/\S/.test(rb.toString()) } catch (e) { }
    }
    return { n: (t.match(/\S/g) || []).length, gap }
  }
  // Позиция исходника для точки оформленного вида: курсор — после предыдущего видимого символа,
  // а после пробела или в начале строки — перед следующим
  function srcPos(vis, b, startOfSel) {
    if (!vis.length) return 0
    if (b.n <= 0) return vis[0]
    if (b.n >= vis.length) return vis[vis.length - 1] + 1
    return (startOfSel || b.gap) ? vis[b.n] : vis[b.n - 1] + 1
  }

  for (const [id, box] of Object.entries(MD_BOXES)) {
    const el = $(id)
    const view = $(box.view)
    let t = 0
    const send = () => box.send(el.value)
    // Правка: курсор — в место щелчка, выделенное в оформленном виде — выделено и в поле правки
    const edit = (e) => {
      let a = null, z = null
      const vis = visibleMap(el.value, !!box.plain)
      const sel = window.getSelection()
      if (sel && sel.rangeCount && !sel.isCollapsed && view.contains(sel.anchorNode) && view.contains(sel.focusNode)) {
        const r = sel.getRangeAt(0)
        a = srcPos(vis, visibleBefore(view, r.startContainer, r.startOffset), true)
        z = srcPos(vis, visibleBefore(view, r.endContainer, r.endOffset), false)
      } else if (e && document.caretRangeFromPoint) {
        const r = document.caretRangeFromPoint(e.clientX, e.clientY)
        if (r && view.contains(r.startContainer)) a = z = srcPos(vis, visibleBefore(view, r.startContainer, r.startOffset), false)
      }
      view.classList.add('hidden')
      el.classList.remove('hidden')
      if (a != null) {
        if (z < a) z = a
        el.setSelectionRange(a, z)
      }
      el.focus()                       // фокус после выделения — поле прокручивается к курсору
    }
    view.addEventListener('click', (e) => { if (!e.target.closest('a')) edit(e) })
    // в программу — при выходе из поля (набор её не пересчитывает)
    el.addEventListener('blur', () => {
      clearTimeout(t)
      send()
      el.classList.add('hidden')
      view.classList.remove('hidden')
      renderMd(id)
    })
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.blur() })
  }
  // Примитивы — таблица «буква — слово — смысл», как на графе; правится только смысл.
  // Программа хранит строки «буква[*][ описание] <TAB> слово <TAB> смысл <TAB> формула»: описание и формула
  // не показываются и остаются как есть; правка смысла меняет его сегмент и отдаёт текст программе
  // (кнопка «Сохранить» пишет через прежний разбор строк). Нажатие на букву или слово — подсветка имён
  // с этим примитивом.
  function renderPrimTable(wrap, text) {
    if (wrap.contains(document.activeElement)) return
    const primLines = (wrap._lines = String(text || '').split('\n'))
    const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
    let html = '<table class="prim"><tbody>'
    let lxxHead = false
    primLines.forEach((line, i) => {
      if (!line.trim()) return
      const seg = line.split('\t')
      const head = (seg[0] || '').trim()
      const letter = head.split(/\s+/)[0] || ''
      // разделитель слов текста (строка из «_») — тонкая линия на всю ширину, не в столбце буквы
      if (/^_{3,}$/.test(letter) && !(seg[1] || '').trim() && !(seg[2] || '').trim()) {
        html += '<tr class="sep"><td colspan="3"></td></tr>'
        return
      }
      // черта «═» — граница иврита и Септуагинты; следующая строка — заголовок греческого слова
      // (форма ← лемма, Стронг, глосса, стих LXX) на всю ширину, без правки
      if (/^═{3,}$/.test(letter)) {
        html += '<tr class="sep lang"><td colspan="3"></td></tr>'
        lxxHead = true
        return
      }
      if (lxxHead) {
        lxxHead = false
        const rest = seg.slice(1).map((s) => s.trim()).filter(Boolean).join(' · ')
        html += `<tr class="lxx"><td colspan="3" dir="auto"><b>${esc(head)}</b>${rest ? ' ' + esc(rest) : ''}</td></tr>`
        return
      }
      const extra = letter.endsWith('*')
      // египетский иероглиф: описание (код, функция, чтение) — в подсказке к знаку, в столбце — только знак
      const eg = /[\u{13000}-\u{143FF}]/u.test(letter)
      const desc = eg ? head.slice(letter.length).trim() : ''
      html += `<tr data-i="${i}"${extra ? ' class="extra"' : ''}><td class="letter${eg ? ' eg' : ''}"${desc ? ` title="${esc(desc)}"` : ''}>` +
        `${esc(letter.replace(/\*$/, ''))}</td>` +
        `<td class="word"><div class="w">${esc(seg[1] || '')}</div></td>` +
        `<td class="mean"><input value="${esc(seg[2] || '')}"></td></tr>`
    })
    wrap.innerHTML = html + '</tbody></table>'
  }
  // Таблицы: веб-панель — поле RichTextBoxWPprimitives, текстовая панель (иврит) — RichTextBoxTrVariants;
  // у текстовой двойное нажатие — список имён с примитивом (как прежде)
  const PRIM_TABLES = [
    { wrap: 'RichTextBoxWPprimitives', c: 'RichTextBoxWPprimitives', save: 'ButtonWPPrimSave', dbl: false },
    { wrap: 'trPrim', c: 'RichTextBoxTrVariants', save: 'ButtonSavePrimitives', dbl: true },
  ]
  for (const pt of PRIM_TABLES) {
    const wrap = $(pt.wrap)
    wrap.addEventListener('input', (e) => {
      const tr = e.target.closest('tr[data-i]')
      if (tr) tr.classList.add('dirty')
    })
    wrap.addEventListener('keydown', (e) => {
      const tr = e.target.closest('tr[data-i]')
      if (!tr || !wrap._lines || !e.target.matches('td.mean input')) return
      const i = Number(tr.dataset.i)
      const seg = (wrap._lines[i] || '').split('\t')
      while (seg.length < 3) seg.push('')
      if (e.key === 'Enter') {
        e.preventDefault()
        seg[2] = e.target.value.replace(/[\t\r\n]+/g, ' ')
        wrap._lines[i] = seg.join('\t')
        tr.classList.remove('dirty')
        post({ __ui: 'set', c: pt.c, v: wrap._lines.join('\n') })
        post({ __ui: 'click', c: pt.save })
        e.target.blur()   // Enter — сохранить и выйти из правки
      } else if (e.key === 'Escape') {
        e.target.value = seg[2]
        tr.classList.remove('dirty')
        e.target.blur()
      }
    })
    // правка смысла: начало — программе (что затрагивается), конец — очистка поля. Набор не пересчитывает
    // окно (пересчёт тормозит ввод) — новый смысл виден в нём после сохранения
    let impactT = 0
    const impact = (inp) => {
      const tr = inp.closest('tr[data-i]')
      if (tr) post({ __ui: 'primFocus', c: pt.c, i: Number(tr.dataset.i), mean: inp.value })
    }
    wrap.addEventListener('focusin', (e) => { if (e.target.matches('td.mean input')) { clearTimeout(impactT); impact(e.target) } })
    wrap.addEventListener('focusout', (e) => {
      if (!e.target.matches('td.mean input')) return
      clearTimeout(impactT)
      // фокус перешёл в смысл другой строки — её focusin покажет своё
      setTimeout(() => { if (!wrap.contains(document.activeElement) || !document.activeElement.matches('td.mean input')) post({ __ui: 'primFocus', c: pt.c, i: -1 }) }, 0)
    })
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('td.mean')) return
      const tr = e.target.closest('tr[data-i]')
      // Пустое место (i = -1) — сброс подсветки имён, как в прежнем поле
      post({ __ui: 'primLine', c: pt.c, i: tr ? Number(tr.dataset.i) : -1 })
    })
    if (pt.dbl) {
      wrap.addEventListener('dblclick', (e) => {
        if (e.target.closest('td.mean')) return
        const tr = e.target.closest('tr[data-i]')
        if (tr) post({ __ui: 'primLine', c: pt.c, i: Number(tr.dataset.i), dbl: true })
      })
    }
  }

  // RTF поля программы (цветной текст плана) -> HTML: цвета, жирный, курсив, подчёркивание, переносы
  function rtfToHtml(rtf) {
    rtf = String(rtf || '')
    if (!rtf) return ''
    const decoders = {}
    const decoderFor = (cpName) => {
      if (!(cpName in decoders)) { try { decoders[cpName] = new TextDecoder(cpName) } catch (e) { decoders[cpName] = null } }
      return decoders[cpName]
    }
    const acp = /\\ansicpg(\d+)/.exec(rtf)
    const docCp = acp ? 'windows-' + acp[1] : 'windows-1252'
    // \fcharset -> кодовая страница (кириллица 204, иврит 177, греческий 161 …)
    const CHARSET_CP = { 0: docCp, 1: docCp, 161: 'windows-1253', 162: 'windows-1254', 163: 'windows-1258', 177: 'windows-1255',
      178: 'windows-1256', 186: 'windows-1257', 204: 'windows-1251', 222: 'windows-874', 238: 'windows-1250' }
    const fontCp = {}   // номер шрифта -> кодовая страница
    let defFont = null
    let ftblFont = null
    const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const colors = []
    let cc = null
    let g = { b: false, i: false, u: false, cf: 0, hl: 0, skip: false, ctbl: false, ftbl: false, f: null, uc: 1 }
    const stack = []
    let out = ''
    let span = null
    let bytes = []
    let ucSkip = 0
    const color = (n) => (colors[n] ? `rgb(${colors[n].join(',')})` : '')
    const text = (t) => {
      if (g.skip || !t) return
      const key = [g.b, g.i, g.u, g.cf, g.hl].join()
      if (span !== key) {
        if (span !== null) out += '</span>'
        let css = ''
        if (g.b) css += 'font-weight:600;'
        if (g.i) css += 'font-style:italic;'
        if (g.u) css += 'text-decoration:underline;'
        if (color(g.cf)) css += 'color:' + color(g.cf) + ';'
        if (color(g.hl)) css += 'background:' + color(g.hl) + ';'
        out += '<span style="' + css + '">'
        span = key
      }
      out += esc(t)
    }
    const flush = () => {
      if (!bytes.length) return
      const b = bytes
      bytes = []
      const f = g.f !== null ? g.f : defFont
      const dec = decoderFor((f !== null && fontCp[f]) || docCp)
      text(dec ? dec.decode(new Uint8Array(b)) : String.fromCharCode.apply(null, b))
    }
    let i = 0
    while (i < rtf.length) {
      const c = rtf[i]
      if (c === '{') { flush(); stack.push(Object.assign({}, g)); i++; continue }
      if (c === '}') { flush(); g = stack.pop() || g; i++; continue }
      if (c === '\\') {
        const nx = rtf[i + 1]
        if (nx === "'") {
          const h = parseInt(rtf.substr(i + 2, 2), 16)
          i += 4
          if (ucSkip > 0) { ucSkip--; continue }
          if (!isNaN(h)) bytes.push(h)
          continue
        }
        if (nx === '\\' || nx === '{' || nx === '}') { flush(); text(nx); i += 2; continue }
        if (nx === '*') { g.skip = true; i += 2; continue }
        if (nx === '~') { flush(); text('\u00a0'); i += 2; continue }
        if (nx === '\n' || nx === '\r') { flush(); text('\n'); i += 2; continue }
        const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.substr(i, 48))
        if (!m) { i += 2; continue }
        i += m[0].length
        flush()
        const w = m[1]
        const n = m[2] !== undefined ? parseInt(m[2], 10) : null
        switch (w) {
          case 'fonttbl': g.skip = true; g.ftbl = true; break
          case 'deff': defFont = n; break
          case 'f': if (g.ftbl) ftblFont = n; else g.f = n; break
          case 'fcharset': if (g.ftbl && ftblFont !== null && CHARSET_CP[n]) fontCp[ftblFont] = CHARSET_CP[n]; break
          case 'stylesheet': case 'info': case 'pict': case 'header': case 'footer':
          case 'generator': case 'listtable': case 'listoverridetable': case 'themedata': case 'latentstyles':
            g.skip = true; break
          case 'colortbl': g.skip = true; g.ctbl = true; cc = [0, 0, 0]; break
          case 'red': if (cc) cc[0] = n || 0; break
          case 'green': if (cc) cc[1] = n || 0; break
          case 'blue': if (cc) cc[2] = n || 0; break
          case 'par': case 'line': text('\n'); break
          case 'tab': text('\t'); break
          case 'b': g.b = n !== 0; break
          case 'i': g.i = n !== 0; break
          case 'ul': g.u = n !== 0; break
          case 'ulnone': g.u = false; break
          case 'cf': g.cf = n || 0; break
          case 'highlight': case 'cb': g.hl = n || 0; break
          case 'plain': g.b = g.i = g.u = false; g.cf = 0; g.hl = 0; break
          case 'uc': g.uc = n || 0; break
          case 'u': {
            let code = n || 0
            if (code < 0) code += 65536
            text(String.fromCharCode(code))
            ucSkip = g.uc
            break
          }
        }
        continue
      }
      if (c === '\r' || c === '\n') { i++; continue }
      if (g.ctbl) {
        // таблица цветов: «;» закрывает цвет; первый пустой — цвет по умолчанию
        if (c === ';') { colors.push(cc && (cc[0] || cc[1] || cc[2] || colors.length) ? cc : null); cc = [0, 0, 0] }
        i++
        continue
      }
      if (ucSkip > 0) { ucSkip--; i++; continue }
      bytes.push(c.charCodeAt(0) & 255)
      i++
    }
    flush()
    if (span !== null) out += '</span>'
    return out.replace(/\n$/, '')
  }

  // ── фреймы текста: тот же webView2.js, сообщения — через страницу ──
  let contentScript = ''
  const frameName = { content: 'content', nameInfo: 'nameinfo' }
  window.__wpFromFrame = function (which, m) {
    post({ __ui: frameName[which] || which, m: typeof m === 'string' ? m : JSON.stringify(m) })
  }
  function frameDoc(which, html) {
    // Переходник канала программы во фрейме. У фрейма в WebView2 есть свой встроенный window.chrome.webview
    // (его сообщения программа не слушает), и присваивание его не заменяет — подменяется window.chrome целиком.
    const shim = '<script>(function(){var wv={postMessage:function(m){' +
      'try{parent.__wpFromFrame(' + JSON.stringify(which) + ',m)}catch(e){}},addEventListener:function(){},removeEventListener:function(){}};' +
      'try{Object.defineProperty(window,"chrome",{value:{webview:wv},configurable:true,writable:true})}catch(e){}' +
      'if(!window.chrome||window.chrome.webview!==wv){try{Object.defineProperty(window.chrome,"webview",{value:wv,configurable:true,writable:true})}catch(e){}}' +
      // Ссылки — как в прежнем окне текста: обычное нажатие выбирает имя или слово (webView2.js отменяет переход),
      // Shift — переход (статья Википедии в панели, с «Назад»), Ctrl — в новом окне (в браузере). Страницы чужих
      // сайтов во фрейм не загружаются, поэтому переход — через программу; webView2.js этого нажатия не видит.
      'document.addEventListener("mousedown",function(e){if(!(e.shiftKey||e.ctrlKey||e.metaKey))return;' +
      'var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href")||"";' +
      'if(h.charAt(0)==="#"||/^javascript:/i.test(h)||!/^https?:/i.test(a.href))return;' +
      'e.preventDefault();e.stopImmediatePropagation();parent.__wpLink(a.href,!e.shiftKey)},true);' +
      // Ссылки на разделы той же страницы (оглавление, сноски): у документа srcdoc базовый адрес — адрес панели,
      // и «#раздел» увёл бы фрейм на панель (пустой экран). Поэтому — прокрутка к разделу без перехода.
      'document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href^=\'#\']");if(!a)return;' +
      'e.preventDefault();var id=decodeURIComponent(a.getAttribute("href").slice(1));' +
      'var t=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);' +
      'if(t)t.scrollIntoView({block:"start"});else if(!id||id==="top")window.scrollTo(0,0)});' +
      '})();<\/script><script>' + contentScript.replace(/<\/script/gi, '<\\/script') + '<\/script>'
    // картинки текста — не выше 30% высоты окна, с сохранением пропорций (и не шире окна)
    const imgCss = which === 'content'
      ? '<style>img{max-height:30vh!important;max-width:100%!important;width:auto!important;height:auto!important;object-fit:contain}</style>' : ''
    html = String(html || '')
    const m = /^\s*<!doctype[^>]*>/i.exec(html)
    return m ? m[0] + shim + imgCss + html.slice(m[0].length) : shim + imgCss + html
  }
  window.__wpLink = (href, external) => post({ __ui: 'link', href, external: !!external })
  const NAMEINFO_CSS = '<style>html,body{margin:0;background:#fff}' +
    'body{padding:2px 6px;font:13px/1.4 "Segoe UI",system-ui,sans-serif;color:#1f2328}' +
    'p,ul,ol,blockquote,.kinship-title{margin:0 0 4px;padding-top:0;padding-bottom:0}' +
    'ul,ol{padding-left:18px}li{margin:0}h1,h2,h3,h4{margin:4px 0 2px;font-size:14px}' +
    '.kinship-block{line-height:1.4}</style>'

  const content = $('content')
  content.addEventListener('load', () => post({ __ui: 'contentLoaded' }))
  // Скрипт во фрейме текста: результат — как у ExecuteScriptAsync (значение, сериализуемое в JSON)
  window.__wpExec = function (js) {
    try {
      const w = content.contentWindow
      return w && w.eval ? w.eval(js) : null
    } catch (e) {
      return null
    }
  }

  // ── сообщения программы ──
  function onHost(e) {
    const m = e.data
    if (!m || typeof m !== 'object') return
    switch (m.t) {
      case 'init':
        contentScript = m.script || ''
        if (m.layout) setLayout(m.layout)
        if (m.lang) { lang = m.lang; applyLang() }
        break
      case 'layout':
        setLayout(m.v)
        break
      case 'lang':
        lang = m.lang === 'ru' ? 'ru' : 'en'
        applyLang()
        break
      case 'state':
        for (const [k, v] of Object.entries(m.c || {})) apply(k, v)
        break
      case 'content':
        content.srcdoc = frameDoc('content', m.html)
        break
      case 'nameSuggest':
        showNameSug(m)
        break
      case 'primImpact': {
        // слой поверх нижнего окна панели; пусто — слой скрыт, под ним прежнее содержимое
        const box = $(m.panel === 'wp' ? 'wpPrimImpact' : 'tpPrimImpact')
        const under = $(m.panel === 'wp' ? 'nameInfo' : 'RichTextBoxPlan')
        box.innerHTML = m.html || ''
        box.classList.toggle('hidden', !m.html)
        under.classList.toggle('under-impact', !!m.html)
        break
      }
      case 'nameInfo':
        // Оформление — как у поля вариантов (.md); стиль в конце документа, поверх стилей программы
        $('nameInfo').srcdoc = frameDoc('nameInfo', (m.html || '') + NAMEINFO_CSS)
        $('nameInfo').classList.toggle('hidden', !m.html)
        break
    }
  }
  $('tpComImg').querySelector('button').addEventListener('click', () => post({ __ui: 'tpCmd', n: 'commentImageRemove' }))
  applyLang()
  if (host) host.addEventListener('message', onHost)
  post({ __ui: 'ready' })
})()
