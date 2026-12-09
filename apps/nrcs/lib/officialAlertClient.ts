/** Shared browser API call; authorization is always repeated by the database. */
export async function officialAlertRequest(kind:'alert'|'admin',action:string,data:Record<string,unknown>) {
 const response=await fetch('/api/official-alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,action,data})});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'The action could not be completed.');return result;
}
