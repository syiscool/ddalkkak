function shiftIsoDate(iso,delta){
 if(!iso)return '';
 const d=new Date(iso+'T12:00:00Z');
 if(Number.isNaN(+d))return '';
 d.setUTCDate(d.getUTCDate()+delta);
 return d.toISOString().slice(0,10);
}

// Safe backdrop close: prevents closing dialog when user drags text from inside an input out onto the backdrop.
function bindSafeBackdropClose(dlg, onClose){
 if(!dlg)return;
 let downOnBackdrop=false;
 dlg.addEventListener('pointerdown',e=>{downOnBackdrop=(e.target===dlg)});
 dlg.addEventListener('pointercancel',()=>{downOnBackdrop=false});
 dlg.addEventListener('click',e=>{
  const shouldClose=downOnBackdrop&&e.target===dlg;
  downOnBackdrop=false;
  if(shouldClose)onClose();
 });
}
bindSafeBackdropClose(document.getElementById('flight-editor-dialog'), closeFlightEditor);
bindSafeBackdropClose(document.getElementById('train-editor-dialog'), closeTrainEditor);

// =========================================================================
// 렌터카 타임라인 카드 & 모달 (날짜·시각 1분 단위 먼저, 인수·반납 장소 아래)
// =========================================================================
let reState={pickupDate:'',pickupH:'',pickupM:'',pickupPlace:'',returnDate:'',returnH:'',returnM:'',returnPlace:'',extraDates:[],error:''};

function formatRentalDuration(mins){
 if(mins===null||mins<=0)return '';
 const days=Math.floor(mins/1440),rem=mins%1440,h=Math.floor(rem/60),m=rem%60;
 const parts=[];
 if(days)parts.push(`${days}일`);
 if(h)parts.push(`${h}시간`);
 if(m)parts.push(`${m}분`);
 return parts.join(' ');
}

function paintRental(){
 const cardEl=document.getElementById('wiz-rental-card');
 const badgeEl=document.getElementById('wiz-rental-badge');
 if(!cardEl)return;
 const pRaw=W('rental-pickup')?.value||'';
 const rRaw=W('rental-return')?.value||'';
 const pPlace=W('rental-pickup-place')?.value.trim()||'';
 const rPlace=W('rental-return-place')?.value.trim()||'';
 const [pDate='',pTime='']=pRaw.split('T');
 const [rDate='',rTime='']=rRaw.split('T');
 const filled=!!(pDate||pTime||rDate||rTime||pPlace||rPlace);

 if(badgeEl){
  const mins=calcMinutesDiff(pDate,pTime,rDate,rTime);
  badgeEl.textContent=filled?(mins&&mins>0?formatRentalDuration(mins):'입력됨'):'미입력';
  badgeEl.className=filled?'flight-dir-badge has-stops':'flight-dir-badge';
 }

 if(!filled){
  cardEl.innerHTML=`<div class="flight-empty-box">
   <p class="flight-empty-hint">렌터카 인수·반납 일시와 지점(장소)을 입력해 주세요.</p>
   <button type="button" class="airLaunch w-full" onclick="openRentalEditor()">📅 인수·반납 일정 입력</button>
  </div>`;
  return;
 }

 const pDt=[formatShortKorDate(pDate),pTime].filter(Boolean).join(' ')||'인수 일시 미입력';
 const rDt=[formatShortKorDate(rDate),rTime].filter(Boolean).join(' ')||'반납 일시 미입력';
 const mins=calcMinutesDiff(pDate,pTime,rDate,rTime);
 const durText=mins&&mins>0?`대여 ${formatRentalDuration(mins)}`:'';

 cardEl.innerHTML=`<div class="flight-tl">
  <div class="flight-tl-leg">
   <div class="flight-tl-point">
    <div class="flight-tl-dt"><span>인수 · ${escapeHtml(pDt)}</span></div>
    ${pPlace?`<div class="flight-tl-place">${escapeHtml(pPlace)}</div>`:''}
   </div>
   ${durText?`<div class="flight-tl-meta"><span>⏱️ ${escapeHtml(durText)}</span></div>`:''}
   <div class="flight-tl-point">
    <div class="flight-tl-dt"><span>반납 · ${escapeHtml(rDt)}</span></div>
    ${rPlace?`<div class="flight-tl-place">${escapeHtml(rPlace)}</div>`:''}
   </div>
  </div>
 </div>
 <div class="flight-card-actions">
  <button type="button" class="airLaunch w-full" onclick="openRentalEditor()">✏️ 일정 수정</button>
  <button type="button" class="flight-card-clear" onclick="clearRentalInfo()">지우기</button>
 </div>`;
}

function clearRentalInfo(){
 for(const id of ['rental-pickup','rental-return','rental-pickup-place','rental-return-place']){
  const el=W(id);if(el)el.value='';
 }
 paintRental();
}

function openRentalEditor(){
 const dlg=document.getElementById('rental-editor-dialog');if(!dlg)return;
 const pRaw=W('rental-pickup')?.value||'';
 const rRaw=W('rental-return')?.value||'';
 const [savedPDate='',savedPTime='']=pRaw.split('T');
 const [savedRDate='',savedRTime='']=rRaw.split('T');
 const [pH='',pM='']=savedPTime.split(':');
 const [rH='',rM='']=savedRTime.split(':');
 const tripStart=document.getElementById('wiz-start-date')?.value||'';
 const tripEnd=document.getElementById('wiz-end-date')?.value||'';

 reState={
  pickupDate:cleanTicketDate(savedPDate)||tripStart,
  pickupH:pH,pickupM:pM,
  pickupPlace:W('rental-pickup-place')?.value.trim()||'',
  returnDate:cleanTicketDate(savedRDate)||tripEnd||tripStart,
  returnH:rH,returnM:rM,
  returnPlace:W('rental-return-place')?.value.trim()||'',
  extraDates:[],error:''
 };
 const extraDet=document.getElementById('re-extra-date-details');
 if(extraDet)extraDet.open=false;
 const extraInp=document.getElementById('re-extra-date-input');
 if(extraInp)extraInp.value='';

 populateRentalEditorControls();
 syncRentalEditorLiveUI();
 if(!dlg.open)dlg.showModal();
}

function closeRentalEditor(){
 const dlg=document.getElementById('rental-editor-dialog');
 if(dlg?.open)dlg.close();
}

function populateRentalEditorControls(){
 const choices=buildFlightDateChoices(reState.extraDates,[reState.pickupDate,reState.returnDate].filter(Boolean));
 const dateOpts=sel=>{
  let html='<option value="">날짜 선택</option>';
  choices.forEach(([iso,label])=>{html+=`<option value="${iso}" ${iso===sel?'selected':''}>${escapeHtml(label)}</option>`});
  return html;
 };
 document.getElementById('re-pickup-date').innerHTML=dateOpts(reState.pickupDate);
 document.getElementById('re-return-date').innerHTML=dateOpts(reState.returnDate);
 document.getElementById('re-pickup-place').value=reState.pickupPlace;
 document.getElementById('re-return-place').value=reState.returnPlace;
}

function onReDateChange(slot,val){
 const prevPickup=reState.pickupDate;
 reState[slot+'Date']=val;
 if(slot==='pickup'&&(!reState.returnDate||reState.returnDate<val||reState.returnDate===prevPickup)){
  const tripEnd=document.getElementById('wiz-end-date')?.value||'';
  reState.returnDate=(tripEnd&&tripEnd>=val)?tripEnd:val;
  document.getElementById('re-return-date').value=reState.returnDate;
 }
 reState.error='';
 syncRentalEditorLiveUI();
}

function onRePlaceInput(slot,val){
 reState[slot+'Place']=val;
 reState.error='';
 syncRentalEditorLiveUI();
}

function copyRentalPickupPlace(){
 if(!reState.pickupPlace.trim())return;
 reState.returnPlace=reState.pickupPlace.trim();
 document.getElementById('re-return-place').value=reState.returnPlace;
 syncRentalEditorLiveUI();
}

function syncRentalEditorLiveUI(){
 document.getElementById('re-return-clock').textContent=clockText81(reState.returnH+':'+reState.returnM);
 document.getElementById('re-pickup-clock').textContent=clockText81(reState.pickupH+':'+reState.pickupM);
 const pTime=(reState.pickupH&&reState.pickupM)?`${reState.pickupH}:${reState.pickupM}`:'';
 const rTime=(reState.returnH&&reState.returnM)?`${reState.returnH}:${reState.returnM}`:'';
 const pStr=[formatShortKorDate(reState.pickupDate)||'인수일',pTime||'--:--'].join(' ');
 const rStr=[formatShortKorDate(reState.returnDate)||'반납일',rTime||'--:--'].join(' ');
 const routeEl=document.getElementById('re-summary-route');
 const pillEl=document.getElementById('re-summary-pill');
 const placesEl=document.getElementById('re-summary-places');
 const durEl=document.getElementById('re-dur-pill');
 const sameBtn=document.getElementById('re-same-place-btn');
 const errEl=document.getElementById('re-error');

 if(routeEl)routeEl.textContent=`${pStr} → ${rStr}`;
 const mins=calcMinutesDiff(reState.pickupDate,pTime,reState.returnDate,rTime);
 if(pillEl){
  if(mins!==null&&mins>0){
   pillEl.textContent=`총 ${formatRentalDuration(mins)} 대여`;
   pillEl.className='fe-summary-pill is-accent';
  }else if(mins!==null&&mins<=0){
   pillEl.textContent='반납 일시 확인 필요';
   pillEl.className='fe-summary-pill';
  }else{
   pillEl.textContent='인수·반납 일시 선택';
   pillEl.className='fe-summary-pill';
  }
 }
 if(durEl){
  if(mins!==null&&mins>0){
   durEl.textContent=`⏱️ 대여 ${formatRentalDuration(mins)}`;
   durEl.hidden=false;
  }else{
   durEl.hidden=true;
  }
 }
 if(placesEl){
  const p=reState.pickupPlace.trim(),r=reState.returnPlace.trim();
  placesEl.textContent=(p&&r)?(p===r?`${p} (인수·반납 동일)`:`${p} → ${r}`):(p||r||'');
 }
 if(sameBtn){
  sameBtn.hidden=!(reState.pickupPlace.trim()&&reState.returnPlace.trim()!==reState.pickupPlace.trim());
 }
 if(errEl){
  errEl.textContent=reState.error||'';
  errEl.hidden=!reState.error;
 }
}

function addRentalEditorExtraDate(){
 const inp=document.getElementById('re-extra-date-input');
 const v=cleanTicketDate(inp?.value||'');
 if(!v){showToast('추가할 날짜를 선택해 주세요.',true);return}
 if(!reState.extraDates.includes(v))reState.extraDates.push(v);
 inp.value='';
 populateRentalEditorControls();
 syncRentalEditorLiveUI();
 showToast(`${formatShortKorDate(v)} 날짜가 선택 목록에 추가되었습니다.`);
}

function resetRentalEditorDraft(){
 const tripStart=document.getElementById('wiz-start-date')?.value||'';
 const tripEnd=document.getElementById('wiz-end-date')?.value||'';
 reState={pickupDate:tripStart,pickupH:'',pickupM:'',pickupPlace:'',returnDate:tripEnd||tripStart,returnH:'',returnM:'',returnPlace:'',extraDates:[],error:''};
 populateRentalEditorControls();
 syncRentalEditorLiveUI();
}

function applyRentalEditor(){
 const pTime=(reState.pickupH&&reState.pickupM)?`${reState.pickupH}:${reState.pickupM}`:'';
 const rTime=(reState.returnH&&reState.returnM)?`${reState.returnH}:${reState.returnM}`:'';
 if(!reState.pickupDate||!pTime){
  reState.error='인수 날짜와 시각(시·분)을 선택해 주세요.';
  syncRentalEditorLiveUI();return;
 }
 if(!reState.returnDate||!rTime){
  reState.error='반납 날짜와 시각(시·분)을 선택해 주세요.';
  syncRentalEditorLiveUI();return;
 }
 const mins=calcMinutesDiff(reState.pickupDate,pTime,reState.returnDate,rTime);
 if(mins===null||mins<=0){
  reState.error='반납 일시는 인수 일시보다 늦어야 합니다.';
  syncRentalEditorLiveUI();return;
 }
 W('rental-pickup').value=`${reState.pickupDate}T${pTime}`;
 W('rental-return').value=`${reState.returnDate}T${rTime}`;
 W('rental-pickup-place').value=reState.pickupPlace.trim().slice(0,100);
 W('rental-return-place').value=reState.returnPlace.trim().slice(0,100);
 choosePlan('rent',1);
 paintRental();
 closeRentalEditor();
}
bindSafeBackdropClose(document.getElementById('rental-editor-dialog'), closeRentalEditor);

// =========================================================================
// 스크린샷 붙여넣기 / 드래그 모달
// =========================================================================
(()=>{
 const dlg=document.getElementById('shot-picker-dialog'),zone=document.getElementById('shot-drop-zone'),fileInp=document.getElementById('shot-picker-file-input'),statusEl=document.getElementById('shot-picker-status');
 if(!dlg||!zone||!fileInp)return;
 async function acceptFile(file){
  if(!file||!file.type||!file.type.startsWith('image/')){
   if(statusEl)statusEl.textContent='이미지 파일(PNG, JPG, WebP 등)만 인식할 수 있어요.';
   return;
  }
  const ctx=activeShotContext;
  closeShotPickerDialog();
  if(ctx)await processScreenshotFile(file,ctx.targetType,ctx);
 }
 fileInp.addEventListener('change',()=>{const f=fileInp.files?.[0];fileInp.value='';if(f)acceptFile(f)});
 zone.addEventListener('click',()=>zone.focus());
 ['dragenter','dragover'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add('is-dragover')}));
 zone.addEventListener('dragleave',e=>{if(e.target===zone)zone.classList.remove('is-dragover')});
 zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('is-dragover');const f=e.dataTransfer?.files?.[0];if(f)acceptFile(f)});
 dlg.addEventListener('dragover',e=>e.preventDefault());
 dlg.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('is-dragover');const f=e.dataTransfer?.files?.[0];if(f)acceptFile(f)});
 bindSafeBackdropClose(dlg, closeShotPickerDialog);
 window.addEventListener('paste',e=>{
  if(!dlg.open||!activeShotContext)return;
  const items=[...(e.clipboardData?.items||[])];
  const imgItem=items.find(it=>it.type&&it.type.startsWith('image/'));
  const file=imgItem?.getAsFile()||[...(e.clipboardData?.files||[])].find(f=>f.type&&f.type.startsWith('image/'));
  if(file){e.preventDefault();acceptFile(file);return}
  if(statusEl)statusEl.textContent='클립보드에 이미지가 없어요. 스크린샷을 먼저 캡처한 뒤 Ctrl+V를 눌러 주세요.';
 });
})();

// =========================================================================
// 세로 연속 스크롤 달력 (#dates · 1단계 여행 기간 & 3단계 숙소 전용)
// - 대한민국 법정·대체공휴일 빨간 숫자 표시 (공휴일명 텍스트 없음)
// - 2026년 개정 반영 (5/1 노동절, 7/17 제헌절 공휴일 및 대체공휴일 적용)
// =========================================================================
(()=>{
 const el=id=>document.getElementById(id),dlg=el('dates'),scrollBox=el('calScroll'),pad=n=>String(n).padStart(2,'0');
 const jumpBtn=el('calJumpBtn'),jumpPop=el('calJumpPop'),jumpYrLabel=el('calJumpYrLabel'),jumpMonths=el('calJumpMonths');
 const holidayCache=new Map();

 // Lunar holiday dates (Seollal 3 days, Buddha's Birthday, Chuseok 3 days) & fixed election dates
 const LUNAR_DATA={
  2025:{seol:['2025-01-28','2025-01-29','2025-01-30'],buddha:'2025-05-05',chuseok:['2025-10-05','2025-10-06','2025-10-07'],extra:['2025-06-03']},
  2026:{seol:['2026-02-16','2026-02-17','2026-02-18'],buddha:'2026-05-24',chuseok:['2026-09-24','2026-09-25','2026-09-26'],extra:['2026-06-03']},
  2027:{seol:['2027-02-06','2027-02-07','2027-02-08'],buddha:'2027-05-13',chuseok:['2027-09-14','2027-09-15','2027-09-16'],extra:[]},
  2028:{seol:['2028-01-26','2028-01-27','2028-01-28'],buddha:'2028-05-02',chuseok:['2028-10-02','2028-10-03','2028-10-04'],extra:['2028-04-12']},
  2029:{seol:['2029-02-12','2029-02-13','2029-02-14'],buddha:'2029-05-20',chuseok:['2029-09-21','2029-09-22','2029-09-23'],extra:[]},
  2030:{seol:['2030-02-02','2030-02-03','2030-02-04'],buddha:'2030-05-09',chuseok:['2030-09-11','2030-09-12','2030-09-13'],extra:['2030-06-05']}
 };

 function dowOf(iso){return new Date(iso+'T12:00:00Z').getUTCDay()}

 function getKrHolidays(year){
  if(holidayCache.has(year))return holidayCache.get(year);
  const set=new Set();
  const baseCounts=new Map();
  const addBase=iso=>{set.add(iso);baseCounts.set(iso,(baseCounts.get(iso)||0)+1)};

  // Fixed solar holidays
  const fixed=['01-01','03-01','05-05','06-06','08-15','10-03','10-09','12-25'];
  if(year>=2026)fixed.push('05-01','07-17'); // 2026년 개정: 노동절(5/1), 제헌절(7/17) 공휴일
  fixed.forEach(md=>addBase(`${year}-${md}`));

  const lunar=LUNAR_DATA[year];
  if(lunar){
   lunar.seol.forEach(addBase);
   addBase(lunar.buddha);
   lunar.chuseok.forEach(addBase);
   lunar.extra.forEach(addBase);
  }

  // Substitute holiday helper: find next non-weekend, non-holiday weekday
  const addSubstituteAfter=iso=>{
   let cur=shiftIsoDate(iso,1);
   while(dowOf(cur)===0||dowOf(cur)===6||set.has(cur))cur=shiftIsoDate(cur,1);
   set.add(cur);
  };

  // Solar holidays eligible for substitute holiday (Sat/Sun or overlap)
  const subSolar=['03-01','05-05','08-15','10-03','10-09','12-25'];
  if(year>=2026)subSolar.push('05-01','07-17');
  subSolar.forEach(md=>{
   const iso=`${year}-${md}`,d=dowOf(iso);
   if(d===0||d===6||(baseCounts.get(iso)||0)>1)addSubstituteAfter(iso);
  });

  if(lunar){
   // Buddha's Birthday: Sat/Sun or overlap
   const bd=dowOf(lunar.buddha);
   if(bd===0||bd===6||(baseCounts.get(lunar.buddha)||0)>1)addSubstituteAfter(lunar.buddha);
   // Seollal & Chuseok: Sunday or overlap with another holiday
   for(const group of [lunar.seol,lunar.chuseok]){
    if(group.some(iso=>dowOf(iso)===0||(baseCounts.get(iso)||0)>1))addSubstituteAfter(group[group.length-1]);
   }
  }

  holidayCache.set(year,set);
  return set;
 }

 function isKrHoliday(iso){
  const y=Number(iso.slice(0,4));
  return getKrHolidays(y).has(iso);
 }

 const todayIso=(()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`})();
 let pair,labels,start,end,hotel,source,startYm,endYm,jumpYear,activeYm;

 function ymToObj(ym){return {y:Math.floor(ym/12),m:ym%12}}
 function objToYm(y,m){return y*12+m}

 function fmtDisplayDate(iso){
  if(!iso)return '';
  const d=new Date(iso+'T12:00:00Z');
  if(Number.isNaN(+d))return iso;
  const days=['일','월','화','수','목','금','토'];
  return `${d.getUTCFullYear()}.${pad(d.getUTCMonth()+1)}.${pad(d.getUTCDate())}(${days[d.getUTCDay()]})`;
 }

 function buildMonthBlock(ym){
  const {y,m}=ymToObj(ym);
  const block=document.createElement('div');
  block.className='cal-month';
  block.dataset.ym=String(ym);

  const title=document.createElement('div');
  title.className='cal-month-title';
  title.textContent=`${y}년 ${m+1}월`;
  block.append(title);

  const grid=document.createElement('div');
  grid.className='cal-days';

  const firstDow=new Date(Date.UTC(y,m,1)).getUTCDay();
  for(let k=0;k<firstDow;k++)grid.append(document.createElement('div'));

  const daysInMonth=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  for(let day=1;day<=daysInMonth;day++){
   const iso=`${y}-${pad(m+1)}-${pad(day)}`;
   const dow=(firstDow+day-1)%7;
   const cell=document.createElement('div');
   cell.className='cal-cell';
   cell.dataset.date=iso;

   const btn=document.createElement('button');
   btn.type='button';
   btn.className='cal-day-btn';
   btn.textContent=String(day);
   btn.dataset.date=iso;
   btn.setAttribute('aria-label',fmtDisplayDate(iso));
   if(dow===0)btn.classList.add('is-sun');
   else if(dow===6)btn.classList.add('is-sat');
   if(isKrHoliday(iso))btn.classList.add('is-holiday');
   if(iso===todayIso){btn.classList.add('is-today');btn.setAttribute('aria-current','date')}

   btn.onclick=()=>onDayClick(iso);
   cell.append(btn);
   grid.append(cell);
  }
  block.append(grid);
  return block;
 }

 function renderMonthRange(centerYm){
  const minYm=objToYm(2020,0),maxYm=objToYm(2099,11);
  startYm=Math.max(minYm,centerYm-2);
  endYm=Math.min(maxYm,centerYm+10);
  activeYm=centerYm;
  scrollBox.replaceChildren();

  if(startYm>minYm){
   const prevBtn=document.createElement('button');
   prevBtn.type='button';prevBtn.className='cal-more-btn';prevBtn.id='calLoadPrev';
   prevBtn.textContent='▲ 이전 6개월 더 보기';
   prevBtn.onclick=prependMonths;
   scrollBox.append(prevBtn);
  }
  for(let ym=startYm;ym<=endYm;ym++)scrollBox.append(buildMonthBlock(ym));
  if(endYm<maxYm){
   const nextBtn=document.createElement('button');
   nextBtn.type='button';nextBtn.className='cal-more-btn';nextBtn.id='calLoadNext';
   nextBtn.textContent='▼ 다음 6개월 더 보기';
   nextBtn.onclick=appendMonths;
   scrollBox.append(nextBtn);
  }
  paintSelection();
  scrollToYm(centerYm,false);
  updateJumpLabel(centerYm);
 }

 function prependMonths(){
  const minYm=objToYm(2020,0);
  const newStart=Math.max(minYm,startYm-6);
  if(newStart===startYm)return;
  const prevHeight=scrollBox.scrollHeight;
  const anchor=el('calLoadPrev');
  const frag=document.createDocumentFragment();
  for(let ym=newStart;ym<startYm;ym++)frag.append(buildMonthBlock(ym));
  startYm=newStart;
  if(anchor){
   anchor.after(frag);
   if(startYm<=minYm)anchor.remove();
  }else{
   scrollBox.prepend(frag);
  }
  scrollBox.scrollTop+=(scrollBox.scrollHeight-prevHeight);
  paintSelection();
 }

 function appendMonths(){
  const maxYm=objToYm(2099,11);
  const newEnd=Math.min(maxYm,endYm+6);
  if(newEnd===endYm)return;
  const anchor=el('calLoadNext');
  const frag=document.createDocumentFragment();
  for(let ym=endYm+1;ym<=newEnd;ym++)frag.append(buildMonthBlock(ym));
  endYm=newEnd;
  if(anchor){
   anchor.before(frag);
   if(endYm>=maxYm)anchor.remove();
  }else{
   scrollBox.append(frag);
  }
  paintSelection();
 }

 function scrollToYm(ym,smooth=true){
  const target=scrollBox.querySelector(`.cal-month[data-ym="${ym}"]`);
  if(!target)return;
  scrollBox.scrollTo({top:Math.max(0,target.offsetTop-8),behavior:smooth?'smooth':'instant'});
 }

 function updateJumpLabel(ym){
  activeYm=ym;
  const {y,m}=ymToObj(ym);
  jumpBtn.textContent=`${y}년 ${m+1}월 ▾`;
 }

 function renderJumpPopover(){
  jumpYrLabel.textContent=`${jumpYear}년`;
  el('calJumpPrevYr').disabled=jumpYear<=2020;
  el('calJumpNextYr').disabled=jumpYear>=2099;
  const cur=ymToObj(activeYm);
  jumpMonths.innerHTML=Array.from({length:12},(_,i)=>`<button type="button" data-m="${i}" class="${jumpYear===cur.y&&i===cur.m?'is-cur':''}">${i+1}월</button>`).join('');
 }

 function toggleJumpPop(force){
  const next=typeof force==='boolean'?force:jumpPop.hidden;
  if(next){
   jumpYear=ymToObj(activeYm).y;
   renderJumpPopover();
  }
  jumpPop.hidden=!next;
  jumpBtn.setAttribute('aria-expanded',String(next));
 }

 function onDayClick(iso){
  if(!start||end||iso<start){
   start=iso;end='';
  }else if(hotel&&iso===start){
   start=iso;end='';
  }else{
   end=iso;
  }
  paintSelection();
 }

 function paintSelection(){
  const n=(start&&end)?Math.round((Date.parse(end)-Date.parse(start))/86400000):-1;
  const ok=n>0||(!hotel&&n===0);
  el('applyDates').disabled=!ok;

  const rangeText=el('dateRangeText'),hintText=el('dateHintText'),badge=el('dateNightsBadge');
  rangeText.textContent=`${start?fmtDisplayDate(start):labels[0]} ~ ${end?fmtDisplayDate(end):labels[1]}`;
  if(ok){
   hintText.textContent='새 날짜를 누르면 처음부터 다시 선택합니다';
   badge.textContent=hotel?`${n}박`:(n===0?'당일치기':`${n}박 ${n+1}일`);
   badge.hidden=false;
  }else{
   hintText.textContent=start?`${labels[1]}을 선택해 주세요${hotel?' (1박 이상)':''}`:`${labels[0]}을 선택해 주세요`;
   badge.hidden=true;
  }

  scrollBox.querySelectorAll('.cal-cell').forEach(cell=>{
   const d=cell.dataset.date,btn=cell.firstElementChild;
   const isStart=!!start&&d===start;
   const isEnd=!!end&&d===end;
   const inRange=!!(start&&end&&d>start&&d<end);
   cell.classList.toggle('is-start',isStart);
   cell.classList.toggle('is-end',isEnd);
   cell.classList.toggle('has-end',!!end&&end!==start);
   cell.classList.toggle('has-start',!!start&&end!==start);
   cell.classList.toggle('in-range',inRange);
   btn.classList.toggle('is-edge',isStart||isEnd);
  });
 }

 scrollBox.addEventListener('scroll',()=>{
  const top=scrollBox.scrollTop+36;
  const blocks=scrollBox.querySelectorAll('.cal-month');
  let visYm=activeYm;
  for(const b of blocks){
   if(b.offsetTop<=top)visYm=Number(b.dataset.ym);
   else break;
  }
  if(visYm!==activeYm)updateJumpLabel(visYm);
  if(scrollBox.scrollTop+scrollBox.clientHeight>=scrollBox.scrollHeight-120&&endYm<objToYm(2099,11)){
   appendMonths();
  }
 },{passive:true});

 jumpBtn.onclick=()=>toggleJumpPop();
 el('calJumpPrevYr').onclick=()=>{if(jumpYear>2020){jumpYear--;renderJumpPopover()}};
 el('calJumpNextYr').onclick=()=>{if(jumpYear<2099){jumpYear++;renderJumpPopover()}};
 jumpMonths.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-m]');if(!btn)return;
  const targetYm=objToYm(jumpYear,Number(btn.dataset.m));
  toggleJumpPop(false);
  if(targetYm<startYm||targetYm>endYm)renderMonthRange(targetYm);
  else{scrollToYm(targetYm,true);updateJumpLabel(targetYm)}
 });
 el('calTodayBtn').onclick=()=>{
  const d=new Date(),ym=objToYm(d.getFullYear(),d.getMonth());
  toggleJumpPop(false);
  if(ym<startYm||ym>endYm)renderMonthRange(ym);
  else{scrollToYm(ym,true);updateJumpLabel(ym)}
 };

 function open(input){
  source=input;
  const host=input.closest('.wiz-hotel-row');
  hotel=!!host;
  pair=host?[...host.querySelectorAll('.range-date')]:[el('wiz-start-date'),el('wiz-end-date')];
  labels=hotel?['체크인','체크아웃']:['시작일','종료일'];
  el('dateTitle').textContent=hotel?'🏨 숙박 기간 선택':'📅 여행 기간 선택';
  start=cleanTicketDate(pair[0].value);
  end=cleanTicketDate(pair[1].value);
  const seed=cleanTicketDate(input.value)||start||end||cleanTicketDate(el('wiz-start-date')?.value)||todayIso;
  const d=new Date(seed+'T12:00:00Z');
  const seedYm=Math.max(objToYm(2020,0),Math.min(objToYm(2099,11),objToYm(d.getUTCFullYear(),d.getUTCMonth())));
  toggleJumpPop(false);
  dlg.showModal();
  renderMonthRange(seedYm);
 }

 el('resetDates').onclick=()=>{start='';end='';paintSelection()};
 el('dateClose').onclick=()=>dlg.close();
 el('applyDates').onclick=()=>{
  pair[0].value=start;pair[1].value=end;
  if(pair[0].id==='wiz-start-date'){
   pair[1].min=start;
   onTripDateChanged();
   renderFlightCards();
   renderTrainCards();
   paintRental();
  }
  dlg.close();
 };
 bindSafeBackdropClose(dlg, ()=>dlg.close());
 dlg.onclose=()=>{toggleJumpPop(false);if(!window.matchMedia('(pointer: coarse)').matches)source?.focus({preventScroll:true})};
 document.addEventListener('click',e=>{if(e.target.matches('input.range-date')){e.preventDefault();e.target.blur();open(e.target)}});
 document.addEventListener('keydown',e=>{if(e.target.matches('input.range-date')&&['Enter',' '].includes(e.key)){e.preventDefault();open(e.target)}});
})();
