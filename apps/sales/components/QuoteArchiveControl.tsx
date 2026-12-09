import {setQuoteArchived} from '@/lib/quote-actions';
export default function QuoteArchiveControl({id,archived,detail=false}:{id:string;archived:boolean;detail?:boolean}){
 return <div className="no-print">{detail&&<p className="muted">Archiving organizes the staff list. It does not withdraw this quote, prevent customer acceptance, cancel an agreement or change billing.</p>}<form action={setQuoteArchived}><input type="hidden" name="quote_id" value={id}/><input type="hidden" name="archived" value={archived?'false':'true'}/><input type="hidden" name="return_to" value={detail?'quote':'list'}/><button className="secondary">{archived?'Restore quote':'Archive quote'}</button></form></div>;
}
