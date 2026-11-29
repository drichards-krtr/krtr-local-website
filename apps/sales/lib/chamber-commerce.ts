import "server-only";
import {createSalesAdminClient} from "./admin";
import {chamberRequest} from "./chamber-contract.mjs";
export async function syncChamberCoverage(){
 const {data,error}=await createSalesAdminClient().rpc('sales_chamber_sync_snapshot');
 if(error)throw new Error('Chamber coverage could not be evaluated.');
 let changed=0;
 for(const item of data||[]){const receipt=await chamberRequest('',{body:{op:'entitlement',...item}});if(receipt.changed)changed++;}
 return {targets:(data||[]).length,changed};
}
