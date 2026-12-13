const fs=require('node:fs'),path=require('node:path'),ts=require('../apps/nrcs/node_modules/typescript');
function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,d.name);if(d.isDirectory()){walk(file);continue;}if(d.name!=='route.ts')continue;let s=fs.readFileSync(file,'utf8');if(!/requireNrcsStaff|permissionServer|publicationDelivery/.test(s)||s.includes('withNrcsPermissionErrors'))continue;
const ast=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true),edits=[],exports=[];
function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(ast)==='requireNrcsStaff'&&n.arguments.length===2)edits.push({start:n.end-1,end:n.end-1,text:", 'api'"});
if(ts.isFunctionDeclaration(n)&&n.name&&/^(GET|POST|PATCH|PUT|DELETE)$/.test(n.name.text)&&n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)){
 const modifier=n.modifiers.find(m=>m.kind===ts.SyntaxKind.ExportKeyword);edits.push({start:modifier.getStart(ast),end:modifier.end,text:''},{start:n.name.getStart(ast),end:n.name.end,text:'nrcs'+n.name.text});exports.push(n.name.text);
}ts.forEachChild(n,visit);}visit(ast);
for(const e of edits.sort((a,b)=>b.start-a.start))s=s.slice(0,e.start)+e.text+s.slice(e.end);
if(exports.length)s="import {withNrcsPermissionErrors} from '@/lib/permissionErrors';\n"+s+'\n'+exports.map(name=>`export const ${name}=withNrcsPermissionErrors(nrcs${name});`).join('\n')+'\n';fs.writeFileSync(file,s);
}}walk('apps/nrcs/app/api');console.log('API permission denials now return deliberate 401/403 responses.');
