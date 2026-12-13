// Reviewable, schema-only replay order. This script never connects to a database.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const domain=process.argv[2];if(!['cms','nrcs'].includes(domain))throw new Error('Specify cms or nrcs');
const directory=domain==='cms'?'supabase/migrations':'supabase/nrcs/migrations';
const files=fs.readdirSync(directory).filter(n=>n.endsWith('.sql')).sort().map(n=>path.join(directory,n).replaceAll('\\','/'));
if(domain==='cms'){
 files.splice(files.findIndex(n=>n.endsWith('20260219000700_stream_schedule.sql')),0,'supabase/bootstrap/cms-stream-config.sql');
 files.splice(files.findIndex(n=>n.endsWith('20260415000100_security_lint_fixes.sql')),0,'supabase/bootstrap/cms-analytics-sessions.sql');
}
console.log(JSON.stringify({domain,scope:'isolated staging only; never replay historical migrations against production',files:files.map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}))},null,2));
