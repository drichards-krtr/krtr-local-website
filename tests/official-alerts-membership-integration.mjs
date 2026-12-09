import {readFileSync} from 'node:fs';
// Run the existing membership regression suite with the actual Official Alerts
// migration installed too, rather than reproducing its queue implementation.
const original=new URL('./mykrtr-database.mjs',import.meta.url);
let source=readFileSync(original,'utf8').replace('createRequire(import.meta.url)',`createRequire(${JSON.stringify(original.href)})`);
const anchor="await db.exec(readFileSync('supabase/migrations/20261205160406_open_january_trial_enrollment.sql','utf8'));";
if(!source.includes(anchor))throw Error('Membership fixture changed; update integration insertion point.');
source=source.replace(anchor,anchor+"\n await db.exec(readFileSync('supabase/migrations/20261205165408_official_alerts_public_delivery.sql','utf8'));\n");
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
