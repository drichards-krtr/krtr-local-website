import "server-only";
import {requireSalesIdentity} from "./auth";
import {chamberRequest,authorizedScope,chamberView} from "./chamber-contract.mjs";
export type ChamberScope={owner:boolean;districts:string[]};
export type ChamberAccount={id:string;name:string;city:string;active:boolean;revision:number;contact_name?:string|null;contact_email?:string|null;contact_phone?:string|null;notes?:string|null;canEditDetails?:boolean;shared?:boolean};
export type ChamberCatalog={accounts:ChamberAccount[];districts:{district_key:string;display_name:string}[];coverage:{chamber_id:string;district_key:string;active:boolean;sales_managed?:boolean;service_from?:string;service_until?:string|null}[]};
export async function requireChamberScope():Promise<ChamberScope>{
 const {supabase}=await requireSalesIdentity();
 const {data,error}=await supabase.rpc('sales_chamber_admin_scope');
 if(error)throw new Error('Chamber permissions could not be checked. Please try again.');
 if(!authorizedScope(data))throw new Error('Chamber administration requires owner or assigned manager authority.');
 return data;
}
export async function loadChambers(){
 const scope=await requireChamberScope();
 const catalog:ChamberCatalog=await chamberRequest('');
 return {scope,catalog,view:chamberView(catalog,scope) as ChamberCatalog};
}
