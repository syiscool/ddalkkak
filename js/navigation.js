function revealSelectedDay(){
 const strip=document.getElementById('day-selector-pills');
 const selected=strip?.querySelector('[aria-pressed="true"]');
 if(!selected||!strip.clientWidth)return;
 const r=strip.getBoundingClientRect(),c=selected.getBoundingClientRect();
 strip.scrollLeft+=c.left<r.left?c.left-r.left:Math.max(0,c.right-r.right);
}
function compactDayLabel(value){
 const raw=String(value??'').trim();
 // Older guidebooks can use ISO dates, M/D(weekday), or a Korean date label.
 // Keep the full original label in the accessible name.
 const m=raw.match(/^(?:\d{4}\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})(?:일)?(?:\D|$)/);
 if(m&&+m[1]>=1&&+m[1]<=12&&+m[2]>=1&&+m[2]<=31)return +m[1]+'.'+(+m[2]);
 return raw||'';
}
function scrollGuidePanelStart(force=false){
 const panel=document.querySelector('.guide-tab-panel:not(.hidden)');
 const nav=document.getElementById('guide-navigation');
 if(!panel||!nav||!nav.offsetHeight)return;
 const top=parseFloat(getComputedStyle(nav).top)||0;
 const delta=panel.getBoundingClientRect().top-top-nav.offsetHeight-12;
 if(delta<0||force)window.scrollBy({top:delta,behavior:'instant'});
}
setupTripToolbars();
    function renderGuidebookView(initialDayIndex = 0) {
      resetTimelineDraft();
      titleEditId=null;
      liveStop();
      document.getElementById('home-view').classList.add('hidden');
      const guideViewEl = document.getElementById('guide-view');
      const isSample = isSamplePreviewActive();
      guideViewEl.dataset.shareRole = isSample ? 'owner' : guideShareRole(currentTripId);
      if (isSample) guideViewEl.dataset.samplePreview = 'true';
      else delete guideViewEl.dataset.samplePreview;
      guideViewEl.classList.remove('hidden');
      const totalRenderedDays = (currentTripData?.timelineDays || []).length;
      currentDayIndex = Number.isInteger(initialDayIndex) && initialDayIndex >= 0 && initialDayIndex < totalRenderedDays ? initialDayIndex : 0;
      currentFoodHub = 'ALL';
      selectedPlaceCategories = [];
      collapsedCategoryBoxes = {};
      collapsedHubs = new Set();
      selectedMemoTagIds = [];
      memoFilterTagId = 'ALL';
      editingMemoId = null;
      isMemoTagDeleteMode = false;
      isBookingFormOpen = false;
      editingBookingId = null;
      editingExpenseId = null;
      editingMemberId = null;
      selectedExpenseParticipants = [];

      const trBox = document.getElementById('translator-result-box');
      if (trBox) trBox.classList.add('hidden');

      const meta = currentTripData?.tripMeta || {};
      const rec = getCurrentTripRecord();
      const wishCount = (rec?.wishlist || []).length;

      const sampleBannerHtml = isSample ? `
        <div class="sample-preview-banner" role="region" aria-label="예시 체험 안내">
          <div class="sample-preview-text">
            <strong>${rec.mode==='domestic'?'강릉 · 출발 7일 전 | 일정 전체를 AI에 맡긴 예시':'후쿠오카 · 여행 2일차 | 날짜별로 희망 일정을 입력한 예시'}</strong>
            ${rec.mode==='domestic'
              ? '선호 음식에 ‘길감자’와 ‘감자크림탕수육’을 적었어요. 1일차 점심 후보에는 ‘강릉길감자’가 나왔지만, 감자크림탕수육을 파는 식당은 따로 추천되지 않았어요.'
              : '1일차 유후인 간식, 2일차 사파리 관람과 텐진 쇼핑·스시, 3일차 라라포트 장난감 미술관 등 희망 일정 6개를 입력했어요. 오늘 일정부터 살펴보세요.'}
            <small>일정과 추천은 실제 생성 결과예요. 여행 날짜는 체험용으로 조정했고 메모와 정산은 가상 예시예요. 체험 중에는 자동 저장과 AI 추가 추천·번역·공유가 꺼져요.</small>
          </div>
          <div class="sample-preview-actions">
            <button type="button" onclick="copySampleToMyTrips()" class="ux-button ux-primary">내 여행으로 복사</button>
            <button type="button" onclick="openWizard('${rec?.mode==='domestic'?'domestic':'international'}')" class="ux-button">새 여행 만들기</button>
          </div>
        </div>` : '';
      const prog = !isSample && typeof progressiveGuideStatus === 'function' ? progressiveGuideStatus(currentTripData) : { incomplete: false };
      const canCont = !isSample && canEditGuide(currentTripId);
      const progressiveBannerHtml = prog.incomplete ? (canCont ? `
        <div id="progressive-gen-banner" class="progressive-gen-banner" role="region" aria-label="단계별 일정 이어서 만들기">
          <div class="progressive-gen-text">
            <strong>✨ 전체 ${prog.totalDays}일 중 1~${prog.doneDays}일차 완성 (단계별 생성 중)</strong>
            <span>무료 AI 분당 한도를 피하기 위해 3일씩 나눠 만들고 있어요. 1~${prog.doneDays}일차를 먼저 둘러보신 뒤 버튼으로 <b>${prog.nextRangeLabel}</b>를 이어서 만드세요.${prog.outlinePreview ? `<small class="progressive-gen-outline">예정 동선 · ${escapeHtml(prog.outlinePreview)}</small>` : ''}</span>
          </div>
          <div class="progressive-gen-actions">
            <button type="button" onclick="continueProgressiveTrip()" class="ux-button ux-primary">✨ ${prog.nextRangeLabel} 이어서 만들기 (${prog.doneDays}/${prog.totalDays}일)</button>
          </div>
        </div>` : `
        <div id="progressive-gen-banner" class="progressive-gen-banner is-readonly" role="status">
          <div class="progressive-gen-text">
            <strong>✨ 전체 ${prog.totalDays}일 중 1~${prog.doneDays}일차까지 작성된 가이드북입니다</strong>
            <span>편집자가 나머지 ${prog.nextRangeLabel} 일정을 이어서 완성할 수 있어요.</span>
          </div>
        </div>`) : '';
      document.getElementById('guide-header-card').innerHTML = `
        <button class="guide-back text-action" type="button" onclick="showHomeView()">← 내 가이드북</button>
        ${sampleBannerHtml}
        ${progressiveBannerHtml}
        <div class="guide-heading">
          <div class="guide-heading-main">
            <div class="guide-kicker">${rec?.mode==='domestic'?'국내 여행':'국외 여행'}${isSample?' · 체험 예시':''}</div>
            <h1 class="guide-title-line font-serif font-extrabold">
              <span id="edit-header-flag">${escapeHtml(meta.countryFlag||'🧭')}</span>
              <button type="button" id="edit-header-title" class="guide-title-text" title="제목을 눌러 수정" aria-label="가이드북 제목 수정" onclick="beginGuideTitleEdit()">${escapeHtml(meta.title||'맞춤 여행 가이드북')}</button>
              <input type="text" id="edit-header-title-input" class="guide-title-input" aria-label="가이드북 제목" maxlength="160" hidden onkeydown="guideTitleKey(event)" onblur="finishGuideTitleEdit(true)">
            </h1>
            ${isSample?'':tag82(currentTripId)}
            <div id="edit-header-meta" class="guide-meta">${escapeHtml([meta.dateRange,meta.travelers].filter(Boolean).join(' · '))}</div>
          </div>
          <div class="guide-heading-side">
            <div class="guide-sync-row">
              <div id="live-sync-status" role="status">${isSample?'체험 모드 · 저장되지 않음':'내 기기에 저장된 여행'}</div><div id="guide-access-status" role="status" class="text-xs text-sage"></div>
              <button type="button" onclick="liveRetry()" id="live-retry-btn" class="hidden text-action">다시 연결하기</button>
            </div>
            <div class="guide-actions">
              <button type="button" onclick="openTripEditor()" class="ux-button">여행 수정</button>
              <button type="button" onclick="exportOfflineGuideHtml(currentTripId)" class="ux-button">오프라인 저장</button>
              <button type="button" onclick="openGuidebookShare(currentTripId)" class="ux-button ux-primary">가이드북 공유 ↗</button>
              <button type="button" onclick="duplicateTrip(currentTripId,true)" class="ux-button">사본 만들기</button>
              <button type="button" onclick="openTripHistory()" class="text-action">이전 버전 복구</button>
              <button type="button" id="live-leave-btn" onclick="liveLeave()" class="${!isSample&&guideShareRole(rec?.id)==='owner'&&liveRead(LIVE_ROOMS)[rec?.id]?'':'hidden'} text-action ux-danger">실시간 공유 해제</button>
            </div>
          </div>
        </div>
      `;
      setRouteMapExpanded(true);
      paintGuideAccess();
      syncPhrasesTabForTripMode();
      switchGuideTab('timeline');
      if (!isSample) liveStart(currentTripId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function updateHeaderWishlistBadge() {
      const rec = getCurrentTripRecord();
      const cnt = (rec?.wishlist || []).length;
      const badge = document.getElementById('header-wishlist-badge');
      if (badge) badge.textContent = `★ 찜한 곳 ${cnt}개`;
    }

    function switchGuideTab(tabName) {
      if(tabName!=="phrases"&&typeof stopTranslatorVoiceInput==="function")stopTranslatorVoiceInput(true);
      const previous=document.querySelector('.guide-tab-btn[aria-pressed="true"]')?.dataset.tab;
      document.querySelectorAll('.guide-tab-btn').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.tab===tabName)));
      const navTabs=document.getElementById('guide-main-tabs'),selectedTab=navTabs.querySelector('[aria-pressed="true"]');
      if(selectedTab){const r=navTabs.getBoundingClientRect(),c=selectedTab.getBoundingClientRect();navTabs.scrollLeft+=c.left<r.left?c.left-r.left:Math.max(0,c.right-r.right);}

      document.getElementById('dateToolbar').hidden=tabName!=='timeline';
      document.getElementById('hubToolbar').hidden=tabName!=='food';
      document.querySelectorAll('.guide-tab-panel').forEach(p => {
        p.classList.toggle('hidden', p.id !== `tab-panel-${tabName}`);
      });

      if (tabName === 'timeline') renderDaySelectorAndTimeline();
      else if (tabName === 'food') renderFoodHubTab();
      else if (tabName === 'info') renderInfoTab();
      else if (tabName === 'phrases') { renderPhrasesTab(); renderChecklistTab(); }
      else if (tabName === 'memo') renderFamilyMemoTab();
      if(previous!==tabName)scrollGuidePanelStart();
    }

    function isSpotWishlisted(spotKey) {
      const rec = getCurrentTripRecord();
      return (rec?.wishlist || []).includes(spotKey);
    }

    function toggleWishlistSpot(spotKey) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      rec.wishlist = rec.wishlist || [];
      const idx = rec.wishlist.indexOf(spotKey);
      if (idx >= 0) rec.wishlist.splice(idx, 1);
      else rec.wishlist.push(spotKey);
      upsertTrip(rec);
      updateHeaderWishlistBadge();

      if (!document.getElementById('tab-panel-timeline').classList.contains('hidden')) {
        renderDaySelectorAndTimeline();
      }
      if (!document.getElementById('tab-panel-food').classList.contains('hidden')) {
        renderFoodHubTab();
      }
    }

function renderRatingBadgeHtml(x,isDomestic){
 if(!isDomestic)return '';
 const entries=domesticRatingEntries(x);
 return entries.length?'<span class="place-rating place-rating-domestic">'+entries.map(({text,kind,stars})=>{
  const icon=kind==='ribbon'?'<span class="place-award-ribbon" aria-hidden="true"></span>':kind==='stars'?'<span class="place-award-stars" aria-hidden="true">'+'★'.repeat(stars)+'</span>':'';
  return '<span>'+icon+escapeHtml(text)+'</span>';
 }).join('')+'</span>':'';
}
const GOOGLE_SEARCH_ICON='<svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" width="22" height="22"><path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-3-.4-4.5H24v8.5h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.7c3.9-3.6 6-9 6-15.4z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-4.9l-6.7-5.2c-1.9 1.2-4.2 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.7v5.4A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7v-5.4H5.7a20 20 0 0 0 0 17.8z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.9-5.9A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.7 15.1l6.9 5.4C14.2 15.6 18.7 12 24 12z"/></svg>';
const YOUTUBE_SEARCH_ICON='<svg aria-hidden="true" focusable="false" viewBox="0 0 24 18" width="24" height="18"><rect width="24" height="18" rx="5" fill="#FF0033"/><path d="M10 5l7 4-7 4z" fill="white"/></svg>';
function placeSearchIcons(item){
 const q=koreanSearch(item)||(item.manualDetails?placeQuery(item):'');
 if(!q||item.linkOnly)return '';
 const link=(url,label,icon)=>'<a class="place-search-icon" target="_blank" rel="noopener noreferrer" href="'+escapeHtml(url)+'" aria-label="'+escapeHtml(label+' '+cardTitle(item))+'" title="'+escapeHtml(label)+'">'+icon+'</a>';
 return '<span class="place-search-icons">'+link('https://www.google.com/search?hl=ko&q='+encodeURIComponent(q),'구글 검색',GOOGLE_SEARCH_ICON)+link('https://www.youtube.com/results?hl=ko&search_query='+encodeURIComponent(q+' #shorts'),'유튜브 쇼츠 검색',YOUTUBE_SEARCH_ICON)+'</span>';
}
function placeTitleHtml(item){
 return '<div class="place-card-title"><span>'+escapeHtml(cardTitle(item))+'</span>'+placeSearchIcons(item)+'</div>';
}
function customCategoryKey(key){return typeof key==='string'&&/^custom-[A-Za-z0-9_-]{12}$/.test(key)}
function customCategories(data){
 const list=Array.isArray(data?.customPlaceCategories)?data.customPlaceCategories:[];
 const seen=new Set();
 return list.filter(c=>customCategoryKey(c?.key)&&placeText(c.label)&&c.label.length<=24&&!seen.has(c.key)&&seen.add(c.key)).map(c=>({key:c.key,label:c.label,shortLabel:c.label,icon:'📌',manual:true}));
}
function allPlaceCategories(data=currentTripData){return [...PLACE_CATEGORIES,...customCategories(data)]}
// Manual categories are guide-level metadata; AI requests only use the seven built-in keys.
async function addCustomCategory(){
 if(!mayEditGuide()||working)return;
 const rec=getCurrentTripRecord();if(!rec)return;
 const ui=wizardProgress();working=true;
 try{
  const pending=ui.ask('분류 추가','새 분류의 이름을 정하세요. 이 분류는 직접 등록한 장소만 모아볼 수 있어요.',[['ok','분류 추가',true],['cancel','취소']]);
  const form=document.createElement('div');form.className='manual-place-form';
  form.innerHTML='<label>분류 이름<input maxlength="24" placeholder="예: 포토스팟, 산책로"></label><small role="status"></small>';
  document.querySelector('#updateProgress [role=status]').append(form);
  const input=form.querySelector('input'),status=form.querySelector('small'),save=document.querySelector('#updateProgress section button');
  const validate=()=>{const name=placeText(input.value),key=diningName(name),duplicate=allPlaceCategories(rec.data).some(c=>diningName(c.label)===key);save.disabled=!key||duplicate||/^전체(?:보기)?$/.test(key);status.textContent=duplicate?'이미 있는 분류 이름입니다.':'';return save.disabled?'':name};
  input.oninput=validate;validate();input.focus();
  if(await pending!=='ok')return;const label=validate();if(!label)return;
  const data=editClone(rec.data),key='custom-'+liveRandom(9);
  data.customPlaceCategories=[...customCategories(data).map(({key,label})=>({key,label})),{key,label}];
  data.hubPlacesData=visibleHubs(data);
  await saveSpot(rec,{group:'hub'},null,data);
  if(currentTripId===rec.id){currentTripData=getCurrentTripRecord().data;selectedPlaceCategories=[key];if(currentFoodHub==='WISHLIST')currentFoodHub='ALL';renderFoodHubTab();}
  showToast('분류를 추가했어요. 거점의 직접 추가 버튼으로 장소를 등록하세요.');
 }catch(e){await ui.ask('분류를 추가하지 못했어요',wizardError(e),[['ok','확인']])}
 finally{working=false;ui.close()}
}
function manualMapData(value,dom){
 const info=mapDetails(value);
 if(!info||info.brand!==(dom?'네이버':'구글'))return null;
 const u=new URL(info.href);
 for(const key of [...u.searchParams.keys()])if(/(?:token|password|api.?key|secret|credential|auth|session)/i.test(key))u.searchParams.delete(key);
 return {...info,href:u.href};
}
async function addManualPlace(group,a,b){
 if(!mayEditGuide()||working||!['day','hub'].includes(group))return;
 const rec=getCurrentTripRecord();if(!rec)return;
 const data=editClone(rec.data),dom=placeProfile(data).mode==='domestic',categories=allPlaceCategories(data);
 const event=group==='day'?data.timelineDays[a]?.events?.[b]:null;
 const hubs=visibleHubs(data),hub=group==='hub'?hubs[a]:null;
 if(group==='day'&&!event||group==='hub'&&(!hub||!categories.some(c=>c.key===b)))return;
 const initial=event?placeType({tag:event.badge},event):b;
 const ui=wizardProgress();working=true;
 try{
  const pending=ui.ask('장소 직접 추가',event?event.title:hub.hubName+' · '+categories.find(c=>c.key===b).label,[['ok','장소 추가',true],['cancel','취소']]);
  const form=document.createElement('div');form.className='manual-place-form';
  const isPcShot=isDesktopScreenshotEnv();
  form.innerHTML=`${isPcShot?`<div class="manual-shot-pc" id="manual-shot-label" tabindex="0" role="region" aria-label="지도 스크린샷 붙여넣기 또는 파일 드래그">
    <div class="manual-shot-pc-title">📋 지도 스크린샷 붙여넣기 (<span class="shot-kbd">Ctrl+V</span>) · 드래그 (무료 API)</div>
    <div class="manual-shot-pc-desc">캡처 후 <b>Ctrl+V</b> (Mac: ⌘+V)로 바로 붙여넣거나, 이미지 파일을 여기로 <b>드래그</b>해 주세요.</div>
    <div class="manual-shot-pc-btns">
      <button type="button" class="is-primary" id="manual-shot-paste-btn">📋 클립보드 붙여넣기</button>
      <button type="button" id="manual-shot-file-btn">📁 파일 선택</button>
    </div>
    <input type="file" accept="image/*" id="manual-shot" hidden>
   </div>`:`<label class="manual-image-button" id="manual-shot-label">📷 지도 스크린샷에서 정보 읽기 (무료 API 사용)<input type="file" accept="image/*" id="manual-shot"><small>이미지에 보이는 정보만 읽으며 무료 API를 사용합니다.</small></label>`}
   <small id="manual-shot-status" role="status"></small>
   <label>분류<select id="manual-category" ${hub?'disabled':''}>${categories.map(c=>'<option value="'+escapeHtml(c.key)+'" '+(initial===c.key?'selected':'')+'>'+escapeHtml(c.label)+'</option>').join('')}</select></label>
   <label>장소 이름<input id="manual-name" maxlength="100" placeholder="상호 또는 장소명"></label>
   <label>위치 / 주소 (선택)<input id="manual-area" maxlength="140" placeholder="지도에 표시된 주소"></label>
   <label>이동 소요시간 (선택)<input id="manual-duration" maxlength="80" placeholder="예: 도보 약 10분"></label>
   <label>영업시간 (선택)<input id="manual-hours" maxlength="120" placeholder="예: 09:00 ~ 18:00"></label>
   ${dom?'<div class="grid grid-cols-2 gap-2"><label>카카오맵 별점 (선택)<input id="manual-rating" type="number" min="1" max="5" step="0.1" placeholder="4.5"></label><label>카카오맵 리뷰 수 (선택)<input id="manual-reviews" type="number" min="1" step="1" placeholder="100"></label></div>':''}
   ${dom?'<label>네이버 방문자 리뷰 수 (선택)<input id="manual-naver" type="number" min="1" step="1"></label>':''}
   <label>메모 (선택)<textarea id="manual-note" rows="2" maxlength="500" placeholder="먹고 싶은 메뉴, 방문 목적 등"></textarea></label>
   <label>${dom?'네이버':'구글'} 지도 공유 링크 (선택)<input id="manual-map" maxlength="4096" placeholder="https://..."></label>
   <small id="manual-map-status" role="status"></small>`;
  document.querySelector('#updateProgress [role=status]').append(form);
  const $=id=>form.querySelector('#manual-'+id),save=document.querySelector('#updateProgress section button');
  let reading=false,autoName='',active=true;
  if(!categories.some(c=>c.key===initial))$('category').value='activity';
  function validate(){
   const map=manualMapData($('map').value,dom),has=$('map').value.trim();
   const validName=!!diningName(placeText($('name').value));
   $('map-status').textContent=has?(map?(map.title?'링크에 포함된 이름을 확인해 주세요.':'짧은 공유 링크에서는 이름·영업시간을 읽을 수 없어요. 직접 입력하거나 스크린샷을 이용하세요.'):'올바른 '+(dom?'네이버':'구글')+' 지도 링크를 붙여넣으세요.'):'지도 링크 없이 이름만으로 등록할 수 있어요.';
   const validNumbers=['rating','reviews','naver'].every(k=>!$(k)||$(k).validity.valid&&(!$(k).value||Number.isSafeInteger(Number($(k).value))||k==='rating'));
   save.disabled=reading||!validName||!!has&&!map||!validNumbers;
   $('shot-label').hidden=isSamplePreviewActive()||customCategoryKey($('category').value);
   return !save.disabled;
  }
  $('map').oninput=()=>{const map=manualMapData($('map').value,dom);if(map?.title&&(!$('name').value||$('name').value===autoName)){$('name').value=map.title;autoName=map.title}validate()};
  form.addEventListener('input',validate);
  $('category').onchange=validate;
  async function readManualShotFile(file){
   if(blockSampleOnlyFeature('지도 스크린샷 AI 읽기'))return;
   if(!file||reading||customCategoryKey($('category').value))return;
   if(file.type&&!file.type.startsWith('image/')){$('shot-status').textContent='이미지 파일(PNG, JPG, WebP 등)만 인식할 수 있어요.';return}
   reading=true;validate();$('shot-status').textContent='스크린샷을 읽고 있어요… (무료 API)';
   try{
    const key=await guideActionKey('edit',rec.id);
    if(!key)throw Error('API 키가 없어 자동 입력을 사용할 수 없어요. 직접 입력해 주세요.');
    if(isProxyKey(key)&&!(await ensureProxyReadyForAction('utility')))return;
    const {base64Data,mimeType}=await readImageFileCompressed(file);
    const prompt='지도 화면에 명시적으로 보이는 한 장소의 정보만 추출한다. 절대 추측하지 않으며 읽을 수 없는 값은 빈 문자열. '+(dom?'카카오맵 별점 및 리뷰 수는 카카오맵 화면일 때만 넣고 네이버 리뷰와 구분한다.':'구글 지도 평점과 리뷰 수만 넣는다.')+' JSON {"name":"","area":"","hours":"","rating":"","reviews":"","naver":""}만 응답.';
    const raw=await callSelectedAiVisionApi(selectedProvider,key,prompt,base64Data,mimeType,'manual-place-shot');
    const row=extractJsonFromText(raw);if(!row||typeof row!=='object')throw Error('정보를 읽지 못했어요.');
    if(!active||customCategoryKey($('category').value))return;
    for(const k of ['name','area','hours'])if(!$(k).value&&typeof row[k]==='string')$(k).value=placeText(row[k]);
    const rt=Number(row.rating);if($('rating')&&!$('rating').value&&rt>=1&&rt<=5)$('rating').value=String(Math.round(rt*10)/10);
    for(const k of ['reviews','naver']){const v=Number(String(row[k]||'').replaceAll(',',''));if($(k)&&!$(k).value&&Number.isSafeInteger(v)&&v>0)$(k).value=String(v)}
    $('shot-status').textContent='✅ 읽은 정보를 반영했어요. 확인 후 추가하세요.';
   }catch(e){if(active)$('shot-status').textContent=wizardError(e)}
   finally{reading=false;if(active)validate()}
  }
  $('shot').onchange=()=>{const f=$('shot').files?.[0];$('shot').value='';if(f)readManualShotFile(f)};
  let onManualPaste=null;
  if(isPcShot){
   const dropEl=$('shot-label');
   const pasteBtn=$('shot-paste-btn');
   const fileBtn=$('shot-file-btn');
   if(fileBtn)fileBtn.onclick=()=>$('shot').click();
   if(pasteBtn)pasteBtn.onclick=async()=>{
    if(!navigator.clipboard||typeof navigator.clipboard.read!=='function'){$('shot-status').textContent='이 브라우저는 버튼 붙여넣기를 지원하지 않아요. 키보드에서 Ctrl+V (Mac: ⌘+V)를 눌러 주세요.';return}
    try{
     const items=await navigator.clipboard.read();
     for(const it of items){
      const imgType=it.types.find(t=>t.startsWith('image/'));
      if(imgType){const blob=await it.getType(imgType);await readManualShotFile(blob);return}
     }
     $('shot-status').textContent='클립보드에 이미지가 없어요. 스크린샷을 캡처한 뒤 다시 눌러 주세요.';
    }catch{$('shot-status').textContent='클립보드 권한이 필요해요. 키보드에서 Ctrl+V (Mac: ⌘+V)를 바로 눌러 주세요.'}
   };
   if(dropEl){
    ['dragenter','dragover'].forEach(ev=>dropEl.addEventListener(ev,e=>{e.preventDefault();dropEl.classList.add('is-dragover')}));
    dropEl.addEventListener('dragleave',e=>{if(e.target===dropEl)dropEl.classList.remove('is-dragover')});
    dropEl.addEventListener('drop',e=>{e.preventDefault();dropEl.classList.remove('is-dragover');const f=e.dataTransfer?.files?.[0];if(f)readManualShotFile(f)});
   }
   onManualPaste=(e)=>{
    if(!active||reading||customCategoryKey($('category').value))return;
    const items=[...(e.clipboardData?.items||[])];
    const imgItem=items.find(it=>it.type&&it.type.startsWith('image/'));
    if(imgItem){e.preventDefault();const f=imgItem.getAsFile();if(f)readManualShotFile(f)}
   };
   window.addEventListener('paste',onManualPaste);
  }
  validate();(isPcShot?$('shot-label'):$('name'))?.focus();
  let action='cancel';
  try{action=await pending;}finally{active=false;if(onManualPaste)window.removeEventListener('paste',onManualPaste);}
  if(action!=='ok'||!validate())return;
  const map=manualMapData($('map').value,dom),name=placeText($('name').value),area=placeText($('area').value),cat=$('category').value;
  if(!categories.some(c=>c.key===cat)||hub&&cat!==b)return;
  const naviQuery=[name,area].filter(Boolean).join(' ').trim();
  const item={name,localName:name,localArea:area,tag:cat,manualPlace:true,manualDetails:true,ratingSource:'manual',mapLink:map?.href||'',mapQuery:naviQuery,distance:placeText($('duration').value),hours:placeText($('hours').value),desc:$('note').value.trim().slice(0,500)};
  item.mapQuery=placeQuery(item,area||hub?.hubName||event?.basePoint||'');
  if($('rating')?.value)item[dom?'kakaoRating':'rating']=Number($('rating').value);
  if($('reviews')?.value)item[dom?'kakaoReviewCount':'reviewCount']=Number($('reviews').value);
  if($('naver')?.value)item.naverVisitorReviewCount=Number($('naver').value);
  let list;
  if(event)list=event.places||=[];
  else{data.hubPlacesData=hubs;list=hub.categories[cat]||=[];hub.categories[cat]=list;}
  if(overlapsSpot(item,list)||item.mapLink&&list.some(x=>x.mapLink===item.mapLink))throw Error('이미 등록된 장소입니다.');
  list.push(item);
  ui.show('장소를 저장하고 있어요','기존 추천과 일정은 그대로 유지됩니다.');
  await saveSpot(rec,{group},null,data);
  if(currentTripId===rec.id){currentTripData=getCurrentTripRecord().data;if(event)renderDaySelectorAndTimeline();else renderFoodHubTab()}
  showToast('장소를 추가했어요.');
 }catch(e){await ui.ask('장소를 추가하지 못했어요',wizardError(e),[['ok','확인']])}
 finally{working=false;ui.close()}
}

function placeCategory(key){
 return allPlaceCategories().find(c=>c.key===key)||{key:'other',label:'추천 장소',shortLabel:'장소',icon:'📍'};
}
function placeMapActions(item,isDomestic){
 const exact=savedMap(item);
 if(exact&&!item.manualDetails)return exact;
 const q=koreanSearch(item)||(item.manualDetails?placeQuery(item):'');
 if(!q)return exact;
 const urls=buildMapUrls(q);
 return '<div class="place-map-actions">'+(isDomestic?
  renderKoreanNaviButtonsHtml(q,'','','내비 바로 시작')+'<a href="'+escapeHtml(mapDetails(item.mapLink)?.brand==='네이버'?mapDetails(item.mapLink).href:urls.naverSearch)+'" target="_blank" rel="noopener noreferrer" class="place-map-link">🗺️ 네이버 지도에서 위치·상세 보기 ↗</a>':
  '<a href="'+escapeHtml(item.groundedMapsPlaceId?urls.dir+'&destination_place_id='+encodeURIComponent(item.groundedMapsPlaceId):urls.dir)+'" target="_blank" rel="noopener noreferrer" class="place-navi-link">🧭 구글 내비 바로 시작 ↗</a><a href="'+escapeHtml(mapDetails(item.mapLink)?.brand==='구글'?mapDetails(item.mapLink).href:(item.groundedMapsUri&&/^https:\/\//i.test(item.groundedMapsUri)?item.groundedMapsUri:urls.search))+'" target="_blank" rel="noopener noreferrer" class="place-map-link">📍 구글 지도에서 상세·별점 보기 ↗</a>')+'</div>';
}
function placeInformation(x){
 const known=v=>{
  const t=placeText(v);
  return t&&!/^(?:미정|미확인|정보 없음|정보없음|알 수 없음|확인 필요|방문 전 확인(?: 필요)?|영업시간 미상|영업시간 확인 필요|시간 미상|영업시간 정보 없음|영업시간 미확인|미상|불명|없음|unknown|n\/?a|-|—)$/i.test(t)?t:'';
 };
 const duration=/\d+(?:\s*[-~–〜]\s*\d+)?\s*(?:시간|분|초|hours?|hrs?|minutes?|mins?)\b|\d+(?:\s*[-~–〜]\s*\d+)?\s*(?:시간|분|초)/i;
 const hasDuration=v=>duration.test(v);
 const raw=known(x.distance),fields=[x.areaKo,x.location,x.area,x.address,x.localArea].map(known);
 const legacyLocation=raw&&!hasDuration(raw)&&!/^\s*(?:약\s*)?\d+(?:[.,]\d+)?\s*(?:m|km|킬로미터|미터)\s*$/i.test(raw)&&!/^도보$|^차량$|^대중교통$/.test(raw)?raw:'';
 const location=legacyLocation||fields.find(v=>v&&!hasDuration(v))||'';
 const distance=[raw,known(x.travelTime),known(x.travelDuration),...fields].find(v=>v&&hasDuration(v))||'';
 const hours=[x.hours,x.openingHours,x.businessHours,x.operatingHours].map(known).find(v=>v&&(/\d{1,2}\s*[:시]\s*\d{0,2}|24\s*시간|연중무휴|오전\s*\d|오후\s*\d|\d{1,2}\s*(?:am|pm)|상시\s*개방/i.test(v)))||'';
 return {location,distance,hours};
}
// Shared outline icons: no external icon library or per-category markup needed.
const PLACE_INFO_ICONS={
 location:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 distance:'<circle cx="6" cy="18" r="2.5"/><path d="M9 18h6.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="4" r="2.5"/>',
 hours:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};
function placeInfoIcon(kind){
 return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+PLACE_INFO_ICONS[kind]+'</svg>';
}
function renderPlaceInformation(x){
 const {location,distance,hours}=placeInformation(x);
 const row=(kind,label,value)=>value?'<div class="place-info-row" data-place-info="'+kind+'">'+placeInfoIcon(kind)+'<span aria-label="'+label+'">'+escapeHtml(value)+'</span></div>':'';
 const rows=row('location','위치',location)+row('distance','이동 소요시간',distance)+row('hours','영업시간',hours);
 return rows?'<div class="place-location place-info">'+rows+'</div>':'';
}

function renderPlaceVerifyBadgeHtml(item){
 if(!item?.groundedMapsUri||!/^https:\/\//i.test(item.groundedMapsUri))return '';
 const pid=String(item.groundedMapsPlaceId||'');
 const src=String(item.dbSource||'');
 const isKakao=src==='kakao'||pid.startsWith('kakao:')||/map\.kakao\.com/i.test(item.groundedMapsUri);
 const isTour=src==='tourapi'||pid.startsWith('tour:');
 const label=isKakao?'카카오맵 확인':(isTour?'한국관광공사 확인':'<span translate="no">Google Maps</span> 확인');
 return `<div class="place-grounding-cite"><span class="place-grounding-check" aria-hidden="true">✓</span><span>${label}</span> · <a href="${escapeHtml(item.groundedMapsUri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.groundedMapsTitle||item.name)} ↗</a></div>`;
}
// Both tabs share one card. Only the stored list reference differs.
function formatOnDemandPlaceDetailHtml(detail){
 if(!detail||typeof detail!=='object')return '';
 if(detail.linkOnly)return `<div class="place-detail-msg">${escapeHtml(detail.message||'지도 링크에서 최신 영업시간을 확인해 주세요.')}</div>`;
 const lines=[];
 if(detail.source==='places-detail'){
  const head=[];
  if(typeof detail.rating==='number')head.push(`⭐ ${detail.rating.toFixed(1)}${typeof detail.reviewCount==='number'?` (${detail.reviewCount.toLocaleString('ko-KR')}건)`:''}`);
  if(detail.openNow===true)head.push('<span class="place-detail-open">조회 당시 영업 중</span>');
  else if(detail.openNow===false)head.push('<span class="place-detail-closed">조회 당시 영업 종료</span>');
  if(head.length)lines.push(`<div class="place-detail-head">${head.join(' · ')}</div>`);
  if(Array.isArray(detail.weekdayHours)&&detail.weekdayHours.length){
   lines.push(`<ul class="place-detail-hours">${detail.weekdayHours.map(h=>`<li>${escapeHtml(h)}</li>`).join('')}</ul>`);
  }else if(!head.length){
   lines.push('<div class="place-detail-msg">등록된 영업시간 정보가 없습니다. 지도에서 확인해 주세요.</div>');
  }
 }else{
  if(detail.hours)lines.push(`<div><b>🕒 이용시간:</b> ${escapeHtml(detail.hours)}</div>`);
  if(detail.closed)lines.push(`<div><b>📅 휴무일:</b> ${escapeHtml(detail.closed)}</div>`);
  if(detail.parking)lines.push(`<div><b>🅿️ 주차:</b> ${escapeHtml(detail.parking)}</div>`);
  if(detail.fee)lines.push(`<div><b>💳 요금:</b> ${escapeHtml(detail.fee)}</div>`);
  if(detail.phone)lines.push(`<div><b>📞 문의:</b> ${escapeHtml(detail.phone)}</div>`);
  if(!lines.length)lines.push('<div class="place-detail-msg">등록된 상세 정보가 없습니다.</div>');
 }
 return lines.join('');
}

function canLoadOnDemandDetail(item){
 if(!item||item.manualPlace||!isProxyMode())return false;
 const pid=String(item.groundedMapsPlaceId||'').trim();
 if(!pid||pid.startsWith('kakao:'))return false;
 return pid.startsWith('tour:')||/^[A-Za-z0-9_-]{8,180}$/.test(pid);
}

async function loadPlaceDetailCard(btn){
 const card=btn?.closest?.('.place-card');
 const box=card?.querySelector?.('.place-detail-box');
 const pid=btn?.dataset?.placeId||'';
 const ptype=btn?.dataset?.primaryType||'';
 if(!box||!pid)return;
 if(!box.hidden&&box.dataset.loaded==='1'){
  box.hidden=true;
  btn.textContent='🕒 영업시간·상세';
  return;
 }
 if(box.dataset.loaded==='1'){
  box.hidden=false;
  btn.textContent='🕒 상세 접기';
  return;
 }
 btn.disabled=true;
 btn.textContent='조회 중…';
 box.hidden=false;
 box.innerHTML='<div class="place-detail-msg">영업시간·상세 정보를 확인하고 있어요…</div>';
 const out=await fetchPlaceDetailOnDemand(pid,ptype);
 btn.disabled=false;
 if(!out.ok){
  box.innerHTML=`<div class="place-detail-msg">${escapeHtml(out.message||'상세 정보를 불러오지 못했어요.')}</div>`;
  btn.textContent='🕒 다시 조회';
  return;
 }
 if(out.detail?.linkOnly){box.innerHTML=formatOnDemandPlaceDetailHtml(out.detail);btn.textContent='🕒 다시 조회';return;}
 box.dataset.loaded='1';
 box.innerHTML=formatOnDemandPlaceDetailHtml(out.detail);
 btn.textContent='🕒 상세 접기';
}
function renderPlaceCard(item,raw,group,a,b,category,isDomestic){
 const meta=placeCategory(category),key=(item.name||'').trim(),wished=isSpotWishlisted(key);
 const hasDetailBtn=canLoadOnDemandDetail(item);
 const detailPid=String(item.groundedMapsPlaceId||'').trim();
 const detailType=String(item.dbPrimaryType||'').trim();
 const cachedDetail=hasDetailBtn&&typeof sessionPlaceDetailCache!=='undefined'?sessionPlaceDetailCache.get(detailCacheKey(detailPid,detailType)):null;
 return `<div class="place-tone place-card${wished?' place-card-wished':''}" data-place-category="${meta.key}" data-dish="${escapeHtml(foodKind(item))}">
  <div class="place-card-main">
   <div class="place-card-top">
    <label class="place-wish-label">
     <input type="checkbox" ${wished?'checked':''} data-wish="${escapeHtml(key)}" aria-label="${escapeHtml(key+' 찜하기')}" onchange="toggleWishlistSpot(this.dataset.wish)" />
     <span class="place-kind">${meta.icon} ${escapeHtml(meta.shortLabel)}</span>
     ${wished?'<span class="place-wish-mark">★ 찜</span>':''}
    </label>
    ${renderRatingBadgeHtml(item,isDomestic)}
   </div>
   ${placeTitleHtml(item)}
   ${renderPlaceInformation(item)}
   ${item.desc?'<p class="place-description">'+escapeHtml(item.desc)+'</p>':''}
   ${item.tip?'<div class="place-tip"><span aria-hidden="true" class="place-tip-icon">💡</span><span><b>맞춤 팁:</b> '+escapeHtml(item.tip)+'</span></div>':''}
   ${placeExtras(item)}
   ${renderPlaceVerifyBadgeHtml(item)}
   ${hasDetailBtn?`<div class="place-detail-box" ${cachedDetail?'data-loaded="1"':'hidden'}>${cachedDetail?formatOnDemandPlaceDetailHtml(cachedDetail):''}</div>`:''}
  </div>
  <div class="place-card-actions">
   ${placeMapActions(item,isDomestic)}
   ${hasDetailBtn?`<button type="button" class="place-detail-btn" data-place-id="${escapeHtml(detailPid)}" data-primary-type="${escapeHtml(detailType)}" onclick="loadPlaceDetailCard(this)">${cachedDetail?'🕒 상세 접기':'🕒 영업시간·상세'}</button>`:''}
   ${spotAction(item,raw,group,a,b)}
  </div>
 </div>`;
}
function renderTimelinePlaceGroups(places,ev,evIdx,isDomestic){
 const groups=new Map();
 // Category ordering never mutates the saved list, so replace/delete indices remain valid.
 for(const item of places){
  const category=placeCategory(placeType(item,ev)).key;
  if(!groups.has(category))groups.set(category,[]);
  groups.get(category).push(item);
 }
 const keys=allPlaceCategories().map(c=>c.key).concat('other');
 return keys.filter(k=>groups.has(k)).map(k=>{
  const meta=placeCategory(k),items=groups.get(k);
  return `<section class="place-tone place-group" data-place-category="${meta.key}">
   <h4 class="place-group-title">${meta.icon} ${escapeHtml(meta.label)} ${items.length}곳</h4>
   <div class="place-card-grid">${items.map(item=>renderPlaceCard(item,ev.places,'day',currentDayIndex,evIdx,k,isDomestic)).join('')}</div>
  </section>`;
 }).join('');
}


function renderEventKind(ev){
 const raw=String(ev.badge||'일정').trim();
 let category='other';
 if(Object.hasOwn(placeLimits,raw))category=raw;
 else if(cafePattern.test(raw))category='cafe';
 else if(mealPattern.test(raw)||/🍽|🍴|🥢/.test(raw)||/^(아침|저녁)$/.test(raw))category='food';
 else if(/박물관|실내|미술관|전시/.test(raw))category='indoor';
 else if(/바$|^바[\s·]|펍|야간/.test(raw))category='bar';
 else if(/쇼핑|마트|시장|기념품/.test(raw))category='shopping';
 else if(/명소|공원|자연|관광|전망/.test(raw))category='nature';
 else if(/액티비티|체험/.test(raw))category='activity';
 const meta=placeCategory(category);
 const label=category==='other'?raw:(Object.hasOwn(placeLimits,raw)?meta.shortLabel:raw.replace(/^[\s\p{S}\uFE0F\u200D]+/u,'').trim()||meta.shortLabel);
 return '<span class="place-tone place-kind event-kind" data-place-category="'+category+'">'+(category==='other'?'':meta.icon+' ')+escapeHtml(label)+'</span>';
}
let inlineEditingKey = null;
let inlineEditDraft = null;
let clockPickerState = { open:false, period:'오전', hour:1, minute:0, onConfirm:null };

const MOVE_BADGE_ICONS = [
  { icon:'✈️', label:'비행기', transit:'비행기' },
  { icon:'🚆', label:'기차', transit:'기차' },
  { icon:'🚇', label:'지하철', transit:'지하철' },
  { icon:'🚌', label:'버스', transit:'버스' },
  { icon:'🚗', label:'자동차', transit:'자차' },
  { icon:'🚕', label:'택시', transit:'택시' },
  { icon:'🚶', label:'도보', transit:'도보' },
  { icon:'⛴️', label:'배', transit:'배' },
  { icon:'🚡', label:'케이블카', transit:'케이블카' },
  { icon:'🚐', label:'셔틀', transit:'셔틀' },
  { icon:'🚊', label:'트램', transit:'트램' },
  { icon:'🚲', label:'자전거', transit:'자전거' }
];

const TRANSIT_MODE_OPTIONS = [
  { value:'도보', icon:'🚶', label:'🚶 도보' },
  { value:'버스', icon:'🚌', label:'🚌 버스' },
  { value:'지하철', icon:'🚇', label:'🚇 지하철' },
  { value:'기차', icon:'🚆', label:'🚆 기차' },
  { value:'택시', icon:'🚕', label:'🚕 택시' },
  { value:'자차', icon:'🚗', label:'🚗 자차' },
  { value:'렌터카', icon:'🚙', label:'🚙 렌터카' },
  { value:'비행기', icon:'✈️', label:'✈️ 비행기' },
  { value:'배', icon:'⛴️', label:'⛴️ 배·페리' },
  { value:'케이블카', icon:'🚡', label:'🚡 케이블카' },
  { value:'셔틀', icon:'🚐', label:'🚐 셔틀' },
  { value:'트램', icon:'🚊', label:'🚊 트램' },
  { value:'자전거', icon:'🚲', label:'🚲 자전거' }
];

const INLINE_SYMBOL_CHIPS = [
  { label:'- 목록', text:'- ', lineStart:true, title:'불렛 목록 (- )' },
  { label:'→', text:'→', padSpaces:true, title:'화살표 (→)' },
  { label:'↔', text:'↔', padSpaces:true, title:'양방향 화살표 (↔)' },
  { label:'·', text:'·', padSpaces:true, title:'가운뎃점 (·)' },
  { label:'※', text:'※ ', title:'참고 (※ )' },
  { label:'✓', text:'✓ ', title:'체크 (✓ )' },
  { label:'💡', text:'💡 ', title:'팁 (💡 )' },
  { label:'⚠️', text:'⚠️ ', title:'주의 (⚠️ )' }
];

function isMoveBadge(badge){
  const s=String(badge||'').trim();
  return s==='이동'||/\s+이동$/.test(s);
}

function moveBadgeIcon(badge){
  const s=String(badge||'').trim();
  if(!isMoveBadge(s))return '🚆';
  const lead=s.replace(/\s*이동$/,'').trim();
  return lead||'🚆';
}

function eventBadgePresentation(badge){
  const raw=String(badge||'일정').trim();
  let category='other';
  if(Object.hasOwn(placeLimits,raw))category=raw;
  else if(cafePattern.test(raw))category='cafe';
  else if(mealPattern.test(raw)||/🍽|🍴|🥢/.test(raw)||/^(아침|저녁)$/.test(raw))category='food';
  else if(/박물관|실내|미술관|전시/.test(raw))category='indoor';
  else if(/바$|^바[\s·]|펍|야간/.test(raw))category='bar';
  else if(/쇼핑|마트|시장|기념품/.test(raw))category='shopping';
  else if(/명소|공원|자연|관광|전망/.test(raw))category='nature';
  else if(/액티비티|체험/.test(raw))category='activity';
  const meta=placeCategory(category);
  const label=category==='other'?raw:(Object.hasOwn(placeLimits,raw)?meta.shortLabel:raw.replace(/^[\s\p{S}\uFE0F\u200D]+/u,'').trim()||meta.shortLabel);
  const text=(category==='other'?'':meta.icon+' ')+label;
  return {category,text};
}

function transitIconForLabel(label){
  const s=String(label||'').trim();
  for(const item of TRANSIT_MODE_OPTIONS){
    if(s.includes(item.value))return item.icon;
  }
  if(/KTX|SRT|전철|열차|신칸센|특급|JR/i.test(s))return '🚆';
  if(/트램|노면전차|모노레일/i.test(s))return '🚊';
  if(/그랩|콜택시|우버/i.test(s))return '🚕';
  if(/셔틀|픽업|프라이빗/i.test(s))return '🚐';
  if(/항공|비행|공항/i.test(s))return '✈️';
  if(/페리|배|선박|유람선|크루즈|보트/i.test(s))return '⛴️';
  if(/곤돌라|리프트|로프웨이/i.test(s))return '🚡';
  if(/자전거|바이크|킥보드/i.test(s))return '🚲';
  if(/차량|자동차|운전/i.test(s))return '🚗';
  return '🧭';
}

function resolveTransitModeDraft(rawMode){
  const clean=String(rawMode||'').replace(/^#\s*/,'').trim();
  if(!clean)return {modeSelect:'도보',modeCustom:''};
  const exact=TRANSIT_MODE_OPTIONS.find(o=>o.value===clean);
  if(exact)return {modeSelect:exact.value,modeCustom:''};
  if(clean==='항공')return {modeSelect:'비행기',modeCustom:''};
  if(clean==='페리')return {modeSelect:'배',modeCustom:''};
  if(clean==='자동차'||clean==='차량')return {modeSelect:'자차',modeCustom:''};
  return {modeSelect:'__custom__',modeCustom:clean};
}

function defaultTransitModeForBadge(badge){
  if(isMoveBadge(badge)){
    const ic=moveBadgeIcon(badge);
    const matched=MOVE_BADGE_ICONS.find(m=>m.icon===ic);
    if(matched)return matched.transit;
  }
  return '도보';
}

function parseEventTimePair(value){
  const raw=String(value||'').trim();
  const m=raw.match(/^(\d{1,2}):(\d{2})\s*(?:[~～–—-]|부터)\s*(\d{1,2}):(\d{2})$/);
  if(!m){
    const single=raw.match(/^(\d{1,2}):(\d{2})$/);
    if(single){
      const sh=String(Math.min(23,Math.max(0,Number(single[1])))).padStart(2,'0');
      const sm=String(Math.min(59,Math.max(0,Number(single[2])))).padStart(2,'0');
      return {start:`${sh}:${sm}`,end:`${sh}:${sm}`,hasStart:true,hasEnd:false};
    }
    return {start:'09:00',end:'10:00',hasStart:false,hasEnd:false};
  }
  const sh=String(Math.min(23,Math.max(0,Number(m[1])))).padStart(2,'0');
  const sm=String(Math.min(59,Math.max(0,Number(m[2])))).padStart(2,'0');
  const eh=String(Math.min(24,Math.max(0,Number(m[3])))).padStart(2,'0');
  const em=String(eh==='24'?0:Math.min(59,Math.max(0,Number(m[4])))).padStart(2,'0');
  return {start:`${sh}:${sm}`,end:`${eh}:${em}`,hasStart:true,hasEnd:true};
}

function parseMinutesSafe(hhmm){
  const m=String(hhmm||'').trim().match(/^(\d{1,2}):(\d{2})$/);
  if(!m)return null;
  const h=Number(m[1]),min=Number(m[2]);
  if(h<0||h>24||min<0||min>59||(h===24&&min!==0))return null;
  return h*60+min;
}

