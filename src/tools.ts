// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getAirportInfo,
  getAirsigmets,
  getMetar,
  getPireps,
  getTaf,
  InputError,
  REPO,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'noaa-aviation-weather-metar-taf',
  metaDescription:
    'Live NOAA Aviation Weather Center METAR observations, TAF forecasts, airport metadata, PIREPs, and AIRMET/SIGMET advisories over MCP.',
  intro:
    'Live NOAA Aviation Weather Center METAR observations, TAF terminal forecasts, airport runway metadata, PIREPs, and AIRMET/SIGMET advisories.',
};

export const TOOL_INFO = [
  {
    name: 'get_metar',
    blurb: 'Fetch current METAR surface observations, wind, visibility, altimeter, and flight category for ICAO airport codes.',
  },
  {
    name: 'get_taf',
    blurb: 'Pull Terminal Aerodrome Forecasts (TAF) with validity windows and raw forecast groups for ICAO airports.',
  },
  {
    name: 'get_airport_info',
    blurb: 'Retrieve airport coordinates, elevation, runway counts, tower status, and radio frequencies by ICAO identifier.',
  },
  {
    name: 'get_pireps',
    blurb: 'Query recent Pilot Reports (PIREPs) for turbulence, icing, and flight level conditions near an airport or bounding box.',
  },
  {
    name: 'get_airsigmets',
    blurb: 'Check active US AIRMET and SIGMET hazard advisories filtered by hazard type or flight level.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Aviation Weather API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_metar',
    {
      title: 'Get METAR aviation weather observations',
      description:
        'Fetch live METAR surface aviation weather observations (temperature, dewpoint, wind, visibility, altimeter, flight category, raw METAR) for one or more ICAO airport codes.',
      inputSchema: {
        ids: z.string().min(3).describe('Comma-separated ICAO airport codes (e.g. "KJFK", "KJFK,KLAX,EGLL").'),
        hours: z.number().int().min(1).max(24).optional().describe('Hours of observation history to retrieve (1-24).'),
      },
      annotations: { title: 'Get METAR aviation weather observations', ...RO },
    },
    wrap((a: any) => getMetar(fetchText, a))
  );

  server.registerTool(
    'get_taf',
    {
      title: 'Get TAF terminal aerodrome forecasts',
      description:
        'Fetch live Terminal Aerodrome Forecasts (TAF) with validity periods and raw forecast text for one or more ICAO airport codes.',
      inputSchema: {
        ids: z.string().min(3).describe('Comma-separated ICAO airport codes (e.g. "KJFK", "KORD,KATL").'),
      },
      annotations: { title: 'Get TAF terminal aerodrome forecasts', ...RO },
    },
    wrap((a: any) => getTaf(fetchText, a))
  );

  server.registerTool(
    'get_airport_info',
    {
      title: 'Get airport metadata and frequencies',
      description:
        'Retrieve official airport metadata including IATA/FAA codes, coordinates, elevation, runway count, tower status, and radio frequencies.',
      inputSchema: {
        ids: z.string().min(3).describe('Comma-separated ICAO airport codes (e.g. "KJFK,KSFO").'),
      },
      annotations: { title: 'Get airport metadata and frequencies', ...RO },
    },
    wrap((a: any) => getAirportInfo(fetchText, a))
  );

  server.registerTool(
    'get_pireps',
    {
      title: 'Get pilot reports (PIREPs)',
      description:
        'Retrieve recent Pilot Reports (PIREPs) for turbulence, icing, and in-flight weather near an airport or within a geographic bounding box.',
      inputSchema: {
        id: z.string().min(3).max(4).optional().describe('Center airport ICAO code (e.g. "KDEN").'),
        distance: z.number().int().min(10).max(1000).optional().describe('Search radius in nautical miles when id is provided (default 200).'),
        bbox: z.string().optional().describe('Bounding box "minLat,minLon,maxLat,maxLon" (e.g. "25,-125,50,-65").'),
        age: z.number().int().min(1).max(12).optional().describe('Maximum report age in hours (1-12).'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum PIREPs to return (default 25).'),
      },
      annotations: { title: 'Get pilot reports (PIREPs)', ...RO },
    },
    wrap((a: any) => getPireps(fetchText, a))
  );

  server.registerTool(
    'get_airsigmets',
    {
      title: 'Get active US AIRMET and SIGMET advisories',
      description:
        'Fetch active US AIRMET and SIGMET weather hazard advisories (convective, turbulence, icing, IFR) with altitude bounds and movement.',
      inputSchema: {
        hazard: z.enum(['conv', 'turb', 'ice', 'ifr']).optional().describe('Hazard filter: conv (convective), turb (turbulence), ice (icing), or ifr.'),
        level: z.number().int().min(0).max(600).optional().describe('Flight level in hundreds of feet (e.g. 240 for FL240).'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum advisories to return (default 25).'),
      },
      annotations: { title: 'Get active US AIRMET and SIGMET advisories', ...RO },
    },
    wrap((a: any) => getAirsigmets(fetchText, a))
  );

  return server;
}
