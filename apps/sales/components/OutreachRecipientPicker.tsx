'use client';
import Link from 'next/link';
import {useState,type ReactNode} from 'react';

type Customer={id:string;name:string;contactName:string;address:string};
type Opportunity={id:string;customerId:string;district:string;label:string;goal:string};
type Template={id:string;name:string};

export default function OutreachRecipientPicker({customers,opportunities,templates,initialCustomer='',initialOpportunity='',initialTemplate='',children}:{customers:Customer[];opportunities:Opportunity[];templates:Template[];initialCustomer?:string;initialOpportunity?:string;initialTemplate?:string;children:ReactNode}){
 const [search,setSearch]=useState(''),[customerId,setCustomerId]=useState(initialCustomer),[opportunityId,setOpportunityId]=useState(initialOpportunity),[templateId,setTemplateId]=useState(initialTemplate);
 const customer=customers.find(c=>c.id===customerId);
 const choices=opportunities.filter(o=>o.customerId===customerId);
 const opportunity=choices.find(o=>o.id===opportunityId);
 const query=search.trim().toLocaleLowerCase();
 const matches=query?customers.filter(c=>(c.name+' '+c.contactName+' '+c.address).toLocaleLowerCase().includes(query)):[];
 const loaded=customerId===initialCustomer&&opportunityId===initialOpportunity&&templateId===initialTemplate;
 function selectCustomer(id:string){setCustomerId(id);const options=opportunities.filter(o=>o.customerId===id);setOpportunityId(options.length===1?options[0].id:'');setSearch('');}
 return <>
  <form className="card">
   <div className="grid">
    <label>Template<select name="template" value={templateId} onChange={e=>setTemplateId(e.target.value)} required><option value="" disabled>Choose template</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <label>Find a prospect or customer<input type="search" value={search} autoComplete="off" placeholder="Search business, contact name or address" aria-describedby="outreach-search-help" onChange={e=>{setSearch(e.target.value);setCustomerId('');setOpportunityId('');}}/></label>
   </div>
   <p id="outreach-search-help" className="muted">Search existing records you have permission to access, then select a customer.</p>
   {query&&<section aria-label="Customer search results"><p role="status">{matches.length} matching {matches.length===1?'customer':'customers'}{matches.length>20?' — showing the first 20; refine your search':''}.</p><ul className="outreach-search-results">{matches.slice(0,20).map(c=><li key={c.id}><button type="button" className="secondary" onClick={()=>selectCustomer(c.id)}><strong>{c.name}</strong>{c.contactName&&<span> · {c.contactName}</span>}</button></li>)}</ul></section>}
   <input type="hidden" name="customer" value={customerId}/>
   {customer&&<>
    <p><strong>Selected:</strong> {customer.name} <button type="button" className="secondary" onClick={()=>{setCustomerId('');setOpportunityId('');}}>Change customer</button></p>
    {choices.length>0?<label>Customer opportunity<select name="opportunity" value={opportunityId} onChange={e=>setOpportunityId(e.target.value)} required><option value="" disabled>Choose an opportunity</option>{choices.map(o=><option key={o.id} value={o.id}>{o.district.toUpperCase()} · {o.label}</option>)}</select></label>:<p className="notice">This customer has no opportunity you can use for outreach. <Link href={'/customers/'+customer.id}>Open the customer file</Link> to create one and keep a contact log.</p>}
   </>}
   <button disabled={!customer||!opportunity||!templateId}>Load personalized copy</button>
  </form>
  {customer&&<section className="card" aria-label="Selected customer information"><h2>Customer information</h2><dl>
   <dt>Business name</dt><dd>{customer.name}</dd><dt>Contact name</dt><dd>{customer.contactName||'Not recorded'}</dd>
   <dt>Customer goal</dt><dd className="outreach-text">{opportunity?.goal||(!opportunity&&choices.length>1?'Choose an opportunity to view its goal.':'Not recorded')}</dd>
   <dt>Address</dt><dd className="outreach-text">{customer.address||'Not recorded — confirm the address before mailing.'}</dd>
  </dl><Link href={'/customers/'+customer.id}>View or update customer information</Link></section>}
  {loaded?children:customer&&opportunity&&<p className="notice">Load the personalized copy for your new selection before editing a message.</p>}
 </>;
}
