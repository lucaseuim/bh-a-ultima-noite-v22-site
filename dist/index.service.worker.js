// This service worker is required to expose an exported Godot project as a
// Progressive Web App. It provides an offline fallback page telling the user
// that they need an Internet connection to run the project if desired.
// Incrementing CACHE_VERSION will kick off the install event and force
// previously cached resources to be updated from the network.
/** @type {string} */
const CACHE_VERSION = 'bh-b4e4e759e0cd2f34-shellb4e4e759e0cd2f34-king-enroll-e75ec788f70b1b39';
/** @type {string} */
const CACHE_PREFIX = 'BH — A Última No-sw-cache-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
/** @type {string} */
const OFFLINE_URL = 'index.offline.html';
/** @type {boolean} */
const ENSURE_CROSSORIGIN_ISOLATION_HEADERS = true;
// Files that will be cached on load.
/** @type {string[]} */
const CACHED_FILES = ["index.manifest.json","index.png","index.144x144.png","index.180x180.png","index.512x512.png","index.apple-touch-icon.png","radio.js","radio-jatinho.js?v=a615a36d4411a06a","identidade-aba.js?v=05a24b671073930f","perfil.js?v=login11&bh-profile=e75ec788f70b1b39","rua.png","menu-praca-sete.png","index.html","index.js?bh-runtime=51f09f2e3ceec575&bh-build=b4e4e759e0cd2f34","index.offline.html","index.icon.png","apple-touch-icon.png","index.audio.worklet.js?bh-runtime=51f09f2e3ceec575","index.audio.position.worklet.js?bh-runtime=51f09f2e3ceec575"];
// Files that we might not want the user to preload, and will only be cached on first load.
/** @type {string[]} */
const CACHEABLE_FILES = ["motor.bin?bh-runtime=51f09f2e3ceec575","bh-b4e4e759e0cd2f34.pck","bh-b4e4e759e0cd2f34.pck.part1"];
const FULL_CACHE = CACHED_FILES.concat(CACHEABLE_FILES);

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(
		CACHED_FILES.map(name => new Request(new URL(name, self.registration.scope), {cache:'reload'}))
	)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(caches.keys().then(
		async function (keys) {
            // Atualizações da interface podem manter o mesmo pacote 3D.
            const pack = CACHEABLE_FILES.find(name => /^bh-[0-9a-f]+[.]pck$/.test(name));
            const old = pack && keys.find(k => k !== CACHE_NAME && k.startsWith(CACHE_PREFIX + pack.slice(0,-4)));
            if (old) {
                const source = await caches.open(old);
                const target = await caches.open(CACHE_NAME);
                for (const name of CACHEABLE_FILES) {
                    try {
                        const resource = new URL(name,self.registration.scope).href;
                        const cached = await source.match(resource);
                        if (cached && cached.ok) await target.put(resource,cached);
                    } catch (_) {} // Sem espaço, baixar sob demanda.
                }
            }
			// Remove old caches.
			return Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
		}
	).then(function () {
		// A navegação abaixo já consulta a rede. Evitar uma segunda transferência.
		return Promise.all([
			self.clients.claim(),
			self.registration.navigationPreload?.disable()
		]);
	}));
});

/**
 * Ensures that the response has the correct COEP/COOP headers
 * @param {Response} response
 * @returns {Response}
 */
function ensureCrossOriginIsolationHeaders(response) {
	if (response.headers.get('Cross-Origin-Embedder-Policy') === 'require-corp'
		&& response.headers.get('Cross-Origin-Opener-Policy') === 'same-origin') {
		return response;
	}

	const crossOriginIsolatedHeaders = new Headers(response.headers);
	crossOriginIsolatedHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
	crossOriginIsolatedHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
	const newResponse = new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: crossOriginIsolatedHeaders,
	});

	return newResponse;
}

/**
 * Calls fetch and cache the result if it is cacheable
 * @param {FetchEvent} event
 * @param {Cache} cache
 * @param {boolean} isCacheable
 * @returns {Response}
 */
async function fetchAndCache(event, cache, isCacheable) {
	// Use the preloaded response, if it's there
	/** @type { Response } */
	let response = await event.preloadResponse;
	if (response == null) {
		// Or, go over network.
		response = await self.fetch(event.request);
	}

	if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
		response = ensureCrossOriginIsolationHeaders(response);
	}

	// Safari's network/CacheStorage tee can buffer large PCK parts in parallel
    // with the game's owned buffer. Reuse existing entries but do not clone
    // large cold downloads on mobile. Standard HTTP cache still applies.
    const mobile = /iPhone|iPad|iPod|Android/i.test(self.navigator?.userAgent || '') ||
        (/Macintosh/i.test(self.navigator?.userAgent || '') && /Mobile/i.test(self.navigator?.userAgent || ''));
    const large = /\/bh-[0-9a-f]+\.pck(?:\.part\d+)?(?:\?|$)/i.test(event.request.url) ||
        /\/motor\.bin(?:\?|$)/i.test(event.request.url);
    if (isCacheable && response.ok && response.status !== 206 && !(mobile && large)) {
		// And update the cache
		cache.put(event.request, response.clone()).catch(() => {});
	}

	return response;
}

self.addEventListener(
	'fetch',
	/**
	 * Triggered on fetch
	 * @param {FetchEvent} event
	 */
	(event) => {
		if (event.request.method !== 'GET') return;
		const isNavigate = event.request.mode === 'navigate';
		const url = event.request.url || '';
		const base = self.registration.scope;
		const local = url.startsWith(base) ? url.slice(base.length) : '';
		const isCacheable = FULL_CACHE.includes(local);
		if (isNavigate || isCacheable) {
			event.respondWith((async () => {
				// Try to use cache first
				const cache = await caches.open(CACHE_NAME);
				if (isNavigate || (local === "index.html" && event.request.cache === "no-store")) {
					try {
						const fresh = await fetch(event.request, {cache:'no-store'});
						if (fresh.ok || fresh.status < 500) return fresh;
					} catch (_) {}
					const path = local.split('?')[0];
					if (path === '' || path === 'index.html') {
						const files = await Promise.all(FULL_CACHE.map(name => cache.match(name)));
						if (files.every(Boolean)) return cache.match('index.html');
					}
					return (await cache.match(OFFLINE_URL)) || Response.error();
				}
				let cached = await cache.match(event.request);
				if (cached != null) {
					if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
						cached = ensureCrossOriginIsolationHeaders(cached);
					}
					return cached;
				}
				// Try network if don't have it in cache.
				const response = await fetchAndCache(event, cache, isCacheable);
				return response;
			})());
		} else if (ENSURE_CROSSORIGIN_ISOLATION_HEADERS) {
			event.respondWith((async () => {
				let response = await fetch(event.request);
				response = ensureCrossOriginIsolationHeaders(response);
				return response;
			})());
		}
	}
);

self.addEventListener('message', (event) => {
	// No cross origin
	if (event.origin !== self.origin) {
		return;
	}
	const id = event.source.id || '';
	const msg = event.data || '';
	// Ensure it's one of our clients.
	self.clients.get(id).then(function (client) {
		if (!client) {
			return; // Not a valid client.
		}
		if (msg === 'claim') {
			self.skipWaiting().then(() => self.clients.claim());
		} else if (msg === 'clear') {
			caches.delete(CACHE_NAME);
		} else if (msg === 'update') {
			self.skipWaiting();
		}
	});
});
