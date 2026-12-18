import { ACCRA_KMH, driveMins, fmtKm, kmBetween, wayTo } from './distance';

/* The four sites, as migration 0010 positions them, plus one landmark whose
   distance from another is independently known. Every expected figure below
   was worked out from the coordinates by hand, not by running this code. */
const AIRPORT = { lat: 5.60519, lon: -0.16679 };
const MALL = { lat: 5.62217, lon: -0.17331 };
const TETTEH_QUARSHIE = { lat: 5.62278, lon: -0.17611 };
const TEMA = { lat: 5.6855722, lon: -0.0146139 };

describe('kmBetween', () => {
  it('is zero for a point against itself', () => {
    expect(kmBetween(AIRPORT, AIRPORT)).toBe(0);
  });

  it('puts Accra Mall a few hundred metres from Tetteh Quarshie', () => {
    // Wikipedia gives the two points about 0.3 km apart.
    const km = kmBetween(MALL, TETTEH_QUARSHIE);
    expect(km).toBeGreaterThan(0.2);
    expect(km).toBeLessThan(0.45);
  });

  it('puts Accra Mall about 2 km from the airport', () => {
    expect(kmBetween(AIRPORT, MALL)).toBeCloseTo(2.02, 1);
  });

  it('puts the Tema interchange about 19 km from the airport', () => {
    expect(kmBetween(AIRPORT, TEMA)).toBeCloseTo(19.1, 0);
  });

  it('is symmetric', () => {
    expect(kmBetween(AIRPORT, TEMA)).toBeCloseTo(kmBetween(TEMA, AIRPORT), 9);
  });

  it('does not confuse latitude with longitude', () => {
    // A degree of latitude is longer than a degree of longitude anywhere off
    // the equator. Transposing the pair is the commonest coordinate bug there
    // is, and it would make these two equal.
    const north = kmBetween({ lat: 5, lon: 0 }, { lat: 6, lon: 0 });
    const east = kmBetween({ lat: 5, lon: 0 }, { lat: 5, lon: 1 });
    expect(north).toBeGreaterThan(east);
  });
});

describe('driveMins', () => {
  it('uses the speed Accra averages', () => {
    expect(ACCRA_KMH).toBe(24);
    expect(driveMins(24)).toBe(60);
    expect(driveMins(12)).toBe(30);
  });

  it('never says a station is zero minutes away', () => {
    expect(driveMins(0)).toBe(1);
    expect(driveMins(0.05)).toBe(1);
  });

  it('turns 19 km into about three quarters of an hour', () => {
    expect(driveMins(19.1)).toBe(48);
  });
});

describe('fmtKm', () => {
  it('keeps one decimal below ten kilometres and drops it above', () => {
    expect(fmtKm(2.02)).toBe('2.0');
    expect(fmtKm(9.94)).toBe('9.9');
    expect(fmtKm(19.08)).toBe('19');
  });

  it('shows a dash rather than a number it does not have', () => {
    expect(fmtKm(null)).toBe('—');
    expect(fmtKm(Number.NaN)).toBe('—');
  });
});

describe('wayTo', () => {
  it('measures to a positioned site', () => {
    const { km, mins } = wayTo(AIRPORT, { lat: MALL.lat, lon: MALL.lon });
    expect(km).toBeCloseTo(2.02, 1);
    expect(mins).toBe(5);
  });

  it('gives nulls rather than guesses when the site has no position', () => {
    expect(wayTo(AIRPORT, { lat: null, lon: null })).toEqual({ km: null, mins: null });
  });

  it('gives nulls rather than guesses when the phone has no position', () => {
    expect(wayTo(null, { lat: MALL.lat, lon: MALL.lon })).toEqual({ km: null, mins: null });
  });

  it('treats a half-written coordinate as no coordinate', () => {
    // The database forbids this pair, but a view or a cache could still hand
    // one over, and half a coordinate must never become a distance.
    expect(wayTo(AIRPORT, { lat: 5.6, lon: null })).toEqual({ km: null, mins: null });
    expect(wayTo(AIRPORT, { lat: null, lon: -0.17 })).toEqual({ km: null, mins: null });
  });
});
