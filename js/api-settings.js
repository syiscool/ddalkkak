    function selectProviderInWizard(provider) {provider='gemini';
      selectedProvider = provider;
      localStorage.setItem(STORAGE_KEYS.PROVIDER, provider);
      ['gemini', 'openai', 'claude'].forEach(p => {
        const btn = document.getElementById(`wiz-prov-${p}`);
        if (!btn) return;
        btn.className = p === provider
          ? 'py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer border-terracotta bg-terracottaLight text-terracotta'
          : 'py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer border-gray-200 bg-white text-navy';
      });
      const meta = PROVIDER_META[provider];
      const lbl = document.getElementById('wiz-apikey-label');
      const inp = document.getElementById('wiz-apikey-input');
      const msg = document.getElementById('wiz-apikey-saved-msg');
      if (lbl) lbl.textContent = meta.label;
      if (inp) {
        inp.placeholder = meta.placeholder;
        const saved = getSavedApiKeys()[provider] || '';
        inp.value = saved;
        if (msg) msg.textContent = saved ? '✅ 이 기기에 저장된 API 키가 자동으로 불러와졌습니다.' : 'API 키를 1번만 입력하면 이 브라우저에 자동 기억됩니다.';
byInviteId('wiz-trial-key-notice').hidden=!liveRead(TRIAL_STORE).code;
if(isProxyMode()&&getValidGoogleAuthToken()){inp.placeholder='로그인했으므로 입력하지 않아도 돼요';if(msg)msg.textContent='구글 계정으로 AI 추천을 이용할 수 있어요.'}
else if(!saved&&updating&&guideShareAccess(updating.id)?.role==='editor'){inp.placeholder='공유 API 연결 · 입력하지 않아도 됩니다';if(msg)msg.textContent='이 여행의 공유자 API를 사용합니다. 개인 키를 입력하면 내 키를 사용합니다.'}
else if(isProxyMode()){inp.placeholder='구글 로그인 또는 내 API 키 입력';if(msg)msg.textContent='구글 계정으로 로그인하면 내 API 키 없이도 이용할 수 있어요.'}
else if(trialActive()){inp.placeholder='체험 중 · 입력하지 않아도 됩니다';if(msg)msg.textContent='체험용 Gemini를 사용합니다. 개인 키는 생성할 때 확인 후 등록됩니다.'}
      }
    }

    function updateWizardApiKeyDraft() {
      const value=byInviteId('wiz-apikey-input').value.trim(),saved=getSavedApiKeys().gemini||'';
      byInviteId('wiz-apikey-saved-msg').textContent=value&&value!==saved?'아직 등록되지 않았습니다. AI 작업 시작 시 키를 확인합니다.':saved?'저장된 API 키를 사용합니다.':trialActive()?'체험용 Gemini를 사용합니다.':'API 키를 등록해 주세요.';
    }

    function openApiModal() {
      apiModalProvider = selectedProvider;
      switchApiModalProvider(apiModalProvider);
      byInviteId('api-modal-status').textContent='';
      byInviteId('api-trial-key-notice').hidden=!liveRead(TRIAL_STORE).code;
      const proxyInfo = document.getElementById('api-proxy-info');
      if (proxyInfo) proxyInfo.hidden = !isProxyMode();

      document.getElementById('api-modal').classList.remove('hidden');
    }

    function closeApiModal() {
      if(personalKeyRegistrationBusy)return;
      document.getElementById('api-modal').classList.add('hidden');
    }

    function switchApiModalProvider(provider) {
      if(personalKeyRegistrationBusy)return;
      apiModalProvider = 'gemini';provider='gemini';
      ['gemini', 'openai', 'claude'].forEach(p => {
        const btn = document.getElementById(`api-tab-${p}`);
        if (!btn) return;
        btn.className = p === provider
          ? 'py-2 rounded-xl border text-xs font-bold cursor-pointer border-terracotta bg-terracottaLight text-terracotta'
          : 'py-2 rounded-xl border text-xs font-bold cursor-pointer border-gray-200 bg-white text-navy';
      });
      const meta = PROVIDER_META[provider];
      document.getElementById('api-modal-label').textContent = meta.label;
      const inp = document.getElementById('api-modal-input');
      inp.placeholder = meta.placeholder;
      inp.value = getSavedApiKeys()[provider] || '';
      document.getElementById('api-guide-box').innerHTML = meta.guideHtml;
    }

    function clearCurrentProviderKey() {
      if(personalKeyRegistrationBusy)return;
      setSavedApiKey(apiModalProvider, '');
      document.getElementById('api-modal-input').value = '';
      if (apiModalProvider === selectedProvider) selectProviderInWizard(selectedProvider);
      byInviteId('api-modal-status').textContent=localStorage.getItem(TRIAL_ENDED_STORE)?'체험판은 이미 종료되어 복귀하지 않습니다.':'';
      if(liveRead(TRIAL_STORE).code&&!trialSession)restoreTrial();
      updateStep1AiStatusBadge();
      showToast('저장된 API 키를 삭제했습니다.');
    }

    let personalKeyRegistrationBusy=false;
    async function registerPersonalGeminiKey(key){
      if(personalKeyRegistrationBusy)throw Error('이미 API 키를 확인하고 있습니다. 잠시 기다려 주세요.');
      personalKeyRegistrationBusy=true;
      try{
        await validatePersonalGeminiKey(key);
        setSavedApiKey('gemini',key);
        return terminateTrialOnPersonalKey();
      }finally{personalKeyRegistrationBusy=false}
    }
    async function saveApiModalSettings() {
      const val=byInviteId('api-modal-input').value.trim(),btn=byInviteId('api-modal-save'),status=byInviteId('api-modal-status');
      if(btn.disabled)return;
      if(!val){status.textContent='Gemini API 키를 입력하세요. 키를 삭제하려면 저장된 키 삭제를 눌러 주세요.';return}
      btn.disabled=true;status.textContent='Gemini API 키를 확인하고 있습니다…';
      try{
        const ended=await registerPersonalGeminiKey(val);
        selectProviderInWizard('gemini');updateStep1AiStatusBadge();closeApiModal();
        showToast(ended?'API 키 등록 완료. 체험판이 종료되었습니다. 키를 삭제해도 체험판으로 복귀하지 않습니다.':'✅ API 키가 이 브라우저에 저장되었습니다!');
      }catch(e){status.textContent=wizardError(e)+' 기존 키와 체험판은 유지됩니다.'}
      finally{btn.disabled=false}
    }

    function bytesToBase64Url(bytes) {
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function base64UrlToBytes(b64url) {
      let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    async function deriveAesKeyFromPassword(password, salt) {
      const enc = new TextEncoder();
      const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    }

    let apiShareMode=null;
    function selectApiShareMode(mode){
      apiShareMode=mode;
      byInviteId('api-share-root').hidden=!!mode;
      byInviteId('api-share-mode').hidden=!mode;
      byInviteId('api-share-mode-title').textContent=mode==='trial'?'모두와 함께쓰기':'가족·동료와 함께쓰기';
      byInviteId('api-family-notice').hidden=mode!=='family';
      byInviteId('api-trial-notice').hidden=mode!=='trial';
      selectApiShareAction(null);
    }
    function selectApiShareAction(action){
      for(const m of ['family','trial'])for(const a of ['send','receive'])byInviteId('api-'+m+'-'+a).hidden=!(m===apiShareMode&&a===action);
      for(const a of ['send','receive'])byInviteId('api-share-'+a+'-btn').setAttribute('aria-pressed',String(a===action));
      if(action==='send'&&apiShareMode==='trial')showSentTrial();
      if(action)requestAnimationFrame(()=>byInviteId('api-'+apiShareMode+'-'+action)?.scrollIntoView({block:'nearest',behavior:'smooth'}));
    }
    function apiInviteCode(value){
      const v=String(value||'').trim();
      if(/^[A-Za-z0-9_-]{20}$/.test(v))return v;
      const hash=v.match(/#i=([A-Za-z0-9_-]{20})$/);
      if(hash)return hash[1];
      throw Error('20자리 초대 코드 또는 초대 링크 전체를 입력하세요.');
    }
    async function receiveApiInvite(mode){
      try{await enterInvite(apiInviteCode(byInviteId(mode==='trial'?'tryCodeInput':'famCodeInput').value),mode)}
      catch(e){await wizardQuestion('초대를 열지 못했습니다',wizardError(e),[['ok','확인']])}
    }
    function openFamilyModal() {
selectApiShareMode(null);showSentTrial();byInviteId('tryKey').value='';byInviteId('fam-password').value='';
      document.getElementById('fam-provider').value = selectedProvider;
      document.getElementById('fam-apikey').value = getSavedApiKeys()[selectedProvider] || '';
      document.getElementById('fam-result-box').classList.add('hidden');
      document.getElementById('family-modal').classList.remove('hidden');
    }

    function closeFamilyModal() {
byInviteId('tryKey').value='';byInviteId('fam-apikey').value='';byInviteId('fam-password').value='';
      document.getElementById('family-modal').classList.add('hidden');
    }

const familyProviders=['gemini','openai','claude'];
async function sendInvite(id,share){
 const input=document.getElementById(id),url=input.value;
 if(!url)return;
 if(share&&navigator.share){
   try{await navigator.share({url});return}catch(e){if(e.name==='AbortError')return}
 }
 try{await navigator.clipboard.writeText(url)}
 catch{
   input.focus();input.select();input.setSelectionRange(0,url.length);
   try{if(!document.execCommand('copy'))throw Error()}catch{showToast('선택된 링크를 길게 눌러 복사해 주세요.',true);return}
 }
 showToast('링크 전체를 복사했어요. 카카오톡에 붙여넣으세요.');
}
function inviteButtons(id){
 const input=document.getElementById(id);
 input.onclick=()=>input.select();
 if(!navigator.share)return;
 const button=document.createElement('button');
 button.type='button';button.className='w-full dialog-choice';
 button.textContent='공유하기';button.onclick=()=>sendInvite(id,true);
 input.after(button);
}
inviteButtons('live-share-url');inviteButtons('fam-result-url');
    async function createFamilyEncryptedLink() {
      const provider = document.getElementById('fam-provider').value;
      const apiKey = document.getElementById('fam-apikey').value.trim();
      const password = document.getElementById('fam-password').value;
      if (!apiKey) { showToast('암호화할 API 키를 입력해 주세요.', true); return; }
      if (!password || password.length < 4) { showToast('가족 비밀번호를 4자 이상 입력해 주세요.', true); return; }

      try {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const aesKey = await deriveAesKeyFromPassword(password, salt);
        const index=familyProviders.indexOf(provider);if(index<0)throw Error();
        const plain=new TextEncoder().encode(String(index)+apiKey);
        const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plain);
        const packed=new Uint8Array(28+cipherBuf.byteLength);
        packed.set(salt);packed.set(iv,16);packed.set(new Uint8Array(cipherBuf),28);
const token=bytesToBase64Url(packed);
const issued=await newInvite('family',token);
byInviteId('famCode').value=issued.code;
byInviteId('famDeadline').textContent='가족 초대 코드 · 90일간 유효 · '+inviteDate(issued.end)+'까지';
byInviteId('fam-result-url').value=issued.url;
        document.getElementById('fam-result-box').classList.remove('hidden');document.getElementById('fam-password').value='';
        showToast('🔒 암호화된 가족 전용 링크가 생성되었습니다!');
      } catch (e) {
await wizardQuestion('가족 링크 생성 실패',wizardError(e),[['ok','확인']],e.diagnostic);
      }
    }

    async function unlockFamilyEncryptedLink() {
      const pw = document.getElementById('fam-unlock-password').value;
      if (!pw || !pendingEncryptedHash) return;
      try {
const compact=pendingEncryptedHash.startsWith('!');
const raw=base64UrlToBytes(compact?pendingEncryptedHash.slice(1):pendingEncryptedHash);
const payload=compact?{s:bytesToBase64Url(raw.slice(0,16)),i:bytesToBase64Url(raw.slice(16,28)),c:bytesToBase64Url(raw.slice(28))}:JSON.parse(new TextDecoder().decode(raw));
        const aesKey = await deriveAesKeyFromPassword(pw, base64UrlToBytes(payload.s));
        const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64UrlToBytes(payload.i) }, aesKey, base64UrlToBytes(payload.c));
const decoded=new TextDecoder().decode(plainBuf);
const obj=compact?{provider:decoded[0]==='G'?'gemini':familyProviders[Number(decoded[0])],apiKey:decoded.slice(1)}:JSON.parse(decoded);
        if(obj?.provider!=='gemini')throw Error('Gemini API 키만 사용할 수 있어요.');
        if (obj?.provider && obj?.apiKey) {
          const previous=getSavedApiKeys()[obj.provider];
          if(previous&&previous!==obj.apiKey&&await wizardQuestion('등록된 API 키를 바꿀까요?','현재 브라우저에 등록된 Gemini API 키를 공유받은 키로 교체합니다. 기존 키는 별도로 보관해 주세요. 체험판을 쓰는 중이라면 등록 후 종료되며 복귀할 수 없습니다.',[['yes','공유받은 키 사용'],['no','기존 키 유지']])!=='yes')return;
          if(liveRead(TRIAL_STORE).code&&await wizardQuestion('체험판을 종료하고 공유 API 키를 등록할까요?',TRIAL_PERSONAL_NOTICE+' 등록 후 키를 삭제해도 체험판으로 복귀하지 않습니다.',[['yes','등록하기'],['no','취소']])!=='yes')return;
          try{await registerPersonalGeminiKey(obj.apiKey)}catch(e){showToast(wizardError(e)+' 기존 키와 체험판은 유지됩니다.',true);return}
          selectedProvider = obj.provider;
          localStorage.setItem(STORAGE_KEYS.PROVIDER, obj.provider);
          selectProviderInWizard(obj.provider);
          updateStep1AiStatusBadge();
          document.getElementById('family-unlock-modal').classList.add('hidden');
          history.replaceState(null, '', window.location.pathname + window.location.search);
          showToast('공유받은 API 키를 등록했어요. 가이드북 자체는 공유되지 않습니다.');
        }
      } catch (e) {
        showToast('비밀번호가 일치하지 않거나 손상된 링크입니다.', true);
      }
    }

    // =========================================================================
    // 5. AI 호출 & 스크린샷 AI 자동 추출
    // =========================================================================
    function sleepMs(ms) { return new Promise(r => setTimeout(r, ms)); }

    function updateLoadingStatus(msg) {
      const el = document.getElementById('wiz-loading-status');
      if (el) el.textContent = msg;
const progress=document.querySelector('#updateProgress [role=status]');if(progress&&!progress.nextElementSibling.hidden)progress.textContent=msg;
    }

function guideSchema(kind){
 const S={type:'string'},B={type:'boolean'};
 const arr=(items,maxItems)=>({type:'array',items,...(maxItems?{maxItems}:{})});
 const fields=names=>Object.fromEntries(names.split(' ').map(k=>[k,S]));
 const obj=(properties,required=[])=>({type:'object',properties,additionalProperties:false,...(required.length?{required}:{})});
 if(kind==='translation')return obj(fields('langLabel langCode local pron'),['local','pron']);
 if(kind==='wiz-flight'){const seg=obj(fields('text from to departureDate departureTime arrivalDate arrivalTime'));return obj({flightsOut:arr(seg),flightsIn:arr(seg)})}
 if(kind==='wiz-dom-train'||kind==='wiz-dom-bus'){const leg=obj(fields('trainName from to departureDate departureTime arrivalDate arrivalTime'));return obj({out:leg,in:leg})}
 if(kind==='wiz-rental')return obj(fields('pickup returnTime pickupPlace returnPlace note bookingCode'));
 if(kind==='wiz-hotel')return obj({...fields('name checkIn checkOut bookingCode'),breakfast:B,dinner:B});
 if(kind==='st-receipt')return obj({title:S,amount:{type:'number'},currency:S});
 return obj(fields('category title datetime bookingCode detail'));
}
// Only repair separators outside strings. Never synthesize missing text or close a truncated document.
function parseGuidePart(source){
 try{return JSON.parse(source)}catch{}
 const tokens=source.match(/"(?:\\[\s\S]|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[^\s]/g)||[];
 const out=[],stack=[];
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i],prev=out.at(-1),parent=stack.at(-1);
  if(t===','&&[']','}'].includes(tokens[i+1]))continue;
  if(parent==='['&&prev===','&&t.startsWith('"')&&tokens[i+1]===':'&&stack.at(-2)==='{'){
   out.pop();out.push(']',',');stack.pop();
  }
  if(parent==='['&&((prev==='}'&&t==='{')||(prev?.startsWith('"')&&t.startsWith('"')&&tokens[i+1]!==':')||(prev===']'&&t==='[')))out.push(',');
  if(parent==='{'&&t.startsWith('"')&&tokens[i+1]===':'&&(prev===']'||prev==='}'||prev?.startsWith('"')))out.push(',');
  if(t==='}'&&parent==='['&&stack.at(-2)==='{'&&prev!==','&&prev!==':'){stack.pop();out.push(']')}
  if(t==='['||t==='{')stack.push(t);
  if(t===']'||t==='}')stack.pop();
  out.push(t);
 }
 return JSON.parse(out.join(' '));
}

function extractJsonFromText(rawText,field=''){
 if(rawText&&typeof rawText==='object'&&Array.isArray(rawText[field]))return rawText;
 const raw=String(rawText||'').trim();
 const result=[];
 let start=-1,quoted=false,slash=false,depth=0;
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(start<0){if(c==='{'){start=i;depth=1}continue}
  if(quoted){if(slash)slash=false;else if(c==='\\')slash=true;else if(c==='"')quoted=false;continue}
  if(c==='"')quoted=true;
  else if(c==='{')depth++;
  else if(c==='}'&&!--depth){
   try{const obj=parseGuidePart(raw.slice(start,i+1));if(!field||Array.isArray(obj[field]))result.push(obj)}catch{}
   start=-1;
  }
 }
 if(result.length){
  if(['items','hubPlacesData'].includes(field)&&result.length>1)
   return {[field]:result.flatMap(v=>v[field])};
  if(field==='timelineDays')return result.filter(v=>v.timelineDays.length&&v.timelineDays.every(d=>Array.isArray(d?.events)&&d.events.length)).sort((a,b)=>b.timelineDays.length-a.timelineDays.length)[0]||result[0];
  return result[0];
 }
 throw Error('AI 응답이 잘렸거나 형식이 맞지 않아 읽지 못했어요. 입력한 내용은 그대로예요. 잠시 후 다시 시도해 주세요.');
}
let limitedKey='',limitedUntil=0;
function requireGeminiKey(provider,key){
 if((isProxyKey(key)||isProxyGuestKey(key))&&isProxyMode())return;
 if(provider!=='gemini'||!String(key||'').trim())throw Error('Gemini API 키를 등록해 주세요.');
}
async function resolveAvailableGeminiModels(){return ['gemini-3.5-flash-lite']}
async function validatePersonalGeminiKey(key){
 requireGeminiKey('gemini',key);
 const [model]=await resolveAvailableGeminiModels();
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model,{method:'GET',headers:{'x-goog-api-key':key},signal:controller.signal,cache:'no-store'});
  const body=await r.json().catch(()=>null);
  if(!r.ok)throw geminiRequestError(r.status,body,'key-check',model);
  if(body?.name!=='models/'+model||(Array.isArray(body.supportedGenerationMethods)&&!body.supportedGenerationMethods.includes('generateContent')))throw Error('이 키로 사용할 Gemini 모델을 확인하지 못했습니다.');
 }finally{clearTimeout(timer)}
}
function geminiRetryDelay(res,body){
 const h=res.headers?.get('Retry-After'),d=body?.error?.details?.find(x=>String(x?.['@type']).endsWith('google.rpc.RetryInfo'))?.retryDelay;
 const seconds=h&&/^[0-9]+(?:\.[0-9]+)?$/.test(h)?Number(h):h?(Date.parse(h)-Date.now())/1000:d&&/^\d+(?:\.\d+)?s$/.test(d)?parseFloat(d):60;
 return Math.max(1000,Math.min(86400000,(Number.isFinite(seconds)?seconds:60)*1000));
}
function geminiCooldownError(kind,model,body){
 const e=geminiRequestError(429,body||{error:{status:'RESOURCE_EXHAUSTED'}},kind,model);
 const secs=Math.max(1,Math.ceil((limitedUntil-Date.now())/1000));
 e.message+=' 최소 '+(secs<60?secs+'초':Math.ceil(secs/60)+'분')+' 후 다시 시도하세요. 일일 한도는 별도입니다.';
 return e;
}
// Large schemas are for local checks only. Avoid expanding place fields in every nested list.
