import {
    checkRateLimit,
    getLocationParams,
    proxyOpenWeather,
    sendJson,
    setSecurityHeaders,
} from '../lib/weatherProxy.js';

export default function handler(request, response) {
    setSecurityHeaders(response);
    if (!checkRateLimit(request, response)) return;

    const url = new URL(request.url, 'http://localhost');
    const location = getLocationParams(url.searchParams);
    if (location.error) return sendJson(response, 400, { message: location.error });
    location.params.set('units', 'metric');
    return proxyOpenWeather(request, response, '/data/2.5/forecast', location.params, {
        cacheKey: `/api/forecast:${location.cacheIdentity}`,
        ttl: 5 * 60_000,
    });
}
