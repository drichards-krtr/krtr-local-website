import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';import path from 'node:path';import {createHmac} from 'node:crypto';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(file){const filename=path.resolve(file),module={exports:{}};const code=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;const local=name=>{if(!name.startsWith('.'))return require(name);const p=path.resolve(path.dirname(filename),name);return load(existsSync(p+'.ts')?p+'.ts':p);};vm.runInThisContext('(function(require,module,exports){'+code+'})',{filename})(local,module,module.exports);return module.exports;}
const core=load('lib/mykrtr/core.ts'),security=load('lib/mykrtr/security.ts'),catalog=JSON.parse(readFileSync('lib/content-taxonomy-v1.json','utf8'));
const term=(d,s)=>catalog.terms.find(t=>t.dimension===d&&t.slug===s);const selection=(d,s)=>({state:'known',terms:[term(d,s)]});
const taxonomy={version:1,dimensions:{audience:selection('audience','all-ages'),geography:selection('geography','la-porte-city'),event_category:selection('event_category','community-and-social')},details:{}};
const member={id:'m',preferences:{all:false,events:{event_category:[term('event_category','library').id]},stories:{news_topic:[catalog.terms.find(t=>t.dimension==='news_topic').id]}},include_news:true};
const now=new Date('2026-12-05T13:00:00Z');
const event={kind:'event',id:'e',source:'canonical-e',title:'Dinner <img src=x>',status:'published',district_key:'dlpc',start_at:'2026-12-05T17:00:00',end_at:'2026-12-05T19:00:00',location:'Main Street',event_status:'scheduled',taxonomy};
const news={kind:'story',id:'s',source:'canonical-s',title:'Latest story',status:'published',published_at:'2026-12-04T12:00:00',taxonomy:null};
let e=core.buildEdition(member,[event,news,{...news,id:'future',source:'future',published_at:'2026-12-06T12:00:00'},{...event,id:'draft',source:'draft',status:'draft'},{...event,id:'duplicate'}],[],[],catalog.terms,[],now);
assert.equal(e.fallback,true);assert.equal(e.events.length,1,'Fallback deduplicates canonical occurrences');assert.equal(e.stories[0].source,news.source,'No future/draft leakage');
const previous=[{kind:'story',source_id:news.source,snapshot:news,sent_at:'2026-12-04T13:00:00Z'}];
e=core.buildEdition({...member,include_news:false},[event,news],previous,[],catalog.terms,[],now);assert.equal(e.stories.length,1,'Fallback repeats latest story even with news opted out or already seen');
e=core.buildEdition({...member,preferences:{all:true,events:{},stories:{}}},[event,news],previous,[],catalog.terms,[],now);assert.equal(e.fallback,false);assert.equal(e.stories.length,0,'Normal editions do not repeat news');
const empty=core.buildEdition(member,[],[],[],catalog.terms,[],now);assert.equal(empty.fallback,true);const rendered=core.renderEdition(empty,{origin:'https://www.krtrlocal.tv',unsubscribe:'https://www.krtrlocal.tv/my-krtr/unsubscribe?token=test',postal:'Business address'});assert.match(rendered.html,/No events are listed/);assert.match(rendered.text,/No published news story/);assert.match(rendered.html,/No matches for your selected interests/);
const markup=core.renderEdition(core.buildEdition(member,[event,news],[],[],catalog.terms,[],now),{origin:'https://www.krtrlocal.tv',unsubscribe:'https://www.krtrlocal.tv/unsubscribe',postal:'Business address'});assert.doesNotMatch(markup.html,/<img src=x>/);assert.match(markup.html,/&lt;img src=x&gt;/);
assert.equal(core.centralInstant('2026-03-07').toISOString(),'2026-03-07T11:00:00.000Z');assert.equal(core.centralInstant('2026-03-08').toISOString(),'2026-03-08T10:00:00.000Z');assert.equal(core.centralInstant('2026-11-01').toISOString(),'2026-11-01T11:00:00.000Z');
const cancelled={...event,start_at:'2026-12-16T17:00:00',event_status:'canceled'};const seen=[{kind:'event',source_id:event.source,snapshot:event,sent_at:'2026-12-04T13:00:00Z'}],change={id:'c',source_id:event.source,occurred_at:'2026-12-05T12:30:00Z'};
e=core.buildEdition(member,[cancelled],seen,[change],catalog.terms,[],now);assert.equal(e.changes.length,1,'Previously sent event changes remain eligible after moving outside current preferences/window');assert.equal(e.fallback,false);assert.equal(e.events.length,0);
e=core.buildEdition(member,[cancelled],[],[change],catalog.terms,[],now);assert.equal(e.changes.length,0,'Never alert a member who did not receive the event');
assert.equal(core.matchesInterests(event,{all:false,events:{audience:[term('audience','children').id]},stories:{}},catalog.terms,[]),true,'All ages works for age interests');
process.env.MYKRTR_LINK_SECRET='a'.repeat(64);const token=security.unsubscribeToken('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');assert.equal(security.verifyUnsubscribe(token),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');assert.equal(security.verifyUnsubscribe(token+'x'),null);
const key=Buffer.from('test-signing-secret').toString('base64'),body=JSON.stringify({type:'email.delivered'}),stamp=String(Math.floor(now.getTime()/1000)),sig=createHmac('sha256',Buffer.from(key,'base64')).update('msg_1.'+stamp+'.'+body).digest('base64');
assert.equal(security.verifyWebhook(body,new Headers({'svix-id':'msg_1','svix-timestamp':stamp,'svix-signature':'v1,'+sig}),'whsec_'+key,now.getTime()).id,'msg_1');assert.throws(()=>security.verifyWebhook(body,new Headers({'svix-id':'msg_1','svix-timestamp':stamp,'svix-signature':'v1,wrong'}),'whsec_'+key,now.getTime()));
console.log('PASS: fallback editions, no-match/empty delivery, published-only selection, canonical deduplication, age matching, prior-recipient changes, DST, HTML escaping and signed links/webhooks.');

const morningStory={...news,published_at:'2026-12-05T12:30:00'};
const morningEdition=core.buildEdition({...member,preferences:{all:true,events:{},stories:{}}},[morningStory],[],[],catalog.terms,[],now);
assert.equal(morningEdition.stories.length,1,'UTC publication in the preceding hour remains eligible at 7 a.m. Central');
assert.match(core.displayPublication('2026-12-05T12:30:00'),/6:30 AM/);
assert.equal(core.contentFingerprint({a:1,b:2}),core.contentFingerprint({b:2,a:1}),'JSONB key ordering does not force reconciliation');

for(const fallback of [false,true]){
 const preview=core.renderEdition({version:1,date:'2026-12-05',fallback,events:[{...event,start_at:'2026-12-10T17:00:00'}],stories:[news],changes:[],ledger:[]},{origin:'https://www.krtrlocal.tv',unsubscribe:'https://www.krtrlocal.tv/unsubscribe',postal:'Business address'});
 assert.ok(preview.html.indexOf('>Local news</h2>')<preview.html.indexOf('>Community events</h2>'),'News precedes events in HTML');
 assert.ok(preview.text.indexOf('Local news')<preview.text.indexOf('Community events'),'News precedes events in plain text');
 assert.match(preview.html,/View event details/);
 const link=new URL(core.eventCalendarURL({...event,start_at:'2026-12-10T17:00:00'},'https://www.krtrlocal.tv'));
 assert.equal(link.hostname,'dlpc.krtrlocal.tv');assert.equal(link.searchParams.get('week_start'),'2026-12-10');assert.equal(link.searchParams.get('selected_event'),event.id);assert.equal(link.searchParams.get('view'),'calendar');
 assert.ok(preview.html.includes(link.href.replaceAll('&','&amp;')),'Rendered event link retains exact projection ID and event week');
}
console.log('PASS: news-first normal/fallback layouts and district-aware event pop-over links.');

const cancelledTitle=core.renderEdition({version:1,date:'2026-12-05',fallback:false,events:[],stories:[],changes:[{id:'c',before:event,after:{...event,title:'CANCELLED - Test event',event_status:'canceled'}}],ledger:[]},{origin:'https://www.krtrlocal.tv',unsubscribe:'https://www.krtrlocal.tv/unsubscribe',postal:'Business address',changeOnly:true});
assert.match(cancelledTitle.html,/color:#991b1b/);assert.match(cancelledTitle.html,/CANCELLED: Test event/);assert.match(cancelledTitle.text,/CANCELLED: Test event/);

for(const [state,prefix] of [['postponed','POSTPONED - AWAITING DETAILS: '],['rescheduled','RESCHEDULED: ']]){
 const rendered=core.renderEdition({version:1,date:'2026-12-05',fallback:false,events:[],stories:[],changes:[{id:'x',before:event,after:{...event,title:'Test event',event_status:state}}],ledger:[]},{origin:'https://www.krtrlocal.tv',unsubscribe:'https://www.krtrlocal.tv/unsubscribe',postal:'Business address',changeOnly:true});
 assert.ok(rendered.html.includes(prefix+'Test event'));assert.ok(rendered.text.includes(prefix+'Test event'));assert.doesNotMatch(rendered.html,/color:#991b1b/);
}

const communityEvent={...event,taxonomy:{...taxonomy,dimensions:{...taxonomy.dimensions,event_category:selection('event_category','library')}}};
assert.equal(core.matchesInterests(communityEvent,{all:false,events:{event_category:[term('event_category','library').id],geography:[term('geography','la-porte-city').id]},stories:{}},catalog.terms,[]),true,'Matching event type inside selected community is included');
assert.equal(core.matchesInterests(communityEvent,{all:false,events:{event_category:[term('event_category','library').id],geography:[term('geography','dysart').id]},stories:{}},catalog.terms,[]),false,'An event type never broadens the selected communities');

const trial=load('lib/mykrtr/trial.ts'),trialMember={entitlement:'pilot',entitled_from:'2027-01-01T06:00:00Z',entitled_until:'2027-02-01T06:00:00Z'};
assert.equal(trial.hasMembershipAccess(trialMember,Date.parse('2027-01-01T05:59:59.999Z')),false);
assert.equal(trial.hasMembershipAccess(trialMember,Date.parse('2027-01-01T06:00:00Z')),true);
assert.equal(trial.hasMembershipAccess(trialMember,Date.parse('2027-02-01T05:59:59.999Z')),true);
assert.equal(trial.hasMembershipAccess(trialMember,Date.parse('2027-02-01T06:00:00Z')),false);
assert.equal(trial.hasMembershipAccess({...trialMember,entitled_from:'invalid'},Date.parse('2027-01-02T00:00:00Z')),false);
