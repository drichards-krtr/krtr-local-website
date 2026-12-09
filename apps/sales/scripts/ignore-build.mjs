import {spawnSync} from 'node:child_process';

// Vercel clones limited history. A previous successful Sales commit can fall
// outside that history after many unrelated app commits. Exit 0 only when we
// can prove Sales is unchanged; exit 1 requests a build, including on Git errors.
const previous=process.env.VERCEL_GIT_PREVIOUS_SHA||'HEAD^';
const git=(args,timeout=5000)=>spawnSync('git',args,{stdio:'ignore',timeout,windowsHide:true});
let available=git(['cat-file','-e',previous+'^{commit}']).status===0;
if(!available&&/^[a-f0-9]{40}$/i.test(previous)){
 git(['fetch','--quiet','--no-tags','--depth=1','origin',previous],15000);
 available=git(['cat-file','-e',previous+'^{commit}']).status===0;
}
process.exit(available&&git(['diff','--quiet',previous,'HEAD','--','.']).status===0?0:1);
