import { useState } from 'react';
import Button from '@mui/material/Button';
import './Searchbox.css';
import TextField from '@mui/material/TextField';
import { getWeatherInfo } from './weatherApi';

export default function SearchBox({ updateInfo, setLoading }) {
    let [city, setCity] = useState("");
    let [error, setError] = useState(false);

    let handleChange = (event) => {
        setCity(event.target.value);
    };

    let handleSubmit = async (event) => {
        event.preventDefault();
        const requestedCity = city.trim();
        if (!requestedCity) return;

        setError(false);
        setLoading(true);
        try {
            let newinfo = await getWeatherInfo(requestedCity);
            updateInfo(newinfo);
            setCity("");
        } catch (err) {
            setError(err.message || 'Weather could not be loaded.');
        } finally {
            setLoading(false);
        }

    };

    return (
        <div className='SearchBox'>
            <form onSubmit={handleSubmit} className="search-form">
                <TextField
                    id="outlined-basic"
                    label="City name"
                    onChange={handleChange}
                    variant="outlined"
                    value={city}
                    required
                    className="city-input"
                    fullWidth
                />
                <Button variant="contained" type='submit' className="search-button">Search</Button>
                {error && <p className="search-error" role="alert">{error}</p>}
            </form>
        </div>
    );
}
