import test from 'node:test';
import assert from 'node:assert/strict';
import {parseProviderJson,verifiedWorkspace,reportingAccounts,normalizeInsights} from '../lib/social-reporting-core.mjs';
const account='69c05ee447c8f05f96ea3654';
test('provider JSON retains exact identifiers without editing caption text',()=>{
  const value=parseProviderJson('{"id":9223372036854775807,"text":"9223372036854775807 \\"quoted\\"","count":0,"small":12}');
  assert.equal(value.id,'9223372036854775807');assert.equal(value.text,'9223372036854775807 "quoted"');assert.equal(value.count,0);assert.equal(value.small,12);
  assert.throws(()=>parseProviderJson('{"id":01}'));assert.throws(()=>parseProviderJson('x'));
});
test('workspace identity is explicit and ambiguous names cannot select an account',()=>{
  const workspaces=[{id:account,name:'KRTR Local'},{id:'69c05f461bb2b63db2f2cf6c',name:'KRTR Local'}];
  assert.throws(()=>verifiedWorkspace(workspaces,{workspace_name:'KRTR Local'}));
  assert.equal(verifiedWorkspace(workspaces,{workspace_id:account}),account);
  assert.deepEqual(reportingAccounts([{id:account,provider:'facebook',name:'KRTR Local',private:'excluded'}]),[{id:account,provider:'facebook',name:'KRTR Local'}]);
  assert.throws(()=>reportingAccounts([{id:account,provider:'facebook',name:''}]));
});
test('real zero, unavailable metrics, exact post identity and publication dates stay distinct',()=>{
  const raw={posts:[{id:'9223372036854775807',account_id:account,scheduled_at:'2026-11-28T12:00:00Z',text:'Episode',analytics:{video_views:0,reach:null,likes:7,shares:-1,saves:'4',post_clicks:9007199254740992}}],total:1};
  const result=normalizeInsights(raw,account).posts[0];
  assert.equal(result.metrics.video_views,0);assert.equal(result.metrics.likes,7);
  for(const key of ['reach','shares','saves','post_clicks','link_clicks'])assert.equal(result.metrics[key],null);
  assert.equal(result.id,'9223372036854775807');assert.equal(result.published_url,null);
  assert.throws(()=>normalizeInsights(raw,'69c05f461bb2b63db2f2cf6c'));
  assert.throws(()=>normalizeInsights({...raw,posts:[{...raw.posts[0],scheduled_at:null}]},account));
});
test('live Publer wrapped counts retain exact zeros and do not invent counts from rounded labels',()=>{
 const response={total:1,posts:[{id:42,account_id:account,scheduled_at:'2026-11-28T12:00:00Z',text:'Fixture',type:'video',post_link:'https://www.facebook.com/example/posts/42',analytics:{video_views:{name:'Views',value:0},reach:{name:'Reach',value:'1,234'},likes:{value:'7'},comments:{value:null},shares:{value:'N/A'},saves:{value:'1.2K'},post_clicks:{value:'9007199254740992'},link_clicks:{value:'0'}}}]};
 const result=normalizeInsights(response,account).posts[0];assert.equal(result.metrics.video_views,0);assert.equal(result.metrics.reach,1234);assert.equal(result.metrics.likes,7);assert.equal(result.metrics.link_clicks,0);for(const key of ['comments','shares','saves','post_clicks'])assert.equal(result.metrics[key],null);assert.equal(result.post_type,'video');assert.equal(result.published_url,response.posts[0].post_link);
 response.posts[0].post_link='https://untrusted.example/';assert.equal(normalizeInsights(response,account).posts[0].published_url,null);
});
