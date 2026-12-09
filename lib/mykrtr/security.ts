import {createHmac,timingSafeEqual} from 'node:crypto';
function secret(){const key=process.env.MYKRTR_LINK_SECRET;if(!key||key.length<32)throw Error('Membership link signing is not configured.');return key;}
export function unsubscribeToken(member:string){return member+'.'+createHmac('sha256',secret()).update('unsubscribe/v1/'+member).digest('base64url');}
export function verifyUnsubscribe(token:string){const [id,sig,...extra]=token.split('.');if(extra.length||!id||!sig||!/^[a-f0-9-]{36}$/i.test(id))return null;const expected=unsubscribeToken(id),a=Buffer.from(token),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b)?id:null;}
export function verifyWebhook(body:string,headers:Headers,key:string,now=Date.now()){
 const id=headers.get('svix-id')||'',timestamp=headers.get('svix-timestamp')||'',signature=headers.get('svix-signature')||'';
 if(!id||!/^[0-9]+$/.test(timestamp)||Math.abs(now/1000-Number(timestamp))>300)throw Error('Invalid webhook timestamp');
 const expected=createHmac('sha256',Buffer.from(key.replace(/^whsec_/,''),'base64')).update(id+'.'+timestamp+'.'+body).digest();
 const valid=signature.split(' ').some(s=>{if(!s.startsWith('v1,'))return false;const received=Buffer.from(s.slice(3),'base64');return received.length===expected.length&&timingSafeEqual(received,expected);});
 if(!valid)throw Error('Invalid webhook signature');return {id,event:JSON.parse(body)};
}
