import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';

// Synthetic accounts only. Never point this harness at a production project.
const path='.codex-alert-acceptance-release.json';
const config=JSON.parse(readFileSync(path,'utf8'));
assert.equal(config.project,process.env.OFFICIAL_ALERTS_ACCEPTANCE_PROJECT,'Explicit acceptance branch required');
assert.ok(!['cwbgxwlulezkyjmdoccf','ewvmrjohrjsoyqogeowv','vhmvhfhzklqrtaowiqkh'].includes(config.project),'Production is forbidden');
const key=config.publishableKey;assert.ok(key);
const clients=new Map();
async function client(kind){
 const c=createClient(`https://${config.project}.supabase.co`,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {error}=await c.auth.signInWithPassword({email:`${kind}@alerts-acceptance.invalid`,password:config.password});
 assert.ifError(error);clients.set(kind,c);return c;
}
function totp(secret){
 let bits='';for(const c of secret.toUpperCase().replace(/=+$/,''))bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0');
 const bytes=[];for(let i=0;i+8<=bits.length;i+=8)bytes.push(parseInt(bits.slice(i,i+8),2));
 const count=Buffer.alloc(8);count.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',Buffer.from(bytes)).update(count).digest(),offset=h.at(-1)&15;
 return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
async function mfa(c){
 const {data:enrolled,error}=await c.auth.mfa.enroll({factorType:'totp',friendlyName:'Acceptance only'});assert.ifError(error);
 const verified=await c.auth.mfa.challengeAndVerify({factorId:enrolled.id,code:totp(enrolled.totp.secret)});assert.ifError(verified.error);
 const context=await c.rpc('official_alert_context');assert.ifError(context.error);assert.equal(context.data.mfa,true);
}
const human=await client('human'),ai=await client('ai'),external=await client('external');
let context=await human.rpc('official_alert_context');assert.ifError(context.error);assert.equal(context.data.mfa,false);
let denied=await human.rpc('official_alert_admin',{p_action:'settings',p: {enabled:true}});
// Discovering a bad argument name is a test failure, not an authorization pass.
assert.ok(denied.error);assert.match(denied.error.message,/MFA|human/i);
await mfa(human);await mfa(external);
context=await ai.rpc('official_alert_context');assert.ifError(context.error);assert.equal(context.data.actorKind,'ai');assert.equal(context.data.mfa,false);
const write=await ai.rpc('official_alert_action',{p_action:'save',p:{}});assert.ok(write.error);assert.match(write.error.message,/human/i);
const legacy=await ai.rpc('nrcs_has_role',{required_role:'admin'});assert.ifError(legacy.error);assert.equal(legacy.data,false);
for(const [kind,c] of clients){const session=await c.auth.getSession();config[`${kind}Session`]=session.data.session;}
writeFileSync(path,JSON.stringify(config));
console.log('PASS: isolated Supabase password sign-in, real TOTP enrollment/challenge, stored-session AAL2 enforcement, AAL1 mutation denial and AI read-only/legacy Admin denial. No email provider called.');
