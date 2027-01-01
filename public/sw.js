// Network-only by design. Billing and customer information must not be cached.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  if(event.request.mode!=='navigate' || new URL(event.request.url).origin!==self.location.origin) return
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aikya Dairy Farm — Offline</title><body style="font:16px system-ui;background:#f5f8f5;color:#173f2c;padding:24px"><h1>Connection required</h1><p>Connect to the internet and reopen Aikya Dairy Farm to use your live business data.</p><a href="/">Try again</a></body></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )))
})
