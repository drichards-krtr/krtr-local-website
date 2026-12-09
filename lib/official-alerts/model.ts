/** Shared alert data only. Authorization belongs in the server/database layer. */
export const ALERT_PRIORITIES = ['advisory', 'urgent', 'critical'] as const;
export type AlertPriority = typeof ALERT_PRIORITIES[number];
export const ALERT_STATUSES = ['draft', 'pending_review', 'scheduled', 'active', 'resolved', 'expired', 'retracted', 'archived'] as const;
export type AlertStatus = typeof ALERT_STATUSES[number];
export const ALERT_CHANGES = ['initial', 'material_update', 'material_correction', 'minor_correction', 'resolution', 'retraction', 'expiration', 'archival'] as const;
export type AlertChange = typeof ALERT_CHANGES[number];

export type AlertSnapshot = {
  id: string;
  revision: number;
  organizationId: string;
  organizationName: string;
  source: 'external_organization' | 'krtr';
  categoryId: string;
  typeId: string;
  priority: AlertPriority;
  status: AlertStatus;
  headline: string;
  message: string;
  affectedArea: string;
  effectiveAt: string;
  expiresAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  krtrIntervention?: boolean;
  resources?: Array<{kind:'image'|'map'|'document'|'link';label:string;url:string}>;
};

/** New alert dates must be unambiguous instants; legacy timestamps stay separate. */
export function alertInstant(value: string): number {
  // Postgres JSON timestamps preserve up to six fractional digits. JavaScript
  // compares these instants at millisecond precision; the explicit zone remains required.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new Error('Alert dates require an explicit time zone.');
  }
  // Date.parse normalizes February 30; explicitly reject impossible calendar dates.
  const day = value.slice(0, 10);
  const calendar = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== day) {
    throw new Error('Invalid alert date.');
  }
  const instant = Date.parse(value);
  if (!Number.isFinite(instant) || Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59 || Number(value.slice(17, 19)) > 59) {
    throw new Error('Invalid alert date.');
  }
  return instant;
}

export function validateAlertSnapshot(alert: AlertSnapshot): void {
  if (!alert || typeof alert !== 'object') throw new Error('Alert data is required.');
  for (const field of ['id', 'organizationId', 'organizationName', 'categoryId', 'typeId', 'headline', 'message', 'affectedArea'] as const) {
    const value = alert[field];
    const limit = field === 'message' ? 20_000 : field === 'affectedArea' ? 2_000 : 240;
    if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new Error('Invalid alert ' + field + '.');
  }
  if (!Number.isSafeInteger(alert.revision) || alert.revision < 1) throw new Error('Invalid alert revision.');
  if (!ALERT_PRIORITIES.includes(alert.priority) || !ALERT_STATUSES.includes(alert.status)) throw new Error('Invalid alert priority or status.');
  if (!['external_organization', 'krtr'].includes(alert.source)) throw new Error('Invalid alert source.');
  if(alert.resources!==undefined){
    if(!Array.isArray(alert.resources)||alert.resources.length>10)throw new Error('At most ten supporting resources are allowed.');
    for(const resource of alert.resources){
      if(!resource||!['image','map','document','link'].includes(resource.kind)||typeof resource.label!=='string'||!resource.label.trim()||resource.label.length>160||typeof resource.url!=='string'||resource.url.length>2000)throw new Error('Invalid supporting resource.');
      const link=new URL(resource.url);if(link.protocol!=='https:'||link.username||link.password)throw new Error('Supporting resources require secure public links.');
    }
  }
  const effective = alertInstant(alert.effectiveAt);
  if (alert.expiresAt !== null && alertInstant(alert.expiresAt) <= effective) throw new Error('Expiration must follow the effective time.');
  alertInstant(alert.updatedAt);
  if (alert.publishedAt !== null) alertInstant(alert.publishedAt);
  if (['active', 'resolved', 'expired', 'retracted'].includes(alert.status) && alert.publishedAt === null) {
    throw new Error('Published alerts require a publication timestamp.');
  }
}

/** Scheduled records never become public solely because a browser clock advances. */
export function isActiveAlert(alert: AlertSnapshot, now = new Date()): boolean {
  validateAlertSnapshot(alert);
  if (!Number.isFinite(now.getTime())) throw new Error('Invalid current time.');
  // A published advisory can describe a FUTURE disruption. Effective time is not
  // publication time; hiding planned closures until they begin defeats advance notice.
  return alert.status === 'active' && alert.publishedAt !== null &&
    alertInstant(alert.publishedAt) <= now.getTime() &&
    (alert.expiresAt === null || now.getTime() < alertInstant(alert.expiresAt));
}

/** Presentation helper; this does not perform or authorize lifecycle transitions. */
export function displayedAlertStatus(alert: AlertSnapshot, now = new Date()): AlertStatus {
  validateAlertSnapshot(alert);
  if (!Number.isFinite(now.getTime())) throw new Error('Invalid current time.');
  if (alert.status === 'active' && alert.expiresAt !== null && now.getTime() >= alertInstant(alert.expiresAt)) return 'expired';
  return alert.status;
}

export function sortActiveAlerts(alerts: readonly AlertSnapshot[], now = new Date()): AlertSnapshot[] {
  const order: Record<AlertPriority, number> = {critical: 0, urgent: 1, advisory: 2};
  return alerts.filter(alert => isActiveAlert(alert, now)).sort((a, b) =>
    order[a.priority] - order[b.priority] || alertInstant(b.updatedAt) - alertInstant(a.updatedAt) || a.id.localeCompare(b.id));
}
