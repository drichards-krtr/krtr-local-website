import type {AlertSnapshot} from '@/lib/official-alerts/model';
export default function AlertResources({resources}:{resources:AlertSnapshot['resources']}){
 if(!resources?.length)return null;
 return <section className="my-4 grid gap-3" aria-label="Supporting information">{resources.map((resource,index)=><div key={resource.url+'/'+index}>{resource.kind==='image'&&<img src={resource.url} alt={resource.label} loading="lazy" className="mb-2 max-h-96 max-w-full object-contain"/>}<a href={resource.url} className="underline">{resource.label}</a></div>)}</section>;
}
