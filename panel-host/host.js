// Хозяин panel.js (страница панелей программы) на сайте: вместо программы (WebView2) сообщениями обменивается страница
// сайта (src/lib/hbPanel.ts) — тот же набор, что у программы (WPWebUi.vb): страница -> {__ui: …}, программа -> {t: …}.
// Скрипт во фрейме текста (ExecuteScriptAsync программы) — через window.__wpExec страницы.
(function () {
  var listeners = []
  window.chrome = window.chrome || {}
  window.chrome.webview = {
    postMessage: function (m) { parent.postMessage({ type: 'gt-panel', m: m }, '*') },
    addEventListener: function (type, fn) { if (type === 'message') listeners.push(fn) },
    removeEventListener: function (type, fn) { listeners = listeners.filter(function (f) { return f !== fn }) },
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) return
    var d = e.data || {}
    if (d.type === 'gt-panel-host') {
      listeners.forEach(function (fn) { fn({ data: d.m }) })
    } else if (d.type === 'gt-panel-exec' && window.__wpExec) {
      var v = null
      try { v = window.__wpExec(d.js) } catch (x) { }
      parent.postMessage({ type: 'gt-panel-exec-result', id: d.id, v: v === undefined ? null : v }, '*')
    }
  })
})()
