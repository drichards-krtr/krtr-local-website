import type { ContentTaxonomy } from "@/lib/contentTaxonomy";

type ClassifiedEvent = {
  is_school_sports?: boolean;
  city?: string | null;
  content_taxonomy?: ContentTaxonomy | null;
  event_classification_assignments?: Array<{
    event_classification_terms: { kind: string } | Array<{ kind: string }> | null;
  }>;
};

export const COMMUNITY_CATEGORIES = ["All", "Community", "School & Arts", "Athletics"] as const;
export const COMMUNITY_LOCATIONS = ["All locations", "La Porte City", "Dysart", "Union Schools"] as const;

function terms(event: ClassifiedEvent, dimension: string) {
  const selection = event.content_taxonomy?.dimensions[dimension];
  return selection?.state === "known" ? selection.terms.map(term => term.slug) : [];
}

export function communityCategory(event: ClassifiedEvent) {
  const kinds = (event.event_classification_assignments || []).flatMap(assignment => {
    const value = assignment.event_classification_terms;
    return (Array.isArray(value) ? value : value ? [value] : []).map(term => term.kind);
  });
  const primary = terms(event, "event_category");
  if (event.is_school_sports || kinds.includes("sport") || primary.some(slug => ["school-athletics", "youth-and-community-sports"].includes(slug))) return "Athletics";
  if (kinds.includes("extra_curricular") || primary.some(slug => ["school-activities", "arts-and-culture", "education-and-learning"].includes(slug))) return "School & Arts";
  return "Community";
}

export function communityLocationMatches(event: ClassifiedEvent, location: string) {
  if (!location || location === "All locations") return true;
  if (location === "Union Schools") {
    if (event.is_school_sports) return true;
    return ["school", "geography", "building"].some(dimension => terms(event, dimension).some(slug =>
      ["union-community-school-district", "ucsd", "union-high-school", "union-middle-school", "la-porte-city-elementary", "dysart-geneseo-elementary"].includes(slug)));
  }
  return (event.city || "").trim().replace(/\s+/g, " ").toLowerCase() === location.toLowerCase();
}
