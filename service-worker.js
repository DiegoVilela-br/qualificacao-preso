const CACHE_NAME = 'qualificacao-preso-v31';

const FILES_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './script.js',
    './manifest.json',
    './icons/icon-192.png',
    './icons/icon-512.png'
];

// InstalaÃ§Ã£o e armazenamento dos arquivos
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(FILES_TO_CACHE);
        })
    );

    self.skipWaiting();
});

// AtivaÃ§Ã£o e limpeza de versÃµes antigas
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            );
        })
    );

    self.clients.claim();
});

// Busca primeiro na rede (versão nova) e usa o cache só offline
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;

    event.respondWith(
        fetch(event.request)
            .then(response => {
                if (response.ok && new URL(event.request.url).origin === self.location.origin) {
                    const copia = response.clone();
                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, copia).catch(() => {});
                    });
                }
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
