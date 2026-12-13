const fs=require('node:fs'),assert=require('node:assert/strict');
const {createClient}=require('../apps/nrcs/node_modules/@supabase/supabase-js');const totp=require('./official-alerts-staging-totp.cjs');
const file='.vercel/nrcs-permission-fixtures.json',fixture=JSON.parse(fs.readFileSync(file));assert.equal(fixture.project,'vamcuawytekcczntilgz');
const persist=()=>fs.writeFileSync(file,JSON.stringify(fixture));
async function login(u){const db=createClient('https://'+fixture.project+'.supabase.co',fixture.publishableKey,{auth:{persistSession:false,autoRefreshToken:false}});const signed=await db.auth.signInWithPassword({email:u.email,password:fixture.password});assert.ifError(signed.error);
 if(u.kind==='human'){
  let factor=u.factor;if(!factor){const enrolled=await db.auth.mfa.enroll({factorType:'totp',friendlyName:'Synthetic permissions acceptance'});assert.ifError(enrolled.error);factor={id:enrolled.data.id,secret:enrolled.data.totp.secret};u.factor=factor;persist();}
  const verified=await db.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.secret)});assert.ifError(verified.error);
 }
 u.session=(await db.auth.getSession()).data.session;persist();return db;
}
async function state(db,id){const r=await db.rpc('nrcs_user_permission_state',{p_target:id});assert.ifError(r.error);return r.data;}
function account(s,overrides=s.config.overrides){return {displayName:s.profile.display_name||'',role:s.profile.role,kind:s.identity.kind,active:s.profile.active,enabled:s.identity.enabled,districtKeys:s.assignedDistricts,overrides,reason:'Isolated granular permissions acceptance'};}
async function save(db,s,p){const r=await db.rpc('nrcs_manage_user',{p_target:s.profile.id,p_expected:s.config.revision,p});assert.ifError(r.error);return state(db,s.profile.id);}
(async()=>{
 const [owner,writer,admin,ai]=await Promise.all(fixture.users.map(login));const [o,w,a,bot]=fixture.users;
 let ownerState=await state(owner,o.id),writerState=await state(owner,w.id);
 assert.ok(ownerState.fullAdmins>=1);
 for(const p of [{...account(ownerState),active:false},{...account(ownerState),role:'contributor'},{...account(ownerState),kind:'ai'},{...account(ownerState),overrides:{}}]){
  const denied=await owner.rpc('nrcs_manage_user',{p_target:o.id,p_expected:ownerState.config.revision,p});assert.ok(denied.error);assert.match(denied.error.message,/protected owner/i);
 }
 const cannotManage=await writer.rpc('nrcs_user_permission_state',{p_target:o.id});assert.ok(cannotManage.error);
 if(ownerState.fullAdmins===1){const denied=await admin.rpc('nrcs_manage_user',{p_target:o.id,p_expected:ownerState.config.revision,p:{...account(ownerState),active:false}});assert.ok(denied.error);assert.match(denied.error.message,/full.access|at least one/i);}
 writerState=await save(owner,writerState,account(writerState,{'stories.read':2,'stories.edit':2}));assert.equal(writerState.profile.role,'contributor');
 let rootStory=fixture.rootStory;if(!rootStory){const inserted=await owner.from('nrcs_stories').insert({district_key:'dlpc',title:'SYNTHETIC — granular edit acceptance',lifecycle_state:'active',created_by:o.id}).select('id').single();assert.ifError(inserted.error);rootStory=inserted.data.id;fixture.rootStory=rootStory;persist();}
 const edited=await writer.from('nrcs_stories').update({title:'SYNTHETIC — allowed above-role edit'}).eq('id',rootStory).select('id');assert.ifError(edited.error);assert.equal(edited.data.length,1);
 const fresh=await writer.rpc('nrcs_permission_context');assert.ifError(fresh.error);assert.equal(fresh.data.permissions['stories.edit'],2,'Existing session sees changed permissions');
 const stale=await owner.rpc('nrcs_manage_user',{p_target:w.id,p_expected:writerState.config.revision-1,p:account(writerState)});assert.ok(stale.error);assert.match(stale.error.message,/reload|changed/i);
 writerState=await save(owner,writerState,account(writerState,{'stories.read':2,'stories.edit':1}));
 const notOwned=await writer.from('nrcs_stories').update({title:'SHOULD NOT SAVE'}).eq('id',rootStory).select('id');assert.ifError(notOwned.error);assert.equal(notOwned.data.length,0);
 writerState=await save(owner,writerState,account(writerState,{'stories.read':0,'stories.edit':0}));
 const hidden=await writer.from('nrcs_stories').select('id').eq('id',rootStory);assert.ifError(hidden.error);assert.equal(hidden.data.length,0);
 const sqlRead=await writer.rpc('nrcs_can_read_story',{requested_story_id:rootStory});assert.ifError(sqlRead.error);assert.equal(sqlRead.data,false);
 const oldRoute=await owner.rpc('official_alert_admin',{p_action:'identity',p:{userId:w.id,kind:'human',enabled:true,grants:['publish_krtr']}});assert.ok(oldRoute.error);assert.match(oldRoute.error.message,/NRCS Users/);
 const aiGrant=await ai.rpc('nrcs_permission_scope',{p_key:'alerts.publish_krtr'});assert.ifError(aiGrant.error);assert.equal(aiGrant.data,0);
 const aiWrite=await ai.rpc('official_alert_action',{p_action:'save',p:{}});assert.ok(aiWrite.error);assert.match(aiWrite.error.message,/human/i);
 const direct=await owner.from('nrcs_actor_identities').update({kind:'ai'}).eq('user_id',o.id);assert.ok(direct.error,'Old/direct table writes must be denied');
 fixture.stageVerified=true;persist();
 console.log('PASS: real Auth/TOTP and same-session permission freshness; owner locks, last full Admin when sole, above-role grants without promotion, own/read restrictions, stale writes, closed old identity endpoint/direct writes, and AI read-only.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
