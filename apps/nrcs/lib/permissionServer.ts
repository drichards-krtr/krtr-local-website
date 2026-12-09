import 'server-only';
import {createNrcsServerClient} from './server';
import {NrcsPermissionDenied} from './permissionErrors';
/** Check at the privileged-operation boundary, including ownership and district scope. */
export async function requireNrcsOperation(key:string,table?:string,id?:string){
 const db=await createNrcsServerClient();
 const {data,error}=key==='users.manage'?await db.rpc('nrcs_permission_admin_check'):table&&id?await db.rpc('nrcs_check_record_permission',{p_key:key,p_table:table,p_id:id}):await db.rpc('nrcs_permission_scope',{p_key:key});
 if(error||!data)throw new NrcsPermissionDenied('This account is not authorized for '+key+'.');
 return db;
}
export async function requirePublicationPermission(kind:string,source:string,action:'read'|'publish'|'schedule'){
 const db=await createNrcsServerClient();const {data,error}=await db.rpc('nrcs_publication_permission',{p_kind:kind,p_source:source,p_action:action});
 if(error||!data)throw new NrcsPermissionDenied('Website delivery permission or source scope denied.');
}
