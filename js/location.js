import { LA_BREA_COORDS } from './config.js';
import {
    userLocation,
    locationPermissionRequested,
    locationButton,
    locationStatus,
    clearLocationButton,
    setUserLocation,
    setLocationPermissionRequested,
    setDisplayTimeZone,
    triggerApplyFilters
} from './state.js';
import { loadISSPasses } from './iss.js';

async function refreshLocationDependentEvents() {
    const { loadAstronomyData } = await import('./astronomy.js');
    const { renderTonightStrip } = await import('./tonight-strip.js');
    await loadAstronomyData(true);
    await loadISSPasses();
    triggerApplyFilters();
    await renderTonightStrip();
}

export function rememberLocationTimeZone(timeZone) {
    if (!timeZone) return;
    setDisplayTimeZone(timeZone);
    if (!userLocation || userLocation.name !== 'Your Location') return;
    if (userLocation.timeZone === timeZone) return;

    const updated = { ...userLocation, timeZone };
    setUserLocation(updated);
    try {
        localStorage.setItem('userLocation', JSON.stringify(updated));
    } catch (e) {
        console.error('Error saving location timezone:', e);
    }
}

export function getCurrentLocation() {
    return userLocation || LA_BREA_COORDS;
}

export function updateLocationStatus(location) {
    if (!locationStatus) return;

    if (location.name === 'Your Location') {
        locationStatus.textContent = `📍 Using your location: ${location.lat.toFixed(4)}°, ${location.lon.toFixed(4)}°`;
        locationStatus.className = 'location-status location-active';
        if (clearLocationButton) {
            clearLocationButton.style.display = 'block';
        }
    } else {
        locationStatus.textContent = `📍 Using default location: ${location.name}`;
        locationStatus.className = 'location-status';
        if (clearLocationButton) {
            clearLocationButton.style.display = 'none';
        }
    }
}

export function requestUserLocation() {
    if (!navigator.geolocation) {
        alert('Geolocation is not supported by your browser. Using default location.');
        return;
    }

    const isSecure = window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.endsWith('.vercel.app');

    if (!isSecure && window.location.protocol !== 'file:') {
        console.warn('Geolocation may not work without HTTPS');
    }

    if (locationPermissionRequested) {
        return;
    }

    setLocationPermissionRequested(true);
    locationButton.disabled = true;
    locationButton.textContent = '📍 Requesting...';

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const nextLocation = {
                lat: position.coords.latitude,
                lon: position.coords.longitude,
                accuracy: position.coords.accuracy,
                name: 'Your Location'
            };
            setUserLocation(nextLocation);

            try {
                localStorage.setItem('userLocation', JSON.stringify(nextLocation));
            } catch (e) {
                console.error('Error saving location:', e);
            }

            updateLocationStatus(nextLocation);

            if (typeof updateGIBSMapLocation === 'function') {
                updateGIBSMapLocation();
            }
            if (typeof updateSkyMapLocation === 'function') {
                updateSkyMapLocation(nextLocation.lat, nextLocation.lon);
            } else if (typeof window.setSkyMapLocation === 'function') {
                window.setSkyMapLocation(nextLocation.lat, nextLocation.lon);
            }

            if (locationButton) {
                locationButton.textContent = '✅ Location Set';
                locationButton.style.opacity = '0.7';
            }

            try {
                await refreshLocationDependentEvents();
            } catch (e) {
                console.error('Error refreshing events for new location:', e);
                triggerApplyFilters();
            }
        },
        (error) => {
            setLocationPermissionRequested(false);
            locationButton.disabled = false;
            locationButton.textContent = '📍 Use My Location';

            let errorMessage = 'Unable to get your location. ';
            switch (error.code) {
                case error.PERMISSION_DENIED:
                    errorMessage += 'Location access denied. Using default location.';
                    break;
                case error.POSITION_UNAVAILABLE:
                    errorMessage += 'Location information unavailable.';
                    break;
                case error.TIMEOUT:
                    errorMessage += 'Location request timed out.';
                    break;
                default:
                    errorMessage += 'An unknown error occurred.';
                    break;
            }

            alert(errorMessage);
            updateLocationStatus(LA_BREA_COORDS);
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 300000
        }
    );
}

export function clearSavedLocation() {
    setUserLocation(null);
    try {
        localStorage.removeItem('userLocation');
    } catch (e) {
        console.error('Error clearing saved location:', e);
    }
    updateLocationStatus(LA_BREA_COORDS);

    if (locationButton) {
        setLocationPermissionRequested(false);
        locationButton.disabled = false;
        locationButton.textContent = '📍 Use My Location';
        locationButton.style.opacity = '1';
    }

    refreshLocationDependentEvents().catch((e) => {
        console.error('Error refreshing events after clearing location:', e);
        triggerApplyFilters();
    });
}

export function exportLocationGlobals() {
    window.getCurrentLocation = getCurrentLocation;
}
