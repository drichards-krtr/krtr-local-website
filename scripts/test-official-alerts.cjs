const {spawnSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const checks=[
 ['scripts/official-alerts-seed.cjs','--check'],
 ['tests/official-alerts-core.mjs'],['tests/official-alerts-authority.mjs'],
 ['tests/official-alerts-public-database.mjs'],['tests/official-alerts-membership-integration.mjs'],
 ['tests/official-alerts-api-gates.mjs'],['tests/official-alerts-ui.mjs'],['tests/public-cache.cjs'],
];
for(const args of checks){const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status||1);}
console.log('PASS: all Official Alerts checks. No production services or recipients used.');
