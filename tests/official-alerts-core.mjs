import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const modules = new Map();
function load(file) {
  const filename = path.resolve(file);
  if (modules.has(filename)) return modules.get(filename).exports;
  const module = {exports: {}};
  modules.set(filename, module);
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS},
  }).outputText;
  const local = name => {
    if (name === 'server-only') return {};
    if (!name.startsWith('.')) return require(name);
    const target = path.resolve(path.dirname(filename), name);
    return load(existsSync(target + '.ts') ? target + '.ts' : target);
  };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})', {filename})(local, module, module.exports);
  return module.exports;
}

const model = load('lib/official-alerts/model.ts');
const notifications = load('lib/official-alerts/notifications.ts');
const {INITIAL_ALERT_CATEGORIES: catalog} = load('lib/official-alerts/catalog.ts');
const access = load('lib/official-alerts/emailAccess.ts');
const {renderAlertEmail} = load('lib/official-alerts/email.ts');
const {staffAlertPermission}=load('lib/official-alerts/permissions.ts');
for(const role of ['admin','editor','producer','contributor']){
 for(const permission of ['read','draft','publish_krtr','edit_external','resolve','retract','schedule','archive','review','suspend','administer','diagnostics']){
  assert.equal(staffAlertPermission('ai',role,permission,['review','publish_krtr']),permission==='read','AI '+role+'/'+permission);
  assert.equal(staffAlertPermission('unclassified',role,permission,['review','publish_krtr']),false);
 }
}
assert.equal(staffAlertPermission('human','admin','publish_krtr'),false);
assert.equal(staffAlertPermission('human','admin','publish_krtr',['publish_krtr']),true);
assert.equal(staffAlertPermission('human','editor','review'),false);
assert.equal(staffAlertPermission('human','editor','review',['review']),true);
assert.equal(staffAlertPermission('human','producer','edit_external'),false);
assert.equal(staffAlertPermission('human','editor','edit_external'),true);
const now = new Date('2026-12-05T18:00:00Z');
const alert = {
  id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', revision: 1,
  organizationId: 'org-a', organizationName: 'City of La Porte City', source: 'external_organization',
  categoryId: 'transportation-roads', typeId: 'road-closure', priority: 'urgent', status: 'active',
  headline: 'Main Street closure', message: 'Use the signed detour.\nKeep access clear.', affectedArea: 'Main Street',
  effectiveAt: '2026-12-05T17:00:00Z', expiresAt: null, publishedAt: '2026-12-05T16:00:00Z', updatedAt: '2026-12-05T16:00:00Z',
};

assert.equal(model.isActiveAlert(alert, now), true);
assert.equal(model.isActiveAlert({...alert, status: 'scheduled'}, now), false, 'Time alone cannot approve scheduled publication');
assert.equal(model.isActiveAlert({...alert, effectiveAt: '2026-12-06T17:00:00Z'}, now), true, 'Planned disruption advisories appear when published');
assert.equal(model.isActiveAlert({...alert, publishedAt: '2026-12-06T16:00:00Z'}, now), false);
const ended = {...alert, expiresAt: now.toISOString()};
assert.equal(model.isActiveAlert(ended, now), false, 'Expiration boundary is exclusive');
assert.equal(model.displayedAlertStatus(ended, now), 'expired', 'Expiration never implies resolution');
assert.equal(model.displayedAlertStatus({...ended, status: 'resolved'}, now), 'resolved');
assert.equal(model.displayedAlertStatus({...ended, status: 'retracted'}, now), 'retracted');
assert.equal(ended.status, 'active', 'Presentation does not mutate canonical state');
assert.throws(() => model.validateAlertSnapshot({...alert, expiresAt: alert.effectiveAt}));
assert.throws(() => model.validateAlertSnapshot({...alert, publishedAt: null}));
assert.throws(() => model.validateAlertSnapshot({...alert, revision: 0}));
assert.throws(() => model.validateAlertSnapshot({...alert, priority: 'emergency'}));
assert.throws(() => model.validateAlertSnapshot({...alert, headline: ' '}));
for (const invalid of ['2026-12-05T12:00:00', '2026-02-30T12:00:00Z', '2026-13-05T12:00:00Z', '2026-12-05T24:00:00Z', '2026-12-05T12:60:00Z']) {
  assert.throws(() => model.alertInstant(invalid), invalid);
}
assert.equal(model.alertInstant('2026-12-05T12:00:00-06:00'), now.getTime());
assert.equal(model.alertInstant('2026-11-01T01:30:00-05:00') + 3_600_000, model.alertInstant('2026-11-01T01:30:00-06:00'), 'DST repeated hours remain distinct instants');
assert.equal(model.alertInstant('2026-12-05T18:53:59.564692+00:00'),Date.parse('2026-12-05T18:53:59.564Z'),'Real Postgres microsecond timestamps remain valid explicit-zone instants');
model.validateAlertSnapshot({...alert,updatedAt:'2026-12-05T18:53:59.564692+00:00',publishedAt:'2026-12-05T18:53:59.564692+00:00'});
assert.throws(()=>model.alertInstant('2026-12-05T18:53:59.5646921+00:00'));
assert.deepEqual(model.sortActiveAlerts([
  {...alert, id: 'advisory', priority: 'advisory'}, {...alert, id: 'urgent'},
  {...alert, id: 'critical', priority: 'critical'}, {...alert, id: 'expired', expiresAt: now.toISOString()},
], now).map(row => row.id), ['critical', 'urgent', 'advisory']);

assert.equal(catalog.length, 11);
const typeIds = catalog.flatMap(category => category.types.map(type => type.id));
assert.equal(new Set(typeIds).size, typeIds.length, 'Stable seed type IDs are unique');
assert.ok(catalog.find(category => category.id === 'school-activities').types.every(type => type.requiresHumanReview));
assert.ok(catalog.find(category => category.id === 'public-safety').types.every(type => !type.requiresHumanReview), 'Emergency categories do not require routine newsroom review');

const recipient = {
  verified: true, alertConsent: true, paused: false, unsubscribed: false, globallyUnsubscribed: false, suppressed: false,
  subscriptions: [{organizationId: alert.organizationId, categoryIds: [alert.categoryId]}],
};
const eligible = (overrides = {}) => notifications.eligibleForAlertNotification({recipient, alert, change: 'initial', ...overrides});
assert.equal(eligible(), true, 'Free eligibility needs no membership entitlement');
for (const [field, value] of [['verified', false], ['alertConsent', false], ['paused', true], ['unsubscribed', true], ['globallyUnsubscribed', true], ['suppressed', true]]) {
  for (const change of ['initial', 'material_update', 'material_correction', 'resolution', 'retraction']) {
    assert.equal(eligible({recipient: {...recipient, [field]: value}, change, previousDelivery: alert}), false, field + '/' + change);
  }
}
assert.equal(eligible({recipient: {...recipient, subscriptions: [{organizationId: 'other', categoryIds: [alert.categoryId]}]}}), false);
assert.equal(eligible({recipient: {...recipient, subscriptions: [{organizationId: alert.organizationId, categoryIds: []}]}}), false);
for (const change of ['minor_correction', 'expiration', 'archival']) assert.equal(eligible({change}), false);
assert.equal(eligible({change: 'material_update'}), true, 'Newly eligible subscribers receive material updates');
assert.equal(eligible({change: 'resolution'}), false, 'Resolutions require a prior delivery');
assert.equal(eligible({change: 'resolution', previousDelivery: alert}), true);
assert.equal(eligible({change: 'retraction', previousDelivery: alert}), true);
assert.equal(eligible({change: 'retraction', previousDelivery: {organizationId: 'other', categoryId: alert.categoryId}}), false);
assert.equal(eligible({change: 'material_correction', correctsAudience: true, alert: {...alert, organizationId: 'corrected-org'}, previousDelivery: alert}), true, 'Correct original audience using original context');
assert.equal(eligible({change: 'material_correction', correctsAudience: true}), false, 'Cannot invent previous recipients');
assert.equal(eligible({change: 'resolution', previousDelivery: alert, recipient: {...recipient, subscriptions: []}}), false, 'Current preferences are checked again');
assert.throws(() => notifications.notificationAudience('unknown'));
const changeId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
assert.equal(notifications.alertDeliveryKey(alert.id, changeId), notifications.alertDeliveryKey(alert.id.toUpperCase(), changeId.toUpperCase()));
assert.throws(() => notifications.alertDeliveryKey('address@example.com', changeId));

const priorFlag = process.env.OFFICIAL_ALERTS_EMAIL_ENABLED;
try {
  for (const flag of [undefined, '', 'false', 'TRUE', '1', ' true ']) {
    if (flag === undefined) delete process.env.OFFICIAL_ALERTS_EMAIL_ENABLED;
    else process.env.OFFICIAL_ALERTS_EMAIL_ENABLED = flag;
    assert.deepEqual(access.officialAlertEmailAccess({enrollmentEnabled: true, deliveryEnabled: true}), {enrollment: false, delivery: false});
    assert.throws(() => access.requireOfficialAlertEmailAccess('enrollment', {enrollmentEnabled: true, deliveryEnabled: true}), access.OfficialAlertEmailDisabledError);
    assert.throws(() => access.requireOfficialAlertEmailAccess('delivery', {enrollmentEnabled: true, deliveryEnabled: true}), access.OfficialAlertEmailDisabledError);
  }
  process.env.OFFICIAL_ALERTS_EMAIL_ENABLED = 'true';
  assert.deepEqual(access.officialAlertEmailAccess({enrollmentEnabled: false, deliveryEnabled: false}), {enrollment: false, delivery: false}, 'Environment flag alone cannot activate email');
  assert.deepEqual(access.officialAlertEmailAccess({enrollmentEnabled: true, deliveryEnabled: false}), {enrollment: true, delivery: false});
  assert.deepEqual(access.officialAlertEmailAccess({enrollmentEnabled: false, deliveryEnabled: true}), {enrollment: false, delivery: true});
} finally {
  if (priorFlag === undefined) delete process.env.OFFICIAL_ALERTS_EMAIL_ENABLED;
  else process.env.OFFICIAL_ALERTS_EMAIL_ENABLED = priorFlag;
}

const emailInput = {alert, change: 'initial', origin: 'https://www.krtrlocal.tv', preferencesPath: '/my-krtr?service=alerts', unsubscribePath: '/my-krtr/unsubscribe?service=alerts&token=placeholder', postalAddress: 'Test postal address'};
const rendered = renderAlertEmail(emailInput);
assert.match(rendered.text, /Official notice from City of La Porte City/);
assert.match(rendered.text, /Dec 5, 2026, 11:00 AM Central time/);
assert.match(rendered.html, /<html lang="en" dir="ltr">/);
assert.match(rendered.html, /<div lang="en" dir="ltr">/);
assert.match(rendered.html, /role="presentation"/);
assert.equal((rendered.html.match(/<h1/g) || []).length, 1);
assert.equal(rendered.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
assert.doesNotMatch(rendered.html, /Your community\. Your interests|subscribe to My KRTR|upgrade|advertis|reply inbox|monitored/i);
const unsafe = renderAlertEmail({...emailInput, alert: {...alert, headline: 'Closure\r\nBcc: victim@example.com', message: '<img src=x onerror=alert(1)>\n& details', affectedArea: '<script>bad</script>'}});
assert.doesNotMatch(unsafe.subject, /[\r\n]/);
assert.doesNotMatch(unsafe.html, /<img src=x|<script>/);
assert.match(unsafe.html, /&lt;img/);
for (const path of ['https://evil.example/unsubscribe', '//evil.example/path', 'javascript:alert(1)']) {
  assert.throws(() => renderAlertEmail({...emailInput, unsubscribePath: path}));
}
for (const origin of ['http://www.krtrlocal.tv', 'https://name:secret@www.krtrlocal.tv', 'https://www.krtrlocal.tv/path']) {
  assert.throws(() => renderAlertEmail({...emailInput, origin}));
}
for (const change of ['minor_correction', 'expiration', 'archival']) assert.throws(() => renderAlertEmail({...emailInput, change}));
for (const status of ['draft', 'pending_review', 'scheduled', 'archived']) assert.throws(() => renderAlertEmail({...emailInput, alert: {...alert, status}}));
assert.throws(() => renderAlertEmail({...emailInput, change: 'material_update'}), /summary/);
assert.match(renderAlertEmail({...emailInput, change: 'material_correction', changeSummary: 'The affected street has been corrected.'}).subject, /^Correction:/);
assert.match(renderAlertEmail({...emailInput, alert: {...alert, status: 'resolved'}, change: 'resolution'}).subject, /^Resolution:/);
assert.throws(() => renderAlertEmail({...emailInput, change: 'retraction'}), /status/);
assert.match(renderAlertEmail({...emailInput, alert: {...alert, status: 'retracted'}, change: 'retraction'}).subject, /^Retraction:/);
assert.match(renderAlertEmail({...emailInput, alert: {...alert, organizationName: 'KRTR Local', source: 'krtr'}}).text, /^KRTR Local community alert/);

console.log('PASS: official alert timing/DST, visibility, priority, seed categories, current consent/preferences, prior audiences, deduplication keys, closed email gates and safe nonpromotional email rendering.');
