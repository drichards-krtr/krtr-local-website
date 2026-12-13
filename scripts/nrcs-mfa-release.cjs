// Assemble MFA changes on the verified live deployment source, never the mixed checkout.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const base = path.resolve('.vercel/nrcs-mfa-production-baseline');
const target = path.resolve('.vercel/nrcs-mfa-release');
if (fs.existsSync(target)) throw Error('Release directory already exists; use a new reviewed snapshot instead of overwriting it.');
const patched = JSON.parse(fs.readFileSync('.vercel/nrcs-mfa-lock-refresh/package.json'));
if (patched.dependencies.next !== '16.4.6' || patched.dependencies['sanitize-html'] !== '2.18.2' || patched.dependencies.sharp !== '0.35.6') throw Error('Missing reviewed security dependency set');
const files = JSON.parse(fs.readFileSync('.vercel/nrcs-mfa-production-source.json'));
for (const file of files) {
  const relative = file.path.slice(4), bytes = fs.readFileSync(path.join(base, relative));
  if (crypto.createHash('sha1').update(bytes).digest('hex') !== file.uid) throw Error('Baseline mismatch: ' + relative);
  const dest = path.join(target, relative); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, bytes);
}
const overlay = ['lib/mfa.ts', 'components/NrcsMfa.tsx', 'app/account/security/page.tsx', 'app/auth/mfa/page.tsx', 'components/NrcsLoginForm.tsx', 'app/api/auth/callback/route.ts', 'proxy.ts'];
for (const name of overlay) {
  const relative = 'apps/nrcs/' + name, dest = path.join(target, relative);
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(relative, dest);
}
function edit(relative, before, after) {
  const file = path.join(target, relative); let source = fs.readFileSync(file, 'utf8');
  if (source.split(before).length !== 2) throw Error('Expected exactly one baseline anchor: ' + relative);
  fs.writeFileSync(file, source.replace(before, after));
}
edit('apps/nrcs/components/NrcsShell.tsx', 'const NAV_ITEMS = [', 'const NAV_ITEMS = [\n  { label: "Account Security", href: "/account/security" },');
edit('apps/nrcs/lib/auth.ts', 'export async function getCurrentNrcsStaff()', "import { needsNrcsMfa } from './mfa';\n\nexport async function getCurrentNrcsStaff()");
edit('apps/nrcs/lib/auth.ts', '  const { data: profile, error } = await supabase', "  const { data: claims, error: claimsError } = await supabase.auth.getClaims();\n  if (needsNrcsMfa(user, claimsError ? null : claims?.claims.aal as string | undefined)) return null;\n\n  const { data: profile, error } = await supabase");
for (const name of ['package.json', 'package-lock.json']) fs.copyFileSync('.vercel/nrcs-mfa-lock-refresh/' + name, path.join(target, 'apps/nrcs', name));
const manifest = { baselineDeployment: 'dpl_E6gddVdd6Q7fw1ohioNgnSCHg6wj', sourceCount: files.length, changes: [] };
const changed = [...overlay.map(n => 'apps/nrcs/' + n), 'apps/nrcs/components/NrcsShell.tsx', 'apps/nrcs/lib/auth.ts', 'apps/nrcs/package.json', 'apps/nrcs/package-lock.json'];
for (const relative of changed) manifest.changes.push({ path: relative, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(target, relative))).digest('hex') });
fs.writeFileSync('.vercel/nrcs-mfa-release-manifest.json', JSON.stringify(manifest, null, 2));
for (const relative of ['apps/nrcs/lib/auth.ts', 'apps/nrcs/components/NrcsShell.tsx']) if (/nrcs_actor_identities|Official Alerts/.test(fs.readFileSync(path.join(target, relative), 'utf8'))) throw Error('Unexpected alert authority or navigation: ' + relative);
console.log(JSON.stringify(manifest, null, 2));
