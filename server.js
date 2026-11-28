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
    const candidate = path.resolve(root, 'dist', `.${pathname}`);
    const distRoot = path.resolve(root, 'dist');
    let filePath = candidate.startsWith(`${distRoot}${path.sep}`) ? candidate : path.join(distRoot, 'index.html');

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

const vite = production ? null : await createViteServer({
    configFile: path.join(root, 'vite.config.js'),
    server: { middlewareMode: true },
    appType: 'custom',
});

const server = createHttpServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');

    if (url.pathname === '/api/weather') {
        if (request.method !== 'GET') return sendJson(response, 405, { message: 'Method not allowed.' });
        if (!apiKey) return sendJson(response, 500, { message: 'Weather API key is missing. Add OPENWEATHER_API_KEY to .env.local.' });

        const city = url.searchParams.get('city')?.trim();
        if (!city) return sendJson(response, 400, { message: 'Enter a city name.' });

        try {
            const params = new URLSearchParams({ q: city, appid: apiKey, units: 'metric' });
            const upstream = await fetch(`https://api.openweathermap.org/data/2.5/weather?${params}`);
            const body = await upstream.json();
            return sendJson(response, upstream.status, body);
        } catch {
            return sendJson(response, 502, { message: 'Could not connect to the weather service.' });
        }
    }

    if (production) return serveBuiltFile(request, response);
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
