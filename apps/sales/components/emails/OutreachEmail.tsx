import {Html,Head,Body,Container,Text,Link,Hr} from 'react-email';
export default function OutreachEmail({body,address,unsubscribe}:{body:string;address:string;unsubscribe:string}){
 return <Html lang="en"><Head/><Body style={{fontFamily:'Arial, sans-serif',color:'#172a36',backgroundColor:'#ffffff'}}><Container style={{padding:'24px',maxWidth:'640px'}}><Text style={{fontSize:'16px',lineHeight:'26px',whiteSpace:'pre-wrap'}}>{body}</Text><Hr style={{border:'0',borderTop:'1px solid #d4dfe2'}}/><Text style={{fontSize:'12px',lineHeight:'18px',color:'#536771',whiteSpace:'pre-wrap'}}>KRTR Local, LLC{'\n'}{address}</Text><Link href={unsubscribe} style={{fontSize:'12px',color:'#075f65'}}>Stop receiving outreach emails</Link></Container></Body></Html>;
}
