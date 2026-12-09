import type {AlertChange, AlertSnapshot} from './model';

export type NotificationAudience = 'current_subscribers' | 'previous_recipients' | 'none';
export function notificationAudience(change: AlertChange): NotificationAudience {
  switch (change) {
    case 'initial': case 'material_update': case 'material_correction': return 'current_subscribers';
    case 'resolution': case 'retraction': return 'previous_recipients';
    case 'minor_correction': case 'expiration': case 'archival': return 'none';
    default: throw new Error('Unknown alert change.');
  }
}

export type AlertSubscription = {
  organizationId: string;
  /** Empty means no categories, never implicit consent to all categories. */
  categoryIds: readonly string[];
};
export type AlertRecipient = {
  verified: boolean;
  alertConsent: boolean;
  paused: boolean;
  unsubscribed: boolean;
  globallyUnsubscribed: boolean;
  suppressed: boolean;
  subscriptions: readonly AlertSubscription[];
};
export type PreviousAlertDelivery = {organizationId: string; categoryId: string};

/** Re-evaluate using current consent/preferences immediately before provider submission.
 * Paid membership is intentionally absent from this service's eligibility contract.
 */
export function eligibleForAlertNotification(input: {
  recipient: AlertRecipient;
  alert: Pick<AlertSnapshot, 'organizationId' | 'categoryId'>;
  change: AlertChange;
  previousDelivery?: PreviousAlertDelivery;
  correctsAudience?: boolean;
}): boolean {
  const {recipient, alert, change, previousDelivery, correctsAudience = false} = input;
  const audience = notificationAudience(change);
  if (audience === 'none' || !recipient.verified || !recipient.alertConsent || recipient.paused ||
      recipient.unsubscribed || recipient.globallyUnsubscribed || recipient.suppressed) return false;

  // Corrective notices can reach the original audience without matching a mistaken
  // replacement classification. Current consent to the ORIGINAL context still applies.
  const usePrevious = audience === 'previous_recipients' ||
    (correctsAudience && (change === 'material_correction' || change === 'retraction'));
  if (usePrevious && !previousDelivery) return false;
  const context = usePrevious ? previousDelivery! : alert;
  return recipient.subscriptions.some(subscription => subscription.organizationId === context.organizationId &&
    subscription.categoryIds.includes(context.categoryId));
}

/** Event and alert workflows must share this key for the same reviewed real-world change.
 * The durable queue adds a unique constraint; this helper alone is not deduplication.
 */
export function alertDeliveryKey(recipientId: string, underlyingChangeId: string): string {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(recipientId) || !uuid.test(underlyingChangeId)) throw new Error('Canonical recipient and change IDs are required.');
  return 'community-change/email/' + recipientId.toLowerCase() + '/' + underlyingChangeId.toLowerCase();
}
