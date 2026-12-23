// Test process only: deterministic NWS responses, with no weather service changes.
const originalFetch = globalThis.fetch;
globalThis.fetch = async function(input, options) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.hostname !== 'api.weather.gov') {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('The fixture preview blocks external server requests.');
    return originalFetch(input, options);
  }
  const now = Date.now();
  let data;
  if (url.pathname.startsWith('/points/')) data = { properties: { forecast: 'https://api.weather.gov/fixture/forecast', forecastHourly: 'https://api.weather.gov/fixture/hourly', observationStations: 'https://api.weather.gov/fixture/stations' } };
  else if (url.pathname.endsWith('/stations')) data = { features: [{ id: 'https://api.weather.gov/stations/KALO', geometry: { coordinates: [-92.2, 42.3] }, properties: { name: 'Sample regional station' } }] };
  else if (url.pathname.includes('/observations/')) data = { properties: { timestamp: new Date(now - 60000).toISOString(), temperature: { value: 4, unitCode: 'wmoUnit:degC' }, textDescription: 'Partly cloudy (sample)' } };
  else data = { properties: { periods: ['Today', 'Tonight', 'Tomorrow'].map((name, index) => ({ name, temperature: index === 1 ? 28 : 40, temperatureUnit: 'F', shortForecast: 'Partly cloudy (sample)', startTime: new Date(now - 60000 + index * 12 * 3600000).toISOString(), endTime: new Date(now + (index + 1) * 12 * 3600000).toISOString() })) } };
  return Response.json(data, { headers: { date: new Date().toUTCString() } });
};
