import {createHmac,timingSafeEqual} from 'node:crypto';
export function bridgeKey(env){const key=env.SALES_WEBSITE_BRIDGE_SECRET;if(!key||key.length<32)throw new Error('Website integration is not configured.');return key;}
export function bridgeSignature(body,stamp,key){return createHmac('sha256',key).update(stamp+'\n'+body).digest('hex');}
export function verifyBridge(body,stamp,signature,key,now=Date.now()){
 if(!/^\d{13}$/.test(stamp||'')||Math.abs(now-Number(stamp))>60000||!/^[a-f0-9]{64}$/.test(signature||''))return false;
 return timingSafeEqual(Buffer.from(signature),Buffer.from(bridgeSignature(body,stamp,key)));
}
export function mediaToken(kind,id,key,now=Date.now(),storyId=null){
 const body=Buffer.from(JSON.stringify({kind,id,storyId,expires:Math.floor(now/300000)*300000+600000})).toString('base64url');
 return body+'.'+createHmac('sha256',key).update(body).digest('hex');
}
export function verifyMediaToken(token,key,now=Date.now()){
 if(typeof token!=='string'||token.length>600)throw new Error('Invalid public artwork token.');
 const [body,signature,...extra]=token.split('.');if(extra.length||!/^[a-f0-9]{64}$/.test(signature||''))throw new Error('Invalid public artwork token.');
 const expected=createHmac('sha256',key).update(body).digest('hex');if(!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))throw new Error('Invalid public artwork token.');
 const value=JSON.parse(Buffer.from(body,'base64url').toString());
 if((value.storyId!==null&&value.storyId!==undefined&&!isUuid(value.storyId))||!['delivery','credit'].includes(value.kind)||!isUuid(value.id)||!Number.isSafeInteger(value.expires)||value.expires<=now||value.expires>now+600000)throw new Error('Public artwork token expired or invalid.');return value;
}
export function isUuid(value){return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
export function publicDestination(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}}
