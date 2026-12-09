'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createNrcsBrowserClient } from '@/lib/browser';
import { safeNrcsNext } from '@/lib/mfa';

type Factor = { id: string; friendly_name?: string; factor_type: string; status: string };
const field = 'rounded border border-neutral-400 p-2';

export default function NrcsMfa({ challenge = false, next = '/dashboard' }: { challenge?: boolean; next?: string }) {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [selected, setSelected] = useState('');
  const [pending, setPending] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [aal2, setAal2] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function load() {
    const db = createNrcsBrowserClient();
    const [{ data, error: listError }, { data: level, error: levelError }] = await Promise.all([db.auth.mfa.listFactors(), db.auth.mfa.getAuthenticatorAssuranceLevel()]);
    if (listError || levelError) throw listError || levelError;
    const verified = data.all.filter(f => f.status === 'verified');
    setFactors(verified); setSelected(current => verified.some(f => f.id === current) ? current : verified.find(f => f.factor_type === 'totp')?.id || '');
    setAal2(level.currentLevel === 'aal2'); setReady(true);
    if (challenge && (level.currentLevel === 'aal2' || !verified.length)) window.location.assign(safeNrcsNext(next));
  }
  useEffect(() => { void load().catch(e => setError(e.message)); }, []); // Initial account state only; subsequent mutations explicitly reload it.
  async function perform(action: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not complete this request. Please try again.'); } finally { setBusy(false); }
  }
  async function enroll() {
    const { data, error } = await createNrcsBrowserClient().auth.mfa.enroll({ factorType: 'totp', friendlyName: 'NRCS authenticator ' + new Date().toISOString() });
    if (error) throw error;
    setPending({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  return <section className="grid gap-4">
    {!ready && !error && <p role="status">Loading account security…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {message && <p role="status">{message}</p>}
    {ready && <>
      {!challenge && <><p>{factors.length ? `MFA enabled · ${factors.length} verified authenticator(s).` : 'MFA is not enabled. Add an authenticator to protect your account.'}</p><p>Use an authenticator app to scan the QR code, then enter its six-digit code. Keep the setup key private.</p></>}
      {factors.length > 0 && !aal2 && !pending && <form className="grid gap-3" onSubmit={event => { event.preventDefault(); const code = String(new FormData(event.currentTarget).get('code')); void perform(async () => {
        const { error } = await createNrcsBrowserClient().auth.mfa.challengeAndVerify({ factorId: selected, code }); if (error) throw error;
        await load(); setMessage('Authenticator verified.');
      }); }}>
        <label className="grid gap-1">Authenticator<select className={field} value={selected} onChange={event => setSelected(event.target.value)}>{factors.filter(f => f.factor_type === 'totp').map(f => <option key={f.id} value={f.id}>{f.friendly_name || 'Authenticator'}</option>)}</select></label>
        <label className="grid gap-1">Authenticator code<input name="code" className={field} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
        <button disabled={busy || !selected} className={field}>{busy ? 'Verifying…' : 'Verify authenticator'}</button>
      </form>}
      {!challenge && !pending && (!factors.length || aal2) && <button disabled={busy} className={field} onClick={() => void perform(enroll)}>{factors.length ? 'Add a backup authenticator' : 'Set up authenticator'}</button>}
      {pending && <form className="grid gap-3" onSubmit={event => { event.preventDefault(); const code = String(new FormData(event.currentTarget).get('code')); void perform(async () => {
        const { error } = await createNrcsBrowserClient().auth.mfa.challengeAndVerify({ factorId: pending.id, code }); if (error) throw error;
        setPending(null); await load(); setMessage('MFA enabled. Sign out and sign back in to check your authenticator sign-in.');
      }); }}>
        <img src={pending.qr} alt="Scan this private QR code in your authenticator app" width={240} height={240} />
        <details><summary>Enter setup key manually</summary><p className="break-all font-mono">{pending.secret}</p></details>
        <label className="grid gap-1">Authenticator code<input name="code" className={field} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
        <button disabled={busy} className={field}>Verify and enable authenticator</button>
        <button type="button" disabled={busy} className={field} onClick={() => void perform(async () => { const { error } = await createNrcsBrowserClient().auth.mfa.unenroll({ factorId: pending.id }); if (error) throw error; setPending(null); })}>Cancel setup</button>
      </form>}
      {!challenge && <><h2 className="text-lg font-semibold">Recovery</h2><p>This setup does not issue recovery codes. Add a separate backup authenticator before replacing or losing your primary device. If all authenticators are lost, account recovery requires a privately verified request to the KRTR system administrator; password or Google sign-in alone cannot bypass MFA.</p>
        {aal2 && factors.map(f => <div key={f.id} className="flex flex-wrap items-center gap-3"><span>{f.friendly_name || 'Authenticator'}</span><button disabled={busy || factors.length < 2} className={field} onClick={() => { if (window.confirm('Remove this authenticator? Confirm you can use the remaining authenticator first.')) void perform(async () => { const { error } = await createNrcsBrowserClient().auth.mfa.unenroll({ factorId: f.id }); if (error) throw error; await load(); setMessage('Authenticator removed.'); }); }}>Remove</button></div>)}
        <p>The last verified authenticator cannot be removed here.</p><Link className="underline" href="/dashboard">Return to NRCS</Link></>}
    </>}
    <button className={field} disabled={busy} onClick={() => void perform(async () => { const { error } = await createNrcsBrowserClient().auth.signOut(); if (error) throw error; window.location.assign('/login'); })}>Sign out</button>
  </section>;
}
