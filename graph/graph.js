// Скопировано из GenesisTools/graph.js при сборке сайта; не править здесь.
﻿const state = {
    anchors: [],
    brainFragments: {},
    relations: [],
    spaces: [],
    labels: [],
    selected: null,
    isDirty: false
};

const imageCache = {};

// Режим просмотра графа, построенного ИИ: данные приходят из слоя agents, правки не сохраняются.
// Хост открывает такой граф в отдельном окне и игнорирует все сообщения, меняющие данные.
let graphReadOnly = false;
let graphBanner = '';
// Размер, выбранный для подписи последним, — размер новых подписей (хранится в виде графа); 0 — по умолчанию
let lastLabelFontSize = 0;

let dpr = window.devicePixelRatio || 1;

// ===============================
// СЛОИ ГЛУБИНЫ
// Карточка приписана к слою 0..MAX_DEPTH и рисуется в масштабе своего слоя:
// слой 0 — 100 %, 1 — 50 %, 2 — 25 % и так далее. Масштаб полотна умножается
// на масштаб слоя, поэтому вложенные сюжеты уходят вглубь, не загромождая поле.
const MAX_DEPTH = 10;

function nodeDepth(a) {
    return Math.max(0, Math.min(MAX_DEPTH, (a && a.depth) || 0));
}

function nodeScale(a) {
    return Math.pow(0.5, nodeDepth(a));
}

// Ширина по умолчанию: шире прежней (200 и 300) при крупных шрифтах — в обзорном виде текст читается, высота карточки
// (а с ней плотность раскладки) почти та же. Карточки с прежней стандартной шириной получают новую (calcHeight).
// Размеры карточек задаёт пользователь (кнопка «Вид», cardStyle; хранится в виде графа) — ниже значения по умолчанию
let CARD_W = 260;
let STORY_W = 380;
const OLD_CARD_W = 200;
const OLD_STORY_W = 300;
const STORY_MIN_W = 160;
// Карточка истории: название чуть крупнее, смысл чуть мельче
// Название истории — серым, чуть меньше смысла (отличается от него цветом и размером)
let STORY_TITLE_FONT = 31;
let STORY_TITLE_CSS = STORY_TITLE_FONT + 'px Segoe UI';
const STORY_TITLE_COLOR = '#a0a0a0';
let STORY_MEAN_FONT = 33;
let STORY_TITLE_LH = Math.ceil(STORY_TITLE_FONT * 1.35);
let STORY_MEAN_LH = Math.ceil(STORY_MEAN_FONT * 1.35);

// Вид карточек: ширина имени и истории, ширина картинки, шрифты; правится в панели «Вид» с мгновенным пересчётом
// nameFont — имя и перевод (как название истории), nameMeanFont — смысл имени (как смысл истории)
const CARD_STYLE_DEFAULT = { cardW: 260, storyW: 380, nameFont: 30, nameMeanFont: 30, noteFont: 18, storyTitleFont: 31, storyMeanFont: 33,
    storyNoteFont: 18, footFont: 15, spaceFont: 45, groupFont: 30 };
let cardStyle = Object.assign({}, CARD_STYLE_DEFAULT);
function applyCardStyle() {
    CARD_W = cardStyle.cardW;
    STORY_W = cardStyle.storyW;
    STORY_TITLE_FONT = cardStyle.storyTitleFont;
    STORY_TITLE_CSS = STORY_TITLE_FONT + 'px Segoe UI';
    STORY_MEAN_FONT = cardStyle.storyMeanFont;
    STORY_TITLE_LH = Math.ceil(STORY_TITLE_FONT * 1.35);
    STORY_MEAN_LH = Math.ceil(STORY_MEAN_FONT * 1.35);
}
const MIN_SCALE = 0.0125;   // нижняя граница масштаба (была 0.05 — в 4 раза меньше: большие подложки целиком)
const MAX_SCALE = 3;

function cardWidth(a) {
    if (isThemeCard(a)) return (a.w > 0) ? a.w : THEME_W;
    if (isStoryCard(a)) return (a.w > 0) ? a.w : STORY_W;
    return CARD_W;
}

// Размеры карточки на полотне — с учётом её слоя
function nodeW(a) { return (a.w || cardWidth(a)) * nodeScale(a); }
function nodeH(a) { return a.h * nodeScale(a); }

const view = {
    scale: 1,
    offsetX: 0,
    offsetY: 0
};

let viewReady = false;

let dragStart = { x: 0, y: 0 };

let hoverTarget = null;
let hoverMeaning = null;
let hoverNote = null;
let hoverNoteToggle = null;
let hoverInfo = null;
let hoverBrainDot = null;
let groupBrainDots = [];
let pendingGroupBrain = null;

let pendingView = null;

let suppressViewExport = true;

// ===============================
// RELATION TYPES
// ===============================
const STORY_COLOR = '#243544';
// Фоны истории на выбор (меню карточки → «Фон истории»): тёмные, чтобы светлый текст читался; первый — обычный
// (синий, коричневый, зелёный, бордовый, фиолетовый, бирюзовый, оливковый, графитовый)
const STORY_BG_COLORS = ['', '#4a3423', '#2f4128', '#4a2630', '#382c4d', '#1f4243', '#4a4122', '#33363b'];
// Строка образцов цвета в меню: квадрат и промежуток
const MENU_SWATCH = 20;
const MENU_SWATCH_GAP = 8;
const STORY_REL_COLOR = '#9ed0ef';

let relationTypes = [
    { key: 'parent', label: 'Родил', style: 'arrow' },
    { key: 'spouse', label: 'Супруги', style: 'dashed' },
    { key: 'parentSpouse', label: 'Родил и супруги', style: 'dashed-arrow' },
    { key: 'story', label: 'История', style: 'line', color: STORY_REL_COLOR },
    // без линии: жирная короткая стрелка в середине; бросаемая карточка — источник
    { key: 'becomes', label: 'Переходит в', style: 'mid-arrow', color: '#e6e6e6', dropIsSource: true }
];

window.setRelationTypes = function (types) {
    if (!Array.isArray(types) || types.length === 0) return;
    const prevColor = {};
    relationTypes.forEach(t => { if (t && t.color) prevColor[t.key] = t.color; });
    relationTypes = types.map(t => {
        const next = Object.assign({}, t);
        if (!next.color) {
            if (prevColor[next.key]) next.color = prevColor[next.key];
            else if (next.key === 'story') next.color = STORY_REL_COLOR;
        }
        return next;
    });
};

// ===============================
// РЕЖИМЫ ОТОБРАЖЕНИЯ (топики)
// ===============================
const TOPICS_SPRITE = {
    url: '../graph/topics.png',
    y: 319,
    h: 93,
    frames: [
        [31, 78], [138, 96], [276, 103], [417, 100], [543, 138],
        [710, 107], [842, 112], [989, 88], [1111, 118], [1248, 146],
        [1423, 88], [1548, 98], [1672, 86], [1773, 111], [1897, 78],
        [1998, 65], [2082, 74]
    ]
};

// Подложки выделения: больше половины площади — в рамке выделения (действуют, пока есть выделение карточек)
let selectedSpaces = [];
let selectedLabels = [];   // подписи (заголовки) выделения — по тому же правилу

// Пространство карточек «тема». Иконки справа: первая — «Темы», дальше — темы из избранного.
// Иконки стоят в сетке: колонка favCol (0 — правая, левее — 1, 2…) и ряд favOrder; перетаскиваются по ней
const THEMES_KEY = 'THEMES';
const THEMES_FRAME = 0;
const THEME_W = 150;

// Топики, которые можно задать теме (пусто — «не задано»: у темы своё пространство)
const THEME_TOPICS = ['BRAIN', 'HB', 'SUM', 'EGYPT', 'GRGODS', 'ROME', 'GEO', 'KABALPH', 'NP', 'SOU', 'CSENKI', 'STORY', 'ARCHETYPES'];

// Надпись интерфейса на языке программы (uilang.js); канву переводчик страницы не видит
const uiT = s => (window.gtT ? window.gtT(s) : s);
window.addEventListener('gt-ui-lang', () => { try { render(); } catch (e) { } });

const TOPIC_LABELS = {
    ALL: 'Все',
    THEMES: 'Темы',
    BRAIN: 'Мозг',
    HB: 'HB Meaning',
    SUM: 'Sumerian Texts',
    EGYPT: 'Egyptian gods',
    GRGODS: 'Greek myths',
    ROME: 'Rome Gods',
    GEO: 'KPS',
    KABALPH: 'Kab alph',
    NP: 'Narmer Palette',
    SOU: 'Standard of Ur',
    CSENKI: 'Enki Seal',
    STORY: 'История',
    // объекты мифов, которые повторяются в разных системах с одним значением; карточки — ярлыками из своих топиков
    ARCHETYPES: 'Archetypes',
    GRAPH: 'Graph'
};

function topicLabel(type) {
    if (!type) return '';
    if (TOPIC_LABELS[type]) return uiT(TOPIC_LABELS[type]);
    // Своё пространство темы без топика называется по теме
    const t = state.anchors.find(a => isThemeCard(a) && a.sourceId === type);
    return t ? themeCaption(t) : type;
}

// ===============================
// КАРТОЧКИ «ТЕМА»
// ===============================
function isThemeCard(a) {
    return !!a && !!a.isTheme;
}

// Пространство, которое открывает тема: её топик, а без топика — своё собственное
function themeTargetKey(t) {
    if (!t) return THEMES_KEY;
    return t.themeTopic || t.sourceId || THEMES_KEY;
}

// Пространства на главной странице (программы и сайта): топик → { builtin } (присылает программа; null — не прислала)
let homeSpaces = null;
window.setHomeSpaces = function (list) {
    homeSpaces = new Map();
    (Array.isArray(list) ? list : []).forEach(x => { if (x && x.topic && !homeSpaces.has(x.topic)) homeSpaces.set(x.topic, { builtin: !!x.builtin }); });
    // у топика несколько тем: встроенная (вкладка) — главнее
    (Array.isArray(list) ? list : []).forEach(x => { if (x && x.topic && x.builtin) homeSpaces.set(x.topic, { builtin: true }); });
};

function themeCaption(t) {
    if (!t) return '';
    const name = String(t.topic || '').trim();
    if (name) return name;
    return t.themeTopic ? uiT(TOPIC_LABELS[t.themeTopic] || t.themeTopic) : uiT('Тема');
}

function favoriteThemes() {
    return state.anchors
        .filter(a => isThemeCard(a) && a.favorite)
        .sort((p, q) => ((p.favCol || 0) - (q.favCol || 0)) || ((p.favOrder || 0) - (q.favOrder || 0)) ||
            themeCaption(p).localeCompare(themeCaption(q)));
}

// Иконки по сетке: «Темы» — правая колонка, ряд 0; тема — в своей клетке (колонка favCol, ряд favOrder),
// занята (старые данные, правка вне графа) — в следующей свободной клетке ниже в той же колонке
function modeButtons() {
    const list = [{ key: THEMES_KEY, frame: THEMES_FRAME, label: 'Темы', theme: null, col: 0, row: 0 }];
    const busy = new Set(['0:0']);
    favoriteThemes().forEach(t => {
        const col = Math.max(0, t.favCol | 0);
        let row = Math.max(0, t.favOrder | 0);
        while (busy.has(col + ':' + row)) row++;
        busy.add(col + ':' + row);
        list.push({
            key: themeTargetKey(t),
            frame: t.spriteFrame ?? -1,
            label: themeCaption(t),
            theme: t,
            col,
            row
        });
    });
    return list;
}

// Картинка темы: своя картинка, иначе кадр из topics.png. false — рисовать нечего.
// fitHeight — вписать по высоте (иконка меню графа): лишнее по ширине обрезается краями
function drawThemePicture(theme, frame, x, y, w, h, fitHeight) {
    const url = theme ? cardImages(theme)[0] : null;
    const img = url ? getImage(url) : null;
    if (img && img.complete && img.naturalWidth > 0 && !img._failed) {
        const k = fitHeight ? h / img.naturalHeight : Math.min(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * k;
        const dh = img.naturalHeight * k;
        if (fitHeight) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
        }
        ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        if (fitHeight) ctx.restore();
        return true;
    }
    const fr = (frame != null && frame >= 0) ? TOPICS_SPRITE.frames[frame] : null;
    if (fr && topicsSprite.complete && topicsSprite.naturalWidth > 0) {
        ctx.drawImage(topicsSprite, fr[0], TOPICS_SPRITE.y, fr[1], TOPICS_SPRITE.h, x, y, w, h);
        return true;
    }
    return false;
}

function drawThemeInitial(theme, x, y, w, h) {
    const t = themeCaption(theme);
    ctx.save();
    ctx.fillStyle = '#777';
    ctx.font = 'bold ' + Math.max(10, Math.round(h * 0.5)) + 'px Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t ? t.charAt(0).toUpperCase() : '?', x + w / 2, y + h / 2);
    ctx.restore();
}

function calcThemeHeight(a) {
    const pad = 8;
    if (!(a.w > 0)) a.w = THEME_W;
    a.w = Math.max(100, a.w);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = 'bold 15px Segoe UI';
    const name = String(a.topic || '').trim() || 'Новая тема';
    let lines = wrapText(ctx, name, a.w - pad * 2);
    if (lines.length > 3) lines = lines.slice(0, 3);
    ctx.restore();
    a._themeLines = lines;
    const pic = a.w - pad * 2;
    a.h = pad + pic + 8 + lines.length * 20 + 18 + pad;
}

function drawThemeCard(a) {
    const pad = 8;
    const sel = state.selected === a;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#2a2a33';
    roundRect(ctx, a.x, a.y, a.w, a.h, 10);
    ctx.fill();
    ctx.shadowBlur = 0;
    const inSel = selection.includes(a);
    ctx.strokeStyle = inSel ? '#ffaa00' : (sel ? '#6ec6ff' : (a.favorite ? '#2a4a66' : '#444'));
    ctx.lineWidth = (sel || inSel) ? 2 : 1;
    roundRect(ctx, a.x, a.y, a.w, a.h, 10);
    ctx.stroke();

    const ps = a.w - pad * 2;
    const px = a.x + pad;
    const py = a.y + pad;
    ctx.fillStyle = '#1f1f24';
    roundRect(ctx, px, py, ps, ps, 6);
    ctx.fill();
    if (!drawThemePicture(a, a.spriteFrame, px + 4, py + 4, ps - 8, ps - 8)) {
        drawThemeInitial(a, px, py, ps, ps);
    }

    // Название
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 15px Segoe UI';
    ctx.fillStyle = a.topic ? '#e8e0c8' : '#888';
    const lines = a._themeLines || [];
    lines.forEach((t, i) => ctx.fillText(t, a.x + a.w / 2, py + ps + 8 + i * 20));

    // Топик
    ctx.font = '12px Segoe UI';
    ctx.fillStyle = '#8a8a94';
    ctx.fillText(a.themeTopic ? topicLabel(a.themeTopic) : uiT('topic: не задано'),
        a.x + a.w / 2, py + ps + 8 + lines.length * 20 + 2);

    // Избранное: звезда и позиция
    ctx.textAlign = 'left';
    if (a.favorite) {
        const n = favoriteThemes().indexOf(a) + 1;
        const label = '★ ' + n;
        ctx.font = 'bold 12px Segoe UI';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(20,20,22,0.8)';
        roundRect(ctx, px + 4, py + 4, tw + 10, 18, 5);
        ctx.fill();
        ctx.fillStyle = '#9cdcfe';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + 9, py + 13);
    }

    // ⓘ — окно темы
    const ir = { x: a.w - pad - 24, y: pad + 4, w: 20, h: 20 };
    a._infoRect = ir;
    const on = hoverInfo === a;
    ctx.fillStyle = on ? 'rgba(90,90,110,0.95)' : 'rgba(20,20,22,0.8)';
    ctx.beginPath();
    ctx.arc(a.x + ir.x + ir.w / 2, a.y + ir.y + ir.h / 2, ir.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ddd';
    ctx.font = 'bold 13px Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('i', a.x + ir.x + ir.w / 2, a.y + ir.y + ir.h / 2 + 1);
    ctx.restore();
}

function createThemeCard() {
    if (graphReadOnly) return;
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const id = 'THEME-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const a = {
        id: id,
        sourceId: id,
        groupName: null,
        topicType: THEMES_KEY,
        locationId: null,
        topic: '',
        translate: '',
        meaning: '',
        note: '',
        isName: false,
        isStory: false,
        isTheme: true,
        themeTopic: '',
        favorite: false,
        favOrder: 0,
        spriteFrame: -1,
        source: 'Theme',
        seq: 0,
        brain: null,
        x: c.x - THEME_W / 2,
        y: c.y - 110,
        level: 1,
        depth: 0,
        w: THEME_W,
        h: 40,
        imgName: null,
        imgNames: []
    };
    calcHeight(a);
    state.anchors.push(a);
    state.selected = a;
    state.isDirty = true;
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'createAnchor',
        data: {
            sourceId: a.sourceId,
            text: '',
            note: '',
            topicType: a.topicType,
            sourceName: a.source,
            x: a.x,
            y: a.y,
            w: a.w,
            isTheme: true,
            themeTopic: '',
            favorite: false,
            favOrder: 0,
            spriteFrame: -1
        }
    }));
    render();
}

// ---------- окно темы ----------
let themeOverlay = null;

function ensureThemeOverlay() {
    if (themeOverlay) return themeOverlay;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:1000;display:none;background:rgba(0,0,0,0.35);font-family:Segoe UI,sans-serif';
    const lbl = 'color:#aaa;font-size:12px;margin:10px 0 4px';
    const inp = 'width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;border:1px solid #555;border-radius:4px;padding:7px 10px;font-size:14px;outline:none';
    const btn = 'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;padding:5px 12px;cursor:pointer;font-size:13px';
    const opts = ['<option value="">не задано</option>'].concat(
        THEME_TOPICS.map(k => '<option value="' + k + '">' + (TOPIC_LABELS[k] || k) + ' (' + k + ')</option>')).join('');
    wrap.innerHTML =
        '<div data-box="1" style="position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);' +
            'background:#252526;border:1px solid #555;border-radius:8px;padding:16px 18px;' +
            'min-width:300px;max-width:420px;width:42%;box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
            '<div style="color:#e0e0e0;font-size:14px;font-weight:bold">Тема</div>' +
            '<div style="' + lbl + '">Название</div>' +
            '<input type="text" data-tname="1" style="' + inp + '">' +
            '<div style="' + lbl + '">Изображение</div>' +
            '<div style="display:flex;gap:8px">' +
                '<button type="button" data-act="img" style="' + btn + '">Выбрать…</button>' +
                '<button type="button" data-act="delimg" style="' + btn + '">Убрать</button>' +
            '</div>' +
            '<div style="' + lbl + '">Topic</div>' +
            '<select data-ttopic="1" style="' + inp + '">' + opts + '</select>' +
            '<label style="display:flex;align-items:center;gap:8px;color:#ddd;font-size:13px;margin-top:14px;cursor:pointer">' +
                '<input type="checkbox" data-tfav="1"> Отображать в избранном</label>' +
            '<div style="' + lbl + '">Позиция в избранном</div>' +
            '<input type="number" min="0" step="1" data-tpos="1" style="' + inp + ';width:90px">' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">' +
                '<button type="button" data-act="cancel" style="' + btn + '">Отмена</button>' +
                '<button type="button" data-act="ok" style="background:#2e7d4f;color:#fff;border:1px solid #3a9a62;' +
                    'border-radius:5px;padding:5px 16px;cursor:pointer;font-size:13px">OK</button>' +
            '</div>' +
        '</div>';

    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) hideThemeDialog(); });
    wrap.querySelector('[data-act="cancel"]').addEventListener('click', hideThemeDialog);
    wrap.querySelector('[data-act="ok"]').addEventListener('click', commitThemeDialog);
    wrap.querySelector('[data-act="img"]').addEventListener('click', () => {
        const card = wrap._card;
        if (card) window.chrome.webview.postMessage(JSON.stringify({ type: 'editImage', id: card.sourceId }));
    });
    wrap.querySelector('[data-act="delimg"]').addEventListener('click', () => {
        const card = wrap._card;
        if (card) window.chrome.webview.postMessage(JSON.stringify({ type: 'deleteImage', id: card.sourceId }));
    });
    const fav = wrap.querySelector('[data-tfav]');
    const pos = wrap.querySelector('[data-tpos]');
    fav.addEventListener('change', () => { pos.disabled = !fav.checked; });
    wrap.querySelectorAll('input[type=text],input[type=number]').forEach(el => {
        el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); commitThemeDialog(); }
            else if (e.key === 'Escape') { e.preventDefault(); hideThemeDialog(); }
        });
    });
    document.body.appendChild(wrap);
    themeOverlay = wrap;
    return wrap;
}

function showThemeDialog(card) {
    if (graphReadOnly) return;
    if (!isThemeCard(card)) return;
    hideMenu();
    const ov = ensureThemeOverlay();
    ov._card = card;
    const favs = favoriteThemes();
    ov.querySelector('[data-tname]').value = card.topic || '';
    ov.querySelector('[data-ttopic]').value = card.themeTopic || '';
    const fav = ov.querySelector('[data-tfav]');
    const pos = ov.querySelector('[data-tpos]');
    fav.checked = !!card.favorite;
    const mb = modeButtons().find(b => b.theme === card);
    pos.value = (card.favorite && mb) ? mb.row : (modeColumnLastRow(0) + 1);
    pos.disabled = !card.favorite;
    ov.style.display = 'block';
    setTimeout(() => { const n = ov.querySelector('[data-tname]'); n.focus(); n.select(); }, 0);
}

function hideThemeDialog() {
    if (!themeOverlay) return;
    themeOverlay.style.display = 'none';
    themeOverlay._card = null;
}

function commitThemeDialog() {
    const ov = themeOverlay;
    const card = ov && ov._card;
    if (!card) { hideThemeDialog(); return; }
    card.topic = String(ov.querySelector('[data-tname]').value || '').trim();
    card.themeTopic = ov.querySelector('[data-ttopic]').value || '';
    card.favorite = ov.querySelector('[data-tfav]').checked;
    // Позиция — ряд в колонке темы (новая в избранном — правая колонка). Ряд занят — иконки колонки
    // с этого ряда сдвигаются вниз; остальная сетка не меняется
    if (card.favorite) {
        const col = Math.max(0, card.favCol | 0);
        let pos = parseInt(ov.querySelector('[data-tpos]').value, 10);
        if (!(pos >= 0) || (col === 0 && pos < 1)) pos = modeColumnLastRow(col, card) + 1;
        const cur = modeButtons().find(b => b.theme === card);
        if (!cur || cur.col !== col || cur.row !== pos) {
            const placed = modeButtons().filter(b => b.theme && b.theme !== card && b.col === col);
            if (placed.some(b => b.row === pos)) {
                placed.forEach(b => { if (b.row >= pos) b.theme.favOrder = b.row + 1; else b.theme.favOrder = b.row; });
            }
            card.favCol = col;
            card.favOrder = pos;
        }
    } else {
        card.favOrder = 0;
        card.favCol = 0;
    }
    hideThemeDialog();
    calcHeight(card);
    state.isDirty = true;
    exportState();
    render();
}

// Иконки быстрого доступа (избранные темы): размер, промежуток, скругление углов кнопки и картинки
const MODE_BTN = { size: 28, gap: 5, radius: 7 };

// Картинка темы в иконке — со скруглёнными углами (обрезка по фигуре кнопки за полем pad); нет картинки — буква
// Картинка темы на кнопке режима — уменьшенная заранее (одна на картинку, размер и плотность): ужимать исходную
// картинку в значок на каждом кадре дорого — при колесе это десятая часть кадра
const modePicCache = new WeakMap();
function modePictureCanvas(img, side, r) {
    // по полной плотности экрана: пониженная на время движения (motionTick) пересборки не вызывает
    const px = Math.max(1, Math.round(side * (window.devicePixelRatio || 1)));
    const key = px + '|' + side + '|' + r;
    const hit = modePicCache.get(img);
    if (hit && hit.key === key) return hit.canvas;
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const g = c.getContext('2d');
    g.scale(px / side, px / side);
    g.beginPath();
    g.roundRect(0, 0, side, side, r);
    g.clip();
    // как drawThemePicture(…, fitHeight): по высоте, по центру, лишнее по ширине обрезано
    const dw = img.naturalWidth * side / img.naturalHeight;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (side - dw) / 2, 0, dw, side);
    modePicCache.set(img, { key, canvas: c });
    return c;
}

function drawModePicture(m, x, y, s, pad) {
    const url = m.theme ? cardImages(m.theme)[0] : null;
    const img = url ? getImage(url) : null;
    if (img && img.complete && img.naturalWidth > 0 && !img._failed) {
        const side = s - pad * 2;
        ctx.drawImage(modePictureCanvas(img, side, Math.max(2, MODE_BTN.radius - pad)), x + pad, y + pad, side, side);
        return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + pad, y + pad, s - pad * 2, s - pad * 2, Math.max(2, MODE_BTN.radius - pad));
    ctx.clip();
    const drawn = drawThemePicture(m.theme, m.frame, x + pad, y + pad, s - pad * 2, s - pad * 2, true);
    ctx.restore();
    if (!drawn && m.theme) drawThemeInitial(m.theme, x, y, s, s);
}

let displayFilter = 'ALL';
let viewsByFilter = {};

// Тема, через которую открыто пространство. У каждой темы свой вид графа,
// даже если у двух тем один топик; без темы вид хранится по ключу пространства.
let activeThemeId = null;
const THEME_VIEW_PREFIX = 'theme:';

function viewKey() {
    return activeThemeId ? THEME_VIEW_PREFIX + activeThemeId : displayFilter;
}

// Вид пишется и под тему, и под само пространство: второй нужен хосту (куда класть
// новые карточки топика) и как стартовый вид для темы, которую ещё не открывали
function saveCurrentView() {
    const snap = snapshotView();
    viewsByFilter[displayFilter] = snap;
    if (activeThemeId) viewsByFilter[THEME_VIEW_PREFIX + activeThemeId] = snap;
}
let modeBtnHover = -1;

const topicsSprite = new Image();
topicsSprite.onload = () => { try { render(); } catch (e) {} };
topicsSprite.src = TOPICS_SPRITE.url;

function snapshotView() {
    return {
        scale: view.scale,
        offsetX: view.offsetX,
        offsetY: view.offsetY,
        width: window.innerWidth,
        height: window.innerHeight
    };
}

function viewPoseOf(s) {
    if (!s) return null;
    const scale = s.scale ?? s.Scale;
    if (!(scale > 0)) return null;
    return {
        scale: scale,
        offsetX: s.offsetX ?? s.OffsetX ?? 0,
        offsetY: s.offsetY ?? s.OffsetY ?? 0,
        width: s.width ?? s.Width ?? 0,
        height: s.height ?? s.Height ?? 0
    };
}

function applyViewSnap(s) {
    const p = viewPoseOf(s);
    if (!p) return;
    view.scale = p.scale;
    view.offsetX = p.offsetX;
    view.offsetY = p.offsetY;
}

function cardsOfFilter(key) {
    if (!key || key === 'ALL') return state.anchors;
    return state.anchors.filter(a => a.topicType === key);
}

function cardMatchesFilter(a) {
    if (!a) return false;
    if (!displayFilter || displayFilter === 'ALL') return true;
    return a.topicType === displayFilter;
}

function fitViewToCards(cards) {
    if (!cards || cards.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const a of cards) {
        minX = Math.min(minX, a.x);
        minY = Math.min(minY, a.y);
        maxX = Math.max(maxX, a.x + nodeW(a));
        maxY = Math.max(maxY, a.y + nodeH(a));
    }
    if (!isFinite(minX)) return;
    const pad = 80;
    const bw = Math.max(40, maxX - minX + pad * 2);
    const bh = Math.max(40, maxY - minY + pad * 2);
    const w = Math.max(200, window.innerWidth);
    const h = Math.max(200, window.innerHeight);
    view.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.min(w / bw, h / bh)));
    view.offsetX = w / 2 - ((minX + maxX) / 2) * view.scale;
    view.offsetY = h / 2 - ((minY + maxY) / 2) * view.scale;
}

function filterCardsOnScreen(cards) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const a of cards) {
        const sx = a.x * view.scale + view.offsetX;
        const sy = a.y * view.scale + view.offsetY;
        const ex = sx + nodeW(a) * view.scale;
        const ey = sy + nodeH(a) * view.scale;
        if (ex > 0 && ey > 0 && sx < w && sy < h) return true;
    }
    return false;
}

// Выбранная рамка темы, перетаскивания и меню относятся к прежнему пространству или графу
function resetInteraction() {
    frameLabel = null;
    resizeFrame = null;
    dragLabel = null;
    selection = []; selectedSpaces = []; selectedLabels = [];
    if (typeof hideMenu === 'function') hideMenu();
}

function setDisplayFilter(key, theme) {
    if (!key) return;
    const themeId = (theme && theme.sourceId) || null;
    if (key === displayFilter && themeId === activeThemeId) return;
    rememberPosition();
    resetInteraction();
    saveCurrentView();
    displayFilter = key;
    activeThemeId = themeId;
    const cards = cardsOfFilter(key);
    const saved = viewsByFilter[viewKey()] || (themeId ? viewsByFilter[key] : null);
    if (saved) {
        applyViewSnap(saved);
        if (cards.length && !filterCardsOnScreen(cards)) fitViewToCards(cards);
    } else {
        fitViewToCards(cards);
    }
    saveCurrentView();
    exportView(true);
    render();
}

function modeBtnStartY() {
    // сразу под последней кнопкой колонки («Вид»; кнопки Theme может не быть) — на промежуток кнопок
    const v = getViewBtnRect();
    return v.y + v.h + SAVE_BTN.gap * 2;
}

// Клетка сетки иконок: колонка 0 — правая (колонка кнопок графа), дальше — левее; ряд 0 — верхний
function modeCellRect(col, row) {
    const step = MODE_BTN.size + MODE_BTN.gap;
    return {
        x: window.innerWidth - MODE_BTN.size - SAVE_BTN.margin - col * step,
        y: modeBtnStartY() + row * step,
        w: MODE_BTN.size,
        h: MODE_BTN.size
    };
}

function getModeBtnRect(i, btns) {
    const m = (btns || modeButtons())[i];
    return m ? modeCellRect(m.col, m.row) : modeCellRect(0, i);
}

function hitModeBtn(px, py) {
    const btns = modeButtons();
    for (let i = 0; i < btns.length; i++) {
        if (pointInRect(px, py, getModeBtnRect(i, btns))) return i;
    }
    return -1;
}

// Последний занятый ряд колонки (тему except не считаем)
function modeColumnLastRow(col, except) {
    let last = col === 0 ? 0 : -1;
    modeButtons().forEach(b => { if (b.col === col && b.theme !== except && b.row > last) last = b.row; });
    return last;
}

// Потенциальная сетка: колонок — на две больше занятых (не меньше 4, не шире половины окна),
// рядов — сколько помещается до низа окна (и не меньше занятых)
const MODE_GRID_MIN_COLS = 4;
function modeGridSize(btns) {
    const step = MODE_BTN.size + MODE_BTN.gap;
    let maxCol = 0, maxRow = 0;
    btns.forEach(b => { maxCol = Math.max(maxCol, b.col); maxRow = Math.max(maxRow, b.row); });
    const fitCols = Math.max(1, Math.floor(window.innerWidth * 0.5 / step));
    const fitRows = Math.max(1, Math.floor((window.innerHeight - modeBtnStartY() - SAVE_BTN.margin + MODE_BTN.gap) / step));
    return {
        cols: Math.max(maxCol + 1, Math.min(fitCols, Math.max(MODE_GRID_MIN_COLS, maxCol + 2))),
        rows: Math.max(maxRow + 2, fitRows)
    };
}

// Перетаскивание иконки темы по сетке: { theme, fromCol, fromRow, sx, sy, x, y, active, target }
let modeDrag = null;
const MODE_DRAG_START = 5;

function modeCellAt(px, py) {
    const g = modeGridSize(modeButtons());
    const step = MODE_BTN.size + MODE_BTN.gap;
    const c0 = modeCellRect(0, 0);
    const col = Math.round((c0.x - (px - MODE_BTN.size / 2)) / step);
    const row = Math.round(((py - MODE_BTN.size / 2) - c0.y) / step);
    if (col < 0 || row < 0 || col >= g.cols || row >= g.rows) return null;
    if (col === 0 && row === 0) return null;   // «Темы» — на месте
    const r = modeCellRect(col, row);
    const tol = MODE_BTN.gap + 6;
    if (px < r.x - tol || px > r.x + r.w + tol || py < r.y - tol || py > r.y + r.h + tol) return null;
    return { col, row };
}

function startModeDrag(m, px, py) {
    if (!m || !m.theme || graphReadOnly) return false;
    modeDrag = { theme: m.theme, fromCol: m.col, fromRow: m.row, sx: px, sy: py, x: px, y: py, active: false, target: null };
    return true;
}

// true — событие забрало перетаскивание
function moveModeDrag(px, py) {
    if (!modeDrag) return false;
    modeDrag.x = px;
    modeDrag.y = py;
    if (!modeDrag.active && Math.hypot(px - modeDrag.sx, py - modeDrag.sy) >= MODE_DRAG_START) {
        modeDrag.active = true;
        modeBtnHover = -1;
    }
    if (modeDrag.active) {
        modeDrag.target = modeCellAt(px, py);
        canvas.style.cursor = modeDrag.target ? 'grabbing' : 'no-drop';
        render();
    }
    return true;
}

// Отпускание: не потянули — открыть тему; потянули — поставить в клетку (занята — иконки меняются местами)
function endModeDrag(drop) {
    const d = modeDrag;
    modeDrag = null;
    if (!d) return;
    if (!d.active) {
        if (drop) setDisplayFilter(themeTargetKey(d.theme), d.theme);
        render();
        return;
    }
    const t = drop ? d.target : null;
    if (t && (t.col !== d.fromCol || t.row !== d.fromRow)) {
        const other = modeButtons().find(b => b.theme && b.theme !== d.theme && b.col === t.col && b.row === t.row);
        // все иконки — в их нынешние клетки, чтобы сдвиги от занятых клеток не перестроили сетку после переноса
        modeButtons().forEach(b => { if (b.theme) { b.theme.favCol = b.col; b.theme.favOrder = b.row; } });
        if (other) {
            other.theme.favCol = d.fromCol;
            other.theme.favOrder = d.fromRow;
        }
        d.theme.favCol = t.col;
        d.theme.favOrder = t.row;
        state.isDirty = true;
        exportState();
    }
    canvas.style.cursor = 'default';
    render();
}

function drawModeGrid(btns) {
    const g = modeGridSize(btns);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    for (let c = 0; c < g.cols; c++) {
        for (let r = 0; r < g.rows; r++) {
            const b = modeCellRect(c, r);
            const tgt = modeDrag.target && modeDrag.target.col === c && modeDrag.target.row === r;
            ctx.fillStyle = tgt ? 'rgba(110,198,255,0.28)' : 'rgba(37,37,38,0.45)';
            ctx.strokeStyle = tgt ? '#6ec6ff' : 'rgba(160,160,160,0.45)';
            ctx.beginPath();
            ctx.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, MODE_BTN.radius);
            ctx.fill();
            ctx.stroke();
        }
    }
    ctx.restore();
}

function drawModeButtons() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const btns = modeButtons();
    const dragging = !!(modeDrag && modeDrag.active);
    if (dragging) drawModeGrid(btns);
    for (let i = 0; i < btns.length; i++) {
        const m = btns[i];
        const b = getModeBtnRect(i, btns);
        const lifted = dragging && m.theme === modeDrag.theme;
        if (lifted) ctx.globalAlpha = 0.3;
        const on = displayFilter === m.key &&
            (m.theme ? (!activeThemeId || activeThemeId === m.theme.sourceId) : !activeThemeId);
        const hover = modeBtnHover === i;

        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = 5;
        ctx.fillStyle = on ? '#3a3220' : (hover ? '#333' : '#252526');
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, MODE_BTN.radius);
        ctx.fill();
        ctx.shadowBlur = 0;

        drawModePicture(m, b.x, b.y, b.w, 2);

        if (on) {
            ctx.strokeStyle = '#6ec6ff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, MODE_BTN.radius - 1);
            ctx.stroke();
        } else if (hover) {
            ctx.strokeStyle = '#666';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, MODE_BTN.radius - 0.5);
            ctx.stroke();
        }
        if (lifted) ctx.globalAlpha = 1;
    }
    // перетаскиваемая иконка — под курсором
    if (dragging) {
        const m = btns.find(b => b.theme === modeDrag.theme);
        const s = MODE_BTN.size;
        const x = modeDrag.x - s / 2, y = modeDrag.y - s / 2;
        ctx.globalAlpha = 0.9;
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#333';
        ctx.beginPath();
        ctx.roundRect(x, y, s, s, MODE_BTN.radius);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (m) drawModePicture(m, x, y, s, 2);
        ctx.strokeStyle = '#6ec6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, s - 2, s - 2, MODE_BTN.radius - 1);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    ctx.restore();
}

function drawScreenTooltip(text, x, y) {
    if (!text) return;
    text = uiT(text);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '12px Segoe UI';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const padX = 8;
    const padY = 5;
    const tw = ctx.measureText(text).width;
    const bw = tw + padX * 2;
    const bh = 22;
    let bx = x + 14;
    let by = y - bh - 8;
    if (bx + bw > window.innerWidth - 8) bx = window.innerWidth - bw - 8;
    if (bx < 8) bx = 8;
    if (by < 8) by = y + 16;
    ctx.fillStyle = 'rgba(20,20,22,0.92)';
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8e0c8';
    ctx.fillText(text, bx + padX, by + bh / 2);
    ctx.restore();
}

function drawTopicTooltip() {
    if (modeBtnHover < 0 || (modeDrag && modeDrag.active)) return;
    const m = modeButtons()[modeBtnHover];
    if (!m) return;
    const b = getModeBtnRect(modeBtnHover);
    drawScreenTooltip(m.label, b.x, b.y + b.h / 2);
}



// ===============================
// initGraph
// ===============================
function graphImageSrc(src) {
    if (!src) return null;
    const s = String(src).trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s) || /^data:/i.test(s)) return s;
    const name = s.replace(/^.*[\\/]/, '');
    return window.GT_ASSET_URL ? window.GT_ASSET_URL(name) : name;
}

function cardImages(a) {
    if (!a) return [];
    const listed = Array.isArray(a.imgNames) ? a.imgNames.filter(Boolean) : [];
    const raw = listed.length ? listed : (a.imgName ? [a.imgName] : []);
    return raw.map(graphImageSrc).filter(Boolean);
}

// Id исходного имени (стиха, истории): у копии карточки — baseId, у оригинала — свой sourceId
function nameIdOf(card) {
    if (!card) return '';
    return card.baseId || card.sourceId || card.id || '';
}

// Якоря одного имени делят его данные: правка на одной карточке видна на всех
function syncNameSiblings(card) {
    if (!card || !card.isName) return;
    const nid = nameIdOf(card);
    state.anchors.forEach(a => {
        if (a === card || !a.isName || nameIdOf(a) !== nid) return;
        a.topic = card.topic;
        a.origName = card.origName;
        a.translate = card.translate;
        a.meaning = card.meaning;
        a.infoMd = card.infoMd;
        a.note = card.note;
        a.primRows = card.primRows;
        a.primPick = card.primPick;
        a.primCombos = card.primCombos;
        calcHeight(a);
    });
}

function canDuplicateCard(card) {
    return !!card && !isBrainSourceCard(card) && !isThemeCard(card) && !isShortcut(card);
}

// ===============================
// ЯРЛЫКИ
// ===============================
// Ярлык показывает карточку-оригинал в другом топике: данные — оригинала (правятся только в нём),
// свои — положение, размер, слой и топик. Двойное нажатие — переход к оригиналу.
const SHORTCUT_FIELDS = ['topic', 'origName', 'origText', 'translate', 'meaning', 'note', 'infoMd', 'primRows', 'primPick',
    'primCombos', 'isName', 'isStory', 'source', 'imgName', 'imgNames', 'brainImg', 'brainImgPos'];

function isShortcut(card) {
    return !!card && !!card.shortcutOf;
}

// Карточка, текст которой правится: у ярлыка — его оригинал (правка через ярлык идёт в оригинал), у остальных — она сама
function editTarget(card) {
    return isShortcut(card) ? shortcutOriginal(card) : card;
}

function shortcutOriginal(card) {
    if (!isShortcut(card)) return null;
    const hit = frameSid && frameSid.get(card.shortcutOf);
    if (hit && hit !== card) return hit;
    return state.anchors.find(a => a !== card && a.sourceId === card.shortcutOf) || null;
}

// Указатель sourceId → первая карточка с ним — только на время кадра (renderFrame): поиск оригиналов ярлыков и
// заголовков блоков перебирал все карточки на каждый ярлык и блок; вне кадра карточки меняются — поиск прямой
let frameSid = null;
function buildFrameSid() {
    const m = new Map();
    for (const a of state.anchors) if (a.sourceId != null && !m.has(a.sourceId)) m.set(a.sourceId, a);
    return m;
}
function anchorBySid(id) {
    if (frameSid) return frameSid.get(id);
    return state.anchors.find(a => a.sourceId === id);
}

// Архетип: у карточки есть ярлык в топике архетипов — на карточке-оригинале маленький знак архетипа
const ARCHETYPES_TOPIC = 'ARCHETYPES';
const ARCHETYPE_MARK = '𒀭';
const archetypeFont = () => (cardStyle.footFont + 12) + 'px "Segoe UI Historic", "Noto Sans Cuneiform", "Segoe UI"';
let archetypeOrigins = new Set();   // sourceId оригиналов, у которых есть ярлык-архетип (пересчёт — каждый кадр)

function canShortcutCard(card) {
    return !!card && !isThemeCard(card);
}

// Данные оригинала — в ярлыки (правка оригинала сразу видна на ярлыке); оригинала нет — пометка
function syncShortcuts() {
    archetypeOrigins = new Set();
    const sigOf = new Map();   // подпись оригинала — одна на кадр, сколько бы у него ни было ярлыков
    for (const sc of state.anchors) {
        if (!isShortcut(sc)) continue;
        if (sc.topicType === ARCHETYPES_TOPIC) archetypeOrigins.add(sc.shortcutOf);
        const o = shortcutOriginal(sc);
        let sig = '-';
        if (o) {
            sig = sigOf.get(o);
            if (sig === undefined) sigOf.set(o, sig = JSON.stringify(SHORTCUT_FIELDS.map(k => o[k])));
        }
        if (sig === sc._scSig) continue;
        sc._scSig = sig;
        if (o) {
            SHORTCUT_FIELDS.forEach(k => { sc[k] = o[k]; });
            if (!cardImages(sc).length && sc.ownImgs && sc.ownImgs.length) {
                sc.imgNames = sc.ownImgs.slice();
                sc.imgName = sc.imgNames[0];
            }
        } else {
            Object.assign(sc, { topic: '⤷ оригинал удалён', origName: '', translate: '', meaning: '', note: '', infoMd: '',
                primRows: [], isName: false, isStory: true, imgName: null, imgNames: [] });
        }
        calcHeight(sc);
    }
}

// Вырезки рамок имён на изображениях (id имени → файл, программа: setNamePicCrops после initGraph). Ярлык имени
// в «Архетипах», у оригинала которого нет картинки, получает вырезку сразу при создании; картинки загружены заранее —
// ярлык появляется уже с картинкой и нужной высотой.
let namePicCrops = {};
window.setNamePicCrops = function (map) {
    namePicCrops = (map && typeof map === 'object') ? map : {};
    Object.values(namePicCrops).forEach(f => getImage(f));
    let changed = false;
    state.anchors.forEach(sc => {
        if (!isShortcut(sc) || sc.topicType !== ARCHETYPES_TOPIC || (sc.ownImgs && sc.ownImgs.length)) return;
        if (applyNamePicCrop(sc)) { sc._scSig = null; changed = true; }
    });
    if (changed) render();
};

function applyNamePicCrop(sc) {
    const f = sc && sc.topicType === ARCHETYPES_TOPIC ? namePicCrops[sc.shortcutOf] : null;
    if (!f) return false;
    sc.ownImgs = [graphImageSrc(f)];
    return true;
}

// Топики, в которые можно поставить ярлык: топики тем и собственные пространства тем, кроме топика карточки
function shortcutTargets(card) {
    const keys = [];
    const add = (k) => { if (k && k !== THEMES_KEY && k !== card.topicType && !keys.includes(k)) keys.push(k); };
    THEME_TOPICS.forEach(add);
    state.anchors.filter(isThemeCard).forEach(t => add(themeTargetKey(t)));
    return keys.map(k => ({ key: k, label: topicLabel(k) + (TOPIC_LABELS[k] && TOPIC_LABELS[k] !== k ? ' (' + k + ')' : '') }));
}

function createShortcut(card, topicKey) {
    if (graphReadOnly || !canShortcutCard(card) || !topicKey) return;
    const origId = card.shortcutOf || card.sourceId;
    const id = 'SC-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    // ярлык встаёт в середину экрана выбранного топика
    setDisplayFilter(topicKey);
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const sc = {
        id: id, sourceId: id, shortcutOf: origId, baseId: '',
        groupName: null, topicType: topicKey, locationId: null,
        isTheme: false, themeTopic: '', favorite: false, favOrder: 0, spriteFrame: -1,
        seq: 0, brain: null, level: 1, depth: 0, noteExpanded: !!card.noteExpanded,
        w: card.w, hUser: card.hUser || 0, h: 40,
        x: c.x - (card.w || CARD_W) / 2, y: c.y - 40
    };
    applyNamePicCrop(sc);
    state.anchors.push(sc);
    syncShortcuts();
    state.selected = sc;
    foundCard = sc;          // новый ярлык выделен, как найденная карточка: красная рамка, поверх остальных
    selection = []; selectedSpaces = []; selectedLabels = [];
    state.isDirty = true;
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'createAnchor',
        data: {
            sourceId: id, text: '', note: '', topicType: topicKey, sourceName: card.source || '',
            x: sc.x, y: sc.y, w: sc.w || 0, h: sc.hUser || 0, shortcutOf: origId
        }
    }));
    exportState();
    render();
}

// Переход от ярлыка к оригиналу: его топик, оригинал — в середине экрана и выбран
function goToShortcutOriginal(card) {
    const o = shortcutOriginal(card);
    if (!o) return;
    if (o.topicType && o.topicType !== displayFilter) setDisplayFilter(o.topicType);
    const w = Math.max(200, window.innerWidth);
    const h = Math.max(200, window.innerHeight);
    view.offsetX = w / 2 - (o.x + nodeW(o) / 2) * view.scale;
    view.offsetY = h / 2 - (o.y + nodeH(o) / 2) * view.scale;
    state.selected = o;
    selection = []; selectedSpaces = []; selectedLabels = [];
    saveCurrentView();
    exportView(true);
    render();
}

// ---------- окно выбора топика ярлыка ----------
let shortcutOverlay = null;

function showShortcutDialog(card) {
    if (graphReadOnly || !canShortcutCard(card)) return;
    hideMenu();
    const targets = shortcutTargets(card);
    if (!shortcutOverlay) {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:fixed;inset:0;z-index:1000;display:none;background:rgba(0,0,0,0.35);font-family:Segoe UI,sans-serif';
        const inp = 'width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;border:1px solid #555;border-radius:4px;padding:7px 10px;font-size:14px;outline:none';
        const btn = 'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;padding:5px 12px;cursor:pointer;font-size:13px';
        wrap.innerHTML =
            '<div style="position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);' +
                'background:#252526;border:1px solid #555;border-radius:8px;padding:16px 18px;' +
                'min-width:300px;max-width:420px;width:42%;box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
                '<div style="color:#e0e0e0;font-size:14px;font-weight:bold" data-sctitle="1">Ярлык</div>' +
                '<div style="color:#aaa;font-size:12px;margin:10px 0 4px">Топик, в котором появится ярлык</div>' +
                '<select data-sctopic="1" style="' + inp + '"></select>' +
                '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">' +
                    '<button type="button" data-act="cancel" style="' + btn + '">Отмена</button>' +
                    '<button type="button" data-act="ok" style="background:#2e7d4f;color:#fff;border:1px solid #3a9a62;' +
                        'border-radius:5px;padding:5px 16px;cursor:pointer;font-size:13px">Создать</button>' +
                '</div>' +
            '</div>';
        const hide = () => { wrap.style.display = 'none'; wrap._card = null; };
        const ok = () => {
            const card = wrap._card;
            const key = wrap.querySelector('[data-sctopic]').value;
            hide();
            if (card && key) createShortcut(card, key);
        };
        wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) hide(); });
        wrap.querySelector('[data-act="cancel"]').addEventListener('click', hide);
        wrap.querySelector('[data-act="ok"]').addEventListener('click', ok);
        wrap.querySelector('[data-sctopic]').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); ok(); }
            else if (e.key === 'Escape') { e.preventDefault(); hide(); }
        });
        document.body.appendChild(wrap);
        shortcutOverlay = wrap;
    }
    const ov = shortcutOverlay;
    ov._card = card;
    ov.querySelector('[data-sctitle]').textContent = 'Ярлык: ' + (String(card.topic || '').trim() || 'карточка');
    const sel = ov.querySelector('[data-sctopic]');
    sel.innerHTML = '';
    targets.forEach(t => {
        const o = document.createElement('option');
        o.value = t.key;
        o.textContent = t.label;
        sel.appendChild(o);
    });
    // по умолчанию — Архетипы (объекты мифов из разных систем собираются там ярлыками)
    if (targets.some(t => t.key === ARCHETYPES_TOPIC)) sel.value = ARCHETYPES_TOPIC;
    ov.style.display = 'block';
    setTimeout(() => sel.focus(), 0);
}

// Самостоятельная копия карточки рядом с оригиналом: без группы и связей.
// Копия имени — ещё один якорь того же имени (данные имени общие).
// place — {x, y, topicType}: куда поставить копию (из поиска — в центр открытого вида и в его топик)
function duplicateCard(card, place) {
    if (graphReadOnly) return;
    if (!canDuplicateCard(card)) return;
    const base = nameIdOf(card);
    const newId = base + '~' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const off = 30 * nodeScale(card);
    const copy = Object.assign({}, card, {
        id: newId,
        sourceId: newId,
        baseId: base,
        groupName: null,
        topicType: place && place.topicType ? place.topicType : card.topicType,
        x: place ? place.x : card.x + off,
        y: place ? place.y : card.y + off,
        imgNames: Array.isArray(card.imgNames) ? card.imgNames.slice() : [],
        primPick: card.primPick ? Object.assign({}, card.primPick) : {},
        primCombos: Array.isArray(card.primCombos) ? card.primCombos.slice() : [],
        primRows: Array.isArray(card.primRows) ? card.primRows.map(r => Array.isArray(r) ? r.slice() : r) : []
    });
    calcHeight(copy);
    state.anchors.push(copy);
    state.selected = copy;
    selection = []; selectedSpaces = []; selectedLabels = [];
    state.isDirty = true;
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'duplicateAnchor',
        id: card.sourceId,
        newId: newId,
        x: copy.x,
        y: copy.y,
        topicType: copy.topicType
    }));
    exportState();
    render();
    return copy;
}

function mapHostAnchor(a) {
    const imgs = cardImages(a);
    const card = {
        id: a.sourceId,
        groupName: a.groupName || null,
        topicType: a.topicType,
        locationId: a.locationId,
        topic: a.text,
        origName: a.isName ? (a.origName || '') : '',
        translate: a.isName ? (a.translate || '') : '',
        meaning: a.meaning || '',
        note: a.note || '',
        noteExpanded: !!a.noteExpanded,
        infoMd: a.isName ? (a.infoMd || '') : '',
        // разбор по примитивам: у имени — имени, у истории — её оригинального текста
        primRows: Array.isArray(a.primRows) ? a.primRows : [],
        origText: a.origText || '',
        primPick: (a.primPick && typeof a.primPick === 'object') ? a.primPick : {},
        primCombos: Array.isArray(a.primCombos) ? a.primCombos : [],
        isName: !!a.isName,
        isStory: !!a.isStory,
        isTheme: !!a.isTheme,
        themeTopic: a.themeTopic || '',
        favorite: !!a.favorite,
        favOrder: a.favOrder || 0,
        favCol: a.favCol || 0,
        spriteFrame: (a.spriteFrame ?? -1),
        source: a.sourceName,
        sourceId: a.sourceId,
        baseId: a.baseId || '',
        shortcutOf: a.shortcutOf || '',
        // у ярлыка — своя картинка от программы (вырезка рамки имени): показывается, пока у оригинала картинки нет
        ownImgs: a.shortcutOf ? imgs : [],
        seq: a.sequenceIndex,
        brain: a.brainFragmentId,
        brainImg: a.brainImg || '',
        brainImgPos: a.brainImgPos || '',
        bgColor: a.bgColor || '',
        bare: !!a.bare,
        showPrims: !!a.showPrims,
        primRef: a.primRef || '',
        primStep: a.primStep || '',
        x: (a.x ?? 100),
        y: (a.y ?? 100),
        level: a.level || 1,
        depth: Math.max(0, Math.min(MAX_DEPTH, a.depth || 0)),
        hUser: (a.h > 0) ? a.h : 0,
        w: CARD_W,
        h: 40,
        imgName: imgs[0] || a.imgName || null,
        imgNames: imgs
    };
    if (a.w > 0) card.w = a.w;
    else card.w = isThemeCard(card) ? THEME_W : (isStoryCard(card) ? STORY_W : CARD_W);
    return card;
}

window.initGraph = function (anchors, relations, viewState, spaces, labels) {

    resetInteraction();
    state.selected = null;

    state.anchors = (anchors || []).map(mapHostAnchor);
    foundCard = null;

    state.relations = normalizeRelations(relations);
    state.spaces = normalizeSpaces(spaces);
    newSpace = null;
    state.labels = normalizeLabels(labels);
    graphDataReady = true;

    rebuildBrain();

    buildBrainColorMap();

    preloadImages(state.anchors);

    // вид карточек, заданный пользователем
    const cs = viewState && (viewState.cardStyle || viewState.CardStyle);
    if (cs && typeof cs === 'object') {
        Object.keys(CARD_STYLE_DEFAULT).forEach(k => {
            const v = cs[k] !== undefined ? cs[k] : cs[k.charAt(0).toUpperCase() + k.slice(1)];
            if (typeof v === 'number' && isFinite(v) && v > 0) cardStyle[k] = v;
        });
        applyCardStyle();
    }
    invalidateNameMeanings();
    state.anchors.forEach(calcHeight);

    groupMeta = (viewState && (viewState.groupMeta || viewState.GroupMeta) && typeof (viewState.groupMeta || viewState.GroupMeta) === 'object')
        ? (viewState.groupMeta || viewState.GroupMeta)
        : {};
    graphReadOnly = !!(viewState && (viewState.readOnly || viewState.ReadOnly));
    graphBanner = (viewState && (viewState.banner || viewState.Banner)) || '';
    const lfs = viewState && (viewState.labelFontSize || viewState.LabelFontSize);
    if (lfs > 0) lastLabelFontSize = Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, lfs));
    displayFilter = (viewState && (viewState.filter || viewState.Filter)) || THEMES_KEY;
    if (displayFilter === 'ALL') displayFilter = THEMES_KEY;
    viewsByFilter = {};
    const rawViews = viewState && (viewState.views || viewState.Views);
    if (rawViews && typeof rawViews === 'object') {
        Object.keys(rawViews).forEach(k => {
            const p = viewPoseOf(rawViews[k]);
            if (p) viewsByFilter[k] = p;
        });
    }
    // Тема, через которую пространство было открыто в прошлый раз
    const lastTheme = viewState && (viewState.theme || viewState.Theme);
    const lastThemeCard = lastTheme ? state.anchors.find(a => isThemeCard(a) && a.sourceId === lastTheme) : null;
    activeThemeId = (lastThemeCard && themeTargetKey(lastThemeCard) === displayFilter) ? lastTheme : null;
    const snap = viewsByFilter[viewKey()] || viewsByFilter[displayFilter];
    pendingView = snap || viewPoseOf(viewState) || {

        scale: 1,
        offsetX: 0,
        offsetY: 0

    };

    hideGroupNameDialog();
    hideMeaningDialog();
    hideInfoDialog();

    undoReset();
    clearLineage();
    posHistory = [];          // новый граф (свой / ИИ) — прежние позиции к нему не относятся

    applyPendingView();
    // Своего вида у пространства ещё нет — показываем его карточки целиком
    if (!snap) {
        const own = cardsOfFilter(displayFilter);
        if (own.length) fitViewToCards(own);
    }
    viewReady = true;

    requestAnimationFrame(() => {

        suppressViewExport = false;
        exportView();

    });
};


function exportView(persist) {

    if (suppressViewExport && !persist) return;

    if (!viewReady && !persist) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    saveCurrentView();

    window.chrome.webview.postMessage(JSON.stringify({
        type: 'view',
        persist: !!persist,
        data: {
            scale: view.scale,
            offsetX: view.offsetX,
            offsetY: view.offsetY,
            width: w,
            height: h,
            filter: displayFilter || 'ALL',
            theme: activeThemeId || '',
            views: viewsByFilter,
            groupMeta: groupMeta,
            labelFontSize: lastLabelFontSize,
            cardStyle: cardStyle
        }
    }));
}

window.getViewCenter = function () {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 200 || h < 200) return null;
    const c = screenToWorld(w / 2, h / 2);
    return { x: c.x - 100, y: c.y - 40 };
};

// ── место для новой карточки: внутри видимой области, мимо уже стоящих карточек ──

// Видимая область графа (мировые координаты) для фильтра key: живой вид, если он сейчас показан,
// иначе сохранённый вид этого фильтра
function viewWorldRect(key) {
    const liveW = window.innerWidth || 0, liveH = window.innerHeight || 0;
    if ((!key || key === displayFilter) && liveW >= 200 && liveH >= 200) {
        const a = screenToWorld(0, 0), b = screenToWorld(liveW, liveH);
        return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    }
    const pose = viewPoseOf(key && viewsByFilter[key]);
    if (!pose) {
        if (liveW >= 200 && liveH >= 200) {
            const a = screenToWorld(0, 0), b = screenToWorld(liveW, liveH);
            return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
        }
        return null;
    }
    const w = pose.width >= 200 ? pose.width : (liveW >= 200 ? liveW : 1200);
    const h = pose.height >= 200 ? pose.height : (liveH >= 200 ? liveH : 800);
    return { x: -pose.offsetX / pose.scale, y: -pose.offsetY / pose.scale, w: w / pose.scale, h: h / pose.scale };
}

// Свободное место w×h в видимой области фильтра key: поиск по спирали от точки pref, в обход карточек
// этого вида; если свободного нет — pref, подвинутая внутрь области
function freeSpotInView(key, w, h, pref) {
    const R = viewWorldRect(key);
    if (!R) return pref;
    const m = Math.min(40, R.w * 0.03, R.h * 0.03);
    const x0 = R.x + m, y0 = R.y + m;
    const x1 = Math.max(x0, R.x + R.w - m - w), y1 = Math.max(y0, R.y + R.h - m - h);
    const clampX = (x) => Math.min(x1, Math.max(x0, x));
    const clampY = (y) => Math.min(y1, Math.max(y0, y));
    const onView = (c) => (key && key !== displayFilter) ? c.topicType === key : cardMatchesFilter(c);
    const cards = state.anchors.filter(c => c && onView(c));
    const gap = 12;
    const free = (x, y) => !cards.some(c =>
        x < c.x + (c.w || CARD_W) + gap && x + w + gap > c.x &&
        y < c.y + (c.h || 40) + gap && y + h + gap > c.y);
    const px = clampX(pref.x), py = clampY(pref.y);
    if (free(px, py)) return { x: px, y: py };
    const step = Math.max(24, Math.min(w, h) / 3);
    const maxR = Math.ceil(Math.max(R.w, R.h) / step);
    for (let r = 1; r <= maxR; r++) {
        for (let i = -r; i <= r; i++) {
            const cand = [[i, -r], [i, r], [-r, i], [r, i]];
            for (const [dx, dy] of cand) {
                const x = px + dx * step, y = py + dy * step;
                if (x < x0 || x > x1 || y < y0 || y > y1) continue;
                if (free(x, y)) return { x, y };
            }
        }
    }
    return { x: px, y: py };
}

// Место истории из выделенного текста (программа, CreateStoryFromSelection): от центра вида темы key
window.storySpot = function (key, w, h) {
    const R = viewWorldRect(key);
    if (!R) return null;
    const pref = { x: R.x + R.w / 2 - w / 2, y: R.y + R.h / 2 - h / 2 };
    return freeSpotInView(key, w, h, pref);
};

window.getFilterViewCenter = function (key) {
    const liveW = window.innerWidth || 0;
    const liveH = window.innerHeight || 0;
    if (key && key === displayFilter && liveW >= 200 && liveH >= 200) {
        const c = screenToWorld(liveW / 2, liveH / 2);
        return { x: c.x - 100, y: c.y - 40 };
    }
    const pose = viewPoseOf(key && viewsByFilter[key]);
    if (!pose) return window.getViewCenter();
    const w = pose.width >= 200 ? pose.width : (liveW >= 200 ? liveW : 1200);
    const h = pose.height >= 200 ? pose.height : (liveH >= 200 ? liveH : 800);
    return {
        x: (w / 2 - pose.offsetX) / pose.scale - 100,
        y: (h / 2 - pose.offsetY) / pose.scale - 40
    };
};

// ===============================
// DROPDOWN MENU
// ===============================
const menu = {
    visible: false,
    x: 0,
    y: 0,
    sourceNode: null,
    targetNode: null,
    targetGroup: null,
    relToDelete: null,
    relClickX: 0,
    relClickY: 0,
    space: null,
    label: null,
    forSelection: false,
    // заголовок брошен на карточку: { label, card, ox, oy, ocdx, ocdy } — меню выбора привязки
    labelDrop: null,
    hoverIndex: -1
};

// ===============================
// ПОКАЗАТЬ СВЯЗИ: цепочки предков и потомков карточки
// ===============================
// Родство — связи «Родил» и «Родил и супруги» (от родителя к ребёнку; связь с группой — со всеми её
// карточками). Ярко — карточка, все её предки и потомки и связи этих цепочек; остальное приглушено.
// Снимается клавишей Esc или кнопкой плашки вверху графа.
let lineage = null;          // { cards: Set(sourceId), rels: Set(rel.id), name }
let lineageBar = null;
const LINEAGE_DIM = 0.12;    // прозрачность приглушённого

function isParentRel(rel) {
    return rel && (rel.type === 'parent' || rel.type === 'parentSpouse');
}

function computeLineage(card) {
    const byId = {};
    state.anchors.forEach(a => {
        byId[a.id] = a;
        if (a.sourceId) byId[a.sourceId] = a;
    });
    const groups = getGroupMap();
    const down = new Map();   // родитель -> [{ card, rel }]
    const up = new Map();     // ребёнок -> [{ card, rel }]
    const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const rel of state.relations) {
        if (!isParentRel(rel)) continue;
        const from = byId[rel.fromId];
        if (!from) continue;
        const kids = rel.toGroup ? ((groups[rel.toId] && groups[rel.toId].anchors) || []) : [byId[rel.toId]];
        for (const kid of kids) {
            if (!kid || kid === from) continue;
            push(down, from, { card: kid, rel });
            push(up, kid, { card: from, rel });
        }
    }
    const cards = new Set([card.sourceId || card.id]);
    const rels = new Set();
    const walk = (map) => {
        const seen = new Set([card]);
        const queue = [card];
        while (queue.length) {
            const cur = queue.shift();
            for (const e of (map.get(cur) || [])) {
                rels.add(e.rel.id);
                cards.add(e.card.sourceId || e.card.id);
                if (!seen.has(e.card)) { seen.add(e.card); queue.push(e.card); }
            }
        }
    };
    walk(up);
    walk(down);
    return { cards, rels, name: cardCaption(card) };
}

function showLineage(card) {
    if (!card) return;
    lineage = computeLineage(card);
    ensureLineageBar();
    const n = lineage.cards.size - 1;
    lineageBar.querySelector('[data-text]').textContent =
        'Связи: ' + lineage.name + (n > 0 ? ' · предков и потомков: ' + n : ' · предков и потомков нет');
    lineageBar.style.display = 'flex';
    render();
}

function clearLineage() {
    if (!lineage) return;
    lineage = null;
    if (lineageBar) lineageBar.style.display = 'none';
    render();
}

function lineageDimCard(a) {
    return !!lineage && !lineage.cards.has(a.sourceId || a.id);
}

function lineageDimRel(rel) {
    return !!lineage && !lineage.rels.has(rel.id);
}

function ensureLineageBar() {
    if (lineageBar) return;
    const bar = document.createElement('div');
    bar.style.cssText = [
        'position:fixed', 'top:10px', 'left:50%', 'transform:translateX(-50%)', 'z-index:900',
        'display:none', 'align-items:center', 'gap:10px', 'padding:6px 8px 6px 14px',
        'background:rgba(37,37,38,0.96)', 'border:1px solid #6ec6ff', 'border-radius:8px',
        'box-shadow:0 6px 18px rgba(0,0,0,0.45)', 'color:#e0e0e0', 'font:13px Segoe UI,sans-serif'
    ].join(';');
    bar.innerHTML = '<span data-text="1"></span>' +
        '<button type="button" title="Показать всё (Esc)" style="background:#3a3a3d;color:#eee;border:1px solid #555;' +
        'border-radius:5px;padding:3px 10px;cursor:pointer;font:inherit">✕ Показать всё</button>';
    bar.querySelector('button').addEventListener('click', (e) => { e.preventDefault(); clearLineage(); });
    bar.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(bar);
    lineageBar = bar;
}

// Группа пунктов меню с заголовком; пустая группа не выводится
function menuGroup(items, title, fill) {
    const g = [];
    fill(g);
    if (!g.length) return;
    items.push({ key: '__hdr__', label: title, header: true, disabled: true });
    g.forEach(it => items.push(it));
}

// Пункты меню — на языке интерфейса (меню рисуется на канве)
function getMenuItems() {
    const items = getMenuItemsRu();
    if (!window.gtT) return items;
    return items.map(it => (it && typeof it.label === 'string' ? Object.assign({}, it, { label: uiT(it.label) }) : it));
}

function getMenuItemsRu() {
    if (graphReadOnly) {
        return menu.relToDelete ? [{ key: '__gorel__', label: '→ Перейти по связи' }] : [];
    }

    if (menu.forSelection) {
        return [
            { key: '__groupselection__', label: '▦ Объединить в группу' },
            { key: '__arrange__', label: '▤ Расставить' },
            { key: '__sep__', label: '─────────────', disabled: true },
            { key: '__align__:top', label: 'Выровнять по верху', icon: 'alignTop' },
            { key: '__align__:hcenter', label: 'Выровнять по центру', icon: 'alignHCenter' },
            { key: '__align__:left', label: 'Выровнять по левому краю', icon: 'alignLeft' },
            { key: '__align__:vmiddle', label: 'Выровнять по центру вертикали', icon: 'alignVMiddle' }
        ].concat(window.GT_WEB_HOST ? [] : [
            // запрос к ИИ о выделенных карточках — во вкладку «ИИ», раздел «Анализ»
            { key: '__sep__', label: '─────────────', disabled: true },
            { key: '__selanalysis__', label: '⚙ Анализ' },
            { key: '__selrethink__', label: '↻ Переосмысление' },
            // слепой тест: толкования исследователя скрыты — ИИ разгадывает сам
            { key: '__selblind__', label: '🙈 Слепой тест' },
            // вероятность совпадения или подгона разгадки: детали, имена, расшифровки
            { key: '__selestimate__', label: '⚖ Оценка: совпадение или подгон' }
        ]).concat(graphReadOnly ? [] : [
            { key: '__sep__', label: '─────────────', disabled: true },
            { key: '__deleteselection__', label: '✕ Удалить выделенные (' + selection.length + ')', danger: true }
        ]);
    }

    const ld = menu.labelDrop;
    if (ld && menu.label === ld.label && menu.targetNode === ld.card) {
        const nm = (c) => (c && c.topic ? ' «' + String(c.topic).split('\n')[0].slice(0, 40) + '»' : '');
        const cur = labelCard(ld.label);
        const items = [];
        // подпись уже вернулась на место: пункты меняют только привязку
        if (cur === ld.card) {
            items.push({ key: '__lbsame__', label: '⛓ Уже привязан к' + nm(ld.card), disabled: true });
        } else {
            items.push({ key: '__lbbind__', label: '⛓ ' + (ld.label.cardId ? 'Перепривязать к' : 'Привязать к') + nm(ld.card) });
        }
        if (ld.label.cardId) items.push({ key: '__lbunbind__', label: '✕ Отвязать' + (cur ? ' от' + nm(cur) : '') });
        items.push({ key: '__sep__', label: '─────────────', disabled: true });
        items.push({ key: '__lbcancel__', label: '↩ Отмена' });
        return items;
    }

    if (menu.label) {
        // текущий размер — ближайший из ряда (подпись с размером вне ряда отмечает ближайший)
        const lfs = labelFontSize(menu.label);
        const cur = LABEL_FONT_SIZES.reduce((a, b) => Math.abs(b - lfs) < Math.abs(a - lfs) ? b : a);
        const items = [
            { key: '__labeltext__', label: '✎ Текст…' },
            { key: '__sep__', label: '─────────────', disabled: true }
        ];
        // выравнивание строк — в окне текста подписи
        items.push(
            { key: '__labelbigger__', label: '+ Крупнее' },
            { key: '__labelsmaller__', label: '− Мельче' }
        );
        LABEL_FONT_SIZES.forEach(sz => {
            items.push({ key: '__labelsize__:' + sz, label: (sz === cur ? '✓ ' : '    ') + 'Шрифт ' + sz, current: sz === cur });
        });
        items.push({ key: '__sep__', label: '─────────────', disabled: true });
        if (menu.label.frame) {
            items.push({ key: '__labelframeshow__', label: '▭ Показать рамку темы' });
            items.push({ key: '__labelframedel__', label: '✕ Убрать рамку темы', danger: true });
        } else {
            items.push({ key: '__labelframe__', label: '▭ Задать рамку темы' });
        }
        items.push({ key: '__sep__', label: '─────────────', disabled: true });
        if (menu.label.cardId) {
            const lc = labelCard(menu.label);
            items.push({ key: '__labelunbind__', label: '⛓ Отвязать от карточки' + (lc && lc.topic ? ' «' + String(lc.topic).slice(0, 40) + '»' : '') });
        } else {
            items.push({ key: '__labelbindhint__', label: '⛓ Привязать: бросьте заголовок на карточку', disabled: true });
        }
        if (!graphReadOnly && !window.GT_WEB_HOST) items.push({ key: '__labelsubtheme__', label: '☆ Сделать подтемой (GTools)' });
        items.push({ key: '__deletelabel__', label: '✕ Удалить подпись', danger: true });
        return items;
    }

    if (menu.space) {
        const items = [
            { key: '__spacetitle__', label: '✎ Название…' }
        ];
        // запрос к ИИ о сюжете подложки — во вкладку «ИИ», раздел «Анализ» (только в программе)
        if (!window.GT_WEB_HOST) {
            items.push({ key: '__spaceanalysis__', label: '⚙ Анализ' });
            // проверка сделанного разбора: упущенное, противоречия, уточнения
            items.push({ key: '__spacerethink__', label: '↻ Переосмысление' });
            // слепой тест: толкования исследователя скрыты — ИИ разгадывает сам, потом разгадки сравниваются
            items.push({ key: '__spaceblind__', label: '🙈 Слепой тест' });
            items.push({ key: '__spaceestimate__', label: '⚖ Оценка: совпадение или подгон' });
        }
        // фон — картинка на всю подложку (файл сохраняется целиком, без обрезки)
        items.push({ key: '__spaceimgfile__', label: '▣ Фон из файла…' });
        items.push({ key: '__spaceimgclip__', label: '⎘ Фон из буфера обмена' });
        // универсальные карты программы (папка maps): подложка принимает пропорции карты, фон непрозрачен
        if (!window.GT_WEB_HOST) {
            items.push({ key: '__spaceimgmap__', label: '⊞ Фон: карта вычислений' });
            items.push({ key: '__spaceimgmaplight__', label: '⊞ Фон: карта вычислений (светлая)' });
        }
        if (menu.space.img) {
            items.push({ key: '__spaceimgopacity__', label: '◐ Прозрачность фона…' });
            items.push({ key: '__spaceimgdel__', label: '✕ Убрать фон', danger: true });
        }
        if (canRaiseSpace(menu.space)) {
            items.push({ key: '__spacefront__', label: '↑ Поднять' });
        }
        if (canLowerSpace(menu.space)) {
            items.push({ key: '__spaceback__', label: '↓ Опустить' });
        }
        items.push({ key: '__deletespace__', label: '✕ Удалить space', danger: true });
        return items;
    }

    if (menu.relToDelete) {
        const rel = menu.relToDelete;
        const rType = relationTypes.find(t => t.key === rel.type);
        const label = rType ? rType.label : rel.type;
        const items = [{ key: '__gorel__', label: '→ Перейти по связи' }];
        // разорванная (длинная) связь: дубль дальней карточки — рядом с ближней, связь — на дубль
        const ends = brokenRelEnds(rel, menu.relClickX, menu.relClickY);
        if (ends && !graphReadOnly) items.push({ key: '__reldup__', label: '⧉ Создать дубль: ' + cardTitleText(ends.far) });
        items.push({ key: '__del__:' + rel.id, label: '✕ Удалить: ' + label, danger: true });
        return items;
    }

    // Меню одной карточки (ПКМ по карточке): только её собственные действия
    if (!menu.sourceNode && menu.targetNode) {

        const t = menu.targetNode;

        if (isThemeCard(t)) {
            const items = [
                { key: '__themeinfo__', label: 'ⓘ Тема…' },
                { key: '__themeopen__', label: '→ Открыть пространство темы' },
                { key: '__editimage__', label: '▣ Картинка…' }
            ];
            if (t.imgName) items.push({ key: '__delimage__', label: '✕ Убрать картинку', danger: true });
            // главная страница сайта (= главная программы): пространство темы — карточкой на ней
            if (!graphReadOnly && !window.GT_WEB_HOST && homeSpaces) {
                const key = themeTargetKey(t);
                const home = key && key !== THEMES_KEY ? homeSpaces.get(key) : null;
                items.push({ key: '__sep__', label: '─────────────', disabled: true });
                if (key === THEMES_KEY) { /* у темы нет пространства */ }
                else if (!home) items.push({ key: '__homeadd__', label: '⌂ Добавить на главную сайта' });
                else if (home.builtin) items.push({ key: '__homebuiltin__', label: '⌂ На главной — вкладкой программы', disabled: true, note: true });
                else items.push({ key: '__homedel__', label: '⌂ Убрать с главной сайта', danger: true });
            }
            items.push({ key: '__sep__', label: '─────────────', disabled: true });
            items.push({ key: '__delete__', label: '✕ Удалить тему', danger: true });
            return items;
        }

        const d = nodeDepth(t);
        const cardItems = [];

        // Ярлык: данные — у оригинала; свои — вид, группа и связи
        if (isShortcut(t)) {
            menuGroup(cardItems, 'Ярлык', (g) => {
                g.push({ key: '__gotoorig__', label: '↪︎ Перейти к оригиналу', disabled: !shortcutOriginal(t) });
                // текст правится через ярлык — в оригинале
                const o = shortcutOriginal(t);
                if (o && !isBrainSourceCard(o)) {
                    g.push({ key: '__editnote__', label: '✎ Описание…' });
                    if (o.isName) g.push({ key: '__editmeaning__', label: '✎ Смысл…' });
                }
            });
        }

        // Карточка: содержимое
        if (!isShortcut(t)) menuGroup(cardItems, 'Карточка', (g) => {
            if (isBrainSourceCard(t)) {
                g.push({ key: '__brainlocked__', label: '⊘ Текст — во вкладке Мозг (двойной клик)', disabled: true, note: true });
            } else {
                g.push({ key: '__editnote__', label: '✎ Описание…' });
            }
            if (t.isName) g.push({ key: '__editmeaning__', label: '✎ Смысл…' });
            if ((t.isName || isStoryCard(t)) && !isBrainSourceCard(t)) {
                g.push({ key: '__editimage__', label: '▣ Картинка…' });
                if (t.imgName) g.push({ key: '__delimage__', label: '✕ Убрать картинку', danger: true });
                if (brainGlyphs().length) g.push({ key: '__brainimg__', label: '◫ Картинка мозг…' });
            }
            if (canDuplicateCard(t)) g.push({ key: '__duplicate__', label: '⧉ Дублировать' });
            if (canShortcutCard(t)) g.push({ key: '__shortcut__', label: '⤷ Создать ярлык…' });
        });

        // Вид: слой и размер
        menuGroup(cardItems, 'Вид', (g) => {
            g.push({ key: '__layerup__', label: '↑ Поднять на слой (' + d + ' → ' + Math.max(0, d - 1) + ')', disabled: d <= 0 });
            g.push({ key: '__layerdown__', label: '↓ Опустить на слой (' + d + ' → ' + Math.min(MAX_DEPTH, d + 1) + ')', disabled: d >= MAX_DEPTH });
            g.push({ key: '__resetsize__', label: '↩︎ Вернуть к исходному размеру' });
            if (t.isName || isStoryCard(t) || isShortcut(t))
                g.push({ key: '__bare__', label: t.bare ? '▭ С рамкой и подложкой' : '⬚ Без рамки и подложки' });
            if (isStoryCard(t) && !isBrainSourceCard(t))
                g.push({ key: '__prims__', label: (t.showPrims ? '☑' : '☐') + ' Отображать примитивы' });
        });

        // Фон истории: тёмные цвета на выбор (у выделения — всем выделенным историям)
        if (isStoryCard(t) && !isShortcut(t) && !isBrainSourceCard(t)) menuGroup(cardItems, 'Фон истории', (g) => {
            g.push({ key: '__bgrow__', label: '', swatches: STORY_BG_COLORS, current: t.bgColor || '' });
        });

        // Группа и мозг
        menuGroup(cardItems, 'Группа и мозг', (g) => {
            // название блока — только если карточка уже в группе из нескольких карточек
            if (groupOfCard(t)) g.push({ key: '__renamegroup__', label: '✎ Название блока…' });
            if (t.groupName) g.push({ key: '__ungroup__', label: '✂︎ Исключить из группы', danger: true });
            if (t.topicType !== 'BRAIN' && !isShortcut(t)) {
                g.push({ key: '__linkbrain__', label: '⊛ Связать с мозгом' });
                if (canUnlinkBrain(t)) g.push({ key: '__unpaint__', label: 'Отвязать от мозга', danger: true });
            }
        });

        // Связи: показ; удаление — в меню самой связи (ПКМ по линии)
        menuGroup(cardItems, 'Связи', (g) => {
            g.push({ key: '__lineage__', label: '⇄ Показать связи' });
        });

        cardItems.push({ key: '__sep__', label: '─────────────', disabled: true });
        // дубль: связи — на оригинал, сам дубль — удаляется
        if (isDuplicateCard(t) && duplicateOriginal(t)) cardItems.push({ key: '__dupmerge__', label: '⇢ Заменить связью' });
        cardItems.push({ key: '__delete__', label: isShortcut(t) ? '✕ Удалить ярлык' : '✕ Удалить карточку', danger: true });

        return cardItems;
    }

    // ПКМ по подложке группы
    if (!menu.sourceNode && menu.targetGroup && !menu.targetNode) {
        const gItems = [
            { key: '__renamegroup__', label: '✎ Название группы…' },
            { key: '__linkbrain__', label: 'Связать с мозгом' }
        ];
        const gName = menu.targetGroup.gName;
        const meta = groupMetaOf(gName);
        if (meta.brain || meta.Brain) {
            gItems.push({ key: '__unpaint__', label: 'Отвязать от мозга', danger: true });
        }
        return gItems;
    }

    // Карточка ↔ блок: история; для имени ещё «Родил»
    if (menu.sourceNode && menu.targetGroup && !menu.targetNode) {
        const srcId = menu.sourceNode.id;
        const gKey = menu.targetGroup.key;
        const items = [{ key: 'story', label: 'История' }];
        if (!isStoryCard(menu.sourceNode)) {
            items.push({ key: 'parent', label: 'Родил (весь блок)' });
        }
        const existing = state.relations.filter(r =>
            r.toGroup && r.fromId === srcId && r.toId === gKey &&
            (r.type === 'story' || r.type === 'parent')
        );
        if (existing.length > 0) {
            items.push({ key: '__sep__', label: '─────────────', disabled: true });
            for (const rel of existing) {
                const rType = relationTypes.find(t => t.key === rel.type);
                const label = rType ? rType.label : rel.type;
                items.push({ key: '__del__:' + rel.id, label: '✕ Удалить: ' + label, danger: true });
            }
        }
        return items;
    }

    const items = [];
    // Новая связь — первой группой: ради неё карточку и бросают
    menuGroup(items, 'Связь', (g) => {
        const cardOnCard = !!(menu.sourceNode && menu.targetNode);
        relationTypes.forEach(r => {
            // «Родил и супруги» в меню нет: получается сама, когда у пары выбраны и «Родил», и «Супруги»
            if (r.key === 'parentSpouse') return;
            // «Родил» при бросании карточки на карточку — в обе стороны, от лица несомой:
            // «Родил X» — несомая родитель, «Родился от X» — несомая ребёнок
            if (cardOnCard && r.key === 'parent') {
                // название истории бывает длинным — первая строка, не длиннее 32 знаков
                let nm = String(menu.sourceNode.topic || '').split(/\r?\n/)[0].trim();
                if (nm.length > 32) nm = nm.slice(0, 31).trimEnd() + '…';
                g.push({ key: '__rev__:parent', label: uiT('Родил') + ' ' + nm });
                g.push({ key: 'parent', label: uiT('Родился от') + ' ' + nm });
            } else g.push({ key: r.key, label: r.label });
        });
    });
    menuGroup(items, 'Карточки', (g) => {
        g.push({ key: '__group__', label: '▦ Объединить в группу' });
        g.push({ key: '__brain__', label: '⊛ Связать с мозгом' });
        if (menu.sourceNode && menu.targetNode) {
            g.push({ key: '__copywidth__', label: 'Скопировать ширину' });
            g.push({ key: '__copyheight__', label: 'Скопировать высоту' });
        }
    });

    if (menu.sourceNode && menu.targetNode) {
        const srcId = menu.sourceNode.id;
        const tgtId = menu.targetNode.id;

        // "Исключить" — если перетащенная (tgt) состоит в группе
        if (menu.targetNode.groupName) {
            items.push({ key: '__ungroup__', label: '✂︎ Исключить из группы', danger: true });
        }

        // "Дать имя блоку" — если неподвижная (src) в группе И брошенная — карточка BRAIN
        if (menu.sourceNode.groupName && menu.targetNode.topicType === 'BRAIN') {
            items.push({ key: '__namegroup__', label: '✎ Дать имя блоку' });
        }

        // "Убрать заголовок" — если блок неподвижной уже назван по карточке BRAIN
        if (menu.sourceNode.groupName) {
            const anchorById = {};
            state.anchors.forEach(a => { anchorById[a.sourceId] = a; });
            const titleA = anchorById[menu.sourceNode.groupName];
            if (titleA && titleA.topicType === 'BRAIN') {
                items.push({ key: '__removetitle__', label: '✕ Убрать заголовок', danger: true });
            }
        }

        if (canUnlinkBrain(menu.targetNode)) {
            items.push({ key: '__unpaint__', label: 'Отвязать от мозга', danger: true });
        }

        const existing = state.relations.filter(r =>
            (r.fromId === srcId && r.toId === tgtId) ||
            (r.fromId === tgtId && r.toId === srcId)
        );

        if (existing.length > 0) {
            items.push({ key: '__hdr__', label: 'Связи между ними', header: true, disabled: true });
            for (const rel of existing) {
                const rType = relationTypes.find(t => t.key === rel.type);
                const label = rType ? rType.label : rel.type;
                const dir = rel.fromId === srcId ? '→' : '←';
                items.push({ key: '__del__:' + rel.id, label: '✕ Удалить: ' + label + ' ' + dir, danger: true });
            }
        }
    }

    return items;
}

function menuMetrics() {
    const items = getMenuItems();
    const n = Math.max(1, items.length);
    const pad = 8;
    const availW = Math.max(120, window.innerWidth - pad * 2);
    const availH = Math.max(48, window.innerHeight - pad * 2);
    const w = Math.min(MENU_W, availW);
    let itemH = MENU_ITEM_H;
    if (MENU_PADDING * 2 + n * itemH > availH) {
        itemH = Math.max(20, Math.floor((availH - MENU_PADDING * 2) / n));
    }
    const h = MENU_PADDING * 2 + n * itemH;
    return { items, n, w, itemH, h, pad };
}

function placeMenu(screenX, screenY) {
    const m = menuMetrics();
    let x = screenX;
    let y = screenY;
    if (x + m.w + m.pad > window.innerWidth) x = window.innerWidth - m.w - m.pad;
    if (x < m.pad) x = m.pad;
    if (y + m.h + m.pad > window.innerHeight) y = window.innerHeight - m.h - m.pad;
    if (y < m.pad) y = m.pad;
    menu.x = x;
    menu.y = y;
    menu._w = m.w;
    menu._itemH = m.itemH;
}

function menuWidth() { return menu._w || MENU_W; }
function menuItemH() { return menu._itemH || MENU_ITEM_H; }

function showMenu(sourceNode, targetNode, screenX, screenY, targetGroup, relToDelete, space, forSelection, label) {
    menu.visible = true;
    menu.sourceNode = sourceNode;
    menu.targetNode = targetNode;
    menu.targetGroup = targetGroup || null;
    menu.relToDelete = relToDelete || null;
    menu.relClickX = 0;
    menu.relClickY = 0;
    menu.space = space || null;
    menu.label = label || null;
    menu.forSelection = !!forSelection;
    menu.hoverIndex = -1;
    menu.hoverSwatch = -1;
    if (getMenuItems().length === 0) {
        hideMenu();
        return;
    }
    placeMenu(screenX, screenY);
}

function hideMenu() {
    menu.visible = false;
    menu.sourceNode = null;
    menu.targetNode = null;
    menu.targetGroup = null;
    menu.relToDelete = null;
    menu.space = null;
    menu.label = null;
    menu.labelDrop = null;
    menu.forSelection = false;
    menu.hoverIndex = -1;
    menu.hoverSwatch = -1;
}

// ===============================
// ВВОД НАЗВАНИЯ БЛОКА
// ===============================
let groupMeta = {};
let groupNameOverlay = null;

function ensureGroupNameOverlay() {
    if (groupNameOverlay) return groupNameOverlay;

    const wrap = document.createElement('div');
    wrap.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:1000',
        'display:none',
        'background:rgba(0,0,0,0.35)',
        'font-family:Segoe UI,sans-serif'
    ].join(';');

    wrap.innerHTML =
        '<div data-box="1" style="' +
            'position:absolute;left:50%;top:28%;transform:translate(-50%,-50%);' +
            'background:#252526;border:1px solid #555;border-radius:8px;' +
            'padding:16px 18px;min-width:300px;max-width:420px;width:42%;' +
            'box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
            '<div data-title="1" style="color:#e0e0e0;font-size:13px;margin-bottom:10px">Название блока</div>' +
            '<div data-gfields="1">' +
                '<div style="color:#aaa;font-size:12px;margin:0 0 4px">Название</div>' +
                '<input type="text" data-gname="1" style="' +
                    'width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;' +
                    'border:1px solid #555;border-radius:4px;padding:8px 10px;' +
                    'font-size:14px;outline:none;margin-bottom:8px">' +
                '<div style="color:#aaa;font-size:12px;margin:0 0 4px">Смысл</div>' +
                '<textarea data-gmean="1" rows="2" style="' +
                    'width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;' +
                    'border:1px solid #555;border-radius:4px;padding:8px 10px;' +
                    'font-size:14px;outline:none;resize:vertical"></textarea>' +
            '</div>' +
            '<input type="text" data-sinput="1" style="' +
                'display:none;width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;' +
                'border:1px solid #555;border-radius:4px;padding:8px 10px;' +
                'font-size:14px;outline:none">' +
            // подпись: несколько строк (Enter — OK, Shift+Enter — новая строка) и выравнивание строк
            '<div data-lfields="1" style="display:none">' +
                '<textarea data-ltext="1" rows="4" style="' +
                    'width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;' +
                    'border:1px solid #555;border-radius:4px;padding:8px 10px;' +
                    'font-size:14px;outline:none;resize:vertical"></textarea>' +
                '<div style="display:flex;gap:6px;align-items:center;margin-top:8px;color:#aaa;font-size:12px">' +
                    '<span>Выравнивание</span>' +
                    ['left', 'center', 'right'].map(a =>
                        '<button data-lalign="' + a + '" title="' + uiT(ALIGN_TITLE[a]) + '" style="background:#3a3a3a;color:#ddd;border:1px solid #555;' +
                        'border-radius:4px;padding:3px 7px;cursor:pointer;display:inline-flex;align-items:center">' +
                        ALIGN_ICON[a] + '</button>').join('') +
                    '<span style="margin-left:auto">' + uiT('Shift+Enter — новая строка') + '</span>' +
                '</div>' +
            '</div>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">' +
                '<button data-act="cancel" style="' +
                    'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;' +
                    'padding:6px 14px;cursor:pointer;font-size:13px">Отмена</button>' +
                '<button data-act="ok" style="' +
                    'background:#2e7d4f;color:#fff;border:1px solid #3a9a62;border-radius:5px;' +
                    'padding:6px 16px;cursor:pointer;font-size:13px">OK</button>' +
            '</div>' +
        '</div>';

    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) hideGroupNameDialog();
    });

    wrap.querySelector('[data-act="cancel"]').addEventListener('click', () => {
        hideGroupNameDialog();
    });

    wrap.querySelector('[data-act="ok"]').addEventListener('click', () => {
        commitGroupNameDialog();
    });

    wrap.querySelectorAll('[data-lalign]').forEach(b => b.addEventListener('click', () => {
        wrap._align = b.dataset.lalign;
        markLabelAlign(wrap);
    }));

    wrap.querySelectorAll('input,textarea').forEach(el => {
        el.addEventListener('keydown', (e) => {
            // Enter — сохранить; в тексте подписи Shift+Enter — новая строка (поведение поля по умолчанию)
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitGroupNameDialog();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                hideGroupNameDialog();
            }
        });
    });

    document.body.appendChild(wrap);
    groupNameOverlay = wrap;
    return wrap;
}

const ALIGN_ICON = {
    left: '<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2h12M2 5.5h8M2 9h12M2 12.5h7"/></svg>',
    center: '<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2h12M4 5.5h8M2 9h12M4.5 12.5h7"/></svg>',
    right: '<svg width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2h12M6 5.5h8M2 9h12M7 12.5h7"/></svg>'
};
const ALIGN_TITLE = { left: 'Слева', center: 'По центру', right: 'Справа' };

function markLabelAlign(wrap) {
    wrap.querySelectorAll('[data-lalign]').forEach(b => {
        const on = b.dataset.lalign === (wrap._align || 'left');
        b.style.background = on ? '#2e5f8a' : '#3a3a3a';
        b.style.color = on ? '#fff' : '#ddd';
    });
}

function groupRenameCard(grp) {
    if (!grp || !Array.isArray(grp.anchors) || grp.anchors.length === 0) return null;
    return grp.anchors.find(a => !isStoryCard(a)) || grp.anchors[0];
}

function showGroupNameDialog(card) {
    if (graphReadOnly) return;
    if (!card || !groupOfCard(card)) return;
    hideMeaningDialog();
    const overlay = ensureGroupNameOverlay();
    overlay._card = card;
    overlay._space = null;
    overlay._label = null;
    const titleEl = overlay.querySelector('[data-title]');
    if (titleEl) titleEl.textContent = 'Заголовок группы';
    const gfields = overlay.querySelector('[data-gfields]');
    const sinput = overlay.querySelector('[data-sinput]');
    if (gfields) gfields.style.display = '';
    if (sinput) sinput.style.display = 'none';
    const lfg = overlay.querySelector('[data-lfields]');
    if (lfg) lfg.style.display = 'none';
    const d = groupDisplay(card.groupName);
    const gn = overlay.querySelector('[data-gname]');
    const gm = overlay.querySelector('[data-gmean]');
    if (gn) gn.value = d.name || '';
    if (gm) gm.value = d.meaning || '';
    overlay.style.display = 'block';
    setTimeout(() => { if (gn) { gn.focus(); gn.select(); } }, 0);
}

function hideGroupNameDialog() {
    if (!groupNameOverlay) return;
    groupNameOverlay.style.display = 'none';
    groupNameOverlay._card = null;
    groupNameOverlay._space = null;
    // Подпись без текста не нужна: отмена ввода у только что созданной её убирает
    const lb = groupNameOverlay._label;
    groupNameOverlay._label = null;
    if (lb && !String(lb.text || '').trim()) {
        state.labels = state.labels.filter(x => x !== lb);
        render();
    }
}

function commitGroupNameDialog() {
    if (!groupNameOverlay) return;
    const card = groupNameOverlay._card;
    const space = groupNameOverlay._space;
    const sinput = groupNameOverlay.querySelector('[data-sinput]');
    const gn = groupNameOverlay.querySelector('[data-gname]');
    const gm = groupNameOverlay.querySelector('[data-gmean]');
    const label = groupNameOverlay._label;
    if (label) {
        const lt = groupNameOverlay.querySelector('[data-ltext]');
        // строки подписи — как введены (пустые по краям убираются)
        label.text = lt ? String(lt.value || '').replace(/\r/g, '').replace(/^\s*\n|\n\s*$/g, '').replace(/[ \t]+$/gm, '').trim() : '';
        label.align = groupNameOverlay._align || 'left';
    }
    hideGroupNameDialog();
    if (label) {
        state.isDirty = true;
        exportState();
        render();
        return;
    }
    if (space) {
        space.title = sinput ? String(sinput.value || '').trim() : '';
        state.isDirty = true;
        exportState();
        render();
        return;
    }
    applyGroupDisplay(card, gn ? gn.value : '', gm ? gm.value : '');
}

function applyGroupDisplay(card, name, meaning) {
    if (!card || !card.groupName) return;
    const n = (name || '').trim();
    const m = (meaning || '').trim();
    const prev = groupMetaOf(card.groupName);
    groupMeta[card.groupName] = {
        name: n,
        meaning: m,
        brain: prev.brain || prev.Brain || '',
        // Пустые поля — заголовок удалён, а не «не задан»
        cleared: !n && !m
    };
    state.isDirty = true;
    exportState();
    render();
}

function applyGroupName(card, newTitle) {
    applyGroupDisplay(card, '', newTitle);
}

// ===============================
// ВВОД СМЫСЛА ИМЕНИ
// ===============================
let meaningOverlay = null;

function ensureMeaningOverlay() {
    if (meaningOverlay) return meaningOverlay;

    const wrap = document.createElement('div');
    wrap.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:1000',
        'display:none',
        'background:rgba(0,0,0,0.35)',
        'font-family:Segoe UI,sans-serif'
    ].join(';');

    wrap.innerHTML =
        '<div data-box="1" style="' +
            'position:absolute;left:50%;top:28%;transform:translate(-50%,-50%);' +
            'background:#252526;border:1px solid #555;border-radius:8px;' +
            'padding:16px 18px;min-width:320px;max-width:520px;width:48%;' +
            'box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
            '<div data-title="1" style="color:#e0e0e0;font-size:13px;margin-bottom:10px">Смысл имени</div>' +
            '<textarea rows="4" style="' +
                'width:100%;box-sizing:border-box;background:#1e1e1e;color:#fff;' +
                'border:1px solid #555;border-radius:4px;padding:8px 10px;' +
                'font-size:14px;outline:none;resize:vertical;font-family:Segoe UI,sans-serif;' +
                'line-height:1.35"></textarea>' +
            '<div style="color:#888;font-size:11px;margin-top:6px">Enter — сохранить, Shift+Enter — новая строка</div>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">' +
                '<button data-act="cancel" style="' +
                    'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;' +
                    'padding:6px 14px;cursor:pointer;font-size:13px">Отмена</button>' +
                '<button data-act="ok" style="' +
                    'background:#2e7d4f;color:#fff;border:1px solid #3a9a62;border-radius:5px;' +
                    'padding:6px 16px;cursor:pointer;font-size:13px">OK</button>' +
            '</div>' +
        '</div>';

    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) hideMeaningDialog();
    });

    wrap.querySelector('[data-act="cancel"]').addEventListener('click', () => {
        hideMeaningDialog();
    });

    wrap.querySelector('[data-act="ok"]').addEventListener('click', () => {
        commitMeaningDialog();
    });

    const input = wrap.querySelector('textarea');
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.shiftKey) {
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            commitMeaningDialog();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            hideMeaningDialog();
        }
    });

    document.body.appendChild(wrap);
    meaningOverlay = wrap;
    return wrap;
}

function openCardTextDialog(card, mode, title, value) {
    if (!card) return;
    hideGroupNameDialog();
    hideInfoDialog();
    hideMenu();
    const overlay = ensureMeaningOverlay();
    overlay._card = card;
    overlay._mode = mode;
    overlay.querySelector('[data-title]').textContent = title;
    const input = overlay.querySelector('textarea');
    input.value = value || '';
    overlay.style.display = 'block';
    setTimeout(() => { input.focus(); input.select(); }, 0);
}

function showMeaningDialog(card) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card || !card.isName || isBrainSourceCard(card)) return;
    openCardTextDialog(card, 'meaning', 'Смысл имени', card.meaning || '');
}

function insertSoloHashIfNeeded(card) {
    if (!card || !card.isName) return;
    const cur = card.infoMd || '';
    if (findSoloHashLine(cur).i >= 0) return;
    saveInfoMd(card, ensureSoloHashLine(cur));
}

function showNoteDialog(card) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card || isBrainSourceCard(card)) return;
    insertSoloHashIfNeeded(card);
    openCardTextDialog(card, 'note', 'Описание', card.note || '');
}

function hideMeaningDialog() {
    if (!meaningOverlay) return;
    meaningOverlay.style.display = 'none';
    meaningOverlay._card = null;
}

function commitMeaningDialog() {
    if (!meaningOverlay) return;
    const card = meaningOverlay._card;
    const mode = meaningOverlay._mode;
    const value = meaningOverlay.querySelector('textarea').value;
    hideMeaningDialog();
    if (mode === 'note') applyNote(card, value);
    else applyMeaning(card, value);
}

function applyMeaning(card, newMeaning) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card || isBrainSourceCard(card)) return;

    const trimmed = (newMeaning || '').trim();
    if (trimmed === (card.meaning || '')) return;

    card.meaning = trimmed;
    calcHeight(card);

    if (card.isName) {
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'editMeaning',
            id: card.sourceId,
            meaning: trimmed
        }));
        syncNameSiblings(card);
    } else {
        state.isDirty = true;
        exportState();
    }

    render();
}

function findSoloHashLine(src) {
    const s = String(src || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = s.split('\n');
    let pos = 0;
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        if (raw.trim() === '#') {
            const after = pos + raw.length + (i < lines.length - 1 ? 1 : 0);
            return { s: s, i: pos, after: after };
        }
        pos += raw.length + 1;
    }
    return { s: s, i: -1, after: -1 };
}

function mergeNameNote(original, newPrefix) {
    const prefix = (newPrefix || '').replace(/\s+$/, '');
    const f = findSoloHashLine(original);
    const rest = f.i < 0 ? f.s : f.s.slice(f.after);
    if (!prefix) return '#\n' + rest;
    return prefix + '\n#\n' + rest;
}

function applyNote(card, newNote) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card || isBrainSourceCard(card)) return;
    const trimmed = (newNote || '').trim();
    if (trimmed === (card.note || '')) return;
    card.note = trimmed;
    calcHeight(card);
    if (card.isName) {
        card.infoMd = mergeNameNote(card.infoMd || '', trimmed);
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'editNameNote',
            id: card.sourceId,
            note: trimmed
        }));
        syncNameSiblings(card);
    } else {
        state.isDirty = true;
        exportState();
    }
    render();
}

const INFO_CHAR = '\u24D8';
let infoOverlay = null;

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function mdToHtml(md) {
    if (!md || !String(md).trim()) {
        return '<p style="color:#888">Нет описания</p>';
    }
    let s = escapeHtml(md);
    s = s.replace(/^###### (.*)$/gm, '<h6>$1</h6>');
    s = s.replace(/^##### (.*)$/gm, '<h5>$1</h5>');
    s = s.replace(/^#### (.*)$/gm, '<h4>$1</h4>');
    s = s.replace(/^### (.*)$/gm, '<h3>$1</h3>');
    s = s.replace(/^## (.*)$/gm, '<h2>$1</h2>');
    s = s.replace(/^# (.*)$/gm, '<h1>$1</h1>');
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
    s = s.replace(/\*(.+?)\*/g, '<em>$1</em>');
    s = s.replace(/_(.+?)_/g, '<em>$1</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>');
    s = s.replace(/(?:<li>.*<\/li>\n?)+/g, function (block) {
        return '<ul>' + block + '</ul>';
    });
    const parts = s.split(/\n{2,}/);
    return parts.map(function (p) {
        const t = p.trim();
        if (/^<(h[1-6]|ul|ol)/.test(t)) return t;
        return '<p>' + t.replace(/\n/g, '<br>') + '</p>';
    }).join('');
}

function ensureInfoOverlay() {
    if (infoOverlay) return infoOverlay;
    const wrap = document.createElement('div');
    wrap.tabIndex = -1;
    wrap.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:1000',
        'display:none',
        'background:rgba(0,0,0,0.4)',
        'font-family:Segoe UI,sans-serif'
    ].join(';');
    wrap.innerHTML =
        '<div data-box="1" style="' +
            'position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);' +
            'background:#252526;border:1px solid #555;border-radius:8px;' +
            'padding:16px 18px;width:min(560px,86%);max-height:72%;' +
            'display:flex;flex-direction:column;box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
            '<button type="button" data-act="x" title="Закрыть" style="' +
                'position:absolute;top:8px;right:10px;width:28px;height:28px;padding:0;z-index:2;' +
                'background:transparent;border:0;color:#bbb;font:22px/28px Segoe UI,sans-serif;' +
                'cursor:pointer;border-radius:4px">×</button>' +
            '<div data-head="1" style="color:#e0e0e0;font-size:14px;margin:0 28px 10px 0;flex:none"></div>' +
            '<div data-body="1" style="' +
                'color:#ddd;font-size:14px;line-height:1.45;overflow:auto;flex:1;' +
                'background:#1e1e1e;border:1px solid #444;border-radius:4px;padding:10px 12px">' +
                '<div data-fields="1" class="name-fields">' +
                    '<label>Имя</label><input type="text" data-fname="1">' +
                    '<label>Оригинал</label><input type="text" data-forig="1">' +
                    '<label>Перевод</label><input type="text" data-ftr="1">' +
                    '<label>Смысл</label><textarea data-fmean="1" rows="2"></textarea>' +
                '</div>' +
                '<div data-story-fields="1" class="name-fields" style="display:none">' +
                    '<label>Название</label><input type="text" data-stitle="1">' +
                    '<label>Смысл</label><textarea data-smean="1" rows="2"></textarea>' +
                    '<label>Оригинальный текст</label><input type="text" data-sorig="1" dir="auto" title="текст на языке источника — разбор по примитивам ниже">' +
                    '<label data-sstep-l="1">Этап</label><textarea data-sstep="1" rows="2" title="этап примитива (Shift+Enter — новая строка)"></textarea>' +
                '</div>' +
                // картинка карточки — у истории и у персонажа (имени)
                '<div data-imgrow="1" class="name-fields">' +
                    '<label>Изображение</label><div style="display:flex;gap:6px">' +
                        '<button type="button" data-act="story-image" style="background:#3a3a3a;color:#eee;border:1px solid #555;border-radius:4px;padding:4px 10px;cursor:pointer;font-size:12px">Картинка…</button>' +
                        '<button type="button" data-act="story-delimage" style="background:#3a3a3a;color:#eee;border:1px solid #555;border-radius:4px;padding:4px 10px;cursor:pointer;font-size:12px">Убрать</button>' +
                    '</div>' +
                '</div>' +
                '<div data-brainimg="1" class="name-fields" style="display:none">' +
                    '<label>Картинка мозг</label><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
                        '<select data-brainimg-sel="1" style="background:#2a2a2a;color:#eee;border:1px solid #555;border-radius:4px;padding:3px 4px;font-size:12px;max-width:240px"></select>' +
                        '<span data-brainimg-pos="1" style="display:inline-flex;gap:2px"></span>' +
                    '</div>' +
                '</div>' +
                '<div data-prim="1"></div>' +
                '<div data-primhyps="1" class="prim-hyps-ov" style="display:none">' +
                    '<div class="prim-hyps-box">' +
                        '<button type="button" data-hyps-x="1" title="Закрыть">×</button>' +
                        '<h3 data-hyps-title="1"></h3>' +
                        '<div data-hyps-cur="1" class="prim-hyps-cur"></div>' +
                        '<table><thead><tr><th class="n">№</th><th>гипотеза</th></tr></thead>' +
                        '<tbody data-hyps-body="1"></tbody></table>' +
                    '</div>' +
                '</div>' +
                '<div data-kinship="1" style="display:none;margin:0 0 1em"></div>' +
                '<div data-aiv="1" class="aiv" style="display:none"></div>' +
                '<div data-fmtbar="1" style="gap:4px;margin:8px 0 6px">' +
                    '<button type="button" data-mdfmt="bold" title="Жирный (Ctrl+B)" style="background:#3a3a3a;color:#eee;border:1px solid #555;border-radius:4px;padding:2px 8px;cursor:pointer"><b>Ж</b></button>' +
                    '<button type="button" data-mdfmt="italic" title="Курсив (Ctrl+I)" style="background:#3a3a3a;color:#eee;border:1px solid #555;border-radius:4px;padding:2px 8px;cursor:pointer"><i>К</i></button>' +
                    '<button type="button" data-mdfmt="insertUnorderedList" title="Список (Ctrl+Shift+L)" style="background:#3a3a3a;color:#eee;border:1px solid #555;border-radius:4px;padding:2px 8px;cursor:pointer">•</button>' +
                '</div>' +
                '<div data-md="1" title="нажмите, чтобы править"></div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:12px;flex:none">' +
                '<span data-connect-msg="1" style="color:#9cdcfe;font-size:12px;margin-right:auto"></span>' +
                '<button data-act="ask" title="Запрос к ИИ о значении имени — в буфер обмена" style="' +
                    'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;' +
                    'padding:6px 12px;cursor:pointer;font-size:13px;font-weight:600">?</button>' +
                '<button data-act="means" title="Показать или скрыть смысл имён в тексте" style="' +
                    'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;' +
                    'padding:6px 14px;cursor:pointer;font-size:13px">Смысл</button>' +
                '<button data-act="fill" title="Запросить описание у ИИ" style="' +
                    'background:#2e7d4f;color:#fff;border:1px solid #3a9a62;border-radius:5px;' +
                    'padding:6px 14px;cursor:pointer;font-size:13px">Заполнить</button>' +
                '<button data-act="connect" style="' +
                    'background:#3d5a80;color:#fff;border:1px solid #4a6d99;border-radius:5px;' +
                    'padding:6px 14px;cursor:pointer;font-size:13px">Connect</button>' +
                '<button data-act="close" style="' +
                    'background:#3a3a3a;color:#ddd;border:1px solid #555;border-radius:5px;' +
                    'padding:6px 16px;cursor:pointer;font-size:13px">Закрыть</button>' +
            '</div>' +
        '</div>';
    const style = document.createElement('style');
    style.textContent =
        '[data-body]{position:relative}' +
        '[data-body] h1,[data-body] h2,[data-body] h3{color:#eee;margin:0.6em 0 0.35em;font-weight:600}' +
        '[data-body] h1{font-size:18px}[data-body] h2{font-size:16px}[data-body] h3{font-size:15px}' +
        '[data-body] p{margin:0 0 0.7em}[data-body] ul{margin:0 0 0.7em;padding-left:1.3em}' +
        '[data-body] a{color:#9cdcfe}[data-body] code{background:#333;padding:1px 4px;border-radius:3px}' +
        '[data-body] .prim-head{display:flex;align-items:center;gap:10px;margin:0 0 6px}' +
        '[data-body] .prim-title{color:#bbb;font-size:12px;margin:0;flex:1}' +
        '[data-body] .prim-boost{background:#3d5a80;color:#fff;border:1px solid #4a6d99;border-radius:4px;' +
            'padding:3px 10px;cursor:pointer;font-size:12px}' +
        '[data-body] .prim-boost:disabled{opacity:.45;cursor:not-allowed}' +
        '[data-body] table.prim{width:100%;border-collapse:collapse;margin:0 0 0.4em;font-size:13px}' +
        '[data-body] table.prim td{border:1px solid #444;padding:4px 6px;vertical-align:top;color:#ddd}' +
        '[data-body] table.prim td.prim-letter{white-space:nowrap;color:#eee;cursor:pointer}' +
        '[data-body] table.prim td.prim-letter:hover{outline:2px solid #6ec6ff}' +
        '[data-body] table.prim td.prim-letter.likely{box-shadow:inset 0 0 0 2px #6ec6ff;background:#1e3a52}' +
        // версии ИИ: у буквы — метка «ИИ», новая — яркая; раздел версий в окне сведений
        '[data-body] table.prim td.prim-letter.aiv-letter::after{content:"ИИ";margin-left:4px;font-size:9px;font-weight:bold;' +
            'vertical-align:super;color:#8fb3d9}' +
        '[data-body] table.prim td.prim-letter.aiv-fresh::after{color:#1b1b1b;background:#ff9f1a;border-radius:3px;padding:0 3px}' +
        '[data-body] .aiv{margin:0 0 1em}' +
        '[data-body] .aiv-head{color:#bbb;font-size:12px;margin:0.6em 0 0.3em}' +
        '[data-body] .aiv-sub{color:#999;font-size:12px;margin:0.5em 0 0.2em}' +
        '[data-body] .aiv-item{border:1px solid #444;border-left:3px solid #5a7d99;border-radius:4px;padding:5px 8px;margin:0 0 6px;font-size:13px}' +
        '[data-body] .aiv-item.fresh{border-left-color:#ff9f1a;background:rgba(255,159,26,0.08)}' +
        '[data-body] .aiv-meta{color:#999;font-size:11px;margin-bottom:2px}' +
        '[data-body] .aiv-new{color:#1b1b1b;background:#ff9f1a;border-radius:3px;padding:0 4px;margin-right:6px;font-weight:bold}' +
        '[data-body] .aiv-text{color:#eee}' +
        '[data-body] .aiv-reading{color:#c8c8c8;font-size:12px;margin-top:2px}' +
        '[data-body] .aiv-why{color:#aaa;font-size:12px;margin-top:2px}' +
        '[data-body] .aiv-sup{color:#9cc;font-size:12px;margin-top:2px}' +
        '[data-body] table.prim tr.prim-need td{background:rgba(160,40,40,0.38)}' +
        '[data-body] table.prim tr.prim-sep td{padding:0;height:0;border:0;border-top:2px solid #d8d8dc}' +
        '[data-body] table.prim td.prim-mean-cell{cursor:text}' +
        '[data-body] table.prim input.prim-mean{display:none;width:100%;box-sizing:border-box;background:#2a2a2c;color:#eee;' +
            'border:1px solid #555;border-radius:3px;padding:3px 6px;font:inherit;outline:none}' +
        '[data-body] table.prim td.prim-mean-cell.editing .prim-chips{display:none}' +
        '[data-body] table.prim td.prim-mean-cell.editing input.prim-mean{display:block}' +
        '[data-body] table.prim input.prim-mean:focus{border-color:#6ec6ff;background:#1e1e1e}' +
        '[data-body] .prim-chips{line-height:1.55}' +
        '[data-body] .prim-chips.prim-empty{color:#666}' +
        '[data-body] .prim-hyp{display:inline;padding:0 3px;border-radius:3px;cursor:pointer}' +
        '[data-body] .prim-hyp.on{background:#2a5578;color:#fff;font-weight:600}' +
        '[data-body] .prim-hyp.likely{background:#2a5578;color:#d6f0ff;outline:1px solid #6ec6ff}' +
        '[data-body] .prim-hyp.on.likely{background:#2a5578;color:#fff;outline:1px solid #6ec6ff}' +
        '[data-body] .prim-hyps-box tr.likely td{box-shadow:inset 3px 0 0 #6ec6ff}' +
        '[data-body] .prim-hyps-ov{display:none;position:absolute;inset:0;background:rgba(0,0,0,.45);z-index:8;' +
            'align-items:flex-start;justify-content:center;padding:24px 12px}' +
        '[data-body] .prim-hyps-ov.on{display:flex}' +
        '[data-body] .prim-hyps-box{position:relative;background:#2a2a2c;border:1px solid #666;border-radius:8px;' +
            'padding:14px 16px 16px;min-width:280px;max-width:92%;max-height:70%;overflow:auto;color:#eee;color-scheme:dark}' +
        '[data-body] .prim-hyps-box h3{margin:0 28px 6px 0;font-size:15px;color:#eee}' +
        '[data-body] .prim-hyps-cur{color:#bbb;font-size:12px;margin:0 0 8px}' +
        '[data-body] .prim-hyps-box table{width:100%;border-collapse:collapse;font-size:13px;color:#eee}' +
        '[data-body] .prim-hyps-box th,[data-body] .prim-hyps-box td{border:1px solid #555;padding:4px 8px;text-align:left;color:#eee}' +
        '[data-body] .prim-hyps-box th{background:#333;color:#eee}' +
        '[data-body] .prim-hyps-box td.n{width:2.2em;color:#aaa}' +
        '[data-body] .prim-hyps-box tr.ok{cursor:pointer}' +
        '[data-body] .prim-hyps-box tr.ok:hover{background:#3a3a3c}' +
        '[data-body] .prim-hyps-box tr.ok.on td{background:#2a5578;color:#fff}' +
        '[data-body] .prim-hyps-box tr.muted{color:#777}' +
        '[data-body] .prim-hyps-box [data-hyps-x]{position:absolute;top:6px;right:8px;border:0;background:transparent;' +
            'color:#bbb;font-size:22px;cursor:pointer;line-height:1}' +
        '[data-body] .name-fields{display:grid;grid-template-columns:6.5em 1fr;gap:6px 8px;margin:0 0 1em;align-items:center}' +
        '[data-body] .name-fields label{color:#bbb;font-size:12px}' +
        '[data-body] .name-fields input,[data-body] .name-fields textarea{width:100%;box-sizing:border-box;' +
            'background:#2a2a2c;color:#eee;border:1px solid #555;border-radius:3px;padding:4px 7px;font:inherit;outline:none}' +
        '[data-body] .name-fields input:focus,[data-body] .name-fields textarea:focus{border-color:#6ec6ff;background:#1e1e1e}' +
        '[data-body] .name-fields textarea{resize:vertical;min-height:2.4em;line-height:1.35}' +
        '[data-md]{min-height:4em;outline:none;user-select:text;-webkit-user-select:text}' +
        '[data-md].editing{background:#252526;border:1px solid #555;border-radius:4px;padding:8px}' +
        '[data-kinship]{user-select:text;-webkit-user-select:text}' +
        '[data-kinship] .add-anchor,[data-md] .add-anchor{-webkit-user-select:none;user-select:none}' +
        '[data-fmtbar]{display:none}[data-fmtbar].on{display:flex}' +
        '[data-kinship] .kinship-block{margin:0;padding:0;line-height:1.35}' +
        '[data-kinship] .kinship-title{color:#ccc;font-weight:600;margin:8px 0 2px}' +
        '[data-kinship] .kinship-block ul{margin:0 0 6px;padding-left:1.3em}' +
        '[data-kinship] .kinship-block li{margin:0}' +
        '[data-kinship] .bname,[data-md] .bname{font-weight:bold}' +
        '[data-kinship] .add-anchor,[data-md] .add-anchor{display:inline;margin-left:3px;padding:0 3px;border:none;' +
            'background:transparent;color:#6ec6ff;cursor:pointer;font-size:13px;line-height:1;vertical-align:middle}' +
        '[data-kinship] .add-anchor:hover,[data-md] .add-anchor:hover{color:#ffd45a}' +
        '[data-kinship] .bmean,[data-md] .bmean{display:none}' +
        '.show-means [data-kinship] .bmean,.show-means [data-md] .bmean{display:inline}';
    wrap.appendChild(style);
    // Смысл выделенных имён — по кнопке «Смысл»; выбор запоминается
    const meansBtn = wrap.querySelector('[data-act="means"]');
    const applyMeans = (on) => {
        wrap.classList.toggle('show-means', on);
        meansBtn.style.background = on ? '#6b4f2a' : '#3a3a3a';
        meansBtn.style.borderColor = on ? '#8a6a3a' : '#555';
        meansBtn.style.color = on ? '#fff' : '#ddd';
    };
    let meansOn = false;
    try { meansOn = localStorage.getItem('graph.info.means') === '1'; } catch (e) { }
    applyMeans(meansOn);
    meansBtn.addEventListener('click', () => {
        meansOn = !wrap.classList.contains('show-means');
        applyMeans(meansOn);
        try { localStorage.setItem('graph.info.means', meansOn ? '1' : '0'); } catch (e) { }
    });
    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) hideInfoDialog();
    });
    wrap.querySelector('[data-act="close"]').addEventListener('click', () => hideInfoDialog());
    const xBtn = wrap.querySelector('[data-act="x"]');
    if (xBtn) {
        xBtn.addEventListener('mouseenter', () => { xBtn.style.color = '#fff'; xBtn.style.background = '#3a3a3a'; });
        xBtn.addEventListener('mouseleave', () => { xBtn.style.color = '#bbb'; xBtn.style.background = 'transparent'; });
        xBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            hideInfoDialog();
        });
    }
    wrap.querySelector('[data-act="connect"]').addEventListener('click', () => {
        const card = wrap._card;
        if (card) runKinshipConnect(card, wrap.querySelector('[data-connect-msg]'));
    });
    const bsel = wrap.querySelector('[data-brainimg-sel]');
    if (bsel) bsel.addEventListener('change', () => {
        const card = wrap._card;
        if (!card) return;
        setCardBrainImg(card, bsel.value, bsel.value ? (card.brainImgPos || 'below') : '');
        fillBrainImgRow(wrap, card);
    });
    const storyImg = wrap.querySelector('[data-act="story-image"]');
    if (storyImg) storyImg.addEventListener('click', (e) => {
        e.preventDefault();
        const card = wrap._card;
        if (!card) return;
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'editImage',
            id: card.sourceId
        }));
    });
    const storyDelImg = wrap.querySelector('[data-act="story-delimage"]');
    if (storyDelImg) storyDelImg.addEventListener('click', (e) => {
        e.preventDefault();
        const card = wrap._card;
        if (!card) return;
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'deleteImage',
            id: card.sourceId
        }));
    });
    // «?» — как кнопка у имени в тексте: запрос к ИИ о значении имени (текст — у хозяина) в буфер обмена
    wrap.querySelector('[data-act="ask"]').addEventListener('click', () => {
        const card = wrap._card;
        if (!card) return;
        const val = (sel) => { const el = wrap.querySelector(sel); return el ? String(el.value || '').trim() : ''; };
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'nameAsk',
            name: val('[data-fname]') || card.topic || '',
            orig: val('[data-forig]') || card.origName || ''
        }));
        const msg = wrap.querySelector('[data-connect-msg]');
        if (msg) msg.textContent = 'запрос — в буфере обмена';
    });
    wrap.querySelector('[data-act="fill"]').addEventListener('click', () => {
        const card = wrap._card;
        if (!card) return;
        if (wrap._commitInfoMd) wrap._commitInfoMd();
        const btn = wrap.querySelector('[data-act="fill"]');
        if (btn) btn.disabled = true;
        const msg = wrap.querySelector('[data-connect-msg]');
        if (msg) msg.textContent = 'запрос…';
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'fillNameInfo',
            id: card.sourceId
        }));
    });
    bindInfoMdEditor(wrap);
    bindInfoCreateName(wrap);
    bindNameFields(wrap);
    wrap.addEventListener('keydown', (e) => {
        const md = wrap.querySelector('[data-md]');
        if (md && md.dataset.editing) return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.target.blur();
                if (wrap._saveNameFields) wrap._saveNameFields();
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                cancelFieldEdit(e.target);
            }
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            const hyps = wrap.querySelector('[data-primhyps]');
            if (hyps && hyps.style.display !== 'none') {
                hidePrimHyps();
                return;
            }
            hideInfoDialog();
        }
    });
    document.body.appendChild(wrap);
    infoOverlay = wrap;
    return wrap;
}

function escapeAttr(s) {
    return escapeHtml(s).replace(/"/g, '&quot;');
}

function splitPrimHyps(s) {
    return String(s || '').split('/').map(x => x.trim()).filter(Boolean);
}

function validPrimPick(mean, pick) {
    const want = String(pick || '').trim().toLowerCase();
    if (!want) return '';
    const hit = splitPrimHyps(mean).find(h => h.toLowerCase() === want);
    return hit || '';
}

function primChipsHtml(mean, pick, likely) {
    const parts = splitPrimHyps(mean);
    if (!parts.length) return '<div class="prim-chips prim-empty">—</div>';
    if (parts.length === 1) {
        return '<div class="prim-chips">' + escapeHtml(parts[0]) + '</div>';
    }
    const on = validPrimPick(mean, pick);
    const like = String(likely || '').trim();
    return '<div class="prim-chips">' + parts.map((h, i) => {
        let cls = 'prim-hyp';
        if (on && h.toLowerCase() === on.toLowerCase()) cls += ' on';
        if (like && h.toLowerCase() === like.toLowerCase()) cls += ' likely';
        return (i ? ' / ' : '') + '<span class="' + cls + '">' + escapeHtml(h) + '</span>';
    }).join('') + '</div>';
}

function allPrimCombos() {
    const list = [];
    (state.anchors || []).forEach(a => {
        if (!Array.isArray(a.primCombos)) return;
        a.primCombos.forEach(c => { if (c && typeof c === 'object') list.push(c); });
    });
    return list;
}

function primLetterSel(letter) {
    return 'input.prim-mean[data-letter="' + String(letter || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]';
}

function livePrimMean(letter, fallback) {
    if (infoOverlay) {
        const inp = infoOverlay.querySelector(primLetterSel(letter));
        if (inp) return inp.value;
    }
    return fallback || '';
}

function primConstraints(card, exceptLetter) {
    const pick = (card && card.primPick) || {};
    const c = {};
    ((card && card.primRows) || []).forEach(row => {
        if (!Array.isArray(row)) return;
        const letter = row[0] || '';
        if (!letter || letter === exceptLetter) return;
        const mean = livePrimMean(letter, row[3]);
        const p = validPrimPick(mean, pick[letter]);
        if (p) c[letter] = p;
    });
    return c;
}

function comboFitsConstraints(combo, constraints) {
    if (!combo) return false;
    for (const k of Object.keys(constraints)) {
        const cv = combo[k];
        if (!cv) continue;
        if (String(cv).toLowerCase() !== String(constraints[k]).toLowerCase()) return false;
    }
    return true;
}

function knownPrimHyps(card, letter) {
    const known = new Set();
    normalizePrimRows((card && card.primRows) || []).forEach(row => {
        if (!Array.isArray(row) || row[0] !== letter) return;
        splitPrimHyps(livePrimMean(letter, row[3])).concat(splitPrimHyps(row[4])).forEach(h => known.add(h.toLowerCase()));
    });
    return known;
}

function probablePrimHyp(letter, card) {
    if (!letter || !card) return '';
    const combos = allPrimCombos();
    if (!combos.length) return '';
    const constraints = primConstraints(card, letter);
    if (!Object.keys(constraints).length) return '';
    const known = knownPrimHyps(card, letter);
    const votes = {};
    let best = '', bestN = 0;
    combos.forEach(combo => {
        const raw = combo[letter];
        if (!raw) return;
        if (!known.has(String(raw).trim().toLowerCase())) return;
        if (!comboFitsConstraints(combo, constraints)) return;
        let w = 1;
        Object.keys(constraints).forEach(k => {
            if (combo[k] && String(combo[k]).toLowerCase() === constraints[k].toLowerCase()) w += 1;
        });
        const key = String(raw).trim();
        if (!key) return;
        const lk = key.toLowerCase();
        if (!votes[lk]) votes[lk] = { n: 0, text: key };
        votes[lk].n += w;
        if (votes[lk].n > bestN) {
            bestN = votes[lk].n;
            best = votes[lk].text;
        }
    });
    return best;
}

function normalizePrimRows(rows) {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const row of rows) {
        let cells = row;
        if (!Array.isArray(cells)) continue;
        if (!cells[0]) continue;
        out.push(cells);
    }
    if (out.length >= 2 && out.length % 2 === 0) {
        const n = out.length / 2;
        let dup = true;
        for (let i = 0; i < n; i++) {
            if (String(out[i][0] || '') !== String(out[i + n][0] || '')) { dup = false; break; }
        }
        if (dup) return out.slice(0, n);
    }
    return out;
}

function primTableHtml(card) {
    const rows = normalizePrimRows((card && card.primRows) || []);
    if (rows.length === 0) return '';
    if (!card.primPick || typeof card.primPick !== 'object') card.primPick = {};
    if (!Array.isArray(card.primCombos)) card.primCombos = [];
    let html = (card.isName
        ? '<div class="prim-head"><div class="prim-title">Разбор имени</div>' +
          '<button type="button" class="prim-boost">Подкрепить</button></div>'
        : '<div class="prim-head"><div class="prim-title">Разбор оригинального текста по примитивам</div></div>') +
        '<table class="prim"><tbody>';
    for (const row of rows) {
        const cells = Array.isArray(row) ? row : [];
        const letter = cells[0] || '';
        // граница частей двойного имени («Иисус Христос») — тонкая черта (разделитель слов общей библиотеки)
        if (/^_{3,}$/.test(letter)) {
            html += '<tr class="prim-sep"><td colspan="3"></td></tr>';
            continue;
        }
        const mean = cells[3] || '';
        const pick = validPrimPick(mean, card.primPick[letter]);
        const likely = probablePrimHyp(letter, card);
        const parts = splitPrimHyps(mean);
        const likelyInList = !!(likely && parts.some(h => h.toLowerCase() === likely.toLowerCase()));
        // описание знака (строка разбора: «знак описание») — только в подсказке, в столбце — сам знак
        const desc = String(cells[1] || '').startsWith(letter) ? String(cells[1]).slice(letter.length).trim() : '';
        const letterTitle = (desc ? desc + ' · ' : '') + (likely && !likelyInList
            ? 'гипотезы смысла · подкрепления указывают на прежнюю гипотезу: ' + likely
            : 'гипотезы смысла');
        html += '<tr>';
        const aivKey = aiPrimKey(letter, card.topicType);
        const aivCls = aiVersionsOf(aivKey).length ? (' aiv-letter' + (aiIsFresh(aivKey) ? ' aiv-fresh' : '')) : '';
        html += '<td class="prim-letter' + aivCls + '" data-letter="' + escapeAttr(letter) +
            '" data-hyps="' + escapeAttr(cells[4] || mean) +
            '" title="' + escapeAttr(letterTitle) + '">' + escapeHtml(letter || cells[1] || '') + '</td>';
        html += '<td>' + escapeHtml(cells[2] || '') + '</td>';
        html += '<td class="prim-mean-cell">' +
            primChipsHtml(mean, pick, likelyInList ? likely : '') +
            '<input class="prim-mean" data-letter="' + escapeAttr(letter) + '" value="' +
            escapeAttr(mean) + '"></td>';
        html += '</tr>';
    }
    html += '</tbody></table>';
    // Результаты «Подкрепить» (primCombos) не выводятся: они только задают вероятную гипотезу
    return html;
}

// id — карточка имени: в пространстве без своего алфавита (Новый Завет) тему примитивов берёт программа из имени
function applyPrimMean(letter, mean, topicType, id) {
    if (graphReadOnly || infoShortcutOpen()) return;
    if (!letter) return;
    state.anchors.forEach(a => {
        if (!a.primRows) return;
        for (const row of a.primRows) {
            if (Array.isArray(row) && row[0] === letter) row[3] = mean;
        }
    });
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'editPrimMean',
        letter: letter,
        mean: mean,
        topicType: topicType || '',
        id: id || ''
    }));
}

window.applyPrimMeanByWord = function (word, mean) {
    if (!word) return;
    const w = String(word).toLowerCase();
    state.anchors.forEach(a => {
        if (!a.primRows) return;
        for (const row of a.primRows) {
            if (Array.isArray(row) && String(row[2] || '').toLowerCase() === w) row[3] = mean;
        }
    });
    if (infoOverlay && infoOverlay.style.display !== 'none' && infoOverlay._card) {
        refreshPrimTable(infoOverlay._card);
    }
    render();
};

// Буквы, выбранные на вкладке P (буква и связанные с ней общим словом; [] — нет):
// карточки имён хотя бы с одной из них обводятся красной рамкой.
// Живут вне state — переживают initGraph при каждом входе на граф.
var primHighlightLetters = [];

window.setPrimHighlight = function (letters) {
    primHighlightLetters = Array.isArray(letters) ? letters.map(String) : (letters ? [String(letters)] : []);
    render();
};

function cardHasPrimLetter(a) {
    if (!primHighlightLetters.length || !a || !Array.isArray(a.primRows)) return false;
    return a.primRows.some(r => Array.isArray(r) && primHighlightLetters.includes(r[0]));
}

function hidePrimHyps() {
    const ov = infoOverlay && infoOverlay.querySelector('[data-primhyps]');
    if (ov) {
        ov.classList.remove('on');
        ov.style.display = 'none';
    }
}

function showPrimHyps(card, letterEl) {
    const ov = infoOverlay && infoOverlay.querySelector('[data-primhyps]');
    if (!ov || !letterEl) return;
    const letter = letterEl.getAttribute('data-letter') || '';
    const inp = infoOverlay.querySelector(primLetterSel(letter));
    const mean = inp ? inp.value : '';
    const current = splitPrimHyps(mean);
    const inMean = {};
    current.forEach(h => { inMean[h.toLowerCase()] = h; });
    let hist = splitPrimHyps(letterEl.getAttribute('data-hyps') || '');
    current.forEach(h => {
        if (!hist.some(x => x.toLowerCase() === h.toLowerCase())) hist.push(h);
    });
    const pick = validPrimPick(mean, (card.primPick || {})[letter]);
    const likely = probablePrimHyp(letter, card);
    const title = ov.querySelector('[data-hyps-title]');
    const curEl = ov.querySelector('[data-hyps-cur]');
    const body = ov.querySelector('[data-hyps-body]');
    if (title) title.textContent = 'Гипотезы — ' + (letterEl.textContent || letter);
    if (curEl) curEl.textContent = mean ? ('В записи: ' + mean) : '';
    let html = '';
    if (!hist.length) html = '<tr><td colspan="2" style="color:#888">Нет сохранённых гипотез</td></tr>';
    else hist.forEach((h, i) => {
        const ok = !!inMean[h.toLowerCase()];
        const on = pick && h.toLowerCase() === pick.toLowerCase();
        const isLikely = likely && h.toLowerCase() === likely.toLowerCase();
        const cls = (ok ? 'ok' : 'muted') + (on ? ' on' : '') + (isLikely ? ' likely' : '');
        html += '<tr class="' + cls + '" data-hyp="' + escapeAttr(h) + '" data-ok="' + (ok ? '1' : '0') + '">' +
            '<td class="n">' + (i + 1) + '</td><td>' + escapeHtml(h) + '</td></tr>';
    });
    if (body) body.innerHTML = html;
    ov.classList.add('on');
    ov.style.display = 'flex';
    ov._letter = letter;
    ov._card = card;
}

function setNamePrimPick(card, letter, hyp) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card || !letter) return;
    const inp = infoOverlay && infoOverlay.querySelector(primLetterSel(letter));
    const mean = inp ? inp.value : '';
    const ok = validPrimPick(mean, hyp);
    if (!ok) return;
    if (!card.primPick) card.primPick = {};
    card.primPick[letter] = ok;
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'editPrimPick',
        id: card.sourceId,
        letter: letter,
        pick: ok
    }));
    syncNameSiblings(card);
    refreshPrimTable(card);
    if (card.showPrims) { calcHeight(card); render(); }   // выбранная гипотеза — в строке разбора истории
}

function reinforcePrimCombo(card) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card) return;
    const rows = card.primRows || [];
    const combo = {};
    let blocked = false;
    rows.forEach(row => {
        if (!Array.isArray(row)) return;
        const letter = row[0] || '';
        const inp = infoOverlay.querySelector(primLetterSel(letter));
        const mean = inp ? inp.value : (row[3] || '');
        const hyps = splitPrimHyps(mean);
        const pick = validPrimPick(mean, (card.primPick || {})[letter]);
        if (hyps.length > 1 && !pick) blocked = true;
        else if (pick) combo[letter] = pick;
        else if (hyps.length === 1) combo[letter] = hyps[0];
    });
    if (blocked) {
        if (infoOverlay) {
            (card.primRows || []).forEach(row => {
                if (!Array.isArray(row)) return;
                const letter = row[0] || '';
                const inp = infoOverlay.querySelector(primLetterSel(letter));
                const mean = inp ? inp.value : (row[3] || '');
                const hyps = splitPrimHyps(mean);
                const pick = validPrimPick(mean, (card.primPick || {})[letter]);
                if (hyps.length > 1 && !pick) {
                    const td = infoOverlay.querySelector('td.prim-letter[data-letter="' +
                        String(letter).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]');
                    const tr = td && td.closest('tr');
                    if (tr) tr.classList.add('prim-need');
                }
            });
        }
        return;
    }
    if (!Object.keys(combo).length) return;
    if (!Array.isArray(card.primCombos)) card.primCombos = [];
    const same = card.primCombos.some(old => {
        const a = Object.keys(old || {}), b = Object.keys(combo);
        if (a.length !== b.length) return false;
        return b.every(k => String(old[k] || '').toLowerCase() === String(combo[k] || '').toLowerCase());
    });
    if (!same) {
        card.primCombos.push(combo);
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'reinforcePrim',
            id: card.sourceId,
            combo: combo
        }));
        syncNameSiblings(card);
    }
    refreshPrimTable(card);
}

function refreshPrimTable(card) {
    if (!infoOverlay || !card) return;
    const prim = infoOverlay.querySelector('[data-prim]');
    if (!prim) return;
    prim.innerHTML = primTableHtml(card);
    bindPrimMeanEditors(card, prim);
}

function bindPrimMeanEditors(card, root) {
    if (!root) return;
    root.querySelectorAll('input.prim-mean').forEach(inp => {
        inp.addEventListener('focus', () => { inp._orig = inp.value; });
        inp.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                e.preventDefault();
                inp.blur();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelFieldEdit(inp);
                refreshPrimTable(card);
            }
        });
        inp.addEventListener('mousedown', (e) => e.stopPropagation());
        inp.addEventListener('click', (e) => e.stopPropagation());
        inp.addEventListener('dblclick', (e) => e.stopPropagation());
        inp.addEventListener('change', () => {
            const letter = inp.getAttribute('data-letter') || '';
            applyPrimMean(letter, inp.value, card.topicType, card.id);
            const row = card.primRows && card.primRows.find(r => Array.isArray(r) && r[0] === letter);
            if (row) row[3] = inp.value;
            refreshPrimTable(card);
        });
        inp.addEventListener('blur', () => {
            const td = inp.closest('.prim-mean-cell');
            if (td) td.classList.remove('editing');
        });
    });
    function primLetterOf(el) {
        const td = el && el.closest('tr') && el.closest('tr').querySelector('.prim-letter');
        return td ? td.getAttribute('data-letter') : '';
    }
    function pickHypEl(hypEl) {
        if (!card.isName) return;   // выбор гипотезы хранится у имени
        const letter = primLetterOf(hypEl);
        if (!letter) return;
        const text = (hypEl.textContent || '').trim();
        const cur = validPrimPick(
            (card.primRows && card.primRows.find(r => Array.isArray(r) && r[0] === letter) || [])[3],
            (card.primPick || {})[letter]
        );
        if (cur && text.toLowerCase() === cur.toLowerCase()) {
            if (!card.primPick) card.primPick = {};
            delete card.primPick[letter];
            window.chrome.webview.postMessage(JSON.stringify({
                type: 'editPrimPick',
                id: card.sourceId,
                letter: letter,
                pick: ''
            }));
            syncNameSiblings(card);
            refreshPrimTable(card);
            return;
        }
        setNamePrimPick(card, letter, text);
    }
    function startMeanEdit(td) {
        if (graphReadOnly || infoShortcutOpen()) return;
        if (!td || td.classList.contains('editing')) return;
        td.classList.add('editing');
        const inp = td.querySelector('input.prim-mean');
        if (inp) {
            inp._orig = inp.value;
            inp.focus();
        }
    }
    root.querySelectorAll('td.prim-mean-cell').forEach(td => {
        td.addEventListener('click', (e) => {
            if (e.detail > 1) return;
            if (td.classList.contains('editing')) return;
            const hyp = e.target.closest && e.target.closest('.prim-hyp');
            clearTimeout(td._editTimer);
            td._editTimer = setTimeout(() => startMeanEdit(td), hyp ? 280 : 0);
        });
        td.addEventListener('dblclick', (e) => {
            const hyp = e.target.closest && e.target.closest('.prim-hyp');
            if (!hyp) return;
            e.preventDefault();
            e.stopPropagation();
            clearTimeout(td._editTimer);
            pickHypEl(hyp);
        });
        td.addEventListener('contextmenu', (e) => {
            const hyp = e.target.closest && e.target.closest('.prim-hyp');
            if (!hyp) return;
            e.preventDefault();
            e.stopPropagation();
            clearTimeout(td._editTimer);
            pickHypEl(hyp);
        });
    });
    root.querySelectorAll('td.prim-letter').forEach(td => {
        td.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            showPrimHyps(card, td);
        });
    });
    const boost = root.querySelector('.prim-boost');
    if (boost) {
        boost.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            reinforcePrimCombo(card);
        });
    }
    const ov = infoOverlay && infoOverlay.querySelector('[data-primhyps]');
    if (ov && !ov._bound) {
        ov._bound = true;
        ov.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            if (e.target === ov) hidePrimHyps();
        });
        const xb = ov.querySelector('[data-hyps-x]');
        if (xb) xb.addEventListener('click', (e) => { e.preventDefault(); hidePrimHyps(); });
        ov.addEventListener('click', (e) => {
            const tr = e.target.closest && e.target.closest('tr[data-hyp]');
            if (!tr || tr.getAttribute('data-ok') !== '1') return;
            e.preventDefault();
            const letter = ov._letter;
            const hyp = tr.getAttribute('data-hyp') || '';
            hidePrimHyps();
            setNamePrimPick(ov._card || card, letter, hyp);
        });
    }
}

function nameCardNoteFromMd(src) {
    const f = findSoloHashLine(src);
    if (f.i < 0) return '';
    return f.s.slice(0, f.i).trim();
}

function mdApplyInline(html) {
    html = String(html || '');
    html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    html = html.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<i>$1</i>');
    return html;
}

function mdToEditHtml(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const html = [];
    for (let i = 0; i < lines.length; i++) {
        if (i) html.push('<br>');
        html.push(mdApplyInline(escapeHtml(lines[i])));
    }
    return html.join('');
}

function isMdBoldEl(n) {
    if (!n || n.nodeType !== 1) return false;
    const nm = n.nodeName;
    if (nm === 'DIV' || nm === 'P' || nm === 'SPAN' || nm === 'H1' || nm === 'H2' ||
        nm === 'H3' || nm === 'H4' || nm === 'H5' || nm === 'H6') return false;
    const w = (n.style && n.style.fontWeight) || '';
    // Google Docs оборачивает весь фрагмент в <b style="font-weight:normal"> — это не жирный
    if (nm === 'B' || nm === 'STRONG') return !(w === 'normal' || w === '400' || (parseInt(w, 10) > 0 && parseInt(w, 10) < 600));
    if (!w) return false;
    if (w === 'bold' || w === 'bolder') return true;
    const p = parseInt(w, 10);
    return !isNaN(p) && p >= 600;
}

function isMdItalicEl(n) {
    if (!n || n.nodeType !== 1) return false;
    const nm = n.nodeName;
    if (nm === 'DIV' || nm === 'P' || nm === 'SPAN') return false;
    if (nm === 'I' || nm === 'EM') return true;
    return (n.style && n.style.fontStyle) === 'italic';
}

function wrapMdInline(s, b, i) {
    if (s == null || s === '') return '';
    if (b && i) return '***' + s + '***';
    if (b) return '**' + s + '**';
    if (i) return '*' + s + '*';
    return s;
}

function mdCleanText(el) {
    const clone = el.cloneNode(true);
    function collect(node, bold, italic) {
        if (!node) return '';
        if (node.nodeType === 3) return node.nodeValue || '';
        const nm = String(node.nodeName || '').toUpperCase();
        if (nm === 'BR') return '\n';
        if (/^H[1-6]$/.test(nm)) {
            let inner = '';
            for (let i = 0; i < node.childNodes.length; i++) inner += collect(node.childNodes[i], bold, italic);
            return '#'.repeat(+nm[1]) + ' ' + inner.replace(/\n/g, ' ').trim() + '\n';
        }
        // Пункт списка: вложенный список — с новой строки, а не в хвосте текста пункта
        const liText = (li) => {
            let inner = '';
            for (let j = 0; j < li.childNodes.length; j++) {
                const c = li.childNodes[j];
                if (/^(UL|OL)$/i.test(c.nodeName || '') && inner && inner.slice(-1) !== '\n') inner += '\n';
                inner += collect(c, bold, italic);
            }
            return inner;
        };
        if (nm === 'UL' || nm === 'OL') {
            // Вставка из браузера кладёт пункты в обёртки (<ul><div><li>…) или вовсе без <li>:
            // пункты ищутся и внутри обёрток, текст без <li> — тоже пункт, иначе он пропадал целиком
            const ordered = nm === 'OL';
            let idx = 1, out = '';
            const item = (inner) => {
                const lines = String(inner || '').replace(/^\n+/, '').replace(/\n+$/, '').split('\n');
                if (!lines[0].trim()) return;
                out += (ordered ? (idx++ + '. ') : '- ') + lines[0] + '\n';
                for (let k = 1; k < lines.length; k++) if (lines[k].trim()) out += lines[k] + '\n';
            };
            const walk = (n) => {
                for (let i = 0; i < n.childNodes.length; i++) {
                    const c = n.childNodes[i];
                    const cn = String(c.nodeName || '').toUpperCase();
                    if (cn === 'LI') item(liText(c));
                    else if (cn === 'UL' || cn === 'OL') out += collect(c, bold, italic);
                    else if (c.nodeType === 1 && c.querySelector && c.querySelector('li')) walk(c);
                    else item(collect(c, bold, italic));
                }
            };
            walk(node);
            return out;
        }
        if (nm === 'LI') {
            return '- ' + liText(node).replace(/^\n+/, '').replace(/\n+$/, '') + '\n';
        }
        if (nm === 'BLOCKQUOTE') {
            let inner = '';
            for (let i = 0; i < node.childNodes.length; i++) inner += collect(node.childNodes[i], bold, italic);
            return inner.replace(/\s+$/, '').split('\n').map(p => '> ' + p).join('\n') + '\n';
        }
        let inner = '';
        const kids = node.childNodes;
        for (let i = 0; i < kids.length; i++) {
            inner += collect(kids[i], bold || isMdBoldEl(node), italic || isMdItalicEl(node));
            if (i < kids.length - 1) {
                const a = kids[i], c = kids[i + 1];
                if (/^(DIV|P)$/i.test(a.nodeName || '') || /^(DIV|P)$/i.test(c.nodeName || '')) {
                    if (inner.slice(-1) !== '\n') inner += '\n';
                }
            }
        }
        if (node === clone) return inner;
        return wrapMdInline(inner, !bold && isMdBoldEl(node), !italic && isMdItalicEl(node));
    }
    let raw = collect(clone, false, false).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    raw = raw.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n');
    raw = raw.replace(/^[ \t]+/, '').replace(/[ \t]+$/, '');
    if (/^\*\*[\s\S]*\*\*$/.test(raw) && (raw.match(/\*\*/g) || []).length === 2) {
        raw = raw.slice(2, -2);
    }
    return raw;
}

function ensureSoloHashLine(md) {
    const f = findSoloHashLine(md);
    if (f.i >= 0) return String(md || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const s = String(md || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^\n+/, '');
    return '#\n' + s;
}

function mdWithoutKinship(md) {
    const text = String(md || '').replace(/\r\n/g, '\n');
    const idx = text.toLowerCase().search(/система\s+родства/);
    if (idx < 0) return text;
    let start = text.lastIndexOf('\n', idx);
    start = start < 0 ? 0 : start + 1;
    const rest = text.slice(start);
    const cutHeading = rest.search(/\n#{1,3}\s+(?!.*родства)/i);
    const cutNotes = rest.search(/\n[ \t]*(?:#{1,6}[ \t]*)?(?:\*{1,2}\s*)?примечани[ея]\b/i);
    const cutRefs = rest.search(/\n[ \t]*\[[^\]]+\]:\s+\S+/);
    let cut = -1;
    if (cutHeading > 0) cut = cutHeading;
    if (cutNotes > 0 && (cut < 0 || cutNotes < cut)) cut = cutNotes;
    if (cutRefs > 0 && (cut < 0 || cutRefs < cut)) cut = cutRefs;
    const after = cut > 0 ? rest.slice(cut).replace(/^\n+/, '') : '';
    return (text.slice(0, start) + after).replace(/\n{3,}/g, '\n\n').trim();
}

function renderInfoMd(el, text) {
    text = String(text || '');
    el.setAttribute('data-plain', text);
    const display = mdWithoutKinship(text);
    el.innerHTML = display.trim() ? mdToHtml(display) : '<p style="color:#888">Нет описания — нажмите, чтобы добавить</p>';
}

function requestGraphKinship(card) {
    if (graphReadOnly) return;
    if (!card || !window.chrome || !window.chrome.webview) return;
    const mdEl = infoOverlay && infoOverlay.querySelector('[data-md]');
    if (mdEl && mdEl.dataset.editing) return;
    const kin = infoOverlay && infoOverlay.querySelector('[data-kinship]');
    if (kin) {
        kin.innerHTML = '';
        kin.style.display = 'none';
    }
    const src = infoSourceMd(card);
    const descMd = isStoryCard(card) ? src : mdWithoutKinship(src);
    const descHtml = descMd.trim() ? mdToHtml(descMd) : '';
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'graphKinship',
        id: card.sourceId,
        md: src,
        descHtml: descHtml,
        topicType: card.topicType || ''
    }));
}

function saveInfoMd(card, md) {
    card = editTarget(card);
    if (graphReadOnly || !card) return;
    if (!card || isBrainSourceCard(card)) return;
    if (isStoryCard(card)) {
        applyNote(card, md);
        requestGraphKinship(card);
        return;
    }
    md = ensureSoloHashLine(md);
    card.infoMd = md;
    card.note = nameCardNoteFromMd(md);
    calcHeight(card);
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'editNameVariants',
        id: card.sourceId,
        md: md
    }));
    syncNameSiblings(card);
    requestGraphKinship(card);
    render();
}

function infoHasTextSelection() {
    const sel = window.getSelection && window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    return String(sel.toString()).replace(/\s+/g, ' ').trim().length > 0;
}

function bindInfoMdEditor(wrap) {
    const md = wrap.querySelector('[data-md]');
    const bar = wrap.querySelector('[data-fmtbar]');
    if (!md) return;
    let editTimer = null;
    let downPt = null;

    function cancelEditTimer() {
        if (editTimer) {
            clearTimeout(editTimer);
            editTimer = null;
        }
    }
    wrap._cancelInfoMdEditTimer = cancelEditTimer;

    function commit() {
        if (!md.dataset.editing) return;
        let v = mdCleanText(md);
        // Незнакомая разметка вставки не должна стирать текст: видимый текст — как есть
        if (!v.trim()) v = String(md.innerText || '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        delete md.dataset.editing;
        md.contentEditable = 'false';
        md.classList.remove('editing');
        if (bar) bar.classList.remove('on');
        renderInfoMd(md, v);
        if (v === (md.dataset.orig || '')) {
            requestGraphKinship(wrap._card);
            return;
        }
        md.dataset.orig = v;
        saveInfoMd(wrap._card, v);
    }

    function cancel() {
        if (!md.dataset.editing) return;
        delete md.dataset.editing;
        md.contentEditable = 'false';
        md.classList.remove('editing');
        if (bar) bar.classList.remove('on');
        renderInfoMd(md, md.dataset.orig || '');
        requestGraphKinship(wrap._card);
    }

    function openEdit() {
        if (md.dataset.editing) return;
        if (graphReadOnly || infoShortcutOpen()) return;   // граф ИИ и ярлык — только просмотр
        if (isBrainSourceCard(wrap._card)) return;   // текст Мозга правится в своей вкладке
        if (infoHasTextSelection()) return;
        cancelEditTimer();
        hideCreateNameBtn();
        const card = wrap._card;
        insertSoloHashIfNeeded(card);
        const plain = card
            ? infoSourceMd(card)
            : (md.getAttribute('data-plain') || '');
        md.setAttribute('data-plain', plain);
        md.dataset.orig = plain;
        md.innerHTML = mdToEditHtml(plain) || '<br>';
        md.dataset.editing = '1';
        md.contentEditable = 'true';
        md.classList.add('editing');
        if (bar) bar.classList.add('on');
        md.focus();
    }

    md.addEventListener('mousedown', (e) => {
        if (md.dataset.editing) return;
        downPt = { x: e.clientX, y: e.clientY };
        cancelEditTimer();
    });

    md.addEventListener('dblclick', () => {
        cancelEditTimer();
    });

    md.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('input,button,a,.bname,.add-anchor,[data-create-name],[data-create-story]')) return;
        if (md.dataset.editing) return;
        if (infoHasTextSelection()) {
            cancelEditTimer();
            return;
        }
        if (downPt && Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) > 5) {
            cancelEditTimer();
            return;
        }
        cancelEditTimer();
        editTimer = setTimeout(() => {
            editTimer = null;
            if (infoHasTextSelection()) return;
            if (!md.dataset.editing) openEdit();
        }, 280);
    });

    if (bar) {
        bar.addEventListener('mousedown', (e) => e.preventDefault());
        bar.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-mdfmt]');
            if (!btn || !md.dataset.editing) return;
            md.focus();
            document.execCommand(btn.getAttribute('data-mdfmt'), false, null);
        });
    }

    // Вставка — Markdown, как хранится описание: HTML буфера (страница, Word, чат) разбирается в отдельном документе,
    // где стили и картинки не грузятся (прямая вставка разметки шла несколько секунд), и переводится в Markdown тем же
    // mdCleanText — списки и жирный остаются; без HTML — текст, у которого сняты экраны Markdown в начале строк («\- »)
    md.addEventListener('paste', (e) => {
        if (!md.dataset.editing) return;
        const cd = e.clipboardData;
        if (!cd) return;
        e.preventDefault();
        const htmlSrc = cd.getData('text/html');
        let text = '';
        if (htmlSrc) {
            const doc = new DOMParser().parseFromString(htmlSrc, 'text/html');
            doc.querySelectorAll('script, style, img, svg, video, audio, iframe, object').forEach(n => n.remove());
            text = mdCleanText(doc.body).replace(/\n{3,}/g, '\n\n').trim();
        }
        if (!text) text = (cd.getData('text/plain') || '').replace(/\r\n?/g, '\n').replace(/^(\s*)\\([-*+#>])/gm, '$1$2');
        if (!text) return;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const tpl = document.createElement('template');
        tpl.innerHTML = mdToEditHtml(text);
        const frag = tpl.content;
        const last = frag.lastChild;
        range.insertNode(frag);
        if (last) {
            range.setStartAfter(last);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
        }
    });

    md.addEventListener('keydown', (e) => {
        if (!md.dataset.editing) return;
        e.stopPropagation();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'b' || e.key === 'B') && !e.shiftKey) {
            e.preventDefault();
            document.execCommand('bold', false, null);
            return;
        }
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'i' || e.key === 'I') && !e.shiftKey) {
            e.preventDefault();
            document.execCommand('italic', false, null);
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'l' || e.key === 'L')) {
            e.preventDefault();
            document.execCommand('insertUnorderedList', false, null);
            return;
        }
        if (e.key === 'Enter' && e.shiftKey) {
            e.preventDefault();
            document.execCommand('insertLineBreak');
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            commit();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
        }
    });

    wrap._commitInfoMd = commit;
    wrap._cancelInfoMd = cancel;
}

function cancelFieldEdit(el) {
    if (!el) return;
    if (el._orig != null) el.value = el._orig;
    const wrap = infoOverlay;
    const card = wrap && wrap._card;
    if (card && el.hasAttribute && (el.hasAttribute('data-fmean') || el.hasAttribute('data-smean'))) {
        card.meaning = el._orig || '';
        calcHeight(card);
        render();
    }
    if (wrap && wrap._cancelMeanTimer) wrap._cancelMeanTimer();
    el.blur();
}

// Ключ отправленных значений полей. Правка считается по нему, а не по card.*:
// живое превью пишет вводимый текст в card.meaning на каждом символе, и сравнение
// с card.* всегда давало «ничего не изменилось» — последнее слово не сохранялось.
function fieldsKey() {
    return Array.prototype.slice.call(arguments)
        .map(v => String(v == null ? '' : v).trim())
        .join('\u001f');
}

function fillNameFieldInputs(wrap, card) {
    if (!wrap || !card) return;
    const set = (sel, v) => {
        const el = wrap.querySelector(sel);
        if (el) el.value = v || '';
    };
    set('[data-fname]', card.topic);
    set('[data-forig]', card.origName);
    set('[data-ftr]', card.translate);
    set('[data-fmean]', card.meaning);
    // шумерское имя: перевод собирается из знаков (своего перевода нет) — поле только для чтения
    const trEl = wrap.querySelector('[data-ftr]');
    if (trEl) {
        const sum = card.topicType === 'SUM';
        trEl.readOnly = sum || graphReadOnly;
        trEl.title = sum ? uiT('Перевод шумерского имени собирается из знаков') : '';
        trEl.style.opacity = sum ? '0.75' : '';
    }
    wrap._sentFields = fieldsKey(card.topic, card.origName, card.translate, card.meaning);
}

function saveStoryTitle(wrap) {
    if (graphReadOnly) return;
    const card = editTarget(wrap && wrap._card);
    if (!card || !isStoryCard(card) || isBrainSourceCard(card)) return;
    const el = wrap.querySelector('[data-stitle]');
    const em = wrap.querySelector('[data-smean]');
    const eo = wrap.querySelector('[data-sorig]');
    const es = wrap.querySelector('[data-sstep]');
    const t = el ? String(el.value || '').trim() : '';
    const m = em ? String(em.value || '').trim() : '';
    const o = eo ? String(eo.value || '').trim() : '';
    const st = (es && isPrimLetterCard(card)) ? String(es.value || '').trim() : (card.primStep || '');
    const key = fieldsKey(t, m, o, st);
    if (key === wrap._sentStory) return;
    wrap._sentStory = key;
    card.topic = t;
    card.meaning = m;
    if (isPrimLetterCard(card)) card.primStep = st;     // этап — в примитив (программа, по экспорту графа)
    if (o !== (card.origText || '')) {
        // оригинальный текст: разбор по примитивам считает программа (общая библиотека) и возвращает в окно
        card.origText = o;
        if (!o) {
            card.primRows = [];
            refreshPrimTable(card);
        }
        window.chrome.webview.postMessage(JSON.stringify({ type: 'storyOrigText', id: card.sourceId, text: o }));
    }
    const head = wrap.querySelector('[data-head]');
    if (head) head.textContent = (t || m || 'История') + (isPrimLetterCard(card) ? ' — примечание' : ' — описание');
    calcHeight(card);
    state.isDirty = true;
    exportState();
    render();
}

function bindNameFields(wrap) {
    const els = wrap.querySelectorAll('[data-fname],[data-forig],[data-ftr],[data-fmean],[data-stitle],[data-smean],[data-sorig],[data-sstep]');
    els.forEach(el => {
        el.addEventListener('focus', () => { el._orig = el.value; });
        el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                el.blur();
                if (el.hasAttribute('data-stitle') || el.hasAttribute('data-smean') || el.hasAttribute('data-sstep')) saveStoryTitle(wrap);
                else saveNameFields(wrap);
                return;
            }
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            cancelFieldEdit(el);
        });
        el.addEventListener('mousedown', (e) => e.stopPropagation());
        el.addEventListener('change', () => {
            if (el.hasAttribute('data-stitle') || el.hasAttribute('data-smean') || el.hasAttribute('data-sstep')) saveStoryTitle(wrap);
            else saveNameFields(wrap);
        });
    });
    const mean = wrap.querySelector('[data-fmean]');
    const smean = wrap.querySelector('[data-smean]');
    let meanTimer = null;
    function flushNameFields() {
        if (meanTimer) {
            clearTimeout(meanTimer);
            meanTimer = null;
        }
        saveNameFields(wrap);
        saveStoryTitle(wrap);
    }
    wrap._cancelMeanTimer = () => {
        if (meanTimer) {
            clearTimeout(meanTimer);
            meanTimer = null;
        }
    };
    function liveMeaning(el, save) {
        if (!el) return;
        el.addEventListener('input', () => {
            const card = wrap._card;
            if (card && (card.isName || isStoryCard(card))) {
                card.meaning = String(el.value || '');
                calcHeight(card);
                render();
            }
            if (meanTimer) clearTimeout(meanTimer);
            meanTimer = setTimeout(() => {
                meanTimer = null;
                save();
            }, 350);
        });
    }
    liveMeaning(mean, () => saveNameFields(wrap));
    liveMeaning(smean, () => saveStoryTitle(wrap));
    wrap._saveNameFields = flushNameFields;
}

function saveNameFields(wrap) {
    if (graphReadOnly) return;
    const card = editTarget(wrap && wrap._card);
    if (!card || !card.isName) return;
    const val = (sel) => {
        const el = wrap.querySelector(sel);
        return el ? String(el.value || '').trim() : '';
    };
    const name = val('[data-fname]');
    const orig = val('[data-forig]');
    const tr = val('[data-ftr]');
    const mean = val('[data-fmean]');
    const key = fieldsKey(name, orig, tr, mean);
    if (key === wrap._sentFields) return;
    wrap._sentFields = key;
    if (name) {
        card.topic = name;
        const head = wrap.querySelector('[data-head]');
        if (head) head.textContent = name + ' — описание';
    }
    card.origName = orig;
    card.translate = tr;
    card.meaning = mean;
    calcHeight(card);
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'editNameFields',
        id: card.sourceId,
        name: name,
        orig: orig,
        translate: tr,
        meaning: mean
    }));
    syncNameSiblings(card);
    render();
}

function infoSourceMd(card) {
    if (!card) return '';
    if (isStoryCard(card)) return card.note || '';
    return card.infoMd || '';
}

function setInfoNameUiVisible(overlay, on) {
    if (!overlay) return;
    const vis = on ? '' : 'none';
    const fields = overlay.querySelector('[data-fields]');
    const storyFields = overlay.querySelector('[data-story-fields]');
    const prim = overlay.querySelector('[data-prim]');
    const fill = overlay.querySelector('[data-act="fill"]');
    const ask = overlay.querySelector('[data-act="ask"]');
    const connect = overlay.querySelector('[data-act="connect"]');
    if (fields) fields.style.display = vis;
    if (storyFields) storyFields.style.display = on ? 'none' : '';
    if (prim) prim.style.display = vis;
    if (fill) fill.style.display = vis;
    if (ask) ask.style.display = vis;
    if (connect) connect.style.display = vis;
}

function showInfoDialog(card) {
    if (!card) return;
    if (isThemeCard(card)) {
        showThemeDialog(card);
        return;
    }
    // ярлык: сведения оригинала — текст правится в нём; картинки — только в самом оригинале
    const viaShortcut = isShortcut(card) && !!shortcutOriginal(card);
    if (viaShortcut) card = shortcutOriginal(card);
    if (!(card.isName || isStoryCard(card) || card.topicType === 'BRAIN')) return;
    hideMeaningDialog();
    hideGroupNameDialog();
    hideMenu();
    const overlay = ensureInfoOverlay();
    resetInfoReadOnly(overlay);
    overlay._card = card;
    const story = isStoryCard(card) || (!card.isName && card.topicType === 'BRAIN');
    const locked = isBrainSourceCard(card);
    const head = overlay.querySelector('[data-head]');
    if (head) {
        head.textContent = story
            ? ((card.topic || 'История') + ' — описание')
            : ((card.topic || 'Имя') + ' — описание');
        if (locked) head.textContent += ' · правится во вкладке Мозг';
    }
    overlay.querySelector('[data-connect-msg]').textContent = '';
    setInfoNameUiVisible(overlay, !story);
    const body = overlay.querySelector('[data-body]');
    const prim = overlay.querySelector('[data-prim]');
    const md = overlay.querySelector('[data-md]');
    if (!story) {
        fillNameFieldInputs(overlay, card);
        refreshPrimTable(card);
    } else {
        const st = overlay.querySelector('[data-stitle]');
        const sm = overlay.querySelector('[data-smean]');
        const so = overlay.querySelector('[data-sorig]');
        const ss = overlay.querySelector('[data-sstep]');
        const ssl = overlay.querySelector('[data-sstep-l]');
        if (st) st.value = card.topic || '';
        if (sm) sm.value = card.meaning || '';
        if (so) so.value = card.origText || '';
        // этап — только у истории буквы (примитива); описание — её примечание
        const letter = isPrimLetterCard(card);
        if (ss) { ss.value = letter ? (card.primStep || '') : ''; ss.style.display = letter ? '' : 'none'; }
        if (ssl) ssl.style.display = letter ? '' : 'none';
        if (letter && head) head.textContent = (card.topic || 'Буква') + ' — примечание';
        overlay._sentStory = fieldsKey(card.topic, card.meaning, card.origText || '', letter ? (card.primStep || '') : (card.primStep || ''));
        // Карточка Мозга: поля только на чтение, картинка — тоже из текста вкладки
        if (st) st.readOnly = locked;
        if (sm) sm.readOnly = locked;
        if (so) so.readOnly = locked;
        if (ss) ss.readOnly = locked;
        // оригинальный текст задан — его разбор по примитивам
        if (prim) {
            prim.style.display = '';
            refreshPrimTable(card);
        }
    }
    // Карточка Мозга: картинка — из текста вкладки; граф ИИ и ярлык — без правки
    const imgRow = overlay.querySelector('[data-imgrow]');
    if (imgRow) imgRow.style.display = (locked || graphReadOnly || viaShortcut) ? 'none' : '';
    if (md) {
        renderInfoMd(md, infoSourceMd(card));
        md.title = locked ? 'текст правится во вкладке Мозг' : 'нажмите, чтобы править';
    }
    fillBrainImgRow(overlay, card);
    setInfoReadOnly(overlay, graphReadOnly);
    if (viaShortcut && head) head.textContent += ' · через ярлык';
    // версии ИИ имени (истории) и его букв; открыть — значит просмотреть
    refreshAiVersionsSection(card, true);
    overlay.style.display = 'block';
    body.scrollTop = 0;
    overlay.focus();
    requestGraphKinship(card);
}

// ---------------------------------------------------------------- «картинка мозг»
const BRAIN_IMG_POS = [['', 'x', 'не показывать'], ['below', 'под', 'под основной картинкой'], ['right', 'справа', 'справа от основной картинки']];

function setCardBrainImg(card, glyphId, pos) {
    if (!card || graphReadOnly || isShortcut(card)) return;
    card.brainImg = glyphId || '';
    card.brainImgPos = glyphId ? (pos || '') : '';
    calcHeight(card);
    state.isDirty = true;
    exportState();
    render();
}

function brainImgPosButtons(card, host, onChange) {
    host.innerHTML = '';
    BRAIN_IMG_POS.forEach(([v, lab, tip]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = lab;
        b.title = tip;
        const on = (card.brainImgPos || '') === v;
        b.style.cssText = 'border:1px solid ' + (on ? '#9ad' : '#555') + ';background:' + (on ? '#2f4250' : '#3a3a3a') +
            ';color:#eee;border-radius:4px;padding:3px 9px;cursor:pointer;font-size:12px';
        b.disabled = !card.brainImg && v !== '';
        if (b.disabled) b.style.opacity = '0.45';
        b.addEventListener('click', (e) => { e.preventDefault(); setCardBrainImg(card, card.brainImg, v); onChange(); });
        host.appendChild(b);
    });
}

// строка окна сведений: выбор иллюстрации стадии и вида
function fillBrainImgRow(overlay, card) {
    const row = overlay.querySelector('[data-brainimg]');
    if (!row) return;
    const gl = brainGlyphs();
    const can = card && card.topicType !== 'BRAIN' && (card.isName || isStoryCard(card)) && gl.length > 0;
    row.style.display = can ? '' : 'none';
    if (!can) return;
    const sel = row.querySelector('[data-brainimg-sel]');
    sel.innerHTML = '<option value="">—</option>' + gl.map(g =>
        '<option value="' + escapeAttr(g.sourceId) + '">' + escapeHtml(cardTitleText(g) || g.topic || g.sourceId) + '</option>').join('');
    sel.value = card.brainImg || '';
    sel.disabled = graphReadOnly || isShortcut(card);
    brainImgPosButtons(card, row.querySelector('[data-brainimg-pos]'), () => fillBrainImgRow(overlay, card));
}

// меню карточки → «Картинка мозг…»: иллюстрации стадий миниатюрами и вид
let brainImgPicker = null;
function showBrainImgPicker(card, x, y) {
    if (!brainImgPicker) {
        brainImgPicker = document.createElement('div');
        brainImgPicker.style.cssText = 'position:fixed;z-index:1200;background:#252526;border:1px solid #555;border-radius:6px;' +
            'padding:8px;box-shadow:0 6px 24px rgba(0,0,0,.5);font:12px Segoe UI,sans-serif;color:#ddd;max-width:560px';
        document.body.appendChild(brainImgPicker);
        document.addEventListener('mousedown', (e) => {
            if (brainImgPicker.style.display !== 'none' && !brainImgPicker.contains(e.target)) brainImgPicker.style.display = 'none';
        }, true);
    }
    const box = brainImgPicker;
    const draw = () => {
        const gl = brainGlyphs();
        box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
            '<b style="font-weight:600">Картинка мозг</b><span data-pos="1" style="display:inline-flex;gap:2px"></span></div>' +
            '<div data-grid="1" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px"></div>';
        brainImgPosButtons(card, box.querySelector('[data-pos]'), draw);
        const grid = box.querySelector('[data-grid]');
        gl.forEach(g => {
            const cell = document.createElement('div');
            const on = card.brainImg === g.sourceId;
            cell.title = cardTitleText(g) || g.topic || '';
            cell.style.cssText = 'cursor:pointer;border:2px solid ' + (on ? '#9ad' : 'transparent') + ';border-radius:4px;padding:2px;text-align:center';
            const im = document.createElement('img');
            im.src = graphImageSrc(cardImages(g)[0]);
            im.style.cssText = 'width:120px;height:92px;object-fit:contain;background:#c4c0b4;border-radius:3px;display:block';
            const cap = document.createElement('div');
            cap.textContent = cardTitleText(g) || g.topic || '';
            cap.style.cssText = 'font-size:11px;color:#bbb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:124px';
            cell.appendChild(im); cell.appendChild(cap);
            cell.addEventListener('click', () => {
                if (on) setCardBrainImg(card, '', '');
                else setCardBrainImg(card, g.sourceId, card.brainImgPos || 'below');
                draw();
            });
            grid.appendChild(cell);
        });
    };
    draw();
    box.style.display = 'block';
    box.style.left = Math.max(8, Math.min(x, window.innerWidth - box.offsetWidth - 8)) + 'px';
    box.style.top = Math.max(8, Math.min(y, window.innerHeight - box.offsetHeight - 8)) + 'px';
}

// Окно сведений открыто для ярлыка (только просмотр)
function infoShortcutOpen() {
    return !!(infoOverlay && infoOverlay.style.display !== 'none' && isShortcut(infoOverlay._card));
}

// Снять «только просмотр», оставшийся от ярлыка (у графа ИИ он постоянный)
function resetInfoReadOnly(overlay) {
    if (!overlay._ro || graphReadOnly) return;
    overlay._ro = false;
    overlay.querySelectorAll('input, textarea').forEach(el => { el.readOnly = false; });
    // перевод шумерского имени — из знаков: поле остаётся только для чтения
    const trEl = overlay.querySelector('[data-ftr]');
    if (trEl && overlay._card && overlay._card.topicType === 'SUM') trEl.readOnly = true;
    ['fill', 'connect', 'story-image', 'story-delimage'].forEach(act => {
        const b = overlay.querySelector('[data-act="' + act + '"]');
        if (b) b.style.display = '';
    });
    overlay.querySelectorAll('[data-mdfmt], .prim-boost').forEach(b => { b.style.display = ''; });
}

// Граф ИИ и ярлык: поля окна только для чтения, кнопки правки и запросов к хосту скрыты
function setInfoReadOnly(overlay, on) {
    if (!on) return;
    overlay._ro = true;
    overlay.querySelectorAll('input, textarea').forEach(el => { el.readOnly = true; });
    ['fill', 'connect', 'story-image', 'story-delimage'].forEach(act => {
        const b = overlay.querySelector('[data-act="' + act + '"]');
        if (b && on) b.style.display = 'none';
    });
    overlay.querySelectorAll('[data-mdfmt], .prim-boost').forEach(b => { if (on) b.style.display = 'none'; });
    const md = overlay.querySelector('[data-md]');
    if (md && on) md.title = 'граф ИИ — только просмотр';
}

let brainPrevOverlay = null;

function ensureBrainPrevOverlay() {
    if (brainPrevOverlay) return brainPrevOverlay;
    const wrap = document.createElement('div');
    wrap.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'z-index:1000',
        'background:rgba(0,0,0,0.45)',
        'font-family:Segoe UI,sans-serif'
    ].join(';');
    wrap.innerHTML =
        '<div data-box="1" style="' +
            'position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);' +
            'background:#252526;border:1px solid #555;border-radius:8px;' +
            'width:min(520px,88%);max-height:78%;' +
            'display:flex;flex-direction:column;' +
            'box-shadow:0 8px 24px rgba(0,0,0,0.5);color:#ddd;font-size:14px;line-height:1.45">' +
            '<button type="button" data-close="1" title="Закрыть" style="' +
                'position:absolute;top:6px;right:8px;width:28px;height:28px;padding:0;z-index:2;' +
                'background:transparent;border:0;color:#bbb;font:22px/28px Segoe UI,sans-serif;' +
                'cursor:pointer;border-radius:4px">×</button>' +
            '<div data-body="1" style="padding:36px 16px 16px;overflow:auto;flex:1;min-height:0"></div>' +
        '</div>';
    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) hideBrainPreviewDialog();
    });
    const closeBtn = wrap.querySelector('[data-close]');
    if (closeBtn) {
        closeBtn.addEventListener('mouseenter', () => { closeBtn.style.color = '#fff'; closeBtn.style.background = '#3a3a3a'; });
        closeBtn.addEventListener('mouseleave', () => { closeBtn.style.color = '#bbb'; closeBtn.style.background = 'transparent'; });
        closeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            hideBrainPreviewDialog();
        });
    }
    wrap.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            hideBrainPreviewDialog();
        }
    });
    const style = document.createElement('style');
    style.textContent =
        '[data-brainprev] h1,[data-brainprev] h2,[data-brainprev] h3{color:#eee;margin:0.55em 0 0.3em;font-weight:600}' +
        '[data-brainprev] h1{font-size:18px}[data-brainprev] h2{font-size:16px}[data-brainprev] h3{font-size:15px}' +
        '[data-brainprev] p{margin:0 0 0.7em}[data-brainprev] ul{margin:0 0 0.7em;padding-left:1.3em}' +
        '[data-brainprev] a{color:#9cdcfe}';
    wrap.setAttribute('data-brainprev', '1');
    wrap.appendChild(style);
    document.body.appendChild(wrap);
    brainPrevOverlay = wrap;
    return wrap;
}

function hideBrainPreviewDialog() {
    if (!brainPrevOverlay) return;
    brainPrevOverlay.style.display = 'none';
}

function brainPreviewHtml(card) {
    let html = '';
    const title = String(card.topic || '').trim();
    const mean = String(card.meaning || '').trim();
    if (title) {
        html += '<div style="color:#eee;font-size:18px;font-weight:600;margin:0 0 6px;line-height:1.3">' +
            escapeHtml(title) + '</div>';
    }
    if (mean) {
        html += '<div style="color:#ddd;font-size:15px;margin:0 0 12px;line-height:1.35">' +
            escapeHtml(mean) + '</div>';
    }
    const urls = cardImages(card);
    for (const url of urls) {
        const src = String(url || '').replace(/"/g, '');
        if (!src) continue;
        html += '<img src="' + src + '" alt="" style="max-width:100%;height:auto;display:block;margin:0 0 12px;border-radius:8px;background:#111">';
    }
    const md = String(infoSourceMd(card) || card.note || '').trim();
    const display = mdWithoutKinship(md);
    if (display) html += '<div>' + mdToHtml(display) + '</div>';
    if (!html) html = '<div style="color:#888">Нет описания</div>';
    return html;
}

function showBrainPreviewDialog(card) {
    if (!card) return;
    hideMenu();
    hideInfoDialog();
    hideMeaningDialog();
    hideGroupNameDialog();
    hideSearchDialog();
    hideBrainPickDialog();
    const wrap = ensureBrainPrevOverlay();
    const body = wrap.querySelector('[data-body]');
    if (body) body.innerHTML = brainPreviewHtml(card);
    wrap.style.display = 'block';
}

function normalizePersonName(s) {
    return String(s || '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[*_#]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function cleanPersonName(s) {
    s = String(s || '');
    s = s.replace(/\([^)]*\)/g, '');
    s = s.replace(/\[[^\]]*\]/g, '');
    s = s.replace(/<[^>]+>/g, '');
    s = s.replace(/[*_]/g, '');
    s = s.split(/[—–]/)[0];
    s = s.replace(/[.:;]+$/g, '').trim();
    if (s.length < 2) return '';
    if (/^(отец|мать|брат|сестра|сын|дочь|и|др|другие|иногда|муж|жена)$/i.test(s)) return '';
    if (/иногда|други|локальн|т\.?\s*д|etc|см\.|неизв/i.test(s)) return '';
    return s;
}

function extractPersonNames(line) {
    const bold = [];
    String(line || '').replace(/\*\*([^*]+)\*\*/g, (_, n) => { bold.push(n); return _; });
    let parts;
    if (bold.length) {
        parts = bold;
    } else {
        let s = String(line || '').replace(/^[-*•]\s*/, '');
        s = s.replace(/^.{0,48}:\s*/, '');
        if (s.replace(/\s/g, '').length > 140 && !/^[-*]/.test(line)) return [];
        parts = s.split(/[,;]|\s+и\s+/);
    }
    const names = [];
    for (const p of parts) {
        const n = cleanPersonName(p);
        if (n) names.push(n);
    }
    return names;
}

function classifyKinshipHeader(line) {
    const t = line.replace(/[#*_]/g, '').trim().toLowerCase();
    if (!t) return null;
    if (/внук|брат|сестр|возлюблен|любовн|связ(?!.*родств)|титан|известн(?!.*потом)/.test(t) &&
        !/супруг|родител|потомк|^дети/.test(t)) return 'skip';
    if (/родител|отец|мать|\bparents?\b/.test(t)) return 'parents';
    if (/супруг|партн[её]р|жена|муж|\bspouses?\b/.test(t)) return 'spouse';
    if (/потомк|дети|сын|доч|descendant|\bchildren\b/.test(t)) return 'children';
    return null;
}

function parseKinshipBlock(md) {
    const text = String(md || '').replace(/\r\n/g, '\n');
    const idx = text.toLowerCase().search(/система\s+родства/);
    if (idx < 0) return null;
    let rest = text.slice(idx);
    const cut = rest.search(/\n#{1,3}\s+(?!.*родства)/i);
    if (cut > 0) rest = rest.slice(0, cut);

    const result = { parents: [], spouses: [], children: [] };
    let section = null;
    for (const raw of rest.split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        if (/система\s+родства/i.test(line)) continue;
        if (/бездетн|бесплодн|отсутств\w* потом/.test(line.toLowerCase()) && classifyKinshipHeader(line) === 'children') {
            section = 'skip';
            continue;
        }
        const header = classifyKinshipHeader(line);
        if (header) {
            section = header;
            if (header === 'skip') continue;
            const m = line.match(/^.{0,50}:\s*(.+)$/);
            if (m && m[1] && !classifyKinshipHeader(m[1])) {
                result[header].push.apply(result[header], extractPersonNames(m[1]));
            }
            continue;
        }
        if (!section || section === 'skip') continue;
        const key = section === 'parents' ? 'parents' : (section === 'spouse' ? 'spouses' : 'children');
        result[key].push.apply(result[key], extractPersonNames(line));
    }
    const uniq = (arr) => {
        const seen = new Set();
        const out = [];
        for (const x of arr) {
            const k = normalizePersonName(x);
            if (!k || seen.has(k)) continue;
            seen.add(k);
            out.push(x);
        }
        return out;
    };
    result.parents = uniq(result.parents);
    result.spouses = uniq(result.spouses);
    result.children = uniq(result.children);
    return result;
}

function namesMatch(a, b) {
    const na = normalizePersonName(a);
    const nb = normalizePersonName(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    if (na.startsWith(nb + ' ') || nb.startsWith(na + ' ')) return true;
    if (na.startsWith(nb + '(') || nb.startsWith(na + '(')) return true;
    return false;
}

function findUniqueCardByName(name, topicType, excludeId) {
    const match = (a) => {
        if (!a.isName || a.id === excludeId) return false;
        if (topicType && a.topicType !== topicType) return false;
        return namesMatch(a.topic, name);
    };
    const hits = state.anchors.filter(match);
    return hits.length >= 1 ? hits[0] : null;
}

function relationTypesMatch(a, b) {
    if (a === b) return true;
    if (a === 'parent' || a === 'parentSpouse') return b === 'parent' || b === 'parentSpouse';
    return false;
}

function relationCoveredByGroup(fromId, toId, type) {
    const toCard = state.anchors.find(a => a.id === toId || a.sourceId === toId);
    const fromCard = state.anchors.find(a => a.id === fromId || a.sourceId === fromId);
    const toGrp = toCard ? groupOfCard(toCard) : null;
    const fromGrp = fromCard ? groupOfCard(fromCard) : null;
    return state.relations.some(r => {
        if (!r.toGroup || !relationTypesMatch(r.type, type)) return false;
        if (toGrp && r.fromId === fromId && r.toId === toGrp.key) return true;
        if (type === 'spouse' && fromGrp && r.fromId === toId && r.toId === fromGrp.key) return true;
        return false;
    });
}

function ensureRelation(fromId, toId, type) {
    if (!fromId || !toId || fromId === toId) return false;
    const exists = state.relations.find(r =>
        !r.toGroup && relationTypesMatch(r.type, type) &&
        ((r.fromId === fromId && r.toId === toId) ||
         (type === 'spouse' && r.fromId === toId && r.toId === fromId))
    );
    if (exists) return false;
    if (relationCoveredByGroup(fromId, toId, type)) return false;
    state.relations.push({
        id: generateRelId(),
        fromId,
        toId,
        type,
        toGroup: false
    });
    return true;
}

function runKinshipConnect(card, msgEl) {
    const setMsg = (t) => { if (msgEl) msgEl.textContent = t; };
    const kin = parseKinshipBlock(card.infoMd || '');
    if (!kin) {
        setMsg('В описании нет блока «Система родства»');
        return;
    }
    const topic = card.topicType;
    let added = 0;
    let skipped = 0;

    const resolve = (name) => {
        const hit = findUniqueCardByName(name, topic, card.id);
        if (!hit) { skipped++; return null; }
        return hit;
    };

    for (const n of kin.parents) {
        const p = resolve(n);
        if (p && ensureRelation(p.id, card.id, 'parent')) added++;
    }
    for (const n of kin.spouses) {
        const p = resolve(n);
        if (p && ensureRelation(card.id, p.id, 'spouse')) added++;
    }
    for (const n of kin.children) {
        const p = resolve(n);
        if (p && ensureRelation(card.id, p.id, 'parent')) added++;
    }

    if (added) {
        state.isDirty = true;
        exportState();
        render();
    }
    const bits = [];
    if (added) bits.push('связей: ' + added);
    if (skipped) bits.push('неоднозначных/нет на графе: ' + skipped);
    if (!kin.parents.length && !kin.spouses.length && !kin.children.length) {
        setMsg('Родство не разобрано однозначно');
    } else {
        setMsg(bits.length ? bits.join(', ') : 'Связи уже были установлены');
    }
}

function hideInfoDialog() {
    if (!infoOverlay) return;
    hidePrimHyps();
    if (infoOverlay._cancelInfoMdEditTimer) infoOverlay._cancelInfoMdEditTimer();
    if (infoOverlay._commitInfoMd) infoOverlay._commitInfoMd();
    if (infoOverlay._saveNameFields) infoOverlay._saveNameFields();
    hideCreateNameBtn();
    infoOverlay.style.display = 'none';
}

// ===============================
// Версии ИИ у имён, букв (примитивов) и историй: трактовки и подтверждения агентов (слой agents, файл
// AgentsLayer\ai_versions.json). Программа передаёт их setAiVersions: items — версии по ключу цели (name:<id>,
// story:<id>, prim:<алфавит>:<буква>), новые сверху; seen — когда автор их смотрел; topicAlphabet — алфавит темы
// для букв, письмо которых по знаку не определить. Версия новее просмотра (новая или с новым подтверждением)
// делает значок карточки и метку буквы яркими.
let aiVersions = { items: {}, seen: {}, topicAlphabet: {} };

window.setAiVersions = function (p) {
    aiVersions = {
        items: (p && p.items) || {},
        seen: (p && p.seen) || {},
        topicAlphabet: (p && p.topicAlphabet) || {}
    };
    if (infoOverlay && infoOverlay.style.display !== 'none' && infoOverlay._card) {
        refreshAiVersionsSection(infoOverlay._card, false);
    }
    render();
};

function aiCardKey(a) {
    if (!a) return '';
    if (isShortcut(a) && shortcutOriginal(a)) a = shortcutOriginal(a);
    const base = String(a.baseId || a.sourceId || '');
    if (a.isName) return 'name:' + base.split('~')[0];
    if (isStoryCard(a)) return 'story:' + base;
    return '';
}

// Алфавит буквы по самому знаку (как PrimitiveSources.AlphabetOfLetter программы); латиница и кириллица — по теме
function aiLetterAlphabet(letter, topic) {
    const cp = String(letter || '').codePointAt(0) || 0;
    if (cp >= 0x590 && cp <= 0x5FF) return 'heb';
    if ((cp >= 0x370 && cp <= 0x3FF) || (cp >= 0x1F00 && cp <= 0x1FFF)) return 'gr';
    if (cp >= 0x12000 && cp <= 0x1254F) return 'sum';
    if (cp >= 0x13000 && cp <= 0x1345F) return 'egypt';
    if (cp >= 0x10900 && cp <= 0x1091F) return 'phn';
    if ((cp >= 0x10A0 && cp <= 0x10FF) || (cp >= 0x2D00 && cp <= 0x2D2F) || (cp >= 0x1C90 && cp <= 0x1CBF)) return 'geo';
    return aiVersions.topicAlphabet[topic] || '';
}

function aiPrimKey(letter, topic) {
    if (!letter) return '';
    const al = aiLetterAlphabet(letter, topic);
    return al ? 'prim:' + al + ':' + letter : '';
}

function aiVersionsOf(key) {
    return (key && aiVersions.items[key]) || [];
}

function aiVersionTime(v) {
    return (v && (v.updated || v.created)) || 0;
}

function aiIsFresh(key) {
    const seen = aiVersions.seen[key] || 0;
    return aiVersionsOf(key).some(v => aiVersionTime(v) > seen);
}

// Буквы разбора карточки, у которых есть версии ИИ: [{letter, key}]
function aiCardLetterKeys(card) {
    const out = [];
    const seen = new Set();
    for (const row of normalizePrimRows((card && card.primRows) || [])) {
        const letter = Array.isArray(row) ? row[0] : '';
        if (!letter || /^_{3,}$/.test(letter) || seen.has(letter)) continue;
        seen.add(letter);
        const key = aiPrimKey(letter, card.topicType);
        if (aiVersionsOf(key).length) out.push({ letter, key });
    }
    return out;
}

// Значок «ИИ n» в подвале карточки, справа; новая версия — яркий, со свечением. Возвращает новую правую границу.
function drawAiBadge(a, footRight, bare) {
    a._aiRect = null;
    const key = aiCardKey(a);
    const n = aiVersionsOf(key).length;
    if (!n || bare) return footRight;
    const fresh = aiIsFresh(key);
    const label = 'ИИ ' + n;
    ctx.save();
    ctx.font = 'bold ' + (cardStyle.footFont + 1) + 'px Segoe UI';
    const tw = ctx.measureText(label).width;
    const bw = tw + 12, bh = cardStyle.footFont + 8;
    const bx = footRight - bw, by = a.y + a.h - bh - 3;
    if (fresh) {
        ctx.shadowColor = 'rgba(255,159,26,0.95)';
        ctx.shadowBlur = 12;
    }
    roundRect(ctx, bx, by, bw, bh, 4);
    ctx.fillStyle = fresh ? '#ff9f1a' : 'rgba(110,198,255,0.12)';
    ctx.fill();
    ctx.shadowBlur = 0;
    if (!fresh) {
        ctx.strokeStyle = '#5a7d99';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    ctx.fillStyle = fresh ? '#1b1b1b' : '#8fb3d9';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 6, by + bh / 2 + 0.5);
    ctx.restore();
    a._aiRect = { x: bx - a.x, y: by - a.y, w: bw, h: bh };
    return bx - 6;
}

function aiHit(a, wx, wy) {
    if (!a || !a._aiRect) return false;
    const p = worldToNodeLocal(a, wx, wy);
    const r = a._aiRect;
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

const AI_KIND_LABEL = { interpretation: 'своя трактовка', confirms_author: 'подтверждение подписи автора' };
const AI_ASPECT_LABEL = { meaning: 'суть', reading: 'чтение по буквам', word: 'говорящее слово', mean: 'смысл буквы' };

function aiDate(t) {
    if (!t) return '';
    const d = new Date(t * 1000);
    const p = (x) => String(x).padStart(2, '0');
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function aiVersionsHtml(key) {
    const seen = aiVersions.seen[key] || 0;
    let html = '';
    for (const v of aiVersionsOf(key)) {
        const fresh = aiVersionTime(v) > seen;
        const sup = Array.isArray(v.supports) ? v.supports : [];
        const meta = [aiDate(aiVersionTime(v)), AI_KIND_LABEL[v.kind] || v.kind || '', AI_ASPECT_LABEL[v.aspect] || v.aspect || '',
            v.agent || '', sup.length ? 'подтверждений: ' + sup.length : ''].filter(x => x).join(' · ');
        html += '<div class="aiv-item' + (fresh ? ' fresh' : '') + '" title="' + escapeAttr(v.id || '') + '">' +
            '<div class="aiv-meta">' + (fresh ? '<span class="aiv-new">новое</span>' : '') + escapeHtml(meta) + '</div>' +
            '<div class="aiv-text">' + escapeHtml(v.text || '') + '</div>' +
            (v.reading ? '<div class="aiv-reading">' + escapeHtml(v.reading) + '</div>' : '') +
            (v.why ? '<div class="aiv-why">' + escapeHtml(v.why) + '</div>' : '') +
            sup.map(s => '<div class="aiv-sup">+ ' + escapeHtml(s.why || '') +
                (s.by ? ' <span class="aiv-meta">(' + escapeHtml(s.by) + (s.at ? ', ' + aiDate(s.at) : '') + ')</span>' : '') +
                '</div>').join('') +
            '</div>';
    }
    return html;
}

// Раздел «Версии ИИ» окна сведений: версии карточки и букв её разбора. markSeen — открыто автором:
// всё показанное просмотрено (значок гаснет; в открытом окне новые остаются отмеченными до закрытия).
function refreshAiVersionsSection(card, markSeen) {
    if (!infoOverlay || !card) return;
    const box = infoOverlay.querySelector('[data-aiv]');
    if (!box) return;
    const key = aiCardKey(card);
    const letters = aiCardLetterKeys(card);
    const own = aiVersionsOf(key);
    if (!own.length && !letters.length) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    let html = '<div class="aiv-head">Версии ИИ' + (own.length ? ' (' + own.length + ')' : '') + '</div>';
    html += aiVersionsHtml(key);
    for (const l of letters) {
        html += '<div class="aiv-sub">Буква ' + escapeHtml(l.letter) + '</div>' + aiVersionsHtml(l.key);
    }
    box.innerHTML = html;
    box.style.display = '';
    if (!markSeen) return;
    const keys = (own.length ? [key] : []).concat(letters.map(l => l.key));
    const at = Date.now() / 1000;
    keys.forEach(k => { aiVersions.seen[k] = at; });
    try {
        window.chrome.webview.postMessage(JSON.stringify({ type: 'aiVersionsSeen', keys: keys, at: at }));
    } catch (e) { /* без программы (сайт) — просмотр не сохраняется */ }
    render();
}

function infoHit(a, wx, wy) {
    if (!a || !a._infoRect) return false;
    const p = worldToNodeLocal(a, wx, wy);
    const r = a._infoRect;
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

const MENU_ITEM_H = 32;
const MENU_PADDING = 8;
const MENU_W = 260;

function getMenuItemRect(i) {
    const ih = menuItemH();
    return {
        x: menu.x,
        y: menu.y + MENU_PADDING + i * ih,
        w: menuWidth(),
        h: ih
    };
}

function menuItemAtPoint(px, py) {
    if (!menu.visible) return -1;
    const items = getMenuItems();
    for (let i = 0; i < items.length; i++) {
        const r = getMenuItemRect(i);
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
            return i;
        }
    }
    return -1;
}

// Номер образца цвета под точкой в строке образцов (или -1)
function menuSwatchAtPoint(item, r, px) {
    if (!item || !item.swatches) return -1;
    const k = Math.floor((px - r.x - 12 + MENU_SWATCH_GAP / 2) / (MENU_SWATCH + MENU_SWATCH_GAP));
    return k >= 0 && k < item.swatches.length ? k : -1;
}

function menuBounds() {
    const m = menuMetrics();
    return {
        x: menu.x,
        y: menu.y,
        w: m.w,
        h: m.h
    };
}

function pointInMenu(px, py) {
    const b = menuBounds();
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
}

// Пиктограммы выравнивания 16×16: линия — к чему равняем, прямоугольники — объекты
// Пункты меню — в одном стиле: однотонный знак в колонке слева, текст с одного места
const MENU_FONT = '14px "Segoe UI", "Segoe UI Symbol"';
const MENU_MARK_W = 18;
let menuHasMarks = false;   // у меню есть пункты со знаком — текст всех пунктов сдвинут на колонку знака

// Знак в начале подписи пункта («✎ Описание…»): первое слово без букв и цифр; нет — null
function menuLabelMark(label) {
    const m = /^(\S+)\s+(.+)$/.exec(String(label || ''));
    if (!m || /[\p{L}\p{N}]/u.test(m[1])) return null;
    return { mark: m[1], text: m[2] };
}

function drawMenuIcon(kind, x, y, s) {
    ctx.save();
    const line = '#9a9aa0';
    const box = '#c8c8cc';
    ctx.fillStyle = box;
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.5;
    const u = s / 16;
    const bar = (bx, by, bw, bh) => ctx.fillRect(x + bx * u, y + by * u, bw * u, bh * u);
    const ln = (x1, y1, x2, y2) => {
        ctx.beginPath();
        ctx.moveTo(x + x1 * u, y + y1 * u);
        ctx.lineTo(x + x2 * u, y + y2 * u);
        ctx.stroke();
    };
    if (kind === 'alignTop') {
        bar(3, 3, 4, 11);
        bar(9, 3, 4, 6);
        ln(0.5, 1.5, 15.5, 1.5);
    } else if (kind === 'alignLeft') {
        bar(3, 3, 11, 4);
        bar(3, 9, 6, 4);
        ln(1.5, 0.5, 1.5, 15.5);
    } else if (kind === 'alignHCenter') {
        bar(2, 3, 12, 4);
        bar(5, 9, 6, 4);
        ln(8, 0.5, 8, 15.5);
    } else if (kind === 'alignVMiddle') {
        bar(3, 2, 4, 12);
        bar(9, 5, 4, 6);
        ln(0.5, 8, 15.5, 8);
    }
    ctx.restore();
}

function drawMenu() {
    if (!menu.visible) return;

    const items = getMenuItems();
    const mw = menuWidth();
    const ih = menuItemH();
    const totalH = MENU_PADDING * 2 + items.length * ih;
    menuHasMarks = items.some(it => it.key !== '__sep__' && !it.header && (it.icon || menuLabelMark(it.label)));

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#252526';
    roundRect(ctx, menu.x, menu.y, mw, totalH, 8);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#555';
    ctx.lineWidth = 1;
    roundRect(ctx, menu.x, menu.y, mw, totalH, 8);
    ctx.stroke();

    for (let i = 0; i < items.length; i++) {
        const r = getMenuItemRect(i);
        const item = items[i];

        // Заголовок группы: мелкий серый текст, над ним — линия (кроме первой группы)
        if (item.header) {
            if (i > 0) {
                ctx.strokeStyle = '#444';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(r.x + 8, r.y + 3);
                ctx.lineTo(r.x + mw - 8, r.y + 3);
                ctx.stroke();
            }
            ctx.fillStyle = '#8c8c92';
            ctx.font = 'bold 11px Segoe UI';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.label.toUpperCase(), r.x + 12, r.y + ih / 2 + 3);
            continue;
        }

        // Неактивный пункт с текстом (например, «текст — во вкладке Мозг», недоступный слой) — серым
        if (item.disabled && item.key !== '__sep__') {
            ctx.fillStyle = '#6a6a70';
            ctx.font = MENU_FONT;
            ctx.textBaseline = 'middle';
            const dm = menuLabelMark(item.label);
            if (dm) {
                ctx.textAlign = 'center';
                ctx.fillText(dm.mark, r.x + 12 + MENU_MARK_W / 2, r.y + ih / 2);
                ctx.textAlign = 'left';
            }
            ctx.fillText(dm ? dm.text : item.label, r.x + 12 + (menuHasMarks ? MENU_MARK_W + 6 : 0), r.y + ih / 2);
            continue;
        }

        if (item.disabled) {
            ctx.strokeStyle = '#444';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(r.x + 8, r.y + MENU_ITEM_H / 2);
            ctx.lineTo(r.x + mw - 8, r.y + ih / 2);
            ctx.stroke();
            continue;
        }

        // Строка образцов цвета: квадраты подряд, текущий — в светлой рамке, под мышью — в серой
        if (item.swatches) {
            const s = MENU_SWATCH;
            item.swatches.forEach((c, k) => {
                const sx = r.x + 12 + k * (s + MENU_SWATCH_GAP);
                const sy = r.y + (ih - s) / 2;
                ctx.fillStyle = c || STORY_COLOR;
                roundRect(ctx, sx, sy, s, s, 4);
                ctx.fill();
                const on = c === item.current;
                const hov = i === menu.hoverIndex && k === menu.hoverSwatch;
                ctx.strokeStyle = on ? '#e0e0e0' : (hov ? '#a0a0a6' : '#5a5a60');
                ctx.lineWidth = on || hov ? 2 : 1;
                ctx.stroke();
            });
            continue;
        }

        if (i === menu.hoverIndex) {
            ctx.fillStyle = item.danger ? '#3d2c2c' : (item.current ? '#33433a' : '#37373d');
            roundRect(ctx, r.x + 2, r.y + 2, mw - 4, ih - 4, 5);
            ctx.fill();
        } else if (item.current) {
            // Текущее значение (например, размер шрифта подписи)
            ctx.fillStyle = '#2d3a33';
            roundRect(ctx, r.x + 2, r.y + 2, mw - 4, ih - 4, 5);
            ctx.fill();
        }

        const textColor = item.danger ? '#d9a39d' : (item.current ? '#b9d8c5' : '#e0e0e0');
        ctx.font = (item.current ? 'bold ' : '') + MENU_FONT;
        ctx.textBaseline = 'middle';
        let textX = r.x + 12;
        let text = item.label;
        if (item.icon) {
            drawMenuIcon(item.icon, r.x + 12, r.y + ih / 2 - 8, 16);
            textX = r.x + 38;
        } else {
            // знак пункта — однотонный, в своей колонке: текст всех пунктов начинается с одного места
            const m = menuLabelMark(text);
            if (m) {
                ctx.fillStyle = item.danger ? '#b0807b' : '#9a9aa0';
                ctx.textAlign = 'center';
                ctx.fillText(m.mark, r.x + 12 + MENU_MARK_W / 2, r.y + ih / 2);
                ctx.textAlign = 'left';
                text = m.text;
            }
            if (menuHasMarks) textX = r.x + 12 + MENU_MARK_W + 6;
        }
        ctx.fillStyle = textColor;
        ctx.fillText(text, textX, r.y + ih / 2);
    }

    ctx.restore();
}

// ===============================
// CANVAS
// ===============================
const canvas = document.createElement('canvas');
document.body.style.margin = '0';
document.body.style.background = '#1e1e1e';
document.body.appendChild(canvas);

const ctx = canvas.getContext('2d');

// Движение (прокрутка мышью, колесо, перенос карточек, групп, подложек, выделения): на время движения холст —
// в пониженной плотности точек, после остановки — снова в полной. Целиком перерисовывать 13 млн точек на кадр
// (экран 5K, dpr 2.75) видеокарта не успевает: в программе при полной плотности кадр 33 мс с рывками до 200+ мс,
// при 1.5 — ровные 60 кадров/с. Плотность задаёт хозяин (сайт: GT_MOTION_DPR = 1); без неё — 1.5 (программа).
const MOTION_DPR = +window.GT_MOTION_DPR || 1.5;
const MOTION_IDLE_MS = 160;
let motionLow = false;
let motionTimer = 0;

function sizeCanvas() {
    const full = window.devicePixelRatio || 1;
    dpr = motionLow ? Math.min(full, MOTION_DPR) : full;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
}

function motionTick() {
    if (!MOTION_DPR || (window.devicePixelRatio || 1) <= MOTION_DPR * 1.25) return;
    if (!motionLow) { motionLow = true; sizeCanvas(); }
    clearTimeout(motionTimer);
    motionTimer = setTimeout(() => { motionLow = false; sizeCanvas(); render(); }, MOTION_IDLE_MS);
}

function resize() {

    sizeCanvas();

    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';

    // ВАЖНО:
    // после resize canvas transform сбрасывается
    // поэтому нужен повторный render
    // уже с сохранённым view

    requestAnimationFrame(() => {

        render();
        exportView();

    });
}

window.addEventListener('resize', resize);

requestAnimationFrame(() => {

    resize();

});

// ===============================
// TRANSFORM
// ===============================
function screenToWorld(x, y) {
    return {
        x: (x - view.offsetX) / view.scale,
        y: (y - view.offsetY) / view.scale
    };
}

// ===============================
// ZOOM
// ===============================
canvas.addEventListener('wheel', (e) => {
    
    e.preventDefault();

    const zoom = 1.1;
    const mx = e.offsetX;
    const my = e.offsetY;
    const wx = (mx - view.offsetX) / view.scale;
    const wy = (my - view.offsetY) / view.scale;

    if (e.deltaY < 0) view.scale *= zoom;
    else view.scale /= zoom;

    view.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, view.scale));
    view.offsetX = mx - wx * view.scale;
    view.offsetY = my - wy * view.scale;

    perfStat.wheel++;
    motionTick();
    // Раскладка карточек от масштаба не зависит; перерисовка — раз за кадр экрана (колесо и тачпад шлют
    // десятки событий в секунду), вид — программе, когда колесо остановилось
    if (!wheelRaf) wheelRaf = requestAnimationFrame(() => { wheelRaf = 0; render(); });
    clearTimeout(wheelViewTimer);
    wheelViewTimer = setTimeout(() => exportView(), 250);
});
let wheelRaf = 0;
let wheelViewTimer = 0;

// ===============================
// TEXT WRAP
// ===============================
function wrapText(ctx, text, maxWidth) {
    if (!text) return [''];

    const words = text.trim().split(/\s+/);
    const lines = [];
    let line = '';

    for (let w of words) {
        const test = line + w + ' ';
        if (ctx.measureText(test).width > maxWidth) {
            if (line) { lines.push(line.trim()); line = w + ' '; }
            else { lines.push(w); line = ''; }
        } else {
            line = test;
        }
    }

    if (line) lines.push(line.trim());
    return lines;
}

function wrapMultiline(ctx, text, maxWidth) {
    if (!text) return [];
    const paragraphs = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const lines = [];
    for (const para of paragraphs) {
        if (para === '') {
            lines.push('');
            continue;
        }
        const wrapped = wrapText(ctx, para, maxWidth);
        for (const w of wrapped) lines.push(w);
    }
    return lines;
}

// карточка рисует описание простым текстом: жирный и курсив Markdown — без звёздочек
function notePlainMd(s) {
    return s.replace(/\*\*([^*\n]+?)\*\*/g, '$1')
        .replace(/(^|[^\w*])\*(?=\S)([^*\n]+?)\*(?!\w)/g, '$1$2');
}

function layoutNoteLines(ctx, text, maxWidth) {
    if (!text) return [];
    const paragraphs = notePlainMd(String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n')).split('\n');
    const lines = [];
    const bulletRe = /^\s*[-*]\s+(.*)$/;
    const gutter = 14;
    for (const para of paragraphs) {
        if (para === '') {
            lines.push({ text: '', bullet: false, indent: 0 });
            continue;
        }
        const m = para.match(bulletRe);
        if (m) {
            const wrapped = wrapText(ctx, m[1], Math.max(40, maxWidth - gutter));
            wrapped.forEach((w, i) => {
                lines.push({ text: w, bullet: i === 0, indent: gutter });
            });
            continue;
        }
        const wrapped = wrapText(ctx, para, maxWidth);
        wrapped.forEach(w => lines.push({ text: w, bullet: false, indent: 0 }));
    }
    return lines;
}

// Атрибуты в описании карточки имени: строка описания, равная имени того же топика (предмет из образа бога —
// «Анх», «Уас», «Рога»), показывается со смыслом этого имени в скобках: «Анх (смысл)». Только смысл имени
// предмета (не перевод); смысла нет — без скобок. Подставляется только при показе: в данных описание остаётся списком имён.
let nameMeaningMap = null;

function nameTopicOf(card) {
    return String(card.baseId || card.id || '').split('~')[0].replace(/-\d+$/, '');
}

function nameMeaningLookup() {
    if (nameMeaningMap) return nameMeaningMap;
    const m = new Map();
    for (const c of state.anchors) {
        if (!c.isName) continue;
        const t = String(c.topic || '').trim().toLowerCase();
        const mean = String(c.meaning || '').trim().split('\n')[0].trim();   // только смысл, не перевод
        const key = nameTopicOf(c) + '|' + t;
        if (t && mean && !m.has(key)) m.set(key, mean);
    }
    nameMeaningMap = m;
    return m;
}

function invalidateNameMeanings() {
    nameMeaningMap = null;
}

function noteWithAttrMeanings(a, text) {
    if (!a.isName || !text) return text;
    const map = nameMeaningLookup();
    if (!map.size) return text;
    const topic = nameTopicOf(a);
    const own = String(a.topic || '').trim().toLowerCase();
    return String(text).split('\n').map(line => {
        const m = line.match(/^(\s*(?:[-*]\s+)?)([^()#]+?)\s*$/);
        if (!m) return line;
        const key = m[2].trim().toLowerCase();
        if (key === own) return line;
        const mean = map.get(topic + '|' + key);
        return mean ? m[1] + m[2] + ' (' + mean + ')' : line;
    }).join('\n');
}

function noteLineText(line) {
    return typeof line === 'string' ? line : (line && line.text) || '';
}

// ===============================
// HEIGHT
// ===============================
function cardFullText(a) {
    const name = a.topic || '';
    if (!a.isName) return name;
    let s = name;
    if (a.translate) s += ' (' + a.translate + ')';
    if (a.meaning) s += ' (' + a.meaning + ')';
    return s;
}

// Перенос по словам с началом каждой строки в тексте (для раскраски части строки)
function wrapWithOffsets(ctx, text, maxWidth) {
    const out = [];
    const re = /\S+/g;
    let m, ls = -1, le = -1;
    while ((m = re.exec(text))) {
        const ws = m.index, we = ws + m[0].length;
        if (ls < 0) { ls = ws; le = we; continue; }
        if (ctx.measureText(text.slice(ls, we)).width > maxWidth) {
            out.push({ text: text.slice(ls, le), start: ls });
            ls = ws;
        }
        le = we;
    }
    if (ls >= 0) out.push({ text: text.slice(ls, le), start: ls });
    return out;
}

function layoutCardLines(ctx, a, maxWidth) {
    const name = a.topic || '';
    const tr = (a.isName && a.translate) ? ' (' + a.translate + ')' : '';
    const mean = (a.isName && a.meaning) ? ' (' + a.meaning + ')' : '';
    const full = name + tr + mean;
    const trStart = name.length;
    const mStart = mean ? (name.length + tr.length) : -1;
    if (!full.trim()) {
        return { full: '', trStart, mStart: -1, lines: [] };
    }
    // Имя и перевод — шрифтом a._nameFont, смысл — a._font: ширина куска строки считается по частям
    const width = (from, to) => {
        const cut = mStart >= 0 ? Math.min(Math.max(mStart, from), to) : to;
        let w = 0;
        if (cut > from) { ctx.font = cardNameFont(a); w += ctx.measureText(full.slice(from, cut)).width; }
        if (to > cut) { ctx.font = cardMeanFont(a); w += ctx.measureText(full.slice(cut, to)).width; }
        return w;
    };
    // Перенос по словам, как wrapText: слово, которое не входит, начинает новую строку
    const laid = [];
    const re = /\S+/g;
    let m, lineStart = -1, lineEnd = -1;
    while ((m = re.exec(full))) {
        const ws = m.index, we = ws + m[0].length;
        if (lineStart < 0) { lineStart = ws; lineEnd = we; continue; }
        if (width(lineStart, we) > maxWidth) {
            laid.push({ text: full.slice(lineStart, lineEnd), start: lineStart, end: lineEnd });
            lineStart = ws;
        }
        lineEnd = we;
    }
    if (lineStart >= 0) laid.push({ text: full.slice(lineStart, lineEnd), start: lineStart, end: lineEnd });
    return { full, trStart, mStart, lines: laid };
}

// Шрифты карточки имени: имя, скобки перевода и смысл одного размера
const CARD_NAME_FONT_PLUS = 0;
function cardNameFont(a) { return (a._nameFont || (a._font || 14) + CARD_NAME_FONT_PLUS) + 'px Segoe UI'; }
function cardMeanFont(a) { return (a._font || 14) + 'px Segoe UI'; }
// Сдвиг строки смысла вниз: у мелкого шрифта та же базовая линия, что у имени (textBaseline 'top')
function cardMeanShift(a) { return ((a._nameFont || (a._font || 14) + CARD_NAME_FONT_PLUS) - (a._font || 14)) * 0.8; }

function buildMeaningRects(ctx, a) {
    a._meaningRects = [];
    if (a._nameTitleLines) {
        // карточка имени: строки смысла под строками названия
        const padding = 10, headerHeight = 5;
        const indent = cardBrainColor(a) ? brainDotGap(a) : 0;
        const tH = a._nameTitleLines.length * (a._titleLineH || 16);
        let y = headerHeight + (a._imageHeight || 0) + padding + tH + (tH && a._storyMeanLines.length ? 4 : 0);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = (a._nameMeanFont || 14) + 'px Segoe UI';
        for (const line of a._storyMeanLines) {
            a._meaningRects.push({ x: padding + indent, y: y, w: ctx.measureText(line).width, h: a._meanLineH || 16 });
            y += a._meanLineH || 16;
        }
        ctx.restore();
        return;
    }
    const layout = a._layout;
    if (!layout || layout.mStart < 0) return;

    const padding = 10;
    const headerHeight = 5;
    const lineH = a._lineH || 16;
    const indent = cardBrainColor(a) ? brainDotGap(a) : 0;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = (a._font || 14) + 'px Segoe UI';

    let y = headerHeight + (a._imageHeight || 0) + padding;
    for (const line of layout.lines) {
        if (layout.mStart < line.end) {
            const localFrom = Math.max(0, layout.mStart - line.start);
            const prefix = line.text.slice(0, localFrom);
            const piece = line.text.slice(localFrom);
            if (piece) {
                ctx.font = cardNameFont(a);
                const px = prefix ? ctx.measureText(prefix).width : 0;
                ctx.font = cardMeanFont(a);
                a._meaningRects.push({
                    x: padding + indent + px,
                    y: y,
                    w: ctx.measureText(piece).width,
                    h: lineH
                });
            }
        }
        y += lineH;
    }
    ctx.restore();
}

function worldToNodeLocal(a, wx, wy) {
    const k = nodeScale(a);
    return {
        x: (wx - a.x) / k,
        y: (wy - a.y) / k
    };
}

function meaningHit(a, wx, wy) {
    if (!a || !a._meaningRects || !a._meaningRects.length) return false;
    const p = worldToNodeLocal(a, wx, wy);
    return a._meaningRects.some(r =>
        p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
    );
}

function noteHit(a, wx, wy) {
    if (!a || !a._noteRects || !a._noteRects.length) return false;
    const p = worldToNodeLocal(a, wx, wy);
    return a._noteRects.some(r =>
        p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
    );
}

const NOTE_PREVIEW_LINES = 3;
const STORY_NOTE_PREVIEW_LINES = 10;

function notePreviewLimit(a) {
    return isStoryCard(a) ? STORY_NOTE_PREVIEW_LINES : NOTE_PREVIEW_LINES;
}

function noteAllLines(a) {
    return a._noteAllLines || a._noteLines || [];
}

function noteVisibleLines(a) {
    const all = noteAllLines(a);
    const limit = notePreviewLimit(a);
    if (all.length <= limit || a.noteExpanded) return all;
    return all.slice(0, limit);
}

function noteHasMore(a) {
    return noteAllLines(a).length > notePreviewLimit(a);
}

function noteToggleHit(a, wx, wy) {
    if (!a || !a._noteToggleRect) return false;
    const p = worldToNodeLocal(a, wx, wy);
    const r = a._noteToggleRect;
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function toggleNoteExpanded(a) {
    if (!a || !noteHasMore(a)) return;
    a.noteExpanded = !a.noteExpanded;
    calcHeight(a);
    state.isDirty = true;
    exportState();
    render();
}

function buildNoteRects(a) {
    a._noteRects = [];
    a._noteToggleRect = null;
    const lines = noteVisibleLines(a);
    if (!lines.length) return;
    const padding = 10;
    const headerHeight = 5;
    const titleH = storyHeadHeight(a);
    const noteGap = titleH > 0 ? 6 : 0;
    let y = headerHeight + (a._imageHeight || 0) + padding + titleH + noteGap;
    const lineH = a._noteLineH || 16;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = (a._noteFont || 12) + 'px Segoe UI';
    for (const line of lines) {
        a._noteRects.push({
            x: padding,
            y: y,
            w: Math.min(a.w - padding * 2, ctx.measureText(line).width),
            h: lineH
        });
        y += lineH;
    }
    if (noteHasMore(a)) {
        a._noteToggleRect = {
            x: padding,
            y: y,
            w: a.w - padding * 2,
            h: lineH
        };
    }
    ctx.restore();
}

// Разбор оригинального текста истории по примитивам — как «разбор названия» таблицы примитивов: смыслы букв
// через « . » (выбранная гипотеза буквы — вместо её смысла; смысла нет — «?»), части текста — через « | »
const STORY_PRIM_FONT = 22.5;   // в полтора раза крупнее прежних 15
const STORY_PRIM_LH = Math.ceil(STORY_PRIM_FONT * 1.35);
const STORY_PRIM_COLOR = '#e8c86a';
function storyPrimText(a) {
    const rows = normalizePrimRows((a && a.primRows) || []);
    const pick = (a && a.primPick) || {};
    const parts = [];
    let cur = [];
    for (const r of rows) {
        const letter = r[0] || '';
        if (/^_{3,}$/.test(letter)) { if (cur.length) parts.push(cur.join(' . ')); cur = []; continue; }
        const mean = String(r[3] || '').trim();
        cur.push(validPrimPick(mean, pick[letter]) || mean || '?');
    }
    if (cur.length) parts.push(cur.join(' . '));
    return parts.join(' | ');
}

function storyPrimH(a) {
    const n = (a && a._storyPrimLines) ? a._storyPrimLines.length : 0;
    return (n ? 4 + n * STORY_PRIM_LH : 0) + storyStepH(a);
}

// История буквы (ссылка на примитив «letter:…»): смысл — смысл примитива, описание — его примечание, этап —
// отдельной строкой «Этап: …» под разбором названия (правится в окне сведений, уходит в примитив)
const STORY_STEP_FONT = 22.5;
const STORY_STEP_LH = Math.ceil(STORY_STEP_FONT * 1.35);
const STORY_STEP_COLOR = '#9cdcfe';
function isPrimLetterCard(a) { return !!(a && /^letter:/.test(a.primRef || '')); }
function storyStepLines(a, textW) {
    const step = isPrimLetterCard(a) ? String(a.primStep || '').trim() : '';
    if (!step) return [];
    ctx.font = STORY_STEP_FONT + 'px Segoe UI';
    const out = [];
    ('Этап: ' + step).split(/\r?\n/).forEach(par => {
        if (par.trim()) out.push(...wrapText(ctx, par.trim(), textW));
    });
    return out;
}
function storyStepH(a) {
    const n = (a && a._storyStepLines) ? a._storyStepLines.length : 0;
    return n ? 4 + n * STORY_STEP_LH : 0;
}

function storyHeadHeight(a) {
    if (isStoryCard(a) || a._nameTitleLines) {
        const tH = (a._storyTitleLines || []).length * (a._titleLineH || STORY_TITLE_LH);
        const mH = (a._storyMeanLines || []).length * (a._meanLineH || STORY_MEAN_LH);
        const gap = (tH && mH) ? 4 : 0;
        return tH + gap + mH + (isStoryCard(a) ? storyPrimH(a) : 0);
    }
    return ((a._layout && a._layout.lines) ? a._layout.lines.length : 0) * (a._lineH || 16);
}

// Картинка карточки — во всю её ширину
function cardImageW(a) {
    return a.w;
}

// «Картинка мозг» на карточке имени или истории: адрес иллюстрации стадии и вид ('below' — под основной
// картинкой, 'right' — справа от неё; пусто — не показывать)
function cardBrainGlyphUrl(a) {
    if (!a || a.topicType === 'BRAIN' || !a.brainImg || !a.brainImgPos) return null;
    const g = state.anchors.find(x => isBrainGlyph(x) && (x.sourceId === a.brainImg || x.id === a.brainImg));
    return g ? (cardImages(g)[0] || null) : null;
}

// Прямоугольники картинок карточки (смещения от верха области картинок) и общая высота.
// Не загруженная картинка занимает место по пропорции 0.55, пока не придёт.
function cardImageRects(a, natural) {
    const W = cardImageW(a);
    const size = (url, w) => {
        const img = getImage(url);
        if (img && img.complete && img.naturalWidth > 0) return { img, h: w * (img.naturalHeight / img.naturalWidth) };
        if (url && img && !img.complete && !img._failed) return { img: null, h: w * 0.55 };
        return { img: null, h: 0 };
    };
    const main = cardImages(a);
    const glyph = cardBrainGlyphUrl(a);
    const rects = [];
    const right = glyph && a.brainImgPos === 'right' && main.length > 0;
    const colW = right ? W / 2 : W;
    let y = 0;
    for (const url of main) {
        const r = size(url, colW);
        if (r.img) rects.push({ img: r.img, x: 0, y, w: colW, h: r.h });
        y += r.h;
    }
    if (glyph) {
        if (right) {
            const r = size(glyph, colW);
            if (r.img) rects.push({ img: r.img, x: colW, y: 0, w: colW, h: r.h, glyph: true });
            y = Math.max(y, r.h);
        } else {
            const r = size(glyph, W);
            if (r.img) rects.push({ img: r.img, x: 0, y, w: W, h: r.h, glyph: true });
            y += r.h;
        }
    }
    // размер карточки задан вручную — область картинок сжата/растянута по высоте под него (a._imgK из calcHeight);
    // сама картинка рисуется в своей ячейке с собственной пропорцией (drawCardImage)
    const k = (!natural && a._imgK > 0) ? a._imgK : 1;
    if (k !== 1) for (const r of rects) { r.y *= k; r.h *= k; }
    return { rects, h: y * k };
}

// Картинка карточки — вписана в свою ячейку с сохранением пропорции, по центру
function drawCardImage(img, x, y, w, h) {
    const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

const CARD_IMG_MIN_H = 30;   // наименьшая высота области картинок карточки при ручном размере

function calcHeight(a) {
    perfStat.calc++;
    if (isThemeCard(a)) {
        calcThemeHeight(a);
        return;
    }
    const padding = 10;
    const footerOffset = 24;
    const headerHeight = 5;

    const isStory = isStoryCard(a);
    const baseFont = cardStyle.nameFont - (a.level === 1 ? 0 : a.level === 2 ? 2 : 4);
    const fontSize = isStory ? STORY_MEAN_FONT : baseFont;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!(a.w > 0)) a.w = isStory ? STORY_W : CARD_W;
    // прежняя стандартная ширина — новая (заданную вручную не трогаем)
    else if (!isStory && (a.w === OLD_CARD_W || a.w === CARD_STYLE_DEFAULT.cardW)) a.w = CARD_W;
    else if (isStory && (a.w === OLD_STORY_W || a.w === CARD_STYLE_DEFAULT.storyW)) a.w = STORY_W;
    a.w = Math.max(isStory ? STORY_MIN_W : 120, a.w);
    const maxWidth = a.w - padding * 2;
    const mark = cardBrainColor(a);
    const textW = Math.max(40, maxWidth - (mark ? brainDotGap(a) : 0));
    let layout;
    if (isStory) {
        ctx.font = STORY_TITLE_CSS;
        const title = (a.topic || '').trim();
        a._storyTitleLines = title ? wrapText(ctx, title, textW) : [];
        a._titleLineH = STORY_TITLE_LH;
        ctx.font = STORY_MEAN_FONT + 'px Segoe UI';
        const mean = (a.meaning || '').trim();
        a._storyMeanLines = mean ? wrapText(ctx, mean, textW) : [];
        a._meanLineH = STORY_MEAN_LH;
        const prims = a.showPrims ? storyPrimText(a) : '';
        ctx.font = STORY_PRIM_FONT + 'px Segoe UI';
        a._storyPrimLines = prims ? wrapText(ctx, prims, textW) : [];
        a._storyStepLines = storyStepLines(a, textW);
        layout = { full: '', trStart: 0, mStart: -1, lines: [] };
    } else {
        // карточка имени — как история: «имя (перевод)» строкой названия, смысл без скобок — строкой смысла
        const lv = a.level === 1 ? 0 : a.level === 2 ? 2 : 4;
        const titleFont = cardStyle.nameFont - lv, meanFont = cardStyle.nameMeanFont - lv;
        const name = (a.topic || '').trim();
        const tr = (a.isName && a.translate) ? String(a.translate).trim() : '';
        const titleText = name + (tr ? ' (' + tr + ')' : '');
        ctx.font = titleFont + 'px Segoe UI';
        a._nameTitleLines = titleText ? wrapWithOffsets(ctx, titleText, textW) : [];
        a._nameTitleLen = name.length;
        a._nameTitleFont = titleFont;
        a._titleLineH = Math.ceil(titleFont * 1.35);
        ctx.font = meanFont + 'px Segoe UI';
        const mean = (a.isName && a.meaning) ? String(a.meaning).trim() : '';
        a._storyTitleLines = a._nameTitleLines.map(l => l.text);
        a._storyMeanLines = mean ? wrapText(ctx, mean, textW) : [];
        a._nameMeanFont = meanFont;
        a._meanLineH = Math.ceil(meanFont * 1.35);
        a._font = meanFont;
        a._nameFont = titleFont;
        layout = { full: '', trStart: 0, mStart: -1, lines: [] };
    }
    ctx.restore();

    const lineH = Math.ceil((isStory ? fontSize : fontSize + CARD_NAME_FONT_PLUS) * 1.35);
    a._layout = layout;
    a._lines = layout.lines.map(l => l.text);
    if (isStory) {
        a._font = fontSize;
        a._nameFont = fontSize + CARD_NAME_FONT_PLUS;
        a._nameTitleLines = null;
    }
    a._titleBold = false;
    a._lineH = lineH;

    const imgs = cardImages(a);
    if (imgs.length) {
        if (!a.imgName) a.imgName = imgs[0];
        a.imgNames = imgs;
    }
    const natImageH = cardImageRects(a, true).h;
    let imageHeight = natImageH;
    a._imgK = 1;
    a._imageHeight = imageHeight;

    buildMeaningRects(ctx, a);

    // текст истории и описание имени — свои шрифты
    const noteFont = isStory ? cardStyle.storyNoteFont
        : Math.max(9, cardStyle.noteFont - (a.level === 1 ? 0 : a.level === 2 ? 2 : 3));
    const noteText = (a.note || '').trim() ? a.note : '';
    let noteLines = [];
    if (noteText) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = noteFont + 'px Segoe UI';
        noteLines = layoutNoteLines(ctx, noteWithAttrMeanings(a, a.note), maxWidth);
        ctx.restore();
    }
    a._noteAllLines = noteLines;
    a._noteLines = noteVisibleLines(a);
    a._noteFont = noteFont;
    a._noteLineH = Math.ceil(noteFont * 1.35);
    buildNoteRects(a);

    const titleH = storyHeadHeight(a);
    const vis = noteVisibleLines(a);
    const noteGap = (titleH > 0 && vis.length) ? 6 : 0;
    const toggleH = noteHasMore(a) ? a._noteLineH : 0;
    const noteH = vis.length * a._noteLineH + toggleH;

    // высота задана вручную — картинка не диктует пропорцию карточки: область картинок занимает остаток высоты
    if (natImageH > 0 && a.hUser > 0) {
        const restH = headerHeight + titleH + noteGap + noteH + padding * 2 + footerOffset;
        imageHeight = Math.max(CARD_IMG_MIN_H, a.hUser - restH);
        a._imgK = imageHeight / natImageH;
        a._imageHeight = imageHeight;
        buildMeaningRects(ctx, a);
        buildNoteRects(a);
    }

    const contentH = headerHeight + imageHeight + titleH + noteGap + noteH + padding * 2 + footerOffset;
    a.h = Math.max(contentH, a.hUser || 0);
    if (imageHeight > 0) a.h = Math.max(a.h, headerHeight + imageHeight + footerOffset + padding);
}

// ===============================
// COLORS (BY sourceId)
// ===============================
// Цвет темы Мозга — по её номеру в тексте вкладки: тон плавно едет вдоль
// рассказа, соседние темы — соседние оттенки. Круг проходится не целиком
// (300° из 360), поэтому первая и последняя темы остаются различимыми, а
// одинаковых цветов нет совсем (раньше шесть тонов шли по кругу, и каждая
// седьмая тема в точности повторяла первую). Цвета зависят от числа тем:
// добавление темы перекрашивает всю последовательность.
const BRAIN_HUE_START = 12;
const BRAIN_HUE_SPAN = 300;

function brainHue(i) {
    const n = Math.max(1, brainColorCount);
    const step = n > 1 ? BRAIN_HUE_SPAN / (n - 1) : 0;
    return (BRAIN_HUE_START + i * step) % 360;
}

let brainColorMap = {};
let brainColorCount = 0;

// Иллюстрации стадий («картинка мозг») — карточки Мозга с картинкой SVG: отдельный ряд на графе Мозг и своя
// цветовая маркировка (приглушённые оттенки); в общую шкалу тем не входят — их добавление тем не перекрашивает
let glyphColorMap = {};
let glyphColorCount = 0;

function isBrainGlyph(a) {
    if (!a || a.topicType !== 'BRAIN') return false;
    const src = String(a.imgName || (Array.isArray(a.imgNames) && a.imgNames[0]) || '');
    return /\.svg(\?|$)/i.test(src);
}

function brainGlyphs() {
    return state.anchors.filter(isBrainGlyph).sort((a, b) => (a.seq || 0) - (b.seq || 0));
}

function buildBrainColorMap() {
    const brainAnchors = state.anchors.filter(a => a.topicType === 'BRAIN' && a.sourceId && !isBrainGlyph(a));
    brainAnchors.sort((a, b) => (a.seq || 0) - (b.seq || 0));
    brainColorMap = {};
    brainAnchors.forEach((a, i) => { brainColorMap[a.sourceId] = i; });
    brainColorCount = brainAnchors.length;
    glyphColorMap = {};
    const gl = brainGlyphs();
    gl.forEach((a, i) => { glyphColorMap[a.sourceId] = i; });
    glyphColorCount = gl.length;
}

function getColorByLocation(sourceId, level) {
    if (sourceId in glyphColorMap) {
        const n = Math.max(1, glyphColorCount);
        const hue = (185 + glyphColorMap[sourceId] * (n > 1 ? 160 / (n - 1) : 0)) % 360;
        return `hsl(${hue}, 32%, 60%)`;
    }
    if (!(sourceId in brainColorMap)) return null;
    const i = brainColorMap[sourceId];
    const hue = brainHue(i);
    const group = Math.floor((level - 1) / 2);
    let saturation = 85;
    let lightness = level % 2 === 1 ? 55 - group * 5 : 35 - group * 5;
    if (level % 2 === 0) saturation = 60;
    lightness = Math.max(lightness, 20);
    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

// Порядок — как на странице Мозг (seq = sequenceIndex), а не по алфавиту:
// список для связи читается так же, как сам текст Мозга.
function brainObjectList() {
    return state.anchors
        .filter(a => a && a.topicType === 'BRAIN' && a.sourceId)
        .slice()
        .sort((a, b) => (a.seq || 0) - (b.seq || 0) ||
            String(cardTitleText(a) || '').localeCompare(String(cardTitleText(b) || ''), 'ru'));
}

function linkedBrainId(a) {
    if (!a) return null;
    if (a.topicType === 'BRAIN' && a.sourceId) return a.sourceId;
    if (a.brain && brainColorMap[a.brain] !== undefined) return a.brain;
    return null;
}

function linkedBrainCard(a) {
    const id = linkedBrainId(a);
    if (!id) return null;
    return state.anchors.find(x => x.sourceId === id || x.id === id) || null;
}

function cardBrainColor(a) {
    const id = linkedBrainId(a);
    if (!id) return null;
    const card = linkedBrainCard(a);
    return getColorByLocation(id, (card && card.level) || a.level || 1);
}

function canUnlinkBrain(a) {
    return !!(a && a.topicType !== 'BRAIN' && a.brain);
}

function groupMetaOf(gName) {
    return (gName && groupMeta[gName]) ? groupMeta[gName] : {};
}

function groupLinkedBrainId(gName) {
    const meta = groupMetaOf(gName);
    const b = meta.brain || meta.Brain;
    if (b && brainColorMap[b] !== undefined) return b;
    const info = groupTitleInfo(gName);
    if (info.kind === 'brain' && info.titleAnchor && info.titleAnchor.sourceId) {
        return info.titleAnchor.sourceId;
    }
    return null;
}

function groupBrainColor(gName) {
    const id = groupLinkedBrainId(gName);
    if (!id) return null;
    const card = state.anchors.find(x => x.sourceId === id || x.id === id);
    return getColorByLocation(id, (card && card.level) || 1);
}

function setGroupBrain(gName, brainId) {
    if (!gName) return;
    const prev = groupMetaOf(gName);
    groupMeta[gName] = {
        name: prev.name || prev.Name || '',
        meaning: prev.meaning || prev.Meaning || '',
        brain: brainId || '',
        cleared: !!(prev.cleared || prev.Cleared)
    };
}

function brainDotR(a) {
    return isStoryCard(a) ? 14 : 11;
}

function brainDotGap(a) {
    return brainDotR(a) * 2 + 8;
}

function drawBrainDotAt(cx, cy, r, color, hover) {
    if (!color) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (hover) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
    }
    ctx.restore();
}

function brainDotHit(a, wx, wy) {
    if (!a || !a._brainDot) return false;
    const p = worldToNodeLocal(a, wx, wy);
    const d = a._brainDot;
    const dx = p.x - d.x, dy = p.y - d.y;
    return dx * dx + dy * dy <= (d.r + 3) * (d.r + 3);
}

function hitGroupBrainDot(sx, sy) {
    const p = screenToWorld(sx, sy);
    for (let i = groupBrainDots.length - 1; i >= 0; i--) {
        const d = groupBrainDots[i];
        const dx = p.x - d.x, dy = p.y - d.y;
        if (dx * dx + dy * dy <= (d.r + 3) * (d.r + 3)) return d;
    }
    return null;
}

function openBrainInfo(brainId) {
    if (!brainId) return;
    const card = state.anchors.find(x => x.sourceId === brainId || x.id === brainId);
    if (card) showBrainPreviewDialog(card);
}

function applyBrainLink(target, brainId) {
    if (!target || !brainId) return;
    if (target.kind === 'group') {
        setGroupBrain(target.gName, brainId);
    } else if (target.card) {
        if (target.card.topicType === 'BRAIN') return;
        target.card.brain = brainId;
    }
    state.isDirty = true;
    exportState();
    render();
}

// ===============================
// CONNECT (Brain)
// ===============================
let brainIdCounter = 1;
function generateBrainId() { return 'BF_' + (brainIdCounter++); }

function connect(source, target) {
    if (source === target) return;
    if (!target.brain) {
        const id = generateBrainId();
        state.brainFragments[id] = { id };
        target.brain = id;
    }
    if (source.brain === target.brain) return;
    source.brain = target.brain;
    state.isDirty = true;
}

// ===============================
// RELATIONS
// ===============================
let relIdCounter = 1;
let graphDataReady = false;

function generateRelId() {
    let id;
    do {
        id = 'REL_' + (relIdCounter++);
    } while (state.relations.some(r => r.id === id));
    return id;
}

function adoptRelIdCounter(relations) {
    let maxN = 0;
    (relations || []).forEach(r => {
        const m = String(r && r.id || '').match(/^REL_(\d+)/);
        if (m) maxN = Math.max(maxN, parseInt(m[1], 10));
    });
    relIdCounter = maxN + 1;
}

function addRelation(fromId, toId, type) {
    const exists = state.relations.find(r =>
        !r.toGroup && r.fromId === fromId && r.toId === toId && r.type === type
    );
    if (exists) return;
    // «Родил» + «Супруги» у одной пары — одна связь «Родил и супруги» (направление — от родителя)
    const pairRel = (t) => state.relations.find(r => !r.toGroup && r.type === t &&
        ((r.fromId === fromId && r.toId === toId) || (r.fromId === toId && r.toId === fromId)));
    if (type === 'parent' || type === 'spouse') {
        const both = pairRel('parentSpouse');
        if (both && (type === 'spouse' || both.fromId === fromId)) return;
        const other = pairRel(type === 'parent' ? 'spouse' : 'parent');
        if (other) {
            state.relations = state.relations.filter(r => r !== other);
            const [f, t] = type === 'parent' ? [fromId, toId] : [other.fromId, other.toId];
            state.relations.push({ id: generateRelId(), fromId: f, toId: t, type: 'parentSpouse', toGroup: false });
            state.isDirty = true;
            exportState();
            return;
        }
    }
    state.relations.push({ id: generateRelId(), fromId, toId, type, toGroup: false });
    state.isDirty = true;
    exportState();
}

function addGroupRelation(fromId, groupKey, type) {
    const exists = state.relations.find(r =>
        r.toGroup && r.fromId === fromId && r.toId === groupKey && r.type === type
    );
    if (exists) return;
    state.relations.push({
        id: generateRelId(),
        fromId,
        toId: groupKey,
        type,
        toGroup: true
    });
    state.isDirty = true;
    exportState();
}

function removeRelation(relId) {
    state.relations = state.relations.filter(r => r.id !== relId);
    state.isDirty = true;
    exportState();
}

function retargetGroupRelations(oldKey, newKey) {
    if (!oldKey || oldKey === newKey) return;
    state.relations.forEach(r => {
        if (r.toGroup && r.toId === oldKey) r.toId = newKey;
    });
}

// Выравнивание выделенных карточек по общей рамке выделения
function alignSelection(mode) {
    const cards = selection.filter(a => state.anchors.indexOf(a) >= 0);
    if (cards.length < 2) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    cards.forEach(a => {
        minX = Math.min(minX, a.x);
        minY = Math.min(minY, a.y);
        maxX = Math.max(maxX, a.x + nodeW(a));
        maxY = Math.max(maxY, a.y + nodeH(a));
    });
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    cards.forEach(a => {
        if (mode === 'top') a.y = minY;
        else if (mode === 'left') a.x = minX;
        else if (mode === 'hcenter') a.x = cx - nodeW(a) / 2;
        else if (mode === 'vmiddle') a.y = cy - nodeH(a) / 2;
    });
    state.isDirty = true;
    exportState();
}

function groupCardsTogether(cards) {
    const list = (cards || []).filter(a => a && cardMatchesFilter(a));
    if (list.length < 2) return;
    const named = list.find(a => a.groupName);
    const gName = (named && named.groupName) || list[0].id;
    const seen = {};
    list.forEach(a => {
        const old = a.groupName;
        if (old && old !== gName) {
            const oldKey = old + '|' + (a.topicType || '');
            const newKey = gName + '|' + (a.topicType || '');
            if (!seen[oldKey]) {
                seen[oldKey] = true;
                retargetGroupRelations(oldKey, newKey);
            }
        }
        a.groupName = gName;
    });
    state.isDirty = true;
    exportState();
}

function normalizeRelations(relations) {
    if (!Array.isArray(relations)) return [];
    const list = relations.filter(r => r && r.fromId && r.toId && r.type).map(r => ({
        id: r.id || '',
        fromId: r.fromId,
        toId: r.toId,
        type: r.type,
        toGroup: !!r.toGroup
    }));
    adoptRelIdCounter(list);
    const seen = new Set();
    list.forEach(r => {
        if (!r.id || seen.has(r.id)) r.id = generateRelId();
        seen.add(r.id);
    });
    return list;
}

function normalizeSpaces(spaces) {
    if (!Array.isArray(spaces)) return [];
    return spaces.map(s => ({
        id: s.id || ('SPACE-' + Math.random().toString(36).slice(2, 8)),
        x: s.x ?? 0,
        y: s.y ?? 0,
        w: Math.max(120, s.w ?? 520),
        h: Math.max(80, s.h ?? 360),
        title: s.title || '',
        topicType: s.topicType || 'ALL',
        img: s.img || null,                                        // фон: файл в папке картинок графа
        imgOpacity: isSpaceOpacity(s.imgOpacity) ? s.imgOpacity : SPACE_IMG_OPACITY
    }));
}

function nodeCenter(a) {
    return { x: a.x + nodeW(a) / 2, y: a.y + nodeH(a) / 2 };
}

function rectBorderPoint(rect, targetX, targetY) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const dx = targetX - cx;
    const dy = targetY - cy;
    if (dx === 0 && dy === 0) return { x: cx, y: cy };

    const angle = Math.atan2(dy, dx);
    const scaleX = Math.abs((rect.w / 2) / Math.cos(angle));
    const scaleY = Math.abs((rect.h / 2) / Math.sin(angle));
    const scale = Math.min(scaleX, scaleY);
    return { x: cx + Math.cos(angle) * scale, y: cy + Math.sin(angle) * scale };
}

function nodeBorderPoint(a, targetX, targetY) {
    return rectBorderPoint(
        { x: a.x, y: a.y, w: nodeW(a), h: nodeH(a) },
        targetX,
        targetY
    );
}

// ===============================
// GROUPS
// ===============================
const GROUP_PADDING = 18;

// Карточки темы Мозг собираются из текста вкладки Мозг: правка в графе легла бы
// только в anchors.json и разошлась бы с текстом при первом же сохранении вкладки.
// Поэтому текст, описание и картинка у них правятся только во вкладке Мозг.
function isBrainSourceCard(a) {
    return !!a && a.topicType === 'BRAIN';
}

function isStoryCard(a) {
    if (!a || a.isName || a.isTheme) return false;
    if (a.isStory) return true;
    if (a.sourceId && String(a.sourceId).indexOf('BRAIN-S-') === 0) return true;
    return a.topicType !== 'BRAIN';
}

function groupKey(a) {
    return (a.groupName || '') + '|' + (a.topicType || '');
}

function getGroupMap() {
    // Ключ: groupName|topicType — разные темы с одним именем блока остаются отдельными подложками.
    // Карточки истории (STORY) входят в блок с тем же groupName, независимо от темы персонажей.
    const map = {};
    const stories = [];
    for (const a of state.anchors) {
        if (!cardMatchesFilter(a)) continue;
        if (!a.groupName) continue;
        if (isStoryCard(a)) {
            stories.push(a);
            continue;
        }
        const key = groupKey(a);
        if (!map[key]) map[key] = { gName: a.groupName, topicType: a.topicType, anchors: [] };
        map[key].anchors.push(a);
    }
    for (const s of stories) {
        const matches = Object.keys(map).filter(k => map[k].gName === s.groupName);
        if (matches.length > 0) {
            for (const k of matches) map[k].anchors.push(s);
        } else {
            const key = groupKey(s);
            if (!map[key]) map[key] = { gName: s.groupName, topicType: s.topicType, anchors: [] };
            map[key].anchors.push(s);
        }
    }
    // только группы из 2+ карточек
    for (const k of Object.keys(map)) {
        if (map[k].anchors.length < 2) delete map[k];
    }
    return map;
}

function groupOfCard(card) {
    if (!card || !card.groupName) return null;
    const map = getGroupMap();
    for (const grp of Object.values(map)) {
        if (grp.anchors.includes(card)) return grp;
    }
    return null;
}

// Текст заголовка блока: карточка BRAIN (groupName = её sourceId) либо своё имя (строка, не id карточки)
function groupTitleInfo(gName) {
    if (!gName) return { text: '', kind: 'none' };
    const titleA = anchorBySid(gName);
    if (titleA && titleA.topicType === 'BRAIN') {
        return { text: titleA.topic || '', kind: 'brain', titleAnchor: titleA };
    }
    if (!titleA) {
        return { text: gName, kind: 'custom' };
    }
    return { text: '', kind: 'none' };
}

function groupDisplay(gName) {
    const info = groupTitleInfo(gName);
    const meta = (gName && groupMeta[gName]) ? groupMeta[gName] : {};
    let name = String(meta.name || meta.Name || '').trim();
    let meaning = String(meta.meaning || meta.Meaning || '').trim();
    if (!name && !meaning && !(meta.cleared || meta.Cleared)) {
        meaning = (info.text || '').trim();
    }
    return {
        name,
        meaning,
        kind: info.kind,
        titleAnchor: info.titleAnchor || null,
        hasText: !!(name || meaning)
    };
}

function worldRectFullyOnScreen(x, y, w, h) {
    const sx = x * view.scale + view.offsetX;
    const sy = y * view.scale + view.offsetY;
    const ex = sx + w * view.scale;
    const ey = sy + h * view.scale;
    const pad = 1;
    return sx >= -pad && sy >= -pad && ex <= window.innerWidth + pad && ey <= window.innerHeight + pad;
}

function groupPadFullyOnScreen(grp) {
    if (!grp || !grp.anchors || !grp.anchors.length) return false;
    const t = calcGroupTitle(grp.gName, grp.anchors);
    const b = groupBounds(grp.anchors, t ? t.blockH : 0);
    return worldRectFullyOnScreen(b.x, b.y, b.w, b.h);
}

function spaceFullyOnScreen(s) {
    if (!s) return false;
    return worldRectFullyOnScreen(s.x, s.y, s.w, s.h);
}

function groupBounds(anchors, extraTop = 0) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const a of anchors) {
        minX = Math.min(minX, a.x);
        minY = Math.min(minY, a.y);
        maxX = Math.max(maxX, a.x + nodeW(a));
        maxY = Math.max(maxY, a.y + nodeH(a));
    }
    return {
        x: minX - GROUP_PADDING,
        y: minY - GROUP_PADDING - extraTop,
        w: maxX - minX + GROUP_PADDING * 2,
        h: maxY - minY + GROUP_PADDING * 2 + extraTop
    };
}

// Общие параметры заголовков блоков
// шрифт заголовка группы — из панели «Вид» (groupFont)
const GROUP_TITLE = {
    get fontSize() { return cardStyle.groupFont || 30; },
    get lineH() { return Math.ceil((cardStyle.groupFont || 30) * 1.35); },
    padX: 10,
    padY: 8,
    colorBar: 5
};

// Шрифт названия группы: под ним смысл — чуть мельче заголовка светло-серым; смысла нет — название и есть заголовок
// (полужирный); размер заголовка — groupFont из панели «Вид»
function groupNameFont(hasMeaning) {
    const sub = Math.round(GROUP_TITLE.fontSize * 26 / 30);
    return hasMeaning
        ? { size: sub, css: sub + 'px Segoe UI', color: '#c4c4cc' }
        : { size: GROUP_TITLE.fontSize, css: '600 ' + GROUP_TITLE.fontSize + 'px Segoe UI', color: '#f0f0f0' };
}

// Вычислить заголовочный блок для группы
function calcGroupTitle(gName, anchors) {
    const d = groupDisplay(gName);
    if (!d.hasText) return null;

    const b0 = groupBounds(anchors, 0);
    const maxW = Math.max(20, b0.w - GROUP_TITLE.padX * 2);
    // Название группы: со смыслом под ним — крупным вторым планом, без смысла — во всю величину заголовка
    const nameFont = groupNameFont(!!d.meaning);
    const nameLh = Math.ceil(nameFont.size * 1.35);
    const meanLh = GROUP_TITLE.lineH;

    const color = groupBrainColor(gName);
    const gDotGap = color ? (14 * 2 + 8) : 0;
    const textW = Math.max(20, maxW - gDotGap);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = nameFont.css;
    const nameLines = d.name ? wrapText(ctx, d.name, textW) : [];
    ctx.font = GROUP_TITLE.fontSize + 'px Segoe UI';
    const meanLines = d.meaning ? wrapText(ctx, d.meaning, textW) : [];
    ctx.restore();

    const gap = (nameLines.length && meanLines.length) ? 4 : 0;
    const blockH = GROUP_TITLE.padY * 2 +
        nameLines.length * nameLh + gap + meanLines.length * meanLh;

    return {
        titleAnchor: d.titleAnchor || null,
        nameFont,
        nameLines,
        meanLines,
        nameLh,
        meanLh,
        lines: meanLines.length ? meanLines : nameLines,
        blockH,
        color
    };
}

// Проход 1: рисуем только фон подложки + цветную полоску
function drawGroupBGs() {
    const map = getGroupMap();
    for (const [, grp] of Object.entries(map)) {
        const { gName, anchors } = grp;
        const t = calcGroupTitle(gName, anchors);
        const b = groupBounds(anchors, t ? t.blockH : 0);

        // Фон
        ctx.save();
        ctx.fillStyle = 'rgba(69, 69, 79, 0.94)';
        roundRect(ctx, b.x, b.y, b.w, b.h, 14);
        ctx.fill();
        ctx.restore();

    }

    const hiGroups = highlightDestGroups();
    for (const g of hiGroups) {
        const t = calcGroupTitle(g.gName, g.anchors);
        const b = groupBounds(g.anchors, t ? t.blockH : 0);
        ctx.save();
        ctx.strokeStyle = '#ff3b3b';
        ctx.lineWidth = 2.5 / Math.max(0.4, view.scale);
        roundRect(ctx, b.x, b.y, b.w, b.h, 14);
        ctx.stroke();
        ctx.restore();
    }
}

// Проход 2: рисуем заголовки поверх карточек
function drawGroupTitles() {
    const map = getGroupMap();
    groupBrainDots = [];
    for (const [, grp] of Object.entries(map)) {
        const { gName, anchors } = grp;
        const t = calcGroupTitle(gName, anchors);
        if (!t) continue;
        const b = groupBounds(anchors, t.blockH);

        const { padX, padY } = GROUP_TITLE;

        ctx.save();
        roundRect(ctx, b.x, b.y, b.w, b.h, 14);
        ctx.clip();
        ctx.fillStyle = 'rgba(50, 50, 58, 0.96)';
        ctx.fillRect(b.x, b.y, b.w, t.blockH);
        ctx.restore();

        const nameLines = t.nameLines || [];
        const meanLines = t.meanLines || [];
        const color = t.color;
        const dotR = 14;
        const dotGap = color ? (dotR * 2 + 8) : 0;
        const brainId = groupLinkedBrainId(gName);
        const hover = !!(hoverBrainDot && hoverBrainDot.group && hoverBrainDot.gName === gName);
        const textX0 = b.x + padX + (color ? dotGap : 0);

        ctx.save();
        ctx.textBaseline = 'top';
        let ty = b.y + padY;
        if (color && (nameLines.length || meanLines.length)) {
            const firstH = nameLines.length ? (t.nameLh || 27) : (t.meanLh || GROUP_TITLE.lineH);
            const cx = b.x + padX + dotR;
            const cy = ty + firstH * 0.48;
            drawBrainDotAt(cx, cy, dotR, color, hover);
            if (brainId) groupBrainDots.push({ x: cx, y: cy, r: dotR, brainId: brainId, gName: gName });
        }
        const nf = t.nameFont || groupNameFont(meanLines.length > 0);
        ctx.font = nf.css;
        ctx.fillStyle = nf.color;
        for (const line of nameLines) {
            ctx.fillText(line, textX0, ty);
            ty += t.nameLh || 27;
        }
        if (nameLines.length && meanLines.length) ty += 4;
        ctx.font = GROUP_TITLE.fontSize + 'px Segoe UI';
        ctx.fillStyle = '#fff';
        for (const line of meanLines) {
            ctx.fillText(line, textX0, ty);
            ty += t.meanLh || GROUP_TITLE.lineH;
        }
        ctx.restore();
    }
}

// Оставляем для обратной совместимости
function drawGroups() { drawGroupBGs(); }

// ===============================
// SPACE (явная подложка)
// ===============================
const SPACE_FILL = 'rgba(61, 61, 71, 0.84)';
const SPACE_TITLE_FILL = 'rgba(48, 48, 56, 0.86)';
const SPACE_STROKE = 'rgba(87, 87, 99, 0.55)';
// шрифт заголовка подложки — из панели «Вид» (spaceFont)
const SPACE_TITLE = {
    get fontSize() { return cardStyle.spaceFont; },
    get lineH() { return Math.ceil(cardStyle.spaceFont * 1.35); },
    padX: GROUP_TITLE.padX,
    padY: GROUP_TITLE.padY
};
const SPACE_MIN_W = 160;
const SPACE_MIN_H = 100;

// Название подложки переносится по её ширине; полоса названия — на все строки. Строки запоминаются по названию,
// ширине и шрифту (пересчёт — только когда что-то из них изменилось)
function spaceTitleLines(s) {
    if (!s || !s.title) return [];
    const w = Math.max(40, s.w - SPACE_TITLE.padX * 2);
    const key = s.title + '|' + Math.round(w) + '|' + SPACE_TITLE.fontSize;
    if (s._titleKey === key && s._titleLines) return s._titleLines;
    ctx.save();
    ctx.font = 'bold ' + SPACE_TITLE.fontSize + 'px Segoe UI';
    const lines = [];
    for (const para of String(s.title).split('\n')) lines.push(...(para.trim() ? wrapText(ctx, para, w) : ['']));
    ctx.restore();
    s._titleKey = key;
    s._titleLines = lines.length ? lines : [''];
    return s._titleLines;
}
function spaceTitleBarH(s) {
    return s && s.title ? SPACE_TITLE.padY * 2 + SPACE_TITLE.lineH * spaceTitleLines(s).length : 0;
}

let hoverSpace = null;
let dragSpace = null;
let resizeSpace = null;
let spaceBtnHover = false;

// Только что созданная подложка: рисуется поверх карточек и обведена красным,
// пока не щёлкнут мимо неё — чтобы сразу было видно, где она появилась.
let newSpace = null;
const SPACE_NEW_STROKE = '#e03131';

function spaceMatchesFilter(s) {
    if (!s) return false;
    if (!displayFilter || displayFilter === 'ALL') return true;
    return s.topicType === displayFilter;
}

function spaceHandleSize() {
    return Math.max(10, 12 / Math.max(0.25, view.scale));
}

function spaceEdgeBand() {
    return Math.max(8, 10 / Math.max(0.25, view.scale));
}

function spaceCorners(s) {
    return [
        { i: 0, x: s.x, y: s.y, cur: 'nwse-resize' },
        { i: 1, x: s.x + s.w, y: s.y, cur: 'nesw-resize' },
        { i: 2, x: s.x, y: s.y + s.h, cur: 'nesw-resize' },
        { i: 3, x: s.x + s.w, y: s.y + s.h, cur: 'nwse-resize' }
    ];
}

function findSpaceHandle(sx, sy) {
    const p = screenToWorld(sx, sy);
    const hs = spaceHandleSize();
    for (let i = state.spaces.length - 1; i >= 0; i--) {
        const s = state.spaces[i];
        if (!spaceMatchesFilter(s)) continue;
        for (const c of spaceCorners(s)) {
            if (Math.abs(p.x - c.x) <= hs && Math.abs(p.y - c.y) <= hs) {
                return { space: s, corner: c.i, cur: c.cur };
            }
        }
    }
    return null;
}

function pointOnSpaceEdge(s, p) {
    const band = spaceEdgeBand();
    if (p.x < s.x - band || p.x > s.x + s.w + band || p.y < s.y - band || p.y > s.y + s.h + band) return false;
    const nearL = Math.abs(p.x - s.x) <= band;
    const nearR = Math.abs(p.x - (s.x + s.w)) <= band;
    const nearT = Math.abs(p.y - s.y) <= band;
    const nearB = Math.abs(p.y - (s.y + s.h)) <= band;
    if (!(nearL || nearR || nearT || nearB)) return false;
    if (nearT && p.x > s.x + band && p.x < s.x + s.w - band) {
        const titleH = spaceTitleBarH(s);
        if (p.y >= s.y && p.y <= s.y + Math.max(titleH, band + 1)) return false;
    }
    if (nearL || nearR) return p.y >= s.y - band && p.y <= s.y + s.h + band;
    return p.x >= s.x - band && p.x <= s.x + s.w + band;
}

// Сторона края подложки под точкой: L | R | T | B (ближайшая)
function spaceEdgeSide(s, sx, sy) {
    const p = screenToWorld(sx, sy);
    const d = { L: Math.abs(p.x - s.x), R: Math.abs(p.x - (s.x + s.w)), T: Math.abs(p.y - s.y), B: Math.abs(p.y - (s.y + s.h)) };
    return Object.keys(d).reduce((a, b) => d[a] <= d[b] ? a : b);
}

function findSpaceEdge(sx, sy) {
    const p = screenToWorld(sx, sy);
    for (let i = state.spaces.length - 1; i >= 0; i--) {
        const s = state.spaces[i];
        if (!spaceMatchesFilter(s)) continue;
        if (pointOnSpaceEdge(s, p)) return s;
    }
    return null;
}

function findSpaceAt(sx, sy) {
    const p = screenToWorld(sx, sy);
    for (let i = state.spaces.length - 1; i >= 0; i--) {
        const s = state.spaces[i];
        if (!spaceMatchesFilter(s)) continue;
        if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) return s;
    }
    return null;
}

function itemsOnSpace(s) {
    const sameTopic = (t) => {
        if (!s.topicType || s.topicType === 'ALL') return true;
        return t === s.topicType;
    };
    const cards = state.anchors.filter(a => {
        if (!sameTopic(a.topicType)) return false;
        const cx = a.x + nodeW(a) / 2;
        const cy = a.y + nodeH(a) / 2;
        return cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h;
    });
    const z = state.spaces.indexOf(s);
    const nested = state.spaces.filter(o => {
        if (o === s) return false;
        if (!sameTopic(o.topicType)) return false;
        if (state.spaces.indexOf(o) <= z) return false;
        return spacesOverlap(s, o);
    });
    return { cards, nested };
}

function collectSpaceDragItems(s) {
    const pack = spacePack(s);
    const nested = pack.filter(o => o !== s);
    const seen = {};
    const cards = [];
    const addCards = (sp) => {
        itemsOnSpace(sp).cards.forEach(a => {
            const id = a.id || a.sourceId;
            if (seen[id]) return;
            seen[id] = true;
            cards.push(a);
        });
    };
    pack.forEach(addCards);
    // Подписи, чей левый верхний угол лежит на подложке, едут вместе с ней — только подписи темы
    // подложки (как карточки в itemsOnSpace): иначе в режиме «все темы» подпись иврита, оказавшаяся
    // над греческой подложкой, уезжала вместе с ней в мифы
    const sameTopic = (sp, t) => !sp.topicType || sp.topicType === 'ALL' || t === sp.topicType;
    const labels = state.labels.filter(l => labelMatchesFilter(l) &&
        pack.some(sp => sameTopic(sp, l.topicType) &&
            l.x >= sp.x && l.x <= sp.x + sp.w && l.y >= sp.y && l.y <= sp.y + sp.h));
    return { cards, nested, labels };
}

// Сюжет подложки для анализа ИИ: карточки на ней (как при переносе подложки), связи между ними и с их блоками,
// блоки и подписи. Программа добавляет промты, примитивы темы и «Мозг» и открывает раздел «Анализ» вкладки «ИИ».
function sendSpaceAnalysis(sp, mode) {
    if (!sp) return;
    sendItemsAnalysis(collectSpaceDragItems(sp),
        { spaceId: sp.id || '', title: sp.title || '', topicType: sp.topicType || '', x: sp.x, y: sp.y, w: sp.w, h: sp.h }, mode);
}

// Сюжет выделения для анализа ИИ: выделенные карточки, подписи и подложки (ПКМ по выделению — «Анализ», «Переосмысление»).
// Название — единственной выделенной подложки, иначе самой крупной выделенной подписи; тема — большинства карточек.
function sendSelectionAnalysis(mode) {
    const cards = selection.filter(a => a && state.anchors.includes(a));
    if (!cards.length) return;
    const topics = {};
    cards.forEach(a => { topics[a.topicType || ''] = (topics[a.topicType || ''] || 0) + 1; });
    const topicType = Object.keys(topics).sort((a, b) => topics[b] - topics[a])[0] || '';
    const bigLabel = [...selectedLabels].filter(l => String(l.text || '').trim()).sort((a, b) => (b.fontSize || 0) - (a.fontSize || 0))[0];
    const title = selectedSpaces.length === 1 && selectedSpaces[0].title ? selectedSpaces[0].title
        : bigLabel ? String(bigLabel.text).replace(/\s+/g, ' ').trim()
        : 'Выделенные карточки: ' + cards.length;
    // ключ уточнения — по составу выделения
    const ids = cards.map(a => a.sourceId || a.id).sort().join('|');
    let h = 0;
    for (let i = 0; i < ids.length; i++) h = (h * 31 + ids.charCodeAt(i)) | 0;
    const x0 = Math.min(...cards.map(a => a.x)), y0 = Math.min(...cards.map(a => a.y));
    const x1 = Math.max(...cards.map(a => a.x + nodeW(a))), y1 = Math.max(...cards.map(a => a.y + nodeH(a)));
    sendItemsAnalysis({ cards, labels: [...selectedLabels], nested: [...selectedSpaces] },
        { spaceId: 'sel:' + (h >>> 0).toString(36), title, topicType, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, mode);
}

function sendItemsAnalysis(items, meta, mode) {
    if (!window.chrome || !window.chrome.webview) return;
    const keyOf = {};
    const cards = items.cards.map(a => {
        const key = a.sourceId || a.id;
        if (a.id) keyOf[a.id] = key;
        if (a.sourceId) keyOf[a.sourceId] = key;
        return {
            id: key,
            // у истории из выделенного текста своего заголовка нет (cardTitleText дал бы вкладку-источник)
            title: isStoryCard(a) ? String(a.topic || '').trim() : cardTitleText(a),
            topicType: a.topicType || '',
            isName: !!a.isName,
            isStory: isStoryCard(a),
            isBrain: a.topicType === 'BRAIN',
            origName: a.origName || '',
            translate: a.translate || '',
            meaning: a.meaning || '',
            note: a.note || '',
            infoMd: a.infoMd || '',
            verseKey: a.verseKey || '',
            primRows: Array.isArray(a.primRows) ? a.primRows.map(r => Array.isArray(r) ? r.map(x => String(x == null ? '' : x)) : []) : [],
            primPick: (a.primPick && typeof a.primPick === 'object') ? a.primPick : {},
            // место на подложке: подистории — колонки под заголовками-подписями, слева направо
            x: a.x, y: a.y, w: nodeW(a), h: nodeH(a)
        };
    });
    const members = {};
    items.cards.forEach(a => {
        if (!a.groupName) return;
        (members[a.groupName] = members[a.groupName] || []).push(a.sourceId || a.id);
    });
    const groups = Object.keys(members).map(g => {
        const d = groupDisplay(g);
        return { name: g, title: [d.name, d.meaning].filter(Boolean).join(' — '), members: members[g] };
    });
    const relations = state.relations.filter(r => keyOf[r.fromId] && (r.toGroup ? !!members[r.toId] : !!keyOf[r.toId]))
        .map(r => {
            const t = relationTypes.find(x => x.key === r.type);
            return { fromId: keyOf[r.fromId], toId: r.toGroup ? r.toId : keyOf[r.toId], toGroup: !!r.toGroup, type: r.type, label: t ? t.label : r.type };
        });
    const labels = items.labels.map(l => String(l.text || '').trim()).filter(Boolean);
    const captions = items.labels.filter(l => String(l.text || '').trim())
        .map(l => ({ text: String(l.text).trim(), x: l.x, y: l.y, size: l.fontSize || 0 }));
    const nested = items.nested.map(s => ({ text: String(s.title || '').trim(), x: s.x + s.w / 2, y: s.y, size: 0 }));
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'spaceAnalysis',
        mode: mode === 'rethink' || mode === 'blind' || mode === 'estimate' ? mode : 'analysis',
        space: {
            spaceId: meta.spaceId || '', title: meta.title || '', topicType: meta.topicType || '',
            topicLabel: topicLabel(meta.topicType) || '', cards, relations, groups, labels, captions, nested,
            x: meta.x, y: meta.y, w: meta.w, h: meta.h
        }
    }));
}

function spacesOverlap(a, b) {
    if (!a || !b || a === b) return false;
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function overlappingSpaces(s) {
    if (!s) return [];
    return state.spaces.filter(o => o !== s && spaceMatchesFilter(o) && spacesOverlap(s, o));
}

function spacePack(s) {
    const pack = [s];
    const addNested = (sp) => {
        itemsOnSpace(sp).nested.forEach(o => {
            if (pack.indexOf(o) >= 0) return;
            pack.push(o);
            addNested(o);
        });
    };
    addNested(s);
    return pack;
}

function bringSpaceToFront(s) {
    if (!s) return;
    const pack = spacePack(s);
    state.spaces = state.spaces.filter(x => pack.indexOf(x) < 0).concat(pack);
}

function sendSpaceToBack(s) {
    if (!s) return;
    const pack = spacePack(s);
    state.spaces = pack.concat(state.spaces.filter(x => pack.indexOf(x) < 0));
}

function canRaiseSpace(s) {
    const i = state.spaces.indexOf(s);
    if (i < 0) return false;
    return overlappingSpaces(s).some(o => state.spaces.indexOf(o) > i);
}

function canLowerSpace(s) {
    const i = state.spaces.indexOf(s);
    if (i < 0) return false;
    return overlappingSpaces(s).some(o => state.spaces.indexOf(o) < i);
}

function getSpaceBtnRect() {
    const s = getStoryBtnRect();
    return { x: s.x, y: s.y + s.h + SAVE_BTN.gap, w: s.w, h: s.h };
}

function getSearchBtnRect() {
    const s = getLabelBtnRect();
    return { x: s.x, y: s.y + s.h + SAVE_BTN.gap, w: s.w, h: s.h };
}

function pointInSearchBtn(px, py) {
    return pointInRect(px, py, getSearchBtnRect());
}

function getThemeBtnRect() {
    const s = getSearchBtnRect();
    return { x: s.x, y: s.y + s.h + SAVE_BTN.gap, w: s.w, h: s.h };
}

// Кнопка «Вид» — под Theme (без Theme — на её месте)
function getViewBtnRect() {
    const b = themeBtnVisible() ? getThemeBtnRect() : getSearchBtnRect();
    return { x: b.x, y: b.y + b.h + SAVE_BTN.gap, w: b.w, h: b.h };
}
let viewBtnHover = false;
function pointInViewBtn(px, py) {
    return pointInRect(px, py, getViewBtnRect());
}

function themeBtnVisible() {
    return displayFilter === THEMES_KEY;
}

function pointInThemeBtn(px, py) {
    if (graphReadOnly) return false;
    return themeBtnVisible() && pointInRect(px, py, getThemeBtnRect());
}

let themeBtnHover = false;

function pointInSpaceBtn(px, py) {
    if (graphReadOnly) return false;
    return pointInRect(px, py, getSpaceBtnRect());
}

function createSpace() {
    if (graphReadOnly) return;
    let topicType = displayFilter;
    if (!topicType || topicType === 'ALL') {
        topicType = topicOfNearestVisibleCard() || 'STORY';
    }
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const w = 520;
    const h = 360;
    const s = {
        id: 'SPACE-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        x: c.x - w / 2,
        y: c.y - h / 2,
        w: w,
        h: h,
        title: '',
        topicType: topicType || 'STORY'
    };
    state.spaces.push(s);   // конец списка — самая верхняя подложка
    newSpace = s;
    state.isDirty = true;
    render();
    exportState();
}

// Фон подложки: картинка заполняет её целиком — масштаб по ширине или по высоте (что больше),
// по центру; выступающее за края не рисуется, сам файл не обрезан. Прозрачность — globalAlpha.
const SPACE_IMG_OPACITY = 0.6;                   // по умолчанию полупрозрачна, чтобы карточки читались
// число от 0 до 1 (null и пустое — «не задана»: в JS null >= 0 истинно, и без проверки типа фон стал бы прозрачным)
const isSpaceOpacity = (v) => typeof v === 'number' && v >= 0 && v <= 1;
const spaceImgOpacity = (s) => isSpaceOpacity(s.imgOpacity) ? s.imgOpacity : SPACE_IMG_OPACITY;
// Картинка фона готова к показу (загружена без ошибки)
function spaceImageReady(s) {
    if (!s.img) return null;
    const img = getImage(s.img);
    return (img && img.complete && !img._failed && img.naturalWidth) ? img : null;
}

// Фон готовится заранее (обрезка по подложке и полосе названия, скругление, прозрачность) в своей картинке
// под разрешение экрана; на кадре — одно простое копирование. Обрезка по скруглённой фигуре с прозрачностью
// на каждом кадре на большом холсте (экран с масштабом 2,75 — около 3800×2000 точек) останавливала экран.
// Разрешение подготовленной картинки — ступенями ×2 по ширине области на экране, не больше двух исходных.
// Размер подготовленной картинки ограничен и по каждой стороне, и по числу точек: высокая карта (4080×7668)
// давала холст около 4096×7700 — он не помещался в ускоренный холст, и каждый кадр масштабирования тормозил.
// Пересборка под новую ступень — не на каждом шаге колёсика, а когда масштаб перестал меняться (до этого
// рисуется прежняя ступень). При сильном приближении видимая часть берётся прямо из файла (drawSpaceImage).
const spaceImgCache = new WeakMap();
const SPACE_IMG_MAX_SIDE = 4096;
const SPACE_IMG_MAX_PX = 8e6;
const SPACE_IMG_REBUILD_MS = 200;

function spaceImageCanvas(s, img, barH, aw, ah) {
    // ступень — по полной плотности экрана: пониженная на время движения (motionTick) пересборки не вызывает
    const pxW = aw * view.scale * (window.devicePixelRatio || 1);
    let cap = Math.min(SPACE_IMG_MAX_SIDE, img.naturalWidth * 2, SPACE_IMG_MAX_SIDE * aw / ah,
        Math.sqrt(SPACE_IMG_MAX_PX * aw / ah));
    cap = Math.max(64, Math.floor(cap));
    const tw = Math.max(64, Math.min(cap, 2 ** Math.ceil(Math.log2(Math.max(1, pxW)))));
    const th = Math.max(1, Math.round(tw * ah / aw));
    const op = spaceImgOpacity(s);
    const base = img.src + '|' + aw + '|' + ah + '|' + barH + '|' + op;
    const key = base + '|' + tw;
    const hit = spaceImgCache.get(s);
    if (hit && hit.key === key) return hit.canvas;
    // та же картинка, другая ступень: пока масштаб меняется — прежняя, пересборка — после остановки
    if (hit && hit.base === base && !hit.due) {
        clearTimeout(hit.timer);
        hit.timer = setTimeout(() => { hit.due = true; render(); }, SPACE_IMG_REBUILD_MS);
        return hit.canvas;
    }
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    const g = c.getContext('2d');
    const u = tw / aw;                            // точек картинки на единицу мира
    g.save();
    g.scale(u, u);
    roundRect(g, 0, -barH, aw, ah + barH, 16);    // скруглённые углы подложки (её верх — над областью картинки)
    g.clip();
    const k = Math.max(aw / img.naturalWidth, ah / img.naturalHeight);
    const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
    g.globalAlpha = op;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (aw - dw) / 2, (ah - dh) / 2, dw, dh);
    g.restore();
    if (hit) clearTimeout(hit.timer);
    spaceImgCache.set(s, { key, base, canvas: c });
    return c;
}

function drawSpaceImage(s) {
    const img = spaceImageReady(s);
    if (!img) return;
    // область картинки — под полосой названия (без названия — вся подложка)
    const barH = spaceTitleBarH(s);
    const ax = s.x, ay = s.y + barH, aw = s.w, ah = Math.max(1, s.h - barH);
    const c = spaceImageCanvas(s, img, barH, aw, ah);
    // приближение больше подготовленной картинки — видимая часть прямо из файла, в полной чёткости
    if (aw * view.scale * dpr > c.width * 1.25 && drawSpaceImageVisible(s, img, ax, ay, aw, ah)) return;
    ctx.drawImage(c, ax, ay, aw, ah);
}

// Видимая на экране часть фона — из исходной картинки (масштаб «заполнить», как при подготовке); углы подложки
// скруглены обрезкой по её фигуре. Ничего не видно — false.
function drawSpaceImageVisible(s, img, ax, ay, aw, ah) {
    const vx0 = -view.offsetX / view.scale, vy0 = -view.offsetY / view.scale;
    const vx1 = vx0 + window.innerWidth / view.scale, vy1 = vy0 + window.innerHeight / view.scale;
    const x0 = Math.max(ax, vx0), y0 = Math.max(ay, vy0);
    const x1 = Math.min(ax + aw, vx1), y1 = Math.min(ay + ah, vy1);
    if (x1 <= x0 || y1 <= y0) return true;            // фон вне экрана — рисовать нечего
    const k = Math.max(aw / img.naturalWidth, ah / img.naturalHeight);
    const ix = ax + (aw - img.naturalWidth * k) / 2, iy = ay + (ah - img.naturalHeight * k) / 2;
    ctx.save();
    roundRect(ctx, s.x, s.y, s.w, s.h, 16);
    ctx.clip();
    ctx.globalAlpha = spaceImgOpacity(s);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (x0 - ix) / k, (y0 - iy) / k, (x1 - x0) / k, (y1 - y0) / k, x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
    return true;
}

function drawSpaceBody(s) {
    // своя серая заливка — только без картинки (или пока картинка не загрузилась / не открылась)
    if (!spaceImageReady(s)) {
        ctx.save();
        ctx.fillStyle = SPACE_FILL;
        roundRect(ctx, s.x, s.y, s.w, s.h, 16);
        ctx.fill();
        ctx.restore();
    }
    drawSpaceImage(s);
    ctx.save();
    roundRect(ctx, s.x, s.y, s.w, s.h, 16);
    ctx.strokeStyle = SPACE_STROKE;
    ctx.lineWidth = 1.5 / Math.max(0.4, view.scale);
    ctx.stroke();
    ctx.restore();
}

function drawSpaces() {
    for (const s of state.spaces) {
        if (!spaceMatchesFilter(s)) continue;
        drawSpaceBody(s);
        // подложка выделения — рамкой цвета выделения
        if (hasSelection() && selectedSpaces.includes(s)) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 170, 0, 0.7)';
            ctx.lineWidth = 2 / view.scale;
            ctx.setLineDash([8 / view.scale, 5 / view.scale]);
            roundRect(ctx, s.x, s.y, s.w, s.h, 16);
            ctx.stroke();
            ctx.restore();
        }
    }
    drawNewSpaceFrame();
}

function drawSpaceTitle(s) {
    ctx.save();
    ctx.textBaseline = 'top';
    if (s.title) {
        const barH = spaceTitleBarH(s);
        ctx.save();
        roundRect(ctx, s.x, s.y, s.w, s.h, 16);
        ctx.clip();
        ctx.fillStyle = SPACE_TITLE_FILL;
        ctx.fillRect(s.x, s.y, s.w, barH);
        ctx.restore();
        ctx.font = 'bold ' + SPACE_TITLE.fontSize + 'px Segoe UI';
        ctx.fillStyle = '#dddddd';
        spaceTitleLines(s).forEach((line, i) =>
            ctx.fillText(line, s.x + SPACE_TITLE.padX, s.y + SPACE_TITLE.padY + i * SPACE_TITLE.lineH));
    }
    if (s.topicType && s.topicType !== 'ALL') {
        ctx.font = '11px Segoe UI';
        ctx.fillStyle = '#8a8a94';
        ctx.textAlign = 'right';
        ctx.fillText(topicLabel(s.topicType), s.x + s.w - 12, s.y + 12);
        ctx.textAlign = 'left';
    }
    ctx.restore();
}

function drawSpaceTitles() {
    for (const s of state.spaces) {
        if (!spaceMatchesFilter(s)) continue;
        drawSpaceTitle(s);
    }
}

// Новая подложка — красной рамкой поверх остальных подложек, пока не щёлкнут мимо
function drawNewSpaceFrame() {
    const s = newSpace;
    if (!s || state.spaces.indexOf(s) < 0 || !spaceMatchesFilter(s)) return;
    ctx.save();
    ctx.strokeStyle = SPACE_NEW_STROKE;
    ctx.lineWidth = 3 / Math.max(0.4, view.scale);
    roundRect(ctx, s.x, s.y, s.w, s.h, 16);
    ctx.stroke();
    ctx.restore();
}

function showSpaceTitleDialog(space) {
    if (graphReadOnly) return;
    if (!space) return;
    hideMeaningDialog();
    hideInfoDialog();
    hideMenu();
    const overlay = ensureGroupNameOverlay();
    overlay._card = null;
    overlay._space = space;
    overlay._label = null;
    const titleEl = overlay.querySelector('[data-title]');
    if (titleEl) titleEl.textContent = 'Название space';
    const gfields = overlay.querySelector('[data-gfields]');
    const sinput = overlay.querySelector('[data-sinput]');
    const lfg = overlay.querySelector('[data-lfields]');
    if (lfg) lfg.style.display = 'none';
    if (gfields) gfields.style.display = 'none';
    if (sinput) {
        sinput.style.display = '';
        sinput.value = space.title || '';
    }
    overlay.style.display = 'block';
    setTimeout(() => { if (sinput) { sinput.focus(); sinput.select(); } }, 0);
}

// ===============================
// ПОДПИСИ (только текст, без рамки и фона)
// ===============================
const LABEL_FONT_DEFAULT = 192;
const LABEL_FONT_SIZES = [48, 64, 96, 128, 192, 256, 384, 512];
const LABEL_FONT_MIN = 8;
const LABEL_FONT_MAX = 512;
const LABEL_COLOR = '#e6e6e6';

let dragLabel = null;
let labelBtnHover = false;

// Рамка темы у крупной подписи: невидимые границы темы. Видна, пока подпись выбрана
// щелчком; углы видимой рамки можно тянуть. Рамка едет вместе с подписью.
let frameLabel = null;
let resizeFrame = null;
const FRAME_MIN = 200;
const FRAME_COLOR = '#6ec6ff';

function normalizeFrame(f) {
    if (!f || !(f.w > 0) || !(f.h > 0)) return null;
    return { x: f.x ?? 0, y: f.y ?? 0, w: f.w, h: f.h };
}

function frameCorners(f) {
    return [
        { i: 0, x: f.x, y: f.y, cur: 'nwse-resize' },
        { i: 1, x: f.x + f.w, y: f.y, cur: 'nesw-resize' },
        { i: 2, x: f.x, y: f.y + f.h, cur: 'nesw-resize' },
        { i: 3, x: f.x + f.w, y: f.y + f.h, cur: 'nwse-resize' }
    ];
}

// Угол видимой рамки под курсором (только у выбранной подписи и не в режиме просмотра)
function findFrameHandle(sx, sy) {
    if (graphReadOnly || !frameLabel || !frameLabel.frame || state.labels.indexOf(frameLabel) < 0 ||
        !labelMatchesFilter(frameLabel)) return null;
    const p = screenToWorld(sx, sy);
    const hs = Math.max(12, 14 / Math.max(MIN_SCALE, view.scale));
    for (const c of frameCorners(frameLabel.frame)) {
        if (Math.abs(p.x - c.x) <= hs && Math.abs(p.y - c.y) <= hs) return c;
    }
    return null;
}

function createLabelFrame(l) {
    if (!l) return;
    const b = labelBounds(l);
    const pad = labelFontSize(l) * 0.5;
    l.frame = { x: b.x - pad, y: b.y - pad, w: Math.max(b.w + pad * 2, 3000), h: Math.max(b.h + pad * 2, 2500) };
    frameLabel = l;
    state.isDirty = true;
    exportState();
}

function drawLabelFrame() {
    const l = frameLabel;
    if (!l || !l.frame || state.labels.indexOf(l) < 0 || !labelMatchesFilter(l)) return;
    const f = l.frame;
    const k = 1 / Math.max(MIN_SCALE, view.scale);
    ctx.save();
    ctx.fillStyle = 'rgba(110, 198, 255, 0.04)';
    ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.strokeStyle = FRAME_COLOR;
    ctx.lineWidth = 2 * k;
    ctx.setLineDash([12 * k, 8 * k]);
    ctx.strokeRect(f.x, f.y, f.w, f.h);
    ctx.setLineDash([]);
    if (!graphReadOnly) {
        const hs = 7 * k;
        ctx.fillStyle = FRAME_COLOR;
        for (const c of frameCorners(f)) ctx.fillRect(c.x - hs, c.y - hs, hs * 2, hs * 2);
    }
    ctx.restore();
}

function normalizeLabels(labels) {
    if (!Array.isArray(labels)) return [];
    return labels.map(l => ({
        id: l.id || ('LABEL-' + Math.random().toString(36).slice(2, 8)),
        x: l.x ?? 0,
        y: l.y ?? 0,
        text: l.text || '',
        fontSize: l.fontSize > 0 ? l.fontSize : LABEL_FONT_DEFAULT,
        topicType: l.topicType || 'ALL',
        frame: normalizeFrame(l.frame),
        align: ['center', 'right'].includes(l.align) ? l.align : 'left',
        // привязка к карточке (заголовок брошен на неё): sourceId карточки и смещение подписи от её левого верхнего угла
        cardId: l.cardId || null,
        cdx: Number(l.cdx) || 0,
        cdy: Number(l.cdy) || 0
    })).filter(l => l.text.trim());
}

// Подписи, привязанные к карточкам, следуют за ними (перенос карточки отдельно, группой, выделением, с подложкой),
// сохраняя смещение. Перетаскиваемая сейчас подпись не трогается: её смещение задаётся при отпускании.
function syncCardLabels() {
    const bound = state.labels.filter(l => l.cardId);
    if (!bound.length) return;
    const dragged = new Set();
    if (dragLabel) dragged.add(dragLabel.label);
    if (dragSelection) (dragSelection.labels || []).forEach(it => dragged.add(it.l));
    const ids = new Set(bound.map(l => l.cardId));
    const cards = new Map();
    for (const a of state.anchors) if (ids.has(a.sourceId) && !cards.has(a.sourceId)) cards.set(a.sourceId, a);
    for (const l of bound) {
        const c = cards.get(l.cardId);
        if (!c || dragged.has(l)) continue;
        const nx = c.x + l.cdx, ny = c.y + l.cdy;
        if (nx === l.x && ny === l.y) continue;
        if (l.frame) { l.frame.x += nx - l.x; l.frame.y += ny - l.y; }
        l.x = nx;
        l.y = ny;
    }
}

function labelCard(l) {
    return l && l.cardId ? state.anchors.find(a => a.sourceId === l.cardId) || null : null;
}

// Смещение привязанной подписи — от её карточки по текущему месту (после того, как подпись сдвинули саму)
function rebaseCardLabel(l) {
    const c = labelCard(l);
    if (!c) return;
    l.cdx = l.x - c.x;
    l.cdy = l.y - c.y;
}

function labelMatchesFilter(l) {
    if (!l) return false;
    if (!displayFilter || displayFilter === 'ALL') return true;
    return l.topicType === displayFilter;
}

function labelFontSize(l) {
    return Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, (l && l.fontSize) || LABEL_FONT_DEFAULT));
}

function labelLines(l) {
    return String(l.text || '').split('\n');
}

// Выравнивание строк подписи внутри её рамки (левый край подписи — на месте): left | center | right
function labelAlign(l) {
    return l && (l.align === 'center' || l.align === 'right') ? l.align : 'left';
}

function labelLineH(l) {
    return Math.ceil(labelFontSize(l) * 1.25);
}

function labelBounds(l) {
    ctx.save();
    ctx.font = 'bold ' + labelFontSize(l) + 'px Segoe UI';
    let w = 0;
    const lines = labelLines(l);
    lines.forEach(t => { w = Math.max(w, ctx.measureText(t).width); });
    ctx.restore();
    return { x: l.x, y: l.y, w: Math.max(w, labelFontSize(l)), h: lines.length * labelLineH(l) };
}

function findLabelAt(sx, sy) {
    const p = screenToWorld(sx, sy);
    const pad = 4 / Math.max(MIN_SCALE, view.scale);
    for (let i = state.labels.length - 1; i >= 0; i--) {
        const l = state.labels[i];
        if (!labelMatchesFilter(l)) continue;
        const b = labelBounds(l);
        if (p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad) return l;
    }
    return null;
}

function drawLabels() {
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = LABEL_COLOR;
    for (const l of state.labels) {
        if (!labelMatchesFilter(l)) continue;
        ctx.font = 'bold ' + labelFontSize(l) + 'px Segoe UI';
        const lh = labelLineH(l);
        const al = labelAlign(l);
        const bw = al === 'left' ? 0 : labelBounds(l).w;
        labelLines(l).forEach((t, i) => {
            const dx = al === 'left' ? 0 : (bw - ctx.measureText(t).width) * (al === 'center' ? 0.5 : 1);
            ctx.fillText(t, l.x + dx, l.y + i * lh);
        });
        // подпись выделения — рамкой цвета выделения
        if (hasSelection() && selectedLabels.includes(l)) {
            const b = labelBounds(l);
            const pad = 6 / view.scale;
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 170, 0, 0.7)';
            ctx.lineWidth = 2 / view.scale;
            ctx.setLineDash([8 / view.scale, 5 / view.scale]);
            ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
            ctx.restore();
        }
    }
    ctx.restore();
}

function setLabelFontSize(l, size) {
    if (!l) return;
    l.fontSize = Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, Math.round(size)));
    lastLabelFontSize = l.fontSize;
    state.isDirty = true;
    exportState();
    exportView(true);
}

// Шаг «крупнее/мельче» — к соседнему размеру из списка
function stepLabelFontSize(l, dir) {
    if (!l) return;
    const cur = labelFontSize(l);
    let next;
    if (dir > 0) next = LABEL_FONT_SIZES.find(sz => sz > cur) ?? Math.round(cur * 1.25);
    else next = [...LABEL_FONT_SIZES].reverse().find(sz => sz < cur) ?? Math.round(cur / 1.25);
    setLabelFontSize(l, next);
}

function showLabelTextDialog(label) {
    if (graphReadOnly) return;
    if (!label) return;
    hideMeaningDialog();
    hideInfoDialog();
    hideMenu();
    const overlay = ensureGroupNameOverlay();
    overlay._card = null;
    overlay._space = null;
    overlay._label = label;
    const titleEl = overlay.querySelector('[data-title]');
    if (titleEl) titleEl.textContent = 'Текст подписи';
    const gfields = overlay.querySelector('[data-gfields]');
    const sinput = overlay.querySelector('[data-sinput]');
    const lfg = overlay.querySelector('[data-lfields]');
    const lt = overlay.querySelector('[data-ltext]');
    if (gfields) gfields.style.display = 'none';
    if (sinput) sinput.style.display = 'none';
    if (lfg) lfg.style.display = '';
    if (lt) lt.value = label.text || '';
    overlay._align = labelAlign(label);
    markLabelAlign(overlay);
    overlay.style.display = 'block';
    setTimeout(() => { if (lt) { lt.focus(); lt.select(); } }, 0);
}

function createLabel() {
    if (graphReadOnly) return;
    let topicType = displayFilter;
    if (!topicType || topicType === 'ALL') {
        topicType = topicOfNearestVisibleCard() || 'STORY';
    }
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const size = lastLabelFontSize || LABEL_FONT_DEFAULT;
    const l = {
        id: 'LABEL-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        x: c.x - size * 2,
        y: c.y - size / 2,
        text: '',
        fontSize: size,
        topicType: topicType || 'STORY'
    };
    state.labels.push(l);
    render();
    showLabelTextDialog(l);
}

function getLabelBtnRect() {
    const s = getSpaceBtnRect();
    return { x: s.x, y: s.y + s.h + SAVE_BTN.gap, w: s.w, h: s.h };
}

function pointInLabelBtn(px, py) {
    if (graphReadOnly) return false;
    return pointInRect(px, py, getLabelBtnRect());
}

// Клик на подложку группы (не на карточку)
function findGroupAt(wx, wy) {
    for (let i = state.anchors.length - 1; i >= 0; i--) {
        const a = state.anchors[i];
        if (!cardMatchesFilter(a)) continue;
        if (wx >= a.x && wx <= a.x + nodeW(a) && wy >= a.y && wy <= a.y + nodeH(a)) return null;
    }
    const map = getGroupMap();
    for (const [, grp] of Object.entries(map)) {
        const { gName, anchors } = grp;
        const t = calcGroupTitle(gName, anchors);
        const b = groupBounds(anchors, t ? t.blockH : 0);
        if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) {
            return {
                gName,
                topicType: grp.topicType,
                anchors,
                key: gName + '|' + (grp.topicType || '')
            };
        }
    }
    return null;
}

// ===============================
// DRAW RELATIONS (под карточками)
// ===============================
function groupRect(grp) {
    const t = calcGroupTitle(grp.gName, grp.anchors);
    return groupBounds(grp.anchors, t ? t.blockH : 0);
}

const REL_CARD_W = 200;
const REL_LONG = 7 * REL_CARD_W;
const REL_STUB = 0.45 * REL_CARD_W;   // отрезок до разрыва дальней связи

function cardCaption(a) {
    if (!a) return '';
    if (isStoryCard(a)) {
        const cap = (s) => s.length > 36 ? s.slice(0, 35) + '…' : s;
        const title = (a.topic || '').trim();
        if (title) return cap(title);
        const mean = (a.meaning || '').trim();
        if (mean) return cap(mean);
        const first = String(a.note || '').split(/\n/)[0].trim();
        if (first) return cap(first);
        return 'история';
    }
    if (a.isName && a.topic) return a.topic;
    if (a.note) {
        const first = String(a.note).split(/\n/)[0].trim();
        if (first) return first.length > 36 ? first.slice(0, 35) + '…' : first;
    }
    return a.topic || a.source || '';
}

// Подпись на конце разорванной дальней связи: у имени — ещё и смысл в скобках
function relStubCaption(a) {
    const cap = cardCaption(a);
    if (!a || !a.isName || isStoryCard(a)) return cap;
    const mean = String(a.meaning || '').replace(/\s+/g, ' ').trim();
    return mean ? cap + ' (' + mean + ')' : cap;
}

function groupCaption(grp) {
    if (!grp) return 'блок';
    const d = groupDisplay(grp.gName);
    return d.meaning || d.name || grp.gName || 'блок';
}

function findGroupTitleAt(wx, wy) {
    const map = getGroupMap();
    for (const [, grp] of Object.entries(map)) {
        const t = calcGroupTitle(grp.gName, grp.anchors);
        if (!t) continue;
        const b = groupBounds(grp.anchors, t.blockH);
        if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + t.blockH) {
            return {
                gName: grp.gName,
                topicType: grp.topicType,
                anchors: grp.anchors,
                key: grp.gName + '|' + (grp.topicType || '')
            };
        }
    }
    return null;
}

// Подписи концов разрыва, на которые можно нажать (мировые координаты): нажатие — сведения об имени
let relStubHits = [];

const REL_STUB_LH = 14;        // высота строки подписи
const REL_STUB_MAX_LINES = 6;
const REL_STUB_PAD = 4;

// Раскладка подписи у точки (x, y) конца отрезка: строки по ширине стандартной карточки и рамка
function relStubLayout(x, y, ux, uy, text) {
    ctx.save();
    ctx.font = '11px Segoe UI';
    const pad = REL_STUB_PAD;
    const maxW = CARD_W - pad * 2;
    let lines = wrapText(ctx, text, maxW);
    if (lines.length > REL_STUB_MAX_LINES) {
        lines = lines.slice(0, REL_STUB_MAX_LINES);
        let last = lines[lines.length - 1];
        while (last.length && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
        lines[lines.length - 1] = last + '…';
    }
    // слово длиннее карточки — обрезается
    lines = lines.map(l => {
        if (ctx.measureText(l).width <= maxW) return l;
        while (l.length && ctx.measureText(l + '…').width > maxW) l = l.slice(0, -1);
        return l + '…';
    });
    const tw = Math.max(...lines.map(l => ctx.measureText(l).width));
    ctx.restore();
    const h = lines.length * REL_STUB_LH + 2;
    const lx = x + ux * 8;
    const ly = y + uy * 8;
    const bx = ux >= 0 ? lx - pad : lx - tw - pad;
    return { lines, left: ux >= 0, lx, x: bx, y: ly - h / 2, w: tw + pad * 2, h };
}

// Подпись на конце разрыва по готовой раскладке; card — карточка, о которой подпись
function drawRelStubLabel(L, color, card, alpha) {
    if (!L) return;
    ctx.save();
    if (alpha != null && alpha < 1) ctx.globalAlpha = alpha;
    ctx.setLineDash([]);
    ctx.font = '11px Segoe UI';
    ctx.textBaseline = 'middle';
    ctx.textAlign = L.left ? 'left' : 'right';
    ctx.fillStyle = 'rgba(30,30,32,0.88)';
    ctx.beginPath();
    ctx.roundRect(L.x, L.y, L.w, L.h, 4);
    ctx.fill();
    ctx.fillStyle = color || '#cccccc';
    L.lines.forEach((l, i) => ctx.fillText(l, L.lx, L.y + 1 + REL_STUB_LH * (i + 0.5)));
    ctx.restore();
    if (card && !(alpha != null && alpha < 1)) relStubHits.push({ x: L.x, y: L.y, w: L.w, h: L.h, card });
}

function findRelStubAt(sx, sy) {
    const p = screenToWorld(sx, sy);
    for (let i = relStubHits.length - 1; i >= 0; i--) {
        const r = relStubHits[i];
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return r.card;
    }
    return null;
}

// ── размещение подписей концов: без наложения на карточки и друг на друга ──
// Стандартное место — конец отрезка длиной REL_STUB. Если подпись там перекрывает карточку или уже
// поставленную подпись, отрезок пробуется длиной от 0.5 до 2 стандартных (ближайшие к стандартной —
// первыми); первое свободное место занимается. Свободного нет — подпись остаётся на стандартном.
const REL_STUB_MIN_K = 0.5;
const REL_STUB_MAX_K = 2;
const REL_STUB_STEP_K = 0.05;
const STUB_GRID = 400;         // ячейка сетки карточек и подписей для проверки наложения

let stubGrid = {};             // ячейка -> прямоугольники карточек и поставленных подписей

function stubGridAdd(r) {
    const x0 = Math.floor(r.x / STUB_GRID), x1 = Math.floor((r.x + r.w) / STUB_GRID);
    const y0 = Math.floor(r.y / STUB_GRID), y1 = Math.floor((r.y + r.h) / STUB_GRID);
    for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
            const k = gx + ',' + gy;
            (stubGrid[k] || (stubGrid[k] = [])).push(r);
        }
    }
}

function stubGridBuild() {
    stubGrid = {};
    state.anchors.forEach(a => {
        if (!cardMatchesFilter(a)) return;
        stubGridAdd({ x: a.x, y: a.y, w: nodeW(a), h: nodeH(a) });
    });
}

// Прямоугольники сетки, с которыми пересекается рамка L (r.dead — снятая подпись, не считается)
function stubBlockers(L, firstOnly) {
    const m = 1;   // зазор
    const out = [];
    const x0 = Math.floor(L.x / STUB_GRID), x1 = Math.floor((L.x + L.w) / STUB_GRID);
    const y0 = Math.floor(L.y / STUB_GRID), y1 = Math.floor((L.y + L.h) / STUB_GRID);
    for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
            const cell = stubGrid[gx + ',' + gy];
            if (!cell) continue;
            for (const r of cell) {
                if (r.dead || out.includes(r)) continue;
                if (L.x < r.x + r.w + m && L.x + L.w + m > r.x && L.y < r.y + r.h + m && L.y + L.h + m > r.y) {
                    out.push(r);
                    if (firstOnly) return out;
                }
            }
        }
    }
    return out;
}

function stubOverlaps(L) {
    return stubBlockers(L, true).length > 0;
}

// Рамка подписи конца e при длине отрезка len (строки посчитаны один раз — рамка только сдвигается)
function stubLayAt(e, len) {
    const b = e.base;
    return Object.assign({}, b, { lx: b.lx + e.ux * len, x: b.x + e.ux * len, y: b.y + e.uy * len });
}

// Длины отрезка в диапазоне 0.5–2 стандартной: стандартная, затем ближайшие к ней (короче, длиннее)
function stubCandidates(e) {
    const out = [e.std];
    const step = REL_STUB * REL_STUB_STEP_K;
    for (let d = step; d <= REL_STUB * REL_STUB_MAX_K + 1e-6; d += step) {
        for (const c of [e.std - d, e.std + d]) {
            if (c >= e.lo - 1e-6 && c <= e.hi + 1e-6) out.push(c);
        }
    }
    return out;
}

function stubSet(e, len, L) {
    e.len = len;
    e.L = L;
    e.rect = { x: L.x, y: L.y, w: L.w, h: L.h, stub: e };
    stubGridAdd(e.rect);
}

// Длина отрезка конца и раскладка подписи; поставленная подпись занимает место для следующих.
// Нет свободного места — сдвигается мешающая подпись, поставленная раньше (в своём диапазоне), если
// после этого место находится; иначе подпись остаётся на стандартном месте.
function placeRelStub(px, py, ux, uy, text, maxLen) {
    const std = Math.min(REL_STUB, maxLen);
    const e = {
        ux, uy, std, len: std, L: null, rect: null,
        lo: Math.min(std, REL_STUB * REL_STUB_MIN_K),
        hi: Math.max(std, Math.min(REL_STUB * REL_STUB_MAX_K, maxLen)),
        base: text ? relStubLayout(px, py, ux, uy, text) : null
    };
    if (!e.base) return e;
    const cands = stubCandidates(e);
    for (const len of cands) {
        const L = stubLayAt(e, len);
        if (!stubOverlaps(L)) { stubSet(e, len, L); return e; }
    }
    // мешающие подписи (не карточки) на стандартном месте и вдоль диапазона
    const blockers = [];
    for (const len of cands) {
        stubBlockers(stubLayAt(e, len), false).forEach(r => {
            if (r.stub && !blockers.includes(r.stub)) blockers.push(r.stub);
        });
    }
    for (const o of blockers) {
        const oldRect = o.rect;
        oldRect.dead = true;
        for (const lenO of stubCandidates(o)) {
            if (Math.abs(lenO - o.len) < 1e-6) continue;
            const LO = stubLayAt(o, lenO);
            if (stubOverlaps(LO)) continue;
            const tmp = { x: LO.x, y: LO.y, w: LO.w, h: LO.h, stub: o };
            stubGridAdd(tmp);
            for (const len of cands) {
                const L = stubLayAt(e, len);
                if (!stubOverlaps(L)) {
                    o.len = lenO;
                    o.L = LO;
                    o.rect = tmp;
                    stubSet(e, len, L);
                    return e;
                }
            }
            tmp.dead = true;
        }
        oldRect.dead = false;
    }
    stubSet(e, std, stubLayAt(e, std));
    return e;
}

// Длины отрезков концов по связям (для перехода к концу связи — relationEndCenters)
let relStubLens = {};

// Подписи концов разрыва, собранные drawRelations: рисуются поверх карточек
let relStubQueue = [];

function drawRelStubLabels() {
    for (const q of relStubQueue) drawRelStubLabel(...q);
    relStubQueue = [];
}

let relHits = [];

function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function findRelationAt(sx, sy) {
    const p = screenToWorld(sx, sy);
    const tol = 8 / Math.max(0.2, view.scale);
    let best = null;
    let bestD = tol;
    for (const h of relHits) {
        const d = distToSeg(p.x, p.y, h.x1, h.y1, h.x2, h.y2);
        if (d < bestD) {
            bestD = d;
            best = h.rel;
        }
    }
    return best;
}

function drawRelations() {
    relHits = [];
    relStubHits = [];
    relStubQueue = [];
    relStubLens = {};
    const stubLines = [];
    const stubCalls = [];   // вызовы расстановки подписей концов — по порядку; расставляются после обхода связей
    let stubRes = null;
    const anchorMap = {};
    state.anchors.forEach(a => {
        anchorMap[a.id] = a;
        if (a.sourceId && a.sourceId !== a.id) anchorMap[a.sourceId] = a;
    });
    const groups = getGroupMap();

    for (const rel of state.relations) {
        const from = anchorMap[rel.fromId];
        if (!from || !cardMatchesFilter(from)) continue;

        let p1, p2, toName, fromName, toCard = null;
        fromName = relStubCaption(from);
        if (rel.toGroup) {
            const grp = groups[rel.toId];
            if (!grp) continue;
            const b = groupRect(grp);
            const gc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
            p1 = nodeBorderPoint(from, gc.x, gc.y);
            p2 = rectBorderPoint(b, nodeCenter(from).x, nodeCenter(from).y);
            toName = groupCaption(grp);
        } else {
            const to = anchorMap[rel.toId];
            if (!to || !cardMatchesFilter(to)) continue;
            p1 = nodeBorderPoint(from, nodeCenter(to).x, nodeCenter(to).y);
            p2 = nodeBorderPoint(to, nodeCenter(from).x, nodeCenter(from).y);
            toName = relStubCaption(to);
            toCard = to;
        }

        const relType = relationTypes.find(r => r.key === rel.type);
        const style = relType ? relType.style : 'line';
        const isStoryRel = rel.type === 'story';
        const isHi = highlightRel && (highlightRel === rel || highlightRel.id === rel.id);
        const color = isHi ? '#ff3b3b' : ((relType && relType.color) ? relType.color : (isStoryRel ? STORY_REL_COLOR : '#aaaaaa'));
        const withArrow = style === 'arrow' || style === 'dashed-arrow' || !relType;

        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy);

        const relAlpha = lineageDimRel(rel) ? LINEAGE_DIM * 0.6 : 1;

        if (style === 'mid-arrow') {
            // линии нет — только жирная короткая стрелка в середине (от источника к цели)
            if (dist > 1) {
                const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
                const ux = dx / dist, uy = dy / dist;
                ctx.save();
                ctx.globalAlpha = relAlpha;
                drawMidArrow(ctx, mx, my, ux, uy, color, isHi);
                ctx.restore();
                // нажатие — по самой стрелке (выбор, удаление, переход по связи)
                relHits.push({ rel, x1: mx - ux * MID_ARROW_HALF, y1: my - uy * MID_ARROW_HALF, x2: mx + ux * MID_ARROW_HALF, y2: my + uy * MID_ARROW_HALF });
            }
            continue;
        }

        ctx.save();
        ctx.globalAlpha = relAlpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = isHi ? 3.2 : (isStoryRel ? 2.6 : 1.5);

        if (style === 'dashed' || style === 'dashed-arrow') {
            const d = 6;
            ctx.setLineDash([d, d * 0.7]);
        } else {
            ctx.setLineDash([]);
        }

        if (dist > REL_LONG && dist > 1) {
            const ux = dx / dist;
            const uy = dy / dist;
            // длины отрезков — по месту подписей (placeRelStub); вместе не длиннее связи
            const maxLen = dist / 2 - 8;
            const i1 = stubCalls.push([p1.x, p1.y, ux, uy, toName, maxLen]) - 1;
            const i2 = stubCalls.push([p2.x, p2.y, -ux, -uy, fromName, maxLen]) - 1;
            // отрезки — когда поставлены все подписи: следующая связь может сдвинуть эти подписи
            const lineW = ctx.lineWidth;
            const dash = ctx.getLineDash();
            stubLines.push(() => {
                const e1 = stubRes[i1], e2 = stubRes[i2];
                if (rel.id) relStubLens[rel.id] = [e1.len, e2.len];
                const s1x = p1.x + ux * e1.len;
                const s1y = p1.y + uy * e1.len;
                const s2x = p2.x - ux * e2.len;
                const s2y = p2.y - uy * e2.len;
                ctx.save();
                ctx.globalAlpha = relAlpha;
                ctx.strokeStyle = color;
                ctx.lineWidth = lineW;
                ctx.setLineDash(dash);

                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(s1x, s1y);
                ctx.stroke();
                relHits.push({ rel, x1: p1.x, y1: p1.y, x2: s1x, y2: s1y });

                ctx.beginPath();
                ctx.moveTo(s2x, s2y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
                relHits.push({ rel, x1: s2x, y1: s2y, x2: p2.x, y2: p2.y });

                if (withArrow) drawArrow(ctx, s2x, s2y, p2.x, p2.y, color);
                ctx.restore();
                // подписи концов — после карточек (drawRelStubLabels), поверх них
                relStubQueue.push([e1.L, color, toCard, relAlpha]);
                relStubQueue.push([e2.L, color, from, relAlpha]);
            });
        } else {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
            relHits.push({ rel, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });

            if (withArrow) drawArrow(ctx, p1.x, p1.y, p2.x, p2.y, color);
        }

        ctx.restore();
    }
    stubRes = placeRelStubs(stubCalls);
    stubLines.forEach(f => f());
}

// Расстановка подписей концов зависит только от мира (карточки показанного фильтра, концы связей, подписи), не от
// сдвига и масштаба: при прокрутке и колесе она та же, что в прошлом кадре, — берётся оттуда (перебор мест с
// проверкой наложений и разбивка подписей на строки — треть кадра на большом графе)
let stubPlanCache = { key: null, res: null };
function placeRelStubs(calls) {
    if (!calls.length) return [];
    const cards = [];
    for (const a of state.anchors) if (cardMatchesFilter(a)) cards.push(a.x, a.y, nodeW(a), nodeH(a));
    const key = cards.join(',') + '|' + JSON.stringify(calls);
    if (stubPlanCache.key === key) return stubPlanCache.res;
    stubGridBuild();
    const res = calls.map(c => placeRelStub(c[0], c[1], c[2], c[3], c[4], c[5]));
    stubPlanCache = { key, res };
    return res;
}

// Стрелка связи «переходит в»: жирное короткое древко и наконечник, центр — в (cx, cy), направление (ux, uy)
const MID_ARROW_HALF = 20;
function drawMidArrow(ctx, cx, cy, ux, uy, color, hi) {
    const head = 16, halfW = 10;
    const tipX = cx + ux * MID_ARROW_HALF, tipY = cy + uy * MID_ARROW_HALF;
    const baseX = tipX - ux * head, baseY = tipY - uy * head;
    const tailX = cx - ux * MID_ARROW_HALF, tailY = cy - uy * MID_ARROW_HALF;
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = hi ? 7 : 5.5;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(baseX, baseY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX - uy * halfW, baseY + ux * halfW);
    ctx.lineTo(baseX + uy * halfW, baseY - ux * halfW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawArrow(ctx, x1, y1, x2, y2, color) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const len = 12;
    const a = Math.PI / 6;
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle = color || '#aaaaaa';
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - len * Math.cos(angle - a), y2 - len * Math.sin(angle - a));
    ctx.lineTo(x2 - len * Math.cos(angle + a), y2 - len * Math.sin(angle + a));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

// ===============================
// INPUT
// ===============================
let resizeStory = null;
let dragNode = null;
let dragOffset = { x: 0, y: 0 };

let isPanning = false;
let panStart = { x: 0, y: 0 };

let dragGroup = null;  // { gName, anchors, offsets:[{dx,dy}] }
let highlightRel = null;
let highlightDest = null;

// Кнопки Save / Story (UI, экранные координаты CSS-пикселей)
const SAVE_BTN = { w: 64, h: 28, r: 6, margin: 12, gap: 8 };
function getSaveBtnRect() {
    return {
        x: window.innerWidth - SAVE_BTN.w - SAVE_BTN.margin,
        y: SAVE_BTN.margin,
        w: SAVE_BTN.w,
        h: SAVE_BTN.h
    };
}
function getStoryBtnRect() {
    const s = getSaveBtnRect();
    return {
        x: s.x,
        y: s.y + s.h + SAVE_BTN.gap,
        w: s.w,
        h: s.h
    };
}
function pointInRect(px, py, b) {
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
}
function pointInSaveBtn(px, py) {
    if (graphReadOnly) return false;
    return pointInRect(px, py, getSaveBtnRect());
}
function pointInStoryBtn(px, py) {
    if (graphReadOnly) return false;
    return pointInRect(px, py, getStoryBtnRect());
}

function generateStoryId() {
    return 'STORY-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function topicOfNearestVisibleCard() {
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    let best = null;
    let bestD = Infinity;

    const consider = (a, requireOnScreen) => {
        if (!a || !a.topicType || a.topicType === 'BRAIN') return;
        const nx = a.x + nodeW(a) / 2;
        const ny = a.y + nodeH(a) / 2;
        if (requireOnScreen) {
            const sx = nx * view.scale + view.offsetX;
            const sy = ny * view.scale + view.offsetY;
            if (sx < 0 || sy < 0 || sx > w || sy > h) return;
        }
        const dx = nx - c.x;
        const dy = ny - c.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
            bestD = d;
            best = a;
        }
    };

    for (const a of state.anchors) consider(a, true);
    if (!best) {
        bestD = Infinity;
        for (const a of state.anchors) consider(a, false);
    }
    return best && best.topicType ? best.topicType : 'STORY';
}

function createStoryCard() {
    if (graphReadOnly) return;
    const btn = getStoryBtnRect();
    const gap = 16;
    const world = screenToWorld(btn.x - gap, btn.y);
    const topicType = (displayFilter && displayFilter !== 'ALL' && displayFilter !== 'BRAIN')
        ? displayFilter : topicOfNearestVisibleCard();
    // место — у кнопки Story, внутри видимой области и мимо карточек (раньше лесенка вниз на 36 за каждую
    // историю темы уходила за край экрана)
    const spot = freeSpotInView(displayFilter, STORY_W, 60, { x: world.x - STORY_W, y: world.y });
    const a = {
        id: generateStoryId(),
        groupName: null,
        topicType: topicType,
        locationId: null,
        topic: '',
        translate: '',
        meaning: '',
        note: '',
        isName: false,
        source: 'Story',
        sourceId: null,
        seq: 0,
        brain: null,
        x: spot.x,
        y: spot.y,
        level: 1,
        depth: 0,
        w: STORY_W,
        h: 40,
        imgName: null
    };
    a.sourceId = a.id;
    calcHeight(a);
    state.anchors.push(a);
    state.selected = a;
    // Новая история — красной рамкой поверх остальных (как найденная карточка), пока не нажмут мимо неё
    foundCard = a;
    state.isDirty = true;
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'createAnchor',
        data: {
            sourceId: a.sourceId,
            text: a.topic,
            note: a.note,
            topicType: a.topicType,
            sourceName: a.source,
            x: a.x,
            y: a.y,
            level: a.level,
            depth: a.depth
        }
    }));
    render();
}

// «Расставить»: выделенные карточки — в колонки (стоящие примерно друг под другом — одна колонка, выравнивание по левому
// краю), колонки слева направо не ближе минимального интервала, в колонке сверху вниз — тоже; раскладка сохраняется,
// большие промежутки не сжимаются. Отмена — как у любого изменения графа.
const ARRANGE_GAP = 30;
// Подложки при «Расставить»: до расстановки запоминаются подложки под выделенными карточками — их карточки
// (центр на подложке) и вложенные подложки (целиком внутри); после — каждая подгоняется под рамку своего
// содержимого с отступом, от внутренних к внешним (внешняя охватывает уже подогнанные внутренние);
// подложка только растёт — не сжимается и не сдвигает края внутрь
const ARRANGE_SPACE_PAD = 24;
function arrangeSpacesBefore(cards) {
    const inside = (o, s) => o.x >= s.x && o.y >= s.y && o.x + o.w <= s.x + s.w && o.y + o.h <= s.y + s.h;
    const touched = state.spaces.filter(s => spaceMatchesFilter(s) && s.w > 0 && s.h > 0 &&
        cards.some(a => itemsOnSpace(s).cards.includes(a)));
    const plan = touched.map(s => ({
        s,
        cards: itemsOnSpace(s).cards,
        nested: state.spaces.filter(o => o !== s && spaceMatchesFilter(o) && o.w > 0 && o.h > 0 && inside(o, s) &&
            !(o.w === s.w && o.h === s.h && state.spaces.indexOf(o) < state.spaces.indexOf(s)))
    }));
    // внутренние раньше внешних: меньшие по площади первыми
    plan.sort((p, q) => p.s.w * p.s.h - q.s.w * q.s.h);
    return function () {
        const groups = Object.values(getGroupMap());
        plan.forEach(p => {
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            const add = (x, y, w, h) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
            p.cards.forEach(a => add(a.x, a.y, nodeW(a), nodeH(a)));
            p.nested.forEach(o => add(o.x, o.y, o.w, o.h));
            // блоки, все карточки которых на подложке, — фоном с заголовком
            groups.forEach(g => {
                if (!g.anchors.every(a => p.cards.includes(a))) return;
                const t = calcGroupTitle(g.gName, g.anchors);
                const gb = groupBounds(g.anchors, t ? t.blockH : 0);
                add(gb.x, gb.y, gb.w, gb.h);
            });
            if (!isFinite(x0)) return;
            const top = p.s.title ? spaceTitleBarH(p.s) + ARRANGE_SPACE_PAD / 2 : ARRANGE_SPACE_PAD;
            const nx0 = Math.min(p.s.x, x0 - ARRANGE_SPACE_PAD), ny0 = Math.min(p.s.y, y0 - top);
            const nx1 = Math.max(p.s.x + p.s.w, x1 + ARRANGE_SPACE_PAD), ny1 = Math.max(p.s.y + p.s.h, y1 + ARRANGE_SPACE_PAD);
            p.s.x = nx0; p.s.y = ny0; p.s.w = nx1 - nx0; p.s.h = ny1 - ny0;
        });
    };
}

// Расстановка: единица — карточка или блок (группа) целиком — прямоугольник фона блока с заголовком, карточки
// внутри едут вместе, поэтому чужие карточки не наползают на заголовки и фон блоков. Карточка на подложке
// с заголовком не поднимается выше полосы заголовка (самой нижней из подложек, на которых она лежит).
function arrangeUnits(cards) {
    const groups = Object.values(getGroupMap()).filter(g => g.anchors.some(a => cards.includes(a)));
    const units = [];
    const unitOf = new Map();
    const merge = (list) => {
        const hit = [...new Set(list.map(a => unitOf.get(a)).filter(Boolean))];
        const u = hit[0] || { cards: [], groups: [] };
        hit.slice(1).forEach(o => { o.cards.forEach(a => { if (!u.cards.includes(a)) u.cards.push(a); }); u.groups.push(...o.groups); units.splice(units.indexOf(o), 1); });
        if (!hit.length) units.push(u);
        list.forEach(a => { if (!u.cards.includes(a)) u.cards.push(a); });
        u.cards.forEach(a => unitOf.set(a, u));
        return u;
    };
    groups.forEach(g => merge(g.anchors.filter(a => !isThemeCard(a))).groups.push(g));
    cards.forEach(a => { if (!unitOf.has(a)) merge([a]); });
    units.forEach(arrangeUnitRect);
    return units;
}

// Прямоугольник единицы (карточки и фон её блоков с заголовками) и нижняя граница заголовков подложек под ней
function arrangeUnitRect(u) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y, w, h) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
    u.cards.forEach(a => add(a.x, a.y, nodeW(a), nodeH(a)));
    u.groups.forEach(g => { const t = calcGroupTitle(g.gName, g.anchors); const b = groupBounds(g.anchors, t ? t.blockH : 0); add(b.x, b.y, b.w, b.h); });
    u.x = x0; u.y = y0; u.w = x1 - x0; u.h = y1 - y0;
    const cx = u.x + u.w / 2, cy = u.y + u.h / 2;
    u.minY = -Infinity;
    state.spaces.forEach(sp => {
        if (!sp.title || !spaceMatchesFilter(sp) || !(sp.w > 0) || !(sp.h > 0)) return;
        if (cx < sp.x || cx > sp.x + sp.w || cy < sp.y || cy > sp.y + sp.h) return;
        u.minY = Math.max(u.minY, sp.y + spaceTitleBarH(sp) + ARRANGE_SPACE_PAD / 2);
    });
}

// Колонки из прямоугольников { x, y, w, h, minY? }: заполняет dx, dy (только вправо и вниз).
// Расстояния только растут: прежний промежуток между колонками и в колонке сохраняется (если он больше интервала),
// наложения раздвигаются до интервала, верх — не выше minY
function arrangeColumns(items) {
    const widths = items.map(u => u.w).sort((a, b) => a - b);
    const near = widths[Math.floor(widths.length / 2)] * 0.5;   // центры ближе половины средней ширины — одна колонка
    const byX = [...items].sort((a, b) => (a.x + a.w / 2) - (b.x + b.w / 2));
    const cols = [];
    byX.forEach(u => {
        const cx = u.x + u.w / 2;
        const col = cols[cols.length - 1];
        if (col && Math.abs(cx - col.cx) <= near) {
            col.items.push(u);
            col.cx = col.items.reduce((s, c) => s + c.x + c.w / 2, 0) / col.items.length;
        } else {
            cols.push({ items: [u], cx });
        }
    });
    let prevRight = -Infinity, prevOrigRight = -Infinity;
    cols.forEach(col => {
        // левый край колонки — по самой правой её единице (никто не едет влево)
        const origLeft = Math.min(...col.items.map(u => u.x));
        const origRight = Math.max(...col.items.map(u => u.x + u.w));
        let left = Math.max(...col.items.map(u => u.x));
        if (isFinite(prevRight)) left = Math.max(left, prevRight + Math.max(ARRANGE_GAP, origLeft - prevOrigRight));
        col.items.forEach(u => { u.dx = left - u.x; });
        let prevBottom = -Infinity, prevOrigBottom = -Infinity;
        [...col.items].sort((a, b) => a.y - b.y).forEach(u => {
            let y = u.minY != null ? Math.max(u.y, u.minY) : u.y;
            if (isFinite(prevBottom)) y = Math.max(y, prevBottom + Math.max(ARRANGE_GAP, u.y - prevOrigBottom));
            u.dy = y - u.y;
            prevOrigBottom = u.y + u.h;
            prevBottom = y + u.h;
        });
        prevOrigRight = origRight;
        prevRight = left + Math.max(...col.items.map(u => u.w));
    });
}

// Подложки, разделённые до расстановки, не должны после неё накладываться: запоминаются их рамки и содержимое
// (карточки, вложенные подложки, подписи — как при переносе подложки); после подгонки наложившаяся подложка
// сдвигается с содержимым вправо или вниз — в ту сторону, где она была от другой, на меньшее из возможного.
// Карточки вне подложек (блок — целиком), на которые наехала подложка или другая такая карточка, отодвигаются
// вправо или вниз на меньшее из двух; наложения, бывшие до расстановки, не трогаются
function arrangeSeparateBefore() {
    const list = state.spaces.filter(sp => spaceMatchesFilter(sp) && sp.w > 0 && sp.h > 0)
        .map(sp => ({ sp, x: sp.x, y: sp.y, r: sp.x + sp.w, b: sp.y + sp.h, items: collectSpaceDragItems(sp) }));
    const apart = [];
    for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) {
            const A = list[i], B = list[j];
            if (A.x >= B.r || B.x >= A.r || A.y >= B.b || B.y >= A.b) apart.push([A, B]);
        }
    const onSpace = new Set();
    list.forEach(P => P.items.cards.forEach(a => onSpace.add(a)));
    const loose = state.anchors.filter(a => cardMatchesFilter(a) && !onSpace.has(a));
    const looseUnits = arrangeUnits(loose).filter(u => u.cards.every(a => !onSpace.has(a)));
    const ov = (r, q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h;
    const wasOver = new Set();
    looseUnits.forEach((u, i) => {
        list.forEach(P => { if (ov(u, P.sp)) wasOver.add(u.cards[0].id + '|' + (P.sp.id || list.indexOf(P))); });
        looseUnits.forEach((o, j) => { if (j !== i && ov(u, o)) wasOver.add(u.cards[0].id + '|' + o.cards[0].id); });
    });
    const shift = (P, dx, dy) => {
        P.sp.x += dx; P.sp.y += dy;
        P.items.nested.forEach(o => { o.x += dx; o.y += dy; });
        P.items.cards.forEach(a => { a.x += dx; a.y += dy; });
        P.items.labels.forEach(l => { l.x += dx; l.y += dy; });
    };
    return function () {
        for (let guard = 0; guard < 500; guard++) {
            const pair = apart.find(([A, B]) => spacesOverlap(A.sp, B.sp));
            if (!pair) break;
            const [A, B] = pair;
            const opts = [];
            // как были разделены: по горизонтали — правая едет вправо, по вертикали — нижняя вниз
            if (B.x >= A.r) opts.push({ P: B, dx: A.sp.x + A.sp.w + ARRANGE_GAP - B.sp.x, dy: 0 });
            if (A.x >= B.r) opts.push({ P: A, dx: B.sp.x + B.sp.w + ARRANGE_GAP - A.sp.x, dy: 0 });
            if (B.y >= A.b) opts.push({ P: B, dx: 0, dy: A.sp.y + A.sp.h + ARRANGE_GAP - B.sp.y });
            if (A.y >= B.b) opts.push({ P: A, dx: 0, dy: B.sp.y + B.sp.h + ARRANGE_GAP - A.sp.y });
            opts.sort((p, q) => (p.dx + p.dy) - (q.dx + q.dy));
            const o = opts[0];
            if (!o || o.dx + o.dy <= 0) break;
            shift(o.P, o.dx, o.dy);
        }
        looseUnits.forEach(arrangeUnitRect);
        const blockers = (u) => list.filter(P => !wasOver.has(u.cards[0].id + '|' + (P.sp.id || list.indexOf(P))))
            .map(P => P.sp)
            .concat(looseUnits.filter(o => o !== u && !wasOver.has(u.cards[0].id + '|' + o.cards[0].id)));
        for (let guard = 0; guard < 2000; guard++) {
            let hit = null, by = null;
            for (const u of looseUnits) {
                by = blockers(u).find(q => ov(u, q));
                if (by) { hit = u; break; }
            }
            if (!hit) break;
            // из двух налегающих отодвигается та, что правее/ниже (подложку здесь не двигаем)
            let u = hit, q = by;
            if (looseUnits.includes(by) && (by.x + by.y) > (hit.x + hit.y)) { u = by; q = hit; }
            const dx = q.x + q.w + ARRANGE_GAP - u.x, dy = q.y + q.h + ARRANGE_GAP - u.y;
            const mx = dx <= dy ? dx : 0, my = dx <= dy ? 0 : dy;
            if (mx + my <= 0) break;
            u.cards.forEach(a => { a.x += mx; a.y += my; });
            u.x += mx; u.y += my;
        }
    };
}

function arrangeSelection() {
    if (graphReadOnly) return;
    const cards = selection.filter(a => a && state.anchors.includes(a) && !isThemeCard(a));
    if (cards.length < 2) return;
    const units = arrangeUnits(cards);
    const fitSpaces = arrangeSpacesBefore([].concat(...units.map(u => u.cards)));
    const separate = arrangeSeparateBefore();
    // сначала карточки внутри каждого блока, затем блоки и отдельные карточки между собой
    units.forEach(u => {
        if (!u.groups.length || u.cards.length < 2) return;
        const items = u.cards.map(a => ({ a, x: a.x, y: a.y, w: nodeW(a), h: nodeH(a) }));
        arrangeColumns(items);
        items.forEach(it => { it.a.x += it.dx; it.a.y += it.dy; });
        arrangeUnitRect(u);
    });
    arrangeColumns(units);
    units.forEach(u => u.cards.forEach(a => { a.x += u.dx; a.y += u.dy; }));
    fitSpaces();
    separate();
    state.isDirty = true;
    exportState();
    render();
}

// Удаление выделенных карточек разом (с подтверждением): как удаление одной — со связями, программе — каждая карточка
function deleteSelectedCards() {
    if (graphReadOnly) return;
    const cards = selection.filter(a => a && state.anchors.includes(a));
    if (!cards.length) return;
    if (!window.confirm(uiT('Удалить выделенные карточки') + ' (' + cards.length + ')?')) return;
    const ids = new Set(cards.map(a => a.id));
    state.anchors = state.anchors.filter(a => !ids.has(a.id));
    state.relations = state.relations.filter(r => !ids.has(r.fromId) && (r.toGroup || !ids.has(r.toId)));
    if (state.selected && ids.has(state.selected.id)) state.selected = null;
    if (foundCard && ids.has(foundCard.id)) foundCard = null;
    selection = []; selectedSpaces = []; selectedLabels = [];
    state.isDirty = true;
    ids.forEach(id => window.chrome.webview.postMessage(JSON.stringify({ type: 'deleteAnchor', id })));
    window.chrome.webview.postMessage(JSON.stringify({ type: 'relations', data: state.relations }));
    render();
}

function deleteAnchor(card) {
    if (graphReadOnly) return;
    if (!card) return;
    const id = card.id;
    state.anchors = state.anchors.filter(a => a !== card);
    state.relations = state.relations.filter(r =>
        r.fromId !== id && (r.toGroup || r.toId !== id)
    );
    if (state.selected === card) state.selected = null;
    if (foundCard === card) foundCard = null;
    selection = selection.filter(a => a !== card);
    state.isDirty = true;
    window.chrome.webview.postMessage(JSON.stringify({ type: 'deleteAnchor', id }));
    window.chrome.webview.postMessage(JSON.stringify({ type: 'relations', data: state.relations }));
    render();
}

// Выделение областью (ПКМ)
let selection = [];          // выделенные карточки
let selRect = null;          // { x, y, w, h } в мировых координатах (во время рисования)
let selStart = null;         // { x, y } мировые координаты начала ПКМ

// Перетаскивание выделения (ЛКМ)
let dragSelection = null;    // { anchors, offsets:[{dx,dy}], spaces:[{s,dx,dy}] }

// Подложки, которые входят в рамку выделения больше чем наполовину
function spacesInRect(r) {
    return state.spaces.filter(sp => {
        if (!spaceMatchesFilter(sp) || !(sp.w > 0) || !(sp.h > 0)) return false;
        const iw = Math.min(sp.x + sp.w, r.x + r.w) - Math.max(sp.x, r.x);
        const ih = Math.min(sp.y + sp.h, r.y + r.h) - Math.max(sp.y, r.y);
        return iw > 0 && ih > 0 && iw * ih > sp.w * sp.h / 2;
    });
}

// Подложки выделения для переноса вместе с карточками: смещения от точки захвата
function selectionSpaceItems(p) {
    return selectedSpaces.filter(sp => state.spaces.includes(sp)).map(sp => ({ s: sp, dx: p.x - sp.x, dy: p.y - sp.y }));
}

// Подписи (заголовки), которые входят в рамку выделения больше чем наполовину (по площади текста)
function labelsInRect(r) {
    return state.labels.filter(l => {
        if (!labelMatchesFilter(l)) return false;
        const b = labelBounds(l);
        if (!(b.w > 0) || !(b.h > 0)) return false;
        const iw = Math.min(b.x + b.w, r.x + r.w) - Math.max(b.x, r.x);
        const ih = Math.min(b.y + b.h, r.y + r.h) - Math.max(b.y, r.y);
        return iw > 0 && ih > 0 && iw * ih > b.w * b.h / 2;
    });
}

// Подписи выделения для переноса вместе с карточками; рамка темы подписи — вместе с ней
function selectionLabelItems(p) {
    return selectedLabels.filter(l => state.labels.includes(l)).map(l => ({
        l: l, dx: p.x - l.x, dy: p.y - l.y,
        fdx: l.frame ? l.frame.x - l.x : 0, fdy: l.frame ? l.frame.y - l.y : 0
    }));
}
// Выделение есть: карточки, подложки или подписи (можно без карточек — например, несколько заголовков)
function hasSelection() {
    return selection.length > 0 || selectedSpaces.length > 0 || selectedLabels.length > 0;
}

// Точка захвата выделения вне карточек: выделенная подпись, выделенная подложка (с её заголовком)
// или блок, в котором есть выделенная карточка
function selectionGrabAt(sx, sy) {
    if (!hasSelection()) return false;
    const lbl = findLabelAt(sx, sy);
    if (lbl) return selectedLabels.includes(lbl);
    const p = screenToWorld(sx, sy);
    if (selectedSpaces.some(sp => state.spaces.includes(sp) && spaceMatchesFilter(sp) &&
        p.x >= sp.x && p.x <= sp.x + sp.w && p.y >= sp.y && p.y <= sp.y + sp.h)) return true;
    const grp = selection.length ? findGroupAt(p.x, p.y) : null;
    return !!(grp && grp.anchors.some(a => selection.includes(a)));
}

// Перенос всего выделения от точки захвата p (мировые координаты)
function selectionDragFrom(p) {
    return {
        anchors: [...selection],
        offsets: selection.map(an => ({ dx: p.x - an.x, dy: p.y - an.y })),
        spaces: selectionSpaceItems(p),
        labels: selectionLabelItems(p)
    };
}

let foundCard = null;        // карточка, найденная поиском: красная рамка и поверх остальных
let pendingSelDrag = null;   // ПКМ нажата на выделении: потянут — перенос, отпустят — меню

function storyHandleSize(a) {
    const base = Math.max(6, 8 / Math.max(0.4, view.scale));
    if (!a) return base;
    return Math.min(base, Math.max(4, Math.min(nodeW(a), nodeH(a)) * 0.16));
}

function cardUiHit(a, wx, wy) {
    if (!a) return false;
    return infoHit(a, wx, wy) || brainDotHit(a, wx, wy) ||
        noteToggleHit(a, wx, wy) || noteHit(a, wx, wy) || meaningHit(a, wx, wy);
}

function findStoryHandle(sx, sy) {
    const p = screenToWorld(sx, sy);
    // Угол карточки, накрытый другой карточкой (она нарисована выше), нажатие не перехватывает: зона угла
    // растёт при отдалении (8 / масштаб) и иначе накрывала соседнюю мелкую карточку целиком — та «зависала»
    const top = findNode(sx, sy);
    for (let i = state.anchors.length - 1; i >= 0; i--) {
        const a = state.anchors[i];
        if (!cardMatchesFilter(a)) continue;
        if (top && top !== a && drawRank(top, -1) > drawRank(a, i)) continue;
        if (cardUiHit(a, p.x, p.y)) continue;
        const w = nodeW(a);
        const h = nodeH(a);
        const hs = storyHandleSize(a);
        const corners = [
            { i: 0, x: a.x, y: a.y, cur: 'nwse-resize' },
            { i: 1, x: a.x + w, y: a.y, cur: 'nesw-resize' },
            { i: 2, x: a.x, y: a.y + h, cur: 'nesw-resize' },
            { i: 3, x: a.x + w, y: a.y + h, cur: 'nwse-resize' }
        ];
        for (const c of corners) {
            if (Math.abs(p.x - c.x) <= hs && Math.abs(p.y - c.y) <= hs) {
                return { card: a, corner: c.i, cur: c.cur };
            }
        }
    }
    return null;
}

// Порядок отрисовки карточки (больше — выше), как в renderFrame: перетаскиваемая, затем найденная поиском,
// затем ближние слои над дальними, в слое — по порядку в массиве. i — индекс в state.anchors (-1 — найти)
function drawRank(a, i) {
    if (i < 0) i = state.anchors.indexOf(a);
    const top = a === dragNode ? 2 : a === foundCard ? 1 : 0;
    return top * 1e9 + (MAX_DEPTH - nodeDepth(a)) * 1e6 + i;
}

// Карточка под точкой — та, что нарисована выше всех (а не первая по массиву: ближний слой рисуется поверх
// дальнего, и нажатие на видимую карточку не должно уходить накрытой ею)
function findNode(x, y, ignore = null) {
    const skip = !ignore ? [] : (Array.isArray(ignore) ? ignore : [ignore]);
    const p = screenToWorld(x, y);
    let best = null, bestRank = -1;
    for (let i = state.anchors.length - 1; i >= 0; i--) {
        const a = state.anchors[i];
        if (skip.includes(a)) continue;
        if (!cardMatchesFilter(a)) continue;
        if (p.x >= a.x && p.x <= a.x + nodeW(a) && p.y >= a.y && p.y <= a.y + nodeH(a)) {
            const r = drawRank(a, i);
            if (r > bestRank) { best = a; bestRank = r; }
        }
    }
    return best;
}

// Диагностика «зависшей» карточки: нажатие на видимую карточку забрал не она — что именно (graph.log)
function diagCardClick(e) {
    try {
        const top = findNode(e.offsetX, e.offsetY);
        if (!top) return;
        const why = [];
        if (menu.visible) why.push('menu');
        if (findRelStubAt(e.offsetX, e.offsetY)) why.push('relStub');
        if (findLabelAt(e.offsetX, e.offsetY)) why.push('label');
        if (findFrameHandle(e.offsetX, e.offsetY)) why.push('frameHandle');
        const pw = screenToWorld(e.offsetX, e.offsetY);
        const sh = cardUiHit(top, pw.x, pw.y) ? null : findStoryHandle(e.offsetX, e.offsetY);
        if (sh && sh.card !== top) why.push('handle:' + (sh.card.sourceId || sh.card.id));
        if (!why.length) return;
        window.chrome.webview.postMessage(JSON.stringify({ type: 'perf', data: {
            click: top.sourceId || top.id, depth: nodeDepth(top), scale: +view.scale.toFixed(3), takenBy: why.join(',') } }));
    } catch (err) { /* диагностика не мешает работе */ }
}

canvas.oncontextmenu = (e) => { e.preventDefault(); };

canvas.onmousedown = (e) => {

    if (e.button === 0) diagCardClick(e);

    const hadRelHi = !!(highlightRel || highlightDest);
    if (hadRelHi) {
        highlightRel = null;
        highlightDest = null;
        render();
    }

    // Нажатие мимо найденной карточки снимает с неё красную рамку
    if (foundCard) {
        const pf = screenToWorld(e.offsetX, e.offsetY);
        if (state.anchors.indexOf(foundCard) < 0 ||
            pf.x < foundCard.x || pf.x > foundCard.x + nodeW(foundCard) ||
            pf.y < foundCard.y || pf.y > foundCard.y + nodeH(foundCard)) {
            foundCard = null;
            render();
        }
    }

    // Щелчок мимо новой подложки — снимаем красное выделение и опускаем её в свой слой
    if (newSpace) {
        const pw = screenToWorld(e.offsetX, e.offsetY);
        if (state.spaces.indexOf(newSpace) < 0 ||
            pw.x < newSpace.x || pw.x > newSpace.x + newSpace.w ||
            pw.y < newSpace.y || pw.y > newSpace.y + newSpace.h) {
            newSpace = null;
            render();
        }
    }

    // Открытое меню лежит поверх всего: нажатие в нём — только пункт меню, а не кнопки графа, подписи связей
    // и связи под ним
    const inMenu = menu.visible && pointInMenu(e.offsetX, e.offsetY);

    if (e.button === 0 && !inMenu && pointInBackBtn(e.offsetX, e.offsetY)) {
        goBackPosition();
        return;
    }

    if (e.button === 0 && !inMenu && pointInWebBtn(e.offsetX, e.offsetY)) {
        window.chrome.webview.postMessage(JSON.stringify({ type: 'openWeb' }));
        return;
    }

    if (e.button === 0 && !inMenu && pointInSourceBtn(e.offsetX, e.offsetY)) {
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'graphSource',
            source: graphReadOnly ? 'human' : 'ai'
        }));
        return;
    }

    // Кнопка Save
    if (e.button === 0 && !inMenu && pointInSaveBtn(e.offsetX, e.offsetY)) {

        exportView(true);
        window.chrome.webview.postMessage(JSON.stringify({

            type: 'save',

            view: {
                scale: view.scale,
                offsetX: view.offsetX,
                offsetY: view.offsetY,
                filter: displayFilter || 'ALL',
                theme: activeThemeId || '',
                views: viewsByFilter
            }

        }));

        return;
    }

    if (e.button === 0 && !inMenu && pointInStoryBtn(e.offsetX, e.offsetY)) {
        createStoryCard();
        return;
    }

    // Подпись на конце разорванной связи (лежит поверх карточек) — сведения об этом имени
    if (e.button === 0 && !inMenu) {
        const stubCard = findRelStubAt(e.offsetX, e.offsetY);
        if (stubCard) {
            showInfoDialog(stubCard);
            return;
        }
    }

    if (e.button === 0 && !inMenu && pointInSpaceBtn(e.offsetX, e.offsetY)) {
        createSpace();
        return;
    }

    if (e.button === 0 && !inMenu && pointInLabelBtn(e.offsetX, e.offsetY)) {
        createLabel();
        return;
    }

    if (e.button === 0 && !inMenu && pointInSearchBtn(e.offsetX, e.offsetY)) {
        showSearchDialog();
        return;
    }

    if (e.button === 0 && !inMenu && pointInThemeBtn(e.offsetX, e.offsetY)) {
        createThemeCard();
        return;
    }

    if (e.button === 0 && !inMenu && pointInViewBtn(e.offsetX, e.offsetY)) {
        toggleViewPanel();
        return;
    }

    if (e.button === 0 && !inMenu) {
        const mi = hitModeBtn(e.offsetX, e.offsetY);
        if (mi >= 0) {
            const mb = modeButtons()[mi];
            if (mb && !startModeDrag(mb, e.offsetX, e.offsetY)) setDisplayFilter(mb.key, mb.theme);
            return;
        }
        if (!menu.visible && !findNode(e.offsetX, e.offsetY)) {
            const hitRel = findRelationAt(e.offsetX, e.offsetY);
            if (hitRel) {
                setRelHighlight(hitRel);
                render();
                return;
            }
        }
    }

    // ПКМ по карточке — её меню (слой, группа, покраска)
    if (e.button === 2) {

        const card = findNode(e.offsetX, e.offsetY);

        if (selection.length >= 2 && (!card || selection.includes(card))) {
            selRect = null;
            selStart = null;
            if (card || selectionGrabAt(e.offsetX, e.offsetY)) {
                // ПКМ по выделенной карточке (подписи, подложке, блоку выделения) — сразу цепляем всё выделение;
                // меню выделения покажем, если её отпустят, не потянув.
                const pSel = screenToWorld(e.offsetX, e.offsetY);
                pendingSelDrag = {
                    anchors: [...selection],
                    offsets: selection.map(an => ({ dx: pSel.x - an.x, dy: pSel.y - an.y })),
                    spaces: selectionSpaceItems(pSel),
                    labels: selectionLabelItems(pSel),
                    sx: e.offsetX,
                    sy: e.offsetY
                };
                hideMenu();
                render();
                return;
            }
            showMenu(null, null, e.offsetX, e.offsetY, null, null, null, true);
            render();
            return;
        }

        // Подписи лежат поверх карточек — их меню важнее
        const hitLabel = findLabelAt(e.offsetX, e.offsetY);
        if (hitLabel) {
            selection = []; selectedSpaces = []; selectedLabels = [];
            selRect = null;
            selStart = null;
            showMenu(null, null, e.offsetX, e.offsetY, null, null, null, false, hitLabel);
            render();
            return;
        }

        if (card) {
            selection = []; selectedSpaces = []; selectedLabels = [];
            selRect = null;
            selStart = null;
            showMenu(null, card, e.offsetX, e.offsetY);
            render();
            return;
        }

        const hitRel = findRelationAt(e.offsetX, e.offsetY);
        if (hitRel) {
            selection = []; selectedSpaces = []; selectedLabels = [];
            selRect = null;
            selStart = null;
            const pw = screenToWorld(e.offsetX, e.offsetY);
            showMenu(null, null, e.offsetX, e.offsetY, null, hitRel);
            menu.relClickX = pw.x;
            menu.relClickY = pw.y;
            render();
            return;
        }

        const pRmb = screenToWorld(e.offsetX, e.offsetY);
        const hitGroup = findGroupAt(pRmb.x, pRmb.y);
        if (hitGroup) {
            selection = []; selectedSpaces = []; selectedLabels = [];
            selRect = null;
            selStart = null;
            showMenu(null, null, e.offsetX, e.offsetY, hitGroup);
            render();
            return;
        }
        // ПКМ по подложке — тоже начало выделения: отпустили, не потянув, — меню подложки;
        // потянули — выделение карточек на ней, сама подложка в выделение не входит (карточки двигаются без неё)
        const hitSpace = findSpaceAt(e.offsetX, e.offsetY);
        if (hitSpace) {
            selection = []; selectedSpaces = []; selectedLabels = [];
        }

        // ПКМ по пустому месту — начало выделения областью
        const p = screenToWorld(e.offsetX, e.offsetY);
        selStart = { x: p.x, y: p.y, sx: e.offsetX, sy: e.offsetY, space: hitSpace || null };
        selRect = { x: p.x, y: p.y, w: 0, h: 0 };
        return;
    }

    if (menu.visible) {
        const idx = menuItemAtPoint(e.offsetX, e.offsetY);

        if (idx >= 0) {
            const items = getMenuItems();
            const chosen = items[idx];
            const swIdx = menuSwatchAtPoint(chosen, getMenuItemRect(idx), e.offsetX);
            const src = menu.sourceNode;
            const tgt = menu.targetNode;
            const tgtGroup = menu.targetGroup;
            const sp = menu.space;
            const lb = menu.label;
            const ldrop = menu.labelDrop;
            const relHit = menu.relToDelete;
            const relClickX = menu.relClickX;
            const relClickY = menu.relClickY;

            hideMenu();

            if (chosen.disabled || chosen.key === '__sep__') {
                return;
            } else if (chosen.key === '__brain__') {
                const fromId = linkedBrainId(src);
                if (fromId && tgt && tgt.topicType !== 'BRAIN') {
                    tgt.brain = fromId;
                    state.isDirty = true;
                    exportState();
                } else if (tgt && tgt.topicType !== 'BRAIN') {
                    showBrainPickDialog({ kind: 'card', card: tgt });
                }
            } else if (chosen.key === '__reldup__') {
                duplicateFarEnd(relHit, relClickX, relClickY);
            } else if (chosen.key === '__gorel__') {
                goAlongRelation(relHit, relClickX, relClickY);
            } else if (chosen.key.startsWith('__align__:')) {
                alignSelection(chosen.key.slice('__align__:'.length));
            } else if (chosen.key === '__groupselection__') {
                groupCardsTogether(selection);
                selection = []; selectedSpaces = []; selectedLabels = [];
            } else if (chosen.key === '__group__') {
                // src — неподвижная, tgt — перетащенная
                // Обычные карточки — только одной темы; историю можно класть в любой блок
                const sameTheme = src.topicType === tgt.topicType;
                if (!sameTheme && !isStoryCard(src) && !isStoryCard(tgt)) {
                    // разные темы — молча игнорируем
                } else {
                    const gName = src.groupName || src.id;
                    if (!src.groupName) src.groupName = gName;
                    tgt.groupName = gName;
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__ungroup__') {
                tgt.groupName = null;
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__editmeaning__') {
                showMeaningDialog(tgt);
            } else if (chosen.key === '__editnote__') {
                showNoteDialog(tgt);
            } else if (chosen.key === '__brainimg__') {
                showBrainImgPicker(tgt, menu.x, menu.y);
            } else if (chosen.key === '__editimage__') {
                window.chrome.webview.postMessage(JSON.stringify({
                    type: 'editImage',
                    id: tgt.sourceId
                }));
            } else if (chosen.key === '__bare__') {
                // вид «без рамки» — карточке и всем выделенным вместе с ней
                const on = !tgt.bare;
                const cards = selection.includes(tgt) ? selection : [tgt];
                cards.filter(a => a.isName || isStoryCard(a) || isShortcut(a)).forEach(a => { a.bare = on; calcHeight(a); });
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__prims__') {
                // строка разбора по примитивам — истории и всем выделенным историям вместе с ней
                const on = !tgt.showPrims;
                const cards = selection.includes(tgt) ? selection : [tgt];
                cards.filter(a => isStoryCard(a) && !isBrainSourceCard(a)).forEach(a => { a.showPrims = on; calcHeight(a); });
                state.isDirty = true;
                exportState();
                render();
            } else if (chosen.key === '__delimage__') {
                window.chrome.webview.postMessage(JSON.stringify({
                    type: 'deleteImage',
                    id: tgt.sourceId
                }));
            } else if (chosen.key === '__renamegroup__') {
                const card = tgt || groupRenameCard(tgtGroup);
                if (card) showGroupNameDialog(card);
            } else if (chosen.key === '__namegroup__') {
                // Блок неподвижной карточки (src) получает имя брошенной (tgt.id = sourceId BRAIN)
                // Переименовываем только карточки того же topicType — разные темы остаются отдельными блоками
                const oldName = src.groupName || src.id;
                const newName = tgt.id;
                const srcType = src.topicType;
                retargetGroupRelations(oldName + '|' + srcType, newName + '|' + srcType);
                state.anchors.forEach(a => {
                    const inBlock = a.topicType === srcType || isStoryCard(a);
                    if (inBlock && (a.groupName === oldName || a.id === src.id)) {
                        a.groupName = newName;
                    }
                });
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__removetitle__') {
                // Заменяем groupName блока с именем BRAIN обратно на src.id
                const oldName = src.groupName;
                const srcType = src.topicType;
                retargetGroupRelations(oldName + '|' + srcType, src.id + '|' + srcType);
                state.anchors.forEach(a => {
                    if (a.groupName !== oldName) return;
                    if (a.topicType === srcType || isStoryCard(a)) a.groupName = src.id;
                });
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__linkbrain__') {
                if (tgtGroup && !tgt) {
                    showBrainPickDialog({ kind: 'group', gName: tgtGroup.gName });
                } else if (tgt && tgt.topicType !== 'BRAIN') {
                    showBrainPickDialog({ kind: 'card', card: tgt });
                }
            } else if (chosen.key === '__unpaint__') {
                if (tgtGroup && !tgt) {
                    setGroupBrain(tgtGroup.gName, '');
                } else if (tgt) {
                    tgt.brain = null;
                }
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__copywidth__') {
                if (src && tgt) {
                    tgt.w = src.w > 0 ? src.w : cardWidth(src);
                    calcHeight(tgt);
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__copyheight__') {
                if (src && tgt) {
                    calcHeight(tgt);
                    tgt.hUser = src.h;
                    if (tgt.hUser > tgt.h) tgt.h = tgt.hUser;
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__themeinfo__') {
                showThemeDialog(tgt);
            } else if (chosen.key === '__themeopen__') {
                setDisplayFilter(themeTargetKey(tgt), tgt);
            } else if (chosen.key === '__homeadd__' || chosen.key === '__homedel__') {
                window.chrome.webview.postMessage(JSON.stringify({
                    type: 'homeSpace', on: chosen.key === '__homeadd__', topic: themeTargetKey(tgt), title: themeCaption(tgt)
                }));

            } else if (chosen.key === '__spaceanalysis__') {
                sendSpaceAnalysis(sp, 'analysis');
            } else if (chosen.key === '__spacerethink__') {
                sendSpaceAnalysis(sp, 'rethink');
            } else if (chosen.key === '__spaceblind__') {
                sendSpaceAnalysis(sp, 'blind');
            } else if (chosen.key === '__spaceestimate__') {
                sendSpaceAnalysis(sp, 'estimate');
            } else if (chosen.key === '__arrange__') {
                arrangeSelection();
            } else if (chosen.key === '__deleteselection__') {
                deleteSelectedCards();
            } else if (chosen.key === '__selanalysis__') {
                sendSelectionAnalysis('analysis');
            } else if (chosen.key === '__selrethink__') {
                sendSelectionAnalysis('rethink');
            } else if (chosen.key === '__selblind__') {
                sendSelectionAnalysis('blind');
            } else if (chosen.key === '__selestimate__') {
                sendSelectionAnalysis('estimate');
            } else if (chosen.key === '__duplicate__') {
                duplicateCard(tgt);
            } else if (chosen.key === '__shortcut__') {
                showShortcutDialog(tgt);
            } else if (chosen.key === '__gotoorig__') {
                goToShortcutOriginal(tgt);
            } else if (chosen.key === '__resetsize__') {
                if (tgt) {
                    tgt.w = isStoryCard(tgt) ? STORY_W : CARD_W;
                    tgt.hUser = 0;
                    calcHeight(tgt);
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__lineage__') {
                showLineage(tgt);
            } else if (chosen.key === '__layerup__' || chosen.key === '__layerdown__') {
                // Слой карточки: 0 — ближний (100 %), дальше каждый вдвое мельче
                const step = chosen.key === '__layerup__' ? -1 : 1;
                tgt.depth = Math.max(0, Math.min(MAX_DEPTH, nodeDepth(tgt) + step));
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__bgrow__') {
                if (swIdx >= 0) {
                    const c = chosen.swatches[swIdx];
                    const cards = selection.includes(tgt) ? selection : [tgt];
                    cards.filter(a => isStoryCard(a) && !isShortcut(a) && !isBrainSourceCard(a)).forEach(a => { a.bgColor = c; });
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__delete__') {
                deleteAnchor(tgt);
            } else if (chosen.key === '__dupmerge__') {
                replaceDuplicateWithLinks(tgt);
            } else if (chosen.key.startsWith('__del__:')) {
                removeRelation(chosen.key.slice('__del__:'.length));
            } else if (chosen.key === '__labeltext__') {
                showLabelTextDialog(lb);
            } else if (chosen.key === '__labelbigger__') {
                stepLabelFontSize(lb, 1);
            } else if (chosen.key === '__labelsmaller__') {
                stepLabelFontSize(lb, -1);
            } else if (chosen.key.startsWith('__labelsize__:')) {
                setLabelFontSize(lb, Number(chosen.key.slice('__labelsize__:'.length)));
            } else if (chosen.key === '__labelframe__') {
                createLabelFrame(lb);
            } else if (chosen.key === '__labelframeshow__') {
                frameLabel = lb;
            } else if (chosen.key === '__lbbind__' && ldrop) {
                ldrop.label.cardId = ldrop.card.sourceId;
                rebaseCardLabel(ldrop.label);
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__lbunbind__' && ldrop) {
                ldrop.label.cardId = null;
                ldrop.label.cdx = ldrop.label.cdy = 0;
                state.isDirty = true;
                exportState();
            } else if (chosen.key === '__lbcancel__') {
                // подпись уже на месте, привязка прежняя
            } else if (chosen.key === '__labelunbind__') {
                if (lb) {
                    lb.cardId = null;
                    lb.cdx = lb.cdy = 0;
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__labelframedel__') {
                if (lb) {
                    lb.frame = null;
                    if (frameLabel === lb) frameLabel = null;
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__labelsubtheme__') {
                if (lb) {
                    state.isDirty = true;
                    exportState();
                    window.chrome.webview.postMessage(JSON.stringify({
                        type: 'makeSubtheme', labelId: lb.id, text: lb.text, topicType: lb.topicType
                    }));
                }
            } else if (chosen.key === '__deletelabel__') {
                if (lb) {
                    if (frameLabel === lb) frameLabel = null;
                    state.labels = state.labels.filter(x => x !== lb);
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__spacetitle__') {
                showSpaceTitleDialog(sp);
            } else if (chosen.key === '__spaceimgfile__' || chosen.key === '__spaceimgclip__') {
                if (sp) window.chrome.webview.postMessage(JSON.stringify({
                    type: 'spaceImage', id: sp.id, from: chosen.key === '__spaceimgclip__' ? 'clipboard' : 'file' }));
            } else if (chosen.key === '__spaceimgmap__' || chosen.key === '__spaceimgmaplight__') {
                if (sp) window.chrome.webview.postMessage(JSON.stringify({
                    type: 'spaceImage', id: sp.id,
                    from: chosen.key === '__spaceimgmaplight__' ? 'map:computation_light' : 'map:computation' }));
            } else if (chosen.key === '__spaceimgopacity__') {
                if (sp) showSpaceOpacity(sp, menu.x, menu.y);
            } else if (chosen.key === '__spaceimgdel__') {
                if (sp) {
                    sp.img = null;
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__spacefront__') {
                if (sp) {
                    bringSpaceToFront(sp);
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__spaceback__') {
                if (sp) {
                    sendSpaceToBack(sp);
                    state.isDirty = true;
                    exportState();
                }
            } else if (chosen.key === '__deletespace__') {
                if (sp) {
                    state.spaces = state.spaces.filter(s => s !== sp);
                    if (newSpace === sp) newSpace = null;
                    state.isDirty = true;
                    exportState();
                }
            } else if (src && tgtGroup) {
                addGroupRelation(src.id, tgtGroup.key, chosen.key);
            } else if (src && tgt) {
                // бросание карточки на карточку: src — на которую бросили, tgt — брошенная;
                // у типа «переходит в» (dropIsSource) источник — брошенная
                // «… (несу отца)» (__rev__:тип): брошенная — родитель
                const rt = relationTypes.find(r => r.key === chosen.key);
                if (chosen.key.startsWith('__rev__:')) addRelation(tgt.id, src.id, chosen.key.slice(8));
                else if (rt && rt.dropIsSource) addRelation(tgt.id, src.id, chosen.key);
                else addRelation(src.id, tgt.id, chosen.key);
            }

            render();
            return;
        }

        hideMenu();

        // Нажатие мимо меню по карточке не глотаем: после выделения карточки
        // тянутся сразу, а не со второго нажатия (первое уходило на закрытие меню).
        if (!findNode(e.offsetX, e.offsetY)) {
            render();
            return;
        }
    }

    // Shift+ЛКМ по карточке — добавить её в выделение или убрать из него
    if (e.button === 0 && e.shiftKey) {
        const sc = findNode(e.offsetX, e.offsetY);
        if (sc) {
            // Уже выбранная обычным кликом карточка становится первой в выделении
            if (selection.length === 0 && state.selected && state.selected !== sc &&
                state.anchors.indexOf(state.selected) >= 0 && cardMatchesFilter(state.selected)) {
                selection = [state.selected]; selectedSpaces = []; selectedLabels = [];
            }
            const i = selection.indexOf(sc);
            if (i >= 0) selection.splice(i, 1);
            else selection.push(sc);
            state.selected = sc;
            render();
            return;
        }
    }

    // Угол видимой рамки темы — изменение её размера
    if (e.button === 0) {
        const fh = findFrameHandle(e.offsetX, e.offsetY);
        if (fh) {
            const f = frameLabel.frame;
            resizeFrame = { label: frameLabel, corner: fh.i, startX: f.x, startY: f.y, startW: f.w, startH: f.h };
            render();
            return;
        }
    }

    // ЛКМ по выделенной подписи, подложке или блоку выделения (не по карточке) — перенос всего выделения
    if (e.button === 0 && hasSelection() && !findNode(e.offsetX, e.offsetY) && selectionGrabAt(e.offsetX, e.offsetY)) {
        dragSelection = selectionDragFrom(screenToWorld(e.offsetX, e.offsetY));
        render();
        return;
    }

    // ЛКМ по подписи — перетаскивание подписи вместе с рамкой; щелчок без сдвига показывает рамку
    if (e.button === 0) {
        const lbl = findLabelAt(e.offsetX, e.offsetY);
        if (lbl) {
            const pl = screenToWorld(e.offsetX, e.offsetY);
            selection = []; selectedSpaces = []; selectedLabels = [];
            dragLabel = {
                label: lbl, dx: pl.x - lbl.x, dy: pl.y - lbl.y, sx: e.offsetX, sy: e.offsetY, moved: false,
                ox: lbl.x, oy: lbl.y, ocdx: lbl.cdx || 0, ocdy: lbl.cdy || 0,
                fdx: lbl.frame ? lbl.frame.x - lbl.x : 0, fdy: lbl.frame ? lbl.frame.y - lbl.y : 0
            };
            state.selected = null;
            render();
            return;
        }
        // Щелчок мимо подписи и её рамки прячет рамку
        if (frameLabel) {
            frameLabel = null;
            render();
        }
    }

    const storyHandle = (e.button === 0) ? (() => {
        const n = findNode(e.offsetX, e.offsetY);
        const pw = screenToWorld(e.offsetX, e.offsetY);
        if (n && cardUiHit(n, pw.x, pw.y)) return null;
        return findStoryHandle(e.offsetX, e.offsetY);
    })() : null;
    if (storyHandle) {
        const a = storyHandle.card;
        const sc = nodeScale(a);
        resizeStory = {
            card: a,
            corner: storyHandle.corner,
            startX: a.x,
            startY: a.y,
            startW: a.w,
            startH: a.h
        };
        state.selected = a;
        render();
        return;
    }

    const a = findNode(e.offsetX, e.offsetY);
    const p = screenToWorld(e.offsetX, e.offsetY);

    if (e.button === 0 && !a) {
        const gdot = hitGroupBrainDot(e.offsetX, e.offsetY);
        if (gdot) {
            pendingGroupBrain = gdot;
            return;
        }
    }

    if (a) {
        if (selection.length > 0 && selection.includes(a)) {
            // Тащим всё выделение
            dragSelection = selectionDragFrom(p);
        } else {
            selection = []; selectedSpaces = []; selectedLabels = [];
            dragNode = a;
            dragStart.x = a.x;
            dragStart.y = a.y;
            dragOffset.x = p.x - a.x;
            dragOffset.y = p.y - a.y;
            state.selected = a;
        }
    } else {
        if (selection.length > 0) selection = []; selectedSpaces = []; selectedLabels = [];
        const grp = findGroupAt(p.x, p.y);
        if (grp) {
            if (groupPadFullyOnScreen(grp)) {
                dragGroup = {
                    gName: grp.gName,
                    topicType: grp.topicType,
                    key: grp.key,
                    anchors: grp.anchors,
                    offsets: grp.anchors.map(an => ({ dx: p.x - an.x, dy: p.y - an.y })),
                    starts: grp.anchors.map(an => ({ x: an.x, y: an.y }))
                };
            } else {
                isPanning = true;
                panStart.x = e.offsetX;
                panStart.y = e.offsetY;
            }
            state.selected = null;
        } else {
            // угол подложки — размер всегда (и у подложки, что не вся на экране, — если угол виден);
            // край подложки, что не вся на экране, — размер с этой стороны (у видимой целиком край перемещает рамку)
            const handle = findSpaceHandle(e.offsetX, e.offsetY);
            const edgeOff = !handle ? findSpaceEdge(e.offsetX, e.offsetY) : null;
            if (edgeOff && !spaceFullyOnScreen(edgeOff)) {
                bringSpaceToFront(edgeOff);
                resizeSpace = {
                    space: edgeOff,
                    corner: spaceEdgeSide(edgeOff, e.offsetX, e.offsetY),
                    startX: edgeOff.x,
                    startY: edgeOff.y,
                    startW: edgeOff.w,
                    startH: edgeOff.h
                };
                state.selected = null;
            } else if (handle) {
                const s = handle.space;
                bringSpaceToFront(s);
                resizeSpace = {
                    space: s,
                    corner: handle.corner,
                    startX: s.x,
                    startY: s.y,
                    startW: s.w,
                    startH: s.h
                };
                state.selected = null;
            } else {
                const edgeSp = findSpaceEdge(e.offsetX, e.offsetY);
                const spc = edgeSp || findSpaceAt(e.offsetX, e.offsetY);
                if (spc && spaceFullyOnScreen(spc)) {
                    const moveContents = !edgeSp;
                    const items = moveContents ? collectSpaceDragItems(spc) : { cards: [], nested: [], labels: [] };
                    bringSpaceToFront(spc);
                    dragSpace = {
                        space: spc,
                        dx: p.x - spc.x,
                        dy: p.y - spc.y,
                        cards: items.cards.map(an => ({ a: an, dx: p.x - an.x, dy: p.y - an.y })),
                        nested: items.nested.map(o => ({ s: o, dx: p.x - o.x, dy: p.y - o.y })),
                        labels: items.labels.map(l => ({ l: l, dx: p.x - l.x, dy: p.y - l.y }))
                    };
                    state.selected = null;
                } else {
                    isPanning = true;
                    panStart.x = e.offsetX;
                    panStart.y = e.offsetY;
                    state.selected = null;
                }
            }
        }
    }

    render();
};

canvas.onmousemove = (e) => {

    if (moveModeDrag(e.offsetX, e.offsetY)) return;

    if (menu.visible) {
        const idx = menuItemAtPoint(e.offsetX, e.offsetY);
        const sw = idx >= 0 ? menuSwatchAtPoint(getMenuItems()[idx], getMenuItemRect(idx), e.offsetX) : -1;
        if (idx !== menu.hoverIndex || sw !== menu.hoverSwatch) { menu.hoverIndex = idx; menu.hoverSwatch = sw; render(); }
        return;
    }

    // Ховер кнопок Save / Story
    const wasHover = saveBtnHover;
    const wasStoryHover = storyBtnHover;
    const wasSpaceHover = spaceBtnHover;
    const wasSearchHover = searchBtnHover;
    const wasLabelHover = labelBtnHover;
    const wasThemeHover = themeBtnHover;
    const wasSourceHover = sourceBtnHover;
    const wasWebHover = webBtnHover;
    const wasMode = modeBtnHover;
    saveBtnHover = pointInSaveBtn(e.offsetX, e.offsetY);
    storyBtnHover = pointInStoryBtn(e.offsetX, e.offsetY);
    spaceBtnHover = pointInSpaceBtn(e.offsetX, e.offsetY);
    searchBtnHover = pointInSearchBtn(e.offsetX, e.offsetY);
    labelBtnHover = pointInLabelBtn(e.offsetX, e.offsetY);
    themeBtnHover = pointInThemeBtn(e.offsetX, e.offsetY);
    const wasViewHover = viewBtnHover;
    viewBtnHover = pointInViewBtn(e.offsetX, e.offsetY);
    sourceBtnHover = pointInSourceBtn(e.offsetX, e.offsetY);
    webBtnHover = pointInWebBtn(e.offsetX, e.offsetY);
    const wasBackHover = backBtnHover;
    backBtnHover = pointInBackBtn(e.offsetX, e.offsetY);
    modeBtnHover = hitModeBtn(e.offsetX, e.offsetY);
    if (wasBackHover !== backBtnHover) render();
    if (saveBtnHover !== wasHover || storyBtnHover !== wasStoryHover || wasSpaceHover !== spaceBtnHover ||
        wasSearchHover !== searchBtnHover || wasLabelHover !== labelBtnHover || wasThemeHover !== themeBtnHover || wasViewHover !== viewBtnHover || wasSourceHover !== sourceBtnHover || wasWebHover !== webBtnHover ||
        wasMode !== modeBtnHover) render();

    if (resizeFrame) {
        const p = screenToWorld(e.offsetX, e.offsetY);
        const r = resizeFrame;
        const f = r.label.frame;
        let x = r.startX, y = r.startY, w = r.startW, h = r.startH;
        if (r.corner === 0 || r.corner === 2) { x = Math.min(p.x, r.startX + r.startW - FRAME_MIN); w = r.startX + r.startW - x; }
        else { w = Math.max(FRAME_MIN, p.x - r.startX); }
        if (r.corner === 0 || r.corner === 1) { y = Math.min(p.y, r.startY + r.startH - FRAME_MIN); h = r.startY + r.startH - y; }
        else { h = Math.max(FRAME_MIN, p.y - r.startY); }
        f.x = x; f.y = y; f.w = w; f.h = h;
        state.isDirty = true;
        render();
        return;
    }

    if (dragLabel) {
        if (!dragLabel.moved && Math.abs(e.offsetX - dragLabel.sx) <= 3 && Math.abs(e.offsetY - dragLabel.sy) <= 3) {
            return;
        }
        dragLabel.moved = true;
        const p = screenToWorld(e.offsetX, e.offsetY);
        const l = dragLabel.label;
        l.x = p.x - dragLabel.dx;
        l.y = p.y - dragLabel.dy;
        if (l.frame) {
            l.frame.x = l.x + dragLabel.fdx;
            l.frame.y = l.y + dragLabel.fdy;
        }
        // карточка под курсором — подпись, брошенная на неё, привяжется к ней
        hoverTarget = graphReadOnly ? null : findNode(e.offsetX, e.offsetY);
        state.isDirty = true;
        canvas.style.cursor = 'move';
        render();
        return;
    }

    // ПКМ нажата на выделении и сдвинулась — начинаем перенос выделения
    if (pendingSelDrag) {
        if (Math.abs(e.offsetX - pendingSelDrag.sx) > 3 || Math.abs(e.offsetY - pendingSelDrag.sy) > 3) {
            dragSelection = { anchors: pendingSelDrag.anchors, offsets: pendingSelDrag.offsets, spaces: pendingSelDrag.spaces || [],
                labels: pendingSelDrag.labels || [] };
            pendingSelDrag = null;
        }
    }

    // ПКМ-выделение
    if (selStart) {
        const p = screenToWorld(e.offsetX, e.offsetY);
        selRect = {
            x: Math.min(selStart.x, p.x),
            y: Math.min(selStart.y, p.y),
            w: Math.abs(p.x - selStart.x),
            h: Math.abs(p.y - selStart.y)
        };
        render();
        return;
    }

    if (resizeStory) {
        const a = resizeStory.card;
        const sc = Math.max(0.01, nodeScale(a));
        const p = screenToWorld(e.offsetX, e.offsetY);
        const c = resizeStory.corner;
        let x = resizeStory.startX;
        let y = resizeStory.startY;
        let vw = resizeStory.startW * sc;
        let vh = resizeStory.startH * sc;
        if (c === 0) { x = p.x; y = p.y; vw = resizeStory.startX + vw - p.x; vh = resizeStory.startY + vh - p.y; }
        else if (c === 1) { y = p.y; vw = p.x - resizeStory.startX; vh = resizeStory.startY + vh - p.y; }
        else if (c === 2) { x = p.x; vw = resizeStory.startX + vw - p.x; vh = p.y - resizeStory.startY; }
        else { vw = p.x - resizeStory.startX; vh = p.y - resizeStory.startY; }
        const minW = (isStoryCard(a) ? STORY_MIN_W : 120) * sc;
        if (vw < minW) {
            if (c === 0 || c === 2) x = resizeStory.startX + resizeStory.startW * sc - minW;
            vw = minW;
        }
        a.w = vw / sc;
        a.x = x;
        a.y = (c === 0 || c === 1) ? y : a.y;
        // ширина и высота — независимо: картинка вписывается в то, что задано, а не тянет высоту за шириной
        const userH = vh / sc;
        a.hUser = userH;
        calcHeight(a);
        if (a.h > userH + 0.5) {
            // меньше содержимого нельзя: с картинкой — держим наименьшую высоту, без картинки — высота по тексту
            a.hUser = a._imageHeight > 0 ? a.h : 0;
            if (c === 0 || c === 1) a.y = resizeStory.startY + (resizeStory.startH - a.h) * sc;
        }
        state.isDirty = true;
        render();
        return;
    }

    if (resizeSpace) {
        const p = screenToWorld(e.offsetX, e.offsetY);
        const s = resizeSpace.space;
        const c = resizeSpace.corner;
        let x = resizeSpace.startX;
        let y = resizeSpace.startY;
        let w = resizeSpace.startW;
        let h = resizeSpace.startH;
        // углы 0…3 и стороны L, R, T, B
        const moveL = c === 0 || c === 2 || c === 'L', moveR = c === 1 || c === 3 || c === 'R';
        const moveT = c === 0 || c === 1 || c === 'T', moveB = c === 2 || c === 3 || c === 'B';
        if (moveL) { x = p.x; w = resizeSpace.startX + resizeSpace.startW - p.x; }
        if (moveR) w = p.x - resizeSpace.startX;
        if (moveT) { y = p.y; h = resizeSpace.startY + resizeSpace.startH - p.y; }
        if (moveB) h = p.y - resizeSpace.startY;
        if (w < SPACE_MIN_W) {
            if (moveL) x = resizeSpace.startX + resizeSpace.startW - SPACE_MIN_W;
            w = SPACE_MIN_W;
        }
        if (h < SPACE_MIN_H) {
            if (moveT) y = resizeSpace.startY + resizeSpace.startH - SPACE_MIN_H;
            h = SPACE_MIN_H;
        }
        s.x = x; s.y = y; s.w = w; s.h = h;
        state.isDirty = true;
        render();
        return;
    }

    if (dragSpace) {
        const p = screenToWorld(e.offsetX, e.offsetY);
        dragSpace.space.x = p.x - dragSpace.dx;
        dragSpace.space.y = p.y - dragSpace.dy;
        dragSpace.cards.forEach(it => {
            it.a.x = p.x - it.dx;
            it.a.y = p.y - it.dy;
        });
        dragSpace.nested.forEach(it => {
            it.s.x = p.x - it.dx;
            it.s.y = p.y - it.dy;
        });
        dragSpace.labels.forEach(it => {
            it.l.x = p.x - it.dx;
            it.l.y = p.y - it.dy;
        });
        state.isDirty = true;
        motionTick();
        render();
        return;
    }

    // Перетаскивание выделения
    if (dragSelection) {
        const p = screenToWorld(e.offsetX, e.offsetY);
        dragSelection.anchors.forEach((an, i) => {
            an.x = p.x - dragSelection.offsets[i].dx;
            an.y = p.y - dragSelection.offsets[i].dy;
        });
        (dragSelection.spaces || []).forEach(it => {
            it.s.x = p.x - it.dx;
            it.s.y = p.y - it.dy;
        });
        (dragSelection.labels || []).forEach(it => {
            it.l.x = p.x - it.dx;
            it.l.y = p.y - it.dy;
            if (it.l.frame) {
                it.l.frame.x = it.l.x + it.fdx;
                it.l.frame.y = it.l.y + it.fdy;
            }
        });
        state.isDirty = true;
        motionTick();
        render();
        return;
    }

    if (dragGroup) {
        const p = screenToWorld(e.offsetX, e.offsetY);
        dragGroup.anchors.forEach((an, i) => {
            an.x = p.x - dragGroup.offsets[i].dx;
            an.y = p.y - dragGroup.offsets[i].dy;
        });
        hoverTarget = findNode(e.offsetX, e.offsetY, dragGroup.anchors);
        state.isDirty = true;
        motionTick();
        render();
        return;
    }

    if (dragNode) {
        hoverTarget = findNode(e.offsetX, e.offsetY, dragNode);
        const p = screenToWorld(e.offsetX, e.offsetY);
        const newX = p.x - dragOffset.x;
        const newY = p.y - dragOffset.y;
        if (Math.abs(newX - dragNode.x) > 1 || Math.abs(newY - dragNode.y) > 1) state.isDirty = true;
        dragNode.x = newX;
        dragNode.y = newY;
        motionTick();
        render();
        return;
    }

    // Кнопку отпустили вне холста (над панелью, окном, за краем программы) — mouseup не пришёл, прокрутку снимаем
    if (isPanning && e.buttons === 0) isPanning = false;

    if (isPanning) {
        view.offsetX += e.offsetX - panStart.x;
        view.offsetY += e.offsetY - panStart.y;
        panStart.x = e.offsetX;
        panStart.y = e.offsetY;
        motionTick();
        render();
        exportView();
        return;
    }

    const nodeEarly = findNode(e.offsetX, e.offsetY);
    const pEarly = screenToWorld(e.offsetX, e.offsetY);
    const overCardUi = nodeEarly && cardUiHit(nodeEarly, pEarly.x, pEarly.y);
    const stHandle = (!overCardUi) ? findStoryHandle(e.offsetX, e.offsetY) : null;
    if (stHandle && !dragNode && !resizeStory && !dragSpace && !resizeSpace && !dragGroup && !selStart) {
        canvas.style.cursor = stHandle.cur;
        return;
    }

    const fhHover = findFrameHandle(e.offsetX, e.offsetY);
    if (fhHover) {
        canvas.style.cursor = fhHover.cur;
        return;
    }
    if (findLabelAt(e.offsetX, e.offsetY)) {
        canvas.style.cursor = 'move';
        return;
    }

    const node = nodeEarly;
    const p = pEarly;
    const grpPad = !node ? findGroupAt(p.x, p.y) : null;
    const grpMovable = grpPad && groupPadFullyOnScreen(grpPad);
    const handle = !node && !grpPad ? findSpaceHandle(e.offsetX, e.offsetY) : null;
    const edgeSp = !handle && !grpPad ? findSpaceEdge(e.offsetX, e.offsetY) : null;
    const spc = handle ? handle.space : (edgeSp || (!grpPad ? findSpaceAt(e.offsetX, e.offsetY) : null));
    const spaceMovable = spc && spaceFullyOnScreen(spc);
    if (spc !== hoverSpace) hoverSpace = spaceMovable ? spc : null;
    // край подложки, что не вся на экране, — изменение размера с этой стороны
    const edgeResize = edgeSp && !spaceMovable ? spaceEdgeSide(edgeSp, e.offsetX, e.offsetY) : null;
    if (handle) canvas.style.cursor = handle.cur;
    else if (edgeResize) canvas.style.cursor = (edgeResize === 'L' || edgeResize === 'R') ? 'ew-resize' : 'ns-resize';
    else if (grpMovable) canvas.style.cursor = 'grab';
    else if (edgeSp && spaceMovable) canvas.style.cursor = 'move';
    else if (spaceMovable && !node) canvas.style.cursor = 'grab';
    const overM = node && meaningHit(node, p.x, p.y);
    const overToggle = node && noteToggleHit(node, p.x, p.y);
    const overInfo = node && infoHit(node, p.x, p.y);
    const overBrain = node && brainDotHit(node, p.x, p.y);
    const overGroupBrain = !node && hitGroupBrainDot(e.offsetX, e.offsetY);
    const overN = node && !overToggle && noteHit(node, p.x, p.y);
    const nextMeaning = overM ? node : null;
    const nextNote = overN ? node : null;
    const nextToggle = overToggle ? node : null;
    const nextInfo = overInfo ? node : null;
    const nextBrain = overBrain ? node : (overGroupBrain ? { group: true, gName: overGroupBrain.gName } : null);
    if (!handle && !edgeResize && !grpMovable && !(edgeSp && spaceMovable) && !(spaceMovable && !node)) {
        canvas.style.cursor = (overToggle || overInfo || overBrain || overGroupBrain) ? 'pointer'
            : (overM || overN) ? 'text'
            : ((saveBtnHover || storyBtnHover || spaceBtnHover || labelBtnHover || searchBtnHover || themeBtnHover || viewBtnHover || sourceBtnHover || webBtnHover || backBtnHover || modeBtnHover >= 0) ? 'pointer' : 'default');
    } else if (overGroupBrain) {
        canvas.style.cursor = 'pointer';
    }
    // подпись на конце разорванной связи — нажимается
    if (findRelStubAt(e.offsetX, e.offsetY)) canvas.style.cursor = 'pointer';
    const brainHoverChanged = (nextBrain !== hoverBrainDot) &&
        !(nextBrain && hoverBrainDot && nextBrain.group && hoverBrainDot.group && nextBrain.gName === hoverBrainDot.gName);
    if (nextMeaning !== hoverMeaning || nextNote !== hoverNote || nextToggle !== hoverNoteToggle || nextInfo !== hoverInfo || brainHoverChanged) {
        hoverMeaning = nextMeaning;
        hoverNote = nextNote;
        hoverNoteToggle = nextToggle;
        hoverInfo = nextInfo;
        hoverBrainDot = nextBrain;
        render();
    }
};

canvas.onmouseup = (e) => {

    if (modeDrag) {
        endModeDrag(e.button === 0);
        return;
    }

    if (pendingGroupBrain) {
        if (e.button === 0) {
            const again = hitGroupBrainDot(e.offsetX, e.offsetY);
            if (again && again.brainId === pendingGroupBrain.brainId) {
                openBrainInfo(again.brainId);
            }
        }
        pendingGroupBrain = null;
        render();
        return;
    }

    // ПКМ отпустили на выделении, не потянув — меню выделения
    if (pendingSelDrag) {
        pendingSelDrag = null;
        if (e.button === 2) {
            showMenu(null, null, e.offsetX, e.offsetY, null, null, null, true);
            render();
            return;
        }
    }

    // Завершение ПКМ-выделения
    if (e.button === 2 && selStart) {
        const startSpace = selStart.space;
        const moved = Math.abs(e.offsetX - selStart.sx) > 3 || Math.abs(e.offsetY - selStart.sy) > 3;
        if (startSpace && !moved) {
            // ПКМ по подложке без протяжки — её меню
            selStart = null;
            selRect = null;
            showMenu(null, null, e.offsetX, e.offsetY, null, null, startSpace);
            render();
            return;
        }
        if (selRect && (selRect.w > 4 || selRect.h > 4 || (startSpace && moved))) {
            // Выделяем все карточки попавшие в прямоугольник
            selection = state.anchors.filter(a =>
                cardMatchesFilter(a) &&
                a.x + nodeW(a) > selRect.x && a.x < selRect.x + selRect.w &&
                a.y + nodeH(a) > selRect.y && a.y < selRect.y + selRect.h
            );
            const r = {
                x: Math.min(selRect.x, selRect.x + selRect.w), y: Math.min(selRect.y, selRect.y + selRect.h),
                w: Math.abs(selRect.w), h: Math.abs(selRect.h)
            };
            selectedSpaces = spacesInRect(r).filter(sp => sp !== startSpace);
            selectedLabels = labelsInRect(r);
        }
        selStart = null;
        selRect = null;
        if (selection.length >= 2) {
            showMenu(null, null, e.offsetX, e.offsetY, null, null, null, true);
        }
        render();
        return;
    }

    // Завершение перетаскивания выделения
    if (dragSelection) {
        (dragSelection.labels || []).forEach(it => rebaseCardLabel(it.l));
        exportState();
        state.isDirty = true;
        dragSelection = null;
        render();
        return;
    }

    if (resizeStory) {
        calcHeight(resizeStory.card);
        exportState();
        resizeStory = null;
        render();
        return;
    }

    if (resizeFrame) {
        resizeFrame = null;
        exportState();
        render();
        return;
    }

    if (dragLabel) {
        const d = dragLabel;
        dragLabel = null;
        const onCard = d.moved ? hoverTarget : null;
        hoverTarget = null;
        if (d.moved) {
            if (onCard && onCard.sourceId && !graphReadOnly) {
                // брошена на карточку — это выбор привязки, не перенос: подпись возвращается на место, затем меню
                const l = d.label;
                if (l.frame) { l.frame.x += d.ox - l.x; l.frame.y += d.oy - l.y; }
                l.x = d.ox;
                l.y = d.oy;
                l.cdx = d.ocdx;
                l.cdy = d.ocdy;
                menu.labelDrop = { label: l, card: onCard };
                showMenu(null, onCard, e.offsetX + 8, e.offsetY + 8, null, null, null, false, d.label);
                render();
                return;
            }
            // перенос на пустое место: привязанная подпись остаётся при своей карточке на новом месте
            rebaseCardLabel(d.label);
            exportState();
        } else if (d.label.frame) {
            // Щелчок по заголовку показывает или прячет рамку темы
            frameLabel = frameLabel === d.label ? null : d.label;
        }
        render();
        return;
    }

    if (dragSpace || resizeSpace) {
        const moved = dragSpace ? dragSpace.space : (resizeSpace && resizeSpace.space);
        if (moved && overlappingSpaces(moved).length) bringSpaceToFront(moved);
        exportState();
        dragSpace = null;
        resizeSpace = null;
        render();
        return;
    }

    if (dragGroup) {
        const dropCard = hoverTarget || findNode(e.offsetX, e.offsetY, dragGroup.anchors);
        if (dropCard && !dragGroup.anchors.includes(dropCard)) {
            dragGroup.anchors.forEach((an, i) => {
                an.x = dragGroup.starts[i].x;
                an.y = dragGroup.starts[i].y;
            });
            showMenu(dropCard, null, e.offsetX + 8, e.offsetY + 8, {
                gName: dragGroup.gName,
                topicType: dragGroup.topicType,
                key: dragGroup.key,
                anchors: dragGroup.anchors
            });
        } else {
            exportState();
            state.isDirty = true;
        }
        dragGroup = null;
        hoverTarget = null;
        render();
        return;
    }

    if (dragNode) {
        const pDrop = screenToWorld(e.offsetX, e.offsetY);
        const movedCard =
            Math.abs(dragNode.x - dragStart.x) > 3 ||
            Math.abs(dragNode.y - dragStart.y) > 3;
        const menuGrp = (grp) => {
            if (!grp || !grp.anchors || grp.anchors.indexOf(dragNode) >= 0) return null;
            return {
                gName: grp.gName,
                topicType: grp.topicType,
                anchors: grp.anchors,
                key: grp.key || (grp.gName + '|' + (grp.topicType || ''))
            };
        };
        let titleGrp = null;
        if (movedCard && !(hoverTarget && hoverTarget !== dragNode)) {
            titleGrp = menuGrp(findGroupTitleAt(pDrop.x, pDrop.y));
        }
        if (titleGrp) {
            dragNode.x = dragStart.x;
            dragNode.y = dragStart.y;
            showMenu(dragNode, null, e.offsetX + 8, e.offsetY + 8, titleGrp);
            state.isDirty = true;
        } else if (hoverTarget && hoverTarget !== dragNode) {
            dragNode.x = dragStart.x;
            dragNode.y = dragStart.y;
            showMenu(hoverTarget, dragNode, e.offsetX + 8, e.offsetY + 8);
            state.isDirty = true;
        } else {
            const moved =
                Math.abs(dragNode.x - dragStart.x) > 3 ||
                Math.abs(dragNode.y - dragStart.y) > 3;
            if (!moved) {
                dragNode.x = dragStart.x;
                dragNode.y = dragStart.y;
                const p = screenToWorld(e.offsetX, e.offsetY);
                if (brainDotHit(dragNode, p.x, p.y)) {
                    const b = linkedBrainCard(dragNode);
                    if (b) showBrainPreviewDialog(b);
                } else if (infoHit(dragNode, p.x, p.y) || aiHit(dragNode, p.x, p.y)) {
                    showInfoDialog(dragNode);
                } else if (noteToggleHit(dragNode, p.x, p.y)) {
                    toggleNoteExpanded(dragNode);
                } else if (noteHit(dragNode, p.x, p.y)) {
                    showNoteDialog(dragNode);
                } else if (meaningHit(dragNode, p.x, p.y)) {
                    showMeaningDialog(dragNode);
                } else {
                    exportState();
                }
            } else {
                exportState();
                state.isDirty = true;
            }
        }

        dragNode = null;
        hoverTarget = null;
        render();
        return;
    }

    isPanning = false;
};

// Отпускание кнопки над другим элементом страницы холст не видит — прокрутку снимаем и тут
window.addEventListener('mouseup', () => { isPanning = false; if (modeDrag) endModeDrag(false); });
window.addEventListener('blur', () => { isPanning = false; });

canvas.ondblclick = (e) => {
    const lbl = findLabelAt(e.offsetX, e.offsetY);
    if (lbl) {
        showLabelTextDialog(lbl);
        return;
    }

    const a = findNode(e.offsetX, e.offsetY);
    if (!a) return;

    // Ярлык ведёт к оригиналу (кроме нажатия на значок сведений и переключатель описания)
    if (isShortcut(a)) {
        const pt = screenToWorld(e.offsetX, e.offsetY);
        if (!infoHit(a, pt.x, pt.y) && !noteToggleHit(a, pt.x, pt.y)) goToShortcutOriginal(a);
        return;
    }

    // История из текста (у неё есть место текста) — переход к этому месту; первое нажатие могло открыть правку описания
    if (isStoryCard(a) && a.verseKey) {
        const pt = screenToWorld(e.offsetX, e.offsetY);
        if (!infoHit(a, pt.x, pt.y) && !noteToggleHit(a, pt.x, pt.y)) {
            hideMeaningDialog();
            window.chrome.webview.postMessage(JSON.stringify({ type: 'goToText', id: a.sourceId }));
            return;
        }
    }

    if (graphReadOnly) {
        if (!isThemeCard(a)) {
            showInfoDialog(a);
            return;
        }
    }

    // Двойной клик по теме открывает её пространство
    if (isThemeCard(a)) {
        const pt = screenToWorld(e.offsetX, e.offsetY);
        if (!infoHit(a, pt.x, pt.y)) setDisplayFilter(themeTargetKey(a), a);
        return;
    }

    const p = screenToWorld(e.offsetX, e.offsetY);

    // У карточек Мозга текст и смысл не правятся, поэтому двойной клик по ним
    // не проглатывается редакторами, а ведёт во вкладку Мозг, на это же место.
    const textHit = !isBrainSourceCard(a) &&
        (meaningHit(a, p.x, p.y) || noteHit(a, p.x, p.y));
    if (textHit || noteToggleHit(a, p.x, p.y) || infoHit(a, p.x, p.y)) return;

    window.chrome.webview.postMessage(JSON.stringify({
        type: 'dblclick',
        id: a.id
    }));
};

// ===============================
// DRAW NODE
// ===============================
// Ярлык — загнутый уголок: у карточки срезан правый верхний угол (cardShape), на его месте — отогнутый треугольник
const SHORTCUT_FOLD = 40;
function cardShape(a, r) {
    if (!isShortcut(a)) { roundRect(ctx, a.x, a.y, a.w, a.h, r); return; }
    const f = Math.min(SHORTCUT_FOLD, a.w / 3, a.h / 3);
    const { x, y, w, h } = a;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - f, y);
    ctx.lineTo(x + w, y + f);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function drawShortcutCorner(a) {
    if (!isShortcut(a) || a.bare) return;
    const f = Math.min(SHORTCUT_FOLD, a.w / 3, a.h / 3);
    const x = a.x + a.w, y = a.y;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = -1;
    ctx.shadowOffsetY = 1;
    ctx.beginPath();
    ctx.moveTo(x - f, y);
    ctx.lineTo(x, y + f);
    ctx.lineTo(x - f + 6, y + f);
    ctx.quadraticCurveTo(x - f, y + f, x - f, y + f - 6);
    ctx.closePath();
    ctx.fillStyle = '#8fb3d9';
    ctx.fill();
    ctx.restore();
}

// Дубль (копия карточки того же имени или истории, baseId) — маленький значок в правом нижнем углу
const DUPLICATE_MARK = '⧉';
// Концы разорванной связи (длинной, нарисованной обрубками): ближняя к точке нажатия карточка и дальняя,
// которую можно продублировать; иначе null
function brokenRelEnds(rel, wx, wy) {
    if (!rel || rel.toGroup) return null;
    const from = state.anchors.find(a => a.id === rel.fromId || a.sourceId === rel.fromId);
    const to = state.anchors.find(a => a.id === rel.toId || a.sourceId === rel.toId);
    if (!from || !to) return null;
    const cf = nodeCenter(from), ct = nodeCenter(to);
    const p1 = nodeBorderPoint(from, ct.x, ct.y), p2 = nodeBorderPoint(to, cf.x, cf.y);
    if (Math.hypot(p2.x - p1.x, p2.y - p1.y) <= REL_LONG) return null;
    const fromNear = Math.hypot(wx - cf.x, wy - cf.y) <= Math.hypot(wx - ct.x, wy - ct.y);
    const near = fromNear ? from : to, far = fromNear ? to : from;
    if (!canDuplicateCard(far)) return null;
    return { near, far, farIsFrom: !fromNear };
}

// Дубль дальнего конца разорванной связи — рядом с ближней карточкой (со стороны оригинала), связь — на дубль
function duplicateFarEnd(rel, wx, wy) {
    if (graphReadOnly) return;
    const e = brokenRelEnds(rel, wx, wy);
    if (!e) return;
    const { near, far } = e;
    const w = nodeW(far), h = nodeH(far), gap = 60;
    const left = far.x + nodeW(far) / 2 < near.x + nodeW(near) / 2;
    const pref = { x: left ? near.x - gap - w : near.x + nodeW(near) + gap, y: near.y };
    const spot = freeSpotNear(near.topicType, w, h, pref);
    const copy = duplicateCard(far, { x: spot.x, y: spot.y, topicType: near.topicType });
    if (!copy) return;
    if (e.farIsFrom) rel.fromId = copy.id; else rel.toId = copy.id;
    // такая же связь с дублем уже была — повтор убирается
    const same = state.relations.filter(r => r !== rel && !r.toGroup && r.fromId === rel.fromId && r.toId === rel.toId && r.type === rel.type);
    if (same.length) state.relations = state.relations.filter(r => r !== rel);
    setRelHighlight(null);
    state.selected = copy;
    foundCard = copy;
    state.isDirty = true;
    exportState();
    render();
}

function isDuplicateCard(a) {
    return !!a && !!a.baseId && !isShortcut(a);
}

// Оригинал дубля: карточка того же имени (истории) без baseId; нет — другой дубль того же имени
function duplicateOriginal(d) {
    if (!isDuplicateCard(d)) return null;
    const others = state.anchors.filter(a => a !== d && !isShortcut(a));
    return others.find(a => !a.baseId && (a.sourceId === d.baseId || a.id === d.baseId)) ||
        others.find(a => a.baseId === d.baseId) || null;
}

// «Заменить связью»: связи дубля переходят на оригинал (петли и повторы убираются), дубль удаляется
function replaceDuplicateWithLinks(d) {
    if (graphReadOnly) return;
    const orig = duplicateOriginal(d);
    if (!orig) return;
    const isDup = (id) => id === d.id || id === d.sourceId;
    const oid = orig.id;
    state.relations.forEach(r => {
        if (isDup(r.fromId)) r.fromId = oid;
        if (!r.toGroup && isDup(r.toId)) r.toId = oid;
    });
    const seen = new Set();
    state.relations = state.relations.filter(r => {
        if (!r.toGroup && r.fromId === r.toId) return false;
        const k = r.fromId + '|' + r.toId + '|' + r.type + '|' + (r.toGroup ? 1 : 0);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    });
    deleteAnchor(d);
    state.selected = orig;
    foundCard = orig;
    exportState();
    render();
}

function drawNode(a) {

    const k = nodeScale(a);
    const dim = lineageDimCard(a);

    if (k === 1) {
        if (dim) { ctx.save(); ctx.globalAlpha = LINEAGE_DIM; }
        drawNodeBody(a);
        drawShortcutCorner(a);
        if (dim) ctx.restore();
        return;
    }

    // Масштабируем вокруг левого верхнего угла: точка привязки карточки
    // остаётся на месте, вся внутренняя разметка считается как обычно
    ctx.save();
    if (dim) ctx.globalAlpha = LINEAGE_DIM;
    ctx.translate(a.x, a.y);
    ctx.scale(k, k);
    ctx.translate(-a.x, -a.y);
    drawNodeBody(a);
    drawShortcutCorner(a);
    ctx.restore();
}


function drawNodeBody(a) {
    if (isThemeCard(a)) {
        drawThemeCard(a);
        return;
    }
    const radius = 10;
    const padding = 10;
    const headerHeight = 5;

    const isStory = isStoryCard(a);
    const bare = !!a.bare;      // без рамки и подложки: картинка, текст и значки; имя — на сером полупрозрачном фоне

    if (!bare) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = isStory ? (a.bgColor || STORY_COLOR) : '#2d2d30';
        cardShape(a, radius);
        ctx.fill();
        ctx.restore();
    }

    ctx.save();
    cardShape(a, radius);
    ctx.clip();

    a._brainDot = null;
    const brainColor = cardBrainColor(a);
    const dotR = brainDotR(a);
    const dotGap = brainColor ? brainDotGap(a) : 0;

    for (const r of cardImageRects(a).rects) {
        if (r.glyph || isBrainGlyph(a)) {             // иллюстрация стадии — на светлой подложке (SVG с прозрачным фоном)
            ctx.fillStyle = '#c4c0b4';
            ctx.fillRect(a.x + r.x, a.y + headerHeight + r.y, r.w, r.h);
        }
        drawCardImage(r.img, a.x + r.x, a.y + headerHeight + r.y, r.w, r.h);
    }

    if (cardHasPrimLetter(a)) {
        ctx.strokeStyle = '#ff3b3b';
        ctx.lineWidth = 3;
        cardShape(a, radius);
        ctx.stroke();
    }

    const destCard = highlightDestCards().includes(a);
    if (a === foundCard) {
        ctx.strokeStyle = '#ff3b3b';
        ctx.lineWidth = 3;
        cardShape(a, radius);
        ctx.stroke();
    } else if (destCard) {
        ctx.strokeStyle = '#ff3b3b';
        ctx.lineWidth = 2.5;
        cardShape(a, radius);
        ctx.stroke();
    } else if (state.selected === a) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        cardShape(a, radius);
        ctx.stroke();
    }

    if (a === hoverTarget) {
        ctx.strokeStyle = '#00ffcc';
        ctx.lineWidth = 2;
        cardShape(a, radius);
        ctx.stroke();
    }

    if (selection.includes(a)) {
        ctx.strokeStyle = '#ffaa00';
        ctx.lineWidth = 2;
        cardShape(a, radius);
        ctx.stroke();
    }

    ctx.textBaseline = 'top';

    let y = a.y + headerHeight + (a._imageHeight || 0) + padding;
    const textX0 = a.x + padding + (brainColor ? dotGap : 0);

    // без подложки текст читается поверх картинок и линий за счёт тени; имя — на сером полупрозрачном фоне,
    // как подписи имён в темах картинок
    if (bare) {
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = 3;
    }
    const bareNameBg = (lines, lh) => {
        if (!bare || !lines.length) return;
        let w = 0;
        for (const l of lines) w = Math.max(w, ctx.measureText(typeof l === 'string' ? l : l.text).width);
        const padX = 5, padY = 2;
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(textX0 - padX, y - padY, w + 2 * padX, lines.length * lh + 2 * padY, 4);
        else ctx.rect(textX0 - padX, y - padY, w + 2 * padX, lines.length * lh + 2 * padY);
        ctx.fill();
        ctx.restore();
    };

    if (isStory) {
        const titleLines = a._storyTitleLines || [];
        const meanLines = a._storyMeanLines || [];
        if (brainColor && (titleLines.length || meanLines.length)) {
            const firstH = titleLines.length ? (a._titleLineH || STORY_TITLE_LH) : (a._meanLineH || STORY_MEAN_LH);
            const cx = a.x + padding + dotR;
            const cy = y + firstH * 0.48;
            drawBrainDotAt(cx, cy, dotR, brainColor, hoverBrainDot === a);
            a._brainDot = { x: cx - a.x, y: cy - a.y, r: dotR };
        }
        ctx.font = STORY_TITLE_CSS;
        bareNameBg(titleLines, a._titleLineH || STORY_TITLE_LH);
        ctx.fillStyle = STORY_TITLE_COLOR;
        for (const line of titleLines) {
            ctx.fillText(line, textX0, y);
            y += a._titleLineH || STORY_TITLE_LH;
        }
        if (titleLines.length && meanLines.length) y += 4;
        ctx.font = STORY_MEAN_FONT + 'px Segoe UI';
        ctx.fillStyle = '#fff';
        for (const line of meanLines) {
            ctx.fillText(line, textX0, y);
            y += a._meanLineH || STORY_MEAN_LH;
        }
        const primLines = a._storyPrimLines || [];
        if (primLines.length) {
            y += 4;
            ctx.font = STORY_PRIM_FONT + 'px Segoe UI';
            bareNameBg(primLines, STORY_PRIM_LH);
            ctx.fillStyle = STORY_PRIM_COLOR;
            for (const line of primLines) {
                ctx.fillText(line, textX0, y);
                y += STORY_PRIM_LH;
            }
        }
        const stepLines = a._storyStepLines || [];
        if (stepLines.length) {
            y += 4;
            ctx.font = STORY_STEP_FONT + 'px Segoe UI';
            bareNameBg(stepLines, STORY_STEP_LH);
            ctx.fillStyle = STORY_STEP_COLOR;
            for (const line of stepLines) {
                ctx.fillText(line, textX0, y);
                y += STORY_STEP_LH;
            }
        }
    }

    if (!isStory && a._nameTitleLines) {
        const titleLines = a._nameTitleLines, meanLines = a._storyMeanLines || [];
        const tLH = a._titleLineH || 16, mLH = a._meanLineH || 16;
        if (brainColor && (titleLines.length || meanLines.length)) {
            const cx = a.x + padding + dotR;
            const cy = y + (titleLines.length ? tLH : mLH) * 0.48;
            drawBrainDotAt(cx, cy, dotR, brainColor, hoverBrainDot === a);
            a._brainDot = { x: cx - a.x, y: cy - a.y, r: dotR };
        }
        // имя — белым, перевод в скобках — серым, шрифтом названия
        ctx.font = (a._nameTitleFont || 14) + 'px Segoe UI';
        bareNameBg(titleLines, tLH);
        const nameLen = a._nameTitleLen || 0;
        for (const line of titleLines) {
            const cut = Math.max(0, Math.min(line.text.length, nameLen - line.start));
            const namePart = line.text.slice(0, cut), rest = line.text.slice(cut);
            let x = textX0;
            if (namePart) { ctx.fillStyle = '#fff'; ctx.fillText(namePart, x, y); x += ctx.measureText(namePart).width; }
            if (rest) { ctx.fillStyle = STORY_TITLE_COLOR; ctx.fillText(rest, x, y); }
            y += tLH;
        }
        if (titleLines.length && meanLines.length) y += 4;
        ctx.font = (a._nameMeanFont || 14) + 'px Segoe UI';
        ctx.fillStyle = '#fff';
        for (const line of meanLines) {
            ctx.fillText(line, textX0, y);
            y += mLH;
        }
    }

    const layout = a._layout;
    const mStart = layout ? layout.mStart : -1;
    const trStart = layout && layout.trStart != null ? layout.trStart : (a.topic || '').length;
    const lines = (isStory || a._nameTitleLines) ? [] : ((layout && layout.lines) ? layout.lines : (a._lines || []).map(t => ({ text: t })));

    ctx.font = (a._titleBold ? 'bold ' : '') + (a._font || 14) + 'px Segoe UI';
    let nameLineIndex = 0;
    for (const line of lines) {
        const text = line.text != null ? line.text : line;
        const lineH = a._lineH || 16;
        if (brainColor && nameLineIndex === 0) {
            const cx = a.x + padding + dotR;
            const cy = y + lineH * 0.48;
            drawBrainDotAt(cx, cy, dotR, brainColor, hoverBrainDot === a);
            a._brainDot = { x: cx - a.x, y: cy - a.y, r: dotR };
        }
        nameLineIndex += 1;
        if (line.start == null) {
            ctx.fillStyle = '#fff';
            ctx.fillText(text, textX0, y);
            y += lineH;
            continue;
        }
        const meanFrom = mStart >= 0 ? mStart : Number.POSITIVE_INFINITY;
        const slice = (fromAbs, toAbs) => {
            const s = Math.max(0, fromAbs - line.start);
            const e = Math.min(text.length, toAbs - line.start);
            return e > s ? text.slice(s, e) : '';
        };
        const namePart = slice(0, trStart);
        const trPart = slice(trStart, meanFrom);
        const meanPart = mStart >= 0 ? slice(mStart, Number.POSITIVE_INFINITY) : '';

        let x = textX0;
        ctx.font = cardNameFont(a);
        if (namePart) {
            ctx.fillStyle = '#fff';
            ctx.fillText(namePart, x, y);
            x += ctx.measureText(namePart).width;
        }
        if (trPart) {
            ctx.fillStyle = '#c8c8c8';
            ctx.fillText(trPart, x, y);
            x += ctx.measureText(trPart).width;
        }
        if (meanPart) {
            ctx.font = cardMeanFont(a);
            ctx.fillStyle = (hoverMeaning === a) ? '#ffffff' : '#fff';
            ctx.fillText(meanPart, x, y + cardMeanShift(a));
        }
        y += lineH;
    }

    const noteLines = noteVisibleLines(a);
    if (noteLines.length) {
        if (storyHeadHeight(a) > 0) {
            y += 6;
        }
        ctx.font = (a._noteFont || 12) + 'px Segoe UI';
        const noteColor = (hoverNote === a) ? '#ececec' : '#c8c8c8';
        ctx.fillStyle = noteColor;
        const lh = a._noteLineH || 16;
        for (const line of noteLines) {
            const t = noteLineText(line);
            const indent = (line && line.indent) || 0;
            if (line && line.bullet) {
                const r = Math.max(1.6, (a._noteFont || 12) * 0.18);
                ctx.beginPath();
                ctx.arc(a.x + padding + 5, y + lh * 0.42, r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillText(t, a.x + padding + indent, y);
            y += lh;
        }
        if (noteHasMore(a)) {
            const mark = a.noteExpanded ? '▴' : '▾';
            ctx.fillStyle = (hoverNoteToggle === a) ? '#eeeeee' : '#888888';
            ctx.font = (a._noteFont || 12) + 'px Segoe UI';
            ctx.textAlign = 'center';
            ctx.fillText(mark, a.x + a.w / 2, y);
            ctx.textAlign = 'left';
            y += a._noteLineH || 16;
        }
        ctx.font = (a._font || 14) + 'px Segoe UI';
    }

    ctx.textBaseline = 'top';
    const fy = a.y + a.h - 20;
    let fx = a.x + padding;
    a._infoRect = null;
    if (a.isName || isStoryCard(a)) {
        ctx.font = (cardStyle.footFont + 7) + 'px Segoe UI';
        ctx.fillStyle = (hoverInfo === a) ? '#9cdcfe' : '#aaaaaa';
        ctx.fillText(INFO_CHAR, fx, fy - 3);
        const iw = ctx.measureText(INFO_CHAR).width;
        a._infoRect = { x: padding - 4, y: a.h - 26, w: iw + 8, h: 26 };
        fx += iw + 6;
    }
    ctx.font = cardStyle.footFont + 'px Segoe UI';
    ctx.fillStyle = '#888';
    let foot = a.topicType || '';
    if (a.source && a.source !== a.topicType) {
        foot = foot ? (foot + ' · ' + a.source) : a.source;
    }
    if (isShortcut(a)) {
        const o = shortcutOriginal(a);
        foot = '⤷ ярлык' + (o ? ' · ' + topicLabel(o.topicType) : '');
    }
    // без рамки подпись топика не нужна: у ярлыка — только его знак
    if (bare) foot = isShortcut(a) ? '⤷' : '';
    // знак архетипа — в правом нижнем углу, подпись топика его не заходит
    let footRight = a.x + a.w - padding;
    footRight = drawAiBadge(a, footRight, bare);
    if (!isShortcut(a) && archetypeOrigins.has(a.sourceId)) {
        // крупно — как знак сведений слева; низом — по низу подвала
        ctx.font = archetypeFont();
        ctx.fillStyle = '#c8a96e';
        const mw = ctx.measureText(ARCHETYPE_MARK).width;
        ctx.textBaseline = 'bottom';
        ctx.fillText(ARCHETYPE_MARK, footRight - mw, a.y + a.h - 3);
        ctx.textBaseline = 'top';
        footRight -= mw + 6;
        ctx.font = cardStyle.footFont + 'px Segoe UI';
        ctx.fillStyle = '#888';
    }
    if (isDuplicateCard(a)) {
        // крупно — как знак архетипа; низом — по низу подвала
        ctx.font = (cardStyle.footFont + 12) + 'px Segoe UI Symbol, Segoe UI';
        ctx.fillStyle = '#9aa4b0';
        const mw = ctx.measureText(DUPLICATE_MARK).width;
        ctx.textBaseline = 'bottom';
        ctx.fillText(DUPLICATE_MARK, footRight - mw, a.y + a.h - 3);
        ctx.textBaseline = 'top';
        footRight -= mw + 6;
        ctx.font = cardStyle.footFont + 'px Segoe UI';
        ctx.fillStyle = '#888';
    }
    ctx.fillText(
        ellipsize(ctx, foot, footRight - fx),
        fx,
        fy
    );

    ctx.restore();
}

function ellipsize(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 0) {
        t = t.slice(0, -1);
        if (ctx.measureText(t + '…').width <= maxWidth) return t + '…';
    }
    return '';
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

// ===============================
// SAVE / STORY BUTTONS
// ===============================
let saveBtnHover = false;
let storyBtnHover = false;
let sourceBtnHover = false;
let webBtnHover = false;

// Переключение между своим графом и графом ИИ (левый верхний угол)
function getSourceBtnRect() {
    return { x: SAVE_BTN.margin, y: SAVE_BTN.margin, w: 104, h: SAVE_BTN.h };
}

function pointInSourceBtn(px, py) {
    return pointInRect(px, py, getSourceBtnRect());
}

function drawSourceBtn() {
    drawUiBtn(
        getSourceBtnRect(),
        sourceBtnHover,
        graphReadOnly ? '#3d5a80' : '#5a3d6e',
        graphReadOnly ? '#4a6d99' : '#6e4c86',
        graphReadOnly ? 'My graph' : 'AI graph'
    );
}

// Запуск веб-версии (программа запускает сайт и открывает браузер); на самом сайте кнопки нет
const WEB_BTN_SHOWN = !window.GT_WEB_HOST;

function getWebBtnRect() {
    const s = getSourceBtnRect();
    return { x: s.x + s.w + 8, y: s.y, w: 64, h: SAVE_BTN.h };
}

function pointInWebBtn(px, py) {
    return WEB_BTN_SHOWN && pointInRect(px, py, getWebBtnRect());
}

function drawWebBtn() {
    if (!WEB_BTN_SHOWN) return;
    drawUiBtn(getWebBtnRect(), webBtnHover, '#2a5578', '#35689a', 'Web');
}

// ===============================
// ВОЗВРАТ К ПРЕДЫДУЩЕЙ ПОЗИЦИИ: перед каждым переходом (смена темы/пространства, переход к карточке, по связи,
// центрирование) запоминается, где был граф — пространство, тема, масштаб, сдвиг; кнопка «←» (и Alt+←)
// возвращает туда. Сам возврат в историю не пишется.
// ===============================
const POS_HISTORY_MAX = 50;
let posHistory = [];
let posRestoring = false;
let posLastPushAt = 0;
let backBtnHover = false;

function currentPosition() {
    return { filter: displayFilter, themeId: activeThemeId, scale: view.scale, offsetX: view.offsetX, offsetY: view.offsetY };
}

function samePosition(a, b) {
    return a && b && a.filter === b.filter && a.themeId === b.themeId && Math.abs(a.scale - b.scale) < 1e-6 &&
        Math.abs(a.offsetX - b.offsetX) < 2 && Math.abs(a.offsetY - b.offsetY) < 2;
}

// Запомнить текущую позицию перед переходом; несколько шагов одного перехода (тема, затем центрирование) —
// одна запись
function rememberPosition() {
    if (posRestoring || !viewReady) return;
    const now = performance.now();
    if (now - posLastPushAt < 300) return;
    const p = currentPosition();
    if (samePosition(posHistory[posHistory.length - 1], p)) return;
    posHistory.push(p);
    if (posHistory.length > POS_HISTORY_MAX) posHistory.shift();
    posLastPushAt = now;
}

function goBackPosition() {
    const cur = currentPosition();
    let p = posHistory.pop();
    while (p && samePosition(p, cur)) p = posHistory.pop();
    if (!p) { render(); return; }
    posRestoring = true;
    try {
        if (p.filter !== displayFilter || p.themeId !== activeThemeId) {
            resetInteraction();
            saveCurrentView();
            displayFilter = p.filter;
            activeThemeId = p.themeId;
        }
        view.scale = p.scale;
        view.offsetX = p.offsetX;
        view.offsetY = p.offsetY;
        saveCurrentView();
        exportView(true);
        render();
    } finally {
        posRestoring = false;
    }
}

function getBackBtnRect() {
    const b = WEB_BTN_SHOWN ? getWebBtnRect() : getSourceBtnRect();
    return { x: b.x + b.w + 8, y: b.y, w: 40, h: SAVE_BTN.h };
}

function pointInBackBtn(px, py) {
    return pointInRect(px, py, getBackBtnRect());
}

function drawBackBtn() {
    const b = getBackBtnRect();
    const on = posHistory.length > 0;
    ctx.save();
    if (!on) ctx.globalAlpha = 0.45;
    drawUiBtn(b, on && backBtnHover, '#3f4f5f', '#53697e', '←');
    ctx.restore();
}

window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.key !== 'ArrowLeft') return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault();
    goBackPosition();
});

function drawReadOnlyBanner() {
    if (!graphReadOnly) return;
    const b = getBackBtnRect();
    const text = uiT(graphBanner || 'Граф ИИ · только просмотр');
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '13px Segoe UI';
    const w = ctx.measureText(text).width + 20;
    const x = b.x + b.w + 8;
    ctx.fillStyle = 'rgba(40, 32, 60, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x, b.y, w, b.h, SAVE_BTN.r);
    ctx.fill();
    ctx.fillStyle = '#d9c8ff';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 10, b.y + b.h / 2);
    ctx.restore();
}
let searchBtnHover = false;

function drawUiBtn(b, hover, fill, fillHover, label) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 6;

    ctx.fillStyle = hover ? fillHover : fill;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, SAVE_BTN.r);
    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Segoe UI';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2);
    ctx.textAlign = 'left';

    ctx.restore();
}

function drawSaveBtn() {
    if (graphReadOnly) return;
    drawUiBtn(
        getSaveBtnRect(),
        saveBtnHover,
        state.isDirty ? '#aa2222' : '#2e7d4f',
        state.isDirty ? '#cc3333' : '#4a9e6b',
        'Save'
    );
}

function drawStoryBtn() {
    if (graphReadOnly) return;
    drawUiBtn(
        getStoryBtnRect(),
        storyBtnHover,
        '#3d5a80',
        '#4a6d99',
        'Story'
    );
}

function drawSpaceBtn() {
    if (graphReadOnly) return;
    drawUiBtn(
        getSpaceBtnRect(),
        spaceBtnHover,
        '#4a4a58',
        '#5c5c6c',
        'Space'
    );
}

function drawLabelBtn() {
    if (graphReadOnly) return;
    drawUiBtn(
        getLabelBtnRect(),
        labelBtnHover,
        '#3f5f55',
        '#4f7468',
        'Label'
    );
}

function drawSearchBtn() {
    drawUiBtn(
        getSearchBtnRect(),
        searchBtnHover,
        '#3f5566',
        '#4c677b',
        'Search'
    );
}

function drawViewBtn() {
    drawUiBtn(getViewBtnRect(), viewBtnHover || !!(viewPanel && viewPanel.style.display !== 'none'), '#3d4650', '#4d5864', 'View');   // кнопки графа — по-английски
}

// Панель «Вид»: ползунки размеров карточек; изменение сразу перестраивает карточки, отпускание — сохраняет в виде графа
const VIEW_GROUPS = [
    { title: 'Карточки имён', fields: [
        { key: 'cardW', label: 'Ширина карточки', min: 160, max: 520, step: 10 },
        { key: 'nameFont', label: 'Шрифт имени и перевода', min: 14, max: 60, step: 1 },
        { key: 'nameMeanFont', label: 'Шрифт смысла имени', min: 14, max: 60, step: 1 },
        { key: 'noteFont', label: 'Шрифт описания имени', min: 10, max: 40, step: 1 }
    ] },
    { title: 'Истории', fields: [
        { key: 'storyW', label: 'Ширина истории', min: 200, max: 700, step: 10 },
        { key: 'storyTitleFont', label: 'Шрифт названия', min: 14, max: 60, step: 1 },
        { key: 'storyMeanFont', label: 'Шрифт смысла', min: 14, max: 60, step: 1 },
        { key: 'storyNoteFont', label: 'Шрифт текста истории', min: 10, max: 40, step: 1 }
    ] },
    { title: 'Общее', fields: [
        { key: 'footFont', label: 'Подпись внизу карточки', min: 9, max: 30, step: 1 },
        { key: 'spaceFont', label: 'Шрифт заголовка подложки', min: 16, max: 90, step: 1 },
        { key: 'groupFont', label: 'Шрифт заголовка группы', min: 14, max: 90, step: 1 }
    ] }
];
const VIEW_FIELDS = VIEW_GROUPS.reduce((all, g) => all.concat(g.fields), []);
let viewPanel = null;
let viewRecalcRaf = 0;

// Ползунки панели «Вид» — тонкие и приглушённые: серая дорожка, небольшой серый бегунок
const VIEW_PANEL_CSS = '.gtv-row{display:grid;grid-template-columns:1fr 96px 26px;align-items:center;gap:8px;margin:3px 0;color:#aaa;font-size:12px}' +
    '.gtv-row span:last-child{text-align:right;color:#888;font-variant-numeric:tabular-nums}' +
    '.gtv-row input{-webkit-appearance:none;appearance:none;width:96px;height:14px;margin:0;background:transparent;cursor:pointer}' +
    '.gtv-row input::-webkit-slider-runnable-track{height:2px;background:#4a4a4f;border-radius:1px}' +
    '.gtv-row input::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:10px;margin-top:-4px;border-radius:50%;background:#9a9aa2;border:0}' +
    '.gtv-row input:hover::-webkit-slider-thumb{background:#c4c4cc}' +
    '.gtv-row input::-moz-range-track{height:2px;background:#4a4a4f}' +
    '.gtv-row input::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:#9a9aa2;border:0}' +
    '.gtv-grp{margin:8px 0 2px;padding-top:5px;border-top:1px solid #3a3a3c;color:#bbb;font-size:11px;font-weight:600;letter-spacing:.04em}';

function ensureViewPanel() {
    if (viewPanel) return viewPanel;
    const st = document.createElement('style');
    st.textContent = VIEW_PANEL_CSS;
    document.head.appendChild(st);
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:none;position:fixed;z-index:900;width:300px;background:#252526;border:1px solid #444;' +
        'border-radius:6px;padding:8px 12px 10px;box-shadow:0 6px 18px rgba(0,0,0,0.45);font:12px Segoe UI,sans-serif;color:#ccc';
    wrap.innerHTML = '<div style="display:flex;align-items:center;margin-bottom:2px"><b style="font-size:13px;font-weight:600">' + uiT('Вид карточек') + '</b>' +
        '<span style="flex:1"></span><button data-close="1" style="background:none;border:0;color:#888;font-size:14px;cursor:pointer">✕</button></div>' +
        VIEW_GROUPS.map(g => '<div class="gtv-grp">' + uiT(g.title) + '</div>' +
            g.fields.map(f => '<label class="gtv-row"><span>' + uiT(f.label) + '</span>' +
                '<input type="range" data-key="' + f.key + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '">' +
                '<span data-val="' + f.key + '"></span></label>').join('')).join('') +
        '<div style="display:flex;gap:8px;margin-top:8px;align-items:center"><button data-reset="1" style="background:#333;color:#ccc;border:1px solid #4a4a4a;' +
        'border-radius:4px;padding:3px 10px;cursor:pointer;white-space:nowrap;font-size:12px">' + uiT('По умолчанию') + '</button>' +
        '<span style="color:#777;font-size:11px">' + uiT('Ширина, заданная вручную, не меняется') + '</span></div>';
    wrap.addEventListener('mousedown', e => e.stopPropagation());
    wrap.addEventListener('wheel', e => e.stopPropagation());
    wrap.querySelector('[data-close]').addEventListener('click', () => toggleViewPanel(false));
    wrap.querySelectorAll('input[data-key]').forEach(inp => {
        inp.addEventListener('input', () => setCardStyle(inp.dataset.key, Number(inp.value), false));
        inp.addEventListener('change', () => setCardStyle(inp.dataset.key, Number(inp.value), true));
    });
    wrap.querySelector('[data-reset]').addEventListener('click', () => {
        Object.keys(CARD_STYLE_DEFAULT).forEach(k => setCardStyle(k, CARD_STYLE_DEFAULT[k], false));
        syncViewPanel();
        exportView(true);
    });
    document.body.appendChild(wrap);
    viewPanel = wrap;
    return wrap;
}

function syncViewPanel() {
    if (!viewPanel) return;
    VIEW_FIELDS.forEach(f => {
        const inp = viewPanel.querySelector('input[data-key="' + f.key + '"]');
        if (inp) inp.value = cardStyle[f.key];
        const v = viewPanel.querySelector('[data-val="' + f.key + '"]');
        if (v) v.textContent = cardStyle[f.key];
    });
}

function toggleViewPanel(show) {
    const w = ensureViewPanel();
    const open = show === undefined ? w.style.display === 'none' : show;
    if (open) {
        const b = getViewBtnRect();
        const top = Math.max(8, Math.min(b.y, window.innerHeight - 560));
        w.style.top = top + 'px';
        w.style.right = (window.innerWidth - b.x + 10) + 'px';
        w.style.maxHeight = (window.innerHeight - top - 8) + 'px';
        w.style.overflowY = 'auto';
        syncViewPanel();
    }
    w.style.display = open ? 'block' : 'none';
    render();
}

// Новое значение вида: ширина — у карточек со стандартной шириной (прежней или по умолчанию), шрифты — у всех; пересчёт
function setCardStyle(key, value, persist) {
    if (!(key in CARD_STYLE_DEFAULT) || !isFinite(value)) return;
    const prev = cardStyle[key];
    cardStyle[key] = value;
    if (key === 'cardW' || key === 'storyW') {
        const story = key === 'storyW';
        const old = story ? OLD_STORY_W : OLD_CARD_W;
        state.anchors.forEach(a => {
            if (isThemeCard(a) || isStoryCard(a) !== story) return;
            if (a.w === prev || a.w === old) a.w = value;
        });
    }
    applyCardStyle();
    if (viewPanel) {
        const v = viewPanel.querySelector('[data-val="' + key + '"]');
        if (v) v.textContent = value;
    }
    if (!viewRecalcRaf) {
        viewRecalcRaf = requestAnimationFrame(() => {
            viewRecalcRaf = 0;
            state.anchors.forEach(a => calcHeight(a));
            render();
        });
    }
    if (persist) exportView(true);
}

function drawThemeBtn() {
    if (graphReadOnly) return;
    if (!themeBtnVisible()) return;
    drawUiBtn(
        getThemeBtnRect(),
        themeBtnHover,
        '#5a3d6e',
        '#6e4c86',
        'Theme'
    );
}

let searchOverlay = null;
let searchHits = [];
let searchHitCards = new Map();   // строка поиска → все карточки этого имени (оригинал, дубли, ярлыки)
let searchHover = 0;

function cardTitleText(a) {
    if (!a) return '';
    return String(a.topic || a.source || '').trim();
}

function normalizeSearch(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function searchCards(q) {
    q = normalizeSearch(q);
    if (!q) return [];
    // одно имя (история) — одна строка: оригинал, его дубли и ярлыки собираются вместе; строкой —
    // карточка открытого вида, иначе оригинал; остальные — в searchHitCards (переход по кругу)
    const groups = new Map();
    for (const a of state.anchors) {
        const title = normalizeSearch(cardTitleText(a));
        const tr = normalizeSearch(a.translate);
        const orig = normalizeSearch(a.origName);
        const mean = normalizeSearch(a.meaning);
        if (!title.includes(q) && !tr.includes(q) && !orig.includes(q) && !mean.includes(q)) continue;
        const key = a.shortcutOf || a.baseId || a.sourceId || a.id;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(a);
    }
    const rank = (c) => (cardMatchesFilter(c) ? 0 : 2) + (isShortcut(c) || isDuplicateCard(c) ? 1 : 0);
    const hits = [];
    searchHitCards = new Map();
    for (const cards of groups.values()) {
        cards.sort((p, r) => rank(p) - rank(r));
        hits.push(cards[0]);
        searchHitCards.set(cards[0], cards);
    }
    hits.sort((p, q2) => {
        const pf = cardMatchesFilter(p) ? 0 : 1;
        const qf = cardMatchesFilter(q2) ? 0 : 1;
        if (pf !== qf) return pf - qf;
        return cardTitleText(p).localeCompare(cardTitleText(q2), 'ru');
    });
    return hits.slice(0, 80);
}

function relationEndCenters(rel) {
    if (!rel) return null;
    const from = state.anchors.find(a => a.id === rel.fromId || a.sourceId === rel.fromId);
    if (!from) return null;
    let p1, p2, toCard = null, toGrp = null;
    if (rel.toGroup) {
        const grp = getGroupMap()[rel.toId];
        if (!grp) return null;
        const b = groupRect(grp);
        const gc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
        p1 = nodeBorderPoint(from, gc.x, gc.y);
        p2 = rectBorderPoint(b, nodeCenter(from).x, nodeCenter(from).y);
        toGrp = grp;
    } else {
        const to = state.anchors.find(c => c.id === rel.toId || c.sourceId === rel.toId);
        if (!to) return null;
        toCard = to;
        p1 = nodeBorderPoint(from, nodeCenter(to).x, nodeCenter(to).y);
        p2 = nodeBorderPoint(to, nodeCenter(from).x, nodeCenter(from).y);
    }
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    let ax = p1.x, ay = p1.y, bx = p2.x, by = p2.y;
    if (dist > REL_LONG && dist > 1) {
        const ux = dx / dist;
        const uy = dy / dist;
        const lens = relStubLens[rel.id] || [Math.min(REL_STUB, dist / 2 - 8), Math.min(REL_STUB, dist / 2 - 8)];
        ax = p1.x + ux * lens[0];
        ay = p1.y + uy * lens[0];
        bx = p2.x - ux * lens[1];
        by = p2.y - uy * lens[1];
    }
    return {
        a: { x: ax, y: ay, card: from, group: null },
        b: { x: bx, y: by, card: toCard, group: toGrp }
    };
}

function centerOnWorld(cx, cy) {
    rememberPosition();
    const w = Math.max(200, window.innerWidth);
    const h = Math.max(200, window.innerHeight);
    view.offsetX = w / 2 - cx * view.scale;
    view.offsetY = h / 2 - cy * view.scale;
    exportView(true);
    render();
}

function worldRectOnScreen(x, y, w, h) {
    const sx = x * view.scale + view.offsetX;
    const sy = y * view.scale + view.offsetY;
    const ex = sx + w * view.scale;
    const ey = sy + h * view.scale;
    return ex > 8 && ey > 8 && sx < window.innerWidth - 8 && sy < window.innerHeight - 8;
}

function destOnScreen(far) {
    if (far.card) {
        return worldRectOnScreen(far.card.x, far.card.y, nodeW(far.card), nodeH(far.card));
    }
    if (far.group) {
        const t = calcGroupTitle(far.group.gName, far.group.anchors);
        const b = groupBounds(far.group.anchors, t ? t.blockH : 0);
        return worldRectOnScreen(b.x, b.y, b.w, b.h);
    }
    const sx = far.x * view.scale + view.offsetX;
    const sy = far.y * view.scale + view.offsetY;
    return sx >= 8 && sy >= 8 && sx <= window.innerWidth - 8 && sy <= window.innerHeight - 8;
}

function goAlongRelation(rel, wx, wy) {
    const ends = relationEndCenters(rel);
    if (!ends) return;
    const dA = Math.hypot(wx - ends.a.x, wy - ends.a.y);
    const dB = Math.hypot(wx - ends.b.x, wy - ends.b.y);
    const far = dA > dB ? ends.a : ends.b;
    if (!destOnScreen(far) || (far.card && !cardMatchesFilter(far.card))) rememberPosition();
    if (far.card && !cardMatchesFilter(far.card)) {
        saveCurrentView();
        displayFilter = far.card.topicType || THEMES_KEY;
        activeThemeId = null;
    }
    setRelHighlight(rel, ends);
    state.selected = far.card || null;
    if (destOnScreen(far)) render();
    else centerOnWorld(far.x, far.y);
}

function highlightDestCards() {
    if (!highlightDest) return [];
    if (Array.isArray(highlightDest.cards)) return highlightDest.cards;
    return highlightDest.card ? [highlightDest.card] : [];
}

function highlightDestGroups() {
    if (!highlightDest) return [];
    if (Array.isArray(highlightDest.groups)) return highlightDest.groups;
    return highlightDest.group ? [highlightDest.group] : [];
}

function setRelHighlight(rel, ends) {
    highlightRel = rel || null;
    highlightDest = { cards: [], groups: [] };
    if (!rel) return;
    const e = ends || relationEndCenters(rel);
    if (!e) return;
    if (e.a.card) highlightDest.cards.push(e.a.card);
    if (e.b.card) highlightDest.cards.push(e.b.card);
    if (e.a.group) highlightDest.groups.push(e.a.group);
    if (e.b.group) highlightDest.groups.push(e.b.group);
}

function centerOnCard(a) {
    if (!a) return;
    rememberPosition();
    if (!cardMatchesFilter(a)) {
        saveCurrentView();
        displayFilter = a.topicType || THEMES_KEY;
        activeThemeId = null;
    }
    const w = Math.max(200, window.innerWidth);
    const h = Math.max(200, window.innerHeight);
    const cx = a.x + nodeW(a) / 2;
    const cy = a.y + nodeH(a) / 2;
    view.offsetX = w / 2 - cx * view.scale;
    view.offsetY = h / 2 - cy * view.scale;
    state.selected = a;
    exportView(true);
    render();
}

function ensureSearchOverlay() {
    if (searchOverlay) return searchOverlay;
    const wrap = document.createElement('div');
    wrap.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'z-index:1000',
        'background:rgba(0,0,0,0.35)',
        'font-family:Segoe UI,sans-serif'
    ].join(';');
    wrap.innerHTML =
        '<div data-box="1" style="' +
            'position:absolute;left:50%;top:18%;transform:translate(-50%,0);' +
            'background:#252526;border:1px solid #555;border-radius:8px;' +
            'padding:12px 14px;width:min(420px,86%);max-height:70%;' +
            'display:flex;flex-direction:column;box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
            '<input data-q="1" type="text" placeholder="Название карточки…" style="' +
                'width:100%;box-sizing:border-box;background:#1e1e1e;color:#eee;' +
                'border:1px solid #555;border-radius:4px;padding:7px 10px;font:14px Segoe UI;outline:none">' +
            '<div data-list="1" style="margin-top:8px;overflow:auto;flex:1;min-height:4em"></div>' +
        '</div>';
    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) hideSearchDialog();
    });
    const box = wrap.querySelector('[data-box]');
    if (box) box.addEventListener('mousedown', (e) => e.stopPropagation());
    const inp = wrap.querySelector('[data-q]');
    const list = wrap.querySelector('[data-list]');
    inp.addEventListener('input', () => refreshSearchList());
    inp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            hideSearchDialog();
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!searchHits.length) return;
            searchHover = (searchHover + 1) % searchHits.length;
            highlightSearchRow();
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!searchHits.length) return;
            searchHover = (searchHover - 1 + searchHits.length) % searchHits.length;
            highlightSearchRow();
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            pickSearchHit(searchHover);
        }
    });
    list.addEventListener('mousemove', (e) => {
        const el = e.target.closest('[data-i]');
        if (!el || !list.contains(el)) return;
        const i = parseInt(el.getAttribute('data-i'), 10);
        if (isNaN(i) || i === searchHover) return;
        searchHover = i;
        highlightSearchRow(false);
    });
    list.addEventListener('click', (e) => {
        const el = e.target.closest('[data-i]');
        if (!el || !list.contains(el)) return;
        e.preventDefault();
        e.stopPropagation();
        const i = parseInt(el.getAttribute('data-i'), 10);
        if (e.target.closest('[data-dup]')) duplicateSearchHit(i);
        else pickSearchHit(i);
    });
    // подсветка кнопки дубля под мышью
    list.addEventListener('mouseover', (e) => {
        const d = e.target.closest('[data-dup]');
        if (d) { d.style.background = '#4a4a52'; d.style.color = '#fff'; }
    });
    list.addEventListener('mouseout', (e) => {
        const d = e.target.closest('[data-dup]');
        if (d) { d.style.background = ''; d.style.color = '#b8b8c0'; }
    });
    document.body.appendChild(wrap);
    searchOverlay = wrap;
    return wrap;
}

function pickSearchHit(i) {
    let a = searchHits[i] || searchHits[0];
    if (!a) return;
    // та же строка ещё раз (найденная карточка — из этой же группы) — следующая карточка имени по кругу
    const cards = searchHitCards.get(a) || [a];
    const at = cards.indexOf(foundCard);
    if (at >= 0) a = cards[(at + 1) % cards.length];
    hideSearchDialog();
    foundCard = a;
    centerOnCard(a);
}

// Дубль найденной карточки — в открытый вид: в центр экрана и в топик вида («Все» и «Мозг» — топик оригинала)
function duplicateSearchHit(i) {
    const a = searchHits[i];
    if (!a || !canDuplicateCard(a)) return;
    hideSearchDialog();
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const keep = !displayFilter || displayFilter === 'ALL' || displayFilter === 'BRAIN';
    duplicateCard(a, { x: c.x - nodeW(a) / 2, y: c.y - nodeH(a) / 2, topicType: keep ? a.topicType : displayFilter });
}

function highlightSearchRow(scroll) {
    if (!searchOverlay) return;
    const list = searchOverlay.querySelector('[data-list]');
    if (!list) return;
    let on = null;
    list.querySelectorAll('[data-i]').forEach(el => {
        const i = parseInt(el.getAttribute('data-i'), 10);
        const active = i === searchHover;
        el.style.background = active ? '#37373d' : 'transparent';
        if (active) on = el;
    });
    if (scroll !== false && on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
}

function paintSearchList() {
    if (!searchOverlay) return;
    const list = searchOverlay.querySelector('[data-list]');
    if (!list) return;
    if (!searchHits.length) {
        const q = searchOverlay.querySelector('[data-q]');
        const empty = q && q.value.trim() ? 'Ничего не найдено' : 'Начните вводить название';
        list.innerHTML = '<div style="color:#888;font-size:13px;padding:8px 4px">' + empty + '</div>';
        return;
    }
    list.innerHTML = searchHits.map((a, i) => {
        const title = escapeHtml(cardTitleText(a) || '(без названия)');
        // темы всех карточек имени; несколько — «ещё N» (повторный выбор строки — следующая карточка)
        const cards = searchHitCards.get(a) || [a];
        const topics = [...new Set(cards.map(c => topicLabel(c.topicType)).filter(Boolean))];
        const more = cards.length > 1 ? ' · карточек: ' + cards.length : '';
        const sub = escapeHtml(topics.join(', ') + more);
        const bg = i === searchHover ? '#37373d' : 'transparent';
        // справа — «создать дубль» (у карточек, которые можно дублировать)
        const dup = !graphReadOnly && canDuplicateCard(a)
            ? '<span data-dup="1" title="Создать дубль" style="flex:none;margin-left:8px;width:26px;height:26px;' +
              'display:flex;align-items:center;justify-content:center;border-radius:4px;color:#b8b8c0;font-size:15px">' +
              DUPLICATE_MARK + '</span>'
            : '';
        return '<div data-i="' + i + '" style="display:flex;align-items:center;padding:7px 8px;border-radius:5px;cursor:pointer;background:' + bg + '">' +
            '<div style="flex:1;min-width:0">' +
            '<div style="color:#eee;font-size:14px">' + title + '</div>' +
            (sub ? '<div style="color:#9cdcfe;font-size:11px;margin-top:2px">' + sub + '</div>' : '') +
            '</div>' + dup +
            '</div>';
    }).join('');
    highlightSearchRow();
}

function refreshSearchList() {
    if (!searchOverlay) return;
    const inp = searchOverlay.querySelector('[data-q]');
    searchHits = searchCards(inp ? inp.value : '');
    searchHover = 0;
    paintSearchList();
}

function showSearchDialog() {
    hideMenu();
    hideInfoDialog();
    hideMeaningDialog();
    hideGroupNameDialog();
    hideBrainPickDialog();
    hideBrainPreviewDialog();
    const wrap = ensureSearchOverlay();
    wrap.style.display = 'block';
    const inp = wrap.querySelector('[data-q]');
    if (inp) {
        inp.value = '';
        setTimeout(() => inp.focus(), 0);
    }
    refreshSearchList();
}

function hideSearchDialog() {
    if (!searchOverlay) return;
    searchOverlay.style.display = 'none';
    searchHits = [];
}

let brainPickOverlay = null;
let brainPickHits = [];
let brainPickHover = 0;
let brainPickTarget = null;

function ensureBrainPickOverlay() {
    if (brainPickOverlay) return brainPickOverlay;
    const wrap = document.createElement('div');
    wrap.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'z-index:1000',
        'background:rgba(0,0,0,0.35)',
        'font-family:Segoe UI,sans-serif'
    ].join(';');
    wrap.innerHTML =
        '<div data-box="1" style="' +
            'position:absolute;left:50%;top:16%;transform:translate(-50%,0);' +
            'background:#252526;border:1px solid #555;border-radius:8px;' +
            'padding:12px 14px;width:min(440px,86%);max-height:72%;' +
            'display:flex;flex-direction:column;box-shadow:0 8px 24px rgba(0,0,0,0.5)">' +
            '<div style="color:#e0e0e0;font-size:14px;margin-bottom:8px">Связать с мозгом</div>' +
            '<input data-q="1" type="text" placeholder="Название объекта…" style="' +
                'width:100%;box-sizing:border-box;background:#1e1e1e;color:#eee;' +
                'border:1px solid #555;border-radius:4px;padding:7px 10px;font:14px Segoe UI;outline:none">' +
            '<div data-list="1" style="margin-top:8px;overflow:auto;flex:1;min-height:4em"></div>' +
        '</div>';
    wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) hideBrainPickDialog();
    });
    const box = wrap.querySelector('[data-box]');
    if (box) box.addEventListener('mousedown', (e) => e.stopPropagation());
    const inp = wrap.querySelector('[data-q]');
    const list = wrap.querySelector('[data-list]');
    inp.addEventListener('input', () => refreshBrainPickList());
    inp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            hideBrainPickDialog();
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!brainPickHits.length) return;
            brainPickHover = (brainPickHover + 1) % brainPickHits.length;
            highlightBrainPickRow();
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!brainPickHits.length) return;
            brainPickHover = (brainPickHover - 1 + brainPickHits.length) % brainPickHits.length;
            highlightBrainPickRow();
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            pickBrainHit(brainPickHover);
        }
    });
    list.addEventListener('mousemove', (e) => {
        const el = e.target.closest('[data-i]');
        if (!el || !list.contains(el)) return;
        const i = parseInt(el.getAttribute('data-i'), 10);
        if (isNaN(i) || i === brainPickHover) return;
        brainPickHover = i;
        highlightBrainPickRow(false);
    });
    list.addEventListener('click', (e) => {
        const el = e.target.closest('[data-i]');
        if (!el || !list.contains(el)) return;
        e.preventDefault();
        e.stopPropagation();
        pickBrainHit(parseInt(el.getAttribute('data-i'), 10));
    });
    document.body.appendChild(wrap);
    brainPickOverlay = wrap;
    return wrap;
}

function hideBrainPickDialog() {
    if (!brainPickOverlay) return;
    brainPickOverlay.style.display = 'none';
    brainPickHits = [];
    brainPickTarget = null;
}

function pickBrainHit(i) {
    const a = brainPickHits[i] || brainPickHits[0];
    if (!a) return;
    const target = brainPickTarget;
    hideBrainPickDialog();
    if (target) applyBrainLink(target, a.sourceId);
}

function highlightBrainPickRow(scroll) {
    if (!brainPickOverlay) return;
    const list = brainPickOverlay.querySelector('[data-list]');
    if (!list) return;
    let on = null;
    list.querySelectorAll('[data-i]').forEach(el => {
        const i = parseInt(el.getAttribute('data-i'), 10);
        const active = i === brainPickHover;
        el.style.background = active ? '#37373d' : 'transparent';
        if (active) on = el;
    });
    if (scroll !== false && on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
}

function paintBrainPickList() {
    if (!brainPickOverlay) return;
    const list = brainPickOverlay.querySelector('[data-list]');
    if (!list) return;
    if (!brainPickHits.length) {
        const q = brainPickOverlay.querySelector('[data-q]');
        const empty = q && q.value.trim() ? 'Ничего не найдено' : 'Нет объектов темы «Мозг»';
        list.innerHTML = '<div style="color:#888;font-size:13px;padding:8px 4px">' + empty + '</div>';
        return;
    }
    list.innerHTML = brainPickHits.map((a, i) => {
        const title = escapeHtml(cardTitleText(a) || a.meaning || '(без названия)');
        const sub = escapeHtml((isStoryCard(a) ? 'История' : 'Карточка') + (a.meaning ? ' · ' + a.meaning : ''));
        const col = getColorByLocation(a.sourceId, a.level || 1) || '#888';
        const bg = i === brainPickHover ? '#37373d' : 'transparent';
        return '<div data-i="' + i + '" style="padding:7px 8px;border-radius:5px;cursor:pointer;background:' + bg + ';display:flex;gap:8px;align-items:flex-start">' +
            '<div style="width:12px;height:12px;border-radius:50%;background:' + col + ';margin-top:4px;flex:none;border:1px solid rgba(0,0,0,0.35)"></div>' +
            '<div><div style="color:#eee;font-size:14px">' + title + '</div>' +
            (sub ? '<div style="color:#9cdcfe;font-size:11px;margin-top:2px">' + sub + '</div>' : '') +
            '</div></div>';
    }).join('');
    highlightBrainPickRow();
}

function refreshBrainPickList() {
    if (!brainPickOverlay) return;
    const inp = brainPickOverlay.querySelector('[data-q]');
    const q = normalizeSearch(inp ? inp.value : '');
    const all = brainObjectList();
    brainPickHits = q
        ? all.filter(a => normalizeSearch((a.topic || '') + ' ' + (a.meaning || '') + ' ' + (a.note || '')).indexOf(q) >= 0)
        : all;
    brainPickHover = 0;
    paintBrainPickList();
}

function showBrainPickDialog(target) {
    if (graphReadOnly) return;
    hideMenu();
    hideInfoDialog();
    hideMeaningDialog();
    hideGroupNameDialog();
    hideSearchDialog();
    hideBrainPreviewDialog();
    brainPickTarget = target;
    const wrap = ensureBrainPickOverlay();
    wrap.style.display = 'block';
    const inp = wrap.querySelector('[data-q]');
    if (inp) {
        inp.value = '';
        setTimeout(() => inp.focus(), 0);
    }
    refreshBrainPickList();
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (brainPrevOverlay && brainPrevOverlay.style.display !== 'none') {
            e.preventDefault();
            hideBrainPreviewDialog();
            return;
        }
        if (brainPickOverlay && brainPickOverlay.style.display !== 'none') {
            e.preventDefault();
            hideBrainPickDialog();
            return;
        }
        if (searchOverlay && searchOverlay.style.display !== 'none') return;
        if (menu.visible) {
            e.preventDefault();
            hideMenu();
            render();
            return;
        }
        if (lineage && (!infoOverlay || infoOverlay.style.display === 'none')) {
            e.preventDefault();
            clearLineage();
            return;
        }
        if (!infoOverlay || infoOverlay.style.display === 'none') return;
        const md = infoOverlay.querySelector('[data-md]');
        if (md && md.dataset.editing) return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
        e.preventDefault();
        hideInfoDialog();
        return;
    }
    // Ctrl+Z — отмена последнего действия на графе (в полях ввода — их собственная отмена)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.code === 'KeyZ' || e.key === 'z' || e.key === 'Z' || e.key === 'я' || e.key === 'Я')) {
        const tz = e.target;
        const tagZ = (tz && tz.tagName) || '';
        if (tagZ === 'INPUT' || tagZ === 'TEXTAREA' || (tz && tz.isContentEditable)) return;
        const openOverlay = [infoOverlay, searchOverlay, brainPrevOverlay, brainPickOverlay, groupNameOverlay, meaningOverlay]
            .some(o => o && o.style.display !== 'none');
        if (openOverlay) return;
        e.preventDefault();
        undoLast();
        return;
    }
    if (!(e.ctrlKey || e.metaKey) || (e.key !== 'f' && e.key !== 'F' && e.key !== 'а' && e.key !== 'А')) return;
    const t = e.target;
    const tag = (t && t.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
    if (infoOverlay && infoOverlay.style.display !== 'none') return;
    e.preventDefault();
    showSearchDialog();
});

// ===============================
// RENDER
// ===============================
// Карточка (хотя бы краем) на экране: за его пределами карточки не рисуются
function cardOnScreen(a) {
    const m = 40;
    const sx = a.x * view.scale + view.offsetX;
    const sy = a.y * view.scale + view.offsetY;
    if (sx > window.innerWidth + m || sy > window.innerHeight + m) return false;
    return sx + nodeW(a) * view.scale >= -m && sy + nodeH(a) * view.scale >= -m;
}

// Диагностика замираний: долгая задача (> 200 мс) — в журнал программы (graph.log) с обстановкой: перерисовки,
// их самая долгая, пересчёты карточек, пришедшие картинки, колесо, масштаб, число карточек.
const perfStat = { renders: 0, renderMax: 0, calc: 0, images: 0, wheel: 0 };
function perfReset() { perfStat.renders = 0; perfStat.renderMax = 0; perfStat.calc = 0; perfStat.images = 0; perfStat.wheel = 0; }
try {
    new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
            if (e.duration < 200) continue;
            window.chrome.webview.postMessage(JSON.stringify({
                type: 'perf',
                data: Object.assign({ ms: Math.round(e.duration), scale: +view.scale.toFixed(3), cards: state.anchors.length,
                    shown: state.anchors.filter(cardMatchesFilter).length, images: Object.keys(imageCache).length }, perfStat)
            }));
        }
        perfReset();
    }).observe({ entryTypes: ['longtask'] });
} catch (e) { /* без наблюдателя долгих задач */ }
setInterval(perfReset, 2000);

window.render = function () {
    const perfT0 = performance.now();
    const outer = !frameSid;   // render из render (редко) — указатель общий
    if (outer) frameSid = buildFrameSid();
    try { return renderFrame(); } finally {
        if (outer) frameSid = null;
        perfStat.renders++;
        perfStat.renderMax = Math.max(perfStat.renderMax, Math.round(performance.now() - perfT0));
    }
};

function renderFrame() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.setTransform(
        view.scale * dpr, 0,
        0, view.scale * dpr,
        view.offsetX * dpr,
        view.offsetY * dpr
    );

    syncShortcuts();
    syncCardLabels();

    // 0. Space — нижний слой
    drawSpaces();

    // 0.5. Группы поверх space, иначе заливка space съедает тёмный фон группы
    ctx.save();
    if (lineage) ctx.globalAlpha = 0.35;
    drawGroups();
    ctx.restore();

    // 1. Связи
    drawRelations();

    // 2. Карточки: сначала дальние слои, потом ближние; перетаскиваемая — поверх всех
    const byDepth = state.anchors
        .filter(a => a !== dragNode && a !== foundCard && cardMatchesFilter(a) && cardOnScreen(a))
        .sort((p, q) => nodeDepth(q) - nodeDepth(p));
    byDepth.forEach(drawNode);
    // Найденная поиском — поверх остальных карточек, перетаскиваемая — поверх всех
    if (foundCard && foundCard !== dragNode && cardMatchesFilter(foundCard)) drawNode(foundCard);
    if (dragNode && cardMatchesFilter(dragNode)) drawNode(dragNode);

    // 2.5. Заголовки блоков — поверх карточек
    ctx.save();
    if (lineage) ctx.globalAlpha = 0.35;
    drawGroupTitles();
    ctx.restore();

    // 2.6. Заголовки space — поверх заголовков групп, чтобы не затемнялись
    drawSpaceTitles();

    // 2.65. Подписи концов разорванных связей — поверх карточек и заголовков
    drawRelStubLabels();

    // 2.7. Подписи — поверх всего полотна; рамка темы — у выбранной подписи
    drawLabelFrame();
    drawLabels();

    // 3. UI
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawMenu();
    drawSaveBtn();
    drawStoryBtn();
    drawSpaceBtn();
    drawLabelBtn();
    drawSearchBtn();
    drawThemeBtn();
    drawViewBtn();
    drawSourceBtn();
    drawWebBtn();
    drawBackBtn();
    drawReadOnlyBanner();
    drawModeButtons();
    drawTopicTooltip();

    // Прямоугольник выделения (ПКМ, в экранных координатах)
    if (selRect) {
        ctx.setTransform(
            view.scale * dpr, 0,
            0, view.scale * dpr,
            view.offsetX * dpr,
            view.offsetY * dpr
        );
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 170, 0, 0.8)';
        ctx.lineWidth = 1 / view.scale;
        ctx.setLineDash([4 / view.scale, 3 / view.scale]);
        ctx.fillStyle = 'rgba(255, 170, 0, 0.08)';
        ctx.beginPath();
        ctx.rect(selRect.x, selRect.y, selRect.w, selRect.h);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
}

// ===============================
// RED RESET
// ===============================
window.setSavedFromHost = function () {
    state.isDirty = false;
    render();
};

function cleanSelectedName(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    s = s.replace(/^[*_#>\-•]+/, '').replace(/[*_]+$/g, '').trim();
    s = s.replace(/^[«"'(]+/, '').replace(/[»"').,:;]+$/g, '').trim();
    return s;
}

// ---------- связь из описания: выделенное имя, что уже есть на графе ----------
// Карточка имени на графе: по ключу имени (подсвеченное имя) или по названию; та же тема, что у текущей карточки, и
// оригинал, а не ярлык, — первыми
function graphCardForName(nameId, text, current) {
    const c = state.anchors.filter(a => a && a !== current && !isThemeCard(a) &&
        (nameId ? (a.sourceId === nameId || a.baseId === nameId || a.shortcutOf === nameId)
                : (a.isName && namesMatch(a.topic, text))));
    if (!c.length) return null;
    const score = (a) => (current && a.topicType === current.topicType ? 0 : 2) + (isShortcut(a) ? 1 : 0);
    return c.sort((x, y) => score(x) - score(y))[0];
}

// Пункты связи: у направленных типов — в обе стороны («Родил X» и «Родился от X»)
const REL_REVERSE = { parent: 'Родился от', parentSpouse: 'Родился от (и супруги)', becomes: 'Получен из' };
const REL_SYMMETRIC = { spouse: true, story: true };
function relPickItems(other) {
    const nm = other.topic || '';
    const items = [];
    relationTypes.forEach(t => {
        if (t.key === 'parentSpouse') return;   // складывается из «Родил» и «Супруги» (addRelation)
        items.push({ type: t.key, forward: true, label: uiT(t.label) + ' ' + nm });
        if (!REL_SYMMETRIC[t.key]) {
            items.push({ type: t.key, forward: false, label: (REL_REVERSE[t.key] ? uiT(REL_REVERSE[t.key]) : '← ' + uiT(t.label)) + ' ' + nm });
        }
    });
    return items;
}

function hideRelPick() {
    const m = infoOverlay && infoOverlay.querySelector('[data-rel-pick]');
    if (m) { m.style.display = 'none'; m._other = null; }
}

function showRelPick(other, range) {
    let m = infoOverlay.querySelector('[data-rel-pick]');
    if (!m) {
        m = document.createElement('div');
        m.setAttribute('data-rel-pick', '1');
        m.style.cssText = 'display:none;position:fixed;z-index:1002;background:#252526;border:1px solid #555;border-radius:6px;' +
            'padding:4px;box-shadow:0 4px 14px rgba(0,0,0,0.5);font:12px Segoe UI,sans-serif;color:#ddd;min-width:200px';
        // нажатие не снимает выделение текста (меню держится, пока выбирают)
        m.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
        m.addEventListener('click', (e) => {
            if (e.target.closest('[data-dup]') && m._other && !graphReadOnly) {
                // дубль карточки имени — рядом с карточкой, чьи сведения открыты (в её теме)
                const cur = infoOverlay._card, other = m._other;
                const ref = cur && state.anchors.includes(cur) ? cur : null;
                const topic = ref ? ref.topicType : (displayFilter && displayFilter !== 'ALL' ? displayFilter : other.topicType);
                const pref = ref ? { x: ref.x + nodeW(ref) + 30, y: ref.y }
                    : screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
                const spot = freeSpotNear(topic, nodeW(other), nodeH(other), pref);
                duplicateCard(other, { x: spot.x, y: spot.y, topicType: topic });
                render();
                e.target.closest('[data-dup]').textContent = '✓ ' + uiT('Дубль создан');
                setTimeout(hideRelPick, 700);
                return;
            }
            const b = e.target.closest('[data-ri]');
            if (!b || !m._other || graphReadOnly) return;
            const it = m._items[Number(b.getAttribute('data-ri'))];
            const cur = infoOverlay._card, other = m._other;
            if (!it || !cur) return;
            if (it.forward) addRelation(cur.id, other.id, it.type); else addRelation(other.id, cur.id, it.type);
            render();
            b.textContent = '✓ ' + it.label;
            setTimeout(hideRelPick, 700);
        });
        infoOverlay.appendChild(m);
    }
    m._other = other;
    m._items = relPickItems(other);
    m.innerHTML = '<div style="color:#999;padding:3px 8px 4px">' + escapeHtml(uiT('Связь с карточкой')) + ' «' + escapeHtml(other.topic || '') + '»</div>' +
        m._items.map((it, i) => '<div data-ri="' + i + '" style="padding:3px 8px;border-radius:4px;cursor:pointer;white-space:nowrap" ' +
            'onmouseover="this.style.background=\'#37373d\'" onmouseout="this.style.background=\'\'">' + escapeHtml(it.label) + '</div>').join('') +
        (canDuplicateCard(other) ? '<div style="border-top:1px solid #444;margin:4px 0"></div>' +
            '<div data-dup="1" style="padding:3px 8px;border-radius:4px;cursor:pointer;white-space:nowrap;color:#9cdcfe" ' +
            'onmouseover="this.style.background=\'#37373d\'" onmouseout="this.style.background=\'\'">⧉ ' + escapeHtml(uiT('Создать дубль')) + '</div>' : '');
    const rect = range.getBoundingClientRect();
    m.style.display = 'block';
    let left = rect.right + 6, top = rect.top - 2;
    if (left + m.offsetWidth > window.innerWidth - 8) left = Math.max(8, rect.left - m.offsetWidth - 6);
    if (top + m.offsetHeight > window.innerHeight - 8) top = Math.max(8, window.innerHeight - m.offsetHeight - 8);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
}

function hideCreateNameBtn() {
    hideRelPick();
    if (!infoOverlay) return;
    const btn = infoOverlay.querySelector('[data-create-name]');
    if (btn) {
        btn.style.display = 'none';
        btn.disabled = false;
        btn._name = '';
        btn._nameId = '';
    }
    const sb = infoOverlay.querySelector('[data-create-story]');
    if (sb) {
        sb.style.display = 'none';
        sb.disabled = false;
        sb._text = '';
    }
}

// Выделенное подсвеченное имя (описание или родство): выделение внутри него или ровно оно целиком
function selectedBName(range, text) {
    const anc = range.commonAncestorContainer;
    const el = anc.nodeType === 1 ? anc : anc.parentElement;
    const inside = el && el.closest ? el.closest('.bname') : null;
    if (inside && infoOverlay.contains(inside)) return inside;
    let hit = null;
    for (const b of infoOverlay.querySelectorAll('[data-md] .bname, [data-kinship] .bname')) {
        if (!range.intersectsNode(b)) continue;
        if (hit) return null;
        hit = b;
    }
    return hit && cleanSelectedName(hit.textContent) === text ? hit : null;
}

function placeCreateNameBtn(btn, range) {
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return false;
    let left = rect.right + 6;
    let top = rect.top - 2;
    if (left + 88 > window.innerWidth) left = Math.max(8, rect.left);
    if (top < 8) top = rect.bottom + 4;
    if (top + 28 > window.innerHeight) top = Math.max(8, rect.top - 30);
    btn.style.left = left + 'px';
    btn.style.top = top + 'px';
    btn.style.display = 'block';
    return true;
}

function updateCreateNameBtn() {
    if (!infoOverlay || infoOverlay.style.display === 'none') {
        hideCreateNameBtn();
        return;
    }
    const mdEl = infoOverlay.querySelector('[data-md]');
    if (mdEl && mdEl.dataset.editing) {
        hideCreateNameBtn();
        return;
    }
    const sel = window.getSelection && window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        hideCreateNameBtn();
        return;
    }
    const range = sel.getRangeAt(0);
    if (!infoOverlay.contains(range.commonAncestorContainer)) {
        hideCreateNameBtn();
        return;
    }
    // Подсвеченное имя: карточка этого имени (по id), если её ещё нет на графе (рядом ⚓)
    const bsel = selectedBName(range, cleanSelectedName(sel.toString()));
    if (bsel) {
        const nameId = bsel.getAttribute('data-wordid') || '';
        const next = bsel.nextElementSibling;
        const onGraph = !(next && next.classList.contains('add-anchor') && next.getAttribute('data-nameid') === nameId);
        const btn = infoOverlay.querySelector('[data-create-name]');
        if (nameId && onGraph && !graphReadOnly) {
            // имя уже на графе — связь текущей карточки с его карточкой
            const other = graphCardForName(nameId, '', infoOverlay._card);
            hideCreateNameBtn();
            if (other) {
                if (infoOverlay._cancelInfoMdEditTimer) infoOverlay._cancelInfoMdEditTimer();
                showRelPick(other, range);
            }
            return;
        }
        if (!nameId || onGraph || !btn) {
            hideCreateNameBtn();
            return;
        }
        if (infoOverlay._cancelInfoMdEditTimer) infoOverlay._cancelInfoMdEditTimer();
        btn._name = cleanSelectedName(bsel.textContent);
        btn._nameId = nameId;
        if (!placeCreateNameBtn(btn, range)) hideCreateNameBtn();
        return;
    }
    // Свободный текст описания и блока родства (ни поле имени, ни таблица примитивов): сначала «Имя» — выделено не больше
    // 4 слов, затем «История» — связанная с карточкой история рядом с ней
    const kinEl = infoOverlay.querySelector('[data-kinship]');
    const inside = (box) => box && box.contains(range.startContainer) && box.contains(range.endContainer);
    if (!inside(mdEl) && !inside(kinEl)) {
        hideCreateNameBtn();
        return;
    }
    const anc = range.commonAncestorContainer;
    const el = anc.nodeType === 1 ? anc : anc.parentElement;
    if (el && el.closest && el.closest('.add-anchor,[data-create-name],[data-create-story],input,textarea,.prim-mean,[data-fmtbar],.name-fields,.kinship-title,[contenteditable="true"]')) {
        hideCreateNameBtn();
        return;
    }
    const text = cleanSelectedName(sel.toString());
    const storyText = String(sel.toString() || '').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
    if (text.length < 2) {
        hideCreateNameBtn();
        return;
    }
    const card = infoOverlay._card;
    const words = text.split(' ').filter(Boolean).length;
    let nameOk = words <= 4 && text.length <= 80 &&
        !/^(отец|мать|брат|сестра|сын|дочь|и|др|другие|иногда|муж|жена|родители|дети|супруг[аи]?|потомки|сыновья|дочери|предки|братья|сёстры|сестры|жёны|жены|мужья)$/i.test(text);
    if (nameOk && el && el.closest && el.closest('.bname')) {
        const b = el.closest('.bname');
        if (b && cleanSelectedName(b.textContent) === text) nameOk = false;
    }
    if (nameOk && card && namesMatch(card.topic, text)) nameOk = false;
    // имя карточки, что уже есть на графе, — связь с ней вместо «Создать»
    if (nameOk && !graphReadOnly) {
        const onGraphCard = graphCardForName('', text, card);
        if (onGraphCard) {
            hideCreateNameBtn();
            if (infoOverlay._cancelInfoMdEditTimer) infoOverlay._cancelInfoMdEditTimer();
            showRelPick(onGraphCard, range);
            return;
        }
    }
    const storyOk = !graphReadOnly && !!card && !isShortcut(card) && storyText.length >= 2;
    const rect = range.getBoundingClientRect();
    const btn = infoOverlay.querySelector('[data-create-name]');
    const sb = infoOverlay.querySelector('[data-create-story]');
    if ((!nameOk && !storyOk) || !btn || !sb || !rect || (rect.width === 0 && rect.height === 0)) {
        hideCreateNameBtn();
        return;
    }
    hideRelPick();
    if (infoOverlay._cancelInfoMdEditTimer) infoOverlay._cancelInfoMdEditTimer();
    btn._name = nameOk ? text : '';
    btn._nameId = '';
    btn.disabled = false;
    btn.style.display = nameOk ? 'block' : 'none';
    sb._text = storyOk ? storyText : '';
    sb.disabled = false;
    sb.style.display = storyOk ? 'block' : 'none';
    // кнопки — в ряд справа от выделения (не помещаются — слева / ниже)
    const bw = (nameOk ? btn.offsetWidth + 4 : 0) + (storyOk ? sb.offsetWidth : 0);
    let left = rect.right + 6;
    let top = rect.top - 2;
    if (left + bw > window.innerWidth - 8) left = Math.max(8, Math.min(rect.left, window.innerWidth - 8 - bw));
    if (top < 8) top = rect.bottom + 4;
    if (top + 28 > window.innerHeight) top = Math.max(8, rect.top - 30);
    if (nameOk) {
        btn.style.left = left + 'px';
        btn.style.top = top + 'px';
        left += btn.offsetWidth + 4;
    }
    if (storyOk) {
        sb.style.left = left + 'px';
        sb.style.top = top + 'px';
    }
}

// История из выделенного текста карточки — рядом с ней (мимо других карточек темы), связью «История» от карточки.
// Текст, что встаёт в название одной строкой, — названием; длиннее — телом (описанием) истории.
function createStoryFromSelection(card, text) {
    if (graphReadOnly || !card || !text) return null;
    const topicType = card.topicType || 'STORY';
    const a = {
        id: generateStoryId(), groupName: null, topicType: topicType, locationId: null,
        topic: '', translate: '', meaning: '', note: '',
        isName: false, source: 'Story', sourceId: null, seq: 0, brain: null,
        x: card.x + nodeW(card) + 60, y: card.y, level: 1, depth: 0, w: STORY_W, h: 40, imgName: null
    };
    a.sourceId = a.id;
    a.topic = text.replace(/\s+/g, ' ');
    calcHeight(a);
    if (text.indexOf('\n') >= 0 || (a._storyTitleLines || []).length > 1) {
        a.topic = '';
        a.note = text;
        calcHeight(a);
    }
    const spot = freeSpotNear(topicType, nodeW(a), nodeH(a), { x: a.x, y: a.y });
    a.x = spot.x; a.y = spot.y;
    state.anchors.push(a);
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'createAnchor',
        data: { sourceId: a.sourceId, text: a.topic, note: a.note, topicType: a.topicType, sourceName: a.source,
            x: a.x, y: a.y, level: a.level, depth: a.depth }
    }));
    addRelation(card.id, a.id, 'story');
    foundCard = a;
    state.isDirty = true;
    exportState();
    render();
    return a;
}

function bindInfoCreateName(wrap) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-create-name', '1');
    btn.textContent = 'Имя';
    btn.title = 'Создать имя из выделенного';
    btn.style.cssText = [
        'display:none',
        'position:fixed',
        'z-index:1002',
        'background:#2e7d4f',
        'color:#fff',
        'border:1px solid #3a9a62',
        'border-radius:5px',
        'padding:4px 10px',
        'cursor:pointer',
        'font-size:12px',
        'box-shadow:0 2px 8px rgba(0,0,0,0.45)'
    ].join(';');
    wrap.appendChild(btn);
    const sb = btn.cloneNode(false);
    sb.removeAttribute('data-create-name');
    sb.setAttribute('data-create-story', '1');
    sb.textContent = 'История';
    sb.title = 'Создать рядом связанную историю с выделенным текстом';
    sb.style.background = '#3c5a8a';
    sb.style.borderColor = '#4d6fa6';
    wrap.appendChild(sb);
    sb.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
    });
    sb.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = sb._text || '';
        const card = wrap._card;
        if (!text || !card) return;
        const story = createStoryFromSelection(card, text);
        hideCreateNameBtn();
        if (window.getSelection) window.getSelection().removeAllRanges();
        if (story) requestGraphKinship(card);
    });

    btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
    });
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const name = cleanSelectedName(btn._name || '');
        const card = wrap._card;
        if (btn._nameId) {
            // известное имя — только карточка на граф
            btn.disabled = true;
            window.chrome.webview.postMessage(JSON.stringify({ type: 'addNameAnchor', id: btn._nameId }));
            return;
        }
        if (!name || !card) return;
        btn.disabled = true;
        window.chrome.webview.postMessage(JSON.stringify({
            type: 'createNameFromGraph',
            name: name,
            topicType: card.topicType || '',
            sourceId: card.sourceId || ''
        }));
    });

    const onSel = () => {
        if (!infoOverlay || infoOverlay.style.display === 'none') return;
        requestAnimationFrame(updateCreateNameBtn);
    };
    document.addEventListener('selectionchange', onSel);
    wrap.addEventListener('mouseup', onSel);
    wrap.addEventListener('keyup', onSel);
    const body = wrap.querySelector('[data-body]');
    if (body) body.addEventListener('scroll', hideCreateNameBtn);
}

function bindInfoAddAnchors(root) {
    if (!root) return;
    root.querySelectorAll('.add-anchor').forEach(btn => {
        if (btn._bound) return;
        btn._bound = true;
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = btn.getAttribute('data-nameid');
            if (!id) return;
            btn.disabled = true;
            window.chrome.webview.postMessage(JSON.stringify({
                type: 'addNameAnchor',
                id: id
            }));
        });
        btn.addEventListener('mousedown', (e) => e.stopPropagation());
    });
}

window.setGraphKinship = function (html, descHtml) {
    if (!infoOverlay) return;
    const mdEl = infoOverlay.querySelector('[data-md]');
    if (mdEl && !mdEl.dataset.editing && descHtml != null && String(descHtml).trim()) {
        mdEl.innerHTML = descHtml;
    }
    const el = infoOverlay.querySelector('[data-kinship]');
    if (el) {
        const textOnly = String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!textOnly) {
            el.innerHTML = '';
            el.style.display = 'none';
        } else {
            el.style.display = 'block';
            el.innerHTML = html;
        }
    }
    bindInfoAddAnchors(infoOverlay);
};

window.addGraphCard = function (payload) {
    const raw = Array.isArray(payload) ? payload[0] : payload;
    if (!raw) return;
    const card = mapHostAnchor(raw);
    if (!card.id) return;
    const i = state.anchors.findIndex(a => a.id === card.id || a.sourceId === card.id);
    if (i >= 0) {
        Object.assign(state.anchors[i], card);
        calcHeight(state.anchors[i]);
    } else {
        state.anchors.push(card);
        calcHeight(card);
        if (card.imgName) preloadImages([card]);
    }
    state.isDirty = true;
    render();
};

// Предложения раздела «Анализ» вкладки «ИИ» (AiAnalysis.vb): смысл карточки — как правка вручную (applyMeaning),
// новая история — как кнопкой Story (рядом с указанной карточкой, мимо других) со связями. Программе — что перенесено.
window.applyAnalysisProposals = function (list) {
    if (graphReadOnly) return;
    const done = [], failed = [];
    const byKey = (id) => id ? state.anchors.find(a => a.sourceId === id || a.id === id) : null;
    let last = null;
    (Array.isArray(list) ? list : []).forEach(p => {
        try {
            if (p.kind === 'meaning') {
                const card = byKey(p.cardId);
                if (!card || isShortcut(card) || isBrainSourceCard(card)) { failed.push(p.id); return; }
                applyMeaning(card, p.meaning || '');
                done.push(p.id);
            } else if (p.kind === 'story') {
                const near = byKey(p.nearId);
                const topicType = p.topicType || (near && near.topicType) ||
                    ((displayFilter && displayFilter !== 'ALL' && displayFilter !== 'BRAIN') ? displayFilter : topicOfNearestVisibleCard());
                const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
                const pref = near ? { x: near.x + nodeW(near) + 60, y: near.y } : { x: c.x, y: c.y };
                const a = {
                    id: generateStoryId(), groupName: null, topicType: topicType, locationId: null,
                    topic: p.title || '', translate: '', meaning: p.meaning || '', note: p.text || '',
                    isName: false, source: 'Story', sourceId: null, seq: 0, brain: null,
                    x: pref.x, y: pref.y, level: 1, depth: 0, w: STORY_W, h: 40, imgName: null
                };
                a.sourceId = a.id;
                calcHeight(a);
                const spot = freeSpotNear(topicType, nodeW(a), nodeH(a), pref);
                a.x = spot.x; a.y = spot.y;
                state.anchors.push(a);
                window.chrome.webview.postMessage(JSON.stringify({
                    type: 'createAnchor',
                    data: { sourceId: a.sourceId, text: a.topic, note: a.note, topicType: a.topicType, sourceName: a.source,
                        x: a.x, y: a.y, level: a.level, depth: a.depth }
                }));
                (p.links || []).forEach(l => {
                    const t = byKey(l.cardId);
                    if (!t) return;
                    const type = relationTypes.some(rt => rt.key === l.type) ? l.type : 'story';
                    if (l.dir === 'from') addRelation(t.id, a.id, type);
                    else addRelation(a.id, t.id, type);
                });
                last = a;
                done.push(p.id);
            } else {
                failed.push(p.id);
            }
        } catch (e) {
            failed.push(p.id);
        }
    });
    if (last) { foundCard = last; state.selected = last; }
    state.isDirty = true;
    exportState();
    render();
    window.chrome.webview.postMessage(JSON.stringify({ type: 'proposalsApplied', ids: done, failed: failed }));
};

// Свободное место для карточки темы рядом с pref (по спирали, мимо карточек этой темы)
function freeSpotNear(topicType, w, h, pref) {
    const cards = state.anchors.filter(c => c && c.topicType === topicType);
    const gap = 16;
    const free = (x, y) => !cards.some(c =>
        x < c.x + nodeW(c) + gap && x + w + gap > c.x && y < c.y + nodeH(c) + gap && y + h + gap > c.y);
    if (free(pref.x, pref.y)) return { x: pref.x, y: pref.y };
    const step = 40;
    for (let r = 1; r <= 80; r++) {
        for (let i = -r; i <= r; i++) {
            for (const [dx, dy] of [[i, -r], [i, r], [-r, i], [r, i]]) {
                const x = pref.x + dx * step, y = pref.y + dy * step;
                if (free(x, y)) return { x, y };
            }
        }
    }
    return { x: pref.x, y: pref.y };
}

// Тема или подтема из выделенного в панели текста (WebView2.vb, CreateFromSelection): тема — подложка с именами
// выделения; подтема — история с выделенным текстом и имена рядом, связанные с ней. Имя, что уже есть на графе, — дублем
// (duplicateCard), новое — карточкой от программы. Место — свободное в виде темы.
window.placeFromSelection = function (payload) {
    if (graphReadOnly || !payload) return null;
    const topicType = payload.topicType || 'STORY';
    const byKey = (id) => id ? state.anchors.find(a => a.sourceId === id || a.id === id) : null;
    // элементы раскладки: история (у подтемы) и имена — по порядку текста
    const items = [];
    let story = null;
    if (payload.kind === 'subtheme' && payload.story) {
        story = mapHostAnchor(payload.story);
        calcHeight(story);
        items.push({ card: story });
    }
    (payload.names || []).forEach(n => {
        if (n.dupOf) {
            const o = byKey(n.dupOf);
            if (o && canDuplicateCard(o)) items.push({ dupOf: o });
        } else if (n.card) {
            const c = mapHostAnchor(n.card);
            c.topicType = topicType;
            calcHeight(c);
            items.push({ card: c });
        }
    });
    if (!items.length) return null;
    const sizeOf = (it) => it.card ? { w: nodeW(it.card), h: nodeH(it.card) } : { w: nodeW(it.dupOf), h: nodeH(it.dupOf) };
    // ряды: не шире квадратного корня из числа карточек
    const cols = Math.max(1, Math.ceil(Math.sqrt(items.length)));
    const gap = 30, pad = 40;
    const rows = [];
    for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
    const rowW = rows.map(r => r.reduce((sum, it) => sum + sizeOf(it).w, 0) + gap * (r.length - 1));
    const rowH = rows.map(r => Math.max(...r.map(it => sizeOf(it).h)));
    const contentW = Math.max(...rowW), contentH = rowH.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
    const isTheme = payload.kind === 'theme';
    const titleH = isTheme ? SPACE_TITLE.padY * 2 + SPACE_TITLE.lineH : 0;
    const W = contentW + pad * 2, H = contentH + pad * 2 + titleH;
    const R = viewWorldRect(topicType);
    const pref = R ? { x: R.x + R.w / 2 - W / 2, y: R.y + R.h / 2 - H / 2 } : screenToWorld(window.innerWidth / 2 - W / 2, window.innerHeight / 2 - H / 2);
    const spot = freeSpotNear(topicType, W, H, pref);
    let space = null;
    if (isTheme) {
        space = {
            id: 'SPACE-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            x: spot.x, y: spot.y, w: W, h: H, title: payload.title || '', topicType: topicType
        };
        state.spaces.push(space);
        newSpace = space;
    }
    const placed = [];
    let y = spot.y + titleH + pad;
    rows.forEach((r, ri) => {
        let x = spot.x + pad;
        r.forEach(it => {
            if (it.card) {
                it.card.x = x; it.card.y = y;
                state.anchors.push(it.card);
                if (it.card.imgName) preloadImages([it.card]);
                placed.push(it.card);
            } else {
                const copy = duplicateCard(it.dupOf, { x: x, y: y, topicType: topicType });
                if (copy) placed.push(copy);
            }
            x += sizeOf(it).w + gap;
        });
        y += rowH[ri] + gap;
    });
    // подтема: имена связаны с историей
    if (story) placed.filter(c => c !== story).forEach(c => addRelation(story.id, c.id, 'story'));
    selection = []; selectedSpaces = []; selectedLabels = [];
    foundCard = story || null;
    state.isDirty = true;
    exportState();
    render();
    return { cards: placed.length, space: space ? space.id : null };
};

window.markNameAnchored = function (nameId) {
    if (!infoOverlay || !nameId) return;
    infoOverlay.querySelectorAll('.add-anchor').forEach(el => {
        if (el.getAttribute('data-nameid') === nameId) el.remove();
    });
    const btn = infoOverlay.querySelector('[data-create-name]');
    if (btn && btn._nameId === nameId) {
        hideCreateNameBtn();
        if (window.getSelection) window.getSelection().removeAllRanges();
    }
};

window.afterCreateName = function (nameId, nameText) {
    hideCreateNameBtn();
    if (window.getSelection) window.getSelection().removeAllRanges();
    const card = infoOverlay && infoOverlay._card;
    const md = infoOverlay && infoOverlay.querySelector('[data-md]');
    if (card && (!md || !md.dataset.editing)) requestGraphKinship(card);
};

window.applyNameFields = function (p) {
    if (!p || !p.id) return;
    const cards = state.anchors.filter(a => a.id === p.id || a.sourceId === p.id || a.baseId === p.id);
    cards.forEach(card => applyNameFieldsTo(card, p));
    refreshNameMeanings(cards);
    render();
};

// Смысл или имя изменились — пересчитать эти карточки и описания, где имена стоят атрибутами
function refreshNameMeanings(changed) {
    invalidateNameMeanings();
    const done = new Set(changed);
    changed.forEach(calcHeight);
    if (!changed.some(c => c.isName)) return;
    state.anchors.forEach(c => { if (c.isName && c.note && !done.has(c)) calcHeight(c); });
}

function applyNameFieldsTo(card, p) {
    if (p.name != null && p.name !== '') card.topic = p.name;
    if (p.orig != null) card.origName = p.orig;
    if (p.translate != null) card.translate = p.translate;
    if (p.meaning != null) card.meaning = p.meaning;
    if (p.primPick) card.primPick = p.primPick;
    if (p.primCombos) card.primCombos = p.primCombos;
    if (Array.isArray(p.primRows)) {
        card.primRows = p.primRows;
        if (infoOverlay && infoOverlay._card === card) {
            const prim = infoOverlay.querySelector('[data-prim]');
            const body = infoOverlay.querySelector('[data-body]');
            if (prim) refreshPrimTable(card);
        }
    }
    calcHeight(card);
}

window.setFillDraft = function (text) {
    if (!infoOverlay || infoOverlay.style.display === 'none') return;
    const msg = infoOverlay.querySelector('[data-connect-msg]');
    if (msg) msg.textContent = text ? 'получаю ответ…' : 'запрос…';
    const mdEl = infoOverlay.querySelector('[data-md]');
    if (!mdEl || mdEl.dataset.editing) return;
    const t = String(text || '').trim();
    if (!t) return;
    mdEl.innerHTML = mdToHtml(t);
};

window.applyFilledNameInfo = function (md, status, fields) {
    if (!infoOverlay) return;
    const btn = infoOverlay.querySelector('[data-act="fill"]');
    if (btn) btn.disabled = false;
    const msg = infoOverlay.querySelector('[data-connect-msg]');
    if (msg) msg.textContent = status || '';
    const card = infoOverlay._card;
    if (!card || md == null || md === '') return;
    card.infoMd = md;
    card.note = nameCardNoteFromMd(md);
    if (fields && typeof fields === 'object') {
        fields.id = fields.id || nameIdOf(card);
        applyNameFields(fields);
        fillNameFieldInputs(infoOverlay, card);
    }
    calcHeight(card);
    syncNameSiblings(card);
    const mdEl = infoOverlay.querySelector('[data-md]');
    if (mdEl && mdEl.dataset.editing) {
        delete mdEl.dataset.editing;
        mdEl.contentEditable = 'false';
        mdEl.classList.remove('editing');
        const bar = infoOverlay.querySelector('[data-fmtbar]');
        if (bar) bar.classList.remove('on');
    }
    if (mdEl) renderInfoMd(mdEl, md);
    requestGraphKinship(card);
    render();
};

// ===============================
// DATA
// ===============================
window.focusSourceIds = function (ids) {
    if (!Array.isArray(ids) || !ids.length) return;
    const want = {};
    ids.forEach(id => { if (id) want[id] = true; });
    let cards = state.anchors.filter(a => want[a.sourceId] || want[a.id] || want[a.baseId]);
    if (!cards.length) return;
    const visible = cards.filter(cardMatchesFilter);
    if (!visible.length) {
        const t = cards[0].topicType || 'BRAIN';
        if (t !== displayFilter) setDisplayFilter(t);
        cards = state.anchors.filter(a => want[a.sourceId] || want[a.id] || want[a.baseId]);
    }
    fitViewToCards(cards);
    saveCurrentView();
    exportView(true);
    render();
};

function loadAnchors(data) {
    // замер по шагам (мс) — в graph.log программы: вход на граф не должен замирать
    const t0 = performance.now(), tm = {};
    const lap = (k) => { const n = performance.now(); tm[k] = Math.round(n - lap.t); lap.t = n; };
    lap.t = t0;
    state.anchors = (data || []).map(mapHostAnchor);
    lap('map');

    hideGroupNameDialog();
    hideMeaningDialog();
    hideInfoDialog();

    rebuildBrain();
    buildBrainColorMap();
    preloadImages(state.anchors);
    lap('prep');

    state.anchors.forEach(calcHeight);
    lap('calc');

    if (!viewReady) {

        applyPendingView();

        viewReady = true;
    }

    render();
    lap('render');
    tm.cards = state.anchors.length;
    tm.total = Math.round(performance.now() - t0);
    try { window.chrome.webview.postMessage(JSON.stringify({ type: 'perf', data: { loadAnchors: tm } })); } catch (e) { }
}

// Точечное обновление от программы: она помнит, что граф уже получил, и при входе на граф шлёт только разницу —
// изменившиеся и новые карточки (changed) и id исчезнувших (removed). Изменившаяся карточка обновляется на месте
// (тот же объект: выделение, найденная карточка и ссылки на неё сохраняются), высота считается только у неё.
window.updateAnchors = function (changed, removed) {
    const t0 = performance.now();
    const rm = new Set(Array.isArray(removed) ? removed : []);
    if (rm.size) {
        state.anchors = state.anchors.filter(a => !rm.has(a.id));
        if (state.selected && rm.has(state.selected.id)) state.selected = null;
        if (foundCard && rm.has(foundCard.id)) foundCard = null;
        selection = selection.filter(a => a && !rm.has(a.id));
    }
    const byId = new Map(state.anchors.map(a => [a.id, a]));
    const fresh = [];
    (Array.isArray(changed) ? changed : []).forEach(d => {
        const card = mapHostAnchor(d);
        const old = byId.get(card.id);
        if (old) {
            // служебные поля (раскладка, кэши — с «_») пересчитываются заново
            Object.keys(old).forEach(k => { if (k.charAt(0) === '_') delete old[k]; });
            Object.assign(old, card);
            fresh.push(old);
        } else {
            state.anchors.push(card);
            byId.set(card.id, card);
            fresh.push(card);
        }
    });
    rebuildBrain();
    buildBrainColorMap();
    preloadImages(fresh);
    refreshNameMeanings(fresh);
    render();
    const tm = { changed: fresh.length, removed: rm.size, total: Math.round(performance.now() - t0) };
    try { window.chrome.webview.postMessage(JSON.stringify({ type: 'perf', data: { updateAnchors: tm } })); } catch (e) { }
};

window.loadRelations = function (relations) {
    if (!Array.isArray(relations)) return;
    state.relations = normalizeRelations(relations);
    render();
};

window.loadSpaces = function (spaces) {
    state.spaces = normalizeSpaces(spaces);
    newSpace = null;
    render();
};

window.loadLabels = function (labels) {
    state.labels = normalizeLabels(labels);
    render();
};

function applyAll() { render(); }

function rebuildBrain() {
    state.brainFragments = {};
    state.anchors.forEach(a => {
        if (!a.brain) return;
        if (!state.brainFragments[a.brain]) state.brainFragments[a.brain] = { id: a.brain };
    });
}

// ===============================
// ОТМЕНА ПОСЛЕДНЕГО ДЕЙСТВИЯ (Ctrl+Z)
// ===============================
// Каждое изменение графа уходит в программу через exportState — там же запоминается состояние
// до него: карточки, связи, пространства, подписи и заголовки групп. Отмена возвращает его и
// передаёт программе: карточки, которых в нём нет, удаляются, удалённые — возвращаются (deleteAnchor /
// restoreAnchor), остальное — обычным exportState. Правки имени в окне сведений (поля, описание,
// примитивы) пишутся в базу имён отдельно и здесь не отменяются.
const UNDO_MAX = 50;
const UNDO_MERGE_MS = 400;   // несколько exportState одного действия — одна отмена
let undoStack = [];
let undoCommitted = null;    // состояние после последнего переданного изменения
let undoLastPush = 0;
let undoRestoring = false;

function undoPlain(o) {
    // без служебных полей (раскладка текста, кэши — с «_»)
    return JSON.parse(JSON.stringify(o, (k, v) => (k && k.charAt(0) === '_') ? undefined : v));
}

function undoSnapshot() {
    const snap = {
        anchors: state.anchors.map(undoPlain),
        relations: undoPlain(state.relations),
        spaces: undoPlain(state.spaces),
        labels: undoPlain(state.labels),
        groupMeta: undoPlain(groupMeta || {})
    };
    snap.key = JSON.stringify(snap);
    return snap;
}

// Начальное состояние (данные графа от программы): история отмен начинается заново
function undoReset() {
    undoStack = [];
    undoLastPush = 0;
    undoCommitted = graphDataReady ? undoSnapshot() : null;
}

function undoRecord() {
    if (undoRestoring || !graphDataReady) return;
    const snap = undoSnapshot();
    if (undoCommitted && undoCommitted.key !== snap.key) {
        const now = Date.now();
        if (now - undoLastPush > UNDO_MERGE_MS || !undoStack.length) {
            undoStack.push(undoCommitted);
            if (undoStack.length > UNDO_MAX) undoStack.shift();
        }
        undoLastPush = now;
    }
    undoCommitted = snap;
}

function undoLast() {
    if (graphReadOnly || !graphDataReady) return;
    const snap = undoStack.pop();
    if (!snap) {
        window.gtToast && window.gtToast('Нечего отменять');
        return;
    }
    resetInteraction();
    hideMeaningDialog();
    hideGroupNameDialog();
    hideInfoDialog();
    dragNode = null;
    foundCard = null;
    newSpace = null;

    const cur = {};
    state.anchors.forEach(a => { cur[a.sourceId] = a; });
    const keep = new Set();
    const added = [];
    state.anchors = snap.anchors.map(d => {
        const data = JSON.parse(JSON.stringify(d));
        keep.add(data.sourceId);
        const a = cur[data.sourceId];
        if (a) {
            Object.keys(a).forEach(k => { if (k.charAt(0) !== '_' && !(k in data)) delete a[k]; });
            return Object.assign(a, data);
        }
        added.push(data);
        return data;
    });
    const removed = Object.keys(cur).filter(id => !keep.has(id));
    if (state.selected && !keep.has(state.selected.sourceId)) state.selected = null;

    state.relations = JSON.parse(JSON.stringify(snap.relations));
    state.spaces = JSON.parse(JSON.stringify(snap.spaces));
    state.labels = JSON.parse(JSON.stringify(snap.labels));
    groupMeta = JSON.parse(JSON.stringify(snap.groupMeta));

    rebuildBrain();
    buildBrainColorMap();
    preloadImages(added);
    state.anchors.forEach(calcHeight);

    // Программе: созданные после снимка карточки — удалить, удалённые — вернуть
    removed.forEach(id => window.chrome.webview.postMessage(JSON.stringify({ type: 'deleteAnchor', id })));
    added.forEach(a => window.chrome.webview.postMessage(JSON.stringify({ type: 'restoreAnchor', id: a.sourceId })));

    undoRestoring = true;
    try {
        state.isDirty = true;
        exportState();
        exportView(true);
    } finally {
        undoRestoring = false;
    }
    undoCommitted = snap;
    undoLastPush = 0;
    render();
}

function exportState() {
    if (!graphDataReady) return;
    undoRecord();
    exportView();
    const data = state.anchors.map(a => ({
        id: a.sourceId,
        groupName: a.groupName || null,
        topicType: a.topicType,
        text: a.topic,
        meaning: a.meaning || '',
        note: a.note || '',
        noteExpanded: !!a.noteExpanded,
        sourceName: a.source,
        sequenceIndex: a.seq,
        brainFragmentId: a.brain,
        brainImg: a.brainImg || null,
        brainImgPos: a.brainImgPos || null,
        bgColor: a.bgColor || null,
        bare: !!a.bare,
        showPrims: !!a.showPrims,
        primStep: isPrimLetterCard(a) ? (a.primStep || '') : null,
        sourceId: a.sourceId,
        x: a.x,
        y: a.y,
        w: a.w || 0,
        h: a.hUser || 0,
        locationId: a.locationId,
        level: a.level,
        depth: a.depth || 0,
        isTheme: !!a.isTheme,
        themeTopic: a.themeTopic || '',
        favorite: !!a.favorite,
        favOrder: a.favOrder || 0,
        favCol: a.favCol || 0,
        spriteFrame: (a.spriteFrame != null && a.spriteFrame >= 0) ? a.spriteFrame : null,
        shortcutOf: a.shortcutOf || null,
        origText: a.origText || null
    }));

    window.chrome.webview.postMessage(JSON.stringify({ type: 'anchors', data }));
    window.chrome.webview.postMessage(JSON.stringify({ type: 'relations', data: state.relations }));
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'spaces',
        data: state.spaces.map(s => ({
            id: s.id,
            x: s.x,
            y: s.y,
            w: s.w,
            h: s.h,
            title: s.title || '',
            topicType: s.topicType || 'ALL',
            img: s.img || null,
            imgOpacity: s.img ? spaceImgOpacity(s) : null
        }))
    }));
    window.chrome.webview.postMessage(JSON.stringify({
        type: 'labels',
        data: state.labels.filter(l => String(l.text || '').trim()).map(l => ({
            id: l.id,
            x: l.x,
            y: l.y,
            text: l.text,
            fontSize: labelFontSize(l),
            topicType: l.topicType || 'ALL',
            frame: l.frame ? { x: l.frame.x, y: l.frame.y, w: l.frame.w, h: l.frame.h } : null,
            align: labelAlign(l),
            cardId: l.cardId || null,
            cdx: l.cardId ? l.cdx : 0,
            cdy: l.cardId ? l.cdy : 0
        }))
    }));
}

function initEmpty() {
    graphDataReady = false;
    state.anchors = [];
    state.relations = [];
    state.spaces = [];
    state.labels = [];
    newSpace = null;
    foundCard = null;
    render();
}

initEmpty();

// «Готов» — программе: она отвечает данными графа (initGraph). Через requestAnimationFrame нельзя:
// граф загружается на невыбранной вкладке, а у скрытого окна кадров нет — «готов» уходил только при
// первом показе вкладки, и несколько секунд, пока шли данные, был виден пустой граф в исходном виде
// (все темы, масштаб 1). Поэтому — по таймеру, если кадр не пришёл раньше.
let readySent = false;
function sendReady() {
    if (readySent) return;
    readySent = true;
    resize();
    window.chrome.webview.postMessage(
        JSON.stringify({ type: 'ready' })
    );
}

requestAnimationFrame(() => {

    requestAnimationFrame(sendReady);

});
setTimeout(sendReady, 100);

// GTools: подтема «область графа» — пространство подписи и вид на неё
window.focusLabel = function (id) {
    const lb = (state.labels || []).find(l => l.id === id);
    // __gtQuiet — предварительный переход до передачи данных графа: без сообщения, повторится после
    if (!lb) { if (!window.__gtQuiet) window.gtToast && window.gtToast('Подпись не найдена: она удалена или изменена'); return; }
    const key = lb.topicType && lb.topicType !== 'ALL' ? lb.topicType : displayFilter;
    setDisplayFilter(key || 'ALL');
    if (lb.frame) {
        frameLabel = lb;
        const f = lb.frame;
        const k = Math.min((window.innerWidth - 80) / Math.max(1, f.w), (window.innerHeight - 80) / Math.max(1, f.h));
        if (k > 0 && isFinite(k)) view.scale = Math.max(MIN_SCALE, Math.min(2, k));
        centerOnWorld(f.x + f.w / 2, f.y + f.h / 2);
    } else {
        centerOnWorld(lb.x, lb.y);
    }
};

// GTools: тема «пространство графа» — пространство её топика
window.showSpace = function (key) {
    if (key) setDisplayFilter(key);
};

window.gtToast = function (text) {
    let el = document.getElementById('gt-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'gt-toast';
        el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1000;' +
            'background:rgba(30,30,32,0.92);color:#e0e0e0;border:1px solid rgba(255,255,255,0.12);border-radius:8px;' +
            'padding:8px 14px;font:13px Segoe UI,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.5);pointer-events:none';
        document.body.appendChild(el);
    }
    el.textContent = text || '';
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.display = 'none'; }, 3500);
};

window.setView = function (v) {

    pendingView = v;

    applyPendingView();
};

function applyPendingView() {

    if (!pendingView) return;

    applyViewSnap(pendingView);
    if (!(view.scale > 0)) {
        view.scale = 1;
        view.offsetX = 0;
        view.offsetY = 0;
    }

    render();
}

// Картинка загрузилась (или не открылась): пересчёт — только карточек с этой картинкой, перерисовка — одна
// на кадр экрана. Картинки приходят пачкой (при отдалении на экран попадает много карточек сразу), и полная
// раскладка всех карточек на каждую картинку останавливала граф на секунды.
const arrivedImages = new Set();
let arrivedRaf = 0;
function imageArrived(src) {
    perfStat.images++;
    arrivedImages.add(src);
    if (arrivedRaf) return;
    arrivedRaf = requestAnimationFrame(() => {
        arrivedRaf = 0;
        const done = new Set(arrivedImages);
        arrivedImages.clear();
        for (const a of state.anchors) {
            const gu = cardBrainGlyphUrl(a);
            if (cardImages(a).some(u => done.has(u)) || (gu && done.has(graphImageSrc(gu)))) calcHeight(a);
        }
        render();
    });
}

function getImage(src) {
    src = graphImageSrc(src);
    if (!src) return null;
    if (!imageCache[src]) {
        const img = new Image();
        img.onload = () => {
            img._failed = false;
            imageArrived(src);
        };
        img.onerror = () => {
            img._failed = true;
            imageArrived(src);
        };
        img.src = src;
        imageCache[src] = img;
    }
    return imageCache[src];
}

// Фон подложки выбран в программе (файл уже скопирован в папку картинок графа без изменений).
// aspect (высота/ширина) — у карты: подложка той же ширины принимает её пропорции (карта видна целиком,
// без обрезки краёв), фон непрозрачен.
window.setSpaceImage = function (id, name, aspect) {
    const sp = state.spaces.find(s => s.id === id);
    if (!sp || !name) return;
    sp.img = name;
    if (aspect > 0) {
        sp.h = spaceTitleBarH(sp) + sp.w * aspect;
        sp.imgOpacity = 1;
    }
    if (!isSpaceOpacity(sp.imgOpacity)) sp.imgOpacity = SPACE_IMG_OPACITY;
    state.isDirty = true;
    exportState();
    render();
};

// Плавная прозрачность фона: ползунок рядом с меню; меняется сразу, сохраняется по отпусканию
let spaceOpacityBox = null;
function showSpaceOpacity(sp, x, y) {
    if (!spaceOpacityBox) {
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;z-index:1001;display:none;background:#252526;border:1px solid #555;' +
            'border-radius:8px;padding:10px 12px;box-shadow:0 8px 24px rgba(0,0,0,0.5);' +
            'font:13px Segoe UI,sans-serif;color:#ddd;width:260px';
        box.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:6px">' +
            '<span>Прозрачность фона</span><span data-v style="color:#9cdcfe"></span></div>' +
            '<input type="range" min="0" max="100" step="1" style="width:100%">' +
            '<div style="display:flex;justify-content:space-between;color:#777;font-size:11px"><span>прозрачная</span><span>непрозрачная</span></div>';
        document.body.appendChild(box);
        const input = box.querySelector('input');
        const out = box.querySelector('[data-v]');
        input.addEventListener('input', () => {
            const s = box._space;
            if (!s) return;
            s.imgOpacity = Math.max(0, Math.min(1, +input.value / 100));
            out.textContent = input.value + ' %';
            render();
        });
        input.addEventListener('change', () => { state.isDirty = true; exportState(); });
        box.addEventListener('mousedown', (e) => e.stopPropagation());
        document.addEventListener('mousedown', (e) => { if (!box.contains(e.target)) box.style.display = 'none'; }, true);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Enter') box.style.display = 'none'; });
        spaceOpacityBox = box;
    }
    const box = spaceOpacityBox;
    box._space = sp;
    const input = box.querySelector('input');
    input.value = Math.round(spaceImgOpacity(sp) * 100);
    box.querySelector('[data-v]').textContent = input.value + ' %';
    box.style.display = 'block';
    box.style.left = Math.max(8, Math.min(x, window.innerWidth - 290)) + 'px';
    box.style.top = Math.max(8, Math.min(y, window.innerHeight - 90)) + 'px';
    input.focus();
}

// only — картинка заменила весь набор карточки (окно «Картинка» у истории), прежние вторые картинки убираются
window.setCardImage = function (id, url, only) {
    // картинка имени — на всех его карточках: оригинале и дублях (baseId)
    const cards = state.anchors.filter(x => x.sourceId === id || x.id === id || (x.isName && x.baseId === id));
    if (!cards.length) return;
    // Карточка рисуется по imgNames (туда попадает и одиночная картинка), поэтому
    // одной смены imgName не хватало: на холсте оставалась прежняя картинка.
    const src = url ? graphImageSrc(url) : null;
    cards.forEach(a => {
        const rest = !only && Array.isArray(a.imgNames) ? a.imgNames.filter(Boolean).slice(1) : [];
        const list = src ? [src].concat(rest) : rest;
        a.imgNames = list;
        a.imgName = list[0] || null;
        if (a.imgName) getImage(a.imgName);
        calcHeight(a);
    });
    render();
};

function preloadImages(anchors) {
    anchors.forEach(a => {
        cardImages(a).forEach(url => getImage(url));
    });
}

window.getViewState = function () {

    return JSON.stringify({

        scale: view.scale,
        offsetX: view.offsetX,
        offsetY: view.offsetY

    });
};
