'use client';
import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { DETAIL_FIELDS, metadataQuality, type AccessibilityAssessment, type ContentKind, type ContentTaxonomy, type MetadataState, type TaxonomyTerm } from '../../../lib/contentTaxonomy';
import type { TaxonomyRegistry } from '../lib/contentTaxonomy';

const label = (s:string)=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
// Approved athletics activity terms; presentation filtering never removes saved metadata.
const schoolAthleticsActivities = new Set(['regular-season-competition','conference-competition','non-conference-competition','tournament','invitational','dual','triangular','quadrangular','meet','scrimmage','exhibition','playoff','district-competition','regional-competition','substate-competition','state-competition','championship','sports-camp','sports-clinic','team-practice','team-registration','team-tryouts','athletic-banquet','senior-night','alumni-game','sports-fundraiser']);
export function eventActivityChoices<T extends TaxonomyTerm>(terms:T[],category:string|undefined,selected:TaxonomyTerm[]=[],showAll=false):T[] {
  return category!=='school-athletics'||showAll?terms:terms.filter(t=>schoolAthleticsActivities.has(t.slug)||selected.some(s=>s.id===t.id));
}
const activityChoiceLabel=(t:TaxonomyTerm)=>t.slug==='regular-season-competition'?t.name+' (game/contest)':t.slug==='quadrangular'?t.name+' (quad)':t.name;
const numeric = new Set(['minimum_age','maximum_age','admission_price','minimum_admission_price','maximum_admission_price','capacity']);
export default function ContentTaxonomyFields({kind,value,registry,review=false,onMetadataChange,source={}}:{kind:ContentKind;value?:ContentTaxonomy|null;registry:TaxonomyRegistry;review?:boolean;onMetadataChange?:()=>void;source?:{title?:string|null;district?:string;legacyName?:string;legacyKind?:string}}) {
  const [metadata,setRawMetadata] = useState<ContentTaxonomy>(value || {version:1,dimensions:{},details:{}});
  const host=useRef<HTMLElement>(null);
  const [contextSource,setContextSource]=useState(source);
  useEffect(()=>{
    const form=host.current?.closest('form');if(!form)return;
    function read(e?:Event){if(e?.target instanceof Node&&host.current?.contains(e.target))return;const data=new FormData(form!);const select=form!.querySelector<HTMLSelectElement>('[name="classification_term_id"]');const legacy=select?.selectedOptions[0]?.textContent?.match(/^(.*?) \((sport|extra curricular|event type)\)/);setContextSource({...source,title:String(data.get('title')||source.title||''),district:String(data.get('district_key')||source.district||''),...(legacy?{legacyName:legacy[1],legacyKind:legacy[2]}:{})});}
    read();form.addEventListener('input',read);form.addEventListener('change',read);return()=>{form.removeEventListener('input',read);form.removeEventListener('change',read);};
  },[source.title,source.district,source.legacyName,source.legacyKind]);
  const [dirty,setDirty] = useState(false);
  function setMetadata(next:SetStateAction<ContentTaxonomy>) {setDirty(true);onMetadataChange?.();setRawMetadata(next);}
  const [searches,setSearches] = useState<Record<string,string>>({});
  const [allActivityTypes,setAllActivityTypes]=useState(false);
  const [editing,setEditing]=useState<Record<string,boolean>>({});
  const quality = metadataQuality(kind,metadata);
  function detail(key:string,val:string|boolean) {
    setMetadata(m=>{const details={...m.details}; if(val==='')delete details[key];else details[key]=numeric.has(key)?Number(val):val;return {...m,details};});
  }
  function choose(key:string,state:MetadataState|'',terms:TaxonomyTerm[]=[]) {
    setMetadata(m=>{const dimensions={...m.dimensions};if(state)dimensions[key]={state,terms:state==='known'?terms:[]};else delete dimensions[key];return {...m,dimensions};});
  }
  const basic = new Set([kind==='event'?'event_category':'news_category','geography',...(kind==='event'?['event_activity','audience','admission']:['news_topic'])]);
  const category=metadata.dimensions[kind==='event'?'event_category':'news_category']?.terms[0]?.slug;
  const schoolRequired=metadata.details.school_applicable??['school-athletics','school-activities'].includes(category||'');
  const sportRequired=metadata.details.sport_applicable??['school-athletics','youth-and-community-sports'].includes(category||'');
  const required=new Set([kind==='event'?'event_category':'news_category','geography',...(kind==='event'?['audience','admission']:[]),...(schoolRequired?['school']:[]),...(sportRequired?['sport']:[]),...((metadata.details.competition_level_applicable??sportRequired)?['competition_level']:[]),...((metadata.details.building_applicable??metadata.details.school_scope==='building_specific')?['building']:[])]);
  const activity=(metadata.dimensions.event_activity?.terms||[]).map(t=>t.slug).join(' ');
  const schoolContext=!!schoolRequired||!!metadata.dimensions.school||/school/.test(activity);
  const sportContext=!!sportRequired||!!metadata.dimensions.sport||/athletic|sports|team-practice/.test(activity);
  const context=new Set([...(kind==='event'&&(/camp|class|workshop|training|registration/.test(activity)||metadata.dimensions.registration)?['registration']:[]),...(schoolContext?['school']:[]),...(sportContext?['sport','competition_level']:[]),...((required.has('building')||metadata.dimensions.building)?['building']:[])]);
  const suggestions:{key:string;terms:TaxonomyTerm[];reason:string}[]=[];
  function suggest(key:string,names:string[],reason:string){if(metadata.dimensions[key]||!names.length)return;const terms=names.map(name=>registry.terms.find(t=>t.dimension===key&&t.available&&t.name.toLowerCase()===name.toLowerCase()));if(terms.every(Boolean))suggestions.push({key,terms:terms as TaxonomyTerm[],reason});}
  const title=contextSource.title||'';
  if(!/do not publish|\?\?\?|^test\b/i.test(title)){
    if(contextSource.legacyKind==='sport'&&contextSource.legacyName){const sport=contextSource.legacyName.replace(/^(boys|girls|coed)\s+/i,'');suggest('sport',[sport],'Existing structured sport classification: '+contextSource.legacyName);}
    if(contextSource.district==='dlpc'&&/^(UCSD|Union (?:High School|Middle School|Community School District))\b/i.test(title))suggest('school',['Union Community School District'],'Explicit school identity in title and matching district.');
    if(sportContext){const normalized=title.replace(/junior varsity/ig,'JV');const levels=[/\bJV\b/i.test(normalized)?'Junior Varsity':'',/\bvarsity\b/i.test(normalized)?'Varsity':'',/\bfreshman\b/i.test(normalized)?'Freshman':''].filter(Boolean);suggest('competition_level',levels,'Explicit competition level in title.');}
  }
  function dimension(d:TaxonomyRegistry['dimensions'][number]) {
    const selection=metadata.dimensions[d.key];
    const search=searches[d.key]||'';
    const availableTerms=registry.terms.filter(t=>t.dimension===d.key && (t.available || selection?.terms.some(s=>s.id===t.id))) as TaxonomyTerm[];
    const terms=d.key==='event_activity'?eventActivityChoices(availableTerms,category,selection?.terms||[],allActivityTypes):availableTerms;
    const open=editing[d.key]||(!selection&&required.has(d.key));
    return <fieldset key={d.key} className="grid gap-2 rounded border p-3"><legend className="font-semibold">{d.name} <span className="font-normal text-neutral-600">{required.has(d.key)?'Required':'Optional'}</span></legend>
      <p>{selection?.state==='known'?selection.terms.map(t=>t.name).join(', '):selection?.state==='unknown'?'Explicitly Unknown':selection?.state==='not_applicable'?'Not applicable':required.has(d.key)?'Missing required information':'Not supplied (optional)'}</p>
      {d.key==='event_activity'&&category==='school-athletics'&&<div className="grid gap-2 text-neutral-600"><p>Choose the athletic event or contest type, such as Meet, Invitational or Quadrangular (quad). Choose Wrestling, Basketball and other sports in Sport.</p><label className="flex items-center gap-2"><input type="checkbox" checked={allActivityTypes} onChange={e=>{setAllActivityTypes(e.target.checked);setSearches(m=>({...m,event_activity:''}));}}/>Show all activity types</label>{selection?.terms.some(t=>!schoolAthleticsActivities.has(t.slug))&&<p>Existing selections outside the athletics list are retained. Review or remove them only if appropriate.</p>}</div>}
      {d.key==='audience'&&<p className="text-neutral-600">Choose the specifically intended audience, not every possible attendee. All ages is sufficient on its own; individual age groups are unnecessary.</p>}
      <button type="button" className="w-fit rounded border px-3 py-1" onClick={()=>setEditing(m=>({...m,[d.key]:!open}))}>{open?'Done':selection?'Edit':'Add'}</button>
      {open&&<div className="grid gap-2">
        {terms.length>30&&<label>Find a classification<input type="search" value={search} onChange={e=>setSearches(m=>({...m,[d.key]:e.target.value}))} className="ml-2 rounded border p-2"/></label>}
        {!d.single&&selection?.state==='known'&&<div className="flex flex-wrap gap-2">{selection.terms.map(t=><button type="button" key={t.id} className="rounded border px-2 py-1" aria-label={'Remove '+t.name} onClick={()=>{const rest=selection.terms.filter(x=>x.id!==t.id);choose(d.key,rest.length?'known':'',rest);}}>{t.name} ×</button>)}</div>}
        <select aria-label={d.name} value={d.single&&selection?.state==='known'?selection.terms[0]?.id||'':''} onChange={e=>{
          const t=terms.find(t=>t.id===e.target.value);if(!t)return;
          if(t.slug==='unknown')choose(d.key,'unknown');else if(t.slug==='not-applicable')choose(d.key,'not_applicable');else choose(d.key,'known',d.single?[t]:[...(selection?.state==='known'?selection.terms.filter(x=>x.id!==t.id):[]),t]);
        }} className="rounded border p-2"><option value="">{d.single?'Select classification':'Add classification'}</option>{terms.filter(t=>!search||(d.key==='event_activity'?activityChoiceLabel(t):t.name).toLowerCase().includes(search.toLowerCase())||selection?.terms.some(s=>s.id===t.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(t=><option key={t.id} value={t.id} disabled={!registry.terms.find(r=>r.id===t.id)?.available}>{d.key==='event_activity'?activityChoiceLabel(t):t.name}{!registry.terms.find(r=>r.id===t.id)?.available?' (unavailable; retained)':''}</option>)}</select>
        <div className="flex flex-wrap gap-2">{!['event_category','news_category','geography'].includes(d.key)&&<><button type="button" className="rounded border px-2 py-1" onClick={()=>choose(d.key,'unknown')}>Unknown</button>{!required.has(d.key)&&<button type="button" className="rounded border px-2 py-1" onClick={()=>choose(d.key,'not_applicable')}>Not applicable</button>}</>}<button type="button" className="rounded border px-2 py-1" onClick={()=>choose(d.key,'')}>Clear</button></div>
      </div>}
    </fieldset>;
  }
  return <section ref={host} className="grid gap-4 rounded border bg-white p-4 text-sm">
    <h2 className="text-lg font-semibold">{review?'Check saved classifications':'Content classification'}</h2>
    <p>Review the essential and relevant classifications below. Saved values are preselected. Optional blanks need no action; use Unknown only when useful. Warnings do not prevent publication. Venue location does not determine geographic relevance.</p>
    <input type="hidden" name="content_taxonomy" value={JSON.stringify(!value&&!dirty?null:metadata)} />
    <div className="grid gap-3 md:grid-cols-2">{[kind==='event'?'event_category':'news_category',...(kind==='event'?[...(category==='school-athletics'?['sport']:[]),'event_activity']:['news_topic']),'geography',...(kind==='event'?['audience','admission']:[])].map(k=>registry.dimensions.find(d=>d.key===k)).filter((d):d is TaxonomyRegistry['dimensions'][number]=>!!d).map(dimension)}</div>
    {context.size>0&&<section className="grid gap-3"><h3 className="font-semibold">Classifications relevant to this content</h3><p>Each field is independently conditional. District-wide content does not need a building. All other athletics details remain optional under Advanced.</p><div className="grid gap-3 md:grid-cols-2">{registry.dimensions.filter(d=>context.has(d.key)&&d.applies_to.includes(kind)&&!(category==='school-athletics'&&d.key==='sport')).map(dimension)}</div></section>}
    {suggestions.length>0&&<aside className="grid gap-2 rounded border border-blue-300 p-3"><h3 className="font-semibold">Suggested classifications - check and apply</h3>{suggestions.map(s=><p key={s.key}>{label(s.key)}: {s.terms.map(t=>t.name).join(', ')}. {s.reason}</p>)}<button type="button" className="w-fit rounded border p-2" onClick={()=>setMetadata(m=>({...m,dimensions:{...Object.fromEntries(suggestions.filter(s=>!m.dimensions[s.key]).map(s=>[s.key,{state:'known',terms:s.terms}])),...m.dimensions}}))}>Use these suggestions</button><p>Suggestions fill missing fields only and are not saved until you save the record.</p></aside>}
    {kind==='event'&&(/food|dining|fundrais/.test(category||'')||/meal|breakfast|dinner|supper|food/.test(activity))&&<details><summary className="cursor-pointer font-semibold">Meal and menu information (optional)</summary><label className="grid gap-1">Menu information<input maxLength={2000} value={String(metadata.details.menu_information||'')} onChange={e=>detail('menu_information',e.target.value)} className="rounded border p-2"/></label></details>}
    {(metadata.dimensions.organization?.terms||[]).map(t=>{
      const defaults=registry.entities.find(e=>e.term_id===t.id)?.defaults as ContentTaxonomy|undefined;
      return defaults?.version===1&&Object.values(defaults.dimensions).every(s=>s.state!=='known'||s.terms.every(t=>registry.terms.some(r=>r.id===t.id&&r.available)))?<button key={t.id} type="button" className="w-fit rounded border p-2" onClick={()=>setMetadata(m=>({...m,dimensions:{...defaults.dimensions,...m.dimensions},details:{...defaults.details,...m.details}}))}>Suggest reviewed defaults for {t.name} - review before saving</button>:null;
    })}
    <details><summary className="cursor-pointer font-semibold">Advanced and optional classifications — open only as needed</summary><div className="grid gap-4 py-3">
      <details><summary className="cursor-pointer">Applicability and school scope overrides (use only when needed)</summary><div className="grid gap-3 py-3"><label className="grid gap-1">School scope<select value={String(metadata.details.school_scope || '')} onChange={e=>detail('school_scope',e.target.value)} className="rounded border p-2"><option value="">Not reviewed</option><option value="district_wide">District-wide - no building required</option><option value="building_specific">Building-specific</option><option value="unknown">Unknown scope</option><option value="not_applicable">Not applicable</option></select></label>
      {['school','building','sport','competition_level','organization'].map(key=><label key={key} className="grid gap-1">{label(key)} applicability<select value={metadata.details[key+'_applicable']===undefined?'':String(metadata.details[key+'_applicable'])} onChange={e=>{if(e.target.value==='')setMetadata(m=>{const details={...m.details};delete details[key+'_applicable'];return {...m,details};});else detail(key+'_applicable',e.target.value==='true');}} className="rounded border p-2"><option value="">Use content context</option><option value="true">Applicable</option><option value="false">Not applicable</option></select></label>)}
      </div></details>
      {registry.dimensions.filter(d=>d.applies_to.includes(kind)&&!basic.has(d.key)&&!context.has(d.key)).map(dimension)}
    </div></details>
    <details><summary className="cursor-pointer font-semibold">Admission, registration, accessibility, and contextual details</summary><div className="grid gap-3 py-3 md:grid-cols-2">{DETAIL_FIELDS.filter(k=>!k.endsWith('_applicable')&&k!=='school_scope').map(key=><label key={key} className="grid gap-1">{label(key)}{key==='contact_information'?' (editorial only)':''}<input type={numeric.has(key)?'number':key.endsWith('_url')?'url':key.endsWith('_deadline')?'datetime-local':'text'} min={numeric.has(key)?0:undefined} step={numeric.has(key)?'any':undefined} maxLength={2000} value={String(metadata.details[key]??'')} onChange={e=>detail(key,e.target.value)} className="rounded border p-2"/></label>)}</div></details>
    <details><summary className="cursor-pointer font-semibold">Verified accessibility assessments</summary><p>Optional: assess only attributes for which you have information. No blanket Unknown assessment is required. Do not infer accessibility from the organizer or venue.</p><div className="grid gap-3 py-3">{registry.terms.filter(t=>t.dimension==='accessibility').map(t=><details key={t.id} className="rounded border p-2"><summary className="cursor-pointer">{t.name}{metadata.accessibility?.[t.id]?' - '+label(metadata.accessibility[t.id].state):' (not assessed; optional)'}</summary><select aria-label={t.name+' verification'} value={metadata.accessibility?.[t.id]?.state||''} onChange={e=>setMetadata(m=>{const accessibility={...m.accessibility};if(!e.target.value)delete accessibility[t.id];else accessibility[t.id]={state:e.target.value as AccessibilityAssessment['state'],notes:accessibility[t.id]?.notes||''};return {...m,accessibility};})} className="rounded border p-2"><option value="">Not assessed (optional)</option><option value="verified_available">Verified available</option><option value="verified_unavailable">Verified unavailable</option><option value="unknown">Unknown</option><option value="not_applicable">Not applicable</option></select>{metadata.accessibility?.[t.id]&&<label>Verification notes<input maxLength={2000} value={metadata.accessibility[t.id].notes} onChange={e=>setMetadata(m=>({...m,accessibility:{...m.accessibility,[t.id]:{...m.accessibility![t.id],notes:e.target.value}}}))} className="rounded border p-2"/></label>}</details>)}</div></details>
    {quality.errors.length>0&&<div className="rounded border border-amber-400 p-3"><strong>Required before publication</strong><ul className="list-disc pl-5">{quality.errors.map(e=><li key={e}>{e}</li>)}</ul></div>}
    {quality.warnings.length>0&&<details className="rounded border p-3"><summary className="cursor-pointer font-semibold">Optional review notes ({quality.warnings.length}) - publication permitted</summary><ul className="list-disc pl-5">{quality.warnings.map(e=><li key={e}>{e}</li>)}</ul></details>}
  </section>;
}
