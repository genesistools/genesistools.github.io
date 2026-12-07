// Скопировано из GenesisTools/webView2.js при сборке сайта; не править здесь.
// Ошибки скрипта текста — в журнал программы (panel.log): сбой обработки нажатия не теряется молча
window.addEventListener('error', function (e) {
  try { window.chrome.webview.postMessage({ blockType: '', diag: 'jsError', msg: String(e.message) + ' @' + e.lineno + ':' + e.colno }); } catch (x) { }
});

function isWordChar(ch) {
  if (!ch) return false;
  // Буквы, цифры, никуд; герш/гершаим/макаф и апостроф не рвут ивритские слова (א'מת, אל״ף).
  return /[\p{L}\p{M}\p{N}_\-\u05BE\u05F3\u05F4'"\u02BC\u2018\u2019\u201C\u201D]/u.test(ch);
}

function findWordNode(node) {
  let current = node;
  let insidePrim = false;

  while (current && current !== document) {
    if (current.nodeType === 1) {
      if (current.classList.contains('prim')) insidePrim = true;
      if (current.classList.contains('bname') || current.classList.contains('kps-w')) {
        return current;
      }
      if (current.classList.contains('heb')) return current;
      if (!insidePrim && current.classList.contains('heb-gloss')) {
        let heb = current.querySelector('.heb');
        if (heb) return heb;
      }
    }
    current = current.parentNode;
  }

  return null;
}

// Переход к месту текста (двойное нажатие по истории на графе): стих — по номеру строки (verse), абзац — по ключу
// абзаца (para, makeParagraphID — тот же, по которому история запомнила место). Место — в середину окна, с подсветкой.
window.gtGoToPlace = function (kind, value) {
  var el = null;
  if (kind === 'verse') {
    var nums = document.querySelectorAll('.line-number');
    for (var i = 0; i < nums.length; i++) {
      if ((nums[i].textContent || '').trim() === String(value)) { el = nums[i]; break; }
    }
  } else if (kind === 'para' && typeof makeParagraphID === 'function' && document.body) {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = w.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue;
      var id = '';
      try { id = makeParagraphID(n, 0) || ''; } catch (e) { id = ''; }
      if (id === value) { el = n.parentElement; break; }
    }
  }
  if (!el) return false;
  var block = (el.closest && el.closest('p,li,td,blockquote,div')) || el;
  block.scrollIntoView({ block: 'center' });
  var prev = block.style.backgroundColor;
  block.style.transition = 'background-color 1.2s';
  block.style.backgroundColor = '#fff3a8';
  setTimeout(function () { block.style.backgroundColor = prev || ''; }, 1600);
  return true;
};

function findLineIdInText(text) {
  if (!text) return '';
  let match = text.match(/^\s*([A-Za-zА-Яа-я]*\d+(?:-\d+)?)/);
  return match ? match[1] : '';
}

// 
function getSafeElement(node) {
  let el = node;
  while (el && el.nodeType !== 1 && el !== document) {
    el = el.parentNode;
  }
  return (el && el.nodeType === 1) ? el : null;
}

// Номер стиха выше узла (по тексту строк), без комментариев и заголовков — для щелчка и выделения
function findVerseIdAbove(node) {
    let current = node;

    while (current && current !== document) {

        // 🔥 НЕ проверяем текст комментариев
        if (
            current.nodeType === 1 &&
            !current.classList.contains('comment') &&
            !current.classList.contains('comment-block')
        ) {

            let vID = findLineIdInText(current.innerText || '');

            if (vID) return vID;
        }

        // 1. назад по соседям
        let sibling = current.previousElementSibling;

        while (sibling) {

            if (
                sibling.classList &&
                (
                    sibling.classList.contains('comment') ||
                    sibling.classList.contains('comment-block')
                )
            ) {
                sibling = sibling.previousElementSibling;
                continue;
            }

            if (/^h[1-6]$/i.test(sibling.tagName)) {
                sibling = sibling.previousElementSibling;
                continue;
            }

            let vID = findLineIdInText(sibling.innerText || '');

            if (vID) return vID;

            sibling = sibling.previousElementSibling;
        }

        current = current.parentElement;
    }

    return '';
}

// Выбранное слово текста — закраской: имя — классом gt-sel, простое слово — подсветкой (CSS Highlight).
// Нажатие запоминает слово (gtSelPending); выделяет его программа после разбора нажатия (gtSelMark), сброс сведений
// об имени снимает выделение (gtSelClear).
var gtSelPending = null;
var gtSelEl = null;
(function () {
  var st = document.createElement('style');
  st.textContent = '.gt-sel{background:rgba(255,214,90,0.45);border-radius:3px}' +
    '::highlight(gt-sel){background-color:rgba(255,214,90,0.45);color:#1a1a1a}';
  (document.head || document.documentElement).appendChild(st);
})();
window.gtSelClear = function () {
  if (gtSelEl) gtSelEl.classList.remove('gt-sel');
  gtSelEl = null;
  try { if (window.CSS && CSS.highlights) CSS.highlights.delete('gt-sel'); } catch (x) { }
  return true;
};
window.gtSelMark = function () {
  window.gtSelClear();
  var p = gtSelPending;
  if (!p) return false;
  if (p.el && p.el.isConnected) {
    p.el.classList.add('gt-sel');
    gtSelEl = p.el;
    return true;
  }
  if (p.range && window.Highlight && window.CSS && CSS.highlights) {
    try { CSS.highlights.set('gt-sel', new Highlight(p.range)); return true; } catch (x) { }
  }
  return false;
};
// Диапазон слова в текстовом узле вокруг позиции
function wordRangeAt(node, offset) {
  if (!node || node.nodeType !== 3) return null;
  var t = node.textContent || '';
  var s = Math.min(offset, t.length), e = s;
  while (s > 0 && isWordChar(t[s - 1])) s--;
  while (e < t.length && isWordChar(t[e])) e++;
  if (e <= s) return null;
  var r = document.createRange();
  r.setStart(node, s);
  r.setEnd(node, e);
  return r;
}

document.addEventListener('click', function (e) {

  if (document.documentElement && document.documentElement.hasAttribute('data-no-word-click')) {
    return;
  }
  gtSelPending = null;

  let word = '';
  let link = '';
  let paragraphID = '';
  let verseID = '';
  let blockType = 'body';
  let wordID = '';
  let commentID = '';
  let anchorID = '';

  let el = getSafeElement(e.target);
  if (!el) return;

  // Значок истории в конце стиха (абзаца) — переход к карточке истории на графе
  const storyMark = el.closest('.story-mark');
  if (storyMark) {
    e.preventDefault();
    sendMessage({ blockType: 'story', storyID: storyMark.dataset.storyid || '' });
    return;
  }

    // =========================
    // MERMAID DIAGRAM
    // =========================

    let mermaidNode = el.closest('.mermaid');

    if (mermaidNode) {

        let vID = findVerseIdAbove(mermaidNode);

        sendMessage({
            verseID: vID,
            blockType: 'comment'
        });

        return;
    }

  function sendMessage(data) {
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage(data);
    } else {
      console.log('SEND:', data);
    }
  }


  function findAnchorNode(node) {
    let current = node;

    while (current && current !== document) {
      if (current.nodeType === 1 && current.classList.contains('text-anchor')) {
        return current;
      }
      current = current.parentNode;
    }

    return null;
  }

  // аналогично, но вниз
  function findVerseIdBelow(node) {
    let current = node;

    while (current) {
      current = current.nextElementSibling;
      if (!current) break;

      if (current.classList &&
        (current.classList.contains('comment') ||
          current.classList.contains('comment-block'))) {
        continue;
      }

      if (/^h[1-6]$/i.test(current.tagName)) continue;

      let vID = findLineIdInText(current.innerText || '');
      if (vID) return vID;
    }

    return '';
  }

  // RANGE fallback
  let range = null;

  if (document.caretRangeFromPoint) {
    range = document.caretRangeFromPoint(e.clientX, e.clientY);
  } else if (document.caretPositionFromPoint) {
    let pos = document.caretPositionFromPoint(e.clientX, e.clientY);
    if (pos) {
      range = document.createRange();
      range.setStart(pos.offsetNode, pos.offset);
      range.setEnd(pos.offsetNode, pos.offset);
    }
  }

  // COMMENT
    let comment = el.closest('.comment');
    let commentBlock = el.closest('.comment-block');

    if (comment || commentBlock) {

        let source = comment || commentBlock;

        commentID = source.dataset
            ? (source.dataset.commentid || '')
            : '';

        let vID = findVerseIdAbove(source);
        // история графа, показанная комментарием: data-storyid (страница корпуса) или id «STORY-…» (глава текста)
        let storyID = (source.dataset && source.dataset.storyid) || (commentID.indexOf('STORY-') === 0 ? commentID : '');

        sendMessage({
            commentID: storyID ? '' : commentID,
            storyID: storyID,
            verseID: vID,
            blockType: 'comment'
        });

        return;
    }

  // LINKS
  let a = el.closest('a');

  if (a) {
    let rawHref = a.getAttribute('href') || '';
    if (rawHref.startsWith('#')) return;

    e.preventDefault(); // блокируем переход

    // Shift/Ctrl уже обработаны в mousedown
    // Обычный клик — обрабатываем как слово, падаем дальше
  }



  // HEADER
  let header = el.closest('h1,h2,h3,h4,h5,h6');

  if (header) {
    verseID = findVerseIdBelow(header);

    sendMessage({
      verseID: verseID,
      blockType: 'header'
    });

    return;
  }

  // verseID обычный

  let ntRefNode = el.closest ? el.closest('[data-nt-ref]') : null;
  if (ntRefNode && ntRefNode.getAttribute('data-nt-ref')) {
    verseID = ntRefNode.getAttribute('data-nt-ref');
  } else {
    verseID = findVerseIdAbove(el);
  }

  // =========================
  // ANCHOR
  // =========================

  let anchorNode = findAnchorNode(e.target);

  if (anchorNode) {

    anchorID = anchorNode.dataset ? anchorNode.dataset.anchorid : '';

    paragraphID = anchorID; // якорь уже привязан к параграфу
    verseID = findVerseIdAbove(anchorNode);

    sendMessage({
      anchorID: anchorID,
      paragraphID: paragraphID,
      verseID: verseID,
      blockType: 'anchor'
    });

    return;
  }

  // =========================
  // WORD (фикс)
  // =========================

  // 🔥 ВАЖНО: ищем от e.target (НЕ от el)
  let startNode = e.target;
  if (startNode.nodeType === 3) {
    startNode = startNode.parentNode;
  }

  let wordNode = findWordNode(startNode);
  // Rect of the glyph under the pointer — caretRangeFromPoint on the last
  // line of a <br>-stanza jumps into the following verse.
  const hit = findTextWordAtPoint(e.clientX, e.clientY, el);

  if (wordNode) {
    wordID = wordNode.getAttribute('data-wordid') || '';
    word = wordNode.innerText.trim();
    gtSelPending = { el: wordNode };

    if (hit) {
      paragraphID = makeParagraphID(hit.node, hit.offset);
    } else if (range && range.startContainer) {
      paragraphID = makeParagraphID(range.startContainer, range.startOffset);
    } else {
      paragraphID = makeParagraphID(wordNode, 0);
    }
  } else if (hit) {
    word = hit.word;
    paragraphID = makeParagraphID(hit.node, hit.offset);
    gtSelPending = { range: wordRangeAt(hit.node, hit.offset) };
  } else if (range && range.startContainer && range.startContainer.nodeType === 3) {

    let text = range.startContainer.textContent;
    let offset = range.startOffset;

    word = getWordAtTextOffset(text, offset);
    gtSelPending = { range: wordRangeAt(range.startContainer, offset) };

    paragraphID = makeParagraphID(range.startContainer, range.startOffset);
  }

  // SEND
  sendMessage({
    word: word,
    wordID: wordID,
    link: link,
    paragraphID: paragraphID,
    commentID: commentID,
    verseID: verseID,
    blockType: blockType
  });

});

document.addEventListener('mousedown', function (e) {

  let a = e.target.closest ? e.target.closest('a') : null;
  if (!a) {
    let el = getSafeElement(e.target);
    if (el) a = el.closest('a');
  }

  if (!a) return;

  let rawHref = a.getAttribute('href') || '';
  if (rawHref.startsWith('#')) return;

  let link = a.href;

  // =========================
  // SHIFT / CTRL
  // =========================

  if (e.shiftKey) {
    e.preventDefault();
    e.stopImmediatePropagation();

    // 🔥 ПЕРЕХОД В ТЕКУЩЕМ ОКНЕ
    window.location.href = link;
    return;
  }

  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    e.stopImmediatePropagation();

    // 🔥 НОВАЯ ВКЛАДКА
    window.open(link, '_blank');
    return;
  }

}, true); // ⚠️ capture обязательно

// =========================
// paragraphID
// =========================
function makeParagraphID(node, offset) {

  if (!node) return '';

  let el = (node.nodeType === 3) ? node.parentNode : node;
  if (!el || !el.closest) return '';

  let container = el.closest('p,div,li,td,th,dd,section,article');
  if (!container) return '';

  const skipSel = 'sup.reference, .reference, .mw-ref, .cite-bracket, .comment, .comment-block, .text-anchor, .story-mark, .story-marks';

  function skipEl(n) {
    return n && n.nodeType === 1 && n.matches && n.matches(skipSel);
  }

  function isBoundary(n) {
    if (!n || n.nodeType !== 1) return false;
    const t = n.tagName;
    return t === 'BR' || t === 'H1' || t === 'H2' || t === 'H3' || t === 'H4' || t === 'H5' || t === 'H6';
  }

  const lines = [];
  let currentText = '';
  let hit = -1;

  function walk(n) {
    if (!n) return;
    if (n.nodeType === 1) {
      if (skipEl(n)) return;
      if (isBoundary(n)) {
        lines.push(currentText);
        if (n === node) hit = lines.length - 1;
        currentText = '';
        return;
      }
      if (n === node) hit = lines.length;
      for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
      return;
    }
    if (n.nodeType === 3) {
      if (n === node) hit = lines.length;
      currentText += n.textContent || '';
    }
  }

  for (let c = container.firstChild; c; c = c.nextSibling) walk(c);
  lines.push(currentText);

  if (hit < 0) hit = 0;

  function idAt(i) {
    while (i >= 0) {
      const id = normalize(lines[i] || '');
      if (id) return id;
      i--;
    }
    for (let j = 0; j < lines.length; j++) {
      const id = normalize(lines[j] || '');
      if (id) return id;
    }
    return '';
  }

  return idAt(hit);
}

function getWordAtTextOffset(text, offset) {
  if (!text) return '';

  let start = offset, end = offset;

  while (start > 0 && isWordChar(text[start - 1])) start--;
  while (end < text.length && isWordChar(text[end])) end++;

  return text.slice(start, end).trim();
}

function findTextWordAtPoint(clientX, clientY, startElement) {
  const container = startElement && startElement.closest
    ? startElement.closest('p,div,li,td,th,dd,section,article')
    : null;

  if (!container) return null;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return /[\p{L}\p{N}]/u.test(node.textContent || '')
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    }
  });

  let best = null;
  let bestScore = Infinity;

  let node;
  while (node = walker.nextNode()) {
    const text = node.textContent || '';

    const probe = document.createRange();
    probe.selectNodeContents(node);
    const nodeRects = probe.getClientRects();
    probe.detach && probe.detach();
    if (!nodeRects.length) continue;
    let minTop = Infinity, maxBottom = -Infinity;
    for (let r = 0; r < nodeRects.length; r++) {
      if (nodeRects[r].top < minTop) minTop = nodeRects[r].top;
      if (nodeRects[r].bottom > maxBottom) maxBottom = nodeRects[r].bottom;
    }
    if (minTop > clientY + 2) continue;
    if (maxBottom < clientY - 48) continue;

    for (let i = 0; i < text.length; i++) {
      if (!isWordChar(text[i])) continue;

      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);

      const rects = range.getClientRects();
      for (const rect of rects) {
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          range.detach && range.detach();
          return {
            node: node,
            offset: i,
            word: getWordAtTextOffset(text, i)
          };
        }

        let dx = 0;
        if (clientX < rect.left) dx = rect.left - clientX;
        else if (clientX > rect.right) dx = clientX - rect.right;

        let dy = 0;
        if (clientY < rect.top) dy = rect.top - clientY;
        else if (clientY > rect.bottom) dy = clientY - rect.bottom;

        // Prefer the verse above the pointer: a click on the last line of a
        // quatrain sits in the extra <br> gap and would otherwise snap down.
        let score = dx * dx + dy * dy;
        if (clientY < rect.top) score += 1e6 + dy * 200;

        if (score < bestScore) {
          bestScore = score;
          best = {
            node: node,
            offset: i,
            word: getWordAtTextOffset(text, i)
          };
        }
      }

      range.detach && range.detach();
    }
  }

  return best;
}


function getTextOffset(container, node, offset) {

  let walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);

  let pos = 0;
  let current;

  while (current = walker.nextNode()) {
    if (current === node) return pos + offset;
    pos += current.textContent.length;
  }

  return pos;
}

function paragraphTextForId(container) {
  if (!container || !container.cloneNode) return (container && container.innerText) || '';
  const clone = container.cloneNode(true);
  const skip = clone.querySelectorAll(
    'sup.reference, .reference, .mw-ref, .cite-bracket, .comment, .comment-block, .text-anchor, .story-mark, .story-marks'
  );
  for (let i = 0; i < skip.length; i++) skip[i].remove();
  return clone.innerText || '';
}

function normalize(text) {

  text = text.replace(/\u00A0/g, ' ');
  text = text.replace(/^\s*\d+\s*/, '');
  text = text.replace(/\s*\([^()]*\)/g, '');
  // [1], [КП 24], [прим. 3] — сноски не входят в id
  text = text.replace(/\[[^\[\]]*\d+[^\[\]]*\]/g, '');
  text = text.replace(/\s+/g, ' ').trim();

  if (!text) return '';

  text = text.substring(0, 20);
  text = text.replace(/\s/g, '_');
  text = text.replace(/_+/g, '_');
  text = text.replace(/^_+|_+$/g, '');

  return text;
}

// =========================
// COPY: \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435 \u0442\u0430\u0431\u0443\u043B\u044F\u0446\u0438\u0439 \u0432 \u0442\u0430\u0431\u043B\u0438\u0446\u0435 \u0440\u0430\u0437\u0431\u043E\u0440\u0430 (\u0438\u0432\u0440\u0438\u0442).
// Chromium \u0441\u0435\u0440\u0438\u0430\u043B\u0438\u0437\u0443\u0435\u0442 \u0442\u0430\u0431\u043B\u0438\u0446\u0443 \u0441 rowspan/\u043F\u0443\u0441\u0442\u044B\u043C\u0438 \u044F\u0447\u0435\u0439\u043A\u0430\u043C\u0438 \u043A\u0440\u0438\u0432\u043E \u0438 \u0442\u0435\u0440\u044F\u0435\u0442
// \u0442\u0430\u0431\u044B \u043F\u0435\u0440\u0435\u0434 \u043D\u043E\u043C\u0435\u0440\u0430\u043C\u0438 \u0421\u0442\u0440\u043E\u043D\u0433\u0430. \u041F\u043E\u044D\u0442\u043E\u043C\u0443 \u0441\u043E\u0431\u0438\u0440\u0430\u0435\u043C \u0441\u0442\u0440\u043E\u043A\u0438 \u0441\u0430\u043C\u0438: \u043A\u0430\u0436\u0434\u0430\u044F \u0441\u0442\u0440\u043E\u043A\u0430 \u2014
// 4 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 \u0447\u0435\u0440\u0435\u0437 \t (\u043D\u043E\u043C\u0435\u0440 \u0441\u043B\u043E\u0432\u0430, \u2116 \u0421\u0442\u0440\u043E\u043D\u0433\u0430, \u043E\u0440\u0438\u0433\u0438\u043D\u0430\u043B, \u043F\u0435\u0440\u0435\u0432\u043E\u0434).
// \u0414\u0435\u0439\u0441\u0442\u0432\u0443\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0432\u043D\u0443\u0442\u0440\u0438 table.hb-table, \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 \u043E\u043A\u043D\u0430 \u043D\u0435 \u0437\u0430\u0442\u0440\u0430\u0433\u0438\u0432\u0430\u0435\u0442.
// =========================
document.addEventListener('copy', function (e) {

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

  const rows = document.querySelectorAll('table.hb-table tr');
  if (!rows.length) return;

  // \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u0438\u0435 \u0432\u043D\u0443\u0442\u0440\u0438 \u043E\u0434\u043D\u043E\u0439 \u044F\u0447\u0435\u0439\u043A\u0438 \u2014 \u043E\u0431\u044B\u0447\u043D\u043E\u0435 \u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435
  function tdOf(n) {
    let el = (n && n.nodeType === 3) ? n.parentNode : n;
    return (el && el.closest) ? el.closest('td') : null;
  }
  const aTd = tdOf(sel.anchorNode);
  const fTd = tdOf(sel.focusNode);
  if (aTd && aTd === fTd) return;

  const lines = [];

  rows.forEach(function (tr) {
    if (!sel.containsNode(tr, true)) return;

    const cell = function (s) {
      const c = tr.querySelector(s);
      return c ? c.textContent.replace(/\s+/g, ' ').trim() : '';
    };

    lines.push([
      cell('.hb-title'),
      cell('.hb-id'),
      cell('.hb-source'),
      cell('.hb-tr')
    ].join('\t'));
  });

  if (!lines.length) return;

  e.clipboardData.setData('text/plain', lines.join('\r\n'));
  e.preventDefault();
});

// Живая позиция прокрутки: при уходе со вкладки скрытый WebView часто
// отдаёт 0, поэтому запоминаем scrollTop, пока страница ещё видна.
(function () {
  var timer = 0;
  window.__lastScrollY = 0;
  function y() {
    var se = document.scrollingElement || document.documentElement;
    var v = se ? (se.scrollTop || 0) : 0;
    if (document.documentElement && document.documentElement.scrollTop > v)
      v = document.documentElement.scrollTop;
    if (document.body && document.body.scrollTop > v)
      v = document.body.scrollTop;
    if (window.scrollY > v) v = window.scrollY;
    return v;
  }
  function send() {
    var v = y();
    // Скрытый/без фокуса WebView часто отдаёт 0 — не затираем живую позицию.
    if (v > 1) window.__lastScrollY = v;
    if (!(window.chrome && window.chrome.webview)) return;
    window.chrome.webview.postMessage({ action: 'wpScroll', y: v > 1 ? v : window.__lastScrollY });
  }
  function delayed() {
    // На самом scroll всегда пишем, в том числе 0 (пользователь ушёл наверх).
    window.__lastScrollY = y();
    if (timer) clearTimeout(timer);
    timer = setTimeout(send, 80);
  }
  window.addEventListener('scroll', delayed, { passive: true });
  document.addEventListener('visibilitychange', send);
  window.addEventListener('pagehide', send);
})();

// =========================
// ИСТОРИЯ ИЗ ВЫДЕЛЕНИЯ: при выделении текста рядом появляется кнопка,
// создающая на графе карточку истории с выделенным текстом.
// В редакторах (contentEditable, поля ввода) кнопка не показывается.
// =========================
(function () {
  var btn = null;
  var pendingText = '';
  var pendingTitle = '';   // заголовок в начале выделения (selectionText) — название истории
  var lastSelTitle = '';
  var pendingWhere = null;

  // Место начала выделения: стих (как при нажатии на слово) и абзац (makeParagraphID)
  function selectionWhere() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return { verseID: '', paragraphID: '' };
    var r = sel.getRangeAt(0);
    var n = r.startContainer;
    var el = n && (n.nodeType === 1 ? n : n.parentElement);
    var verseID = '';
    var nt = el && el.closest ? el.closest('[data-nt-ref]') : null;
    if (nt && nt.getAttribute('data-nt-ref')) verseID = nt.getAttribute('data-nt-ref');
    else if (el && typeof findVerseIdAbove === 'function') verseID = findVerseIdAbove(el) || '';
    var paragraphID = '';
    try { paragraphID = typeof makeParagraphID === 'function' ? (makeParagraphID(n, r.startOffset) || '') : ''; } catch (e) { paragraphID = ''; }
    return { verseID: String(verseID || ''), paragraphID: String(paragraphID || '') };
  }

  function selectionText() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return '';
    var n = sel.anchorNode;
    var el = n && (n.nodeType === 1 ? n : n.parentElement);
    if (el && el.closest && el.closest('[contenteditable=""],[contenteditable="true"],input,textarea')) return '';
    // Чистый текст оригинала: пояснения к словам (скобки имён, class="nexp") в выделении пропускаются
    var t;
    try {
      var frag = sel.getRangeAt(0).cloneContents();
      var exp = frag.querySelectorAll ? frag.querySelectorAll('.nexp') : [];
      for (var i = 0; i < exp.length; i++) exp[i].parentNode.removeChild(exp[i]);
      // Ссылки на примечания: <sup>1</sup>, <sup><a href="#note-7">7</a></sup>, <a class="note-ref"><sup>1</sup></a>.
      // Надстрочные слова (детерминативы шумерских текстов: ᵈ, ŋeš, ki) остаются — убираются только числа и знаки сноски
      var refs = frag.querySelectorAll ? frag.querySelectorAll('a.note-ref, sup, a[href^="#"]') : [];
      for (var j = 0; j < refs.length; j++) {
        var r = refs[j];
        if (!frag.contains(r)) continue;   // уже убрана вместе с <sup> вокруг
        var mark = /^\s*\[?\s*([0-9]{1,3}|[*†‡]+)\s*\]?\s*$/.test(r.textContent || '');
        if (r.matches('a.note-ref') || (mark && (r.tagName === 'SUP' || r.closest('sup')))) {
          var sup = r.tagName === 'SUP' ? r : (r.closest('sup') || r);
          sup.parentNode.removeChild(sup);
        }
      }
      // Заголовок в начале выделения (h1–h6, и когда выделение начато внутри него) — отдельно: название истории,
      // в текст истории не идёт; значок якоря «⚓» в начале заголовка отбрасывается
      lastSelTitle = '';
      var first = frag.firstChild;
      while (first && first.nodeType === 3 && !/\S/.test(first.textContent)) first = first.nextSibling;
      var head = first && first.nodeType === 1 && /^H[1-6]$/.test(first.tagName) ? first : null;
      if (head) {
        lastSelTitle = String(head.textContent || '').replace(/\u00a0/g, ' ').replace(/^\s*⚓\s*/, '').replace(/\s+/g, ' ').trim();
        head.parentNode.removeChild(head);
      }
      // innerText — с переносами строк, как у выделения; блок вне экрана, только на время чтения
      var box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-100000px;top:0;white-space:pre-wrap;';
      box.appendChild(frag);
      document.body.appendChild(box);
      t = box.innerText;
      document.body.removeChild(box);
    } catch (e) {
      t = String(sel.toString() || '');
    }
    return String(t || '').replace(/\u00a0/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')                  // двойные пробелы на месте убранных скобок
      .replace(/ +([,.;:!?)\]»])/g, '$1')          // пробел перед знаком после убранной скобки
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // Подпись кнопки: контурный значок (как у кнопок панелей) и текст
  var STORY_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" ' +
    'stroke-linejoin="round" style="flex:none"><path d="M4 2.5h8v11H4z"/><path d="M6 5.5h4M6 8h4M6 10.5h2.5"/></svg>';
  // Контурные значки кнопок (как у панелей программы): currentColor, линия 1.2
  function outlineIcon(paths) {
    return '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" ' +
      'stroke-linecap="round" stroke-linejoin="round" style="flex:none">' + paths + '</svg>';
  }
  var ICONS = {
    story: STORY_ICON,
    theme: outlineIcon('<rect x="2.5" y="3.5" width="11" height="9" rx="1"/><path d="M5 6.5h3M5 9h6"/>'),
    subtheme: outlineIcon('<path d="M4 2.5h6v5H4z"/><path d="M7 7.5v3M7 10.5H4.5v3M7 10.5h4.5v3"/>'),
    analysis: outlineIcon('<circle cx="7" cy="7" r="4"/><path d="M10 10l3.5 3.5"/>'),
    rethink: outlineIcon('<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M11.8 2v2.7H9.1"/>'),
    blind: outlineIcon('<path d="M1.8 8s2.3-4 6.2-4 6.2 4 6.2 4-2.3 4-6.2 4-6.2-4-6.2-4z"/><circle cx="8" cy="8" r="1.8"/><path d="M2.5 13.5l11-11"/>'),
    estimate: outlineIcon('<path d="M8 2.5v11M4.5 13.5h7M3 4.5h10"/><path d="M3 4.5l-1.5 4h3zM13 4.5l-1.5 4h3z"/>'),
    done: outlineIcon('<path d="M3 8.5l3 3 7-7"/>')
  };
  function setBtnLabel(b, text, icon) {
    b.innerHTML = (icon && ICONS[icon] ? ICONS[icon] : '') + '<span></span>';
    b.lastChild.textContent = text;
  }

  // Кнопки выделения: «В историю» — карточка истории с выделенным текстом; «Тема» — подложка на графе с именами
  // из выделения; «Подтема» — история с текстом и имена, связанные с ней (имена, что уже есть на графе, — дублями)
  var ACTIONS = [
    { act: 'storyFromSelection', label: 'В историю', icon: 'story', title: 'Создать на графе карточку истории с выделенным текстом' },
    { act: 'themeFromSelection', label: 'Тема', icon: 'theme', title: 'Создать на графе подложку с именами из выделенного текста' },
    { act: 'subthemeFromSelection', label: 'Подтема', icon: 'subtheme', title: 'Создать на графе историю с выделенным текстом и имена из него, связанные с ней' },
    // ИИ по фрагменту — как по выделению на графе: раздел «Анализ» вкладки «ИИ» в нужном режиме
    { act: 'aiFromSelection', mode: 'analysis', label: 'Анализ', icon: 'analysis', title: 'Толкование фрагмента и его имён — вкладка «ИИ»' },
    { act: 'aiFromSelection', mode: 'rethink', label: 'Переосмысление', icon: 'rethink', title: 'Проверка сделанного разбора фрагмента — вкладка «ИИ»' },
    { act: 'aiFromSelection', mode: 'blind', label: 'Слепой тест', icon: 'blind', title: 'ИИ разгадывает фрагмент сам, без ваших толкований — вкладка «ИИ»' },
    { act: 'aiFromSelection', mode: 'estimate', label: 'Оценка', icon: 'estimate', title: 'Совпадение или подгон: вписаны ли в разгадку детали, имена и их расшифровки — вкладка «ИИ»' }
  ];
  var pendingNames = [];

  // Имена в выделенной области (span.bname и другие слова с ключом имени), по порядку текста, без повторов
  function selectionNameIds() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return [];
    var range = sel.getRangeAt(0);
    var ids = [], seen = {};
    var els = document.querySelectorAll('.bname[data-wordid]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      try { if (!range.intersectsNode(el)) continue; } catch (e) { continue; }
      // ключ имени без номера вхождения в стихе (текст иврита: «HB-430#1»)
      var id = String(el.getAttribute('data-wordid') || '').replace(/#\d+$/, '');
      if (id && !seen[id]) { seen[id] = true; ids.push(id); }
    }
    return ids;
  }

  function makeActionButton(a) {
    var b = document.createElement('button');
    b.type = 'button';
    b.dataset.act = a.act;
    setBtnLabel(b, a.label, a.icon);
    b.title = a.title;
    // Оформление — как у кнопок панелей: белая, серая рамка, контурный значок
    b.style.cssText = [
      'display:flex', 'align-items:center', 'gap:5px',
      'background:#fff', 'color:#333', 'border:1px solid #c9ced6', 'border-radius:3px',
      'padding:2px 8px', 'font:12px Segoe UI,sans-serif', 'cursor:pointer', 'user-select:none', 'white-space:nowrap'
    ].join(';');
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var text = pendingText || selectionText();
      var title = pendingText ? pendingTitle : lastSelTitle;
      if (!text && !title) { hide(); return; }
      if (window.chrome && window.chrome.webview) {
        // Стих (абзац), где начинается выделение: номер стиха панели или стих НЗ, начало абзаца
        var where = pendingWhere || selectionWhere();
        window.chrome.webview.postMessage({ action: a.act, mode: a.mode || '', text: text, title: title,
          verseID: where.verseID, paragraphID: where.paragraphID,
          names: pendingNames.length ? pendingNames : selectionNameIds() });
      }
      setBtnLabel(b, a.act === 'storyFromSelection' ? 'Карточка создана' : a.act === 'aiFromSelection' ? 'Во вкладке «ИИ»' : 'Создано', 'done');
      Array.prototype.forEach.call(btn.querySelectorAll('button'), function (x) { x.disabled = true; });
      btn.dataset.done = '1';
      setTimeout(function () {
        hide();
        var sel = window.getSelection();
        if (sel) sel.removeAllRanges();
      }, 900);
    });
    return b;
  }

  function ensureBtn() {
    if (!document.body) return null;
    if (btn) {
      // Вкладка перерисовывает текст через body.innerHTML — кнопки при этом
      // выпадают из документа, и их надо вернуть, иначе они больше не видны.
      if (!btn.isConnected) document.body.appendChild(btn);
      return btn;
    }
    btn = document.createElement('div');
    btn.style.cssText = [
      'position:fixed', 'z-index:2147483647', 'display:none', 'align-items:center', 'gap:4px',
      'filter:drop-shadow(0 1px 3px rgba(0,0,0,0.18))', 'user-select:none'
    ].join(';');
    ACTIONS.forEach(function (a) { btn.appendChild(makeActionButton(a)); });
    // Нажатие по кнопкам не должно снимать выделение и доходить до обработчика кликов по словам
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
    btn.addEventListener('mouseup', function (e) { e.stopPropagation(); });
    document.body.appendChild(btn);
    return btn;
  }

  function resetButtons() {
    if (!btn) return;
    btn.dataset.done = '';
    Array.prototype.forEach.call(btn.querySelectorAll('button'), function (b, i) {
      b.disabled = false;
      setBtnLabel(b, ACTIONS[i].label, ACTIONS[i].icon);
    });
  }

  function hide() {
    if (!btn) return;
    btn.style.display = 'none';
    resetButtons();
    pendingText = '';
    pendingTitle = '';
    pendingWhere = null;
    pendingNames = [];
  }

  // Кнопка — только когда выделено больше одного слова: хотя бы слово и пробел за ним.
  // Короткое смазанное нажатие захватывает несколько букв — на нём кнопка не нужна.
  function enoughSelected() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    return /\S[\s ]/.test(String(sel.toString() || ''));
  }

  function showForSelection() {
    var text = selectionText();
    var title = lastSelTitle;
    if ((!text && !title) || !enoughSelected()) { hide(); return; }
    var b = ensureBtn();
    if (!b) return;
    var sel = window.getSelection();
    var rects = sel.getRangeAt(0).getClientRects();
    var r = rects.length ? rects[rects.length - 1] : sel.getRangeAt(0).getBoundingClientRect();
    pendingText = text || ' ';
    pendingTitle = title;
    pendingWhere = selectionWhere();
    pendingNames = selectionNameIds();
    resetButtons();
    b.style.display = 'flex';
    var w = b.offsetWidth || 260;
    var h = b.offsetHeight || 26;
    var x = Math.min(Math.max(4, r.right - w), window.innerWidth - w - 4);
    var y = r.bottom + 6;
    if (y + h > window.innerHeight - 4) y = Math.max(4, r.top - h - 6);
    b.style.left = x + 'px';
    b.style.top = y + 'px';
  }

  // Щелчок приходится на значок или подпись внутри кнопки — это тоже кнопка
  function onBtn(e) { return !!(btn && e.target && btn.contains(e.target)); }

  document.addEventListener('mouseup', function (e) {
    if (onBtn(e)) return;
    setTimeout(showForSelection, 0);
  });

  document.addEventListener('keyup', function (e) {
    if (e.shiftKey || e.key === 'Shift') setTimeout(showForSelection, 0);
  });

  document.addEventListener('mousedown', function (e) {
    if (btn && !onBtn(e)) hide();
  }, true);

  document.addEventListener('selectionchange', function () {
    if (btn && btn.style.display !== 'none' && !btn.dataset.done && !selectionText()) hide();
  });

  window.addEventListener('scroll', function () { if (btn && !btn.dataset.done) hide(); }, true);
})();
