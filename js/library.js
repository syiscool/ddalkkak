    function focusMapStop(lat, lng) {
      if(document.getElementById('day-route-map')?.hidden)toggleGuideRouteMap(true);
      if (naverMapInstance && typeof naver !== 'undefined' && naver.maps) {
        naverMapInstance.morph(new naver.maps.LatLng(lat, lng), 15);
        return;
      }
      if (leafletMap) leafletMap.setView([lat, lng], 15, { animate: true });
    }

    function resetMapBounds() {
      if (naverMapInstance && lastMapBounds && typeof naver !== 'undefined' && naver.maps) {
        naverMapInstance.fitBounds(lastMapBounds, { top: 36, right: 36, bottom: 36, left: 36 });
        return;
      }
      if (leafletMap && lastMapBounds) leafletMap.fitBounds(lastMapBounds, { padding: [36, 36], maxZoom: 14 });
    }

    window.navermap_authFailure = function () {
      window.__naverMapAuthFailed = true;
      if (currentTripData) renderDaySelectorAndTimeline();
    };

    function themeHex(name) {
      const channels=getComputedStyle(document.documentElement).getPropertyValue('--theme-'+name).trim().split(/\s+/).map(Number);
      return '#'+channels.map(n=>Math.max(0,Math.min(255,n)).toString(16).padStart(2,'0')).join('');
    }
    function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function jsStringAttr(value){return escapeHtml(JSON.stringify(String(value??'')))}

    function showToast(msg, isError = false) {
      const box = document.getElementById('toast-box');
      if (!box) return;
      box.textContent = msg;
      box.className = `fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl text-xs font-bold shadow-xl border max-w-[90vw] text-center animate-fade-up ${
        isError ? 'bg-red-700 text-white border-red-400/40' : 'bg-navy text-white border-white/15'
      }`;
      box.classList.remove('hidden');
      clearTimeout(box._timer);
      box._timer = setTimeout(() => box.classList.add('hidden'), 3400);
    }

    function copyTextValue(text, toastMsg = '복사되었습니다!') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast(toastMsg);
      } catch (e) {
        showToast('복사에 실패했습니다.', true);
      }
      document.body.removeChild(ta);
    }

    // Remove discontinued optional credentials/preferences on upgrade.
    try { localStorage.removeItem('yeogi.youtube.v1'); localStorage.removeItem('yeogi.googleSearch.v1'); } catch {}
    function getSavedApiKeys() {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.API_KEYS) || '{}'); }
      catch (e) { return {}; }
    }

    function setSavedApiKey(provider, key) {
      const all = getSavedApiKeys();
      if (key && key.trim()) all[provider] = key.trim();
      else delete all[provider];
      localStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(all));
      paintTrial();
    }

    function accountName(){return String(getStoredGoogleAuth()?.email||'').trim().toLowerCase()}
    let activeLibrary=accountName();
    armExpiry(getStoredGoogleAuth());
    let legacyOpen=false;
    function libraryKey(k){
      if(legacyOpen)return k;
      return k+'::v76::'+(activeLibrary?encodeURIComponent(activeLibrary):'guest');
    }
    function liveStorageKey(k){
      return ['yogi_live_rooms_v1','yogi_live_queue_v1','yeogi.guideAccess.v1','yogi_live_bundle_links_v1'].includes(k)?libraryKey(k):k;
    }
    function toggleOldTrips(){
      if(activeLibrary||working)return;
      if(!legacyOpen&&!confirm('이전 버전은 이 브라우저에 여러 사람의 여행을 함께 저장했을 수 있어요. 본인 기기에서만 열어 주세요. 새 계정으로 자동 이전되지 않습니다. 이전 목록을 열까요?'))return;
      if(legacyOpen){reloadLibrary();return}
      liveStop();currentTripId=null;currentTripData=null;
      guideAccessCache.clear();legacyOpen=true;showHomeView();
    }
    function checkLibrarySession(){
      let raw;
      try{raw=JSON.parse(localStorage.getItem(PROXY_AUTH_STORAGE_KEY)||'null')}catch{return}
      const nextEmail=(raw?.email||'').toLowerCase();
      const expired=!!(raw&&raw.exp*1000<=Date.now()+30000);
      if(nextEmail&&nextEmail!==activeLibrary){reloadLibrary();return;}
      if(nextEmail!==activeLibrary||expired){
        if(expired)clearStoredGoogleAuth();
        else if(typeof hasUnsavedEditorState==='function'&&hasUnsavedEditorState()){
          if(!sessionExpiredDeferred){
            sessionExpiredDeferred=true;
            showToast('다른 탭에서 로그아웃되어 이 기기에 임시 저장 중이에요. 편집을 마친 뒤 다시 로그인해 주세요.',true);
          }
          inMemoryGoogleAuth=null;
          if(typeof paintProxyUi==='function')paintProxyUi();
        }else{
          reloadLibrary();
        }
      }
    }
    window.addEventListener('storage',e=>{if(e.key===PROXY_AUTH_STORAGE_KEY||e.key===null)checkLibrarySession()});
    window.addEventListener('pageshow',e=>{if(e.persisted)checkLibrarySession()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkLibrarySession()});
    function getSavedTrips() {
      try { return JSON.parse(localStorage.getItem(libraryKey(STORAGE_KEYS.TRIPS)) || '[]'); }
      catch (e) { return []; }
    }

    const MAX_OWNED_TRIPS = 12;

    function getOwnedTrips() {
      return getSavedTrips().filter(t => guideShareRole(t.id) === 'owner');
    }

    async function checkOwnedTripLimit(actionLabel = '새 여행을 만들려면') {
      const ownedCount = getOwnedTrips().length;
      if (ownedCount < MAX_OWNED_TRIPS) return true;
      const msg = `직접 만든 여행은 계정당 최대 ${MAX_OWNED_TRIPS}개까지 저장할 수 있어요. (현재 ${ownedCount}/${MAX_OWNED_TRIPS}개)

${actionLabel} 홈 화면에서 필요 없는 기존 여행을 1개 이상 삭제해 주세요. 공유받은 여행은 개수 제한에 포함되지 않아요.`;
      await wizardQuestion(`저장 한도 도달 (${MAX_OWNED_TRIPS}개)`, msg, [['ok', '확인']]);
      return false;
    }

    function saveAllTrips(list) {
      try {
        localStorage.setItem(libraryKey(STORAGE_KEYS.TRIPS), JSON.stringify(list));
      } catch (e) {
        if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
          showToast('이 기기의 브라우저 저장 공간이 부족해 저장하지 못했어요. 오래된 여행을 삭제한 뒤 다시 시도해 주세요.', true);
        }
        throw e;
      }
    }

    const SAMPLE_GUIDE_META = {
      domestic: { id: 'sample_domestic_gangneung', path: 'data/sample-domestic.json?v=101', label: '강릉 2박 3일 (국내)' },
      international: { id: 'sample_international_fukuoka', path: 'data/sample-international.json?v=101', label: '후쿠오카 2박 3일 (해외)' }
    };
    const sampleGuideCache = new Map();
    let samplePreviewRecord = null;
    let sampleGuideLoading = false;

    function isSampleTripId(id) {
      return !!id && !!samplePreviewRecord && samplePreviewRecord.id === id;
    }

    function isSamplePreviewActive() {
      return !!samplePreviewRecord && currentTripId === samplePreviewRecord.id;
    }

    function blockSampleOnlyFeature(featureName = 'AI·공유 기능') {
      if (!isSamplePreviewActive()) return false;
      showToast(`예시 체험 중에는 ${featureName}을(를) 사용할 수 없어요. [내 여행으로 복사]하거나 새 여행을 만들어 이용해 보세요.`, true);
      return true;
    }

    function syncWizardSampleControls() {
      const fillBtn = document.getElementById('wiz-fill-sample-btn');
      const previewBtn = document.getElementById('wiz-preview-sample-btn');
      const isAdmin = typeof isAdminUser === 'function' && isAdminUser();
      const isEditing = typeof updating !== 'undefined' && !!updating;
      if (fillBtn) fillBtn.hidden = !isAdmin || isEditing;
      if (previewBtn) {
        previewBtn.hidden = isEditing;
        previewBtn.textContent = currentWizardMode === 'domestic' ? '👀 강릉 완성 예시 보기' : '👀 후쿠오카 완성 예시 보기';
      }
    }

    // Shift only the sample copy. A single pass avoids shifting overlapping dates twice.
    function prepareSampleGuide(base, now=new Date()){
      const today=localCoverDayKey(now);
      const original=base.data.planInput.startDate;
      const start=shiftIsoDate(today,base.mode==='domestic'?7:-1);
      const shift=(Date.parse(start)-Date.parse(original))/86400000;
      const labels=new Map();
      const parts=iso=>{
        const dt=new Date(iso+'T12:00:00Z');
        return [dt.getUTCMonth()+1,dt.getUTCDate(),'일월화수목금토'[dt.getUTCDay()]];
      };
      for(const [i,day] of base.data.timelineDays.entries()){
        const [m,d,w]=parts(shiftIsoDate(original,i));
        const [mm,dd,ww]=parts(shiftIsoDate(start,i));
        labels.set(day.dateLabel,mm+'/'+dd+'('+ww+')');
        labels.set(m+'월 '+d+'일 ('+w+')',mm+'월 '+dd+'일 ('+ww+')');
      }
      function rewrite(value){
        if(typeof value!=='string'||/^https?:/.test(value))return value;
        return value.replace(/\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\([일월화수목금토]\)|\d{1,2}월 \d{1,2}일 \([일월화수목금토]\)/g,
          token=>labels.get(token)||(/^\d{4}-/.test(token)?shiftIsoDate(token,shift):token));
      }
      const rec=JSON.parse(JSON.stringify(base),(_,v)=>rewrite(v));
      rec.updatedAt=now.getTime();
      for(const memo of rec.memos){
        const iso=memo.createdAt.slice(0,10).replaceAll('.','-');
        memo.createdAt=shiftIsoDate(iso,shift).replaceAll('-','.')+memo.createdAt.slice(10);
      }
      for(const ex of rec.settlement.expenses){
        const [m,d]=parts(ex.date);
        ex.date=m+'/'+d;
      }
      return rec;
    }

    async function openSampleGuide(mode = 'domestic') {
      if (working || liveSharing || sampleGuideLoading) return;
      const spec = SAMPLE_GUIDE_META[mode === 'domestic' ? 'domestic' : 'international'];
      if (!spec) return;
      const wizModal = document.getElementById('wizard-modal');
      if (wizModal && !wizModal.classList.contains('hidden') && typeof closeWizard === 'function') {
        closeWizard();
      }
      sampleGuideLoading = true;
      try {
        let baseData = sampleGuideCache.get(spec.path);
        if (!baseData) {
          const res = await fetch(spec.path, { cache: 'default' });
          if (!res.ok) throw Error('예시 데이터를 불러오지 못했어요. (HTTP ' + res.status + ')');
          baseData = await res.json();
          sampleGuideCache.set(spec.path, baseData);
        }
        samplePreviewRecord = prepareSampleGuide(baseData);
        samplePreviewRecord.id = spec.id;
        currentTripId = samplePreviewRecord.id;
        currentTripData = samplePreviewRecord.data;
        renderGuidebookView(samplePreviewRecord.mode==='international'?1:0);
        showToast(`👀 ${spec.label} 예시 체험 모드입니다. 자유롭게 수정해 보셔도 저장되거나 크레딧이 차감되지 않아요.`);
      } catch (e) {
        showToast('예시 가이드북을 열지 못했어요: ' + (typeof wizardError === 'function' ? wizardError(e) : (e.message || e)), true);
      } finally {
        sampleGuideLoading = false;
      }
    }

    async function copySampleToMyTrips() {
      if (!isSamplePreviewActive() || !samplePreviewRecord || working || liveSharing) return;
      if (!(await checkOwnedTripLimit('예시 여행을 내 여행으로 복사하려면'))) return;
      try {
        const cloned = backupRecord(samplePreviewRecord);
        const now = Date.now();
        const baseTitle = String(cloned.data?.tripMeta?.title || '맞춤 여행 가이드북').trim();
        cloned.id = 'trip_copy_' + liveRandom(18);
        cloned.createdAt = new Date(now).toISOString();
        cloned.updatedAt = now;
        cloned.data.tripMeta = { ...(cloned.data.tripMeta || {}), title: ensureUniqueTripTitle(baseTitle) };
        samplePreviewRecord = null;
        upsertTrip(cloned);
        openSavedTrip(cloned.id);
        showToast(`✅ '${cloned.data.tripMeta.title}'을(를) 내 여행 목록에 복사했어요!`);
      } catch (e) {
        showToast('내 여행으로 복사하지 못했어요: ' + (typeof wizardError === 'function' ? wizardError(e) : (e.message || e)), true);
      }
    }

    function upsertTrip(record) {
      if (record && isSampleTripId(record.id)) {
        samplePreviewRecord = { ...record, updatedAt: Date.now() };
        if (currentTripId === record.id && samplePreviewRecord.data) currentTripData = samplePreviewRecord.data;
        return;
      }
      const list = getSavedTrips();
      const idx = list.findIndex(t => t.id === record.id);
      const before = idx >= 0 ? list[idx] : null;
      if(before&&guideShareRole(record.id)==='user'){
        const allowed=['wishlist','checkedItems','memoTags','memos','settlement'];
        const safe={...before,data:{...before.data,checklistData:record.data?.checklistData??before.data.checklistData}};if(safe.data.checklistData===undefined)delete safe.data.checklistData;for(const k of allowed)if(Object.hasOwn(record,k))safe[k]=record[k];
        if(!liveEqual(safe,record))showToast('사용자 권한에서는 일정·장소·예약을 수정할 수 없어요.',true);
        record=safe;
      }
      record = { ...record, updatedAt: Date.now() };
      if (idx >= 0) list[idx] = record;
      else list.unshift(record);
      saveAllTrips(list);
      liveQueueChange(before, record);
      scheduleCloudPushTrip(record);
    }

    function getCurrentTripRecord() {
      if (!currentTripId) return null;
      if (isSampleTripId(currentTripId)) return samplePreviewRecord;
      return getSavedTrips().find(t => t.id === currentTripId) || null;
    }

    // =========================================================================
    // 2. 홈 화면 & 저장된 여행 관리
    // =========================================================================
    function resetTimelineDraft(){
      inlineEditingKey=null;
      inlineEditDraft=null;
      closeClockWheelSheet();
    }
    function showHomeView() {
      resetTimelineDraft();
      samplePreviewRecord = null;
      if(typeof stopTranslatorVoiceInput==="function")stopTranslatorVoiceInput(true);
      if(titleEditId)finishGuideTitleEdit(true);
      liveStop();
      document.getElementById('guide-view').classList.add('hidden');
      document.getElementById('home-view').classList.remove('hidden');
      renderSavedTripsHome();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function parseTripTimestamp(val) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
      if (typeof val === 'string') {
        const s = val.trim();
        if (!s) return 0;
        if (/^\d+$/.test(s)) {
          const n = Number(s);
          return Number.isFinite(n) && n > 0 ? n : 0;
        }
        const ms = Date.parse(s);
        return Number.isFinite(ms) && ms > 0 ? ms : 0;
      }
      return 0;
    }
    function formatTripUpdatedLabel(record) {
      const ts = parseTripTimestamp(record?.updatedAt) || parseTripTimestamp(record?.createdAt);
      if (!ts) return '';
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `수정 ${y}.${m}.${day} ${hh}:${mm}`;
    }
    function ensureUniqueTripTitle(rawTitle, excludeId = null) {
      const title = String(rawTitle || '').trim() || '맞춤 여행 가이드북';
      const existing = new Set(
        getSavedTrips()
          .filter(t => !excludeId || t.id !== excludeId)
          .map(t => String(t.data?.tripMeta?.title || '').trim())
          .filter(Boolean)
      );
      if (!existing.has(title)) return title;
      const base = title.replace(/\s*\(\d+\)\s*$/, '').trim() || title;
      let seq = 1;
      while (existing.has(`${base} (${seq})`) && seq < 999) seq++;
      return `${base} (${seq})`;
    }
    function savedTripStartDate(record) {
      const raw=String(record.data?.planInput?.startDate||record.data?.tripMeta?.dateRange||'');
      const m=raw.match(/(\d{4})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})/);
      if(!m)return null;
      const y=Number(m[1]),month=Number(m[2]),day=Number(m[3]),d=new Date(Date.UTC(y,month-1,day));
      if(d.getUTCFullYear()!==y||d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return null;
      return {ms:d.getTime(),label:String(month).padStart(2,'0')+'.'+String(day).padStart(2,'0'),weekday:new Intl.DateTimeFormat('ko-KR',{weekday:'long',timeZone:'UTC'}).format(d)};
    }
const coverJobs=new Map();
function getCoverEndpoint(){return getProxyWorkerUrl()+'/api/cover';}
function coverQuery(t){
 const city=String(t.data?.planInput?.destination||'').split(/[,·&/\n]/)[0].trim();
 const names={'강릉':'Gangneung Korea beach','제주':'Jeju island Korea','서울':'Seoul Korea','부산':'Busan Korea','경주':'Gyeongju Korea','여수':'Yeosu Korea','후쿠오카':'Fukuoka Japan','유후인':'Yufuin Japan','도쿄':'Tokyo Japan','오사카':'Osaka Japan','교토':'Kyoto Japan','다낭':'Da Nang Vietnam','나트랑':'Nha Trang Vietnam','방콕':'Bangkok Thailand','파리':'Paris France','런던':'London England','뉴욕':'New York city','대만':'Taiwan','홍콩':'Hong Kong'};
 const found=Object.keys(names).find(n=>city.startsWith(n));
 return found?names[found]:/^[가-힣a-zA-Z -]{2,35}$/.test(city)?city+' travel':'';
}
async function loadCover(el){
 const q=el.dataset.city;
 if(!q)return;
 try{
 const endpoint=getCoverEndpoint();
 if(!endpoint||endpoint==='/api/cover')return;
 const jobKey=endpoint+'|'+q;
 if(!coverJobs.has(jobKey))coverJobs.set(jobKey,fetch(endpoint+'?q='+encodeURIComponent(q),{referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)}).then(r=>r.ok?r.json():null).catch(()=>null));
 const p=await coverJobs.get(jobKey);
 if(!p||!el.isConnected||new URL(p.src).origin!=='https://images.unsplash.com'||new URL(p.profile).origin!=='https://unsplash.com')return;
 const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
 img.onload=()=>{el.prepend(img);el.querySelector('small').hidden=false};
 const link=el.querySelector('small a');link.textContent=p.name;link.href=p.profile;
 img.src=p.src;
 }catch{}
}
const coverObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){coverObserver.unobserve(e.target);loadCover(e.target)}},{rootMargin:'150px'});
function coverState(t,now=new Date()){
 const start=savedTripStartDate(t),days=t.data?.timelineDays||[];
 if(!start)return {};
 const n=(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-start.ms)/86400000;
 const end=Date.parse(t.data?.planInput?.endDate||'');
 if(n<0)return {label:'D-'+(-n)};
 if(n>(Number.isFinite(end)?(end-start.ms)/86400000:days.length-1))return {label:'여행 완료'};
 const events=days[n]?.events||[],min=now.getHours()*60+now.getMinutes();
 const next=events.map(e=>{const m=String(e.time).match(/(\d{1,2}):(\d\d)/);return m?{at:+m[1]*60+Number(m[2]),label:m[0]+'　'+e.title}:null}).filter(x=>x&&x.at>=min).sort((a,b)=>a.at-b.at)[0];
 return {active:true,idx:n,label:'여행 중 · '+(n+1)+'일차',today:!!days[n],next:next?.label};
}
function goCoverToday(id){
 const t=getSavedTrips().find(x=>x.id===id);if(!t)return;
 const c=coverState(t);openSavedTrip(id);
 if(c.today){selectTimelineDay(c.idx);requestAnimationFrame(()=>scrollGuidePanelStart(true))}
}
document.addEventListener('click',e=>document.querySelectorAll('.coverMenu[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('button'))d.open=false}),true);
let coverMinute=0,coverDayKey='';
function localCoverDayKey(now=new Date()){
 return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
function refreshCovers(now=new Date()){
 if(document.hidden||document.getElementById('home-view').classList.contains('hidden'))return;
 const cards=document.querySelectorAll('#saved-trips-grid .book78');
 if(!cards.length)return;
 const dayKey=localCoverDayKey(now),minute=Math.floor(now.getTime()/60000);
 if(coverDayKey&&dayKey!==coverDayKey){
  if(!document.querySelector('.coverMenu[open]'))renderSavedTripsHome();
  return;
 }
 if(minute===coverMinute)return;
 coverMinute=minute;
 const tripMap=new Map(getSavedTrips().map(t=>[t.id,t]));
 for(const card of cards){
  const t=tripMap.get(card.dataset.tripId);
  if(!t)continue;
  const c=coverState(t,now);
  if(!c.active)continue;
  const badge=card.querySelector('.cover78 b');
  if(badge&&c.label&&badge.textContent!==c.label)badge.textContent=c.label;
  const nextEl=card.querySelector('.today-next-line');
  if(nextEl){
   if(c.next){nextEl.textContent='◷ 다음 일정　'+c.next;nextEl.hidden=false;}
   else{nextEl.textContent='';nextEl.hidden=true;}
  }
 }
}
setInterval(refreshCovers,15000);
document.addEventListener('visibilitychange',()=>refreshCovers());
    function renderSavedTripsHome() {
      const grid=document.getElementById('saved-trips-grid'),trips=getSavedTrips();
      const oldBtn=document.getElementById('old-trips');
      const oldData=localStorage.getItem(STORAGE_KEYS.TRIPS);
      oldBtn.hidden=!!activeLibrary||(!legacyOpen&&(!oldData||oldData==='[]'));
      oldBtn.style.display=oldBtn.hidden?'none':'';
      oldBtn.textContent=legacyOpen?'이전 목록 열람 중 · 현재 목록으로 돌아가기':'이전 버전의 기기 저장 목록 열기';
      const ownedTrips=trips.filter(t=>guideShareRole(t.id)==='owner');
      const sharedCount=trips.length-ownedTrips.length;
      document.getElementById('home-saved-heading').textContent=sharedCount>0
        ?`내 여행 ${ownedTrips.length}/${MAX_OWNED_TRIPS}개 · 공유받은 여행 ${sharedCount}개`
        :`저장된 여행 ${ownedTrips.length} / ${MAX_OWNED_TRIPS}개`;
      const shareAllBtn=document.getElementById('share-all-guides');
      if(shareAllBtn){shareAllBtn.disabled=!ownedTrips.length;shareAllBtn.hidden=!ownedTrips.length;}
      if(!trips.length){
        grid.innerHTML='<div class="home-empty"><strong>아직 저장된 여행 가이드북이 없습니다.</strong><p>국내 여행 또는 국외 여행을 선택해 첫 가이드북을 만들어 보세요.</p></div>';
        return;
      }
      coverObserver.disconnect();coverMinute=Math.floor(Date.now()/60000);coverDayKey=localCoverDayKey();
      grid.innerHTML=trips.map(t=>({t,c:coverState(t)})).sort((a,b)=>Number(!!b.c.active)-Number(!!a.c.active)).map(({t,c})=>{
        const meta=t.data?.tripMeta||{},id=escapeHtml(t.id),role=guideShareRole(t.id),updatedLabel=formatTripUpdatedLabel(t),prog=typeof progressiveGuideStatus==='function'?progressiveGuideStatus(t.data):{incomplete:false};
        return `<article class="saved-book book78" data-share-role="${role}" data-trip-id="${id}" onclick="openSavedTrip(this.dataset.tripId)">
          <div class="cover78" data-city="${escapeHtml(coverQuery(t))}">${c.label?`<b class="${c.active?'on':''}">${c.label}</b>`:''}<small hidden onclick="event.stopPropagation()">Photo by <a target="_blank" rel="noopener noreferrer"></a> on <a href="https://unsplash.com/?utm_source=ddalkkak&utm_medium=referral" target="_blank" rel="noopener noreferrer">Unsplash</a></small></div>
          <div style="position:relative">
          <button class="saved-book-main" type="button" data-trip-id="${id}" onclick="event.stopPropagation();openSavedTrip(this.dataset.tripId)">
            <span class="saved-book-kind">${escapeHtml(meta.countryFlag||(t.mode==='domestic'?'🇰🇷':'✈️'))} ${t.mode==='domestic'?'국내 여행':'국외 여행'}${shareRoleLabel(t.id)?' · '+shareRoleLabel(t.id):''}</span>
            <span class="saved-book-title">${escapeHtml(meta.title||'맞춤 여행 가이드북')}</span>
            <span class="saved-book-meta">${escapeHtml([meta.dateRange,meta.travelers].filter(Boolean).join(' · '))}</span>
            ${prog.incomplete?`<span class="saved-book-progress">✨ ${prog.doneDays}/${prog.totalDays}일 작성됨 · 열어서 ${prog.nextRangeLabel} 이어 만들기</span>`:''}
            ${updatedLabel?`<span class="saved-book-updated">${escapeHtml(updatedLabel)}</span>`:''}
          </button>
          ${tag82(t.id)}
          <details class="coverMenu" onclick="event.stopPropagation()"><summary aria-label="가이드북 관리">•••</summary>
          <div class="saved-guide-actions">
            <button type="button" data-trip-id="${id}" class="saved-guide-delete" onclick="event.stopPropagation();deleteSavedTrip(this.dataset.tripId)">삭제</button>
            ${role!=='user'?`<button type="button" data-trip-id="${id}" class="saved-guide-edit" onclick="event.stopPropagation();openTripEditor(this.dataset.tripId)">수정</button>`:''}
            ${role!=='user'?`<button type="button" data-trip-id="${id}" class="saved-guide-copy" onclick="event.stopPropagation();duplicateTrip(this.dataset.tripId,false)">사본 만들기</button>`:''}
            ${role==='owner'?`<button type="button" data-trip-id="${id}" class="saved-guide-share" onclick="event.stopPropagation();openGuidebookShare(this.dataset.tripId)">공유</button>`:''}
          </div>
          </details></div>
          ${c.today?`<div class="todayBox"><div class="today-next-line" style="margin-bottom:12px"${c.next?'':' hidden'}>${c.next?`◷ 다음 일정　${escapeHtml(c.next)}`:''}</div><button class="today78" onclick="event.stopPropagation();goCoverToday(this.closest('article').dataset.tripId)">오늘 일정 보기　→</button></div>`:''}
        </article>`;
      }).join('');
      grid.querySelectorAll('.cover78').forEach(el=>coverObserver.observe(el));
    }

// Portable encrypted snapshots. Only guidebook data is exported; no account, API key, or live room state.
const BACKUP_LIMIT=16*1024*1024;
const BACKUP_FIELDS=['id','mode','createdAt','updatedAt','data','wishlist','checkedItems','memoTags','memos','bookings','settlement'];
const BACKUP_DATA_FIELDS=['tripMeta','planInput','timelineDays','hubPlacesData','customPlaceCategories','reservations','phrases','checklistData','dayOutline','progressiveGen'];
function backupClean(value,depth=0){
 if(depth>50)throw Error('가이드북 데이터 형식이 올바르지 않습니다.');
 if(typeof value==='string')return value.replace(/AIza[0-9A-Za-z_-]{35}/g,'[API 키 제외]');
 if(value===null||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))throw Error('숫자 데이터가 올바르지 않습니다.');return value}
 if(Array.isArray(value)){if(value.length>20000)throw Error('목록이 너무 큽니다.');return value.map(v=>backupClean(v,depth+1))}
 if(typeof value!=='object'||!value)throw Error('가이드북 데이터 형식이 올바르지 않습니다.');
 const out={};
 for(const [k,v] of Object.entries(value)){
  if(['__proto__','constructor','prototype'].includes(k))throw Error('지원하지 않는 데이터 형식입니다.');
  if(/^(?:(?:gemini|openai|claude|personal|family|trial)?api(?:key|keys)|(?:backup|file|share|family|live|room|encryption)?passwords?|passphrase|secret|accessToken|refreshToken|room|roomId|roomSecret|liveRoom|liveRooms|liveRoomId|liveRoomSecret|liveSession|liveConfig|firebaseConfig|liveToken|liveInvite|liveShare|inviteCode|trialSession|trialKey|trialCode|trialStore|trialEnded|yeogitryv1|yeogitryendedv1)$/i.test(k.replace(/[^a-z0-9]/gi,'')))continue;
  if(v===undefined)continue;
  if(['id','hubId','payerId'].includes(k)&&v!=null&&v!==''&&(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(v)))throw Error('가이드북 식별자 형식이 올바르지 않습니다.');
  if(['day','order','lat','lng'].includes(k)&&v!==null&&v!==''&&(typeof v==='number'||typeof v==='string')){
   const n=Number(v);if(!Number.isFinite(n))throw Error('일정 또는 지도 데이터가 올바르지 않습니다.');out[k]=n;continue;
  }
  out[k]=backupClean(v,depth+1);
 }
 return out;
}
function backupRecord(r){
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const objects=x=>Array.isArray(x)&&x.every(obj);
 if(!obj(r)||!obj(r.data)||!obj(r.data.tripMeta)||!objects(r.data.timelineDays)||!r.data.timelineDays.length||r.data.timelineDays.length>1000)throw Error('가이드북 구조가 올바르지 않습니다.');
 for(const d of r.data.timelineDays){
  if(!objects(d.events)||d.mapStops!=null&&!objects(d.mapStops))throw Error('일정 데이터가 올바르지 않습니다.');
  for(const e of d.events)if(typeof e.title!=='string'||e.places!=null&&!objects(e.places)||e.tips!=null&&(!Array.isArray(e.tips)||!e.tips.every(v=>typeof v==='string')))throw Error('일정 데이터가 올바르지 않습니다.');
 }
 for(const k of ['bookings','memos','memoTags'])if(r[k]!=null&&!objects(r[k]))throw Error('가이드북 목록 형식이 올바르지 않습니다.');
 for(const k of ['wishlist','checkedItems'])if(r[k]!=null&&(!Array.isArray(r[k])||!r[k].every(x=>typeof x==='string')))throw Error('가이드북 목록 형식이 올바르지 않습니다.');
 const out=Object.fromEntries(BACKUP_FIELDS.filter(k=>Object.hasOwn(r,k)&&r[k]!==undefined).map(k=>[k,r[k]]));
 out.data=Object.fromEntries(BACKUP_DATA_FIELDS.filter(k=>Object.hasOwn(r.data,k)).map(k=>[k,r.data[k]]));
 out.mode=r.mode==='domestic'||r.mode==='international'?r.mode:out.data.planInput?.mode==='domestic'||/KRW|원/.test(out.data.tripMeta.currency||'')?'domestic':'international';
 return backupClean(out);
}
function shareAllGuidebooks(){return openGuidebookShare(null)}
async function openGuidebookShare(id=null){
 if(working||liveSharing)return;
 if(id!==null&&isSampleTripId(id)){blockSampleOnlyFeature('실시간 공유');return;}
 const all=id===null;
 const trips=all
  ?getSavedTrips().filter(t=>guideShareRole(t.id)==='owner')
  :getSavedTrips().filter(t=>t.id===id);
 if(!trips.length)return showToast(all?'직접 만든 가이드북이 없어요.':'저장된 가이드북이 없어요.',true);
 if(trips.some(t=>guideShareRole(t.id)!=='owner')){
  showToast('공유 링크는 가이드북 제작자만 만들 수 있어요.',true);
  return;
 }
 const title=all?'내 가이드북 전체 실시간 공유':'가이드북 실시간 공유';
 const ids=trips.map(t=>t.id);
 const hasUserLink=!!getSavedShareLink(ids,'user');
 const hasEditorLink=!!getSavedShareLink(ids,'editor');
 const reusedHint=(hasUserLink||hasEditorLink)
  ?'\n\n※ 이미 생성된 권한 링크를 누르면 기존 링크가 바로 표시되어 기존 참여자 연결을 유지한 채 전달할 수 있어요.'
  :'';
 const desc=(all?trips.length+'개 가이드북을 대상으로 합니다. 공유 시점의 여행만 포함되며 이후 생성하는 여행은 자동으로 공유되지 않습니다.\n\n':'')+
  '• 사용자 권한 (구글 로그인 불필요): 일정·장소·예약·복구·공유·사본 만들기 제한, 찜·메모·준비물·정산·실시간 번역·영수증 추출 가능.\n'+
  '• 편집자 권한 (구글 로그인 필수): 일정·장소·예약 수정, AI 추천, 이전 버전 복구, 사본 만들기 가능 (공유 링크 생성·공유 해제는 제작자만 가능).'+reusedHint;
 const action=await wizardQuestion(title,desc,[
  ['user','실시간 공유(사용자 권한)'],
  ['editor','실시간 공유(편집자 권한)'],
  ['cancel','취소']
 ]);
 if(action==='user'||action==='editor')return shareRoleGuidebooks(trips.map(t=>t.id),action);
}
async function duplicateTrip(id=null,openAfter=true){
 if(working||liveSharing)return;
 const targetId=id??currentTripId;
 if(isSampleTripId(targetId))return copySampleToMyTrips();
 const rec=getSavedTrips().find(t=>t.id===targetId);
 if(!rec)return showToast('복제할 가이드북을 찾을 수 없어요.',true);
 const role=guideShareRole(rec.id);
 if(role==='user'){
  showToast('사용자 권한에서는 사본을 만들 수 없어요.',true);
  return;
 }
 if(role==='editor'&&isProxyMode()&&needsGoogleLoginForProxy()){
  openGoogleLoginDialog();
  showToast('편집자 권한에서 사본을 만들려면 먼저 구글 로그인을 해주세요.',true);
  return;
 }
 if(!(await checkOwnedTripLimit('사본을 만들려면')))return;
 if(!confirm('현재 가이드북의 독립된 사본을 내 가이드북으로 만들까요?\n(기존 실시간 공유방과는 분리되며, 나만의 가이드북으로 자유롭게 수정할 수 있어요.)'))return;
 try{
  const cloned=backupRecord(rec);
  const now=Date.now();
  const baseTitle=String(cloned.data?.tripMeta?.title||'맞춤 여행 가이드북').replace(/\s*\(사본(?:\s*\d+)?\)\s*$/,'').trim();
  const existingTitles=new Set(getSavedTrips().map(t=>String(t.data?.tripMeta?.title||'').trim()));
  let newTitle=baseTitle+' (사본)';
  let seq=2;
  while(existingTitles.has(newTitle)&&seq<99){newTitle=`${baseTitle} (사본 ${seq})`;seq++;}
  cloned.id='trip_copy_'+liveRandom(18);
  cloned.createdAt=now;
  cloned.updatedAt=now;
  cloned.data.tripMeta={...(cloned.data.tripMeta||{}),title:newTitle};
  upsertTrip(cloned);
  if(openAfter){
   openSavedTrip(cloned.id);
  }else{
   renderSavedTripsHome();
  }
  showToast(`✅ '${newTitle}' 사본을 만들었습니다!`);
 }catch(e){
  showToast('사본 생성에 실패했어요: '+wizardError(e),true);
 }
}

    function openSavedTrip(id) {
      samplePreviewRecord = null;
      const rec = getSavedTrips().find(t => t.id === id);
      if (!rec) return;
      currentTripId = rec.id;
      currentTripData = rec.data;
      renderGuidebookView();
      void restoreGuideAccess(rec.id);
    }

    async function deleteSavedTrip(id) {
      if(deletingTrips.has(id))return;
      if(activeLibrary&&!canUseCloudSync()){
        showToast('클라우드 연결을 확인한 뒤 다시 삭제해 주세요. 기기 사본은 유지했어요.',true);return;
      }
      const rooms=liveRead(LIVE_ROOMS),q=liveRead(LIVE_QUEUE),cloudOn=canUseCloudSync(),role=guideShareRole(id);
      const msg=role!=='owner'
        ?'공유받은 가이드북을 내 목록에서 삭제할까요? 다른 참여자의 공유방에는 영향을 주지 않습니다.'
        :(rooms[id]
          ?(cloudOn?'내 구글 계정과 이 브라우저에서 여행을 삭제합니다. 공유방 자체를 닫으려면 가이드북 안의 [실시간 공유 해제]를 먼저 이용해 주세요. 계속할까요?':'이 브라우저에서 여행을 삭제합니다. 계속할까요?')
          :(cloudOn?'내 구글 계정(클라우드)과 이 브라우저에서 가이드북을 삭제할까요?':'이 브라우저에 저장된 가이드북을 삭제할까요? 삭제 후에는 복구할 수 없어요.'));
      if(!confirm(msg))return;
      if(cloudOn){
        deletingTrips.add(id);deletionRevision++;
        const hadPending=cloudPushTimers.has(id);
        clearTimeout(cloudPushTimers.get(id));cloudPushTimers.delete(id);
        try{
          await tripWrites.get(id);
          if(!await cloudDeleteTrip(id)){
            const local=getSavedTrips().find(t=>t.id===id);
            if(local&&hadPending)scheduleCloudPushTrip(local);
            showToast('서버 삭제를 확인하지 못해 기기 사본을 유지했어요. 연결 확인 후 다시 시도해 주세요.',true);return;
          }
        }finally{deletingTrips.delete(id)}
        Object.assign(rooms,liveRead(LIVE_ROOMS));Object.assign(q,liveRead(LIVE_QUEUE));
      }
      if(liveSession?.id===id)liveStop();delete rooms[id];delete q[id];forgetGuideAccess(id);liveWrite(LIVE_ROOMS,rooms);liveWrite(LIVE_QUEUE,q);
      saveAllTrips(getSavedTrips().filter(t => t.id !== id));mark82(id,null);

      renderSavedTripsHome();
      showToast('저장된 여행 가이드북을 삭제했습니다.');
    }
