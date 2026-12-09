const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../apps/nrcs/node_modules/typescript');
function load(file, imports = {}, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText;
  vm.runInNewContext('(function(require,module,exports){' + code + '\n})', { URL, Error, ...globals })((name) => { if (!(name in imports)) throw Error('Unexpected import: ' + name); return imports[name]; }, module, module.exports);
  return module.exports;
}
const policy = load('apps/nrcs/lib/mfa.ts');
for (const unsafe of [null, '', 'https://evil.test', '//evil.test', '/\\evil.test', '/login', '/auth/mfa', '/api/auth/callback', '/\n/evil.test']) assert.equal(policy.safeNrcsNext(unsafe), '/dashboard');
assert.equal(policy.safeNrcsNext('/stories?tab=drafts'), '/stories?tab=drafts');
assert.equal(policy.needsNrcsMfa({ factors: [{ status: 'verified' }] }, 'aal1'), true);
assert.equal(policy.needsNrcsMfa({ factors: [{ status: 'verified' }] }, null), true);
assert.equal(policy.needsNrcsMfa({ factors: [{ status: 'verified' }] }, 'aal2'), false);
assert.equal(policy.needsNrcsMfa({ factors: [{ status: 'unverified' }] }, 'aal1'), false);
let user = { factors: [{ status: 'verified' }] }, aal = 'aal1', claimsError = null;
const response = (kind, status = 200, location) => ({ kind, status, location, cookies: { set() {}, getAll: () => [] }, headers: new Map() });
// vm process is intentionally supplied only for the two public connection settings.
const source = fs.readFileSync('apps/nrcs/proxy.ts', 'utf8');
const wrapped = source.replace(/process.env.NEXT_PUBLIC_NRCS_SUPABASE_URL/g, "'https://test.supabase.co'").replace(/process.env.NEXT_PUBLIC_NRCS_SUPABASE_ANON_KEY/g, "'public-test-key'");
const originalRead = fs.readFileSync;
let guarded;
try { fs.readFileSync = (file, ...args) => file === 'proxy-test' ? wrapped : originalRead(file, ...args); guarded = load('proxy-test', {
  'next/server': { NextResponse: { next: () => response('next'), json: (_, opts) => response('json', opts.status), redirect: url => response('redirect', 307, String(url)) } },
  '@supabase/ssr': { createServerClient: () => ({ auth: { getUser: async () => ({ data: { user } }), getClaims: async () => ({ data: { claims: { aal } }, error: claimsError }) } }) }, './lib/mfa': policy,
}); } finally { fs.readFileSync = originalRead; }
const request = path => ({ url: 'https://nrcs.example' + path, nextUrl: new URL('https://nrcs.example' + path), headers: new Map(), cookies: { getAll: () => [], set() {} } });
(async () => {
  let result = await guarded.proxy(request('/dashboard')); assert.equal(result.kind, 'redirect'); assert.match(result.location, /\/auth\/mfa\?next=/);
  assert.equal((await guarded.proxy(request('/api/editorial/story'))).status, 403);
  assert.equal((await guarded.proxy(request('/account/security'))).kind, 'next');
  assert.equal((await guarded.proxy(request('/auth/mfa'))).kind, 'next');
  claimsError = Error('Cannot verify claims'); assert.equal((await guarded.proxy(request('/api/editorial/story'))).status, 403); claimsError = null;
  aal = 'aal2'; assert.equal((await guarded.proxy(request('/dashboard'))).kind, 'next');
  user = { factors: [] }; aal = 'aal1'; assert.equal((await guarded.proxy(request('/dashboard'))).kind, 'next');
  user = null; assert.equal((await guarded.proxy(request('/api/cron'))).kind, 'next');
  // Exercise component handlers with real state transitions and a fake Auth boundary.
  let states = [], cursor = 0, effects = [], verified = [], currentLevel = 'aal1', invalid = true;
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }), useState: initial => { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; }, useEffect: effect => { if (!effects.length) effects.push(effect); } };
  const client = { auth: { mfa: {
    listFactors: async () => ({ data: { all: verified }, error: null }),
    getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel }, error: null }),
    enroll: async () => ({ data: { id: 'new-factor', totp: { qr_code: 'private-qr', secret: 'private-secret' } }, error: null }),
    challengeAndVerify: async () => { if (invalid) return { error: Error('Invalid authenticator code') }; verified = [{ id: 'new-factor', status: 'verified', factor_type: 'totp' }]; currentLevel = 'aal2'; return { error: null }; },
  } } };
  const ui = load('apps/nrcs/components/NrcsMfa.tsx', { react: React, 'next/link': () => null, '@/lib/browser': { createNrcsBrowserClient: () => client }, '@/lib/mfa': policy }, { React, FormData: class { get() { return '123456'; } }, window: { location: { assign() {} } } }).default;
  const render = () => { cursor = 0; return ui({}); };
  const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...(node.props?.children || []).flat(Infinity).flatMap(nodes)];
  const settle = () => new Promise(resolve => setImmediate(resolve));
  render(); await effects[0](); await settle();
  let tree = render(); let setup = nodes(tree).find(n => n.type === 'button' && n.props.children[0] === 'Set up authenticator'); assert.ok(setup);
  setup.props.onClick(); await settle(); tree = render(); assert.ok(nodes(tree).some(n => n.type === 'img' && n.props.src === 'private-qr'));
  nodes(tree).find(n => n.type === 'form').props.onSubmit({ preventDefault() {}, currentTarget: {} }); await settle(); tree = render();
  assert.ok(nodes(tree).some(n => n.props.role === 'alert' && n.props.children[0] === 'Invalid authenticator code'));
  assert.ok(nodes(tree).some(n => n.type === 'img'), 'Invalid codes retain setup instead of claiming success');
  invalid = false; nodes(tree).find(n => n.type === 'form').props.onSubmit({ preventDefault() {}, currentTarget: {} }); await settle(); tree = render();
  assert.ok(!nodes(tree).some(n => n.type === 'img'), 'Verified setup clears the QR secret');
  assert.ok(nodes(tree).some(n => n.type === 'button' && n.props.children[0] === 'Remove' && n.props.disabled), 'Last authenticator removal is disabled');
  console.log('PASS: safe redirects, enrolled/unenrolled assurance policy, page challenge, API denial, security-page access, fail-closed claim errors, verified access, and unchanged machine requests.');
  console.log('PASS: enrollment QR, invalid-code rejection, successful activation, private QR cleanup and last-factor removal guard.');
})().catch(e => { console.error(e); process.exitCode = 1; });
