import {randomUUID} from "node:crypto";
import Link from "next/link";
import {loadChambers} from "@/lib/chambers";
import ChamberForm from "@/components/ChamberForm";
export default async function NewChamber(){
 let loaded;try{loaded=await loadChambers();}catch(error){return <><h1>Create Chamber account</h1><p className="error">{error instanceof Error?error.message:'Unable to load Chamber settings.'}</p></>;}
 return <><p><Link href="/chambers">Chamber accounts</Link></p><h1>Create Chamber account</h1><ChamberForm isNew account={{id:randomUUID(),name:'',city:'',active:false,revision:0}} districts={loaded.view.districts} coverage={[]} requestId={randomUUID()}/></>;
}
