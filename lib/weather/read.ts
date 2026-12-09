import {createPublicClient} from '@/lib/supabase/public';
import {sourceLink,districtCoverage,type AlertResult,type NwsAlert} from './alerts';
export async function storedDistrictAlerts(key:string):Promise<AlertResult>{try{
 if(!districtCoverage(key))throw Error('Coverage not approved');
 const {data:s,error}=await createPublicClient().rpc('weather_public_status',{p_district:key});if(error||!s?.enabled||!s.asOf)throw Error('Weather ingestion unavailable');
 const stale=Date.now()-Date.parse(s.asOf)>5*60000,partial=s.partial||s.failures>0;
 const features:NwsAlert[]=s.features||[];
 return {features,alerts:features.map(f=>{const p=f.properties;return {id:p.id,headline:p.headline||p.event,severity:p.severity||null,area:p.areaDesc||null,effective:p.effective||null,expires:p.expires||null,impacts:p.description||null,instructions:p.instruction||null,source:sourceLink(p.web,sourceLink(f.id,'https://www.weather.gov/'))};}),health:{state:stale?'stale':partial?'partial':'ok',asOf:s.asOf,message:stale?'Weather alert information may be outdated; current status is unverified.':partial?'Weather alert retrieval is incomplete; previous information may remain visible.':'Checked against the National Weather Service.'}};
 }catch{return {features:[],alerts:[],health:{state:'unavailable',asOf:null,message:'Weather alerts are temporarily unavailable. Check the National Weather Service for current information.'}};}}
