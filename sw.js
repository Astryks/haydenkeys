// Minimal app-shell service worker — not a full offline-first
// architecture, but real enough that "Add to Home Screen" gives a
// genuine standalone launch and a second visit (even offline) can
// serve the shell from cache. Network-first for the app's own static
// files, with the cache as the offline fallback (song/lesson data is
// bundled in these same JS files, so no separate data-fetching to
// worry about). Bump CACHE_NAME on every
// deploy that changes shell files so old caches are dropped on activate.
const CACHE_NAME = "hayden-keys-v48";
const APP_SHELL = [
  "./",
  "./index.html",
  "./js/boot.js",
  "./js/reference.js",
  "./privacy.html",
  "./reference.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./css/cats.css",
  "./css/fun-fx.css",
  "./js/cats.js",
  "./js/teach-videos.js",
  "./js/inspire.js",
  "./js/inspire-data.js",
  "./js/tipjar.js",
  "./js/native-plugin.js",
  "./js/thanks.js",
  "./js/about.js",
  "./js/app.js",
  "./js/fun-fx.js",
  "./js/badges.js",
  "./js/calibration.js",
  "./js/camera-overlay.js",
  "./js/chord-utils.js",
  "./js/song-map.js",
  "./js/song-detail.js",
  "./js/song-detail-data.js",
  "./js/song-verified.js",
  "./js/icons.js",
  "./js/my-songs.js",
  "./js/my-uploads.js",
  "./js/practice-home.js",
  "./js/rewards.js",
  "./js/share.js",
  "./js/song-art-data.js",
  "./js/computer-keys.js",
  "./js/daily-review.js",
  "./js/discover.js",
  "./js/drums.js",
  "./js/fun-facts.js",
  "./js/popups.js",
  "./js/panda.js",
  "./js/intro.js",
  "./js/chat.js",
  "./js/media.js",
  "./js/media-data.js",
  "./js/how-it-works.js",
  "./js/input-hub.js",
  "./js/keyboard.js",
  "./js/lessons-data-advanced.js",
  "./js/lessons-data.js",
  "./js/lessons-ui.js",
  "./js/midi.js",
  "./js/note-highway.js",
  "./js/piano-sample.js",
  "./js/pitch.js",
  "./js/play-engine.js",
  "./js/practice.js",
  "./js/saved.js",
  "./js/sheet-data.js",
  "./js/songs-data.js",
  "./js/staff.js",
  "./js/storage.js",
  "./js/chord-finder.js",
  "./js/transcribe.js",
  "./js/transcribe-detail.js",
  "./js/world-songs.js",
  "./assets/icons/icon-16.png",
  "./assets/icons/icon-32.png",
  "./assets/icons/icon-180.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Never intercept cross-origin requests — those always go to the network.
  if (url.origin !== self.location.origin) return;
  if (event.request.method !== "GET") return;

  // Network-first (falling back to cache when offline). This used to be
  // cache-first, which meant every deploy showed returning visitors the
  // previous version until a second reload.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
