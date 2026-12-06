// Хозяин tabbar.js (верхний ряд вкладок программы) на сайте: вместо программы (WebTabBar.vb) отвечает страница сайта
// (src/lib/tabBar.ts) тем же набором: полоса -> ready, size, select, close, pin, menu, more; сайт -> tbSet({tabs}).
// Меню правой кнопки и список «»» программа показывает у мыши и под правым краем полосы — сайту к сообщению
// добавляется место нажатия (в координатах полосы).
(function () {
  var at = { x: 0, y: 0 }
  addEventListener('mousedown', function (e) { at = { x: e.clientX, y: e.clientY } }, true)
  addEventListener('contextmenu', function (e) { at = { x: e.clientX, y: e.clientY } }, true)
  window.chrome = window.chrome || {}
  window.chrome.webview = {
    postMessage: function (s) {
      var m
      try { m = JSON.parse(s) } catch (e) { return }
      if (m) parent.postMessage({ type: 'gt-tabbar', m: m, x: at.x, y: at.y, w: innerWidth, h: innerHeight }, '*')
    },
    addEventListener: function () {},
    removeEventListener: function () {},
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) return
    var d = e.data || {}
    if (d.type === 'gt-tabbar-set' && window.tbSet) window.tbSet(d.state)
  })
})()
