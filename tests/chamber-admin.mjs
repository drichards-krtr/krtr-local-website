import test from 'node:test';import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const require=createRequire(new URL('../apps/sales/package.json',import.meta.url));const {PGlite}=require('@electric-sql/pglite');
const id=n=>`62000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function loadTs(file,mocks={}){
 const ts=require('typescript'),module={exports:{}};
 const code=ts.transpileModule(await readFile(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>name in mocks?mocks[name]:require(name),module,module.exports);
 return module.exports;
}
test('CMS real checked saves preserve identity, reject lost updates and scope bypass, and retain retry receipts',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create table districts(district_key text primary key,display_name text);insert into districts values('dlpc','DLPC'),('vs','VS');
 create table events(id uuid primary key,district_key text,status text,nrcs_source_id uuid,title text,description text,body_html text,location_name text,address text,city text,state text,zip text,location text,start_at timestamp,end_at timestamp,image_url text,is_school_sports boolean);
 create type event_classification_kind as enum('sport','activity','type');
 create table event_classification_terms(id uuid primary key,district_key text,kind event_classification_kind,name text,enabled boolean,unique(district_key,kind,name));create table event_classification_assignments(event_id uuid,term_id uuid);`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261118000100_chamber_highlights.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/migrations/20261129165020_chamber_concurrency.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/migrations/20261129172625_chamber_paid_entitlements.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/migrations/20261129174516_chamber_catalog_flags.sql',import.meta.url),'utf8'));
 let a={id:id(1),name:'Same name',city:'City',active:true,contact_name:null,contact_email:'private@example.invalid',contact_phone:null,notes:'private'};
 const checked=async(account,coverage,revision,request,allowed=null)=>(await db.query('select save_chamber_account_checked($1,$2,$3,$4,$5) value',[JSON.stringify(account),JSON.stringify(coverage),revision,request,allowed])).rows[0].value;
 // New accounts are not publicly eligible from a raw active flag alone.
 const probe={...a,id:id(99)};await checked(probe,{dlpc:true},null,id(98));
 let initialCatalog=(await db.query('select chamber_public_catalog() value')).rows[0].value;assert.equal(initialCatalog.coverage.find(c=>c.chamber_id===probe.id).active,false);
 await db.query('delete from chamber_admin_mutations where account_id=$1',[probe.id]);
 await db.query('delete from chamber_district_coverage where chamber_id=$1',[probe.id]);
 await db.query('delete from chamber_accounts where id=$1',[probe.id]);
 // The original handoff journey models pre-existing unmanaged coverage.
 await db.exec('alter table chamber_district_coverage alter column sales_managed set default false');
 const first=await checked(a,{dlpc:true,vs:true},null,id(10));assert.equal(first.id,a.id);
 assert.deepEqual(await checked(a,{dlpc:true,vs:true},null,id(10)),first);
 await assert.rejects(checked({...a,name:'Changed retry'},{dlpc:true,vs:true},null,id(10)),/identity/);
 const next=await checked(a,{dlpc:false,vs:true},first.revision,id(11),['dlpc']);
 await assert.rejects(checked(a,{dlpc:true,vs:true},first.revision,id(12)),/changed/);
 await assert.rejects(checked({...a,name:'Cannot rename shared'},{dlpc:false,vs:true},next.revision,id(13),['dlpc']),/Shared account/);
 await assert.rejects(checked(a,{dlpc:false,vs:false},next.revision,id(14),['dlpc']),/Out-of-scope/);
 await assert.rejects(checked(a,{dlpc:false},next.revision,id(15),['dlpc']),/Out-of-scope/);
 await checked({...a,id:id(2)},{dlpc:true},null,id(16),['dlpc']);assert.equal((await db.query('select count(*) from chamber_accounts')).rows[0].count,2);
 await db.query('select save_chamber_account($1,$2)',[JSON.stringify({...a,name:'Legacy NRCS rename'}),JSON.stringify({dlpc:true,vs:true})]);
 await assert.rejects(checked(a,{dlpc:true,vs:true},next.revision,id(17)),/changed/);
 await assert.rejects(checked({...a,id:id(3)},{bad:true},null,id(18)),/foreign key/);assert.equal((await db.query('select count(*) from chamber_accounts')).rows[0].count,2);
 const catalog=(await db.query('select chamber_admin_catalog() value')).rows[0].value;assert.equal(catalog.accounts.length,2);assert.ok(catalog.accounts[0].revision>0);
 // Positive journey: Sales contract/bridge -> actual CMS API -> real SQL -> NRCS
 // catalog/event delivery -> actual public calendar list, grid and detail markup.
 const {chamberSave,chamberRequest}=await import('../apps/sales/lib/chamber-contract.mjs');
 let refreshed=[];
 const service={rpc:async(name,args={})=>{try{return {data:(await db.query(`select ${name}(${Object.keys(args).map((_,i)=>'$'+(i+1)).join(',')}) value`,Object.values(args))).rows[0].value,error:null};}catch(e){return {data:null,error:{code:e.code}};}},from:table=>{
   let columns='*';const query={select(value){columns=value;return query;},order(){return query;},then(resolve,reject){return db.query(`select ${columns} from ${table}`).then(r=>resolve({data:r.rows,error:null}),reject);}};return query;
 }};
 const api=await loadTs('app/api/nrcs/chambers/route.ts',{'next/server':{NextResponse:{json:Response.json}},'@/lib/districts':{isSiteScopeKey:k=>['dlpc','vs'].includes(k)},'@/lib/nrcsPublication':{authorizeNrcsService:r=>r.headers.get('authorization')==='Bearer nrcs-fixture'},'@/lib/publicCache':{invalidatePublicScope:k=>refreshed.push(k)},'@/lib/supabase/admin':{createServiceClient:()=>service}});
 const oldSecret=process.env.CMS_SALES_CHAMBER_API_SECRET;process.env.CMS_SALES_CHAMBER_API_SECRET='s'.repeat(64);
 try{
 const transport=(url,options)=>api[options.method](new Request(url,options));
 const env={SALES_CMS_CHAMBER_API_SECRET:'s'.repeat(64)};
 const owner={owner:true,districts:[]};let sequence=50;
 const save=async(details,coverage)=>{
   const current=await chamberRequest('',{},env,transport);const existing=current.accounts.find(x=>x.id===id(40));
   const body=chamberSave(current,owner,{id:id(40),requestId:id(sequence++),expected:existing?.revision??null,details,coverage});
   return chamberRequest('',{body},env,transport);
 };
 let details={name:'Journey Chamber',city:'City',active:true,contact_email:'never-public@example.invalid',notes:'Private journey notes'};
 await save(details,{dlpc:true,vs:true});assert.deepEqual(refreshed.slice(-2),['dlpc','vs']);
 const nrcsResponse=await api.GET(new Request('https://example.invalid/api/nrcs/chambers?view=catalog',{headers:{authorization:'Bearer nrcs-fixture'}}));
 const nrcsCatalog=await nrcsResponse.json();assert.ok(nrcsCatalog.accounts.some(x=>x.id===id(40)));assert.ok(!JSON.stringify(nrcsCatalog).includes('never-public'));assert.ok(!JSON.stringify(nrcsCatalog).includes('Private journey'));
 const event={id:id(41),district_key:'dlpc',status:'published',title:'Fixture event',start_at:'2035-01-03T12:00:00',chamber_id:id(40),chamber_highlight_type:'chamber_hosted'};
 let projectedId;const publish=async()=>{const r=await db.query('select receive_nrcs_event($1) receipt',[JSON.stringify(event)]);projectedId=r.rows[0].receipt.id;return r;};
 await publish();
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const dates=await loadTs('lib/dates.ts'),events=await loadTs('lib/events.ts'),districts=await loadTs('lib/districts.ts');
 const calendar=await loadTs('components/public/pages/CalendarPage.tsx',{'@/components/public/EventImage':()=>null,'@/components/public/EventDetailsDialog':await loadTs('components/public/EventDetailsDialog.tsx',{'next/navigation':{useRouter:()=>({})},'./PublicInteractions':{trackPublicEvent(){}}}),'@/lib/eventPresentation':await loadTs('lib/eventPresentation.ts'),'@/lib/communityCalendar':await loadTs('lib/communityCalendar.ts'),'@/components/public/SalesPlacement':()=>null,'@/lib/districts':districts,'@/lib/dates':dates,'@/lib/events':events,'@/lib/supabase/public':{createPublicClient:()=>({from:()=>{
   let district='dlpc';const q={select(){return q;},or(){return q;},eq(key,value){if(key==='district_key')district=value;return q;},order(){return q;},gte(){return q;},lt(){return q;},limit(){return q;},range(){return q;},then(resolve,reject){return db.query("select e.*,chamber_event_label(e) as chamber_event_label from events e where district_key=$1 and status='published'",[district]).then(r=>resolve({data:r.rows.map(row=>({...row,start_at:row.start_at?.toISOString().slice(0,19),end_at:row.end_at?.toISOString().slice(0,19)||null})),error:null}),reject);}};return q;
 }})}});
 const render=async(district,view='calendar')=>renderToStaticMarkup(await calendar.default({districtKey:district,searchParams:Promise.resolve({view,week_start:'2034-12-31',selected_event:view==='calendar'?projectedId:undefined})}));
 for(const view of ['list','calendar']){const html=await render('dlpc',view);assert.match(html,/Event Hosted by the Journey Chamber/);assert.match(html,/border-amber-500/);assert.ok(!html.includes('never-public'));assert.ok(!html.includes('Private journey'));if(view==='calendar')assert.match(html,/aria-label="Close event details"/);}
 event.chamber_highlight_type='chamber_member';event.district_key='vs';await publish();assert.match(await render('vs'),/Member of the Journey Chamber/);
 details={...details,name:'Renamed Journey'};await save(details,{dlpc:true,vs:true});assert.match(await render('vs'),/Member of the Renamed Journey/);
 await save(details,{dlpc:true,vs:false});assert.ok(!(await render('vs')).includes('border-amber-500'));
 event.district_key='dlpc';await publish();assert.match(await render('dlpc'),/Member of the Renamed Journey/);
 await save({...details,active:false},{dlpc:true,vs:true});assert.ok(!(await render('dlpc')).includes('border-amber-500'));
 await save(details,{dlpc:true,vs:true});event.chamber_id=null;event.chamber_highlight_type=null;await publish();assert.ok(!(await render('dlpc')).includes('border-amber-500'));
 event.chamber_id=id(40);event.chamber_highlight_type='chamber_member';await publish();
 const future=new Date(Date.now()+3600000).toISOString();
 await db.query('select apply_chamber_entitlement($1,$2,true,$3,$4,10)',[id(40),'dlpc','2020-01-01',future]);assert.match(await render('dlpc'),/border-amber-500/);
 await assert.rejects(db.query('select save_chamber_account($1,$2)',[JSON.stringify({...details,id:id(40)}),JSON.stringify({dlpc:false,vs:true})]),/controlled by Sales/);
 await db.query('select apply_chamber_entitlement($1,$2,true,$3,$4,11)',[id(40),'dlpc','2020-01-01',new Date(Date.now()-1000).toISOString()]);assert.ok(!(await render('dlpc')).includes('border-amber-500'));
 const stale=(await db.query('select apply_chamber_entitlement($1,$2,true,$3,$4,10) value',[id(40),'dlpc','2020-01-01',future])).rows[0].value;assert.ok(stale.stale);assert.ok(!(await render('dlpc')).includes('border-amber-500'));

 }finally{if(oldSecret===undefined)delete process.env.CMS_SALES_CHAMBER_API_SECRET;else process.env.CMS_SALES_CHAMBER_API_SECRET=oldSecret;}
 await db.exec('set role anon');await assert.rejects(db.query('select chamber_admin_catalog()'),/permission denied/);await assert.rejects(db.query('select * from chamber_admin_mutations'),/permission denied/);
 }finally{await db.close();}
});
test('CMS API validates Sales checked contract, preserves NRCS legacy writes, and refreshes root/DLPC scopes',async()=>{
 const ts=require('typescript'),source=await readFile(new URL('../app/api/nrcs/chambers/route.ts',import.meta.url),'utf8');let calls=[],invalidated=[],error=null;
 const module={exports:{}};const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>({'next/server':{NextResponse:{json:Response.json}},'@/lib/districts':{isSiteScopeKey:k=>['dlpc','vs'].includes(k)},'@/lib/nrcsPublication':{authorizeNrcsService:r=>r.headers.get('authorization')==='Bearer nrcs'},'@/lib/publicCache':{invalidatePublicScope:k=>invalidated.push(k)},'@/lib/supabase/admin':{createServiceClient:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:name==='chamber_admin_catalog'?{accounts:[],coverage:[],districts:[]}:{id:id(1),affected_districts:['dlpc','vs']},error};}})}}[name]||require(name)),module,module.exports);
 process.env.CMS_SALES_CHAMBER_API_SECRET='sales';process.env.NRCS_CHAMBER_ADMIN_ENABLED='true';
 try{
 const body={account:{id:id(1),name:'Chamber',city:'City',active:true},coverage:{dlpc:true},expected_revision:null,request_id:id(11),allowed_districts:['dlpc']};
 const post=(token,data=body)=>module.exports.POST(new Request('https://example.invalid/api/nrcs/chambers',{method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify(data)}));
 assert.equal((await post('bad')).status,401);assert.equal(calls.length,0);
 assert.equal((await post('sales',{...body,request_id:null})).status,400);
 assert.equal((await post('sales')).status,200);assert.equal(calls.at(-1).name,'save_chamber_account_checked');assert.deepEqual(invalidated,['dlpc','vs']);
 assert.equal((await post('nrcs')).status,200);assert.equal(calls.at(-1).name,'save_chamber_account');
 error={code:'40001'};assert.equal((await post('sales')).status,409);error=null;
 assert.equal((await module.exports.GET(new Request('https://example.invalid/api/nrcs/chambers',{headers:{authorization:'Bearer sales'}}))).status,200);assert.equal(calls.at(-1).name,'chamber_admin_catalog');
 }finally{delete process.env.CMS_SALES_CHAMBER_API_SECRET;delete process.env.NRCS_CHAMBER_ADMIN_ENABLED;}
});
