import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue, encryptSecretValue, generateReference, verifyScryptPassword } from './d1Crypto.ts';

type Json = (data: unknown, status?: number) => Response;
type Deps = { json: Json; getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null> };
const MAX_FILE_BYTES = 900 * 1024;
const MAX_TOTAL_BYTES = 900 * 1024;
const ALLOWED = new Set(['application/pdf','image/jpeg','image/png','image/webp']);
const TYPES = new Set(['name','phone','dob','address']);

function cleanText(v: unknown, max = 300): string { return String(v ?? '').trim().slice(0,max); }
function validFile(raw: unknown): { file?: Record<string, unknown>; size: number; error?: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { size:0,error:'Invalid supporting document.' };
  const x=raw as Record<string,unknown>;
  const fileName=cleanText(x.fileName,120).replace(/[/\\]/g,'_').replace(/[^a-zA-Z0-9._ -]/g,'');
  const mime=cleanText(x.mimeType,80).toLowerCase();
  const data=String(x.dataBase64||'').replace(/^data:[^,]*;base64,/i,'');
  if(!fileName||!ALLOWED.has(mime)||!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return {size:0,error:'Upload a PDF, JPG, PNG or WEBP document.'};
  let bytes:Uint8Array;
  try { bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0)); } catch { return {size:0,error:'Document encoding is invalid.'}; }
  if(bytes.length===0||bytes.length>MAX_FILE_BYTES) return {size:0,error:'Each document must be 900 KB or smaller.'};
  const magic = mime==='application/pdf' ? String.fromCharCode(...bytes.slice(0,5))==='%PDF-'
    : mime==='image/jpeg' ? bytes[0]===255&&bytes[1]===216&&bytes[2]===255
    : mime==='image/png' ? bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71
    : String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if(!magic) return {size:0,error:'Document content does not match its file type.'};
  return {size:bytes.length,file:{fileName,mimeType:mime,sizeBytes:bytes.length,dataBase64:data}};
}
function parseBody(raw: string): Record<string,unknown> { try { const x=JSON.parse(raw); return x&&typeof x==='object'&&!Array.isArray(x)?x:{}; } catch { return {}; } }
function isAdmin(user: SessionUser): boolean { return Boolean(user.admin && (user.admin.permissions.includes('verifications:read') || user.admin.permissions.includes('verifications:manage') || user.admin.roleName==='Super Admin')); }

export async function handleD1BvnRequestRoutes(request: Request, env: WorkerApiEnv, db: D1Database, deps: Deps): Promise<Response|null> {
  const url=new URL(request.url), path=url.pathname, method=request.method.toUpperCase();
  if(path==='/api/customer/bvn-requests'||path==='/api/admin/bvn-requests'||path.startsWith('/api/admin/bvn-requests/')) {
    try {
      const ready=await db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='bvn_manual_requests'").first<{count:number}>();
      if(Number(ready?.count||0)!==1) return deps.json({error:'Manual BVN requests are not activated yet. No request was submitted or charged.',code:'BVN_MANUAL_SCHEMA_PENDING'},503);
      const columns=await db.prepare("PRAGMA table_info(bvn_manual_requests)").all<{name:string}>();
      const names=new Set(columns.results.map(x=>x.name));
      if(!names.has('amount_charged_kobo')||!names.has('wallet_transaction_id')) return deps.json({error:'BVN wallet billing is being activated. No request was submitted or charged.',code:'BVN_BILLING_MIGRATION_PENDING'},503);
    } catch { return deps.json({error:'Manual BVN requests are temporarily unavailable. No request was submitted or charged.',code:'BVN_MANUAL_SCHEMA_UNAVAILABLE'},503); }
  }
  if(method==='GET'&&path==='/api/customer/bvn-request-prices'){
    const user=await deps.getAuthenticatedUser(request,db);
    if(!user)return deps.json({error:'Authentication required.'},401);
    const rows=await db.prepare("SELECT code,price_kobo FROM verification_services WHERE code IN ('bvn_retrieval','bvn_modification')").all<{code:string;price_kobo:number}>();
    const prices=new Map(rows.results.map(x=>[x.code,Number(x.price_kobo)]));
    const retrievalKobo=prices.get('bvn_retrieval')||0, modificationKobo=prices.get('bvn_modification')||0;
    if(!Number.isSafeInteger(retrievalKobo)||retrievalKobo<=0||!Number.isSafeInteger(modificationKobo)||modificationKobo<=0)return deps.json({error:'BVN request pricing is not configured. Please contact support.'},503);
    return deps.json({retrievalKobo,modificationKobo});
  }
  if(method==='POST'&&path==='/api/customer/bvn-requests'){
    const user=await deps.getAuthenticatedUser(request,db);
    if(!user) return deps.json({error:'Authentication required.'},401);
    if(user.accountStatus!=='active') return deps.json({error:'Account is not active.'},403);
    if(!env.ENCRYPTION_KEY) return deps.json({error:'Secure request storage is not configured.'},503);
    const body=parseBody(await request.text());
    const kind=cleanText(body.kind,30);
    if(!['retrieval','modification'].includes(kind)) return deps.json({error:'Select BVN Retrieval or BVN Modification.'},400);
    if(body.consentAccepted!==true) return deps.json({error:'Confirm that you are authorised to submit this request.'},400);
    const pin=String(body.transactionPin||'');
    if(!/^\d{4}$/.test(pin)) return deps.json({error:'Enter your four-digit transaction PIN.'},400);
    const pinRow=await db.prepare("SELECT transaction_pin_hash FROM users WHERE id=? AND account_status='active' LIMIT 1").bind(user.id).first<{transaction_pin_hash:string|null}>();
    if(!pinRow?.transaction_pin_hash||!(await verifyScryptPassword(pin,pinRow.transaction_pin_hash))) return deps.json({error:'Incorrect transaction PIN.'},401);
    const fields=body.fields&&typeof body.fields==='object'&&!Array.isArray(body.fields)?body.fields as Record<string,unknown>:{};
    const safe:Record<string,string>={};
    for(const [k,v] of Object.entries(fields)) safe[k.replace(/[^a-zA-Z0-9_]/g,'').slice(0,50)]=cleanText(v,300);
    if(kind==='retrieval'){
      if(!safe.firstName||!safe.lastName||!/^0\d{10}$/.test(safe.phoneNumber||'')) return deps.json({error:'Enter first name, last name and a valid 11-digit Nigerian phone number.'},400);
    } else {
      if(!/^\d{11}$/.test(safe.bvn||'')||!/^\d{11}$/.test(safe.nin||'')) return deps.json({error:'Enter a valid 11-digit BVN and NIN.'},400);
      const selected=Array.isArray(body.modificationTypes)?body.modificationTypes.map(x=>cleanText(x,30)).filter(x=>TYPES.has(x)):[];
      if(!selected.length) return deps.json({error:'Select at least one modification type.'},400);
      if(selected.includes('name')&&(!safe.currentFirstName||!safe.currentLastName||!safe.newFirstName||!safe.newLastName)) return deps.json({error:'Enter the old and new first and last names.'},400);
      if(selected.includes('phone')&&(!safe.currentFirstName||!safe.currentLastName||!safe.newFirstName||!safe.newLastName||!safe.oldPhoneNumber||!safe.newPhoneNumber)) return deps.json({error:'Enter the old and new names and phone numbers.'},400);
      if(selected.includes('dob')&&(!safe.currentFirstName||!safe.currentLastName||!safe.newFirstName||!safe.newLastName||!safe.oldDateOfBirth||!safe.newDateOfBirth)) return deps.json({error:'Enter the old and new names and dates of birth.'},400);
      if(selected.includes('address')&&(!safe.addressLine1||!safe.city||!safe.state)) return deps.json({error:'Enter address line 1, town/city and state.'},400);
      if(!['Agency','First Bank'].includes(cleanText(body.enrollmentType,40))) return deps.json({error:'Select a valid enrollment type.'},400);
      if(body.enrollmentTypeConfirmed!==true) return deps.json({error:'Confirm your selected enrollment type.'},400);
      safe.modificationTypes=selected.join(',');
      safe.enrollmentType=cleanText(body.enrollmentType,40);
    }
    const rawFiles=Array.isArray(body.attachments)?body.attachments:[];
    if(rawFiles.length>5) return deps.json({error:'You can upload up to five supporting documents.'},400);
    const files:Record<string,unknown>[]=[]; let total=0;
    for(const raw of rawFiles){const checked=validFile(raw);if(checked.error)return deps.json({error:checked.error},400);total+=checked.size;if(total>MAX_TOTAL_BYTES)return deps.json({error:'Combined supporting documents cannot exceed 900 KB.'},400);files.push(checked.file!);}
    const idem=cleanText(body.idempotencyKey,120);
    if(idem.length<8) return deps.json({error:'Request reference token is invalid. Please retry.'},400);
    const duplicate=await db.prepare('SELECT reference,status FROM bvn_manual_requests WHERE user_id=? AND idempotency_key=? LIMIT 1').bind(user.id,idem).first<{reference:string;status:string}>();
    if(duplicate)return deps.json({ok:true,duplicate:true,reference:duplicate.reference,status:duplicate.status,message:'This request was already submitted.'});
    const serviceCode=kind==='retrieval'?'bvn_retrieval':'bvn_modification';
    const service=await db.prepare('SELECT id,name,price_kobo FROM verification_services WHERE code=? LIMIT 1').bind(serviceCode).first<{id:number;name:string;price_kobo:number}>();
    const priceKobo=Number(service?.price_kobo);
    if(!service||!Number.isSafeInteger(priceKobo)||priceKobo<=0||priceKobo>100_000_000)return deps.json({error:'This BVN request price is not configured. No charge was made.'},503);
    const wallet=await db.prepare('SELECT id,balance_kobo FROM wallets WHERE user_id=? LIMIT 1').bind(user.id).first<{id:number;balance_kobo:number}>();
    if(!wallet)return deps.json({error:'Wallet not found. Please contact support. No charge was made.'},409);
    if(Number(wallet.balance_kobo)<priceKobo)return deps.json({error:'Insufficient wallet balance. No request was submitted or charged.',requiredKobo:priceKobo,balanceKobo:Number(wallet.balance_kobo)},402);
    const reference=generateReference('VER');
    const encrypted=encryptSecretValue(JSON.stringify({fields:safe,modificationTypes:kind==='modification'?safe.modificationTypes.split(','):[],attachments:files,resultFiles:[],adminNote:'',rejectionReason:''}),env.ENCRYPTION_KEY);
    if(!encrypted)return deps.json({error:'Unable to securely store this request. No charge was made.'},503);
    const now=new Date().toISOString();
    const ledgerKey='bvnmanual:'+String(user.id)+':'+idem;
    await db.batch([
      db.prepare(`UPDATE wallets SET balance_kobo=balance_kobo-?,total_spent_kobo=total_spent_kobo+?,version=version+1,updated_at=? WHERE id=? AND balance_kobo>=? AND NOT EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)`).bind(priceKobo,priceKobo,now,wallet.id,priceKobo,ledgerKey),
      db.prepare(`INSERT INTO wallet_transactions (wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at) SELECT ?,?,?,?,'debit','bvn_manual_request',?,balance_kobo+?,balance_kobo,'completed',?,?,? FROM wallets WHERE id=? AND changes()>0`).bind(wallet.id,user.id,generateReference('WAL'),ledgerKey,priceKobo,priceKobo,'BVN '+(kind==='retrieval'?'Retrieval':'Modification')+' request '+reference,JSON.stringify({bvnRequestReference:reference,kind,serviceCode,priceSnapshotKobo:priceKobo}),now,wallet.id),
      db.prepare(`INSERT INTO bvn_manual_requests (user_id,reference,kind,idempotency_key,request_data_encrypted,status,customer_consent,amount_charged_kobo,wallet_transaction_id,created_at,updated_at) SELECT ?,?,?,?,?,'pending',1,?,(SELECT id FROM wallet_transactions WHERE idempotency_key=?),?,? WHERE EXISTS(SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)`).bind(user.id,reference,kind,idem,encrypted,priceKobo,ledgerKey,now,now,ledgerKey)
    ]);
    const saved=await db.prepare('SELECT reference FROM bvn_manual_requests WHERE reference=? AND user_id=?').bind(reference,user.id).first<{reference:string}>();
    if(!saved)return deps.json({error:'Your wallet balance was insufficient or the request could not be recorded. No debit was completed.'},402);
    const admins=await db.prepare('SELECT user_id FROM admins WHERE is_active=1').all<{user_id:number}>();
    if(admins.results.length) await db.batch(admins.results.map(a=>db.prepare('INSERT INTO notifications (user_id,title,message,type,is_read,created_at) VALUES (?,?,?,?,0,?)').bind(a.user_id,'New BVN '+kind+' request',reference+' is waiting for admin review.','verification',now)));
    const balanceAfter=await db.prepare('SELECT balance_kobo FROM wallets WHERE id=?').bind(wallet.id).first<{balance_kobo:number}>();
    return deps.json({ok:true,reference,status:'pending',charged:true,amountChargedKobo:priceKobo,balanceAfterKobo:Number(balanceAfter?.balance_kobo||0),message:'Your BVN request has been submitted to VerifyPlus for admin review. Your wallet has been charged. No provider request has been sent yet.'},201);
  }
  if(method==='GET'&&path==='/api/customer/bvn-requests'){
    const user=await deps.getAuthenticatedUser(request,db);if(!user)return deps.json({error:'Authentication required.'},401);
    const rows=await db.prepare('SELECT reference,kind,status,admin_note,rejection_reason,created_at,updated_at FROM bvn_manual_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 100').bind(user.id).all<Record<string,unknown>>();
    return deps.json({ok:true,requests:rows.results});
  }
  if(path==='/api/admin/bvn-requests'||path.startsWith('/api/admin/bvn-requests/')){
    const user=await deps.getAuthenticatedUser(request,db);if(!user)return deps.json({error:'Authentication required.'},401);if(!isAdmin(user))return deps.json({error:'Administrator permission required.'},403);
    if(method==='GET'&&path==='/api/admin/bvn-requests'){
      const rows=await db.prepare('SELECT r.reference,r.user_id,r.kind,r.status,r.admin_note,r.rejection_reason,r.created_at,r.updated_at,u.full_name,u.email FROM bvn_manual_requests r JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 250').all<Record<string,unknown>>();
      const out=[];
      for(const row of rows.results){const decoded=decryptSecretValue(String((await db.prepare('SELECT request_data_encrypted FROM bvn_manual_requests WHERE reference=?').bind(row.reference).first<{request_data_encrypted:string}>())?.request_data_encrypted||''),env.ENCRYPTION_KEY);let data:Record<string,unknown>={};try{data=JSON.parse(decoded||'{}')}catch{};const fields=data.fields&&typeof data.fields==='object'?data.fields as Record<string,unknown>:{};out.push({...row,fields,modificationTypes:data.modificationTypes||[],documents:Array.isArray(data.attachments)?data.attachments.map((f:Record<string,unknown>,index:number)=>({index,fileName:f.fileName,mimeType:f.mimeType,sizeBytes:f.sizeBytes})):[]});}
      return deps.json({ok:true,requests:out});
    }
    const match=path.match(/^\/api\/admin\/bvn-requests\/([^/]+)(?:\/(document|result))?$/);
    if(!match)return deps.json({error:'Route not found.'},404);
    const reference=decodeURIComponent(match[1]);const action=match[2];
    const row=await db.prepare('SELECT request_data_encrypted,status FROM bvn_manual_requests WHERE reference=? LIMIT 1').bind(reference).first<{request_data_encrypted:string;status:string}>();
    if(!row)return deps.json({error:'BVN request not found.'},404);
    const plain=decryptSecretValue(row.request_data_encrypted,env.ENCRYPTION_KEY);let data:Record<string,unknown>={};try{data=JSON.parse(plain||'{}')}catch{return deps.json({error:'Request document data is unavailable.'},500);}
    if(method==='GET'&&action==='document'){
      const index=Number(url.searchParams.get('index')||0);const files=Array.isArray(data.attachments)?data.attachments as Record<string,unknown>[]:[];
      const file=files[index];if(!file)return deps.json({error:'Document not found.'},404);
      return deps.json({ok:true,fileName:file.fileName,mimeType:file.mimeType,dataBase64:file.dataBase64});
    }
    if(method==='PATCH'&&!action){
      const body=parseBody(await request.text());const status=cleanText(body.status,30);
      if(!['pending','processing','successful','rejected'].includes(status))return deps.json({error:'Select a valid request status.'},400);
      const note=cleanText(body.adminNote,1000),reason=cleanText(body.rejectionReason,500);
      if(status==='rejected'&&!reason)return deps.json({error:'A rejection reason is required.'},400);
      data.adminNote=note;data.rejectionReason=status==='rejected'?reason:'';
      const updated=encryptSecretValue(JSON.stringify(data),env.ENCRYPTION_KEY);if(!updated)return deps.json({error:'Unable to secure request update.'},503);
      const now=new Date().toISOString();
      await db.prepare('UPDATE bvn_manual_requests SET request_data_encrypted=?,status=?,admin_note=?,rejection_reason=?,updated_at=?,updated_by_admin_id=? WHERE reference=?').bind(updated,status,note,reason,now,user.admin?.adminId||null,reference).run();
      await db.prepare('INSERT INTO audit_logs (admin_id,action,entity_type,entity_id,details_json,created_at) VALUES (?,?,?,?,?,?)').bind(user.admin?.adminId||null,'bvn.manual_request.status_updated','bvn_manual_request',reference,JSON.stringify({status,hasAdminNote:Boolean(note),hasRejectionReason:Boolean(reason)}),now).run();
      const owner=await db.prepare('SELECT user_id FROM bvn_manual_requests WHERE reference=?').bind(reference).first<{user_id:number}>();
      if(owner) await db.prepare('INSERT INTO notifications (user_id,title,message,type,is_read,created_at) VALUES (?,?,?,?,0,?)').bind(owner.user_id,'BVN request update',note||('Your BVN request is now '+status+'.'),'verification',now).run();
      return deps.json({ok:true,reference,status,message:'BVN request status updated.'});
    }
    return deps.json({error:'Method not allowed.'},405);
  }
  return null;
}
