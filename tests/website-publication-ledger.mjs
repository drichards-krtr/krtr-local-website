import test from 'node:test';import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const require=createRequire(new URL('../apps/sales/package.json',import.meta.url));const {PGlite}=require('@electric-sql/pglite');
test('CMS freezes original publication metadata, updates future schedules, and exposes no ledger to public clients',async()=>{
 const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create role service_role;create table stories(id uuid primary key,district_key text,status text,published_at timestamp,nrcs_category jsonb,tags text[]);");
 await db.exec(await readFile(new URL('../supabase/migrations/20261129161013_website_sales_credits.sql',import.meta.url),'utf8'));
 const id='80000000-0000-4000-8000-000000000001';
 await db.query('insert into stories values($1,$2,$3,$4,$5,$6)',[id,'dlpc','published','2026-01-01T00:00:00',JSON.stringify({slug:'school-sports'}),['ucsd']]);
 await db.query('update stories set nrcs_category=$1,published_at=$2 where id=$3',[JSON.stringify({slug:'elections'}),'2026-02-01T00:00:00',id]);
 let row=(await db.query('select * from sales_story_publications where story_id=$1',[id])).rows[0];assert.equal(row.primary_category.slug,'school-sports');assert.equal(row.published_at.toISOString(),'2026-01-01T00:00:00.000Z');assert.ok(row.frozen);
 const future='80000000-0000-4000-8000-000000000002';await db.query('insert into stories values($1,$2,$3,$4,$5,$6)',[future,'vs','published','2035-01-01T00:00:00',JSON.stringify({slug:'sports'}),[]]);
 await db.query('update stories set nrcs_category=$1 where id=$2',[JSON.stringify({slug:'schools'}),future]);row=(await db.query('select * from sales_story_publications where story_id=$1',[future])).rows[0];assert.equal(row.primary_category.slug,'schools');assert.equal(row.frozen,false);
 await db.query("update stories set status='draft' where id=$1",[future]);assert.equal((await db.query('select * from sales_story_publications where story_id=$1',[future])).rows.length,0);
 await db.exec('set role anon');await assert.rejects(db.query('select * from sales_story_publications'),/permission denied/);
 }finally{await db.close();}
});
test('coverage uses the editorial primary category and excludes ambiguous legacy tags',async()=>{
 const ts=require('typescript');const source=await readFile(new URL('../lib/sales-website-bridge.ts',import.meta.url),'utf8');const module={exports:{}};
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>name==='server-only'?{}:require(name),module,module.exports);
 const map=module.exports.coverageProduct;
 assert.equal(map({slug:'sports-leagues'},['ucsd']),'P08');
 assert.equal(map({slug:'school-sports'},['ucsd']),'P08');assert.equal(map({slug:'elections'},['ucsd','sports']),'P07');assert.equal(map({slug:'ucsd'},['sports']),'P10');assert.equal(map({slug:'dysart'},['sports']),null);assert.equal(map(null,['ucsd','sports']),null);assert.equal(map(null,['sports']),'P08');
});
