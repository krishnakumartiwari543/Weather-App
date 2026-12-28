import { createServer as createHttpServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer, loadEnv } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));
const production = process.env.NODE_ENV === 'production';
const env = loadEnv(production ? 'production' : 'development', root, '');
const apiKey = process.env.OPENWEATHER_API_KEY || env.OPENWEATHER_API_KEY;
const port = Number(process.env.PORT) || 5173;
const responseCache = new Map();
const rateLimitEntries = new Map();
const CACHE_LIMIT = 200;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 60;

function getCachedResponse(key) {
    const entry = responseCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
        responseCache.delete(key);
        return null;
    }
    return entry.value;
}

function cacheResponse(key, value, ttl) {
    const now = Date.now();
    for (const [cachedKey, entry] of responseCache) {
        if (entry.expiresAt <= now) responseCache.delete(cachedKey);
    }
    if (responseCache.has(key)) responseCache.delete(key);
    while (responseCache.size >= CACHE_LIMIT) {
        responseCache.delete(responseCache.keys().next().value);
    }
    responseCache.set(key, { value, expiresAt: now + ttl });
}

function checkRateLimit(request) {
    const ip = request.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = rateLimitEntries.get(ip);
    if (!entry || entry.expiresAt <= now) {
        entry = { count: 0, expiresAt: now + RATE_WINDOW_MS };
        rateLimitEntries.set(ip, entry);
    }
    entry.count += 1;
    return entry.count <= RATE_LIMIT;
}

setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of rateLimitEntries) {
        if (entry.expiresAt <= now) rateLimitEntries.delete(ip);
    }
}, RATE_WINDOW_MS).unref();

const sendJson = (response, status, payload) => {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(payload));
};

const contentTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
};

async function serveBuiltFile(request, response) {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const distRoot = path.resolve(root, 'dist');
    const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
    const candidate = path.resolve(distRoot, relativePath);
    const fromDistRoot = path.relative(distRoot, candidate);
    let filePath = fromDistRoot && !fromDistRoot.startsWith('..') && !path.isAbsolute(fromDistRoot)
        ? candidate
        : path.join(distRoot, 'index.html');

    try {
        if (!(await stat(filePath)).isFile()) filePath = path.join(distRoot, 'index.html');
        const body = await readFile(filePath);
        response.writeHead(200, { 'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream' });
        response.end(body);
    } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Build not found. Run npm run build first.');
    }
}

function getLocationQuery(searchParams) {
    const city = searchParams.get('city')?.trim();
    const latValue = searchParams.get('lat');
    const lonValue = searchParams.get('lon');
    const hasCoordinates = latValue !== null || lonValue !== null;
    if (city && hasCoordinates) return { error: 'Search by city or location, not both.' };

    if (hasCoordinates) {
        const lat = Number(latValue);
        const lon = Number(lonValue);
        if (latValue === null || lonValue === null || latValue.trim() === '' || lonValue.trim() === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
            return { error: 'Location coordinates must include a valid latitude from -90 to 90.' };
        }
        if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
            return { error: 'Location coordinates must include a valid longitude from -180 to 180.' };
        }
        return { params: new URLSearchParams({ lat: latValue, lon: lonValue }) };
    }

    if (!city) return { error: 'Enter a city name or use your location.' };
    if (city.length > 100) return { error: 'City names must be 100 characters or fewer.' };
    if (!/^[\p{L}\p{M}]+(?:[ -]+[\p{L}\p{M}]+)*$/u.test(city)) {
        return { error: 'Use letters, spaces, and hyphens in the city name.' };
    }
    return { params: new URLSearchParams({ q: city }) };
}

async function proxyOpenWeather(request, response, endpoint, params, transformBody = (body) => body, cacheOptions = null) {
    if (request.method !== 'GET') return sendJson(response, 405, { message: 'Method not allowed.' });
    if (!apiKey) return sendJson(response, 500, { message: 'Weather API key is missing. Add OPENWEATHER_API_KEY to .env.local.' });

    if (cacheOptions) {
        const cached = getCachedResponse(cacheOptions.key);
        if (cached) {
            response.setHeader('X-Cache', 'HIT');
            return sendJson(response, 200, cached);
        }
    }

    params.set('appid', apiKey);
    const clientAbort = new AbortController();
    response.once('close', () => {
        if (!response.writableEnded) clientAbort.abort();
    });
    const signal = AbortSignal.any([AbortSignal.timeout(7000), clientAbort.signal]);
    try {
        const upstream = await fetch(`https://api.openweathermap.org${endpoint}?${params}`, { signal });
        if (!upstream.ok) {
            const status = upstream.status === 404 ? 404 : upstream.status === 429 ? 503 : 502;
            const message = upstream.status === 404
                ? 'City not found. Check the spelling and try again.'
                : upstream.status === 429
                    ? 'Weather service is busy. Please try again shortly.'
                    : 'Weather service is temporarily unavailable. Please try again later.';
            if (!response.destroyed) return sendJson(response, status, { message });
            return;
        }

        let body;
        try {
            body = transformBody(await upstream.json());
        } catch {
            if (!response.destroyed) return sendJson(response, 502, { message: 'Weather service returned an invalid response.' });
            return;
        }
        if (!response.destroyed) {
            if (cacheOptions) {
                cacheResponse(cacheOptions.key, body, cacheOptions.ttl);
                response.setHeader('X-Cache', 'MISS');
            }
            return sendJson(response, 200, body);
        }
    } catch (error) {
        if (response.destroyed || clientAbort.signal.aborted) return;
        if (error.name === 'TimeoutError') {
            return sendJson(response, 504, { message: 'Weather service took too long to respond. Please try again.' });
        }
        return sendJson(response, 502, { message: 'Could not connect to the weather service. Please try again.' });
    }
}

const vite = production ? null : await createViteServer({
    configFile: path.join(root, 'vite.config.js'),
    server: { middlewareMode: true },
    appType: 'custom',
});

const server = createHttpServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (url.pathname.startsWith('/api/') && !checkRateLimit(request)) {
        return sendJson(response, 429, { error: 'Too many requests. Please wait a moment and try again.' });
    }

    if (url.pathname === '/api/weather' || url.pathname === '/api/forecast') {
        const location = getLocationQuery(url.searchParams);
        if (location.error) return sendJson(response, 400, { message: location.error });
        location.params.set('units', 'metric');
        const cacheIdentity = url.searchParams.has('lat') || url.searchParams.has('lon')
            ? `coords:${(Math.round(Number(url.searchParams.get('lat')) * 100) / 100).toFixed(2)},${(Math.round(Number(url.searchParams.get('lon')) * 100) / 100).toFixed(2)}`
            : `city:${(url.searchParams.get('city') || '').trim().toLowerCase()}`;
        return proxyOpenWeather(
            request,
            response,
            url.pathname === '/api/forecast' ? '/data/2.5/forecast' : '/data/2.5/weather',
            location.params,
            (body) => body,
            { key: `${url.pathname}:${cacheIdentity}`, ttl: 5 * 60_000 },
        );
    }

    if (url.pathname === '/api/cities') {
        const query = url.searchParams.get('q')?.trim() || '';
        if (query.length < 2) return sendJson(response, 400, { message: 'Enter at least two characters to search for a city.' });
        if (query.length > 100) return sendJson(response, 400, { message: 'City searches must be 100 characters or fewer.' });
        if (/\p{C}/u.test(query)) return sendJson(response, 400, { message: 'City search contains unsupported characters.' });

        const params = new URLSearchParams({ q: query, limit: '5' });
        return proxyOpenWeather(request, response, '/geo/1.0/direct', params, (body) => {
            if (!Array.isArray(body)) throw new Error('Invalid city suggestions.');
            return body.map(({ name, state, country, lat, lon }) => ({ name, state: state || '', country, lat, lon }));
        }, { key: `/api/cities:${query.toLowerCase()}`, ttl: 15 * 60_000 });
    }

    if (production) return serveBuiltFile(request, response);
    if (request.method === 'GET' && url.pathname === '/') {
        try {
            const html = await readFile(path.join(root, 'index.html'), 'utf8');
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            response.end(await vite.transformIndexHtml(url.pathname, html));
        } catch (error) {
            vite.ssrFixStacktrace(error);
            sendJson(response, 500, { message: 'The app page could not be loaded.' });
        }
        return;
    }
    vite.middlewares(request, response, (error) => {
        if (error) {
            vite.ssrFixStacktrace(error);
            sendJson(response, 500, { message: 'The development server encountered an error.' });
        } else {
            response.writeHead(404);
            response.end('Not found');
        }
    });
});

server.listen(port, () => {
    console.log(`Weather app running at http://localhost:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
        server.close();
        await vite?.close();
        process.exit(0);
    });
}
