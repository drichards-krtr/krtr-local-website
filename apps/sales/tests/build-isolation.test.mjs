import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
test('Sales build check skips unrelated app commits and safely builds when history is missing',async()=>{
 const root=await mkdtemp(join(tmpdir(),'krtr-sales-build-'));const sales=join(root,'apps','sales');const nrcs=join(root,'apps','nrcs');const git=args=>{const r=spawnSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
 try{await mkdir(sales,{recursive:true});await mkdir(nrcs,{recursive:true});git(['init','--quiet']);git(['config','user.email','fixture@example.invalid']);git(['config','user.name','Fixture']);await writeFile(join(sales,'page.txt'),'first');await writeFile(join(nrcs,'page.txt'),'first');git(['add','.']);git(['commit','--quiet','-m','initial']);const first=git(['rev-parse','HEAD']);
 const check=previous=>spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/ignore-build.mjs',import.meta.url))],{cwd:sales,env:{...process.env,VERCEL_GIT_PREVIOUS_SHA:previous},windowsHide:true}).status;
 await writeFile(join(nrcs,'page.txt'),'editorial change');git(['add','.']);git(['commit','--quiet','-m','nrcs']);const second=git(['rev-parse','HEAD']);assert.equal(check(first),0);
 await writeFile(join(sales,'page.txt'),'sales change');git(['add','.']);git(['commit','--quiet','-m','sales']);assert.equal(check(second),1);assert.equal(check('f'.repeat(40)),1);
 }finally{assert(resolve(root).startsWith(resolve(tmpdir())));assert(root.includes('krtr-sales-build-'));await rm(root,{recursive:true,force:true});}
});
