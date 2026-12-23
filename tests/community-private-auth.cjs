const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(file, mocks) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(name => name in mocks ? mocks[name] : require(name), module, module.exports);
  return module.exports;
}
(async () => {
  const originalInvites = process.env.MYKRTR_INVITED_EMAILS, originalKey = process.env.RESEND_API_KEY, originalFetch = global.fetch;
  try {
    process.env.MYKRTR_INVITED_EMAILS = ' invited@example.invalid ';
    process.env.RESEND_API_KEY = 'fixture-key';
    let member = false, generated = 0, verified = 0, sent = 0, metadata = null;
    const admin = {
      rpc: async () => ({ data: true }),
      auth: { admin: {
        listUsers: async () => ({ data: { users: [{ id: 'existing-user', email: 'existing@example.invalid' }] } }),
        generateLink: async () => { generated++; return { data: { properties: { email_otp: '123456' }, user: { id: 'invited-user', app_metadata: { retained: true } } } }; },
        updateUserById: async (id, values) => { metadata = values.app_metadata; return { data: { id } }; },
      } },
      from: table => ({ select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: member ? { id: 'existing-member' } : null }; }, async single() { assert.equal(table, 'mykrtr_settings'); return { data: { from_email: 'fixture@example.invalid' } }; } }),
    };
    const access = load('lib/mykrtr/privateAccess.ts', { 'server-only': {}, '@/lib/supabase/admin': { createServiceClient: () => admin } });
    assert.equal(await access.emailHasPrivateAccess('unknown@example.invalid'), false);
    assert.equal(await access.emailHasPrivateAccess('existing@example.invalid'), false, 'An unrelated existing Auth account is not a participant');
    member = true;
    assert.equal(await access.emailHasPrivateAccess('existing@example.invalid'), true);
    assert.equal(await access.emailHasPrivateAccess('invited@example.invalid'), true);
    const auth = load('app/api/mykrtr/auth/route.ts', {
      '@/lib/mykrtr/privateAccess': access,
      '@/lib/mykrtr/emailLayout': { emailFrame: () => '<p>Fixture</p>' },
      '@/lib/mykrtr/server': { memberOrigin: () => 'https://example.invalid', sameOrigin: request => { if (request.headers.get('origin') !== new URL(request.url).origin) throw Error(); }, memberClient: async () => ({ auth: { verifyOtp: async () => { verified++; return {}; }, signOut: async () => ({}) } }) },
      '@/lib/supabase/admin': { createServiceClient: () => admin },
      'next/server': { NextResponse: { json: Response.json } },
    });
    global.fetch = async () => { sent++; return Response.json({ id: 'fixture-email' }); };
    const post = (email, action = 'code', origin = 'https://example.invalid') => auth.POST(new Request('https://example.invalid/api/mykrtr/auth', { method: 'POST', headers: { origin }, body: JSON.stringify({ email, action, code: '123456' }) }));
    assert.equal((await post('unknown@example.invalid')).status, 403);
    assert.equal((await post('unknown@example.invalid', 'verify')).status, 403);
    assert.equal(generated, 0); assert.equal(verified, 0); assert.equal(sent, 0);
    assert.equal((await post('existing@example.invalid')).status, 200);
    assert.equal(generated, 1); assert.equal(metadata, null, 'Existing participants are not reinvited');
    assert.equal((await post('invited@example.invalid')).status, 200);
    assert.deepEqual(metadata, { retained: true, mykrtr_invited: true });
    assert.equal((await post('invited@example.invalid', 'verify')).status, 200); assert.equal(verified, 1);
    assert.equal((await post('invited@example.invalid', 'code', 'https://unrelated.invalid')).status, 503);
    assert.equal(generated, 2, 'Cross-origin request never creates a link');
    console.log('PASS: sign-in rejects uninvited new and unrelated Auth users before account creation or OTP verification, retains existing participants, marks explicit invitations without overwriting metadata, and preserves origin checks.');
  } finally {
    global.fetch = originalFetch;
    if (originalInvites === undefined) delete process.env.MYKRTR_INVITED_EMAILS; else process.env.MYKRTR_INVITED_EMAILS = originalInvites;
    if (originalKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = originalKey;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
