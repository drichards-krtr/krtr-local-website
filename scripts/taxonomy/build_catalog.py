"""Build reproducible canonical seed data from the approved document, never hand-trim lists."""
from pathlib import Path
import json, re, uuid, unicodedata

ROOT = Path(__file__).resolve().parents[2]
source = (ROOT / 'docs/taxonomy/publisher-approved-v1.md').read_text(encoding='utf-8-sig')
def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s.replace('&', ' and ')).strip('-')
def ident(s):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'https://krtrlocal.tv/taxonomy/v1/' + s))

sections = {}
heading = ''
major = ''
for line in source.splitlines():
    if line.startswith('## '):
        major = line[3:]
        heading = major
    elif line.startswith('### '):
        heading = major.split('.')[0] + '/' + line[4:]
    sections.setdefault(heading, []).append(line)

dimensions = {}
terms = {}
groups = {}
memberships = []
def add(key, name, applies, names, group=None, single=False):
    dimensions[key] = dict(key=key, name=name, applies_to=applies, single=single)
    if group:
        gid = ident(key + '/group/' + slug(group))
        groups[gid] = dict(id=gid, dimension=key, name=group, slug=slug(group))
    for label in names:
        termslug = slug(label)
        tid = ident(key + '/' + termslug)
        if tid in terms and terms[tid]['name'].casefold() != label.casefold():
            raise ValueError(('slug collision', terms[tid], label))
        terms[tid] = dict(id=tid, dimension=key, name=label, slug=termslug, active=True)
        if group and dict(term_id=tid, group_id=gid) not in memberships:
            memberships.append(dict(term_id=tid, group_id=gid))

rules = {
    '2': ('event_category','Primary event category',['event'],True),
    '3': ('event_activity','Event activity types',['event'],False),
    '4': ('audience','Intended audience',['event'],False),
    '5.1': ('admission','Admission',['event'],True),
    '5.2': ('registration','Registration',['event'],False),
    '6': ('event_status','Real-world event status',['event'],True),
    '7': ('geography','Geographic relevance',['event','story'],False),
    '8': ('organization_type','Organization types',[],False),
    '10': ('sport','Sport',['event','story'],False),
    '11': ('team_designation','Team designation',['event','story'],False),
    '12': ('competition_level','Competition levels',['event','story'],False),
    '14': ('extracurricular','Extracurricular activities',['event','story'],False),
    '15': ('news_category','Primary news category',['story'],True),
    '16': ('news_topic','News topics',['story'],False),
    '17': ('seasonal','Seasonal and holiday tags',['event','story'],False),
    '18': ('accessibility','Accessibility attributes',['event','story'],False),
    '20': ('story_format','Story format',['story'],True),
    '21': ('product','Programs and products',['event','story'],False),
}
context_rules = {
    'Venue Relationship': ('venue_relationship','Venue relationship',True),
    'Season': ('season','Athletic season',False),
    'Competition Phase': ('competition_phase','Competition phase',False),
    'Competition Format': ('competition_format','Competition format',False),
    'Environment': ('environment','Environment',False),
    'Attendance Format': ('attendance_format','Attendance format',True),
    'Participation': ('participation','Participation',False),
    'Availability': ('availability','Attendance eligibility',False),
    'Recurrence': ('recurrence','Recurrence',True),
    'Schedule': ('schedule','Schedule span',True),
    'Weather Dependency': ('weather_dependency','Weather dependency',True),
    'Public Impact Attributes': ('public_impact','Public impact',['story']),
}
for heading, lines in sections.items():
    match = re.match(r'(\d+)', heading)
    if not match:
        continue
    major = match[1]
    names = [line[2:].strip() for line in lines if line.startswith('- ')]
    subgroup = heading.split('/',1)[1] if '/' in heading else None
    if major == '5':
        number = re.match(r'(5\.[12])', subgroup or '')
        if not number:
            continue
        rule = rules[number[1]]
    elif major in ('13','19','22'):
        if subgroup == 'Urgency':
            labels = [line.split('|')[1].strip() for line in lines if line.startswith('| ')][1:]
            add('urgency','News urgency',['story'],labels,single=True)
            continue
        if subgroup not in context_rules:
            continue
        key,name,single = context_rules[subgroup]
        applies = ['story'] if major == '22' else ['event','story'] if major == '13' else ['event']
        add(key,name,applies,names,single=single is True)
        continue
    elif major in rules:
        rule = rules[major]
    else:
        continue
    key,name,applies,single = rule
    if major == '6':
        # The second list is independent registration availability.
        at = lines.index('Additional registration availability attributes:')
        add('registration_availability','Registration availability',['event'],[l[2:] for l in lines[at:] if l.startswith('- ')])
        names = [l[2:] for l in lines[:at] if l.startswith('- ')]
    group = re.sub(r'^\d+\.\d+\s+', '', subgroup) if subgroup and major in ('3','8','10','16','17') else None
    add(key,name,applies,names,group=group,single=single)

for key,name in [('organization','Organizations'),('school','Schools and districts'),('building','School buildings'),('participant','Teams and participants')]:
    add(key,name,['event','story'],[])
school_lines = source.split('## 9. School Identities')[1].split('## 10.')[0].splitlines()
aliases = []
for line in school_lines:
    if line.startswith('| '):
        label, short = [p.strip() for p in line.split('|')[1:3]]
        if label=='School':
            continue
        for key in ['school'] + ([] if label.endswith('District') else ['building']):
            add(key,dimensions[key]['name'],['event','story'],[label])
            aliases.append(dict(term_id=ident(key+'/'+slug(label)),alias=short))
# Retain stable identities assigned by the live registry for later publisher additions.
additions = ROOT/'docs/taxonomy/publisher-approved-additions.json'
if additions.exists():
    for addition in json.loads(additions.read_text(encoding='utf-8'))['terms']:
        term = {k:v for k,v in addition.items() if k != 'group_slug'}
        assert term['dimension'] in dimensions
        assert not any(t['dimension']==term['dimension'] and t['slug']==term['slug'] for t in terms.values())
        terms[term['id']] = term
        if addition.get('group_slug'):
            group = next(g for g in groups.values() if g['dimension']==term['dimension'] and g['slug']==addition['group_slug'])
            memberships.append(dict(term_id=term['id'],group_id=group['id']))
result = dict(version=1, dimensions=list(dimensions.values()), terms=list(terms.values()), groups=list(groups.values()), memberships=memberships, aliases=aliases)
(ROOT/'lib/content-taxonomy-v1.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(dict(dimensions=len(dimensions),terms=len(terms),groups=len(groups),group_memberships=len(memberships))))
