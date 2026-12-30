import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { encryptSecretValue, generateReference, sha256Hex, verifyScryptPassword, decryptSecretValue } from './d1Crypto.ts';

type Json = (data: unknown, status?: number, headers?: Record<string,string>) => Response;
type Deps = { json: Json; getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null> };

const NETWORKS = { MTN:1, GLO:2, '9MOBILE':3, AIRTEL:4 } as const;
const CABLES = { GOTV:1, DSTV:2, STARTIME:3 } as const;
const DISCOS = [
  {id:1,name:'Ikeja Electric'},{id:2,name:'Eko Electric'},{id:3,name:'Abuja Electric'},
  {id:4,name:'Kano Electric'},{id:5,name:'Enugu Electric'},{id:6,name:'Port Harcourt Electric'},
  {id:7,name:'Ibadan Electric'},{id:8,name:'Kaduna Electric'},{id:9,name:'Jos Electric'},
  {id:10,name:'Benin Electric'},{id:11,name:'Yola Electric'},
] as const;
const MAX_PROVIDER_RESPONSE = 1024 * 1024;

type ProviderResult = { ok:boolean; status:number; data:Record<string,unknown>|null; error?:string; timedOut?:boolean; networkError?:boolean };
type DataPlan = {id:number;dataplan_id:string;network:number;plan_type:string;plan_network:string;month_validate:string;plan:string;plan_amount:string;priceNaira:number;priceKobo:number};
type CablePlan = {id:number;cableplan_id:string;cable:string;package:string;plan_amount:string;priceNaira:number;priceKobo:number};
type Pricing = {
 dataGlobalMarkupKobo:number;dataGlobalPercent:number;airtimePercent:number;cableGlobalFeeKobo:number;
 electricityFeeKobo:number;examGlobalMarkupKobo:number;
 dataPlanOverrides:Record<string,number>;cablePlanOverrides:Record<string,number>;examPriceOverrides:Record<string,number>;
};
const DEFAULT_PRICING:Pricing={dataGlobalMarkupKobo:0,dataGlobalPercent:0,airtimePercent:0,cableGlobalFeeKobo:0,electricityFeeKobo:0,examGlobalMarkupKobo:0,dataPlanOverrides:{},cablePlanOverrides:{},examPriceOverrides:{}};

function parse<T>(raw:unknown,fallback:T):T {
 if(raw===null||raw===undefined)return fallback;
 if(typeof raw!=='string')return raw as T;
 try{return JSON.parse(raw) as T;}catch{return fallback;}
}
function clamp(value:unknown,min:number,max:number,fallback:number):number {
 const n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
}
function normalizePricing(raw:unknown):Pricing {
 const o=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
 const map=(value:unknown,pattern:RegExp)=> {
  const out:Record<string,number>={};
  if(value&&typeof value==='object'&&!Array.isArray(value)) for(const [k,v] of Object.entries(value as Record<string,unknown>)){
   const n=Number(v);if(pattern.test(k)&&Number.isInteger(n)&&n>=100&&n<=50000000)out[k]=n;
  }
  return out;
 };
 return {
  dataGlobalMarkupKobo:Math.round(clamp(o.dataGlobalMarkupKobo,0,500000,0)),
  dataGlobalPercent:Math.round(clamp(o.dataGlobalPercent,-20,100,0)*100)/100,
  airtimePercent:Math.round(clamp(o.airtimePercent,-15,50,0)*100)/100,
  cableGlobalFeeKobo:Math.round(clamp(o.cableGlobalFeeKobo,0,1000000,0)),
  electricityFeeKobo:Math.round(clamp(o.electricityFeeKobo,0,1000000,0)),
  examGlobalMarkupKobo:Math.round(clamp(o.examGlobalMarkupKobo,0,1000000,0)),
  dataPlanOverrides:map(o.dataPlanOverrides,/^(MTN|AIRTEL|GLO|9MOBILE):\d{1,12}$/),
  cablePlanOverrides:map(o.cablePlanOverrides,/^(GOTV|DSTV|STARTIME|STARTIMES):\d{1,12}$/),
  examPriceOverrides:map(o.examPriceOverrides,/^(WAEC|NECO|NABTEB)$/),
 };
}
async function loadPricing(db:D1Database):Promise<Pricing>{
 const row=await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{endpoint_mappings_json:string|null}>();
 const mappings=parse<Record<string,unknown>>(row?.endpoint_mappings_json,{});
 return normalizePricing(mappings.__virtual_purchase_pricing__);
}
function dataPrice(p:Pricing,network:string,id:number,cost:number):number {
 const override=p.dataPlanOverrides[network+':'+id];
 return Number.isInteger(override)&&override>0?override:Math.max(100,Math.round(cost*(1+p.dataGlobalPercent/100))+p.dataGlobalMarkupKobo);
}
function cablePrice(p:Pricing,cable:string,id:number,cost:number):number {
 const normalized=cable.toUpperCase()==='STARTIMES'?'STARTIME':cable.toUpperCase();
 const override=p.cablePlanOverrides[normalized+':'+id]??p.cablePlanOverrides[cable.toUpperCase()+':'+id];
 return Number.isInteger(override)&&override>0?override:Math.max(100,cost+p.cableGlobalFeeKobo);
}
function airtimePrice(p:Pricing,amount:number):number{return Math.max(100,Math.round(amount*100*(1+p.airtimePercent/100)));}
function electricityPrice(p:Pricing,amount:number):number{return Math.max(100,amount*100+p.electricityFeeKobo);}
function mask(value:string):string{return value.length<=4?'*'.repeat(value.length):'*'.repeat(value.length-4)+value.slice(-4);}
function providerMessage(data:Record<string,unknown>|null):string|null{
 if(!data)return null;
 for(const k of ['error','detail','message','api_response']){
  const v=data[k];if(typeof v==='string'&&v.trim())return v.trim().slice(0,200);
  if(Array.isArray(v)&&typeof v[0]==='string'&&v[0].trim())return v[0].trim().slice(0,200);
 }
 for(const [k,v] of Object.entries(data))if(Array.isArray(v)&&typeof v[0]==='string'&&v[0].trim())return (k+': '+v[0].trim()).slice(0,200);
 return null;
}
function safeCustomerMessage(raw:string|null,state:'succeeded'|'pending'|'failed'):string{
 const safeRaw=raw?.replace(/\b\d{7,}\b/g,'[redacted-number]')||null;
 const internal=/megadata|hubbu|vtugate|api\s*key|token|unauthorized|forbidden|http\s*[45]\d\d|endpoint|server\s*error|secret|balance|wallet|fund|deposit|insufficient/i;
 if(state==='succeeded')return !safeRaw||internal.test(safeRaw)?'Order completed successfully.':safeRaw;
 if(state==='pending')return 'Your order is being processed. Please check back in a few minutes.';
 return !safeRaw||internal.test(safeRaw)?'Service is temporarily busy. Please try again in a few minutes.':safeRaw;
}
async function callProvider(env:WorkerApiEnv,path:string,method:'GET'|'POST'='GET',query?:Record<string,string>,body?:Record<string,unknown>):Promise<ProviderResult>{
 const token=(env.MEGADATA4U_API_TOKEN||'').trim();
 const rawBase=(env.MEGADATA4U_API_BASE_URL||'https://megadata4u.com').trim().replace(/\/+$/,'');
 const scheme=(env.MEGADATA4U_AUTH_SCHEME||'Token').trim();
 if(!token)return {ok:false,status:503,data:null,error:'VTU provider token is not configured.'};
 let base:URL;
 try{base=new URL(rawBase);}catch{return {ok:false,status:503,data:null,error:'VTU provider base URL is invalid.'};}
 const host=base.hostname.toLowerCase();
 if(base.protocol!=='https:'||(host!=='megadata4u.com'&&!host.endsWith('.megadata4u.com'))||base.username||base.password||base.pathname!=='/'||!['Token','Bearer'].includes(scheme))return {ok:false,status:503,data:null,error:'VTU provider configuration is invalid.'};
 if(!path.startsWith('/')||path.startsWith('//')||path.includes('..')||path.includes('\\')||path.includes('@'))return {ok:false,status:400,data:null,error:'Invalid provider endpoint.'};
 const url=new URL(path,base.origin);if(url.origin!==base.origin)return {ok:false,status:400,data:null,error:'Provider endpoint origin mismatch.'};
 if(query)for(const [k,v] of Object.entries(query))url.searchParams.set(k,v);
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),method==='POST'?24000:18000);
 try{
  const response=await fetch(url,{method,redirect:'manual',headers:{Authorization:scheme+' '+token,Accept:'application/json',...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:JSON.stringify(body||{})}:{}),signal:controller.signal});
  const raw=await response.text();
  if(raw.length>MAX_PROVIDER_RESPONSE)return {ok:false,status:502,data:null,error:'Provider response exceeded the allowed size.'};
  let data:Record<string,unknown>|null=null;
  try{const parsed=raw?JSON.parse(raw):null;if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))data=parsed as Record<string,unknown>;}catch{}
  if(!response.ok)return {ok:false,status:response.status,data,error:response.status===401||response.status===403?'VTU provider rejected its configured credentials.':'VTU provider returned HTTP '+response.status+'.'};
  if(!data)return {ok:false,status:502,data:null,error:'VTU provider returned an unreadable response.'};
  return {ok:true,status:response.status,data};
 }catch(error){const timedOut=error instanceof Error&&error.name==='AbortError';return {ok:false,status:timedOut?504:502,data:null,error:timedOut?'VTU provider request timed out.':'Unable to reach the VTU provider.',timedOut,networkError:true};}
 finally{clearTimeout(timer);}
}
function normalizeDataPlans(raw:unknown):DataPlan[]{
 if(!Array.isArray(raw))return [];
 const out:DataPlan[]=[];
 for(const item of raw){if(!item||typeof item!=='object')continue;const s=item as Record<string,unknown>;const id=Number(s.dataplan_id??s.id);const amount=Number(s.plan_amount);if(!Number.isFinite(id)||id<=0||!Number.isFinite(amount)||amount<=0)continue;
 out.push({id,dataplan_id:String(s.dataplan_id??s.id),network:Number(s.network||0)||0,plan_type:String(s.plan_type||''),plan_network:String(s.plan_network||''),month_validate:String(s.month_validate||''),plan:String(s.plan||''),plan_amount:String(s.plan_amount||amount),priceNaira:amount,priceKobo:Math.round(amount*100)});
 }return out;
}
function normalizeCablePlans(raw:unknown):CablePlan[]{
 if(!Array.isArray(raw))return [];
 const out:CablePlan[]=[];
 for(const item of raw){if(!item||typeof item!=='object')continue;const s=item as Record<string,unknown>;const id=Number(s.cableplan_id??s.id);const amount=Number(s.plan_amount);if(!Number.isFinite(id)||id<=0||!Number.isFinite(amount)||amount<=0)continue;
 out.push({id,cableplan_id:String(s.cableplan_id??s.id),cable:String(s.cable||''),package:String(s.package||''),plan_amount:String(s.plan_amount||amount),priceNaira:amount,priceKobo:Math.round(amount*100)});
 }return out;
}
async function fetchCatalog(env:WorkerApiEnv,refresh:boolean):Promise<{ok:boolean;error?:string;data?:{dataPlans:Record<string,DataPlan[]>;cablePlans:Record<string,CablePlan[]>;examPrices:Record<string,{amount:number;priceKobo:number}>;airtimePercentages:Record<string,unknown>|null}}>{
 const accountPath=(env.MEGADATA4U_ACCOUNT_ENDPOINT||'/api/user/').trim();
 const [account,network]=await Promise.all([callProvider(env,accountPath),callProvider(env,'/api/network/')]);
 if(!account.ok&&!network.ok)return {ok:false,error:account.error||network.error||'Unable to fetch provider catalog.'};
 const user=account.data||{};const net=network.data||{};
 const cable=user.Cableplan&&typeof user.Cableplan==='object'&&!Array.isArray(user.Cableplan)?user.Cableplan as Record<string,unknown>:{};
 const exam=user.Exam&&typeof user.Exam==='object'&&!Array.isArray(user.Exam)?user.Exam as Record<string,unknown>:{};
 const examPrices:Record<string,{amount:number;priceKobo:number}>={};
 for(const [k,v] of Object.entries(exam)){const amount=Number((v as {amount?:unknown}|null)?.amount);if(Number.isFinite(amount)&&amount>0)examPrices[k]={amount,priceKobo:Math.round(amount*100)};}
 return {ok:true,data:{
  dataPlans:{MTN:normalizeDataPlans(net.MTN_PLAN),AIRTEL:normalizeDataPlans(net.AIRTEL_PLAN),GLO:normalizeDataPlans(net.GLO_PLAN),'9MOBILE':normalizeDataPlans(net['9MOBILE_PLAN'])},
  cablePlans:{GOTV:normalizeCablePlans(cable.GOTVPLAN),DSTV:normalizeCablePlans(cable.DSTVPLAN),STARTIMES:normalizeCablePlans(cable.STARTIMEPLAN)},
  examPrices,airtimePercentages:user.topuppercentage&&typeof user.topuppercentage==='object'?user.topuppercentage as Record<string,unknown>:null,
 }};
}
function findMegadataBalance(raw:unknown):number|null{
 const preferred=new Set(['accountbalance','walletbalance','availablebalance','balanceavailable','mainbalance','userbalance','currentbalance','closingbalance','creditbalance','accountcredit','walletcredit','balance','credit','databalance','datacredit','vtubalance']);
 const visited=new Set<object>();
 let found:number|null=null;
 const walk=(value:unknown,depth:number):void=>{
  if(found!==null||!value||typeof value!=='object'||Array.isArray(value)||depth>8||visited.has(value))return;
  visited.add(value);
  for(const [key,child] of Object.entries(value as Record<string,unknown>)){
   const normalized=key.toLowerCase().replace(/[^a-z0-9]/g,'');
   if(preferred.has(normalized)){
    const cleaned=typeof child==='string'?child.replace(/,/g,'').replace(/[^0-9.-]/g,''):child;
    const amount=Number(cleaned);
    if(Number.isFinite(amount)&&amount>=0){found=amount;return;}
   }
   if(child&&typeof child==='object')walk(child,depth+1);
   if(found!==null)return;
  }
 };
 walk(raw,0);
 return found;
}

export async function getD1MegadataAdminCatalog(env:WorkerApiEnv,refresh:boolean):Promise<{ok:boolean;error?:string;account:Record<string,unknown>|null;dataPlans:Record<string,DataPlan[]>;cablePlans:Record<string,CablePlan[]>;examPrices:Record<string,{amount:number;priceKobo:number}>;airtimePercentages:Record<string,unknown>|null}>{
 const [catalog,accountResult]=await Promise.all([fetchCatalog(env,refresh),callProvider(env,(env.MEGADATA4U_ACCOUNT_ENDPOINT||'/api/user/').trim())]);
 const raw=accountResult.data||{},data=raw.data&&typeof raw.data==='object'&&!Array.isArray(raw.data)?raw.data as Record<string,unknown>:raw;
 const user=data.user&&typeof data.user==='object'&&!Array.isArray(data.user)?data.user as Record<string,unknown>:data.account&&typeof data.account==='object'&&!Array.isArray(data.account)?data.account as Record<string,unknown>:data;
 const balance=findMegadataBalance(raw);
 const account=accountResult.ok?{username:typeof user.username==='string'?user.username:null,fullName:typeof user.FullName==='string'?user.FullName:null,email:typeof user.email==='string'?user.email:null,phone:typeof user.Phone==='string'?user.Phone:null,userType:typeof user.user_type==='string'?user.user_type:null,balanceAvailable:balance!==null,walletBalance:balance??0,accountBalance:balance??0,bonusBalance:Number(user.bonus_balance??user.bonusBalance)||0,emailVerified:Boolean(user.email_verify),accountVerified:Boolean(user.verify)}:null;
 return {ok:catalog.ok&&Boolean(catalog.data),error:catalog.error||(!accountResult.ok?accountResult.error:undefined),account,
  dataPlans:catalog.data?.dataPlans||{MTN:[],AIRTEL:[],GLO:[],'9MOBILE':[]},cablePlans:catalog.data?.cablePlans||{GOTV:[],DSTV:[],STARTIMES:[]},
  examPrices:catalog.data?.examPrices||{},airtimePercentages:catalog.data?.airtimePercentages||null};
}

export async function testD1MegadataAccount(env:WorkerApiEnv):Promise<{ok:boolean;status:number;error?:string;account:Record<string,unknown>|null}>{
 const result=await callProvider(env,(env.MEGADATA4U_ACCOUNT_ENDPOINT||'/api/user/').trim());
 if(!result.ok||!result.data)return {ok:false,status:result.status,error:result.error||'Unable to verify Virtual Purchases provider account.',account:null};
 const raw=result.data,data=raw.data&&typeof raw.data==='object'&&!Array.isArray(raw.data)?raw.data as Record<string,unknown>:raw;
 const user=data.user&&typeof data.user==='object'&&!Array.isArray(data.user)?data.user as Record<string,unknown>:data.account&&typeof data.account==='object'&&!Array.isArray(data.account)?data.account as Record<string,unknown>:data;
 const balance=findMegadataBalance(raw);
 return {ok:true,status:result.status,account:{username:typeof user.username==='string'?user.username:null,fullName:typeof user.FullName==='string'?user.FullName:null,email:typeof user.email==='string'?user.email:null,phone:typeof user.Phone==='string'?user.Phone:null,userType:typeof user.user_type==='string'?user.user_type:null,balanceAvailable:balance!==null,walletBalance:balance??0,accountBalance:balance??0,bonusBalance:Number(user.bonus_balance??user.bonusBalance)||0,emailVerified:Boolean(user.email_verify),accountVerified:Boolean(user.verify)}};
}

export async function getD1MegadataAdminHistory(env:WorkerApiEnv,type:string):Promise<{ok:boolean;status:number;error?:string;count:number;transactions:Array<Record<string,unknown>>}>{
 const paths:Record<string,string>={data:'/api/data/',topup:'/api/topup/',billpayment:'/api/billpayment/',cablesub:'/api/cablesub/',epin:'/api/epin/'};
 const endpoint=paths[type];if(!endpoint)return {ok:false,status:400,error:'Invalid transaction history type.',count:0,transactions:[]};
 const result=await callProvider(env,endpoint);
 if(!result.ok||!result.data)return {ok:false,status:result.status,error:result.error||'Unable to load provider transaction history.',count:0,transactions:[]};
 const source=Array.isArray(result.data.results)?result.data.results:[];
 const allowed=['id','ident','plan_network','network_name','network','plan_name','plan_amount','amount','paid_amount','mobile_number','phone_number','smart_card_number','meter_number','cablename','package','disco_name','exam_name','Status','status','create_date','created_at','api_response'];
 const transactions=source.slice(0,25).map(item=>{if(!item||typeof item!=='object'||Array.isArray(item))return {};const clean:Record<string,unknown>={};for(const key of allowed){const value=(item as Record<string,unknown>)[key];if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')clean[key]=typeof value==='string'?value.slice(0,180):value;}return clean;});
 return {ok:true,status:result.status,count:Number(result.data.count)||transactions.length,transactions};
}

async function consumeLimit(db:D1Database,key:string,limit:number,windowMs:number):Promise<boolean>{
 const now=Date.now(),windowStart=now-windowMs;
 const row=await db.prepare(`INSERT INTO auth_rate_limits(rate_key,window_started_at,request_count,updated_at) VALUES(?,?,1,?)
 ON CONFLICT(rate_key) DO UPDATE SET request_count=CASE WHEN auth_rate_limits.window_started_at<=? THEN 1 ELSE auth_rate_limits.request_count+1 END,
 window_started_at=CASE WHEN auth_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
 updated_at=excluded.updated_at RETURNING request_count`).bind(key,now,new Date(now).toISOString(),windowStart,windowStart).first<{request_count:number}>();
 return Boolean(row&&Number(row.request_count)<=limit);
}
export async function notifyLowProviderBalance(db:D1Database,env:WorkerApiEnv,balanceNaira:number|null,force=false):Promise<void>{
 try{
  const row=await db.prepare('SELECT id,endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{id:number;endpoint_mappings_json:string|null}>();
  if(!row)return;
  const mappings=parse<Record<string,unknown>>(row.endpoint_mappings_json,{});
  const raw=mappings.__low_balance_alert__&&typeof mappings.__low_balance_alert__==='object'?mappings.__low_balance_alert__ as Record<string,unknown>:{};
  const enabled=raw.enabled!==false,threshold=Number(raw.thresholdNaira??5000),cooldown=Math.min(1440,Math.max(5,Number(raw.cooldownMinutes)||60));
  const email=typeof raw.alertEmail==='string'?raw.alertEmail.trim():'';
  if(!enabled||(!force&&(balanceNaira===null||!Number.isFinite(balanceNaira)||balanceNaira>=threshold)))return;
  if(!(await consumeLimit(db,'megadata4u:low-balance-alert',1,cooldown*60_000)))return;
  const admins=await db.prepare('SELECT user_id FROM admins WHERE is_active=1').all<{user_id:number}>();
  const now=new Date().toISOString();
  const balanceText=balanceNaira===null?'Provider reported insufficient funds':('₦'+balanceNaira.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}));
  const message='Megadata4u provider balance is low ('+balanceText+'). Please review the Virtual Purchases provider account. Customers are not shown provider balance details.';
  const statements=admins.results.map(admin=>db.prepare('INSERT INTO notifications(user_id,title,message,type,created_at) VALUES(?,?,?,?,?)').bind(admin.user_id,'Low Provider Balance Warning',message,'warning',now));
  const next={...raw,lastAlertSentAt:now,lastAlertBalanceNaira:balanceNaira};
  const updated={...mappings,__low_balance_alert__:next};
  statements.push(db.prepare('UPDATE api_configurations SET endpoint_mappings_json=?,updated_at=? WHERE id=?').bind(JSON.stringify(updated),now,row.id));
  await db.batch(statements);
  const key=(env.RESEND_API_KEY||'').trim(),from=(env.SMTP_FROM||'').trim();
  if(email&&key&&from&&/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
   try{await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:controller.signal,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:'Verify Plus Alert: Low Virtual Purchases Provider Balance',text:message,html:'<p>'+message.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</p>'})});}
   catch{/* In-app admin warning remains available if email delivery fails. */}
   finally{clearTimeout(timer);}
  }
 }catch{/* Low-balance alerts must never interrupt customer purchase processing. */}
}

function validPhone(v:string):boolean{return /^0\d{10}$/.test(v);}
function validateInput(body:Record<string,unknown>):{ok:true;value:Record<string,unknown>}|{ok:false;error:string}{
 const type=String(body.serviceType||'');
 const pin=String(body.transactionPin||'');
 const idem=String(body.idempotencyKey||'').trim();
 if(!/^\d{4}$/.test(pin)||idem.length<8||idem.length>120)return {ok:false,error:'Enter your 4-digit transaction PIN and a valid idempotency key.'};
 if(type==='airtime'){
  const network=String(body.network||''),phone=String(body.phone||''),amount=Number(body.amountNaira);
  if(!Object.prototype.hasOwnProperty.call(NETWORKS,network)||!validPhone(phone)||!Number.isInteger(amount)||amount<50||amount>50000)return {ok:false,error:'Enter a valid network, 11-digit Nigerian phone number and airtime amount between ₦50 and ₦50,000.'};
  return {ok:true,value:{serviceType:type,network,phone,amountNaira:amount,transactionPin:pin,idempotencyKey:idem}};
 }
 if(type==='data'){
  const network=String(body.network||''),phone=String(body.phone||''),planId=Number(body.planId);
  if(!Object.prototype.hasOwnProperty.call(NETWORKS,network)||!validPhone(phone)||!Number.isInteger(planId)||planId<=0)return {ok:false,error:'Select a valid network and data plan, and enter an 11-digit Nigerian phone number.'};
  return {ok:true,value:{serviceType:type,network,phone,planId,transactionPin:pin,idempotencyKey:idem}};
 }
 if(type==='cable'){
  const cable=String(body.cablename||''),planId=Number(body.planId),smart=String(body.smartCardNumber||'').trim();
  if(!Object.prototype.hasOwnProperty.call(CABLES,cable)||!Number.isInteger(planId)||planId<=0||!/^\d{6,20}$/.test(smart))return {ok:false,error:'Select a valid cable provider and package, and enter a valid smart card / IUC number.'};
  return {ok:true,value:{serviceType:type,cablename:cable,planId,smartCardNumber:smart,transactionPin:pin,idempotencyKey:idem}};
 }
 if(type==='electricity'){
  const discoId=Number(body.discoId),meter=String(body.meterNumber||'').trim(),meterType=String(body.meterType||'').toUpperCase(),amount=Number(body.amountNaira);
  if(!Number.isInteger(discoId)||!DISCOS.some(d=>d.id===discoId)||!/^\d{6,20}$/.test(meter)||!['PREPAID','POSTPAID'].includes(meterType)||!Number.isInteger(amount)||amount<500||amount>100000)return {ok:false,error:'Enter a valid electricity provider, meter number, meter type and amount between ₦500 and ₦100,000.'};
  return {ok:true,value:{serviceType:type,discoId,meterNumber:meter,meterType,amountNaira:amount,transactionPin:pin,idempotencyKey:idem}};
 }
 if(type==='exam')return {ok:false,error:'Result Checker PINs are not available until the provider API contract is confirmed.'};
 return {ok:false,error:'Unsupported Virtual Purchase service type.'};
}
function publicMetadata(raw:unknown,env:WorkerApiEnv):Record<string,unknown>{
 const metadata=parse<Record<string,unknown>>(raw,{});
 const encrypted=typeof metadata.sensitiveResultEncrypted==='string'?metadata.sensitiveResultEncrypted:null;
 delete metadata.sensitiveResultEncrypted;
 if(encrypted){
  const plain=decryptSecretValue(encrypted,env.ENCRYPTION_KEY);
  const secret=parse<{token?:string;pins?:string}|null>(plain,null);
  if(secret){if(secret.token)metadata.token=secret.token;if(secret.pins)metadata.pins=secret.pins;}
 }
 return metadata;
}
function providerOutcome(result:ProviderResult):{state:'succeeded'|'pending'|'failed';reference:string|null;status:string;message:string|null;token:string|null;pins:string|null}{
 const data=result.data||{};const status=String(data.Status??data.status??'').trim().toLowerCase();
 const reference=typeof data.ident==='string'&&data.ident.trim()?data.ident.trim():data.id!==undefined?String(data.id):null;
 const message=providerMessage(data)||result.error||null;
 const token=typeof data.token==='string'?data.token:typeof data.Token==='string'?data.Token:null;
 const pins=typeof data.pins==='string'?data.pins:typeof data.pin==='string'?data.pin:null;
 if(result.networkError||result.timedOut)return {state:'pending',reference,status:status||'network_ambiguous',message,token:null,pins:null};
 if(!result.ok){const definitive=result.status>=400&&result.status<500;return {state:definitive?'failed':'pending',reference,status:status||'http_'+result.status,message,token:null,pins:null};}
 if(['successful','success','completed'].includes(status))return {state:'succeeded',reference,status,message,token,pins};
 if(['failed','error','reversed'].includes(status))return {state:'failed',reference,status,message,token:null,pins:null};
 return {state:'pending',reference,status:status||'processing',message,token:null,pins:null};
}

export async function handleD1VtuRoutes(request:Request,env:WorkerApiEnv,db:D1Database,deps:Deps):Promise<Response|null>{
 const url=new URL(request.url),path=url.pathname,method=request.method.toUpperCase();
 if(!path.startsWith('/api/customer/vtu/'))return null;
 const user=await deps.getAuthenticatedUser(request,db);
 if(!user)return deps.json({error:'Authentication required.'},401);
 if(user.accountStatus!=='active')return deps.json({error:'Account is not active.'},403);

 if(method==='GET'&&path==='/api/customer/vtu/catalog'){
  const token=(env.MEGADATA4U_API_TOKEN||'').trim();
  if(!token)return deps.json({ok:false,configured:false,error:'VTU services are temporarily unavailable.'},503);
  const [catalog,pricing]=await Promise.all([fetchCatalog(env,url.searchParams.get('refresh')==='1'),loadPricing(db)]);
  if(!catalog.ok||!catalog.data)return deps.json({ok:false,error:'Service is temporarily busy. Please try again in a few minutes.'},502);
  const applyData=(network:'MTN'|'AIRTEL'|'GLO'|'9MOBILE',plans:DataPlan[])=>plans.map(p=>{const kobo=dataPrice(pricing,network,p.id,p.priceKobo);return {...p,priceKobo:kobo,priceNaira:kobo/100};});
  const applyCable=(network:'GOTV'|'DSTV'|'STARTIMES',plans:CablePlan[])=>plans.map(p=>{const kobo=cablePrice(pricing,network,p.id,p.priceKobo);return {...p,priceKobo:kobo,priceNaira:kobo/100};});
  return deps.json({ok:true,hasPin:user.hasTransactionPin,networks:[{code:'MTN',id:NETWORKS.MTN},{code:'AIRTEL',id:NETWORKS.AIRTEL},{code:'GLO',id:NETWORKS.GLO},{code:'9MOBILE',id:NETWORKS['9MOBILE']}],
   cableProviders:[{code:'GOTV',id:CABLES.GOTV,label:'GOtv'},{code:'DSTV',id:CABLES.DSTV,label:'DStv'},{code:'STARTIME',id:CABLES.STARTIME,label:'Startimes'}],discos:DISCOS,
   dataPlans:{MTN:applyData('MTN',catalog.data.dataPlans.MTN),AIRTEL:applyData('AIRTEL',catalog.data.dataPlans.AIRTEL),GLO:applyData('GLO',catalog.data.dataPlans.GLO),'9MOBILE':applyData('9MOBILE',catalog.data.dataPlans['9MOBILE'])},
   cablePlans:{GOTV:applyCable('GOTV',catalog.data.cablePlans.GOTV),DSTV:applyCable('DSTV',catalog.data.cablePlans.DSTV),STARTIMES:applyCable('STARTIMES',catalog.data.cablePlans.STARTIMES)},
   examPrices:{},airtimePercentages:catalog.data.airtimePercentages,pricingRules:{airtimePercent:pricing.airtimePercent,electricityFeeKobo:pricing.electricityFeeKobo}});
 }
 if(method==='GET'&&path==='/api/customer/vtu/validate-iuc'){
  const cable=String(url.searchParams.get('cablename')||'').toUpperCase(),smart=String(url.searchParams.get('smartCardNumber')||'');
  if(!Object.prototype.hasOwnProperty.call(CABLES,cable)||!/^\d{6,20}$/.test(smart))return deps.json({ok:false,error:'Enter a valid smart card / IUC number and cable provider.'},400);
  const result=await callProvider(env,'/api/validateiuc/','GET',{smart_card_number:smart,cablename:cable});
  if(!result.ok||!result.data)return deps.json({ok:false,error:'Service is temporarily busy. Please try again in a few seconds.'},502);
  const invalid=Boolean(result.data.invalid),name=typeof result.data.name==='string'?result.data.name.trim():'';
  return deps.json({ok:!invalid&&Boolean(name),valid:!invalid&&Boolean(name),customerName:name||null,error:invalid?'Invalid smart card / IUC number for the selected provider.':null});
 }
 if(method==='GET'&&path==='/api/customer/vtu/validate-meter'){
  const discoId=Number(url.searchParams.get('discoId')),meter=String(url.searchParams.get('meterNumber')||''),type=String(url.searchParams.get('meterType')||'').toUpperCase();
  const disco=DISCOS.find(d=>d.id===discoId);
  if(!disco||!/^\d{6,20}$/.test(meter)||!['PREPAID','POSTPAID'].includes(type))return deps.json({ok:false,error:'Enter a valid meter number, distribution company and meter type.'},400);
  const result=await callProvider(env,'/api/validatemeter/','GET',{meternumber:meter,disconame:disco.name,mtype:type});
  if(!result.ok||!result.data)return deps.json({ok:false,error:'Service is temporarily busy. Please try again in a few seconds.'},502);
  const invalid=Boolean(result.data.invalid),name=typeof result.data.name==='string'?result.data.name.trim():'',address=typeof result.data.address==='string'?result.data.address.trim():'';
  return deps.json({ok:!invalid&&Boolean(name),valid:!invalid&&Boolean(name),customerName:name||null,address:address||null,error:invalid?'Invalid meter number for the selected DisCo.':null});
 }
 if(method==='GET'&&path==='/api/customer/vtu/history'){
  const rows=await db.prepare("SELECT id,reference,type,category,amount_kobo,status,description,metadata_json,created_at FROM wallet_transactions WHERE user_id=? AND category IN ('vtu_purchase','vtu_refund') ORDER BY created_at DESC LIMIT 40").bind(user.id).all<Record<string,unknown>>();
  return deps.json({ok:true,orders:rows.results.map(row=>({id:Number(row.id),reference:String(row.reference),type:String(row.type),category:String(row.category),amountKobo:Number(row.amount_kobo),status:String(row.status),description:String(row.description),metadataJson:publicMetadata(row.metadata_json,env),createdAt:String(row.created_at)}))});
 }
 if(method==='POST'&&path==='/api/customer/vtu/purchase'){
  const ip=request.headers.get('cf-connecting-ip')||'unknown';
  if(!(await consumeLimit(db,'vtu:ip:'+sha256Hex(ip),30,60000))||!(await consumeLimit(db,'vtu:user:'+user.id,30,60000)))return deps.json({error:'Too many purchase attempts right now. Please wait a minute and try again.'},429);
  if(!(await consumeLimit(db,'vtu-pin:user:'+user.id,10,5*60*1000)))return deps.json({error:'Too many incorrect Transaction PIN attempts. Please wait 5 minutes before trying again.'},429);
  const body=parse<Record<string,unknown>>(await request.text().catch(()=>''),{});
  const valid=validateInput(body);if(!valid.ok)return deps.json({error:valid.error,charged:false},400);
  const input=valid.value,type=String(input.serviceType),idem=String(input.idempotencyKey),pin=String(input.transactionPin);
  if(type==='exam')return deps.json({error:'Result Checker PINs are coming soon while the provider API contract is being confirmed.',code:'SERVICE_COMING_SOON',charged:false},503);
  const debitKey='vtu:'+user.id+':'+idem;
  const existing=await db.prepare('SELECT reference,status,amount_kobo,description,metadata_json FROM wallet_transactions WHERE user_id=? AND idempotency_key=? LIMIT 1').bind(user.id,debitKey).first<Record<string,unknown>>();
  if(existing){
   const duplicateMetadata=publicMetadata(existing.metadata_json,env);
   return deps.json({ok:existing.status==='completed',duplicate:true,status:String(existing.status),reference:String(existing.reference),amountKobo:Number(existing.amount_kobo),description:String(existing.description),metadata:duplicateMetadata,token:typeof duplicateMetadata.token==='string'?duplicateMetadata.token:null,pins:typeof duplicateMetadata.pins==='string'?duplicateMetadata.pins:null,message:'This request was already submitted.'});
  }
  const pinRow=await db.prepare('SELECT transaction_pin_hash FROM users WHERE id=? LIMIT 1').bind(user.id).first<{transaction_pin_hash:string|null}>();
  if(!pinRow?.transaction_pin_hash)return deps.json({error:'Please set your 4-digit Transaction PIN in Account & PIN before making VTU purchases.',code:'PIN_NOT_SET'},403);
  if(!(await verifyScryptPassword(pin,pinRow.transaction_pin_hash)))return deps.json({error:'Incorrect 4-digit Transaction PIN.'},401);
  const pricing=await loadPricing(db);
  let charge=0,description='',endpoint='',providerPayload:Record<string,unknown>={},meta:Record<string,unknown>={provider:'megadata4u',serviceType:type};
  if(type==='airtime'){
   const amount=Number(input.amountNaira),network=String(input.network),phone=String(input.phone);
   charge=airtimePrice(pricing,amount);endpoint='/api/topup/';
   providerPayload={network:NETWORKS[network as keyof typeof NETWORKS],amount,mobile_number:phone,Ported_number:true,airtime_type:'VTU'};
   description=network+' Airtime ₦'+amount.toLocaleString('en-NG')+' ('+mask(phone)+')';meta={...meta,network,recipient:mask(phone),amountNaira:amount};
  }else if(type==='data'){
   const network=String(input.network),phone=String(input.phone),planId=Number(input.planId);
   const cat=await fetchCatalog(env,false);if(!cat.ok||!cat.data)return deps.json({error:'Service is temporarily busy. Please try again in a few minutes.'},502);
   const plan=cat.data.dataPlans[network]?.find(p=>p.id===planId);if(!plan)return deps.json({error:'Selected data plan is no longer available. Refresh the plan list and try again.'},400);
   charge=dataPrice(pricing,network,plan.id,plan.priceKobo);endpoint='/api/data/';providerPayload={network:NETWORKS[network as keyof typeof NETWORKS],mobile_number:phone,plan:plan.id,Ported_number:true};
   description=network+' Data '+plan.plan+' '+plan.plan_type+' ('+mask(phone)+')';meta={...meta,network,planId:plan.id,planName:(plan.plan+' '+plan.plan_type).trim(),validity:plan.month_validate,recipient:mask(phone)};
  }else if(type==='cable'){
   const cable=String(input.cablename),planId=Number(input.planId),smart=String(input.smartCardNumber);
   const cat=await fetchCatalog(env,false);if(!cat.ok||!cat.data)return deps.json({error:'Service is temporarily busy. Please try again in a few minutes.'},502);
   const bucket=cable==='GOTV'?cat.data.cablePlans.GOTV:cable==='DSTV'?cat.data.cablePlans.DSTV:cat.data.cablePlans.STARTIMES;
   const plan=bucket.find(p=>p.id===planId);if(!plan)return deps.json({error:'Selected cable package is no longer available. Refresh and try again.'},400);
   charge=cablePrice(pricing,cable,plan.id,plan.priceKobo);endpoint='/api/cablesub/';providerPayload={cablename:CABLES[cable as keyof typeof CABLES],cableplan:plan.id,smart_card_number:smart};
   description=cable+' '+plan.package+' ('+mask(smart)+')';meta={...meta,cablename:cable,planId:plan.id,packageName:plan.package,recipient:mask(smart)};
  }else if(type==='electricity'){
   const disco=DISCOS.find(d=>d.id===Number(input.discoId));if(!disco)return deps.json({error:'Unsupported electricity distribution company.'},400);
   const amount=Number(input.amountNaira),meter=String(input.meterNumber),meterType=String(input.meterType);
   charge=electricityPrice(pricing,amount);endpoint='/api/billpayment/';providerPayload={disco_name:disco.id,amount,meter_number:meter,MeterType:meterType};
   description=disco.name+' '+meterType+' ₦'+amount.toLocaleString('en-NG')+' ('+mask(meter)+')';meta={...meta,discoName:disco.name,meterType,recipient:mask(meter),amountNaira:amount,serviceFeeKobo:pricing.electricityFeeKobo};
  }else return deps.json({error:'Unsupported VTU service type.',charged:false},400);
  if(!Number.isInteger(charge)||charge<=0||charge>100000000)return deps.json({error:'Calculated purchase amount is invalid.',charged:false},400);
  const wallet=await db.prepare('SELECT id,balance_kobo,total_spent_kobo FROM wallets WHERE user_id=? LIMIT 1').bind(user.id).first<{id:number;balance_kobo:number;total_spent_kobo:number}>();
  if(!wallet)return deps.json({error:'Wallet not found.'},404);
  const orderRef=generateReference('WAL'),now=new Date().toISOString(),after=Number(wallet.balance_kobo)-charge;
  if(after<0)return deps.json({error:'Insufficient wallet balance. This order costs ₦'+(charge/100).toLocaleString('en-NG',{minimumFractionDigits:2})+', and your balance is ₦'+(Number(wallet.balance_kobo)/100).toLocaleString('en-NG',{minimumFractionDigits:2})+'.'},402);
  const reserve=await db.batch([
   db.prepare('UPDATE wallets SET balance_kobo=?,total_spent_kobo=total_spent_kobo+?,version=version+1,updated_at=? WHERE id=? AND balance_kobo=? AND balance_kobo>=? AND NOT EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)').bind(after,charge,now,wallet.id,wallet.balance_kobo,charge,debitKey),
   db.prepare("INSERT INTO wallet_transactions(wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at) SELECT ?,?,?,?,'debit','vtu_purchase',?,?,?,?,?,?,? WHERE changes()>0").bind(wallet.id,user.id,orderRef,debitKey,charge,wallet.balance_kobo,after,'pending',description,JSON.stringify(meta),now),
  ]);
  if(Number(reserve[0]?.meta.changes||0)!==1||Number(reserve[1]?.meta.changes||0)!==1)return deps.json({error:'Wallet balance changed while submitting. Refresh your wallet and try again.',charged:false},409);
  const provider=await callProvider(env,endpoint,'POST',undefined,providerPayload);
  const outcome=providerOutcome(provider);
  if(outcome.state==='failed'&&/insufficient|low balance|not enough balance|low funds/i.test(outcome.message||''))await notifyLowProviderBalance(db,env,null,true);
  const sensitive=outcome.state==='succeeded'&&(outcome.token||outcome.pins)?encryptSecretValue(JSON.stringify({token:outcome.token,pins:outcome.pins}),env.ENCRYPTION_KEY):null;
  const finalMeta={...meta,providerReference:outcome.reference,providerStatus:outcome.status,providerMessage:safeCustomerMessage(outcome.message,outcome.state),...(sensitive?{sensitiveResultEncrypted:sensitive}:{})};
  if(outcome.state==='succeeded'){
   await db.prepare("UPDATE wallet_transactions SET status='completed',metadata_json=? WHERE idempotency_key=? AND status='pending'").bind(JSON.stringify(finalMeta),debitKey).run();
   return deps.json({ok:true,status:'completed',reference:orderRef,providerReference:outcome.reference,amountKobo:charge,balanceKobo:after,description,token:outcome.token||null,pins:outcome.pins||null,message:safeCustomerMessage(outcome.message,'succeeded')});
  }
  if(outcome.state==='failed'){
   const refundKey='vtu-refund:'+user.id+':'+idem;
   const current=await db.prepare('SELECT balance_kobo FROM wallets WHERE id=?').bind(wallet.id).first<{balance_kobo:number}>();
   const before=Number(current?.balance_kobo||0),afterRefund=before+charge;
   const refund=await db.batch([
    db.prepare('UPDATE wallets SET balance_kobo=?,total_spent_kobo=MAX(0,total_spent_kobo-?),version=version+1,updated_at=? WHERE id=? AND balance_kobo=? AND EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=? AND status=\'pending\') AND NOT EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)').bind(afterRefund,charge,new Date().toISOString(),wallet.id,before,debitKey,refundKey),
    db.prepare("UPDATE wallet_transactions SET status='failed',metadata_json=? WHERE idempotency_key=? AND status='pending' AND changes()>0").bind(JSON.stringify(finalMeta),debitKey),
    db.prepare("INSERT INTO wallet_transactions(wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at) SELECT ?,?,?,?,'refund','vtu_refund',?,?,?,'completed',?,?,? FROM wallets WHERE id=? AND changes()>0").bind(wallet.id,user.id,generateReference('REF'),refundKey,charge,before,afterRefund,'Refund: '+description+' ('+orderRef+')',JSON.stringify({...meta,originalReference:orderRef}),new Date().toISOString(),wallet.id),
   ]);
   const refunded=Number(refund[0]?.meta.changes||0)===1&&Number(refund[2]?.meta.changes||0)===1;
   return deps.json({ok:false,status:'failed',refunded,reference:orderRef,balanceKobo:refunded?afterRefund:before,error:safeCustomerMessage(outcome.message,'failed')},502);
  }
  await db.prepare("UPDATE wallet_transactions SET status='pending',metadata_json=? WHERE idempotency_key=? AND status='pending'").bind(JSON.stringify(finalMeta),debitKey).run();
  return deps.json({ok:true,status:'pending',reference:orderRef,providerReference:outcome.reference,amountKobo:charge,balanceKobo:after,description,message:safeCustomerMessage(outcome.message,'pending')},202);
 }
 return deps.json({error:'Not found.'},404);
}
