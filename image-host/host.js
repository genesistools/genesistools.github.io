// Хозяин image.js на сайте: вместо программы (ImagePanel.vb) картинки корпуса и метки на них даёт
// страница сайта (пакеты gallery.<тема> и images.<тема>). Ответы — те же, что у программы:
// ready -> setImages и картинка; selectImage -> картинка; click -> объект под точкой (самый маленький
// прямоугольник метки темы картинки); inverse -> цвет пера. Сохранение, удаление, якоря и подтемы —
// правка, на сайте их нет (кнопки скрыты), выделение правой кнопкой сразу снимается.
(function () {
  var data = null     // { images: [{file, topic, name}], markers: {id: {rect, name, nameMeaning, description, variants}} }
  var base = ''       // адрес папки файлов картинок
  var lang = 1        // индекс языка в полях имён: 0 — английский, 1 — русский (как usingLang программы)
  var cur = 0
  var inverse = false
  var ready = false
  var light = {}      // файл -> «светлое перо» без инверсии

  function cmd(c) { window.handleCommand(c) }
  function txt(a) {
    if (!a) return ''
    return (a[lang] || a[1] || '') + ''   // английского нет — русский
  }
  function image() { return data.images[cur] }
  function topicMarkers() {
    var t = image().topic, out = []
    for (var id in data.markers) {
      if (id.indexOf(t) !== 0) continue
      var m = data.markers[id]
      out.push({ id: id, x: m.rect[0], y: m.rect[1], w: m.rect[2], h: m.rect[3],
        name: txt(m.name), nameMeaning: txt(m.nameMeaning), desc: txt(m.description) })
    }
    return out
  }

  // Цвет пера — как PenLightFor программы: яркость среднего цвета картинки > 150 (здесь среднее —
  // по уменьшенной картинке)
  function sendPen() {
    var f = image().file
    if (light[f] === undefined) return
    cmd({ type: 'setPenLight', value: inverse ? !light[f] : light[f] })
  }
  function measure(file, url) {
    if (light[file] !== undefined) return sendPen()
    var i = new Image()
    i.onload = function () {
      var c = document.createElement('canvas')
      c.width = 64; c.height = 64
      var g = c.getContext('2d')
      g.drawImage(i, 0, 0, 64, 64)
      var px = g.getImageData(0, 0, 64, 64).data, r = 0, gr = 0, b = 0, n = 64 * 64
      for (var k = 0; k < px.length; k += 4) { r += px[k]; gr += px[k + 1]; b += px[k + 2] }
      var lum = (0.299 * r + 0.587 * gr + 0.114 * b) / n
      light[file] = lum > 150
      if (image().file === file) sendPen()
    }
    i.src = url
  }

  function load() {
    var im = image()
    var url = base + encodeURIComponent(im.file)
    cmd({ type: 'loadImage', url: url, imageKey: im.file })
    cmd({ type: 'setMarkers', markers: topicMarkers() })
    cmd({ type: 'clearObject' })
    measure(im.file, url)
    parent.postMessage({ type: 'gt-image-shown', file: im.file, markers: topicMarkers().length }, '*')
  }
  function sendList() {
    cmd({ type: 'setImages', items: data.images.map(function (x) { return x.name }), current: cur })
  }
  function start() {
    if (!data || !ready) return
    sendList()
    load()
  }

  function clickAt(x, y) {
    var t = image().topic, best = null, smin = Infinity
    for (var id in data.markers) {
      if (id.indexOf(t) !== 0) continue
      var r = data.markers[id].rect
      // Rectangle.Contains: левый и верхний край входят, правый и нижний — нет
      if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3] && r[2] * r[3] < smin) {
        smin = r[2] * r[3]
        best = id
      }
    }
    if (!best) return cmd({ type: 'clearObject' })
    var m = data.markers[best]
    cmd({ type: 'showObject', id: best, name: txt(m.name), meaning: txt(m.nameMeaning),
      description: txt(m.description), variants: txt(m.variants),
      x: m.rect[0], y: m.rect[1], w: m.rect[2], h: m.rect[3], hasAnchor: false, anchorImage: null })
    // Просмотр: пустые поля карточки не показываются
    document.querySelectorAll('#ip-card .ip-field').forEach(function (f) {
      var inp = f.querySelector('input, textarea')
      inp.readOnly = true
      f.classList.toggle('empty', !inp.value.trim())
      if (inp.tagName === 'TEXTAREA') { inp.style.height = 'auto'; inp.style.height = inp.scrollHeight + 2 + 'px' }
    })
  }

  window.chrome = window.chrome || {}
  window.chrome.webview = {
    postMessage: function (s) {
      var m
      try { m = JSON.parse(s) } catch (e) { return }
      if (!m) return
      switch (m.type) {
        case 'ready': ready = true; start(); break
        case 'selectImage':
          if (data && m.index >= 0 && m.index < data.images.length) { cur = m.index; sendList(); load() }
          break
        case 'click': if (data) clickAt(m.x, m.y); break
        case 'selection': cmd({ type: 'clearSelection' }); cmd({ type: 'clearObject' }); break
        case 'inverse': inverse = !!m.value; if (data) sendPen(); break
      }
    },
    addEventListener: function () {},
    removeEventListener: function () {},
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) return
    var d = e.data || {}
    if (d.type === 'gt-image-init') {
      data = d.payload
      base = d.base || ''
      lang = d.lang === 'en' ? 0 : 1
      var i = data.images.findIndex(function (x) { return x.file === d.file })
      cur = i >= 0 ? i : 0
      start()
    }
  })
  parent.postMessage({ type: 'gt-image-host' }, '*')
})()
