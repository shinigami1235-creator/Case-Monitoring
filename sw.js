// Offline cache for the app files. Change VERSION whenever any file changes.
const VERSION = 'case-monitor-v3';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'app.bundle.js',
  'vendor/exceljs.min.js', 'vendor/jspdf.umd.min.js', 'vendor/jszip.min.js',
  'fonts/ibm-plex-sans-latin-400-normal.woff2', 'fonts/ibm-plex-sans-latin-500-normal.woff2', 'fonts/ibm-plex-sans-latin-600-normal.woff2',
  'assets/cygnus-logo.png', 'assets/cygnus-swan.png', 'assets/mshtfi-seal.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('case-monitor-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request))
  );
});
