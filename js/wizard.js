    // =========================================================================
    // 3. 6단계 위자드 제어
    // =========================================================================
const W=id=>document.getElementById('wiz-'+id), wizardOriginal=document.getElementById('wizard-modal').innerHTML;
let updating=null, working=false;
function wizardPanel(id,title,choices,body){
 return '<section class="choice"><b>'+title+'</b><div>'+choices.map((s,i)=>'<button type="button" onclick="choosePlan(\''+id+'\','+i+')">'+s+'</button>').join('')+'</div><div id="wiz-'+id+'-panel" class="space-y-3">'+body+'</div></section>'
}
function choosePlan(id,n){
 if(id==='stay'&&n===1)n=2; const panel=W(id+'-panel');panel.dataset.choice=n;panel.hidden=n!==(id==='stay'?2:1);
 [...panel.previousElementSibling.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===(id==='stay'&&n===2?1:n)));
}
function syncAirWrapPlacement(){
 const airWrap=W('air-wrap');if(!airWrap)return;
 const isDom=currentWizardMode==='domestic';
 const slot=W(isDom?'dom-air-slot':'intl-air-slot');
 if(slot&&airWrap.parentElement!==slot)slot.append(airWrap);
 const domSelected=getSelectedChipValues('wiz-dom-transport-chips');
 airWrap.hidden=isDom&&!domSelected.includes('국내선 항공');
 const titleEl=airWrap.querySelector('.choice > b');
 if(titleEl)titleEl.textContent=isDom?'✈️ 국내선 항공편을 예약하셨나요?':'항공편을 예약하셨나요?';
 renderFlightCards();
}
function tripStep(){
 const summary=document.getElementById('trip-recommend-summary');
 const wizDays=typeof tripPlannedTotalDays==='function'?tripPlannedTotalDays({startDate:W('start-date')?.value,endDate:W('end-date')?.value}):0;
 const progNote=wizDays>=PROGRESSIVE_THRESHOLD_DAYS&&(!updating||W('policy')?.value==='new')?' 6일 이상 장기 여행은 무료 AI 한도 보호를 위해 먼저 1~3일차를 완성해 보여드리고, 가이드북 안에서 3일씩 이어서 만들 수 있어요.':'';
 if(summary)summary.textContent=(currentWizardMode==='domestic'?'국내 여행은 식당·카페·명소·체험·전시를 함께 추천해요. 국내 장소 검색에는 크레딧을 쓰지 않아요.':'국외 여행은 식당과 카페를 먼저 추천해요. 명소나 체험은 [장소]에서 추가로 추천받을 수 있어요. 추가 추천에는 크레딧이 사용돼요.')+progNote;
 const storage=document.getElementById('trip-save-summary');
 if(storage)storage.textContent=canUseCloudSync()?'다른 기기에서도 같은 구글 계정으로 로그인하면 저장한 여행을 볼 수 있어요.':'현재 이 브라우저에 저장돼요. 브라우저 데이터를 지우면 여행이 사라질 수 있어요.';

 const s=currentWizardStep;
 W('step-title').textContent=(updating?'수정 · ':'')+WIZARD_TITLES[s-1];W('jump').value=s;W('jump').hidden=!updating;
 W('fast').hidden=s!==1||!!updating;W('review').hidden=!updating||s===6;
 W('prev-btn').style.display=s===1?'none':'';
 W('step-1').parentElement.scrollTop=0;
 W('period').textContent=W('start-date').value+' ~ '+W('end-date').value+' · 날짜를 비우면 여행 기간을 사용합니다.';
 W('rent-wrap').hidden=!getSelectedChipValues('wiz-'+(currentWizardMode==='domestic'?'dom':'intl')+'-transport-chips').includes('렌터카');
 syncAirWrapPlacement();
 paintDomesticTickets();
 paintRental();
 if(typeof syncWizardSampleControls==='function')syncWizardSampleControls();
}

function openWizard(mode='international',step=1,r=null){
 if(r&&isSampleTripId(r.id)){blockSampleOnlyFeature('AI 가이드북 재설계');return;}
 if(r&&!mayEditGuide(r.id))return;
 if(working)return;
 if(!r&&getOwnedTrips().length>=MAX_OWNED_TRIPS){
  void checkOwnedTripLimit('새 여행을 만들려면');
  return;
 }
 document.getElementById('wizard-modal').innerHTML=wizardOriginal;
 updating=r?{id:r.id,base:editProjection(r.data),record:r}:null;
 guestCounts={adult:2,child:0,infant:0};
 flightState={out:[],in:[]};
 domTicketState={train:{out:null,in:null},bus:{out:null,in:null}};
 W('step-1').insertAdjacentHTML('beforebegin','<select id="wiz-jump" class="entry" onchange="goToWizardStep(+this.value)">'+WIZARD_TITLES.map((x,i)=>'<option value="'+(i+1)+'">수정 단계 이동 · '+x+'</option>').join('')+'</select>');
 W('step-1').insertAdjacentHTML('afterbegin','<div id="wiz-edit-title" hidden><p id="wiz-legacy"></p><label>가이드북 제목<input class="entry" id="wiz-name"></label></div>');
 W('step-2').insertAdjacentHTML('afterbegin','<p>아직 정하지 않았다면 바로 다음으로 넘어가세요. 이동 방법은 일정에 맞춰 추천합니다.</p>');
 W('air-wrap').innerHTML=wizardPanel('air','항공편을 예약하셨나요?',['아직 예약 전','예약 완료'],W('air-wrap').innerHTML);
 W('rent-wrap').innerHTML=wizardPanel('rent','렌터카를 예약하셨나요?',['아직 예약 전','예약 완료'],W('rent-wrap').innerHTML);
 W('step-2').append(W('rent-wrap'));
 initDomesticTickets();
 W('step-3').innerHTML='<p id="wiz-period"></p>'+wizardPanel('stay','숙소나 숙박 지역을 정하셨나요?',['아직 미정','예약 완료 · 지역만 결정'],W('step-3').innerHTML); W('stay-panel').parentElement.insertAdjacentHTML('beforeend','<p>미정이면 동선에 맞는 숙박 지역을 추천합니다.</p>');
 for(const k of ['air','train','bus','rent','stay'])choosePlan(k,0);
 W('next-btn').insertAdjacentHTML('beforebegin','<button id="wiz-fast" class="shortcut" onclick="generateAiGuidebook(true)">AI로 바로 만들기</button><button id="wiz-review" class="shortcut" onclick="goToWizardStep(6)">수정 마무리</button>');
 W('step-6').insertAdjacentHTML('afterbegin','<div id="wiz-options" class="choice"><b>어떻게 수정할까요?</b><input type="hidden" id="wiz-policy" value="keep"><div role="radiogroup" aria-label="수정 방식"><label class="policyCard"><input type="radio" name="editChoice" value="keep" checked><span><strong>기존 일정 유지하며 조정</strong><small>기존 동선을 참고해 시간과 장소를 조정해요. 같은 장소와 식사 시간의 추천을 우선 유지해요.</small></span></label><label class="policyCard"><input type="radio" name="editChoice" value="food" ><span><strong>식당·카페 추가 추천</strong><small>기존 식당과 카페는 그대로 두고 식사 시간과 동선에 맞는 곳을 더 찾아요.</small></span></label><label class="policyCard"><input type="radio" name="editChoice" value="place" ><span><strong>여행지별 가볼만한 곳 추가 추천</strong><small>저장된 희망 장소와 숙소 주변에 새로운 장소를 더해요.</small></span></label><label class="policyCard"><input type="radio" name="editChoice" value="new" ><span><strong>전체 일정 다시 추천</strong><small>입력한 여행 조건만으로 처음부터 다시 짜요. 기존 일정과 가볼만한 곳은 새 결과로 교체돼요.</small></span></label><label class="policyCard"><input type="radio" name="editChoice" value="save" ><span><strong>정보만 수정하고 일정 유지</strong><small>AI를 쓰지 않고 입력한 여행 정보만 저장해요.</small></span></label></div><p id="wiz-only" hidden>부분 추천은 저장된 일정을 유지하되, <b>5단계 음식 취향(스타일·선호·제외)</b>은 반영해 새 장소를 찾아요. 1~4단계 변경은 저장되지 않아요.</p><p>메모·찜·준비물·정산은 유지됩니다. 수정 전 일정은 클라우드에 3개까지 보관됩니다. 예약 삭제는 예약 탭에서 해주세요.</p></div>');
 W('options').hidden=!r;
 W('options').addEventListener('change',e=>{
 if(e.target.name!=='editChoice')return;
 W('policy').value=e.target.value;W('policy').onchange();
 W('only').hidden=!['food','place'].includes(e.target.value);
 });
 W('policy').onchange=()=>{W('prov-gemini').parentElement.parentElement.hidden=W('policy').value==='save'};
 if(r){W('edit-title').hidden=false;W('generate-btn').textContent='가이드북 업데이트';document.getElementById('mode-btn-domestic').parentElement.parentElement.hidden=true}
 startWizard(mode,step);updateGuestSummary();
 if(r)hydrate(r);
 tripStep()
}
const inputsMap={destination:'destination',origin:'origin',startDate:'start-date',endDate:'end-date',rentalPickup:'rental-pickup',rentalReturn:'rental-return',rentalPickupPlace:'rental-pickup-place',rentalReturnPlace:'rental-return-place',rentalNote:'rental-note',rentalCode:'rental-code',domTransportNote:'dom-transport-note',foodLike:'food-like',foodAvoid:'food-avoid',specialNotes:'special-notes'};
function hydrate(r){
 const m=r.data.tripMeta||{},p=r.data.planInput?editClone(r.data.planInput):{},bs=r.bookings||[];
 W('name').value=m.title||'';
 if(!r.data.planInput){
 const a=(m.dateRange||'').match(/(20\d\d)[.\/-]\s*(\d{1,2})[.\/-]\s*(\d{1,2})/);
 if(a){const d=Date.UTC(+a[1],a[2]-1,+a[3]);p.startDate=new Date(d).toISOString().slice(0,10);p.endDate=new Date(d+86400000*(r.data.timelineDays.length-1)).toISOString().slice(0,10)}
 p.guests={adult:+m.travelers?.match(/성인\s*(\d+)/)?.[1]||2,child:+m.travelers?.match(/아동\s*(\d+)/)?.[1]||0,infant:+m.travelers?.match(/영유아\s*(\d+)/)?.[1]||0};
 p.hotels=bs.filter(b=>b.category==='hotel').map(b=>({name:b.title,bookingCode:b.bookingCode,bookingUrl:b.url,checkIn:b.datetime?.match(/\d{4}-\d\d-\d\d/g)?.[0],checkOut:b.datetime?.match(/\d{4}-\d\d-\d\d/g)?.[1],breakfast:b.detail?.includes('조식 포함'),dinner:b.detail?.includes('석식 포함')}));
 const f=bs.find(b=>b.category==='flight');if(f){p.air=1;p.flightUrl=f.url;p.out=[{text:f.detail?.split('\n')[0]||''}];p.in=[{text:f.detail?.split('\n')[1]||''}]}
 // Older guides lack the wizard payload. Work only on this edit draft.
 for(const key of Object.keys(inputsMap)){
   const value=[m,r.data,r].map(source=>source[key]).find(v=>typeof v==='string'&&v.trim());
   if(value)p[key]=value;
 }
 const first=r.data.timelineDays?.[0],event=first?.events?.[0];
 const cleanPlace=value=>String(value||'').replace(/^[^가-힣a-zA-Z0-9一-龥ぁ-んァ-ン]+/u,'').trim();
 const flightDest=f?.title?.match(/^(.+?)\s+왕복 항공편$/)?.[1];
 const candidate=cleanPlace(m.title)
   .replace(/(?:\d+박\s*\d+일|\d+일간|\d+년\s*\d+월)/g,' ')
   .replace(/여유롭고|포근한|즐거운|행복한|특별한|신나는|여유로운|따뜻한|우리 가족|온 가족|아이와 함께|부모님과 함께|가족|힐링|완전|정복|렌터카|자유여행|여행|가이드북|일정|나들이|투어|맛집|탐방|호캉스|코스|휴가/g,' ')
   .replace(/[^가-힣a-zA-Z0-9一-龥ぁ-んァ-ン]+/gu,' ').trim();
 const inferred=[];
 if(!p.destination){
   const dest=flightDest||candidate;
   if(dest&&dest.length<60){p.destination=dest;inferred.push('여행지')}
 }
 if(!p.origin){
   const route=event?.transit?.route||'';
   const from=cleanPlace([event?.title,event?.desc].map(x=>String(x||'').match(/^(.{1,28}?)(?:에서|부터|\s+)\s*출발/)?.[1]).find(Boolean)
     || (/[→➜]|->/.test(route)?route.split(/→|➜|->/)[0]:'')
     || (/출발/.test(first?.mapStops?.[0]?.note||'')?first.mapStops[0].name:''));
   if(from&&from.length<=30&&!/^(출발지|숙소|호텔|집|여행|아침|오전|오후)$/.test(from)){p.origin=from;inferred.push('출발지')}
 }
 const car=bs.find(b=>b.category==='rental');
 if(car){
   const times=car.datetime?.match(/\d{4}-\d\d-\d\d[ T]\d\d:\d\d/g)||[];
   p.transports=['렌터카'];p.rent=1;
   p.rentalCode=car.bookingCode||p.rentalCode;p.rentalUrl=car.url||p.rentalUrl;
   p.rentalNote=car.detail||p.rentalNote;
   p.rentalPickup=times[0]?.replace(' ','T')||p.rentalPickup;
   p.rentalReturn=times[1]?.replace(' ','T')||p.rentalReturn;
 }
 if(f){
   const lines=(f.detail||'').split('\n').filter(Boolean);
   const inbound=x=>/^\[?(오는\s*편|귀국|복귀)/.test(x);
   const segment=x=>x?[{text:x.replace(/^\[?(가는\s*편|오는\s*편)\]?\s*[:：]?\s*/,'')}]:[];
   p.out=segment(lines.find(x=>!inbound(x)));
   p.in=segment(lines.find(inbound)||lines.filter(x=>!inbound(x))[1]);
 }
 W('legacy').textContent='기존 가이드북에서 정보를 불러왔습니다. '+(inferred.length?inferred.join('·')+'는 추정한 값이니 확인해 주세요. ':'')+'기록이 없는 항목은 비어 있거나 기본값입니다.';
 }
 for(const [k,id] of Object.entries(inputsMap))W(id).value=p[k]||'';
 guestCounts=p.guests||guestCounts;updateGuestSummary();onTripDateChanged();
 for(const [id,arr] of [['theme',p.themes],['intl-transport',p.transports],['dom-transport',p.transports],['food-style',p.foodStyles]])W(id+'-chips')?.querySelectorAll('button').forEach(b=>setChipState(b,!!arr?.includes(b.dataset.value)));
 if(r.mode==='domestic'&&p.domesticTickets?.flight&&!p.out?.length&&!p.in?.length){
  const legacyAir=p.domesticTickets.flight;
  for(const dir of ['out','in'])if(legacyAir[dir])p[dir]=[legacyAir[dir]];
  if(p.out?.length||p.in?.length)p.air=1;
 }
 for(const dir of ['out','in']){
  flightState[dir]=Array.isArray(p[dir])?p[dir].map(seg=>normalizeFlightLeg(seg)).filter(hasFlightLegContent):[];
 }
 renderFlightCards();
 if(r.mode==='domestic')hydrateDomesticTickets(p.domesticTickets);
 if(p.stay===1&&p.area){p.hotels=[{name:p.area,areaOnly:true,breakfast:false}];p.stay=2}
 if(p.hotels?.length){W('hotels-list').innerHTML='';for(const h of p.hotels)addHotelRow(h.name,h.checkIn,h.checkOut,h.breakfast,h.dinner,h.bookingCode,h.bookingUrl,h.areaOnly)}
 for(const k of ['air','train','bus','rent','stay'])choosePlan(k,p[k]??(k==='stay'&&p.hotels?.length?2:(k==='train'||k==='bus')&&(p.domesticTickets?.[k]?.out||p.domesticTickets?.[k]?.in)?1:0));
 if(p.anchors?.length){W('anchors-list').innerHTML='';for(const a of p.anchors)addAnchorRow(a.date,a.timeSlot,a.place,a.activity,a.place==='[AI 추천]')}
 for(const k of ['rhythm','pace']){
  const rawVal=k==='pace'&&/^여유롭게/.test(String(p[k]||''))?'여유롭게 (충분한 휴식 · 느긋한 동선)':p[k];
  document.querySelectorAll('[name=wiz-'+k+']').forEach(e=>{if(rawVal)e.checked=e.value===rawVal});
 }
 W('anchors-auto-ai').checked=!!p.autoAiAll;toggleAnchorsAutoAi(!!p.autoAiAll);paintRental();
}
function collectWizardPayload(){
 const p=readWizardInputs();for(const k of ['air','train','bus','rent','stay'])p[k]=+(W(k+'-panel')?.dataset.choice||0);
 if(p.mode==='domestic'&&!p.transports.includes('국내선 항공'))p.air=0;
 if(p.mode!=='domestic'||!p.transports.includes('KTX·SRT'))p.train=0;
 if(p.mode!=='domestic'||!p.transports.includes('고속·시외버스'))p.bus=0;
 if(!p.transports.includes('렌터카'))p.rent=0;
 
 if(!p.rent)for(const k of Object.keys(p))if(k.startsWith('rental'))p[k]='';
 for(const dir of ['out','in']){
 const date=dir==='out'?p.startDate:p.endDate;
 let rawLegs=p.air?(flightState[dir]||[]).map(normalizeFlightLeg).filter(hasFlightLegContent):[];
 if(p.mode==='domestic'&&rawLegs.length>1){
  rawLegs=[mergeLegsToDirect(rawLegs)];
 }
 p[dir]=rawLegs;
 p[dir==='out'?'flightsOut':'flightsIn']=rawLegs.map(x=>formatFlightLegString(x,date)).filter(Boolean);
 }
 if(p.mode!=='domestic')p.domTransportNote='';p.area='';
 p.domesticTickets=p.mode==='domestic'?readDomesticTickets(p.transports,p):{};
 if(p.stay!==2)p.hotels=[];
 for(const h of p.hotels){h.checkIn||=p.startDate;h.checkOut||=p.endDate}
 p.area=p.hotels.filter(h=>h.areaOnly).map(h=>h.name+' ('+h.checkIn+'~'+h.checkOut+')').join(', ');
 return p
}
function openTripEditor(id){if(isSampleTripId(id??currentTripId)){blockSampleOnlyFeature('AI 일정 재설계');return;}const r=id==null?getCurrentTripRecord():getSavedTrips().find(t=>t.id===id);if(r&&mayEditGuide(r.id))openWizard(r.mode,1,r)}
function planDates(p){return p.startDate+' ~ '+p.endDate+' · '+((Date.parse(p.endDate)-Date.parse(p.startDate))/86400000)+'박 '+(1+(Date.parse(p.endDate)-Date.parse(p.startDate))/86400000)+'일'}

    function startWizard(mode = 'international', startStep = 1) {
      document.getElementById('wizard-modal').classList.remove('hidden');
      setWizardMode(mode);

      renderFlightCards();
      paintRental();
      if (!document.getElementById('wiz-hotels-list').children.length) addHotelRow();
      if (!document.getElementById('wiz-anchors-list').children.length) addAnchorRow();

      selectProviderInWizard(selectedProvider);
      updateStep1AiStatusBadge();
      goToWizardStep(startStep);
    }

    function updateStep1AiStatusBadge() {
      const box = document.getElementById('wiz-step1-ai-status');
      const txt = document.getElementById('wiz-step1-ai-status-text');
      if (!box || !txt) return;
      const savedKey = updating?guideActionKeyCached('edit',updating.id):availableKey();
      const provName = selectedProvider === 'gemini' ? 'Gemini' : (selectedProvider === 'openai' ? 'ChatGPT' : 'Claude');
      if (isProxyKey(savedKey)) {
        if (needsGoogleLoginForProxy()) {
          box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50 border-amber-200';
          txt.className = 'font-bold text-amber-900';
          txt.textContent = '구글 로그인 후 여행 일정과 장소를 추천받을 수 있어요.';
        } else if (currentWizardMode === 'domestic' && proxyStatus.hasDomesticDb) {
          box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-sageLight/70 border-sage/30';
          txt.className = 'font-bold text-sage';
          txt.textContent = `✨ ${domesticDbLabel()}에서 국내 장소를 찾아요. 크레딧은 쓰지 않아요.`;
        } else if (proxyStatus.placesExhausted || proxyStatus.paidExhausted || proxyStatus.fallbackToFree) {
          box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50 border-amber-200';
          txt.className = 'font-bold text-amber-900';
          txt.textContent = '저장된 장소와 AI 추천을 활용해요. 방문 전 위치와 영업시간을 확인해 주세요.';

        } else if (proxyStatus.hasPlacesKey) {
          box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-sageLight/70 border-sage/30';
          txt.className = 'font-bold text-sage';
          txt.textContent = '구글 지도에서 찾은 장소를 AI가 골라 드려요. 별점과 리뷰는 표시되지 않아요.';
        } else {
          box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-sageLight/70 border-sage/30';
          txt.className = 'font-bold text-sage';
          txt.textContent = '지도 확인 없이 AI가 장소를 추천해요.';
        }
      } else if (savedKey) {
        box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-sageLight/70 border-sage/30';
        txt.className = 'font-bold text-sage';
        txt.textContent = currentWizardMode === 'domestic' && proxyStatus.hasDomesticDb
          ? `✅ 내 API로 추천받고 국내 장소는 ${domesticDbLabel()}에서 무료로 확인해요.`
          : `✅ AI 연결됨 (${provName}) · 2~3단계 예약 스크린샷 자동 입력 사용 가능`;
      } else {
        box.className = 'rounded-2xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50 border-amber-200';
        txt.className = 'font-bold text-amber-900';
        txt.textContent = '가이드북을 생성하려면 6단계에서 Gemini API 키를 등록하거나 체험 권한을 이용하세요.';
      }
    }

    function closeWizard() {if(working)return;updating=null;
      document.getElementById('wizard-modal').classList.add('hidden');
    }

    function setWizardMode(mode) {
      currentWizardMode = mode;
      const isDom = mode === 'domestic';
      document.getElementById('mode-btn-domestic').className = isDom
        ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer bg-terracotta text-white shadow-2xs'
        : 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer text-navy';
      document.getElementById('mode-btn-international').className = !isDom
        ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer bg-terracotta text-white shadow-2xs'
        : 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer text-navy';

      document.getElementById('wiz-mode-badge').textContent = isDom ? '🇰🇷 국내 여행' : '✈️ 국외 여행';
      document.getElementById('wiz-transport-domestic').classList.toggle('hidden', !isDom);
      document.getElementById('wiz-transport-international').classList.toggle('hidden', isDom);
      syncAirWrapPlacement();
      paintDomesticTickets();
      updateStep1AiStatusBadge();
      if(typeof syncWizardSampleControls==='function')syncWizardSampleControls();
    }

    function goToWizardStep(step) {
      currentWizardStep = Math.max(1, Math.min(6, step));
      document.querySelectorAll('.wiz-step').forEach((el, idx) => {
        el.classList.toggle('hidden', idx + 1 !== currentWizardStep);
      });
      document.getElementById('wiz-step-badge').textContent = `STEP ${currentWizardStep} / 6`;
      document.getElementById('wiz-step-title').textContent = WIZARD_TITLES[currentWizardStep - 1];
      document.getElementById('wiz-progress-bar').style.width = `${(currentWizardStep / 6) * 100}%`;

      document.getElementById('wiz-prev-btn').classList.toggle('invisible', currentWizardStep === 1);
      document.getElementById('wiz-next-btn').classList.toggle('hidden', currentWizardStep === 6);
      document.getElementById('wiz-generate-btn').classList.toggle('hidden', currentWizardStep !== 6);tripStep();
    }

    function nextWizardStep() {
      if (currentWizardStep === 1) {
        const dest = document.getElementById('wiz-destination').value.trim();
        const s = document.getElementById('wiz-start-date').value;
        const e = document.getElementById('wiz-end-date').value;
        if (!dest) { showToast('여행지를 입력해 주세요!', true); return; }
        if (!s || !e) { showToast('여행 시작일과 종료일을 선택해 주세요!', true); return; }
        if (new Date(e) < new Date(s)) { showToast('종료일은 시작일 이후여야 합니다.', true); return; }
      }
      goToWizardStep(currentWizardStep + 1);
    }

    function prevWizardStep() {
      goToWizardStep(currentWizardStep - 1);
    }

    function handleDatePaste(e, inputEl) {
      const raw = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      const digits = raw.replace(/\D/g, '');
      if (digits.length === 8) {
        e.preventDefault();
        inputEl.value = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
        if (inputEl.id === 'wiz-start-date' || inputEl.id === 'wiz-end-date') onTripDateChanged();
      }
    }

    function onTripDateChanged() {
      const sEl = document.getElementById('wiz-start-date');
      const eEl = document.getElementById('wiz-end-date');
      const wrap = document.getElementById('wiz-nights-wrap');
      const badge = document.getElementById('wiz-nights-badge');
      if (sEl.value && !eEl.value) eEl.min = sEl.value;
      if (sEl.value && eEl.value) {
        const start = new Date(sEl.value + 'T00:00:00');
        const end = new Date(eEl.value + 'T00:00:00');
        const diff = Math.round((end - start) / 86400000);
        if (diff >= 0) {
          badge.textContent = `📅 ${diff}박 ${diff + 1}일 일정 (${sEl.value} ~ ${eEl.value})`;
        } else {
          badge.textContent = '⚠️ 종료일이 시작일보다 빠릅니다';
        }
        if (wrap) wrap.hidden = false;
      } else {
        if (badge) badge.textContent = '';
        if (wrap) wrap.hidden = true;
      }
      refreshAnchorDateSelects();
    }

    function toggleGuestPopover(forceState) {
      const pop = document.getElementById('wiz-guest-popover');
      if (typeof forceState === 'boolean') pop.classList.toggle('hidden', !forceState);
      else pop.classList.toggle('hidden');
    }

    function changeGuestCount(type, delta) {
      const minVal = type === 'adult' ? 1 : 0;
      guestCounts[type] = Math.max(minVal, Math.min(15, (guestCounts[type] || 0) + delta));
      updateGuestSummary();
    }

    function updateGuestSummary() {
      document.getElementById('guest-count-adult').textContent = guestCounts.adult;
      document.getElementById('guest-count-child').textContent = guestCounts.child;
      document.getElementById('guest-count-infant').textContent = guestCounts.infant;
      const parts = [`성인 ${guestCounts.adult}명`];
      if (guestCounts.child > 0) parts.push(`아동 ${guestCounts.child}명`);
      if (guestCounts.infant > 0) parts.push(`영유아 ${guestCounts.infant}명`);
      document.getElementById('wiz-guest-summary').textContent = parts.join(' · ');
    }

    function toggleChip(btn) {
      setChipState(btn, btn.dataset.selected !== 'true');tripStep();
    }

    function setChipState(btn, selected) {
      btn.dataset.selected = selected ? 'true' : 'false';
      btn.className = selected
        ? 'wiz-chip px-3.5 py-2 rounded-full border border-terracotta bg-terracotta text-white text-xs font-bold transition cursor-pointer shadow-2xs'
        : 'wiz-chip px-3.5 py-2 rounded-full border border-gray-200 bg-white text-xs font-semibold text-navy hover:border-terracotta transition cursor-pointer';
    }

    function getSelectedChipValues(containerId) {
      return Array.from(document.querySelectorAll(`#${containerId} .wiz-chip[data-selected="true"]`)).map(b => b.dataset.value);
    }


