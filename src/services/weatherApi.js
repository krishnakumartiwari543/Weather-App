async function fetchWeather(params, signal) {
    const data = await fetchJson(`/api/weather?${params}`, signal, 'Unable to get weather for this city.');

    const currentWeather = Array.isArray(data?.weather) ? data.weather[0] : null;
    if (
        typeof data?.name !== 'string' ||
        !data.main ||
        !Number.isFinite(data.main.temp) ||
        typeof currentWeather?.main !== 'string' ||
        typeof currentWeather?.description !== 'string'
    ) {
        throw new Error('The weather service returned incomplete weather data. Please try again.');
    }

    const isDay = Number.isFinite(data.dt) && Number.isFinite(data.sys?.sunrise) && Number.isFinite(data.sys?.sunset)
        ? data.dt >= data.sys.sunrise && data.dt < data.sys.sunset
        : true;

    return {
        city: data.name,
        country: typeof data.sys?.country === 'string' ? data.sys.country : '',
        temp: data.main.temp,
        tempMin: data.main.temp_min,
        tempMax: data.main.temp_max,
        humidity: data.main.humidity,
        feelsLike: data.main.feels_like,
        condition: currentWeather.main,
        weather: currentWeather.description,
        windSpeed: data.wind?.speed,
        pressure: data.main.pressure,
        visibility: data.visibility,
        sunrise: data.sys?.sunrise,
        sunset: data.sys?.sunset,
        timezone: data.timezone,
        isDay,
    };
}

export function getWeatherInfo(city, { signal } = {}) {
    return fetchWeather(new URLSearchParams({ city }), signal);
}

export function fetchWeatherByCoords(lat, lon, signal) {
    return fetchWeather(new URLSearchParams({ lat: String(lat), lon: String(lon) }), signal);
}

async function fetchJson(url, signal, fallbackMessage) {
    const response = await fetch(url, { signal });
    let body;
    try {
        body = await response.text();
    } catch {
        throw new Error(fallbackMessage);
    }

    let data;
    try {
        data = JSON.parse(body);
    } catch {
        if (!response.ok) {
            throw new Error(`The server returned a non-JSON response (HTTP ${response.status}). Restart the app server if it was running before the latest update.`);
        }
        throw new Error('The weather service returned an invalid response. Please try again.');
    }
    if (!response.ok) throw new Error(data?.message || data?.error || fallbackMessage);
    return data;
}

async function fetchForecast(params, signal) {
    const data = await fetchJson(`/api/forecast?${params}`, signal, 'Unable to get the forecast.');
    if (!Array.isArray(data?.list) || data.list.length === 0) {
        throw new Error('The weather service returned an incomplete forecast. Please try again.');
    }

    const days = new Map();
    for (const entry of data.list) {
        const temperature = entry?.main?.temp;
        const min = Number.isFinite(entry?.main?.temp_min) ? entry.main.temp_min : temperature;
        const max = Number.isFinite(entry?.main?.temp_max) ? entry.main.temp_max : temperature;
        if (!Number.isFinite(min) || !Number.isFinite(max) || typeof entry.weather?.[0]?.main !== 'string') continue;

        const dateFromText = typeof entry.dt_txt === 'string' ? entry.dt_txt.slice(0, 10) : '';
        const dateFromTimestamp = Number.isFinite(entry.dt)
            ? new Date((entry.dt + (Number.isFinite(data.city?.timezone) ? data.city.timezone : 0)) * 1000).toISOString().slice(0, 10)
            : '';
        const date = /^\d{4}-\d{2}-\d{2}$/.test(dateFromText) ? dateFromText : dateFromTimestamp;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const day = days.get(date) || {
            date,
            min,
            max,
            conditions: new Map(),
        };
        day.min = Math.min(day.min, min);
        day.max = Math.max(day.max, max);
        const condition = entry.weather[0].main;
        const conditionCount = day.conditions.get(condition) || { count: 0, icon: entry.weather[0].icon || '' };
        conditionCount.count += 1;
        day.conditions.set(condition, conditionCount);
        days.set(date, day);
    }

    const summary = [...days.values()].slice(0, 5).map((day) => {
        const [condition, details] = [...day.conditions.entries()].sort((a, b) => b[1].count - a[1].count)[0] || [];
        return {
            date: day.date,
            day: new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day.date}T12:00:00Z`)),
            min: day.min,
            max: day.max,
            condition: condition || 'Unknown',
            icon: details?.icon || '',
        };
    });
    if (summary.length === 0) throw new Error('The weather service returned an incomplete forecast. Please try again.');
    return summary;
}

export function fetchForecastByCity(city, signal) {
    return fetchForecast(new URLSearchParams({ city }), signal);
}

export function fetchForecastByCoords(lat, lon, signal) {
    return fetchForecast(new URLSearchParams({ lat: String(lat), lon: String(lon) }), signal);
}

export async function fetchCitySuggestions(query, signal) {
    const data = await fetchJson(`/api/cities?q=${encodeURIComponent(query)}`, signal, 'Unable to search for cities.');
    if (!Array.isArray(data) || data.some((city) => (
        typeof city?.name !== 'string' ||
        typeof city?.country !== 'string' ||
        !Number.isFinite(city?.lat) ||
        !Number.isFinite(city?.lon)
    ))) {
        throw new Error('The weather service returned invalid city suggestions.');
    }
    return data;
}
