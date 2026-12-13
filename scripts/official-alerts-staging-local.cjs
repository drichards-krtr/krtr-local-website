// Runs the actual applications using only explicit isolated staging credentials.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const c=JSON.parse(fs.readFileSync('.codex-alert-staging-release.json'));
if(c.cmsProject!=='leyqwjzyyigmzwfqpvba'||c.nrcsProject!=='vamcuawytekcczntilgz')throw new Error('Unexpected staging projects');
const domain=process.argv[2];if(!['web','nrcs'].includes(domain))throw new Error('Specify web or nrcs');
const env={...process.env,OFFICIAL_ALERTS_ENABLED:'true',OFFICIAL_ALERTS_EMAIL_ENABLED:'false',OFFICIAL_ALERTS_INVITATIONS_ENABLED:'false',OFFICIAL_ALERTS_BRIDGE_SECRET:c.bridgeSecret,CRON_SECRET:c.cronSecret};
for(const key of Object.keys(env))if(/RESEND|MUX_|CLOUDINARY|SALES_.*SECRET/.test(key))delete env[key];
if(domain==='web')Object.assign(env,{NEXT_PUBLIC_SUPABASE_URL:`https://${c.cmsProject}.supabase.co`,SUPABASE_URL:`https://${c.cmsProject}.supabase.co`,NEXT_PUBLIC_SUPABASE_ANON_KEY:c.cmsPublishableKey,SUPABASE_SERVICE_ROLE_KEY:c.cmsSecretKey,MYKRTR_ORIGIN:'http://localhost:3100'});
else Object.assign(env,{NEXT_PUBLIC_NRCS_SUPABASE_URL:`https://${c.nrcsProject}.supabase.co`,NEXT_PUBLIC_NRCS_SUPABASE_ANON_KEY:c.nrcsPublishableKey,NRCS_SUPABASE_SERVICE_ROLE_KEY:c.nrcsSecretKey,NEXT_PUBLIC_NRCS_SITE_URL:'http://localhost:3101',NEXT_PUBLIC_SITE_URL:'http://localhost:3100',NRCS_CMS_API_BASE_URL:'http://localhost:3100',NRCS_CMS_API_SECRET:c.bridgeSecret});
if(!(domain==='web'?env.SUPABASE_SERVICE_ROLE_KEY:env.NRCS_SUPABASE_SERVICE_ROLE_KEY))throw new Error('Verified staging service credential required');
const cwd=domain==='web'?process.cwd():path.join(process.cwd(),'apps/nrcs');
const child=spawn(process.execPath,[path.join(cwd,'node_modules/next/dist/bin/next'),'dev','--port',domain==='web'?'3100':'3101'],{cwd,env,stdio:'inherit'});
process.on('SIGINT',()=>child.kill('SIGINT'));process.on('SIGTERM',()=>child.kill('SIGTERM'));child.on('exit',code=>process.exit(code||0));
