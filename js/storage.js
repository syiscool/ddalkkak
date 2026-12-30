    const STORAGE_KEYS = {
      TRIPS: 'ai_travel_guide_saved_trips_v2',
      PROVIDER: 'ai_travel_guide_provider_v2',
      API_KEYS: 'ai_travel_guide_apikeys_v2'
    };

    const PROVIDER_META = {
      gemini: {
        label: 'Google Gemini API Key (3.5 Flash-Lite)',
        placeholder: '발급받은 Google Gemini API 키를 붙여넣으세요',
        guideHtml: `
          <div class="font-bold text-navy">무료 API 키 발급받아서 등록하는 방법</div>
          <div>1. <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noopener noreferrer" class="text-terracotta underline font-bold">Google AI Studio API 키 페이지 ↗</a>에 구글 계정으로 로그인합니다.</div>
          <div>2. <b>Create API key</b>를 눌러 새 키를 만들고 복사합니다.</div>
          <div>3. 아래 입력칸에 붙여넣고 <b>저장하기</b>를 누릅니다. (결제 연결 없는 무료 등급 권장)</div>`
      },
      openai: {
        label: 'OpenAI ChatGPT API Key (gpt-4o-mini)',
        placeholder: '발급받은 OpenAI API 키를 붙여넣으세요',
        guideHtml: `
          <div class="font-bold text-navy">🤖 OpenAI ChatGPT API 키 발급 방법</div>
          <div>1. <a href="https://platform.openai.com/api-keys" target="_blank" class="text-terracotta underline font-bold">OpenAI Platform ↗</a>에 로그인합니다.</div>
          <div>2. <b>[Create new secret key]</b>로 키를 발급받아 붙여넣으세요.</div>`
      },
      claude: {
        label: 'Anthropic Claude API Key (claude-3-5-sonnet)',
        placeholder: '발급받은 Anthropic Claude API 키를 붙여넣으세요',
        guideHtml: `
          <div class="font-bold text-navy">🧠 Anthropic Claude API 키 발급 방법</div>
          <div>1. <a href="https://console.anthropic.com/settings/keys" target="_blank" class="text-terracotta underline font-bold">Anthropic Console ↗</a>에 로그인합니다.</div>
          <div>2. <b>[Create Key]</b>로 키를 발급받아 붙여넣으세요.</div>`
      }
    };

    const PLACE_CATEGORIES = [
      { key: 'food', label: '식당', shortLabel: '식당', icon: '🍴' },
      { key: 'cafe', label: '카페', shortLabel: '카페', icon: '☕' },
      { key: 'bar', label: '바', shortLabel: '바', icon: '🍸' },
      { key: 'shopping', label: '쇼핑', shortLabel: '쇼핑', icon: '🛍️' },
      { key: 'nature', label: '명소', shortLabel: '명소', icon: '🏞️' },
      { key: 'activity', label: '체험', shortLabel: '체험', icon: '🎡' },
      { key: 'indoor', label: '전시', shortLabel: '전시', icon: '🏛️' }
    ];

    const WIZARD_TITLES = [
      '1. 여행 기본 정보 & 테마',
      '2. 교통편 & 이동 수단',
      '3. 숙소 & 식사 포함 여부',
      '4. 여행 장소 및 활동',
      '5. 식사 리듬 & 음식 취향',
      '6. 요청 사항과 최종 확인'
    ];

    let currentWizardStep = 1;
    let currentWizardMode = 'international';
    let guestCounts = { adult: 2, child: 0, infant: 0 };
    let selectedProvider = 'gemini';
    let apiModalProvider = selectedProvider;

    let currentTripId = null;
    let currentTripData = null;
    let currentDayIndex = 0;
    let currentFoodHub = 'ALL';
    let selectedPlaceCategories = [];
    let collapsedCategoryBoxes = {};
    let collapsedHubs = new Set();
    let leafletMap = null;
    let leafletLayerGroup = null;
    let naverMapInstance = null;
    let naverMapOverlays = [];
    let lastMapBounds = null;
    let pendingEncryptedHash = null;

    // 번역기 & 큰 글씨 모달 음성 상태
    let lastTranslatorResult = { ko: '', local: '', pron: '', langCode: 'en-US', langLabel: '현지어' };
    let bigModalSpeechState = { text: '', langCode: 'en-US' };

    // 가족 공유 메모 · 크로스플랫폼 여행 아이콘 세트 (PC/iOS/안드로이드 100% 동일 렌더링 SVG)
    const CUSTOM_EMOJI_STORAGE_KEY = 'yeogi.customMemoEmojis.v1';
    const MEMO_SVG_ICONS = {
      // 동행 · 가족
      dad:      { name: '아빠', color: '#2563EB', svg: '<circle cx="12" cy="8" r="4" fill="currentColor" fill-opacity=".16"/><path d="M5 20a7 7 0 0 1 14 0"/>' },
      mom:      { name: '엄마', color: '#E11D48', svg: '<circle cx="12" cy="8" r="4" fill="currentColor" fill-opacity=".16"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M8 8c0-3 1.5-4.5 4-4.5S16 5 16 8"/>' },
      baby:     { name: '아이', color: '#EA580C', svg: '<circle cx="12" cy="12" r="8" fill="currentColor" fill-opacity=".14"/><path d="M9 11h.01M15 11h.01"/><path d="M9.5 14.8a3.5 3.5 0 0 0 5 0"/><path d="M12 4c0 1.4-1 2.2-2 2.2"/>' },
      senior:   { name: '부모님', color: '#7C3AED', svg: '<circle cx="9" cy="8" r="3.5" fill="currentColor" fill-opacity=".16"/><path d="M3 19a6 6 0 0 1 11 0"/><path d="M18.5 8.5a2 2 0 0 0-3 0 2 2 0 0 0-3 0c0 2.2 3 4.2 3 4.2s3-2 3-4.2z" fill="currentColor" fill-opacity=".2"/>' },
      family:   { name: '가족·모임', color: '#0D9488', svg: '<circle cx="9" cy="8" r="3.2" fill="currentColor" fill-opacity=".16"/><circle cx="16.5" cy="9.5" r="2.5" fill="currentColor" fill-opacity=".16"/><path d="M3 19a6 6 0 0 1 12 0"/><path d="M15 19a4.5 4.5 0 0 1 6 0"/>' },
      // 식사 · 카페
      meal:     { name: '식사·맛집', color: '#EA580C', svg: '<path d="M5 3v7a3 3 0 0 0 6 0V3M8 3v18"/><path d="M18 3v18M15 7a3 3 0 0 1 3-4v10h-3z" fill="currentColor" fill-opacity=".16"/>' },
      cafe:     { name: '카페·커피', color: '#92400E', svg: '<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z" fill="currentColor" fill-opacity=".16"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 5.5c0-1 .8-1.5.8-2.5M12 5.5c0-1 .8-1.5.8-2.5"/>' },
      snack:    { name: '간식·디저트', color: '#D97706', svg: '<path d="M12 3a9 9 0 1 0 9 9 3.5 3.5 0 0 1-4-4 3.5 3.5 0 0 1-5-5z" fill="currentColor" fill-opacity=".16"/><circle cx="8.5" cy="11" r=".8" fill="currentColor"/><circle cx="11.5" cy="15" r=".8" fill="currentColor"/><circle cx="15" cy="13.5" r=".8" fill="currentColor"/>' },
      drink:    { name: '바·주류', color: '#DB2777', svg: '<path d="M5 4h14l-7 8-7-8z" fill="currentColor" fill-opacity=".16"/><path d="M12 12v8M8 20h8"/>' },
      local:    { name: '로컬·특산물', color: '#059669', svg: '<path d="M12 3c4 2 7 6 7 11a7 7 0 0 1-14 0c0-5 3-9 7-11z" fill="currentColor" fill-opacity=".16"/><path d="M12 8v12M12 14l3-2.5M12 16l-3-2"/>' },
      // 이동 · 숙소 · 관광
      flight:   { name: '항공', color: '#0284C7', svg: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" fill="currentColor" fill-opacity=".16"/>' },
      train:    { name: '열차·KTX', color: '#4F46E5', svg: '<rect x="5" y="3" width="14" height="14" rx="3" fill="currentColor" fill-opacity=".14"/><path d="M5 11h14M9 17l-2 4M15 17l2 4"/><circle cx="8.5" cy="14" r=".8" fill="currentColor"/><circle cx="15.5" cy="14" r=".8" fill="currentColor"/>' },
      car:      { name: '렌터카·자차', color: '#475569', svg: '<path d="M5 11l2-5h10l2 5v6H5v-6z" fill="currentColor" fill-opacity=".15"/><path d="M3 17h18"/><circle cx="7.5" cy="17" r="1.5" fill="currentColor"/><circle cx="16.5" cy="17" r="1.5" fill="currentColor"/>' },
      hotel:    { name: '숙소', color: '#059669', svg: '<path d="M3 18v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8"/><path d="M3 14h18v4H3z" fill="currentColor" fill-opacity=".15"/><circle cx="7.5" cy="10.5" r="1.5" fill="currentColor" fill-opacity=".3"/>' },
      spot:     { name: '명소·일정', color: '#3182F6', svg: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z" fill="currentColor" fill-opacity=".16"/><circle cx="12" cy="10" r="2.8" fill="currentColor" fill-opacity=".3"/>' },
      camera:   { name: '사진·포토', color: '#0891B2', svg: '<path d="M4 8h3l2-2.5h6L17 8h3a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8z" fill="currentColor" fill-opacity=".15"/><circle cx="12" cy="14" r="3.2"/>' },
      sea:      { name: '바다·해변', color: '#0EA5E9', svg: '<circle cx="17" cy="6.5" r="2.5" fill="currentColor" fill-opacity=".22"/><path d="M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>' },
      mountain: { name: '자연·산', color: '#16A34A', svg: '<path d="M3 19l6-11 4 7 3-4 5 8H3z" fill="currentColor" fill-opacity=".16"/>' },
      ticket:   { name: '티켓·예약', color: '#7C3AED', svg: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8z" fill="currentColor" fill-opacity=".15"/><path d="M13 6v12" stroke-dasharray="2 2"/>' },
      // 쇼핑 · 준비 · 체크
      shop:     { name: '쇼핑', color: '#2563EB', svg: '<path d="M6 8h12l1 12H5L6 8z" fill="currentColor" fill-opacity=".16"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>' },
      gift:     { name: '선물·기념품', color: '#E11D48', svg: '<rect x="3" y="8" width="18" height="4" rx="1" fill="currentColor" fill-opacity=".18"/><path d="M5 12h14v8H5z" fill="currentColor" fill-opacity=".12"/><path d="M12 8v12M12 8c-1.5-3-5-3-5-1s2 1 5 1zm0 0c1.5-3 5-3 5-1s-2 1-5 1z"/>' },
      pack:     { name: '준비물·짐', color: '#0F766E', svg: '<rect x="6" y="7" width="12" height="13" rx="2.5" fill="currentColor" fill-opacity=".16"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 12h12"/>' },
      med:      { name: '의약품', color: '#DC2626', svg: '<rect x="3" y="6" width="18" height="14" rx="2.5" fill="currentColor" fill-opacity=".14"/><path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M12 10v6M9 13h6"/>' },
      money:    { name: '환전·결제', color: '#059669', svg: '<rect x="3" y="6" width="18" height="12" rx="2.5" fill="currentColor" fill-opacity=".15"/><path d="M3 10h18M15 14h2"/>' },
      star:     { name: '중요·필수', color: '#D97706', svg: '<polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.9 12 17.8 6.2 20.9 7.3 14.4 2.6 9.8 9.1 8.9 12 3" fill="currentColor" fill-opacity=".2"/>' },
      heart:    { name: '찜·위시', color: '#E11D48', svg: '<path d="M12 20s-7.5-4.7-9-9.2C1.7 7 4.4 4 7.7 4c1.9 0 3.4 1 4.3 2.5C12.9 5 14.4 4 16.3 4 19.6 4 22.3 7 21 10.8 19.5 15.3 12 20 12 20z" fill="currentColor" fill-opacity=".2"/>' },
      idea:     { name: '팁·아이디어', color: '#CA8A04', svg: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0 0 12 3z" fill="currentColor" fill-opacity=".18"/>' },
      warn:     { name: '주의·체크', color: '#EA580C', svg: '<path d="M12 3L2.5 19.5h19L12 3z" fill="currentColor" fill-opacity=".16"/><path d="M12 9.5v4.5M12 17h.01"/>' }
    };
    const MEMO_ICON_GROUPS = [
      { label: '동행 · 가족', keys: ['dad', 'mom', 'baby', 'senior', 'family'] },
      { label: '식사 · 카페', keys: ['meal', 'cafe', 'snack', 'drink', 'local'] },
      { label: '이동 · 숙소', keys: ['flight', 'train', 'car', 'hotel', 'spot', 'camera', 'sea', 'mountain', 'ticket'] },
      { label: '쇼핑 · 체크', keys: ['shop', 'gift', 'pack', 'med', 'money', 'star', 'heart', 'idea', 'warn'] }
    ];
    const LEGACY_DEFAULT_TAG_ICONS = {
      tag_dad: 'icon:dad',
      tag_mom: 'icon:mom',
      tag_snack: 'icon:snack',
      tag_meal: 'icon:meal',
      tag_pack: 'icon:pack',
      tag_shop: 'icon:shop'
    };
    const DEFAULT_MEMO_TAGS = [
      { id: 'tag_meal', emoji: 'icon:meal', label: '식사' },
      { id: 'tag_cafe', emoji: 'icon:cafe', label: '카페' },
      { id: 'tag_bar', emoji: 'icon:drink', label: '바' },
      { id: 'tag_snack', emoji: 'icon:snack', label: '간식' },
      { id: 'tag_shop', emoji: 'icon:shop', label: '쇼핑' },
      { id: 'tag_gift', emoji: 'icon:gift', label: '기념품' }
    ];
    let selectedMemoTagIds = [];
    let memoFilterTagId = 'ALL';
    let editingMemoId = null;
    let isMemoTagDeleteMode = false;
    let isCustomEmojiDeleteMode = false;

    // 예약 현황 & 1/N 정산 UI 상태
    let isBookingFormOpen = false;
    let editingBookingId = null;
    let editingExpenseId = null;
    let editingMemberId = null;
    let selectedExpenseParticipants = [];

    const BOOKING_CATEGORY_META = {
      flight: { label: '항공', icon: '✈️', badgeClass: 'bg-sky-100 text-sky-800' },
      hotel: { label: '숙소', icon: '🏨', badgeClass: 'bg-emerald-100 text-emerald-800' },
      rental: { label: '렌터카', icon: '🚗', badgeClass: 'bg-amber-100 text-amber-800' },
      activity: { label: '액티비티·티켓', icon: '🎢', badgeClass: 'bg-rose-100 text-rose-800' },
      transport: { label: '열차·패스', icon: '🚆', badgeClass: 'bg-indigo-100 text-indigo-800' },
      food: { label: '식당·바', icon: '🍽️', badgeClass: 'bg-orange-100 text-orange-800' },
      etc: { label: '기타 예약', icon: '📌', badgeClass: 'bg-gray-100 text-gray-700' }
    };
    function clearNaverMapOverlays() {
      naverMapOverlays.forEach(ov => { try { ov.setMap(null); } catch (e) {} });
      naverMapOverlays = [];
    }

    function setRouteMapExpanded(expanded){
      const mapEl=document.getElementById('day-route-map'),btn=document.getElementById('route-map-toggle');
      if(!mapEl||!btn)return;
      mapEl.hidden=!expanded;
      btn.setAttribute('aria-expanded',String(expanded));
      btn.textContent=expanded?'지도 접기 ▴':'지도 보기 ▾';
    }
    function toggleGuideRouteMap(force){
      const mapEl=document.getElementById('day-route-map');
      if(!mapEl)return;
      setRouteMapExpanded(typeof force==='boolean'?force:mapEl.hidden);
      renderDayRouteMap(currentTripData?.timelineDays?.[currentDayIndex]);
    }
    function renderDayRouteMap(dayObj) {
      const mapEl = document.getElementById('day-route-map');
      const subEl = document.getElementById('map-route-subtitle');
      const barEl = document.getElementById('map-stops-bar');
      const actionsEl = document.getElementById('map-header-actions');
      if (!mapEl) return;

      const isDomestic = isCurrentTripDomestic();
      const stops = (dayObj?.mapStops || []).filter(s => typeof s.lat === 'number' && typeof s.lng === 'number');
      subEl.textContent = isDomestic
        ? (dayObj?.themeTitle ? `${dayObj.themeTitle} · 아래 거점을 누르면 네이버 지도로 바로 이동합니다` : '아래 거점을 누르면 네이버 지도로 바로 이동합니다')
        : (dayObj?.themeTitle || '');
      subEl.hidden = !subEl.textContent.trim();

      if (actionsEl) {
        const firstStop = stops[0];
        const naverAllHref = firstStop ? `https://map.naver.com/p/search/${encodeURIComponent(firstStop.name || '')}` : 'https://map.naver.com/';
        actionsEl.innerHTML = `
          ${isDomestic ? `<a href="${naverAllHref}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-[#03C75A] hover:brightness-95 text-white text-[11px] font-extrabold transition">N 네이버 지도 열기 ↗</a>` : ''}
          <button type="button" ${mapEl.hidden?'hidden':''} onclick="resetMapBounds()" class="ux-button text-xs">
            전체 보기
          </button>`;
      }

      barEl.innerHTML = stops.length ? stops.map((st, idx) => {
        const naverHref = `https://map.naver.com/p/search/${encodeURIComponent(st.name || '')}`;
        return `
          <div class="route-map-stop">
            <button type="button" onclick="focusMapStop(${st.lat}, ${st.lng})" class="inline-flex items-center gap-1 px-2.5 py-1 hover:bg-ivory text-navy font-semibold cursor-pointer">
              <span class="w-4 h-4 rounded-full bg-terracotta text-white text-[10px] font-bold inline-flex items-center justify-center">${st.order || idx + 1}</span>
              <span>${escapeHtml(st.name)}</span>
            </button>
            ${isDomestic ? `<a href="${naverHref}" target="_blank" rel="noopener noreferrer" class="px-2 py-1 bg-[#03C75A]/15 hover:bg-[#03C75A] text-[#029e47] hover:text-white font-extrabold text-[10px] border-l border-gray-200 transition" title="네이버 지도에서 열기">N 지도 ↗</a>` : ''}
          </div>
          ${idx < stops.length - 1 ? '<span class="text-gray-400">→</span>' : ''}
        `;
      }).join('') : '<span class="text-gray-400">표시할 지도 좌표가 없습니다.</span>';

      if(mapEl.hidden)return;

      // 1. 국내 여행 & 네이버 지도 SDK 정상 로드 시 실제 네이버 지도 렌더링
      const canUseNaver = isDomestic && typeof naver !== 'undefined' && naver.maps && !window.__naverMapAuthFailed;
      if (canUseNaver) {
        try {
          if (leafletMap) {
            try { leafletMap.remove(); } catch (e) {}
            leafletMap = null;
            leafletLayerGroup = null;
          }
          if (!naverMapInstance) {
            mapEl.innerHTML = '';
            naverMapInstance = new naver.maps.Map('day-route-map', {
              center: new naver.maps.LatLng(36.5, 127.8),
              zoom: 7,
              scrollWheel: false,
              zoomControl: true,
              zoomControlOptions: { position: naver.maps.Position.TOP_RIGHT }
            });
          }

          clearNaverMapOverlays();
          if (!stops.length) {
            naverMapInstance.setCenter(new naver.maps.LatLng(36.5, 127.8));
            naverMapInstance.setZoom(7);
            lastMapBounds = null;
            return;
          }

          const naverPoints = [];
          const bounds = new naver.maps.LatLngBounds();
          let openInfoWindow = null;

          stops.forEach((st, i) => {
            const pt = new naver.maps.LatLng(st.lat, st.lng);
            naverPoints.push(pt);
            bounds.extend(pt);

            const marker = new naver.maps.Marker({
              position: pt,
              map: naverMapInstance,
              icon: {
                content: `<div class="map-pin-badge">${st.order || i + 1}</div>`,
                size: new naver.maps.Size(28, 28),
                anchor: new naver.maps.Point(14, 14)
              }
            });

            const naverHref = `https://map.naver.com/p/search/${encodeURIComponent(st.name || '')}`;
            const infoWin = new naver.maps.InfoWindow({
              content: `<div style="padding:10px 12px;font-family:'SUITE','Noto Sans KR',sans-serif;font-size:14px;line-height:1.45;min-width:150px;">
                <b style="color:rgb(var(--theme-navy));">${escapeHtml(st.name)}</b><br/>
                <span style="color:#666;font-size:11px;">${escapeHtml(st.time || '')} ${escapeHtml(st.note || '')}</span>
                <div style="margin-top:6px;">
                  <a href="${naverHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:4px 8px;background:#03C75A;color:#fff;border-radius:6px;font-weight:700;font-size:11px;text-decoration:none;">N 네이버 지도에서 보기 ↗</a>
                </div>
              </div>`,
              borderWidth: 1,
              borderColor: '#e5e7eb',
              backgroundColor: '#ffffff'
            });

            naver.maps.Event.addListener(marker, 'click', () => {
              if (openInfoWindow) openInfoWindow.close();
              infoWin.open(naverMapInstance, marker);
              openInfoWindow = infoWin;
            });

            naverMapOverlays.push(marker);
          });

          if (naverPoints.length > 1) {
            const polyline = new naver.maps.Polyline({
              map: naverMapInstance,
              path: naverPoints,
              strokeColor: themeHex('terracotta'),
              strokeWeight: 4,
              strokeOpacity: 0.85,
              strokeStyle: 'shortdash'
            });
            naverMapOverlays.push(polyline);
          }

          lastMapBounds = bounds;
          if (naverPoints.length === 1) {
            naverMapInstance.setCenter(naverPoints[0]);
            naverMapInstance.setZoom(14);
          } else {
            naverMapInstance.fitBounds(bounds, { top: 36, right: 36, bottom: 36, left: 36 });
          }
          setTimeout(() => { try { naver.maps.Event.trigger(naverMapInstance, 'resize'); if (naverPoints.length === 1) { naverMapInstance.setCenter(naverPoints[0]); naverMapInstance.setZoom(14); } else if (lastMapBounds) { naverMapInstance.fitBounds(lastMapBounds, { top: 36, right: 36, bottom: 36, left: 36 }); } } catch (e) {} }, 80);
          return;
        } catch (err) {
          console.warn('네이버 지도 초기화 예외 — Leaflet으로 전환합니다:', err);
        }
      }

      // 2. 국외 여행 또는 네이버 지도 미지원 도메인 폴백 (Leaflet)
      if (naverMapInstance) {
        clearNaverMapOverlays();
        try { naverMapInstance.destroy(); } catch (e) {}
        naverMapInstance = null;
        mapEl.innerHTML = '';
      }

      if (typeof L === 'undefined') {mapEl.textContent='지도를 불러오지 못했습니다. 위 거점 또는 장소별 지도 링크를 이용해 주세요.';return;}
      if (!leafletMap) {
        mapEl.textContent='';
        leafletMap = L.map('day-route-map', { scrollWheelZoom: false });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(leafletMap);
        leafletLayerGroup = L.layerGroup().addTo(leafletMap);
      }

      setTimeout(() => { try { leafletMap.invalidateSize(); if (lastMapBounds) leafletMap.fitBounds(lastMapBounds, { padding: [36, 36], maxZoom: 14 }); } catch (e) {} }, 80);
      leafletLayerGroup.clearLayers();

      if (!stops.length) {
        leafletMap.setView([36.5, 127.8], 7);
        lastMapBounds = null;
        return;
      }

      const latLngs = [];
      stops.forEach((st, i) => {
        const ll = [st.lat, st.lng];
        latLngs.push(ll);
        const icon = L.divIcon({
          className: '',
          html: `<div class="map-pin-badge">${st.order || i + 1}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        const naverLinkHtml = isDomestic
          ? `<div style="margin-top:6px;"><a href="https://map.naver.com/p/search/${encodeURIComponent(st.name || '')}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:4px 8px;background:#03C75A;color:#fff;border-radius:6px;font-weight:700;font-size:11px;text-decoration:none;">N 네이버 지도에서 보기 ↗</a></div>`
          : '';
        L.marker(ll, { icon })
          .bindPopup(`<b>${escapeHtml(st.name)}</b><br/><small>${escapeHtml(st.time || '')} ${escapeHtml(st.note || '')}</small>${naverLinkHtml}`)
          .addTo(leafletLayerGroup);
      });

      if (latLngs.length > 1) {
        L.polyline(latLngs, { color: themeHex('terracotta'), weight: 3.5, dashArray: '6, 6', opacity: 0.85 }).addTo(leafletLayerGroup);
      }

      lastMapBounds = L.latLngBounds(latLngs);
      leafletMap.fitBounds(lastMapBounds, { padding: [36, 36], maxZoom: 14 });
    }

