import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import Typography from '@mui/material/Typography';
import './Infobox.css';
import AcUnitIcon from '@mui/icons-material/AcUnit';
import CloudIcon from '@mui/icons-material/Cloud';
import ThunderstormIcon from '@mui/icons-material/Thunderstorm';
import SunnyIcon from '@mui/icons-material/Sunny';
import WaterDropIcon from '@mui/icons-material/WaterDrop';
import AirIcon from '@mui/icons-material/Air';
import SpeedIcon from '@mui/icons-material/Speed';
import VisibilityIcon from '@mui/icons-material/Visibility';
import AccessTimeIcon from '@mui/icons-material/AccessTime';

const formatSunTime = (value, timezone = 0) => typeof value === 'number'
    ? new Date((value + timezone) * 1000).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    : value;

const WEATHER_IMAGES = {
    sunny: 'https://images.unsplash.com/photo-1604949210966-9440c324823f?auto=format&fit=crop&w=1800&q=85',
    cloudy: 'https://images.unsplash.com/photo-1472108450932-9afc984efb4c?auto=format&fit=crop&w=1800&q=85',
    rainy: 'https://images.unsplash.com/photo-1581441117092-40f86b5d813b?auto=format&fit=crop&w=1800&q=85',
    stormy: 'https://images.unsplash.com/photo-1744396554514-e51c24b48bbb?auto=format&fit=crop&w=1800&q=85',
    snowy: 'https://images.unsplash.com/photo-1460667069066-7514997310c9?auto=format&fit=crop&w=1800&q=85',
    foggy: 'https://images.unsplash.com/photo-1732130318657-c8740c0f5215?auto=format&fit=crop&w=1800&q=85',
};

const displayTemperature = (value, unit) => {
    if (!Number.isFinite(value)) return value;
    const converted = unit === 'F' ? value * 9 / 5 + 32 : value;
    return new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(converted);
};

export default function InfoBox({ info, loading = false, unit = 'C', theme, onUnitChange }) {
    const conditionText = `${info.condition || ''}`.toLowerCase();
    const isStormy = conditionText.includes('thunder') || conditionText.includes('squall') || conditionText.includes('tornado');
    const isSnowy = conditionText.includes('snow') || conditionText.includes('sleet');
    const isRainy = conditionText.includes('rain') || conditionText.includes('drizzle');
    const isFoggy = ['mist', 'fog', 'haze', 'smoke', 'dust', 'sand', 'ash'].some((condition) => conditionText.includes(condition));
    const isCloudy = conditionText.includes('cloud') || conditionText.includes('overcast');
    const weatherImage = isStormy
        ? WEATHER_IMAGES.stormy
        : isSnowy
            ? WEATHER_IMAGES.snowy
            : isRainy
                ? WEATHER_IMAGES.rainy
                : isFoggy
                    ? WEATHER_IMAGES.foggy
                    : isCloudy
                        ? WEATHER_IMAGES.cloudy
                        : WEATHER_IMAGES.sunny;
    const countryName = info.country && typeof Intl.DisplayNames === 'function'
        ? new Intl.DisplayNames(['en'], { type: 'region' }).of(info.country) || info.country
        : info.country;

    const detailCards = [
        { label: 'Humidity', value: info.humidity != null ? `${info.humidity}%` : null, icon: <WaterDropIcon /> },
        { label: 'Wind speed', value: info.windSpeed != null ? `${info.windSpeed} m/s` : null, icon: <AirIcon /> },
        { label: 'Pressure', value: info.pressure != null ? `${info.pressure} hPa` : null, icon: <SpeedIcon /> },
        { label: 'Visibility', value: info.visibility != null ? `${info.visibility} m` : null, icon: <VisibilityIcon /> },
        { label: 'Sunrise', value: info.sunrise != null ? formatSunTime(info.sunrise, info.timezone) : null, icon: <AccessTimeIcon /> },
        { label: 'Sunset', value: info.sunset != null ? formatSunTime(info.sunset, info.timezone) : null, icon: <AccessTimeIcon /> },
    ].filter((item) => item.value != null && item.value !== '');

    const additionalCards = [
        { label: 'Temperature min', value: info.tempMin != null ? `${displayTemperature(info.tempMin, unit)}°${unit}` : null, icon: <AcUnitIcon /> },
        { label: 'Temperature max', value: info.tempMax != null ? `${displayTemperature(info.tempMax, unit)}°${unit}` : null, icon: <SunnyIcon /> },
    ].filter((item) => item.value != null && item.value !== '');

    const conditionIcons = {
        thunderstorm: <ThunderstormIcon />,
        rain: <WaterDropIcon />,
        drizzle: <WaterDropIcon />,
        snow: <AcUnitIcon />,
        clear: <SunnyIcon />,
        clouds: <CloudIcon />,
        mist: <CloudIcon />,
        haze: <CloudIcon />,
        fog: <CloudIcon />,
    };
    const conditionIcon = conditionIcons[conditionText] || <CloudIcon />;

    return (
        <section className="InfoBox" aria-label="Current weather dashboard" aria-busy={loading} data-theme={theme}>
            <Card className="weather-card" elevation={0} aria-busy={loading} data-theme={theme}>
                <section className="current-weather" aria-labelledby="current-weather-title">
                    <CardMedia
                        component="img"
                        className="weather-image"
                        alt={`Photograph representing ${info.condition || info.weather || 'current'} weather`}
                        image={weatherImage}
                    />
                    <div className="weather-image-overlay" />
                    <div className="weather-topline">
                        <span className="weather-live"><span className="status-dot" /> CURRENT WEATHER</span>
                        <div className="weather-top-actions">
                            <div className="unit-toggle" role="group" aria-label="Temperature unit">
                                {['C', 'F'].map((option) => (
                                    <button
                                        aria-pressed={unit === option}
                                        className={unit === option ? 'unit-option active' : 'unit-option'}
                                        key={option}
                                        onClick={() => onUnitChange?.(option)}
                                        type="button"
                                    >
                                        °{option}
                                    </button>
                                ))}
                            </div>
                            <span className="weather-condition-icon" aria-hidden="true">{conditionIcon}</span>
                        </div>
                    </div>
                    <div className="weather-summary">
                        <Typography component="p" className="weather-location-label">WEATHER IN</Typography>
                        <Typography id="current-weather-title" component="h2" className="weather-city">
                            {info.city}{countryName ? `, ${countryName}` : ''}
                        </Typography>
                        {info.condition && <Typography component="p" className="weather-condition">{info.condition}</Typography>}
                        <Typography component="p" className="weather-description">
                            <span>Weather description</span>{info.weather}
                        </Typography>
                        <div className="weather-temperature">
                            <span>{displayTemperature(info.temp, unit)}</span><sup>&deg;{unit}</sup>
                        </div>
                        {info.feelsLike != null && (
                            <p className="feels-like-summary">Feels like <strong>{displayTemperature(info.feelsLike, unit)}&deg;{unit}</strong></p>
                        )}
                    </div>
                </section>

                <section className="weather-details-section" aria-labelledby="weather-details-title">
                    <CardContent className="weather-details">
                        <div className="details-heading">
                            <Typography id="weather-details-title" component="h3">Weather details</Typography>
                            <span>LOCAL CONDITIONS</span>
                        </div>
                        <div className="weather-stats">
                            {detailCards.map((item) => (
                                <article className="weather-stat" key={item.label}>
                                    <span className="stat-icon" aria-hidden="true">{item.icon}</span>
                                    <span className="stat-label">{item.label}</span>
                                    <strong>{item.value}</strong>
                                </article>
                            ))}
                        </div>
                        {additionalCards.length > 0 && (
                            <section className="additional-weather" aria-labelledby="additional-weather-title">
                                <div className="details-heading additional-heading">
                                    <Typography id="additional-weather-title" component="h3">Temperature range</Typography>
                                </div>
                                <div className="weather-stats additional-stats">
                                    {additionalCards.map((item) => (
                                        <article className="weather-stat" key={item.label}>
                                            <span className="stat-icon" aria-hidden="true">{item.icon}</span>
                                            <span className="stat-label">{item.label}</span>
                                            <strong>{item.value}</strong>
                                        </article>
                                    ))}
                                </div>
                            </section>
                        )}
                    </CardContent>
                </section>
            </Card>
        </section>
    );
}
