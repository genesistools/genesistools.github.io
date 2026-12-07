// Скопировано из GenesisTools/tabbar.js при сборке сайта; не править здесь.
// Веб-ряд вкладок программы (вместо заголовка TabControl). Программа (WebTabBar.vb) присылает
// tbSet({tabs: [{id, text, tip, sel, home, pinned, temp, canPin}]}); полоса отвечает сообщениями
// ready {want, inner} и size {want, inner} — нужная высота полосы и текущая (CSS-пиксели), select {id}, close {id}, pin {id}, menu {id} (меню правой кнопки показывает программа — полоса низкая),
// more {ids} — кнопка «»»: список не поместившихся вкладок (его тоже показывает программа).
// Ряд — одна строка, шрифт постоянный (не зависит от размера окна); не поместившиеся вкладки — прокруткой и кнопкой «»» справа.
(function () {
  const post = (m) => window.chrome && window.chrome.webview && window.chrome.webview.postMessage(JSON.stringify(m))

  const css = document.createElement('style')
  css.textContent = `
html,body{margin:0;height:100%;overflow:hidden;background:#252526;font:15px/1 'Segoe UI',sans-serif;user-select:none;}
body{display:flex;}
#bar{flex:1 1 auto;min-width:0;display:flex;flex-wrap:nowrap;height:100%;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;}
#more{flex:none;display:none;align-items:center;justify-content:center;width:34px;height:100%;color:#b9b9bd;font-size:17px;cursor:pointer;
  border-left:1px solid #1b1b1c;box-shadow:-8px 0 8px -6px rgba(0,0,0,0.6);}
#more.on{display:flex;}
#more:hover{background:#2f2f31;color:#fff;}
#bar::-webkit-scrollbar{display:none;}
.tab{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;min-width:max-content;box-sizing:border-box;
  height:100%;padding:0 0.45em;color:#b9b9bd;border-right:1px solid #1b1b1c;cursor:pointer;white-space:nowrap;}
.tab:hover{background:#2f2f31;color:#e6e6e6;}
.tab.sel{background:#1e1e1e;color:#fff;}
.tab.sel::before{content:'';position:absolute;left:0;right:0;top:0;height:3px;background:#c9a46a;}
.tab .t{white-space:nowrap;}
.tab.home .t{font-weight:600;letter-spacing:.04em;}
.tab.temp .t{font-style:italic;}
.tab .b{display:none;align-items:center;justify-content:center;width:22px;height:22px;border-radius:3px;color:#9a9a9f;font-size:15px;line-height:1;}
.tab.temp .b{display:flex;}
.tab .b:hover{background:#45454a;color:#fff;}
`
  document.head.appendChild(css)
  const bar = document.createElement('div')
  bar.id = 'bar'
  document.body.appendChild(bar)
  // «»» — когда вкладки не помещаются: список скрытых (целиком или частично) вкладок
  const more = document.createElement('div')
  more.id = 'more'
  more.textContent = '»'
  more.title = 'Вкладки, которые не поместились в ряд'
  document.body.appendChild(more)
  function hiddenIds() {
    const l = bar.scrollLeft, r = l + bar.clientWidth
    return [...bar.querySelectorAll('.tab')].filter((e) => e.offsetLeft < l - 1 || e.offsetLeft + e.offsetWidth > r + 1).map((e) => e.dataset.id)
  }
  function updateMore() {
    more.classList.toggle('on', bar.scrollWidth > bar.clientWidth + 1)
  }
  more.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    post({ type: 'more', ids: hiddenIds() })
  })

  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  let tabs = []

  window.tbSet = function (state) {
    tabs = (state && state.tabs) || []
    bar.innerHTML = tabs.map((t) => `<div class="tab${t.sel ? ' sel' : ''}${t.home ? ' home' : ''}${t.temp ? ' temp' : ''}" data-id="${esc(t.id)}" title="${esc(t.tip || '')}">
${t.home ? '<span>⌂</span>' : ''}<span class="t">${esc(t.text)}</span>
${t.canPin ? '<span class="b" data-act="pin" title="Закрепить вкладку в ряду">📌</span>' : ''}<span class="b" data-act="close" title="Закрыть временную вкладку">×</span></div>`).join('')
    layout()
  }

  // Одна строка, шрифт постоянный: свободное место делится пропорционально длине подписей —
  // ширина вкладки тем больше, чем длиннее её текст; если места не хватает, строка прокручивается
  let layoutWidth = 0
  function layout() {
    const els = [...bar.querySelectorAll('.tab')]
    const W = bar.clientWidth
    layoutWidth = W
    if (!W || !els.length) return
    els.forEach((e) => {
      const w = Math.max(1, e.querySelector('.t').getBoundingClientRect().width)
      e.style.flex = w + ' 1 auto'
    })
    // окно совсем узкое и не влезло даже мелким шрифтом — строка прокручивается, выбранная вкладка видна
    const sel = bar.querySelector('.tab.sel')
    if (sel) {
      const l = sel.offsetLeft, r = l + sel.offsetWidth
      if (l < bar.scrollLeft) bar.scrollLeft = l - 20
      else if (r > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = r - bar.clientWidth + 20
    }
    updateMore()
  }
  // меняется только ширина окна — новая раскладка (высота полосы постоянная)
  new ResizeObserver(() => { if (bar.clientWidth !== layoutWidth) layout(); else updateMore() }).observe(bar)

  const tabOf = (el) => { const d = el && el.closest('.tab'); return d ? tabs.find((t) => t.id === d.dataset.id) : null }

  bar.addEventListener('mousedown', (e) => {
    const t = tabOf(e.target)
    if (!t) return
    if (e.button === 1) { e.preventDefault(); if (t.temp) post({ type: 'close', id: t.id }); return }   // колесом — закрыть временную
    if (e.button !== 0) return
    const act = e.target.closest('[data-act]')
    if (act) { post({ type: act.dataset.act, id: t.id }); return }
    if (t.sel) return
    // выделение — сразу, пока программа готовит вкладку (её подтверждение придёт через tbSet)
    tabs.forEach((x) => { x.sel = x === t })
    bar.querySelectorAll('.tab').forEach((el) => el.classList.toggle('sel', el.dataset.id === t.id))
    post({ type: 'select', id: t.id })
  })
  bar.addEventListener('auxclick', (e) => e.preventDefault())
  bar.addEventListener('wheel', (e) => { bar.scrollLeft += e.deltaY || e.deltaX; e.preventDefault() }, { passive: false })

  // меню правой кнопки (закрепить / открепить / закрыть) — меню Windows от программы
  bar.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    const t = tabOf(e.target)
    if (t && !t.home) post({ type: 'menu', id: t.id })
  })

  // высота полосы — постоянная, в CSS-пикселях; программа переводит её в пиксели окна при загрузке
  // и по запросу после смены масштаба монитора (tbMeasure) — сама полоса высоту не меняет
  const BAR_CSS = 32
  window.tbMeasure = () => post({ type: 'size', want: BAR_CSS, inner: innerHeight })
  post({ type: 'ready', want: BAR_CSS, inner: innerHeight })
})()
