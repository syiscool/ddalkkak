const retry82=new Map(),volatile82=new Map(),resolvingConflict85=new Set();
function state82(id){
 const key=libraryKey('cloud82.'+id);
 try{return JSON.parse(localStorage.getItem(key)||'null')||volatile82.get(key)||{}}catch{return volatile82.get(key)||{}}
}
function mark82(id,status,ts,attempt=0,serverTs=undefined,reason=''){
 const key=libraryKey('cloud82.'+id);
 const prev=status?state82(id):{};
 const nextServerTs=serverTs!==undefined?serverTs:prev.serverTs;
 const nextReason=status==='conflict'?(reason||prev.reason||'stale'):'';
 const v=status?{status,ts,attempt,...(nextServerTs?{serverTs:Number(nextServerTs)}:{}),...(nextReason?{reason:nextReason}:{})}:{};
 clearTimeout(retry82.get(id));retry82.delete(id);
 if(status)volatile82.set(key,v);else volatile82.delete(key);
 try{if(status)localStorage.setItem(key,JSON.stringify(v));else localStorage.removeItem(key)}catch{}
 document.querySelectorAll('[data-cloud82]').forEach(el=>{if(el.dataset.cloud82===id)el.innerHTML=label82(id)});
}
function label82(id){
 const st=state82(id),s=st.status;
 if(!activeLibrary||legacyOpen)return '기기에만 저장됨';
 if(s==='saved')return '✓ 클라우드 저장 완료';
 if(s==='conflict'){
  const isDel=st.reason==='deleted';
  const msg=isDel?'다른 기기에서 삭제된 여행이라 자동 저장을 멈췄어요.':'다른 기기에서 먼저 수정되어 자동 저장을 멈췄어요.';
  const copyTxt=isDel?'내 내용으로 새 사본 저장':'내 내용으로 사본 저장';
  const pullTxt=isDel?'서버 삭제 반영':'서버 최신본 불러오기';
  return `<div class="cloud82-conflict"><span class="cloud82-conflict-msg">⚠️ ${msg}</span><div class="cloud82-conflict-actions"><button type="button" class="cloud82-copy" onclick="event.stopPropagation();resolveConflictCopy85(this.closest('[data-cloud82]').dataset.cloud82)">${copyTxt}</button><button type="button" class="cloud82-pull" onclick="event.stopPropagation();resolveConflictServer85(this.closest('[data-cloud82]').dataset.cloud82)">${pullTxt}</button></div></div>`;
 }
 if(s==='busy'&&(tripWrites.has(id)||cloudPushTimers.has(id)))return '클라우드 저장 중…';
 if(s)return '<button type="button" onclick="event.stopPropagation();retryOne82(this.parentElement.dataset.cloud82)">기기에 저장됨 · '+(navigator.onLine?'클라우드 저장 재시도':'연결 대기')+'</button>';
 return '기기에 저장됨';
}
function tag82(id){return `<div class="cloud82" data-cloud82="${escapeHtml(id)}" role="status">${label82(id)}</div>`}
function refreshOpenGuideAfterCloudSync(updatedCurrent,removedCurrent){
 const guideView=document.getElementById('guide-view');
 if(!guideView||guideView.classList.contains('hidden'))return;
 if(removedCurrent){
  showHomeView();
  showToast('다른 기기에서 삭제된 여행이라 목록으로 이동했어요.');
  return;
 }
 if(!updatedCurrent)return;
 const active=document.activeElement;
 const busyEditing=!!(
  (typeof inlineEditDraft!=='undefined'&&inlineEditDraft)||
  (typeof titleEditId!=='undefined'&&titleEditId)||
  (typeof editingMemoId!=='undefined'&&editingMemoId)||
  (typeof isBookingFormOpen!=='undefined'&&isBookingFormOpen)||
  (typeof editingBookingId!=='undefined'&&editingBookingId)||
  (typeof editingExpenseId!=='undefined'&&editingExpenseId)||
  (typeof editingMemberId!=='undefined'&&editingMemberId)||
  (active&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))
 );
 if(busyEditing){
  if(typeof liveRefreshPending!=='undefined')liveRefreshPending=true;
  showToast('다른 기기에서 수정된 내용이 있어요. 편집을 마치면 반영돼요.');
  return;
 }
 const maxDay=Math.max(0,(currentTripData?.timelineDays?.length||1)-1);
 if(typeof currentDayIndex==='number'&&currentDayIndex>maxDay)currentDayIndex=maxDay;
 if(typeof updateHeaderWishlistBadge==='function')updateHeaderWishlistBadge();
 if(typeof refreshEditHeader==='function')refreshEditHeader();
 const panel=[...document.querySelectorAll('.guide-tab-panel')].find(p=>!p.classList.contains('hidden'));
 if(panel&&typeof switchGuideTab==='function')switchGuideTab(panel.id.replace('tab-panel-',''));
}
async function resolveConflictServer85(id,skipConfirm=false){
 if(!id||resolvingConflict85.has(id))return false;
 if(!canUseCloudSync())await refreshProxyStatus();
 if(!canUseCloudSync()){showToast('로그인 상태와 인터넷 연결을 확인해 주세요.',true);return false}
 const st=state82(id),isDel=st.reason==='deleted';
 if(!skipConfirm){
  const msg=isDel
   ?'이 기기에 남은 여행을 목록에서 제거하고 서버 삭제 상태를 반영할까요?\n(보존하려면 취소를 누르고 [내 내용으로 새 사본 저장]을 선택해 주세요.)'
   :'이 기기의 미저장 변경을 버리고 서버의 최신 가이드북으로 덮어쓸까요?\n(보존하려면 취소를 누르고 [내 내용으로 사본 저장]을 선택해 주세요.)';
  if(!confirm(msg))return false;
 }
 resolvingConflict85.add(id);
 try{
  const token=getValidGoogleAuthToken();
  const res=await fetch(getProxyWorkerUrl()+'/api/trips',{method:'GET',headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(res.status===401){clearStoredGoogleAuth();paintProxyUi();return false}
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.json();
  if(!data?.ok)throw Error('BAD_RESPONSE');
  const remote=(Array.isArray(data.trips)?data.trips:[]).find(r=>r?.id===id&&r?.record?.data?.tripMeta);
  const deleted=(Array.isArray(data.deleted)?data.deleted:[]).find(d=>d?.id===id);
  const list=getSavedTrips(),idx=list.findIndex(t=>t.id===id);
  if(remote){
   const remoteTs=Number(remote.updatedAt||Date.now());
   const remoteRec={...remote.record,id:remote.id,updatedAt:remoteTs};
   if(idx>=0)list[idx]=remoteRec;else list.unshift(remoteRec);
   saveAllTrips(list);
   mark82(id,'saved',remoteTs,0,remoteTs);
   if(currentTripId===id){currentTripData=remoteRec.data;refreshOpenGuideAfterCloudSync(true,false)}
   if(!document.getElementById('home-view')?.classList.contains('hidden'))renderSavedTripsHome();
   showToast('☁️ 서버 최신본으로 복구했어요.');
   return true;
  }
  if(deleted||isDel){
   const rooms=typeof liveRead==='function'?liveRead(LIVE_ROOMS):{};
   const grants=typeof liveRead==='function'?liveRead(GUIDE_ACCESS_STORE):{};
   const q=typeof liveRead==='function'?liveRead(LIVE_QUEUE):{};
   if(liveSession?.id===id&&typeof liveStop==='function')liveStop();
   delete rooms[id];delete grants[id];delete q[id];
   if(typeof liveWrite==='function'){liveWrite(LIVE_ROOMS,rooms);liveWrite(GUIDE_ACCESS_STORE,grants);liveWrite(LIVE_QUEUE,q)}
   if(idx>=0){list.splice(idx,1);saveAllTrips(list)}
   mark82(id,null);
   if(currentTripId===id){currentTripId=null;currentTripData=null;refreshOpenGuideAfterCloudSync(false,true)}
   else if(!document.getElementById('home-view')?.classList.contains('hidden'))renderSavedTripsHome();
   showToast('서버 삭제 상태를 반영해 목록에서 정리했어요.');
   return true;
  }
  showToast('서버에서 해당 여행을 찾지 못했어요. [내 내용으로 사본 저장]을 이용해 주세요.',true);
  return false;
 }catch(e){
  console.warn('[Yeogi] Conflict resolve (server) failed:',e);
  showToast('서버 최신본을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',true);
  return false;
 }finally{resolvingConflict85.delete(id)}
}
async function resolveConflictCopy85(id){
 if(!id||resolvingConflict85.has(id))return false;
 const rec=getSavedTrips().find(t=>t.id===id);
 if(!rec){showToast('복사할 여행을 찾지 못했어요.',true);return false}
 const st=state82(id),isDel=st.reason==='deleted';
 if(!isDel&&!(await checkOwnedTripLimit('충돌 사본을 만들려면')))return false;
 resolvingConflict85.add(id);
 let clonedId='';
 try{
  const cloned=backupRecord(rec);
  const now=Date.now();
  const baseTitle=String(cloned.data?.tripMeta?.title||'맞춤 여행 가이드북').replace(/\s*\(충돌 사본(?:\s*\d+)?\)\s*$/,'').trim();
  const existingTitles=new Set(getSavedTrips().map(t=>String(t.data?.tripMeta?.title||'').trim()));
  let newTitle=baseTitle+' (충돌 사본)';
  let seq=2;
  while(existingTitles.has(newTitle)&&seq<99){newTitle=`${baseTitle} (충돌 사본 ${seq})`;seq++;}
  cloned.id='trip_copy_'+liveRandom(18);
  cloned.createdAt=now;
  cloned.updatedAt=now;
  cloned.data.tripMeta={...(cloned.data.tripMeta||{}),title:newTitle};
  upsertTrip(cloned);
  clonedId=cloned.id;
  if(!document.getElementById('home-view')?.classList.contains('hidden'))renderSavedTripsHome();
 }catch(e){
  resolvingConflict85.delete(id);
  showToast('사본 저장에 실패했어요: '+wizardError(e),true);
  return false;
 }
 resolvingConflict85.delete(id);
 if(canUseCloudSync()){
  await resolveConflictServer85(id,true);
  if(isDel&&clonedId&&document.getElementById('home-view')?.classList.contains('hidden'))openSavedTrip(clonedId);
  showToast('✅ 내 기기 내용을 새 사본으로 보관하고 충돌을 해결했어요.');
 }else{
  showToast('✅ 새 사본을 이 기기에 저장했어요. 온라인 연결 후 원래 여행을 다시 동기화해 주세요.');
 }
 return true;
}
async function retryOne82(id){
 const owner=activeLibrary;
 if(!owner||owner!==accountName()||deletingTrips.has(id)||tripWrites.has(id)||cloudPushTimers.has(id))return;
 if(!canUseCloudSync())await refreshProxyStatus();
 if(!canUseCloudSync()||owner!==activeLibrary){showToast('로그인 상태와 인터넷 연결을 확인해 주세요.',true);return}
 const item=getSavedTrips().find(t=>t.id===id);
 if(item&&state82(id).status!=='conflict')await cloudPushTrip(item,true);
}
function retryAll82(){
 if(!activeLibrary||!navigator.onLine)return;
 for(const t of getSavedTrips())if(['busy','wait'].includes(state82(t.id).status)&&!retry82.has(t.id)&&state82(t.id).attempt<3)void retryOne82(t.id);
}
window.addEventListener('online',retryAll82);
function budgetPanel83(d){
 const r=d.rules;
 if(!r)return '<p>Worker를 v83으로 업데이트해 주세요.</p>';
 const bar=(label,v,max)=>{
  if(v==null)return '<p>사용량을 확인할 수 없어 신규 장소 조회를 멈췄어요.</p>';
  const ratio=v/max,percent=Math.min(100,ratio*100);
  const note=ratio>=1?'한도 도달 · 신규 검색 중지':ratio>=.95?'95% 이상 · 추가 검색 중지':ratio>=.8?'80% 이상 · 사용량 주의':'';
  return `<div class="bar83"><b>${label}</b>　${v.toLocaleString()} / ${max.toLocaleString()}회 · 잔여 ${Math.max(0,max-v).toLocaleString()}회
  <div><div style="width:${percent}%;background:${ratio>=.95?'#ad3434':ratio>=.8?'#bc6609':'#674399'}"></div></div><strong>${note}</strong></div>`;
 };
 const toggle=(key,name,on,off)=>`<div class="line83"><b>${name} · ${r[key]?'중지됨':'허용'}</b><button data-act="${key}">${r[key]?off:on}</button></div>`;
 return `<section id="budget83"><h3>Google Places · 전체 사용량</h3>
 ${bar('이번 달',d.used,r.month)}${bar('오늘',d.dayUsed,r.day)}
 <p>한국 시간 기준입니다. 검색에 실패해도 요청한 횟수는 차감돼요. 저장된 검색 결과는 차감 없이 사용해요.</p>
 ${toggle('emergency','유료 경로','긴급 차단','차단 해제')}
 <p>긴급 차단 시 새 Google Places 검색과 유료 Gemini 키 사용을 멈춰요. 이미 시작된 요청, 기본 키, 개인 키는 제외돼요. 유료 Gemini 서버 설정은 ${r.paidEnabled?'켜져 있어요':'꺼져 있어요'}.</p>
 <details><summary>운영 설정</summary>
 ${toggle('pause','Places 검색','검색 중지','검색 재개')}
 ${toggle('closed','신규 자동 등록','등록 중지','등록 재개')}
 <p>자동 등록을 멈춰도 기존 등록 계정과 별도 허용 목록은 유지돼요.</p>
 <div class="line83"><label>월간 전체 <input type="number" id="month83" min="1" max="${r.maxMonth}" value="${r.month}"></label>
 <label>일간 전체 <input type="number" id="day83" min="1" max="4500" value="${r.day}"></label>
 <button data-act="limits">전체 한도 저장</button></div>
 <p>월간 최대 ${r.maxMonth}회 · 일간 최대 4,500회. 개인별 장소 크레딧은 그대로 유지돼요.</p>
 <h3>계정별 공용 AI 이용 관리</h3>
 <p>중지한 계정은 공용 AI와 신규 해외 장소 검색을 사용할 수 없어요. 해당 계정이 발급한 게스트 링크의 AI도 중지돼요.</p>
 ${[...new Set([...r.blocked,...d.rows.map(x=>x.email).filter(Boolean)])].filter(e=>e!==accountName()).map(e=>`<div class="line83"><span>${escapeHtml(e)}</span><button data-act="block" data-account="${escapeHtml(e)}">${r.blocked.includes(e)?'이용 재개':'이용 중지'}</button></div>`).join('')}
 </details><p role="status" id="msg83"></p></section>`;
}
function bindBudget83(d){
 const panel=document.getElementById('budget83');if(!panel)return;
 panel.onclick=async e=>{
  const b=e.target.closest('button[data-act]');if(!b||panel.dataset.busy)return;
  const r=d.rules,action=b.dataset.act,x={action,rev:r.rev},msg=panel.querySelector('#msg83');
  if(action==='limits'){
   for(const key of ['month','day']){
    const input=panel.querySelector('#'+key+'83');
    if(!input.reportValidity()||!input.value){input.focus();return}
    x[key]=Number(input.value);
   }
  }else if(action==='block'){x.email=b.dataset.account;x.value=!r.blocked.includes(x.email)}
  else x.value=!r[action];
  const desc=action==='limits'?`전체 장소 한도를 월 ${x.month}회, 하루 ${x.day}회로 변경`:(x.email||'')+' '+b.textContent;
  if(!confirm(desc.trim()+'할까요?'))return;
  panel.dataset.busy='1';msg.textContent='설정을 저장하고 있어요…';
  try{
   const res=await fetch(getProxyWorkerUrl()+'/api/admin/settings',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+getValidGoogleAuthToken()},body:JSON.stringify(x),signal:AbortSignal.timeout(15000)});
   if(res.status===401||res.status===403){hideAdmin82();return}
   const body=await res.json();
   if(!res.ok){msg.textContent=body.message||'저장하지 못했어요.';return}
   if(panel.isConnected&&document.getElementById('dash82').open)await loadAdmin82();
   void refreshProxyStatus();
  }catch{msg.textContent='저장 결과를 확인하지 못했어요. 새로고침해 주세요.'}finally{delete panel.dataset.busy}
 };
}

async function runDomesticDiag88(){
 const btn=document.getElementById('diag88-btn'),out=document.getElementById('diag88-out'),qInput=document.getElementById('diag88-q');
 const token=getValidGoogleAuthToken();
 if(!out||!token)return;
 const q=(qInput?.value||'강릉').trim()||'강릉';
 if(btn)btn.disabled=true;
 out.innerHTML='<p>카카오맵·한국관광공사 API 응답을 확인하고 있어요…</p>';
 try{
  const res=await fetch(getProxyWorkerUrl()+'/api/places/domestic/test?q='+encodeURIComponent(q),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)});
  if([401,403].includes(res.status)){hideAdmin82();showToast('관리자 계정으로 다시 로그인해 주세요.',true);return}
  if(!res.ok)throw Error('HTTP '+res.status);
  const d=await res.json();
  const card=(title,info)=>{
   const state=!info?.configured?['미설정','diag88-warn']:info.ok?['정상 ('+info.count+'건)','diag88-ok']:['오류 (HTTP '+(info.status||0)+')','diag88-err'];
   const sample=Array.isArray(info?.sample)&&info.sample.length?`<div class="diag88-sub">샘플: ${escapeHtml(info.sample.join(', '))}</div>`:'';
   const err=info?.error?`<div class="diag88-err-msg">${escapeHtml(info.error)}</div>`:'';
   return `<div class="diag88-card"><div class="diag88-head"><b>${title}</b><span class="${state[1]}">${escapeHtml(state[0])}</span></div>${sample}${err}</div>`;
  };
  out.innerHTML=`<div class="diag88-grid">${card('카카오맵 로컬 API',d.kakao)}${card('한국관광공사 TourAPI',d.tourapi)}</div><div class="diag88-sub">검색어: ${escapeHtml(d.query||q)} · Worker ${escapeHtml(d.version||'')}</div>`;
 }catch(e){
  out.innerHTML=`<p class="diag88-err-msg">진단에 실패했어요: ${escapeHtml(e?.message||'네트워크 오류')}</p>`;
 }finally{if(btn)btn.disabled=false;}
}
let adminSeq82=0;
function hideAdmin82(){
 if(typeof proxyStatus==='object'&&proxyStatus)proxyStatus.isAdmin=false;
 document.getElementById('admin82').hidden=true;
 document.getElementById('dash82').close();document.getElementById('results82').replaceChildren();adminSeq82++;
 if(typeof syncWizardSampleControls==='function')syncWizardSampleControls();
}
async function loadAdmin82(){
 Feedback102.stats();
 const dlg=document.getElementById('dash82'),out=document.getElementById('results82'),ticket=++adminSeq82,token=getValidGoogleAuthToken();
 if(!token||!activeLibrary||activeLibrary!==accountName())return hideAdmin82();
 if(!dlg.open)dlg.showModal();
 out.textContent='사용량을 확인하고 있어요…';
 try{
  const res=await fetch(getProxyWorkerUrl()+'/api/admin/summary',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(ticket!==adminSeq82)return;
  if([401,403].includes(res.status)){hideAdmin82();showToast('관리자 계정으로 다시 로그인해 주세요.',true);return}
  if(!res.ok)throw Error();
  const d=await res.json();
  if(ticket!==adminSeq82||token!==getValidGoogleAuthToken()||!dlg.open)return;
  const rows=d.rows,n=x=>x==null?'—':Number(x).toLocaleString('ko-KR'),sum=k=>rows.reduce((a,r)=>a+Number(r[k]),0);
  const tiles=[['오늘 이용 계정',rows.filter(r=>r.email&&r.lastDay===d.today).length],['등록 목록 인원',d.enrolled],['저장된 가이드북',d.books.n],['가이드북 보유 계정',d.books.owners],['AI 요청',sum('ai')],['유료 경로 요청',sum('paid')],['AI 응답에 기록된 토큰',sum('tokens')],['표지 사진 검색',sum('photos')],['클라우드 저장 성공',sum('writes')],['요청 오류',sum('failures')]];
  out.innerHTML=`<p>${escapeHtml(d.month)} · 한국 시간 기준</p><div class="tiles82">${tiles.map(([k,v])=>`<div>${k}<strong>${n(v)}</strong></div>`).join('')}</div>
  ${budgetPanel83(d)}
  <section id="diag88">
    <h3>국내 DB 연결 진단 (카카오맵 · 한국관광공사)</h3>
    <p>콘솔 없이 카카오 로컬 API와 TourAPI의 키 설정·실제 응답 상태를 바로 점검해요.</p>
    <div class="diag88-row">
      <input type="text" id="diag88-q" value="강릉" maxlength="30" placeholder="진단 지역 (예: 강릉, 여수)" aria-label="국내 DB 진단 지역" onkeydown="if(event.key==='Enter'){event.preventDefault();runDomesticDiag88();}" />
      <button type="button" id="diag88-btn" onclick="runDomesticDiag88()">국내 DB 연결 진단</button>
    </div>
    <div id="diag88-out" role="status" aria-live="polite"></div>
  </section>
  <h3>계정별 이번 달 사용량</h3><p>장소 조회 한도 · 계정당 ${d.userLimit?n(d.userLimit)+'회':'제한 없음'}</p><div style="overflow:auto"><table><thead><tr><th>계정</th><th>AI 요청</th><th>장소 조회</th><th>오류</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${escapeHtml(r.email||'비로그인·공통')}</td><td>${n(r.ai)}</td><td>${n(r.places)}</td><td>${n(r.failures)}</td></tr>`).join('')}</tbody></table></div>
  <p>등록 목록은 자동 등록된 계정, 가이드북은 공유받은 사본을 포함한 현재 수입니다. 오늘 이용 계정은 인증된 서버 요청 기준입니다. 요청·토큰·계정별 집계는 v82 배포 이후 중계 서버 기록만 포함하며 실제 청구 금액과 다를 수 있습니다.</p>`;
  bindBudget83(d);
 }catch{if(ticket===adminSeq82)out.textContent='통계를 불러오지 못했어요. 서버 연결과 D1 설정을 확인하고 새로고침해 주세요.'}
}

    const cloudPushTimers = new Map();
    let cloudSyncInFlight = false;
    let lastCloudSyncAt = 0;

    function canUseCloudSync() {
      return !changingLibrary && !!activeLibrary && activeLibrary===accountName() && isProxyMode() && !!proxyStatus.hasDb && !!getValidGoogleAuthToken();
    }

    function scheduleCloudPushTrip(record) {
      if (!record?.id||!activeLibrary||legacyOpen)return;
      if(!canUseCloudSync()){mark82(record.id,'wait',record.updatedAt);return}
      const id = record.id;
      if (cloudPushTimers.has(id)) clearTimeout(cloudPushTimers.get(id));
      cloudPushTimers.set(id, setTimeout(() => {
        cloudPushTimers.delete(id);
        const latest = getSavedTrips().find(t => t.id === id);
        if(!latest)return;
        if(!canUseCloudSync()){mark82(id,'wait',latest.updatedAt);return}
        void cloudPushTrip(latest);
      }, 1200));
      mark82(id,"busy",record.updatedAt);
    }

    const deletingTrips=new Set(),tripWrites=new Map();
    let deletionRevision=0;
    async function cloudPushTrip(record,retry=false){
      if(!record?.id||deletingTrips.has(record.id)||!canUseCloudSync()||state82(record.id).status==='conflict')return false;
      const id=record.id,previous=tripWrites.get(id);
      const task=(async()=>{
        if(previous)await previous;
        if(deletingTrips.has(id))return false;
        const latest=getSavedTrips().find(t=>t.id===id);
        if(!latest||state82(id).status==='conflict')return false;
        const prevSt=state82(id);
        const ts=latest.updatedAt,attempt=retry?(prevSt.attempt||0)+1:0;
        await Promise.resolve();
        mark82(id,'busy',ts,attempt,prevSt.serverTs);
        const result=await sendTripToCloud(latest,retry,prevSt.serverTs);
        if(!deletingTrips.has(id)&&activeLibrary===accountName()&&getSavedTrips().find(t=>t.id===id)?.updatedAt===ts&&tripWrites.get(id)===task){
          const st=result?.status;
          const nextStatus=st===true?'saved':st===409?'conflict':st==='stop'?'stop':'wait';
          const nextServerTs=st===true?(result.serverTs||prevSt.serverTs):prevSt.serverTs;
          mark82(id,nextStatus,ts,attempt,nextServerTs,result?.reason||'');
          if(st===false&&attempt<3&&navigator.onLine)retry82.set(id,setTimeout(()=>retryOne82(id),[3000,10000,30000][attempt]));
        }
        return result?.status===true;
      })();
      tripWrites.set(id,task);
      try{return await task}finally{if(tripWrites.get(id)===task)tripWrites.delete(id)}
    }
    async function sendTripToCloud(record,retry,knownServerTs) {
      if (!canUseCloudSync() || !record?.id) return { status: false };
      try {
        const clean = backupRecord(record);
        clean.updatedAt = Number(record.updatedAt || Date.now());
        const rooms = typeof liveRead === 'function' ? liveRead(LIVE_ROOMS) : {};
        const room = rooms[record.id] ? { ...rooms[record.id] } : null;
        const grants = typeof liveRead === 'function' ? liveRead(GUIDE_ACCESS_STORE) : {};
        const grant = grants[record.id] || null;
        const liveRoomPayload = room ? (grant ? { ...room, _shareGrant: grant } : room) : (grant ? { _shareGrant: grant } : null);
        const token = getValidGoogleAuthToken();
        const baseUpdatedAt = Number(knownServerTs || 0) || undefined;
        const res = await fetch(getProxyWorkerUrl() + '/api/trips/' + encodeURIComponent(record.id), {
          method: 'PUT',signal:AbortSignal.timeout(20000),
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token
          },
          body: JSON.stringify({
            record: clean,
            baseUpdatedAt,
            retrySince: retry ? (baseUpdatedAt || clean.updatedAt) : undefined,
            updatedAt: clean.updatedAt,
            liveRoom: liveRoomPayload
          })
        });
        if (res.status === 401) {
          clearStoredGoogleAuth();
          paintProxyUi();
          return { status: 'stop' };
        }
        if (res.status === 403) {
          const errData = await res.json().catch(() => null);
          if (errData?.error?.code === 'TRIP_LIMIT_REACHED') {
            showToast(errData.error.message || `직접 만든 여행은 계정당 최대 ${MAX_OWNED_TRIPS}개까지 클라우드에 저장할 수 있어요.`, true);
          }
          return { status: 'stop' };
        }
        if (res.status === 409) {
          const conflictBody = await res.json().catch(() => null);
          const reason = (conflictBody?.deleted || conflictBody?.code === 'TRIP_DELETED') ? 'deleted' : 'stale';
          return { status: 409, reason };
        }
        if (!res.ok) return { status: res.status >= 500 || res.status === 429 ? false : 'stop' };
        const ack = await res.json();
        const ok = ack.ok === true && ack.id === record.id;
        return { status: ok, serverTs: Number(ack.updatedAt || 0) || null };
      } catch (e) {
        console.warn('[Yeogi] Cloud push failed:', e);
        return { status: false };
      }
    }

    async function cloudDeleteTrip(id) {
      if (!canUseCloudSync() || !id) return false;
      if (cloudPushTimers.has(id)) {
        clearTimeout(cloudPushTimers.get(id));
        cloudPushTimers.delete(id);
      }
      try {
        const token = getValidGoogleAuthToken();
        const res = await fetch(getProxyWorkerUrl() + '/api/trips/' + encodeURIComponent(id), {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + token },
          signal: AbortSignal.timeout(15000)
        });
        if(!res.ok)return false;
        if(res.status===204)return true;
        const body=await res.text();
        return !body.trim()||JSON.parse(body)?.ok===true;
      } catch (e) {
        console.warn('[Yeogi] Cloud delete failed:', e);
        return false;
      }
    }

    async function syncTripsWithCloud({ promptUploadLocal = false, silent = true } = {}) {
      if (!canUseCloudSync() || cloudSyncInFlight) return;
      if(deletingTrips.size)return;
      const rev=deletionRevision;
      cloudSyncInFlight = true;
      try {
        const token = getValidGoogleAuthToken();
        const res = await fetch(getProxyWorkerUrl() + '/api/trips', {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store'
        });
        if (res.status === 401) {
          clearStoredGoogleAuth();
          paintProxyUi();
          return;
        }
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data?.ok) return;

        if(rev!==deletionRevision||!canUseCloudSync())return;
        lastCloudSyncAt = Date.now();
        const remoteList = Array.isArray(data.trips) ? data.trips : [];
        const deletedList = Array.isArray(data.deleted) ? data.deleted : [];
        const deletedMap = new Map(deletedList.map(d => [d.id, Number(d.deletedAt || 0)]));
        const remoteMap = new Map(remoteList.map(r => [r.id, r]));

        let localList = getSavedTrips();
        const localMap = new Map(localList.map(t => [t.id, t]));
        const rooms = typeof liveRead === 'function' ? liveRead(LIVE_ROOMS) : {};
        const grants = typeof liveRead === 'function' ? liveRead(GUIDE_ACCESS_STORE) : {};
        let roomsChanged = false;
        let grantsChanged = false;
        let localChanged = false;
        const toPushNewer = [];

        const mergeShareLinks = (localLinks, remoteLinks) => {
          const out = { ...(localLinks && typeof localLinks === 'object' ? localLinks : {}) };
          let changed = false;
          if (remoteLinks && typeof remoteLinks === 'object') {
            for (const roleKey of ['user', 'editor']) {
              const rLink = remoteLinks[roleKey];
              if (!rLink || typeof rLink.url !== 'string' || !rLink.url) continue;
              const lLink = out[roleKey];
              if (!lLink || Number(rLink.end || 0) > Number(lLink.end || 0) || (Number(rLink.createdAt || 0) > Number(lLink.createdAt || 0))) {
                out[roleKey] = rLink;
                changed = true;
              }
            }
          }
          return { merged: out, changed };
        };

        const applyRemoteRoomMeta = (tripId, rawLiveRoom, remoteIsNewer = false) => {
          if (!rawLiveRoom || typeof rawLiveRoom !== 'object') {
            if (remoteIsNewer && rooms[tripId]) {
              delete rooms[tripId];
              roomsChanged = true;
            }
            return;
          }
          const { _shareGrant, ...roomOnly } = rawLiveRoom;
          if (roomOnly.room) {
            const existing = rooms[tripId];
            if (!existing) {
              rooms[tripId] = roomOnly;
              roomsChanged = true;
            } else if (existing.room === roomOnly.room) {
              const { merged, changed } = mergeShareLinks(existing.shareLinks, roomOnly.shareLinks);
              if (changed) { existing.shareLinks = merged; roomsChanged = true; }
              if (roomOnly.ownerEmail && !existing.ownerEmail) { existing.ownerEmail = roomOnly.ownerEmail; roomsChanged = true; }
            } else if (remoteIsNewer) {
              rooms[tripId] = roomOnly;
              roomsChanged = true;
            }
          }
          if (_shareGrant && typeof _shareGrant === 'object' && ['user', 'editor'].includes(_shareGrant.role) && !grants[tripId]) {
            grants[tripId] = _shareGrant;
            grantsChanged = true;
          }
        };

        let currentUpdated = false;
        let currentRemoved = false;

        // 1. 서버에서 삭제된 여행 로컬에서도 정리 (서버 시각 우선 비교로 시계 오차 방어)
        localList = localList.filter(t => {
          const delAt = deletedMap.get(t.id);
          const st82 = state82(t.id);
          if (delAt && ['busy','wait','stop','conflict'].includes(st82.status)) {
            mark82(t.id, 'conflict', t.updatedAt, 0, st82.serverTs, 'deleted');
            return true;
          }
          const effectiveTs = (st82.status === 'saved' && st82.serverTs)
            ? Number(st82.serverTs)
            : (parseTripTimestamp(t.updatedAt) || parseTripTimestamp(t.createdAt));
          if (delAt && effectiveTs <= delAt) {
            localChanged = true;
            if (t.id === currentTripId) currentRemoved = true;
            if (rooms[t.id]) { delete rooms[t.id]; roomsChanged = true; }
            if (grants[t.id]) { delete grants[t.id]; grantsChanged = true; }
            mark82(t.id, null);
            return false;
          }
          return true;
        });

        // 2. 서버 여행 병합 (없는 건 내려받고, 양쪽에 있으면 서버 기준 최신 버전 우선)
        const nextList = [...localList];
        for (const r of remoteList) {
          if (!r?.id || !r?.record?.data?.tripMeta) continue;
          const idx = nextList.findIndex(t => t.id === r.id);
          const remoteRec = { ...r.record, id: r.id, updatedAt: Number(r.updatedAt || Date.now()) };
          const pending82 = state82(r.id);
          if (idx >= 0 && ['busy','wait','stop','conflict'].includes(pending82.status)) {
            const knownSrv = Number(pending82.serverTs || 0);
            if (Number(r.record.updatedAt) === Number(nextList[idx].updatedAt)) {
              mark82(r.id, 'saved', nextList[idx].updatedAt, 0, remoteRec.updatedAt);
            } else if (!tripWrites.has(r.id) && (
              (knownSrv > 0 && remoteRec.updatedAt > knownSrv) ||
              (!knownSrv && remoteRec.updatedAt > Number(nextList[idx].updatedAt))
            )) {
              mark82(r.id, 'conflict', nextList[idx].updatedAt, 0, knownSrv || remoteRec.updatedAt, 'stale');
            }
            continue;
          }
          if (idx < 0) {
            mark82(r.id, 'saved', remoteRec.updatedAt, 0, remoteRec.updatedAt);
            nextList.push(remoteRec);
            localChanged = true;
            applyRemoteRoomMeta(r.id, r.liveRoom, true);
          } else {
            const loc = nextList[idx];
            const locTs = (pending82.status === 'saved' && pending82.serverTs)
              ? Number(pending82.serverTs)
              : (parseTripTimestamp(loc.updatedAt) || parseTripTimestamp(loc.createdAt));
            const remoteIsNewer = remoteRec.updatedAt > locTs;
            applyRemoteRoomMeta(r.id, r.liveRoom, remoteIsNewer);
            if (remoteIsNewer) {
              nextList[idx] = remoteRec;
              localChanged = true;
              if (r.id === currentTripId) currentUpdated = true;
              mark82(r.id, 'saved', remoteRec.updatedAt, 0, remoteRec.updatedAt);
            } else if (locTs > remoteRec.updatedAt) {
              toPushNewer.push(loc);
            } else {
              mark82(r.id, 'saved', loc.updatedAt, 0, remoteRec.updatedAt);
            }
          }
        }

        // 최신순 정렬
        nextList.sort((a, b) => (parseTripTimestamp(b.updatedAt) || parseTripTimestamp(b.createdAt)) - (parseTripTimestamp(a.updatedAt) || parseTripTimestamp(a.createdAt)));

        if (roomsChanged && typeof liveWrite === 'function') liveWrite(LIVE_ROOMS, rooms);
        if (grantsChanged && typeof liveWrite === 'function') liveWrite(GUIDE_ACCESS_STORE, grants);
        if (localChanged) {
          saveAllTrips(nextList);
          if (currentTripId) {
            const cur = nextList.find(t => t.id === currentTripId);
            if (cur) { currentTripData = cur.data; }
            else if (currentRemoved) { currentTripId = null; currentTripData = null; }
          }
          if (!document.getElementById('home-view')?.classList.contains('hidden')) {
            renderSavedTripsHome();
          }
          refreshOpenGuideAfterCloudSync(currentUpdated, currentRemoved);
        }

        // 3. 로컬이 더 최신인 항목 백그라운드 업로드
        for (const item of toPushNewer) {
          void cloudPushTrip(item);
        }

        // 4. 이 브라우저에만 있던 기존 여행 최초 업로드 확인
        retryAll82();
        const localOnly = nextList.filter(t => !state82(t.id).status && !remoteMap.has(t.id) && !deletedMap.has(t.id));
        if (promptUploadLocal && localOnly.length > 0) {
          const auth = getStoredGoogleAuth();
          const emailLabel = auth?.email ? `(${auth.email})` : '';
          if (confirm(`이 브라우저에만 저장된 여행 ${localOnly.length}개가 있습니다.\n내 구글 계정${emailLabel}에 올려서 다른 기기에서도 보이게 동기화할까요?`)) {
            let uploaded = 0;
            for (const item of localOnly) {
              if (await cloudPushTrip(item)) uploaded++;
            }
            if (uploaded > 0) showToast(`☁️ 기존 여행 ${uploaded}개를 내 계정에 동기화했어요!`);
          }
        } else if (!silent && localChanged) {
          showToast('☁️ 구글 계정의 가이드북을 불러왔어요!');
        }
      } catch (e) {
        console.warn('[Yeogi] Cloud sync failed:', e);
      } finally {
        cloudSyncInFlight = false;
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && canUseCloudSync() && Date.now() - lastCloudSyncAt > 30000) {
        void syncTripsWithCloud({ promptUploadLocal: false, silent: true });
      }
    });

    // =========================================================================
    // 1. 전역 상태 & 스토리지 유틸리티
    // =========================================================================
