import {emailFrame,emailImageURL} from './emailLayout';
import {eventDisplayTitle} from '../eventPresentation';
import {matchesTaxonomy,type ContentTaxonomy,type TaxonomyTerm} from '../contentTaxonomy';
export type Preferences={all:boolean;events:Record<string,string[]>;stories:Record<string,string[]>};
export type Member={id:string;user_id:string;display_name:string;cadence:'daily'|'weekly';preferences:Preferences;include_news:boolean;change_emails:boolean;preference_version:number};
export type Content={id:string;source:string;kind:'event'|'story';title:string;district_key:string;status:string;start_at?:string|null;end_at?:string|null;published_at?:string|null;location?:string;tease?:string;slug?:string|null;event_status?:string;image_url?:string|null;image_alt?:string|null;taxonomy:ContentTaxonomy|null};
export type Seen={kind:string;source_id:string;snapshot:Content;sent_at:string};
export type Change={id:string;sequence?:number;source_id:string;occurred_at:string;before_data:any;after_data:any};
export const changeOrder=(a:Change,b:Change)=>(b.sequence||0)-(a.sequence||0)||b.occurred_at.localeCompare(a.occurred_at)||b.id.localeCompare(a.id);
export const contentFingerprint=(value:unknown)=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export type Edition={version:1;date:string;fallback:boolean;events:Content[];stories:Content[];changes:Array<{id:string;before:any;after:Content}>;ledger:Array<{kind:string;source:string;snapshot:any}>};
export function centralTime(now=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now).replace(' ','T');}
export function addDays(day:string,n:number){return new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);}
/** Used only for midnight and 5 a.m.; neither falls in the DST transition gap. */
export function centralInstant(day:string,hour=5){const target=Date.parse(day+'T'+String(hour).padStart(2,'0')+':00:00Z');let epoch=target;for(let n=0;n<3;n++)epoch+=target-Date.parse(centralTime(new Date(epoch))+'Z');return new Date(epoch);}
const naive=(value?:string|null)=>(value||'').replace(' ','T').replace(/Z$/,'');
// CMS story publication timestamps preserve UTC; event schedule timestamps are district-local.
export function publicationEpoch(value?:string|null){if(!value)return NaN;const text=value.replace(' ','T');return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(text)?text:text+'Z');}
export function inWindow(item:Content,day:string,days:number){const start=naive(item.start_at),end=naive(item.end_at)||start;return !!start&&start<addDays(day,days)+'T00:00:00'&&end>=day+'T00:00:00';}
export function matchesInterests(item:Content,p:Preferences,terms:TaxonomyTerm[],edges:Array<{parent_id:string;child_id:string}>){
 const f=item.kind==='event'?p.events:p.stories;
 if(f.geography?.length&&!matchesTaxonomy(item.taxonomy,{geography:f.geography},edges,terms))return false;
 if(p.all)return true;
 const narrow=['school','building','sport','competition_level','admission'];
 if(!matchesTaxonomy(item.taxonomy,Object.fromEntries(Object.entries(f).filter(([k])=>narrow.includes(k))),edges,terms))return false;
 const interests=Object.entries(f).filter(([k,v])=>k!=='geography'&&!narrow.includes(k)&&v.length);
 return !interests.length||interests.some(([key,ids])=>matchesTaxonomy(item.taxonomy,{[key]:ids},edges,terms));
}
export const FALLBACK_TITLE='No matches for your selected interests';
export const FALLBACK_TEXT="No news or events match your selected interests for today's edition. To help you stay connected, we've included our latest news story and today's community events below. These selections may fall outside your preferences.";
const eventStatus=(e:Content)=>e.event_status==='canceled'?'CANCELLED':e.event_status==='postponed'?'POSTPONED - new date not announced':e.event_status&&e.event_status!=='scheduled'?e.event_status.toUpperCase():'';
export function buildEdition(member:Member,items:Content[],seen:Seen[],changes:Change[],terms:TaxonomyTerm[],edges:Array<{parent_id:string;child_id:string}>,now=new Date()):Edition{
 const clock=centralTime(now),day=clock.slice(0,10),unique=new Map<string,Content>();
 // Only published, already-eligible material. Content acquisition failures must throw, never pretend to be an empty inventory.
 for(const i of items.filter(i=>i.status==='published'&&(i.kind!=='story'||publicationEpoch(i.published_at)<=now.getTime())).sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||'')||a.id.localeCompare(b.id)))if(!unique.has(i.kind+':'+i.source))unique.set(i.kind+':'+i.source,i);
 const all=[...unique.values()],events=all.filter(i=>i.kind==='event').sort((a,b)=>naive(a.start_at).localeCompare(naive(b.start_at))||a.id.localeCompare(b.id)),stories=all.filter(i=>i.kind==='story');
 const updates:Edition['changes']=[];
 for(const event of events){const previous=seen.find(s=>s.kind==='event'&&s.source_id===event.source);if(!previous)continue;
 const change=changes.filter(c=>c.source_id===event.source&&Date.parse(c.occurred_at)>Date.parse(previous.sent_at)).sort(changeOrder)[0];
 if(!change||!inWindow(event,day,7)&&!inWindow(previous.snapshot,day,7))continue;
 const before=previous.snapshot,after=event;
 if(before.start_at===after.start_at&&before.end_at===after.end_at&&before.location===after.location&&(before.event_status||'scheduled')===(after.event_status||'scheduled'))continue;
 updates.push({id:change.id,before,after});}
 let matchingEvents=events.filter(i=>inWindow(i,day,7)&&matchesInterests(i,member.preferences,terms,edges)&&!updates.some(c=>c.after.source===i.source));
 let matchingStories=member.include_news?stories.filter(i=>publicationEpoch(i.published_at)>=centralInstant(addDays(day,-7),0).getTime()&&matchesInterests(i,member.preferences,terms,edges)&&!seen.some(s=>s.kind==='story'&&s.source_id===i.source)):[];
 const fallback=matchingEvents.length+matchingStories.length+updates.length===0;
 if(fallback){matchingEvents=events.filter(i=>inWindow(i,day,1));matchingStories=stories.slice(0,1);}
 const ledger=[...matchingEvents,...matchingStories,...updates.map(c=>c.after)].map(i=>({kind:i.kind,source:i.source,snapshot:i}));
 return {version:1,date:day,fallback,events:matchingEvents,stories:matchingStories,changes:updates,ledger};
}
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function displayDate(value?:string|null){if(!value)return 'Not announced';const v=naive(value);return new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(v+'Z'))+' Central';}
export function displayPublication(value?:string|null){const time=publicationEpoch(value);return Number.isFinite(time)?new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(time))+' Central':'Date not supplied';}
export function eventCalendarURL(event:Content,origin:string){
 const url=new URL('/calendar',origin);
 if(['dlpc','vs','bc'].includes(event.district_key)&&/(^|\.)krtrlocal\.tv$/.test(url.hostname))url.hostname=event.district_key+'.krtrlocal.tv';
 url.searchParams.set('view','calendar');url.searchParams.set('week_start',(event.start_at||'').slice(0,10));url.searchParams.set('selected_event',event.id);return url.href;
}
export function renderEdition(edition:Edition,config:{origin:string;unsubscribe:string;postal:string;changeOnly?:boolean}){
 const eventText=(e:Content)=>[eventDisplayTitle(e),(eventStatus(e)?eventStatus(e)+': ':'')+(e.event_status==='postponed'?'Previously scheduled: ':'')+displayDate(e.start_at)+(e.end_at?' - '+displayDate(e.end_at):''),e.location||'Location not supplied',eventCalendarURL(e,config.origin)].join('\n');
 const eventHTML=(e:Content)=>{const image=emailImageURL(e.image_url,176);return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid #dce1e8;margin:0 0 24px"><tr>${image?`<td class="event-thumb" width="104" valign="top" style="width:104px;padding:4px 16px 24px 0"><img src="${esc(image)}" width="88" alt="${esc(e.image_alt||'')}" style="display:block;width:88px;height:auto;border:0"></td>`:''}<td class="event-copy" valign="top" style="padding:0 0 24px;font:18px/1.6 Arial,sans-serif"><h3 style="margin:0 0 12px;font-size:21px;line-height:1.35"><a style="color:${e.event_status==='canceled'?'#991b1b':'#18232b'};text-decoration:underline" href="${esc(eventCalendarURL(e,config.origin))}">${esc(eventDisplayTitle(e))}</a></h3><p style="margin:0 0 8px">${e.event_status==='postponed'?'Previously scheduled: ':''}${esc(displayDate(e.start_at))}${e.end_at?' – '+esc(displayDate(e.end_at)):''}</p><p style="margin:0 0 12px;color:#465265">${esc(e.location||'Location not supplied')}</p><a style="display:inline-block;padding:8px 0;color:#24263d" href="${esc(eventCalendarURL(e,config.origin))}">View event details<span style="font-size:0;line-height:0">: ${esc(eventDisplayTitle(e))}</span></a></td></tr></table>`;};
 const storyHTML=(s:Content)=>{const image=emailImageURL(s.image_url,1040);return `<div style="margin:0 0 32px">${image?`<img src="${esc(image)}" width="520" alt="${esc(s.image_alt||'')}" style="display:block;width:100%;max-width:520px;height:auto;border:0;margin:0 0 20px">`:''}<h3 style="margin:0 0 12px;font-size:24px;line-height:1.35"><a style="color:#24263d;text-decoration:underline" href="${esc(new URL('/stories/'+encodeURIComponent(s.slug||s.id),config.origin).href)}">${esc(s.title)}</a></h3><p style="margin:0 0 12px;color:#465265;font-size:16px">Published ${esc(displayPublication(s.published_at))}</p>${s.tease?`<p style="margin:0">${esc(s.tease)}</p>`:''}</div>`;};
 const restored=(c:Edition['changes'][number])=>['canceled','postponed'].includes(c.before.event_status)&&['scheduled','rescheduled'].includes(c.after.event_status||'scheduled');
 const changeText=edition.changes.map(c=>(restored(c)?'RESTORED: ':'')+eventText(c.after)+'\nPreviously: '+displayDate(c.before.start_at)+(c.before.end_at?' - '+displayDate(c.before.end_at):'')+'; '+(c.before.location||'')+'; '+(c.before.event_status||'scheduled'));
 const heading=config.changeOnly?'Important event changes':'My KRTR Local';
 const text=[heading,edition.date,...(edition.fallback?[FALLBACK_TITLE,FALLBACK_TEXT]:[]),...(!config.changeOnly?['Local news',...(edition.stories.length?edition.stories.map(s=>s.title+'\nPublished '+displayPublication(s.published_at)+'\n'+new URL('/stories/'+encodeURIComponent(s.slug||s.id),config.origin).href):['No published news story is available.']),'Community events',...(edition.events.length?edition.events.map(eventText):['No events are listed for this edition.'])]:[]),...(changeText.length?['Important event changes',...changeText]:[]),'Manage preferences: '+new URL('/my-krtr',config.origin).href,'Unsubscribe: '+config.unsubscribe,config.postal].join('\n\n');
 const section=(title:string,body:string)=>`<h2 style="font-size:25px;line-height:1.3;margin:32px 0 24px;padding-bottom:14px;border-bottom:2px solid #24263d;color:#24263d">${title}</h2>${body}`;
 const notice=edition.fallback?`<div style="padding:20px;border:2px solid #795300;background:#fff4d6;color:#513800"><h2 style="font-size:23px;line-height:1.3;margin:0 0 12px">${esc(FALLBACK_TITLE)}</h2><p style="margin:0">${esc(FALLBACK_TEXT)}</p></div>`:'';
 const news=!config.changeOnly?section('Local news',edition.stories.length?edition.stories.map(storyHTML).join(''):'<p>No published news story is available.</p>'):'';
 const changes=edition.changes.length?section('Important event changes',edition.changes.map(c=>(restored(c)?'<p><strong>RESTORED</strong></p>':'')+eventHTML(c.after)+`<div style="padding:16px;background:#f0f2f6;margin:0 0 28px"><strong>Previously:</strong> ${esc(displayDate(c.before.start_at))}${c.before.end_at?' – '+esc(displayDate(c.before.end_at)):''}; ${esc(c.before.location)}; ${esc(c.before.event_status||'scheduled')}</div>`).join('')):'';
 const events=!config.changeOnly?section('Community events',edition.events.length?edition.events.map(eventHTML).join(''):'<p>No events are listed for this edition.</p>'):'';
 const html=emailFrame({title:heading,date:edition.date,origin:config.origin,unsubscribe:config.unsubscribe,postal:config.postal,preheader:edition.fallback?FALLBACK_TITLE:config.changeOnly?'Important updates to events you received.':'Local news and community events selected for you.',body:notice+news+changes+events});

 return {subject:(config.changeOnly?'Event update':edition.fallback?'My KRTR Local — community update':'My KRTR Local')+' — '+edition.date,html,text};
}
