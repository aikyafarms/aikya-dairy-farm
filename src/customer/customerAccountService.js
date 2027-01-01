import { customerSupabase as supabase } from './customerSupabase';
async function rows(query) {
  const {data,error}=await query;
  if(error) throw new Error(error.message);
  return data;
}
async function allPages(makeQuery) {
  const result=[];
  for(let from=0;;from+=500) {
    const page=await rows(makeQuery().range(from,from+499));
    result.push(...page); if(page.length<500) return result;
  }
}
export async function getOwnCustomerAccount() {
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user) throw new Error('Sign in to continue.');
  return rows(supabase.from('customers').select('id,name,phone,address,status,quantity,rate_paise,start_date,portal_city').eq('user_id',user.id).maybeSingle());
}
export async function loadCustomerPortal(userId) {
  const [account,requests,catalogue]=await Promise.all([
    getOwnCustomerAccount(),
    rows(supabase.from('customer_portal_requests').select('id,kind,name,city,daily_quantity,one_litre,half_litre,delivery_date,status,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(100)),
    rows(supabase.from('products').select('id,name,pack,stock').eq('enabled',true).eq('name','Buffalo Milk').gt('price_paise',0).in('pack',['1 litre','500 ml']))
  ]);
  if(!account) return {account,requests,catalogue,plans:[],orders:[]};
  const [plans,orders]=await Promise.all([
    rows(supabase.from('subscriptions').select('id,quantity,rate_paise,frequency,slot,status,effective_date,end_date').eq('customer_id',account.id).order('effective_date',{ascending:false}).limit(50)),
    rows(supabase.from('orders').select('id,order_date,total_paise,paid_paise,status,order_items(product_name,pack,quantity,price_paise)').eq('customer_id',account.id).order('order_date',{ascending:false}).limit(50))
  ]);
  return {account,requests,catalogue,plans,orders};
}
export async function loadMonth(accountId,month) {
  const begin=month+'-01';
  const end=new Date(begin+'T00:00:00Z'); end.setUTCMonth(end.getUTCMonth()+1);
  const next=end.toISOString().slice(0,10);
  const [deliveries,payments]=await Promise.all([
    allPages(()=>supabase.from('deliveries').select('id,delivery_date,quantity,rate_paise,status').eq('customer_id',accountId).gte('delivery_date',begin).lt('delivery_date',next).order('id')),
    allPages(()=>supabase.from('payments').select('id,billing_month,amount_paise,payment_method,payment_date').eq('customer_id',accountId).eq('billing_month',month).order('id'))
  ]);
  return {deliveries,payments};
}
export async function submitPortalRequest(payload) {
  // Payload has no role, user ID, status, price or payment fields. RLS and column grants enforce this.
  const {error}=await supabase.from('customer_portal_requests').insert(payload);
  if(!error) return;
  // Handle an ambiguous response or retry with the same request UUID.
  const {data:existing}=await supabase.from('customer_portal_requests').select('id,kind,name,phone,city,address,daily_quantity,one_litre,half_litre,delivery_date').eq('id',payload.id).maybeSingle();
  if(existing&&Object.entries(payload).every(([k,v])=>String(existing[k])===String(v))) return;
  throw new Error(error.code==='23505'?'A request is already pending. Refresh to review it.':'Request could not be saved. Check your registration and try again.');
}
