const assert = require('node:assert/strict'), fs = require('node:fs');
const { createClient } = require('../apps/nrcs/node_modules/@supabase/supabase-js');
const totp = require('./official-alerts-staging-totp.cjs');
const env = {};
for (const line of fs.readFileSync('.vercel/nrcs-mfa-release/.vercel/mfa-preview.env.local', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].startsWith('"') ? JSON.parse(m[2]) : m[2];
}
assert.equal(new URL(env.NEXT_PUBLIC_NRCS_SUPABASE_URL).hostname, 'vamcuawytekcczntilgz.supabase.co');
const origin = 'https://krtr-official-alerts-staging-nrcs-qbgdeutfj.vercel.app';
const db = createClient(env.NEXT_PUBLIC_NRCS_SUPABASE_URL, env.NEXT_PUBLIC_NRCS_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
function cookie(session) { return 'sb-vamcuawytekcczntilgz-auth-token=base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'); }
function request(path, session, bearer = false) { return fetch(origin + path, { redirect: 'manual', headers: { 'x-vercel-trusted-oidc-idp-token': env.VERCEL_OIDC_TOKEN, ...(session ? bearer ? { Authorization: 'Bearer ' + session.access_token } : { Cookie: cookie(session) } : {}) } }); }
(async () => {
  const anonymous = await request('/account/security'); assert.equal(anonymous.status, 307); assert.match(anonymous.headers.get('location'), /\/login$/);
  const { data: signed, error: signError } = await db.auth.signInWithPassword({ email: 'standalone-mfa-acceptance@example.invalid', password: 'Disposable-MFA-only-20261205!q9' }); assert.ifError(signError);
  const page = await request('/account/security', signed.session); assert.equal(page.status, 200); assert.match(await page.text(), /Account security/);
  const { data: factor, error: enrollError } = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Disposable standalone MFA acceptance' }); assert.ifError(enrollError);
  const bad = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: 'not-a-code' }); assert.ok(bad.error);
  const good = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }); assert.ifError(good.error);
  await db.auth.signOut();
  const fresh = await db.auth.signInWithPassword({ email: 'standalone-mfa-acceptance@example.invalid', password: 'Disposable-MFA-only-20261205!q9' }); assert.ifError(fresh.error);
  const blockedPage = await request('/dashboard', fresh.data.session); assert.equal(blockedPage.status, 307); assert.match(blockedPage.headers.get('location'), /\/auth\/mfa/);
  for (const bearer of [false, true]) { const blocked = await request('/api/publications', fresh.data.session, bearer); assert.equal(blocked.status, 403); assert.equal((await blocked.json()).code, 'mfa_required'); }
  assert.equal((await request('/account/security', fresh.data.session)).status, 200);
  const verified = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }); assert.ifError(verified.error);
  const { data: elevated } = await db.auth.getSession();
  const accepted = await request('/account/security', elevated.session); assert.equal(accepted.status, 200);
  const allowed = await request('/api/publications', elevated.session); assert.notEqual((await allowed.clone().json().catch(() => ({}))).code, 'mfa_required');
  await db.auth.signOut();
  console.log('PASS: real isolated Auth enrollment, rejected invalid code, verified TOTP, fresh password sign-in, hosted page challenge, cookie/bearer API denial, security-page access and AAL2 passage. No email sent.');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
