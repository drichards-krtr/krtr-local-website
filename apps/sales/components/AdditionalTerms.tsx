export default function AdditionalTerms({text}:{text?:string|null}){
 if(!text)return null;
 return <section className="card"><h2>Additional Terms</h2><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</p></section>;
}
