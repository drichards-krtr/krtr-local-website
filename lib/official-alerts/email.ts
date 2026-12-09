import {alertInstant, validateAlertSnapshot, type AlertChange, type AlertSnapshot} from './model';
import {notificationAudience} from './notifications';

const escape = (text: string) => text.replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]!));
const labels: Record<AlertChange, string> = {
  initial: 'Alert', material_update: 'Update', material_correction: 'Correction', minor_correction: 'Correction',
  resolution: 'Resolution', retraction: 'Retraction', expiration: 'Expiration', archival: 'Archive',
};

function serviceLink(value: string, origin: string): string {
  const url = new URL(value, origin);
  if (url.origin !== origin || url.protocol !== 'https:' || url.username || url.password) throw new Error('Email links require the canonical secure service origin.');
  return url.href;
}

/** Pure rendering: no network, account creation, preference mutation or distribution.
 * Uses its own nonpromotional layout; the paid edition frame contains product copy.
 */
export function renderAlertEmail(input: {
  alert: AlertSnapshot;
  change: AlertChange;
  changeSummary?: string;
  origin: string;
  preferencesPath: string;
  unsubscribePath: string;
  postalAddress: string;
}) {
  const {alert, change} = input;
  validateAlertSnapshot(alert);
  if (notificationAudience(change) === 'none') throw new Error('This change does not generate subscriber email.');
  if (alert.publishedAt === null || ['draft', 'pending_review', 'scheduled', 'archived'].includes(alert.status)) throw new Error('Only published alert revisions can be emailed.');
  const expectedStatus: Partial<Record<AlertChange, string>> = {initial: 'active', material_update: 'active', resolution: 'resolved', retraction: 'retracted'};
  if (expectedStatus[change] && alert.status !== expectedStatus[change]) throw new Error('Alert change and status do not match.');
  if (['material_update', 'material_correction'].includes(change) && !input.changeSummary?.trim()) throw new Error('A public change summary is required.');
  if (input.changeSummary && input.changeSummary.length > 2_000) throw new Error('Change summary is too long.');
  const origin = new URL(input.origin);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('A canonical HTTPS origin is required.');
  if (!input.postalAddress.trim()) throw new Error('Sender postal address is required.');
  const detail = serviceLink('/alerts/' + encodeURIComponent(alert.id), origin.origin);
  const preferences = serviceLink(input.preferencesPath, origin.origin);
  const unsubscribe = serviceLink(input.unsubscribePath, origin.origin);
  const time = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short'});
  const effective = time.format(new Date(alertInstant(alert.effectiveAt))) + ' Central time';
  const updated = time.format(new Date(alertInstant(alert.updatedAt))) + ' Central time';
  const label = labels[change];
  const issuer = alert.source === 'krtr' ? 'KRTR Local community alert' : (alert.krtrIntervention?'KRTR Local update to official notice from ':'Official notice from ') + alert.organizationName;
  // Never let content insert additional subject/header lines.
  const subject = (label + ': ' + alert.headline).replace(/[\r\n\u0000-\u001f\u007f]/g, ' ');
  const priority = alert.priority[0].toUpperCase() + alert.priority.slice(1);
  const text = [issuer, alert.organizationName, subject, 'Priority: ' + priority, 'Status: ' + alert.status,
    'Affected area: ' + alert.affectedArea, 'Effective: ' + effective, 'Updated: ' + updated,
    ...(input.changeSummary ? ['What changed: ' + input.changeSummary] : []), alert.message,
    'View current alert: ' + detail, 'Manage School & City Alerts preferences: ' + preferences,
    'Unsubscribe from School & City Alerts: ' + unsubscribe, input.postalAddress].join('\n\n');
  const html = `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head><body style="margin:0;background:#edf0f4;color:#18232b;font-family:Arial,Helvetica,sans-serif"><div lang="en" dir="ltr"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff"><tr><td style="padding:28px;font-size:18px;line-height:1.6"><p style="color:#465265">${escape(issuer)}</p><h1 style="font-size:28px;line-height:1.2">${escape(subject)}</h1><p><strong>Issuing organization:</strong> ${escape(alert.organizationName)}<br><strong>Priority:</strong> ${priority}<br><strong>Status:</strong> ${escape(alert.status)}<br><strong>Affected area:</strong> ${escape(alert.affectedArea)}<br><strong>Effective:</strong> ${escape(effective)}<br><strong>Updated:</strong> ${escape(updated)}</p>${input.changeSummary ? `<h2 style="font-size:22px">What changed</h2><p>${escape(input.changeSummary).replace(/\r?\n/g, '<br>')}</p>` : ''}<div>${escape(alert.message).replace(/\r?\n/g, '<br>')}</div><p><a href="${escape(detail)}" style="color:#24263d">View current alert</a></p><hr><p><a href="${escape(preferences)}" style="color:#24263d">Manage School &amp; City Alerts preferences</a><br><a href="${escape(unsubscribe)}" style="color:#24263d">Unsubscribe from School &amp; City Alerts</a></p><p style="font-size:14px">${escape(input.postalAddress)}</p></td></tr></table></td></tr></table></div></body></html>`;
  const resources=alert.resources||[];
  const resourceHtml=resources.length?'<h2 style="font-size:22px">Supporting information</h2><ul>'+resources.map(resource=>'<li><a href="'+escape(resource.url)+'">'+escape(resource.label)+'</a></li>').join('')+'</ul>':'';
  return {subject, html:html.replace('<hr>',resourceHtml+'<hr>'), text:text+(resources.length?'\n\nSupporting information\n'+resources.map(resource=>resource.label+': '+resource.url).join('\n'):''), headers: {'List-Unsubscribe': '<' + unsubscribe + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'}};
}
