import {after} from 'next/server';
import {createNrcsServerClient} from '@/lib/server';
import {officialAlertsEnabled,processOfficialAlertOutbox,officialAlertBridgeHeaders} from '@/lib/officialAlerts';
import {createHash,randomBytes} from 'node:crypto';
import {createNrcsServiceClient} from '@/lib/server';
import {getNrcsCmsApiEnv,getNrcsSiteUrl} from '@/lib/env';

export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request) {
  if(!officialAlertsEnabled()) return new Response(null,{status:404,headers});
  const db=await createNrcsServerClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) return Response.json({error:'Sign in to continue.'},{status:401,headers});
  const params=new URL(request.url).searchParams,offset=Number(params.get('offset')||0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return new Response(null,{status:400,headers});
  const {data,error}=await db.rpc('official_alert_context',{p_offset:offset});
  if(error) return Response.json({error:'Your account needs an active, classified Official Alerts assignment. Contact KRTR Local.'},{status:403,headers});
  if(params.has('notificationsOnly'))return Response.json(data.notifications,{headers});
  const metricsFor=params.get('metricsFor');if(metricsFor){
    if(!data.mfa||data.actorKind!=='human'||!(data.permissions?.['alerts.diagnostics']>0))return new Response(null,{status:403,headers});
    const access=await db.from('official_alert_records').select('id').eq('id',metricsFor).maybeSingle();if(access.error||!access.data)return new Response(null,{status:403,headers});
    const config=getNrcsCmsApiEnv();if(!config||!process.env.OFFICIAL_ALERTS_BRIDGE_SECRET)return Response.json({error:'Delivery diagnostics unavailable.'},{status:503,headers});
    const response=await fetch(config.baseUrl+'/api/nrcs/official-alerts?'+new URLSearchParams({metricsFor}),{headers:await officialAlertBridgeHeaders(process.env.OFFICIAL_ALERTS_BRIDGE_SECRET),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});return Response.json(await response.json(),{status:response.status,headers});
  }
  const historyFor=params.get('historyFor');
  if(historyFor){const {data:history,error:historyError}=await db.rpc('official_alert_history',{p_id:historyFor,p_offset:offset});return Response.json(history||[],{status:historyError?403:200,headers});}
  const reviewFor=new URL(request.url).searchParams.get('reviewFor');
  if(reviewFor){
    if(!data.mfa||data.actorKind!=='human'||!(data.permissions?.['alerts.review']>0))return new Response(null,{status:403,headers});
    const candidate=await db.from('official_alert_records').select('id,organization_id,proposed').eq('id',reviewFor).maybeSingle();const record=candidate.data;const organization=record&&data.organizations.find((o:{id:string})=>o.id===record.organization_id);
    const config=getNrcsCmsApiEnv();if(!record||!organization||!config||!process.env.OFFICIAL_ALERTS_BRIDGE_SECRET)return Response.json({error:'Event review unavailable.'},{status:503,headers});
    const search=new URL(request.url).searchParams.get('search')||record.proposed?.headline||'';
    const response=await fetch(config.baseUrl+'/api/nrcs/official-alerts?'+new URLSearchParams({district:organization.district_key,search}),{headers:await officialAlertBridgeHeaders(process.env.OFFICIAL_ALERTS_BRIDGE_SECRET),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
    return Response.json(await response.json(),{status:response.status,headers});
  }
  return Response.json(data,{headers});
}
export async function POST(request:Request) {
  if(!officialAlertsEnabled()) return new Response(null,{status:404,headers});
  if(request.headers.get('origin')!==new URL(request.url).origin) return Response.json({error:'Request origin denied.'},{status:403,headers});
  try {
    const raw=await request.text();if(Buffer.byteLength(raw)>40000) return Response.json({error:'Request too large.'},{status:413,headers});
    const body=JSON.parse(raw);
    if(!body||!['alert','admin','invitation'].includes(body.kind)||typeof body.action!=='string'||!body.data||Array.isArray(body.data)) throw new Error('Invalid request.');
    const db=await createNrcsServerClient();const {data:{user}}=await db.auth.getUser();
    if(!user) return Response.json({error:'Sign in to continue.'},{status:401,headers});
    if(body.kind==='invitation'){
      if(body.action!=='accept'||typeof body.data.token!=='string')throw new Error('Invalid invitation.');
      const {error}=await db.rpc('official_alert_accept_invitation',{p_hash:createHash('sha256').update(body.data.token).digest('hex')});
      if(error)return Response.json({error:error.message},{status:403,headers});return Response.json({ok:true},{headers});
    }
    let invitationToken:string|undefined;
    if(body.kind==='admin'&&body.action==='invite'){
      if(process.env.OFFICIAL_ALERTS_INVITATIONS_ENABLED!=='true')return new Response(null,{status:404,headers});
      invitationToken=randomBytes(32).toString('base64url');body.data.tokenHash=createHash('sha256').update(invitationToken).digest('hex');
    }
    const {data,error}=await db.rpc(body.kind==='admin'?'official_alert_admin':'official_alert_action',{p_action:body.action,p:body.data});
    if(error) return Response.json({error:error.message},{status:/changed|reload/.test(error.message)?409:403,headers});
    if(invitationToken){
      const invitationOrigin=new URL(getNrcsSiteUrl());
      if(invitationOrigin.protocol!=='https:'&&!(process.env.NODE_ENV!=='production'&&['localhost','127.0.0.1'].includes(invitationOrigin.hostname)))return Response.json({error:'Configure the canonical secure NRCS origin before sending invitations.'},{status:503,headers});
      const service=createNrcsServiceClient();const email=String(body.data.email).trim().toLowerCase();
      const {data:link,error:linkError}=await service.auth.admin.generateLink({type:'magiclink',email});
      if(linkError||!link.properties?.hashed_token||!process.env.RESEND_API_KEY)return Response.json({error:'Invitation recorded, but account email preparation failed. No invitation was sent.'},{status:503,headers});
      const url=new URL('/official-alerts/invite',invitationOrigin.origin);url.searchParams.set('token',invitationToken);url.searchParams.set('token_hash',link.properties.hashed_token);
      const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'official-invitation/'+body.data.tokenHash},body:JSON.stringify({from:'KRTR Local Alerts <alerts@krtrlocal.tv>',to:[email],subject:'Your organization’s KRTR Local Official Alerts invitation',text:'You have been invited to manage official information for your organization. Use this private link to accept your invitation and set up multifactor authentication:\n\n'+url.href+'\n\nDo not forward this private link. If it has expired, request another invitation from your organization manager.'}),signal:AbortSignal.timeout(10000)});
      if(!sent.ok)return Response.json({error:'Invitation recorded, but the email provider did not confirm delivery. Administrator attention required.'},{status:503,headers});
    }
    after(async()=>{try{await processOfficialAlertOutbox();}catch{console.error('Official Alerts website delivery needs attention.');}});
    return Response.json({...data,websiteDelivery:'queued'},{headers});
  } catch {return Response.json({error:'Could not process this request.'},{status:400,headers});}
}
