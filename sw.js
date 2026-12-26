/* فلوسي — عامل خدمة صغير، غرضه إن التطبيق يتثبت على الشاشة ويفتح بسرعة.
   الصفحة نفسها و version.json دايماً من الشبكة الأول، عشان أي نسخة جديدة توصل على طول؛
   الكاش بيتستخدم بس لو النت قطع. الأصول (css/js/أيقونات) بتتخزن لأن كل بناء بيغيّر ?v=،
   فمستحيل تخدم نسخة قديمة من الكود. أي طلب مش من نفس الموقع (Apps Script) مش بنلمسه. */
const CACHE = 'flousy-shell-v1';
const MAX_ENTRIES = 60;

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

const cacheable = url => url.searchParams.has('v') || url.pathname.includes('/icons/') || url.pathname.endsWith('manifest.json');

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' || url.pathname.endsWith('version.json')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && request.mode === 'navigate') {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match(request);
        if (cached) return cached;
        throw new Error('offline');
      }
    })());
    return;
  }
  if (!cacheable(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      if (keys.length > MAX_ENTRIES) await Promise.all(keys.slice(0, keys.length - MAX_ENTRIES).map(key => cache.delete(key)));
    }
    return response;
  })());
});
/* لما يدوس على إشعار المصروف المتكرر، التطبيق بيفتح على صفحة المتكرر.
   مفيش دفع ولا كتابة من هنا: الإشعار بيقول له يفتح بس. */
self.addEventListener('notificationclick', event => {
  const url = event.notification?.data?.url || './?page=recurring';
  event.notification?.close?.();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if (client.url.includes('/flossi/') || client.url.startsWith(self.registration.scope)) {
        await client.focus();
        if (client.navigate) await client.navigate(url);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
