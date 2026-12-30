function minutesToHHMM(mins){
  const clamped=Math.max(0,Math.min(23*60+55,Math.round(mins)));
  const h=Math.floor(clamped/60),m=clamped%60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

function suggestNewEventTimes(events,insertIndex){
  const list=Array.isArray(events)?events:[];
  const prevEv=list[insertIndex-1];
  const nextEv=list[insertIndex];
  const prevPair=prevEv?parseEventTimePair(prevEv.time):null;
  const nextPair=nextEv?parseEventTimePair(nextEv.time):null;
  const prevEnd=prevPair&&prevPair.hasStart?parseMinutesSafe(prevPair.hasEnd?prevPair.end:prevPair.start):null;
  const nextStart=nextPair&&nextPair.hasStart?parseMinutesSafe(nextPair.start):null;

  if(prevEnd!==null&&nextStart!==null){
    if(nextStart-prevEnd>=15){
      return {start:minutesToHHMM(prevEnd),end:minutesToHHMM(Math.min(nextStart,prevEnd+60))};
    }
    return {start:minutesToHHMM(prevEnd),end:minutesToHHMM(prevEnd+60)};
  }
  if(prevEnd!==null){
    return {start:minutesToHHMM(prevEnd),end:minutesToHHMM(prevEnd+60)};
  }
  if(nextStart!==null){
    const s=Math.max(0,nextStart-60);
    return {start:minutesToHHMM(s),end:minutesToHHMM(Math.max(s+30,nextStart))};
  }
  return {start:'09:00',end:'10:00'};
}

function detectEventOverlapWarning(events,evIdx){
  const ev=events?.[evIdx];
  if(!ev)return '';
  const pair=parseEventTimePair(ev.time);
  if(!pair.hasStart||!pair.hasEnd)return '';
  const s1=parseMinutesSafe(pair.start),e1=parseMinutesSafe(pair.end);
  if(s1===null||e1===null)return '';
  const warnings=[];
  if(s1>=e1)warnings.push('시작·종료 시간 역전');
  (events||[]).forEach((other,idx)=>{
    if(idx===evIdx)return;
    const op=parseEventTimePair(other.time);
    if(!op.hasStart||!op.hasEnd)return;
    const s2=parseMinutesSafe(op.start),e2=parseMinutesSafe(op.end);
    if(s2===null||e2===null)return;
    const a1=Math.min(s1,e1),b1=Math.max(s1,e1);
    const a2=Math.min(s2,e2),b2=Math.max(s2,e2);
    if(a1<b2&&b1>a2){
      warnings.push(`일정 ${idx+1}(${other.title||'일정'})과 시간 겹침`);
    }
  });
  return warnings.join(' · ');
}

function detectDraftOverlapWarning(events,startTime,endTime){
  const s1=parseMinutesSafe(startTime),e1=parseMinutesSafe(endTime);
  if(s1===null||e1===null)return '';
  const warnings=[];
  if(s1>=e1)warnings.push('시작·종료 시간 역전');
  (events||[]).forEach((other,idx)=>{
    const op=parseEventTimePair(other.time);
    if(!op.hasStart||!op.hasEnd)return;
    const s2=parseMinutesSafe(op.start),e2=parseMinutesSafe(op.end);
    if(s2===null||e2===null)return;
    const a1=Math.min(s1,e1),b1=Math.max(s1,e1);
    const a2=Math.min(s2,e2),b2=Math.max(s2,e2);
    if(a1<b2&&b1>a2){
      warnings.push(`일정 ${idx+1}(${other.title||'일정'})과 시간 겹침`);
    }
  });
  return warnings.join(' · ');
}

function serializeEventToMemoText(ev){
  const sections=[];
  const desc=String(ev?.desc||'').trim();
  if(desc)sections.push(desc);
  const allTips=[];
  const trTip=String(ev?.transit?.tip||'').trim();
  if(trTip)allTips.push(trTip);
  if(Array.isArray(ev?.tips)){
    ev.tips.forEach(t=>{
      const s=String(t||'').trim();
      if(s&&!allTips.includes(s))allTips.push(s);
    });
  }
  if(allTips.length){
    sections.push(allTips.map(t=>`- ${t}`).join('\n'));
  }
  return sections.join('\n\n');
}

function parseMemoTextToDescAndTips(text){
  const rawLines=String(text||'').replace(/\r\n/g,'\n').split('\n');
  const descLines=[];
  const tips=[];
  for(let i=0;i<rawLines.length;i++){
    const trimmed=rawLines[i].trim();
    if(!trimmed)continue;
    const bulletMatch=trimmed.match(/^(?:[-•·*])\s+(.*)$/);
    if(bulletMatch){
      const tipText=bulletMatch[1].trim();
      if(tipText)tips.push(tipText);
      continue;
    }
    descLines.push(trimmed);
  }
  return {desc:descLines.join('\n'),tips};
}

function renderEventTransitHtml(ev,isDomestic){
  const tr=ev?.transit;
  if(!tr||(!tr.route&&!tr.mode&&!tr.duration&&!tr.tip))return '';
  let carNaviBoxHtml='';
  if(isDomestic&&/자차|렌터카|차량|운전/.test(`${tr.mode||''} ${ev.title||''}`)){
    const routeParts=String(tr.route||'').split(/→|->/).map(s=>s.trim()).filter(Boolean);
    const destTarget=routeParts.length>1?routeParts[routeParts.length-1]:String(ev.title||'').replace(/^.*?(?:에서|→)\s*/,'').replace(/\s*(?:으로|로)?\s*(?:자차|렌터카)?\s*이동.*$/,'').trim();
    if(destTarget){
      carNaviBoxHtml=`<div class="pt-2 border-t border-sky-200/80">${renderKoreanNaviButtonsHtml(destTarget,'','',`목적지(${destTarget}) 내비 바로 시작`)}</div>`;
    }
  }
  const modeText=String(tr.mode||'이동 경로').replace(/^#\s*/,'').trim();
  const icon=transitIconForLabel(modeText);
  return `
    <div class="event-transit">
      <div class="event-transit-meta"><span aria-hidden="true">${icon}</span> <strong>${escapeHtml(modeText)}</strong>${tr.duration?`<span>· ${escapeHtml(tr.duration)}</span>`:''}</div>
      ${tr.route?`<div class="event-transit-route">${escapeHtml(tr.route)}</div>`:''}
      ${tr.tip?`<ul class="event-note" aria-label="이동 안내"><li>${escapeHtml(tr.tip)}</li></ul>`:''}
      ${carNaviBoxHtml}
    </div>`;
}

function normalizeInlineBadge(rawBadge){
  const cur=String(rawBadge||'📍 일정').trim();
  if(isMoveBadge(cur))return `${moveBadgeIcon(cur)} 이동`;
  const list=typeof EVENT_KIND_OPTIONS!=='undefined'?EVENT_KIND_OPTIONS:['📍 일정','🚆 이동','🍽️ 식당','☕ 카페','🍸 바','🛍️ 쇼핑','🏞️ 명소','🎡 체험','🏛️ 전시','🏨 숙소','🌿 휴식','🎫 예약'];
  if(list.includes(cur))return cur;
  const matched=list.find(opt=>opt.endsWith(' '+cur));
  return matched||cur;
}

function editBadgeLabel80(badge,label){
 const option=isMoveBadge(badge)&&MOVE_BADGE_ICONS.find(m=>m.icon===moveBadgeIcon(badge));
 return option?option.icon+' '+option.label:label;
}
function syncInlineBadgeTriggerDom(evKey){
  if(!inlineEditDraft)return;
  const btn=document.getElementById(`inline-badge-btn-${evKey}`);
  const pop=document.getElementById(`inline-badge-popover-${evKey}`);
  const curBadge=normalizeInlineBadge(inlineEditDraft.badge);
  const pres=eventBadgePresentation(curBadge);
  if(btn){
    btn.dataset.placeCategory=pres.category;
    btn.innerHTML=`<span>${escapeHtml(editBadgeLabel80(curBadge,pres.text))}</span><span class="inline-badge-caret" aria-hidden="true">▾</span>`;
  }
  if(pop){
    const isMove=isMoveBadge(curBadge);
    const kindList=typeof EVENT_KIND_OPTIONS!=='undefined'?EVENT_KIND_OPTIONS:['📍 일정','🚆 이동','🍽️ 식당','☕ 카페','🍸 바','🛍️ 쇼핑','🏞️ 명소','🎡 체험','🏛️ 전시','🏨 숙소','🌿 휴식','🎫 예약'];
    const activeKind=isMove?'🚆 이동':(kindList.includes(curBadge)?curBadge:'__new_kind__');
    pop.querySelectorAll('[data-kind-choice]').forEach(el=>el.classList.toggle('is-active',el.dataset.kindChoice===activeKind));
    const moveSub=document.getElementById(`inline-popover-move-${evKey}`);
    const customSub=document.getElementById(`inline-popover-custom-${evKey}`);
    if(moveSub){
      moveSub.hidden=!isMove;
      const ic=moveBadgeIcon(curBadge);
      moveSub.querySelectorAll('[data-move-icon]').forEach(el=>el.classList.toggle('is-active',el.dataset.moveIcon===ic));
    }
    if(customSub){
      customSub.hidden=activeKind!=='__new_kind__'&&!inlineEditDraft.customBadgeOpen;
    }
  }
}

function toggleInlineBadgePopover(evKey,evt){
  if(evt)evt.stopPropagation();
  if(!inlineEditDraft)return;
  const pop=document.getElementById(`inline-badge-popover-${evKey}`);
  const btn=document.getElementById(`inline-badge-btn-${evKey}`);
  if(!pop)return;
  const nextOpen=pop.hidden;
  pop.hidden=!nextOpen;
  inlineEditDraft.badgePopoverOpen=nextOpen;
  btn?.setAttribute('aria-expanded',String(nextOpen));
  if(nextOpen)syncInlineBadgeTriggerDom(evKey);
}

function closeInlineBadgePopovers(){
  document.querySelectorAll('.inline-badge-popover:not([hidden])').forEach(el=>{el.hidden=true;});
  document.querySelectorAll('.inline-badge-trigger[aria-expanded="true"]').forEach(el=>el.setAttribute('aria-expanded','false'));
  if(inlineEditDraft){
    inlineEditDraft.badgePopoverOpen=false;
    inlineEditDraft.customBadgeOpen=false;
  }
}

if(!window.__inlineBadgePopoverBound){
  window.__inlineBadgePopoverBound=true;
  document.addEventListener('click',e=>{
    if(!e.target.closest('.inline-badge-wrap'))closeInlineBadgePopovers();
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')closeInlineBadgePopovers();
  });
}

function selectInlineKindChoice(evKey,choice,evt){
  if(evt)evt.stopPropagation();
  if(!inlineEditDraft)return;
  if(choice==='__new_kind__'){
    inlineEditDraft.customBadgeOpen=true;
    const customSub=document.getElementById(`inline-popover-custom-${evKey}`);
    const moveSub=document.getElementById(`inline-popover-move-${evKey}`);
    if(moveSub)moveSub.hidden=true;
    if(customSub){
      customSub.hidden=false;
      document.getElementById(`inline-badge-custom-${evKey}`)?.focus();
    }
    document.getElementById(`inline-badge-popover-${evKey}`)?.querySelectorAll('[data-kind-choice]').forEach(el=>el.classList.toggle('is-active',el.dataset.kindChoice==='__new_kind__'));
    return;
  }
  inlineEditDraft.customBadgeOpen=false;
  if(choice==='🚆 이동'){
    if(!isMoveBadge(inlineEditDraft.badge))inlineEditDraft.badge='🚆 이동';
    syncInlineBadgeTriggerDom(evKey);
    return;
  }
  inlineEditDraft.badge=choice;
  syncInlineBadgeTriggerDom(evKey);
  closeInlineBadgePopovers();
}

function selectInlineMoveIcon(evKey,icon,evt){
  if(evt)evt.stopPropagation();
  if(!inlineEditDraft)return;
  inlineEditDraft.badge=`${icon} 이동`;
  inlineEditDraft.transitModeSelect=MOVE_BADGE_ICONS.find(m=>m.icon===icon)?.transit||'기차';
  inlineEditDraft.hasTransit=true;
  inlineEditDraft.badgePopoverOpen=false;
  inlineEditDraft.customBadgeOpen=false;
  renderDaySelectorAndTimeline();
}

function applyInlineCustomBadge(evKey,evt){
  if(evt)evt.stopPropagation();
  if(!inlineEditDraft)return;
  const inp=document.getElementById(`inline-badge-custom-${evKey}`);
  const val=(inp?inp.value:'').trim();
  if(!val){showToast('범주 이름을 입력해 주세요.',true);inp?.focus();return;}
  inlineEditDraft.badge=val;
  inlineEditDraft.customBadgeOpen=false;
  syncInlineBadgeTriggerDom(evKey);
  closeInlineBadgePopovers();
}

function toggleInlineTransitEditor(evKey,enable){
  if(!inlineEditDraft)return;
  inlineEditDraft.hasTransit=!!enable;
  if(enable&&!inlineEditDraft.transitModeSelect){
    inlineEditDraft.transitModeSelect=defaultTransitModeForBadge(inlineEditDraft.badge);
    inlineEditDraft.transitModeCustom='';
  }
  renderDaySelectorAndTimeline();
  if(enable){
    document.querySelector('.travel80')?.setAttribute('open','');
    document.getElementById(`inline-transit-dur-${evKey}`)?.focus();
  }
}

function onInlineTransitModeChange(evKey,sel){
  if(!inlineEditDraft)return;
  inlineEditDraft.transitModeSelect=sel.value;
  const customEl=document.getElementById(`inline-transit-custom-${evKey}`);
  if(customEl){
    customEl.hidden=sel.value!=='__custom__';
    if(!customEl.hidden)customEl.focus();
  }
}

function insertArrowInTransitRoute(evKey){
  if(!inlineEditDraft)return;
  const inp=document.getElementById(`inline-transit-route-${evKey}`);
  const cur=inp?inp.value:(inlineEditDraft.transitRoute||'');
  const start=inp&&typeof inp.selectionStart==='number'?inp.selectionStart:cur.length;
  const end=inp&&typeof inp.selectionEnd==='number'?inp.selectionEnd:start;
  const before=cur.slice(0,start);
  const after=cur.slice(end);
  const needLead=before.length>0&&!/\s$/.test(before);
  const needTrail=!after.startsWith(' ');
  const ins=(needLead?' ':'')+'→'+(needTrail?' ':'');
  const next=before+ins+after;
  const nextPos=before.length+ins.length;
  inlineEditDraft.transitRoute=next;
  if(inp){
    inp.value=next;
    inp.focus();
    try{inp.setSelectionRange(nextPos,nextPos);}catch(e){}
  }
}

function travelSummary80(d){
 const mode=d.transitModeSelect==='__custom__'?d.transitModeCustom:TRANSIT_MODE_OPTIONS.find(x=>x.value===d.transitModeSelect)?.label;
 return [mode||'이동 정보',d.transitDuration,d.transitRoute].filter(Boolean).join(' · ');
}
function renderInlineEditorParts(evKey,draft){
  const kindChoices=typeof EVENT_KIND_OPTIONS!=='undefined'?EVENT_KIND_OPTIONS:['📍 일정','🚆 이동','🍽️ 식당','☕ 카페','🍸 바','🛍️ 쇼핑','🏞️ 명소','🎡 체험','🏛️ 전시','🏨 숙소','🌿 휴식','🎫 예약'];
  const curBadge=normalizeInlineBadge(draft.badge);
  const curBadgePres=eventBadgePresentation(curBadge);
  const isMoveCategory=isMoveBadge(curBadge);
  const curMoveIcon=moveBadgeIcon(curBadge);
  const activeKindChoice=isMoveCategory?'🚆 이동':(kindChoices.includes(curBadge)?curBadge:'__new_kind__');
  const showCustomBadgeInput=activeKindChoice==='__new_kind__'||!!draft.customBadgeOpen;
  const saveLabel=draft.isNew?'일정 추가':'저장';

  const headerTitleHtml = `
    <div class="inline-header-edit-row">
      <div class="event-time-stack">${['start','end'].map(slot=>`<button type="button" class="event-time-btn" title="${slot==='start'?'시작':'종료'} 시간 변경" onclick="openInlineDraftTimeClock('${slot}')">${escapeHtml(draft[slot+'Time'])}</button>`).join(' – ')}</div>
      <div class="inline-badge-wrap">
        <button type="button" id="inline-badge-btn-${evKey}" class="place-tone place-kind event-kind inline-badge-trigger" data-place-category="${curBadgePres.category}" aria-haspopup="true" aria-expanded="${draft.badgePopoverOpen?'true':'false'}" onclick="toggleInlineBadgePopover('${evKey}',event)" title="범주 및 이동 아이콘 변경">
          <span>${escapeHtml(editBadgeLabel80(curBadge,curBadgePres.text))}</span><span class="inline-badge-caret" aria-hidden="true">▾</span>
        </button>
        <div id="inline-badge-popover-${evKey}" class="inline-badge-popover" ${draft.badgePopoverOpen?'':'hidden'} onclick="event.stopPropagation()">
          <div class="inline-popover-title">일정 범주 선택</div>
          <div class="inline-popover-grid">
            ${kindChoices.map(k=>`<button type="button" class="inline-popover-chip${k===activeKindChoice?' is-active':''}" data-kind-choice="${escapeHtml(k)}" onclick="selectInlineKindChoice('${evKey}',${jsStringAttr(k)},event)">${escapeHtml(k)}</button>`).join('')}
            <button type="button" class="inline-popover-chip${activeKindChoice==='__new_kind__'?' is-active':''}" data-kind-choice="__new_kind__" onclick="selectInlineKindChoice('${evKey}','__new_kind__',event)">＋ 직접 입력</button>
          </div>
          <div id="inline-popover-move-${evKey}" class="inline-popover-sub" ${isMoveCategory?'':'hidden'}>
            <div class="inline-popover-title">이동 배지 아이콘</div>
            <div class="inline-popover-grid">
              ${MOVE_BADGE_ICONS.map(m=>`<button type="button" class="inline-popover-chip${m.icon===curMoveIcon?' is-active':''}" data-move-icon="${escapeHtml(m.icon)}" onclick="selectInlineMoveIcon('${evKey}',${jsStringAttr(m.icon)},event)">${m.icon}<span>${escapeHtml(m.label)}</span></button>`).join('')}
            </div>
          </div>
          <div id="inline-popover-custom-${evKey}" class="inline-popover-sub" ${showCustomBadgeInput?'':'hidden'}>
            <div class="inline-popover-title">새 범주 이름</div>
            <div class="inline-popover-custom-row">
              <input id="inline-badge-custom-${evKey}" class="inline-popover-custom-input" value="${escapeHtml(activeKindChoice==='__new_kind__'?curBadge:'')}" placeholder="예: 야경, 온천" onkeydown="if(event.key==='Enter'){event.preventDefault();applyInlineCustomBadge('${evKey}',event);}">
              <button type="button" class="inline-btn-save" onclick="applyInlineCustomBadge('${evKey}',event)">적용</button>
            </div>
          </div>
        </div>
      </div>
    </div>
    ${draft.warning80?'<div class="event-overlap-warn">'+escapeHtml(draft.warning80)+'</div>':''}
      <input id="inline-title-${evKey}" class="inline-title-input" value="${escapeHtml(draft.title)}" oninput="inlineEditDraft.title=this.value" placeholder="${draft.isNew?'새 일정 제목 (예: 후쿠오카 타워 관람)':'일정 제목'}">`;
  const headerActionsHtml='';
  const transitEditorHtml = draft.hasTransit ? `
    <div class="inline-transit-editor" aria-label="이동 안내 편집">
      <select id="inline-transit-mode-${evKey}" class="inline-transit-select" aria-label="이동 수단" onchange="onInlineTransitModeChange('${evKey}',this)">
        ${TRANSIT_MODE_OPTIONS.map(o=>`<option value="${escapeHtml(o.value)}" ${o.value===draft.transitModeSelect?'selected':''}>${escapeHtml(o.label)}</option>`).join('')}
        <option value="__custom__" ${draft.transitModeSelect==='__custom__'?'selected':''}>🧭 직접 입력</option>
      </select>
      <input id="inline-transit-custom-${evKey}" class="inline-transit-custom" ${draft.transitModeSelect==='__custom__'?'':'hidden'} value="${escapeHtml(draft.transitModeCustom)}" oninput="inlineEditDraft.transitModeCustom=this.value" placeholder="이동 수단">
      <input id="inline-transit-dur-${evKey}" class="inline-transit-dur" value="${escapeHtml(draft.transitDuration)}" oninput="inlineEditDraft.transitDuration=this.value" placeholder="소요 (예: 약 15분)">
      <div class="inline-transit-route-wrap">
        <input id="inline-transit-route-${evKey}" class="inline-transit-route" value="${escapeHtml(draft.transitRoute)}" oninput="inlineEditDraft.transitRoute=this.value" placeholder="경로 (예: 출발지 → 도착지)">
        <button type="button" class="inline-route-arrow-btn" onclick="insertArrowInTransitRoute('${evKey}')" title="화살표(→) 삽입">→</button>
      </div>
      <button type="button" class="inline-transit-remove" onclick="toggleInlineTransitEditor('${evKey}',false)" title="이동 안내 제거">이동 삭제</button>
    </div>` : `
    <div class="inline-add-transit-row">
      <button type="button" class="inline-add-transit-btn" onclick="toggleInlineTransitEditor('${evKey}',true)">＋ 이동 경로 추가</button>
    </div>`;

  const footerLeftHtml = draft.isNew
    ? ''
    : `<button type="button" class="inline-btn-mini" onclick="moveTimelineEventOrder(${draft.dayIndex},${draft.eventIndex},-1)" title="위로 이동">↑ 위로 이동</button>
       <button type="button" class="inline-btn-mini" onclick="moveTimelineEventOrder(${draft.dayIndex},${draft.eventIndex},1)" title="아래로 이동">↓ 아래로 이동</button>
       <button type="button" class="inline-btn-mini ux-danger" onclick="deleteTimelineEventInline(${draft.dayIndex},${draft.eventIndex})">삭제</button>`;

  const inlineBodyEditorHtml = `
    <div class="inline-inplace-body">
      <textarea id="inline-body-${evKey}" class="inline-edit-textarea" oninput="inlineEditDraft.bodyText=this.value" placeholder="일정 설명을 적고, 팁은 새 줄에 '- '로 시작해 적어주세요.">${escapeHtml(draft.bodyText)}</textarea>
      <details class="symbols80"><summary>☺　기호</summary>
      <div class="inline-tag-chips is-scroll-row">
        <span class="inline-chips-label">기호 삽입</span>
        ${INLINE_SYMBOL_CHIPS.map((c,idx)=>`<button type="button" class="inline-symbol-chip" onclick="insertInlineSymbol(${idx})" title="${escapeHtml(c.title)}">${escapeHtml(c.label)}</button>`).join('')}
      </div>
      </details>
      ${draft.hasTransit?`<details class="travel80" oninput="this.querySelector('summary').textContent=travelSummary80(inlineEditDraft)" onchange="this.querySelector('summary').textContent=travelSummary80(inlineEditDraft)"><summary>${escapeHtml(travelSummary80(draft))}</summary>${transitEditorHtml}</details>`:transitEditorHtml}
      ${draft.places80||''}
      <div class="inline-edit-footer">
        <div>${footerLeftHtml?`<details class="more80"><summary>•••　더보기</summary><div>${footerLeftHtml}</div></details>`:''}</div>
        <div class="inline-edit-right">
          <button type="button" class="inline-btn-cancel" onclick="cancelInlineEventEdit()">취소</button>
          <button type="button" class="inline-btn-save" onclick="saveInlineEventEdit('${evKey}')">${saveLabel}</button>
        </div>
      </div>
    </div>`;

  return {headerTitleHtml,headerActionsHtml,inlineBodyEditorHtml};
}

function renderInlineNewEventCardHtml(events,dayIndex,insertIndex){
  if(!inlineEditDraft||!inlineEditDraft.isNew)return '';
  const evKey=inlineEditDraft.evKey;
  if(inlineEditingKey!==evKey||inlineEditDraft.dayIndex!==dayIndex||inlineEditDraft.insertIndex!==insertIndex)return '';
  const warn=detectDraftOverlapWarning(events,inlineEditDraft.startTime,inlineEditDraft.endTime);
  inlineEditDraft.warning80=warn;
  const {headerTitleHtml,headerActionsHtml,inlineBodyEditorHtml}=renderInlineEditorParts(evKey,inlineEditDraft);
  return `
    <article class="timeline-event is-editing is-new-inline" id="inline-new-card-${evKey}">
      <div class="event-content is-editing">
        <div class="event-card-header">
          ${headerTitleHtml}
          ${headerActionsHtml}
        </div>
        ${inlineBodyEditorHtml}
      </div>
    </article>`;
}

function openInlineTimelineInsert(dayIndex,insertIndex){
  if(!mayEditGuide()||tripEditBusy||working)return;
  const day=currentTripData?.timelineDays?.[dayIndex];
  const events=day?.events||[];
  if(!day||insertIndex<0||insertIndex>events.length)return;
  const suggested=suggestNewEventTimes(events,insertIndex);
  const evKey=`new_${dayIndex}_${insertIndex}`;
  inlineEditingKey=evKey;
  inlineEditDraft={
    tripId:currentTripId,
    isNew:true,
    evKey,
    dayIndex,
    insertIndex,
    eventIndex:-1,
    startTime:suggested.start,
    endTime:suggested.end,
    title:'',
    badge:'📍 일정',
    badgePopoverOpen:false,
    customBadgeOpen:false,
    hasTransit:false,
    transitModeSelect:'도보',
    transitModeCustom:'',
    transitDuration:'',
    transitRoute:'',
    bodyText:''
  };
  renderDaySelectorAndTimeline();
  const card=document.getElementById(`inline-new-card-${evKey}`);
  const titleEl=document.getElementById(`inline-title-${evKey}`);
  if(card)card.scrollIntoView({behavior:'smooth',block:'nearest'});
  titleEl?.focus({preventScroll:true});
}

function openTimelineEventEditor(dayIndex,eventIndex){
  if(!mayEditGuide())return;
  if(tripEditBusy)return;
  const ev=currentTripData?.timelineDays?.[dayIndex]?.events?.[eventIndex];
  if(!ev)return;
  const pair=parseEventTimePair(ev.time);
  const tr=ev.transit;
  const hasTransit=!!(tr&&(tr.mode||tr.duration||tr.route));
  const resolvedMode=hasTransit?resolveTransitModeDraft(tr.mode):{modeSelect:defaultTransitModeForBadge(ev.badge),modeCustom:''};
  const evKey=`${dayIndex}_${eventIndex}`;
  inlineEditingKey=evKey;
  inlineEditDraft={
    tripId:currentTripId,
    isNew:false,
    evKey,
    dayIndex,
    insertIndex:-1,
    eventIndex,
    startTime:pair.start,
    endTime:pair.end,
    title:ev.title||'',
    badge:normalizeInlineBadge(ev.badge),
    badgePopoverOpen:false,
    customBadgeOpen:false,
    hasTransit,
    transitModeSelect:resolvedMode.modeSelect,
    transitModeCustom:resolvedMode.modeCustom,
    transitDuration:String(tr?.duration||'').trim(),
    transitRoute:String(tr?.route||'').trim(),
    bodyText:serializeEventToMemoText(ev)
  };
  renderDaySelectorAndTimeline();
  document.getElementById(`inline-title-${evKey}`)?.focus();
}

function cancelInlineEventEdit(){
  inlineEditingKey=null;
  inlineEditDraft=null;
  renderDaySelectorAndTimeline();
}

function insertTextAtInlineCursor(rawText,opts={}){
  if(!inlineEditDraft)return;
  const ta=document.getElementById(`inline-body-${inlineEditDraft.evKey}`);
  const cur=ta?ta.value:(inlineEditDraft.bodyText||'');
  const start=ta&&typeof ta.selectionStart==='number'?ta.selectionStart:cur.length;
  const end=ta&&typeof ta.selectionEnd==='number'?ta.selectionEnd:start;
  const before=cur.slice(0,start);
  const after=cur.slice(end);
  let ins=String(rawText||'');
  if(opts.lineStart&&before.length>0&&!before.endsWith('\n')){
    ins='\n'+ins;
  }
  if(opts.padSpaces){
    const needLead=before.length>0&&!/[\s\n]$/.test(before);
    const needTrail=!after.startsWith(' ');
    ins=(needLead?' ':'')+ins+(needTrail?' ':'');
  }
  const next=before+ins+after;
  const nextPos=before.length+ins.length;
  inlineEditDraft.bodyText=next;
  if(ta){
    ta.value=next;
    ta.focus();
    try{ta.setSelectionRange(nextPos,nextPos);}catch(e){}
  }
}

function insertInlineSymbol(idx){
  const chip=INLINE_SYMBOL_CHIPS[idx];
  if(!chip)return;
  insertTextAtInlineCursor(chip.text,{padSpaces:!!chip.padSpaces,lineStart:!!chip.lineStart});
}

async function saveInlineEventEdit(evKey){
  if(!mayEditGuide()||tripEditBusy)return;
  const rec=getCurrentTripRecord();if(!rec)return;
  const draft=inlineEditDraft;
  if(!draft||draft.evKey!==evKey||draft.tripId!==rec.id)return;
  const dayIndex=draft.dayIndex;
  const titleInput=document.getElementById(`inline-title-${evKey}`);
  const bodyTextarea=document.getElementById(`inline-body-${evKey}`);

  const title=(titleInput?titleInput.value:draft.title||'').trim();
  if(!title){showToast('일정 제목을 입력해 주세요.',true);titleInput?.focus();return;}
  let badge=(draft.badge||'📍 일정').trim()||'📍 일정';
  const bodyText=bodyTextarea?bodyTextarea.value:(draft.bodyText||'');
  const parsed=parseMemoTextToDescAndTips(bodyText);
  const startTime=draft.startTime||'09:00';
  const endTime=draft.endTime||'10:00';

  let transit=null;
  if(draft.hasTransit){
    const selEl=document.getElementById(`inline-transit-mode-${evKey}`);
    const custEl=document.getElementById(`inline-transit-custom-${evKey}`);
    const durEl=document.getElementById(`inline-transit-dur-${evKey}`);
    const routeEl=document.getElementById(`inline-transit-route-${evKey}`);
    const selVal=selEl?selEl.value:(draft.transitModeSelect||'도보');
    const mode=(selVal==='__custom__'?(custEl?custEl.value:draft.transitModeCustom||''):selVal).trim();
    const duration=(durEl?durEl.value:draft.transitDuration||'').trim();
    const route=(routeEl?routeEl.value:draft.transitRoute||'').trim();
    if(mode||duration||route){
      transit={mode:mode||'이동',duration,route,tip:''};
    }
  }

  const data=editClone(rec.data);
  const day=data.timelineDays?.[dayIndex];
  if(!day)return;
  const events=day.events||=[];
  let savedIdx=draft.eventIndex;

  if(draft.isNew){
    const newEv={time:`${startTime} ~ ${endTime}`,title,badge,desc:parsed.desc,tips:parsed.tips,places:[]};
    if(transit)newEv.transit=transit;
    savedIdx=Math.max(0,Math.min(events.length,draft.insertIndex));
    events.splice(savedIdx,0,newEv);
  }else{
    const ev=events[draft.eventIndex];
    if(!ev)return;
    ev.time=`${startTime} ~ ${endTime}`;
    ev.title=title;
    ev.badge=badge;
    ev.desc=parsed.desc;
    ev.tips=parsed.tips;
    if(transit)ev.transit=transit;
    else delete ev.transit;
  }

  const base=editProjection(rec.data);
  const next=editProjection(data);
  tripEditBusy=true;
  try{
    if(liveRead(LIVE_ROOMS)[rec.id]){
      await editCommit(rec.id,base,next);
    }else{
      rec.data=editApply(rec.data,next);
      upsertTrip(rec);
    }
    const wasNew=!!draft.isNew;
    inlineEditingKey=null;
    inlineEditDraft=null;
    currentTripData=getCurrentTripRecord().data;
    renderDaySelectorAndTimeline();
    const warn=detectEventOverlapWarning(currentTripData.timelineDays[dayIndex].events,savedIdx);
    if(warn)showToast(`${wasNew?'추가':'저장'}되었지만 시간 경고가 있습니다: ${warn}`,true);
    else showToast(wasNew?'새 일정을 추가했습니다.':'일정을 저장했습니다.');
  }catch(e){
    showToast(e.message||'저장에 실패했습니다.',true);
  }finally{
    tripEditBusy=false;
  }
}

async function moveTimelineEventOrder(dayIndex,eventIndex,delta){
  if(!mayEditGuide()||tripEditBusy)return;
  const rec=getCurrentTripRecord();if(!rec)return;
  const data=editClone(rec.data);
  const list=data.timelineDays?.[dayIndex]?.events;
  if(!Array.isArray(list))return;
  const targetIdx=eventIndex+delta;
  if(targetIdx<0||targetIdx>=list.length)return;
  [list[eventIndex],list[targetIdx]]=[list[targetIdx],list[eventIndex]];
  const base=editProjection(rec.data);
  const next=editProjection(data);
  tripEditBusy=true;
  try{
    if(liveRead(LIVE_ROOMS)[rec.id])await editCommit(rec.id,base,next);
    else{rec.data=editApply(rec.data,next);upsertTrip(rec);}
    const nextKey=`${dayIndex}_${targetIdx}`;
    inlineEditingKey=nextKey;
    if(inlineEditDraft){
      inlineEditDraft.evKey=nextKey;
      inlineEditDraft.eventIndex=targetIdx;
    }
    currentTripData=getCurrentTripRecord().data;
    renderDaySelectorAndTimeline();
    showToast('일정 순서를 변경했습니다.');
  }catch(e){showToast(e.message||'순서 변경 실패',true);}
  finally{tripEditBusy=false;}
}

async function deleteTimelineEventInline(dayIndex,eventIndex){
  if(!mayEditGuide()||tripEditBusy)return;
  if(!confirm('이 일정을 삭제할까요?'))return;
  const rec=getCurrentTripRecord();if(!rec)return;
  const data=editClone(rec.data);
  const list=data.timelineDays?.[dayIndex]?.events;
  if(!Array.isArray(list))return;
  list.splice(eventIndex,1);
  const base=editProjection(rec.data);
  const next=editProjection(data);
  tripEditBusy=true;
  try{
    if(liveRead(LIVE_ROOMS)[rec.id])await editCommit(rec.id,base,next);
    else{rec.data=editApply(rec.data,next);upsertTrip(rec);}
    inlineEditingKey=null;
    inlineEditDraft=null;
    currentTripData=getCurrentTripRecord().data;
    renderDaySelectorAndTimeline();
    showToast('일정을 삭제했습니다.');
  }catch(e){showToast(e.message||'삭제 실패',true);}
  finally{tripEditBusy=false;}
}

function clockText81(v){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))return '시간 선택';
 const h=+v.slice(0,2);
 return (h<12?'오전 ':'오후 ')+String(h%12||12).padStart(2,'0')+v.slice(2);
}
function ticketClock81(slot,label){
 const rail=slot==='dep'||slot==='arr',state=rail?teState:reState;
 const h=slot+'H',m=slot+'M';
 openClockWheelSheet(state[h]+':'+state[m],label,v=>{
  [state[h],state[m]]=v?v.split(':'):['',''];
  state.error='';
  if(rail){
   state.confirmNextDay=false;
   document.getElementById('te-nextday-confirm').checked=false;
   syncTrainEditorLiveUI();
  }else syncRentalEditorLiveUI();
 },true);
}
function flightClock81(i,j){
 const leg=feState.legs[i];
 openClockWheelSheet(leg.times[j],(j?'도착':'출발')+' 시간 · 현지 시각',v=>{
  leg.times[j]=v;feState.error='';renderFlightEditorModal();
 },true);
}
function anchorClock81(sel){
 const btn=sel.nextElementSibling;
 const update=()=>{btn.hidden=!sel.selectedOptions[0]?.classList.contains('exact81');btn.textContent=clockText81(sel.value);sel.dataset.last=sel.value};
 const pick=()=>openClockWheelSheet(sel.value,'활동 시작 시간',v=>{
  sel.querySelector('.exact81')?.remove();
  const o=new Option('지정 시각',v,false,true);o.className='exact81';sel.add(o);sel.value=v;update();
 });
 sel.onchange=()=>{if(sel.value==='pick81'){sel.value=sel.dataset.last;pick()}else update()};
 btn.onclick=pick;update();
}
function ensureClockSheetDom(){
  let backdrop=document.getElementById('clock-wheel-sheet');
  if(backdrop)return backdrop;
  backdrop=document.createElement('dialog');
  backdrop.setAttribute('aria-labelledby','clock-sheet-title');
  backdrop.oncancel=e=>{e.preventDefault();closeClockWheelSheet()};
  backdrop.id='clock-wheel-sheet';
  backdrop.className='clock-sheet-backdrop';
  backdrop.hidden=true;
  backdrop.addEventListener('click',e=>{if(e.target===backdrop)closeClockWheelSheet();});
  backdrop.innerHTML=`
    <div class="clock-sheet">
      <div class="clock-handle"></div>
      <div class="flex items-center justify-between">
        <h3 id="clock-sheet-title" class="text-lg font-extrabold text-navy">시간</h3>
        <button type="button" class="inline-btn-mini" onclick="closeClockWheelSheet()">닫기</button>
      </div>
      <div class="clock-drums">
        <div class="clock-drum-highlight"></div>
        <div id="clock-drum-period" class="clock-drum" role="listbox" aria-label="오전/오후"></div>
        <div id="clock-drum-hour" class="clock-drum" role="listbox" aria-label="시"></div>
        <div id="clock-drum-minute" class="clock-drum" role="listbox" aria-label="분"></div>
      </div>
      <div class="clock-actions"><button type="button" id="clear81" onclick="const cb=clockPickerState.onConfirm;closeClockWheelSheet();cb('')">시간 비우기</button><button type="button" class="clock-confirm-btn" onclick="confirmClockWheelSheet()">선택하기</button></div>
    </div>`;
  document.body.appendChild(backdrop);
  return backdrop;
}

function openClockWheelSheet(hhmm,label,onConfirm,clearable=false){
  const backdrop=ensureClockSheetDom();
  document.getElementById('clear81').hidden=!clearable;
  backdrop.hidden=false;
  if(!backdrop.open)backdrop.showModal();
  const m=String(hhmm||'09:00').match(/^(\d{1,2}):(\d{2})$/);
  let h24=m?Number(m[1]):9;
  if(h24===24)h24=0;
  const min=m?Math.min(59,Math.max(0,Number(m[2]))):0;
  const period=h24>=12?'오후':'오전';
  let h12=h24%12;
  if(h12===0)h12=12;
  clockPickerState={open:true,period,hour:h12,minute:min,onConfirm};
  document.getElementById('clock-sheet-title').textContent=label||'시간';

  const periods=['오전','오후'];
  const hours=Array.from({length:12},(_,i)=>i+1);
  const minutes=Array.from({length:60},(_,i)=>i);

  const fillDrum=(id,items,selectedIdx,formatter,kind)=>{
    const el=document.getElementById(id);
    el._items=items;
    el.innerHTML=items.map((v,idx)=>`<div class="clock-drum-item${idx===selectedIdx?' is-selected':''}" data-idx="${idx}" onclick="selectClockDrumItem('${kind}',${idx})">${formatter(v)}</div>`).join('');
    el.onscroll=()=>{
      const idx=Math.max(0,Math.min(items.length-1,Math.round(el.scrollTop/el.firstElementChild.getBoundingClientRect().height)));
      updateClockDrumVisual(el,idx,kind,items);
    };
    el.scrollTop=selectedIdx*el.firstElementChild.getBoundingClientRect().height;
    el.tabIndex=0;
    el.onkeydown=e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();
      selectClockDrumItem(kind,Math.max(0,Math.min(items.length-1,items.indexOf(clockPickerState[kind])+(e.key==='ArrowDown'?1:-1))));
    };
  };

  fillDrum('clock-drum-period',periods,period==='오후'?1:0,v=>v,'period');
  fillDrum('clock-drum-hour',hours,hours.indexOf(h12),v=>String(v),'hour');
  fillDrum('clock-drum-minute',minutes,min,v=>String(v).padStart(2,'0'),'minute');
  backdrop.hidden=false;
}

function updateClockDrumVisual(el,idx,kind,items){
  el.querySelectorAll('.clock-drum-item').forEach((node,i)=>node.classList.toggle('is-selected',i===idx));
  if(kind==='period')clockPickerState.period=items[idx];
  else if(kind==='hour')clockPickerState.hour=items[idx];
  else if(kind==='minute')clockPickerState.minute=items[idx];
}

function selectClockDrumItem(kind,idx){
  const map={period:'clock-drum-period',hour:'clock-drum-hour',minute:'clock-drum-minute'};
  const el=document.getElementById(map[kind]);
  if(!el)return;
  if(Array.isArray(el._items)&&idx>=0&&idx<el._items.length){
    updateClockDrumVisual(el,idx,kind,el._items);
  }
  el.scrollTop=idx*el.firstElementChild.getBoundingClientRect().height;
}

function closeClockWheelSheet(){
  const backdrop=document.getElementById('clock-wheel-sheet');
  if(backdrop){backdrop.close();backdrop.hidden=true;}
  clockPickerState.open=false;
}

function confirmClockWheelSheet(){
  for(const kind of ['period','hour','minute']){
    const el=document.getElementById('clock-drum-'+kind);
    const idx=Math.round(el.scrollTop/el.firstElementChild.getBoundingClientRect().height);
    if(el._items[idx]!==undefined)clockPickerState[kind]=el._items[idx];
  }
  let h24=clockPickerState.hour%12;
  if(clockPickerState.period==='오후')h24+=12;
  const result=`${String(h24).padStart(2,'0')}:${String(clockPickerState.minute).padStart(2,'0')}`;
  const cb=clockPickerState.onConfirm;
  closeClockWheelSheet();
  if(typeof cb==='function')cb(result);
}

function openInlineDraftTimeClock(slot){
  if(!inlineEditDraft)return;
  const cur=slot==='start'?inlineEditDraft.startTime:inlineEditDraft.endTime;
  openClockWheelSheet(cur,slot==='start'?'시작 시간':'종료 시간',newTime=>{
    if(!inlineEditDraft)return;
    if(slot==='start')inlineEditDraft.startTime=newTime;
    else inlineEditDraft.endTime=newTime;
    renderDaySelectorAndTimeline();
  });
}

async function openTimelineTimeDirect(dayIndex,eventIndex,slot){
  if(!mayEditGuide()||tripEditBusy)return;
  const rec=getCurrentTripRecord();if(!rec)return;
  const ev=currentTripData?.timelineDays?.[dayIndex]?.events?.[eventIndex];
  if(!ev)return;
  const pair=parseEventTimePair(ev.time);
  openClockWheelSheet(slot==='start'?pair.start:pair.end,slot==='start'?'시작 시간':'종료 시간',async newTime=>{
    const data=editClone(rec.data);
    const target=data.timelineDays?.[dayIndex]?.events?.[eventIndex];
    if(!target)return;
    const nextStart=slot==='start'?newTime:pair.start;
    const nextEnd=slot==='end'?newTime:pair.end;
    target.time=`${nextStart} ~ ${nextEnd}`;
    const base=editProjection(rec.data);
    const next=editProjection(data);
    tripEditBusy=true;
    try{
      if(liveRead(LIVE_ROOMS)[rec.id])await editCommit(rec.id,base,next);
      else{rec.data=editApply(rec.data,next);upsertTrip(rec);}
      if(inlineEditDraft&&!inlineEditDraft.isNew&&inlineEditingKey===`${dayIndex}_${eventIndex}`){
        inlineEditDraft.startTime=nextStart;
        inlineEditDraft.endTime=nextEnd;
      }
      currentTripData=getCurrentTripRecord().data;
      renderDaySelectorAndTimeline();
      const warn=detectEventOverlapWarning(currentTripData.timelineDays[dayIndex].events,eventIndex);
      if(warn)showToast(`시간이 저장되었지만 경고가 있습니다: ${warn}`,true);
      else showToast('시간을 변경했습니다.');
    }catch(e){showToast(e.message||'시간 저장 실패',true);}
    finally{tripEditBusy=false;}
  });
}
    function renderDaySelectorAndTimeline() {
      const days = currentTripData?.timelineDays || [];
      if (!days.length) return;
      if (currentDayIndex >= days.length) currentDayIndex = 0;

      const prog = !isSamplePreviewActive() && typeof progressiveGuideStatus === 'function' ? progressiveGuideStatus(currentTripData) : { incomplete: false };
      const showContinue = prog.incomplete && canEditGuide(currentTripId);
      const pillsEl = document.getElementById('day-selector-pills');
      pillsEl.classList.toggle('short-date-strip',days.length+(showContinue?1:0)<=5);
      const continuePillHtml = showContinue
        ? `<button type="button" onclick="continueProgressiveTrip()" class="day-filter day-filter-continue" title="${prog.nextRangeLabel} 일정 이어서 만들기" aria-label="${prog.nextRangeLabel} 이어서 만들기"><span class="day-filter-full" aria-hidden="true">✨ ${prog.nextRangeLabel} 이어 만들기</span><span class="day-filter-compact" aria-hidden="true"><span>＋ ${prog.nextRangeLabel}</span><span class="day-filter-date">이어 만들기</span></span></button>`
        : '';
      pillsEl.innerHTML = days.map((d, idx) => {
        const day=escapeHtml(String(d.day || idx + 1)),date=escapeHtml(d.dateLabel || ''),compact=escapeHtml(compactDayLabel(d.dateLabel));
        const label=day+'일차'+(date?' · '+date:'');
        return `<button type="button" onclick="selectTimelineDay(${idx})" class="day-filter" aria-label="${label}" title="${label}" aria-pressed="${idx===currentDayIndex}">
          <span class="day-filter-full" aria-hidden="true">Day ${day}${date?' · '+date:''}</span>
          <span class="day-filter-compact" aria-hidden="true"><span>${day}일차</span>${compact?`<span class="day-filter-date">${compact}</span>`:''}</span>
        </button>`;
      }).join('') + continuePillHtml;
      requestAnimationFrame(revealSelectedDay);

      const dayObj = days[currentDayIndex];
      document.getElementById('timeline-day-title').textContent=dayObj.themeTitle||'Day '+(dayObj.day||currentDayIndex+1);
      document.getElementById('timeline-day-date').textContent=dayObj.dateLabel||'';
      renderDayRouteMap(dayObj);

      const container = document.getElementById('timeline-events-container');
      const events = dayObj.events || [];
      const isDomestic = isCurrentTripDomestic();

const gapCount=guideShareRole(currentTripId)==='user'?0:diningGaps(currentTripData).length;

const canEditDay=canEditGuide();
const isNewAt=idx=>canEditDay&&!!inlineEditDraft?.isNew&&inlineEditDraft.dayIndex===currentDayIndex&&inlineEditDraft.insertIndex===idx;
const renderAxisInsert=idx=>{
  if(!canEditDay)return '';
  if(isNewAt(idx))return renderInlineNewEventCardHtml(events,currentDayIndex,idx);
  if(idx===0&&events.length===0)return '';
  const isTop=idx===0;
  const label=isTop?'맨 앞에 추가':'일정 추가';
  return `<div class="event-insert${isTop?' is-top':''}"><button type="button" class="event-insert-axis-btn" onclick="openInlineTimelineInsert(${currentDayIndex},${idx})" aria-label="${label}" title="${label}"><span class="event-insert-pill"><span class="event-insert-plus" aria-hidden="true">＋</span><span class="event-insert-label">${label}</span></span></button></div>`;
};
const bottomInsertHtml=canEditDay
  ?(isNewAt(events.length)
    ?renderInlineNewEventCardHtml(events,currentDayIndex,events.length)
    :`<div class="event-insert-bottom${events.length===0?' is-empty-day':''}"><button type="button" class="event-insert-bottom-btn" onclick="openInlineTimelineInsert(${currentDayIndex},${events.length})"><span aria-hidden="true">＋</span><span>새 일정 추가</span></button></div>`)
  :'';
container.innerHTML=(gapCount?'<p class="text-sm text-sage font-bold p-2">일부 일정에 식당이나 카페를 충분히 추천하지 못했어요. 아래 버튼으로 더 찾아볼 수 있어요.</p><button type="button" class="w-full p-3 rounded-xl bg-sageLight text-sage font-bold" onclick="addDiningToTrip()">전체 일정에서 부족한 곳 채우기 · '+gapCount+'개 일정</button>':'')+renderAxisInsert(0)+events.map((ev, evIdx) => {
 const places=rankPlaces(ev.places,placeProfile(currentTripData),null,ev);
const dining=diningInfo({...ev,places});
        const wishInEv = places.filter(p => isSpotWishlisted((p.name || '').trim())).length;

        const canEdit=canEditDay;
        const transitHtml=renderEventTransitHtml(ev,isDomestic);
        const overlapWarn=detectEventOverlapWarning(events,evIdx);
        const timePair=parseEventTimePair(ev.time);
        const evKey=`${currentDayIndex}_${evIdx}`;
        const isInlineEditing=canEdit&&inlineEditingKey===evKey&&!!inlineEditDraft&&!inlineEditDraft.isNew;
        const tipsHtml=(ev.tips||[]).length?`<ul class="event-note" aria-label="일정 팁">${ev.tips.map(t=>`<li>${escapeHtml(t)}</li>`).join('')}</ul>`:'';
        const placesHtml = places.length ? renderTimelinePlaceGroups(places,ev,evIdx,isDomestic) : '';

        const timeColumnHtml = canEdit
          ? `<div class="event-time">
              <div class="event-time-stack">
                <button type="button" class="event-time-btn" onclick="openTimelineTimeDirect(${currentDayIndex},${evIdx},'start')" title="시작 시간 변경">${escapeHtml(timePair.start)}</button>
                <span class="event-time-sep">~</span>
                <button type="button" class="event-time-btn" onclick="openTimelineTimeDirect(${currentDayIndex},${evIdx},'end')" title="종료 시간 변경">${escapeHtml(timePair.end)}</button>
              </div>
              ${overlapWarn?`<div class="event-overlap-warn">${escapeHtml(overlapWarn)}</div>`:''}
            </div>`
          : `<div class="event-time"><span>${escapeHtml(ev.time||'')}</span>${overlapWarn?`<div class="event-overlap-warn">${escapeHtml(overlapWarn)}</div>`:''}</div>`;

        let headerTitleHtml, headerActionsHtml, inlineBodyEditorHtml;
        if(isInlineEditing){
          const counts=new Map();
          for(const p of places){const label=placeCategory(placeType(p,ev)).label;counts.set(label,(counts.get(label)||0)+1)}
          const places80=places.length?`<details class="places80"><summary>추천 장소　${[...counts].map(([l,n])=>escapeHtml(l)+' '+n+'곳').join(' · ')}</summary>${placesHtml}</details>`:'';
          const warning80=detectDraftOverlapWarning(events.map((e,i)=>i===evIdx?{time:''}:e),inlineEditDraft.startTime,inlineEditDraft.endTime);
          const parts=renderInlineEditorParts(evKey,{...inlineEditDraft,places80,warning80});
          headerTitleHtml=parts.headerTitleHtml;
          headerActionsHtml=parts.headerActionsHtml;
          inlineBodyEditorHtml=parts.inlineBodyEditorHtml;
        }else{
          headerTitleHtml=`
          <div class="event-title-row">
            <h3 class="font-serif">${escapeHtml(ev.title||'')}</h3>
            ${renderEventKind(ev)}
            ${wishInEv>0?`<span class="event-wishlist-count">★ 찜 ${wishInEv}</span>`:''}
          </div>`;
          headerActionsHtml=`
          <div class="event-actions">
            ${canEdit?`<button type="button" class="event-edit-button" onclick="openTimelineEventEditor(${currentDayIndex},${evIdx})" aria-label="${escapeHtml((ev.title||'일정')+' 수정하기')}">이 일정 수정</button>`:''}
            <button type="button" class="event-collapse-button" onclick="toggleEventCollapse(${evIdx})" aria-expanded="true" aria-controls="ev-body-${evIdx}" id="ev-toggle-btn-${evIdx}">접기 ▴</button>
          </div>`;
          inlineBodyEditorHtml='';
        }

        const betweenInsertHtml=evIdx<events.length-1?renderAxisInsert(evIdx+1):'';
        return `
          <article class="timeline-event${isInlineEditing?' is-editing':''}">
            ${isInlineEditing?'':timeColumnHtml}
            <div class="event-content${isInlineEditing?' is-editing':''}">
              <div class="event-card-header">
                ${headerTitleHtml}
                ${headerActionsHtml}
              </div>
              ${inlineBodyEditorHtml}
              ${!isInlineEditing&&ev.desc?`<p class="event-description">${escapeHtml(ev.desc)}</p>`:''}
              <div id="ev-body-${evIdx}" class="event-details">
                ${!isInlineEditing?transitHtml:''}
                ${!isInlineEditing?tipsHtml:''}
                ${isInlineEditing?'':placesHtml}
                ${isInlineEditing?'':(()=>{const pl=poolLink(ev,dining),mr=canEdit&&(dining.restaurants||dining.cafes)?'<button type="button" class="event-more-button" onclick="addDiningToTrip('+currentDayIndex+','+evIdx+')">이 시간대만 식당·카페 더 찾기</button>':'',mn=canEdit?'<button type="button" class="manual-place-button" onclick="addManualPlace(\'day\','+currentDayIndex+','+evIdx+')" aria-label="'+escapeHtml((ev.title||'일정')+'에 장소 직접 추가')+'">장소 직접 추가</button>':'';return (pl||mr||mn)?'<div class="event-bottom-actions">'+pl+mr+mn+'</div>':''})()}
              </div>
            </div>
          </article>${betweenInsertHtml}`;
      }).join('')+bottomInsertHtml+(showContinue&&currentDayIndex===days.length-1?`<div class="progressive-bottom-cta"><div class="progressive-bottom-cta-text"><strong>${prog.doneDays}일차까지 일정 확인을 마치셨나요?</strong><span>1~${prog.doneDays}일차 수정 내용까지 반영해 <b>${prog.nextRangeLabel}</b> 일정을 자연스럽게 이어 만들어 드려요.</span></div><button type="button" onclick="continueProgressiveTrip()" class="ux-button ux-primary">✨ ${prog.nextRangeLabel} 이어서 만들기 (${prog.doneDays}/${prog.totalDays}일)</button></div>`:'');
    }

    function selectTimelineDay(idx) {
      currentDayIndex = idx;
      inlineEditingKey = null;
      inlineEditDraft = null;
      renderDaySelectorAndTimeline();
    }

    function toggleEventCollapse(evIdx) {
      const body = document.getElementById(`ev-body-${evIdx}`);
      const btn = document.getElementById(`ev-toggle-btn-${evIdx}`);
      if (!body || !btn) return;
      const hidden = body.classList.toggle('hidden');
      btn.textContent = hidden ? '펼치기 ▼' : '접기 ▲';
      btn.setAttribute('aria-expanded',String(!hidden));
    }

    // (중복 선언되어 네이버 지도를 덮어쓰던 구버전 Leaflet 전용 renderDayRouteMap / focusMapStop / resetMapBounds 제거)

    // 탭 2: 여행지별 가볼만한 곳
    function normalizeHubCategories(hub) {
      const out = { food: [], cafe: [], bar: [], shopping: [], nature: [], activity: [], indoor: [] };
      if (hub.categories && typeof hub.categories === 'object') {
        PLACE_CATEGORIES.forEach(c => { out[c.key] = Array.isArray(hub.categories[c.key]) ? hub.categories[c.key] : []; });
        for(const [k,list] of Object.entries(hub.categories))if(customCategoryKey(k)&&Array.isArray(list))out[k]=list;
      } else if (Array.isArray(hub.items)) {
        hub.items.forEach(it => {
          const t = String(it.type || it.tag || '');
          if (/카페|디저트/.test(t)) out.cafe.push(it);
          else if (/바|펍|야간/.test(t)) out.bar.push(it);
          else if (/쇼핑|마트|기념품/.test(t)) out.shopping.push(it);
          else if (/명소|공원|자연/.test(t)) out.nature.push(it);
          else if (/액티비티|체험/.test(t)) out.activity.push(it);
          else if (/박물관|실내/.test(t)) out.indoor.push(it);
          else out.food.push(it);
        });
      }
      return out;
    }

    function formatHubBasePoint(basePointStr) {
      const raw = String(basePointStr || '주요 거점 기준').trim();
      const cleaned = raw.replace(/\s*\([^)]*\)\s*$/, '').trim();
      return `${cleaned || '주요 거점 기준'} (도보·대중교통·차량 20분 이내 목표)`;
    }

    function togglePlaceCategoryFilter(catKey) {
      const idx = selectedPlaceCategories.indexOf(catKey);
      if (idx >= 0) selectedPlaceCategories.splice(idx, 1);
      else selectedPlaceCategories.push(catKey);
      renderFoodHubTab();
    }

    function resetPlaceCategoryFilter() {
      selectedPlaceCategories = [];
      renderFoodHubTab();
    }

    function toggleCategoryBoxCollapse(boxKey) {
      collapsedCategoryBoxes[boxKey] = !collapsedCategoryBoxes[boxKey];
      renderFoodHubTab();
    }

// Additional hubs are part of the trip's existing hubPlacesData, not itinerary anchors.
function selectFoodHub(id){
 currentFoodHub=id;
 if(id!=='ALL'&&id!=='WISHLIST')collapsedHubs.delete(id);
 renderFoodHubTab();
}
function revealFoodHub(id){
 const row=document.getElementById('food-hub-pills');
 const b=[...row.children].find(el=>el.dataset.hubId===id);
 if(!b)return;
 const r=row.getBoundingClientRect(),c=b.getBoundingClientRect();
 row.scrollLeft+=c.left<r.left?c.left-r.left:Math.max(0,c.right-r.right);
}
async function addManualHub(){
 if(!mayEditGuide())return;
 if(working)return;
 const rec=getCurrentTripRecord();if(!rec)return;
 const existing=visibleHubs(rec.data),ui=wizardProgress();
 let recommendId=null;
 working=true;
 try{
  const hubKey=isSampleTripId(rec.id)?'':await guideActionKey('edit',rec.id);
  const canRecommend=!isSampleTripId(rec.id)&&!!hubKey&&(!guideUsesTrial(hubKey)||trialQuota().count<TRIAL_LIMIT);
  const choices=canRecommend?[['recommend','추가하고 주변 장소 추천받기'],['add','거점만 추가'],['cancel','취소']]:[['add','거점 추가',true],['cancel','취소']];
  const pending=ui.ask('거점 추가','숙소, 관광지, 역 등 주변을 둘러보고 싶은 장소를 등록하세요. 기존 여행 일정은 변경하지 않습니다.',choices);
  const form=document.createElement('div');
  form.className='spotPreview hub-add-form';
  form.innerHTML='<label for="new-hub-name">거점 이름 또는 주소</label><input id="new-hub-name" maxlength="160" placeholder="예: 후쿠오카 오호리 공원"><small id="new-hub-warning" role="status"></small>';
  document.querySelector('#updateProgress [role=status]').append(form);
  const input=form.querySelector('input'),warning=form.querySelector('small');
  const buttons=[...document.querySelectorAll('#updateProgress section button')].slice(0,-1);
  const validate=()=>{
   const name=placeText(input.value),key=diningName(name);
   const duplicate=existing.some(h=>diningName(h.hubName)===key||diningName(h.basePoint)===key);
   const valid=!!key&&/[\p{L}\p{N}]/u.test(name)&&! /^(ai추천|미정|없음|자동추천|미지정)$/i.test(key)&&!duplicate;
   warning.textContent=duplicate?'이미 등록된 거점입니다.':input.value.trim()&&!valid?'실제 장소명이나 주소를 입력해 주세요.':'';
   buttons.forEach(b=>b.disabled=!valid);
   return valid?name:'';
  };
  input.addEventListener('input',validate);validate();input.focus();
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(validate())buttons[0].click()}});
  const answer=await pending;
  if(answer==='cancel')return;
  const name=validate();if(!name)return;
  const id='manual-'+liveRandom(9);
  const data=editClone(rec.data);
  data.hubPlacesData=visibleHubs(data);
  data.hubPlacesData.push({hubId:id,hubName:name,basePoint:name,kind:'manual',manualHub:true,icon:'📍',categories:normalizeHubCategories({})});
  ui.show('거점을 저장하고 있어요','기존 일정과 찜, 예약은 유지됩니다.');
  await saveSpot(rec,{group:'hub'},null,data);
  if(currentTripId===rec.id){
   currentTripData=getCurrentTripRecord().data;
   selectedPlaceCategories=[];
   selectFoodHub(id);revealFoodHub(id);
   scrollGuidePanelStart(true);
   if(answer==='recommend')recommendId=id;
  }
  showToast('새 거점을 추가했어요.');
 }catch(e){
  await ui.ask('거점을 추가하지 못했어요',wizardError(e),[['ok','확인']],e.diagnostic);
 }finally{working=false;ui.close()}
 if(recommendId&&currentTripId===rec.id){
  const i=visibleHubs(currentTripData).findIndex(h=>h.hubId===recommendId);
  if(i>=0)await loadMoreCategoryPlaces(i,null);
 }
}
async function removeManualHub(id){
 if(!mayEditGuide())return;
 if(working)return;
 const rec=getCurrentTripRecord(),data=rec&&editClone(rec.data);
 if(!data)return;
 const h=visibleHubs(data).find(v=>v.hubId===id&&v.manualHub&&v.kind==='manual');
 if(!h)return;
 const ui=wizardProgress();working=true;
 try{
  if(await ui.ask('거점을 삭제할까요?',h.hubName+'의 주변 추천 목록만 삭제합니다. 일정과 찜, 예약은 유지됩니다.',[['cancel','취소'],['delete','거점 삭제']])!=='delete')return;
  ui.show('거점을 삭제하고 있어요','잠시만 기다려 주세요.');
  data.hubPlacesData=visibleHubs(data).filter(v=>v.hubId!==id);
  await saveSpot(rec,{group:'hub'},null,data);
  collapsedHubs.delete(id);
  if(currentTripId===rec.id){currentTripData=getCurrentTripRecord().data;if(currentFoodHub===id)currentFoodHub='ALL';renderFoodHubTab();}
  showToast('거점을 삭제했어요.');
 }catch(e){await ui.ask('거점을 삭제하지 못했어요',wizardError(e),[['ok','확인']],e.diagnostic)}
 finally{working=false;ui.close()}
}
