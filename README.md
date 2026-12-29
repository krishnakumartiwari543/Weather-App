# Weather App

A responsive weather dashboard with a secure Node.js proxy for OpenWeather data. The interface adapts its background theme to the current weather and local day or night conditions.

**Live Demo:** [Weather App](https://weather-app-nine-steel-40.vercel.app/)

## Features

- Current weather conditions and a five-day forecast
- Celsius and Fahrenheit display with a saved unit preference
- Recent city searches and browser geolocation
- Debounced city autocomplete with state and country suggestions
- Dynamic weather and day/night themes
- Server-side OpenWeather proxy with in-memory caching and per-IP rate limiting
- Responsive dark glass interface built with Material UI

## Tech stack

- React 19
- Vite
- Material UI
- Node.js built-in HTTP server
- OpenWeather Current Weather, 5 Day / 3 Hour Forecast, and Geocoding APIs

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a local environment file from the example:

   ```sh
   cp .env.example .env
   ```

   In PowerShell, use `Copy-Item .env.example .env` instead. Add your OpenWeather API key to `.env`:

   ```dotenv
   OPENWEATHER_API_KEY=your_openweathermap_api_key
   ```

3. Start the development server:

   ```sh
   npm run dev
   ```

   Open the local URL printed in the terminal. The API key is read by the Node server and is never sent to browser code.

4. Create a production build:

   ```sh
   npm run build
   ```

   To serve the built app, set `NODE_ENV=production` and run `npm start`. The server listens on port `5173` by default; set `PORT` to use another port.

## Project structure

```text
mini-project-react/
├── src/
│   ├── components/   # Weather dashboard, search, forecast, and styles
│   ├── services/     # Browser-side helpers for the server API
│   ├── App.jsx
│   └── main.jsx
├── server.js         # API proxy, cache, rate limiter, and static server
├── index.html
└── package.json
```

## Screenshots

![Weather App home screen](./docs/screenshots/weather-app.png)

*Home Screen — app introduction and city search.*

![Current weather and details](./docs/screenshots/show-weather.png)

*Current Weather — conditions, temperature, and local weather details.*

![Five-day forecast](./docs/screenshots/5-day%20forecast.png)

*5-Day Forecast — daily conditions and high/low temperatures.*
