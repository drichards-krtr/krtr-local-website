const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const moduleUnderTest = { exports: {} };
const code = ts.transpileModule(fs.readFileSync('lib/navigationStoryFilter.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInThisContext(`(function(module,exports){${code}\n})`)(moduleUnderTest, moduleUnderTest.exports);
const { navigationStoryFilter } = moduleUnderTest.exports;

// Evaluate the generated PostgREST alternatives against independent fixtures.
function matches(story, slugs) {
  const filter = navigationStoryFilter(slugs);
  const legacy = [...filter.matchAll(/"([^"\\]+)"/g)].map(m => m[1]);
  if (story.tags?.some(t => legacy.includes(t)) || legacy.includes(story.nrcs_category?.slug)) return true;
  for (const match of filter.matchAll(/content_taxonomy\.cs\.("(?:\\.|[^"\\])*")/g)) {
    const expected = JSON.parse(JSON.parse(match[1])).dimensions;
    for (const [dimension, selection] of Object.entries(expected)) {
      const actual = story.content_taxonomy?.dimensions[dimension];
      if (actual?.state === 'known' && actual.terms.some(t => t.slug === selection.terms[0].slug)) return true;
    }
  }
  return false;
}
const taxonomy = (dimension, slug, state = 'known') => ({ dimensions: { [dimension]: { state, terms: [{ slug }] } } });
assert(matches({ tags: ['la-porte-city'] }, ['la-porte-city']));
assert(matches({ nrcs_category: { slug: 'lpc-government' } }, ['la-porte-city']));
assert(matches({ content_taxonomy: taxonomy('geography', 'la-porte-city') }, ['la-porte-city']));
assert(!matches({ content_taxonomy: taxonomy('geography', 'dysart') }, ['la-porte-city']));
assert(!matches({ content_taxonomy: taxonomy('geography', 'la-porte-city', 'unknown') }, ['la-porte-city']));
assert(!matches({ content_taxonomy: taxonomy('school', 'la-porte-city') }, ['la-porte-city']));
assert(matches({ nrcs_category: { slug: 'school-sports' } }, ['sports']));
assert(matches({ content_taxonomy: taxonomy('news_category', 'sports') }, ['sports']));
assert(matches({ content_taxonomy: taxonomy('building', 'union-high-school') }, ['ucsd', 'uhs']));
assert(matches({ tags: ['uhs'] }, ['ucsd', 'uhs']));
assert(!matches({}, ['sports']));

async function live() {
  if (!process.env.NAV_AUDIT_PUBLIC_KEY) return;
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient('https://ewvmrjohrjsoyqogeowv.supabase.co', process.env.NAV_AUDIT_PUBLIC_KEY);
  for (const slug of ['la-porte-city', 'dysart', 'sports', 'ucsd']) {
    const { data, error } = await db.from('stories').select('id,status,published_at,tags,nrcs_category,content_taxonomy')
      .eq('district_key', 'dlpc').eq('status', 'published')
      .or(`published_at.is.null,published_at.lte.${new Date().toISOString()}`)
      .or(navigationStoryFilter([slug])).order('published_at', { ascending: false }).order('id').limit(31);
    assert.ifError(error);
    assert.equal(new Set(data.map(s => s.id)).size, data.length);
    assert(data.every(s => matches(s, [slug])), slug);
    console.log(`${slug}: ${data.length} matching published stories`);
  }
}
live().then(() => console.log('PASS: legacy tags/categories, new taxonomy, dimension/state isolation, school descendants, and empty metadata.')).catch(e => { console.error(e); process.exitCode = 1; });
