/** Shared, deterministic taxonomy contract. Contains no staff data or distribution logic. */
export type MetadataState = 'known' | 'unknown' | 'not_applicable';
export type TaxonomyTerm = { id: string; dimension: string; slug: string; name: string; active?: boolean };
export type TaxonomySelection = { state: MetadataState; terms: TaxonomyTerm[] };
export type AccessibilityAssessment = {state:'verified_available'|'verified_unavailable'|'unknown'|'not_applicable';notes:string};
export type ContentTaxonomy = { version: 1; dimensions: Record<string, TaxonomySelection>; details: Record<string, string | number | boolean | null>; accessibility?:Record<string,AccessibilityAssessment> };
export type ContentKind = 'event' | 'story';
export function eventInventoryCutoff(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now).replace(' ','T');
}
export const DETAIL_FIELDS = [
  'minimum_age','maximum_age','admission_price','minimum_admission_price','maximum_admission_price','pricing_notes',
  'registration_deadline','registration_url','ticket_url','capacity','contact_information','agenda_url','menu_information',
  'school_scope','school_applicable','building_applicable','sport_applicable','competition_level_applicable','organization_applicable',
  'previous_start_at','previous_end_at','change_note','accessibility_notes',
] as const;
export const SENSITIVE_DETAIL_FIELDS = ['contact_information'] as const;
export function parseTaxonomy(value: unknown): ContentTaxonomy | null {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid classification metadata.');
  const v = value as Record<string, unknown>;
  if (v.version !== 1 || Object.keys(v).some(k => !['version','dimensions','details','accessibility'].includes(k))) throw Error('Unsupported classification metadata.');
  if (!v.dimensions || typeof v.dimensions !== 'object' || Array.isArray(v.dimensions)) throw Error('Classification dimensions required.');
  const dimensions: ContentTaxonomy['dimensions'] = {};
  const entries = Object.entries(v.dimensions);
  if (entries.length > 100) throw Error('Too many classification dimensions.');
  for (const [key, raw] of entries) {
    if (!/^[a-z][a-z0-9_]{0,79}$/.test(key) || !raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid classification dimension.');
    const s = raw as TaxonomySelection;
    if (!['known','unknown','not_applicable'].includes(s.state) || !Array.isArray(s.terms) || s.terms.length > 100) throw Error('Invalid classification state.');
    if (Object.keys(s).some(k => !['state','terms'].includes(k))) throw Error('Unsupported classification selection.');
    const terms = s.terms.map(t => {
      if (!t || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t.id) || t.dimension !== key || typeof t.name !== 'string' || !t.name.trim() || t.name.length > 240 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.slug)) throw Error('Invalid classification term.');
      return { id: t.id, dimension: key, slug: t.slug, name: t.name };
    });
    if (new Set(terms.map(t => t.id)).size !== terms.length || (s.state === 'known' ? terms.length === 0 : terms.length !== 0)) throw Error('Classification state and selected values disagree.');
    dimensions[key] = { state:s.state, terms };
  }
  const details: ContentTaxonomy['details'] = {};
  if (v.details !== undefined && (!v.details || typeof v.details !== 'object' || Array.isArray(v.details))) throw Error('Invalid classification details.');
  for (const [key, val] of Object.entries(v.details || {})) {
    if (!(DETAIL_FIELDS as readonly string[]).includes(key) || !['string','number','boolean'].includes(typeof val) && val !== null || typeof val === 'string' && val.length > 2000 || typeof val === 'number' && (!Number.isFinite(val) || val < 0)) throw Error('Invalid classification detail.');
    if (key.endsWith('_url') && val) {
      const u = new URL(String(val));
      if (!['https:','http:'].includes(u.protocol) || u.username || u.password) throw Error('Classification links must use http or https.');
    }
    if (key.endsWith('_applicable') && typeof val !== 'boolean') throw Error('Applicability must be explicitly true or false.');
    if (key === 'school_scope' && !['district_wide','building_specific','not_applicable','unknown'].includes(String(val))) throw Error('Invalid school scope.');
    details[key] = val as string | number | boolean | null;
  }
  for (const [lo,hi] of [['minimum_age','maximum_age'],['minimum_admission_price','maximum_admission_price']]) {
    if (typeof details[lo] === 'number' && typeof details[hi] === 'number' && Number(details[lo]) > Number(details[hi])) throw Error('Minimum exceeds maximum.');
  }
  let accessibility:ContentTaxonomy['accessibility'];
  if(v.accessibility!==undefined) {
    if(!v.accessibility||typeof v.accessibility!=='object'||Array.isArray(v.accessibility))throw Error('Invalid accessibility assessments.');
    accessibility={};
    for(const [id,raw] of Object.entries(v.accessibility)) {
      const a=raw as AccessibilityAssessment;
      if(!/^[0-9a-f-]{36}$/i.test(id)||!a||!['verified_available','verified_unavailable','unknown','not_applicable'].includes(a.state)||typeof a.notes!=='string'||a.notes.length>2000||Object.keys(a).some(k=>!['state','notes'].includes(k)))throw Error('Invalid accessibility assessment.');
      accessibility[id]={state:a.state,notes:a.notes};
    }
  }
  return {version:1,dimensions,details,...(accessibility?{accessibility}:{})};
}
export function taxonomyFromForm(data: FormData): ContentTaxonomy | null {
  const value = data.get('content_taxonomy');
  return value === null ? null : parseTaxonomy(JSON.parse(String(value)));
}
export function metadataQuality(kind: ContentKind, value: ContentTaxonomy | null) {
  const errors: string[] = [], warnings: string[] = [];
  const d = value?.dimensions || {}, detail = value?.details || {};
  const primary = kind === 'event' ? 'event_category' : 'news_category';
  if (d[primary]?.state !== 'known' || d[primary].terms.length !== 1) errors.push('Select one primary '+kind+' category.');
  if (d.geography?.state !== 'known') errors.push('Select geographic relevance or an explicit broader coverage designation.');
  const category = d[primary]?.terms[0]?.slug;
  const school = detail.school_applicable ?? (category === 'school-athletics' || category === 'school-activities');
  const sport = detail.sport_applicable ?? (category === 'school-athletics' || category === 'youth-and-community-sports');
  const level = detail.competition_level_applicable ?? sport;
  const building = detail.building_applicable ?? detail.school_scope === 'building_specific';
  const required = kind === 'event' ? ['audience','admission'] : [];
  for (const [key,applicable] of [['school',school],['sport',sport],['competition_level',level],['building',building]] as const) if (applicable) required.push(key);
  for (const key of required) {
    if (!d[key] || d[key].state === 'not_applicable') errors.push(`Select ${key.replaceAll('_',' ')} or explicitly Unknown.`);
  }
  for (const [key,s] of Object.entries(d)) if (s.state === 'unknown' || s.terms.some(t => t.slug === 'unknown')) warnings.push(`${key.replaceAll('_',' ')} is explicitly unknown.`);
  for(const a of Object.values(value?.accessibility||{}))if(a.state==='unknown')warnings.push('An accessibility attribute is explicitly unknown.');
  const additional = kind === 'event' ? 'event_activity' : 'news_topic';
  if (d[additional]?.state !== 'known') warnings.push('Additional '+(kind === 'event' ? 'event activity types' : 'news topics')+' have not been selected.');
  if ((detail.organization_applicable ?? kind === 'event') && d.organization?.state !== 'known') warnings.push('Applicable organizer/organization associations are missing or unknown.');
  if (kind === 'event' && !d.registration) warnings.push('Registration information is missing.');
  return {errors,warnings};
}
export function publicTaxonomy(value: ContentTaxonomy | null): ContentTaxonomy | null {
  return value && {...value,details:Object.fromEntries(Object.entries(value.details).filter(([k]) => !(SENSITIVE_DETAIL_FIELDS as readonly string[]).includes(k)))};
}
/** OR within a dimension, AND across dimensions. Unknown never matches a known value. */
export function matchesTaxonomy(value: ContentTaxonomy | null, filters: Record<string,string[]>, edges: Array<{parent_id:string;child_id:string}> = [], terms: TaxonomyTerm[] = []) {
  return Object.entries(filters).every(([key, selected]) => {
    if (!selected.length) return true;
    const allowed = new Set(selected);
    for (let changed=true;changed;) { changed=false; for (const edge of edges) if (allowed.has(edge.parent_id) && !allowed.has(edge.child_id)) {allowed.add(edge.child_id);changed=true;} }
    if(key==='accessibility'&&value?.accessibility)return Object.entries(value.accessibility).some(([id,a])=>allowed.has(id)&&a.state==='verified_available');
    // All ages is stored once. Age-based discovery includes it without implying targeted affiliations.
    if(key==='audience'&&value?.dimensions.audience?.state==='known'&&value.dimensions.audience.terms.some(t=>t.slug==='all-ages')) {
      const ages=new Set(['infants-and-toddlers','preschool-children','children','teens','young-adults','adults','senior-adults']);
      if(selected.some(id=>ages.has(terms.find(t=>t.id===id&&t.dimension==='audience')?.slug||id)))return true;
    }
    return value?.dimensions[key]?.state === 'known' && value.dimensions[key].terms.some(t => allowed.has(t.id) || allowed.has(t.slug));
  });
}
