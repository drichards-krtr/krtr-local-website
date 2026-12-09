'use client';
import {useState} from 'react';
import {createNrcsBrowserClient} from '@/lib/browser';
export default function OfficialAlertInvite(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 return <form className="mt-4 grid gap-4" onSubmit={event=>{event.preventDefault();const password=String(new FormData(event.currentTarget).get('password'));setBusy(true);void(async()=>{try{
  const params=new URLSearchParams(window.location.search),token=params.get('token'),hash=params.get('token_hash');if(!token||!hash)throw Error('Invalid invitation link.');
  const db=createNrcsBrowserClient();const verified=await db.auth.verifyOtp({token_hash:hash,type:'magiclink'});if(verified.error)throw verified.error;
  const response=await fetch('/api/official-alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'invitation',action:'accept',data:{token}})});const result=await response.json();if(!response.ok)throw Error(result.error||'Invitation could not be accepted.');
  const updated=await db.auth.updateUser({password});if(updated.error)throw updated.error;
  window.history.replaceState(null,'','/official-alerts');window.location.replace('/official-alerts');
 }catch(error){setMessage(error instanceof Error?error.message:'Invitation unavailable.');}finally{setBusy(false);}})();}}>
 <p>Choose an individual account password. You’ll set up an authenticator before publishing.</p><label>Password<input name="password" type="password" autoComplete="new-password" required minLength={12} className="block w-full rounded border p-2"/></label>{message&&<p role="alert">{message}</p>}<button disabled={busy} className="rounded bg-neutral-900 p-3 text-white">Accept invitation</button>
 </form>;
}
