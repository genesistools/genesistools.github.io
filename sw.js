/* Service worker GenesisTools: офлайн-оболочка приложения и выдача пакетов данных из кеша.
 *
 * Оболочка (HTML, JS, CSS, иконки) — кеш gt-app-<версия сборки>, список файлов — precache.json.
 * Новая сборка = новый sw.js (версия вшита при сборке): браузер ставит его рядом со старым,
 * приложение предлагает «обновить», и после перезагрузки работает новая версия.
 *
 * Пакеты данных кладёт и удаляет само приложение (src/data/packs.ts) в кеш gt-data.
 * Их имена содержат хеш — они неизменяемы, поэтому здесь: сначала кеш, потом сеть.
 * manifest.json — наоборот: сначала сеть (узнать о новой версии данных), без сети — кеш.
 */
const VERSION = 'c745bc903877'
const APP_CACHE = 'gt-app-' + VERSION
const DATA_CACHE = 'gt-data'

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const res = await fetch('precache.json', { cache: 'no-store' })
    const { files } = await res.json()
    const cache = await caches.open(APP_CACHE)
    await cache.addAll(files)
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('gt-app-') && key !== APP_CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

// Приложение просит включить новую версию, когда пользователь согласился
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  const scope = new URL(self.registration.scope)
  const path = url.pathname.slice(scope.pathname.length)

  if (path === 'data/manifest.json') {
    event.respondWith(networkFirst(req, DATA_CACHE))
    return
  }
  if (path.startsWith('data/files/thumbs.')) {
    // уменьшенные копии картинок (граф, главная): взятая из сети сразу ложится в кеш — фоновая загрузка пакета её не
    // повторит; новая версия файла с тем же путём убирается из кеша при обновлении данных (packs.ts, changedFiles)
    event.respondWith(cacheFirst(req, DATA_CACHE, true))
    return
  }
  if (path.startsWith('data/')) {
    event.respondWith(cacheFirst(req, DATA_CACHE))
    return
  }
  // Отдельные страницы оболочки (граф во фрейме: graph-host/index.html) — своим файлом
  if (req.mode === 'navigate' && path.endsWith('.html') && path !== 'index.html') {
    event.respondWith(cacheFirst(req, APP_CACHE))
    return
  }
  if (req.mode === 'navigate') {
    // Любая страница приложения — одна оболочка index.html
    event.respondWith((async () => {
      const cache = await caches.open(APP_CACHE)
      return (await cache.match('./')) || (await cache.match('index.html')) || fetch(req)
    })())
    return
  }
  event.respondWith(cacheFirst(req, APP_CACHE))
})

async function cacheFirst(req, name, keep = false) {
  const cache = await caches.open(name)
  const hit = await cache.match(req, { ignoreSearch: true })
  if (hit) return hit
  const res = await fetch(req)
  if (keep && res.ok && res.type === 'basic') {
    // без адреса с параметрами: приложение ищет файл в кеше по чистому адресу
    const u = new URL(req.url)
    u.search = ''
    cache.put(u.toString(), res.clone()).catch(() => {})
  }
  return res
}

async function networkFirst(req, name) {
  const cache = await caches.open(name)
  try {
    const res = await fetch(req, { cache: 'no-store' })
    if (res.ok) await cache.put(req, res.clone())
    return res
  } catch (e) {
    const hit = await cache.match(req)
    if (hit) return hit
    throw e
  }
}
