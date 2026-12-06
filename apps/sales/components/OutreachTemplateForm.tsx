import {saveOutreachTemplate} from '@/lib/outreach-actions';
import {outreachFields} from '@/lib/outreach-core.mjs';
export default function OutreachTemplateForm({template:t,categories,districts}:{template?:any;categories:any[];districts:{key:string;name:string}[]}){
 return <form action={saveOutreachTemplate}>
  <input type="hidden" name="template_id" value={t?.id||''}/><input type="hidden" name="version" value={t?.version||''}/>
  <label>Template name<input name="name" defaultValue={t?.name||''} maxLength={200} required/></label>
  <label>Owning district<select name="district_key" defaultValue={t?.district_key||districts[0]?.key} disabled={!!t?.id} required>{districts.map(d=><option key={d.key} value={d.key}>{d.name}</option>)}</select></label>
  {t?.id&&<input type="hidden" name="district_key" value={t.district_key}/>}
  <p className="muted">Everyone in Sales can use this template. Only managers responsible for its owning district can change or archive it.</p>
  <label>Category<select name="category_id" defaultValue={t?.category_id||''} required><option value="" disabled>Choose category</option>{categories.filter(c=>!c.archived||c.id===t?.category_id).map(c=><option key={c.id} value={c.id}>{c.name}{c.archived?' (archived)':''}</option>)}</select></label>
  <label>Email subject / letter heading<input name="subject" defaultValue={t?.subject||''} maxLength={200} required/></label>
  <label>Template text<textarea name="body" defaultValue={t?.body||''} maxLength={15000} rows={14} required/></label>
  <p>Reusable fields: {outreachFields.map(key=><code key={key}>{'{{'+key+'}} '}</code>)}</p>
  <p>Fields fill from the selected customer file and the person preparing the message. Users personalize a separate copy; saved templates remain unchanged. Text is treated as plain text.</p>
  {t?.id&&<label className="check"><input name="archived" type="checkbox" defaultChecked={t.archived}/>Archive template (hide from new use; keep message history)</label>}
  <button>Save template</button>
 </form>;
}
