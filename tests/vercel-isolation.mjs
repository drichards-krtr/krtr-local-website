import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const repository=fileURLToPath(new URL('..',import.meta.url));
const fixture=await mkdtemp(join(tmpdir(),'krtr-vercel-isolation-'));
const apps=[{name:'main',dir:'.',config:'vercel.json'},{name:'nrcs',dir:'apps/nrcs',config:'apps/nrcs/vercel.json'},{name:'sales',dir:'apps/sales',config:'apps/sales/vercel.json'}];
const git=(args,cwd=fixture)=>{const result=spawnSync('git',['-c','core.hooksPath='+join(fixture,'.git','empty-hooks'),...args],{cwd,encoding:'utf8'});if(result.error)throw result.error;return result;};
try{
 assert.equal(git(['init','-q']).status,0);await mkdir(join(fixture,'.git','empty-hooks'));
 for(const app of apps){const configuration=JSON.parse(await readFile(join(repository,app.config),'utf8'));const command=configuration.ignoreCommand;assert(command.startsWith('git diff --quiet '));const paths=command.split(' HEAD -- ')[1];assert(paths);app.paths=paths.match(/'[^']*'|\S+/g).map(token=>token.replace(/^'|'$/g,''));await mkdir(join(fixture,app.dir),{recursive:true});}
 const commit=()=>{assert.equal(git(['add','-f','.']).status,0);const result=git(['-c','user.name=Isolation fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture']);assert.equal(result.status,0,result.stderr);};
 await writeFile(join(fixture,'baseline.txt'),'fixture');commit();
 for(const [path,expected] of [['apps/sales/lib/change.ts',[false,false,true]],['apps/nrcs/lib/change.ts',[false,true,false]],['app/change.ts',[true,false,false]],['supabase/nrcs/migrations/change.sql',[false,true,false]],['supabase/migrations/change.sql',[true,false,false]],['apps/sales/supabase/migrations/change.sql',[false,false,true]],['.codex-check-release.json',[false,false,false]],['docs/sales/check.md',[false,false,false]]]){
  const file=join(fixture,path);await mkdir(resolve(file,'..'),{recursive:true});await writeFile(file,'fixture');commit();
  const actual=apps.map(app=>{const result=git(['diff','--quiet','HEAD^','HEAD','--',...app.paths],join(fixture,app.dir));assert([0,1].includes(result.status),result.stderr);return result.status===1;});assert.deepEqual(actual,expected,path);process.stdout.write('Passed: '+path+'\n');
 }
}finally{
 const target=await realpath(fixture),parent=await realpath(tmpdir());if(!target.startsWith(parent+sep)||!target.slice(parent.length+1).startsWith('krtr-vercel-isolation-'))throw new Error('Unexpected cleanup path');await rm(target,{recursive:true,force:true});
}
