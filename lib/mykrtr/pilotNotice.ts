import {PILOT_GRACE_END} from './billingState';
export function pilotNotice(member:{trial_registered_at?:string|null;entitlement:string;entitled_until?:string|null},now=Date.now()){
 if(!member.trial_registered_at)return null;
 if(member.entitlement==='ended')return 'Your membership access has ended. Your preferences remain saved; this does not restart email or billing.';
 if(now<Date.parse('2027-02-01T06:00:00Z'))return 'You are registered for the January 1–31 pilot. Complimentary grace continues February 1–6. No charge is made without your explicit subscription authorization.';
 if(member.entitled_until&&Date.parse(member.entitled_until)>PILOT_GRACE_END*1000&&Date.parse(member.entitled_until)>now)return 'Your existing access beyond the pilot grace period remains in place. View Subscription and billing for your account details.';
 if(now<PILOT_GRACE_END*1000)return 'The January pilot has ended. Complimentary grace continues through February 6, 2027, at 11:59 p.m. Central. Visit Subscription and billing to continue; no automatic charge is made.';
 return 'Your complimentary pilot grace period ended February 6. Your preferences remain saved. Visit Subscription and billing for availability and continuation options.';
}
