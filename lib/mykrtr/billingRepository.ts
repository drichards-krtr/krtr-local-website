import type {InvoiceFact,BillingState} from './billingState';
export type BillingAccount={member_id:string;mode:'sandbox'|'live';customer_id:string|null;subscription_id:string|null;phase:string;attempt_id:string;attempt_started_at:string;session_id:string|null;trial_used_at:string|null;terms_version:string|null;creation:any;quote:any;confirmed_at:string|null;confirmed_quote_id:string|null;state:BillingState|null;lease_token:string;lease_until:string;last_synced_at:string|null};
export type BillingEvent={event_id:string;type:string;object_id:string;event_created:number;attempts:number;lease_token:string};
export interface BillingRepository{
 lock(member:string):Promise<BillingAccount>;
 commit(a:BillingAccount,patch:Record<string,unknown>,invoices?:InvoiceFact[]):Promise<BillingAccount>;
 release(a:BillingAccount):Promise<void>;
 account(member:string):Promise<BillingAccount|null>;
 member(member:string):Promise<{trial_registered_at:string|null}>;
 byCustomer(id:string):Promise<BillingAccount|null>;
 failures(member:string):Promise<Map<string,number>>;
 enqueue(e:{id:string;type:string;object:string;created:number}):Promise<void>;
 claim():Promise<BillingEvent[]>;
 finish(e:BillingEvent,error?:boolean):Promise<void>;
 due():Promise<string[]>;
}
export class SupabaseBillingRepository implements BillingRepository{
 constructor(private db:any,private mode:'sandbox'|'live'='sandbox'){}
 private table(name:string){return 'mykrtr_'+(this.mode==='live'?'live_':'')+'billing_'+name;}
 private result(r:any){if(r.error)throw Error('Billing storage unavailable');return r.data;}
 async lock(member:string){return this.result(await this.db.rpc(this.table('lock'),{p_member:member})) as BillingAccount;}
 async commit(a:BillingAccount,patch:Record<string,unknown>,invoices?:InvoiceFact[]){return this.result(await this.db.rpc(this.table('commit'),{p_member:a.member_id,p_token:a.lease_token,p_patch:patch,p_invoices:invoices||null})) as BillingAccount;}
 async release(a:BillingAccount){this.result(await this.db.from(this.table('accounts')).update({lease_until:null,lease_token:null}).eq('member_id',a.member_id).eq('lease_token',a.lease_token));}
 async account(member:string){return this.result(await this.db.from(this.table('accounts')).select('*').eq('member_id',member).maybeSingle()) as BillingAccount|null;}
 async member(member:string){return this.result(await this.db.from('mykrtr_members').select('trial_registered_at').eq('id',member).single());}
 async byCustomer(id:string){return this.result(await this.db.from(this.table('accounts')).select('*').eq('customer_id',id).maybeSingle()) as BillingAccount|null;}
 async failures(member:string){const rows=this.result(await this.db.from(this.table('invoices')).select('invoice_id,failed_at').eq('member_id',member).not('failed_at','is',null));return new Map<string,number>(rows.map((r:any)=>[r.invoice_id,Number(r.failed_at)]));}
 async enqueue(e:{id:string;type:string;object:string;created:number}){this.result(await this.db.from(this.table('events')).upsert({event_id:e.id,type:e.type,object_id:e.object,event_created:e.created},{onConflict:'event_id',ignoreDuplicates:true}));}
 async claim(){return this.result(await this.db.rpc(this.table('claim_events'))) as BillingEvent[];}
 async finish(e:BillingEvent,error=false){this.result(await this.db.from(this.table('events')).update(error?{state:e.attempts>=10?'review':'pending',last_error:'Billing processing failed; retry or reconcile',due_at:new Date(Date.now()+Math.min(3600000,30000*2**Math.min(e.attempts,7))).toISOString(),lease_until:null}:{state:'done',last_error:null,processed_at:new Date().toISOString(),lease_until:null}).eq('event_id',e.event_id).eq('lease_token',e.lease_token));}
 async due(){const rows=this.result(await this.db.from(this.table('accounts')).select('member_id').in('phase',['subscribed','creating']).or('last_synced_at.is.null,last_synced_at.lt.'+new Date(Date.now()-15*60000).toISOString()).order('updated_at',{ascending:true}).limit(30));return rows.map((r:any)=>r.member_id);}
}
