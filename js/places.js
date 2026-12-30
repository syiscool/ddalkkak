function spotList(data,ref){
 if(ref.group==='day')return data.timelineDays[ref.a]?.events?.[ref.b]?.places;
 const h=visibleHubs(data)[ref.a];
 return h?normalizeHubCategories(h)[ref.b]:null;
}
function spotPreview(ui,old,choice,dom,more){
 const pending=ui.ask('이 장소로 교체할까요?',old.name+' 대신 아래 후보를 추천 목록에 넣습니다. 지도에서 상호와 지점을 확인하세요.',[['ok','이 장소로 교체'],...(more?[['skip','다음 후보 보기']]:[]),['cancel','취소']]);
 const card=document.createElement('div');card.className='spotPreview';
 card.innerHTML=placeTitleHtml(choice)+renderRatingBadgeHtml(choice,dom)+'<p>'+escapeHtml(choice.desc||'')+'</p>'+renderPlaceVerifyBadgeHtml(choice)+searchSpotLinks(choice,'',dom);
 document.querySelector('#updateProgress [role=status]').append(card);
 return pending;
}
function mapDetails(value){
 try{
  const raw=String(value||'').match(/https:\/\/[^\s<>"']+/i)?.[0];if(!raw)return null;
  const url=new URL(raw),h=url.hostname,path=url.pathname;
  if(url.username||url.password||url.port||!path.slice(1)&&!url.search)return null;
  const google=h==='maps.app.goo.gl'||(h==='goo.gl'&&path.startsWith('/maps/'))||/^(maps\.|www\.)?google\.(com|co\.kr|co\.jp)$/.test(h)&&(h.startsWith('maps.')||/^\/maps(\/|$)/.test(path))||h==='share.google';
  if(!google&&!['naver.me','map.naver.com','m.map.naver.com','place.naver.com','m.place.naver.com','pcmap.place.naver.com'].includes(h))return null;
  let title=path.match(/\/(?:place|search)\/([^/]+)/)?.[1];
  try{title=title?decodeURIComponent(title.replace(/\+/g,' ')):url.searchParams.get('query')||url.searchParams.get('q')||''}catch{title=''}
  if(/^[\d., @-]+$/.test(title)||/[<>]/.test(title))title='';
  return {href:url.href,title:title.slice(0,100),brand:google?'구글':'네이버'};
 }catch{return null}
}
function savedMap(x){
 const map=mapDetails(x.mapLink);
 return map?'<a class="swapPlace" target="_blank" rel="noopener noreferrer" href="'+escapeHtml(map.href)+'">'+map.brand+' 지도 링크 열기 ↗</a>':'';
}
function directSpot(ui,old,p){
 const pending=ui.ask('확인한 장소 입력','지도 링크만 붙여넣거나, 상호명과 위치를 입력하세요.',[['ok','입력 내용 확인',true],['cancel','취소']]);
 const card=document.createElement('div');card.className='spotPreview';
 card.innerHTML='<label>구글 지도 또는 네이버 지도 링크<input maxlength="4096" placeholder="공유한 링크 붙여넣기"></label><small role="status"></small><label>상호명과 지점명<input maxlength="100" placeholder="지도에 표시된 이름"></label><label>지역 또는 주소<input maxlength="140" placeholder="'+(p.mode==='domestic'?'예: 강릉시 교동':'예: 후쿠오카시 텐진')+'"></label>';
 document.querySelector('#updateProgress [role=status]').append(card);
 const [url,name,area]=card.querySelectorAll('input'),save=document.querySelector('#updateProgress section button');
 let map;url.focus();
 url.oninput=name.oninput=area.oninput=()=>{
  map=mapDetails(url.value);
  name.placeholder=map?.title||'지도에 표시된 이름';
  card.querySelector('small').textContent=map?map.brand+' 링크를 사용해요. '+(map.title?'':'이름을 함께 쓰면 목록에서 찾기 쉬워요.'):url.value.trim()?'구글·네이버 지도 공유 링크를 확인해 주세요.':'';
  save.disabled=url.value.trim()?!map:!diningName(name.value)||!diningName(area.value);
 };url.oninput();
 return pending.then(k=>{
  if(k!=='ok'||save.disabled)return null;
  const label=name.value.trim()||map?.title;
  return {name:label||map.brand+' 지도 장소 '+Date.now().toString(36).slice(-5),localName:label||'',localArea:area.value.trim(),mapLink:map?.href||'',linkOnly:!label,tag:old.tag,manualPlace:true};
 });
}
async function removeSpot(button){
 if(!mayEditGuide())return;
 if(working)return;
 const rec=getCurrentTripRecord(),ref={...button.previousElementSibling.dataset};
 if(!rec)return;
 const old=spotList(rec.data,ref)?.[ref.index];if(!old||old.name!==ref.name)return showToast('목록이 변경됐어요. 다시 열어 주세요.',true);
 const ui=wizardProgress();working=true;
 try{
  if(await ui.ask(old.name+' 삭제할까요?','이 추천 목록에서만 지웁니다. 일정과 찜, 예약은 유지돼요.'+(liveRead(LIVE_ROOMS)[rec.id]?' 공유 참여자에게도 반영돼요.':''),[['no','취소'],['yes','삭제']])!=='yes')return;
  ui.show('삭제하고 있어요','잠시만 기다려 주세요.');
  await saveSpot(rec,ref,null);
  if(currentTripId===rec.id){currentTripData=getCurrentTripRecord().data;if(ref.group==='day')renderDaySelectorAndTimeline();else renderFoodHubTab()}
  showToast('추천 목록에서 삭제했어요.');
 }catch(err){await ui.ask('삭제하지 못했어요',wizardError(err),[['ok','확인']],err.diagnostic)}
 finally{working=false;ui.close()}
}
function fixedMeal(ev){
 const s=[ev.badge,ev.title,ev.desc,ev.description].filter(Boolean).join(' ');
 if(/불포함|미포함|조식 제외|예약 전|예약 예정|자유식/.test(s))return false;
 return !!(ev.mealIncluded===true||ev.mealReserved===true||/기내식|가이세키|카이세키|(?:료칸|호텔|숙소|리조트|펜션).{0,16}(?:조식|아침 식사|석식)|(?:조식|석식).{0,10}(?:포함|체크아웃|호텔|료칸|숙소)|(?:식사|중식|점심|저녁).{0,5}포함|(?:식당|맛집|레스토랑|식사|점심|저녁).{0,14}예약(?:\s*완료|\s*확정|$)|예약(?:한|된| 완료).{0,14}(?:식당|식사|레스토랑)/.test(s));
}
function placeText(v){
 return typeof v==='string'&&v.length<=160&&!/[<>]|https?:|^(?:null|unknown|미상|없음|불명|확인 필요)$/i.test(v.trim())?v.trim():'';
}
function officialTitle(x){
 const raw=placeText(x.name);
 return placeText(x.localName)||raw.match(/[（(]([^()（）]*[\p{L}\p{N}][^()（）]*)[)）]/u)?.[1]?.trim()||'';
}
function koWords(value){
 const raw=placeText(value).normalize('NFC');
 const strip=v=>v.replace(/[^가-힣0-9]+/g,' ').trim();
 const main=strip(raw.replace(/[（(][^()（）]*[）)]/g,' '));
 const result=/[가-힣]/.test(main)?main:strip(raw);
 return /[가-힣]/.test(result)?result:'';
}
function commonTitle(x){
 return koWords(x.commonKo)||koWords(x.name)||koWords(x.localName);
}
function cardTitle(x){
 const title=commonTitle(x);
 if(!title)return x.name||officialTitle(x);
 const bKo=koWords(x.branch);
 if(bKo&&branchSuffixTokens(title).length>0&&!diningName(title).includes(diningName(bKo)))return title;
 return joinPlaceWords(title,bKo);
}
function joinPlaceWords(...parts){
 const out=[];
 for(const v of parts.map(placeText).filter(Boolean)){
  const k=diningName(v);
  if(k&&!out.some(w=>diningName(w).includes(k)))out.push(v);
 }
 return out.join(' ');
}
function mapSearch(x,dom,area=''){return koreanSearch(x,area)}
function koreanSearch(x,area=''){
 const name=commonTitle(x)||(x.placesVerified?placeText(x.name):'');
 if(!name)return '';
 const title=joinPlaceWords(name,koWords(x.branch));
 const city=koWords(x.areaKo)||koWords(area)||koWords(x.localArea).split(' ').filter(w=>w&&!/^(일본|미국|독일|영국|프랑스|대한민국|한국|인근|주변|근처|중심가|권역)$/.test(w)).slice(0,2).pop()||'';
 return city&&!diningName(title).includes(diningName(city))?city+' '+title:title;
}
function selectDay(items,p,ev){
 const counts={food:2,cafe:2};
 return candidatePlaces(items,p,null,ev).filter(x=>{
  const type=placeType(x,ev);
  if(!Object.hasOwn(counts,type))return true;
  if(fixedMeal(ev))return false;
  return counts[type]-- > 0;
 });
}
async function saveSpot(rec,ref,choice,bulk=null){
 if(!mayEditGuide(rec.id))throw Error('편집자 권한이 필요합니다.');
 const live=isSampleTripId(rec.id)?null:liveRead(LIVE_ROOMS)[rec.id];
 const latest=isSampleTripId(rec.id)?samplePreviewRecord:getSavedTrips().find(t=>t.id===rec.id);
 const field=ref.group==='day'?'timelineDays':'hubPlacesData';
 const before=rec.data[field];
 if(!latest||!liveEqual(latest.data[field],before))throw Error('그동안 목록이 변경됐습니다. 다시 열어 주세요.');
 const after=bulk||editClone(rec.data);
 if(!bulk){
 let list;
 if(ref.group==='hub'){
  after.hubPlacesData=visibleHubs(after);
  list=after.hubPlacesData[ref.a].categories[ref.b];
 }else list=spotList(after,ref);
 if(choice===null)list.splice(+ref.index,1);else list[ref.index]=choice;
 }else if(!liveEqual(latest.wishlist,rec.wishlist)||!liveEqual(latest.bookings,rec.bookings))throw Error("찜이나 예약이 변경됐어요. 다시 열어 주세요.");
 const base=editProjection(rec.data),next=editProjection(after);
 if(!liveEqual(editProjection(latest.data),base))throw Error('가족이 여행을 변경했어요. 최신 여행을 확인해 주세요.');
 if(live)await editCommit(rec.id,base,next);
 else{latest.data=editApply(latest.data,next);upsertTrip(latest)}
}
async function replaceSpot(button){return withTrialWork(()=>replaceSpotUnlocked(button))}
async function replaceSpotUnlocked(button){
 if(!mayEditGuide())return;
 if(working)return;
 const rec=getCurrentTripRecord(),ref={...button.dataset};
 if(!rec)return;
 const items=spotList(rec.data,ref),old=items?.[ref.index];
 if(!old||old.name!==ref.name){showToast('목록이 변경되었습니다. 다시 열어 주세요.',true);return}
 const p=placeProfile(rec.data),day=ref.group==='day'?rec.data.timelineDays[ref.a]:null;
 const ev=day?.events[ref.b],cat=ev?placeType(old,ev):ref.b;
 const key=customCategoryKey(cat)?'':await guideActionKey('edit',rec.id),trial=guideUsesTrial(key),quota=trial?trialQuota():null;
 const ui=wizardProgress(p);working=true;
 try{
  const actions=[['direct','직접 입력'],['cancel','취소']];
  const isSample=isSampleTripId(rec.id);
  if(!isSample&&!customCategoryKey(cat)&&key&&(!trial||quota.count<TRIAL_LIMIT))actions.unshift(['ai','AI로 다른 장소 찾기']);
  const mode=await ui.ask(old.name+' 교체','이 추천 카드 한 곳만 바뀝니다. 일정 제목, 지도 경유지, 찜, 예약은 유지됩니다. '+(isSample?'체험 예시 모드에서는 직접 입력으로만 교체해 볼 수 있어요. ':(liveRead(LIVE_ROOMS)[rec.id]?'공유 참여자에게도 반영됩니다. ':'')+(customCategoryKey(cat)?'직접 추가한 분류는 AI 추천 없이 관리합니다.':trial?(quota.count>=TRIAL_LIMIT?TRIAL_LIMIT_MESSAGE:'AI 교체 저장 시 체험 1회 차감.'):key?(canUseDomesticDb(key,p.mode)?'카카오맵과 한국관광공사에서 새 후보를 찾습니다.':canUsePlacesDb(key,p.mode)?'구글 지도에서 새 후보를 찾습니다.':'AI 추천으로 새 후보를 찾습니다.'):'AI 추천은 키 등록 후 가능합니다.')),actions);
  if(mode==='cancel')return;
  let list=[];
  if(mode==='direct'){
   const x=await directSpot(ui,old,p);if(!x)return;
   x.mapQuery=placeQuery(x);
   if((x.mapLink&&items.some((v,i)=>i!==+ref.index&&v.mapLink===x.mapLink))||overlapsSpot(x,items.filter((_,i)=>i!==+ref.index)))throw Error('이미 목록에 있는 장소입니다.');
   list=[x];
  }else{
   if(isProxyMode()&&!proxyStatus.loaded)await refreshProxyStatus();
   if(isProxyKey(key)&&!(await ensureProxyReadyForAction('place',p.mode)))return;
   ui.show('다른 장소를 찾고 있습니다','원래 장소는 교체를 확정할 때까지 유지됩니다.');
   const excluded=ev&&['food','cafe'].includes(cat)
    ?rec.data.timelineDays.flatMap(d=>d.events.flatMap(event=>event.places||[])):items;
   const areaLabel=ev?(ev.basePoint||ev.areaName||day.themeTitle):visibleHubs(rec.data)[ref.a].basePoint||visibleHubs(rec.data)[ref.a].hubName;
   const strictDomesticDb=canUseDomesticDb(key,p.mode);
   const strictOverseasDb=!strictDomesticDb&&canUsePlacesDb(key,p.mode);
   const slotMeta=ev?(typeof resolveSlotCuisineMeta==='function'?resolveSlotCuisineMeta(rec.data,Number(ref.a)||0,ev,p):{cuisine:resolveSlotMustCuisine(rec.data,Number(ref.a)||0,ev,p),strict:true}):{cuisine:'',strict:false};
   const slotMust=slotMeta.strict&&cat===(resolveCuisineDef(slotMeta.cuisine)?.isCafe?'cafe':'food')?slotMeta.cuisine:'';
   const prefTerms=cat==='food'?preferredFoodTerms(p):[];
   if(strictDomesticDb){
    const qLoc=buildPlacesLocationQuery(p.destination,areaLabel);
    const fKws=cat==='food'?(slotMust?[slotMust]:prefTerms):[];
    const styleInfo=resolveDiningStyles(p);
    const repCoords=findCoordsForLocation(rec.data,areaLabel,day);
    const dbRes=await fetchDomesticDbBatch([{key:'rep',location:qLoc,destination:p.destination,categories:[cat],foodKeywords:fKws,cafeKeywords:cat==='cafe'&&slotMust?[slotMust]:[],diningStyles:styleInfo.styles,strictFoodOnly:!!slotMust,...(repCoords?{lat:repCoords.lat,lng:repCoords.lng}:{})}]);
    if(dbRes.ok){
     const existingIds=new Set(excluded.map(x=>x?.groundedMapsPlaceId).filter(Boolean));
     const rawDb=(dbRes.results?.rep||[]).filter(x=>x&&!existingIds.has(x.id)&&!overlapsSpot({name:x.name,localName:x.name},excluded)&&!excludedDining(x,p,cat));
     const {catalog,byPid}=compactDbCatalog(rawDb,22);
     if(catalog.length){
      const curatePrompt='아래 [국내 실재 장소 DB]에 있는 pid 중에서만 기존 장소('+old.name+')와 겹치지 않는 같은 업종('+cat+')의 대체 후보 최대 2곳을 골라 JSON {"items":[{"pid":"P0","name":"DB 상호명 그대로","areaKo":"구·동 또는 지역명","cuisine":"음식 종류","desc":"한 문장 소개","tip":"짧은 팁","distance":"차량 약 10분","flags":[]}]}만 출력하라. '+(slotMust?'반드시 '+slotMust+'에 해당하는 매장만 선택하라. ':'')+'제외 음식은 무조건 제외하고 선호 음식은 참고하되 메뉴 다양성과 상위 rank를 함께 고려하라. DB에 없는 장소·지점명 절대 생성 금지, 별점·리뷰·영업시간 작성 금지. 조건 '+JSON.stringify({여행지:p.destination,지역:areaLabel,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid,...(slotMust?{mustCuisine:slotMust}:{})})+' [국내 실재 장소 DB] '+JSON.stringify(catalog);
      const parsed=await curateDbPlacesJson(key,curatePrompt,ui,p.mode);
      const hydrated=(Array.isArray(parsed?.items)?parsed.items:[]).map(pk=>hydrateDbPickedPlace(pk,byPid,cat)).filter(Boolean);
      list=candidatePlaces(hydrated,p,cat,ev,excluded).slice(0,2);
     }
    }
   }else if(strictOverseasDb){
    const qLoc=buildPlacesLocationQuery(p.destination,areaLabel);
    const repCoords=findCoordsForLocation(rec.data,areaLabel,day);
    const childSafe=!!(p.guests?.infant>0||p.guests?.child>0||/영유아\s*[1-9]|아동\s*[1-9]/.test(p.guestText||'')||/아이와/.test(p.themes||''));
    const avoidTypes=getAvoidGoogleTypes(p.foodAvoid,childSafe);
    const styleInfo=resolveDiningStyles(p);
    const repQ=slotMust
     ?buildOverseasCuisineQuery('rep',qLoc,repCoords,slotMust,avoidTypes,cat==='cafe',styleInfo.styles,true)
     :(cat==='food'&&prefTerms.length)
      ?buildOverseasCuisineQuery('rep',qLoc,repCoords,prefTerms[0],avoidTypes,false,styleInfo.styles)
      :buildOverseasGeneralQuery('rep',qLoc,repCoords,cat,avoidTypes,16,styleInfo.styles);
    const dbRes=await fetchPlacesDbBatch([repQ]);
    if(dbRes.ok){
     const existingIds=new Set(excluded.map(x=>x?.groundedMapsPlaceId).filter(Boolean));
     const rawDb=(dbRes.results?.rep||[]).filter(x=>x&&!existingIds.has(x.id)&&!overlapsSpot({name:x.name,localName:x.name},excluded)&&!excludedDining(x,p,cat));
     const {catalog,byPid}=compactDbCatalog(rawDb,20);
     if(catalog.length){
      const curatePrompt='아래 [실제 장소 DB]에 있는 pid 중에서만 기존 장소('+old.name+')와 겹치지 않는 같은 업종('+cat+')의 대체 후보 최대 2곳을 골라 JSON {"items":[{"pid":"P0","name":"자연스러운 한글명","areaKo":"한글 동네명","cuisine":"요리 종류","desc":"한 문장 소개","tip":"짧은 팁","distance":"도보 약 5분","flags":[]}]}만 출력하라. '+(slotMust?'반드시 '+slotMust+'에 해당하는 매장만 선택하라. ':'')+'제외 음식은 무조건 제외하고 선호 음식과 상위 인기도(rank 작은 숫자)를 우선하라. DB에 없는 장소 절대 생성 금지, 별점·리뷰·영업시간 작성 금지. 조건 '+JSON.stringify({여행지:p.destination,지역:areaLabel,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid,...(slotMust?{mustCuisine:slotMust}:{})})+' [실제 장소 DB] '+JSON.stringify(catalog);
      const parsed=await curateDbPlacesJson(key,curatePrompt,ui,p.mode);
      const hydrated=(Array.isArray(parsed?.items)?parsed.items:[]).map(pk=>hydrateDbPickedPlace(pk,byPid,cat)).filter(Boolean);
      list=candidatePlaces(hydrated,p,cat,ev,excluded).slice(0,2);
     }
    }
   }
   if(!list.length&&!strictOverseasDb&&p.mode!=='domestic')throw Error(unavailablePlacesMessage());
   if(!list.length&&!strictDomesticDb&&p.mode==='domestic'){
    const context={category:cat,day:day?.dateLabel,time:ev?.time,area:ev?(ev.areaName||day.themeTitle):visibleHubs(rec.data)[ref.a].hubName,point:ev?.basePoint||(!ev?visibleHubs(rec.data)[ref.a].basePoint:''),route:ev?.transit?.route};
    const raw=await callSelectedAiApi(selectedProvider,key,placeRules(p)+' 같은 지역, 같은 업종의 다른 후보 최대 2곳. 확신 없으면 빈 배열. JSON {"items":[]}만 응답. 조건 '+JSON.stringify(context),'items',p.mode);
    list=candidatePlaces(extractJsonFromText(raw,'items')?.items,p,cat,ev,excluded).slice(0,2);
   }
   list.forEach(x=>x.tag=old.tag||cat);
  }
  if(!list.length){await ui.ask('교체할 후보가 없습니다','상호와 위치를 특정할 수 있는 새 후보가 없어 기존 장소를 유지했습니다.',[['close','닫기']]);return}
  for(const [idx,choice] of list.entries()){
   const result=await spotPreview(ui,old,choice,p.mode==='domestic',idx+1<list.length);
   if(result==='cancel')return;
   if(result==='skip')continue;
   ui.show('추천 장소를 저장하고 있어요','잠시만 기다려 주세요.');
   await saveSpot(rec,ref,choice);
   if(mode==='ai'&&trial){recordTrialUse(quota)}
   if(currentTripId===rec.id){
    currentTripData=getCurrentTripRecord().data;
    if(ev)renderDaySelectorAndTimeline();else renderFoodHubTab();
   }
   showToast('추천 장소를 교체했습니다.');return;
  }
 }catch(err){await ui.ask('교체를 완료하지 못했습니다',wizardError(err),[['ok','확인']],err.diagnostic)}
 finally{working=false;ui.close()}
}
// Ratings are model-supplied hints, never live map results.
const placeLimits={food:[4.2,200,4,50],cafe:[4.2,100,4,30],bar:[4.2,100,4,30],shopping:[4,100,3.8,50],nature:[4.3,100,4,30],activity:[4.2,50,4,20],indoor:[4.2,50,4,20]};
function placeProfile(data){
 const p=data.planInput||{};
 return {...p,mode:p.mode||(isCurrentTripDomestic()?'domestic':'international'),guestText:p.guestText||data.tripMeta?.travelers||'',destination:p.destination||data.tripMeta?.title};
}
function placeRules(p){
 const domestic=p.mode==='domestic';
 const groundingLead=isProxyMode()
  ?(domestic
   ?'[실시간 검색 검증 필수] Google 검색 도구로 실제 영업 중인 매장·정확한 지점명을 확인한 뒤 응답하라. 확인되지 않은 장소나 지점명은 절대 지어내지 말고 제외할 것. '
   :'[Google Maps 실재 검증 필수] 반드시 Google Maps 도구로 조회된 실제 영업 장소만 반환하라. localName에는 Google Maps 도구에 표시된 공식 상호명을 한 글자도 바꾸지 말고 그대로 복사하라. Google Maps 도구 결과에 없는 장소(기억으로 추측한 이름)는 절대 포함하지 말고, 확실한 곳이 적으면 적게 또는 빈 배열로 반환할 것. ')
  :'';
 return groundingLead+'정확한 지점명과 실재·영업 여부가 100% 확실한 곳만 known:true. 불확실하거나 브랜드명과 지역·공항·역명을 임의로 조합해 지점명을 지어내는 행위 절대 금지(확실한 곳이 없으면 빈 배열 반환). 한글 통용명 name(지점명 중복 금지), 한글 지역 areaKo, 공식 상호 localName, 현지 주소 localArea 필수. 체인은 실제 지점이 확실할 때만 chain:true와 단일 지점명 branch(name에 이미 지점명이 있으면 다른 지점명 기재 금지). 음식 제한·알레르기·연령·이동 고려. 영유아는 카운터 전용·흡연·노키즈 제외. 위험시 flags(noKids,smokingOnly,counterOnly,noStroller,ageLimit,unsafe,closed,stairs,noParking,smallGroup,longWait). 평점 우선, 리뷰 수·동선 순. 장소별 가격·비용·결제수단은 작성하지 않는다. 인증 추측 금지. areaKo는 실제 동네·역·거리 위치만, distance는 기준점에서 도보/대중교통/차량으로 이동하는 소요시간(예: 도보 약 5분), hours는 아는 영업시간만. 모르는 소요시간·영업시간은 생략, 추측 금지. '+(domestic?'국내 카카오맵 4.0 이상 우선(식당 리뷰 100개+, 카페 50개+ 우대). 네이버 방문자 다수 리뷰, 블루리본·미쉐린은 보조 기준. 해당 지점에 대해 아는 평가만 별도 필드로 기재: kakaoRating(1~5 숫자), kakaoReviewCount, naverVisitorReviewCount(각 정수), blueRibbonYear(수록 연도 정수; 연도만 모르면 blueRibbonListed:true), michelinStars(1~3 정수), michelinBibGourmand 또는 michelinSelected(true). 모르는 필드는 생략. 구글 평점·네이버 별점·추정 연도/인증은 금지.':'국외 장소의 별점(rating)과 리뷰 수(reviewCount)는 작성하지 말고 생략하라.')+' 조건 '+JSON.stringify({여행지:p.destination,기간:[p.startDate,p.endDate],인원:p.guestText,테마:p.themes,교통:p.transports,선호:p.foodLike,제외:p.foodAvoid});
}
function placeType(x,ev={}){
 const s=x.tag||x.type||ev.badge||'';
 if(Object.hasOwn(placeLimits,s)||customCategoryKey(s))return s;
 if(cafePattern.test(s))return 'cafe';
 if(/박물관|실내|미술관|전시/.test(s)&&!/바\s*·|펍|야간/.test(s))return 'indoor';
 if(/바$|^바[\s·]|야간|펍/.test(s))return 'bar';
 if(/명소|자연|공원|관광|전망/.test(s))return 'nature';
 if(/쇼핑|시장|기념품/.test(s))return 'shopping';
 if(/액티비티|체험/.test(s))return 'activity';
 return /음식점/i.test(s)||mealPattern.test(s+' '+ev.title)?'food':'activity';
}
function placeScore(x){
 const m=String(x.rating||x.googleRating||x.google_rating||x.googleMapsRating||'').trim().replace(/^(?:Google Maps|Google 지도|구글 지도|구글 평점|★)\s*[:：]?\s*/i,'').replace(/점$/,'').replace(/([0-5]),(\d)$/, '$1.$2').replace(/\s*\/\s*5$/, '').match(/^(?:(?:구글|카카오(?:맵)?|Google|⭐)\s*)?([0-5](?:\.\d+)?)\s*(?:\(([\d.,]+)(k?)\))?$/i);
 const score=m&&+m[1]<=5?+m[1]:0;
 const raw=x.reviewCount??x.userRatingCount??x.user_ratings_total??x.googleReviewCount;
 const count=typeof raw==='number'?raw:typeof raw==='string'&&/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw.trim())?Number(raw.replaceAll(',','')):raw==null&&m?.[2]?Number(m[2].replaceAll(',',''))*(m[3]?1000:1):0;
 return [score,Number.isSafeInteger(count)&&count>0?count:0];
}
// Domestic evaluations have explicit sources. Never reinterpret an old Google or unlabeled score as Kakao.
function domesticPlaceFacts(x){
 const facts={};
 const score=v=>{
  if(typeof v!=='number'&&typeof v!=='string')return 0;
  const s=String(v).trim().match(/^([1-4](?:\.\d+)?|5(?:\.0+)?)\s*점?$/);
  return s?+s[1]:0;
 };
 const count=v=>{
  if(typeof v!=='number'&&typeof v!=='string')return 0;
  const s=String(v).trim();
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s))return 0;
  const n=Number(s.replaceAll(',',''));
  return Number.isSafeInteger(n)&&n>0?n:0;
 };
 const year=v=>{
  const n=count(v);
  return n>=2000&&n<=new Date().getFullYear()+1?n:0;
 };
 const stars=v=>[1,2,3].includes(count(v))?count(v):0;
 const set=(k,v)=>{if(v)facts[k]=v};
 set('kakaoRating',score(x.kakaoRating));
 set('kakaoReviewCount',count(x.kakaoReviewCount));
 set('naverVisitorReviewCount',count(x.naverVisitorReviewCount));
 if(facts.kakaoReviewCount&&x.kakaoReviewsAtLeast===true)facts.kakaoReviewsAtLeast=true;
 if(facts.naverVisitorReviewCount&&x.naverReviewsAtLeast===true)facts.naverReviewsAtLeast=true;
 set('blueRibbonYear',year(x.blueRibbonYear));
 set('blueRibbonListed',x.blueRibbonListed===true);
 set('michelinStars',stars(x.michelinStars));
 set('michelinBibGourmand',x.michelinBibGourmand===true);
 set('michelinSelected',x.michelinSelected===true);
 // Older guidebooks may have one human-readable rating string containing the source.
 const legacy=typeof x.rating==='string'&&x.rating.length<300?x.rating:'';
 for(const piece of legacy.split(/[·|;\n]/)){
  const s=piece.replace(/^[\s\p{S}⭐🎀🏅🗺️]+/u,'').trim();
  let m=s.match(/^카카오(?:맵)?\s*(?:별점|평점)?\s*[:：]?\s*([1-5](?:\.\d+)?)\s*점?(?:\s*\(\s*([\d,]+)(\+)?\s*(?:개)?\s*\))?$/);
  if(m&&!facts.kakaoRating){set('kakaoRating',score(m[1]));if(!facts.kakaoReviewCount&&count(m[2])){set('kakaoReviewCount',count(m[2]));if(m[3])facts.kakaoReviewsAtLeast=true}continue}
  m=s.match(/^(카카오(?:맵)?|네이버)\s*(?:방문자\s*)?리뷰\s*[:：]?\s*([\d,]+)\s*(\+|이상)?\s*개?$/);
  if(m){const kakao=m[1].startsWith('카카오'),k=kakao?'kakaoReviewCount':'naverVisitorReviewCount';if(!facts[k]&&count(m[2])){facts[k]=count(m[2]);if(m[3])facts[kakao?'kakaoReviewsAtLeast':'naverReviewsAtLeast']=true}continue}
  m=s.match(/^(?:(\d{4})년?\s*)?블루리본(?:\s*서베이)?(?:\s*(\d{4})년?)?(?:\s*수록(?:점)?)?$/);
  if(m){if(!facts.blueRibbonYear)set('blueRibbonYear',year(m[1]||m[2]));facts.blueRibbonListed=true;continue}
  m=s.match(/^미(?:쉐린|슐랭|슐린)(?:\s*가이드)?\s*([1-3])\s*(?:스타|별|성)$/);
  if(m){if(!facts.michelinStars)set('michelinStars',stars(m[1]));continue}
  if(/^미(?:쉐린|슐랭|슐린)(?:\s*가이드)?\s*빕\s*구르망$/.test(s))facts.michelinBibGourmand=true;
  if(/^미(?:쉐린|슐랭|슐린)(?:\s*가이드)?\s*(?:셀렉티드|선정|수록)$/.test(s))facts.michelinSelected=true;
 }
 // Display only the most specific Michelin designation; a guide listing is not a star.
 if(facts.michelinStars){delete facts.michelinBibGourmand;delete facts.michelinSelected}
 else if(facts.michelinBibGourmand)delete facts.michelinSelected;
 return facts;
}
function domesticRatingEntries(x){
 const f=domesticPlaceFacts(x),out=[];
 const add=(text,kind='',stars=0)=>out.push({text,kind,stars});
 const reviews=(n,atLeast)=>n.toLocaleString('ko-KR')+'개'+(atLeast?' 이상':'');
 if(f.kakaoRating||f.kakaoReviewCount)add('카카오맵 '+(f.kakaoRating?'⭐ '+f.kakaoRating.toFixed(1)+'점':'')+(f.kakaoReviewCount?(f.kakaoRating?' · ':'')+'리뷰 '+reviews(f.kakaoReviewCount,f.kakaoReviewsAtLeast):''));
 if(f.naverVisitorReviewCount)add('네이버 방문자 리뷰 '+reviews(f.naverVisitorReviewCount,f.naverReviewsAtLeast));
 if(f.blueRibbonYear||f.blueRibbonListed)add((f.blueRibbonYear?f.blueRibbonYear+'년 ':'')+'블루리본 수록','ribbon');
 if(f.michelinStars)add('미쉐린 '+f.michelinStars+'스타','stars',f.michelinStars);
 else if(f.michelinBibGourmand)add('미쉐린 빕 구르망');
 else if(f.michelinSelected)add('미쉐린 가이드 선정');
 return out;
}

function rankPlaces(items,p,category,ev={},incoming=false){
 const dom=p.mode==='domestic',infant=p.guests?.infant>0||/영유아\s*[1-9]/.test(p.guestText);
 const child=infant||p.guests?.child>0||/아동\s*[1-9]/.test(p.guestText)||/아이와/.test(p.themes);
 const ranked=[];
 for(const x of Array.isArray(items)?items:[]){
  if(typeof x?.name!=='string'||!diningName(x.name))continue;
  const cat=category||placeType(x,ev);
  if(x.manualPlace===true||customCategoryKey(cat)){
   const facts=dom?domesticPlaceFacts(x):null;
   const [score,n]=dom?[facts.kakaoRating||0,facts.kakaoReviewCount||0]:placeScore(x);
   ranked.push({item:dom?{...x,...facts}:{...x,rating:score||null,reviewCount:n||null},score,n,preferredReviews:0,naver:facts?.naverVisitorReviewCount||0,recognition:0});
   continue;
  }
  const flags=Array.isArray(x.flags)?x.flags:[];
  const text=[x.desc,x.tip,x.check,x.hours].join(' ');
  const has=(...f)=>f.some(z=>flags.includes(z));
  if(has('closed')||/폐업 확정|영구 폐업|영업 종료 업체/.test(text))continue;
  if(child&&(has('noKids','smokingOnly','ageLimit','unsafe')||/노키즈존(?! 아님)|아동 입장 불가|흡연 전용/.test(text)))continue;
  if(infant&&(has('counterOnly','noStroller')||/(?:다찌|닷지|카운터|바)\s*석?\s*(?:전용|만|뿐)|유모차 (?:진입|입장) 불가|영유아 입장 불가/.test(text)))continue;
  const facts=dom?domesticPlaceFacts(x):null;
  const [score,n]=dom?[facts.kakaoRating||0,facts.kakaoReviewCount||0]:placeScore(x);
  const [min,limit]=dom?([ 'food','cafe'].includes(cat)?[4,cat==='food'?100:50]:[0,0]):placeLimits[cat];
  const [, ,floor=4,reviews=50]=placeLimits[cat]||[];
  if(dom&&x.ratingSource!=='manual'&&score&&score<4&&min&&incoming)continue;
  const notes=[];
  if(!dom&&!x.placesVerified&&!x.groundedVerified){
   notes.push('영업 여부는 지도에서 확인하세요');
  }
  if(infant&&['food','cafe'].includes(cat))notes.push('테이블석·아기의자 확인');
  if(/효도/.test(p.themes)&&has('stairs','steep'))notes.push('계단·경사 주의');
  if(/렌터카/.test(p.transports)&&has('noParking'))notes.push('주차 불가');
  if(/모임/.test(p.themes)&&has('smallGroup'))notes.push('단체석 확인');
  if(/힐링/.test(p.themes)&&has('longWait'))notes.push('대기 주의');
  const item=dom?{...x,...facts}:{...x,rating:score||null,reviewCount:n||null};
  const preferredReviews=n>=limit&&n>0?1:0;
  const naver=facts?.naverVisitorReviewCount||0;
  const recognition=facts&&(facts.blueRibbonYear||facts.blueRibbonListed||facts.michelinStars||facts.michelinBibGourmand||facts.michelinSelected)?1:0;
  ranked.push({item:{...item,notice:notes.join(' · ')},score,n,preferredReviews,naver,recognition});
 }
 // Rating first, then review evidence; guide awards are secondary rather than required.
 ranked.sort((a,b)=>b.score-a.score||(dom?b.preferredReviews-a.preferredReviews:0)||b.n-a.n||(dom?b.naver-a.naver||b.recognition-a.recognition:0));
 const seen=new Set();
 return ranked.filter(r=>{const k=diningName(r.item.name);if(seen.has(k))return false;seen.add(k);return true}).map(r=>r.item);
}
function placeExtras(x){
 if(x.linkOnly)return '';
 const info=[x.notice,typeof x.check==='string'?x.check:''].filter(Boolean).flatMap(t=>String(t).split(' · ')).filter(t=>!/(?:지도에서\s*평점\s*확인|평점\s*확인\s*필요|AI\s*참고값|검색\s*이름과\s*평점\s*수정)/.test(t)).join(' · ');
 return info?'<p class="place-note">'+escapeHtml(info)+'</p>':'';
}
const cafePattern=/간식|카페|커피|디저트|베이커리|다방|티타임|찻집|☕|café|cafe|coffee/i;
const mealPattern=/^food$|restaurant|음식점|식사|식당|맛집|조식|중식|석식|점심|아침밥|저녁밥|브런치|런치|디너|레스토랑|야식|라멘|스시|우동|덮밥|돈카츠|모츠나베|🍽|🍜|🍣|lunch|dinner|breakfast/i;
function diningInfo(ev){
 if(fixedMeal(ev))return {meal:false,cafe:false,food:0,coffee:0,names:new Set(),restaurants:0,cafes:0};
 const label=[ev.badge,ev.title].join(' ');
 const list=Array.isArray(ev.places)?ev.places:[];
 const meal=/^(아침|저녁)$/.test((ev.title||'').trim())||mealPattern.test(label)||/아침\s*(맛|식|메뉴|으로)|저녁\s*(맛|식|메뉴|으로)|🍴|🥢|조찬|만찬|아침 겸 점심|푸드코트|고깃집|함바그|야키니쿠|텐동|장어덮밥/.test(label)||/^(아침|저녁)$/.test((ev.badge||'').trim())||list.some(p=>mealPattern.test(p.tag));
 const cafe=meal||cafePattern.test(label)||list.some(p=>cafePattern.test(p.tag));
 const names=new Set();let food=0,coffee=0;
 for(const p of list){
  const id=diningName(p.name);if(!id||names.has(id))continue;
  names.add(id);
  if(cafePattern.test(p.tag)||(!mealPattern.test(p.tag)&&cafePattern.test(p.name)))coffee++;
  else if(mealPattern.test(p.tag)||mealPattern.test(p.name)||(meal&&(!p.tag||/추천|현지식|한식|일식|양식/.test(p.tag))))food++;
  else if(!meal&&cafe&&!p.tag)coffee++;
 }
 return {meal,cafe,names,food,coffee,restaurants:meal?Math.max(0,2-food):0,cafes:cafe?Math.max(0,(meal?1:2)-coffee):0};
}
function diningName(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')}
function diningGaps(data){
 const profile=placeProfile(data);
 return data.timelineDays.flatMap(d=>d.events||[]).filter(ev=>{
  const info=diningInfo({...ev,places:rankPlaces(ev.places,profile,null,ev)});
  return info.restaurants||info.cafes;
 });
}
function foodKind(x){
 const label=placeText(x.cuisine);
 if(label&&label.length<=14&&/[가-힣]/.test(label))return label;
 const text=[x.name,x.tag,x.desc].join(' ');
 for(const [pattern,name] of [[/스시|초밥|회전초밥/,'초밥'],[/야끼?니|야키니|불고기|삼겹|구이|스테이크/,'고기'],[/우동|라멘|소바|국수|냉면/,'면 요리'],[/해물|해산물|생선/,'해산물'],[/돈카츠|돈가스|정식|가정식/,'정식'],[/피자|파스타/,'이탈리아 요리']])if(pattern.test(text))return name;
 return '기타';
}
// Only explicit wizard input or manually registered hubs can create a sightseeing hub.
function inputHubs(p,source=[],custom=[]){
 const hubs=[];
 function add(value,stay){
  const name=placeText(value),id=diningName(name);
  if(!id||/^(ai추천|미정|없음|자동추천|미지정)$/i.test(id)||hubs.some(h=>diningName(h.hubName)===id))return;
  hubs.push({hubId:'input'+(hubs.length+1),hubName:name,basePoint:name,kind:stay?'stay':'visit',icon:stay?'🏨':'📍',categories:normalizeHubCategories({})});
 }
 for(const h of p.hotels||[])add(h.name,true);
 if(!p.autoAiAll)for(const a of p.anchors||[])add(a.place,false);
 // Add explicitly registered hubs before merging their saved recommendations.
 for(const old of source||[]){
  if(old?.manualHub!==true||!/^manual-[A-Za-z0-9_-]{12}$/.test(old.hubId))continue;
  const name=placeText(old.hubName),key=diningName(name);
  if(!key||hubs.some(h=>h.hubId===old.hubId))continue;
  const same=hubs.find(h=>diningName(h.hubName)===key);
  if(same){same.hubId=old.hubId;same.manualHub=true}
  else hubs.push({hubId:old.hubId,hubName:name,basePoint:name,kind:'manual',manualHub:true,icon:'📍',categories:normalizeHubCategories({})});
 }
 for(const h of hubs)for(const c of custom)h.categories[c.key]=[];
 for(const old of source||[]){
  const h=hubs.find(x=>diningName(x.basePoint)===diningName(old.basePoint))||hubs.find(x=>diningName(x.hubName)===diningName(old.hubName));
  if(!h)continue;
  for(const [k,list] of Object.entries(normalizeHubCategories(old)))for(const x of list){
   if(Array.isArray(h.categories[k])&&x?.name&&!overlapsSpot(x,h.categories[k]))h.categories[k].push(x);
  }
 }
 return hubs;
}
function hubsForTimelineDays(hubs,days,p){
 const ids=new Set();
 const list=Array.isArray(hubs)?hubs:[];
 const dayList=Array.isArray(days)?days:[];
 if(!list.length||!dayList.length)return ids;
 const startMs=Date.parse(p?.startDate||'');
 const dayDates=new Set();
 let minDate='',maxDate='';
 if(Number.isFinite(startMs)){
  for(const d of dayList){
   const n=Number(d?.day);
   if(!Number.isFinite(n)||n<1)continue;
   const iso=new Date(startMs+(n-1)*86400000).toISOString().slice(0,10);
   dayDates.add(iso);
   if(!minDate||iso<minDate)minDate=iso;
   if(!maxDate||iso>maxDate)maxDate=iso;
  }
 }
 const textBlob=diningName(dayList.flatMap(d=>[
  d?.themeTitle,
  ...(d?.mapStops||[]).map(m=>m?.name),
  ...(d?.events||[]).flatMap(e=>[e?.title,e?.basePoint,e?.areaName])
 ]).filter(Boolean).join(' '));
 const matchedNames=new Set();
 if(minDate&&maxDate){
  for(const h of p?.hotels||[]){
   if(!h?.name)continue;
   const ci=String(h.checkIn||''),co=String(h.checkOut||'');
   if((!ci&&!co)||(ci<=maxDate&&(!co||co>=minDate)))matchedNames.add(diningName(h.name));
  }
  for(const a of p?.anchors||[]){
   if(!a?.place)continue;
   if(!a.date||dayDates.has(a.date))matchedNames.add(diningName(a.place));
  }
 }
 for(const h of list){
  const hk=diningName(h.basePoint||h.hubName);
  if(!hk)continue;
  if(matchedNames.has(hk)||(hk.length>=2&&textBlob.includes(hk)))ids.add(h.hubId);
 }
 if(!ids.size){
  for(const h of list){
   const hasPlaces=PLACE_CATEGORIES.some(c=>(h.categories?.[c.key]||[]).some(x=>!x.manualPlace));
   if(!hasPlaces){ids.add(h.hubId);if(ids.size>=2)break;}
  }
 }
 return ids;
}
function visibleHubs(data){return inputHubs(data.planInput||{},data.hubPlacesData,customCategories(data))}
function mealSlots(data,p){
 const slots=[];
 for(const [d,day] of data.timelineDays.entries())for(const [i,e] of day.events.entries()){
  const info=diningInfo({...e,places:rankPlaces(e.places,p,null,e)});
  if(!info.cafe)continue;
  const area=placeText(e.areaName),point=placeText(e.basePoint);
  const nearby=[day.events[i-1]?.title,day.events[i+1]?.title].filter(Boolean);
  const cuisineMeta=typeof resolveSlotCuisineMeta==='function'?resolveSlotCuisineMeta(data,d,e,p):{cuisine:resolveSlotMustCuisine(data,d,e,p),strict:true};
  const mustCuisine=cuisineMeta.cuisine;
  const coords=findCoordsForLocation(data,point||area||e.title,day);
  slots.push({e,info,dayObj:day,coords,request:{id:'d'+(d+1)+'e'+(i+1),day:day.dateLabel,time:e.time,title:e.title,point,area,nearby,route:e.transit?.route,...(mustCuisine?{mustCuisine,strictMust:!!cuisineMeta.strict}:{})}});
 }
 return slots;
}
function restoreMeals(data,p,old,strictDbActive=false){
 const prior=mealSlots(old,placeProfile(old));
 for(const {e,info,request:q} of mealSlots(data,p)){
  const index=prior.findIndex(({info:b,request:r})=>q.day===r.day&&b.meal===info.meal&&
   (q.point&&diningName(q.point)===diningName(r.point)||!q.point&&!r.point&&q.area&&q.area===r.area)&&
   (q.title===r.title||q.time&&q.time===r.time));
  if(index>=0){
   const prev=editClone(prior.splice(index,1)[0].e.places||[]).filter(x=>x&&!excludedDining(x,p,placeType(x,e)));
   // 실재 DB 검증 모드에서는 과거 미검증(환각) 매장이 수정 후 되살아나지 않도록 검증 완료·수동 등록 장소만 유지
   e.places=strictDbActive?prev.filter(x=>x&&(x.manualPlace===true||(x.placesVerified===true&&x.groundedMapsUri))):prev;
  }
 }
}
const placeExample='{"name":"한국어 통용명","localName":"현지 상호","localArea":"현지 동네 또는 주소","areaKo":"한글 지역","known":true,"tag":"식당","cuisine":"요리 종류","desc":"","tip":"","distance":"","hours":""}';
// Reserve alternate locations for general results. Rotate preferences across the others.
function preferenceForLocation(terms,index){
 if(!terms.length||index%2)return [];
 return [terms[(index/2)%terms.length]];
}
function preferredFoodTerms(p){
 return parseFoodTerms(p.foodLike).filter(name=>!matchesFoodAvoid({name},p.foodAvoid)).slice(0,2);
}
function unavailablePlacesMessage(){
 return isProxyMode()&&!getValidGoogleAuthToken()?'해외 장소를 확인하려면 구글 로그인 후 다시 시도해 주세요. 직접 추가도 가능해요.':'지금은 해외 장소를 확인할 수 없어요. 나중에 다시 찾거나 장소를 직접 추가해 주세요.';
}
async function recommendDining(data,p,key,ui,mode,target=null){
 const jobs=[];
 const retry=mode==='shortage';
 for(const {e,info,dayObj,coords,request} of mealSlots(data,p)){
  if(target&&e!==target)continue;
  if(retry&&(info.meal?info.food>=1:info.coffee>0))continue;
  if(retry&&jobs.length===2)break;
  const extra=mode==='more'&&target===e;
  const food=info.meal?Math.max(info.restaurants,mode==='food'||extra?2:0):0;
  const cafe=retry&&info.meal?0:Math.max(info.cafes,extra?(info.meal?1:2):mode==='food'?1:0);
  if(food||cafe)jobs.push({e,dayObj,coords,request:{...request,food,cafe}});
 }
 if(!jobs.length)return {added:0,error:null};
 const usedPlaceIds=new Set();
 const usedPlaceNameKeys=new Set();
 const usedPlaceLabels=[];
 const markUsedSpot=x=>{
  if(!x)return;
  const pid=String(x.groundedMapsPlaceId||x.id||'').trim();
  if(pid)usedPlaceIds.add(pid);
  const rawName=String(x.name||'').trim();
  for(const key of spotKeys(x))if(key!==diningName(rawName))usedPlaceNameKeys.add(key);
  const nk=diningName(rawName);
  if(nk&&!usedPlaceNameKeys.has(nk)){
   usedPlaceNameKeys.add(nk);
   usedPlaceLabels.push(rawName);
  }
 };
 const isUsedSpot=x=>{
  if(!x)return false;
  const pid=String(x.groundedMapsPlaceId||x.id||'').trim();
  if(pid&&usedPlaceIds.has(pid))return true;
  return spotKeys(x).some(k=>usedPlaceNameKeys.has(k));
 };
 for(const d of data.timelineDays||[])for(const ev of d.events||[])for(const pl of ev.places||[])markUsedSpot(pl);
 const buildAvoidDupHint=()=>usedPlaceLabels.length?' 앞선 일정에 이미 배정된 매장('+JSON.stringify(usedPlaceLabels.slice(-36))+')은 절대 반복 선택하지 말고 새 매장을 고르라. ':'';
 const prioritizeUnusedRaw=list=>(list||[]).filter(x=>!isUsedSpot(x));
 const pickUnusedOverseasFallback=(rawList,catKey,ev,existing,limit)=>{
  if(limit<=0)return [];
  const cands=(Array.isArray(rawList)?rawList:[])
   .filter(x=>x?.id&&x.mapsUri&&(!x.catHint||x.catHint===catKey)&&!isUsedSpot(x)&&!excludedDining(x,p,catKey))
   .sort((a,b)=>Number(!!a.isChain)-Number(!!b.isChain))
   .map(db=>({
    name:db.name,localName:db.name,localArea:db.address||db.fullAddress||db.name,areaKo:koWords(db.address)||'',
    tag:catKey,known:true,placesVerified:true,groundedVerified:true,groundedMapsUri:db.mapsUri,
    groundedMapsTitle:db.name.slice(0,140),groundedMapsPlaceId:String(db.id||'').slice(0,160),
    lat:typeof db.lat==='number'?db.lat:undefined,lng:typeof db.lng==='number'?db.lng:undefined,
    desc:db.typeLabel?`${db.typeLabel} · 실제 등록 매장입니다.`:'실제 등록된 현지 매장입니다.'
   }));
  return candidatePlaces(cands,p,catKey,ev,existing).slice(0,limit);
 };
 const selectUniquePicks=(hydrated,rawList,catKey,ev,existing,limit,isDomestic)=>{
  const ranked=candidatePlaces(hydrated,p,catKey,ev,existing);
  const freshPicks=ranked.filter(x=>!isUsedSpot(x)).slice(0,limit);
  if(freshPicks.length<limit){
   const freshRaw=rawList.filter(x=>!isUsedSpot(x));
   const already=[...existing,...freshPicks];
   const extra=isDomestic
    ?pickDirectVerifiedDomesticPlaces(freshRaw,catKey,p,ev,already,limit-freshPicks.length)
    :pickUnusedOverseasFallback(freshRaw,catKey,ev,already,limit-freshPicks.length);
   freshPicks.push(...extra);
  }
  return freshPicks.slice(0,limit);
 };
 let added=0,error=null;
 if(p.mode!=='domestic'&&!canUsePlacesDb(key,p.mode)){
  if(mode==='gap')return {added:0,error:null,notice:unavailablePlacesMessage()};
  throw Error(unavailablePlacesMessage());
 }
 let fallbackJobs=p.mode==='domestic'?jobs:[];

 // 1단계: 국내(카카오·TourAPI) 또는 해외(Google Places) 실재 DB 활성 시 -> 실제 영업 매장 먼저 조회 후 무료 Gemini 선별
 if(canUseDomesticDb(key,p.mode)){
  const prefTerms=preferredFoodTerms(p);
  const styleInfo=resolveDiningStyles(p);
  const locMap=new Map();
  for(const job of jobs){
   const rawLoc=job.request.point||job.request.area||p.destination||'';
   const mustC=job.request.strictMust?String(job.request.mustCuisine||'').trim():'';
   const strictM=!!job.request.strictMust;
   const locKey=(normalizeGroundKey(rawLoc)||'main')+(mustC?'__ms_'+normalizeGroundKey(mustC):'');
   if(!locMap.has(locKey))locMap.set(locKey,{locText:buildPlacesLocationQuery(p.destination,rawLoc),coords:job.coords||null,mustCuisine:mustC,strictMust:strictM,needFood:false,needCafe:false,jobs:[]});
   const entry=locMap.get(locKey);
   if(!entry.coords&&job.coords)entry.coords=job.coords;
   if(strictM)entry.strictMust=true;
   if(job.request.food)entry.needFood=true;
   if(job.request.cafe)entry.needCafe=true;
   entry.jobs.push(job);
  }
  const dbQueries=[];
  let foodIndex=0;
  for(const [locKey,entry] of locMap.entries()){
   const preferences=entry.needFood&&(!entry.strictMust||resolveCuisineDef(entry.mustCuisine)?.isCafe)?preferenceForLocation(prefTerms,foodIndex++):[];
   const categories=[];
   if(entry.needFood)categories.push('food');
   if(entry.needCafe)categories.push('cafe');
   const mustDef=entry.mustCuisine?resolveCuisineDef(entry.mustCuisine):null;
   const strictFoodOnly=!!(entry.mustCuisine&&entry.strictMust);
   const foodKeywords=strictFoodOnly&&!mustDef?.isCafe
    ?[entry.mustCuisine]
    :(strictFoodOnly?[]:preferences);
   const cafeKeywords=strictFoodOnly&&mustDef?.isCafe?[entry.mustCuisine]:[];
   dbQueries.push({
    key:locKey,location:entry.locText,destination:p.destination,categories,foodKeywords,cafeKeywords,
    diningStyles:styleInfo.styles,strictFoodOnly,
    ...(entry.coords?{lat:entry.coords.lat,lng:entry.coords.lng}:{})
   });
  }
  ui.show('카카오맵·한국관광공사에서 실제 식당·카페를 조회하고 있어요',`${locMap.size}개 지역 실시간 확인 중`,2);
  const dbRes=await fetchDomesticDbBatch(dbQueries);
  if(dbRes.ok){
   const locEntries=[...locMap.entries()];
   let totalCatalogPlaces=0,fatalCurateStop=false;
   const preparedLocs=[];
   for(const [locKey,entry] of locEntries){
    const rawPlaces=(dbRes.results[locKey]||[]).filter(pl=>!excludedDining(pl,p));
    if(!rawPlaces.length)continue;
    totalCatalogPlaces+=rawPlaces.length;
    preparedLocs.push({locKey,entry,rawPlaces});
   }
   const diningBatches=[];
   for(let bi=0;bi<preparedLocs.length;bi+=3)diningBatches.push(preparedLocs.slice(bi,bi+3));
   const applyDomDirectFallback=(item)=>{
    for(const {e,request:q} of item.entry.jobs){
     const list=e.places||=[];
     for(const k of ['food','cafe']){
      if(!q[k])continue;
      const picks=selectUniquePicks([],item.rawPlaces,k,e,list,q[k],true);
      for(const x of picks){if(isUsedSpot(x))continue;list.push({...x,tag:k==='food'?'식당':'카페'});markUsedSpot(x);added++}
     }
    }
   };
   const runDomDiningBatch=async(batch,batchLabel)=>{
    const perCap=batch.length===1?34:(batch.length===2?24:20);
    const groups=batch.map((item,gi)=>{
     const orderedRaw=prioritizeUnusedRaw(item.rawPlaces);
     const {catalog,byPid}=compactDbCatalog(orderedRaw,perCap,batch.length>1?`L${gi}P`:'P');
     const slotReq=item.entry.jobs.map(j=>({id:j.request.id,day:j.request.day,time:j.request.time,title:j.request.title,point:j.request.point,food:j.request.food,cafe:j.request.cafe,...(j.request.strictMust&&j.request.mustCuisine?{mustCuisine:j.request.mustCuisine}:{})}));
     return {item,catalog,byPid,slotReq};
    });
    const labels=batch.map(b=>b.entry.locText+(b.entry.strictMust&&b.entry.mustCuisine?'·'+b.entry.mustCuisine:'')).join(', ');
    ui.show('국내 실재 식당·카페 중 일정에 맞게 고르고 있어요',`${labels} (${batchLabel})`,2);
    const reqBlock=batch.length===1
     ?' 요청 '+JSON.stringify(groups[0].slotReq)+' [국내 실재 장소 DB] '+JSON.stringify(groups[0].catalog)
     :' 지역별 요청·DB '+JSON.stringify(groups.map(g=>({지역:g.item.entry.locText,...(g.item.entry.strictMust&&g.item.entry.mustCuisine?{mustCuisine:g.item.entry.mustCuisine}:{}),slots:g.slotReq,db:g.catalog})));
    const scopeHint=batch.length>1?'각 지역의 slots에는 반드시 해당 지역의 db에 있는 pid만 배정하라. ':'';
    const curatePrompt='너는 국내 여행 트렌드 큐레이터다. '+scopeHint+buildAvoidDupHint()+'반드시 아래 [국내 실재 장소 DB]에 있는 pid만 선택해 각 id의 일정·동선·여행자 조건에 가장 잘 맞는 식당(food)과 카페(cafe)를 배정하라. [엄격 우선순위] ① mustCuisine은 해당 업종에만 적용한다. 지정 메뉴에 부합하는 매장만 고르고, 제외 음식과 충돌하면 비워라. 식사 메뉴가 카페까지 제한하지 않도록 하라 ② 제외 음식(제외)에 해당하는 매장은 무조건 제외하라 ③ mustCuisine이 없고 선호 음식은 필수가 아니다. pref:true 후보와 다른 종류의 현지 매장을 고르게 배정하고 같은 메뉴를 여러 끼에 반복하지 마라 ④ 전국 공통 대형 프랜차이즈(chain:true)는 로컬 후보가 없을 때만 최후순위로 두고, 지역 특색 있는 로컬 맛집·트렌디 다이닝·감성 카페·베이커리('+(styleInfo.promptHint||'한국인 여행객 인기 매장 우선')+')를 최우선 선정하라 ⑤ 일반 음식점을 cafe 슬롯에 넣지 말고, 여행 기간 전체에서 같은 식당·카페를 중복 배정하지 마라. DB에 없는 장소를 절대 지어내지 말고, 상호명(name)은 DB 상호명 그대로 유지하라. 영유아·아동 동반 시 노키즈·주점 위주·흡연 전용 매장은 제외하라. 별점·리뷰 수·영업시간은 절대 작성하지 마라. JSON {"items":[{"id":"입력 id","food":[{"pid":"DB의 pid","name":"DB 상호명 그대로","areaKo":"구·동 또는 지역명","cuisine":"음식 종류","desc":"한 문장 소개","tip":"짧은 팁","distance":"차량 약 10분","flags":[]}],"cafe":[]}]}만 출력. 조건 '+JSON.stringify({여행지:p.destination,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid})+reqBlock;
    try{
     const parsed=await curateDbPlacesJson(key,curatePrompt,ui,p.mode);
     const rows=normalizeCurateRows(parsed);
     for(const g of groups){
      for(let ji=0;ji<g.item.entry.jobs.length;ji++){
       const {e,request:q}=g.item.entry.jobs[ji];
       const row=rows.find(r=>r&&String(r.id||'')===String(q.id))||(batch.length===1&&rows.length===g.item.entry.jobs.length?rows[ji]:null)||(batch.length===1&&g.item.entry.jobs.length===1&&rows.length>=1?rows[0]:null);
       const list=e.places||=[];
       for(const k of ['food','cafe']){
        if(!q[k])continue;
        const hydrated=row?(Array.isArray(row[k])?row[k]:[]).map(pk=>hydrateDbPickedPlace(pk,g.byPid,k)).filter(Boolean):[];
        const picks=selectUniquePicks(hydrated,g.item.rawPlaces,k,e,list,q[k],true);
        for(const x of picks){if(isUsedSpot(x))continue;list.push({...x,tag:k==='food'?'식당':'카페'});markUsedSpot(x);added++}
       }
      }
     }
    }catch(err){
     if(err.guideStopped)throw err;
     if([401,403,429].includes(err.httpStatus)){fatalCurateStop=true;if(!error)error=err;return;}
     if(batch.length>1){
      for(let si=0;si<batch.length;si++){
       if(fatalCurateStop)break;
       await runDomDiningBatch([batch[si]],`${batchLabel}-${si+1}`);
      }
      return;
     }
     if(!error)error=err;
     if(batch[0]?.rawPlaces?.length)applyDomDirectFallback(batch[0]);
    }
   };
   for(let bi=0;bi<diningBatches.length;bi++){
    if(fatalCurateStop)break;
    await runDomDiningBatch(diningBatches[bi],`${bi+1} / ${diningBatches.length}`);
   }
   if(!added&&!error){
    if(dbRes.upstreamError?.message){
     const e=new Error('카카오맵·한국관광공사 국내 장소 검색에 실패했어요. 아래 상세 오류를 확인해 주세요.');
     e.diagnostic='국내 DB · '+dbRes.upstreamError.message;
     error=e;
    }else if(totalCatalogPlaces===0){
     const e=new Error('카카오맵·한국관광공사에서 주변 식당·카페를 찾지 못했어요. 여행지명(예: 강릉)과 Worker의 카카오맵 사용 설정을 확인해 주세요.');
     e.diagnostic='국내 DB 0건 · 조회 지역: '+[...locMap.values()].map(v=>v.locText).slice(0,3).join(', ');
     error=e;
    }
   }
   // 국내 실재 DB 활성 시에는 환각 방지를 위해 미검증 2단계 AI 경로로 폴백하지 않음
   fallbackJobs=[];
  }else{
   if(!error){
    const e=new Error(dbRes.upstreamError?.message||'카카오맵·한국관광공사 국내 장소 검색에 실패했어요. Cloudflare Worker v59 배포와 API 키 상태를 확인해 주세요.');
    if(dbRes.upstreamError?.status)e.diagnostic='국내 DB · HTTP '+dbRes.upstreamError.status+' · '+(dbRes.upstreamError.message||'');
    error=e;
   }
   fallbackJobs=[];
  }
 }else if(canUsePlacesDb(key,p.mode)){
  const childSafe=!!(p.guests?.infant>0||p.guests?.child>0||/영유아\s*[1-9]|아동\s*[1-9]/.test(p.guestText||'')||/아이와/.test(p.themes||''));
  const avoidTypes=getAvoidGoogleTypes(p.foodAvoid,childSafe);
  const prefTerms=preferredFoodTerms(p);
  const styleInfo=resolveDiningStyles(p);
  const locMap=new Map();
  for(const job of jobs){
   const rawLoc=job.request.point||job.request.area||p.destination||'';
   const mustC=job.request.strictMust?String(job.request.mustCuisine||'').trim():'';
   const strictM=!!job.request.strictMust;
   const locKey=(normalizeGroundKey(rawLoc)||'main')+(mustC?'__ms_'+normalizeGroundKey(mustC):'');
   if(!locMap.has(locKey))locMap.set(locKey,{locText:buildPlacesLocationQuery(p.destination,rawLoc),coords:job.coords||null,mustCuisine:mustC,strictMust:strictM,needFood:false,needCafe:false,jobs:[],foodKeys:[],cafeKeys:[]});
   const entry=locMap.get(locKey);
   if(!entry.coords&&job.coords)entry.coords=job.coords;
   if(strictM)entry.strictMust=true;
   if(job.request.food)entry.needFood=true;
   if(job.request.cafe)entry.needCafe=true;
   entry.jobs.push(job);
  }
  const dbQueries=[];
  let foodIndex=0;
  for(const [locKey,entry] of locMap.entries()){
   const preferences=entry.needFood&&(!entry.strictMust||resolveCuisineDef(entry.mustCuisine)?.isCafe)?preferenceForLocation(prefTerms,foodIndex++):[];
   const mustDef=entry.mustCuisine?resolveCuisineDef(entry.mustCuisine):null;
   const useStrictMust=!!(entry.mustCuisine&&entry.strictMust);
   if(entry.needFood){
    if(useStrictMust&&!mustDef?.isCafe){
     const qk=locKey+'__mustf';
     entry.foodKeys.push({key:qk,tag:'slot'});
     dbQueries.push(buildOverseasCuisineQuery(qk,entry.locText,entry.coords,entry.mustCuisine,avoidTypes,false,styleInfo.styles,true));
    }else if(preferences.length){
     preferences.forEach((term,ti)=>{
      const qk=locKey+'__pref'+ti;
      entry.foodKeys.push({key:qk,tag:'pref'});
      dbQueries.push(buildOverseasCuisineQuery(qk,entry.locText,entry.coords,term,avoidTypes,false,styleInfo.styles));
     });
    }else{
     const qk=locKey+'__f';
     entry.foodKeys.push({key:qk,tag:'gen'});
     dbQueries.push(buildOverseasGeneralQuery(qk,entry.locText,entry.coords,'food',avoidTypes,16,styleInfo.styles));
    }
   }
   if(entry.needCafe){
    if(useStrictMust&&mustDef?.isCafe){
     const qk=locKey+'__mustc';
     entry.cafeKeys.push({key:qk,tag:'slot'});
     dbQueries.push(buildOverseasCuisineQuery(qk,entry.locText,entry.coords,entry.mustCuisine,[],true,styleInfo.styles,true));
    }else{
     const qk=locKey+'__c';
     entry.cafeKeys.push({key:qk,tag:'gen'});
     dbQueries.push(buildOverseasGeneralQuery(qk,entry.locText,entry.coords,'cafe',[],14,styleInfo.styles));
    }
   }
  }
  ui.show('Google Maps에 등록된 식당·카페를 찾고 있어요',`${locMap.size}개 지역 실시간 확인 중`,2);
  const dbRes=await fetchPlacesDbBatch(dbQueries);
  if(dbRes.ok){
   const backupQueries=[];
   for(const [locKey,entry] of locMap.entries()){
    if(!entry.foodKeys.some(k=>k.tag==='pref'))continue;
    const prefCount=entry.foodKeys.flatMap(fk=>dbRes.results[fk.key]||[]).filter(pl=>!matchesFoodAvoid(pl,p.foodAvoid)).length;
    if(prefCount<4){
     const qk=locKey+'__fgen';
     entry.foodKeys.push({key:qk,tag:'gen'});
     backupQueries.push(buildOverseasGeneralQuery(qk,entry.locText,entry.coords,'food',avoidTypes,14,styleInfo.styles));
    }
   }
   if(backupQueries.length&&!dbRes.quotaExhausted){
    const bakRes=await fetchPlacesDbBatch(backupQueries);
    if(bakRes.ok)Object.assign(dbRes.results,bakRes.results);
   }

   const remaining=[];
   const locEntries=[...locMap.entries()];
   const preparedLocs=[];
   let fatalCurateStop=false;
   for(const [locKey,entry] of locEntries){
    const taggedFood=[];
    for(const fk of entry.foodKeys){
     for(const pl of (dbRes.results[fk.key]||[])){
      if(p.foodAvoid&&matchesFoodAvoid(pl,p.foodAvoid))continue;
      taggedFood.push({...pl,catHint:'food',...(fk.tag==='slot'?{slotMatch:true}:fk.tag==='pref'?{prefMatch:true}:{})});
     }
    }
    const taggedCafe=[];
    for(const ck of entry.cafeKeys){
     for(const pl of (dbRes.results[ck.key]||[])){
      if(excludedDining(pl,p,'cafe'))continue;
      taggedCafe.push({...pl,catHint:'cafe',...(ck.tag==='slot'?{slotMatch:true}:{})});
     }
    }
    const rawPlaces=[...taggedFood,...taggedCafe];
    if(!rawPlaces.length){remaining.push(...entry.jobs);continue;}
    preparedLocs.push({locKey,entry,rawPlaces});
   }
   const diningBatches=[];
   for(let bi=0;bi<preparedLocs.length;bi+=3)diningBatches.push(preparedLocs.slice(bi,bi+3));
   const runOvDiningBatch=async(batch,batchLabel)=>{
    const perCap=batch.length===1?34:(batch.length===2?24:20);
    const groups=batch.map((item,gi)=>{
     const orderedRaw=prioritizeUnusedRaw(item.rawPlaces);
     const {catalog,byPid}=compactDbCatalog(orderedRaw,perCap,batch.length>1?`L${gi}P`:'P');
     const slotReq=item.entry.jobs.map(j=>({id:j.request.id,day:j.request.day,time:j.request.time,title:j.request.title,point:j.request.point,food:j.request.food,cafe:j.request.cafe,...(j.request.strictMust&&j.request.mustCuisine?{mustCuisine:j.request.mustCuisine}:{})}));
     return {item,catalog,byPid,slotReq};
    });
    const labels=batch.map(b=>b.entry.locText+(b.entry.strictMust&&b.entry.mustCuisine?'·'+b.entry.mustCuisine:'')).join(', ');
    ui.show('인기 검증 식당·카페 중 취향에 맞게 고르고 있어요',`${labels} (${batchLabel})`,2);
    const reqBlock=batch.length===1
     ?' 요청 '+JSON.stringify(groups[0].slotReq)+' [실제 장소 DB] '+JSON.stringify(groups[0].catalog)
     :' 지역별 요청·DB '+JSON.stringify(groups.map(g=>({지역:g.item.entry.locText,...(g.item.entry.strictMust&&g.item.entry.mustCuisine?{mustCuisine:g.item.entry.mustCuisine}:{}),slots:g.slotReq,db:g.catalog})));
    const scopeHint=batch.length>1?'각 지역의 slots에는 반드시 해당 지역의 db에 있는 pid만 배정하라. ':'';
    const curatePrompt='너는 한국인 해외 여행 전문 트렌드 큐레이터다. '+scopeHint+buildAvoidDupHint()+'반드시 아래 [실제 장소 DB]에 있는 pid만 선택해 각 id의 일정·동선·여행자 조건에 가장 잘 맞는 식당(food)과 카페(cafe)를 배정하라. [엄격 우선순위] ① mustCuisine은 해당 업종에만 적용한다. 지정 메뉴에 부합하는 매장만 고르고, 제외 음식과 충돌하면 비워라. 식사 메뉴가 카페까지 제한하지 않도록 하라 ② 제외 음식(제외)에 해당하는 매장은 인기도(rank)가 1위여도 무조건 제외하라 ③ mustCuisine이 없고 선호 음식은 필수가 아니다. pref:true 후보와 다른 종류의 현지 매장을 고르게 배정하고 같은 메뉴를 여러 끼에 반복하지 마라 ④ 글로벌 대형 체인(chain:true, 스타벅스·패스트푸드 등)·쇼핑몰·영화관은 로컬 후보가 없을 때만 최후순위로 두고, 한국인 여행객 사이에서 인기 높고 현지에서만 경험할 수 있는 특색 있는 로컬 맛집·감성 카페('+(styleInfo.promptHint||'한국인 인기 트렌디 로컬 우선')+')를 최우선 선정하라 ⑤ distM(거점 거리)가 가깝고 rank 숫자가 작은 매장을 우선하며 여행 기간 전체에서 같은 식당·카페를 중복 배정하지 마라. DB에 없는 장소를 절대 지어내지 말고, 각 id 요청 수 이내로만 고르라. 영유아·아동 동반 시 카운터 전용·노키즈·흡연 전용 매장은 제외하라. 별점·리뷰 수·영업시간은 절대 작성하지 마라. JSON {"items":[{"id":"입력 id","food":[{"pid":"DB의 pid","name":"자연스러운 한글명","areaKo":"한글 동네명","cuisine":"요리 종류","desc":"한 문장 소개","tip":"짧은 팁","distance":"도보 약 5분","flags":[]}],"cafe":[]}]}만 출력. 조건 '+JSON.stringify({여행지:p.destination,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid})+reqBlock;
    try{
     const parsed=await curateDbPlacesJson(key,curatePrompt,ui,p.mode);
     const rows=normalizeCurateRows(parsed);
     for(const g of groups){
      for(let ji=0;ji<g.item.entry.jobs.length;ji++){
       const {e,request:q}=g.item.entry.jobs[ji];
       const row=rows.find(r=>r&&String(r.id||'')===String(q.id))||(batch.length===1&&rows.length===g.item.entry.jobs.length?rows[ji]:null)||(batch.length===1&&g.item.entry.jobs.length===1&&rows.length>=1?rows[0]:null);
       if(!row){continue}
       const list=e.places||=[];
       for(const k of ['food','cafe']){
        if(!q[k])continue;
        const hydrated=(Array.isArray(row[k])?row[k]:[]).map(pk=>hydrateDbPickedPlace(pk,g.byPid,k)).filter(Boolean);
        const picks=selectUniquePicks(hydrated,g.item.rawPlaces,k,e,list,q[k],false);
        for(const x of picks){if(isUsedSpot(x))continue;list.push({...x,tag:k==='food'?'식당':'카페'});markUsedSpot(x);added++}
       }
      }
     }
    }catch(err){
     if(err.guideStopped)throw err;
     if([401,403,429].includes(err.httpStatus)){fatalCurateStop=true;if(!error)error=err;return;}
     if(batch.length>1){
      for(let si=0;si<batch.length;si++){
       if(fatalCurateStop)break;
       await runOvDiningBatch([batch[si]],`${batchLabel}-${si+1}`);
      }
      return;
     }
     if(!error)error=err;
     // AI 선별만 실패하고 검증된 Places DB 후보가 확보된 경우, 미검증 AI 대신 실존 DB 후보로 안전 보충
     if(batch[0]?.rawPlaces?.length){
      for(const {e,request:q} of batch[0].entry.jobs){
       const list=e.places||=[];
       for(const k of ['food','cafe']){
        if(!q[k])continue;
        const picks=selectUniquePicks([],batch[0].rawPlaces,k,e,list,q[k],false);
        for(const x of picks){if(isUsedSpot(x))continue;list.push({...x,tag:k==='food'?'식당':'카페'});markUsedSpot(x);added++}
       }
      }
     }
    }
   };
   for(let bi=0;bi<diningBatches.length;bi++){
    if(fatalCurateStop)break;
    await runOvDiningBatch(diningBatches[bi],`${bi+1} / ${diningBatches.length}`);
   }
   if(!added&&!error){
    if(dbRes.quotaExhausted){
     const e=new Error('해외 장소 검증 한도(Places DB)에 도달해 미검증 추천을 중단했어요. 한도 초기화 후 다시 시도하거나 장소를 직접 추가해 주세요.');
     e.diagnostic='해외 Places DB 한도 소진 · 환각 방지를 위해 미검증 추천 차단';
     error=e;
    }else if(dbRes.upstreamError?.message){
     const e=new Error('Google Maps 해외 장소 검색에 실패했어요. 아래 상세 오류를 확인해 주세요.');
     e.diagnostic='해외 Places DB · '+dbRes.upstreamError.message;
     error=e;
    }
   }
   // 해외 Places DB 활성 시에도 환각 원천 차단을 위해 미검증 2단계 AI 경로로 폴백하지 않음
   fallbackJobs=[];
  }else{
   if(!error){
    const e=new Error(dbRes.quotaExhausted?'해외 장소 검증 한도(Places DB)에 도달해 미검증 추천을 중단했어요.':'Google Maps 해외 장소 검색에 실패했어요. 잠시 후 다시 시도해 주세요.');
    if(dbRes.upstreamError?.message)e.diagnostic='해외 Places DB · '+dbRes.upstreamError.message;
    error=e;
   }
   fallbackJobs=[];
  }
 }

 if(!fallbackJobs.length){
  if(error&&!added)throw error;
  return {added,error};
 }

 // 국내 DB 미설정 시에만 기존 AI 추천 경로 사용
 const batches=[];
 for(let i=0;i<fallbackJobs.length;i+=4)batches.push(fallbackJobs.slice(i,i+4));
 const prompt=placeRules(p)+' 각 id의 시간·동선에 가까운 식당(food)과 카페(cafe)를 최대 요청 수 이내로 같은 형식으로 작성(확실한 곳이 적으면 적게, 없으면 빈 배열 반환·억지로 채우지 말 것). 0은 빈 배열. 메뉴 다양하게, id 유지. JSON {"items":[{"id":"입력 id","food":['+placeExample+'],"cafe":[]}]}';
 let completed=0,fatalStop=false,failStreak=0;
 const concurrent=1;
 await runWithConcurrency(batches,concurrent,async(batch)=>{
  ui.show(retry?'추천이 부족한 시간대를 한 번 더 확인하고 있어요':'일정에 맞는 식당과 카페를 찾고 있어요',batch.map(j=>j.request.title).join(' · ')+' ('+(completed+1)+' / '+batches.length+')',2);
  try{
   const rows=await requestRecommendations(key,ui,'dining',prompt,batch.map(j=>j.request),p.mode,concurrent===1);
   failStreak=0;
   for(const {e,request:q} of batch){
    const row=rows.find(r=>r.id===q.id)||(batch.length===1&&rows.length===1&&!rows[0].id?rows[0]:null);
    if(!row)continue;
    const list=e.places||=[];
    for(const k of ['food','cafe']){
     if(!q[k])continue;
     const picks=candidatePlaces(row[k],p,k,e,list).filter(x=>!isUsedSpot(x)).slice(0,q[k]);
     for(const x of picks){if(isUsedSpot(x))continue;list.push({...x,tag:k==='food'?'식당':'카페'});markUsedSpot(x);added++}
    }
   }
  }catch(err){
   if(err.guideStopped){fatalStop=true;throw err}
   if(!error)error=err;
   failStreak++;
   if([401,403,429].includes(err.httpStatus)||failStreak>=2)fatalStop=true;
  }
  finally{completed++}
 },()=>fatalStop);
 if(error&&!added)throw error;
 return {added,error};
}
async function recommendPools(data,p,key,ui,mode,onlyHub,cat,onlyHubIds=null){
 if(mode==='food'||mode==='gap')return recommendDining(data,p,key,ui,mode);
 const hubs=data.hubPlacesData=inputHubs(p,data.hubPlacesData,customCategories(data));
 if(!hubs.length&&mode==='place')throw Error('여행지별 가볼만한 곳에서 거점을 추가하거나 희망 장소 또는 숙소를 먼저 저장해 주세요.');
 const jobs=[];
 for(const h of hubs){
  if(onlyHub&&h.hubId!==onlyHub.hubId)continue;
  if(!onlyHub&&onlyHubIds instanceof Set&&onlyHubIds.size&&!onlyHubIds.has(h.hubId))continue;
  if(mode==='build'&&PLACE_CATEGORIES.some(c=>(h.categories[c.key]||[]).some(x=>!x.manualPlace)))continue;
  const isDomBuild=mode==='build'&&!cat&&(p.mode==='domestic'||canUseDomesticDb(key,p.mode));
  const count=cat?{[cat]:3}:(mode==='build'?(isDomBuild?{food:2,cafe:2,nature:2,activity:1,indoor:1}:{food:2,cafe:2}):{food:2,cafe:2,nature:2,activity:1,indoor:1,shopping:1,bar:1});

  if(Object.keys(count).length)jobs.push({h,request:{hubId:h.hubId,hubName:h.hubName,count}});
 }
 if(!jobs.length)return {added:0,error:null};
 let added=0,error=null;
 if(p.mode!=='domestic'&&!canUsePlacesDb(key,p.mode)){
  if(mode==='build')return {added:0,error:null,notice:unavailablePlacesMessage()};
  throw Error(unavailablePlacesMessage());
 }
 let fallbackJobs=p.mode==='domestic'?jobs:[];

 // 1단계: 국내(카카오·TourAPI) 또는 해외(Google Places) 실재 DB 활성 시 -> 거점별 실존 장소 배치 조회 후 무료 Gemini 묶음 선별
 if(canUseDomesticDb(key,p.mode)){
  const styleInfo=resolveDiningStyles(p);
  const allDomQueries=[];
  const hubQueryMeta=[];
  for(let ji=0;ji<jobs.length;ji++){
   const {h,request}=jobs[ji];
   const hubLoc=buildPlacesLocationQuery(p.destination,h.basePoint||h.hubName);
   const targetCats=cat?[cat]:Object.keys(request.count);
   const prefTerms=targetCats.includes('food')?preferenceForLocation(preferredFoodTerms(p),ji):[];
   const qKey='hub_'+ji;
   const hubCoords=findCoordsForLocation(data,h.basePoint||h.hubName);
   allDomQueries.push({key:qKey,location:hubLoc,destination:p.destination,categories:targetCats,foodKeywords:prefTerms,diningStyles:styleInfo.styles,...(hubCoords?{lat:hubCoords.lat,lng:hubCoords.lng}:{})});
   hubQueryMeta.push({job:jobs[ji],qKey,targetCats});
  }
  const hasMultiCats=hubQueryMeta.some(m=>m.targetCats.length>2);
  ui.show(hasMultiCats?'카카오맵·한국관광공사에서 식당·카페·명소·체험·전시를 조회하고 있어요':'카카오맵·한국관광공사에서 거점 주변 실존 장소를 조회하고 있어요',`${jobs.length}개 거점 실시간 확인 중`,3);
  const dbRes=await fetchDomesticDbBatch(allDomQueries);
  if(!dbRes.ok){
   if(!error)error=new Error(dbRes.upstreamError?.message||'카카오맵·한국관광공사 국내 장소 검색에 실패했어요.');
  }else{
   const preparedHubs=[];
   for(const m of hubQueryMeta){
    const {h,request}=m.job;
    const existingAll=Object.values(h.categories||{}).flat();
    const existingPlaceIds=new Set(existingAll.map(x=>x?.groundedMapsPlaceId).filter(Boolean));
    const rawMerged=(dbRes.results?.[m.qKey]||[]).filter(x=>x&&!existingPlaceIds.has(x.id)&&!overlapsSpot({name:x.name,localName:x.name},existingAll)&&!excludedDining(x,p));
    if(rawMerged.length)preparedHubs.push({job:m.job,h,request,targetCats:m.targetCats,rawMerged});
   }
   const hubBatchSize=hasMultiCats?2:3;
   const hubBatches=[];
   for(let bi=0;bi<preparedHubs.length;bi+=hubBatchSize)hubBatches.push(preparedHubs.slice(bi,bi+hubBatchSize));
   let fatalDbStop=false;
   const runDomHubBatch=async(batch,batchLabel)=>{
    const perCap=batch.length===1?(hasMultiCats?45:36):(hasMultiCats?30:24);
    const groups=batch.map((item,gi)=>{
     const {catalog,byPid}=compactDbCatalog(item.rawMerged,perCap,batch.length>1?`H${gi}P`:'P');
     return {item,catalog,byPid};
    });
    ui.show('국내 실존 주변 장소를 분류·정리하고 있어요',`${batch.map(b=>b.h.hubName).join(', ')} (${batchLabel})`,3);
    const isMulti=batch.length>1;
    const formatSpec=isMulti
     ?'JSON {"hubs":[{"hubId":"입력 hubId","categories":{"food":[{"pid":"DB의 pid","name":"DB 상호명 그대로","areaKo":"구·동 또는 지역명","cuisine":"음식 종류(식당만)","desc":"한 문장 소개","tip":"짧은 팁","distance":"차량 약 10분","flags":[]}]}}]}만 출력.'
     :'JSON {"categories":{"food":[{"pid":"P0","name":"DB 상호명 그대로","areaKo":"구·동 또는 지역명","cuisine":"음식 종류(식당만)","desc":"한 문장 소개","tip":"짧은 팁","distance":"차량 약 10분","flags":[]}]}}만 출력.';
    const payloadBlock=isMulti
     ?' 조건 '+JSON.stringify({여행지:p.destination,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid})+' 거점별 요청·DB '+JSON.stringify(groups.map(g=>({hubId:g.item.request.hubId,거점:g.item.h.hubName,count:g.item.request.count,db:g.catalog})))
     :' 조건 '+JSON.stringify({거점:groups[0].item.h.hubName,여행지:p.destination,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid,count:groups[0].item.request.count})+' [국내 실재 장소 DB] '+JSON.stringify(groups[0].catalog);
    const scopeHint=isMulti?'각 거점에는 반드시 해당 거점의 db에 있는 pid만 배정하라. ':'';
    const curatePrompt='너는 국내 여행 트렌드 큐레이터다. '+scopeHint+'반드시 아래 [국내 실재 장소 DB]에 있는 pid만 골라 요청한 categories(food 식당, cafe 카페, nature 명소·자연, activity 체험·레포츠, indoor 전시·박물관·실내, shopping 쇼핑·시장, bar 바·주점)에 count 상한 이내로 배정하라. food·cafe는 전국 대형 프랜차이즈(chain:true)보다 지역 특색 있는 로컬 맛집·감성 카페('+(styleInfo.promptHint||'한국인 인기 로컬 우선')+')를 최우선 선정하고, 일반 음식점을 cafe에 넣지 마라. DB 항목의 cat/type/src를 참고해 요청된 모든 분류에 알맞은 장소를 빠짐없이 배정하되, DB에 없는 장소는 절대 지어내지 말고 상호명(name)은 DB 상호명 그대로 유지하며 적합한 장소가 없는 분류만 빈 배열 []로 두라. 영유아·아동 동반 시 노키즈·흡연 전용 매장은 제외하라. 별점·리뷰 수·영업시간은 절대 작성하지 마라. '+formatSpec+payloadBlock;
    try{
     const parsed=await curateDbPlacesJson(key,curatePrompt,ui,p.mode);
     const hubRows=normalizeCurateHubs(parsed);
     for(let gi=0;gi<groups.length;gi++){
      const g=groups[gi];
      const row=isMulti
       ?(hubRows.find(r=>r&&(String(r.hubId||'')===String(g.item.request.hubId)||diningName(r.hubName||'')===diningName(g.item.h.hubName)))||(hubRows.length===groups.length?hubRows[gi]:null))
       :(parsed?.categories&&typeof parsed.categories==='object'?{categories:parsed.categories}:(hubRows[0]||null));
      const cats=row?.categories&&typeof row.categories==='object'?row.categories:{};
      for(const [k,n] of Object.entries(g.item.request.count)){
       const list=g.item.h.categories[k];
       const hydrated=(Array.isArray(cats[k])?cats[k]:[]).map(pk=>hydrateDbPickedPlace(pk,g.byPid,k)).filter(Boolean);
       const picks=candidatePlaces(hydrated,p,k,{},list).slice(0,n);
       list.push(...picks);added+=picks.length;
      }
     }
    }catch(err){
     if(err.guideStopped){fatalDbStop=true;throw err}
     if([401,403,429].includes(err.httpStatus)){fatalDbStop=true;if(!error)error=err;return}
     if(isMulti){
      for(let si=0;si<batch.length;si++){
       if(fatalDbStop)break;
       await runDomHubBatch([batch[si]],`${batchLabel}-${si+1}`);
      }
      return;
     }
     if(!error)error=err;
    }
   };
   for(let bi=0;bi<hubBatches.length;bi++){
    if(fatalDbStop)break;
    await runDomHubBatch(hubBatches[bi],`${bi+1} / ${hubBatches.length}`);
   }
  }
  fallbackJobs=[];
 }else if(canUsePlacesDb(key,p.mode)){
  const childSafe=!!(p.guests?.infant>0||p.guests?.child>0||/영유아\s*[1-9]|아동\s*[1-9]/.test(p.guestText||'')||/아이와/.test(p.themes||''));
  const avoidTypes=getAvoidGoogleTypes(p.foodAvoid,childSafe);
  const prefTerms=preferredFoodTerms(p);
  const styleInfo=resolveDiningStyles(p);
  const remaining=[];
  const allOvQueries=[];
  const hubQueryPlans=[];
  for(let ji=0;ji<jobs.length;ji++){
   const job=jobs[ji],{h,request}=job;
   const hubLoc=buildPlacesLocationQuery(p.destination,h.basePoint||h.hubName);
   const hubCoords=findCoordsForLocation(data,h.basePoint||h.hubName);
   const hubPrefs=preferenceForLocation(prefTerms,ji);
   const buildOnlyDining=mode==='build'&&!cat;
   const keyMeta={};
   const addQ=(qObj,catHint,isPref=false)=>{
    const uk=`h${ji}_${qObj.key}`;
    allOvQueries.push({...qObj,key:uk});
    keyMeta[uk]={catHint,isPref};
   };
   if(cat){
    if(cat==='food'&&hubPrefs.length){
     hubPrefs.forEach((term,ti)=>addQ(buildOverseasCuisineQuery('pf'+ti,hubLoc,hubCoords,term,avoidTypes,false,styleInfo.styles),'food',true));
    }else{
     addQ(buildOverseasGeneralQuery('single',hubLoc,hubCoords,cat,avoidTypes,16,styleInfo.styles),cat,false);
    }
   }else{
    if(hubPrefs.length){
     hubPrefs.forEach((term,ti)=>addQ(buildOverseasCuisineQuery('pf'+ti,hubLoc,hubCoords,term,avoidTypes,false,styleInfo.styles),'food',true));
    }else{
     addQ(buildOverseasGeneralQuery('f',hubLoc,hubCoords,'food',avoidTypes,16,styleInfo.styles),'food',false);
    }
    addQ(buildOverseasGeneralQuery('c',hubLoc,hubCoords,'cafe',[],14,styleInfo.styles),'cafe',false);
    if(!buildOnlyDining){
     addQ(buildOverseasGeneralQuery('sn',hubLoc,hubCoords,'nature',[],14),'nature',false);
     addQ({key:'sa',mode:'text',textQuery:`${hubLoc} 체험 박물관 미술관 쇼핑 기념품`,minRating:4.0,rankPreference:'RELEVANCE',regionCode:'KR',lat:hubCoords?.lat,lng:hubCoords?.lng,radius:3500,pageSize:14},'',false);
    }
   }
   hubQueryPlans.push({job,h,request,hubLoc,hubCoords,buildOnlyDining,keyMeta});
  }
  ui.show('Google Maps에서 거점 주변 실존 장소를 조회하고 있어요',`${jobs.length}개 거점 실시간 확인 중`,3);
  const dbRes=await fetchPlacesDbBatch(allOvQueries);
  if(!dbRes.ok){
   remaining.push(...jobs);
  }else{
   if((!cat||cat==='food')&&prefTerms.length&&!dbRes.quotaExhausted){
    const bakQueries=[];
    for(let ji=0;ji<hubQueryPlans.length;ji++){
     const plan=hubQueryPlans[ji];
     if(!Object.values(plan.keyMeta).some(m=>m.isPref))continue;
     const prefCnt=Object.entries(plan.keyMeta).filter(([,m])=>m.isPref).flatMap(([k])=>dbRes.results[k]||[]).filter(x=>!matchesFoodAvoid(x,p.foodAvoid)).length;
     if(prefCnt<3){
      const bkKey=`h${ji}_f_bak`;
      bakQueries.push(buildOverseasGeneralQuery(bkKey,plan.hubLoc,plan.hubCoords,'food',avoidTypes,14,styleInfo.styles));
      plan.keyMeta[bkKey]={catHint:'food',isPref:false};
     }
    }
    if(bakQueries.length){
     const bakRes=await fetchPlacesDbBatch(bakQueries);
     if(bakRes.ok)Object.assign(dbRes.results,bakRes.results);
    }
   }
   const preparedHubs=[];
   for(const plan of hubQueryPlans){
    const {h}=plan;
    const existingAll=Object.values(h.categories||{}).flat();
    const existingPlaceIds=new Set(existingAll.map(x=>x?.groundedMapsPlaceId).filter(Boolean));
    const taggedAll=[];
    for(const [k,m] of Object.entries(plan.keyMeta)){
     for(const x of (dbRes.results?.[k]||[])){
      if(!x||existingPlaceIds.has(x.id)||overlapsSpot({name:x.name,localName:x.name},existingAll))continue;
      if(excludedDining(x,p,m.catHint))continue;
      taggedAll.push({...x,...(m.catHint?{catHint:m.catHint}:{}),...(m.isPref?{prefMatch:true}:{})});
     }
    }
    if(!taggedAll.length){
     if(dbRes.quotaExhausted)remaining.push(plan.job);
     continue;
    }
    preparedHubs.push({...plan,taggedAll});
   }
   const hasMultiCats=preparedHubs.some(item=>Object.keys(item.request.count).length>2);
   const hubBatchSize=hasMultiCats?2:3;
   const hubBatches=[];
   for(let bi=0;bi<preparedHubs.length;bi+=hubBatchSize)hubBatches.push(preparedHubs.slice(bi,bi+hubBatchSize));
   let fatalDbStop=false;
   const runOvHubBatch=async(batch,batchLabel)=>{
    const perCap=batch.length===1?38:(hasMultiCats?28:22);
    const groups=batch.map((item,gi)=>{
     const {catalog,byPid}=compactDbCatalog(item.taggedAll,perCap,batch.length>1?`H${gi}P`:'P');
     return {item,catalog,byPid};
    });
    ui.show('인기 검증 주변 장소를 분류·정리하고 있어요',`${batch.map(b=>b.h.hubName).join(', ')} (${batchLabel})`,3);
    const isMulti=batch.length>1;
    const formatSpec=isMulti
     ?'JSON {"hubs":[{"hubId":"입력 hubId","categories":{"food":[{"pid":"DB의 pid","name":"자연스러운 한글명","areaKo":"한글 동네명","cuisine":"요리 종류(식당만)","desc":"한 문장 소개","tip":"짧은 팁","distance":"도보 약 10분","flags":[]}]}}]}만 출력.'
     :'JSON {"categories":{"food":[{"pid":"P0","name":"자연스러운 한글명","areaKo":"한글 동네명","cuisine":"요리 종류(식당만)","desc":"한 문장 소개","tip":"짧은 팁","distance":"도보 약 10분","flags":[]}]}}만 출력.';
    const payloadBlock=isMulti
     ?' 조건 '+JSON.stringify({여행지:p.destination,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid})+' 거점별 요청·DB '+JSON.stringify(groups.map(g=>({hubId:g.item.request.hubId,거점:g.item.h.hubName,count:g.item.request.count,db:g.catalog})))
     :' 조건 '+JSON.stringify({거점:groups[0].item.h.hubName,여행지:p.destination,인원:p.guestText,테마:p.themes,스타일:styleInfo.labels,선호:p.foodLike,제외:p.foodAvoid,count:groups[0].item.request.count})+' [실제 장소 DB] '+JSON.stringify(groups[0].catalog);
    const scopeHint=isMulti?'각 거점에는 반드시 해당 거점의 db에 있는 pid만 배정하라. ':'';
    const curatePrompt='너는 한국인 해외 여행 전문 트렌드 큐레이터다. '+scopeHint+'반드시 아래 [실제 장소 DB]에 있는 pid만 골라 요청한 categories(food 식당, cafe 카페, nature 자연·명소, activity 체험, indoor 실내·전시, shopping 쇼핑, bar 바·이자카야)에 count 상한 이내로 배정하라. [엄격 우선순위] ① 제외 음식(제외)에 해당하는 식당은 인기도(rank)가 1위여도 무조건 제외하라 ② food 분류는 선호 음식은 필수가 아니다. pref:true 후보와 다른 종류의 현지 매장을 고르게 배정하고 같은 메뉴를 여러 끼에 반복하지 마라 ③ food·cafe는 글로벌 대형 체인(chain:true)·쇼핑몰·영화관을 피하고 한국인 여행객에게 인기 있는 현지 로컬 맛집·감성 카페('+(styleInfo.promptHint||'한국인 인기 트렌디 로컬 우선')+')를 최우선 선택하라 ④ distM(거점 거리)가 가깝고 rank 숫자가 작은 매장을 우선하라. DB에 없는 장소를 절대 지어내지 말고, 적합한 장소가 없는 분류는 빈 배열 []로 두라. 영유아·아동 동반 시 노키즈·흡연 전용·카운터 전용 매장은 제외하라. 별점·리뷰 수·영업시간은 절대 작성하지 마라. '+formatSpec+payloadBlock;
    try{
     const parsed=await curateDbPlacesJson(key,curatePrompt,ui,p.mode);
     const hubRows=normalizeCurateHubs(parsed);
     for(let gi=0;gi<groups.length;gi++){
      const g=groups[gi];
      const row=isMulti
       ?(hubRows.find(r=>r&&(String(r.hubId||'')===String(g.item.request.hubId)||diningName(r.hubName||'')===diningName(g.item.h.hubName)))||(hubRows.length===groups.length?hubRows[gi]:null))
       :(parsed?.categories&&typeof parsed.categories==='object'?{categories:parsed.categories}:(hubRows[0]||null));
      const cats=row?.categories&&typeof row.categories==='object'?row.categories:{};
      for(const [k,n] of Object.entries(g.item.request.count)){
       const list=g.item.h.categories[k];
       const hydrated=(Array.isArray(cats[k])?cats[k]:[]).map(pk=>hydrateDbPickedPlace(pk,g.byPid,k)).filter(Boolean);
       const picks=candidatePlaces(hydrated,p,k,{},list).slice(0,n);
       list.push(...picks);added+=picks.length;
      }
     }
    }catch(err){
     if(err.guideStopped){fatalDbStop=true;throw err}
     if([401,403,429].includes(err.httpStatus)){fatalDbStop=true;if(!error)error=err;return}
     if(isMulti){
      for(let si=0;si<batch.length;si++){
       if(fatalDbStop)break;
       await runOvHubBatch([batch[si]],`${batchLabel}-${si+1}`);
      }
      return;
     }
     if(!error)error=err;
    }
   };
   for(let bi=0;bi<hubBatches.length;bi++){
    if(fatalDbStop)break;
    await runOvHubBatch(hubBatches[bi],`${bi+1} / ${hubBatches.length}`);
   }
  }
  // 해외 Places DB 활성 시 환각 원천 차단을 위해 미검증 2단계 AI 경로로 폴백하지 않음
  fallbackJobs=[];
 }

 if(!fallbackJobs.length){
  if(error&&mode!=='build'&&!added)throw error;
  return {added,error};
 }

 // 국내 DB 미설정 시에만 기존 AI 추천 경로 사용
 const batches=[];
 for(let i=0;i<fallbackJobs.length;i+=2)batches.push(fallbackJobs.slice(i,i+2));
 const prompt=placeRules(p)+' 입력된 각 장소에서 이동 20분 이내, 도보 우선. count는 분류별 최대 상한 수(확실한 곳이 적으면 적게, 없으면 빈 배열 반환·억지로 채우기 금지). food 식당, cafe 카페, nature 자연·명소, activity 체험, indoor 실내 명소, shopping 쇼핑, bar 바·야경. 요청한 분류만 작성. hubId,hubName 그대로. JSON {"hubPlacesData":[{"hubId":"","hubName":"","categories":{"food":['+placeExample+']}}]}';
 let completed=0,fatalStop=false,failStreak=0;
 const concurrent=1;
 await runWithConcurrency(batches,concurrent,async(batch)=>{
  ui.show('선택한 거점 주변을 찾고 있어요',batch.map(j=>j.h.hubName).join(' · ')+' ('+(completed+1)+' / '+batches.length+')',3);
  try{
   const rows=await requestRecommendations(key,ui,'hubs',prompt,batch.map(j=>j.request),p.mode,concurrent===1);
   failStreak=0;
   for(const {h,request} of batch){
    const row=rows.find(x=>diningName(x.hubName)===diningName(h.hubName))||rows.find(x=>x.hubId===h.hubId&&!x.hubName)||(batch.length===1&&rows.length===1?rows[0]:null);
    if(!row?.categories)continue;
    for(const [k,n] of Object.entries(request.count)){
     const list=h.categories[k],picks=candidatePlaces(row.categories[k],p,k,{},list).slice(0,n);
     list.push(...picks);added+=picks.length;
    }
   }
  }catch(err){
   if(err.guideStopped){fatalStop=true;throw err}
   if(!error)error=err;
   failStreak++;
   if([401,403,429].includes(err.httpStatus)||failStreak>=2)fatalStop=true;
  }
  finally{completed++}
 },()=>fatalStop);
 if(error&&mode!=='build'&&!added)throw error;
 return {added,error};
}
async function refreshLists(rec,food,p,key,ui){
 const data=editClone(rec.data);
 if(data.planInput&&typeof data.planInput==='object'){
  if(Array.isArray(p.foodStyles))data.planInput.foodStyles=[...p.foodStyles];
  if(typeof p.foodLike==='string')data.planInput.foodLike=p.foodLike;
  if(typeof p.foodAvoid==='string')data.planInput.foodAvoid=p.foodAvoid;
 }
 const result=await recommendPools(data,p,key,ui,food?'food':'place');
 if(result.error)ui.partialWarning=wizardError(result.error);
 return result.added?data:null;
}
async function addDiningToTrip(dayIndex=null,eventIndex=null){return withTrialWork(()=>addDiningToTripUnlocked(dayIndex,eventIndex))}
async function addDiningToTripUnlocked(dayIndex=null,eventIndex=null){
 if(blockSampleOnlyFeature('AI 식당·카페 추가 추천'))return;
 if(!mayEditGuide())return;
 if(working)return;
 const rec=getCurrentTripRecord(),key=await guideActionKey('edit',rec?.id);
 if(!rec)return;
 if(isProxyMode()&&!proxyStatus.loaded)await refreshProxyStatus();
 if(isProxyKey(key)&&!(await ensureProxyReadyForAction('place',placeProfile(rec.data).mode)))return;
 if(!key){openApiModal();return}
 const trial=guideUsesTrial(key),quota=trial?trialQuota():null;
 if(trial&&quota.count>=TRIAL_LIMIT){showToast(TRIAL_LIMIT_MESSAGE,true);return}
 const data=editClone(rec.data);
 const ui=wizardProgress(placeProfile(data));working=true;
 try{
  const day=data.timelineDays[dayIndex],target=day?.events?.[eventIndex];
  if(dayIndex!==null&&(!target||!liveEqual(currentTripData?.timelineDays?.[dayIndex]?.events?.[eventIndex],target)))return showToast('일정이 바뀌었어요. 다시 열어 주세요.',true);
  const scope=target?'Day '+(dayIndex+1)+' · '+(target.time||'')+' '+target.title+'에만 새로운 후보를 찾아요. ':'전체 일정에서 부족한 곳만 추가합니다. ';
  if(await ui.ask(target?'이 일정에서만 더 찾을까요?':'전체 일정에서 더 찾을까요?',scope+'기존 추천과 찜은 유지됩니다. '+(trial?'저장하면 체험 1회가 차감됩니다.':'추가 AI 요청이 발생할 수 있습니다.')+(liveRead(LIVE_ROOMS)[rec.id]?' 공유 참여자에게도 반영됩니다.':''),[['ok','추천 장소 추가'],['no','취소']])!=='ok')return;
  let result;
  try{result=await recommendDining(data,placeProfile(data),key,ui,target?'more':'gap',target)}
  catch(err){
   if(!err.guideStopped)await ui.ask('식당·카페를 더 찾지 못했어요',wizardError(err)+' 기존 일정과 추천은 그대로예요.',[['ok','확인']],err.diagnostic);
   return;
  }
  if(!result.added){showToast(result.notice||'조건에 맞는 새로운 장소를 찾지 못했어요. 기존 추천은 유지됩니다.');return}
  ui.show('추천 장소를 저장하고 있어요','기존 일정과 함께 저장합니다.');
  await saveSpot(rec,{group:'day'},null,data);
  if(trial)recordTrialUse(quota);
  paintTrial();currentTripData=getCurrentTripRecord().data;renderDaySelectorAndTimeline();if(result.error)await ui.ask('찾은 곳까지 저장했어요',wizardError(result.error)+' 남은 곳은 나중에 더 찾을 수 있어요.',[['ok','확인']],result.error.diagnostic);
  else showToast('추천 장소를 추가했습니다.');
 }catch(e){await ui.ask('추천 장소를 저장하지 못했습니다',wizardError(e),[['ok','확인']],e.diagnostic)}
 finally{working=false;ui.close()}
}
