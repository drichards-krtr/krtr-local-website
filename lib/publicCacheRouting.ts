export const CALENDAR_QUERY_KEYS = new Set([
  "category", "location", "towns", "sports", "activities", "event_type", "view", "offset", "week_start",
  "weeks", "selected_event", "include_school_sports", "from", "to",
]);
const STATIC_VIEWS = new Set(["about", "advertise", "termsprivacy", "festival-of-trails", "vote", "watch-live"]);
const DYNAMIC_PREFIXES = new Set(["news-archive", "api", "cms", "_next", "trial", "alerts", "weather", "stories", "article-cache", "public-cache", "nominations", "submit-story", "tags", "calendar", "garage-sales", "search", "discover"]);

export function publicCacheDestination(pathname: string, query: URLSearchParams) {
  const segments = pathname.split("/").filter(Boolean);
  if (!segments.length) {
    if (query.get("debug") === "1" || query.has("stories")) return null;
    return { view: "home", parts: [] as string[] };
  }
  if (segments.length === 2 && segments[0] === "tags") return query.has("stories") ? null : { view: "tag", parts: [segments[1]] };
  if (segments.length !== 1) return null;
  const name = segments[0];
  if (name === "calendar" || name === "garage-sales") {
    const selected = new URLSearchParams();
    for (const [key, value] of query) {
      if (name === "calendar" ? CALENDAR_QUERY_KEYS.has(key) : key === "date") selected.append(key, value);
    }
    selected.sort(); // Stable sort retains last-value checkbox semantics.
    const encoded = selected.toString();
    if (encoded.length > 2048) return null;
    return { view: name, parts: encoded ? [Buffer.from(encoded).toString("base64url")] : [] };
  }
  if (STATIC_VIEWS.has(name)) return { view: name, parts: [] as string[] };
  if (DYNAMIC_PREFIXES.has(name) || name.includes(".")) return null;
  return { view: "daily", parts: [name] };
}

export function decodePublicQuery(token?: string): Record<string, string | string[]> {
  if (!token) return {};
  if (!/^[A-Za-z0-9_-]+$/.test(token) || token.length > 2800) throw new Error("Invalid query token");
  const query = new URLSearchParams(Buffer.from(token, "base64url").toString());
  const result: Record<string, string | string[]> = {};
  for (const key of new Set(query.keys())) {
    const values = query.getAll(key);
    result[key] = values.length === 1 ? values[0] : values;
  }
  return result;
}
