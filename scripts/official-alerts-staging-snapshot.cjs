// Snapshot only application source/configuration; excludes credentials and other apps.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const suffix=process.argv[2]||'source';if(!/^[a-z0-9-]+$/.test(suffix))throw new Error('Invalid snapshot name');
const root=process.cwd(),destination=path.join(root,'.vercel','official-alerts-staging-'+suffix);
const directories=['app','components','lib','public','apps/nrcs'];
const files=['package.json','package-lock.json','next.config.js','next-env.d.ts','proxy.ts','tsconfig.json','tailwind.config.js','tailwind.config.ts','postcss.config.js','postcss.config.mjs','.gitignore'];
const manifest=[];
function copy(source,relative){
 const name=path.basename(source);if(['node_modules','.next','.git','.vercel'].includes(name)||name.startsWith('.env')||name.startsWith('.codex-')||name.endsWith('.tsbuildinfo')||name.endsWith('.log'))return;
 if(fs.statSync(source).isDirectory()){for(const child of fs.readdirSync(source))copy(path.join(source,child),path.join(relative,child));return;}
 const target=path.join(destination,relative);fs.mkdirSync(path.dirname(target),{recursive:true});const bytes=fs.readFileSync(source);fs.writeFileSync(target,bytes);manifest.push({path:relative.replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
}
if(fs.existsSync(destination))throw new Error('Snapshot exists; use a fresh reviewed directory instead of overwriting a prior deployment');
for(const relative of [...directories,...files]){const source=path.join(root,relative);if(fs.existsSync(source))copy(source,relative);}
// Avoid unrelated membership cron and git-diff ignore commands in this detached snapshot.
function config(relative,value){const bytes=Buffer.from(JSON.stringify(value));fs.writeFileSync(path.join(destination,relative),bytes);const index=manifest.findIndex(x=>x.path===relative);if(index>=0)manifest.splice(index,1);manifest.push({path:relative,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}
config('vercel.json',{$schema:'https://openapi.vercel.sh/vercel.json'});
config('apps/nrcs/vercel.json',{$schema:'https://openapi.vercel.sh/vercel.json',crons:[{path:'/api/official-alerts/cron',schedule:'* * * * *'}]});
fs.writeFileSync('.codex-alert-staging-snapshot-release.json',JSON.stringify({destination,manifest}));
console.log(JSON.stringify({destination,files:manifest.length}));
