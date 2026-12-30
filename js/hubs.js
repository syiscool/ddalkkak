function toggleHubCollapse(id,button){
 const body=document.getElementById('hub-body-'+id);if(!body)return;
 const closed=!collapsedHubs.has(id);
 if(closed)collapsedHubs.add(id);else collapsedHubs.delete(id);
 body.classList.toggle('hidden',closed);
 button.setAttribute('aria-expanded',String(!closed));
 button.textContent=closed?'펼치기 ▼':'접기 ▲';
}

    function renderFoodHubTab() {
      const hubs = visibleHubs(currentTripData);
      if(!['ALL','WISHLIST'].includes(currentFoodHub)&&!hubs.some(h=>h.hubId===currentFoodHub))currentFoodHub='ALL';
      const pillsEl = document.getElementById('food-hub-pills');
      const catPillsEl = document.getElementById('food-category-pills');
      const secEl = document.getElementById('food-hub-sections');
      const isDomestic = isCurrentTripDomestic();
      const noticeEl = document.getElementById('food-tab-credit-notice');
      if (noticeEl) {
        noticeEl.innerHTML = isDomestic
          ? '✨ 국내 여행은 카카오맵·한국관광공사 정보를 바탕으로 처음부터 <b>식당·카페·명소·체험·전시</b>를 함께 추천합니다. 쇼핑·바 및 추가 추천도 크레딧 차감 없이 무료로 이용할 수 있어요.'
          : '💡 해외 여행은 크레딧 절약을 위해 처음에는 <b>식당과 카페</b>만 먼저 추천합니다. 명소·체험·전시·쇼핑·바는 각 분류의 <b>＋ 추가 추천받기</b>를 눌러 필요할 때만 조회해 주세요.';
      }

      const hubButtons = [
        { id: 'ALL', label: '전체 거점', icon: '🗺️' },
        { id: 'WISHLIST', label: '★ 찜한 곳만', icon: '' },
        ...hubs.map(h => ({ id: h.hubId, label: h.hubName, icon: h.icon || '📍' }))
      ];
      pillsEl.innerHTML = hubButtons.map(b => `
        <button type="button" data-hub-id="${escapeHtml(b.id)}" aria-pressed="${currentFoodHub===b.id}" onclick="selectFoodHub(this.dataset.hubId)" class="shrink-0 px-3.5 py-2 rounded-2xl text-xs font-bold transition cursor-pointer ${
          currentFoodHub === b.id ? 'bg-terracotta text-white' : 'bg-white text-navy border border-gray-200 hover:border-terracotta'
        }">
          ${b.icon ? `${b.icon} ` : ''}${escapeHtml(b.label)}
        </button>
      `).join('')+'<button type="button" class="hub-add-button" data-hub-add onclick="addManualHub()">＋ 추가</button>';

      const categories=allPlaceCategories();
      selectedPlaceCategories=selectedPlaceCategories.filter(k=>categories.some(c=>c.key===k));
      const isAllCat = selectedPlaceCategories.length === 0;
      catPillsEl.innerHTML = [
        `<button type="button" onclick="resetPlaceCategoryFilter()" class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
          isAllCat ? 'bg-terracotta text-white shadow-2xs' : 'bg-ivory text-navy hover:bg-terracottaLight'
        }">전체 보기</button>`,
        ...categories.map(c => {
          const active = selectedPlaceCategories.includes(c.key);
          return `
            <button type="button" onclick="togglePlaceCategoryFilter('${c.key}')" data-place-category="${c.key}" aria-pressed="${active}" class="place-tone place-filter px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer">
               ${c.icon} ${escapeHtml(c.label)}
            </button>`;
        }),
        ...(canEditGuide()?['<button type="button" class="hub-add-button" onclick="addCustomCategory()">＋ 추가</button>']:[])
      ].join('');

      const activeCats = isAllCat ? categories : categories.filter(c => selectedPlaceCategories.includes(c.key));
      const targetHubs = (currentFoodHub === 'ALL' || currentFoodHub === 'WISHLIST') ? hubs : hubs.filter(h => h.hubId === currentFoodHub);

      secEl.innerHTML = targetHubs.map(h => {
        const realHubIdx = hubs.findIndex(x => x.hubId === h.hubId);
        const catMap = normalizeHubCategories(h);
        const hubCollapsed=collapsedHubs.has(h.hubId),emptyHub=!Object.values(catMap).some(items=>items.length);

        const summaryBadgesHtml = categories.map(c => {
          const cnt = (catMap[c.key] || []).length;
          return cnt ? `<span class="hub-count-badge">${c.icon} ${cnt}</span>` : '';
        }).filter(Boolean).join('');

        const categoryBoxesHtml = activeCats.map(catMeta => {
let items=rankPlaces(catMap[catMeta.key],placeProfile(currentTripData),catMeta.key);
          if (currentFoodHub === 'WISHLIST') {
            items = items.filter(it => isSpotWishlisted((it.name || '').trim()));
            if (!items.length) return '';
          }

          const boxKey = `${h.hubId}_${catMeta.key}`;
          const isCollapsed = !!collapsedCategoryBoxes[boxKey];

          return `
            <div data-place-category="${catMeta.key}" class="place-tone place-category-box rounded-3xl shadow-2xs">
              <div class="place-category-header px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-lg">${catMeta.icon}</span>
                  <h4 class="font-serif text-sm sm:text-base font-extrabold">${escapeHtml(catMeta.label)}</h4>
                  <span class="px-2.5 py-0.5 rounded-full bg-white/90 text-navy text-[11px] font-extrabold shadow-2xs">${items.length}곳</span>
                </div>
                <button type="button" onclick="toggleCategoryBoxCollapse('${escapeHtml(boxKey)}')" aria-expanded="${!isCollapsed}" class="px-2.5 py-1 rounded-xl bg-white/70 hover:bg-white text-navy text-xs font-bold transition cursor-pointer">
                  ${isCollapsed ? '펼치기 ▼' : '접기 ▲'}
                </button>
              </div>

              <div class="${isCollapsed ? 'hidden' : 'p-4 sm:p-5 space-y-4'}">
                ${catMeta.key==='food'?cuisineButtons(items):''}
                ${items.length ? `
                  <div class="place-card-grid">
                    ${items.map(it=>renderPlaceCard(it,catMap[catMeta.key],'hub',realHubIdx,catMeta.key,catMeta.key,isDomestic)).join('')}
                  </div>` : `
                  <div class="bg-white/80 rounded-2xl p-5 text-center text-xs text-gray-500 border border-dashed border-gray-300">
                     ${catMeta.manual?'직접 추가를 눌러 원하는 장소를 등록하세요.':'아직 등록된 장소가 없습니다.'}
                  </div>`}

                ${currentFoodHub !== 'WISHLIST' ? `
                  <div class="place-add-actions">
                    ${!catMeta.manual?'<button type="button" id="more-btn-'+realHubIdx+'-'+catMeta.key+'" onclick="loadMoreCategoryPlaces('+realHubIdx+', \''+catMeta.key+'\')" class="event-more-button">＋ '+escapeHtml(catMeta.label)+' 추가 추천받기</button>':''}
                    <button type="button" class="manual-place-button" onclick="addManualPlace('hub',${realHubIdx},'${catMeta.key}')">장소 직접 추가</button>
                  </div>` : ''}
              </div>
            </div>`;
        }).filter(Boolean).join('');

        if (!categoryBoxesHtml) return '';

        return `
          <div class="space-y-4">
            <div class="hub-section-header ux-hub-header">
              <div class="space-y-1 min-w-0 break-words">
                <div class="font-serif text-base sm:text-lg font-bold">${escapeHtml(h.icon || '📍')} ${escapeHtml(h.hubName || '')} 인근 가볼만한 곳</div>
                <div class="hub-base-line">기준점: ${escapeHtml(formatHubBasePoint(h.basePoint))}</div>
                ${h.summary ? `<div class="hub-base-line">${escapeHtml(h.summary)}</div>` : ''}
              </div>
              <div class="hub-header-actions">
                <div class="flex flex-wrap gap-1.5">${summaryBadgesHtml}</div>
                <div class="flex items-center gap-2 shrink-0">
                  ${h.manualHub&&h.kind==='manual'?'<button class="hub-delete-button" type="button" data-hub-id="'+escapeHtml(h.hubId)+'" onclick="removeManualHub(this.dataset.hubId)">거점 삭제</button>':''}
                  <button class="hub-collapse-button" type="button" data-hub-id="${escapeHtml(h.hubId)}" aria-expanded="${!hubCollapsed}" aria-controls="hub-body-${escapeHtml(h.hubId)}" onclick="toggleHubCollapse(this.dataset.hubId,this)">${hubCollapsed?'펼치기 ▼':'접기 ▲'}</button>
                </div>
              </div>
            </div>
            <div id="hub-body-${escapeHtml(h.hubId)}" class="space-y-4 ${hubCollapsed?'hidden':''}">
              ${emptyHub&&currentFoodHub!=='WISHLIST'&&activeCats.some(c=>!c.manual)?'<button type="button" class="hub-recommend-button" onclick="loadMoreCategoryPlaces('+realHubIdx+',null)">✨ 주변 장소 한 번에 추천받기</button>':''}
              ${categoryBoxesHtml}
            </div>
          </div>`;
      }).filter(Boolean).join('');

      if (!secEl.innerHTML.trim()) {
        secEl.innerHTML = '<div class="bg-white rounded-3xl p-8 text-center text-xs text-gray-500 border border-gray-200">'+(!hubs.length?'거점 줄의 ＋ 추가 버튼으로 장소를 등록할 기준점을 만들어 주세요.':'조건에 해당하는 장소가 없습니다. 필터를 변경하거나 카드를 체크해 ★ 찜해 보세요!')+'</div>';
      }
    }

    // =========================================================================
    // 7. 탭 3: 예약 · 교통 · 예산 (1열 통합 예약 관리 + 1/N 경비 정산기)
    // =========================================================================
    function detectLocalCurrencyAndRate(mode, currencyStr = '') {
      if (mode === 'domestic' || /KRW|원/i.test(currencyStr)) return { code: 'KRW', rate: 1 };
      const s = String(currencyStr || '').toUpperCase();
      if (/CHF|스위스/.test(s)) return { code: 'CHF', rate: 1650 };
      if (/JPY|엔/.test(s)) return { code: 'JPY', rate: 9.2 };
      if (/EUR|유로/.test(s)) return { code: 'EUR', rate: 1520 };
      if (/USD|달러/.test(s)) return { code: 'USD', rate: 1400 };
      if (/VND|동/.test(s)) return { code: 'VND', rate: 0.056 };
      if (/THB|바트/.test(s)) return { code: 'THB', rate: 41 };
      if (/TWD|대만/.test(s)) return { code: 'TWD', rate: 43 };
      if (/CNY|위안/.test(s)) return { code: 'CNY', rate: 195 };
      if (/GBP|파운드/.test(s)) return { code: 'GBP', rate: 1780 };
      const codeMatch = s.match(/\b([A-Z]{3})\b/);
      return { code: codeMatch ? codeMatch[1] : 'USD', rate: 1400 };
    }

    function getCurrencyRateUnit(code) {
      return ['JPY', 'VND', 'IDR', 'KHR', 'LAK', 'UZS'].includes(String(code || '').toUpperCase()) ? 100 : 1;
    }

    function buildDefaultSettlement(mode, currencyStr, guests) {
      const cur = detectLocalCurrencyAndRate(mode, currencyStr);
      return { localCurrency: cur.code, exchangeRate: cur.rate, usdRate: 1400, members: [], expenses: [], rateFetchedDate: '' };
    }

