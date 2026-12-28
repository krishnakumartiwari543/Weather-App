const weatherCache = new Map();
const rateWindows = new Map();
const CACHE_LIMIT = 200;
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

export function setSecurityHeaders(response) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

export function sendJson(response, status, payload, extraHeaders = {}) {
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        ...extraHeaders,
    });
    response.end(JSON.stringify(payload));
}

export function checkRateLimit(request, response) {
    const forwardedFor = request.headers['x-forwarded-for'];
    const ip = (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : '')
        || request.headers['x-real-ip']
        || request.socket?.remoteAddress
        || 'unknown';
    const now = Date.now();
    for (const [key, entry] of rateWindows) {
        if (entry.expiresAt <= now) rateWindows.delete(key);
    }

    let entry = rateWindows.get(ip);
    if (!entry || entry.expiresAt <= now) {
        entry = { count: 0, expiresAt: now + RATE_WINDOW_MS };
        rateWindows.set(ip, entry);
    }
    entry.count += 1;
    if (entry.count <= RATE_LIMIT) return true;
    sendJson(response, 429, { error: 'Too many requests. Please wait a moment and try again.' });
    return false;
}

export function getLocationParams(searchParams) {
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
        return {
            params: new URLSearchParams({ lat: latValue, lon: lonValue }),
            cacheIdentity: `coords:${(Math.round(lat * 100) / 100).toFixed(2)},${(Math.round(lon * 100) / 100).toFixed(2)}`,
        };
    }

    if (!city) return { error: 'Enter a city name or use your location.' };
    if (city.length > 100) return { error: 'City names must be 100 characters or fewer.' };
    if (!/^[\p{L}\p{M}]+(?:[ -]+[\p{L}\p{M}]+)*$/u.test(city)) {
        return { error: 'Use letters, spaces, and hyphens in the city name.' };
    }
    return {
        params: new URLSearchParams({ q: city }),
        cacheIdentity: `city:${city.toLowerCase()}`,
    };
}

export function getCityQuery(searchParams) {
    const query = searchParams.get('q')?.trim() || '';
    if (query.length < 2) return { error: 'Enter at least two characters to search for a city.' };
    if (query.length > 100) return { error: 'City searches must be 100 characters or fewer.' };
    if (/\p{C}/u.test(query)) return { error: 'City search contains unsupported characters.' };
    return { query };
}

function getCached(key) {
    const entry = weatherCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
        weatherCache.delete(key);
        return null;
    }
    return entry.value;
}

function setCached(key, value, ttl) {
    const now = Date.now();
    for (const [cachedKey, entry] of weatherCache) {
        if (entry.expiresAt <= now) weatherCache.delete(cachedKey);
    }
    if (weatherCache.has(key)) weatherCache.delete(key);
    while (weatherCache.size >= CACHE_LIMIT) weatherCache.delete(weatherCache.keys().next().value);
    weatherCache.set(key, { value, expiresAt: now + ttl });
}

export async function proxyOpenWeather(request, response, endpoint, params, {
    cacheKey,
    ttl = 5 * 60_000,
    transform = (body) => body,
} = {}) {
    if (request.method !== 'GET') return sendJson(response, 405, { message: 'Method not allowed.' });
    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey) return sendJson(response, 500, { message: 'Weather API key is missing. Add OPENWEATHER_API_KEY to the server environment.' });

    const cached = cacheKey ? getCached(cacheKey) : null;
    if (cached) return sendJson(response, 200, cached, { 'X-Cache': 'HIT' });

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
            body = transform(await upstream.json());
        } catch {
            if (!response.destroyed) return sendJson(response, 502, { message: 'Weather service returned an invalid response.' });
            return;
        }

        if (!response.destroyed) {
            if (cacheKey) setCached(cacheKey, body, ttl);
            return sendJson(response, 200, body, cacheKey ? { 'X-Cache': 'MISS' } : {});
        }
    } catch (error) {
        if (response.destroyed || clientAbort.signal.aborted) return;
        if (error.name === 'TimeoutError') {
            return sendJson(response, 504, { message: 'Weather service took too long to respond. Please try again.' });
        }
        return sendJson(response, 502, { message: 'Could not connect to the weather service. Please try again.' });
    }
}
