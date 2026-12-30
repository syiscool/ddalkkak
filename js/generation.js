    function readWizardInputs() {
      const isDom = currentWizardMode === 'domestic';
      const destination = document.getElementById('wiz-destination').value.trim();
      const origin = document.getElementById('wiz-origin').value.trim();
      const startDate = document.getElementById('wiz-start-date').value;
      const endDate = document.getElementById('wiz-end-date').value;
      const themes = getSelectedChipValues('wiz-theme-chips');

      const flightsOut = (flightState.out || []).map(x => formatFlightLegString(x, startDate)).filter(Boolean);
      const flightsIn = (flightState.in || []).map(x => formatFlightLegString(x, endDate)).filter(Boolean);
      const transports = getSelectedChipValues(isDom ? 'wiz-dom-transport-chips' : 'wiz-intl-transport-chips');
      const rentalPickup = document.getElementById('wiz-rental-pickup')?.value || '';
      const rentalReturn = document.getElementById('wiz-rental-return')?.value || '';
      const rentalPickupPlace = document.getElementById('wiz-rental-pickup-place')?.value.trim() || '';
      const rentalReturnPlace = document.getElementById('wiz-rental-return-place')?.value.trim() || '';
      const rentalNote = document.getElementById('wiz-rental-note')?.value.trim() || '';
      const rentalCode = document.getElementById('wiz-rental-code')?.value.trim() || '';
      const domTransportNote = document.getElementById('wiz-dom-transport-note')?.value.trim() || '';

      const hotels = Array.from(document.querySelectorAll('.wiz-hotel-row')).map(row => ({
        name: row.querySelector('.hotel-name')?.value.trim() || '',
areaOnly: !row.querySelector('.confirmed').checked,
        checkIn: row.querySelector('.hotel-checkin')?.value || '',
        checkOut: row.querySelector('.hotel-checkout')?.value || '',
        breakfast: !!row.querySelector('.hotel-bf')?.checked,
        dinner: !!row.querySelector('.hotel-dn')?.checked,
        bookingCode: row.querySelector('.hotel-code')?.value.trim() || '',
      })).filter(h => h.name || h.bookingUrl || h.bookingCode);

      const autoAiAll = !!document.getElementById('wiz-anchors-auto-ai')?.checked;
      const pace = document.querySelector('input[name="wiz-pace"]:checked')?.value || '여유롭게';
      const anchors = autoAiAll ? [] : Array.from(document.querySelectorAll('.wiz-anchor-row')).map(row => {
        const isAi = row.querySelector('.anchor-ai-btn')?.dataset.ai === 'true';
        return {
          date: row.querySelector('.anchor-date')?.value || '',
          timeSlot: row.querySelector('.anchor-time')?.value || '시간 무관',
          place: isAi ? '[AI 추천]' : (row.querySelector('.anchor-place')?.value.trim() || ''),
          activity: isAi ? '[AI 추천]' : (row.querySelector('.anchor-activity')?.value.trim() || '')
        };
      }).filter(a => a.place || a.activity);

      const rhythm = document.querySelector('input[name="wiz-rhythm"]:checked')?.value || '하루 3끼 · 정석 리듬';
      const foodStyles = getSelectedChipValues('wiz-food-style-chips');
      const foodLike = document.getElementById('wiz-food-like').value.trim();
      const foodAvoid = document.getElementById('wiz-food-avoid').value.trim();
      const specialNotes = document.getElementById('wiz-special-notes').value.trim();

      return {
        mode: currentWizardMode, destination, origin, startDate, endDate,
        guests: { ...guestCounts }, guestText: document.getElementById('wiz-guest-summary').textContent,
        themes, flightsOut, flightsIn, transports,
        rentalPickup, rentalReturn, rentalPickupPlace, rentalReturnPlace, rentalNote, rentalCode, domTransportNote,
        hotels, autoAiAll, pace, anchors, rhythm, foodStyles, foodLike, foodAvoid, specialNotes
      };
    }

function placeQuery(x,area=''){
 const name=String(x.name||'').trim(),orig=String(x.localName||'').trim();
 const loc=x.localArea||area||(!x.mapQuery&&currentTripData?.planInput?.destination)||'';
 const q=orig?[orig,x.branch,loc].filter(Boolean).join(' '):String(x.mapQuery||name).trim();
 return (loc&&!x.localArea&&!q.includes(loc)?q+' '+loc:q).trim();
}
function spotKeys(x){
 return [x.name,x.localName&&[x.localName,x.branch].join(' '),x.mapQuery].filter(Boolean).map(diningName).filter(Boolean);
}
function overlapsSpot(x,items){
 const ids=new Set(items.flatMap(spotKeys));return spotKeys(x).some(k=>ids.has(k));
}
const NON_BRANCH_JEOM=/^(?:전문점|백화점|편의점|면세점|음식점|반점|상점|서점|제과점|화과자점|분식점|잡화점|기념품점|식료품점|직판점|판매점|특산품점|공예품점|소품점|의류점|화장품점|드럭스토어점|할인점|대형점|노점|매점|가맹점)$/;
function branchSuffixTokens(value){
 const s=placeText(value).normalize('NFC');
 const matches=s.match(/(?:본점|지점|[가-힣0-9]{1,12}점)(?=\s|[)）]|$)/g)||[];
 return [...new Set(matches.map(m=>diningName(m)).filter(k=>k&&!NON_BRANCH_JEOM.test(k)))];
}
function hasConflictingBranch(name,branch){
 const nameBranches=branchSuffixTokens(name);
 if(nameBranches.length>=2)return true;
 const bKo=koWords(branch);
 if(!bKo)return false;
 const bBranches=branchSuffixTokens(bKo);
 if(bBranches.length>=2)return true;
 if(nameBranches.length===1){
  const nk=diningName(name),bk=diningName(bKo);
  if(bk&&!nk.includes(bk)&&!bk.includes(nameBranches[0]))return true;
 }
 return false;
}
function candidatePlaces(items,p,cat,ev,existing=[]){
 const picked=[];
 for(const x of rankPlaces(items,p,cat,ev,true)){
  const name=x.name.trim(),localName=typeof x.localName==='string'?x.localName.trim():'';
  const localArea=typeof x.localArea==='string'?x.localArea.trim():'';
  const branch=typeof x.branch==='string'?x.branch.trim():'';
  if(cat&&Object.hasOwn(placeLimits,x.tag)&&x.tag!==cat)continue;
  if(excludedDining(x,p,cat||placeType(x,ev)))continue;
  if(x.known!==true||x.closed===true||x.chain===true&&!branch)continue;
  if(!x.placesVerified&&hasConflictingBranch(name,branch))continue;
  if([name,localName,localArea,branch].some(v=>v.length>160||/https?:|[<>]/i.test(v)))continue;
  if(![name,localName,localArea].every(v=>diningName(v)&&!/(^상호명$|실제 상호명|현지어 원문|^도시$|^지역$|미정|불명|확인 필요|unknown|^null$|^없음$|^n\/a$)/i.test(v)))continue;
  // An official name may use any script, including Latin lettering or digits.
  if(!/[\p{L}\p{N}]/u.test(localName)||!/\p{L}/u.test(localArea))continue;
  if(p.mode!=='domestic'&&!x.placesVerified&&!/\p{L}/u.test((localName+' '+localArea).replace(/\p{Script=Hangul}/gu,'')))continue;
  const item={name,localName,localArea,branch,areaKo:koWords(x.areaKo).slice(0,40),tag:x.tag,known:true,flags:x.flags,chain:!!x.chain};
  if(x.placesVerified)item.placesVerified=true;
  if(typeof x.lat==='number'&&typeof x.lng==='number'){item.lat=x.lat;item.lng=x.lng}
  if(typeof x.groundedMapsUri==='string'&&/^https:\/\//i.test(x.groundedMapsUri)){
   item.groundedMapsUri=x.groundedMapsUri.slice(0,512);
   item.groundedMapsTitle=placeText(x.groundedMapsTitle).slice(0,140);
   item.groundedMapsPlaceId=typeof x.groundedMapsPlaceId==='string'?x.groundedMapsPlaceId.slice(0,160):'';
   if(x.dbPrimaryType)item.dbPrimaryType=String(x.dbPrimaryType).slice(0,40);
   if(typeof x.dbSource==='string'&&x.dbSource)item.dbSource=x.dbSource.slice(0,20);
   item.groundedVerified=true;
  }
  for(const k of ['desc','tip','check'])if(typeof x[k]==='string'&&!/블루리본|미쉐린|미슐랭|평점|리뷰\s*\d|인증|영업시간|영업 중|영업중/.test(x[k]))item[k]=x[k];
  const details=placeInformation(x);
  if(details.location)item.areaKo=koWords(details.location).slice(0,40);
  if(details.distance)item.distance=details.distance;
  if(details.hours)item.hours=details.hours;
  if(p.mode!=='domestic'){
   if(x.samePlace===false||x.categoryMatch===false)continue;
   if(/다른 지점|상호 불일치|위치 불명|존재 불확실|폐업 확정/.test(x.check||''))continue;
   if(Object.hasOwn(x,'commonKo')){
    item.commonKo=/[가-힣]/.test(placeText(x.commonKo))?placeText(x.commonKo):'';
    item.englishName=placeText(x.englishName);
    item.nameChecked=true;
    item.name=cardTitle(item);
   }
   // 해외 여행 카드는 별점·리뷰 수를 표시하지 않으므로 저장하지 않습니다.
  }else Object.assign(item,domesticPlaceFacts(x));
  if(!item.placesVerified&&!commonTitle(item))continue;
  if(placeText(x.cuisine))item.cuisine=x.cuisine.trim().slice(0,14);
  
  item.mapQuery=placeQuery(item);
  if(overlapsSpot(item,existing)||overlapsSpot(item,picked))continue;
  picked.push(item);
 }
 return picked;
}
function searchSpotLinks(item,area,dom){
 if(savedMap(item))return savedMap(item);
 const q=koreanSearch(item,area);if(!q)return '';
 const u=buildMapUrls(q);
 return '<div class="spotLinks"><a href="'+escapeHtml(dom?u.naverSearch:u.search)+'" target="_blank" rel="noopener noreferrer">지도에서 확인 ↗</a></div>';
}
function spotAction(item,raw,group,a,b){
 const index=raw.findIndex(x=>x.name===item.name&&x.localName===item.localName&&x.mapQuery===item.mapQuery);
 if(index<0)return '';
 const assignBtn=group==='hub'
  ?'<button class="swapPlace place-schedule-inline" type="button" data-a="'+a+'" data-b="'+escapeHtml(b)+'" data-index="'+index+'" onclick="openAssignPlaceModal(this)">일정에 넣기</button>'
  :'';
 return '<div class="place-actions-row">'+assignBtn+'<button class="swapPlace" type="button" data-group="'+group+'" data-a="'+a+'" data-b="'+b+'" data-index="'+index+'" data-name="'+escapeHtml(item.name)+'" onclick="replaceSpot(this)">다른 장소로 교체</button><button class="swapPlace place-delete" type="button" onclick="removeSpot(this)">삭제</button></div>';
}

let assignPlaceCtx = null;

function openAssignPlaceModal(btn){
 if(!mayEditGuide()||working)return;
 const rec=getCurrentTripRecord();
 if(!rec?.data?.timelineDays?.length){showToast('추가할 일정이 없습니다.',true);return}
 const a=Number(btn.dataset.a),b=btn.dataset.b,index=Number(btn.dataset.index);
 const hubs=visibleHubs(rec.data);
 const hub=hubs[a];
 const list=hub?normalizeHubCategories(hub)[b]:null;
 const item=list?.[index];
 if(!item){showToast('장소 정보를 찾지 못했습니다. 화면을 새로고침해 주세요.',true);return}
 const defaultDay=Math.max(0,Math.min(currentDayIndex||0,rec.data.timelineDays.length-1));
 assignPlaceCtx={tripId:rec.id,hubIdx:a,catKey:b,itemIdx:index,item:editClone(item),dayIdx:defaultDay};
 const dlg=document.getElementById('assign-place-dialog');
 if(!dlg)return;
 renderAssignPlaceModal();
 if(!dlg.open)dlg.showModal();
}

function closeAssignPlaceModal(){
 const dlg=document.getElementById('assign-place-dialog');
 if(dlg?.open)dlg.close();
 assignPlaceCtx=null;
}

function selectAssignPlaceDay(dayIdx){
 if(!assignPlaceCtx)return;
 assignPlaceCtx.dayIdx=dayIdx;
 renderAssignPlaceModal();
}

function renderAssignPlaceModal(){
 if(!assignPlaceCtx)return;
 const rec=getCurrentTripRecord();
 if(!rec||rec.id!==assignPlaceCtx.tripId){closeAssignPlaceModal();return}
 const days=rec.data?.timelineDays||[];
 const catMeta=placeCategory(assignPlaceCtx.catKey);
 const chipEl=document.getElementById('ap-place-chip');
 if(chipEl){
  chipEl.innerHTML=`<span>${catMeta.icon}</span><span>${escapeHtml(cardTitle(assignPlaceCtx.item)||assignPlaceCtx.item.name||'장소')}</span>`;
 }
 const tabsEl=document.getElementById('ap-day-tabs');
 if(tabsEl){
  tabsEl.innerHTML=days.map((d,idx)=>{
   const label=d.dateLabel?`Day ${d.day||idx+1} · ${d.dateLabel}`:`Day ${d.day||idx+1}`;
   const active=idx===assignPlaceCtx.dayIdx;
   return `<button type="button" role="tab" aria-selected="${active?'true':'false'}" class="ap-day-tab" onclick="selectAssignPlaceDay(${idx})">${escapeHtml(label)}</button>`;
  }).join('');
 }
 const day=days[assignPlaceCtx.dayIdx]||days[0];
 const themeEl=document.getElementById('ap-day-theme');
 if(themeEl){
  const datePart=day?.dateLabel?` (${day.dateLabel})`:'';
  themeEl.textContent=day?`Day ${day.day||assignPlaceCtx.dayIdx+1}${datePart}${day.themeTitle?' · '+day.themeTitle:''}`:'';
 }
 const listEl=document.getElementById('ap-event-list');
 if(!listEl)return;
 const events=Array.isArray(day?.events)?day.events:[];
 if(!events.length){
  listEl.innerHTML='<div class="ap-empty">이 날짜에는 아직 일정이 없습니다.<br/>일정 탭에서 일정을 먼저 추가해 주세요.</div>';
  return;
 }
 listEl.innerHTML=events.map((ev,evIdx)=>{
  const existing=Array.isArray(ev.places)?ev.places:[];
  const already=overlapsSpot(assignPlaceCtx.item,existing);
  const badge=String(ev.badge||'일정').trim();
  const timeText=String(ev.time||'시간 미정').trim();
  const statusText=already?'✓ 이미 포함됨':(existing.length?`장소 ${existing.length}곳 · ＋ 넣기`:'＋ 여기에 넣기');
  return `<button type="button" class="ap-event-card${already?' is-added':''}" onclick="assignHubPlaceToEvent(${assignPlaceCtx.dayIdx},${evIdx})">
   <div class="ap-event-top">
    <div class="ap-event-meta">
     <span class="ap-event-time">${escapeHtml(timeText)}</span>
     <span class="ap-event-badge">${escapeHtml(badge)}</span>
    </div>
    <span class="ap-event-status">${escapeHtml(statusText)}</span>
   </div>
   <div class="ap-event-title">${escapeHtml(ev.title||'제목 없는 일정')}</div>
  </button>`;
 }).join('');
}

async function assignHubPlaceToEvent(dayIdx,evIdx){
 if(!assignPlaceCtx||working||!mayEditGuide())return;
 const rec=getCurrentTripRecord();
 if(!rec||rec.id!==assignPlaceCtx.tripId){closeAssignPlaceModal();return}
 const day=rec.data?.timelineDays?.[dayIdx];
 const targetEv=day?.events?.[evIdx];
 if(!targetEv){showToast('선택한 일정을 찾지 못했습니다.',true);return}
 if(overlapsSpot(assignPlaceCtx.item,targetEv.places||[])){
  showToast('이미 이 일정에 들어가 있는 장소예요.');
  return;
 }
 working=true;
 try{
  const after=editClone(rec.data);
  const evAfter=after.timelineDays[dayIdx].events[evIdx];
  evAfter.places=Array.isArray(evAfter.places)?evAfter.places:[];
  const placeCopy=editClone(assignPlaceCtx.item);
  if(assignPlaceCtx.catKey)placeCopy.tag=assignPlaceCtx.catKey;
  evAfter.places.push(placeCopy);
  await saveSpot(rec,{group:'day'},null,after);
  if(currentTripId===rec.id){
   currentTripData=getCurrentTripRecord().data;
   renderDaySelectorAndTimeline();
  }
  const pName=cardTitle(placeCopy)||placeCopy.name||'장소';
  const dNum=day.day||dayIdx+1;
  closeAssignPlaceModal();
  showToast(`✅ '${pName}'을(를) Day ${dNum} · ${targetEv.title}에 넣었어요!`);
 }catch(err){
  showToast(wizardError(err),true);
 }finally{
  working=false;
 }
}
