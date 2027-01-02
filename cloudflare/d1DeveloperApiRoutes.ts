import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue, sha256Hex } from './d1Crypto.ts';
import { handleD1VerificationSubmit } from './d1VerificationRoutes.ts';
import { createVerificationReceiptPdf } from './d1MegadataRoutes.ts';
import { isVerifyPlatformProvider, verifyPlatformMapping, VERIFYPLATFORM_LOOKUP_SERVICES } from './verifyplatformAdapter.ts';

type Json=(data:unknown,status?:number,headers?:Record<string,string>)=>Response;
type Deps={json:Json;getAuthenticatedUser:(request:Request,db:D1Database)=>Promise<SessionUser|null>};
type ApiOwner={user:SessionUser;keyId:number};

export function isSafeProviderOrigin(raw:string):boolean{
 try{
  const base=new URL(raw);
  const host=base.hostname.toLowerCase().replace(/^\[|\]$/g,'');
  const privateHost=host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal')||
   host==='0.0.0.0'||host==='127.0.0.1'||host==='::1'||host.includes(':')||
   /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.(18|19)\.|224\.|240\.)/.test(host);
  return base.protocol==='https:'&&!base.username&&!base.password&&!base.search&&!base.hash&&base.pathname==='/'&&!privateHost;
 }catch{return false;}
}

function parse<T>(raw:unknown,fallback:T):T{
 if(raw===null||raw===undefined)return fallback;
 if(typeof raw!=='string')return raw as T;
 try{return JSON.parse(raw) as T;}catch{return fallback;}
}
async function consumeLimit(db:D1Database,key:string,limit:number,windowMs:number):Promise<boolean>{
 const now=Date.now(),start=now-windowMs;
 const row=await db.prepare(`INSERT INTO auth_rate_limits(rate_key,window_started_at,request_count,updated_at) VALUES(?,?,1,?)
 ON CONFLICT(rate_key) DO UPDATE SET request_count=CASE WHEN auth_rate_limits.window_started_at<=? THEN 1 ELSE auth_rate_limits.request_count+1 END,
 window_started_at=CASE WHEN auth_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
 updated_at=excluded.updated_at RETURNING request_count`).bind(key,now,new Date(now).toISOString(),start,start).first<{request_count:number}>();
 return Boolean(row&&Number(row.request_count)<=limit);
}
async function authenticateApiKey(request:Request,db:D1Database):Promise<{owner:ApiOwner|null;response?:Response}>{
 const auth=request.headers.get('authorization')||'';
 const bearer=/^Bearer\s+/i.test(auth)?auth.replace(/^Bearer\s+/i,'').trim():'';
 const raw=bearer||(request.headers.get('x-api-key')||'').trim();
 if(!raw.startsWith('nt_live_'))return {owner:null,response:new Response(JSON.stringify({success:false,error:'Missing or invalid API key. Send Authorization: Bearer nt_live_... or X-API-Key header.'}),{status:401,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})};
 const row=await db.prepare(`SELECT k.id AS key_id,u.id,u.email,u.phone,u.full_name,u.company_name,u.profile_picture_data_url,u.account_role,u.account_status,u.email_verified,u.transaction_pin_hash,
 w.id AS wallet_id,w.currency,w.balance_kobo,w.total_funded_kobo,w.total_spent_kobo
 FROM customer_api_keys k JOIN users u ON u.id=k.user_id LEFT JOIN wallets w ON w.user_id=u.id
 WHERE k.key_hash=? AND k.is_active=1 LIMIT 1`).bind(sha256Hex(raw)).first<Record<string,unknown>>();
 if(!row)return {owner:null,response:new Response(JSON.stringify({success:false,error:'API key is invalid or revoked.'}),{status:401,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})};
 if(String(row.account_status)!=='active')return {owner:null,response:new Response(JSON.stringify({success:false,error:'Account associated with this API key is not active.'}),{status:403,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})};
 const user:SessionUser={
  id:Number(row.id),email:String(row.email),phone:String(row.phone||''),fullName:String(row.full_name||''),companyName:String(row.company_name||''),
  profilePictureDataUrl:row.profile_picture_data_url?String(row.profile_picture_data_url):null,accountRole:String(row.account_role),accountStatus:String(row.account_status),
  emailVerified:Boolean(Number(row.email_verified)),hasTransactionPin:Boolean(row.transaction_pin_hash),
  wallet:{id:Number(row.wallet_id||0),currency:String(row.currency||'NGN'),balanceKobo:Number(row.balance_kobo||0),totalFundedKobo:Number(row.total_funded_kobo||0),totalSpentKobo:Number(row.total_spent_kobo||0)},admin:null,
 };
 await db.prepare('UPDATE customer_api_keys SET last_used_at=? WHERE id=?').bind(new Date().toISOString(),Number(row.key_id)).run().catch(()=>{});
 return {owner:{user,keyId:Number(row.key_id)}};
}
function safeData(raw:unknown):Record<string,unknown>|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 return Object.fromEntries(Object.entries(raw as Record<string,unknown>).filter(([key])=>!['pdfBase64','slipBase64','photoBase64','slipUrl','pdfUrl','__settlementAmountKobo'].includes(key)));
}
async function writeApiLog(db:D1Database,input:{requestId:number|null;serviceCode:string;path:string;method:string;status:number;durationMs:number;environment:string;requestRedacted:unknown;responseRedacted:unknown;errorCode?:string|null}){
 await db.prepare(`INSERT INTO api_request_logs(request_id,service_code,endpoint_path,http_method,http_status,duration_ms,environment,request_redacted,response_redacted,error_code,created_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(input.requestId,input.serviceCode,input.path,input.method,input.status,input.durationMs,input.environment,
 JSON.stringify(input.requestRedacted),JSON.stringify(input.responseRedacted),input.errorCode||null,new Date().toISOString()).run().catch(()=>{});
}
function decodePdf(raw:unknown):Uint8Array|null{
 if(typeof raw!=='string'||raw.length>12000000)return null;
 const encoded=raw.replace(/^data:application\/pdf;base64,/i,'');
 if(!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))return null;
 try{const binary=atob(encoded);const bytes=Uint8Array.from(binary,ch=>ch.charCodeAt(0));
  if(bytes.length<8||bytes.length>8*1024*1024)return null;
  if(String.fromCharCode(...bytes.slice(0,5))!=='%PDF-')return null;
  return bytes;
 }catch{return null;}
}

export async function handleD1DeveloperApiRoutes(request:Request,env:WorkerApiEnv,db:D1Database,deps:Deps):Promise<Response|null>{
 const url=new URL(request.url),path=url.pathname,method=request.method.toUpperCase();
 if(!path.startsWith('/api/v1/'))return null;
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 const publicServices=method==='GET'&&path==='/api/v1/services';
 if(publicServices){
  if(!(await consumeLimit(db,'developer-api:public:'+sha256Hex(ip),60,60000)))return deps.json({success:false,error:'API rate limit exceeded. Slow down and retry.'},429);
  try{
   const [rows,cfg]=await Promise.all([
    db.prepare('SELECT id,code,name,category,description,price_kobo,is_enabled,is_refundable,input_fields_json,authorized_fields_json,sort_order,provider_operation FROM verification_services WHERE is_enabled=1 ORDER BY sort_order ASC,id ASC').all<Record<string,unknown>>(),
    db.prepare("SELECT provider_name,base_url,environment,api_key_encrypted,endpoint_mappings_json,is_enabled FROM provider_api_configurations WHERE provider_name = 'VerifyPlatform' LIMIT 1").first<Record<string,unknown>>(),
   ]);
   const providerName=String(cfg?.provider_name||'');
   const mappings=parse<Record<string,unknown>>(cfg?.endpoint_mappings_json,{});
   const envName=String(cfg?.environment||'').toLowerCase()==='live'?'live':'mock';
   const safeProviderOrigin=isSafeProviderOrigin(String(cfg?.base_url||''));
   const hasCredentials=isVerifyPlatformProvider(providerName)&&env.VERIFICATION_SUBMISSIONS_ENABLED==='true'&&Boolean(Number(cfg?.is_enabled))&&envName==='live'&&safeProviderOrigin&&Boolean(decryptSecretValue(cfg?.api_key_encrypted as string|undefined,env.ENCRYPTION_KEY));
   const instantCatalog=parse<{services?:Array<{service?:string;available?:boolean}>}>(mappings.__verifyplatform_catalog,{});
   const manualCatalog=parse<{services?:Array<{service?:string;available?:boolean}>}>(mappings.__verifyplatform_manual_catalog,{});
   const data=rows.results.map(r=>{
    const code=String(r.code);
    const route=verifyPlatformMapping(code);
    let accountAvailable=true;
    if(code.startsWith('vp_lookup_')){
      const lookup=code.slice('vp_lookup_'.length);
      accountAvailable=(VERIFYPLATFORM_LOOKUP_SERVICES as readonly string[]).includes(lookup)&&Boolean(instantCatalog.services?.some(item=>item.service===lookup&&item.available===true));
    } else if(code==='cac_verify') {
      accountAvailable=Boolean(instantCatalog.services?.some(item=>item.service==='cac_basic'&&item.available===true));
    } else if(['nin_modification','bvn_modification','cac_registration','nin_attestation','bvn_licence','self_service_modification','modification_after_delinking','bvn_crm'].includes(code)) {
      accountAvailable=Boolean(manualCatalog.services?.some(item=>item.service===code&&item.available===true));
    }
    return {code,name:String(r.name),category:String(r.category),description:String(r.description),priceNaira:Number(r.price_kobo)/100,
     inputFields:parse(r.input_fields_json,[]),isProviderReady:hasCredentials&&Boolean(route)&&accountAvailable};
   });
   return deps.json({success:true,environment:envName,data});
  }catch{return deps.json({success:false,error:'Unable to list services.'},500);}
 }
 const auth=await authenticateApiKey(request,db);
 if(!auth.owner)return auth.response||deps.json({success:false,error:'API key authentication failed.'},401);
 const owner=auth.owner;
 if(!(await consumeLimit(db,'developer-api:key:'+owner.keyId,60,60000))||!(await consumeLimit(db,'developer-api:ip:'+sha256Hex(ip),120,60000)))return deps.json({success:false,error:'API rate limit exceeded. Slow down and retry.'},429);

 if(method==='GET'&&path==='/api/v1/wallet/balance'){
  const result={currency:owner.user.wallet.currency,balanceKobo:owner.user.wallet.balanceKobo,balanceNaira:owner.user.wallet.balanceKobo/100};
  await writeApiLog(db,{requestId:null,serviceCode:'wallet_balance',path,method,status:200,durationMs:0,environment:'live',requestRedacted:{apiKeyId:owner.keyId},responseRedacted:{success:true}});
  return deps.json({success:true,data:result});
 }
 if(method==='POST'&&path==='/api/v1/verify'){
  const started=Date.now();
  let body:Record<string,unknown>;
  try{const parsed=await request.json();if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return deps.json({success:false,error:'Invalid verification payload.'},400);body=parsed as Record<string,unknown>;}
  catch{return deps.json({success:false,error:'Invalid verification payload.'},400);}
  const internalRequest=new Request(request.url,{method:'POST',headers:{'Content-Type':'application/json','cf-connecting-ip':ip},body:JSON.stringify(body)});
  const internal=await handleD1VerificationSubmit(internalRequest,env,db,{json:deps.json,getAuthenticatedUser:async()=>owner.user,allowApiKey:true});
  if(!internal)return deps.json({success:false,error:'Verification route is unavailable.'},503);
  const payload=parse<Record<string,unknown>>(await internal.text(),{});
  const reference=String(payload.reference||'');
  const requestRow=reference?await db.prepare('SELECT id,environment,service_id FROM verification_requests WHERE reference=? AND user_id=? LIMIT 1').bind(reference,owner.user.id).first<{id:number;environment:string;service_id:number}>():null;
  const service=typeof body.serviceCode==='string'?body.serviceCode:'unknown';
  const success=internal.status===200&&payload.status==='succeeded';
  const data=safeData(payload.authorizedData);
  await writeApiLog(db,{requestId:requestRow?.id??null,serviceCode:service,path,method,status:internal.status,durationMs:Date.now()-started,environment:String(payload.environment||requestRow?.environment||'live'),requestRedacted:{source:'developer_api_v1',serviceCode:service,reference:reference||null},responseRedacted:{status:payload.status||null,hasData:Boolean(data)},errorCode:typeof payload.code==='string'?payload.code:null});
  if(success)return deps.json({success:true,reference,status:'succeeded',environment:payload.environment||'live',isMockResult:Boolean(payload.isMockResult),slipDownloadUrl:'/api/v1/verifications/'+encodeURIComponent(reference)+'/slip',data});
  return deps.json({success:false,reference:reference||undefined,status:payload.status||'failed',error:payload.error||'Verification request could not be completed.'},internal.status);
 }
 const slipMatch=method==='GET'?path.match(/^\/api\/v1\/verifications\/([A-Za-z0-9_-]{4,80})\/slip$/):null;
 if(slipMatch){
  const row=await db.prepare(`SELECT vr.reference,vs.code AS service_code,vs.name AS service_name,vs.category AS service_category,vr.masked_identifier,vr.status,vr.environment,vr.amount_due_kobo,vr.amount_charged_kobo,vr.is_refundable,vr.created_at,vr.completed_at,res.authorized_data_encrypted,res.retention_expires_at
   FROM verification_requests vr JOIN verification_services vs ON vs.id=vr.service_id LEFT JOIN verification_results res ON res.request_id=vr.id
   WHERE vr.reference=? AND vr.user_id=? LIMIT 1`).bind(decodeURIComponent(slipMatch[1]),owner.user.id).first<Record<string,unknown>>();
  if(!row)return deps.json({success:false,error:'Reference not found.'},404);
  if(row.status==='succeeded'&&row.retention_expires_at&&Date.parse(String(row.retention_expires_at))<=Date.now())return deps.json({success:false,error:'This slip has expired past its retention window.'},410);
  let authorized:Record<string,unknown>|null=null;
  if(row.authorized_data_encrypted){const plain=decryptSecretValue(String(row.authorized_data_encrypted),env.ENCRYPTION_KEY);authorized=parse<Record<string,unknown>|null>(plain,null);}
  const providerPdf=decodePdf(authorized?.pdfBase64||authorized?.slipBase64);
  const filename='VerifyPlus-'+String(row.reference)+'-receipt.pdf';
  const pdf=providerPdf||await createVerificationReceiptPdf({reference:String(row.reference),serviceName:String(row.service_name),maskedIdentifier:String(row.masked_identifier),
   status:String(row.status),environment:String(row.environment),amountDueKobo:Number(row.amount_due_kobo||0),amountChargedKobo:Number(row.amount_charged_kobo||0),
   createdAt:String(row.created_at),completedAt:row.completed_at?String(row.completed_at):null,isRefundable:Boolean(Number(row.is_refundable))});
  const buffer=pdf.buffer.slice(pdf.byteOffset,pdf.byteOffset+pdf.byteLength) as ArrayBuffer;
  return new Response(buffer,{status:200,headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Document-Type':providerPdf?'provider-response-pdf':'platform-receipt'}});
 }
 const detailMatch=method==='GET'?path.match(/^\/api\/v1\/verifications\/([A-Za-z0-9_-]{4,80})$/):null;
 if(detailMatch){
  const row=await db.prepare(`SELECT vr.reference,vr.status,vr.environment,vr.masked_identifier,vs.code AS service_code,vr.provider_status,vr.created_at,vr.completed_at,res.authorized_data_encrypted,res.retention_expires_at
   FROM verification_requests vr JOIN verification_services vs ON vs.id=vr.service_id LEFT JOIN verification_results res ON res.request_id=vr.id
   WHERE vr.reference=? AND vr.user_id=? LIMIT 1`).bind(decodeURIComponent(detailMatch[1]),owner.user.id).first<Record<string,unknown>>();
  if(!row)return deps.json({success:false,error:'Reference not found.'},404);
  let data:Record<string,unknown>|null=null;
  const expiry=row.retention_expires_at?Date.parse(String(row.retention_expires_at)):Number.NaN;
  if(row.authorized_data_encrypted&&Number.isFinite(expiry)&&expiry>Date.now()){
   const plain=decryptSecretValue(String(row.authorized_data_encrypted),env.ENCRYPTION_KEY);data=safeData(parse(plain,null));
  }
  const reference=String(row.reference);
  return deps.json({success:true,reference,status:String(row.status),environment:String(row.environment),maskedIdentifier:String(row.masked_identifier),serviceCode:String(row.service_code),
   providerStatus:row.provider_status?String(row.provider_status):null,slipDownloadUrl:row.status==='succeeded'?'/api/v1/verifications/'+encodeURIComponent(reference)+'/slip':null,
   data,createdAt:String(row.created_at),completedAt:row.completed_at?String(row.completed_at):null});
 }
 return deps.json({success:false,error:'Developer API endpoint not found.'},404);
}
