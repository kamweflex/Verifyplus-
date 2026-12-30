import type { D1Database, SessionUser, WorkerApiEnv } from './d1Api.ts';
import { decryptSecretValue, encryptSecretValue, generateReference, hmacIdentifier, sha256Hex, verifyScryptPassword } from './d1Crypto.ts';

type Json = (data: unknown, status?: number, headers?: Record<string,string>) => Response;
type Deps = { json: Json; getAuthenticatedUser: (request: Request, db: D1Database) => Promise<SessionUser | null> };

const DEFAULTS: Record<string, { mode: string; label: string; price: number }> = {
  dob:{mode:'standard',label:'Change of Date of Birth',price:3330000},
  name:{mode:'standard',label:'Change of Name',price:550000},
  phone:{mode:'standard',label:'Change of Phone Number',price:550000},
  address:{mode:'standard',label:'Change of Address',price:550000},
  name_dob:{mode:'standard',label:'Change Name and DOB',price:3870000},
  dob_phone:{mode:'standard',label:'Change DOB and Phone Number',price:3870000},
  dob_address:{mode:'standard',label:'Change DOB and Address',price:3870000},
  name_phone:{mode:'standard',label:'Change Name and Phone Number',price:840000},
  name_address:{mode:'standard',label:'Change Name and Address',price:840000},
  address_phone:{mode:'standard',label:'Change Address and Phone Number',price:840000},
  gender:{mode:'standard',label:'Change of Gender',price:1500000},
  dob_gap_6_9:{mode:'dob_gap',label:'DOB 6 - 9 years gap',price:7500000},
  dob_gap_10_15:{mode:'dob_gap',label:'DOB 10 - 15 years gap',price:8500000},
  dob_gap_16_20:{mode:'dob_gap',label:'DOB 16 - 20 years gap',price:10500000},
  dob_gap_21_25:{mode:'dob_gap',label:'DOB 21 - 25 years gap',price:11500000},
  dob_gap_26_30:{mode:'dob_gap',label:'DOB 26 - 30 years gap',price:12500000},
  dob_gap_31_35:{mode:'dob_gap',label:'DOB 31 - 35 years gap',price:15500000},
  attestation_form:{mode:'attestation',label:'Attestation Form',price:1800000},
  delink_dob:{mode:'delink_mod',label:'Change of Date of Birth (Delink Issue)',price:5300000},
  delink_name:{mode:'delink_mod',label:'Change of Name (Delink Issue)',price:1800000},
  delink_phone:{mode:'delink_mod',label:'Change of Phone Number (Delink Issue)',price:1800000},
  delink_address:{mode:'delink_mod',label:'Change of Address (Delink Issue)',price:1800000},
  delink_email:{mode:'self_unlinking',label:'Delink email',price:700000},
  recover_email:{mode:'self_unlinking',label:'Recover email',price:450000},
};
const DEFAULT_AFFIDAVIT_FEE = 200000;
const MAX_FILE = 5 * 1024 * 1024;
const MAX_TOTAL = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set(['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/bmp','image/tiff','image/heic','image/heif']);

async function consumeLimit(db: D1Database, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now(); const windowStart = now - windowMs; const iso = new Date(now).toISOString();
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits (rate_key,window_started_at,request_count,updated_at) VALUES (?,?,1,?)
    ON CONFLICT(rate_key) DO UPDATE SET
      request_count=CASE WHEN auth_rate_limits.window_started_at<=? THEN 1 ELSE auth_rate_limits.request_count+1 END,
      window_started_at=CASE WHEN auth_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
      updated_at=excluded.updated_at RETURNING request_count`)
    .bind(key,now,iso,windowStart,windowStart).first<{request_count:number}>();
  return Boolean(row && Number(row.request_count)<=limit);
}

async function consumeNinModLimit(db: D1Database, key: string, limit: number): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - 5 * 60 * 1000;
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits (rate_key, window_started_at, request_count, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(rate_key) DO UPDATE SET
      request_count = CASE WHEN auth_rate_limits.window_started_at <= ? THEN 1 ELSE auth_rate_limits.request_count + 1 END,
      window_started_at = CASE WHEN auth_rate_limits.window_started_at <= ? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
      updated_at = excluded.updated_at
    RETURNING request_count
  `).bind(key, now, new Date(now).toISOString(), windowStart, windowStart)
    .first<{ request_count: number }>();
  return Boolean(row && Number(row.request_count) <= limit);
}

function parse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw ?? fallback) as T;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}
function maskNin(value: string): string { return value.slice(0,2) + '******' + value.slice(-3); }
function safeFields(raw: unknown): Record<string,string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string,string> = {};
  for (const [key,value] of Object.entries(raw as Record<string,unknown>)) {
    const clean = key.replace(/[^a-zA-Z0-9_]/g,'').slice(0,50);
    if (clean) out[clean] = String(value ?? '').trim().slice(0,400);
  }
  return out;
}
function validateFields(mode: string, key: string, fields: Record<string,string>, agree: boolean, affidavit: boolean, attachmentCount: number): string | null {
  const required = (names: Array<[string,string]>) => {
    for (const [k,label] of names) if (!fields[k]?.trim()) return label + ' is required.';
    return null;
  };
  const opt = DEFAULTS[key];
  if (!opt || opt.mode !== mode) return 'Selected modification service is invalid.';
  if (mode === 'standard' || mode === 'delink_mod') {
    if (mode === 'standard' && !agree) return 'Please confirm that this submission does not already have an existing account on self service.';
    const dob = ['dob','name_dob','dob_phone','dob_address','delink_dob'].includes(key);
    const name = ['name','name_dob','name_phone','name_address','delink_name'].includes(key);
    const phone = ['phone','dob_phone','name_phone','address_phone','delink_phone'].includes(key);
    const address = ['address','dob_address','name_address','address_phone','delink_address'].includes(key);
    const gender = key === 'gender';
    if (dob && !fields.newDob?.trim()) return 'New Date of Birth is required.';
    if (dob && attachmentCount === 0) return 'Please upload your Attestation Certificate.';
    if (name) { const err = required([['newSurname','New Surname'],['newFirstName','New First Name']]); if (err) return err; }
    if (phone && !/^\\d{10,14}$/.test((fields.newPhone || '').replace(/\\D/g,''))) return 'Enter a valid new phone number.';
    if (address) { const err = required([['newAddress','New Address'],['newState','New State'],['newLga','New LGA'],['newTown','New Town'],['newCity','New City'],['newPostalCode','New Postal Code']]); if (err) return err; }
    if (gender && !['Male','Female'].includes(fields.newGender || '')) return 'Please select a new gender (Male or Female).';
  } else if (mode === 'dob_gap') {
    return required([['fullName','Full Name'],['wrongDob','Wrong DOB'],['correctDob','Correct DOB'],['lga','LGA'],['placeOfBirth','Place of Birth / Village'],['motherFullName',"Customer Mother's Full Name"],['fatherFullName',"Customer Father's Full Name"]]);
  } else if (mode === 'attestation') {
    const err = required([
      ['firstName','Firstname'],['surname','Surname'],['newDob','New DOB'],['stateOfOrigin','State of Origin'],['lgaOfOrigin','LGA of Origin'],['townOfOrigin','Town of Origin'],
      ['stateOfBirth','State of Birth'],['lgaOfBirth','LGA of Birth'],['placeOfBirth','Place of Birth'],['stateOfResidence','State of Residence'],['lgaOfResidence','LGA of Residence'],
      ['townOfResidence','Town of Residence'],['residenceAddress','Residence Address'],['maritalStatus','Marital Status'],['educationLevel','Highest Level of Education'],['occupation','Occupation'],
      ['religion','Religion'],['fatherSurname',"Father's Surname"],['fatherFirstName',"Father's First Name"],['fatherStateOfOrigin',"Father's State of Origin"],
      ['fatherLgaOfOrigin',"Father's LGA of Origin"],['fatherTownOfOrigin',"Father's Town of Origin"],['motherSurname',"Mother's Surname"],
      ['motherFirstName',"Mother's First Name"],['motherMaidenName',"Mother's Maiden Name"],['motherStateOfOrigin',"Mother's State of Origin"],
      ['motherLgaOfOrigin',"Mother's LGA of Origin"],['motherTownOfOrigin',"Mother's Town of Origin"],
    ]);
    if (err) return err;
    if (!affidavit && attachmentCount === 0) return 'Please upload your Age Declaration / Court Affidavit, or request affidavit assistance.';
  } else if (mode === 'self_unlinking') {
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(fields.email || '')) return 'Enter a valid email address for delinking or recovery.';
    fields.email = fields.email.toLowerCase();
  }
  return null;
}
function validateDocument(item: Record<string,unknown>): { error?: string; doc?: Record<string,unknown>; size: number } {
  const fileName = String(item.fileName || '').replace(/[/\\\\]/g,' ').replace(/[^a-zA-Z0-9._ -]/g,'').trim().slice(0,160);
  let mime = String(item.mimeType || '').toLowerCase();
  const encoded = String(item.dataBase64 || '').replace(/^data:[^,]*;base64,/i,'');
  if (!fileName || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length < 16 || encoded.length > 7000000) return { error:'Upload a supported PDF or image document.', size:0 };
  let bytes: Uint8Array;
  try { const binary=atob(encoded); bytes=Uint8Array.from(binary,ch=>ch.charCodeAt(0)); } catch { return { error:'Uploaded document encoding is invalid.',size:0 }; }
  if (bytes.byteLength > MAX_FILE) return { error:'Each uploaded document cannot exceed 5 MB.',size:0 };
  if (!mime || mime === 'application/octet-stream') {
    mime = bytes[0]===0x25&&bytes[1]===0x50&&bytes[2]===0x44&&bytes[3]===0x46&&bytes[4]===0x2d ? 'application/pdf'
      : bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff ? 'image/jpeg'
      : bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47 ? 'image/png'
      : String.fromCharCode(...bytes.slice(0,6)).startsWith('GIF8') ? 'image/gif'
      : String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP' ? 'image/webp'
      : bytes[0]===0x42&&bytes[1]===0x4d ? 'image/bmp'
      : bytes[0]===0x49&&bytes[1]===0x49&&bytes[2]===0x2a&&bytes[3]===0 ? 'image/tiff'
      : bytes[0]===0x4d&&bytes[1]===0x4d&&bytes[2]===0&&bytes[3]===0x2a ? 'image/tiff'
      : String.fromCharCode(...bytes.slice(4,8))==='ftyp' ? 'image/heic' : '';
  }
  if (!ALLOWED_MIME.has(mime)) return { error:'Uploaded document type is not supported.',size:0 };
  const starts=(...sig:number[])=>sig.every((v,i)=>bytes[i]===v);
  const magic = mime==='application/pdf'?starts(0x25,0x50,0x44,0x46,0x2d)
    :mime==='image/jpeg'?starts(0xff,0xd8,0xff)
    :mime==='image/png'?starts(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a)
    :mime==='image/gif'?['GIF87a','GIF89a'].includes(String.fromCharCode(...bytes.slice(0,6)))
    :mime==='image/webp'?String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'
    :mime==='image/bmp'?starts(0x42,0x4d)
    :mime==='image/tiff'?starts(0x49,0x49,0x2a,0x00)||starts(0x4d,0x4d,0x00,0x2a)
    :mime==='image/heic'||mime==='image/heif'?String.fromCharCode(...bytes.slice(4,8))==='ftyp':false;
  if (!magic) return { error:'The uploaded file contents do not match the selected document type.',size:0 };
  return { doc:{fieldLabel:String(item.fieldLabel||'Supporting Document').slice(0,80),fileName,mimeType:mime,sizeBytes:bytes.byteLength,base64Data:encoded},size:bytes.byteLength };
}

export async function handleD1NinModificationRoutes(request: Request, env: WorkerApiEnv, db: D1Database, deps: Deps): Promise<Response|null> {
  const url=new URL(request.url); const path=url.pathname; const method=request.method.toUpperCase();
  if (method==='GET' && path==='/api/customer/nin-modification/catalog') {
    const user=await deps.getAuthenticatedUser(request,db);
    if(!user) return deps.json({error:'Authentication required.'},401);
    const configRow=await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{endpoint_mappings_json:string|null}>();
    const mappings=parse<Record<string,unknown>>(configRow?.endpoint_mappings_json,{});
    const saved=parse<{pricesKobo?:Record<string,number>;affidavitAssistanceFeeKobo?:number;updatedAt?:string|null}>(mappings.__nin_mod_pricing__,{});
    const pricesKobo:Record<string,number>={};
    for(const [key,option] of Object.entries(DEFAULTS)) {
      const candidate=Number(saved.pricesKobo?.[key]);
      pricesKobo[key]=Number.isInteger(candidate)&&candidate>=100&&candidate<=100000000?candidate:option.price;
    }
    const fee=Number(saved.affidavitAssistanceFeeKobo);
    return deps.json({ok:true,pricesKobo,affidavitAssistanceFeeKobo:Number.isInteger(fee)&&fee>=0&&fee<=50000000?fee:DEFAULT_AFFIDAVIT_FEE,updatedAt:typeof saved.updatedAt==='string'?saved.updatedAt:null});
  }

  if (method==='POST' && path==='/api/customer/nin-modification/submit') {
    const user=await deps.getAuthenticatedUser(request,db); if(!user) return deps.json({error:'Authentication required.'},401);
    if(user.accountStatus!=='active') return deps.json({error:'Account is not active.'},403);
    const clientIp=request.headers.get('cf-connecting-ip')||'unknown';
    const ipAllowed=await consumeNinModLimit(db,'ninmod:ip:'+sha256Hex(clientIp),30);
    const userAllowed=await consumeNinModLimit(db,'ninmod:user:'+user.id,15);
    if(!ipAllowed||!userAllowed) return deps.json({error:'Too many NIN Modification attempts. Please wait before trying again.'},429);
    const clientIp=request.headers.get('cf-connecting-ip')||'unknown';
    if(!(await consumeLimit(db,'ninmod-submit:ip:'+clientIp,15,60_000))||!(await consumeLimit(db,'ninmod-submit:user:'+user.id,15,60_000))) return deps.json({error:'Too many NIN Modification submissions. Please wait a minute and try again.'},429);
    if(!(await consumeLimit(db,'ninmod-pin:user:'+user.id,10,5*60_000))) return deps.json({error:'Too many transaction PIN attempts. Please wait 5 minutes before trying again.'},429);
    const body=parse<Record<string,unknown>>(await request.text().catch(()=>''),{});
    const mode=String(body.mode||''); const key=String(body.serviceKey||''); const nin=String(body.nin||'').trim();
    const transactionPin=String(body.transactionPin||''); const idem=String(body.idempotencyKey||'').trim();
    if(!['standard','dob_gap','attestation','delink_mod','self_unlinking'].includes(mode)||!/^[0-9]{11}$/.test(nin)||!/^\\d{4}$/.test(transactionPin)||idem.length<8||idem.length>120) return deps.json({error:'Provide a valid modification type, 11-digit NIN, 4-digit transaction PIN and idempotency key.'},400);
    if(!Array.isArray(body.attachments)||body.attachments.length>2) return deps.json({error:'You can upload up to 2 supporting files.'},400);
    const fields=safeFields(body.fields); const agree=body.agreeNoExistingSelfService===true; const affidavit=body.requestAffidavitAssistance===true;
    const docs:Record<string,unknown>[]=[]; let total=0;
    for(const item of body.attachments as unknown[]) {
      if(!item||typeof item!=='object') return deps.json({error:'Invalid uploaded document.'},400);
      const checked=validateDocument(item as Record<string,unknown>); if(checked.error) return deps.json({error:checked.error},400);
      total+=checked.size; if(total>MAX_TOTAL) return deps.json({error:'Combined uploaded documents cannot exceed 8 MB.'},400); docs.push(checked.doc!);
    }
    const fieldError=validateFields(mode,key,fields,agree,affidavit,docs.length); if(fieldError) return deps.json({error:fieldError},400);
    const option=DEFAULTS[key];
    const pinRow=await db.prepare('SELECT transaction_pin_hash FROM users WHERE id=? AND account_status=\'active\' LIMIT 1').bind(user.id).first<{transaction_pin_hash:string|null}>();
    if(!pinRow?.transaction_pin_hash) return deps.json({error:'Set up your 4-digit Transaction PIN before submitting a modification request.'},400);
    if(!(await verifyScryptPassword(transactionPin,pinRow.transaction_pin_hash))) return deps.json({error:'Incorrect 4-digit Transaction PIN.'},401);
    const configRow=await db.prepare('SELECT endpoint_mappings_json FROM api_configurations ORDER BY id DESC LIMIT 1').first<{endpoint_mappings_json:string|null}>();
    const mappings=parse<Record<string,unknown>>(configRow?.endpoint_mappings_json,{});
    const pricing=parse<{pricesKobo?:Record<string,number>;affidavitAssistanceFeeKobo?:number}>(mappings.__nin_mod_pricing__,{});
    const savedPrice=Number(pricing.pricesKobo?.[key]); const basePrice=Number.isInteger(savedPrice)&&savedPrice>=100&&savedPrice<=100000000?savedPrice:option.price;
    const savedFee=Number(pricing.affidavitAssistanceFeeKobo); const fee=Number.isInteger(savedFee)&&savedFee>=0&&savedFee<=50000000?savedFee:DEFAULT_AFFIDAVIT_FEE;
    const charge=basePrice+(mode==='attestation'&&affidavit?fee:0);
    const service=await db.prepare("SELECT id FROM verification_services WHERE code='nin_modification' AND is_enabled=1 LIMIT 1").first<{id:number}>();
    if(!service) return deps.json({error:'NIN Modification service is currently unavailable.'},503);
    const existing=await db.prepare('SELECT reference,status,provider_reference,amount_charged_kobo FROM verification_requests WHERE user_id=? AND idempotency_key=? LIMIT 1').bind(user.id,idem).first<Record<string,unknown>>();
    if(existing) return deps.json({ok:true,duplicate:true,reference:String(existing.reference),trackingId:String(existing.provider_reference||''),status:String(existing.status),amountChargedKobo:Number(existing.amount_charged_kobo),message:'Your request was already submitted.'});
    const requestRef=generateReference('VER'); const trackingId='NMT-'+requestRef.replace(/^NT-VER-/,''); const walletRef=generateReference('WAL');
    const encrypted=encryptSecretValue(JSON.stringify({recordKind:'nin_modification',mode,serviceKey:key,serviceLabel:option.label,nin,fields,requestAffidavitAssistance:mode==='attestation'&&affidavit,trackingId,resultNote:'',attachments:docs,resultFile:null}),env.ENCRYPTION_KEY);
    const hash=hmacIdentifier(nin,env.ENCRYPTION_KEY); if(!encrypted||!hash) return deps.json({error:'Secure request storage is not configured.'},503);
    const wallet=await db.prepare("INSERT OR IGNORE INTO wallets (user_id,currency,balance_kobo) VALUES (?,'NGN',0)").bind(user.id).run();
    const w=await db.prepare('SELECT id,balance_kobo,total_spent_kobo FROM wallets WHERE user_id=? LIMIT 1').bind(user.id).first<{id:number;balance_kobo:number;total_spent_kobo:number}>();
    if(!w) return deps.json({error:'Wallet not found.'},404);
    if(Number(w.balance_kobo)<charge) return deps.json({error:'Insufficient wallet balance. You need ₦'+(charge/100).toLocaleString('en-NG')+' (current balance: ₦'+(Number(w.balance_kobo)/100).toLocaleString('en-NG')+'). Please fund your wallet first.'},402);
    const now=new Date().toISOString(); const after=Number(w.balance_kobo)-charge; const retention=new Date(Date.now()+180*24*60*60*1000).toISOString();
    const walletKey='ninmod:'+user.id+':'+idem;
    const result=await db.batch([
      db.prepare('UPDATE wallets SET balance_kobo=?,total_spent_kobo=total_spent_kobo+?,version=version+1,updated_at=? WHERE id=? AND balance_kobo=? AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)').bind(after,charge,now,w.id,w.balance_kobo,walletKey),
      db.prepare("INSERT INTO wallet_transactions (wallet_id,user_id,reference,idempotency_key,type,category,amount_kobo,balance_before_kobo,balance_after_kobo,status,description,metadata_json,created_at) SELECT ?,?,?,?,'debit','verification',?,?,?,'completed',?,?,? WHERE changes()>0").bind(w.id,user.id,walletRef,walletKey,charge,w.balance_kobo,after,option.label+' ('+requestRef+')',JSON.stringify({ninMod:{mode,serviceKey:key,serviceLabel:option.label,trackingId,hasAttachments:docs.length>0,attachmentCount:docs.length,hasResultFile:false,resultFileName:null,resultNote:'',requestAffidavitAssistance:mode==='attestation'&&affidavit}}),now),
      db.prepare("INSERT INTO verification_requests (user_id,service_id,reference,idempotency_key,wallet_transaction_id,masked_identifier,identifier_hash,consent_accepted,consent_purpose,consent_timestamp,slip_type,verification_method,is_refundable,status,environment,amount_due_kobo,amount_charged_kobo,provider_status,provider_reference,created_at) SELECT ?,?,?,?,(SELECT id FROM wallet_transactions WHERE idempotency_key=?),?,?,1,?,?,?,?,1,'pending','live',?,?,?,?,? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE idempotency_key=?)").bind(user.id,service.id,requestRef,idem,walletKey,maskNin(nin),hash,option.label+' ('+mode+')',now,key,mode,charge,charge,'SUBMITTED_FOR_ADMIN',trackingId,now,walletKey),
      db.prepare("INSERT INTO verification_results (request_id,user_id,summary_status,authorized_data_encrypted,retention_expires_at,created_at) SELECT id,?,'pending',?,?,? FROM verification_requests WHERE reference=? AND user_id=?").bind(user.id,encrypted,retention,now,requestRef,user.id),
    ]);
    const tx=await db.prepare('SELECT id FROM wallet_transactions WHERE idempotency_key=? LIMIT 1').bind(walletKey).first<{id:number}>();
    if(!tx) return deps.json({error:'Wallet balance changed while submitting. No request was created; refresh and try again.'},409);
    const reqRow=await db.prepare('SELECT id FROM verification_requests WHERE reference=? AND user_id=? LIMIT 1').bind(requestRef,user.id).first<{id:number}>();
    if(!reqRow) return deps.json({error:'Request record could not be created. Contact support with wallet reference '+walletRef+'.'},500);
    await db.batch([
      db.prepare("INSERT INTO notifications (user_id,title,message,type,is_read,created_at) VALUES (?,'NIN Modification Submitted',?,'info',0,?)").bind(user.id,'Your '+option.label+' request ('+requestRef+') for ₦'+(charge/100).toLocaleString('en-NG')+' has been received and is pending review.',now),
      db.prepare("INSERT INTO notifications (user_id,title,message,type,is_read,created_at) SELECT id,?,?, 'warning',0,? FROM users WHERE account_role='admin'").bind('New Work Order: '+option.label,(user.fullName||'Customer')+' submitted '+requestRef+' (₦'+(charge/100).toLocaleString('en-NG')+(docs.length?' , '+docs.length+' attachment(s)':'')+').',now),
      db.prepare("INSERT INTO audit_logs (actor_user_id,actor_role,action,resource_type,resource_id,details_redacted,ip_address,created_at) VALUES (?,'customer','nin_modification.submitted','verification_request',?,?,?,?)").bind(user.id,requestRef,JSON.stringify({mode,serviceKey:key,amountChargedKobo:charge,attachmentCount:docs.length,requestAffidavitAssistance:mode==='attestation'&&affidavit}),request.headers.get('cf-connecting-ip')||'',now),
    ]);
    return deps.json({ok:true,reference:requestRef,trackingId,status:'pending',amountChargedKobo:charge,balanceAfterKobo:after,message:option.label+' submitted successfully (Ref: '+requestRef+'). Admin will review and update your status and result.'},201);
  }

  if(method==='GET'&&path==='/api/customer/nin-modification/history') {
    const user=await deps.getAuthenticatedUser(request,db); if(!user) return deps.json({error:'Authentication required.'},401);
    const mode=url.searchParams.get('mode')||'all';
    const rows=await db.prepare(`
      SELECT vr.id,vr.reference,vr.masked_identifier,vr.slip_type,vr.verification_method,vr.amount_charged_kobo,vr.status,vr.provider_status,vr.provider_reference,vr.error_message,vr.created_at,vr.completed_at,wt.metadata_json,
      EXISTS(SELECT 1 FROM wallet_transactions r WHERE r.idempotency_key='admin-refund:'||vr.reference OR r.idempotency_key='ninmod-refund:'||vr.reference) AS is_refunded
      FROM verification_requests vr JOIN verification_services vs ON vs.id=vr.service_id LEFT JOIN wallet_transactions wt ON wt.id=vr.wallet_transaction_id
      WHERE vr.user_id=? AND vs.code='nin_modification' ORDER BY vr.created_at DESC LIMIT 100`).bind(user.id).all<Record<string,unknown>>();
    const records=rows.results.map(r=>{
      const meta=parse<Record<string,unknown>>(r.metadata_json,{}); const n=meta.ninMod&&typeof meta.ninMod==='object'?meta.ninMod as Record<string,unknown>:{};
      const status=String(r.status); const ps=String(r.provider_status||'');
      return {id:Number(r.id),reference:String(r.reference),maskedNin:String(r.masked_identifier),mode:String(n.mode||r.verification_method||'standard'),serviceKey:String(n.serviceKey||r.slip_type||''),serviceType:String(n.serviceLabel||'NIN Modification'),trackingId:String(n.trackingId||r.provider_reference||''),amountChargedKobo:Number(r.amount_charged_kobo||0),isRefunded:Boolean(Number(r.is_refunded)),status,providerStatus:ps||undefined,outcomeLabel:status==='succeeded'?'Successful':status==='processing'?'Processing':status==='failed'?(ps.toUpperCase()==='FAILED'?'Failed':'Rejected'):'Pending',hasAttachments:Boolean(n.hasAttachments),attachmentCount:Number(n.attachmentCount||0),hasResultFile:Boolean(n.hasResultFile),resultFileName:n.resultFileName||null,resultNote:String(n.resultNote||r.error_message||''),requestAffidavitAssistance:Boolean(n.requestAffidavitAssistance),createdAt:String(r.created_at),completedAt:r.completed_at?String(r.completed_at):null};
    }).filter(r=>mode==='all'||r.mode===mode);
    return deps.json({ok:true,records});
  }

  const detail=method==='GET'?path.match(/^\/api\/customer\/nin-modification\/records\/([^/]+)$/):null;
  if(detail) {
    const user=await deps.getAuthenticatedUser(request,db); if(!user) return deps.json({error:'Authentication required.'},401);
    const ref=decodeURIComponent(detail[1]);
    const row=await db.prepare(`SELECT vr.id,vr.reference,vr.masked_identifier,vr.slip_type,vr.verification_method,vr.amount_charged_kobo,vr.status,vr.provider_status,vr.provider_reference,vr.error_message,vr.created_at,vr.completed_at,wt.metadata_json,res.authorized_data_encrypted,res.retention_expires_at,
      EXISTS(SELECT 1 FROM wallet_transactions r WHERE r.idempotency_key='admin-refund:'||vr.reference OR r.idempotency_key='ninmod-refund:'||vr.reference) AS is_refunded
      FROM verification_requests vr JOIN verification_services vs ON vs.id=vr.service_id LEFT JOIN wallet_transactions wt ON wt.id=vr.wallet_transaction_id LEFT JOIN verification_results res ON res.request_id=vr.id
      WHERE vr.reference=? AND vr.user_id=? AND vs.code='nin_modification' LIMIT 1`).bind(ref,user.id).first<Record<string,unknown>>();
    if(!row) return deps.json({error:'Modification record not found.'},404);
    const metadata=parse<Record<string,unknown>>(row.metadata_json,{}); const meta=metadata.ninMod&&typeof metadata.ninMod==='object'?metadata.ninMod as Record<string,unknown>:{};
    const retained=Boolean(row.retention_expires_at&&Date.parse(String(row.retention_expires_at))>Date.now());
    const plain=retained&&row.authorized_data_encrypted?decryptSecretValue(String(row.authorized_data_encrypted),env.ENCRYPTION_KEY):null;
    const stored=parse<Record<string,unknown>|null>(plain,null);
    const attachments=Array.isArray(stored?.attachments)?stored!.attachments as Array<Record<string,unknown>>:[];
    const resultFile=stored?.resultFile&&typeof stored.resultFile==='object'?stored.resultFile as Record<string,unknown>:null;
    const status=String(row.status); const ps=String(row.provider_status||'');
    const record={id:Number(row.id),reference:String(row.reference),maskedNin:String(row.masked_identifier),nin:String(maskNin(String(stored?.nin||''))||row.masked_identifier),
      mode:String(meta.mode||stored?.mode||row.verification_method||'standard'),serviceKey:String(meta.serviceKey||stored?.serviceKey||row.slip_type||''),serviceType:String(meta.serviceLabel||stored?.serviceLabel||'NIN Modification'),
      trackingId:String(meta.trackingId||stored?.trackingId||row.provider_reference||''),amountChargedKobo:Number(row.amount_charged_kobo||0),isRefunded:Boolean(Number(row.is_refunded)),status,providerStatus:ps||undefined,
      outcomeLabel:status==='succeeded'?'Successful':status==='processing'?'Processing':status==='failed'?(ps.toUpperCase()==='FAILED'?'Failed':'Rejected'):'Pending',
      hasAttachments:attachments.length>0,attachmentCount:attachments.length,hasResultFile:Boolean(resultFile),resultFileName:resultFile?.fileName||null,resultNote:String(meta.resultNote||stored?.resultNote||row.error_message||''),
      requestAffidavitAssistance:Boolean(meta.requestAffidavitAssistance||stored?.requestAffidavitAssistance),fields:stored?.fields||{},
      attachments:attachments.map((a,i)=>({index:i,fieldLabel:String(a.fieldLabel||'Supporting Document'),fileName:String(a.fileName||'document'),mimeType:String(a.mimeType||''),sizeBytes:Number(a.sizeBytes||0)})),
      resultFileMime:resultFile?.mimeType||null,resultFileSizeBytes:Number(resultFile?.sizeBytes||0)||null,createdAt:String(row.created_at),completedAt:row.completed_at?String(row.completed_at):null};
    return deps.json({ok:true,record});
  }

  const fileMatch=method==='GET'?path.match(/^\/api\/customer\/nin-modification\/records\/([^/]+)\/(files\/(\d+)|result-file)$/):null;
  if(fileMatch) {
    const user=await deps.getAuthenticatedUser(request,db); if(!user) return deps.json({error:'Authentication required.'},401);
    const row=await db.prepare(`SELECT res.authorized_data_encrypted,res.retention_expires_at FROM verification_requests vr JOIN verification_services vs ON vs.id=vr.service_id JOIN verification_results res ON res.request_id=vr.id WHERE vr.reference=? AND vr.user_id=? AND vs.code='nin_modification' LIMIT 1`).bind(decodeURIComponent(fileMatch[1]),user.id).first<{authorized_data_encrypted:string;retention_expires_at:string}>();
    if(!row) return deps.json({error:'Document not found.'},404);
    if(!row.retention_expires_at||Date.parse(row.retention_expires_at)<=Date.now()) return deps.json({error:'Document retention period has expired.'},410);
    const plain=decryptSecretValue(row.authorized_data_encrypted,env.ENCRYPTION_KEY); const stored=parse<Record<string,unknown>|null>(plain,null);
    const file=fileMatch[2]==='result-file'?stored?.resultFile as Record<string,unknown>|null:(Array.isArray(stored?.attachments)?stored!.attachments as Array<Record<string,unknown>>:[])[Number(fileMatch[3])];
    if(!file||typeof file.base64Data!=='string'||typeof file.mimeType!=='string') return deps.json({error:'Document not found.'},404);
    const mime=file.mimeType.toLowerCase(); if(!ALLOWED_MIME.has(mime)) return deps.json({error:'Unsupported document type.'},415);
    const encoded=file.base64Data.replace(/^data:[^,]*;base64,/i,''); if(!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)||encoded.length>12000000) return deps.json({error:'Stored document data is invalid.'},410);
    let bytes:Uint8Array; try{const binary=atob(encoded);bytes=Uint8Array.from(binary,ch=>ch.charCodeAt(0));}catch{return deps.json({error:'Stored document data is invalid.'},410);}
    const safeName=String(file.fileName||'document').replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/["\\r\\n]/g,'').slice(0,140)||'document';
    const inline=url.searchParams.get('inline')==='1'&&['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/bmp'].includes(mime);
    const bodyBytes=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer;
    return new Response(bodyBytes,{headers:{'Content-Type':mime,'Content-Disposition':(inline?'inline':'attachment')+'; filename="'+safeName+'"','Content-Length':String(bytes.byteLength),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  return null;
}
