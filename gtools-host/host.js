// Хозяин gtools.js (главная страница программы — граф тем) на сайте: вместо программы (WebView2) данные даёт страница
// сайта. gtools.js сообщает «ready» — хозяин вызывает gtInit теми же данными, что передаёт программа (их готовит общая
// библиотека, CoreApi.HomeInit). Открытие темы уходит странице сайта (переход на вкладку); правок здесь нет — просмотр.
(function () {
  var init = null
  var ready = false
  var iconBase = ''
  var assetBase = ''
  var thumbBase = '' // уменьшенные копии для холста: <имя>.webp, SVG — как есть (сборщик: thumb_pack)
  window.GT_WEB_HOST = true // gtools.js на сайте: без правки тем, подложек, подписей и историй
  window.GT_ICON_URL = function (name, rev) { return iconBase + encodeURIComponent(name) + '?v=' + rev }
  window.GT_ASSET_URL = function (name) {
    if (thumbBase && name) return thumbBase + encodeURIComponent(name) + (/\.svg$/i.test(name) ? '' : '.webp')
    return assetBase + encodeURIComponent(name)
  }
  function start() {
    if (!init || !ready) return
    window.gtInit(init)
    parent.postMessage({ type: 'gt-home-shown' }, '*')
  }
  window.chrome = window.chrome || {}
  window.chrome.webview = {
    postMessage: function (s) {
      var m
      try { m = JSON.parse(s) } catch (e) { return }
      if (!m) return
      if (m.type === 'ready') { ready = true; start(); return }
      if (m.type === 'open') parent.postMessage({ type: 'gt-home-open', id: m.id || '' }, '*')
      // переключатель RU | EN страницы — язык сайта
      if (m.type === 'lang') parent.postMessage({ type: 'gt-home-lang', v: m.v || '' }, '*')
    },
    addEventListener: function () {},
    removeEventListener: function () {},
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) return
    var d = e.data || {}
    if (d.type === 'gt-home-init') {
      init = d.payload
      iconBase = d.iconBase || ''
      assetBase = d.assetBase || ''
      thumbBase = d.thumbBase || ''
      start()
    } else if (d.type === 'gt-home-status' && window.gtStatus) window.gtStatus({ text: d.text, error: !!d.error })
  })
  parent.postMessage({ type: 'gt-home-host' }, '*')
})()
