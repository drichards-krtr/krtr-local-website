# Sized image delivery

Calendar and story thumbnails, the header logo, and NRCS image-picker cards and small previews serve cached Cloudinary image variants sized for their display. A shared helper uses a bounded set of widths, automatic browser format, good automatic quality, and scale-down-only fitting. Existing layout classes, aspect ratios, and CMS logo selection remain unchanged.

Calendar dialogs contain no full-resolution image until the visitor activates the artwork button. The opened image uses the exact original URL so flyer text retains its source detail. NRCS hidden form values, selection callbacks, publication payloads, graphics rendering/export inputs, and explicit full-resolution links continue to reference the originals.

Only ordinary versioned Cloudinary image-upload URLs are rewritten. Existing transformations, signed/query-bearing URLs, other providers, Mux thumbnails, authenticated Sales artwork routes, and QR images retain their existing delivery behavior. No assets are overwritten or deleted. Cloudinary generates and caches variants when requested; the initial variant incurs transformation usage.

Validation: production builds for the website and NRCS; shared homepage regression; thumbnail delivery regression including original absence before activation and retained NRCS canonical form values; desktop/mobile browser checks and original flyer readability. One representative 328,246-byte flyer served as a 17,584-byte WebP at 224px (94.6% smaller), or 44,648 bytes at 448px (86.4% smaller). Those measurements are examples, not a forecast of account-wide savings. Cloudinary's rolling bandwidth meter will reflect reduced delivery over time.
