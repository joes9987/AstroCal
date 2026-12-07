import { CACHE_KEYS, DEFAULT_TIME_ZONE } from './config.js';
import { allEvents, triggerApplyFilters, syncWindowAllEvents, userLocation } from './state.js';
import { getCurrentLocation, rememberLocationTimeZone } from './location.js';
import { calculateMoonPhase, getMoonPhaseName, civilDateInZone, formatClockTime, wallTimeToUtcIso } from './utils.js';
import { getCachedData, isCacheValid, setCachedData } from './nasa-api.js';

function astronomyCacheKey(lat, lon) {
    return `${CACHE_KEYS.astronomy}:${lat.toFixed(2)}:${lon.toFixed(2)}`;
}

function readAstronomyCache(cacheKey, maxAge, allowStale = false) {
    if (!allowStale && !isCacheValid(cacheKey, maxAge)) return null;
    const cached = getCachedData(cacheKey);
    if (!cached || !Array.isArray(cached.events) || cached.events.length === 0 || !cached.timeZone) {
        return null;
    }
    return cached;
}

export async function loadAstronomyEvents(lat, lon, forceRefresh = false) {
    const maxAge = 6 * 60 * 60 * 1000;
    const cacheKey = astronomyCacheKey(lat, lon);
    if (!forceRefresh) {
        const cached = readAstronomyCache(cacheKey, maxAge);
        if (cached) {
            console.log('Using cached Open-Meteo Astronomy data');
            rememberLocationTimeZone(cached.timeZone);
            return cached.events;
        }
    }

    try {
        const date = civilDateInZone(userLocation?.timeZone || DEFAULT_TIME_ZONE);
        // auto follows the coordinates. Default La Brea resolves to America/Port_of_Spain.
        const timezone = 'auto';

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
            `&daily=sunrise,sunset` +
            `&timezone=${encodeURIComponent(timezone)}` +
            `&start_date=${date}&end_date=${date}`;

        const response = await fetch(url, {
            mode: 'cors',
            credentials: 'omit'
        });

        if (!response.ok) {
            throw new Error(`Open-Meteo API error! status: ${response.status}`);
        }

        const data = await response.json();

        if (!data || !data.daily) {
            console.warn('No astronomy data returned from Open-Meteo.');
            return [];
        }

        const daily = data.daily;
        const events = [];
        const timeZone = data.timezone || DEFAULT_TIME_ZONE;
        const utcOffsetSeconds = Number.isFinite(data.utc_offset_seconds) ? data.utc_offset_seconds : 0;
        rememberLocationTimeZone(timeZone);

        const moonPhase = calculateMoonPhase(new Date(date));
        const moonPhaseName = getMoonPhaseName(moonPhase);
        const moonIllumination = Math.round(moonPhase * 100);

        events.push({
            id: `astronomy-moon-${date}`,
            title: `Moon Phase: ${moonPhaseName}`,
            category: 'astronomy',
            datetime: `${date}T12:00:00Z`,
            description: `Current moon phase: ${moonPhaseName}. Illumination: ${moonIllumination}%`,
            location: `Lat: ${lat.toFixed(2)}°, Lon: ${lon.toFixed(2)}°`,
            source: 'Open-Meteo Astronomy (calculated)',
            moonPhase: moonPhaseName,
            illumination: moonIllumination,
            moonPhaseValue: moonPhase
        });

        ['sunrise', 'sunset'].forEach(field => {
            if (daily[field] && daily[field].length > 0 && daily[field][0] !== null) {
                const fieldValue = daily[field][0];
                const fieldTitle = field.charAt(0).toUpperCase() + field.slice(1).replace('_', ' ');
                const datetime = wallTimeToUtcIso(fieldValue, utcOffsetSeconds);
                const clock = formatClockTime(new Date(datetime), timeZone);

                events.push({
                    id: `astronomy-${field}-${date}`,
                    title: fieldTitle,
                    category: 'astronomy',
                    datetime,
                    description: `${fieldTitle} time for your location: ${clock}`,
                    location: `Lat: ${lat.toFixed(2)}°, Lon: ${lon.toFixed(2)}°`,
                    source: 'Open-Meteo Astronomy',
                    timeZone
                });
            }
        });

        if (events.length > 0) {
            setCachedData(cacheKey, { events, timeZone });
        }

        console.log(`Loaded ${events.length} events from Open-Meteo Astronomy API`);
        return events;
    } catch (error) {
        console.error('Error loading Open-Meteo Astronomy events:', error);

        const cached = readAstronomyCache(cacheKey, maxAge, true);
        if (cached) {
            rememberLocationTimeZone(cached.timeZone);
            return cached.events;
        }

        return [];
    }
}

export async function loadAstronomyData(forceRefresh = false) {
    try {
        console.log('=== Loading Open-Meteo Astronomy Data ===');

        const location = getCurrentLocation();
        const lat = location.lat || 10.25;
        const lon = location.lon || -61.63;

        const astronomyEvents = await loadAstronomyEvents(lat, lon, forceRefresh);

        if (astronomyEvents && astronomyEvents.length > 0) {
            const kept = allEvents.filter(e => e.category !== 'astronomy');
            allEvents.length = 0;
            allEvents.push(...kept, ...astronomyEvents);
            allEvents.sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
            syncWindowAllEvents();
            triggerApplyFilters();
        } else {
            console.warn('No astronomy events loaded from Open-Meteo.');
        }

        return Promise.resolve();
    } catch (error) {
        console.error('Error loading Open-Meteo Astronomy data:', error);
        return Promise.resolve();
    }
}
