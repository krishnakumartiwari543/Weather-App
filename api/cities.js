import {
    checkRateLimit,
    getCityQuery,
    proxyOpenWeather,
    sendJson,
    setSecurityHeaders,
} from '../lib/weatherProxy.js';

export default function handler(request, response) {
    setSecurityHeaders(response);
    if (!checkRateLimit(request, response)) return;

    const url = new URL(request.url, 'http://localhost');
    const result = getCityQuery(url.searchParams);
    if (result.error) return sendJson(response, 400, { message: result.error });

    const params = new URLSearchParams({ q: result.query, limit: '5' });
    return proxyOpenWeather(request, response, '/geo/1.0/direct', params, {
        cacheKey: `/api/cities:${result.query.toLowerCase()}`,
        ttl: 15 * 60_000,
        transform: (body) => {
            if (!Array.isArray(body)) throw new Error('Invalid city suggestions.');
            return body.map(({ name, state, country, lat, lon }) => ({ name, state: state || '', country, lat, lon }));
        },
    });
}
