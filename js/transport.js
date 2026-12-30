const DOM_TICKET_TYPES={
 train:{
  chip:'KTX·SRT',title:'KTX·SRT 열차 이동 정보',shortName:'KTX·SRT',icon:'🚄',booking:'transport',
  panelQuestion:'🚄 KTX·SRT 승차권을 예약하셨나요?',
  shotType:'wiz-dom-train',shotBtnText:'📷 KTX·SRT 예약 현황 스크린샷으로 자동입력',
  shotHint:'승차권·예약 현황 스크린샷을 올리면 출발역·도착역과 출발·도착 시각을 자동으로 채워드려요.',
  cardGuide:'가는 편·오는 편 버튼을 눌러 출발역·도착역과 시각을 입력해 주세요. (도착 시각은 비워도 저장할 수 있어요)',
  subHeader:'',
  depLabel:'출발역',arrLabel:'도착역',
  fromPh:'예: 서울역 / 수서역',toPh:'예: 강릉역 / 부산역',
  codePh:'🚄 열차명·번호 (선택 · 예: KTX 805 / SRT 312)',
  swapLabel:'↔ 역 반대로',swapToast:'가는 편 역을 반대로 채웠습니다.',
  datalist:'ktx-srt-stations',
  emptyHint:'출발역·도착역과 시각을 입력해 주세요.',
  btnOut:'📅 가는 편 열차 입력',btnIn:'📅 오는 편 열차 입력',
  missingDep:'출발역 미입력',missingArr:'도착역 미입력'
 },
 bus:{
  chip:'고속·시외버스',title:'고속·시외버스 이동 정보',shortName:'고속·시외버스',icon:'🚌',booking:'transport',
  panelQuestion:'🚌 고속·시외버스 승차권을 예약하셨나요?',
  shotType:'wiz-dom-bus',shotBtnText:'📷 고속·시외버스 예매 스크린샷으로 자동입력',
  shotHint:'티머니GO·버스타고 등 예매 스크린샷을 올리면 출발·도착 터미널과 출발·도착 시각을 자동으로 채워드려요.',
  cardGuide:'가는 편·오는 편 버튼을 눌러 출발·도착 터미널과 시각을 입력해 주세요. (도착 시각은 비워도 저장할 수 있어요)',
  subHeader:'',
  depLabel:'출발 터미널',arrLabel:'도착 터미널',
  fromPh:'예: 서울고속버스터미널',toPh:'예: 강릉고속버스터미널',
  codePh:'🚌 버스 등급·회사 (선택 · 예: 우등 / 프리미엄 / 동부고속)',
  swapLabel:'↔ 터미널 반대로',swapToast:'가는 편 터미널을 반대로 채웠습니다.',
  datalist:'kr-bus-terminals',
  emptyHint:'출발·도착 터미널과 시각을 입력해 주세요.',
  btnOut:'📅 가는 편 버스 입력',btnIn:'📅 오는 편 버스 입력',
  missingDep:'출발 터미널 미입력',missingArr:'도착 터미널 미입력'
 }
};
let domTicketState={train:{out:null,in:null},bus:{out:null,in:null}};
let teState={kind:'train',dir:'out',from:'',to:'',trainName:'',departureDate:'',depH:'',depM:'',arrH:'',arrM:'',confirmNextDay:false,extraDates:[],error:''};

function initDomesticTickets(){
 const host=W('dom-ticket-sections');if(!host)return;
 host.className='space-y-3';
 host.innerHTML=Object.entries(DOM_TICKET_TYPES).map(([kind,meta])=>{
  const inner=`<div class="ticket">
   <p>${escapeHtml(meta.shotHint)}</p>
   <input id="wiz-${kind}-shot-input" type="file" accept="image/*" class="hidden" onchange="handleScreenshotFileSelected(event,'${meta.shotType}')" />
   <button type="button" id="wiz-${kind}-shot-btn" onclick="triggerScreenshotExtract('${meta.shotType}')" class="w-full px-3.5 py-2.5 rounded-xl bg-terracotta hover:bg-terracotta/90 text-white text-xs font-bold shadow-2xs transition cursor-pointer">
    ${escapeHtml(meta.shotBtnText)}
   </button>
  </div>
  <p>${escapeHtml(meta.cardGuide)}</p>
  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
   <div class="bg-white p-3.5 rounded-2xl border border-gray-200 space-y-2.5 flight-dir-out">
    <div class="flex items-center justify-between gap-2">
     <span class="text-xs font-bold text-terracotta">${meta.icon} 가는 편</span>
     <span id="wiz-${kind}-out-badge" class="flight-dir-badge">미입력</span>
    </div>
    <div id="wiz-${kind}-out-list" class="space-y-2.5"></div>
   </div>
   <div class="bg-white p-3.5 rounded-2xl border border-gray-200 space-y-2.5 flight-dir-in">
    <div class="flex items-center justify-between gap-2">
     <span class="text-xs font-bold text-sage">${meta.icon} 오는 편</span>
     <span id="wiz-${kind}-in-badge" class="flight-dir-badge">미입력</span>
    </div>
    <div id="wiz-${kind}-in-list" class="space-y-2.5"></div>
   </div>
  </div>`;
  return `<div data-dom-kind="${kind}" hidden>${wizardPanel(kind,meta.panelQuestion,['아직 예약 전','예약 완료'],inner)}</div>`;
 }).join('');
 renderDomesticTicketCards();
}
function paintDomesticTickets(){
 const host=W('dom-ticket-sections');if(!host)return;
 const selected=getSelectedChipValues('wiz-dom-transport-chips');
 host.querySelectorAll('[data-dom-kind]').forEach(section=>{section.hidden=currentWizardMode!=='domestic'||!selected.includes(DOM_TICKET_TYPES[section.dataset.domKind]?.chip)});
 renderDomesticTicketCards();
}
function cleanTicketDate(v){
 if(typeof v!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(v))return '';
 const d=new Date(v+'T00:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===v?v:'';
}
function cleanTicketTime(v){return typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)?v:''}
function splitLegacyTrainRoute(text=''){
 const s=String(text||'').trim();if(!s)return {from:'',to:''};
 const parts=s.split(/\s*(?:→|->|➜|~)\s*/).filter(Boolean);
 if(parts.length>=2)return {from:parts[0].slice(0,60),to:parts.slice(1).join(' → ').slice(0,60)};
 return {from:s.slice(0,60),to:''};
}
function cleanTicketLeg(value={}){
 let from=typeof value.from==='string'?value.from.trim().slice(0,60):'';
 let to=typeof value.to==='string'?value.to.trim().slice(0,60):'';
 if(!from&&!to&&typeof value.text==='string'&&value.text.trim()){
  const parsed=splitLegacyTrainRoute(value.text);
  from=parsed.from;to=parsed.to;
 }
 const trainName=typeof value.trainName==='string'?value.trainName.trim().slice(0,80):'';
 const depDate=cleanTicketDate(value.departureDate||value.dates?.[0]||'');
 const depTime=cleanTicketTime(value.departureTime||value.times?.[0]||'');
 const arrTime=cleanTicketTime(value.arrivalTime||value.times?.[1]||'');
 let arrDate=cleanTicketDate(value.arrivalDate||value.dates?.[1]||'');
 if(arrTime){
  if(!arrDate&&depDate)arrDate=(depTime&&arrTime<depTime)?shiftIsoDate(depDate,1):depDate;
 }else{
  arrDate='';
 }
 const text=from&&to?`${from} → ${to}`:(from||to);
 return {from,to,trainName,departureDate:depDate,departureTime:depTime,arrivalDate:arrDate,arrivalTime:arrTime,text,dates:[depDate,arrDate],times:[depTime,arrTime]};
}
function hasTrainLegContent(leg){
 if(!leg)return false;
 return !!(leg.from||leg.to||leg.trainName||leg.departureDate||leg.departureTime||leg.arrivalTime);
}
function domTicketDefaultEndpoints(kind,dir){
 const outLeg=domTicketState[kind]?.out;
 if(dir==='in'&&outLeg&&(outLeg.from||outLeg.to)){
  return {from:outLeg.to||'',to:outLeg.from||''};
 }
 return flightStep1Endpoints(dir);
}
function renderDomesticTicketCards(){
 for(const [kind,meta] of Object.entries(DOM_TICKET_TYPES)){
  for(const dir of ['out','in']){
   const listEl=document.getElementById(`wiz-${kind}-${dir}-list`);
   const badgeEl=document.getElementById(`wiz-${kind}-${dir}-badge`);
   if(!listEl)continue;
   const saved=domTicketState[kind]?.[dir];
   const leg=saved&&hasTrainLegContent(saved)?cleanTicketLeg(saved):null;
   const ep=domTicketDefaultEndpoints(kind,dir);

   if(badgeEl){
    badgeEl.textContent=leg?'입력됨':'미입력';
    badgeEl.className=leg?'flight-dir-badge has-stops':'flight-dir-badge';
   }
   if(!leg){
    const previewRoute=(ep.from||ep.to)?`${ep.from||meta.depLabel} ${meta.icon} ${ep.to||meta.arrLabel}`:'';
    listEl.innerHTML=`<div class="flight-empty-box">
     ${previewRoute?`<div class="flight-empty-route">${escapeHtml(previewRoute)}</div>`:''}
     <p class="flight-empty-hint">${dir==='out'?'가는 편':'오는 편'} ${escapeHtml(meta.emptyHint)}</p>
     <button type="button" class="airLaunch w-full" onclick="openDomesticTicketEditor('${kind}','${dir}')">${escapeHtml(dir==='out'?meta.btnOut:meta.btnIn)}</button>
    </div>`;
    continue;
   }

   const depPlace=leg.from||ep.from||meta.missingDep;
   const arrPlace=leg.to||ep.to||meta.missingArr;
   const depLabel=[formatShortKorDate(leg.departureDate),leg.departureTime].filter(Boolean).join(' ')||'출발 일시 미입력';
   const nextDay=!!(leg.departureDate&&leg.arrivalDate&&leg.arrivalDate>leg.departureDate);
   const arrLabel=leg.arrivalTime?[formatShortKorDate(leg.arrivalDate||leg.departureDate),leg.arrivalTime].filter(Boolean).join(' '):'도착 시각 미입력 (선택)';
   const durMins=(leg.departureDate&&leg.departureTime&&leg.arrivalTime)?calcMinutesDiff(leg.departureDate,leg.departureTime,leg.arrivalDate||leg.departureDate,leg.arrivalTime):null;
   const durHtml=(durMins!==null&&durMins>0)?`<span>소요 ${formatMinutesKor(durMins)}</span>`:'';
   const offBadge=nextDay?'<span class="flight-offset-badge">+1일</span>':'';
   const nightBadge=isNightArrivalTime(leg.arrivalTime)?'<span class="flight-night-badge">⚠️ 야간도착</span>':'';

   listEl.innerHTML=`<div class="flight-card-route"><span>${escapeHtml(depPlace)}</span><span class="text-gray-400">${meta.icon}</span><span>${escapeHtml(arrPlace)}</span></div>
    <div class="flight-tl">
     <div class="flight-tl-leg">
      <div class="flight-tl-point">
       <div class="flight-tl-place">${escapeHtml(depPlace)}</div>
       <div class="flight-tl-dt"><span>${escapeHtml(depLabel)}</span></div>
      </div>
      ${(leg.trainName||durHtml)?`<div class="flight-tl-meta">${leg.trainName?`<span>${meta.icon} ${escapeHtml(leg.trainName)}</span>`:''}${durHtml}</div>`:''}
      <div class="flight-tl-point">
       <div class="flight-tl-place">${escapeHtml(arrPlace)}</div>
       <div class="flight-tl-dt"><span class="${leg.arrivalTime?'':'text-gray-400 font-normal'}">${escapeHtml(arrLabel)}</span>${offBadge}${nightBadge}</div>
      </div>
     </div>
    </div>
    <div class="flight-card-actions">
     <button type="button" class="airLaunch w-full" onclick="openDomesticTicketEditor('${kind}','${dir}')">✏️ 일정 수정</button>
     <button type="button" class="flight-card-clear" onclick="clearDomesticTicketDirection('${kind}','${dir}')">지우기</button>
    </div>`;
  }
 }
}
function renderTrainCards(){renderDomesticTicketCards()}
function clearDomesticTicketDirection(kind,dir){
 if(domTicketState[kind])domTicketState[kind][dir]=null;
 renderDomesticTicketCards();
}
function openTrainEditor(dir){openDomesticTicketEditor('train',dir)}
function openDomesticTicketEditor(kind,dir){
 const meta=DOM_TICKET_TYPES[kind]||DOM_TICKET_TYPES.train;
 const dlg=document.getElementById('train-editor-dialog');if(!dlg)return;
 const rawSaved=domTicketState[kind]?.[dir];
 const saved=rawSaved&&hasTrainLegContent(rawSaved)?cleanTicketLeg(rawSaved):null;
 const ep=domTicketDefaultEndpoints(kind,dir);
 const defaultDate=document.getElementById(dir==='out'?'wiz-start-date':'wiz-end-date')?.value||'';
 const from=saved?.from||ep.from||'';
 const to=saved?.to||ep.to||'';
 const departureDate=saved?.departureDate||defaultDate;
 const [depH='',depM='']=(saved?.departureTime||'').split(':');
 const [arrH='',arrM='']=(saved?.arrivalTime||'').split(':');
 const isSavedNextDay=!!(saved?.departureDate&&saved?.arrivalDate&&saved.arrivalDate>saved.departureDate&&saved.departureTime&&saved.arrivalTime&&saved.arrivalTime<saved.departureTime);

 teState={kind,dir,from,to,trainName:saved?.trainName||'',departureDate,depH,depM,arrH,arrM,confirmNextDay:isSavedNextDay,extraDates:[],error:''};
 dlg.dataset.dir=dir;
 dlg.dataset.kind=kind;
 const teSubEl=document.getElementById('te-sub-title');if(teSubEl){teSubEl.textContent=meta.subHeader||'';teSubEl.hidden=!meta.subHeader;}
 document.getElementById('te-title').textContent=`${meta.icon} ${dir==='out'?'가는 편':'오는 편'} ${meta.shortName} 일정`;
 document.getElementById('te-dep-label').textContent=meta.depLabel;
 document.getElementById('te-arr-label').textContent=meta.arrLabel;
 const fromEl=document.getElementById('te-from');
 const toEl=document.getElementById('te-to');
 const codeEl=document.getElementById('te-train-name');
 fromEl.placeholder=meta.fromPh;
 toEl.placeholder=meta.toPh;
 fromEl.setAttribute('list',meta.datalist);
 toEl.setAttribute('list',meta.datalist);
 codeEl.placeholder=meta.codePh;

 const swapBtn=document.getElementById('te-reverse-btn');
 const outLeg=domTicketState[kind]?.out;
 if(swapBtn){
  swapBtn.textContent=meta.swapLabel;
  swapBtn.hidden=!(dir==='in'&&outLeg&&(outLeg.from||outLeg.to));
 }
 const extraDet=document.getElementById('te-extra-date-details');
 if(extraDet)extraDet.open=false;
 const extraInp=document.getElementById('te-extra-date-input');
 if(extraInp)extraInp.value='';

 populateTrainEditorDateSelect();
 fromEl.value=teState.from;
 toEl.value=teState.to;
 codeEl.value=teState.trainName;
 document.getElementById('te-nextday-confirm').checked=teState.confirmNextDay;
 syncTrainEditorLiveUI();
 if(!dlg.open)dlg.showModal();
}
function closeTrainEditor(){
 const dlg=document.getElementById('train-editor-dialog');
 if(dlg?.open)dlg.close();
}
function populateTrainEditorDateSelect(){
 const sel=document.getElementById('te-dep-date');if(!sel)return;
 const choices=buildFlightDateChoices(teState.extraDates,[teState.departureDate].filter(Boolean));
 let html='<option value="">출발 날짜 선택</option>';
 choices.forEach(([iso,label])=>{html+=`<option value="${iso}" ${iso===teState.departureDate?'selected':''}>${escapeHtml(label)}</option>`});
 sel.innerHTML=html;
}
function reverseTrainEditorStations(){
 const kind=teState.kind||'train',meta=DOM_TICKET_TYPES[kind]||DOM_TICKET_TYPES.train;
 const outLeg=domTicketState[kind]?.out;
 if(!outLeg)return;
 teState.from=outLeg.to||'';
 teState.to=outLeg.from||'';
 document.getElementById('te-from').value=teState.from;
 document.getElementById('te-to').value=teState.to;
 syncTrainEditorLiveUI();
 showToast(meta.swapToast);
}
function parseTrainNumTime(hStr,mStr){
 const h=String(hStr||'').trim(),m=String(mStr||'').trim();
 if(!h&&!m)return {state:'empty',value:''};
 if(!h||!m)return {state:'partial',value:''};
 if(!/^\d{1,2}$/.test(h)||!/^\d{1,2}$/.test(m))return {state:'invalid',value:''};
 const hn=Number(h),mn=Number(m);
 if(hn<0||hn>23||mn<0||mn>59)return {state:'invalid',value:''};
 return {state:'valid',value:`${String(hn).padStart(2,'0')}:${String(mn).padStart(2,'0')}`};
}
function clearTeArrivalTime(){
 teState.arrH='';teState.arrM='';teState.confirmNextDay=false;teState.error='';
 document.getElementById('te-nextday-confirm').checked=false;
 syncTrainEditorLiveUI();
}
function syncTrainEditorLiveUI(){
 document.getElementById('te-arr-time-box').textContent=clockText81(teState.arrH+':'+teState.arrM);
 document.getElementById('te-dep-time-box').textContent=clockText81(teState.depH+':'+teState.depM);
 const meta=DOM_TICKET_TYPES[teState.kind]||DOM_TICKET_TYPES.train;
 const dep=parseTrainNumTime(teState.depH,teState.depM);
 const arr=parseTrainNumTime(teState.arrH,teState.arrM);
 const depBox=document.getElementById('te-dep-time-box');
 const arrBox=document.getElementById('te-arr-time-box');
 const arrClear=document.getElementById('te-arr-clear');
 const arrHint=document.getElementById('te-arr-hint');
 const durEl=document.getElementById('te-dur-pill');
 const ndBox=document.getElementById('te-nextday-box');
 const ndTitle=document.getElementById('te-nextday-title');
 const ndDesc=document.getElementById('te-nextday-desc');
 const routeEl=document.getElementById('te-summary-route');
 const timeEl=document.getElementById('te-summary-time');
 const pillEl=document.getElementById('te-summary-pill');
 const errEl=document.getElementById('te-error');

 if(depBox)depBox.classList.toggle('is-invalid',dep.state==='invalid');
 if(arrBox)arrBox.classList.toggle('is-invalid',arr.state==='invalid');
 const hasArrInput=!!(teState.arrH||teState.arrM);
 if(arrClear)arrClear.hidden=!hasArrInput;
 if(arrHint)arrHint.hidden=hasArrInput;

 if(routeEl)routeEl.textContent=`${teState.from||meta.depLabel} ${meta.icon} ${teState.to||meta.arrLabel}`;

 const needsNextDay=dep.state==='valid'&&arr.state==='valid'&&arr.value<dep.value;
 const sameDayDur=(dep.state==='valid'&&arr.state==='valid'&&arr.value>dep.value&&teState.departureDate)?calcMinutesDiff(teState.departureDate,dep.value,teState.departureDate,arr.value):null;
 const nextDate=teState.departureDate?shiftIsoDate(teState.departureDate,1):'';
 const nextDayDur=(needsNextDay&&teState.departureDate)?calcMinutesDiff(teState.departureDate,dep.value,nextDate,arr.value):null;

 if(ndBox){
  ndBox.hidden=!needsNextDay;
  if(needsNextDay){
   const ndLabel=nextDate?formatShortKorDate(nextDate):'다음날';
   if(ndTitle)ndTitle.textContent=`⚠️ 다음날(${ndLabel}) 도착이 맞나요?`;
   if(ndDesc)ndDesc.textContent=`도착 시각(${arr.value})이 출발 시각(${dep.value})보다 빨라 다음날 도착${nextDayDur?` (소요 약 ${formatMinutesKor(nextDayDur)})`:''}으로 계산됩니다. 24시간제 오입력(예: 오후 1시 → 13시)이 아닌지 확인해 주세요.`;
  }
 }
 if(durEl){
  if(sameDayDur&&sameDayDur>0){
   durEl.textContent=`⏱️ 소요 약 ${formatMinutesKor(sameDayDur)}`;
   durEl.hidden=false;
  }else if(needsNextDay&&teState.confirmNextDay&&nextDayDur){
   durEl.textContent=`⏱️ 다음날 도착 · 약 ${formatMinutesKor(nextDayDur)}`;
   durEl.hidden=false;
  }else{
   durEl.hidden=true;
  }
 }
 if(pillEl){
  if(needsNextDay&&teState.confirmNextDay){
   pillEl.textContent='다음날(+1일) 도착';
   pillEl.className='fe-summary-pill is-accent';
  }else if(arr.state==='valid'){
   pillEl.textContent='출발·도착 입력';
   pillEl.className='fe-summary-pill';
  }else{
   pillEl.textContent='출발 시각 기준';
   pillEl.className='fe-summary-pill';
  }
 }
 if(timeEl){
  const dStr=formatShortKorDate(teState.departureDate)||'출발일';
  const depStr=`${dStr} ${dep.state==='valid'?dep.value:'--:--'}`;
  const arrStr=arr.state==='valid'?` → ${needsNextDay&&teState.confirmNextDay?`${formatShortKorDate(nextDate)} `:''}${arr.value}${needsNextDay&&teState.confirmNextDay?' (+1일)':''}`:'';
  timeEl.textContent=depStr+arrStr;
 }
 if(errEl){
  errEl.textContent=teState.error||'';
  errEl.hidden=!teState.error;
 }
}
function addTrainEditorExtraDate(){
 const inp=document.getElementById('te-extra-date-input');
 const v=cleanTicketDate(inp?.value||'');
 if(!v){showToast('추가할 날짜를 선택해 주세요.',true);return}
 if(!teState.extraDates.includes(v))teState.extraDates.push(v);
 teState.departureDate=v;
 inp.value='';
 populateTrainEditorDateSelect();
 syncTrainEditorLiveUI();
 showToast(`${formatShortKorDate(v)} 날짜가 선택 목록에 추가되었습니다.`);
}
function resetTrainEditorDraft(){
 const kind=teState.kind||'train';
 const ep=domTicketDefaultEndpoints(kind,teState.dir);
 const defaultDate=document.getElementById(teState.dir==='out'?'wiz-start-date':'wiz-end-date')?.value||'';
 teState={...teState,from:ep.from||'',to:ep.to||'',trainName:'',departureDate:defaultDate,depH:'',depM:'',arrH:'',arrM:'',confirmNextDay:false,error:''};
 document.getElementById('te-from').value=teState.from;
 document.getElementById('te-to').value=teState.to;
 document.getElementById('te-train-name').value='';
 document.getElementById('te-nextday-confirm').checked=false;
 populateTrainEditorDateSelect();
 syncTrainEditorLiveUI();
}
function applyTrainEditor(){
 const kind=teState.kind||'train';
 const dep=parseTrainNumTime(teState.depH,teState.depM);
 const arr=parseTrainNumTime(teState.arrH,teState.arrM);
 if(!teState.departureDate){
  teState.error='출발 날짜를 선택해 주세요.';
  syncTrainEditorLiveUI();return;
 }
 if(dep.state!=='valid'){
  teState.error='출발 시간을 선택해 주세요.';
  syncTrainEditorLiveUI();return;
 }
 if(arr.state==='partial'||arr.state==='invalid'){
  teState.error='도착 시간을 다시 선택하거나 비워 주세요.';
  syncTrainEditorLiveUI();return;
 }
 if(arr.state==='valid'&&arr.value===dep.value){
  teState.error='도착 시각은 출발 시각과 다르게 입력해 주세요.';
  syncTrainEditorLiveUI();return;
 }
 const isNextDay=arr.state==='valid'&&arr.value<dep.value;
 if(isNextDay&&!teState.confirmNextDay){
  teState.error='도착 시각이 출발 시각보다 빨라요. 시각을 수정하거나 위 \'네, 다음날(+1일) 도착이 맞습니다\'에 체크해 주세요.';
  syncTrainEditorLiveUI();
  document.getElementById('te-nextday-confirm')?.focus();
  return;
 }
 const arrDate=arr.state==='valid'?(isNextDay?shiftIsoDate(teState.departureDate,1):teState.departureDate):'';
 (domTicketState[kind]||={out:null,in:null})[teState.dir]=cleanTicketLeg({
  from:teState.from,
  to:teState.to,
  trainName:teState.trainName,
  departureDate:teState.departureDate,
  departureTime:dep.value,
  arrivalDate:arrDate,
  arrivalTime:arr.value
 });
 choosePlan(kind,1);
 renderDomesticTicketCards();
 closeTrainEditor();
}
function readDomesticTickets(selected,plan={}){
 const out={};
 for(const [kind,meta] of Object.entries(DOM_TICKET_TYPES)){
  if(!selected.includes(meta.chip))continue;
  if(Object.hasOwn(plan,kind)&&!plan[kind])continue;
  for(const dir of ['out','in']){
   const raw=domTicketState[kind]?.[dir];
   const leg=raw?cleanTicketLeg(raw):null;
   if(leg&&hasTrainLegContent(leg))(out[kind]||={})[dir]=leg;
  }
 }
 return out;
}
function hydrateDomesticTickets(tickets){
 domTicketState={train:{out:null,in:null},bus:{out:null,in:null}};
 for(const kind of Object.keys(DOM_TICKET_TYPES)){
  for(const dir of ['out','in']){
   const value=tickets?.[kind]?.[dir];
   if(value){
    const leg=cleanTicketLeg(value);
    if(hasTrainLegContent(leg))domTicketState[kind][dir]=leg;
   }
  }
 }
 paintDomesticTickets();
}
function domesticTicketSummary(leg,dir,p){
 if(!leg)return '';
 const route=leg.from&&leg.to?`${leg.from} → ${leg.to}`:(leg.from||leg.to||leg.text||'');
 const head=leg.trainName&&route?`${leg.trainName} (${route})`:(leg.trainName||route);
 const depDate=leg.departureDate||leg.dates?.[0]||'';
 const depTime=leg.departureTime||leg.times?.[0]||'';
 const arrDate=leg.arrivalDate||leg.dates?.[1]||'';
 const arrTime=leg.arrivalTime||leg.times?.[1]||'';
 const dep=depDate||depTime?'출발 '+[depDate||'날짜 미정',depTime||'(시각 미정)'].filter(Boolean).join(' '):'';
 const arr=arrTime?'도착 '+[arrDate||depDate,arrTime].filter(Boolean).join(' ')+(depDate&&arrDate&&arrDate>depDate?' (+1일)':''):'';
 return [head,dep,arr].filter(Boolean).join(' · ');
}
function domesticTicketPrompt(p){
 return Object.entries(p.domesticTickets||{}).filter(([kind])=>Object.hasOwn(DOM_TICKET_TYPES,kind)).flatMap(([kind,legs])=>['out','in'].map(dir=>{
  const detail=domesticTicketSummary(legs[dir],dir,p);
  return detail?DOM_TICKET_TYPES[kind].title+' '+(dir==='out'?'가는 편':'오는 편')+': '+detail:'';
 })).filter(Boolean).join(' / ');
}
function domesticTicketBookings(p){
 return Object.entries(p.domesticTickets||{}).filter(([kind])=>Object.hasOwn(DOM_TICKET_TYPES,kind)).map(([kind,legs])=>{
  const meta=DOM_TICKET_TYPES[kind];
  const detail=['out','in'].map(dir=>{const s=domesticTicketSummary(legs[dir],dir,p);return s?(dir==='out'?'가는 편: ':'오는 편: ')+s:''}).filter(Boolean).join('\n');
  return {id:'bk_dom_'+kind+'_'+Date.now(),category:meta.booking,title:meta.title,datetime:'',bookingCode:'',url:'',detail,aiTip:''};
 }).filter(b=>b.detail);
}
function domesticTicketInvalid(p){
 for(const legs of Object.values(p.domesticTickets||{}))for(const [dir,leg] of Object.entries(legs)){
  const start=leg.departureDate||leg.dates?.[0]||'';
  const end=leg.arrivalDate||leg.dates?.[1]||'';
  if(start&&end&&end<start)return true;
 }
 return false;
}

    let flightState = { out: [], in: [] };
    let feState = { dir: 'out', legs: [], extraDates: [], error: '' };

    function normalizeFlightLeg(seg = {}) {
      if (typeof seg === 'string') {
        return { from: '', to: '', text: seg.trim().slice(0, 140), dates: ['', ''], times: ['', ''] };
      }
      const text = typeof seg?.text === 'string' ? seg.text.trim().slice(0, 140) : '';
      const from = typeof seg?.from === 'string' ? seg.from.trim().slice(0, 80) : '';
      const to = typeof seg?.to === 'string' ? seg.to.trim().slice(0, 80) : '';
      const d0 = cleanTicketDate(seg?.dates?.[0] || seg?.departureDate || '');
      const d1 = cleanTicketDate(seg?.dates?.[1] || seg?.arrivalDate || '');
      const t0 = cleanTicketTime(seg?.times?.[0] || seg?.departureTime || '');
      const t1 = cleanTicketTime(seg?.times?.[1] || seg?.arrivalTime || '');
      return { from, to, text, dates: [d0, d1], times: [t0, t1] };
    }

    function hasFlightLegContent(leg) {
      if (!leg) return false;
      return !!(leg.from || leg.to || leg.text || leg.dates?.some(Boolean) || leg.times?.some(Boolean));
    }

    function mergeLegsToDirect(legs) {
      if (!legs || !legs.length) return normalizeFlightLeg({});
      const first = normalizeFlightLeg(legs[0]);
      const last = normalizeFlightLeg(legs[legs.length - 1]);
      return {
        from: first.from,
        to: last.to,
        text: first.text,
        dates: [first.dates[0], last.dates[1] || first.dates[0]],
        times: [first.times[0], last.times[1]]
      };
    }

    function flightStep1Endpoints(dir) {
      const origin = (document.getElementById('wiz-origin')?.value || '').trim();
      const dest = (document.getElementById('wiz-destination')?.value || '').trim();
      return dir === 'out' ? { from: origin, to: dest } : { from: dest, to: origin };
    }

    function formatFlightLegString(x, fallbackDate = '') {
      const route = x.from && x.to ? `${x.from} → ${x.to}` : (x.from || x.to || '');
      const hasSchedule = x.dates.some(Boolean) || x.times.some(Boolean);
      const cleanCode = x.times.every(Boolean) ? x.text.replace(/\b\d{1,2}:\d{2}\b/g, '').trim() : x.text;
      const head = cleanCode && route ? `${cleanCode} (${route})` : (cleanCode || route);
      if (!hasSchedule) return head;
      const dep = (x.dates[0] || x.times[0]) ? '출발 ' + [x.dates[0] || fallbackDate, x.times[0] || '(시각 미정)'].filter(Boolean).join(' ') : '';
      const arr = (x.dates[1] || x.times[1]) ? '도착 ' + [x.dates[1] || x.dates[0] || fallbackDate, x.times[1] || '(시각 미정)'].filter(Boolean).join(' ') : '';
      return [head, dep, arr].filter(Boolean).join(' · ');
    }

    function formatShortKorDate(iso) {
      if (!iso) return '';
      const d = new Date(iso + 'T12:00:00Z');
      if (Number.isNaN(+d)) return iso;
      const days = ['일', '월', '화', '수', '목', '금', '토'];
      return `${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}.(${days[d.getUTCDay()]})`;
    }

    function isNightArrivalTime(hhmm) {
      if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return false;
      const h = Number(hhmm.slice(0, 2));
      return h >= 22 || h < 5;
    }

    function calcMinutesDiff(d1, t1, d2, t2) {
      if (!cleanTicketDate(d1) || !cleanTicketTime(t1) || !cleanTicketDate(d2) || !cleanTicketTime(t2)) return null;
      const a = Date.parse(`${d1}T${t1}:00Z`);
      const b = Date.parse(`${d2}T${t2}:00Z`);
      if (Number.isNaN(a) || Number.isNaN(b)) return null;
      return Math.round((b - a) / 60000);
    }

    function formatMinutesKor(mins) {
      const h = Math.floor(mins / 60), m = mins % 60;
      if (h && m) return `${h}시간 ${String(m).padStart(2, '0')}분`;
      if (h) return `${h}시간`;
      return `${m}분`;
    }

    function renderFlightCards() {
      const isDom = currentWizardMode === 'domestic';
      for (const dir of ['out', 'in']) {
        const listEl = document.getElementById(`wiz-flight-${dir}-list`);
        const badgeEl = document.getElementById(`wiz-flight-${dir}-badge`);
        if (!listEl) continue;

        let legs = (flightState[dir] || []).map(normalizeFlightLeg).filter(hasFlightLegContent);
        if (isDom && legs.length > 1) legs = [mergeLegsToDirect(legs)];
        const ep = flightStep1Endpoints(dir);

        if (badgeEl) {
          if (!legs.length) {
            badgeEl.textContent = '미입력';
            badgeEl.className = 'flight-dir-badge';
          } else if (!isDom && legs.length > 1) {
            badgeEl.textContent = `경유 ${legs.length - 1}회`;
            badgeEl.className = 'flight-dir-badge has-stops';
          } else {
            badgeEl.textContent = '직항';
            badgeEl.className = 'flight-dir-badge';
          }
        }

        if (!legs.length) {
          const previewRoute = (ep.from || ep.to) ? `${ep.from || '출발지'} ✈ ${ep.to || '도착지'}` : '';
          listEl.innerHTML = `
            <div class="flight-empty-box">
              ${previewRoute ? `<div class="flight-empty-route">${escapeHtml(previewRoute)}</div>` : ''}
              <p class="flight-empty-hint">${dir === 'out' ? '가는 편' : '오는 편'} 출발·도착 장소와 일시를 입력해 주세요.</p>
              <button type="button" class="airLaunch w-full" onclick="openFlightEditor('${dir}')">📅 ${dir === 'out' ? '가는 편 일정 입력' : '오는 편 일정 입력'}</button>
            </div>`;
          continue;
        }

        const startPlace = legs[0].from || ep.from || '출발지';
        const endPlace = legs[legs.length - 1].to || ep.to || '도착지';

        const timelineHtml = legs.map((leg, idx) => {
          const depPlace = leg.from || (idx === 0 ? (ep.from || '출발지 미입력') : '경유지');
          const arrPlace = leg.to || (idx === legs.length - 1 ? (ep.to || '도착지 미입력') : '경유지');
          const depLabel = [formatShortKorDate(leg.dates[0]), leg.times[0]].filter(Boolean).join(' ') || '일시 미입력';
          const arrLabel = [formatShortKorDate(leg.dates[1] || leg.dates[0]), leg.times[1]].filter(Boolean).join(' ') || '일시 미입력';
          const dayDiff = (leg.dates[0] && leg.dates[1]) ? Math.round((Date.parse(leg.dates[1]) - Date.parse(leg.dates[0])) / 86400000) : 0;
          const offBadge = dayDiff === 1 ? '<span class="flight-offset-badge">+1일</span>' : dayDiff === -1 ? '<span class="flight-offset-badge">-1일</span>' : '';
          const nightBadge = isNightArrivalTime(leg.times[1]) ? '<span class="flight-night-badge">⚠️ 야간도착</span>' : '';
          const domMins = isDom ? calcMinutesDiff(leg.dates[0], leg.times[0], leg.dates[1] || leg.dates[0], leg.times[1]) : null;
          const domDurHtml = (domMins !== null && domMins > 0) ? `<span>비행 ${formatMinutesKor(domMins)}</span>` : '';

          let layoverHtml = '';
          if (idx < legs.length - 1) {
            const nextLeg = legs[idx + 1];
            const waitMins = calcMinutesDiff(leg.dates[1] || leg.dates[0], leg.times[1], nextLeg.dates[0], nextLeg.times[0]);
            const waitText = (waitMins !== null && waitMins >= 0) ? `대기 ${formatMinutesKor(waitMins)}` : '경유 대기';
            layoverHtml = `<div class="flight-tl-layover"><span>⏱️ ${escapeHtml(waitText)}</span>${nightBadge}</div>`;
          }

          return `
            <div class="flight-tl-leg">
              <div class="flight-tl-point${idx > 0 ? ' is-layover' : ''}">
                <div class="flight-tl-place">${escapeHtml(depPlace)}</div>
                <div class="flight-tl-dt"><span>${escapeHtml(depLabel)}</span></div>
              </div>
              ${(leg.text || domDurHtml) ? `<div class="flight-tl-meta">${leg.text ? `<span>✈️ ${escapeHtml(leg.text)}</span>` : ''}${domDurHtml}</div>` : ''}
              <div class="flight-tl-point${idx < legs.length - 1 ? ' is-layover' : ''}">
                <div class="flight-tl-place">${escapeHtml(arrPlace)}</div>
                <div class="flight-tl-dt"><span>${escapeHtml(arrLabel)}</span>${offBadge}${idx === legs.length - 1 ? nightBadge : ''}</div>
              </div>
            </div>
            ${layoverHtml}`;
        }).join('');

        listEl.innerHTML = `
          <div class="flight-card-route"><span>${escapeHtml(startPlace)}</span><span class="text-gray-400">✈</span><span>${escapeHtml(endPlace)}</span></div>
          <div class="flight-tl">${timelineHtml}</div>
          <div class="flight-card-actions">
            <button type="button" class="airLaunch w-full" onclick="openFlightEditor('${dir}')">✏️ 일정 수정</button>
            <button type="button" class="flight-card-clear" onclick="clearFlightDirection('${dir}')">지우기</button>
          </div>`;
      }
    }

    function clearFlightDirection(dir) {
      flightState[dir] = [];
      renderFlightCards();
    }

    function buildFlightDateChoices(extraDates = [], usedDates = []) {
      const s = document.getElementById('wiz-start-date')?.value || '';
      const e = document.getElementById('wiz-end-date')?.value || '';
      const days = ['일', '월', '화', '수', '목', '금', '토'];
      const map = new Map();
      const addIso = (iso, note = '') => {
        if (!cleanTicketDate(iso) || map.has(iso)) return;
        const d = new Date(iso + 'T12:00:00Z');
        const label = `${d.getUTCMonth() + 1}/${d.getUTCDate()} (${days[d.getUTCDay()]})${note ? ' · ' + note : ''}`;
        map.set(iso, label);
      };
      if (s && e && e >= s) {
        addIso(shiftIsoDate(s, -1), '전날');
        const startMs = Date.parse(s + 'T12:00:00Z'), endMs = Date.parse(e + 'T12:00:00Z');
        const total = Math.min(35, Math.round((endMs - startMs) / 86400000) + 1);
        for (let i = 0; i < total; i++) {
          const iso = shiftIsoDate(s, i);
          const note = i === 0 ? '출발일' : (iso === e ? '마지막 날' : '');
          addIso(iso, note);
        }
        addIso(shiftIsoDate(e, 1), '다음날');
      }
      [...extraDates, ...usedDates].forEach(iso => addIso(iso));
      return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    }

    function openFlightEditor(dir) {
      const dlg = document.getElementById('flight-editor-dialog');
      if (!dlg) return;
      const isDom = currentWizardMode === 'domestic';
      const ep = flightStep1Endpoints(dir);
      const defaultDate = document.getElementById(dir === 'out' ? 'wiz-start-date' : 'wiz-end-date')?.value || '';

      let legs = (flightState[dir] || []).map(normalizeFlightLeg).filter(hasFlightLegContent);
      if (isDom && legs.length > 1) legs = [mergeLegsToDirect(legs)];
      if (!legs.length) {
        legs = [{ from: ep.from, to: ep.to, text: '', dates: [defaultDate, defaultDate], times: ['', ''] }];
      } else {
        if (!legs[0].from && ep.from) legs[0].from = ep.from;
        if (!legs[legs.length - 1].to && ep.to) legs[legs.length - 1].to = ep.to;
        legs.forEach(leg => {
          if (!leg.dates[0] && defaultDate) leg.dates[0] = defaultDate;
          if (!leg.dates[1] && leg.dates[0]) leg.dates[1] = leg.dates[0];
        });
      }

      feState = { dir, legs, extraDates: [], error: '' };
      dlg.dataset.dir = dir;
      const feSubEl = document.getElementById('fe-sub-title'); if (feSubEl) { feSubEl.textContent = isDom ? '' : '각 공항 현지 시각'; feSubEl.hidden = isDom; }
      document.getElementById('fe-title').textContent = dir === 'out' ? '🛫 가는 편 비행기 일정' : '🛬 오는 편 비행기 일정';
      const extraDet = document.getElementById('fe-extra-date-details');
      if (extraDet) extraDet.open = false;
      const extraInp = document.getElementById('fe-extra-date-input');
      if (extraInp) extraInp.value = '';

      renderFlightEditorModal();
      if (!dlg.open) dlg.showModal();
    }

    function closeFlightEditor() {
      const dlg = document.getElementById('flight-editor-dialog');
      if (dlg?.open) dlg.close();
    }

    function renderFlightEditorSummary() {
      const routeEl = document.getElementById('fe-summary-route');
      const pillEl = document.getElementById('fe-summary-pill');
      const timeEl = document.getElementById('fe-summary-time');
      const errEl = document.getElementById('fe-error');
      const legs = feState.legs;
      if (!legs.length) return;

      const places = [legs[0].from || '출발지'];
      legs.forEach((leg, i) => {
        if (i < legs.length - 1) places.push(leg.to || `경유지 ${i + 1}`);
      });
      places.push(legs[legs.length - 1].to || '도착지');
      if (routeEl) routeEl.textContent = places.join(' ✈ ');

      if (pillEl) {
        const stops = legs.length - 1;
        pillEl.textContent = stops > 0 ? `경유 ${stops}회` : '직항';
        pillEl.className = stops > 0 ? 'fe-summary-pill is-accent' : 'fe-summary-pill';
      }

      const first = legs[0], last = legs[legs.length - 1];
      const depStr = [formatShortKorDate(first.dates[0]) || '출발일', cleanTicketTime(first.times[0]) || '--:--'].join(' ');
      const arrStr = [formatShortKorDate(last.dates[1] || last.dates[0]) || '도착일', cleanTicketTime(last.times[1]) || '--:--'].join(' ');
      if (timeEl) timeEl.textContent = `${depStr} → ${arrStr}`;

      if (errEl) {
        errEl.textContent = feState.error || '';
        errEl.hidden = !feState.error;
      }
    }

    function renderFlightEditorModal() {
      const host = document.getElementById('fe-timeline');
      if (!host) return;
      const isDom = currentWizardMode === 'domestic';
      const usedDates = feState.legs.flatMap(l => l.dates).filter(Boolean);
      const dateChoices = buildFlightDateChoices(feState.extraDates, usedDates);

      const dateOptsHtml = (selected) => {
        let html = '<option value="">날짜 선택</option>';
        dateChoices.forEach(([iso, label]) => {
          html += `<option value="${iso}" ${iso === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
        });
        return html;
      };

      const canAddStop = !isDom && feState.legs.length < 4;

      host.innerHTML = feState.legs.map((leg, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === feState.legs.length - 1;
        const [h0 = '', m0 = ''] = (leg.times[0] || '').split(':');
        const [h1 = '', m1 = ''] = (leg.times[1] || '').split(':');
        const nightBadge = isNightArrivalTime(leg.times[1]) ? '<span class="flight-night-badge">⚠️ 야간도착</span>' : '';

        let layoverHtml = '';
        if (!isLast) {
          const nextLeg = feState.legs[idx + 1];
          const waitMins = calcMinutesDiff(leg.dates[1] || leg.dates[0], leg.times[1], nextLeg.dates[0], nextLeg.times[0]);
          const isBad = waitMins !== null && waitMins < 0;
          const waitText = waitMins === null ? '경유 대기 시간 (도착·출발 시각 입력 시 계산)' : (isBad ? '⚠️ 경유 출발이 도착보다 빨라요' : `대기 ${formatMinutesKor(waitMins)}`);
          layoverHtml = `
            <div class="fe-layover">
              <div class="fe-layover-info${isBad ? ' is-err' : ''}">
                <span>⏳ ${escapeHtml(waitText)}</span>
                ${nightBadge}
              </div>
              <button type="button" class="fe-del-stop" onclick="removeFlightEditorLayover(${idx})">경유지 삭제 ✕</button>
            </div>`;
        }

        const arrTitle = isLast ? (feState.legs.length > 1 ? '최종 도착' : '도착') : `경유지 ${idx + 1} 도착`;

        return `
          <div class="fe-leg" data-leg="${idx}">
            <div class="fe-leg-upper">
              <div class="fe-node-card${!isFirst ? ' is-stop' : ''}">
                <div class="fe-node-head">
                  <span class="fe-node-title">${isFirst ? '출발' : `경유지 ${idx} 출발`}</span>
                  <span class="fe-node-hint">이륙 장소 · 날짜 · 시각</span>
                </div>
                <input type="text" class="fe-place" maxlength="80" value="${escapeHtml(leg.from)}" placeholder="${isFirst ? '예: 인천국제공항 / 김포공항' : '예: 아부다비국제공항'}" oninput="onFePlaceInput(${idx}, 'from', this.value)" />
                <div class="fe-dt-row">
                  <select aria-label="출발 날짜" onchange="onFeDateChange(${idx}, 0, this.value)">${dateOptsHtml(leg.dates[0])}</select>
                  <button type="button" class="pick81" onclick="flightClock81(${idx},0)">${clockText81(leg.times[0])}</button>
                </div>
              </div>

              <div class="fe-mid-row">
                <input type="text" class="fe-code-pill" maxlength="140" value="${escapeHtml(leg.text)}" placeholder="✈️ 편명 (선택 · 예: ${isDom ? '대한항공 KE123' : 'EY0823 에티하드항공'})" oninput="feState.legs[${idx}].text = this.value" />
                ${canAddStop ? `<button type="button" class="fe-add-stop-pill" onclick="insertFlightEditorLayover(${idx})">+ 경유지 추가</button>` : ''}
              </div>
            </div>

            <div class="fe-node-card${!isLast ? ' is-stop is-stop-arr' : ''}">
              <div class="fe-node-head">
                <span class="fe-node-title${isLast && feState.legs.length > 1 ? ' is-final' : ''}">${arrTitle}</span>
                <span class="fe-node-hint">${isLast && nightBadge ? nightBadge : '착륙 장소 · 날짜 · 시각'}</span>
              </div>
              <input type="text" class="fe-place" maxlength="80" value="${escapeHtml(leg.to)}" placeholder="${isLast ? '예: 취리히공항 / 제주공항' : '예: 아부다비국제공항'}" oninput="onFePlaceInput(${idx}, 'to', this.value)" />
              <div class="fe-dt-row">
                <select aria-label="도착 날짜" onchange="onFeDateChange(${idx}, 1, this.value)">${dateOptsHtml(leg.dates[1])}</select>
                <button type="button" class="pick81" onclick="flightClock81(${idx},1)">${clockText81(leg.times[1])}</button>
              </div>
            </div>
          </div>
          ${layoverHtml}`;
      }).join('');

      renderFlightEditorSummary();
    }

    function onFePlaceInput(idx, field, val) {
      const prev = feState.legs[idx][field];
      feState.legs[idx][field] = val;
      // Sync layover arrival airport -> next departure airport if not manually diverged
      if (field === 'to' && idx < feState.legs.length - 1) {
        const nextLeg = feState.legs[idx + 1];
        if (!nextLeg.from || nextLeg.from === prev) {
          nextLeg.from = val;
          const nextInput = document.querySelector(`#fe-timeline .fe-leg[data-leg="${idx + 1}"] .fe-leg-upper .fe-place`);
          if (nextInput) nextInput.value = val;
        }
      }
      feState.error = '';
      renderFlightEditorSummary();
    }

    function onFeDateChange(idx, slot, val) {
      const leg = feState.legs[idx];
      const prevDep = leg.dates[0];
      leg.dates[slot] = val;
      if (slot === 0 && (!leg.dates[1] || leg.dates[1] === prevDep)) {
        leg.dates[1] = val;
      }
      feState.error = '';
      renderFlightEditorModal();
    }

    function insertFlightEditorLayover(idx) {
      if (currentWizardMode === 'domestic' || feState.legs.length >= 4) return;
      const cur = feState.legs[idx];
      const leg1 = {
        from: cur.from,
        to: '',
        text: cur.text,
        dates: [cur.dates[0], cur.dates[0]],
        times: [cur.times[0], '']
      };
      const leg2 = {
        from: '',
        to: cur.to,
        text: '',
        dates: [cur.dates[1] || cur.dates[0], cur.dates[1] || cur.dates[0]],
        times: ['', cur.times[1]]
      };
      feState.legs.splice(idx, 1, leg1, leg2);
      feState.error = '';
      renderFlightEditorModal();
      const stopInp = document.querySelector(`#fe-timeline .fe-leg[data-leg="${idx}"] > .fe-node-card .fe-place`);
      stopInp?.focus();
    }

    function removeFlightEditorLayover(idx) {
      if (idx < 0 || idx >= feState.legs.length - 1) return;
      const a = feState.legs[idx], b = feState.legs[idx + 1];
      const merged = {
        from: a.from,
        to: b.to,
        text: a.text || b.text,
        dates: [a.dates[0], b.dates[1] || a.dates[0]],
        times: [a.times[0], b.times[1]]
      };
      feState.legs.splice(idx, 2, merged);
      feState.error = '';
      renderFlightEditorModal();
    }

    function addFlightEditorExtraDate() {
      const inp = document.getElementById('fe-extra-date-input');
      const v = cleanTicketDate(inp?.value || '');
      if (!v) { showToast('추가할 날짜를 선택해 주세요.', true); return; }
      if (!feState.extraDates.includes(v)) feState.extraDates.push(v);
      inp.value = '';
      renderFlightEditorModal();
      showToast(`${formatShortKorDate(v)} 날짜가 선택 목록에 추가되었습니다.`);
    }

    function resetFlightEditorDraft() {
      const ep = flightStep1Endpoints(feState.dir);
      const defaultDate = document.getElementById(feState.dir === 'out' ? 'wiz-start-date' : 'wiz-end-date')?.value || '';
      feState.legs = [{ from: ep.from, to: ep.to, text: '', dates: [defaultDate, defaultDate], times: ['', ''] }];
      feState.error = '';
      renderFlightEditorModal();
    }

    function applyFlightEditor() {
      const isDom = currentWizardMode === 'domestic';
      let legs = feState.legs.map(normalizeFlightLeg);
      if (isDom && legs.length > 1) legs = [mergeLegsToDirect(legs)];

      for (let i = 0; i < legs.length; i++) {
        const leg = legs[i];
        if (!leg.dates[0] || !leg.times[0] || !leg.dates[1] || !leg.times[1]) {
          feState.error = legs.length > 1 ? `${i + 1}번째 구간의 출발·도착 날짜와 시각을 모두 선택해 주세요.` : '출발·도착 날짜와 시각을 모두 선택해 주세요.';
          renderFlightEditorSummary();
          return;
        }
        if (isDom) {
          const diff = calcMinutesDiff(leg.dates[0], leg.times[0], leg.dates[1], leg.times[1]);
          if (diff !== null && diff <= 0) {
            feState.error = '국내선 도착 일시는 출발 일시보다 늦어야 합니다.';
            renderFlightEditorSummary();
            return;
          }
        }
        if (i < legs.length - 1) {
          const next = legs[i + 1];
          const wait = calcMinutesDiff(leg.dates[1], leg.times[1], next.dates[0], next.times[0]);
          if (wait !== null && wait < 0) {
            feState.error = `경유지 ${i + 1} 출발 일시가 도착 일시보다 빠릅니다. 날짜와 시각을 확인해 주세요.`;
            renderFlightEditorSummary();
            return;
          }
        }
      }

      flightState[feState.dir] = legs;
      choosePlan('air', 1);
      renderFlightCards();
      closeFlightEditor();
    }

    function addHotelRow(name = '', checkIn = '', checkOut = '', bf = false, dn = false, bookingCode = '', bookingUrl = '', areaOnly = !(name || bookingCode || bookingUrl)) {
      const list = document.getElementById('wiz-hotels-list');
      const tripStart = document.getElementById('wiz-start-date')?.value || '';
      const tripEnd = document.getElementById('wiz-end-date')?.value || '';
      const prior=list.lastElementChild?.querySelector('.hotel-checkout')?.value;const defIn=checkIn||(prior&&prior<tripEnd?prior:'');
      const defOut=checkOut;
      const div = document.createElement('div');
      div.className = 'wiz-hotel-row bg-white p-3.5 rounded-2xl border border-gray-200 space-y-2.5';
      div.innerHTML = `
<div class="hotelTools text-sm font-bold">
<button type="button" class="hotelShot rounded-xl bg-terracottaLight text-terracotta px-3 w-full" onclick="W('hotel-shot-input').hotelTarget=this.closest('.wiz-hotel-row');triggerScreenshotExtract('wiz-hotel')">📷 스크린샷 읽기</button>
</div>
        <div class="flex items-center gap-2">
          <input type="text" value="${escapeHtml(name)}" placeholder="숙소명 또는 지역 (예: 하카타역 근처)" class="hotel-name flex-1 rounded-xl bg-ivory border border-gray-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-terracotta" />
          <button type="button" onclick="this.closest('.wiz-hotel-row').remove()" class="w-8 h-8 rounded-xl text-gray-400 hover:text-red-500 text-xs font-bold cursor-pointer">✕</button>
        </div>
<label class="inline-flex items-center gap-2 text-sm"><input type="checkbox" class="confirmed accent-terracotta" ${areaOnly?'':'checked'}>이 숙소는 예약했어요</label>        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="block text-[10px] font-bold text-gray-500 mb-1">체크인 날짜</label>
            <input type="text" inputmode="none" autocomplete="off" readonly role="button" aria-haspopup="dialog" aria-label="체크인" placeholder="연도-월-일" value="${escapeHtml(defIn)}" onpaste="handleDatePaste(event, this)" class="range-date hotel-checkin w-full rounded-xl bg-ivory border border-gray-200 px-3 py-1.5 text-xs focus:outline-none focus:border-terracotta" />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-gray-500 mb-1">체크아웃 날짜</label>
            <input type="text" inputmode="none" autocomplete="off" readonly role="button" aria-haspopup="dialog" aria-label="체크아웃" placeholder="연도-월-일" value="${escapeHtml(defOut)}" onpaste="handleDatePaste(event, this)" class="range-date hotel-checkout w-full rounded-xl bg-ivory border border-gray-200 px-3 py-1.5 text-xs focus:outline-none focus:border-terracotta" />
          </div>
        </div>
<details><summary>예약번호 (선택)</summary>        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input type="text" oninput="if(this.value.trim())this.closest('.wiz-hotel-row').querySelector('.confirmed').checked=true"  value="${escapeHtml(bookingCode)}" placeholder="숙소 예약번호 (선택)" class="hotel-code w-full rounded-xl bg-ivory border border-gray-200 px-3 py-1.5 text-xs focus:outline-none focus:border-terracotta" />
        </div>
</details>        <div class="flex items-center gap-4 text-xs text-navy font-medium pt-0.5">
          <label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" ${bf ? 'checked' : ''} class="hotel-bf accent-terracotta" /> 조식 포함</label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" ${dn ? 'checked' : ''} class="hotel-dn accent-terracotta" /> 석식 포함</label>
        </div>
      `;
      list.appendChild(div);
    }

    function getTripDateOptions() {
      const s = document.getElementById('wiz-start-date')?.value;
      const e = document.getElementById('wiz-end-date')?.value;
      if (!s || !e) return [];
      const start = new Date(s + 'T00:00:00');
      const end = new Date(e + 'T00:00:00');
      if (isNaN(start) || isNaN(end) || end < start) return [];
      const days = ['일', '월', '화', '수', '목', '금', '토'];
      const out = [];
      const cur = new Date(start);
      let guard = 0;
      while (cur <= end && guard < 31) {
        const y = cur.getFullYear();
        const m = cur.getMonth() + 1;
        const d = cur.getDate();
        const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        out.push({ value: iso, label: `${m}/${d}(${days[cur.getDay()]})` });
        cur.setDate(cur.getDate() + 1);
        guard++;
      }
      return out;
    }

    function buildAnchorDateOptionsHtml(selectedVal = '') {
      const opts = getTripDateOptions();
      if (!opts.length) return '<option value="">날짜 (1단계 입력)</option>';
      return opts.map((o, idx) => {
        const isSel = selectedVal ? (o.value === selectedVal) : (idx === 0);
        return `<option value="${o.value}" ${isSel ? 'selected' : ''}>${o.label}</option>`;
      }).join('');
    }

    function refreshAnchorDateSelects() {
      document.querySelectorAll('.wiz-anchor-row .anchor-date').forEach(sel => {
        const prev = sel.value;
        sel.innerHTML = buildAnchorDateOptionsHtml(prev);
      });
    }

    const anchorTimeRanges={'새벽':'04~07','아침':'07~10','오전':'10~12','점심':'12~15','오후':'15~17','저녁':'17~21','심야':'21~04','야간':'21~04'};
    function anchorTimeDescription(t){return t+(anchorTimeRanges[t]?' '+anchorTimeRanges[t]:'')}
    function scrollAnchorIntoView(el, list) {
      if (!el) return;
      const scrollContainer = list?.closest('.overflow-y-auto');
      requestAnimationFrame(() => {
        if (scrollContainer) {
          const cRect = scrollContainer.getBoundingClientRect();
          const eRect = el.getBoundingClientRect();
          const targetTop = scrollContainer.scrollTop + (eRect.bottom - cRect.bottom) + 56;
          scrollContainer.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        } else {
          el.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
        setTimeout(() => {
          const placeInput = el.querySelector('.anchor-place');
          if (placeInput && !placeInput.disabled) {
            try { placeInput.focus({ preventScroll: true }); } catch (e) {}
          }
        }, 260);
      });
    }

    function addAnchorRow(dateVal = '', timeSlot = '시간 무관', place = '', activity = '', isAiRec = false, scrollToBottom = false) {
      const list = document.getElementById('wiz-anchors-list');
      const slot = timeSlot === '야간' ? '심야' : (timeSlot === '늦은 오후' ? '오후' : timeSlot);
      const slots = ['새벽', '아침', '오전', '점심', '오후', '저녁', '심야', '종일', '시간 무관'];
      const timeOpts = slots.map(t => '<option value="'+t+'" '+(t===slot?'selected':'')+'>'+anchorTimeDescription(t)+'</option>').join('');
      const div = document.createElement('div');
      div.className = 'wiz-anchor-row bg-white p-3.5 rounded-2xl border border-gray-200 space-y-2.5';
      div.innerHTML = `
        <div class="anchor-head">
          <span class="text-xs font-bold text-navy">📍 방문 일정</span>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-ai="${isAiRec ? 'true' : 'false'}" onclick="toggleAnchorRowAi(this)" class="anchor-ai-btn whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              isAiRec ? 'bg-terracotta text-white' : 'bg-terracottaLight text-terracotta hover:bg-terracotta hover:text-white'
            }">✨ AI추천</button>
            <button type="button" onclick="this.closest('.wiz-anchor-row').remove()" class="anchor-del-btn">일정 삭제</button>
          </div>
        </div>
        <div class="anchor-dt-row">
          <select aria-label="방문 날짜" class="anchor-date rounded-xl bg-ivory border border-gray-200 px-2.5 py-1.5 text-xs font-bold text-navy focus:outline-none focus:border-terracotta">
            ${buildAnchorDateOptionsHtml(dateVal)}
          </select>
          <select aria-label="희망 시간대" class="anchor-time rounded-xl bg-ivory border border-gray-200 px-2.5 py-1.5 text-xs font-bold text-navy focus:outline-none focus:border-terracotta">
            ${timeOpts}
          ${/^([01]\d|2[0-3]):[0-5]\d$/.test(slot)?`<option class="exact81" value="${slot}" selected>지정 시각</option>`:''}
          <option value="pick81">시간 직접 지정</option>
          </select><button type="button" hidden class="pick81" aria-label="활동 시작 시간 변경"></button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input type="text" value="${isAiRec ? '' : escapeHtml(place)}" ${isAiRec ? 'disabled' : ''} placeholder="${isAiRec ? '✨ AI가 동선·테마에 맞춰 자동 추천합니다' : '장소명 (예: 인터라켄 / 경포해변)'}" class="anchor-place rounded-xl border px-3 py-2 text-xs focus:outline-none focus:border-terracotta ${
            isAiRec ? 'bg-terracottaLight/50 border-terracotta/40 text-terracotta font-semibold' : 'bg-ivory border-gray-200 text-navy'
          }" />
          <input type="text" value="${isAiRec ? '' : escapeHtml(activity)}" ${isAiRec ? 'disabled' : ''} placeholder="${isAiRec ? '✨ 활동도 AI가 함께 제안합니다' : '활동명 (예: 식사, 산책, 놀이공원, 패러글라이딩)'}" class="anchor-activity rounded-xl border px-3 py-2 text-xs focus:outline-none focus:border-terracotta ${
            isAiRec ? 'bg-terracottaLight/50 border-terracotta/40 text-terracotta font-semibold' : 'bg-ivory border-gray-200 text-navy'
          }" />
        </div>
      `;
      list.appendChild(div);
      anchorClock81(div.querySelector('.anchor-time'));
      if (scrollToBottom) scrollAnchorIntoView(div, list);
    }

    function toggleAnchorRowAi(btn) {
      const row = btn.closest('.wiz-anchor-row');
      const placeEl = row?.querySelector('.anchor-place');
      const actEl = row?.querySelector('.anchor-activity');
      if (!placeEl || !actEl) return;
      const nextAi = btn.dataset.ai !== 'true';
      btn.dataset.ai = nextAi ? 'true' : 'false';
      btn.className = nextAi
        ? 'anchor-ai-btn shrink-0 whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer bg-terracotta text-white'
        : 'anchor-ai-btn shrink-0 whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer bg-terracottaLight text-terracotta hover:bg-terracotta hover:text-white';
      if (nextAi) {
        placeEl.value = ''; actEl.value = '';
        placeEl.disabled = true; actEl.disabled = true;
        placeEl.placeholder = '✨ AI가 동선·테마에 맞춰 자동 추천합니다';
        actEl.placeholder = '✨ 활동도 AI가 함께 제안합니다';
        placeEl.className = 'anchor-place rounded-xl border px-3 py-2 text-xs focus:outline-none bg-terracottaLight/50 border-terracotta/40 text-terracotta font-semibold';
        actEl.className = 'anchor-activity rounded-xl border px-3 py-2 text-xs focus:outline-none bg-terracottaLight/50 border-terracotta/40 text-terracotta font-semibold';
      } else {
        placeEl.disabled = false; actEl.disabled = false;
        placeEl.placeholder = '장소명 (예: 인터라켄 / 경포해변)';
        actEl.placeholder = '활동명 (예: 식사, 산책, 놀이공원, 패러글라이딩)';
        placeEl.className = 'anchor-place rounded-xl border px-3 py-2 text-xs focus:outline-none focus:border-terracotta bg-ivory border-gray-200 text-navy';
        actEl.className = 'anchor-activity rounded-xl border px-3 py-2 text-xs focus:outline-none focus:border-terracotta bg-ivory border-gray-200 text-navy';
        placeEl.focus();
      }
    }

    function toggleAnchorsAutoAi(checked) {
      const list = document.getElementById('wiz-anchors-list');
      const paceWrap = document.getElementById('wiz-pace-wrapper');
      if (list) {
        list.classList.toggle('opacity-50', checked);
        list.classList.toggle('pointer-events-none', checked);
      }
      if (paceWrap) paceWrap.classList.toggle('hidden', !checked);
    }

    function fillSampleWizard() {if(typeof isAdminUser==='function'&&!isAdminUser()){showToast('예시 자동 채우기는 관리자 전용 기능이에요.',true);return;}choosePlan('stay',2);choosePlan('air',1);
      const isDom = currentWizardMode === 'domestic';
      document.getElementById('wiz-destination').value = isDom ? '강릉' : '베트남 나트랑';
      document.getElementById('wiz-origin').value = isDom ? '부산 망미역' : '인천공항';
      document.getElementById('wiz-start-date').value = '2027-05-01';
      document.getElementById('wiz-end-date').value = isDom ? '2027-05-03' : '2027-05-05';
      onTripDateChanged();

      guestCounts = { adult: 2, child: 0, infant: 1 };
      updateGuestSummary();

      document.querySelectorAll('#wiz-theme-chips .wiz-chip').forEach(b => {
        setChipState(b, b.dataset.value === '아이와 함께하는 여행' || b.dataset.value === '미식 · 로컬맛집 투어');
      });

      document.getElementById('wiz-hotels-list').innerHTML = '';
      if (isDom) {
        addHotelRow('세인트존스 호텔 강릉', '2027-05-01', '2027-05-03', true, false);
      } else {
        flightState.out = [{ from: '인천국제공항', to: '나트랑 깜란공항', text: '대한항공 KE0467', dates: ['2027-05-01', '2027-05-01'], times: ['09:00', '12:30'] }];
        flightState.in = [{ from: '나트랑 깜란공항', to: '인천국제공항', text: '대한항공 KE0468', dates: ['2027-05-05', '2027-05-05'], times: ['14:00', '20:50'] }];
        renderFlightCards();
        addHotelRow('아미아나 리조트 나트랑', '2027-05-01', '2027-05-05', true, false);
      }

      document.getElementById('wiz-anchors-list').innerHTML = '';
      if (isDom) {
        addAnchorRow('2027-05-01', '오후', '경포해변', '해변 산책 및 카페');
        addAnchorRow('2027-05-02', '오전', '아르떼뮤지엄 강릉', '실내 미디어아트 관람');
      } else {
        addAnchorRow('2027-05-02', '오전', '빈원더스 나트랑', '테마파크 & 케이블카');
        addAnchorRow('2027-05-03', '오후', '아이리조트', '머드 온천 체험');
      }
      showToast('⚡ 예시 데이터가 입력되었습니다!');
    }

    // =========================================================================
    // 4. API 키 & 가족 AES-256 암호화 링크
    // =========================================================================
