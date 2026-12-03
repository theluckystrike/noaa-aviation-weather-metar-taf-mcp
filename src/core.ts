// Pure domain logic for NOAA Aviation Weather Center (aviationweather.gov/api/data) API.
import type { FetchText } from './types.js';

export const REPO = 'noaa-aviation-weather-metar-taf-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export const AWC_BASE = 'https://aviationweather.gov/api/data';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

function parseIcaoList(ids: string): string {
  const parts = ids
    .split(/[\s,]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 20) {
    throw new InputError('ids must contain between 1 and 20 ICAO airport codes (e.g. "KJFK,KLAX").');
  }
  for (const p of parts) {
    if (!/^[A-Z0-9]{3,4}$/.test(p)) {
      throw new InputError(`Invalid ICAO/station identifier "${p}". Expected 3-4 alphanumeric characters (e.g. "KJFK").`);
    }
  }
  return parts.join(',');
}

function parseJsonArray(raw: string): any[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const parsed = JSON.parse(trimmed);
  return Array.isArray(parsed) ? parsed : [];
}

export async function getMetar(
  fetchText: FetchText,
  args: { ids: string; hours?: number }
) {
  const cleanIds = parseIcaoList(args.ids);
  const params = new URLSearchParams({ ids: cleanIds, format: 'json' });
  if (args.hours !== undefined) {
    const h = Math.min(Math.max(Math.trunc(args.hours), 1), 24);
    params.set('hours', String(h));
  }
  const url = `${AWC_BASE}/metar?${params.toString()}`;
  const rows = parseJsonArray(await fetchText(url, { cacheTtl: 120 }));
  const observations = rows.map((r: any) => ({
    icao_id: r.icaoId ?? null,
    name: r.name ?? null,
    report_time: r.reportTime ?? null,
    temp_c: r.temp ?? null,
    dewpoint_c: r.dewp ?? null,
    wind_dir_deg: r.wdir ?? null,
    wind_speed_kt: r.wspd ?? null,
    wind_gust_kt: r.wgst ?? null,
    visibility_sm: r.visib ?? null,
    altimeter_hpa: r.altim ?? null,
    flight_category: r.fltCat ?? null,
    raw_metar: r.rawOb ?? null,
    latitude: r.lat ?? null,
    longitude: r.lon ?? null,
    elevation_m: r.elev ?? null,
  }));

  return {
    summary: `Retrieved ${observations.length} METAR observation(s) for ${cleanIds}.`,
    ids: cleanIds,
    count: observations.length,
    observations,
    source_url: url,
  };
}

export async function getTaf(
  fetchText: FetchText,
  args: { ids: string }
) {
  const cleanIds = parseIcaoList(args.ids);
  const params = new URLSearchParams({ ids: cleanIds, format: 'json' });
  const url = `${AWC_BASE}/taf?${params.toString()}`;
  const rows = parseJsonArray(await fetchText(url, { cacheTtl: 300 }));
  const forecasts = rows.map((r: any) => ({
    icao_id: r.icaoId ?? null,
    name: r.name ?? null,
    issue_time: r.issueTime ?? null,
    valid_from: r.validTimeFrom ? new Date(r.validTimeFrom * 1000).toISOString() : null,
    valid_to: r.validTimeTo ? new Date(r.validTimeTo * 1000).toISOString() : null,
    remarks: r.remarks ?? null,
    raw_taf: r.rawTAF ?? null,
    latitude: r.lat ?? null,
    longitude: r.lon ?? null,
    elevation_m: r.elev ?? null,
  }));

  return {
    summary: `Retrieved ${forecasts.length} TAF forecast(s) for ${cleanIds}.`,
    ids: cleanIds,
    count: forecasts.length,
    forecasts,
    source_url: url,
  };
}

export async function getAirportInfo(
  fetchText: FetchText,
  args: { ids: string }
) {
  const cleanIds = parseIcaoList(args.ids);
  const params = new URLSearchParams({ ids: cleanIds, format: 'json' });
  const url = `${AWC_BASE}/airport?${params.toString()}`;
  const rows = parseJsonArray(await fetchText(url, { cacheTtl: 3600 }));
  const airports = rows.map((r: any) => ({
    icao_id: r.icaoId ?? null,
    iata_id: r.iataId ?? null,
    faa_id: r.faaId ?? null,
    name: typeof r.name === 'string' ? r.name.trim() : null,
    state: r.state ?? null,
    country: r.country ?? null,
    latitude: r.lat ?? null,
    longitude: r.lon ?? null,
    elevation_m: r.elev ?? null,
    magnetic_declination: r.magdec ?? null,
    runway_count: r.rwyNum ?? null,
    tower: r.tower ?? null,
    frequencies: r.freqs ?? null,
  }));

  return {
    summary: `Retrieved metadata for ${airports.length} airport(s) matching ${cleanIds}.`,
    ids: cleanIds,
    count: airports.length,
    airports,
    source_url: url,
  };
}

export async function getPireps(
  fetchText: FetchText,
  args: { id?: string; distance?: number; bbox?: string; age?: number; limit?: number } = {}
) {
  const params = new URLSearchParams({ format: 'json' });
  if (args.id) {
    const cleanId = parseIcaoList(args.id).split(',')[0];
    params.set('id', cleanId);
    const dist = Math.min(Math.max(Math.trunc(args.distance ?? 200), 10), 1000);
    params.set('distance', String(dist));
  } else if (args.bbox) {
    const parts = args.bbox.split(',').map((s) => Number(s.trim()));
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      throw new InputError('bbox must be formatted as "minLat,minLon,maxLat,maxLon" (e.g. "25,-125,50,-65").');
    }
    params.set('bbox', parts.join(','));
  } else {
    params.set('bbox', '24,-125,50,-66');
  }
  if (args.age !== undefined) {
    params.set('age', String(Math.min(Math.max(Math.trunc(args.age), 1), 12)));
  }

  const limit = Math.min(Math.max(Math.trunc(args.limit ?? 25), 1), 100);
  const url = `${AWC_BASE}/pirep?${params.toString()}`;
  const rows = parseJsonArray(await fetchText(url, { cacheTtl: 120 }));
  const reports = rows.slice(0, limit).map((r: any) => ({
    receipt_time: r.receiptTime ?? null,
    aircraft_type: r.acType ?? null,
    flight_level: r.fltLvl ?? null,
    latitude: r.lat ?? null,
    longitude: r.lon ?? null,
    turbulence_intensity: r.tbInt1 || null,
    icing_intensity: r.icgInt1 || null,
    icing_type: r.icgType1 || null,
    temp_c: r.temp ?? null,
    raw_pirep: r.rawOb ?? null,
  }));

  return {
    summary: `Retrieved ${reports.length} PIREP(s) (total matched: ${rows.length}).`,
    total_matched: rows.length,
    count: reports.length,
    reports,
    source_url: url,
  };
}

export async function getAirsigmets(
  fetchText: FetchText,
  args: { hazard?: 'conv' | 'turb' | 'ice' | 'ifr'; level?: number; limit?: number } = {}
) {
  const params = new URLSearchParams({ format: 'json' });
  if (args.hazard) params.set('hazard', args.hazard);
  if (args.level !== undefined) {
    const lvl = Math.min(Math.max(Math.trunc(args.level), 0), 600);
    params.set('level', String(lvl));
  }

  const limit = Math.min(Math.max(Math.trunc(args.limit ?? 25), 1), 100);
  const url = `${AWC_BASE}/airsigmet?${params.toString()}`;
  const rows = parseJsonArray(await fetchText(url, { cacheTtl: 180 }));
  const advisories = rows.slice(0, limit).map((r: any) => ({
    icao_id: r.icaoId ?? null,
    series_id: r.seriesId ?? null,
    type: r.airSigmetType ?? null,
    hazard: r.hazard ?? null,
    severity: r.severity ?? null,
    altitude_low_ft: r.altitudeLow1 ?? null,
    altitude_high_ft: r.altitudeHi1 ?? null,
    valid_from: r.validTimeFrom ? new Date(r.validTimeFrom * 1000).toISOString() : null,
    valid_to: r.validTimeTo ? new Date(r.validTimeTo * 1000).toISOString() : null,
    movement_dir_deg: r.movementDir ?? null,
    movement_speed_kt: r.movementSpd ?? null,
    raw_advisory: r.rawAirSigmet ?? null,
  }));

  return {
    summary: `Retrieved ${advisories.length} active AIRMET/SIGMET advisories (total matched: ${rows.length}).`,
    total_matched: rows.length,
    count: advisories.length,
    advisories,
    source_url: url,
  };
}
