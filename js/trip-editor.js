    const editClone=x=>JSON.parse(JSON.stringify(x));
    function editProjection(data){const m=data.tripMeta||{};return {planInput:data.planInput||null,generated:editClone({phrases:data.phrases||[],reservations:data.reservations||{},meta:{countryFlag:m.countryFlag,currency:m.currency,mealRhythm:m.mealRhythm}}),title:m.title||'',dateRange:m.dateRange||'',travelers:m.travelers||'',timelineDays:editClone(data.timelineDays||[]),hubPlacesData:editClone(data.hubPlacesData||[]),customPlaceCategories:editClone(data.customPlaceCategories||[]),dayOutline:editClone(data.dayOutline||[]),progressiveGen:!!data.progressiveGen};}
    function editApply(data,p){
      const generated=p.generated;
      return {...data,...(generated?{phrases:generated.phrases,reservations:generated.reservations}:{}),planInput:p.planInput||data.planInput,tripMeta:{...data.tripMeta,...generated?.meta,title:p.title,dateRange:p.dateRange,travelers:p.travelers},timelineDays:editClone(p.timelineDays),hubPlacesData:editClone(p.hubPlacesData??data.hubPlacesData??[]),customPlaceCategories:editClone(p.customPlaceCategories??data.customPlaceCategories??[]),dayOutline:editClone(p.dayOutline??data.dayOutline??[]),progressiveGen:p.progressiveGen!==undefined?!!p.progressiveGen:!!data.progressiveGen};}
    function refreshEditHeader(){
      const m=currentTripData?.tripMeta||{},a=document.getElementById('edit-header-title'),flag=document.getElementById('edit-header-flag'),b=document.getElementById('edit-header-meta');
      if(a)a.textContent=m.title||'맞춤 여행 가이드북';
      if(flag)flag.textContent=m.countryFlag||'🧭';
      if(b)b.textContent=(m.dateRange||'')+' · '+(m.travelers||'');
    }
    let titleEditId=null,titleEditOriginal='';
    function beginGuideTitleEdit(){
 if(!mayEditGuide())return;
      if(working||titleEditId)return;
      const r=getCurrentTripRecord(),button=document.getElementById('edit-header-title'),input=document.getElementById('edit-header-title-input');
      if(!r||!button||!input)return;
      titleEditId=r.id;input.value=r.data.tripMeta?.title||button.textContent;titleEditOriginal=input.value.trim();
      button.hidden=true;input.hidden=false;input.focus();input.select();
    }
    function saveGuideTitle(id,title){
 if(!mayEditGuide(id))return false;
      const r=isSampleTripId(id)?samplePreviewRecord:getSavedTrips().find(t=>t.id===id),value=String(title||'').trim().slice(0,160);
      if(!r||!value||value===r.data.tripMeta?.title)return false;
      r.data.tripMeta||={};r.data.tripMeta.title=value;
      upsertTrip(r);
      if(currentTripId===id){currentTripData=r.data;refreshEditHeader()}
      return true;
    }
    function finishGuideTitleEdit(save){
      const id=titleEditId;if(!id)return;
      titleEditId=null;
      const input=document.getElementById('edit-header-title-input'),button=document.getElementById('edit-header-title');
      if(!input||!button)return;
      const value=input.value.trim();input.hidden=true;button.hidden=false;
      if(save&&currentTripId===id){
        if(!value)showToast('제목은 비워 둘 수 없어요.',true);
        else try{if(value!==titleEditOriginal&&saveGuideTitle(id,value))showToast('가이드북 제목을 수정했습니다.')}catch(e){showToast('제목을 저장하지 못했습니다. '+wizardError(e),true)}
      }
      refreshEditHeader();liveRefresh();
    }
    function guideTitleKey(event){
      if(event.isComposing||event.keyCode===229)return;
      if(event.key==='Enter'||event.key==='Escape'){
        event.preventDefault();finishGuideTitleEdit(event.key==='Enter');document.getElementById('edit-header-title')?.focus();
      }
    }
    function editModal(title){let el=document.getElementById('trip-edit-modal');if(!el){el=document.createElement('div');el.id='trip-edit-modal';el.className='fixed inset-0 z-[70] bg-navy/70 flex items-center justify-center p-3';document.body.append(el);}el.classList.remove('hidden');el.innerHTML=`<section class="bg-ivory rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl"><header class="bg-navy text-white p-4 flex items-center justify-between"><h2 class="text-lg">${escapeHtml(title)}</h2><button class="px-4 py-2" onclick="closeTripEditor()">✕ 닫기</button></header><div id="trip-edit-body" class="p-4 overflow-y-auto space-y-3"></div></section>`;return document.getElementById('trip-edit-body');}
    function closeTripEditor(){if(tripEditBusy)return;document.getElementById('trip-edit-modal')?.classList.add('hidden');tripEditDraft=null;tripEditBase=null;tripHistoryCache=[];tripEditId=null;}
    const editInputClass='w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-base';
    let editActiveDayIndex = 0;
    let editSavedEventKeys = new Set();

    const EVENT_KIND_OPTIONS = [
      '📍 일정',
      '🚆 이동',
      '🍽️ 식당',
      '☕ 카페',
      '🍸 바',
      '🛍️ 쇼핑',
      '🏞️ 명소',
      '🎡 체험',
      '🏛️ 전시',
      '🏨 숙소',
      '🌿 휴식',
      '🎫 예약'
    ];

    function parseTimeRangeParts(value){
      const m=String(value||'').trim().match(/^(\d{1,2}):(\d{2})\s*(?:[~～–—-]|부터)\s*(\d{1,2}):(\d{2})$/);
      if(!m)return {sh:'',sm:'',eh:'',em:''};
      const [h1,m1,h2,m2]=m.slice(1).map(Number);
      if(h1>23||m1>59||h2>24||m2>59||(h2===24&&m2!==0))return {sh:'',sm:'',eh:'',em:''};
      return {
        sh:String(h1).padStart(2,'0'),
        sm:String(m1).padStart(2,'0'),
        eh:String(h2).padStart(2,'0'),
        em:String(m2).padStart(2,'0')
      };
    }

    function editHourSelectHtml(kind,i,j,selected){
      const maxH=kind==='start'?23:24;
      const partKey=kind==='start'?'sh':'eh';
      const opts=['<option value="">시</option>'];
      for(let h=0;h<=maxH;h++){
        const v=String(h).padStart(2,'0');
        opts.push(`<option value="${v}" ${v===selected?'selected':''}>${v}시</option>`);
      }
      return `<select data-time-part="${partKey}" aria-label="${kind==='start'?'시작 시':'종료 시'}" onchange="editTimePartChange(${i},${j},'${kind}','h',this)">${opts.join('')}</select>`;
    }

    function editMinSelectHtml(kind,i,j,selected){
      const partKey=kind==='start'?'sm':'em';
      const mins=Array.from({length:12},(_,k)=>String(k*5).padStart(2,'0'));
      const opts=['<option value="">분</option>'];
      if(selected&&!mins.includes(selected)&&/^\d{2}$/.test(selected)&&Number(selected)<60){
        opts.push(`<option value="${selected}" selected>${selected}분 (기존)</option>`);
      }
      mins.forEach(v=>{
        opts.push(`<option value="${v}" ${v===selected?'selected':''}>${v}분</option>`);
      });
      return `<select data-time-part="${partKey}" aria-label="${kind==='start'?'시작 분':'종료 분'}" onchange="editTimePartChange(${i},${j},'${kind}','m',this)">${opts.join('')}</select>`;
    }

    function editTimePickerHtml(e,i,j){
      const parts=e._timeParts?{...e._timeParts}:parseTimeRangeParts(e.time);
      return `<div class="space-y-1"><span class="block text-sm font-semibold">시간</span><div class="edit-time-picker"><div class="edit-time-group">${editHourSelectHtml('start',i,j,parts.sh)}${editMinSelectHtml('start',i,j,parts.sm)}</div><span class="edit-time-sep">~</span><div class="edit-time-group">${editHourSelectHtml('end',i,j,parts.eh)}${editMinSelectHtml('end',i,j,parts.em)}</div></div></div>`;
    }

    function editTimePartChange(i,j,kind,unit,el){
      const e=tripEditDraft?.timelineDays?.[i]?.events?.[j];if(!e)return;
      const wrap=el?.closest?.('.edit-time-picker');
      const shEl=wrap?.querySelector('[data-time-part="sh"]');
      const smEl=wrap?.querySelector('[data-time-part="sm"]');
      const ehEl=wrap?.querySelector('[data-time-part="eh"]');
      const emEl=wrap?.querySelector('[data-time-part="em"]');
      const parts=wrap?{sh:shEl?.value||'',sm:smEl?.value||'',eh:ehEl?.value||'',em:emEl?.value||''}:(e._timeParts?{...e._timeParts}:parseTimeRangeParts(e.time));
      if(kind==='start'&&unit==='h'&&parts.sh&&!parts.sm){parts.sm='00';if(smEl)smEl.value='00';}
      if(kind==='end'&&unit==='h'&&parts.eh&&!parts.em){parts.em='00';if(emEl)emEl.value='00';}
      if(parts.eh==='24'&&parts.em&&parts.em!=='00'){parts.em='00';if(emEl)emEl.value='00';}
      e._timeParts=parts;
      e.time=(parts.sh&&parts.sm&&parts.eh&&parts.em)?`${parts.sh}:${parts.sm} ~ ${parts.eh}:${parts.em}`:'';
      editSavedEventKeys.delete(`${i}_${j}`);
      editStatus('');
    }

    function syncVisibleEditTimes(){
      const body=document.getElementById('trip-edit-body');
      if(!body||!tripEditDraft)return;
      body.querySelectorAll('[data-edit-day]').forEach(dayEl=>{
        const di=Number(dayEl.dataset.editDay);
        const day=tripEditDraft.timelineDays?.[di];
        if(!day)return;
        dayEl.querySelectorAll('[data-edit-event]').forEach(evEl=>{
          const ej=Number(evEl.dataset.editEvent);
          const ev=day.events?.[ej];
          if(!ev)return;
          const wrap=evEl.querySelector('.edit-time-picker');
          if(!wrap)return;
          const sh=wrap.querySelector('[data-time-part="sh"]')?.value||'';
          const sm=wrap.querySelector('[data-time-part="sm"]')?.value||'';
          const eh=wrap.querySelector('[data-time-part="eh"]')?.value||'';
          const em=wrap.querySelector('[data-time-part="em"]')?.value||'';
          if(sh||sm||eh||em){
            ev._timeParts={sh,sm,eh,em:eh==='24'?'00':em};
            if(sh&&sm&&eh&&ev._timeParts.em){
              ev.time=`${sh}:${sm} ~ ${eh}:${ev._timeParts.em}`;
            }
          }
        });
      });
    }

    function openTimelineInsert(dayIndex,index){
      openInlineTimelineInsert(dayIndex,index);
    }

    function openDirectEditor(id,initialDayIndex=null){
      if(!mayEditGuide(id??currentTripId))return;
      const r=id==null?getCurrentTripRecord():(isSampleTripId(id)?samplePreviewRecord:getSavedTrips().find(t=>t.id===id));
      if(!r||tripEditBusy)return;
      tripEditId=r.id;
      tripEditBase=editProjection(r.data);
      tripEditDraft=editClone(tripEditBase);
      editSavedEventKeys=new Set();
      const maxDay=Math.max(0,(tripEditDraft.timelineDays?.length||1)-1);
      editActiveDayIndex=Number.isInteger(initialDayIndex)?Math.max(0,Math.min(maxDay,initialDayIndex)):Math.max(0,Math.min(maxDay,currentDayIndex||0));
      editModal('일정 수정');
      renderTripEditor();
    }

    function selectEditDayTab(dayIndex){
      const total=tripEditDraft?.timelineDays?.length||0;
      if(dayIndex<0||dayIndex>=total)return;
      editActiveDayIndex=dayIndex;
      renderTripEditor();
      document.getElementById('trip-edit-body')?.scrollTo({top:0,behavior:'smooth'});
    }

    function renderTripEditor(){
      const b=document.getElementById('trip-edit-body'),p=tripEditDraft;if(!b||!p)return;
      const days=p.timelineDays||[];
      if(editActiveDayIndex>=days.length)editActiveDayIndex=0;
      const i=editActiveDayIndex;
      const d=days[i];
      const prevStatus=document.getElementById('trip-edit-status')?.textContent||'';

      const tabsHtml=days.length>1?`
        <div class="edit-day-tabs" role="tablist" aria-label="날짜 선택">
          ${days.map((day,idx)=>`<button type="button" role="tab" aria-selected="${idx===i}" class="edit-day-tab" onclick="selectEditDayTab(${idx})">Day ${idx+1}</button>`).join('')}
        </div>`:'';

      const dayCardHtml=d?`
        <div data-edit-day="${i}" class="bg-white border rounded-2xl p-3.5 space-y-3">
          <div class="edit-day-header">
            <span class="edit-day-badge">Day ${i+1}${d.dateLabel?` ${escapeHtml(d.dateLabel)}`:''}</span>
            <input class="${editInputClass} flex-1 min-w-[160px]" aria-label="하루 일정 제목" placeholder="하루 일정 제목" value="${escapeHtml(d.themeTitle||'')}" oninput="tripEditDraft.timelineDays[${i}].themeTitle=this.value">
            <button type="button" class="edit-event-save" onclick="saveTripEdit(this)">저장</button>
          </div>
          ${(d.events||[]).map((e,j)=>{
            const isSaved=editSavedEventKeys.has(`${i}_${j}`);
            return `<div data-edit-event="${j}" tabindex="-1" class="rounded-xl bg-ivory p-3 space-y-2.5">
              <div class="flex justify-between items-center gap-2 flex-wrap">
                <b>일정 ${j+1}</b>
                <div class="edit-event-actions">
                  <button type="button" class="p-2" onclick="editMoveEvent(${i},${j},-1)" aria-label="위로 이동">↑</button>
                  <button type="button" class="p-2" onclick="editMoveEvent(${i},${j},1)" aria-label="아래로 이동">↓</button>
                  <button type="button" class="p-2 text-terracotta" onclick="editRemoveEvent(${i},${j})">삭제</button>
                  <button type="button" class="edit-event-save${isSaved?' is-saved':''}" onclick="saveSingleEventEdit(${i},${j},this)">${isSaved?'저장됨 ✓':'저장'}</button>
                </div>
              </div>
              ${editTimePickerHtml(e,i,j)}
              <label class="block text-sm">장소·일정<input class="${editInputClass}" value="${escapeHtml(e.title||'')}" oninput="tripEditDraft.timelineDays[${i}].events[${j}].title=this.value;editSavedEventKeys.delete('${i}_${j}')"></label>
              ${eventKindEditor(e,i,j)}
              <label class="block text-sm">상세 설명<textarea class="${editInputClass}" rows="2" oninput="tripEditDraft.timelineDays[${i}].events[${j}].desc=this.value;editSavedEventKeys.delete('${i}_${j}')">${escapeHtml(e.desc||'')}</textarea></label>
              <button type="button" class="text-sm text-terracotta underline" onclick="editClearRoute(${i},${j})">기존 이동 안내·추천 장소 지우기</button>
            </div>`;
          }).join('')}
          <button type="button" class="ux-button w-full" onclick="editAddEvent(${i})">+ 일정 추가</button>
          <details><summary class="py-2 text-sm font-bold">지도 거점 수정 (선택)</summary><p class="text-xs text-gray-600">위도·경도를 직접 입력합니다. 일정 변경만으로 좌표가 자동 검색되지는 않습니다.</p>${(d.mapStops||[]).map((m,j)=>`<div class="border rounded-xl p-2 space-y-1"><input aria-label="거점 이름" class="${editInputClass}" value="${escapeHtml(m.name||'')}" oninput="tripEditDraft.timelineDays[${i}].mapStops[${j}].name=this.value"><div class="grid grid-cols-2 gap-2"><label>위도<input type="number" step="any" class="${editInputClass}" value="${m.lat??''}" oninput="tripEditDraft.timelineDays[${i}].mapStops[${j}].lat=this.value===''?null:Number(this.value)"></label><label>경도<input type="number" step="any" class="${editInputClass}" value="${m.lng??''}" oninput="tripEditDraft.timelineDays[${i}].mapStops[${j}].lng=this.value===''?null:Number(this.value)"></label></div><button type="button" class="p-2" onclick="editMoveStop(${i},${j},-1)">↑</button><button type="button" class="p-2" onclick="editMoveStop(${i},${j},1)">↓</button><button type="button" class="p-2 text-terracotta" onclick="tripEditDraft.timelineDays[${i}].mapStops.splice(${j},1);renderTripEditor()">삭제</button></div>`).join('')}<button type="button" class="p-2 text-sage" onclick="editAddStop(${i})">+ 지도 거점 추가</button></details>
        </div>`:'';

      b.innerHTML=`
        <p class="text-sm text-sage">가족 메모, 준비물, 찜 목록, 예약 및 정산은 그대로 유지됩니다. 공유 중인 여행은 수정 전 일정을 최근 3개까지 보관합니다.</p>
        <p class="text-sm text-gray-600">${days.some(day=>(day.events||[]).some(ev=>ev._newEvent))&&!liveRead(LIVE_ROOMS)[tripEditId]?'실시간 공유하지 않는 여행에 일정을 추가할 때는 현재 브라우저에 저장합니다. 클라우드 수정 이력은 생성되지 않아요.':'개인 여행도 수정 이력을 보관하려면 최초 저장 시 비공개 클라우드 공간을 만듭니다. 초대 링크를 보내기 전에는 가족에게 공개되지 않습니다. 인터넷 연결이 필요합니다.'}</p>
        ${tabsHtml}
        <div id="trip-edit-status" role="status" class="text-sm text-sage">${escapeHtml(prevStatus)}</div>
        ${dayCardHtml}
      `;
    }

    function eventKindEditor(e,i,j){
      const current=String(e.badge||'📍 일정').trim();
      const matched=EVENT_KIND_OPTIONS.includes(current)?current:(EVENT_KIND_OPTIONS.find(opt=>opt.endsWith(' '+current))||'');
      const isCustom=!matched&&current!=='';
      const selectVal=matched||'__new_kind__';
      return `<label class="block text-sm">종류<select class="${editInputClass}" onchange="editEventKind(${i},${j},this)">${EVENT_KIND_OPTIONS.map(v=>`<option value="${escapeHtml(v)}" ${v===selectVal?'selected':''}>${escapeHtml(v)}</option>`).join('')}<option value="__new_kind__" ${isCustom?'selected':''}>＋ 새 종류 추가</option></select></label><label class="block text-sm event-kind-custom" ${isCustom?'':'hidden'}>새 종류 이름<input maxlength="24" class="${editInputClass}" placeholder="예: 야경 촬영" value="${escapeHtml(isCustom?current:'')}" oninput="tripEditDraft.timelineDays[${i}].events[${j}].badge=this.value.trim();editSavedEventKeys.delete('${i}_${j}')"></label>`;
    }

    function editEventKind(i,j,select){
      const custom=select.value==='__new_kind__',field=select.parentElement.nextElementSibling;
      field.hidden=!custom;
      tripEditDraft.timelineDays[i].events[j].badge=custom?'':select.value;
      editSavedEventKeys.delete(`${i}_${j}`);
      if(custom){field.querySelector('input').value='';field.querySelector('input').focus()}
    }

    function eventTimeRange(value){
      const m=String(value||'').trim().match(/^(\d{1,2}):(\d{2})\s*(?:[~～–—-]|부터)\s*(\d{1,2}):(\d{2})$/);
      if(!m)return null;
      const [h1,m1,h2,m2]=m.slice(1).map(Number);
      if(h1>23||m1>59||h2>24||m2>59||(h2===24&&m2!==0))return null;
      return [h1*60+m1,h2*60+m2];
    }

    function newEventConflicts(p){
      const errors=[];
      for(const d of p.timelineDays)for(const [i,e] of (d.events||[]).entries()){
        if(!e._newEvent)continue;
        if(!e.badge?.trim()){errors.push('새 일정의 종류를 입력하세요.');continue}
        const range=eventTimeRange(e.time);
        if(!range||range[0]>=range[1]){errors.push('새 일정 '+(e.title||'')+'의 시작·종료 시간을 선택해 주세요.');continue}
        for(const [j,other] of d.events.entries()){
          if(i===j)continue;const t=eventTimeRange(other.time);if(!t||t[0]>=t[1])continue;
          if((range[0]<t[1]&&range[1]>t[0])||(j<i&&range[0]<t[1])||(j>i&&range[1]>t[0])){errors.push('「'+e.title+'」과 「'+other.title+'」의 시간이 겹치거나 순서가 맞지 않아요. 앞뒤 일정 시간을 직접 조정해 주세요.');break}
        }
      }
      return errors;
    }

    function editMove(a,i,delta){const j=i+delta;if(j>=0&&j<a.length){[a[i],a[j]]=[a[j],a[i]];editSavedEventKeys.clear();renderTripEditor();}}
    function editMoveEvent(i,j,d){editMove(tripEditDraft.timelineDays[i].events,j,d);}
    function editMoveStop(i,j,d){editMove(tripEditDraft.timelineDays[i].mapStops,j,d);}
    function editRemoveEvent(i,j){if(confirm('이 일정을 삭제할까요?')){tripEditDraft.timelineDays[i].events.splice(j,1);editSavedEventKeys.clear();renderTripEditor();editStatus('일정을 삭제했습니다. [저장]을 눌러 반영하세요.');}}
    function editClearRoute(i,j){if(confirm('이 일정의 기존 이동 안내와 추천 장소를 지울까요? 찜 목록 자체는 유지됩니다.')){const e=tripEditDraft.timelineDays[i].events[j];delete e.transit;e.places=[];editSavedEventKeys.delete(`${i}_${j}`);renderTripEditor();}}
    function editAddEvent(i){(tripEditDraft.timelineDays[i].events||=[]).push({time:'',title:'',badge:'📍 일정',desc:'',places:[],tips:[],_newEvent:true});editSavedEventKeys.clear();renderTripEditor();}
    function editAddStop(i){(tripEditDraft.timelineDays[i].mapStops||=[]).push({name:'',lat:null,lng:null});renderTripEditor();}
    function editStatus(t){const e=document.getElementById('trip-edit-status');if(e)e.textContent=t;}

    async function editRoom(id,create,approved=false){let room=liveRead(LIVE_ROOMS)[id];if(room&&room.v!==2)throw Error('이전 방식 공유방은 버전 복구를 지원하지 않습니다. 새 공유방으로 전환해야 합니다.');if(room)return room;if(!create)return null;
if(!approved&&await wizardQuestion('이전 일정을 백업해 둘까요?','비공개 클라우드에 여행 정보를 암호화해 저장합니다. 최근 3개 일정까지 복구할 수 있어요.',[['yes','백업하고 저장'],['cancel','취소']])!=='yes')throw Error('저장을 취소했습니다.');
      const rec=getSavedTrips().find(t=>t.id===id),config=liveValidConfig(LIVE_PUBLIC),client=await liveClient(config);if(!rec)throw Error('여행을 찾을 수 없습니다.');room={v:2,config,room:liveRandom(24),secret:liveRandom(32),ownerEmail:getStoredGoogleAuth()?.email||''};const invite=await liveInvite(room),uid=client.auth.currentUser.uid;
      const res=await liveRest(room,client,'PUT',{owner:uid,invite,members:{[uid]:invite},fields:await liveEncodeFields(room,rec)});if(res.status===401)throw Error('백업 공간을 만들 권한이 없습니다 (401). 관리자에게 로그인 설정과 yogiRoomsV2 저장 규칙 확인을 요청해 주세요.');if(!res.ok)throw Error('클라우드 저장 실패 ('+res.status+')');const rooms=liveRead(LIVE_ROOMS);rooms[id]=room;liveWrite(LIVE_ROOMS,rooms);return room;
    }

    async function editCommit(id,base,next,approved=false){if(!mayEditGuide(id))throw Error('편집자 권한이 필요합니다.');const room=await editRoom(id,true,approved),client=await liveClient(room.config);if(liveBusy.has(id)||(liveRead(LIVE_QUEUE)[id]||[]).length)throw Error('기존 수정사항이 공유 중입니다. 연결 후 다시 저장해 주세요.');
      for(let n=0;n<5;n++){const {value,etag}=await liveGet(room,client,'/fields/data');if(!etag)throw Error('서버 버전 확인 실패');const wrapper=await liveDecrypt(room,value);if(!wrapper.present||!wrapper.value)throw Error('여행 데이터 오류');const prev=editProjection(wrapper.value);if(liveEqual(prev,next)){const local=getSavedTrips().find(t=>t.id===id);if(local){local.data=editApply(local.data,next);liveStoreRemote(local)}return}if(!liveEqual(prev,base))throw Error('다른 기기에서 여행 일정을 수정했습니다. 편집을 닫고 최신 내용을 확인한 뒤 다시 수정해 주세요.');
        const versions=[{id:liveRandom(12),at:new Date().toISOString(),snapshot:prev},...(Array.isArray(wrapper.versions)?wrapper.versions:[])].slice(0,3);const updated=editApply(wrapper.value,next);const result=await liveRest(room,client,'PUT',await liveCrypt(room,{...wrapper,present:true,value:updated,versions}),etag,'/fields/data');if(result.status===412)continue;if(!result.ok)throw Error('서버 저장 실패 ('+result.status+')');
        const local=getSavedTrips().find(t=>t.id===id);if(local){local.data=editApply(local.data,next);liveStoreRemote(local);}return;
      }throw Error('동시 수정으로 저장하지 못했습니다. 다시 시도해 주세요.');
    }

    async function persistTripEditDraft(options={}){
      if(tripEditBusy||!tripEditDraft)return false;
      syncVisibleEditTimes();
      const p=editClone(tripEditDraft);
      if(!p.title.trim()||!p.timelineDays.length||p.timelineDays.some(d=>(d.events||[]).some(e=>!String(e.title||'').trim())||(d.mapStops||[]).some(m=>!String(m.name||'').trim()||!Number.isFinite(m.lat)||!Number.isFinite(m.lng)||Math.abs(m.lat)>90||Math.abs(m.lng)>180))){
        const msg='일정 제목 및 지도 좌표를 확인해 주세요.';
        editStatus(msg);showToast(msg,true);return false;
      }
      const conflicts=newEventConflicts(p);
      if(conflicts.length){editStatus(conflicts[0]);showToast(conflicts[0],true);return false;}
      const hadNewEvent=tripEditDraft.timelineDays.some(d=>(d.events||[]).some(e=>e._newEvent));
      p.timelineDays.forEach((d,idx)=>{d.day=idx+1;(d.events||[]).forEach(e=>{delete e._newEvent;delete e._timeParts;});(d.mapStops||[]).forEach((m,k)=>m.order=k+1);});
      if(liveEqual(p,tripEditBase)){
        if(options.closeOnNoChange)closeTripEditor();
        else{editStatus('변경된 내용이 없거나 이미 저장되어 있습니다.');showToast('이미 최신 상태입니다.');}
        return true;
      }
      tripEditBusy=true;
      const id=tripEditId,btn=options.btn||null;
      if(btn)btn.disabled=true;
      editStatus(liveRead(LIVE_ROOMS)[id]?'클라우드에 저장 중…':'수정 내용 저장 중…');
      try{
        if(hadNewEvent&&!liveRead(LIVE_ROOMS)[id]){
          const rec=isSampleTripId(id)?samplePreviewRecord:getSavedTrips().find(t=>t.id===id);
          if(!mayEditGuide(id)||!rec||!liveEqual(editProjection(rec.data),tripEditBase))throw Error('여행 데이터가 변경됐어요. 다시 열어 주세요.');
          rec.data=editApply(rec.data,p);
          upsertTrip(rec);
        }else{
          await editCommit(id,tripEditBase,p);
        }
        tripEditDraft.timelineDays.forEach(d=>(d.events||[]).forEach(e=>{delete e._newEvent;delete e._timeParts;}));
        const savedRec=isSampleTripId(id)?samplePreviewRecord:getSavedTrips().find(t=>t.id===id);
        tripEditBase=savedRec?editProjection(savedRec.data):editClone(p);
        if(typeof options.savedDay==='number'&&typeof options.savedEvent==='number'){
          editSavedEventKeys.add(`${options.savedDay}_${options.savedEvent}`);
        }
        tripEditBusy=false;
        if(currentTripId===id){
          refreshEditHeader();
          if(liveRead(LIVE_ROOMS)[id]){
            document.getElementById('live-leave-btn')?.classList.remove('hidden');
            liveStart(id);liveRefreshPending=true;liveRefresh();
          }else{
            currentTripData=getCurrentTripRecord().data;
            renderDaySelectorAndTimeline();
          }
        }
        if(!document.getElementById('home-view').classList.contains('hidden'))renderSavedTripsHome();
        if(options.closeAfter){
          closeTripEditor();
        }else{
          const label=options.label||'수정 내용';
          editStatus(`${label}을 저장했습니다.`);
          renderTripEditor();
        }
        showToast((options.label||'여행 수정 내용')+'을 저장했습니다.');
        return true;
      }catch(e){
        editStatus(e.message);showToast(e.message,true);
        return false;
      }finally{
        tripEditBusy=false;
        if(btn)btn.disabled=false;
      }
    }

    async function saveSingleEventEdit(i,j,btn){
      const ev=tripEditDraft?.timelineDays?.[i]?.events?.[j];
      if(!ev)return;
      if(!String(ev.title||'').trim()){editStatus('일정 제목을 입력해 주세요.');showToast('일정 제목을 입력해 주세요.',true);return;}
      await persistTripEditDraft({btn,savedDay:i,savedEvent:j,label:`Day ${i+1} · 일정 ${j+1}`,closeAfter:false});
    }

    async function saveTripEdit(btn){
      await persistTripEditDraft({btn,label:'수정 내용',closeAfter:false,closeOnNoChange:false});
    }
    async function openTripHistory(){
 if(blockSampleOnlyFeature('이전 버전 복구'))return;
 if(!mayEditGuide())return;const r=getCurrentTripRecord();if(!r||tripEditBusy)return;tripEditId=r.id;const b=editModal('이전 버전 복구');b.textContent='이전 버전을 불러오는 중…';tripEditBusy=true;try{const room=await editRoom(r.id,false);if(!room){b.textContent='아직 저장된 수정 이력이 없습니다. 여행 수정 후 이용할 수 있습니다.';return;}const client=await liveClient(room.config),wrapper=await liveDecrypt(room,(await liveGet(room,client,'/fields/data')).value);tripEditBase=editProjection(wrapper.value);tripHistoryCache=Array.isArray(wrapper.versions)?wrapper.versions.slice(0,3):[];b.innerHTML='<p class="text-sm">최근 이전 버전 3개를 보관합니다. 복구하면 현재 일정도 이전 버전으로 보관되며 가족 메모·정산·준비물·예약은 유지됩니다.</p>'+ (tripHistoryCache.length?tripHistoryCache.map((v,i)=>`<div class="bg-white rounded-xl border p-3 space-y-2"><b>${escapeHtml(v.snapshot.title)}</b><p class="text-sm">${escapeHtml(v.snapshot.dateRange)} · ${v.snapshot.timelineDays.length}일</p><p class="text-xs text-gray-600">${escapeHtml(new Date(v.at).toLocaleString('ko-KR'))}</p><button class="w-full py-3 rounded-xl bg-navy text-white" onclick="restoreTripVersion(${i})">이 버전으로 복구</button></div>`).join(''):'<p>아직 이전 버전이 없습니다.</p>')+'<div id="trip-edit-status" role="status" class="text-sm"></div>';}catch(e){b.textContent=e.message;}finally{tripEditBusy=false;}}
    async function restoreTripVersion(i){if(tripEditBusy||!tripHistoryCache[i]||!confirm('이전 일정으로 복구할까요? 현재 일정도 최근 이력에 보관됩니다.'))return;tripEditBusy=true;const id=tripEditId;editStatus('복구 중…');try{await editCommit(id,tripEditBase,tripHistoryCache[i].snapshot);tripEditBusy=false;closeTripEditor();refreshEditHeader();liveRefreshPending=true;liveRefresh();showToast('이전 여행 일정을 복구했습니다.');}catch(e){editStatus(e.message);}finally{tripEditBusy=false;}}

const byInviteId=id=>document.getElementById(id);
const TRIAL_STORE='yeogi.try.v1', TRIAL_ENDED_STORE='yeogi.try.ended.v1', DAY_MS=86400000;
const TRIAL_LIMIT=50;
const TRIAL_WORK_INFO='12시간마다 가이드북 5~10개 정도 생성 가능. (수정 횟수에 따라 달라짐 · 한국 시간 0시·12시 초기화)';
const TRIAL_PERSONAL_NOTICE='개인 API 키를 등록하면 체험판이 종료되고, 12시간당 50회 제한 없이 본인 API 키로 앱의 모든 기능을 자유롭게 사용할 수 있습니다.';
const TRIAL_LIMIT_MESSAGE='이 브라우저의 체험 50회를 모두 사용했습니다. 한국 시간 0시·12시에 초기화됩니다. 기존 가이드북 열기와 직접 수정은 계속 가능합니다.';
function terminateTrialOnPersonalKey(){
 if(!liveRead(TRIAL_STORE).code&&!trialSession)return false;
 localStorage.setItem(TRIAL_ENDED_STORE,'1');
 localStorage.removeItem(TRIAL_STORE);trialSession=null;paintTrial();return true;
}
function withTrialWork(run){
 if(working)return;
 if(trialActive()&&navigator.locks)return navigator.locks.request('yeogi-guide',{ifAvailable:true},lock=>lock?run():showToast('다른 창에서 AI 작업을 진행하고 있습니다.',true));
 return run();
}
function recordTrialUse(quota){
 const period=trialPeriod(),saved=liveRead(quota.name);
 const count=saved.period===period?Math.max(0,Math.floor(Number(saved.count)||0)):0;
 localStorage.setItem(quota.name,JSON.stringify({period,count:Math.min(TRIAL_LIMIT,count+1)}));
 paintTrial();
}
let trialSession=null;
const inviteBase=()=>location.href.split(/[?#]/)[0];
async function inviteInfo(code){
 if(!/^[a-zA-Z0-9_-]{20}$/.test(code))throw Error('대소문자를 구분해 20자리 코드를 확인해 주세요.');
 const digest=async prefix=>bytesToBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(prefix+code))));
 const config=liveValidConfig(LIVE_PUBLIC),client=await liveClient(config);
 return {config,client,id:await digest('yeogi/id/1/'),secret:await digest('yeogi/key/1/'),v:2};
}
async function inviteCall(i,path,data){
 const r=await liveRequest(i.config,i.client,path,data===undefined?'GET':'PUT',data);
 if(!r.ok)throw Error('초대 정보를 확인하지 못했습니다 ('+r.status+'). 링크 만료 여부와 초대용 저장 규칙을 확인해 주세요.');
 return r.json();
}
async function newInvite(kind,value){
 const code=liveRandom(15),i=await inviteInfo(code);
 const pack=await liveCrypt(i,{kind,value});
 if(pack.cipher.length>8192)throw Error('초대 링크에 담을 수 있는 정보량을 초과했습니다.');
 const result=await inviteCall(i,'yogiInvites/'+i.id,{...pack,kind,created:{'.sv':'timestamp'}});
 return {code,url:inviteBase()+'#i='+code,end:result.created+(kind==='trial'?60:90)*DAY_MS};
}
