import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireNrcsStaff} from '@/lib/auth';
import {createNrcsServerClient} from '@/lib/server';
import NrcsUserPermissions from '@/components/NrcsUserPermissions';
export const dynamic='force-dynamic';
export default async function UserPermissionsPage({params}:{params:Promise<{id:string}>}){
 await requireNrcsStaff('admin','users.manage');const {id}=await params;
 if(!/^[a-f0-9-]{36}$/i.test(id))notFound();
 const db=await createNrcsServerClient();const {data,error}=await db.rpc('nrcs_user_permission_state',{p_target:id});
 return <div className="grid max-w-5xl gap-5"><Link className="underline" href="/users">← NRCS Users</Link><h1 className="text-2xl font-semibold">User permissions</h1>{error?<p role="alert" className="rounded border border-red-300 bg-red-50 p-4">{error.message}</p>:<NrcsUserPermissions initial={data}/>}</div>;
}
