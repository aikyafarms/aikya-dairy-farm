// Standalone browser smoke test for a locally served, CI-built dist directory.
// All backend calls are intercepted: does not connect to the production database.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const root=resolve(process.argv[2]||'dist');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname==='/customer'?'/customer.html':url.pathname));
    if(!file.startsWith(root+sep)) throw Error('unsafe path');
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
  } catch {res.writeHead(404);res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const uid='8d001111-1111-4111-8111-111111111111';
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const month=today.slice(0,7);
const jwtPart=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const mockUser={id:uid,aud:'authenticated',role:'authenticated',email:'qa-mobile@example.invalid',email_confirmed_at:new Date().toISOString(),created_at:new Date().toISOString(),app_metadata:{provider:'email',providers:['email']},user_metadata:{},identities:[]};
const token=jwtPart({alg:'HS256',typ:'JWT'})+'.'+jwtPart({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.synthetic-fixture';
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS,DELETE,PATCH','content-type':'application/json'};
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
let verified=0;
try {
  for(const [width,height] of [[320,720],[360,800],[390,844],[768,1024],[1440,900]]) {
    const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
    const page=await context.newPage();
    const remoteAttempts=[],pageErrors=[];
    page.on('pageerror',err=>pageErrors.push(err.message));
    const requests=[];
    const authActions=[];
    const city=width===390?'Vijayawada':'Avanigadda';
    const rate=city==='Vijayawada'?12000:10000;
    const account={id:1,name:'QA Customer',phone:'6999999821',address:'Synthetic test address',status:'Active',quantity:1,rate_paise:rate,start_date:today,portal_city:city};
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===base) return route.continue();
      if(url.hostname!=='example.invalid') {remoteAttempts.push(url.origin);return route.abort();}
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      const send=(data,status=200)=>route.fulfill({status,headers,body:JSON.stringify(data)});
      if(url.pathname.endsWith('/auth/v1/signup')) {authActions.push('signup');return send({user:mockUser,session:null});}
      if(url.pathname.endsWith('/auth/v1/recover')) {authActions.push('recover');return send({});}
      if(url.pathname.endsWith('/auth/v1/resend')) {authActions.push('resend');return send({});}
      if(url.pathname.endsWith('/auth/v1/token')) return send({access_token:token,refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:mockUser});
      if(url.pathname.endsWith('/auth/v1/user'))return send(mockUser);
      if(url.pathname.endsWith('/auth/v1/logout'))return route.fulfill({status:204,headers});
      if(url.pathname.endsWith('/rest/v1/customers'))return send([account]);
      if(url.pathname.endsWith('/rest/v1/customer_portal_requests')) {
        if(req.method()==='POST'){const payload=req.postDataJSON();requests.push({...payload,status:'Pending',created_at:new Date().toISOString()});return route.fulfill({status:201,headers});}
        return send(requests);
      }
      if(url.pathname.endsWith('/rest/v1/products'))return send([{id:1,name:'Buffalo Milk',pack:'1 litre',stock:7},{id:2,name:'Buffalo Milk',pack:'500 ml',stock:50}]);
      if(url.pathname.endsWith('/rest/v1/subscriptions'))return send([{id:'plan-qa',quantity:1,rate_paise:rate,frequency:'Daily',slot:'Morning',status:'Active',effective_date:today,end_date:null}]);
      if(url.pathname.endsWith('/rest/v1/orders'))return send([]);
      if(url.pathname.endsWith('/rest/v1/deliveries'))return send([{id:'d1',delivery_date:month+'-01',quantity:2,rate_paise:rate,status:'Delivered'},{id:'d2',delivery_date:month+'-02',quantity:2,rate_paise:rate,status:'Skipped'}]);
      if(url.pathname.endsWith('/rest/v1/payments'))return send([{id:'p1',billing_month:month,amount_paise:5000,payment_method:'Cash',payment_date:today}]);
      throw Error('Unexpected mock endpoint '+url.pathname);
    });
    const noOverflow=async label=>{
      const result=await page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:innerWidth,overflow:[...document.querySelectorAll('button,input,select,textarea')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left< -1||r.right>innerWidth+1)}).map(e=>e.textContent.trim()||e.getAttribute('aria-label')||e.tagName)}));
      assert.ok(result.page<=result.viewport+1,width+'px '+label+' document overflow: '+JSON.stringify(result));
      assert.deepEqual(result.overflow,[],width+'px '+label+' control overflow');
    };
    await page.goto(base+'/');
    await page.getByRole('heading',{name:'Welcome Back'}).waitFor();
    await noOverflow('admin sign-in');
    await page.getByLabel('Password',{exact:true}).fill('SyntheticOnly123!');
    await page.getByRole('button',{name:'Show',exact:true}).click();
    assert.equal(await page.getByLabel('Password',{exact:true}).getAttribute('type'),'text');
    await page.getByRole('button',{name:'Hide',exact:true}).click();
    assert.equal(await page.getByRole('link',{name:'Customer portal'}).getAttribute('href'),'/customer');
    await page.goto(base+'/customer.html');
    await page.getByRole('heading',{name:'Customer sign in'}).waitFor();
    await noOverflow('sign-in');
    await page.getByLabel('Email',{exact:true}).fill('qa-mobile@example.invalid');
    await page.getByRole('button',{name:'Forgot password?'}).click();
    await page.getByText('If an account exists for this email',{exact:false}).waitFor();
    assert.deepEqual(authActions,['recover']);
    await page.getByLabel('Delivery city').selectOption({label:'Vijayawada'});
    assert.match(await page.locator('.customer-products').innerText(),/₹120\.00/);
    await page.getByRole('button',{name:'Create an account'}).click();
    await page.getByRole('heading',{name:'Create customer account'}).waitFor();
    await noOverflow('registration');
    await page.getByLabel('Email',{exact:true}).fill('qa-mobile@example.invalid');
    await page.getByLabel('Password',{exact:true}).fill('SyntheticOnly123!');
    await page.getByRole('button',{name:'Show password'}).click();
    assert.equal(await page.getByLabel('Password',{exact:true}).getAttribute('type'),'text');
    await page.getByRole('button',{name:'Hide password'}).click();
    await page.getByRole('button',{name:'Register',exact:true}).click();
    await page.getByText('If registration is available',{exact:false}).waitFor();
    await page.getByRole('button',{name:'Resend confirmation email'}).click();
    await page.getByText('If confirmation is still required',{exact:false}).waitFor();
    assert.deepEqual(authActions,['recover','signup','resend']);
    await page.getByLabel('Email',{exact:true}).fill('qa-mobile@example.invalid');
    await page.getByLabel('Password',{exact:true}).fill('SyntheticOnly123!');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('heading',{name:'One-time milk order'}).waitFor({timeout:10000});
    await page.getByRole('heading',{name:'Monthly milk bill'}).waitFor();
    const billed=page.locator('.customer-card').filter({has:page.getByRole('heading',{name:'Monthly milk bill'})}).locator('article').filter({hasText:'Billed'});
    await billed.waitFor();
    assert.match(await billed.innerText(),rate===12000?/₹240\.00/:/₹200\.00/);
    assert.match(await page.locator('.customer-card').filter({has:page.getByRole('heading',{name:'Monthly milk bill'})}).locator('article').filter({hasText:'Balance'}).innerText(),rate===12000?/₹190\.00/:/₹150\.00/);
    await noOverflow('signed-in account');
    await page.getByRole('navigation',{name:'Customer account sections'}).getByRole('link',{name:'Bills'}).click();
    assert.equal(new URL(page.url()).hash,'#milk-bill');
    await page.getByRole('navigation',{name:'Customer account sections'}).getByRole('link',{name:'Order'}).click();
    assert.equal(new URL(page.url()).hash,'#milk-order');
    await page.getByRole('button',{name:'Add 1 litre'}).click();
    await page.getByRole('button',{name:'Add 500 ml'}).click();
    assert.match(await page.getByText('Order estimate:',{exact:false}).innerText(),rate===12000?/₹180\.00/:/₹150\.00/);
    await page.getByRole('button',{name:'Request order',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Request received'}).waitFor();
    assert.equal(requests.length,1);assert.equal(requests[0].kind,'order');assert.equal(requests[0].one_litre,1);assert.equal(requests[0].half_litre,1);
    assert.equal(Object.hasOwn(requests[0],'price_paise'),false);
    await noOverflow('order request submitted');
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Customer sign in'}).waitFor();
    assert.deepEqual(remoteAttempts,[],'Unexpected external network');
    assert.deepEqual(pageErrors,[],'Browser exceptions');
    console.log('PASS',width+'×'+height,'sign-in, registration, account, order, billing and logout');
    verified++;
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise(r=>server.close(r));
}
assert.equal(verified,5);
