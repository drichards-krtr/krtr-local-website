import {randomUUID} from "node:crypto";
import Link from "next/link";
import {notFound} from "next/navigation";
import {loadChambers} from "@/lib/chambers";
import ChamberForm from "@/components/ChamberForm";
export default async function Chamber({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{notice?:string}>}){
 const {id}=await params;
 let loaded;try{loaded=await loadChambers();}catch(error){return <><h1>Chamber Event Highlights</h1><p className="error">{error instanceof Error?error.message:'Unable to load Chamber.'}</p></>;}
 const account=loaded.view.accounts.find(a=>a.id===id);if(!account)notFound();
 return <><p><Link href="/chambers">Chamber accounts</Link></p><h1>{account.name}</h1>{(await searchParams).notice==='saved'&&<p className="notice" role="status">Chamber saved. Public calendar caches were refreshed.</p>}<ChamberForm account={account} districts={loaded.view.districts} coverage={loaded.view.coverage} requestId={randomUUID()}/></>;
}
