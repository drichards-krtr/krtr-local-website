<!-- Original supplied feature request, recorded December 3, 2026.
Status: DEFERRED / NOT STARTED. Imperative instructions below define future
acceptance scope; they do not authorize current implementation or provisioning.
See build-plan.md, Chunk 12, for the scheduled work packages. -->

# Sales Portal Feature Request: Campaigns & Tracking

## 1. Objective

Implement a new **Campaigns & Tracking** module within the existing KRTR Local Sales Portal.

The module will allow authorized users to create marketing campaigns, generate trackable redirect links, generate downloadable QR codes, and monitor campaign performance.

The initial use case is KRTR Local's own marketing and audience growth campaigns. However, the system must be architected to accommodate future commercial use by KRTR Local advertisers and business services clients.

KRTR Local will serve as the initial internal test case before these capabilities are offered commercially.

**Do not create commercial products, service packages, pricing, billing integrations or client-facing functionality at this time.**

This functionality belongs in the Sales Portal, not the NRCS. Maintain the separation between editorial and commercial operations.

## 2. Architecture

Utilize our existing technology stack:

- Next.js / Vercel — Sales Portal administrative interface and management functionality.
- Supabase — campaign configuration, tracking links, client associations and request analytics.
- Cloudflare Workers — public-facing redirect service.
- Google Analytics — website visitor behavior through UTM attribution.
- Open-source QR code generation library.

The public-facing redirect service should operate at:

**https://go.krtrlocal.tv**

The system should not require additional paid subscriptions or infrastructure upgrades under anticipated usage.

Before implementation, inspect the existing Sales Portal architecture, authentication, authorization, database schema, client management functionality and UI conventions.

Reuse established patterns and existing client records wherever practical. Do not create a duplicate client management system.

Do not modify the NRCS or introduce unnecessary dependencies between the Sales Portal and NRCS.

## 3. Campaign Management

Add a **Campaigns & Tracking** section to the Sales Portal navigation.

Authorized users should be able to:

- Create campaigns.
- Edit campaigns.
- Archive campaigns.
- View active and archived campaigns.
- View campaign-level performance.
- Create and manage multiple tracking links within each campaign.
- Associate campaigns with existing client records.
- Filter campaigns by client or internal ownership.

Each campaign should support:

- Campaign name.
- Unique URL slug.
- Description.
- Campaign type.
- Campaign ownership type: Internal or Client.
- Associated client ID, when applicable.
- Start date (optional).
- End date (optional).
- Status: Draft, Active or Archived.
- Internal notes.
- Created and updated timestamps.
- Creating user.

Suggested campaign types:

- Community Flyers
- Direct Mail / EDDM
- Digital Advertising
- Print Advertising
- Business Cards
- Advertiser Campaign
- Client Marketing
- Other

Internal campaigns represent KRTR Local's own marketing activities and do not require an associated client record.

Client campaigns must be associated with an existing client record.

Campaign dates should be informational by default and should not automatically disable previously printed links.

## 4. Client Association and Future Commercial Readiness

Design the data model to accommodate multiple campaigns per client.

Client associations should be established at the campaign level, with tracking links and analytics inheriting their ownership context through their parent campaign.

The system must support:

- Internal KRTR Local campaigns without a client association.
- Multiple independent campaigns for a single client.
- Multiple tracking links within each campaign.
- Client-specific analytics aggregation.
- Client-specific CSV exports.
- Filtering and reporting across all campaigns associated with a particular client.

Where practical, integrate a Campaigns & Tracking section into existing client detail pages, allowing authorized KRTR Local personnel to view associated campaigns and performance.

Prevent accidental cross-client associations or exposure of another client's campaign data.

Design authorization and database relationships so that client-facing access can be implemented later without requiring a fundamental schema redesign.

For this initial phase:

- All campaign management remains internal to KRTR Local.
- Clients do not receive login access.
- Clients cannot create or edit tracking links.
- No automated client reporting is required.
- No products, subscriptions, pricing or invoices should be created.
- No commercial entitlements or usage-based billing should be implemented.

Future commercial capabilities should be supported by the architecture, not prematurely implemented.

## 5. Tracking Link Management

Each campaign may contain multiple tracking links, subject to infrastructure limitations.

Each tracking link should support:

- Display name.
- Unique slug within its campaign.
- Destination URL.
- Destination type.
- Optional placement or distribution location.
- Optional UTM parameters.
- Active/inactive status.
- Created and updated timestamps.
- Total recorded requests.
- Most recent recorded request.

Suggested destination types:

- Website
- Facebook
- Instagram
- TikTok
- YouTube
- External Website
- Menu
- Contact Form
- Appointment Booking
- Other

Public tracking URL structure:

`https://go.krtrlocal.tv/{campaign-slug}/{link-slug}`

Example:

`https://go.krtrlocal.tv/flyer/fb`

The destination URL must remain editable without changing the public tracking URL or invalidating previously generated QR codes.

Once a tracking link has been activated, its public URL should be treated as permanent.

Prevent accidental changes to campaign slugs and tracking link slugs that would invalidate previously distributed promotional materials.

Prevent accidental deletion or reuse of previously activated public URLs.

Archived campaigns should retain functioning tracking links unless explicitly disabled.

Require explicit confirmation before disabling an activated tracking link. Clearly explain that doing so may affect previously distributed printed materials.

## 6. Cloudflare Worker

Implement a lightweight Cloudflare Worker responsible for public-facing redirects.

The Worker should:

1. Receive an incoming tracking URL request.
2. Identify the campaign and tracking link.
3. Resolve the configured destination URL.
4. Record the tracking event in Supabase.
5. Redirect the visitor to the configured destination.

Technical requirements:

- Use HTTP 302 temporary redirects.
- Prevent browser and CDN caching of redirect responses.
- Minimize redirect latency.
- Use Cloudflare execution context `waitUntil()` for asynchronous analytics recording where appropriate.
- Analytics recording failures must not prevent an otherwise valid redirect.
- Return a branded, user-friendly error page for invalid or disabled links, including a link to KRTRLocal.tv.
- Support HTTPS.
- Do not accept arbitrary destination URLs through public query parameters.
- Validate configured destinations and permit only HTTP/HTTPS URLs.
- Protect against open redirect abuse.
- Prevent redirect loops involving the tracking domain.
- Avoid unnecessary dependencies and infrastructure expenses.

Store credentials using Cloudflare Worker secrets.

Use narrowly scoped database access or dedicated database functions for destination resolution and analytics insertion.

Do not expose privileged Supabase credentials to the browser or unnecessarily grant the Worker unrestricted database access.

The public redirect service should operate independently of Sales Portal availability wherever practical. A Sales Portal deployment or outage should not inherently interrupt existing tracking links.

Include deployment instructions, environment variable requirements and Cloudflare custom domain configuration.

## 7. Analytics Collection

Record individual tracking requests in Supabase.

At minimum, each event should contain:

- Unique event ID.
- Campaign ID.
- Tracking link ID.
- UTC timestamp.
- Referrer, when available and sanitized.
- Device category, when reasonably determinable.
- Browser category, when reasonably determinable.
- Suspected automated traffic indicator.

Optional privacy-conscious metadata may include:

- Operating system category.
- Country.
- State or region.

Do not collect or persist:

- Raw IP addresses.
- Precise geographic coordinates.
- Personally identifiable information.
- Browser fingerprints.
- Unnecessary raw request headers.
- Sensitive query parameters from referring URLs.

Exclude HEAD requests and other clearly non-visitor requests from primary analytics.

Where reasonably possible, identify known bots, crawlers and link preview services.

Preserve the distinction between total requests and estimated human requests.

Do not represent individual requests as unique visitors, confirmed QR scans, social followers or completed conversions.

Store timestamps in UTC and display them in America/Chicago within the Sales Portal.

Ensure analytics can be securely aggregated by campaign, tracking link and associated client.

## 8. QR Code Generation

Provide built-in QR code generation for every tracking link.

QR codes must encode the permanent KRTR Local tracking URL rather than the final destination URL.

Support:

- On-screen preview.
- PNG download.
- SVG download.
- Copy tracking URL.
- Adjustable output resolution.
- Black foreground on white background.
- Optional transparent background.
- Appropriate quiet zone.
- Configurable error correction level.

Default PNG output should be at least 1200 × 1200 pixels.

SVG exports must remain vector-based.

Transparent QR code exports should include guidance regarding sufficient background contrast and preservation of the quiet zone.

Do not use external QR code generation APIs or paid QR code services.

QR codes should remain functional indefinitely, provided KRTR Local maintains the tracking domain and associated infrastructure and the corresponding links remain enabled.

## 9. Analytics Dashboard

Create an overview dashboard within Campaigns & Tracking.

### Global Overview

Display:

- Total tracking requests.
- Estimated human requests.
- Active campaigns.
- Active tracking links.
- Requests over time.
- Top-performing campaigns.
- Top-performing tracking links.
- Requests by destination type.
- Internal versus client campaign performance.

### Campaign Detail

Display:

- Campaign information.
- Associated client, when applicable.
- Total requests.
- Estimated human requests.
- Requests over time.
- Performance by tracking link.
- Performance by destination type.
- Performance by placement, when configured.
- Most recent activity.
- Associated tracking links and QR code management.

### Client-Level Overview

For campaigns associated with an existing client, provide an internal consolidated performance view showing:

- Total campaigns.
- Active tracking links.
- Total requests.
- Estimated human requests.
- Requests over time.
- Performance by campaign.
- Performance by tracking link.

This view is for authorized KRTR Local personnel only.

### Filtering

Support:

- Today.
- Yesterday.
- Last 7 days.
- Last 30 days.
- Last 90 days.
- All time.
- Custom date range.

Additional filters should include:

- Internal campaigns.
- Client campaigns.
- Specific client.
- Campaign type.
- Destination type.
- Campaign status.
- All recorded requests versus estimated human requests.

Use database-side aggregation and appropriate indexes rather than downloading the entire event history into the browser.

Follow existing Sales Portal styling, responsive design and administrative UI conventions.

## 10. CSV Export

Provide CSV export functionality for:

- Individual tracking link request history.
- Campaign request history.
- Campaign performance summaries.
- Client-specific performance summaries.
- Global performance summaries.

Exports should respect applicable date ranges, ownership restrictions and filters.

Include campaign name, tracking link name, placement, destination type, timestamp and other applicable non-sensitive analytics fields.

Include associated client information where appropriate for internal reporting.

Prevent spreadsheet formula injection when exporting user-configurable text fields.

Client-specific exports must never include another client's campaign information.

## 11. Google Analytics Integration

Support configurable UTM parameters for tracking links.

Fields should include:

- utm_source
- utm_medium
- utm_campaign
- utm_content
- utm_term

Append configured parameters to destination URLs while preserving existing unrelated query parameters and URL fragments.

Define consistent behavior when a destination URL already contains one or more configured UTM parameters.

For KRTRLocal.tv destinations, this should allow Google Analytics to attribute website traffic to specific marketing campaigns and placements.

For future client campaigns, the same functionality should support attribution within the client's own website analytics platform.

Do not require Google Analytics integration for external social media redirects. Supabase request tracking will provide analytics for those destinations.

Do not attempt to report external social media follows or conversions unless a reliable integration is implemented separately.

## 12. Initial Internal Campaign

Create the following initial campaign after implementation.

**Campaign Name:** KRTR Local Community Flyers

**Campaign Slug:** flyer

**Campaign Type:** Community Flyers

**Ownership:** Internal — KRTR Local

**Associated Client:** None

**Description:** Printed promotional flyers distributed throughout La Porte City, Dysart and the surrounding Union Community School District area to increase awareness of KRTR Local and grow its digital audience.

### Website

Tracking URL:

`https://go.krtrlocal.tv/flyer/web`

Destination:

`https://krtrlocal.tv/`

UTM parameters:

- utm_source=community_flyer
- utm_medium=qr
- utm_campaign=audience_growth
- utm_content=website

### Facebook

Tracking URL:

`https://go.krtrlocal.tv/flyer/fb`

Destination:

`https://www.facebook.com/KRTRLocal`

### Instagram

Tracking URL:

`https://go.krtrlocal.tv/flyer/ig`

Destination:

`https://www.instagram.com/krtr_local/`

### TikTok

Tracking URL:

`https://go.krtrlocal.tv/flyer/tt`

Destination:

`https://www.tiktok.com/@krtr.local`

Verify each destination before activating the links.

Generate downloadable PNG and SVG QR codes for all four links.

Make initial campaign creation idempotent so that deployment or migration retries do not create duplicate campaigns or tracking links.

## 13. Security and Permissions

Integrate with existing Sales Portal authentication and authorization.

Initially restrict campaign management and analytics access to administrators or explicitly authorized internal personnel.

Requirements:

- Appropriate Supabase Row Level Security policies.
- Server-side authorization checks.
- Secure credential storage.
- Input validation.
- Protection against unauthorized campaign modification.
- Protection against unauthorized analytics access.
- Protection against cross-client data exposure.
- No public administrative endpoints.
- No public access to raw analytics records.
- Appropriate database indexes and constraints.
- Documented analytics retention and deletion procedures.

Public tracking links must not require authentication.

Public redirect endpoints should expose only the information necessary to perform the redirect.

Client ownership must be enforced through trusted database relationships and server-side authorization rather than relying on browser-provided client identifiers.

Prepare the authorization architecture for future client-specific access without enabling that access during this phase.

## 14. Operational Reliability

Because tracking URLs may be printed on physical materials that remain in circulation for years, prioritize long-term reliability.

Requirements:

- Permanent activated public URL identifiers.
- Protection against accidental destructive operations.
- Audit history for destination changes and link activation/deactivation.
- Documented backup and recovery procedures.
- Clear separation between production and development tracking URLs.
- Graceful handling of analytics insertion failures.
- Documented behavior during database or infrastructure outages.
- Appropriate error logging without unnecessary personal information.
- Documentation of infrastructure quotas and potential cost thresholds.

Ensure that deleting or archiving a client record cannot silently invalidate associated public tracking URLs.

Do not automatically introduce paid infrastructure when usage limits are approached.

## 15. Future Expansion

Design the underlying architecture to accommodate the following future capabilities without requiring a major rewrite:

- Advertiser-specific tracking links.
- Commercial client campaigns.
- Client-facing analytics dashboards.
- Client self-service QR code generation.
- Client-specific user permissions.
- Automated branded client reports.
- Location-specific QR codes.
- Branded QR code customization.
- Campaign expense tracking.
- Cost-per-acquisition reporting.
- Conversion tracking.
- Additional branded tracking domains.
- Client-owned custom tracking domains.
- Commercial service packages.
- Usage allowances and entitlements.
- Billing and subscription integrations.

Do not implement these additional capabilities during this initial development phase unless required by the core functionality described above.

Specifically, do not create products or services within the Sales Portal's commercial catalog.

KRTR Local will test the functionality internally before determining how it should be packaged, priced or offered to clients.

## 16. Acceptance Criteria

The feature is complete when:

- Campaigns & Tracking is available within the Sales Portal.
- Authorized users can create and manage campaigns and tracking links.
- Internal campaigns can exist without an associated client.
- Client campaigns can be associated with existing client records.
- Multiple campaigns can be associated with a single client.
- Client-specific reporting and filtering function correctly.
- Public tracking URLs resolve correctly through Cloudflare.
- Tracking requests are recorded in Supabase.
- Valid redirects continue functioning if analytics insertion fails.
- Destination URLs can be modified without changing existing tracking URLs.
- Previously printed QR codes remain functional after campaign archival.
- QR codes can be downloaded in PNG and SVG formats and successfully scanned.
- Analytics dashboards accurately reflect recorded requests.
- Date filtering and CSV exports function correctly.
- UTM parameters reach the KRTR Local website correctly.
- Invalid and disabled links are handled gracefully.
- Unauthorized users cannot access administrative functionality or analytics.
- Client-specific queries and exports do not expose unrelated client data.
- All four initial KRTR Local campaign links have been tested end to end.
- No unrelated NRCS functionality has been modified.
- No additional paid subscriptions have been introduced.
- No commercial products, pricing or billing integrations have been created.

## 17. Implementation and Handoff

Inspect the existing Sales Portal codebase before making architectural decisions.

Implement the feature using existing application conventions. Avoid modifying unrelated functionality.

Include necessary database migrations, Worker source code, tests and deployment documentation in version control.

Never commit credentials.

Before marking the feature complete, provide:

- Summary of implemented functionality.
- Database schema changes.
- Client association architecture.
- Files and components added or modified.
- Required environment variables.
- Cloudflare Worker deployment instructions.
- Required manual DNS or custom domain configuration.
- Testing results.
- Security and authorization considerations.
- Infrastructure usage limits.
- Known limitations.
- Any outstanding actions required from me.

Do not claim that deployment or end-to-end testing is complete unless it has actually been performed.

If implementation requires a paid service, destructive database change or material deviation from the existing architecture, stop and request approval before proceeding.