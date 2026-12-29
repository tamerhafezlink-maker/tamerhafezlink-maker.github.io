const CACHE_NAME = 'sb-tech-v7';
self.addEventListener('install', (e) => {
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (e) => {
    // CRITICAL FIX: Do not intercept POST requests (like EmailJS API)
    if (e.request.method !== 'GET') {
        return; 
    }

    // لا نخزّن استجابات الخادم أو أي نطاق خارجي
    if (new URL(e.request.url).origin !== self.location.origin) {
        return;
    }
    
    e.respondWith(
        fetch(e.request).then(response => {
            return caches.open(CACHE_NAME).then(cache => {
                cache.put(e.request, response.clone());
                return response;
            });
        }).catch(() => caches.match(e.request))
    );
});
