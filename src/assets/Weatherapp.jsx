import { useEffect, useState } from 'react';
import SearchBox from "./SearchBox";
import InfoBox from "./Infobox";
import { getWeatherInfo } from './weatherApi';

export default function WeatherApp() {
    let [weatherInfo, setWeatherInfo] = useState(null);
    let [loading, setLoading] = useState(true);
    let [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        getWeatherInfo('Jabalpur')
            .then((info) => {
                if (!cancelled) setWeatherInfo(info);
            })
            .catch((err) => {
                if (!cancelled) setError(err.message || 'Weather could not be loaded.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    let updateInfo = (newinfo) => {
        setWeatherInfo(newinfo);
        setError('');
    }
    return (
        <main className="weather-app">
            <header className="app-header">
                <span className="app-eyebrow"><span className="status-dot" /> YOUR DAILY WEATHER</span>
                <h1>Weather App</h1>
                <p className="app-subtitle">A little forecast to help you find your day.</p>
            </header>
            <SearchBox updateInfo={updateInfo} setLoading={setLoading} />
            {loading && <p role="status">Loading weather…</p>}
            {error && !loading && <p className="search-error" role="alert">{error}</p>}
            {weatherInfo && <InfoBox info={weatherInfo} />}
            <footer className="app-footer">A clearer view of what’s outside</footer>
        </main>
    );
}
