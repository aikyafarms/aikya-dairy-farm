// No user identifiers, tokens, provider responses or OTPs are logged or persisted.
const response = (status, message) => new Response(JSON.stringify(message ? {error:{http_code:status,message}} : {}), {status,headers:{'Content-Type':'application/json'}});
export function buildMetaMessage(event, config) {
  // The current Auth hook payload includes sms.phone (the actual destination).
  // Never fall back to user.phone: during phone_change it may be the OLD number.
  const match = /^(?:\+?91)([6-9]\d{9})$/.exec(event?.sms?.phone ?? '');
  const otp = event?.sms?.otp;
  if (!match || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw new Error('Invalid destination or OTP');
  if (!/^[0-9]+$/.test(config.phoneId ?? '') || !/^v\d+\.\d+$/.test(config.version ?? '') || !/^[a-z0-9_]+$/.test(config.template ?? '') || !/^[a-z]{2}(?:_[A-Z]{2})?$/.test(config.language ?? '') || !config.token) throw new Error('Missing configuration');
  return {messaging_product:'whatsapp',to:`91${match[1]}`,type:'template',template:{name:config.template,language:{code:config.language},components:[{type:'body',parameters:[{type:'text',text:otp}]},{type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:otp}]}]}};
}
export function createHandler({ verify, config, send = fetch }) {
  return async req => {
    if(req.method!=='POST') return response(405,'Method not allowed');
    // Fail closed: unknown or invalid signed hook requests must not trigger a message.
    let event;
    try {event=await verify(await req.text(),Object.fromEntries(req.headers));} catch{return response(401,'Invalid webhook signature');}
    let body;
    try{body=buildMetaMessage(event,config);}catch{return response(400,'Invalid authentication message or configuration');}
    try{
      const result=await send(`https://graph.facebook.com/${config.version}/${config.phoneId}/messages`,{method:'POST',headers:{Authorization:`Bearer ${config.token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(3000)});
      if(!result.ok)return response(502,'Authentication message could not be sent');
      const data=await result.json();
      if(!data?.messages?.[0]?.id)return response(502,'Authentication message was not accepted');
      return response(200);
    }catch{return response(502,'Authentication message could not be sent');}
  };
}
