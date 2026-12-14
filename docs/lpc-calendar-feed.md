# La Porte City calendar feed

Machine-readable specification: [OpenAPI 3.1](lpc-calendar-openapi.yaml).

`GET https://www.krtrlocal.tv/api/calendar/lpc`

This public JSON feed needs no API key and allows cross-origin GET requests. It includes published, publicly visible DLPC events with **La Porte City** in the event's city field, including community and Chamber listings. Chamber status is included as `chamberLabel` when available. A listing with a missing city or a venue outside La Porte City is outside this feed.

- `from` and `to` are inclusive `YYYY-MM-DD` dates in America/Chicago. The default is today through the next 89 days. Date ranges include events already in progress when the range begins.
- Follow `nextOffset` using `offset` and the same dates returned in the first response. Pages have up to 100 events, sorted by start time and ID. A null offset means the feed has no further pages.
- `startsAt` and `endsAt` are local wall-clock timestamps. Interpret them using the response's `timeZone` value, including daylight saving time. A null end means no end was supplied.
- Use `status` when displaying cancellations, postponements, and reschedules. `url` opens the event on KRTR's public calendar. Render `description` as text.

Example request

```text
https://www.krtrlocal.tv/api/calendar/lpc?from=2026-12-14&to=2027-01-14
```
