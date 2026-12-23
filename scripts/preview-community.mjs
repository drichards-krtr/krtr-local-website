import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
const fixture = require('../tests/fixtures/community-preview.cjs');
let minimal = process.argv.includes('--minimal');
let alertHealth = 'ok';
const artwork = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#24263d"/><text x="40" y="100" fill="white" font-size="36" font-family="sans-serif">SAMPLE EVENT ARTWORK</text><text x="40" y="160" fill="white" font-size="24" font-family="sans-serif">Local preview fixture</text></svg>';
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:4319');
  if (url.pathname === '/artwork.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(artwork); }
  if (url.pathname === '/scenario') { if (url.searchParams.has('minimal')) minimal = url.searchParams.get('minimal') === '1'; if (url.searchParams.has('health')) alertHealth = url.searchParams.get('health'); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ minimal, alertHealth })); }
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET' && !url.pathname.includes('/rpc/') && !url.pathname.includes('/api/integrations/')) { res.statusCode = 405; return res.end(JSON.stringify({ message: 'The fixture preview is read-only.' })); }
  if (url.pathname === '/api/integrations/website') return res.end('null');
  if (url.pathname.endsWith('/rpc/weather_public_status')) return res.end(JSON.stringify({ enabled: alertHealth !== 'unavailable', partial: alertHealth === 'partial', asOf: new Date().toISOString(), features: minimal ? [] : [{ properties: { id: 'sample-weather-alert', headline: 'Sample weather advisory — preview only', severity: 'Minor', areaDesc: 'Sample coverage area', effective: new Date(Date.now() - 60000).toISOString(), expires: new Date(Date.now() + 3600000).toISOString(), description: 'Synthetic alert for testing the accessible weather dialog. This is not an active weather warning.', instruction: 'No action required. Preview fixture only.', web: 'https://www.weather.gov/' } }] }));
  const table = url.pathname.split('/').at(-1);
  let rows = ({
    districts: [{ district_key: 'dlpc', timezone: 'America/Chicago' }],
    events: fixture.events,
    story_slots: minimal ? [] : [{ district_key: 'dlpc', slot: 'hero', story_id: fixture.story.id }],
    stories: [fixture.story],
    dailys: minimal ? [] : [{ id: '30000000-0000-4000-8000-000000000001', district_key: 'dlpc', status: 'published', slug: 'sample-morning-kickstart', title: 'Sample Morning Kickstart', image_url: 'http://localhost:4319/artwork.svg', mux_playback_id: null, video_orientation: 'horizontal', published_at: new Date().toISOString(), nrcs_source_id: 'sample', nrcs_publication_date: fixture.today }],
    logos: [{ district_key: 'dlpc', active: true, image_url: 'https://res.cloudinary.com/drr1geqki/image/upload/v1796936266/Merry_Christmas_qkfm6k.png', description: 'Merry Christmas', is_default: true }],
    social_links: [{ district_key: 'global', facebook_url: '', instagram_url: '', youtube_url: '', watch_live_enabled: false }],
    homepage_module_sponsors: minimal ? [] : [{ district_key: 'dlpc', module: 'morning-kickstart', active: true, sponsor_name: 'Sample community sponsor', logo_url: null, destination_url: 'https://example.com' }],
    alerts: minimal ? [] : [{ id: '40000000-0000-4000-8000-000000000001', district_key: 'dlpc', active: true, headline: 'Sample community notice', message: 'PREVIEW ONLY — synthetic community information. No public notice is being issued.', nrcs_source_id: 'sample', start_at: null, end_at: null, link_url: null }],
    taxonomy_dimensions: [], taxonomy_terms: [], taxonomy_edges: [],
    site_pages: [{ district_key: 'dlpc', title: 'Preview information', body_markdown: 'Local fixture preview. No live content has been changed.' }],
  })[table] || [];
  for (const [key, value] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'or'].includes(key)) continue;
    if (value.startsWith('eq.')) rows = rows.filter(row => String(row[key]) === value.slice(3));
    if (value.startsWith('in.(')) rows = rows.filter(row => value.slice(4, -1).split(',').includes(String(row[key])));
    if (value === 'is.null') rows = rows.filter(row => row[key] == null);
    if (value === 'not.is.null') rows = rows.filter(row => row[key] != null);
    if (value.startsWith('lt.')) rows = rows.filter(row => row[key] < value.slice(3));
  }
  // Model the public read filters so the owner can try dates, archive search,
  // and categories without a real PostgREST database.
  for (const condition of url.searchParams.getAll('or')) {
    if (condition.includes('tags.ov.')) {
      const slugs = [...condition.matchAll(/"([a-z0-9-]+)"/g)].map(match => match[1]);
      rows = rows.filter(row => row.tags?.some(tag => slugs.includes(tag)) || slugs.includes(row.nrcs_category?.slug));
    } else {
      const clauses = condition.replace(/^\(|\)$/g, '').split(',');
      rows = rows.filter(row => clauses.some(clause => {
        const match = /^(\w+)\.(gte|lte|is|ilike)\.(.*)$/.exec(clause);
        if (!match) return true;
        const [, field, operation, value] = match;
        if (operation === 'is') return value === 'null' && row[field] == null;
        if (operation === 'gte') return row[field] != null && row[field] >= value;
        if (operation === 'lte') return row[field] != null && row[field] <= value;
        return String(row[field] || '').toLowerCase().includes(value.replace(/^"%|%"$/g, '').replaceAll('\\', '').toLowerCase());
      }));
    }
  }
  const offset = Number(url.searchParams.get('offset') || 0);
  const limit = Number(url.searchParams.get('limit') || rows.length);
  rows = rows.slice(offset, offset + limit);
  if (String(req.headers.accept).includes('vnd.pgrst.object')) return res.end(JSON.stringify(rows[0] || null));
  res.end(JSON.stringify(rows));
});
await new Promise(resolve => server.listen(4319, 'localhost', resolve));
const env = { ...process.env, NEXT_PUBLIC_ANALYTICS_DISABLED: 'true', NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:4319', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-preview-only', SUPABASE_SERVICE_ROLE_KEY: 'local-preview-only', SALES_WEBSITE_BRIDGE_SECRET: 'local-preview-only-not-a-real-key-123456', SALES_WEBSITE_API_ORIGIN: 'http://localhost:4319', OFFICIAL_ALERTS_ENABLED: 'false', NODE_OPTIONS: `--require "${resolve('scripts/community-preview-preload.cjs').replaceAll('\\', '/')}"` };
// Prevent fixture interactions from reaching any production integration.
for (const key of Object.keys(env)) if (/RESEND|NRCS.*SECRET|NRCS.*URL|MUX.*TOKEN|STRIPE/.test(key)) env[key] = '';
Object.assign(env, { RESEND_API_KEY: '', CMS_NRCS_API_BASE_URL: '', CMS_NRCS_API_SECRET: '', MUX_TOKEN_ID: '', MUX_TOKEN_SECRET: '', CLOUDINARY_API_SECRET: '', MYKRTR_INVITED_EMAILS: '' });
console.log('Read-only fixture preview: http://localhost:3000 (no live database or email).');
const mode = process.argv.includes('--production') ? 'start' : 'dev';
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', mode, '--hostname', 'localhost'], { cwd: process.cwd(), env, stdio: 'inherit', windowsHide: true });
const stop = () => { child.kill(); server.close(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
child.on('exit', code => { server.close(); process.exitCode = code || 0; });
