/** Initial admin-configurable seed data, not publishing grants or a parallel registry. */
export type AlertCategorySeed = {id: string; name: string; types: Array<{id: string; name: string; requiresHumanReview: boolean}>};
const category = (id: string, name: string, types: Array<[string, string]>, requiresHumanReview = false): AlertCategorySeed => ({
  id, name, types: types.map(([id, name]) => ({id, name, requiresHumanReview})),
});

export const INITIAL_ALERT_CATEGORIES: readonly AlertCategorySeed[] = [
  category('school-operations', 'School Operations', [
    ['school-closing', 'School closing'], ['school-delay', 'School delay'], ['early-dismissal', 'Early dismissal'],
    ['school-schedule-change', 'Schedule change'], ['other-school-operation', 'Other school operational notice'],
  ]),
  category('school-transportation', 'School Transportation', [
    ['bus-delay', 'Bus delay'], ['bus-route-disruption', 'Bus route disruption'],
    ['transportation-cancellation', 'Transportation cancellation'], ['other-school-transportation', 'Other transportation notice'],
  ]),
  category('school-activities', 'School Activities and Extracurriculars', [
    ['activity-cancellation', 'Activity cancellation'], ['activity-postponement', 'Activity postponement'],
    ['activity-schedule-change', 'Activity schedule change'], ['athletic-cancellation', 'Athletic cancellation'],
    ['athletic-postponement', 'Athletic postponement'], ['athletic-schedule-change', 'Athletic schedule change'],
  ], true),
  category('transportation-roads', 'Transportation and Roads', [
    ['road-closure', 'Road closure'], ['lane-closure', 'Lane closure'], ['detour', 'Detour'],
    ['parking-restriction', 'Parking restriction'], ['traffic-disruption', 'Traffic disruption'], ['road-reopening', 'Road reopening'],
  ]),
  category('utilities', 'Utilities', [
    ['water-interruption', 'Water service interruption'], ['sewer-disruption', 'Sewer service disruption'],
    ['electrical-interruption', 'Electrical service interruption'], ['other-utility-disruption', 'Other utility disruption'],
    ['utility-maintenance', 'Scheduled utility maintenance'], ['service-restoration', 'Service restoration'],
  ]),
  category('public-health', 'Public Health', [
    ['boil-water-advisory', 'Boil water advisory'], ['water-quality', 'Water quality notice'],
    ['public-health-advisory', 'Public health advisory'], ['advisory-lifted', 'Advisory lifted'],
  ]),
  category('municipal-operations', 'Municipal Operations', [
    ['municipal-office-closure', 'Municipal office closure'], ['garbage-collection-change', 'Garbage collection change'],
    ['recycling-collection-change', 'Recycling collection change'], ['municipal-service-interruption', 'Municipal service interruption'],
    ['municipal-schedule-change', 'Municipal schedule change'],
  ]),
  category('weather-operations', 'Weather-Related Operations', [
    ['snow-emergency', 'Snow emergency'], ['snow-removal-restriction', 'Snow removal restriction'],
    ['weather-municipal-disruption', 'Weather-related municipal disruption'], ['weather-operational-notice', 'Weather-related operational notice'],
  ]),
  category('public-safety', 'Public Safety', [
    ['public-safety-advisory', 'Official public safety advisory'], ['evacuation-notice', 'Evacuation notice'],
    ['shelter-information', 'Shelter information'], ['emergency-information', 'Official emergency information'], ['all-clear', 'All-clear notice'],
  ]),
  category('public-facilities', 'Public Facilities', [
    ['park-closure', 'Park closure'], ['library-closure', 'Library closure'], ['municipal-facility-closure', 'Municipal facility closure'],
    ['facility-schedule-change', 'Facility schedule change'], ['facility-reopening', 'Facility reopening'],
  ]),
  category('general-notices', 'General Official Notices', [['other-official-notice', 'Other time-sensitive official community information']]),
];
