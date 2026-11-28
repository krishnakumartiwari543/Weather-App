# Weather App

React weather dashboard backed by a small Node.js API proxy. The OpenWeather API key stays on the server and is not included in browser JavaScript.

## Run locally

1. Copy `.env.example` to `.env.local`.
2. Put your OpenWeather key in `.env.local` as `OPENWEATHER_API_KEY=...`.
3. Install dependencies with `npm install`.
4. Start the app with `npm run dev` and open the URL printed in the terminal.

The `.env.local` file is ignored by Git. Do not put a real key in `.env.example`.

## Production

Run `npm run build`, then start the Node server in production mode. In PowerShell, run `$env:NODE_ENV = "production"` followed by `npm start`. Set `OPENWEATHER_API_KEY` in the hosting provider's server environment. The server listens on `PORT` when provided, or port 5173 by default.
