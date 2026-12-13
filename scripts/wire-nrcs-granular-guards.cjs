const fs=require('node:fs'),path=require('node:path'),ts=require('../apps/nrcs/node_modules/typescript');
const root='apps/nrcs',changed=[];
function group(file,name=''){
 const text=(file+'/'+name).toLowerCase();
 if(file.endsWith('/programs.ts'))return /template/i.test(name)?'templates':/edition|rundown|item/i.test(name)?'editions':'programs';
 for(const [pattern,value]of [['users','users'],['assignment','assignments'],['radar','radar'],['follow','followups'],['intake','intake'],['metadata|taxonomy|classifications','taxonomy'],['calendar','calendar'],['schools|school-activity','schools'],['media-cleanup','assets'],['graphics','graphics'],['cloudinary|mux','assets'],['publication|publishing','publication'],['homepage','homepage'],['outputs|editorial','outputs'],['dailies','dailies'],['editions|prompter','editions'],['templates','templates'],['programs','programs'],['sales','sales'],['events|chambers|locations','events']])if(new RegExp(pattern).test(text))return value;
 return 'stories';
}
function fnName(node){for(let n=node.parent;n;n=n.parent){if(ts.isFunctionDeclaration(n)&&n.name)return n.name.text;if(ts.isMethodDeclaration(n))return n.name.getText();}return '';}
function action(file,name,near){if(/page|layout|^GET$|^get|^read|^list|^recordRecent/i.test(name))return 'read';if(/^POST$/.test(name))return 'create';if(/^DELETE$|delete|remove|detach/i.test(name))return 'delete';if(/archive|deactivate/i.test(name))return 'archive';if(/unpublish|withdraw/i.test(name))return 'unpublish';if(/schedule/i.test(name))return 'schedule';if(/publish|^send/i.test(name))return 'publish';if(/create|insert|add|submit|duplicate|copy/i.test(name))return 'create';return 'edit';}
function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){if(['node_modules','.next','.vercel','.git','supabase'].includes(d.name))continue;const file=path.join(dir,d.name).replaceAll('\\','/');if(d.isDirectory()){walk(file);continue;}if(!/\.(tsx|ts)$/.test(file)||/lib\/(auth|roles|permissions|permissionServer)\.ts$/.test(file)||file.endsWith('/NrcsShell.tsx'))continue;
 let source=fs.readFileSync(file,'utf8');const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true),edits=[];let needsHelper=false;
 function visit(n){
  if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)){
   const name=n.expression.text,fn=fnName(n),resource=group(file,fn);
   if(name==='requireNrcsStaff'&&n.arguments.length===1&&ts.isStringLiteral(n.arguments[0])){
    let a=action(file,fn,source.slice(n.pos,n.end));if(resource==='users')a=fn==='NrcsUsersPage'?'read':'manage';
    if(!require('../lib/nrcs-permissions/catalog.json').entries.some(x=>x.key===resource+'.'+a))a='edit';
    edits.push({start:n.end-1,end:n.end-1,text:`, '${resource}.${a}'`});
   }
   if(['hasNrcsRoleAtLeast','canPublishNrcsContent'].includes(name)&&n.arguments.length&&/\.role$/.test(n.arguments[0].getText(ast))){
    const profile=n.arguments[0].getText(ast).replace(/\.role$/,'');const around=source.slice(Math.max(0,n.pos-120),n.end+50);let a='manage';
    if(name==='canPublishNrcsContent')a=/^GET$/.test(fn)?'read':'publish';
    else if(/canBackdate/.test(around))a='backdate';else if(/canUnpublish/.test(around))a='unpublish';else if(/canDelete|canRemove/.test(around))a='delete';else if(/archive|canArchive/i.test(around))a='archive';else if(/canManageProduction/.test(around))a='edit';else if(/^GET$|Page|Layout/.test(fn)&&!/^editor|producer/.test(around.trim()))a='read';
    if(!require('../lib/nrcs-permissions/catalog.json').entries.some(x=>x.key===resource+'.'+a))a='edit';
    edits.push({start:n.getStart(ast),end:n.end,text:`hasNrcsPermission(${profile}, '${resource}.${a}', ${n.getText(ast)})`});needsHelper=true;
   }
  }ts.forEachChild(n,visit);
 }visit(ast);
 if(!edits.length)continue;
 const backup=path.join('.vercel/nrcs-granular-working-baseline',file);fs.mkdirSync(path.dirname(backup),{recursive:true});if(!fs.existsSync(backup))fs.copyFileSync(file,backup);
 for(const e of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,e.start)+e.text+source.slice(e.end);
 if(needsHelper)source=`import {hasNrcsPermission} from '@/lib/permissions';\n`+source;
 // Directives must remain the first statement.
 source=source.replace(/^(import[^\n]+\n)(['"]use (?:client|server)['"];?)/,'$2\n$1');
 fs.writeFileSync(file,source);changed.push({file,edits:edits.length});
 }}walk(root+'/app');walk(root+'/lib');walk(root+'/components');
fs.writeFileSync('.vercel/nrcs-granular-guard-changes.json',JSON.stringify(changed,null,2));console.log(JSON.stringify({files:changed.length,edits:changed.reduce((n,f)=>n+f.edits,0)}));
