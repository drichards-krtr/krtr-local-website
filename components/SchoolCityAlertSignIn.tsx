'use client';
import {useState} from 'react';
/** Reuses the existing consumer account API; no separate auth or paid enrollment. */
export default function SchoolCityAlertSignIn(){
 const [email,setEmail]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <form className="grid gap-4" onSubmit={event=>{event.preventDefault();const code=String(new FormData(event.currentTarget).get('code')||'');setBusy(true);setError('');void fetch('/api/mykrtr/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:sent?'verify':'code',email,...(sent?{code}:{})})}).then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error||'Sign-in unavailable.');if(sent)window.location.reload();else setSent(true);}).catch(error=>setError(error.message)).finally(()=>setBusy(false));}}>
 <label>Email address<input type="email" required autoComplete="email" value={email} onChange={event=>{setEmail(event.target.value);setSent(false);}} className="block w-full rounded border p-2"/></label>{sent&&<label>Email verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required className="block w-full rounded border p-2"/></label>}{error&&<p role="alert">{error}</p>}<button disabled={busy} className="rounded bg-krtrNavy p-3 text-white">{sent?'Verify email':'Email me a sign-in code'}</button>
 </form>;
}
