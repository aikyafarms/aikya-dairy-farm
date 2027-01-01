// Supabase owns OTP generation, verification and session issuance.
export function indianMobile(value) {
  const compact = String(value).trim().replace(/[\s()-]/g, '');
  const match = /^(?:\+91|91)?([6-9]\d{9})$/.exec(compact);
  return match ? `+91${match[1]}` : null;
}
export const validOtp = value => /^\d{6}$/.test(value);
export async function requestWhatsAppOtp(auth, phone, {link = false, register = false} = {}) {
  const normalized = indianMobile(phone);
  if (!normalized) throw new Error('Invalid mobile number');
  // The project-wide Send SMS Hook routes the Auth-generated code to WhatsApp.
  // The native whatsapp channel is Twilio-specific, so use the hook's SMS route.
  const {error} = link ? await auth.updateUser({phone: normalized}) : await auth.signInWithOtp({phone: normalized, options: {shouldCreateUser: register, channel: 'sms'}});
  if (error) throw error;
  return normalized;
}
export async function verifyWhatsAppOtp(auth, phone, token, {link = false} = {}) {
  const normalized = indianMobile(phone);
  if (!normalized || !validOtp(token)) throw new Error('Invalid phone or code');
  const {data,error} = await auth.verifyOtp({phone: normalized, token, type: link ? 'phone_change' : 'sms'});
  if (error) throw error;
  if (!data?.session || !data?.user) throw new Error('Verification did not return a session');
  return data;
}
