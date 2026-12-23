const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(file, mocks) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(name => name in mocks ? mocks[name] : require(name), module, module.exports);
  return module.exports;
}
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const yesterday = new Date(Date.parse(today + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
let rows = [];
const rehearsal = load('lib/nrcsRehearsal.ts', {});
const daily = load('lib/dailys.ts', {
  react: { cache: fn => fn },
  'next/cache': { unstable_noStore() {} },
  '@/lib/dates': { KRTR_TIMEZONE: 'America/Chicago' },
  '@/lib/nrcsRehearsal': rehearsal,
  '@/lib/supabase/public': { createPublicClient: () => ({ from(table) {
    let filtered = [...rows];
    return {
      select() { return this; },
      eq(key, value) { if (table === 'dailys') filtered = filtered.filter(row => row[key] === value); return this; },
      not(key, op, value) { filtered = filtered.filter(row => row[key] !== value); return this; },
      lte(key, value) { filtered = filtered.filter(row => row[key] != null && row[key] <= value); return this; },
      order() { return this; }, limit() { return this; },
      async single() { return { data: { timezone: 'America/Chicago' } }; },
      async maybeSingle() { return { data: filtered[0] || null }; },
    };
  } }) },
});
(async () => {
  const record = { id: 'eligible', district_key: 'dlpc', status: 'published', nrcs_source_id: 'nrcs-source', nrcs_publication_date: today, published_at: new Date(Date.now() - 60000).toISOString() };
  rows = [{ ...record, id: 'yesterday', nrcs_publication_date: yesterday }, { ...record, id: 'manual', nrcs_source_id: null }, { ...record, id: 'draft', status: 'draft' }, { ...record, id: 'future', published_at: new Date(Date.now() + 3600000).toISOString() }, record];
  assert.equal((await daily.getLatestPublishedDaily('dlpc')).id, 'eligible');
  rows = rows.filter(row => row.id !== 'eligible');
  assert.equal(await daily.getLatestPublishedDaily('dlpc'), null, 'No fallback to previous editions, drafts, manual entries, or future publication times');
  console.log('PASS: unchanged Morning Kickstart query requires published NRCS content for the current district-local day and an elapsed publication time; no historical fallback.');
})().catch(error => { console.error(error); process.exitCode = 1; });
