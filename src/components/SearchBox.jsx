import { useEffect, useRef, useState } from 'react';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import './Searchbox.css';
import TextField from '@mui/material/TextField';
import { fetchCitySuggestions } from '../services/weatherApi.js';

export default function SearchBox({ onSearch, onLocationSearch, loading, error, recentCities, onRecentSelect, onClearRecent }) {
    const [city, setCity] = useState('');
    const [locating, setLocating] = useState(false);
    const [locationError, setLocationError] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [suggestionsOpen, setSuggestionsOpen] = useState(false);
    const [suggestionsLoading, setSuggestionsLoading] = useState(false);
    const searchBoxRef = useRef(null);
    const inputFocusedRef = useRef(false);
    const suppressSuggestionsRef = useRef(false);

    useEffect(() => {
        const query = city.trim();
        if (suppressSuggestionsRef.current) {
            suppressSuggestionsRef.current = false;
            return undefined;
        }
        if (query.length < 2) {
            return undefined;
        }

        const controller = new AbortController();
        const timeout = setTimeout(async () => {
            setSuggestionsLoading(true);
            try {
                const results = await fetchCitySuggestions(query, controller.signal);
                if (!controller.signal.aborted) {
                    setSuggestions(results);
                    setSuggestionsOpen(inputFocusedRef.current);
                }
            } catch {
                if (!controller.signal.aborted) setSuggestions([]);
            } finally {
                if (!controller.signal.aborted) setSuggestionsLoading(false);
            }
        }, 350);

        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [city]);

    useEffect(() => {
        const handleOutsidePointer = (event) => {
            if (!searchBoxRef.current?.contains(event.target)) {
                inputFocusedRef.current = false;
                setSuggestionsOpen(false);
            }
        };
        document.addEventListener('pointerdown', handleOutsidePointer);
        return () => document.removeEventListener('pointerdown', handleOutsidePointer);
    }, []);

    const handleChange = (event) => {
        const nextCity = event.target.value;
        setCity(nextCity);
        setSuggestions([]);
        setSuggestionsOpen(false);
        setSuggestionsLoading(false);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        inputFocusedRef.current = false;
        setSuggestionsOpen(false);
        setLocationError('');
        const succeeded = await onSearch(city);
        if (succeeded) setCity('');
    };

    const handleLocation = () => {
        setLocationError('');
        if (!globalThis.navigator?.geolocation?.getCurrentPosition) {
            setLocationError('Location is unavailable in this browser or page context.');
            return;
        }

        setLocating(true);
        try {
            navigator.geolocation.getCurrentPosition(
                ({ coords }) => {
                    Promise.resolve()
                        .then(() => onLocationSearch(coords.latitude, coords.longitude))
                        .catch((error) => {
                            setLocationError(error.message || 'Weather could not be loaded for your location.');
                        })
                        .finally(() => {
                            setLocating(false);
                        });
                },
                (geoError) => {
                    setLocationError(geoError.code === 1
                        ? 'Location access was denied. Allow location access in your browser and try again.'
                        : geoError.code === 3
                            ? 'Location lookup timed out. Please try again.'
                            : 'Your location could not be found. Check browser permissions and try again.');
                    setLocating(false);
                },
                { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
            );
        } catch (geoError) {
            setLocationError(geoError.message?.toLowerCase().includes('secure')
                ? 'Location requires a secure page (HTTPS or localhost).'
                : 'The browser could not start location lookup. Check permissions and try again.');
            setLocating(false);
        }
    };

    const handleRecentSelect = (recentCity) => {
        setSuggestionsOpen(false);
        setLocationError('');
        onRecentSelect(recentCity);
    };

    const handleSuggestionSelect = (suggestion) => {
        inputFocusedRef.current = false;
        setSuggestionsOpen(false);
        setSuggestions([]);
        if (suggestion.name !== city) {
            suppressSuggestionsRef.current = true;
            setCity(suggestion.name);
        }
        setLocationError('');
        onLocationSearch(suggestion.lat, suggestion.lon);
    };

    return (
        <div className="SearchBox" ref={searchBoxRef}>
            <form
                onSubmit={handleSubmit}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                        inputFocusedRef.current = false;
                        setSuggestionsOpen(false);
                    }
                }}
                className="search-form"
                aria-busy={loading}
            >
                <div className="search-input-wrap">
                    <TextField
                        id="outlined-basic"
                        label="City name"
                        onChange={handleChange}
                        onFocus={() => {
                            inputFocusedRef.current = true;
                            if (city.trim().length >= 2 && suggestions.length > 0) setSuggestionsOpen(true);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') setSuggestionsOpen(false);
                        }}
                        onBlur={() => {
                            inputFocusedRef.current = false;
                            setSuggestionsOpen(false);
                        }}
                        variant="outlined"
                        value={city}
                        required
                        className="city-input"
                        fullWidth
                        autoComplete="off"
                        inputProps={{
                            role: 'combobox',
                            'aria-autocomplete': 'list',
                            'aria-expanded': suggestionsOpen,
                            'aria-controls': 'city-suggestions',
                        }}
                    />
                    {suggestionsOpen && city.trim().length >= 2 && (
                        <div className="suggestions-menu" id="city-suggestions" role="listbox">
                            {suggestionsLoading && <p className="suggestions-status">Searching cities…</p>}
                            {!suggestionsLoading && suggestions.length === 0 && <p className="suggestions-status">No cities found</p>}
                            {suggestions.map((suggestion) => (
                                <button
                                    className="city-suggestion"
                                    key={`${suggestion.name}-${suggestion.state}-${suggestion.country}-${suggestion.lat}-${suggestion.lon}`}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => handleSuggestionSelect(suggestion)}
                                    role="option"
                                    aria-selected="false"
                                    type="button"
                                >
                                    <strong>{suggestion.name}</strong>
                                    <span>{[suggestion.state, suggestion.country].filter(Boolean).join(', ')}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <IconButton
                    aria-label="Use my location"
                    title="Use My Location"
                    aria-busy={locating}
                    className="location-button"
                    onClick={handleLocation}
                    disabled={loading || locating}
                    type="button"
                >
                    {locating ? <CircularProgress size={20} color="inherit" /> : <MyLocationIcon />}
                </IconButton>
                <Button
                    variant="contained"
                    type="submit"
                    className="search-button"
                    disabled={loading}
                    startIcon={loading ? <CircularProgress size={18} color="inherit" /> : undefined}
                >
                    {loading ? 'Loading…' : 'Search'}
                </Button>
            </form>
            {locating && <p className="search-status" role="status">Getting your location…</p>}
            {(locationError || error) && <p className="search-error" role="alert">{locationError || error}</p>}
            {recentCities.length > 0 && (
                <div className="recent-searches" aria-label="Recent searches">
                    <span className="recent-label">Recent</span>
                    <div className="recent-chips">
                        {recentCities.map((recentCity) => (
                            <button
                                className="recent-chip"
                                key={recentCity.toLowerCase()}
                                type="button"
                                disabled={loading}
                                onClick={() => handleRecentSelect(recentCity)}
                            >
                                {recentCity}
                            </button>
                        ))}
                    </div>
                    <button className="clear-recent" type="button" onClick={onClearRecent}>Clear</button>
                </div>
            )}
        </div>
    );
}
