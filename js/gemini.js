function geminiConfig(kind,limit){
 const config={responseMimeType:'application/json',maxOutputTokens:limit};
 if(['translation','wiz-flight','wiz-dom-train','wiz-dom-bus','wiz-rental','wiz-hotel','booking','st-receipt'].includes(kind))config.responseJsonSchema=guideSchema(kind);
 return config;
}
function geminiRequestError(code,body,kind,model){
 const service=body?.error||{};
 const status=['INVALID_ARGUMENT','FAILED_PRECONDITION','PERMISSION_DENIED','UNAUTHENTICATED','NOT_FOUND','RESOURCE_EXHAUSTED','UNAVAILABLE','INTERNAL'].includes(service.status)?service.status:'';
 const context=String(service.message||'')+' '+JSON.stringify(service.details||[]);
 const reason=['API_KEY_INVALID','API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','SERVICE_DISABLED','BILLING_DISABLED','API_KEY_EXPIRED'].find(k=>context.includes(k));
 let msg='Gemini가 요청을 처리하지 못했어요.';
 if(code===429)msg='공용 무료 API 요청이 일시적으로 몰려 429 한도에 도달했어요. 상단의 [내 API 키 등록]에서 본인 무료 Gemini API 키를 등록하면 문제가 해결될 가능성이 높습니다.';
 else if(code===503||code===500)msg='Gemini 서버가 일시적으로 응답하지 않아요. 잠시 후 다시 시도해 주세요.';
 else if(reason==='API_KEY_HTTP_REFERRER_BLOCKED')msg='이 키에 허용된 웹사이트 주소를 확인해 주세요.';
 else if(reason==='API_KEY_INVALID'||reason==='API_KEY_EXPIRED'||/api key (not valid|expired|invalid)/i.test(context))msg=kind==='key-check'?'입력한 Gemini API 키가 올바르지 않거나 만료됐어요. 키를 다시 확인해 주세요.':'저장된 Gemini 키가 올바르지 않거나 만료됐어요. 내 API키 등록에서 확인해 주세요.';
 else if(code===403||code===401||reason==='API_KEY_SERVICE_BLOCKED'||reason==='SERVICE_DISABLED')msg='이 키로 Gemini를 사용할 권한이 없어요. 키와 프로젝트의 서비스 설정을 확인해 주세요.';
 else if(code===404||/model .*not (found|supported)/i.test(context))msg='현재 프로젝트에서 이 Gemini 모델을 사용할 수 없어요.';
 else if(code===400){
  if(/schema|too many states|constraint/i.test(context))msg='Gemini가 요청한 응답 형식을 지원하지 않아요.';
  else if(/token limit|input token|too long|too large|context length/i.test(context))msg='한 번에 보낸 내용이 너무 길어요. 요청 사항이나 사진 크기를 줄여 주세요.';
  else if(/location|region|country/i.test(context))msg='현재 위치에서 Gemini를 이용할 수 있는지 확인해 주세요.';
  else if(status==='FAILED_PRECONDITION'||reason==='BILLING_DISABLED')msg='프로젝트의 무료 등급 이용 조건을 확인해 주세요.';
  else msg='Gemini가 요청을 받아들이지 않았어요. 아래 상세 오류에서 요청 종류를 확인해 주세요.';
 }
 const e=new Error(msg+' ('+code+')');
 e.httpStatus=code;
 const title=({timeline:'전체 여행 일정',dining:'식당·카페',hubs:'거점별 장소',items:'개별 장소',translation:'회화 번역','key-check':'API 키 확인'})[kind]||'예약 사진';
 // Do not echo raw provider messages, inputs, credentials, or arbitrary server fields.
 const field=context.match(/\b(responseJsonSchema|response_json_schema|responseSchema|responseMimeType|generationConfig|maxOutputTokens|inlineData|contents|temperature)\b/i)?.[0];
 const wDiag=body?._yeogiDiag;
 const diagLoc=wDiag?[wDiag.colo?'colo='+wDiag.colo:'',wDiag.doColo?'doColo='+wDiag.doColo:'',wDiag.route?'route='+wDiag.route:''].filter(Boolean).join('/'):'';
 e.diagnostic=[title,model,'HTTP '+code,status,reason,field,diagLoc].filter(Boolean).join(' · ');
 return e;
}
function responseIssue(reason){
 return Object.assign(new Error(reason),{responseIssue:true});
}
// Split only failed work. Keep successful results in the wizard until the user confirms.
async function recoverBatch(parts,label,ui,run,compact=false,allowPrompt=true,noAutoRetry=false){
 try{return await run(parts,compact)}
 catch(err){
  if(!err.responseIssue||noAutoRetry)throw err;
  if(parts.length>1){
   ui.show(label+' 응답을 나눠서 다시 받고 있어요','완료된 단계는 유지하고 실패한 부분만 나누어 요청합니다.');
   const mid=Math.ceil(parts.length/2);
   const left=await recoverBatch(parts.slice(0,mid),label,ui,run,true,allowPrompt,noAutoRetry);
   const right=await recoverBatch(parts.slice(mid),label,ui,run,true,allowPrompt,noAutoRetry);
   return left.concat(right);
  }
  if(!compact){
   ui.show(label+' 응답을 다시 받고 있어요','더 짧은 형식으로 한 번 더 요청합니다.');
   return recoverBatch(parts,label,ui,run,true,allowPrompt,noAutoRetry);
  }
  if(!allowPrompt)throw err;
  const subject=parts[0].title||parts[0].hubName||parts[0].date;
  const reason=label+' · '+subject+' — '+err.message;
  if(await ui.ask('이 부분만 다시 요청할까요?',reason+' 다른 단계는 다시 실행하지 않아요. 중단하면 기존 가이드북은 그대로예요.',[['retry','이 부분만 다시 요청'],['stop','입력 화면으로 돌아가기']])!=='retry')
   throw Object.assign(new Error(reason),{guideStopped:true});
  ui.show(label+' 요청 중',subject);
  return recoverBatch(parts,label,ui,run,true,allowPrompt,noAutoRetry);
 }
}
const PROGRESSIVE_THRESHOLD_DAYS = 6;
const PROGRESSIVE_CHUNK_DAYS = 3;

function tripPlannedTotalDays(p){
 if(!p?.startDate||!p?.endDate)return 0;
 const s=Date.parse(p.startDate),e=Date.parse(p.endDate);
 if(!Number.isFinite(s)||!Number.isFinite(e)||e<s)return 0;
 return 1+Math.round((e-s)/86400000);
}

function normalizeDayOutline(raw,totalDays){
 if(!Array.isArray(raw))return [];
 const out=[];
 const seen=new Set();
 for(const item of raw){
  if(!item||typeof item!=='object')continue;
  const d=Number(item.day);
  const summary=String(item.summary||item.theme||item.title||'').trim().slice(0,120);
  if(!Number.isSafeInteger(d)||d<1||(totalDays>0&&d>totalDays)||seen.has(d)||!summary)continue;
  seen.add(d);
  out.push({day:d,summary});
 }
 out.sort((a,b)=>a.day-b.day);
 return out;
}

function progressiveGuideStatus(data){
 const days=Array.isArray(data?.timelineDays)?data.timelineDays:[];
 const totalDays=tripPlannedTotalDays(data?.planInput)||days.length;
 const doneDays=days.length;
 const active=!!(data?.progressiveGen===true&&totalDays>=PROGRESSIVE_THRESHOLD_DAYS&&doneDays>0&&doneDays<totalDays);
 if(!active)return {incomplete:false,doneDays,totalDays,nextStart:0,nextEnd:0,remaining:0,nextRangeLabel:'',outlinePreview:''};
 const nextStart=doneDays+1;
 const nextEnd=Math.min(totalDays,doneDays+PROGRESSIVE_CHUNK_DAYS);
 const remaining=totalDays-doneDays;
 const nextRangeLabel=nextStart===nextEnd?`${nextStart}일차`:`${nextStart}~${nextEnd}일차`;
 const outline=Array.isArray(data?.dayOutline)?data.dayOutline:[];
 const outlinePreview=outline
  .filter(o=>o&&Number(o.day)>=nextStart&&Number(o.day)<=nextEnd&&o.summary)
  .map(o=>`Day ${o.day} ${o.summary}`)
  .join(' · ')
  .slice(0,160);
 return {incomplete:true,doneDays,totalDays,nextStart,nextEnd,remaining,nextRangeLabel,outlinePreview};
}

function collectVisitedPlaceNames(days,maxCount=36){
 const seen=new Set();
 const names=[];
 const push=raw=>{
  const s=String(raw||'').trim();
  if(!s||s.length<2||s.length>48)return;
  const k=typeof diningName==='function'?diningName(s):s.toLowerCase();
  if(!k||seen.has(k)||/^(체크인|체크아웃|아침|점심|저녁|간식|휴식|이동|출발|도착|공항|숙소|호텔)$/.test(s))return;
  seen.add(k);
  names.push(s);
 };
 for(const d of Array.isArray(days)?days:[]){
  for(const ev of d?.events||[]){
   if(ev?.basePoint)push(ev.basePoint);
   for(const pl of ev?.places||[])if(pl?.name)push(pl.name);
  }
 }
 return names.slice(0,maxCount);
}

async function requestSchedule(p,key,ui,prompt,opts={}){
 const total=tripPlannedTotalDays(p);
 const dates=Array.from({length:total},(_,i)=>({day:i+1,date:new Date(Date.parse(p.startDate)+i*86400000).toISOString().slice(0,10)}));
 const startDay=Math.max(1,Math.min(total,Number(opts.startDay||1)));
 const endDay=Math.max(startDay,Math.min(total,Number(opts.endDay||total)));
 const priorDays=Array.isArray(opts.priorDays)?opts.priorDays:[];
 const existingOutline=normalizeDayOutline(opts.dayOutline,total);
 const requestOutline=!!opts.requestOutline&&startDay===1&&endDay<total;
 let guide={};
 let collectedOutline=existingOutline;
 const days=[];
 async function run(part,compact){
  const start=part[0].day,end=part.at(-1).day;
  const prevDay=days.length?days.at(-1):priorDays.at(-1);
  const last=prevDay?.events?.at(-1);
  ui.show('일정을 만들고 있어요',start+'~'+end+'일차 / 전체 '+total+'일');
  const outlinePrompt=requestOutline&&start===1
   ?'\n[단계별 생성 · 전체 동선 뼈대 고정] 전체 '+total+'일 여행 중 이번에는 '+start+'~'+end+'일차 상세 timelineDays만 작성하되, 이후 일정을 이어 만들 때 동선·숙소·희망 방문지 배분이 흐트러지지 않도록 최상위 JSON에 "dayOutline":[{"day":1,"summary":"핵심 지역·테마·숙소 1줄 요약"}] 배열로 전체 1~'+total+'일치 1줄 개요를 빠짐없이 포함하세요.'
   :(collectedOutline.length?'\n[전체 '+total+'일 동선 개요(반드시 준수)] '+JSON.stringify(collectedOutline)+'.':'');
  const visitedList=start>1?collectVisitedPlaceNames([...priorDays,...days],36):[];
  const visitedPrompt=visitedList.length?' 이미 앞선 일정(1~'+(start-1)+'일차)에 포함된 방문지·식당('+JSON.stringify(visitedList)+')은 숙소 복귀·공항/역 이동 외에는 중복 추천하지 마세요.':'';
  const scope='\n전체 여행 날짜 중 다음 날짜만, 아래 day 번호 순서 그대로 timelineDays에 작성: '+JSON.stringify(part)+
   '. 여행 시작과 귀국은 전체 여행의 첫날(Day 1)과 마지막 날(Day '+total+')에만 적용. '+(last?'직전 일정 끝(Day '+(prevDay?.day||start-1)+'): '+JSON.stringify([last.title,last.basePoint||last.areaName||''])+'. ':'')+
   outlinePrompt+visitedPrompt+
   (start>1?' tripMeta는 빈 객체, reservations, phrases, checklistData, dayOutline은 생략. ':'')+
   (compact?' 이벤트별 설명은 한 문장. tips 생략, 이동만 transit 작성. 긴 부가 설명 생략.':'');
  const obj=await guideRequest(key,prompt+scope,'timeline',ui,p.mode);
  const list=obj.timelineDays;
  if(list.length!==part.length||list.some((d,i)=>Number(d.day)!==part[i].day))throw responseIssue('요청한 날짜와 일차가 맞지 않아요.');
  if(start===1&&!obj.tripMeta)throw responseIssue('여행 기본 정보가 누락됐어요.');
  if(start===1){
   guide=obj;
   const parsedOutline=normalizeDayOutline(obj.dayOutline,total);
   if(parsedOutline.length)collectedOutline=parsedOutline;
  }
  for(const [i,d] of list.entries()){
   const date=new Date(part[i].date+'T00:00:00Z');
   d.day=part[i].day;
   d.dateLabel=(date.getUTCMonth()+1)+'/'+date.getUTCDate()+'('+'일월화수목금토'[date.getUTCDay()]+')';
   days.push(d);
  }
  return list;
 }
 const sliceDates=dates.slice(startDay-1,endDay);
 for(let i=0;i<sliceDates.length;i+=5)await recoverBatch(sliceDates.slice(i,i+5),'일정',ui,run);
 return {...guide,timelineDays:days,...(collectedOutline.length?{dayOutline:collectedOutline}:{})};
}
async function requestRecommendations(key,ui,kind,instructions,requests,mode='international',allowPrompt=true){
 const dining=kind==='dining',field=dining?'items':'hubPlacesData';
 const label=dining?'식당·카페':'거점별 장소';
 const isPaidProxy=isProxyKey(key)&&isProxyMode()&&PAID_GROUNDING_KINDS.has(kind);
 return recoverBatch(requests,label,ui,async(part,compact)=>{
  const hint=compact?' 각 항목은 필수 이름·위치·known·분류와 안전 관련 정보 위주로 짧게 작성하고 긴 설명은 생략. ':'';
  const obj=await guideRequest(key,instructions+hint+' 입력 '+JSON.stringify(part),kind,ui,mode);
  const rows=Array.isArray(obj?.[field])?obj[field]:[];
  const matched=[],missing=[];
  for(let qi=0;qi<part.length;qi++){
   const q=part[qi];
   const row=dining
    ?(rows.find(r=>r&&r.id===q.id)||(part.length===1&&rows.length===1?rows[0]:(rows.length===part.length&&rows[qi]&&!rows[qi].id?rows[qi]:null)))
    :(rows.find(r=>r&&diningName(r.hubName)===diningName(q.hubName))||rows.find(r=>r&&r.hubId===q.hubId)||(part.length===1&&rows.length===1?rows[0]:(rows.length===part.length&&rows[qi]?rows[qi]:null)));
   if(!row){missing.push(q);continue}
   matched.push(dining?{...row,id:q.id}:{...row,hubId:q.hubId,hubName:q.hubName});
  }
  if(!matched.length){
   if(isPaidProxy)return [];
   throw responseIssue('요청한 장소나 시간대에 맞는 목록을 찾지 못했어요.');
  }
  // 유료 중계 모드에서는 누락 항목 재귀 호출로 유료 한도가 중복 차감되지 않도록 방지합니다.
  if(missing.length&&!isPaidProxy)matched.push(...await requestRecommendations(key,ui,kind,instructions,missing,mode,allowPrompt));
  return matched;
 },false,allowPrompt,isPaidProxy);
}

function checkGuideShape(text,kind){
 const field=({timeline:'timelineDays',dining:'items',items:'items',hubs:'hubPlacesData'})[kind];
 if(!field)return;
 let obj;
 try{obj=extractJsonFromText(text,field)}
 catch{
  // Accept complete JSON blocks inside prose/fences or alternate container keys, never close truncated JSON.
  const rawStr=String(text||'').trim();
  const candidates=[];
  for(const m of rawStr.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi))if(m[1])candidates.push(m[1].trim());
  candidates.push(rawStr.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim());
  const firstObj=rawStr.indexOf('{'),lastObj=rawStr.lastIndexOf('}');
  if(firstObj>=0&&lastObj>firstObj)candidates.push(rawStr.slice(firstObj,lastObj+1));
  const firstArr=rawStr.indexOf('['),lastArr=rawStr.lastIndexOf(']');
  if(kind!=='timeline'&&firstArr>=0&&lastArr>firstArr)candidates.push(rawStr.slice(firstArr,lastArr+1));

  for(const cand of candidates){
   if(!cand)continue;
   let value;
   try{value=parseGuidePart(cand)}catch{continue}
   if(!value||typeof value!=='object')continue;
   const list=value?.[field]??value?.data?.[field]??(kind==='hubs'?(value?.hubs??value?.places??value?.results):kind==='dining'?(value?.slots??value?.results??value?.places):(value?.places??value?.candidates??value?.results))??value;
   if(kind==='timeline'&&Array.isArray(value?.timelineDays)){obj=value;break}
   if(kind==='timeline'&&Array.isArray(value?.data?.timelineDays)){obj=value.data;break}
   if(kind==='timeline'&&Array.isArray(value?.days)){obj={...value,timelineDays:value.days};break}
   if(kind!=='timeline'&&Array.isArray(list)){obj={[field]:list};break}
   if(kind==='dining'&&list&&(Array.isArray(list.food)||Array.isArray(list.cafe))){obj={items:[list]};break}
   if(kind==='hubs'&&list?.categories&&typeof list.categories==='object'){obj={hubPlacesData:[list]};break}
  }
  if(!obj)throw responseIssue('응답이 완전한 JSON 목록이 아니에요.');
 }
 const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const list=x=>x==null||Array.isArray(x)&&x.every(record);
 const invalid=()=>{throw responseIssue('추천 목록의 항목 구성이 맞지 않아요.')};
 if(!list(obj[field]))invalid();
 if(kind==='timeline'){
  if(!obj.timelineDays.length||(obj.tripMeta!=null&&!record(obj.tripMeta))||(obj.reservations!=null&&!record(obj.reservations))||!list(obj.phrases)||!list(obj.checklistData)||!list(obj.reservations?.flights)||!list(obj.reservations?.hotels))invalid();
  for(const key of ['transportSummary','budgetSummary'])if(obj.reservations?.[key]!=null&&!Array.isArray(obj.reservations[key]))invalid();
  for(const day of obj.timelineDays){
   if(!list(day.mapStops)||!list(day.events)||!day.events?.length)invalid();
   for(const ev of day.events)if(typeof ev.title!=='string'||!ev.title.trim()||!list(ev.places)||(ev.tips!=null&&!Array.isArray(ev.tips)))invalid();
  }
 }
 if(kind==='dining'&&obj.items.some(r=>!(Array.isArray(r.food)||Array.isArray(r.cafe))||!list(r.food)||!list(r.cafe)))invalid();
 if(kind==='hubs'&&obj.hubPlacesData.some(h=>!record(h.categories)||(!placeText(h.hubName)&&!placeText(h.hubId))||!Object.values(h.categories).every(list)))invalid();
 return obj;
}

async function requestGemini(provider,key,parts,limit,kind,mode='international'){
 requireGeminiKey(provider,key);
 const [model]=await resolveAvailableGeminiModels();
 const isGuestProxy=isProxyGuestKey(key)&&isProxyMode();
 const useProxy=(isProxyKey(key)&&isProxyMode())||isGuestProxy;
 if(!useProxy&&key===limitedKey&&Date.now()<limitedUntil)throw geminiCooldownError(kind,model);

 let res;
 if(useProxy){
  const token=isGuestProxy?unwrapProxyGuestToken(key):getValidGoogleAuthToken();
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  res=await fetch(getProxyWorkerUrl()+'/api/gemini',{
   method:'POST',
   headers,
   body:JSON.stringify({kind,mode,parts,generationConfig:geminiConfig(kind,limit)})
  });
 }else{
  res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
   method:'POST',
   headers:{'Content-Type':'application/json','x-goog-api-key':key},
   body:JSON.stringify({contents:[{parts}],generationConfig:geminiConfig(kind,limit)})
  });
 }

 if(!res.ok){
  let body;try{body=await res.json()}catch{}
  if(body?._yeogiMeta&&!isGuestProxy)applyProxyMeta(body._yeogiMeta);
  const proxyCode=body?.error?.code||'';
  if(useProxy&&proxyCode==='BUDGET_STOP'){
   const err=Error(body.error.message);err.httpStatus=403;err.budgetStop=true;throw err;
  }
  if(isGuestProxy){
   if(res.status===429||proxyCode==='GUEST_QUOTA_EXCEEDED'){
    throw Error(body?.error?.message||'오늘 공유 링크의 무료 번역·영수증 한도에 도달했습니다. 내일 다시 이용하거나 [내 API 키 등록]에 본인 무료 키를 등록해 주세요.');
   }
   throw Error(body?.error?.message||'공유 링크의 무료 번역·영수증 인증에 실패했습니다. 제작자에게 새 공유 링크를 요청해 주세요.');
  }
  if(useProxy&&(res.status===401||['LOGIN_REQUIRED','INVALID_TOKEN','TOKEN_EXPIRED','AUD_MISMATCH','SESSION_EXPIRED','INVALID_SESSION','SESSION_DISABLED'].includes(proxyCode))){
   clearStoredGoogleAuth();
   paintProxyUi();
   openGoogleLoginDialog();
   throw Error(body?.error?.message||'구글 로그인이 필요합니다. 로그인 후 다시 시도해 주세요.');
  }
  if(useProxy&&(res.status===403||['USER_LIMIT_REACHED','NOT_ALLOWED_EMAIL','FORBIDDEN_ORIGIN'].includes(proxyCode))){
   throw Error(body?.error?.message||'접근 권한이 없거나 최대 이용 인원을 초과했습니다.');
  }
  if(useProxy&&proxyCode==='PAID_QUOTA_EXCEEDED'){
   proxyStatus.paidExhausted=true;
   proxyStatus.fallbackToFree=true;
   paintProxyUi();
  }
  if(useProxy&&['MISSING_SERVER_KEY','AUTH_NOT_CONFIGURED'].includes(proxyCode)){
   throw Error(body?.error?.message||'Cloudflare Worker 환경변수 설정이 필요합니다.');
  }
  const errCtx=String(body?.error?.message||'')+' '+String(body?.error?.status||'');
  const isRegionBlock=res.status===400&&(/location|region|country|FAILED_PRECONDITION/i.test(errCtx));
  if(useProxy&&!isGuestProxy&&(res.status===429||isRegionBlock)){
   const fallbackPersonal=(getSavedApiKeys().gemini||'').trim();
   if(fallbackPersonal){
    console.info('[Yeogi] Worker Gemini 오류('+res.status+') -> 브라우저(한국 IP) 개인 API 키로 자동 전환');
    return requestGemini(provider,fallbackPersonal,parts,limit,kind,mode);
   }
  }
  if(res.status===429){
   const explicitMs=extractExplicitRetryMs(res,body);
   const isDaily=isDailyQuota429(body);
   if(!useProxy){
    limitedKey=key;
    limitedUntil=Date.now()+(explicitMs||15000);
    const ce=geminiCooldownError(kind,model,body);
    ce.retryAfterMs=explicitMs;
    ce.isDailyLimit=isDaily;
    throw ce;
   }
   const pe=geminiRequestError(429,body,kind,model);
   pe.retryAfterMs=explicitMs;
   pe.isDailyLimit=isDaily;
   throw pe;
  }
  throw geminiRequestError(res.status,body,kind,model);
 }

 const data=await res.json().catch(()=>{throw responseIssue('AI 응답 본문을 읽을 수 없어요.')}),candidate=data.candidates?.[0];
 if(data?._yeogiMeta)applyProxyMeta(data._yeogiMeta);
 if(candidate?.finishReason==='MAX_TOKENS')throw responseIssue('응답이 출력 길이 한도에서 끊겼어요.');
 const text=candidate?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('');
 if(!text&&candidate?.finishReason==='STOP')throw responseIssue('응답 내용이 비어 있어요.');
 if(!text)throw Error('AI 응답이 비어 있어요. 입력한 내용은 유지됩니다.');
 const parsed=checkGuideShape(text,kind);
 const groundingChunks=candidate?.groundingMetadata?.groundingChunks;
 if(parsed&&PAID_GROUNDING_KINDS.has(kind)){
  if(Array.isArray(groundingChunks)&&groundingChunks.length){
   enrichResultWithGrounding(parsed,groundingChunks,kind,mode);
  }
 }
 return parsed??text;
}
let lastGuideAiAt=0;
let GUIDE_AI_MIN_GAP_MS=1200;
function extractExplicitRetryMs(res,body){
 const h=res?.headers?.get?.('Retry-After');
 const d=body?.error?.details?.find?.(x=>String(x?.['@type']||'').endsWith('google.rpc.RetryInfo'))?.retryDelay;
 let seconds=0;
 if(h){
  seconds=/^[0-9]+(?:\.[0-9]+)?$/.test(h)?Number(h):(Date.parse(h)-Date.now())/1000;
 }else if(d&&/^\d+(?:\.\d+)?s$/.test(d)){
  seconds=parseFloat(d);
 }
 if(!Number.isFinite(seconds)||seconds<=0)return 0;
 return Math.max(1000,Math.min(60000,Math.ceil(seconds*1000)));
}
function isDailyQuota429(body){
 const msg=String(body?.error?.message||'')+' '+JSON.stringify(body?.error?.details||[]);
 return /PerDay|GenerateRequestsPerDay|daily\s*limit|일일\s*한도/i.test(msg);
}
// Retry only the failed generation request, never a save or a completed batch.
async function guideRequest(key,prompt,kind,ui,mode='international'){
 const provider=selectedProvider,delays503=[2,5],delays429=[14,24];
 let try503=0,try429=0;
 for(;;){
  if(GUIDE_AI_MIN_GAP_MS>0&&lastGuideAiAt>0){
   const waitGap=GUIDE_AI_MIN_GAP_MS-(Date.now()-lastGuideAiAt);
   if(waitGap>0)await sleepMs(waitGap);
  }
  lastGuideAiAt=Date.now();
  try{return await callSelectedAiApi(provider,key,prompt,kind,mode)}
  catch(err){
   const label=kind==='timeline'?'일정 생성':'장소 추천';
   if(err.httpStatus===503&&try503<delays503.length){
    const seconds=delays503[try503++];
    ui?.show?.('Gemini가 잠시 응답하지 않아요',seconds+'초 후 '+label+' 요청을 다시 보냅니다. ('+try503+'/'+delays503.length+')');
    await sleepMs(seconds*1000);
    ui?.show?.(label+' 요청을 다시 보냈어요','Gemini의 응답을 기다리고 있어요.');
    continue;
   }
   if(err.httpStatus===429&&!err.budgetStop&&!err.isDailyLimit&&try429<delays429.length){
    const fallbackSec=delays429[try429++];
    const explicitSec=err.retryAfterMs?Math.min(35,Math.max(6,Math.ceil(err.retryAfterMs/1000))):0;
    const waitSec=explicitSec||fallbackSec;
    for(let rem=waitSec;rem>0;rem--){
     ui?.show?.('무료 AI 분당 한도 때문에 잠시 쉬고 있어요',rem+'초 후 자동으로 '+label+'을(를) 이어서 진행합니다. ('+try429+'/'+delays429.length+') · 창을 닫지 마세요');
     await sleepMs(1000);
    }
    if(key===limitedKey)limitedUntil=0;
    ui?.show?.(label+' 요청을 다시 보냈어요','무료 AI 한도가 회복되어 이어서 진행하고 있어요.');
    continue;
   }
   throw err;
  }
 }
}
async function callSelectedAiApi(provider,apiKey,prompt,kind='items',mode='international'){
 return requestGemini(provider,apiKey,[{text:prompt+'\nJSON 객체 하나만 출력. 설명과 팁은 짧은 한 문장.'+(kind==='timeline'?' 지정한 날짜와 day 번호만 빠짐없이 작성.':'')}],16384,kind,mode);
}
    function readImageFileCompressed(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했습니다.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('지원하지 않는 이미지 형식입니다.'));
          img.onload = () => {
            const maxDim = 1400;
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w >= h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
              else { w = Math.round(w * (maxDim / h)); h = maxDim; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
            const base64Data = dataUrl.split(',')[1];
            canvas.width = 0; canvas.height = 0;
            resolve({ base64Data, mimeType: 'image/jpeg' });
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

async function callSelectedAiVisionApi(provider,apiKey,prompt,base64Data,mimeType,kind){
 return requestGemini(provider,apiKey,[{text:prompt},{inlineData:{mimeType,data:base64Data}}],2048,kind);
}
    const SHOT_INPUT_MAP = {
      'wiz-flight': 'wiz-flight-shot-input',
      'wiz-dom-train': 'wiz-train-shot-input',
      'wiz-dom-bus': 'wiz-bus-shot-input',
      'wiz-rental': 'wiz-rental-shot-input',
      'wiz-hotel': 'wiz-hotel-shot-input',
      'tab-booking': 'booking-shot-input'
    };
    const SHOT_TITLE_MAP = {
      'wiz-flight': '📷 항공권 예약 현황 스크린샷 자동입력',
      'wiz-dom-train': '📷 KTX·SRT 예약 현황 스크린샷 읽기',
      'wiz-dom-bus': '📷 고속·시외버스 예매 스크린샷 읽기',
      'wiz-rental': '📷 렌터카 예약 스크린샷 읽기',
      'wiz-hotel': '📷 숙소 예약 스크린샷 읽기',
      'tab-booking': '📷 예약 스크린샷 자동 읽기'
    };
    let activeShotContext = null;

    function isDesktopScreenshotEnv() {
      const ua = navigator.userAgent || '';
      if (/Android|iPhone|iPad|iPod/i.test(ua)) return false;
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) return false;
      return true;
    }

    function openShotPickerDialog(targetType, extraCtx = {}) {
      const dlg = document.getElementById('shot-picker-dialog');
      if (!dlg) {
        const fi = document.getElementById(SHOT_INPUT_MAP[targetType]);
        if (fi) { fi.value = ''; fi.click(); }
        return;
      }
      activeShotContext = { targetType, ...extraCtx };
      document.getElementById('shot-picker-title').textContent = SHOT_TITLE_MAP[targetType] || '📷 스크린샷 가져오기';
      document.getElementById('shot-picker-status').textContent = '';
      document.getElementById('shot-drop-zone').classList.remove('is-dragover');
      if (!dlg.open) dlg.showModal();
      document.getElementById('shot-drop-zone').focus({ preventScroll: true });
    }

    function closeShotPickerDialog() {
      const dlg = document.getElementById('shot-picker-dialog');
      if (dlg?.open) dlg.close();
      activeShotContext = null;
    }

    function pickShotFromDisk() {
      const ctx = activeShotContext;
      if (!ctx) return;
      const fi = document.getElementById('shot-picker-file-input');
      if (fi) { fi.value = ''; fi.click(); }
    }

    async function pasteShotFromClipboardButton() {
      const statusEl = document.getElementById('shot-picker-status');
      if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
        if (statusEl) statusEl.textContent = '이 브라우저는 버튼 붙여넣기를 지원하지 않아요. 키보드에서 Ctrl+V (Mac: ⌘+V)를 눌러 주세요.';
        return;
      }
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find(t => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const ctx = activeShotContext;
            closeShotPickerDialog();
            if (ctx) await processScreenshotFile(blob, ctx.targetType, ctx);
            return;
          }
        }
        if (statusEl) statusEl.textContent = '클립보드에 이미지가 없어요. 스크린샷을 캡처한 뒤 다시 눌러 주세요.';
      } catch (e) {
        if (statusEl) statusEl.textContent = '클립보드 권한이 필요하거나 차단됐어요. 키보드에서 Ctrl+V (Mac: ⌘+V)를 바로 눌러 주세요.';
      }
    }

    async function triggerScreenshotExtract(targetType) {
      if (targetType === 'tab-booking' && blockSampleOnlyFeature('AI 예약 스크린샷 자동 입력')) return;
      const id=targetType==='tab-booking'?currentTripId:updating?.id;
      if(id&&!mayEditGuide(id))return;
      const apiKey = id?await guideActionKey('edit',id):availableKey();
      if (isProxyKey(apiKey) && !(await ensureProxyReadyForAction('utility'))) return;
      if (!apiKey) {
        showToast('스크린샷 자동 입력을 사용하려면 먼저 AI API 키를 등록해 주세요!', true);
        openApiModal();
        return;
      }
      const fileInput = document.getElementById(SHOT_INPUT_MAP[targetType]);
      const extraCtx = targetType === 'wiz-hotel' ? { targetRow: fileInput?.hotelTarget || null } : {};
      if (isDesktopScreenshotEnv()) {
        openShotPickerDialog(targetType, extraCtx);
        return;
      }
      if (fileInput) { fileInput.value = ''; fileInput.click(); }
    }

    async function handleScreenshotFileSelected(event, targetType) {
      const fileInput = event.target;
      const file = fileInput?.files?.[0];
      if (!file) return;
      const extraCtx = { fileInput, targetRow: targetType === 'wiz-hotel' ? fileInput?.hotelTarget || null : null };
      await processScreenshotFile(file, targetType, extraCtx);
    }

    function applyExtractedFlightSegments(dir, list) {
      if (!Array.isArray(list) || !list.length) return false;
      let legs = list.map(seg => {
        const leg = normalizeFlightLeg(seg);
        if (!leg.dates[1] && leg.dates[0]) leg.dates[1] = leg.dates[0];
        return leg;
      }).filter(hasFlightLegContent);
      if (!legs.length) return false;
      if (currentWizardMode === 'domestic' && legs.length > 1) legs = [mergeLegsToDirect(legs)];
      flightState[dir] = legs;
      renderFlightCards();
      return true;
    }

    async function processScreenshotFile(file, targetType, extraCtx = {}) {
      const fileInput = extraCtx.fileInput || null;
      if (!file) return;
      const id=targetType==='tab-booking'?currentTripId:updating?.id;
      if(id&&!mayEditGuide(id))return;
      const apiKey = id?await guideActionKey('edit',id):availableKey();
      if (!apiKey) { if (fileInput) fileInput.value = ''; openApiModal(); return; }

      const btnMap = {
        'wiz-flight': 'wiz-flight-shot-btn',
        'wiz-dom-train': 'wiz-train-shot-btn',
        'wiz-dom-bus': 'wiz-bus-shot-btn',
        'wiz-rental': 'wiz-rental-shot-btn',
        'wiz-hotel': 'wiz-hotel-shot-btn',
        'tab-booking': 'booking-shot-btn'
      };
      const targetRow = targetType === 'wiz-hotel' ? (extraCtx.targetRow || fileInput?.hotelTarget || null) : null;
      const btn = targetRow?.querySelector('.hotelShot') || document.getElementById(btnMap[targetType]);
      const origText = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = '✨ 텍스트 추출 중...'; }

      try {
        const { base64Data, mimeType } = await readImageFileCompressed(file);
        let prompt = '';
        if (targetType === 'wiz-dom-train') {
          prompt = '이 KTX·SRT 열차 예약 현황 또는 승차권 스크린샷에서 가는 편(out)과 오는 편(in)의 열차명·번호(trainName, 예: KTX 805 / SRT 312), 출발역(from), 도착역(to), 출발 날짜(departureDate: YYYY-MM-DD), 출발 24시간 시각(departureTime: HH:MM), 도착 날짜(arrivalDate: YYYY-MM-DD), 도착 24시간 시각(arrivalTime: HH:MM)을 추출하세요. 편도 1건만 보이면 가는 편(out)에 넣고 오는 편(in)은 빈 문자열로 두세요. 도착 날짜가 따로 없고 당일 도착이면 arrivalDate는 출발 날짜와 같거나 빈 문자열로 두세요. 추측·시간표 검색·예약번호·개인정보 금지, 스크린샷에 없는 값은 빈 문자열. JSON {"out":{"trainName":"","from":"","to":"","departureDate":"","departureTime":"","arrivalDate":"","arrivalTime":""},"in":{"trainName":"","from":"","to":"","departureDate":"","departureTime":"","arrivalDate":"","arrivalTime":""}}';
        } else if (targetType === 'wiz-dom-bus') {
          prompt = '이 고속·시외버스 예매 현황 또는 모바일 승차권 스크린샷에서 가는 편(out)과 오는 편(in)의 버스 등급·회사명(trainName, 예: 우등 / 프리미엄 동부고속), 출발 터미널(from), 도착 터미널(to), 출발 날짜(departureDate: YYYY-MM-DD), 출발 24시간 시각(departureTime: HH:MM), 도착 날짜(arrivalDate: YYYY-MM-DD), 도착 24시간 시각(arrivalTime: HH:MM)을 추출하세요. 편도 1건만 보이면 가는 편(out)에 넣고 오는 편(in)은 빈 문자열로 두세요. 도착 시각이나 날짜가 스크린샷에 없으면 빈 문자열로 두세요. 추측·시간표 검색·예약번호·개인정보 금지. JSON {"out":{"trainName":"","from":"","to":"","departureDate":"","departureTime":"","arrivalDate":"","arrivalTime":""},"in":{"trainName":"","from":"","to":"","departureDate":"","departureTime":"","arrivalDate":"","arrivalTime":""}}';
        } else if (targetType === 'wiz-flight') {
          prompt = '이 항공권 예약 현황 스크린샷에서 가는 편(flightsOut)과 오는 편(flightsIn) 구간 정보를 순서대로 추출해 순수 JSON만 응답하세요. 경유가 있으면 구간별로 배열에 나누어 담으세요. 각 구간은 {"text":"항공사·편명(예: EY0823 에티하드항공)","from":"출발 공항명","to":"도착 공항명","departureDate":"YYYY-MM-DD","departureTime":"HH:MM","arrivalDate":"YYYY-MM-DD","arrivalTime":"HH:MM"} 형식이며, 스크린샷에 없는 값은 빈 문자열로 두세요. 추측 금지.';
        } else if (targetType === 'wiz-rental') {
          prompt = '이 렌터카 예약 스크린샷에서 정보를 추출해 순수 JSON만 응답하세요. 스크린샷에 없는 값은 빈 문자열로 두세요: {"pickup":"YYYY-MM-DDTHH:MM","returnTime":"YYYY-MM-DDTHH:MM","pickupPlace":"인수 지점·장소명","returnPlace":"반납 지점·장소명","note":"차종·카시트·옵션 메모","bookingCode":"예약번호"}';
        } else if (targetType === 'wiz-hotel') {
          prompt = '이 숙소 예약 스크린샷에서 정보를 추출해 순수 JSON만 응답하세요: {"name":"숙소명","checkIn":"YYYY-MM-DD","checkOut":"YYYY-MM-DD","breakfast":true,"dinner":false,"bookingCode":"예약번호"}';
        } else {
          prompt = '이 예약 스크린샷에서 정보를 추출해 순수 JSON만 응답하세요: {"category":"flight|hotel|rental|activity|transport|food|etc","title":"예약명","datetime":"일시","bookingCode":"예약번호","detail":"핵심 메모"}';
        }

        const raw = await callSelectedAiVisionApi(selectedProvider, apiKey, prompt, base64Data, mimeType, targetType);
        const parsed = extractJsonFromText(raw);

        if (targetType === 'wiz-dom-train' || targetType === 'wiz-dom-bus') {
          const kind = targetType === 'wiz-dom-bus' ? 'bus' : 'train';
          const stateObj = domTicketState[kind];
          const label = kind === 'bus' ? '버스 예매' : '열차 예약';
          const outLeg = cleanTicketLeg(parsed.out || {});
          const inLeg = cleanTicketLeg(parsed.in || {});
          const hasOut = hasTrainLegContent(outLeg);
          const hasIn = hasTrainLegContent(inLeg);
          if (!hasOut && !hasIn) {
            showToast(`${label} 현황에서 출발·도착 장소와 일시를 읽지 못했어요. 직접 입력해 주세요.`, true);
            return;
          }
          if (hasOut && !hasIn) {
            const existingOut = hasTrainLegContent(stateObj.out);
            const existingIn = hasTrainLegContent(stateObj.in);
            const endDate = document.getElementById('wiz-end-date')?.value || '';
            const startDate = document.getElementById('wiz-start-date')?.value || '';
            const placeInReturn = existingOut && !existingIn && (!outLeg.departureDate || outLeg.departureDate === endDate || (startDate && outLeg.departureDate > startDate));
            stateObj[placeInReturn ? 'in' : 'out'] = outLeg;
          } else {
            if (hasOut) stateObj.out = outLeg;
            if (hasIn) stateObj.in = inLeg;
          }
          choosePlan(kind, 1);
          renderDomesticTicketCards();
          showToast(`✅ ${label} 정보(출발·도착 시각 포함)를 추출해 입력했습니다! 내용을 확인해 주세요. (사진은 즉시 폐기됨)`);
        } else if (targetType === 'wiz-flight') {
          const outOk = applyExtractedFlightSegments('out', parsed.flightsOut);
          const inOk = applyExtractedFlightSegments('in', parsed.flightsIn);
          if (!outOk && !inOk) {
            showToast('항공권 스크린샷에서 구간 정보를 읽지 못했어요. 직접 입력해 주세요.', true);
            return;
          }
          choosePlan('air', 1);
          showToast('✅ 항공편 정보를 추출해 입력했습니다! (사진은 즉시 폐기됨)');
        } else if (targetType === 'wiz-rental') {
          if (parsed.pickup) document.getElementById('wiz-rental-pickup').value = parsed.pickup;
          if (parsed.returnTime) document.getElementById('wiz-rental-return').value = parsed.returnTime;
          if (parsed.pickupPlace) document.getElementById('wiz-rental-pickup-place').value = parsed.pickupPlace.trim().slice(0, 100);
          if (parsed.returnPlace) document.getElementById('wiz-rental-return-place').value = parsed.returnPlace.trim().slice(0, 100);
          if (parsed.note) document.getElementById('wiz-rental-note').value = parsed.note;
          if (parsed.bookingCode) document.getElementById('wiz-rental-code').value = parsed.bookingCode;
          choosePlan('rent', 1);
          paintRental();
          showToast('✅ 렌터카 정보(인수·반납 일시 및 장소)를 추출해 입력했습니다! (사진은 즉시 폐기됨)');
        } else if (targetType === 'wiz-hotel') {
          if (!targetRow?.isConnected) return;
          for (const key of ['name', 'checkIn', 'checkOut', 'bookingCode']) {
            const field = targetRow.querySelector('.hotel-' + (key === 'bookingCode' ? 'code' : key.toLowerCase()));
            if (parsed[key]) field.value = parsed[key];
          }
          if (typeof parsed.breakfast === 'boolean') targetRow.querySelector('.hotel-bf').checked = parsed.breakfast;
          if (typeof parsed.dinner === 'boolean') targetRow.querySelector('.hotel-dn').checked = parsed.dinner;
          targetRow.querySelector('.confirmed').checked = true;
          showToast('✅ 숙소 예약 정보를 추출해 추가했습니다! (사진은 즉시 폐기됨)');
        } else if (targetType === 'tab-booking') {
          document.getElementById('booking-form-category').value = BOOKING_CATEGORY_META[parsed.category] ? parsed.category : 'etc';
          document.getElementById('booking-form-title').value = parsed.title || '';
          document.getElementById('booking-form-datetime').value = parsed.datetime || '';
          document.getElementById('booking-form-code').value = parsed.bookingCode || '';
          document.getElementById('booking-form-detail').value = parsed.detail || '';
          showToast('✅ 스크린샷에서 예약 정보를 채웠습니다! 확인 후 저장하세요. (사진은 즉시 폐기됨)');
        }
      } catch (err) {
        showToast(`스크린샷 인식 오류: ${err.message || err}`, true);
      } finally {
        if (fileInput) fileInput.value = '';
        if (btn) { btn.disabled = false; btn.textContent = origText; }
      }
    }

