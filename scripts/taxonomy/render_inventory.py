"""Render a private, read-only production baseline. Never edits content or infers missing facts."""
from pathlib import Path
import json,html,collections

ROOT=Path(__file__).resolve().parents[2]
data=json.loads((ROOT/'work/taxonomy/production-baseline.json').read_text(encoding='utf-8'))
out=Path(r'C:\Users\Dan\Documents\Codex\2026-12-04\nam\outputs')
out.mkdir(parents=True,exist_ok=True)
n,c=data['nrcs'],data['cms']
escape=lambda v:html.escape(str(v or ''))
category_map={'LPC Government':'Government + La Porte City relevance','Dysart Government':'Government + Dysart relevance','School Sports':'Sports; independently review school/sport/level','School Activities':'Education; review topics and school scope','Sports Leagues':'Sports; review sport and level','Morning Kickstart':'Product: Morning Kickstart; primary subject requires review','Noon Nugget':'Product: Noon Nugget; primary subject requires review','Evening Recap':'Product: Evening Recap; primary subject requires review','Agriculture':'Agriculture','Elections':'Elections & Civic Participation'}
records=[]
for s in n['stories']:
 records.append(dict(source='NRCS',kind='Story',id=s['id'],title=s['title'],status=s['lifecycle_state'],legacy=s.get('category') or '(missing)',tags=[t['name'] for t in s.get('tags') or []],link='/stories/'+s['id'],suggestion=category_map.get(s.get('category'),'Review primary subject; retain existing geography/program tags separately.'),required=['Primary news category','Geographic relevance'],warnings=['Additional news topics','Review school/sport/building applicability independently','Review applicable organizations'],original=s))
for e in n['events']:
 suggestion='Review primary event category independently of legacy activity.'
 if e.get('classification') in ('Library','Museum','City Council','School Board'):
  suggestion={'Library':'Primary candidate: Library','Museum':'Primary candidate: History & Heritage','City Council':'Primary candidate: Government & Civic; activity: City council meeting','School Board':'Primary candidate: Government & Civic; activity: School board meeting'}[e['classification']]
 elif e.get('classification_kind')=='sport':suggestion='Review School Athletics versus Youth & Community Sports; split underlying sport from team designation. Do not infer level or admission.'
 records.append(dict(source='NRCS',kind='Event',id=e['id'],title=e['title'],status=e['status'],legacy=e.get('classification') or '(missing)',tags=[],link='/events/'+e['id'],suggestion=suggestion,required=['Primary event category','Geographic relevance','Explicit audience selection','Explicit admission selection'],warnings=['Additional activity types','Registration information','Organizer; independent school/building/sport/level applicability'],original=e))
for s in c['stories']:
 if s.get('nrcs_story_id'):continue
 records.append(dict(source='CMS only',kind='Story',id=s['id'],title=s['title'],status=s['status'],legacy=(s.get('nrcs_category') or {}).get('name') or '(legacy tags only)',tags=s.get('tags') or [],link=None,suggestion='Resolve canonical NRCS linkage before mapping. Preserve CMS URL and publication status.',required=['Primary news category','Geographic relevance'],warnings=['Additional news topics','Unresolved canonical linkage'],original=s))
summary=dict(generated_at=n['generated_at'],scope='All NRCS stories plus CMS-only stories; forward-looking and ongoing events across all editorial statuses at the December 4, 2026 report cutoff',nrcs_stories=len(n['stories']),cms_only_story_records=sum(r['source']=='CMS only' for r in records),nrcs_forward_events=len(n['events']),cms_forward_events=len(c['events']),legacy_story_category_missing=sum(not s.get('category_id') for s in n['stories']),legacy_forward_event_class_missing=sum(not e.get('classification_term_id') for e in n['events']),publication_changed=False,backfill_applied=False)
(out/'KRTR-Taxonomy-Baseline.json').write_text(json.dumps(dict(summary=summary,records=records,cms_projections=c),ensure_ascii=False,indent=2),encoding='utf-8')
rows=[]
for r in records:
 title=escape(r['title'])
 # Host names are not independently confirmed; links are repository UI paths instead of guessed hosts.
 path=('/stories/' if r['kind']=='Story' else '/events/')+r['id'] if r['source']=='NRCS' else '/cms/stories/'+r['id']
 rows.append('<tr><td>'+escape(r['source'])+' '+escape(r['kind'])+'<br><strong>'+title+'</strong><br><code>'+escape(r['id'])+'</code><br>Editor path: <code>'+escape(path)+'</code></td><td>'+escape(r['status'])+'</td><td>'+escape(r['legacy'])+'<br>'+escape(', '.join(r['tags']))+'</td><td>'+escape('; '.join(r['required']))+'</td><td>'+escape('; '.join(r['warnings']))+'</td><td>'+escape(r['suggestion'])+'</td></tr>')
statuses=collections.Counter((r['source'],r['kind'],r['status']) for r in records)
statusrows=''.join('<tr><td>'+escape(' / '.join(k))+'</td><td>'+str(v)+'</td></tr>' for k,v in sorted(statuses.items()))
report='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KRTR Taxonomy Metadata Baseline</title><style>body{font:17px/1.5 system-ui;margin:32px;color:#17232d}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border:1px solid #bbb;padding:10px;text-align:left;vertical-align:top}th{background:#edf2f5}code{overflow-wrap:anywhere}.note{padding:16px;background:#fff3d2}h1{font-size:30px}</style><h1>KRTR taxonomy metadata baseline</h1>'''
report+='<p>Read-only production snapshot: '+escape(n['generated_at'])+'. Event cutoff refined to the report run time on December 4, 2026 (Central). Includes future starts and events still ongoing, across all editorial statuses.</p>'
report+='<p class="note"><strong>Pre-migration baseline, not completed cleanup.</strong> New master metadata has not been applied in production. Every listed record requires review against the expanded requirements; existing legacy categories/tags remain preserved. Missing information has not been relabeled Unknown or Not applicable. No content has been unpublished, edited, or backfilled. Mapping suggestions are candidates for editorial review, not verified facts.</p>'
report+=f"<p><strong>{len(n['stories'])} NRCS stories + {summary['cms_only_story_records']} CMS-only story records; {len(n['events'])} forward-looking/ongoing NRCS events.</strong> CMS has {len(c['events'])} corresponding forward event projections and no forward CMS-only events. Canonical linkage for CMS-only stories needs review before treating these as additional unique articles.</p>"
report+=f"<p>Within the old metadata, {summary['legacy_story_category_missing']} NRCS stories lack a legacy primary category and {summary['legacy_forward_event_class_missing']} forward events lack a legacy classification. New multi-dimensional gaps are broader than those legacy counts. Historic-story cleanup is secondary and does not block project acceptance.</p>"
report+='<h2>Scope by status</h2><table><tr><th>Source / type / status</th><th>Records</th></tr>'+statusrows+'</table><h2>Record-by-record review inventory</h2><p>Required gaps describe requirements for a future publication action. They do not revoke current publication. School/building/sport/level requirements must be reviewed independently from content nature, without assuming that every school event needs a building.</p><table><thead><tr><th>Record</th><th>Status</th><th>Current legacy metadata</th><th>Expanded required gaps</th><th>Review warnings / conditional checks</th><th>Mapping candidate / next action</th></tr></thead><tbody>'+''.join(rows)+'</tbody></table></html>'
(out/'KRTR-Taxonomy-Baseline.html').write_text(report,encoding='utf-8')
print(json.dumps(summary,indent=2))
