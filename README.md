# noaa-aviation-weather-metar-taf-mcp

Live NOAA Aviation Weather Center METAR observations, TAF terminal forecasts, airport runway metadata, pilot reports (PIREPs), and active AIRMET or SIGMET advisories over Model Context Protocol (MCP). Flight dispatchers, charter operators, and cargo planners can check live airport conditions with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://noaa-aviation-weather-metar-taf-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_metar` | Fetch current METAR surface observations, wind, visibility, altimeter, and flight category for ICAO airport codes |
| `get_taf` | Pull Terminal Aerodrome Forecasts (TAF) with validity windows and raw forecast groups for ICAO airports |
| `get_airport_info` | Retrieve airport coordinates, elevation, runway counts, tower status, and radio frequencies by ICAO identifier |
| `get_pireps` | Query recent Pilot Reports (PIREPs) for turbulence, icing, and flight level conditions near an airport or bounding box |
| `get_airsigmets` | Check active US AIRMET and SIGMET hazard advisories filtered by hazard type or flight level |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "noaa-aviation-weather-metar-taf": {
      "url": "https://noaa-aviation-weather-metar-taf-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `aviationweather.gov/api/data/` with a polite `User-Agent` header (`mcpstamp-aviation/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.noaa-aviation-weather-metar-taf-mcp) with hosted commercial servers and priority endpoints.
