const web=new Set(['P01','P02','P03','P06','P07','P08','P09','P10','P11']);
const broadcast=new Set(['P04','P05','P07','P08','P09','P10','P11','P13']);
export function customerNavigation(agreements,today,{hasQuotes=false}={}){
 const active=agreements.filter(a=>!a.snapshot?.custom_work&&(a.snapshot?.lines||[]).some(l=>l.end_date>=today));
 const lines=active.flatMap(a=>a.snapshot.lines.filter(l=>l.end_date>=today));
 const links=[{href:'/dashboard',label:'Home'},{href:'/billing',label:'Invoices & receipts'}];
 if(agreements.some(a=>a.snapshot?.custom_work))links.push({href:'/client-services',label:'Client services'});
 if(hasQuotes)links.push({href:'/quotes',label:'Quotes'});
 if(active.length)links.push({href:'/campaigns',label:'Your campaigns'});
 if(lines.some(l=>l.assets?.length))links.push({href:'/assets',label:'Artwork & approvals'});
 if(lines.some(l=>web.has(l.product_code)))links.push({href:'/website',label:'Website ads'});
 if(lines.some(l=>broadcast.has(l.product_code)))links.push({href:'/broadcast',label:'Video placements'});
 if(active.some(a=>['chamber_monthly','chamber_annual'].includes(a.snapshot.billing_mode)))links.push({href:'/chamber-sales',label:'Chamber highlights'});
 if(lines.some(l=>web.has(l.product_code)||broadcast.has(l.product_code)))links.push({href:'/reporting',label:'Results'});
 links.push({href:'/customers',label:'Account'});
 return {active,links};
}
