/** Display real-world event state independently of editorial publication. */
export const eventStatePrefixes={canceled:'CANCELLED: ',postponed:'POSTPONED - AWAITING DETAILS: ',rescheduled:'RESCHEDULED: '} as const;
export function stripEventStatePrefix(title:string){return title.replace(/^(?:(?:CANCELLED|CANCELED|RESCHEDULED)\s*[:\-–—]\s*|POSTPONED\s*[-–—]\s*AWAITING DETAILS\s*:\s*)+/i,'');}
export function eventDisplayTitle(event:{title?:string|null;real_world_status?:string|null;event_status?:string|null}) {
 const title=event.title||'',state=event.real_world_status||event.event_status;
 return state&&state in eventStatePrefixes ? eventStatePrefixes[state as keyof typeof eventStatePrefixes]+stripEventStatePrefix(title) : title;
}
export function eventEditorState(event:{status:string;content_taxonomy?:{dimensions?:{event_status?:{state?:string;terms?:Array<{slug:string}>}}}|null}){
 const state=event.content_taxonomy?.dimensions?.event_status;
 const slug=state?.state==='known'?state.terms?.[0]?.slug:undefined;
 return event.status==='published'&&slug&&['canceled','postponed','rescheduled'].includes(slug)?(slug==='canceled'?'cancelled':slug):event.status;
}
export function eventStateLabel(state:string){return state==='postponed'?'Postponed - No New Date/Time':state;}
export function cancellationIsVisible(event:{real_world_status?:string|null;event_status?:string|null;start_at?:string|null;end_at?:string|null},nowCentral:string){
 if((event.real_world_status||event.event_status)!=='canceled')return true;
 const until=event.end_at||event.start_at;
 return !!until&&until.replace(' ','T')>=nowCentral;
}
