import {createNrcsServerClient} from '@/lib/server';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Request origin denied.'},{status:403,headers});
 const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))return Response.json({error:'Invalid account.'},{status:400,headers});
 const raw=await request.text();if(Buffer.byteLength(raw)>40000)return Response.json({error:'Request too large.'},{status:413,headers});
 let input;try{input=JSON.parse(raw);if(!Number.isSafeInteger(input.revision)||!input.account)throw Error();}catch{return Response.json({error:'Invalid permission request.'},{status:400,headers});}
 const db=await createNrcsServerClient();const {data,error}=await db.rpc('nrcs_manage_user',{p_target:id,p_expected:input.revision,p:input.account});
 if(error)return Response.json({error:error.message},{status:/changed|reload/i.test(error.message)?409:403,headers});
 const refreshed=await db.rpc('nrcs_user_permission_state',{p_target:id});
 return Response.json({saved:data,state:refreshed.data},{headers});
}
