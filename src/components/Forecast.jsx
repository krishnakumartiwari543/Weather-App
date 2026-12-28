import AcUnitIcon from '@mui/icons-material/AcUnit';
import CloudIcon from '@mui/icons-material/Cloud';
import ThunderstormIcon from '@mui/icons-material/Thunderstorm';
import SunnyIcon from '@mui/icons-material/Sunny';
import WaterDropIcon from '@mui/icons-material/WaterDrop';
import './Forecast.css';

const conditionIcon = (condition) => {
    const normalized = condition.toLowerCase();
    if (normalized.includes('thunder')) return <ThunderstormIcon />;
    if (normalized.includes('snow')) return <AcUnitIcon />;
    if (normalized.includes('rain') || normalized.includes('drizzle')) return <WaterDropIcon />;
    if (normalized.includes('clear')) return <SunnyIcon />;
    return <CloudIcon />;
};

const displayTemperature = (value, unit) => {
    const converted = unit === 'F' ? value * 9 / 5 + 32 : value;
    return new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(converted);
};

export default function Forecast({ days, loading, error, unit }) {
    if (!days?.length && !loading && !error) return null;

    return (
        <section className="forecast-section" aria-label="Five day forecast" aria-busy={loading}>
            <div className="forecast-heading">
                <h2>5-Day Forecast</h2>
                <span>{unit === 'F' ? 'FAHRENHEIT' : 'CELSIUS'}</span>
            </div>
            {error && <p className="forecast-error" role="status">{error}</p>}
            {loading && !days?.length && <p className="forecast-loading">Loading forecast…</p>}
            {days?.length > 0 && (
                <div className="forecast-grid">
                    {days.map((day) => (
                        <article className="forecast-day" key={day.date}>
                            <span className="forecast-weekday">{day.day}</span>
                            <span className="forecast-icon" aria-hidden="true">{conditionIcon(day.condition)}</span>
                            <span className="forecast-condition">{day.condition}</span>
                            <strong className="forecast-temperatures">
                                {displayTemperature(day.max, unit)}° <span>{displayTemperature(day.min, unit)}°</span>
                            </strong>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}
