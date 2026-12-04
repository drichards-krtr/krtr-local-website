// Known private application links only; never forward authentication off-site.
export function authDestination(value){
 if(value==='/update-password'||value==='/email-preferences')return value;
 if(typeof value==='string'&&/^\/(quotes|agreements|customers|assets|campaigns|reporting)\/[a-f0-9-]{36}(\?version=[1-9][0-9]*)?$/i.test(value))return value;
 if(typeof value==='string'&&/^\/billing\/(invoices|receipts)\/[a-f0-9-]{36}$/i.test(value))return value;
 return '/dashboard';
}
