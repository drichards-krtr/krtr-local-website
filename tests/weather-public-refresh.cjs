const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(file, mocks) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(name => name in mocks ? mocks[name] : require(name), module, module.exports);
  return module.exports;
}
let district = 'dlpc', calls = [], failed = false;
const feature = { properties: { id: 'fixture-alert', headline: 'Fixture official warning', description: 'Official description', instruction: 'Official instructions', areaDesc: 'Fixture area', effective: new Date().toISOString(), expires: new Date(Date.now() + 3600000).toISOString(), web: 'https://www.weather.gov/' } };
const state = { enabled: true, partial: true, failures: 0, asOf: new Date().toISOString(), features: [feature] };
const read = load('lib/weather/read.ts', {
  '@/lib/supabase/public': { createPublicClient: () => ({ rpc: async (name, parameters) => { calls.push({ name, parameters }); return failed ? { error: { message: 'Fixture read outage' } } : { data: state }; } }) },
  './alerts': { districtCoverage: key => key === 'dlpc', sourceLink: (source, fallback) => source || fallback },
});
const route = load('app/api/weather/alerts/route.ts', {
  '@/lib/districtServer': { getCurrentDistrictKey: async () => district },
  '@/lib/weather/read': read,
});
(async () => {
  let response = await route.GET(), data = await response.json();
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(data.alertHealth.state, 'partial'); assert.equal(data.alerts[0].instructions, 'Official instructions');
  assert.equal(data.alerts[0].area, 'Fixture area'); assert.equal(data.alerts[0].source, 'https://www.weather.gov/');
  assert.equal(data.features, undefined, 'Only public alert details and tracker health are returned');
  state.partial = false;
  data = await (await route.GET()).json();
  assert.equal(data.alertHealth.state, 'ok', 'A recovered check replaces the previous partial result');
  assert.equal(data.alerts.length, 1, 'Recovery does not discard the official alert');
  state.failures = 1;
  assert.equal((await (await route.GET()).json()).alertHealth.state, 'partial', 'Real retrieval failures remain visible');
  state.failures = 0; state.asOf = new Date(Date.now() - 6 * 60000).toISOString();
  assert.equal((await (await route.GET()).json()).alertHealth.state, 'stale');
  failed = true;
  assert.equal((await (await route.GET()).json()).alertHealth.state, 'unavailable', 'A read failure never reports all clear');
  assert.ok(calls.every(call => call.name === 'weather_public_status'), 'Refresh only reads the tracker, never claiming or running ingestion');
  district = 'vs'; const count = calls.length;
  assert.equal((await (await route.GET()).json()).alertHealth.state, 'unavailable');
  assert.equal(calls.length, count, 'Unapproved weather coverage is not silently enabled');
  console.log('PASS: uncached public alert refresh, partial-to-healthy recovery, preserved official details, genuine failure/stale/unavailable states, approved district scope, and no ingestion side effects.');
})().catch(error => { console.error(error); process.exitCode = 1; });
