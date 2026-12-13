// Regenerate only the initial migration seed. Runtime changes use administration.
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const migration='supabase/nrcs/migrations/20261205165406_official_alerts_authority.sql';
const moduleValue={exports:{}};
const source=ts.transpileModule(fs.readFileSync('lib/official-alerts/catalog.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
vm.runInNewContext('(function(exports){'+source+'})')(moduleValue.exports);
const rows=moduleValue.exports.INITIAL_ALERT_CATEGORIES.flatMap(c=>c.types.map(t=>({id:t.id,category_id:c.id,category_name:c.name,name:t.name,requires_review:t.requiresHumanReview})));
const seed='-- BEGIN GENERATED ALERT TYPE SEED\ninsert into public.official_alert_types(id,category_id,category_name,name,requires_review)\nselect id,category_id,category_name,name,requires_review from jsonb_to_recordset($catalog$'+JSON.stringify(rows)+'$catalog$::jsonb) as t(id text,category_id text,category_name text,name text,requires_review boolean) on conflict(id) do nothing;\n-- END GENERATED ALERT TYPE SEED\n';
const original=fs.readFileSync(migration,'utf8');
const next=original.includes('-- BEGIN GENERATED ALERT TYPE SEED')?original.replace(/-- BEGIN GENERATED ALERT TYPE SEED[\s\S]*?-- END GENERATED ALERT TYPE SEED\n/,()=>seed):original.replace(/commit;\s*$/,()=>seed+'commit;\n');
if(process.argv.includes('--check')) {if(original!==next)throw Error('Alert seed is out of date');}else fs.writeFileSync(migration,next);
const cms='supabase/migrations/20261205165408_official_alerts_public_delivery.sql';
const cmsOriginal=fs.readFileSync(cms,'utf8');
const batch='-- BEGIN GENERATED EMAIL BATCHES\n'+fs.readFileSync('supabase/official-alert-email-batches.sql','utf8')+'\n-- END GENERATED EMAIL BATCHES\n';
const cmsNext=cmsOriginal.includes('-- BEGIN GENERATED EMAIL BATCHES')?cmsOriginal.replace(/-- BEGIN GENERATED EMAIL BATCHES[\s\S]*?-- END GENERATED EMAIL BATCHES\n/,()=>batch):cmsOriginal.replace(/commit;\s*$/,()=>batch+'commit;\n');
if(process.argv.includes('--check')){if(cmsOriginal!==cmsNext)throw Error('Email batch migration is out of date');}else fs.writeFileSync(cms,cmsNext);
