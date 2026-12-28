import { useCallback, useEffect, useRef, useState } from 'react';
import SearchBox from './SearchBox.jsx';
import InfoBox from './Infobox.jsx';
import Forecast from './Forecast.jsx';
import {
    fetchForecastByCity,
    fetchForecastByCoords,
    fetchWeatherByCoords,
    getWeatherInfo,
} from '../services/weatherApi.js';

const getStoredUnit = () => {
    try {
        return localStorage.getItem('weather-unit') === 'F' ? 'F' : 'C';
    } catch {
        return 'C';
    }
};

const getStoredCities = () => {
    try {
        const value = JSON.parse(localStorage.getItem('weather-recent-cities') || '[]');
        return Array.isArray(value) ? value.filter((city) => typeof city === 'string').slice(0, 5) : [];
    } catch {
        return [];
    }
};

const getWeatherTheme = (info) => {
    const condition = `${info?.condition || ''}`.toLowerCase();
    const isDay = info?.isDay ?? true;
    const timeOfDay = isDay ? 'day' : 'night';
    if (condition.includes('thunder') || condition.includes('squall') || condition.includes('tornado')) return `thunderstorm-${timeOfDay}`;
    if (condition.includes('rain') || condition.includes('drizzle')) return `rain-${timeOfDay}`;
    if (condition.includes('snow') || condition.includes('sleet')) return `snow-${timeOfDay}`;
    if (condition.includes('cloud') || condition.includes('overcast')) return `clouds-${timeOfDay}`;
    if (['mist', 'fog', 'haze', 'smoke', 'dust', 'sand', 'ash'].some((item) => condition.includes(item))) return `mist-${timeOfDay}`;
    return `clear-${timeOfDay}`;
};

export default function WeatherApp() {
    const [weatherInfo, setWeatherInfo] = useState(null);
    const [forecast, setForecast] = useState(null);
    const [forecastError, setForecastError] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [unit, setUnit] = useState(getStoredUnit);
    const [recentCities, setRecentCities] = useState(getStoredCities);
    const requestController = useRef(null);
    const theme = getWeatherTheme(weatherInfo);

    const updateRecentCities = useCallback((city) => {
        setRecentCities((previous) => {
            const updated = [city, ...previous.filter((item) => item.toLowerCase() !== city.toLowerCase())].slice(0, 5);
            try {
                localStorage.setItem('weather-recent-cities', JSON.stringify(updated));
            } catch {
                // Recent searches remain available for this page session.
            }
            return updated;
        });
    }, []);

    const changeUnit = (nextUnit) => {
        if (nextUnit !== 'C' && nextUnit !== 'F') return;
        setUnit(nextUnit);
        try {
            localStorage.setItem('weather-unit', nextUnit);
        } catch {
            // The selected unit still applies for this page session.
        }
    };

    const loadWeather = useCallback(async (city) => {
        const requestedCity = city.trim();
        if (!requestedCity) {
            setError('Enter a city name.');
            return false;
        }

        requestController.current?.abort();
        const controller = new AbortController();
        requestController.current = controller;
        setLoading(true);
        setError('');

        try {
            const [weatherResult, forecastResult] = await Promise.allSettled([
                getWeatherInfo(requestedCity, { signal: controller.signal }),
                fetchForecastByCity(requestedCity, controller.signal),
            ]);
            if (requestController.current !== controller) return false;
            if (weatherResult.status === 'rejected') throw weatherResult.reason;
            const info = weatherResult.value;
            setWeatherInfo(info);
            if (forecastResult.status === 'fulfilled') {
                setForecast(forecastResult.value);
                setForecastError('');
            } else {
                setForecastError(forecastResult.reason.message || 'The forecast could not be loaded.');
            }
            updateRecentCities(info.city || requestedCity);
            return true;
        } catch (err) {
            if (!controller.signal.aborted && requestController.current === controller) {
                setError(err.message || 'Weather could not be loaded.');
            }
            return false;
        } finally {
            if (requestController.current === controller) {
                requestController.current = null;
                setLoading(false);
            }
        }
    }, [updateRecentCities]);

    const loadLocation = useCallback(async (lat, lon) => {
        requestController.current?.abort();
        const controller = new AbortController();
        requestController.current = controller;
        setLoading(true);
        setError('');

        try {
            const [weatherResult, forecastResult] = await Promise.allSettled([
                fetchWeatherByCoords(lat, lon, controller.signal),
                fetchForecastByCoords(lat, lon, controller.signal),
            ]);
            if (requestController.current !== controller) return false;
            if (weatherResult.status === 'rejected') throw weatherResult.reason;
            const info = weatherResult.value;
            setWeatherInfo(info);
            if (forecastResult.status === 'fulfilled') {
                setForecast(forecastResult.value);
                setForecastError('');
            } else {
                setForecastError(forecastResult.reason.message || 'The forecast could not be loaded.');
            }
            return true;
        } catch (err) {
            if (!controller.signal.aborted && requestController.current === controller) {
                setError(err.message || 'Weather could not be loaded for your location.');
            }
            return false;
        } finally {
            if (requestController.current === controller) {
                requestController.current = null;
                setLoading(false);
            }
        }
    }, []);

    const clearRecentCities = () => {
        setRecentCities([]);
        try {
            localStorage.removeItem('weather-recent-cities');
        } catch {
            // Clearing still applies for this page session.
        }
    };

    useEffect(() => {
        const controller = new AbortController();
        requestController.current = controller;

        const applyWeatherResults = async (weatherRequest, forecastRequest) => {
            const [weatherResult, forecastResult] = await Promise.allSettled([weatherRequest, forecastRequest]);
            if (requestController.current !== controller || controller.signal.aborted) return false;
            if (weatherResult.status === 'rejected') throw weatherResult.reason;

            setWeatherInfo(weatherResult.value);
            if (forecastResult.status === 'fulfilled') {
                setForecast(forecastResult.value);
                setForecastError('');
            } else {
                setForecastError(forecastResult.reason.message || 'The forecast could not be loaded.');
            }
            return true;
        };

        const getGrantedPosition = () => new Promise((resolve, reject) => {
            const abort = () => {
                const abortError = new Error('Location lookup cancelled.');
                abortError.name = 'AbortError';
                reject(abortError);
            };
            controller.signal.addEventListener('abort', abort, { once: true });
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    controller.signal.removeEventListener('abort', abort);
                    resolve(position);
                },
                (positionError) => {
                    controller.signal.removeEventListener('abort', abort);
                    reject(positionError);
                },
                { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
            );
        });

        const loadInitialWeather = async () => {
            try {
                if (navigator.permissions?.query && navigator.geolocation) {
                    const permission = await navigator.permissions.query({ name: 'geolocation' });
                    if (permission.state === 'granted' && !controller.signal.aborted) {
                        try {
                            const position = await getGrantedPosition();
                            const { latitude, longitude } = position.coords;
                            const loaded = await applyWeatherResults(
                                fetchWeatherByCoords(latitude, longitude, controller.signal),
                                fetchForecastByCoords(latitude, longitude, controller.signal),
                            );
                            if (loaded) return;
                        } catch (locationError) {
                            if (controller.signal.aborted || locationError.name === 'AbortError') return;
                        }
                    }
                }

                if (controller.signal.aborted) return;
                const city = getStoredCities()[0] || 'New Delhi';
                try {
                    await applyWeatherResults(
                        getWeatherInfo(city, { signal: controller.signal }),
                        fetchForecastByCity(city, controller.signal),
                    );
                } catch (weatherError) {
                    if (!controller.signal.aborted && requestController.current === controller) {
                        setError(weatherError.message || 'Weather could not be loaded.');
                    }
                }
            } catch (permissionError) {
                if (!controller.signal.aborted && requestController.current === controller) {
                    const city = getStoredCities()[0] || 'New Delhi';
                    try {
                        await applyWeatherResults(
                            getWeatherInfo(city, { signal: controller.signal }),
                            fetchForecastByCity(city, controller.signal),
                        );
                    } catch (weatherError) {
                        if (!controller.signal.aborted) setError(weatherError.message || permissionError.message || 'Weather could not be loaded.');
                    }
                }
            } finally {
                if (requestController.current === controller) {
                    requestController.current = null;
                    setLoading(false);
                }
            }
        };

        loadInitialWeather();

        return () => {
            controller.abort();
            if (requestController.current === controller) requestController.current = null;
        };
    }, []);

    return (
        <div className="app-shell" data-theme={theme}>
        <main className="weather-app">
            <header className="app-header">
                <span className="app-eyebrow"><span className="status-dot" /> YOUR DAILY WEATHER</span>
                <h1>Weather App</h1>
                <p className="app-subtitle">A little forecast to help you find your day.</p>
            </header>
            <SearchBox
                onSearch={loadWeather}
                onLocationSearch={loadLocation}
                loading={loading}
                error={error}
                recentCities={recentCities}
                onRecentSelect={loadWeather}
                onClearRecent={clearRecentCities}
            />
            {weatherInfo && <InfoBox info={weatherInfo} loading={loading} unit={unit} theme={theme} onUnitChange={changeUnit} />}
            <Forecast days={forecast} loading={loading} error={forecastError} unit={unit} />
            <footer className="app-footer">A clearer view of what’s outside</footer>
        </main>
        </div>
    );
}
