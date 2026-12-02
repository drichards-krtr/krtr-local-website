import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
const id=n=>`64000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function rpc(db,name,...args){return (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) value`,args)).rows[0].value;}
async function as(db,user,fn){await db.exec('begin;set local role authenticated');try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);const v=await fn();await db.exec('commit');return v;}catch(e){await db.exec('rollback');throw e;}}
test('Additional Terms require exact scoped approval and persist through digital/paper signing',async t=>{
 const db=new PGlite();try{
 const fixture=await readFile(new URL('./finance.test.mjs',import.meta.url),'utf8');await db.exec(fixture.match(/await db.exec\(`(create role[\s\S]*?)`\);/)[1]);
 for(const f of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 const owner=id(1),seller=id(2),manager=id(3),client=id(4),outsider=id(5),producer=id(6);let seq=100;
 for(const user of [owner,seller,manager,client,outsider,producer])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[user,user+'@example.invalid']);await db.exec('update sales_profiles set active=true');await db.query('insert into sales_owner(user_id) values($1)',[owner]);
 await db.query("insert into sales_staff_scopes(user_id,role,district_key) values($1,'salesperson','dlpc'),($2,'district_manager','dlpc'),($3,'production_agent','dlpc')",[seller,manager,producer]);
 await db.exec("insert into sales_districts(district_key,name) values('vs','VS')");
 const act=(name,...args)=>as(db,owner,()=>rpc(db,name,...args));
 for(const district of ['dlpc','vs']){await act('sales_configure_tax',district,'Explicit no tax',0,false,false);await act('sales_configure_test_tax',district,'Test no tax',0,false,false);}
 const org=await act('sales_create_customer','Negotiated terms fixture','dlpc','','','','');
 await db.query('update sales_organizations set salesperson_id=$1 where id=$2',[seller,org]);await db.query("insert into sales_organization_districts(organization_id,district_key) values($1,'vs')",[org]);
 await db.query('insert into sales_organization_members(organization_id,user_id,can_view,can_sign_agreements) values($1,$2,true,true)',[org,client]);
 const lines=[{product_code:'P03',district_key:'dlpc',start_date:'2030-03-04',end_date:'2030-03-17',assets:[]}];
 const words='Provide two studio visits.\nBarter: advertiser supplies event space. <script>literal text</script>';
 let window=0;
 const save=async(text,quote=null,version=null,inputs=undefined,who=seller)=>{
 if(!inputs||inputs===lines){if(quote)inputs=(await db.query('select content from sales_quote_versions where quote_id=$1 order by version desc limit 1',[quote])).rows[0].content.input_lines;
 else {const start=new Date('2030-03-04T00:00:00Z');start.setUTCDate(start.getUTCDate()+28*window++);const end=new Date(start);end.setUTCDate(end.getUTCDate()+13);inputs=[{...lines[0],start_date:start.toISOString().slice(0,10),end_date:end.toISOString().slice(0,10)}];}}
 return as(db,who,()=>rpc(db,'sales_save_quote_with_terms',org,JSON.stringify(inputs),text,quote,version));};
 const review=(quote,version,approve=true,who=manager)=>as(db,who,()=>rpc(db,'sales_review_additional_terms',quote,version,approve,approve?'Reviewed exact negotiated text':'Terms not accepted'));
 let quote;
 await t.test('text is versioned, not interpreted as prices; pending sharing and both signing methods are blocked',async()=>{
 quote=await save(words);const c=(await db.query('select content from sales_quote_versions where quote_id=$1',[quote])).rows[0].content;assert.equal(c.additional_terms,words);assert.equal(c.advertising_cents,5000);
 assert.equal((await db.query('select decision from sales_additional_terms_reviews where quote_id=$1',[quote])).rows[0].decision,'pending');
 await assert.rejects(act('sales_publish_quote',quote,1),/Additional Terms require manager approval/);
 await as(db,client,async()=>{assert.equal((await db.query('select * from sales_quote_versions where quote_id=$1',[quote])).rows.length,0);assert.equal((await db.query('select * from sales_additional_terms_reviews')).rows.length,0);});
 // Simulate a faulty caller attempting to skip the publishing gate.
 await db.query("update sales_quotes set status='sent' where id=$1",[quote]);
 await assert.rejects(as(db,client,()=>rpc(db,'sales_sign_quote',quote,1,id(seq++),'Customer',true)),/Additional Terms require manager approval/);
 const file=org+'/'+owner+'/signed.pdf';await db.query("insert into storage.objects(bucket_id,name) values('sales-agreements',$1)",[file]);const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
 await assert.rejects(act('sales_sign_quote',quote,1,id(seq++),'Paper signer',true,'paper',today,file),/Additional Terms require manager approval/);
 await db.query("update sales_quotes set status='draft' where id=$1",[quote]);
 });
 await t.test('only a full-scope manager/owner may approve; ordinary roles cannot forge decisions',async()=>{
 for(const user of [seller,client,outsider,producer])await assert.rejects(review(quote,1,true,user),/Scoped manager approval/);
 await as(db,seller,async()=>await assert.rejects(db.query("update sales_additional_terms_reviews set decision='approved' where quote_id=$1",[quote]),/permission denied/));
 await review(quote,1);await review(quote,1);await act('sales_publish_quote',quote,1);
 const g=await as(db,client,()=>rpc(db,'sales_sign_quote',quote,1,id(seq++),'Digital signer',true));assert.equal((await db.query('select snapshot from sales_agreements where id=$1',[g])).rows[0].snapshot.additional_terms,words);
 await as(db,client,async()=>{assert.equal((await db.query('select content from sales_quote_versions where quote_id=$1',[quote])).rows[0].content.additional_terms,words);assert.equal((await db.query('select * from sales_additional_terms_reviews')).rows.length,0);});
 });
 await t.test('revisions and legacy save/override paths never reuse an approval for a new baseline',async()=>{
 const q=await save(words);await review(q,1);const input=(await db.query('select content from sales_quote_versions where quote_id=$1',[q])).rows[0].content.input_lines;
 await as(db,seller,()=>rpc(db,'sales_save_quote',org,JSON.stringify(input),q,1));
 const r=(await db.query('select version,decision from sales_additional_terms_reviews where quote_id=$1 order by version',[q])).rows;assert.deepEqual(r.map(x=>x.decision),['approved','pending']);
 assert.equal((await db.query('select content from sales_quote_versions where quote_id=$1 and version=2',[q])).rows[0].content.additional_terms,words);
 await assert.rejects(review(q,1),/changed/);await assert.rejects(act('sales_publish_quote',q,2),/Additional Terms/);
 await review(q,2,false);await assert.rejects(act('sales_publish_quote',q,2),/Additional Terms/);
 await save('Changed barter wording',q,2);await assert.rejects(act('sales_publish_quote',q,3),/Additional Terms/);
 await save('',q,3);assert.equal((await db.query('select decision from sales_additional_terms_reviews where quote_id=$1 and version=3',[q])).rows[0].decision,'superseded');await act('sales_publish_quote',q,4);
 });
 await t.test('partial district management and manager self-approval fail; owner approval is explicit',async()=>{
 const multi=await save(words,null,null,[{...lines[0],start_date:'2035-03-04',end_date:'2035-03-17'},{...lines[0],district_key:'vs',start_date:'2035-03-04',end_date:'2035-03-17'}],owner);await assert.rejects(review(multi,1),/Scoped manager approval/);await assert.rejects(act('sales_publish_quote',multi,1),/Additional Terms/);await review(multi,1,true,owner);await act('sales_publish_quote',multi,1);
 const managerOwn=await save(words,null,null,lines,manager);await assert.rejects(review(managerOwn,1),/self-approve/);await review(managerOwn,1,true,owner);
 });
 await t.test('paper acceptance preserves the exact approved words and private signature evidence',async()=>{
 const q=await save('Barter described in words; standard totals remain as quoted.');await review(q,1);await act('sales_publish_quote',q,1);
 const file=org+'/'+owner+'/paper-'+seq+'.pdf';await db.query("insert into storage.objects(bucket_id,name) values('sales-agreements',$1)",[file]);const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
 const g=await act('sales_sign_quote',q,1,id(seq++),'Paper client',true,'paper',today,file);const c=(await db.query('select snapshot from sales_agreements where id=$1',[g])).rows[0].snapshot;assert.equal(c.additional_terms,'Barter described in words; standard totals remain as quoted.');assert.equal(c.paper_signature_ref,file);
 });
 await t.test('monthly and annual Chamber signing preserve approved Additional Terms',async()=>{
 const opp=(await db.query('select id from sales_opportunities where organization_id=$1 limit 1',[org])).rows[0].id;
 for(const frequency of ['monthly','annual']){
 const chamber=id(seq++);await db.query('insert into sales_chamber_links(chamber_id,organization_id,linked_by) values($1,$2,$3)',[chamber,org,owner]);
 const q=await act('sales_save_quote_with_terms',org,JSON.stringify([{product_code:'CH1',chamber_id:chamber,district_key:'dlpc',billing_frequency:frequency,start_date:'2034-01-01',end_date:'2034-12-31',assets:[]}]),'Negotiated Chamber terms '+frequency,null,null,[],opp);
 await assert.rejects(act('sales_publish_quote',q,1),/Additional Terms/);await review(q,1,true,owner);await act('sales_publish_quote',q,1);
 const g=await as(db,client,()=>rpc(db,'sales_sign_quote',q,1,id(seq++),'Chamber signer',true));assert.equal((await db.query('select snapshot from sales_agreements where id=$1',[g])).rows[0].snapshot.additional_terms,'Negotiated Chamber terms '+frequency);
 assert.equal((await db.query('select count(*) n from sales_invoices where agreement_id=$1',[g])).rows[0].n,frequency==='monthly'?12:1);
 }
 });
 await t.test('length limits, TEST review isolation and anonymous RPC denial',async()=>{
 await assert.rejects(save('x'.repeat(10001)),/10000/);
 const testOrg=await act('sales_create_test_customer','Terms TEST','dlpc','','','','');const q=await act('sales_save_quote_with_terms',testOrg,JSON.stringify(lines),'Test-only negotiated words');assert.ok((await db.query('select is_test from sales_additional_terms_reviews where quote_id=$1',[q])).rows[0].is_test);
 await db.exec('set role anon');await assert.rejects(db.query('select * from sales_additional_terms_reviews'),/permission denied/);await assert.rejects(rpc(db,'sales_save_quote_with_terms',org,JSON.stringify(lines),'Unauthorized'),/permission denied/);
 });
 }finally{await db.close();}
});
test('Additional Terms render as literal multiline text, including in printable agreement composition',async()=>{
 const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const source=await readFile(new URL('../components/AdditionalTerms.tsx',import.meta.url),'utf8');const module={exports:{}};
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','module','exports',js)(require,module,module.exports);
 const words='Extra service\nBarter <script>alert(1)</script> & benefits';const html=renderToStaticMarkup(React.createElement(module.exports.default,{text:words}));
 assert.match(html,/>Additional Terms</);assert.match(html,/white-space:pre-wrap/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>'));assert.ok(html.includes('Extra service\nBarter'));
 assert.equal(renderToStaticMarkup(React.createElement(module.exports.default,{text:''})), '');
 const format=await import('../lib/quote-format.mjs');const agreement={exports:{}};
 const custom={exports:{}};const customSource=await readFile(new URL('../components/CustomWorkTerms.tsx',import.meta.url),'utf8');const customJs=ts.transpileModule(customSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;new Function('require','module','exports',customJs)(name=>name==='./AdditionalTerms'?module.exports:name==='@/lib/quote-format.mjs'?format:require(name),custom,custom.exports);
 const agreementSource=await readFile(new URL('../components/AgreementTerms.tsx',import.meta.url),'utf8');const agreementJs=ts.transpileModule(agreementSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','module','exports',agreementJs)(name=>name==='./CustomWorkTerms'?custom.exports:name==='./AdditionalTerms'?module.exports:name==='@/lib/quote-format.mjs'?format:require(name),agreement,agreement.exports);
 const content={additional_terms:words,lines:[],policy_terms:{},total_cents:10000,advertising_cents:10000,asset_cents:0,tax_cents:0};
 const printed=renderToStaticMarkup(React.createElement(agreement.exports.default,{content}));assert.match(printed,/>Additional Terms</);assert.match(printed,/&lt;script&gt;/);assert.ok(printed.includes('Extra service\nBarter'));
 const customPrinted=renderToStaticMarkup(React.createElement(agreement.exports.default,{content:{...content,custom_work:true,title:'Website services',custom_tax:{label:'No tax'},payment_due_at:'2030-12-01T23:00:00Z',lines:[{line_id:'fixture',description:'Safe <script> description',rate_cents:5000,quantity:2,advertising_cents:10000}]}}));assert.match(customPrinted,/Item description/);assert.match(customPrinted,/&lt;script&gt;/);assert.match(customPrinted,/>Additional Terms</);assert.ok(!customPrinted.includes('<script>'));

});
