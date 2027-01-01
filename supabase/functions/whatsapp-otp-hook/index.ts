import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { createHandler } from './handler.mjs';
const secret = Deno.env.get('SEND_SMS_HOOK_SECRET');
const config = { token: Deno.env.get('META_WHATSAPP_ACCESS_TOKEN'), phoneId: Deno.env.get('META_WHATSAPP_PHONE_NUMBER_ID'), version: Deno.env.get('META_GRAPH_API_VERSION'), template: Deno.env.get('META_WHATSAPP_OTP_TEMPLATE'), language: Deno.env.get('META_WHATSAPP_OTP_LANGUAGE') };
Deno.serve(createHandler({ config, verify: (body: string, headers: Record<string,string>) => {
  if(!secret?.startsWith('v1,whsec_')) throw new Error('Hook secret missing');
  return new Webhook(secret.slice('v1,whsec_'.length)).verify(body,headers);
} }));
