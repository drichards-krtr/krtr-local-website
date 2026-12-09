export class NrcsPermissionDenied extends Error{
 readonly permissionDenied=true;
 constructor(message='Permission denied',readonly status=403){super(message);this.name='NrcsPermissionDenied';}
}
export function withNrcsPermissionErrors<A extends unknown[]>(handler:(...args:A)=>Response|Promise<Response>){
 return async(...args:A)=>{try{return await handler(...args);}catch(error){if(error instanceof NrcsPermissionDenied)return Response.json({error:error.message},{status:error.status,headers:{'Cache-Control':'private, no-store'}});throw error;}};
}
