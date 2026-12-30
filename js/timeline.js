    function buildTimelineAiPrompt(p) {
      const isDom = p.mode === 'domestic';
      const cleanPace = /^여유롭게/.test(String(p.pace || '')) ? '여유롭게 (충분한 휴식 · 느긋한 동선)' : (p.pace || '여유롭게 (충분한 휴식 · 느긋한 동선)');
      const styleInfo = typeof resolveDiningStyles === 'function' ? resolveDiningStyles(p) : { styles: [], explicit: [], labels: [], promptHint: '' };
      const styleRule = styleInfo.styles.includes('trendy')
        ? '식당·카페 스타일에 [요즘 뜨는 핫플·감성]이 선택되었습니다. 모든 끼니를 전통 향토 음식(순두부·옹심이·산채정식·국밥 등)으로만 연속 배치하지 말고, 지역 대표 시그니처 미식(약 40%)과 트렌디 다이닝·양식/파스타/브런치·이색 감성 카페·요즘 뜨는 디저트/시장 먹거리(약 60%)를 균형 있게 섞어 편성하세요.'
        : (styleInfo.styles.includes('local')
          ? '식당·카페 스타일에 [검증된 노포·로컬 정통]이 선택되었으므로 지역 대표 향토 음식·오래된 노포 맛집·로컬 로스터리 중심으로 편성하세요.'
          : (styleInfo.styles.includes('family')
            ? '식당·카페 스타일에 [아이·부모님 편한 곳]이 선택되었으므로 동선이 편하고 좌석이 쾌적한 식당·카페 중심으로 편성하세요.'
            : '지역 대표 미식과 분위기 좋은 로컬 식당·카페를 균형 있게 섞어 편성하세요.'));

      return `당신은 세계 최고의 ${isDom ? '국내' : '해외'} 여행 컨시어지입니다.
아래 사용자 여행 조건을 분석하여 순수 JSON 객체 1개만 응답하세요. (설명이나 마크다운 코드블록 없이 순수 JSON만 출력)

[여행자 입력 조건]
- 여행 유형: ${isDom ? '국내 여행' : '국외 여행'}
- 여행지: ${p.destination}
- 출발지: ${p.origin || '미지정'}
- 기간: ${p.startDate} ~ ${p.endDate}
- 인원: ${p.guestText}
- 여행 테마: ${p.themes.length ? p.themes.join(', ') : '일반 자유여행'}
${isDom?'- 국내 열차·버스 입력 정보: '+(domesticTicketPrompt(p)||'미지정')+(p.flightsOut.length||p.flightsIn.length?'\n- 국내선 가는 편 항공: '+(p.flightsOut.join(' → ')||'미지정')+'\n- 국내선 오는 편 항공: '+(p.flightsIn.join(' → ')||'미지정'):'')+'\n- 기타 국내 교통편 메모: '+(p.domTransportNote||'미지정'):'- 가는 편 항공/교통: '+(p.flightsOut.length?p.flightsOut.join(' → '):'미지정')+'\n- 오는 편 항공/교통: '+(p.flightsIn.length?p.flightsIn.join(' → '):'미지정')}
- 현지 이동수단: ${p.transports.length ? p.transports.join(', ') : '대중교통/도보'}
- 렌터카 정보: ${p.transports.includes('렌터카') ? `인수 ${(p.rentalPickup||p.startDate+' 시간 미정').replace('T',' ')}${p.rentalPickupPlace?' @ '+p.rentalPickupPlace:''}, 반납 ${(p.rentalReturn||p.endDate+' 시간 미정').replace('T',' ')}${p.rentalReturnPlace?' @ '+p.rentalReturnPlace:''}${p.rentalNote?' ('+p.rentalNote+')':''}` : '해당 없음'}
- 숙소 목록: ${p.hotels.length ? p.hotels.map(h => h.areaOnly ? `희망 지역(미예약): ${h.name} (${h.checkIn}~${h.checkOut})` : `${h.name} (${h.checkIn}~${h.checkOut}, 조식:${h.breakfast ? '포함' : '미포함'}, 석식:${h.dinner ? '포함' : '미포함'})`).join(' / ') : '미지정'}
- 여행 장소·활동 (HH:MM으로 지정한 활동은 해당 날짜 현지 시각에 정확히 시작하도록 편성. 나머지 표시 시간대는 희망 범위이며 통상 영업·여행 가능 시간 우선): ${p.autoAiAll ? `전체 AI 자동 추천 (여행 텐션: ${cleanPace})` : (p.anchors.length ? p.anchors.map(a => `${a.date} ${anchorTimeDescription(a.timeSlot)}: 장소=${a.place || '미지정'}, 활동=${a.activity || '자유 관람'}`).join(' / ') : '여행지 핵심 코스 자동 구성')}
- 식사·간식 리듬: ${p.rhythm}
- 식당·카페 스타일: ${styleInfo.labels.length ? styleInfo.labels.join(', ') : '균형 (로컬 인기 + 감성)'}
- 선호 음식: ${p.foodLike || '현지 대표 맛집'}
- 제외/주의 음식: ${p.foodAvoid || '없음'}
- 특이사항 메모: ${p.specialNotes || '없음'}

[필수 설계 규칙]
1. 지리적 최단 동선 & 불필요한 왕복 금지: 공항/역에서 숙소로 가는 길목에 당일 희망 관광지가 있다면 숙소에 먼저 들렀다 역주행하지 말고 경유지 역 코인로커·짐 보관소를 활용해 관광을 먼저 즐긴 뒤 숙소로 이동하세요.
2. 구체적 이동 경로(transit): 모든 이동 일정의 transit 객체에 기차·버스·자차·곤돌라 등의 구체적 환승역/도로명과 소요시간을 적으세요.
3. 식사와 간식에는 주변 장소 검색에 사용할 실제 지명·명소·숙소명만 basePoint에 적으세요(예: '초당동', '안목해변', '월정사', '주문진항', '강릉 중앙시장'). 'OO 맛집', 'OO 음식점 거리', 'OO 라운지', 'OO 전통찻집'처럼 업종·수식어를 붙이지 말고, 출발지나 이동 구간 전체를 식사 위치로 쓰지 마세요.
4. 식사 리듬과 여행 가능 시간을 반영해 식사와 간식을 별도 이벤트로 작성한다. 일반 식사는 badge="식당", 간식은 badge="카페". 식사 시간, 위치, 희망 메뉴를 적는다. 숙소 제공 식사·기내식·식사 포함 투어만 mealIncluded:true, 예약 확정 식당만 mealReserved:true. 숙소 조식 직후 호텔 로비·라운지 커피를 별도 카페 일정으로 매일 반복 생성하지 마세요. 개별 후보는 다음 단계에서 채운다.
5. 실제 위도·경도 좌표(lat, lng): mapStops에 해당 날짜 주요 거점 3~5곳의 실제 좌표를 정확히 적어주세요.
6. 사용자가 4단계(여행 장소·활동)에 특정 음식 종류나 메뉴(예: 스시, 야키니쿠, 한식, 쌀국수, 모츠나베, 회, 대게, 말차 등)를 직접 적은 일정에만 "mustCuisine":"해당 음식명"을 기재하세요. 사용자가 특정 음식을 지정하지 않은 일반 식사나 AI 전체 자동 추천 일정에서는 mustCuisine을 빈 문자열("")로 비워 두세요.
7. 동반자 정확성 & 식당·카페 스타일 반영: 인원(${p.guestText})과 테마에 명시되지 않은 동반자(예: 영유아, 유모차, 부모님 등)를 임의로 가정해 메뉴나 팁에 넣지 마세요. ${styleRule}

[출력 JSON 스키마]
{
  "tripMeta": {
    "title": "가이드북 제목",
    "countryFlag": "국기 이모지",
    "dateRange": "YYYY.MM.DD(요일) ~ MM.DD(요일) · N박 N일",
    "travelers": "${p.guestText}",
    "currency": "현지 통화 (예: CHF (스위스 프랑) / KRW (원))",
    "mealRhythm": "${p.rhythm}"
  },
  "reservations": {
    "flights": [{ "direction": "가는 편 / 오는 편", "detail": "구간 요약", "tip": "환승·수하물 팁" }],
    "hotels": [{ "name": "숙소명", "dates": "체크인 ~ 체크아웃", "meals": "조식 포함, 석식 미포함", "tip": "체크인·위치 팁" }],
    "transportSummary": ["패스·교통카드·주차 핵심 팁 3개"],
    "budgetSummary": ["환전·결제수단·예상 경비 3개"]
  },
  "timelineDays": [
    {
      "day": 1,
      "dateLabel": "M/D(요일)",
      "themeTitle": "그날의 핵심 루트 테마",
      "mapStops": [{ "order": 1, "name": "거점명", "time": "09:50", "lat": 37.7981, "lng": 128.9482, "note": "간단 설명" }],
      "events": [
        {
          "time": "09:50 ~ 13:00",
          "badge": "🚆 이동 / 🍽️ 점심 / ☕ 카페 / 🪂 액티비티 / 🏨 숙소",
          "title": "일정 제목",
          "desc": "상세 설명",
          "transit": { "mode": "자차 / 기차 / 버스 / 도보", "route": "출발지 → 도착지", "duration": "약 45분", "tip": "이동 팁" },
          "tips": ["동반자 맞춤 팁"],
          "areaName":"지역명","basePoint":"실제 방문지 또는 숙소명","mustCuisine":"4단계에서 특정 음식을 지정한 경우만 기재(예: 스시)"
        }
      ]
    }
  ],
  "phrases": ${isDom ? '[]' : '[{ "ko": "한국어 문장", "local": "현지어 표기", "pron": "한글 발음" }]'},
  "checklistData": [{ "category": "필수 서류 · 결제", "items": ["신분증/여권", "결제 카드"] }]
}`;
    }

// Choices are equal by default. Only a sole action or an explicitly required step is emphasized.
function dialogChoiceClass(choices,required){
 return 'dialog-choice'+(choices.length===1||required===true?' dialog-choice-primary':'');
}
async function wizardQuestion(title,message,choices){
 const ui=wizardProgress();
 try{return await ui.ask(title,message,choices)}finally{ui.close()}
}

    // =========================================================================
    // 픽셀 여행자 AI 로딩 애니메이션 엔진 (단계·동반자·여행지 자동 매칭)
    // =========================================================================
    function detectPixelProfile(plan){
      if(!plan||typeof plan!=='object')return null;
      const dest=String(plan.destination||'');
      const themes=Array.isArray(plan.themes)?plan.themes.join(' '):String(plan.themes||'');
      const text=(dest+' '+themes).toLowerCase();

      let scene='city', sceneLabel='도시 · 도심';
      if(/강릉|속초|양양|동해|삼척|제주|부산|여수|통영|거제|남해|포항|울산|태안|보령|대천|강화|나트랑|다낭|푸꾸옥|호이안|세부|보홀|보라카이|발리|오키나와|하와이|괌|사이판|몰디브|칸쿤|니스|아말피|산토리니|코타키나발루|푸켓|해변|바다|호캉스|리조트/.test(text)){
        scene='sea'; sceneLabel='바다 · 해변';
      }else if(/스위스|인터라켄|융프라우|체르마트|그린델발트|루체른|알프스|평창|정선|설악|지리산|한라산|덕유산|유후인|벳푸|삿포로|홋카이도|북해도|하코네|후지|치앙마이|밴프|돌로미티|가평|춘천|단양|문경|온천|료칸|산|숲|힐링|캠핑|계곡|트레킹/.test(text)){
        scene='mountain'; sceneLabel='산 · 자연';
      }

      const g=plan.guests||{};
      const gt=String(plan.guestText||'');
      const adult=Number(g.adult||gt.match(/성인\s*(\d+)/)?.[1]||2);
      const child=Number(g.child||gt.match(/아동\s*(\d+)/)?.[1]||0);
      const infant=Number(g.infant||gt.match(/영유아\s*(\d+)/)?.[1]||0);
      let party='couple', partyLabel='커플·동행';
      if(infant>0){party='family_baby'; partyLabel='아이와 함께';}
      else if(child>0||/아이와/.test(themes)){party='family'; partyLabel='가족 여행';}
      else if(adult<=1){party='solo'; partyLabel='혼자 여행';}

      const tr=Array.isArray(plan.transports)?plan.transports.join(' '):String(plan.transports||'');
      const vehicle=(plan.mode!=='domestic'||/항공/.test(tr))?'plane':(/KTX|SRT/.test(tr)?'train':'');
      const shortDest=dest.trim().slice(0,12);
      return {scene,sceneLabel,party,partyLabel,vehicle,chipText:[shortDest||sceneLabel,partyLabel].filter(Boolean).join(' · ')};
    }

    function createPixelTravelStage(canvas, profile){
      const ctx=canvas.getContext('2d');
      const W=320, H=120, P=2;
      let stage=1, rafId=0, running=false, t=0, lastTs=0;
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const stars=Array.from({length:26},(_,i)=>({x:(i*37+19)%W,y:(i*23+7)%52,p:i*0.7}));
      const confetti=Array.from({length:24},(_,i)=>({x:(i*29+11)%W,y:-((i*17)%90),vy:28+(i%4)*10,c:['#3182F6','#F59E0B','#10B981','#EC4899','#A855F7'][i%5]}));

      const px=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.floor(x/P)*P,Math.floor(y/P)*P,Math.max(P,Math.floor(w/P)*P),Math.max(P,Math.floor(h/P)*P))};

      function drawSky(){
        const pals={
          1:['#7DD3FC','#BAE6FD','#E0F2FE'],
          2:['#38BDF8','#93C5FD','#DBEAFE'],
          3:['#FB7185','#FDBA74','#FEF08A'],
          4:['#0F172A','#1E3A8A','#312E81']
        }[stage]||['#7DD3FC','#BAE6FD','#E0F2FE'];
        const bands=6;
        for(let i=0;i<bands;i++){
          const col=i<2?pals[0]:i<4?pals[1]:pals[2];
          px(0,i*14,W,16,col);
        }
        if(stage===4){
          stars.forEach(s=>{
            const on=Math.sin(t*3.2+s.p)>-0.2;
            if(on)px(s.x,s.y,2,2,s.p%2>1?'#FEF08A':'#FFFFFF');
          });
          px(266,14,12,12,'#FEF08A');px(270,12,10,10,'#0F172A');
        }else{
          const sunY=stage===1?22:stage===2?16:40;
          const sunC=stage===3?'#FDE047':'#FEF9C3';
          px(262,sunY,14,14,sunC);
          if(stage===3)px(258,sunY+4,22,6,'rgba(254,240,138,0.4)');
          const cx1=(320-((t*10)%360));
          const cx2=(320-(((t*7)+150)%360));
          const cc=stage===3?'#FFEDD5':'#FFFFFF';
          [[cx1,16],[cx2,28]].forEach(([cx,cy])=>{
            px(cx,cy,26,6,cc);px(cx+4,cy-4,16,4,cc);
          });
        }
        if(profile.vehicle==='plane'&&stage<4){
          const ax=((t*24)%360)-30;
          px(ax-18,22,14,2,'rgba(255,255,255,0.55)');
          px(ax,20,12,4,'#FFFFFF');px(ax+4,16,4,10,'#E2E8F0');px(ax,18,4,4,'#3182F6');
        }
      }

      function drawBackdrop(scroll){
        const night=stage===4, sunset=stage===3;
        if(profile.scene==='sea'){
          const farCol=night?'#1E293B':sunset?'#EA580C':'#0284C7';
          const seaCol=night?'#0F2942':sunset?'#0369A1':'#0EA5E9';
          const foamCol=night?'#38BDF8':'#E0F2FE';
          // Distant island & lighthouse
          const ix=240-((scroll*0.18)%380);
          px(ix,60,44,12,farCol);px(ix+18,46,6,14,'#FFFFFF');px(ix+18,46,6,4,'#EF4444');
          px(0,70,W,20,seaCol);
          for(let x=0;x<W;x+=24){
            const wx=(x-((scroll*0.55)%24)+24)%W;
            px(wx,74+(x%4),10,2,foamCol);
            px((wx+12)%W,82,8,2,foamCol);
          }
          // Sandy boardwalk & palm trees
          px(0,90,W,30,night?'#785A3A':'#FDE68A');
          px(0,94,W,18,night?'#475569':'#E2E8F0');
          px(0,94,W,2,'#CBD5E1');px(0,110,W,2,'#94A3B8');
          for(let i=0;i<5;i++){
            const tx=(i*84-((scroll*0.95)%420)+420)%420-40;
            px(tx+4,64,4,26,'#92400E');
            px(tx-6,60,12,4,'#15803D');px(tx+6,58,12,4,'#16A34A');px(tx-2,56,14,4,'#22C55E');
          }
        }else if(profile.scene==='mountain'){
          const m1=night?'#1E293B':sunset?'#7C3AED':'#64748B';
          const m2=night?'#0F3D3E':sunset?'#0F766E':'#10B981';
          for(let i=0;i<4;i++){
            const mx=(i*104-((scroll*0.2)%416)+416)%416-60;
            for(let h=0;h<34;h+=4)px(mx+h,78-h,68-h*2,6,m1);
            px(mx+26,44,16,8,'#F8FAFC');
          }
          for(let i=0;i<5;i++){
            const hx=(i*82-((scroll*0.45)%410)+410)%410-50;
            for(let h=0;h<22;h+=4)px(hx+h,88-h,52-h*2,6,m2);
          }
          // Meadow & trail
          px(0,88,W,32,night?'#14532D':'#22C55E');
          px(0,96,W,16,night?'#57534E':'#D6D3D1');
          for(let i=0;i<7;i++){
            const pxX=(i*56-((scroll*0.95)%392)+392)%392-30;
            px(pxX+4,76,4,14,'#78350F');
            px(pxX,70,12,6,'#15803D');px(pxX+2,64,8,6,'#166534');
          }
        }else{
          // City skyline
          const bFar=night?'#1E293B':sunset?'#6366F1':'#94A3B8';
          const bMid=night?'#334155':sunset?'#475569':'#64748B';
          const heights=[38,54,32,48,60,36,44,52];
          for(let i=0;i<heights.length;i++){
            const bx=(i*48-((scroll*0.25)%384)+384)%384-40;
            const bh=heights[i];
            px(bx,88-bh,34,bh,bFar);
          }
          const midH=[30,42,26,38,46,28,34,40];
          for(let i=0;i<midH.length;i++){
            const bx=(i*48+18-((scroll*0.55)%384)+384)%384-40;
            const bh=midH[i];
            px(bx,90-bh,30,bh,bMid);
            const winC=(night||sunset)?'#FDE047':'#E2E8F0';
            for(let wy=90-bh+6;wy<84;wy+=8){
              px(bx+6,wy,4,4,winC);px(bx+18,wy,4,4,winC);
            }
          }
          if(profile.vehicle==='train'){
            px(0,82,W,4,'#475569');
            const tx=((t*64)%420)-70;
            px(tx,76,56,6,'#F8FAFC');px(tx+4,78,44,2,'#3182F6');px(tx+52,78,6,4,'#3182F6');
          }
          // Pavement & streetlamps
          px(0,90,W,30,night?'#1E293B':'#CBD5E1');
          px(0,96,W,18,night?'#334155':'#64748B');
          for(let x=0;x<W;x+=28){
            const rx=(x-((scroll*1.1)%28)+28)%W;
            px(rx,104,12,2,'#F8FAFC');
          }
          for(let i=0;i<4;i++){
            const lx=(i*96-((scroll*0.95)%384)+384)%384-20;
            px(lx,68,2,22,'#475569');
            px(lx-2,66,6,4,night?'#FEF08A':'#E2E8F0');
          }
        }
      }

      function drawTraveler(x, baseY, opt){
        const jump=stage===4?Math.abs(Math.sin(t*6.5+(opt.phase||0)))*8:0;
        const step=stage===4?0:Math.floor(t*7+(opt.phase||0))%4;
        const bob=(step%2===1&&stage<4)?1:0;
        const y=baseY-jump-bob;
        const scale=opt.small?0.78:1;
        const s=v=>Math.max(2,Math.round(v*scale));
        // Shadow
        px(x+2,baseY+18,s(10),2,'rgba(15,23,42,0.28)');
        // Backpack
        if(opt.pack)px(x-s(4),y+s(6),s(4),s(8),opt.pack);
        // Legs
        const lOff=step===0?-2:step===2?2:0;
        px(x+s(2)+lOff,y+s(14),s(3),s(6),'#1E293B');
        px(x+s(7)-lOff,y+s(14),s(3),s(6),'#334155');
        // Body
        px(x+s(2),y+s(6),s(8),s(8),opt.shirt);
        // Arms (raised when celebrating!)
        if(stage===4){
          px(x,y+s(2),s(2),s(6),opt.shirt);
          px(x+s(10),y+s(2),s(2),s(6),opt.shirt);
        }
        // Head & hair/hat
        px(x+s(2),y,s(8),s(6),'#FED7AA');
        px(x+s(2),y-s(2),s(8),s(3),opt.hat||'#1E293B');
        px(x+s(8),y+s(2),2,2,'#1E293B');
        // Rolling suitcase behind
        if(opt.bag){
          const bx=x-14, by=baseY+8-(step%2===1&&stage<4?1:0);
          px(bx+8,by-4,2,6,'#94A3B8');
          px(bx,by,10,10,'#3182F6');
          px(bx+2,by+2,6,2,'#93C5FD');
          px(bx+2,by+10,2,2,'#0F172A');px(bx+6,by+10,2,2,'#0F172A');
        }
      }

      function drawStroller(x, baseY){
        const b=stage===4?0:(Math.floor(t*7)%2);
        const y=baseY+4-b;
        px(x+2,baseY+18,14,2,'rgba(15,23,42,0.25)');
        px(x,y-2,2,8,'#64748B');
        px(x+2,y+2,12,8,'#3182F6');
        px(x+2,y-2,8,4,'#93C5FD');
        px(x+8,y,4,4,'#FED7AA');
        px(x+2,y+10,4,4,'#0F172A');px(x+10,y+10,4,4,'#0F172A');
      }

      function drawBubble(x, y, label){
        ctx.font='700 10px "Pretendard Variable", SUITE, sans-serif';
        const tw=Math.ceil(ctx.measureText(label).width);
        const bw=tw+14, bh=18;
        const bx=Math.max(6,Math.min(W-bw-6,x-bw/2));
        const by=Math.max(26,y-bh-8);
        ctx.fillStyle='#FFFFFF';
        ctx.fillRect(bx,by,bw,bh);
        ctx.fillStyle='#191F28';
        ctx.fillRect(bx,by,bw,2);ctx.fillRect(bx,by+bh-2,bw,2);
        ctx.fillRect(bx,by,2,bh);ctx.fillRect(bx+bw-2,by,2,bh);
        ctx.fillStyle='#FFFFFF';
        ctx.fillRect(x-3,by+bh-2,6,4);
        ctx.fillStyle='#191F28';
        ctx.fillRect(x-3,by+bh,2,2);ctx.fillRect(x+1,by+bh,2,2);
        ctx.textAlign='left';ctx.textBaseline='middle';
        ctx.fillText(label,bx+7,by+bh/2+0.5);
      }

      function drawFrame(){
        const scroll=stage===4?0:t*34;
        drawSky();
        drawBackdrop(scroll);
        const baseY=82;
        if(profile.party==='solo'){
          drawTraveler(154,baseY,{shirt:'#3182F6',hat:'#1E293B',pack:'#F59E0B',bag:true});
        }else if(profile.party==='couple'){
          drawTraveler(132,baseY,{shirt:'#10B981',hat:'#334155',pack:'#F59E0B',phase:1.1});
          drawTraveler(164,baseY,{shirt:'#3182F6',hat:'#1E293B',pack:'#EF4444',bag:true,phase:0});
        }else if(profile.party==='family_baby'){
          drawTraveler(120,baseY,{shirt:'#EC4899',hat:'#334155',pack:'#F59E0B',phase:1.4});
          drawTraveler(148,baseY,{shirt:'#3182F6',hat:'#1E293B',pack:'#0EA5E9',phase:0});
          drawStroller(166,baseY);
        }else{
          drawTraveler(118,baseY,{shirt:'#EC4899',hat:'#334155',pack:'#F59E0B',phase:1.2});
          drawTraveler(146,baseY,{shirt:'#3182F6',hat:'#1E293B',bag:true,phase:0});
          drawTraveler(172,baseY+4,{shirt:'#F59E0B',hat:'#EF4444',small:true,phase:2.1});
        }

        const bubbleText={1:'동선 계산 중...',2:'맛집 정찰 중!',3:'주변 탐색 중!',4:'여행 완성! ✨'}[stage]||'준비 중...';
        drawBubble(158,baseY-2,bubbleText);

        if(stage===4){
          confetti.forEach(c=>{
            const cy=((c.y+t*c.vy)%124);
            px(c.x+Math.sin(t*4+c.x)*4,cy,4,4,c.c);
          });
        }
      }

      function loop(ts){
        if(!running)return;
        if(!lastTs)lastTs=ts;
        const dt=Math.min(0.05,(ts-lastTs)/1000);
        lastTs=ts;
        t+=dt;
        drawFrame();
        rafId=requestAnimationFrame(loop);
      }

      return {
        setStage(next){
          stage=Math.max(1,Math.min(4,next));
          drawFrame();
        },
        start(){
          drawFrame();
          if(reduced||running)return;
          running=true;lastTs=0;
          rafId=requestAnimationFrame(loop);
        },
        stop(){
          running=false;
          if(rafId){cancelAnimationFrame(rafId);rafId=0;}
        }
      };
    }

    function inferPixelStage(title,msg){
      const s=`${title||''} ${msg||''}`;
      if(/마무리|완성|저장하고 있/.test(s))return 4;
      if(/거점|주변|다른 장소/.test(s))return 3;
      if(/식당|카페|부족한 시간대/.test(s))return 2;
      return 1;
    }

    function wizardProgress(pixelPlan=null){
      const box=document.createElement('dialog');
      box.id='updateProgress';
      box.style.cssText='margin:auto;width:min(92vw,420px);max-height:90dvh;overflow:auto;border-radius:24px;padding:24px;color:rgb(var(--theme-navy));text-align:center';
      box.innerHTML='<h2 id="updateTitle"></h2><div class="px-loader-wrap" hidden><div class="px-canvas-shell"><canvas class="px-canvas" width="320" height="120" aria-hidden="true"></canvas><div class="px-chips-top"><span class="px-scene-chip"></span></div></div><div class="px-steps" aria-hidden="true"><span class="px-step" data-s="1">1 일정</span><span class="px-step" data-s="2">2 맛집</span><span class="px-step" data-s="3">3 거점</span><span class="px-step" data-s="4">4 완성</span></div><div class="px-bar-track"><div class="px-bar-fill"></div></div></div><p role="status" class="up-desc" style="margin:12px 0;overflow-wrap:anywhere"></p><div class="up-clock"></div><section class="up-actions" style="display:grid;gap:10px"></section>';
      box.setAttribute('aria-labelledby','updateTitle');
      document.body.append(box);box.showModal();

      const heading=box.querySelector('#updateTitle');
      const pxWrap=box.querySelector('.px-loader-wrap');
      const pxCanvas=box.querySelector('.px-canvas');
      const pxChip=box.querySelector('.px-scene-chip');
      const pxSteps=[...box.querySelectorAll('.px-step')];
      const pxBarFill=box.querySelector('.px-bar-fill');
      const desc=box.querySelector('[role=status]');
      desc.style.whiteSpace='pre-line';
      const clock=box.querySelector('.up-clock');
      const buttons=box.querySelector('section');

      const profile=detectPixelProfile(pixelPlan);
      let stageCtrl=profile?createPixelTravelStage(pxCanvas,profile):null;
      if(profile)pxChip.textContent=profile.chipText;

      function setStage(n){
        if(!stageCtrl)return;
        const clamped=Math.max(1,Math.min(4,n));
        stageCtrl.setStage(clamped);
        pxSteps.forEach((el,i)=>{
          const s=i+1;
          el.classList.toggle('is-done',s<clamped||(clamped===4&&s===4));
          el.classList.toggle('is-active',s===clamped&&clamped<4);
        });
        const widths={1:'25%',2:'55%',3:'82%',4:'100%'};
        pxBarFill.style.width=widths[clamped]||'25%';
      }

      const start=Date.now();
      const timer=setInterval(()=>clock.textContent='진행 중 · '+Math.floor((Date.now()-start)/1000)+'초',1000);
      box.oncancel=e=>e.preventDefault();

      function show(title,msg,stageOverride=null){
        heading.textContent=title;desc.textContent=msg;buttons.replaceChildren();clock.hidden=false;
        if(stageCtrl){
          pxWrap.hidden=false;
          setStage(stageOverride||inferPixelStage(title,msg));
          stageCtrl.start();
        }
      }
      function ask(title,msg,choices,diagnostic){
        heading.textContent=title;desc.textContent=msg;buttons.replaceChildren();clock.hidden=true;
        if(stageCtrl){stageCtrl.stop();pxWrap.hidden=true;}
        if(diagnostic){
          const info=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('div');
          info.style.cssText='margin:12px 0;text-align:left;font-size:14px;line-height:1.6';
          summary.textContent='상세 오류 보기';summary.style.cssText='cursor:pointer;color:rgb(var(--theme-sage));font-weight:bold;padding:8px';
          content.textContent=diagnostic;info.append(summary,content);desc.append(info);
        }
        return new Promise(resolve=>choices.forEach(([key,label,required],i)=>{
          const b=document.createElement('button');b.type='button';b.textContent=label;
          b.className=dialogChoiceClass(choices,required);
          b.onclick=()=>{buttons.replaceChildren();resolve(key)};
          buttons.append(b);if(!i)b.focus();
        }));
      }
      async function celebrate(title='가이드북이 완성되었어요!',msg='잠시 후 나만의 여행 가이드북이 열립니다.'){
        if(!stageCtrl)return;
        show(title,msg,4);
        clock.textContent='완료 ✨';
        await sleepMs(850);
      }
      return {show,ask,setStage,celebrate,close(){clearInterval(timer);stageCtrl?.stop();box.close();box.remove()}};
    }
    function wizardError(err){
      if(err?.diagnostic)return err.message;
      const msg=String(err.message||err).replace(/https?:\/\/\S+/g,'[연결 주소]').replace(/AIza[\w-]+/g,'[키]');
      if(err instanceof SyntaxError)return '응답 형식을 읽지 못했습니다. 입력한 내용을 확인하고 다시 시도해 주세요.';
      if(err.name==='QuotaExceededError')return '이 기기의 저장 공간이 부족합니다.';
      if(/401|403|permission.denied/i.test(msg))return '접근 권한을 확인해 주세요. '+msg;
      if(/Failed to fetch|networkerror|abort|load failed/i.test(msg))return '연결이 끊겼거나 응답이 늦습니다. 인터넷 연결을 확인해 주세요.';
      return msg.slice(0,350);
    }
    async function saveWizardSchedule(edit,next,ui){
      const id=edit.id;
      let local=false;
      if(!liveRead(LIVE_ROOMS)[id]){
        const choice=await ui.ask('이전 일정을 백업해 둘까요?','여행 정보를 암호화해 비공개 클라우드에 저장합니다. 최근 3개 일정까지 복구할 수 있어요. 초대 링크를 보내기 전에는 가족에게 공유되지 않아요.',[['yes','백업하고 업데이트'],['device','백업 없이 이 기기에만 저장'],['cancel','취소']]);
        if(choice==='cancel')return null;
        local=choice==='device'?'device':false;
      }
      for(;;){
        if(!local){
          ui.show('일정을 저장하고 있습니다','클라우드에 연결하고 이전 버전을 보관합니다.');
          try{await editCommit(id,edit.base,next,true);return 'cloud'}
          catch(err){
            const linked=!!liveRead(LIVE_ROOMS)[id];
            const result=await ui.ask('클라우드 저장을 완료하지 못했습니다',
              wizardError(err)+' '+(linked?'사본은 가족과 동기화되지 않습니다.':'이 기기에만 저장하면 이전 버전은 보관되지 않습니다.'),
              [['retry','다시 저장하기 · AI 재호출 없음'],['local',linked?'내 기기에 사본 저장':'이전 버전 없이 내 기기에 저장'],['cancel','저장 취소 · 입력 화면으로']]);
            if(result==='cancel')return null;
            if(result==='retry')continue;
            local=linked?'copy':'device';
          }
        }
        const record=getSavedTrips().find(t=>t.id===id);
        if(!record)throw Error('이 기기에서 여행을 찾지 못했습니다.');
        if(local==='device'&&(liveRead(LIVE_ROOMS)[id]||!liveEqual(editProjection(record.data),edit.base)))throw Error('편집 중 여행이 변경되었습니다. 최신 여행을 다시 열어 주세요.');
        return local;
      }
    }
async function generateAiGuidebook(fast=false){
 if(working)return;
 return withTrialWork(()=>runGuide(fast));
}
async function runGuide(fast=false){
 if(updating&&!mayEditGuide(updating.id))return;
      if(working)return;
      if(!updating&&!(await checkOwnedTripLimit('새 여행을 만들려면')))return;
      const edit=updating,policy=edit?W('policy').value:'new',manual=!!edit&&policy==='save';
      const partial=policy==='food'||policy==='place';
      const payload = partial?{
       ...placeProfile(edit.record.data),
       mode:edit.record.mode,
       hotels:edit.record.data.planInput?.hotels||[],
       foodStyles:getSelectedChipValues('wiz-food-style-chips'),
       foodLike:document.getElementById('wiz-food-like')?.value.trim()||'',
       foodAvoid:document.getElementById('wiz-food-avoid')?.value.trim()||''
      }:collectWizardPayload();
      if(!partial&&(!payload.destination||!payload.startDate||!payload.endDate||payload.endDate<payload.startDate)){goToWizardStep(1);alert('여행지와 여행 기간을 확인해 주세요.');return}
      if(!partial&&domesticTicketInvalid(payload)){goToWizardStep(2);showToast('교통편 출발·도착 일시와 여행 기간을 확인해 주세요.',true);return}
      if(!partial&&payload.rentalPickup&&payload.rentalReturn&&payload.rentalReturn<=payload.rentalPickup){goToWizardStep(2);showToast('렌터카 반납 일시는 인수 일시보다 늦어야 합니다.',true);return}
      if(!partial&&payload.hotels.some(h=>h.checkOut&&h.checkIn&&h.checkOut<=h.checkIn)){goToWizardStep(3);alert('체크아웃은 체크인 다음 날부터 가능합니다.');return}
      if(edit&&manual&&edit.base.timelineDays.length!==1+(Date.parse(payload.endDate)-Date.parse(payload.startDate))/86400000&&await wizardQuestion('여행 기간만 바꿀까요?','기존 일차별 일정은 그대로 유지됩니다.',[['ok','기간만 변경'],['cancel','돌아가기']])!=='ok')return;
      const savedPersonal = (getSavedApiKeys()[selectedProvider] || '').trim();
      const typedPersonal = (document.getElementById('wiz-apikey-input').value || '').trim();
      const useProxyLoggedIn = isProxyMode() && !!getValidGoogleAuthToken() && (!typedPersonal || typedPersonal === savedPersonal);
      const personal = useProxyLoggedIn ? '' : (typedPersonal || savedPersonal);
const apiKey=manual?'':(useProxyLoggedIn?PROXY_SENTINEL:(personal||(edit?await guideActionKey('edit',edit.id):availableKey()))),useTrial=!manual&&!personal&&guideUsesTrial(apiKey);
const quota=useTrial?trialQuota():null;
if(useTrial&&quota.count>=TRIAL_LIMIT){await wizardQuestion('체험 횟수를 모두 사용했습니다',TRIAL_LIMIT_MESSAGE,[['ok','확인']]);return}
function recordUse(){if(useTrial){recordTrialUse(quota)}}
      if (!manual&&isProxyMode()&&!proxyStatus.loaded) { await refreshProxyStatus(); }
      if (!manual&&isProxyKey(apiKey)&&!(await ensureProxyReadyForAction(partial?'place':'guide',payload.mode))) { return; }
      if (!manual&&!apiKey) { goToWizardStep(6);showToast(edit?'AI 없이 수정하려면 정보만 수정하고 일정 유지를 선택하세요.':'Gemini API 키를 등록한 뒤 가이드북을 생성해 주세요.');return; }
 if(!manual){try{requireGeminiKey(selectedProvider,apiKey)}catch(e){goToWizardStep(6);showToast(e.message);return}}
      if(!manual&&!useTrial&&personal&&(personal!==(getSavedApiKeys().gemini||'')||liveRead(TRIAL_STORE).code)){
 working=true;
 const msg=byInviteId('wiz-apikey-saved-msg');msg.textContent='Gemini API 키를 확인하고 있습니다…';
 try{
  const ended=await registerPersonalGeminiKey(personal);
  msg.textContent='확인된 API 키를 저장했습니다.';
  byInviteId('wiz-trial-key-notice').hidden=!liveRead(TRIAL_STORE).code;
  if(ended)showToast('개인 API 키가 등록되어 체험판이 종료되었습니다.');
 }catch(e){goToWizardStep(6);msg.textContent=wizardError(e)+' 기존 키와 체험판은 유지됩니다.';showToast(msg.textContent,true);return}
 finally{working=false}
}
working=true;goToWizardStep(6);

      const genBtn = document.getElementById('wiz-generate-btn');
      const loadBox = document.getElementById('wiz-loading-box');
      genBtn.disabled = true;
      genBtn.classList.add('opacity-50');
const statusUI=wizardProgress(manual?null:payload);
statusUI.show(manual?'변경 내용을 확인하고 있습니다':'AI가 여행 일정을 만들고 있습니다',manual?'잠시만 기다려 주세요.':'여행 기간과 요청 사항을 반영하고 있습니다. 이 화면을 열어 두세요.',partial?(policy==='food'?2:3):1);

      try {
        if(partial){
 const rec=edit.record,food=policy==='food',label=food?'식당·카페':'거점별 장소';
 statusUI.show(label+' 추천을 찾고 있어요','기존 목록과 비교해 새 장소만 추가합니다.');
 const after=await refreshLists(rec,food,payload,apiKey,statusUI);
 if(!after){await statusUI.ask('기존 추천을 유지했어요','새로 추천할 수 있는 장소를 찾지 못했어요. 기존 정보는 그대로예요.',[['ok','확인']]);return}
 if(await statusUI.ask(label+' 추천을 추가할까요?',(statusUI.partialWarning||'')+' 현재 일정과 등록된 거점의 추천은 유지하고, 5단계 음식 취향을 반영해 새 장소만 추가해요. 1~4단계의 변경은 저장되지 않아요.'+(liveRead(LIVE_ROOMS)[rec.id]?' 가족에게도 반영돼요.':''),[['yes','추천 추가'],['no','취소']])!=='yes')return;
 statusUI.show('추천을 저장하고 있어요','기존 일정과 가족 기록을 유지합니다.');
 await saveSpot(rec,{group:food?'day':'hub'},null,after);
 recordUse();working=false;closeWizard();openSavedTrip(rec.id);
 if(!food)switchGuideTab('food');
 
 showToast(label+' 추천을 추가했어요.');return;
 }
        const extra='\n항공편·열차의 직접 입력 및 승차권에서 입력한 일시는 우선 반영. 가는 편은 명시된 출발·도착 날짜 및 시각 이후 목적지 활동, 오는 편은 명시된 출발 시각 이전 충분한 역·공항 이동 및 대기 시간 확보. 편명·열차번호만으로 운항시각을 확정하지 마세요. 미예약 정보는 추천으로만 안내하고 확정 예약을 만들지 마세요. 첫날과 마지막 날은 여유 있게 구성하세요. 숙박 희망 지역: '+(payload.area||'동선에 맞게 추천')+' 렌터카 미정 시 선택했다면 여행 기간 전체 기준. 이동 미정 시 적합한 방법 추천.';
        const totalPlannedDays=tripPlannedTotalDays(payload);
        const isProgressiveInitial=!manual&&!partial&&totalPlannedDays>=PROGRESSIVE_THRESHOLD_DAYS&&(!edit||policy==='new'||(policy==='keep'&&edit.base.timelineDays.length<totalPlannedDays));
        const targetEndDay=isProgressiveInitial?Math.min(totalPlannedDays,PROGRESSIVE_CHUNK_DAYS):totalPlannedDays;
        const context=policy==='keep'?' 기존 동선은 최대한 유지하고 변경 조건만 조정하세요. '+JSON.stringify(edit.base.timelineDays.map(d=>[d.dateLabel,d.themeTitle,d.events.map(e=>[e.time,e.title,e.basePoint])])):'';
        const timelineRaw=manual?null:await requestSchedule(payload,apiKey,statusUI,buildTimelineAiPrompt(payload)+extra+context,isProgressiveInitial?{startDay:1,endDay:targetEndDay,requestOutline:true}:{});
        const guideJson=manual?editClone(edit.record.data):extractJsonFromText(timelineRaw,'timelineDays');
 if(!manual&&(!guideJson.timelineDays.every((day,i)=>Number(day?.day)===i+1&&Array.isArray(day?.events)&&day.events.length&&day.events.every(e=>e&&typeof e.title==='string'))||guideJson.timelineDays.length!==targetEndDay))throw Error('AI가 일정 일부를 빠뜨려 저장하지 않았어요. 잠시 후 다시 시도해 주세요.');
        if(!manual){
          guideJson.progressiveGen=isProgressiveInitial&&targetEndDay<totalPlannedDays;
          if(isProgressiveInitial&&Array.isArray(timelineRaw?.dayOutline)&&timelineRaw.dayOutline.length){
            guideJson.dayOutline=timelineRaw.dayOutline;
          }else if(!isProgressiveInitial){
            guideJson.dayOutline=[];
          }
        }
        if(guideJson){guideJson.planInput=payload;guideJson.tripMeta||={};guideJson.tripMeta.dateRange=planDates(payload);guideJson.tripMeta.travelers=payload.guestText;
        if(edit)guideJson.tripMeta.title=W('name').value.trim()||edit.base.title;
        if(!manual&&guideJson.reservations){if(!payload.flightsOut.length&&!payload.flightsIn.length)guideJson.reservations.flights=[];if(!payload.hotels.some(h=>!h.areaOnly))guideJson.reservations.hotels=[]}}
        if (!guideJson || !Array.isArray(guideJson.timelineDays) || !guideJson.timelineDays.length) {
          throw new Error('일정 데이터가 올바르게 생성되지 않았습니다. 다시 시도해 주세요.');
        }
let poolWarning='';
if(!manual){
 const prior=policy==='keep'?edit.record.data:null;
 const strictDbActive=payload.mode!=='domestic'||canUseDomesticDb(apiKey,payload.mode);
 for(const day of guideJson.timelineDays)for(const e of day.events){
  delete e.hubId;
  // 실재 장소 DB(국내 카카오·TourAPI / 해외 Places) 활성 시 1단계 일정 AI가 임의로 끼워 넣은 미검증 장소는 제거하고 DB 단계에서만 채움
  e.places=strictDbActive?[]:selectDay(e.places,payload,e);
 }
 if(prior){
  restoreMeals(guideJson,payload,prior,strictDbActive);
  for(const day of guideJson.timelineDays){
   const oldDay=prior.timelineDays.find(d=>d.dateLabel===day.dateLabel)||prior.timelineDays.find(d=>d.day===day.day);
   for(const e of day.events){const old=oldDay?.events?.find(x=>x.title===e.title&&x.time===e.time);if(!old)continue;const list=e.places||=[];for(const x of old.places||[])if(x.manualPlace&&!overlapsSpot(x,list))list.push(editClone(x));}
  }
 }
 const dining=await recommendDining(guideJson,payload,apiKey,statusUI,'gap');
 if(dining.error&&(!dining.added||[401,403,429].includes(dining.error.httpStatus)))throw dining.error;
 if(dining.error)poolWarning+='일부 식사 시간 추천을 마치지 못했어요. ';
 const slots=mealSlots(guideJson,payload);
 const missing=slots.filter(x=>x.info.meal?!x.info.food:!x.info.coffee);
 const meals=slots.filter(x=>x.info.meal);
 if(!slots.length&&guideJson.timelineDays.length>1&&!guideJson.timelineDays.some(d=>d.events.some(fixedMeal)))
  throw Error('AI가 식사 시간을 빠뜨려 저장하지 않았어요. 여행 조건은 그대로예요.');
 if(!dining.notice&&((meals.length&&meals.every(x=>!x.info.food))||(slots.length&&missing.length===slots.length)))
  throw Error('일정에 넣을 식당·카페를 확인하지 못해 저장하지 않았어요. 입력한 조건은 그대로예요.');
 if(prior&&mealSlots(prior,placeProfile(prior)).some(x=>x.info.food)&&!meals.some(x=>x.info.food))
  throw Error('조정된 일정에 식당 추천이 없어 기존 가이드북을 유지했어요.');
 if(missing.length)poolWarning=missing.length+'개 식사·간식 일정에 추천이 없어요. 일정에서 더 찾을 수 있어요. ';
 if(dining.notice)poolWarning=dining.notice;
 // Custom categories and manual hub places are user data, never generated by AI.
 guideJson.customPlaceCategories=edit?customCategories(edit.record.data).map(({key,label})=>({key,label})):[];
 const hubSource=prior?.hubPlacesData||(edit?visibleHubs(edit.record.data).map(h=>({...h,categories:Object.fromEntries(Object.entries(h.categories).map(([k,list])=>[k,list.filter(x=>x.manualPlace||customCategoryKey(k))]))})):[]);
 guideJson.hubPlacesData=inputHubs(payload,hubSource,customCategories(guideJson));
 if(prior)for(const h of guideJson.hubPlacesData)for(const [cat,list] of Object.entries(h.categories||{})){
  if(['food','cafe','bar'].includes(cat))h.categories[cat]=list.filter(x=>x.manualPlace||(!excludedDining(x,payload,cat)&&
    (payload.mode==='domestic'||(x.placesVerified&&x.groundedMapsUri))));
 }
 const initialHubIds=isProgressiveInitial?hubsForTimelineDays(guideJson.hubPlacesData,guideJson.timelineDays,payload):null;
 const outcome=await recommendPools(guideJson,payload,apiKey,statusUI,'build',null,null,initialHubIds);
 if(outcome.notice&&!poolWarning)poolWarning=outcome.notice;
 if(outcome.error&&[401,403,429].includes(outcome.error.httpStatus))throw outcome.error;
 if(outcome.error)poolWarning+='일부 거점 추천을 마치지 못했어요. '+wizardError(outcome.error);
}
        const initialBookings = domesticTicketBookings(payload);
        const aiFlights = guideJson?.reservations?.flights || [];
        const aiHotels = guideJson?.reservations?.hotels || [];

        if (payload.flightsOut.length || payload.flightsIn.length || payload.flightUrl) {
          const detailParts = [];
          if (payload.flightsOut.length) detailParts.push(`가는 편: ${payload.flightsOut.join(' → ')}`);
          if (payload.flightsIn.length) detailParts.push(`오는 편: ${payload.flightsIn.join(' → ')}`);
          const flightTips = aiFlights.map(f => f.tip ? `[${f.direction || '항공'}] ${f.tip}` : '').filter(Boolean).join('\n');
          initialBookings.push({
            id: 'bk_flight_' + Date.now(),
            category: 'flight',
            title: `${payload.destination} 왕복 항공편`,
            datetime: `${payload.startDate} ~ ${payload.endDate}`,
            bookingCode: '',
            url: payload.flightUrl || '',
            detail: detailParts.join('\n'),
            aiTip: flightTips
          });
        }
        if (payload.rentalPickup || payload.rentalReturn || payload.rentalPickupPlace || payload.rentalReturnPlace || payload.rentalNote || payload.rentalCode || payload.rentalUrl) {
          const rentalPlaceLine = [payload.rentalPickupPlace ? `인수: ${payload.rentalPickupPlace}` : '', payload.rentalReturnPlace ? `반납: ${payload.rentalReturnPlace}` : ''].filter(Boolean).join(' / ');
          initialBookings.push({
            id: 'bk_rental_' + Date.now(),
            category: 'rental',
            title: '현지 렌터카 예약',
            datetime: [payload.rentalPickup?.replace('T', ' '), payload.rentalReturn?.replace('T', ' ')].filter(Boolean).join(' ~ '),
            bookingCode: payload.rentalCode || '',
            url: payload.rentalUrl || '',
            detail: [rentalPlaceLine, payload.rentalNote].filter(Boolean).join('\n'),
            aiTip: ''
          });
        }
        (payload.hotels || []).filter(h=>!h.areaOnly).forEach((h, idx) => {
          const matchedAi = aiHotels[idx] || aiHotels.find(ah => ah.name && h.name && ah.name.includes(h.name.slice(0, 3))) || {};
          initialBookings.push({
            id: `bk_hotel_${Date.now()}_${idx}`,
            category: 'hotel',
            title: h.name || '숙소 예약',
            datetime: [h.checkIn, h.checkOut].filter(Boolean).join(' ~ '),
            bookingCode: h.bookingCode || '',
            url: h.bookingUrl || '',
            detail: `조식 ${h.breakfast ? '포함' : '미포함'} · 석식 ${h.dinner ? '포함' : '미포함'}`,
            aiTip: matchedAi.tip || ''
          });
        });

        if(edit){
          const next=editProjection(guideJson);
          if(manual&&!liveEqual(payload.startDate,edit.record.data.planInput?.startDate)&&next.timelineDays.length===1+(Date.parse(payload.endDate)-Date.parse(payload.startDate))/86400000)
            next.timelineDays.forEach((day,i)=>{const d=new Date(Date.parse(payload.startDate)+i*86400000);day.dateLabel=(d.getUTCMonth()+1)+'/'+d.getUTCDate()+'('+'일월화수목금토'[d.getUTCDay()]+')'});
          if(!manual&&next.timelineDays.length!==targetEndDay)throw Error('AI가 여행 일수를 맞추지 못했습니다. 다시 시도해 주세요.');
          if(manual&&(next.timelineDays.length>=totalPlannedDays||totalPlannedDays<PROGRESSIVE_THRESHOLD_DAYS||String(payload.destination||'').trim()!==String(edit.record.data.planInput?.destination||'').trim())){next.progressiveGen=false;next.dayOutline=[];}
          if(policy!=='new')next.generated=edit.base.generated;
          if(!manual){
            const fresh=policy==='new';
            const title=fresh?'새 일정과 장소로 교체할까요?':'추천 일정으로 업데이트할까요?';
            const notice=fresh?'기존 일정과 거점별 추천은 모두 새 결과로 바뀝니다.':'일치하는 식사 일정과 등록된 거점의 기존 추천은 유지합니다.';
            if(await statusUI.ask(title,poolWarning+notice+' 예약·메모·찜·준비물·정산은 유지돼요.',[['yes',fresh?'새 결과로 교체':'추천 일정으로 변경'],['cancel','취소']])!=='yes')return;
          }
const saved=await saveWizardSchedule(edit,next,statusUI);if(!saved)return;
statusUI.show('마무리하고 있습니다','이 기기에 일정과 예약 정보를 저장합니다.');
          const latest=getSavedTrips().find(x=>x.id===edit.id);
if(!latest)throw Error('여행을 찾지 못했습니다.');
if(saved!=='cloud')latest.data=editApply(latest.data,next);
if(saved==='copy'){latest.id='trip_'+Date.now()+'_'+liveRandom(6);latest.createdAt=new Date().toISOString();latest.data.tripMeta.title=ensureUniqueTripTitle((latest.data.tripMeta.title||'맞춤 여행 가이드북')+' (기기 사본)',latest.id)}
          latest.bookings||=[];
          for(const [i,b] of initialBookings.entries()){
            if(liveEqual(edit.record.data.planInput,payload))break;
            const same=latest.bookings.find(x=>x.category===b.category&&(!['hotel','transport'].includes(b.category)&&!b.id.startsWith('bk_dom_')||x.title===b.title));
            if(!same)latest.bookings.push(b);
            else if(!liveEqual(edit.record.data.planInput,payload)&&['detail','datetime','bookingCode','url'].some(k=>b[k]&&b[k]!==same[k])){
if(await statusUI.ask('예약 정보도 변경할까요?',same.title+' 예약에 새 입력값을 반영합니다.',[['yes','예약 정보 변경'],['no','기존 예약 유지']])==='yes')Object.assign(same,{...b,id:same.id,bookingCode:b.bookingCode||same.bookingCode,url:b.url||same.url});
            }
          }
upsertTrip(latest);recordUse();working=false;closeWizard();openSavedTrip(latest.id);showToast(saved==='copy'?'기기에 사본을 저장했습니다. 가족 공유 원본은 그대로입니다.':saved==='device'?'이 기기에만 저장했습니다.':'가이드북을 업데이트했습니다.');return;
        }
        guideJson.tripMeta ||= {};
        guideJson.tripMeta.title = ensureUniqueTripTitle(guideJson.tripMeta.title || '맞춤 여행 가이드북');
        const tripRecord = {
          id: 'trip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          mode: payload.mode,
          createdAt: new Date().toISOString(),
          data: guideJson,
          wishlist: [],
          checkedItems: [],
          memoTags: DEFAULT_MEMO_TAGS.map(t => ({ ...t })),
          memos: [],
          bookings: initialBookings,
          settlement: buildDefaultSettlement(payload.mode, guideJson?.tripMeta?.currency, payload.guests)
        };
        upsertTrip(tripRecord);
recordUse();
        currentTripId = tripRecord.id;
        currentTripData = guideJson;
        const progDone=progressiveGuideStatus(guideJson);
        await statusUI.celebrate(progDone.incomplete?`1~${progDone.doneDays}일차 가이드북을 먼저 만들었어요!`:'가이드북이 완성되었어요!', progDone.incomplete?`${payload.destination} 가이드북을 열어드려요. 상단 버튼으로 ${progDone.nextRangeLabel}를 이어서 만들 수 있어요.`:`${payload.destination} 맞춤 여행 가이드북을 여는 중입니다.`);

        working=false;closeWizard();
        renderGuidebookView();

        showToast(poolWarning||(progDone.incomplete?`✨ 전체 ${progDone.totalDays}일 중 1~${progDone.doneDays}일차를 먼저 완성했어요! 이어서 만들기 버튼으로 ${progDone.nextRangeLabel}를 추가하세요.`:'🎉 맞춤 여행 가이드북이 완성되었습니다!'));
      } catch (err) {
if(!err.guideStopped)await statusUI.ask(err.httpStatus===503?'Gemini가 아직 응답하지 않아요':'작업을 완료하지 못했습니다',wizardError(err)+(err.httpStatus===503&&edit?' 기존 가이드북은 변경되지 않았어요.':''),[['back','입력 화면으로 돌아가기']],err.diagnostic);
      } finally {
statusUI.close();        document.getElementById('wizard-modal').inert=false;working=false;genBtn.disabled = false;
        genBtn.classList.remove('opacity-50');
        loadBox.classList.add('hidden');
      }
    }


// Acquire before the first await, including key lookup and proxy readiness.
let continuationPending=false;
async function continueProgressiveTrip(id=null){
 const targetId=id??currentTripId;
 if(!targetId||working||tripEditBusy||continuationPending)return;
 const library=activeLibrary,account=accountName();
 const sameOwner=()=>library===activeLibrary&&account===accountName();
 const start=getSavedTrips().find(t=>t.id===targetId);
 if(!start)return;
 const base=editProjection(start.data);
 const roomId=liveRead(LIVE_ROOMS)[targetId]?.room;
 function readUnchanged(){
  if(!sameOwner()||!canEditGuide(targetId)||liveRead(LIVE_ROOMS)[targetId]?.room!==roomId)
   throw Error('계정 또는 공유 권한이 변경됐어요. 여행을 다시 열어 주세요.');
  const rec=getSavedTrips().find(t=>t.id===targetId);
  if(!rec||!liveEqual(editProjection(rec.data),base))
   throw Error('다른 창에서 여행이 변경됐어요. 최신 일정을 확인하고 다시 시도해 주세요.');
  return rec;
 }
 continuationPending=true;
 const run=()=>withTrialWork(()=>continueProgressiveTripUnlocked(targetId,readUnchanged,base));
 try{
  if(!navigator.locks?.request)return await run();
  return await navigator.locks.request('ddalkkak:continue:'+targetId,{ifAvailable:true},
   lock=>lock?run():showToast('다른 창에서 이 여행을 이어 만들고 있어요.',true));
 }catch(e){
  showToast(e.message||'일정을 확인한 뒤 다시 시도해 주세요.',true);
 }finally{continuationPending=false;}
}
async function continueProgressiveTripUnlocked(targetId,readUnchanged,base){
 if(blockSampleOnlyFeature('일정 이어서 만들기'))return;
 if(!mayEditGuide(targetId))return;
 if(working||tripEditBusy)return;
 if((typeof inlineEditDraft!=='undefined'&&inlineEditDraft)||(typeof titleEditId!=='undefined'&&titleEditId)){
  showToast('먼저 진행 중인 일정·제목 편집을 저장하거나 닫은 뒤 이어서 만들기를 눌러 주세요.',true);
  return;
 }
 const rec=readUnchanged();
 const prog=progressiveGuideStatus(rec.data);
 if(!prog.incomplete){
  showToast('이미 전체 일정이 완성되어 있어요.');
  return;
 }
 if(rec.data.timelineDays.some((day,i)=>Number(day.day)!==i+1)){
  showToast('기존 일정의 날짜 순서를 확인한 뒤 다시 시도해 주세요.',true);
  return;
 }
 const p=placeProfile(rec.data);
 const savedPersonal=(getSavedApiKeys()[selectedProvider]||'').trim();
 const useProxyLoggedIn=isProxyMode()&&!!getValidGoogleAuthToken()&&!savedPersonal;
 const apiKey=useProxyLoggedIn?PROXY_SENTINEL:(savedPersonal||await guideActionKey('edit',rec.id));
 const useTrial=!savedPersonal&&guideUsesTrial(apiKey);
 const quota=useTrial?trialQuota():null;
 if(useTrial&&quota.count>=TRIAL_LIMIT){await wizardQuestion('체험 횟수를 모두 사용했습니다',TRIAL_LIMIT_MESSAGE,[['ok','확인']]);return;}
 if(isProxyMode()&&!proxyStatus.loaded)await refreshProxyStatus();
 if(isProxyKey(apiKey)&&!(await ensureProxyReadyForAction('guide',p.mode)))return;
 if(!apiKey){openApiModal();showToast('일정을 이어서 만들려면 API 키를 등록하거나 구글 로그인을 해주세요.',true);return;}
 try{requireGeminiKey(selectedProvider,apiKey)}catch(e){showToast(e.message,true);return;}

 if(working||tripEditBusy||inlineEditDraft||titleEditId)return;
 readUnchanged();
 const statusUI=wizardProgress(p);
 working=true;
 try{
 statusUI.show(`${prog.nextRangeLabel} 일정을 이어서 만들고 있어요`,`전체 ${prog.totalDays}일 중 ${prog.nextStart}~${prog.nextEnd}일차 생성 중 · 이 화면을 열어 두세요.`,1);
  const extra='\n항공편·열차의 직접 입력 및 승차권에서 입력한 일시는 우선 반영. 가는 편은 명시된 출발·도착 날짜 및 시각 이후 목적지 활동, 오는 편은 명시된 출발 시각 이전 충분한 역·공항 이동 및 대기 시간 확보. 편명·열차번호만으로 운항시각을 확정하지 마세요. 미예약 정보는 추천으로만 안내하고 확정 예약을 만들지 마세요. 첫날과 마지막 날은 여유 있게 구성하세요. 숙박 희망 지역: '+(p.area||'동선에 맞게 추천')+' 렌터카 미정 시 선택했다면 여행 기간 전체 기준. 이동 미정 시 적합한 방법 추천.';
  const chunkRaw=await requestSchedule(p,apiKey,statusUI,buildTimelineAiPrompt(p)+extra,{
   startDay:prog.nextStart,
   endDay:prog.nextEnd,
   priorDays:rec.data.timelineDays||[],
   dayOutline:rec.data.dayOutline||[]
  });
  const newDays=Array.isArray(chunkRaw?.timelineDays)?chunkRaw.timelineDays:[];
  const expectedCount=prog.nextEnd-prog.nextStart+1;
  if(newDays.length!==expectedCount||newDays.some((d,i)=>Number(d?.day)!==prog.nextStart+i||!Array.isArray(d?.events)||!d.events.length)){
   throw Error('AI가 이어지는 일정 일부를 빠뜨렸어요. 잠시 후 다시 시도해 주세요.');
  }
  const data=editClone(readUnchanged().data);
  const strictDbActive=p.mode!=='domestic'||canUseDomesticDb(apiKey,p.mode);
  for(const day of newDays){
   for(const e of day.events||[]){
    delete e.hubId;
    e.places=strictDbActive?[]:selectDay(e.places,p,e);
   }
  }
  const existingByDay=new Map((data.timelineDays||[]).map(d=>[Number(d.day),d]));
  for(const nd of newDays)existingByDay.set(Number(nd.day),nd);
  data.timelineDays=[...existingByDay.values()].sort((a,b)=>Number(a.day)-Number(b.day));

  let poolWarning='';
  const dining=await recommendDining(data,p,apiKey,statusUI,'gap');
  if(dining.error&&(!dining.added||[401,403,429].includes(dining.error.httpStatus)))throw dining.error;
  if(dining.notice)poolWarning=dining.notice;
  if(dining.error)poolWarning+='일부 식사 시간 추천을 마치지 못했어요. ';

  const isFinalChunk=prog.nextEnd>=prog.totalDays;
  data.hubPlacesData=inputHubs(p,data.hubPlacesData,customCategories(data));
  const chunkHubIds=isFinalChunk?null:hubsForTimelineDays(data.hubPlacesData,newDays,p);
  readUnchanged();
  const outcome=await recommendPools(data,p,apiKey,statusUI,'build',null,null,chunkHubIds);
  if(outcome.notice&&!poolWarning)poolWarning=outcome.notice;
  if(outcome.error&&[401,403,429].includes(outcome.error.httpStatus))throw outcome.error;
  if(outcome.error)poolWarning+='일부 거점 추천을 마치지 못했어요. ';

  data.progressiveGen=!isFinalChunk;
  const next=editProjection(data);
  statusUI.show('이어 만든 일정을 저장하고 있어요','기존 일정과 기록을 안전하게 유지합니다.');
  const latestRec=readUnchanged();
  if(liveRead(LIVE_ROOMS)[latestRec.id]){
   await editCommit(latestRec.id,base,next);
  }else{
   latestRec.data=editApply(latestRec.data,next);
   upsertTrip(latestRec);
  }
  if(useTrial)recordTrialUse(quota);

  const refreshed=getSavedTrips().find(t=>t.id===targetId);
  if(currentTripId===targetId&&refreshed){
   currentTripData=refreshed.data;
   const nextProg=progressiveGuideStatus(currentTripData);
   await statusUI.celebrate(
    isFinalChunk?'전체 일정이 모두 완성되었어요!':`${prog.nextRangeLabel} 일정을 이어 붙였어요!`,
    isFinalChunk?`전체 ${prog.totalDays}일 가이드북을 확인해 보세요.`:`이제 ${nextProg.nextRangeLabel}만 남았어요. ${prog.nextStart}일차로 이동합니다.`
   );
   working=false;
   renderGuidebookView(prog.nextStart-1);
   showToast(poolWarning||(isFinalChunk?`🎉 전체 ${prog.totalDays}일 가이드북이 모두 완성되었습니다!`:`✨ ${prog.nextRangeLabel} 일정을 추가했어요! (${prog.nextEnd}/${prog.totalDays}일 완성)`));
  }else{
   showToast(`✨ ${prog.nextRangeLabel} 일정을 저장했어요!`);
  }
 }catch(err){
  if(!err.guideStopped)await statusUI.ask(err.httpStatus===503?'Gemini가 아직 응답하지 않아요':'일정을 이어서 만들지 못했습니다',wizardError(err)+' 이미 완성된 1~'+prog.doneDays+'일차는 그대로 안전하게 보관되어 있어요.',[['ok','확인']],err.diagnostic);
 }finally{
  working=false;
  statusUI.close();
 }
}

async function loadMoreCategoryPlaces(hubIdx,catKey=null){return withTrialWork(()=>loadMoreCategoryPlacesUnlocked(hubIdx,catKey))}
async function loadMoreCategoryPlacesUnlocked(hubIdx,catKey=null){
 if(blockSampleOnlyFeature('AI 주변 장소 추가 추천'))return;
 if(!mayEditGuide())return;
 if(working)return;
 const rec=getCurrentTripRecord(),key=await guideActionKey('edit',rec?.id);
 if(!rec)return;
 if(isProxyMode()&&!proxyStatus.loaded)await refreshProxyStatus();
 if(isProxyKey(key)&&!(await ensureProxyReadyForAction('place',placeProfile(rec.data).mode)))return;
 if(!key)return openApiModal();
 const data=editClone(rec.data),h=visibleHubs(data)[hubIdx],quota=guideUsesTrial(key)?trialQuota():null;
 if(!h||(catKey!==null&&!Object.hasOwn(placeLimits,catKey)))return;
 if(quota&&quota.count>=TRIAL_LIMIT)return showToast(TRIAL_LIMIT_MESSAGE,true);
 const ui=wizardProgress(placeProfile(data));working=true;
 try{
  const result=await recommendPools(data,placeProfile(data),key,ui,'single',h,catKey);
  if(!result.added)return showToast('새로 추가할 장소가 없어요. 기존 목록은 그대로예요.');
  await saveSpot(rec,{group:'hub'},null,data);
  if(quota){recordTrialUse(quota)}
  if(currentTripId===rec.id){currentTripData=getCurrentTripRecord().data;renderFoodHubTab()}
  showToast(result.added+'곳을 추가했어요.');
 }catch(e){if(!e.guideStopped)await ui.ask('추가하지 못했어요',wizardError(e),[['ok','확인']],e.diagnostic)}
 finally{working=false;ui.close()}
}
function poolLink(e,info){
 const hubs=visibleHubs(currentTripData),idx=hubs.findIndex(h=>diningName(h.hubName)===diningName(e.basePoint));
 if(idx<0)return '';
 const h=hubs[idx];
 return '<button type="button" class="event-pool-button" onclick="viewPool('+idx+','+(info.cafe?1:0)+')">'+escapeHtml(h.hubName)+(info.cafe?' 식당·카페':' 주변 장소')+' 전체 보기 →</button>';
}
function viewPool(idx,dining){
 const h=visibleHubs(currentTripData)[idx];
 if(!h)return;
 currentFoodHub=h.hubId;collapsedHubs.delete(h.hubId);selectedPlaceCategories=dining?['food','cafe']:[];
 for(const k of selectedPlaceCategories)collapsedCategoryBoxes[h.hubId+'_'+k]=false;
 switchGuideTab('food');
 scrollGuidePanelStart(true);
}
function cuisineButtons(items){
 const names=[...new Set(items.map(foodKind))];
 if(names.length<2)return '';
 return '<div class="flex flex-wrap gap-2">'+['',...names].map(n=>'<button type="button" data-cuisine="'+escapeHtml(n)+'" aria-pressed="'+(!n)+'" onclick="filterDishes(this)">'+escapeHtml(n||'모든 음식')+'</button>').join('')+'</div>';
}
function filterDishes(btn){
 for(const el of btn.parentElement.children)el.setAttribute('aria-pressed',el===btn);
 for(const el of btn.parentElement.parentElement.querySelectorAll('[data-dish]'))el.style.display=!btn.dataset.cuisine||btn.dataset.cuisine===el.dataset.dish?'':'none';
}
    function isCurrentTripDomestic() {
      const rec = getCurrentTripRecord();
      if (rec?.mode) return rec.mode === 'domestic';
      if(currentTripData?.planInput?.mode)return currentTripData.planInput.mode==='domestic';
      const flag = currentTripData?.tripMeta?.countryFlag || '';
      const cur = currentTripData?.tripMeta?.currency || '';
      return flag.includes('🇰🇷') || /KRW|원/i.test(cur);
    }

    function buildMapUrls(query) {
      const q = encodeURIComponent(query || '');
      return {
        search: `https://www.google.com/maps/search/?api=1&hl=ko&query=${q}`,
        dir: `https://www.google.com/maps/dir/?api=1&hl=ko&destination=${q}`,
        naverSearch: `https://map.naver.com/p/search/${q}`,
        kakaoSearch: `https://map.kakao.com/link/search/${q}`
      };
    }

    function openKoreanNavi(app, destName, lat = '', lng = '') {
      const nameStr = String(destName || '').trim();
      const q = encodeURIComponent(nameStr);
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

      if (app === 'naver') {
        if (isMobile) {
          const appUrl = lat && lng
            ? `nmap://navigation?dlat=${lat}&dlng=${lng}&dname=${q}&appname=tripguidemaker`
            : `nmap://search?query=${q}&appname=tripguidemaker`;
          window.location.href = appUrl;
          setTimeout(() => window.open(`https://map.naver.com/p/search/${q}`, '_blank', 'noopener,noreferrer'), 900);
        } else {
          window.open(`https://map.naver.com/p/search/${q}`, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      if (app === 'kakao') {
        if (isMobile) {
          const appUrl = lat && lng
            ? `kakaomap://route?ep=${lat},${lng}&by=CAR`
            : `kakaomap://search?q=${q}`;
          window.location.href = appUrl;
          setTimeout(() => window.open(`https://map.kakao.com/link/search/${q}`, '_blank', 'noopener,noreferrer'), 900);
        } else {
          window.open(`https://map.kakao.com/link/search/${q}`, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      if (app === 'tmap') {
        if (isMobile) {
          const appUrl = lat && lng
            ? `tmap://route?goalname=${q}&goalx=${lng}&goaly=${lat}`
            : `tmap://search?name=${q}`;
          window.location.href = appUrl;
          setTimeout(() => window.open(`https://map.naver.com/p/search/${q}`, '_blank', 'noopener,noreferrer'), 1000);
        } else {
          copyTextValue(nameStr, `📱 PC에서는 티맵 앱 자동 실행이 제한됩니다. 목적지 '${nameStr}'가 복사되었습니다!`);
        }
      }
    }

    function renderKoreanNaviButtonsHtml(destName, lat = '', lng = '', labelText = '내비 바로 시작') {
      const safeName=jsStringAttr(destName);
      return `
        <div class="space-y-1.5">
          <div class="text-[11px] font-extrabold text-navy flex items-center gap-1">🧭 ${escapeHtml(labelText)}</div>
          <div class="grid grid-cols-3 gap-1.5">
            <button type="button" onclick="openKoreanNavi('naver', ${safeName}, ${jsStringAttr(lat)}, ${jsStringAttr(lng)})" class="py-2 rounded-xl bg-[#03C75A] hover:brightness-95 text-white text-center text-xs font-extrabold shadow-2xs transition cursor-pointer">
              N 네이버
            </button>
            <button type="button" onclick="openKoreanNavi('kakao', ${safeName}, ${jsStringAttr(lat)}, ${jsStringAttr(lng)})" class="py-2 rounded-xl bg-[#FEE500] hover:brightness-95 text-[#191919] text-center text-xs font-extrabold shadow-2xs transition cursor-pointer">
              K 카카오
            </button>
            <button type="button" onclick="openKoreanNavi('tmap', ${safeName}, ${jsStringAttr(lat)}, ${jsStringAttr(lng)})" class="py-2 rounded-xl bg-[#1E5EFF] hover:brightness-95 text-white text-center text-xs font-extrabold shadow-2xs transition cursor-pointer">
              T 티맵
            </button>
          </div>
        </div>`;
    }

function setupTripToolbars(){
 const header=document.querySelector('body > header');
 function measure(){
  const isSticky=getComputedStyle(header).position==='sticky';
  document.documentElement.style.setProperty('--guideHeader',isSticky?(Math.ceil(header.getBoundingClientRect().height)+'px'):'0px');
 }
 measure();new ResizeObserver(measure).observe(header);window.addEventListener('resize',measure);
 for(const row of document.querySelectorAll('.pillStrip')){
  let drag=null,suppressClick=false;
  row.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='mouse'||e.button!==0)return;
   suppressClick=false;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:row.scrollLeft,active:false};
  });
  row.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(!e.buttons){drag=null;row.classList.remove('is-dragging');return}
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.active){
    if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(dy))return;
    drag.active=true;suppressClick=true;row.classList.add('is-dragging');
    try{row.setPointerCapture(e.pointerId)}catch{}
   }
   e.preventDefault();row.scrollLeft=drag.left-dx;
  });
  const endDrag=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(drag.active){suppressClick=true;setTimeout(()=>{suppressClick=false},250)}
   drag=null;row.classList.remove('is-dragging');
   if(row.hasPointerCapture(e.pointerId))row.releasePointerCapture(e.pointerId);
  };
  row.addEventListener('pointerup',endDrag);
  row.addEventListener('pointercancel',endDrag);
  row.addEventListener('lostpointercapture',endDrag);
  row.addEventListener('pointerleave',e=>{if(drag&&!drag.active)drag=null});
  row.addEventListener('click',e=>{
   if(suppressClick&&e.detail){e.preventDefault();e.stopImmediatePropagation();suppressClick=false;return}
   if(e.target.closest('[data-hub-add]'))return;
   const index=[...row.children].indexOf(e.target.closest('button'));
   if(index<0)return;
   const offset=row.scrollLeft;
   requestAnimationFrame(()=>{
    row.scrollLeft=offset;
    const b=row.children[index];
    if(b){
     const r=row.getBoundingClientRect(),c=b.getBoundingClientRect();
     row.scrollLeft+=c.left<r.left?c.left-r.left:Math.max(0,c.right-r.right);
    }
    scrollGuidePanelStart();
   });
  },true);
 }
}
