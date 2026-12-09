import 'server-only';
import {createPublicClient} from '../supabase/public';
import {validateAlertSnapshot,type AlertSnapshot} from './model';

export async function publicOfficialAlerts(districtKey?:string,activeOnly=false):Promise<AlertSnapshot[]> {
 if(process.env.OFFICIAL_ALERTS_ENABLED!=='true')return [];
 const db=createPublicClient(),rows:AlertSnapshot[]=[];
 for(let offset=0;;offset+=200){
  let query=db.from('official_alert_public').select('snapshot').order('updated_at',{ascending:false}).order('id').range(offset,offset+199);
  if(activeOnly)query=query.eq('snapshot->>status','active');
  if(districtKey)query=query.eq('district_key',districtKey);
  const {data,error}=await query;if(error)throw new Error('Official Alerts are temporarily unavailable.');
  for(const row of data||[]){validateAlertSnapshot(row.snapshot);rows.push(row.snapshot);}
  if((data?.length||0)<200)break;
 }
 return rows;
}
