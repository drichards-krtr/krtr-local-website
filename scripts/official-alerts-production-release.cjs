const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const destination=path.resolve('.vercel/official-alerts-production-release');
if(fs.existsSync(destination))throw Error('Use a fresh reviewed release directory.');
const staged=JSON.parse(fs.readFileSync('.codex-alert-staging-snapshot-release.json'));
const web=JSON.parse(fs.readFileSync('.vercel/official-production-web-source.json'));
const nrcs=JSON.parse(fs.readFileSync('.vercel/nrcs-mfa-production-source.json'));
const mfa=JSON.parse(fs.readFileSync('.vercel/nrcs-mfa-release-manifest.json'));
function copy(from,relative){const target=path.join(destination,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(from,target);}
for(const f of web){const rel=f.path.slice(4);if(rel.startsWith('apps/'))continue;const source=path.join('.vercel/official-production-web-baseline',rel);if(crypto.createHash('sha1').update(fs.readFileSync(source)).digest('hex')!==f.uid)throw Error('Website baseline changed '+rel);copy(source,rel);}
for(const f of nrcs){const rel=f.path.slice(4);if(rel.startsWith('apps/nrcs/'))copy(path.join('.vercel/nrcs-mfa-release',rel),rel);}
for(const f of mfa.changes){if(crypto.createHash('sha256').update(fs.readFileSync(path.join('.vercel/nrcs-mfa-release',f.path))).digest('hex')!==f.sha256)throw Error('MFA candidate changed');copy(path.join('.vercel/nrcs-mfa-release',f.path),f.path);}
for(const f of staged.manifest){
 const source=path.join('.vercel/official-alerts-staging-verified',f.path);if(crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex')!==f.sha256)throw Error('Staging changed '+f.path);
 if(!f.path.startsWith('apps/')){if(!['vercel.json','next-env.d.ts','.gitignore'].includes(f.path))copy(source,f.path);continue;}
 if(/^apps\/nrcs\/(app\/(api\/official-alerts|official-alerts)\/|components\/OfficialAlert|lib\/officialAlert)/.test(f.path)||['apps/nrcs/lib/roles.ts','apps/nrcs/package.json','apps/nrcs/package-lock.json','apps/nrcs/vercel.json'].includes(f.path))copy(source,f.path);
}
for(const rel of ['apps/nrcs/lib/auth.ts','apps/nrcs/components/NrcsShell.tsx'])copy(rel,rel);
const files=[];
function walk(dir,relative=''){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const rel=path.join(relative,entry.name),full=path.join(dir,entry.name);if(entry.isDirectory())walk(full,rel);else files.push({path:rel.replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex')});}}
walk(destination);
fs.writeFileSync('.vercel/official-alerts-production-manifest.json',JSON.stringify({destination,baselines:{web:'dpl_DQDhKUF2un9GoZRs1E4PCkCPHCo5',nrcs:'dpl_A6kmmQz2S9H46u4NXVyS1LiY7qhN'},files},null,2));
if(!fs.readFileSync(path.join(destination,'apps/nrcs/proxy.ts'),'utf8').includes('needsNrcsMfa'))throw Error('MFA proxy missing');
if(!fs.readFileSync(path.join(destination,'apps/nrcs/lib/auth.ts'),'utf8').includes('needsNrcsMfa'))throw Error('MFA staff guard missing');
if(!fs.readFileSync(path.join(destination,'vercel.json'),'utf8').includes('/api/mykrtr/cron'))throw Error('Existing membership cron missing');
console.log(JSON.stringify({destination,files:files.length,preservedMfa:true,preservedMembershipCron:true}));
