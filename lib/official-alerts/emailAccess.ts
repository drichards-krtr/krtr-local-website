import 'server-only';

/** Independent from My KRTR paid editions and other existing KRTR email services.
 * Configuration is server-only and defaults closed. Database switches also start off.
 */
export function officialAlertEmailAccess(settings: {enrollmentEnabled: boolean; deliveryEnabled: boolean}) {
  const configured = process.env.OFFICIAL_ALERTS_EMAIL_ENABLED === 'true';
  return {
    enrollment: configured && settings.enrollmentEnabled === true,
    delivery: configured && settings.deliveryEnabled === true,
  };
}

export class OfficialAlertEmailDisabledError extends Error {
  constructor() { super('Official alert email is not enabled.'); this.name = 'OfficialAlertEmailDisabledError'; }
}

/** Check before auth-code generation, writes, queue claims, or provider calls.
 * Each future endpoint/worker must call this with freshly read persistent settings.
 */
export function requireOfficialAlertEmailAccess(action: 'enrollment' | 'delivery', settings: {enrollmentEnabled: boolean; deliveryEnabled: boolean}): void {
  if (!officialAlertEmailAccess(settings)[action]) throw new OfficialAlertEmailDisabledError();
}
