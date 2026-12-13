// Local-only credential handoff from the authenticated staging dashboard.
// Stores no production keys and never prints secret values.
const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto');
const file='.codex-alert-staging-release.json',nonce=crypto.randomBytes(24).toString('hex');
const server=http.createServer(async(req,res)=>{
 if(req.url===`/${nonce}/fixture`&&req.method==='GET'){
  const f=JSON.parse(fs.readFileSync('.codex-alert-acceptance-release.json'));
  if(f.project!=='vamcuawytekcczntilgz'||!f.browserMfaSecret){res.writeHead(404);return res.end();}
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
  return res.end('<title>Synthetic staging fixture</title><h1>Disposable staging account only</h1><label>Synthetic email<input value="browser@alerts-acceptance.invalid" readonly></label><label>Synthetic password<input type="password" value="'+escape(f.password)+'" readonly></label><label>Authenticator code<input value="'+require('./official-alerts-staging-totp.cjs')(f.browserMfaSecret)+'" readonly></label>');
 }
 if(req.url!==`/${nonce}`){res.writeHead(404);return res.end();}
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'none'; form-action 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'");
 if(req.method==='GET'){res.setHeader('Content-Type','text/html');return res.end('<title>Staging credential handoff</title><h1>Isolated staging credentials</h1><form method="POST"><label>Project<select name="project"><option value="nrcs">NRCS staging</option><option value="cms">CMS staging</option></select></label><label>Secret key<input type="password" name="key" required autocomplete="off"></label><button>Save staging key locally</button></form>');}
 if(req.method!=='POST'||req.headers.origin!=='http://localhost:3199'){res.writeHead(403);return res.end();}
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>10000){res.writeHead(413);return res.end();}}
 const data=new URLSearchParams(raw),project=data.get('project'),key=data.get('key');
 if(!['nrcs','cms'].includes(project)){res.writeHead(400);return res.end('Invalid project');}
 const config=JSON.parse(fs.readFileSync(file));if(!['leyqwjzyyigmzwfqpvba','vamcuawytekcczntilgz'].includes(config[project+'Project'])){res.writeHead(403);return res.end();}
 let legacy=false;try{const claims=JSON.parse(Buffer.from((key||'').split('.')[1],'base64url'));legacy=claims.ref===config[project+'Project']&&claims.role==='service_role';}catch{}
 if(!/^sb_secret_[A-Za-z0-9_-]{30,}$/.test(key||'')&&!legacy){res.writeHead(400);return res.end('Invalid, truncated or wrong-project staging credential');}
 config[project+'SecretKey']=key;fs.writeFileSync(file,JSON.stringify(config));res.end('Saved isolated '+project+' staging key. Secret was not displayed.');
});
server.listen(3199,'127.0.0.1',()=>console.log(`http://localhost:3199/${nonce}`));
