export async function getWeatherInfo(city) {
    const params = new URLSearchParams({ city });
    const response = await fetch(`/api/weather?${params}`);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || 'Unable to get weather for this city.');
    }

    return {
        city: data.name,
        country: data.sys.country,
        temp: data.main.temp,
        tempMin: data.main.temp_min,
        tempMax: data.main.temp_max,
        humidity: data.main.humidity,
        feelsLike: data.main.feels_like,
        condition: data.weather[0].main,
        weather: data.weather[0].description,
        windSpeed: data.wind.speed,
        pressure: data.main.pressure,
        visibility: data.visibility,
        sunrise: data.sys.sunrise,
        sunset: data.sys.sunset,
        timezone: data.timezone,
    };
}
