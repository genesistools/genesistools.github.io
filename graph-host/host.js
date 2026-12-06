// Хозяин graph.js на сайте: вместо программы (WebView2) данные графа даёт страница сайта.
// graph.js сообщает «ready» — хозяин вызывает initGraph и setRelationTypes теми же данными, что
// передаёт программа (их готовит ядро сайта, src/core/graph.ts). Сообщения о правках (перенос
// карточек, связи, сохранение) пока никуда не записываются: это просмотр; правка — ветка
// пользователя (этап Э2). Страница сайта получает их как события, чтобы показать пометку.
(function () {
  var init = null
  var ready = false
  var assetBase = ''
  var thumbBase = '' // уменьшенные копии для холста: <имя>.webp, SVG — как есть (сборщик: thumb_pack)
  var shown = false
  var space = null // пространство графа, которое показать после initGraph (тема-пространство с главной страницы)
  window.GT_WEB_HOST = true // graph.js на сайте: без кнопки запуска веб-версии
  window.GT_MOTION_DPR = 1 // на время прокрутки и колеса холст — в плотности 1 (экраны с dpr 2 в браузере не успевают)
  window.GT_ASSET_URL = function (name) {
    if (thumbBase && name) return thumbBase + encodeURIComponent(name) + (/\.svg$/i.test(name) ? '' : '.webp')
    return assetBase ? assetBase + encodeURIComponent(name) : name
  }
  function start() {
    if (!init || !ready) return
    window.initGraph(init.anchors, init.relations, init.view, init.spaces, init.labels)
    if (window.setRelationTypes) window.setRelationTypes(init.relationTypes)
    shown = true
    if (space && window.showSpace) window.showSpace(space)
    space = null
    parent.postMessage({ type: 'gt-graph-shown', cards: init.anchors.length }, '*')
  }
  window.chrome = window.chrome || {}
  window.chrome.webview = {
    postMessage: function (s) {
      var m
      try { m = JSON.parse(s) } catch (e) { return }
      if (m && m.type === 'ready') { ready = true; start(); return }
      // «?» в окне сведений имени: текст запроса даёт страница сайта (общая библиотека), в буфер кладёт граф
      if (m && m.type === 'nameAsk') { parent.postMessage({ type: 'gt-name-ask', name: m.name || '', orig: m.orig || '' }, '*'); return }
      if (m && m.type) parent.postMessage({ type: 'gt-graph-event', event: m.type }, '*')
    },
    addEventListener: function () {},
    removeEventListener: function () {},
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) return
    var d = e.data || {}
    if (d.type === 'gt-clipboard' && d.text) {
      if (navigator.clipboard) navigator.clipboard.writeText(d.text).catch(function () {})
      return
    }
    if (d.type === 'gt-show-space') {
      if (shown && window.showSpace) window.showSpace(d.topic)
      else space = d.topic
      return
    }
    if (d.type === 'gt-graph-init') {
      init = d.payload
      assetBase = d.assetBase || ''
      thumbBase = d.thumbBase || ''
      start()
    }
  })
  parent.postMessage({ type: 'gt-graph-host' }, '*')
})()
