export type TrialInfo={accepting:boolean;closes_at:string;starts_at:string;ends_at:string};
export const TRIAL_PATH='/my-krtr/trial';
export const TRIAL_URL='https://www.krtrlocal.tv/trial';
export function hasMembershipAccess(member:{delivery_access?:boolean;entitlement?:string;entitled_from?:string|null;entitled_until?:string|null}|null,now=Date.now()){
 if(typeof member?.delivery_access==='boolean')return member.delivery_access;
 return !!member&&['pilot','complimentary','paid'].includes(member.entitlement||'')&&!!member.entitled_until&&Date.parse(member.entitled_until)>now&&(!member.entitled_from||Date.parse(member.entitled_from)<=now);
}
