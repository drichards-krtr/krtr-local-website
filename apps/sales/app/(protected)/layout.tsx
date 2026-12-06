import {customerWorkspace} from "@/lib/customer-workspace";
import {requireSalesIdentity} from "@/lib/auth";
import {signOut} from "@/lib/actions";
import PortalNavigation,{type NavGroup} from "@/components/PortalNavigation";
export const dynamic="force-dynamic";
export default async function ProtectedLayout({children}:{children:React.ReactNode}){
 const identity=await requireSalesIdentity();
 const {isOwner,isSalesStaff,isProductionAgent}=identity;
 let links=[{href:'/dashboard',label:'Home'}];let groups:NavGroup[]=[];
 if(!isSalesStaff&&!isProductionAgent){
  const workspace=await customerWorkspace();
  links=workspace.links.filter(l=>['/dashboard','/billing','/quotes'].includes(l.href));
  groups=[{id:'campaigns',label:'Campaigns',links:workspace.links.filter(l=>!['/dashboard','/billing','/quotes','/customers'].includes(l.href))},{id:'account',label:'Account',links:[{href:'/customers',label:'Your organizations'},{href:'/email-preferences',label:'Email preferences'},{href:'/contact-sales',label:'Contact your salesperson'}]}];
 }else{
  const {data:trackingScope}=await identity.supabase.rpc('sales_tracking_context');
  const {data:chamberScope}=await identity.supabase.rpc('sales_chamber_admin_scope');
  const chamberAdmin=chamberScope?.owner===true||chamberScope?.districts?.length>0;
  groups=[
   {id:'sales',label:'Sales',links:isSalesStaff?[
    {href:'/customers',label:'Customers'},{href:'/pipeline',label:'Pipeline'},{href:'/outreach',label:'Outreach Templates'},
    {href:'/quotes',label:'Quotes'},{href:'/custom-work',label:'Custom-work proposals'},{href:'/client-services',label:'Client services'},{href:'/chamber-sales',label:'Chamber sales'},
    {href:'/catalogue',label:'Product catalogue'},{href:'/inventory',label:'Ad inventory'},
    {href:'/quote-overrides',label:'Quote exceptions'},{href:'/access-requests',label:'District access requests'},
   ]:[]},
   {id:'campaigns',label:isProductionAgent?'Production':'Campaigns',links:[
    {href:'/assets',label:'Assets & approvals'},
    ...(trackingScope?.has_access?[{href:'/tracking',label:'Campaigns & tracking'}]:[]),
    ...(!isProductionAgent?[{href:'/campaigns',label:'Campaign readiness'},
     {href:'/website',label:'Website advertising'},{href:'/broadcast',label:'Broadcast fulfillment'},
     {href:'/reporting',label:'Results & reporting'},{href:'/operations',label:'Changes & renewals'}]:[]),
    ...(chamberAdmin?[{href:'/chambers',label:'Chamber Event Highlights'}]:[]),
   ]},
   {id:'billing',label:'Billing',links:isSalesStaff?[
    {href:'/billing',label:'Invoices & receipts'},{href:'/agreements',label:'Signed agreements'},
    {href:'/finance',label:'Payments & holds'},{href:'/ledger',label:'Sales allocations'},
   ]:[]},
   {id:'admin',label:'Administration',links:[
    {href:'/districts',label:'Districts & shows'},
    ...(isSalesStaff?[{href:'/settings/commercial',label:'Commercial settings'}]:[]),
    ...(isOwner?[{href:'/settings/regions',label:'Regions & assignments'},
     {href:'/settings/access',label:'Staff access'},{href:'/settings/finance',label:'Finance settings'},
     {href:'/settings/payments',label:'Stripe payments'},{href:'/settings/email',label:'Client email setup'}]:[]),
    {href:'/sandbox',label:'Test workspace'},
   ]},
  ];
 }
 return <><header><p className="eyebrow">KRTR Local Sales</p><div className="row"><strong>{identity.profile.display_name||identity.user.email}</strong>{isOwner&&<span>Owner</span>}</div><PortalNavigation links={links} groups={groups} signOut={signOut}/></header><main>{children}</main></>;
}
