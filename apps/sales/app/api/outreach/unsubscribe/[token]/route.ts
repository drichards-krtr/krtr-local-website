import {createSalesServerClient} from '@/lib/server';
export async function POST(_request:Request,{params}:{params:Promise<{token:string}>}){
 const {token}=await params;if(!/^[a-f0-9-]{36}$/i.test(token))return new Response('Invalid request',{status:400});
 const supabase=await createSalesServerClient();const {error}=await supabase.rpc('sales_unsubscribe_outreach',{p_token:token});
 return new Response(error?'Please try again shortly.':'Your outreach email preference has been saved.',{status:error?503:200,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','Referrer-Policy':'no-referrer'}});
}
