const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const fixture = require('./fixtures/community-preview.cjs');

let state = {};
function publicDb() {
  return { from(table) {
    let rows = ({ events: fixture.events, story_slots: state.featured ? [{ slot: 'hero', story_id: fixture.story.id, district_key: 'dlpc' }] : [], stories: [fixture.story], homepage_module_sponsors: state.sponsor ? [{ district_key: 'dlpc', module: 'morning-kickstart', active: true, sponsor_name: 'Fixture sponsor', destination_url: 'https://example.com', logo_url: null }] : [] })[table] || [];
    let start = 0, end = Infinity;
    const query = {
      select() { return this; }, eq(key, value) { rows = rows.filter(row => row[key] === value); return this; },
      in(key, values) { rows = rows.filter(row => values.includes(row[key])); return this; },
      or() { return this; }, order() { return this; }, lt(key, value) { rows = rows.filter(row => row[key] < value); return this; },
      range(from, to) { start = from; end = to + 1; return this; },
      async maybeSingle() { return { data: rows[0] || null, error: null }; },
      then(resolve, reject) { return Promise.resolve({ data: rows.slice(start, end), error: null }).then(resolve, reject); },
    };
    return query;
  } };
}

const overrides = {
  'server-only': {},
  'next/link': { default: props => React.createElement('a', props) },
  'next/script': { default: () => null },
  'next/navigation': { useRouter: () => ({ replace() {} }), redirect: href => { throw Error('REDIRECT:' + href); } },
  '@/lib/supabase/public': { createPublicClient: publicDb },
  '@/components/public/SalesPlacement': { default: ({ product }) => React.createElement('span', { 'data-sales-product': product }) },
  '@/components/public/MuxPlayer': { default: ({ playbackId }) => React.createElement('div', { 'data-video': playbackId }) },
  '@/lib/dailys': { dailyHref: daily => '/' + daily.slug, getLatestPublishedDaily: async () => state.daily || null },
  '@/lib/weather': { getWeatherPageData: async () => null },
  '@/lib/nominationsServer': { getCurrentOpenNomination: async () => null },
  '@/lib/nominationVotingServer': { getCurrentOpenVotingSession: async () => null },
  '@/lib/publicEditorial': { getPublicPriorityAlert: async () => state.notice || null },
};
const modules = new Map();
function load(file, extra = {}) {
  file = path.resolve(file);
  if (!Object.keys(extra).length && modules.has(file)) return modules.get(file);
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const mocks = { ...overrides, ...extra };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(name => {
    if (name in mocks) {
      const value = mocks[name];
      return value?.default ? { __esModule: true, ...value } : value;
    }
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file), name);
      if (base.endsWith('.json')) return require(base);
      const target = ['.ts', '.tsx', ''].map(extension => base + extension).find(fs.existsSync);
      return load(target);
    }
    return require(name);
  }, module, module.exports);
  if (!Object.keys(extra).length) modules.set(file, module.exports);
  return module.exports;
}
async function resolveAsync(element) {
  if (Array.isArray(element)) return Promise.all(element.map(resolveAsync));
  if (!React.isValidElement(element)) return element;
  if (typeof element.type === 'function' && element.type.constructor.name === 'AsyncFunction') return resolveAsync(await element.type(element.props));
  if (element.props.children !== undefined) return React.cloneElement(element, {}, ...[await resolveAsync(element.props.children)].flat());
  return element;
}
const html = async element => renderToStaticMarkup(await resolveAsync(element));
function find(element, type) {
  if (Array.isArray(element)) return element.flatMap(item => find(item, type));
  if (!React.isValidElement(element)) return [];
  return [...(element.type === type ? [element] : []), ...find(element.props.children, type)];
}

(async () => {
  const groups = load('lib/communityCalendar.ts');
  assert.equal(groups.communityCategory(fixture.events[0]), 'Community');
  assert.equal(groups.communityCategory(fixture.events[2]), 'School & Arts');
  assert.equal(groups.communityCategory(fixture.events[4]), 'Athletics');
  assert.equal(groups.communityCategory({ event_classification_assignments: [{ event_classification_terms: [{ kind: 'extra_curricular' }] }] }), 'School & Arts');
  assert.equal(groups.communityCategory({ event_classification_assignments: { event_classification_terms: { kind: 'sport' } } }), 'Athletics');
  assert.equal(groups.communityCategory({ event_classification_assignments: { event_classification_terms: [{ kind: 'extra_curricular' }] } }), 'School & Arts');
  assert.equal(groups.communityCategory({ event_classification_assignments: null }), 'Community');
  // Exercise the live one-to-one response shape through the whole homepage,
  // standalone agenda, and grid, not just through the category helper.
  fixture.events[2].event_classification_assignments = { event_classification_terms: { id: 'fixture-art', kind: 'extra_curricular', name: 'Art workshop', enabled: true } };
  assert.equal(groups.communityLocationMatches(fixture.events[2], 'Dysart'), true);
  assert.equal(groups.communityLocationMatches(fixture.events[0], 'Dysart'), false);
  assert.equal(groups.communityLocationMatches(fixture.events[3], 'Union Schools'), true);
  assert.equal(groups.communityLocationMatches({ is_school_sports: true }, 'Union Schools'), true);

  const Calendar = load('components/public/pages/CalendarPage.tsx').default;
  for (const embedded of [false, true]) {
    const markup = await html(await Calendar({ districtKey: 'dlpc', embedded }));
    for (const event of fixture.events) assert.ok(markup.includes(event.title));
    assert.match(markup, /Art workshop/, 'One-to-one classification metadata remains visible');
    assert.match(markup, /Event Hosted by the La Porte City Chamber/);
    assert.match(markup, /Member of the La Porte City Chamber/);
    assert.equal((markup.match(/border-2 border-amber-500/g) || []).length, 2);
    assert.match(markup, /data-sales-product="P06"/);
    assert.match(markup, /Expand event image:/);
    assert.match(markup, /<dialog[^>]+Event image:/);
    assert.ok(embedded ? !markup.startsWith('<main') : markup.startsWith('<main'));
  }
  const athletics = await html(await Calendar({ districtKey: 'dlpc', searchParams: Promise.resolve({ category: 'Athletics' }) }));
  assert.match(athletics, /Sample Union basketball/); assert.doesNotMatch(athletics, /Sample Dysart arts workshop/);
  const dysart = await html(await Calendar({ districtKey: 'dlpc', searchParams: Promise.resolve({ location: 'Dysart' }) }));
  assert.match(dysart, /Sample Dysart arts workshop/); assert.doesNotMatch(dysart, /Sample Chamber community gathering/);
  const grid = await html(await Calendar({ districtKey: 'dlpc', searchParams: Promise.resolve({ view: 'calendar', week_start: fixture.today, selected_event: fixture.events[0].id }) }));
  assert.match(grid, /aria-label="Event details"/); assert.match(grid, /Close event details/);

  const Home = load('components/public/HomePageContent.tsx').default;
  state = {};
  const empty = await html(await Home({ siteScopeKey: 'dlpc', showDistrictBanners: false }));
  assert.match(empty, /Your Community\. Connected\./); assert.match(empty, /Community Calendar/);
  assert.doesNotMatch(empty, /Featured coverage|Morning Kickstart|Fixture sponsor|MyKRTR|Recent Stories|Top Stories/);
  state = { featured: true, sponsor: true, notice: { headline: 'Fixture official notice', message: 'Applies now' }, daily: { slug: 'fixture-kickstart', title: 'Eligible Kickstart', mux_playback_id: 'fixture-video', video_orientation: 'horizontal' } };
  const full = await html(await Home({ siteScopeKey: 'dlpc', showDistrictBanners: false }));
  assert.match(full, /Fixture official notice/); assert.match(full, /Sample featured community coverage/);
  assert.match(full, /Fixture sponsor/); assert.match(full, /data-video="fixture-video"/);
  assert.ok(full.indexOf('Featured coverage') < full.indexOf('aria-label="Community Calendar"'));
  assert.ok(full.indexOf('aria-label="Community Calendar"') < full.indexOf('aria-label="Community information"'));
  state.sponsor = false;
  assert.doesNotMatch(await html(await Home({ siteScopeKey: 'dlpc', showDistrictBanners: false })), /Supported by|Fixture sponsor/);

  const editorial = load('lib/publicEditorial.ts', { 'next/cache': {}, '@/lib/supabase/public': {} });
  assert.equal(editorial.priorityAlertIsActive({ start_at: '2026-12-23T10:00:00Z', end_at: '2026-12-23T11:00:00Z' }, new Date('2026-12-23T11:00:00Z')), false);
  const routing = load('lib/publicCacheRouting.ts');
  const route = routing.publicCacheDestination('/calendar', new URLSearchParams('category=Athletics&location=Union+Schools'));
  assert.deepEqual(routing.decodePublicQuery(route.parts[0]), { category: 'Athletics', location: 'Union Schools' });
  assert.equal(routing.publicCacheDestination('/news-archive', new URLSearchParams()), null);

  const intake = [];
  const Submit = load('app/(public)/calendar/submit/page.tsx', {
    '@/lib/districtServer': { getCurrentDistrict: async () => ({ key: 'dlpc', name: 'DLPC' }) },
    '@/lib/nrcsIntake': { sendIntakeToNrcs: async payload => { intake.push(payload); return { ok: true }; } },
    '@/components/shared/ImageUploadField': { default: () => null },
  }).default;
  const form = find(await Submit(), 'form')[0];
  await assert.rejects(form.props.action(new FormData()), /title and start time/);
  const values = { title: 'Safe test event', start_at: fixture.day(1) + 'T12:00', location_name: 'Test venue', address: '123 Example Street', city: 'Dysart', state: 'IA', zip: '52224', submitter_email: 'fixture@example.invalid' };
  const data = new FormData(); for (const [key, value] of Object.entries(values)) data.set(key, value);
  const oldKey = process.env.RESEND_API_KEY; delete process.env.RESEND_API_KEY;
  try { await assert.rejects(form.props.action(data), /REDIRECT:\/calendar\/submit\/thanks/); } finally { if (oldKey !== undefined) process.env.RESEND_API_KEY = oldKey; }
  assert.equal(intake.length, 1); assert.equal(intake[0].intake_type, 'calendar_submission'); assert.equal(intake[0].payload.city, 'Dysart');
  console.log('PASS: shared homepage/standalone agenda, Chamber/member distinctions, category/location mapping, image/dialog markup, featured and empty states, notice expiration, eligible Kickstart video, sponsored/unsponsored states, cache isolation, and unchanged event intake/confirmation path.');
})().catch(error => { console.error(error); process.exitCode = 1; });
