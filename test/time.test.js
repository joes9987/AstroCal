import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_TIME_ZONE } from '../js/config.js';
import { getDisplayTimeZone, setDisplayTimeZone, setUserLocation } from '../js/state.js';
import {
    civilDateInZone,
    formatClockTime,
    formatDateTime,
    wallTimeToUtcIso
} from '../js/utils.js';

test('La Brea sunset wall time is 17:44 AST, which is 21:44 UTC', () => {
    const iso = wallTimeToUtcIso('2026-12-07T17:44', -14400);
    assert.equal(iso, '2026-12-07T21:44:00.000Z');
});

test('default display zone is Trinidad even when the process zone is UTC', () => {
    setUserLocation(null);
    assert.equal(getDisplayTimeZone(), DEFAULT_TIME_ZONE);

    const sunset = new Date('2026-12-07T21:44:00.000Z');
    const formatted = formatDateTime(sunset);
    assert.match(formatted, /5:44/);
    assert.match(formatted, /AST|GMT-4/);
    assert.doesNotMatch(formatted, /UTC/);

    const clock = formatClockTime(sunset);
    assert.match(clock, /5:44/);
    assert.match(clock, /AST|GMT-4/);
});

test('a saved location timezone replaces the Trinidad default', () => {
    setUserLocation({
        lat: 40.71,
        lon: -74.01,
        name: 'Your Location',
        timeZone: 'America/New_York'
    });
    assert.equal(getDisplayTimeZone(), 'America/New_York');

    const sunset = new Date(wallTimeToUtcIso('2026-12-07T16:28', -18000));
    const formatted = formatClockTime(sunset);
    assert.match(formatted, /4:28/);
    assert.match(formatted, /EST|GMT-5/);

    setUserLocation(null);
    assert.equal(getDisplayTimeZone(), DEFAULT_TIME_ZONE);
});

test('civil date follows the observing zone across the UTC date boundary', () => {
    const tenPmAst = new Date('2026-12-08T02:00:00.000Z');
    assert.equal(civilDateInZone('America/Port_of_Spain', tenPmAst), '2026-12-07');
    assert.equal(civilDateInZone('UTC', tenPmAst), '2026-12-08');
});

test('setDisplayTimeZone falls back when the zone is empty', () => {
    setDisplayTimeZone('');
    assert.equal(getDisplayTimeZone(), DEFAULT_TIME_ZONE);
});
