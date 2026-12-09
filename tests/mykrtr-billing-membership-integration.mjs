import {readFileSync} from 'node:fs';
const original=new URL('./mykrtr-database.mjs',import.meta.url);
let source=readFileSync(original,'utf8').replace('createRequire(import.meta.url)',`createRequire(${JSON.stringify(original.href)})`);
const anchor="await db.exec(readFileSync('supabase/migrations/20261205160406_open_january_trial_enrollment.sql','utf8'));";
if(!source.includes(anchor))throw Error('Membership fixture changed');
source=source.replace(anchor,anchor+"\n await db.exec(readFileSync('supabase/migrations/20261205165408_official_alerts_public_delivery.sql','utf8'));\n await db.exec(readFileSync('supabase/migrations/20261205220811_mykrtr_billing_lifecycle.sql','utf8'));\n await db.exec(readFileSync('supabase/migrations/20261206125718_mykrtr_billing_confirmation.sql','utf8'));\n await db.exec(readFileSync('supabase/migrations/20261206141234_mykrtr_pilot_transition.sql','utf8')); ");
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
