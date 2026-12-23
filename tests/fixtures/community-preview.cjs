// Safe, synthetic records used only by the local preview and regression suite.
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const day = offset => new Date(Date.parse(today + 'T12:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const taxonomy = (category, school = false) => ({ version: 1, dimensions: {
  event_category: { state: 'known', terms: [{ id: '10000000-0000-4000-8000-000000000001', slug: category, name: category, dimension: 'event_category' }] },
  ...(school ? { school: { state: 'known', terms: [{ id: '10000000-0000-4000-8000-000000000002', slug: 'union-community-school-district', name: 'Union Community School District', dimension: 'school' }] } } : {}),
}, details: {} });
const base = { district_key: 'dlpc', status: 'published', description: 'Synthetic preview record. This event is not a public announcement.', body_html: null, location_name: 'Community venue (sample)', address: '123 Example Street', city: 'La Porte City', state: 'IA', zip: '50651', location: null, end_at: null, image_url: null, is_school_sports: false, real_world_status: 'scheduled', cancellation_visible_until: null, chamber_event_label: null, event_classification_assignments: [] };
const events = [
  { ...base, id: '10000000-0000-4000-8000-000000000011', title: 'Sample Chamber community gathering', start_at: day(0) + 'T23:30:00', chamber_event_label: 'Event Hosted by the La Porte City Chamber of Commerce', image_url: 'http://localhost:4319/artwork.svg', content_taxonomy: taxonomy('community-and-social') },
  { ...base, id: '10000000-0000-4000-8000-000000000012', title: 'Sample Chamber member open house', start_at: day(1) + 'T10:00:00', chamber_event_label: 'Event Hosted by a Member of the La Porte City Chamber of Commerce', content_taxonomy: taxonomy('business-and-commerce') },
  { ...base, id: '10000000-0000-4000-8000-000000000013', title: 'Sample Dysart arts workshop', city: 'Dysart', start_at: day(1) + 'T14:00:00', content_taxonomy: taxonomy('arts-and-culture') },
  { ...base, id: '10000000-0000-4000-8000-000000000014', title: 'Sample Union Schools performance', location_name: 'Union school venue (sample)', start_at: day(2) + 'T18:00:00', content_taxonomy: taxonomy('school-activities', true) },
  { ...base, id: '10000000-0000-4000-8000-000000000015', title: 'Sample Union basketball', start_at: day(3) + 'T19:00:00', is_school_sports: true, content_taxonomy: taxonomy('school-athletics', true) },
];
const story = { id: '20000000-0000-4000-8000-000000000001', district_key: 'dlpc', status: 'published', slug: 'sample-community-feature', title: 'Sample featured community coverage', tease: 'A preview of occasional original journalism alongside everyday community information.', body_markdown: 'Synthetic preview story. No live records were used or changed.', image_url: null, article_media: [], published_at: day(-1) + 'T18:00:00Z', created_at: day(-1) + 'T18:00:00Z', tags: ['la-porte-city'], nrcs_category: { slug: 'community' } };
module.exports = { today, day, taxonomy, events, story };
