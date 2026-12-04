import {Webhook} from 'svix';
export class EmailWebhookError extends Error {}
export function verifyDeliveryEvent(body,headers,secret){
 try{new Webhook(secret).verify(body,headers);const event=JSON.parse(body);if(!['email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained','email.failed','email.suppressed'].includes(event.type))return null;if(typeof event.data?.email_id!=='string'||!/^[a-zA-Z0-9_-]{1,200}$/.test(event.data.email_id)||typeof event.created_at!=='string'||!Number.isFinite(Date.parse(event.created_at)))throw Error();return event;}catch{throw new EmailWebhookError('Invalid email webhook signature or metadata.');}
}
export function mailbox(name,email){
 if(typeof email!=='string'||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+$/i.test(email))throw new Error('Verified email address required.');
 const display=String(name||'KRTR Local').replace(/[\r\n"<>\\\x00-\x1f]/g,' ').trim().slice(0,200);
 return `"${display}" <${email}>`;
}
export function mailOutcome(status,hasId){if(status>=200&&status<300&&hasId)return 'sent';return status===429||status>=500?'queued':'failed';}
export function documentDestination(kind,id,version){if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Document identity required.');if(kind==='quote')return `/quotes/${id}?version=${Number(version)}`;if(kind==='agreement')return `/agreements/${id}`;if(kind==='invoice')return `/billing/invoices/${id}`;if(kind==='receipt')return `/billing/receipts/${id}`;throw Error('Unknown document kind.');}
