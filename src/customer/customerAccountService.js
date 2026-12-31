import { supabase } from '../lib/supabase';

export async function getOwnCustomerAccount() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Sign in to continue.');
  const { data, error } = await supabase
    .from('customers')
    .select('id,name,address,status,quantity,rate_paise')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new Error('Unable to load customer account.');
  return data;
}
