import { describe, expect, it } from 'vitest';
import {
  getAirportInfo,
  getAirsigmets,
  getMetar,
  getPireps,
  getTaf,
  InputError,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const METAR_JSON = JSON.stringify([
  {
    icaoId: 'KJFK',
    name: 'New York/JF Kennedy Intl, NY, US',
    reportTime: '2026-12-03T10:00:00.000Z',
    temp: 4.4,
    dewp: 2.8,
    wdir: 240,
    wspd: 5,
    visib: '10+',
    altim: 1025.5,
    fltCat: 'VFR',
    rawOb: 'METAR KJFK 030951Z 24005KT 10SM SCT250 04/03 A3028',
    lat: 40.6392,
    lon: -73.7639,
    elev: 3,
  },
]);

const TAF_JSON = JSON.stringify([
  {
    icaoId: 'KJFK',
    name: 'New York/JF Kennedy Intl, NY, US',
    issueTime: '2026-12-03T08:33:00.000Z',
    validTimeFrom: 1796288400,
    validTimeTo: 1796385600,
    remarks: 'AMD',
    rawTAF: 'TAF KJFK 030833Z 0309/0412 23007KT P6SM BKN250',
    lat: 40.63916,
    lon: -73.76394,
    elev: 3,
  },
]);

const AIRPORT_JSON = JSON.stringify([
  {
    icaoId: 'KJFK',
    iataId: 'JFK',
    faaId: 'JFK',
    name: 'NEW YORK/JOHN F KENNEDY INTL ',
    state: 'NY',
    country: 'US',
    lat: 40.6399,
    lon: -73.7787,
    elev: 4,
    magdec: '13W',
    rwyNum: '4',
    tower: 'T',
    freqs: 'D-ATIS,115.4;LCL/P,119.1',
  },
]);

const PIREP_JSON = JSON.stringify([
  {
    receiptTime: '2026-12-03T10:15:16.962Z',
    acType: 'A306',
    fltLvl: 360,
    lat: 40.6314,
    lon: -99.1714,
    tbInt1: 'MOD',
    icgInt1: '',
    icgType1: '',
    temp: -52,
    rawOb: 'UA /OV OBH /TM 1010 /FL360 /TP A306 /TB MOD',
  },
]);

const AIRSIGMET_JSON = JSON.stringify([
  {
    icaoId: 'KKCI',
    seriesId: '13C',
    airSigmetType: 'SIGMET',
    hazard: 'CONVECTIVE',
    severity: 5,
    altitudeLow1: null,
    altitudeHi1: 33000,
    validTimeFrom: 1796291700,
    validTimeTo: 1796295300,
    movementDir: 210,
    movementSpd: 55,
    rawAirSigmet: 'WSUS32 KKCI 030955',
  },
]);

const mockFetch: FetchText = async (url) => {
  if (url.includes('/metar?')) return METAR_JSON;
  if (url.includes('/taf?')) return TAF_JSON;
  if (url.includes('/airport?')) return AIRPORT_JSON;
  if (url.includes('/pirep?')) return PIREP_JSON;
  if (url.includes('/airsigmet?')) return AIRSIGMET_JSON;
  throw new Error(`Unexpected URL: ${url}`);
};

describe('noaa-aviation-weather-metar-taf-mcp', () => {
  it('registers all 5 expected tools', () => {
    expect(TOOL_INFO.map((t) => t.name)).toEqual([
      'get_metar',
      'get_taf',
      'get_airport_info',
      'get_pireps',
      'get_airsigmets',
    ]);
  });

  it('getMetar parses METAR observations and normalizes ICAO codes', async () => {
    const res = await getMetar(mockFetch, { ids: 'kjfk', hours: 2 });
    expect(res.ids).toBe('KJFK');
    expect(res.count).toBe(1);
    expect(res.observations[0].temp_c).toBe(4.4);
    expect(res.observations[0].flight_category).toBe('VFR');
    expect(res.source_url).toContain('hours=2');
  });

  it('getMetar rejects invalid ICAO code', async () => {
    await expect(getMetar(mockFetch, { ids: 'INVALID_CODE' })).rejects.toThrow(InputError);
  });

  it('getTaf returns parsed terminal aerodrome forecasts', async () => {
    const res = await getTaf(mockFetch, { ids: 'KJFK' });
    expect(res.count).toBe(1);
    expect(res.forecasts[0].raw_taf).toContain('TAF KJFK');
    expect(res.forecasts[0].valid_from).toContain('T');
  });

  it('getAirportInfo returns trimmed airport metadata', async () => {
    const res = await getAirportInfo(mockFetch, { ids: 'kjfk' });
    expect(res.count).toBe(1);
    expect(res.airports[0].name).toBe('NEW YORK/JOHN F KENNEDY INTL');
    expect(res.airports[0].iata_id).toBe('JFK');
  });

  it('getPireps queries by airport id and distance', async () => {
    const res = await getPireps(mockFetch, { id: 'KDEN', distance: 150 });
    expect(res.count).toBe(1);
    expect(res.reports[0].turbulence_intensity).toBe('MOD');
    expect(res.source_url).toContain('id=KDEN');
    expect(res.source_url).toContain('distance=150');
  });

  it('getPireps rejects malformed bbox', async () => {
    await expect(getPireps(mockFetch, { bbox: 'bad,bbox' })).rejects.toThrow(InputError);
  });

  it('getPireps handles empty 204 response cleanly', async () => {
    const emptyFetch: FetchText = async () => '';
    const res = await getPireps(emptyFetch, { id: 'KJFK' });
    expect(res.count).toBe(0);
    expect(res.reports).toEqual([]);
  });

  it('getAirsigmets returns active advisories with hazard filter', async () => {
    const res = await getAirsigmets(mockFetch, { hazard: 'conv', level: 300 });
    expect(res.count).toBe(1);
    expect(res.advisories[0].hazard).toBe('CONVECTIVE');
    expect(res.source_url).toContain('hazard=conv');
    expect(res.source_url).toContain('level=300');
  });

  it('normalizeProtocolVersion clamps 2026-07-28 to SDK version', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const norm = normalizeProtocolVersion(req);
    expect(norm.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
