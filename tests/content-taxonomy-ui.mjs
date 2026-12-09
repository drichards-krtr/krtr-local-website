import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync,existsSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
const require=createRequire(import.meta.url),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function load(file) {
 const filename=path.resolve(file),module={exports:{}};
 const code=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const local=name=>{if(!name.startsWith('.'))return require(name);const base=path.resolve(path.dirname(filename),name);return load(existsSync(base+'.tsx')?base+'.tsx':base+'.ts');};
 vm.runInThisContext('(function(require,module,exports){'+code+'})',{filename})(local,module,module.exports);
 return module.exports;
}
const Fields=load('apps/nrcs/components/ContentTaxonomyFields.tsx').default,catalog=JSON.parse(readFileSync('lib/content-taxonomy-v1.json','utf8'));
const registry={...catalog,terms:catalog.terms.map(t=>({...t,available:true})),edges:[],entities:[]};
const event=renderToStaticMarkup(React.createElement(Fields,{kind:'event',registry}));
assert.match(event,/Primary event category/);assert.match(event,/Event activity types/);assert.match(event,/Geographic relevance/);assert.match(event,/Verified accessibility assessments/);
assert.match(event,/Unknown/);assert.match(event,/Not applicable/);assert.match(event,/value="null"/,'Untouched historical metadata stays null rather than blocking unrelated edits');
const story=renderToStaticMarkup(React.createElement(Fields,{kind:'story',registry}));
assert.match(story,/Primary news category/);assert.match(story,/News topics/);assert.doesNotMatch(story,/Primary event category/);
console.log('Story/event field rendering, independent primary/activity controls, context controls, accessibility states, and legacy preservation passed.');
const Review=load('apps/nrcs/components/TaxonomyReview.tsx').default;
const reference={district_key:'dlpc',status:'published',content_taxonomy:{version:1,dimensions:{registration:{state:'unknown',terms:[]}},details:{}},review:'unreviewed',changedSinceReview:false,sync:null};
const reviewRows=[{...reference,id:'1',kind:'event',title:'Reviewed ongoing record',start_at:'2026-11-30T10:00:00',end_at:'2026-12-05T12:00:00',review:'reviewed'},
 {...reference,id:'2',kind:'event',title:'Remaining event',start_at:'2026-12-04T08:00:00',end_at:'2026-12-04T09:00:00'},
 {...reference,id:'3',kind:'event',title:'Outside date scope',start_at:'2026-12-03T08:00:00',end_at:'2026-12-03T09:00:00'}];
const reviewPage=renderToStaticMarkup(React.createElement(Review,{records:reviewRows,registry,district:'dlpc',districts:[{key:'dlpc',name:'DLPC'}],preferences:{}}));
assert.match(reviewPage,/2 total/);assert.match(reviewPage,/1 reviewed/);assert.match(reviewPage,/1 remaining/);
assert.match(reviewPage,/Remaining event/);assert.doesNotMatch(reviewPage,/Reviewed ongoing record|Outside date scope/,'Reviewed Unknown records do not reenter the remaining queue; ended-before-cutoff records are excluded');
const newsPage=renderToStaticMarkup(React.createElement(Review,{records:[
 {...reference,id:'4',kind:'story',title:'Before Central midnight',publishedAt:'2026-11-01T04:30:00Z'},
 {...reference,id:'5',kind:'story',title:'At Central midnight',publishedAt:'2026-11-01T05:00:00Z'}],registry,district:'dlpc',districts:[{key:'dlpc',name:'DLPC'}],preferences:{district:'dlpc',kind:'story',from:'2026-11-01'}}));
assert.match(newsPage,/1 total/);assert.match(newsPage,/At Central midnight/);assert.doesNotMatch(newsPage,/Before Central midnight/);
console.log('Review queues preserve completed Unknown reviews and apply inclusive event overlap and Central publication boundaries.');

const select=(dimension,name)=>({state:'known',terms:[catalog.terms.find(t=>t.dimension===dimension&&t.name===name)]});
const athletic={version:1,dimensions:{event_category:select('event_category','School Athletics'),geography:select('geography','La Porte City'),audience:select('audience','All ages'),admission:{state:'unknown',terms:[]},school:select('school','Union Community School District'),sport:select('sport','Basketball'),competition_level:select('competition_level','Varsity')},details:{school_scope:'district_wide'}};
const athleticHtml=renderToStaticMarkup(React.createElement(Fields,{kind:'event',registry,value:athletic,review:true}));
const beforeAdvanced=athleticHtml.split('Advanced and optional classifications')[0];
assert.match(beforeAdvanced,/Union Community School District/);assert.match(beforeAdvanced,/Basketball/);assert.match(beforeAdvanced,/Varsity/);assert.match(beforeAdvanced,/All ages/);
assert.doesNotMatch(beforeAdvanced,/aria-label="(?:School|Sport|Competition level|Intended audience)"/,'Saved classifications start as compact summaries');
assert.doesNotMatch(athleticHtml,/<details[^>]* open/,'Optional sections start collapsed');
assert.doesNotMatch(athleticHtml,/Missing required information/,'District-wide athletics needs no building');
assert.match(athleticHtml,/Optional blanks need no action/);
assert.ok(event.indexOf('Primary event category')<event.indexOf('Geographic relevance'));
const suggestionHtml=renderToStaticMarkup(React.createElement(Fields,{kind:'event',registry,value:{version:1,dimensions:{event_category:athletic.dimensions.event_category},details:{}},source:{title:'UCSD JV Basketball',district:'dlpc',legacyKind:'sport',legacyName:'Basketball'}}));
assert.match(suggestionHtml,/Suggested classifications/);assert.match(suggestionHtml,/Explicit competition level in title/);
const unknownHtml=renderToStaticMarkup(React.createElement(Fields,{kind:'event',registry,value:{...athletic,dimensions:{...athletic.dimensions,competition_level:{state:'unknown',terms:[]}}},source:{title:'UCSD JV Basketball',district:'dlpc'}}));
assert.doesNotMatch(unknownHtml,/Explicit competition level in title/,'Suggestions preserve an explicitly Unknown selection');
console.log('Compact review, conditional athletics, collapsed optional fields, and nonoverwriting suggestions passed.');

const {eventActivityChoices}=load('apps/nrcs/components/ContentTaxonomyFields.tsx');
const activityTerms=registry.terms.filter(t=>t.dimension==='event_activity');
const sportsChoices=eventActivityChoices(activityTerms,'school-athletics');
for(const slug of ['meet','invitational','dual','triangular','quadrangular','tournament','regular-season-competition'])assert.ok(sportsChoices.some(t=>t.slug===slug),slug+' available for school athletics');
for(const slug of ['bingo','storytime','pancake-breakfast','adult-league'])assert.ok(!sportsChoices.some(t=>t.slug===slug),slug+' excluded from focused athletics picker');
const retained=activityTerms.find(t=>t.slug==='bingo');
assert.ok(eventActivityChoices(activityTerms,'school-athletics',[retained]).includes(retained),'Existing out-of-context selections are retained');
assert.equal(eventActivityChoices(activityTerms,'school-athletics',[],true).length,activityTerms.length,'Full taxonomy remains accessible');
assert.equal(eventActivityChoices(activityTerms,'library').length,activityTerms.length,'Other categories remain unchanged');
assert.ok(beforeAdvanced.indexOf('Sport Required')<beforeAdvanced.indexOf('Event activity types'),'Sport appears beside contest type for school athletics');
assert.match(beforeAdvanced,/Choose Wrestling, Basketball and other sports in Sport/);
console.log('School athletics choices focus on athletic contests, keep saved exceptions and expose the separate sport selector.');
