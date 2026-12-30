    function ensureRecordBookingsAndSettlement(rec) {
      if (!rec) return;
      let changed = false;
      if (!Array.isArray(rec.bookings)) { rec.bookings = []; changed = true; }

      const res = rec.data?.reservations || {};
      const aiFlights = res.flights || [];
      const aiHotels = res.hotels || [];

      if (aiFlights.length && !rec.data.planInput) {
        const flightBk = rec.bookings.find(b => b.category === 'flight');
        const mergedFlightTips = aiFlights.map(f => f.tip ? `[${f.direction || '항공'}] ${f.tip}` : '').filter(Boolean).join('\n');
        if (flightBk) {
          if (!flightBk.aiTip && mergedFlightTips) { flightBk.aiTip = mergedFlightTips; changed = true; }
        } else {
          rec.bookings.unshift({
            id: 'bk_ai_flight_' + Date.now(),
            category: 'flight',
            title: '항공 · 주요 교통편',
            datetime: rec.data?.tripMeta?.dateRange || '',
            bookingCode: '',
            url: '',
            detail: aiFlights.map(f => `${f.direction ? `[${f.direction}] ` : ''}${f.detail || ''}`).join('\n'),
            aiTip: mergedFlightTips
          });
          changed = true;
        }
      }

      if (aiHotels.length && !rec.data.planInput) {
        aiHotels.forEach((ah, idx) => {
          const hotelBks = rec.bookings.filter(b => b.category === 'hotel');
          const matched = hotelBks[idx] || hotelBks.find(b => b.title && ah.name && (b.title.includes(ah.name.slice(0, 3)) || ah.name.includes(b.title.slice(0, 3))));
          if (matched) {
            if (!matched.aiTip && ah.tip) { matched.aiTip = ah.tip; changed = true; }
          } else if (ah.name) {
            rec.bookings.push({
              id: `bk_ai_hotel_${Date.now()}_${idx}`,
              category: 'hotel',
              title: ah.name,
              datetime: ah.dates || '',
              bookingCode: '',
              url: '',
              detail: ah.meals || '',
              aiTip: ah.tip || ''
            });
            changed = true;
          }
        });
      }

      if (!rec.settlement || !Array.isArray(rec.settlement.members)) {
        rec.settlement = buildDefaultSettlement(rec.mode, rec.data?.tripMeta?.currency, { adult: 0 });
        changed = true;
      } else {
        if (!rec.settlement.legacyMembersCleared && Array.isArray(rec.settlement.expenses) && rec.settlement.expenses.length === 0) {
          const allDummy = rec.settlement.members.length > 0 && rec.settlement.members.every(m => /^멤버\s*\d+$/.test(String(m?.name || '').trim()));
          if (allDummy) {
            rec.settlement.members = [];
            changed = true;
          }
        }
        rec.settlement.legacyMembersCleared = true;
        if (typeof rec.settlement.usdRate !== 'number' || !(rec.settlement.usdRate > 0)) {
          rec.settlement.usdRate = 1400;
          changed = true;
        }
      }
      if (changed) upsertTrip(rec);
    }

    function renderInfoTab() {
      const rec = getCurrentTripRecord();
      if (rec) ensureRecordBookingsAndSettlement(rec);

      renderUserBookingsSection();

      const box = document.getElementById('info-reservations-box');
      const res = currentTripData?.reservations || {};
      const transportSummary = res.transportSummary || [];
      const budgetSummary = res.budgetSummary || [];

      box.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="bg-white rounded-3xl p-5 border border-gray-200 space-y-2.5">
            <h3 class="font-serif text-base font-bold text-navy">🚆 현지 교통 · 패스 핵심 팁</h3>
            <ul class="space-y-2 text-xs text-gray-700 leading-relaxed">
              ${transportSummary.length ? transportSummary.map(t => `<li class="flex gap-2"><span class="text-terracotta font-bold">•</span><span>${escapeHtml(t)}</span></li>`).join('') : '<li class="text-gray-400">등록된 교통 팁이 없습니다.</li>'}
            </ul>
          </div>
          <div class="bg-white rounded-3xl p-5 border border-gray-200 space-y-2.5">
            <h3 class="font-serif text-base font-bold text-navy">💰 예상 경비 · 결제 가이드</h3>
            <ul class="space-y-2 text-xs text-gray-700 leading-relaxed">
              ${budgetSummary.length ? budgetSummary.map(b => `<li class="flex gap-2"><span class="text-sage font-bold">•</span><span>${escapeHtml(b)}</span></li>`).join('') : '<li class="text-gray-400">등록된 예산 팁이 없습니다.</li>'}
            </ul>
          </div>
        </div>
      `;

      renderSettlementSection();
    }

    function renderUserBookingsSection() {
      const box = document.getElementById('info-user-bookings-box');
      const rec = getCurrentTripRecord();
      if (!box || !rec) return;
      ensureRecordBookingsAndSettlement(rec);
      const bookings = rec.bookings || [];
      const editTarget = editingBookingId ? bookings.find(b => b.id === editingBookingId) : null;

      box.innerHTML = `
        <div class="bg-white rounded-3xl p-5 sm:p-6 border border-gray-200 shadow-2xs space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-serif text-base sm:text-lg font-bold text-navy flex items-center gap-2">
                <span>🎫</span> 내 예약 현황 관리 <span class="px-2 py-0.5 rounded-full bg-terracottaLight text-terracotta text-xs font-extrabold">${bookings.length}건</span>
              </h3>
              <p class="text-[11px] text-gray-500 mt-0.5">항공·숙소·렌터카·액티비티 예약 링크, 예약번호 및 AI 이용 팁을 한곳에서 관리합니다.</p>
            </div>
            <button type="button" onclick="toggleBookingForm()" class="px-3.5 py-2 rounded-xl bg-navy hover:bg-navy/90 text-white text-xs font-bold transition cursor-pointer">
              ${isBookingFormOpen ? '입력창 닫기 ▲' : '+ 예약 추가'}
            </button>
          </div>

          ${isBookingFormOpen ? `
            <div class="rounded-2xl bg-ivory border border-terracotta/30 p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-extrabold text-terracotta">${editTarget ? '✏️ 예약 정보 수정' : '✨ 새 예약 등록'}</span>
                <div>
                  <input id="booking-shot-input" type="file" accept="image/*" class="hidden" onchange="handleScreenshotFileSelected(event, 'tab-booking')" />
                  <button type="button" id="booking-shot-btn" onclick="triggerScreenshotExtract('tab-booking')" class="px-3 py-1.5 rounded-xl bg-terracotta hover:bg-terracotta/90 text-white text-[11px] font-bold shadow-2xs transition cursor-pointer">
                    📷 스크린샷 AI 자동 읽기
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select id="booking-form-category" class="rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs font-bold text-navy focus:outline-none focus:border-terracotta">
                  ${Object.entries(BOOKING_CATEGORY_META).map(([k, m]) => `<option value="${k}" ${(editTarget?.category || 'activity') === k ? 'selected' : ''}>${m.icon} ${m.label}</option>`).join('')}
                </select>
                <input id="booking-form-title" type="text" value="${escapeHtml(editTarget?.title || '')}" placeholder="예약명 (예: 인터라켄 패러글라이딩 / 융프라우 열차)" class="sm:col-span-2 rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-terracotta" />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input id="booking-form-datetime" type="text" value="${escapeHtml(editTarget?.datetime || '')}" placeholder="날짜 · 시간 (예: 2027-01-12 14:00)" class="rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta" />
                <input id="booking-form-code" type="text" value="${escapeHtml(editTarget?.bookingCode || '')}" placeholder="예약번호 · 바우처 코드 (선택)" class="rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta" />
              </div>

              <input id="booking-form-url" type="url" value="${escapeHtml(editTarget?.url || '')}" placeholder="예약 확인 사이트 링크 URL (예: https://www.klook.com/...)" class="w-full rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta" />
              <textarea id="booking-form-detail" rows="2" placeholder="세부 일정·구간·메모" class="w-full rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta">${escapeHtml(editTarget?.detail || '')}</textarea>
              <textarea id="booking-form-aitip" rows="2" placeholder="환승·수하물·체크인 꿀팁 (선택)" class="w-full rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta">${escapeHtml(editTarget?.aiTip || '')}</textarea>

              <div class="flex justify-end gap-2">
                <button type="button" onclick="cancelBookingForm()" class="px-3.5 py-2 rounded-xl bg-gray-200 text-navy text-xs font-bold cursor-pointer">취소</button>
                <button type="button" onclick="saveUserBooking()" class="px-5 py-2 rounded-xl bg-terracotta text-white text-xs font-bold cursor-pointer">${editTarget ? '수정 저장' : '예약 저장'}</button>
              </div>
            </div>` : ''}

          ${bookings.length ? `
            <div class="space-y-3.5">
              ${bookings.map(b => {
                const meta = BOOKING_CATEGORY_META[b.category] || BOOKING_CATEGORY_META.etc;
                const safeHref = b.url ? (b.url.startsWith('http') ? b.url : `https://${b.url}`) : '';
                return `
                  <div class="rounded-2xl p-4 sm:p-5 bg-ivory/75 border border-gray-200 space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.badgeClass}">${meta.icon} ${meta.label}</span>
                        ${b.datetime ? `<span class="text-xs font-semibold text-gray-500">📅 ${escapeHtml(b.datetime)}</span>` : ''}
                      </div>
                      <div class="flex items-center gap-1.5">
                        ${safeHref ? `
                          <a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1 rounded-xl bg-navy hover:bg-navy/90 text-white text-[11px] font-bold transition">
                            🔗 예약 사이트 열기 ↗
                          </a>` : ''}
                        <button type="button" onclick="editUserBooking('${escapeHtml(b.id)}')" class="px-2.5 py-1 rounded-xl bg-white border border-gray-200 hover:border-navy text-[11px] font-bold text-navy cursor-pointer">수정</button>
                        <button type="button" onclick="deleteUserBooking('${escapeHtml(b.id)}')" class="px-2.5 py-1 rounded-xl bg-white border border-gray-200 hover:border-red-300 text-[11px] font-bold text-gray-400 hover:text-red-600 cursor-pointer">삭제</button>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="font-bold text-sm sm:text-base text-navy leading-snug">${escapeHtml(b.title || '')}</div>
                      ${b.bookingCode ? `
                        <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-gray-200 text-xs">
                          <span class="text-gray-400 font-semibold">예약번호:</span>
                          <span class="font-mono font-extrabold text-navy">${escapeHtml(b.bookingCode)}</span>
                          <button type="button" onclick="copyTextValue(${jsStringAttr(b.bookingCode)}, '예약번호가 복사되었습니다!')" class="ml-1 px-1.5 py-0.5 rounded-md bg-terracottaLight text-terracotta text-[10px] font-bold cursor-pointer">복사</button>
                        </div>` : ''}
                    </div>

                    ${b.detail ? `<div class="text-xs sm:text-sm font-medium text-navy/90 whitespace-pre-wrap leading-relaxed">${escapeHtml(b.detail)}</div>` : ''}
                    ${b.aiTip && String(b.aiTip).trim() ? `<div class="rounded-xl bg-white border border-amber-200/80 px-3.5 py-2.5 text-xs text-gray-700 whitespace-pre-wrap leading-relaxed">${escapeHtml(String(b.aiTip).trim())}</div>` : ''}
                  </div>`;
              }).join('')}
            </div>` : `
            <div class="rounded-2xl bg-ivory/60 border border-dashed border-gray-300 p-6 text-center text-xs text-gray-500">
              등록된 예약이 없습니다. <b>[+ 예약 추가]</b>를 눌러 링크를 등록하거나 스크린샷에서 바로 읽어오세요!
            </div>`}
        </div>
      `;
    }

    function toggleBookingForm(forceOpen) {
 if(!mayEditGuide())return;
      isBookingFormOpen = typeof forceOpen === 'boolean' ? forceOpen : !isBookingFormOpen;
      if (!isBookingFormOpen) editingBookingId = null;
      renderUserBookingsSection();
    }

    function cancelBookingForm() {
      isBookingFormOpen = false;
      editingBookingId = null;
      renderUserBookingsSection();
    }

    function saveUserBooking() {
 if(!mayEditGuide())return;
      const title = (document.getElementById('booking-form-title')?.value || '').trim();
      if (!title) { showToast('예약명을 입력해 주세요!', true); return; }
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);

      const item = {
        id: editingBookingId || ('bk_' + Date.now()),
        category: document.getElementById('booking-form-category')?.value || 'etc',
        title,
        datetime: (document.getElementById('booking-form-datetime')?.value || '').trim(),
        bookingCode: (document.getElementById('booking-form-code')?.value || '').trim(),
        url: (document.getElementById('booking-form-url')?.value || '').trim(),
        detail: (document.getElementById('booking-form-detail')?.value || '').trim(),
        aiTip: (document.getElementById('booking-form-aitip')?.value || '').trim()
      };

      if (editingBookingId) {
        const idx = rec.bookings.findIndex(b => b.id === editingBookingId);
        if (idx >= 0) rec.bookings[idx] = item;
        showToast('✅ 예약 정보가 수정되었습니다!');
      } else {
        rec.bookings.unshift(item);
        showToast('🎫 새 예약이 등록되었습니다!');
      }
      editingBookingId = null;
      isBookingFormOpen = false;
      upsertTrip(rec);
      renderUserBookingsSection();
    }

    function editUserBooking(bookingId) {
 if(!mayEditGuide())return;
      editingBookingId = bookingId;
      isBookingFormOpen = true;
      renderUserBookingsSection();
    }

    function deleteUserBooking(bookingId) {
 if(!mayEditGuide())return;
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      rec.bookings = rec.bookings.filter(b => b.id !== bookingId);
      if (editingBookingId === bookingId) { editingBookingId = null; isBookingFormOpen = false; }
      upsertTrip(rec);
      renderUserBookingsSection();
      showToast('예약을 삭제했습니다.');
    }

    // ---- 1/N 경비 정산기 ----
    function formatKrw(num) {
      return Math.round(Number(num) || 0).toLocaleString('ko-KR') + '원';
    }

    function getMemberAccountRaw(m) {
      return String(m?.account || m?.kakaoLink || m?.bankAccount || '').trim();
    }

    function classifyMemberAccount(raw) {
      const s = String(raw || '').trim();
      if (!s) return { type: 'none', label: '', badgeCls: '', href: '' };
      const low = s.toLowerCase();
      const isUrl = /^https?:\/\//i.test(s) || /^(qr\.kakaopay\.com|kakaopay\.com|kko\.to|toss\.me|supertoss:\/\/|toss\.im)/i.test(low);
      const href = /^https?:\/\/|^supertoss:\/\//i.test(s) ? s : `https://${s}`;
      if (low.includes('kakaopay.com') || low.includes('kko.to')) {
        return { type: 'kakao', label: '💛 카카오', badgeCls: 'bg-[#FEE500] text-[#191F28]', href };
      }
      if (low.includes('toss.me') || low.includes('supertoss://') || low.includes('toss.im')) {
        return { type: 'toss', label: '💙 토스', badgeCls: 'bg-[#E8F3FF] text-[#3182F6]', href };
      }
      if (isUrl) {
        return { type: 'link', label: '🔗 링크', badgeCls: 'bg-gray-100 text-gray-700', href };
      }
      return { type: 'bank', label: '🏦 계좌', badgeCls: 'bg-gray-100 text-gray-600', href: '' };
    }

    let stRateFetchingTripId = null;
    async function fetchSettlementDailyRatesIfNeeded(rec) {
      if (!rec?.settlement || isSampleTripId(rec.id)) return;
      const today = new Date().toISOString().slice(0, 10);
      if (rec.settlement.rateFetchedDate === today || rec.settlement.rateUserEdited || stRateFetchingTripId === rec.id) return;
      stRateFetchingTripId = rec.id;
      try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!res.ok) return;
        const data = await res.json();
        const krwPerUsd = Number(data?.rates?.KRW);
        if (!(krwPerUsd > 0)) return;
        const latest = getCurrentTripRecord();
        if (!latest || latest.id !== rec.id || !latest.settlement) return;
        latest.settlement.usdRate = Math.round(krwPerUsd * 10) / 10;
        const code = String(latest.settlement.localCurrency || 'KRW').toUpperCase();
        if (code === 'KRW') {
          latest.settlement.exchangeRate = 1;
        } else if (code === 'USD') {
          latest.settlement.exchangeRate = latest.settlement.usdRate;
        } else if (data?.rates?.[code] > 0) {
          latest.settlement.exchangeRate = Number((krwPerUsd / data.rates[code]).toFixed(4));
        }
        latest.settlement.rateFetchedDate = today;
        upsertTrip(latest);
        if (currentTripId === latest.id) renderSettlementSection();
      } catch (e) {
      } finally {
        if (stRateFetchingTripId === rec.id) stRateFetchingTripId = null;
      }
    }

    function calcExpenseKrw(ex, settlement) {
      const amt = Number(ex?.amount) || 0;
      const localRate = Number(settlement?.exchangeRate) || 1;
      const usdRate = Number(settlement?.usdRate) || 1400;
      if (ex?.currency === 'LOCAL') return Math.round(amt * localRate);
      if (ex?.currency === 'USD') return Math.round(amt * usdRate);
      return Math.round(amt);
    }

    function calcSettlementSummary(settlement) {
      const members = settlement.members || [];
      const expenses = settlement.expenses || [];

      const paidMap = {};
      const owedMap = {};
      members.forEach(m => { paidMap[m.id] = 0; owedMap[m.id] = 0; });

      let totalKrw = 0;
      let totalLocal = 0;
      let totalUsd = 0;

      expenses.forEach(ex => {
        const amt = Number(ex.amount) || 0;
        const krw = calcExpenseKrw(ex, settlement);
        totalKrw += krw;
        if (ex.currency === 'LOCAL') totalLocal += amt;
        if (ex.currency === 'USD') totalUsd += amt;

        if (paidMap[ex.payerId] !== undefined) paidMap[ex.payerId] += krw;
        const validParticipants = (ex.participantIds || []).filter(id => owedMap[id] !== undefined);
        const splitTargets = validParticipants.length ? validParticipants : members.map(m => m.id);
        if (splitTargets.length) {
          const share = krw / splitTargets.length;
          splitTargets.forEach(pid => { owedMap[pid] += share; });
        }
      });

      const balances = members.map(m => ({
        member: m,
        paid: Math.round(paidMap[m.id] || 0),
        owed: Math.round(owedMap[m.id] || 0),
        net: Math.round((paidMap[m.id] || 0) - (owedMap[m.id] || 0))
      }));

      const debtors = balances.filter(b => b.net < -1).map(b => ({ member: b.member, amt: -b.net })).sort((a, b) => b.amt - a.amt);
      const creditors = balances.filter(b => b.net > 1).map(b => ({ member: b.member, amt: b.net })).sort((a, b) => b.amt - a.amt);
      const transfers = [];
      let i = 0, j = 0;
      while (i < debtors.length && j < creditors.length) {
        const sendAmt = Math.min(debtors[i].amt, creditors[j].amt);
        if (sendAmt >= 10) {
          transfers.push({ from: debtors[i].member, to: creditors[j].member, amount: Math.round(sendAmt) });
        }
        debtors[i].amt -= sendAmt;
        creditors[j].amt -= sendAmt;
        if (debtors[i].amt < 10) i++;
        if (creditors[j].amt < 10) j++;
      }

      return { totalKrw, totalLocal, totalUsd, balances, transfers };
    }

    function renderSettlementSection() {
      const box = document.getElementById('info-settlement-box');
      const rec = getCurrentTripRecord();
      if (!box || !rec) return;
      ensureRecordBookingsAndSettlement(rec);
      fetchSettlementDailyRatesIfNeeded(rec);

      const st = rec.settlement;
      const members = st.members || [];
      const expenses = st.expenses || [];
      const localCode = String(st.localCurrency || 'KRW').toUpperCase();
      const isLocalSameAsKrw = !localCode || localCode === 'KRW';
      const isLocalUsd = localCode === 'USD';
      const localUnit = getCurrencyRateUnit(localCode);
      const localDisplayRate = Math.round(((Number(st.exchangeRate) || 1) * localUnit) * 10) / 10;
      const usdDisplayRate = Math.round((Number(st.usdRate) || 1400) * 10) / 10;
      const editEx = editingExpenseId ? expenses.find(e => e.id === editingExpenseId) : null;
      const editMem = editingMemberId ? members.find(m => m.id === editingMemberId) : null;

      if (!selectedExpenseParticipants.length && members.length) {
        selectedExpenseParticipants = members.map(m => m.id);
      } else {
        selectedExpenseParticipants = selectedExpenseParticipants.filter(id => members.some(m => m.id === id));
        if (!selectedExpenseParticipants.length && members.length) selectedExpenseParticipants = members.map(m => m.id);
      }

      const defaultCurrency = editEx?.currency || (isLocalSameAsKrw ? 'KRW' : 'LOCAL');
      const summary = calcSettlementSummary(st);
      const memberMap = new Map(members.map(m => [m.id, m]));

      const subTotals = [];
      if (summary.totalLocal > 0 && !isLocalSameAsKrw) subTotals.push(`${summary.totalLocal.toLocaleString()} ${localCode}`);
      if (summary.totalUsd > 0) subTotals.push(`${summary.totalUsd.toLocaleString()} USD`);

      box.innerHTML = `
        <div class="bg-white rounded-3xl p-5 sm:p-6 border border-gray-200 shadow-2xs space-y-5">
          <!-- 상단 제목 & 전체 너비 기준 환율 바 -->
          <div class="space-y-3">
            <div>
              <h3 class="font-serif text-lg font-bold text-navy flex items-center gap-2">
                <span>💸</span> 여행 경비 정산
              </h3>
              <p class="text-xs text-gray-500 mt-0.5">지출을 원화·현지통화로 기록하면 원화로 자동 합산해 최소 송금 정산 결과를 계산합니다.</p>
            </div>

            <div class="w-full rounded-2xl bg-ivory border border-gray-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div class="flex items-center gap-2">
                <span class="font-bold text-navy">💱 기준 환율</span>
                <span class="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[11px] font-semibold text-gray-500">${isSampleTripId(rec.id) ? '체험용 예시 환율' : st.rateFetchedDate ? '당일 기준' : '기본 환율'}</span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <label class="inline-flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1">
                  <span class="font-bold text-navy whitespace-nowrap">1 USD =</span>
                  <input id="st-usd-rate" type="number" step="any" min="0" value="${escapeHtml(usdDisplayRate)}" onchange="updateSettlementRate()" class="w-20 text-right font-bold text-terracotta bg-transparent focus:outline-none" style="min-height:28px;" />
                  <span class="text-gray-500 font-semibold">원</span>
                </label>
                ${!isLocalSameAsKrw && !isLocalUsd ? `
                  <label class="inline-flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1">
                    <span class="font-bold text-navy whitespace-nowrap">${localUnit} ${escapeHtml(localCode)} =</span>
                    <input id="st-local-rate" type="number" step="any" min="0" value="${escapeHtml(localDisplayRate)}" onchange="updateSettlementRate()" class="w-20 text-right font-bold text-terracotta bg-transparent focus:outline-none" style="min-height:28px;" />
                    <span class="text-gray-500 font-semibold">원</span>
                  </label>` : ''}
              </div>
            </div>
          </div>

          <!-- 1. 멤버 관리 (4열 균등 그리드) -->
          <div class="rounded-2xl bg-ivory/70 border ${editMem ? 'border-amber-400' : 'border-gray-200'} p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-extrabold text-navy">👥 멤버</span>
                <span class="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[11px] font-bold text-gray-500">${members.length}명</span>
              </div>
              ${editMem ? '<button type="button" onclick="cancelEditSettlementMember()" class="text-xs text-amber-700 font-bold underline cursor-pointer" style="min-height:28px;">수정 취소</button>' : ''}
            </div>

            ${members.length ? `
              <div class="st-member-grid">
                ${members.map(m => {
                  const acc = classifyMemberAccount(getMemberAccountRaw(m));
                  return `
                    <div class="st-member-card${editingMemberId === m.id ? ' is-editing' : ''}">
                      <div class="st-member-info">
                        <span class="st-member-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</span>
                        ${acc.type !== 'none' ? `<span class="st-member-badge ${acc.badgeCls}">${acc.label}</span>` : ''}
                      </div>
                      <div class="st-member-acts">
                        <button type="button" onclick="startEditSettlementMember('${escapeHtml(m.id)}')" class="st-act-edit">수정</button>
                        <button type="button" onclick="removeSettlementMember('${escapeHtml(m.id)}')" class="st-act-del">삭제</button>
                      </div>
                    </div>`;
                }).join('')}
              </div>` : '<div class="text-xs text-gray-400 py-1">정산에 참여할 멤버를 추가해 주세요.</div>'}

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <input id="st-new-member-name" type="text" value="${escapeHtml(editMem?.name || '')}" placeholder="이름 (예: 철수)" onkeydown="if(event.key==='Enter'){event.preventDefault();saveSettlementMember();}" class="sm:col-span-3 rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta" />
              <div class="sm:col-span-6 relative">
                <input id="st-new-member-account" type="text" value="${escapeHtml(editMem ? getMemberAccountRaw(editMem) : '')}" placeholder="계좌번호 또는 송금링크 (카카오, 토스)" oninput="updateMemberAccountDetectBadge(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();saveSettlementMember();}" class="w-full rounded-xl bg-white border border-gray-200 px-3 py-2 text-xs focus:outline-none focus:border-terracotta" />
                <span id="st-member-account-detect" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-[10px] font-bold pointer-events-none"></span>
              </div>
              <button type="button" onclick="saveSettlementMember()" class="sm:col-span-3 rounded-xl ${editMem ? 'bg-amber-600 hover:bg-amber-700' : 'bg-navy hover:bg-navy/90'} text-white text-xs font-bold py-2 cursor-pointer">
                ${editMem ? '수정 저장' : '+ 참여자 추가'}
              </button>
            </div>
          </div>

          <!-- 2. 지출 등록 / 수정 폼 -->
          <div class="rounded-2xl bg-white border-2 ${editEx ? 'border-amber-400' : 'border-terracotta/30'} p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-extrabold ${editEx ? 'text-amber-700' : 'text-terracotta'}">${editEx ? '✏️ 지출 수정 중' : '🧾 지출'}</span>
                ${editEx ? '<button type="button" onclick="cancelEditExpense()" class="text-xs text-gray-500 underline cursor-pointer" style="min-height:28px;">수정 취소</button>' : ''}
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="openStPhotoModal()" class="px-3 py-1.5 rounded-xl bg-terracottaLight hover:bg-terracotta hover:text-white text-terracotta text-xs font-bold transition cursor-pointer" style="min-height:34px;">📷 사진에서 추출</button>
                <button type="button" onclick="openStSmsModal()" class="px-3 py-1.5 rounded-xl bg-ivory hover:bg-gray-200 text-navy text-xs font-bold transition cursor-pointer" style="min-height:34px;">💬 문자에서 추출</button>
              </div>
            </div>

            <!-- 1줄: [지출 내용] [금액] [통화] [결제자] -->
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input id="st-exp-title" type="text" value="${escapeHtml(editEx?.title || '')}" placeholder="지출 내용 (예: 라멘, 편의점)" onkeydown="if(event.key==='Enter'){event.preventDefault();saveSettlementExpense();}" class="sm:col-span-5 rounded-xl bg-ivory border border-gray-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-terracotta" />
              <input id="st-exp-amount" type="number" step="any" min="0" value="${editEx ? escapeHtml(editEx.amount) : ''}" placeholder="금액" onkeydown="if(event.key==='Enter'){event.preventDefault();saveSettlementExpense();}" class="sm:col-span-2 rounded-xl bg-ivory border border-gray-200 px-3 py-2 text-xs font-bold text-right focus:outline-none focus:border-terracotta" />
              <select id="st-exp-currency" class="sm:col-span-3 rounded-xl bg-ivory border border-gray-200 px-2.5 py-2 text-xs font-bold text-navy focus:outline-none focus:border-terracotta">
                <option value="KRW" ${defaultCurrency === 'KRW' ? 'selected' : ''}>🇰🇷 원화 (KRW)</option>
                ${!isLocalSameAsKrw ? `<option value="LOCAL" ${defaultCurrency === 'LOCAL' ? 'selected' : ''}>💱 현지통화 (${escapeHtml(localCode)})</option>` : ''}
                ${!isLocalUsd ? `<option value="USD" ${defaultCurrency === 'USD' ? 'selected' : ''}>🇺🇸 달러 (USD)</option>` : ''}
              </select>
              <select id="st-exp-payer" class="sm:col-span-2 rounded-xl bg-ivory border border-gray-200 px-2.5 py-2 text-xs font-bold text-navy focus:outline-none focus:border-terracotta">
                ${members.length ? members.map(m => `<option value="${escapeHtml(m.id)}" ${(editEx?.payerId || members[0]?.id) === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('') : '<option value="">멤버 없음</option>'}
              </select>
            </div>

            <!-- 2줄: 왼쪽 [정산 대상], 오른쪽 [+ 지출 추가] -->
            <div class="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <span class="text-xs font-bold text-gray-500 mr-1">정산 대상</span>
                ${members.length ? members.map(m => {
                  const checked = selectedExpenseParticipants.includes(m.id);
                  return `
                    <button type="button" onclick="toggleExpenseParticipant('${escapeHtml(m.id)}')" class="px-2.5 py-1 rounded-full border text-xs font-bold transition cursor-pointer ${
                      checked ? 'bg-navy text-white border-navy' : 'bg-ivory text-gray-500 border-gray-200'
                    }" style="min-height:34px;">${checked ? '✓ ' : ''}${escapeHtml(m.name)}</button>`;
                }).join('') : '<span class="text-xs text-gray-400">멤버를 먼저 추가해 주세요</span>'}
              </div>
              <button type="button" onclick="saveSettlementExpense()" class="px-5 py-2 rounded-xl bg-terracotta hover:bg-terracotta/90 text-white text-xs font-bold shadow-2xs transition cursor-pointer shrink-0">
                ${editEx ? '💾 수정 저장' : '+ 지출 추가'}
              </button>
            </div>
          </div>

          <!-- 3. 지출 내역 목록 -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold text-navy">📋 기록된 지출 목록 (${expenses.length}건)</span>
              <span class="text-xs font-extrabold text-terracotta">총 합계: ${formatKrw(summary.totalKrw)}</span>
            </div>
            ${expenses.length ? `
              <div class="space-y-2">
                ${expenses.map(ex => {
                  const payer = memberMap.get(ex.payerId)?.name || '미지정';
                  const partNames = (ex.participantIds || []).map(id => memberMap.get(id)?.name).filter(Boolean);
                  const krwAmt = calcExpenseKrw(ex, st);
                  const subAmt = ex.currency === 'LOCAL'
                    ? `${Number(ex.amount).toLocaleString()} ${escapeHtml(localCode)}`
                    : (ex.currency === 'USD' ? `${Number(ex.amount).toLocaleString()} USD` : '');
                  return `
                    <div class="p-3.5 rounded-2xl bg-ivory/70 border border-gray-200 flex flex-wrap items-center justify-between gap-2">
                      <div class="space-y-0.5">
                        <div class="text-xs sm:text-sm font-bold text-navy">${escapeHtml(ex.title)}</div>
                        <div class="text-[11px] text-gray-500">
                          결제: <b class="text-navy">${escapeHtml(payer)}</b> · 대상: ${escapeHtml(partNames.join(', ') || '전체')} ${ex.date ? `· ${escapeHtml(ex.date)}` : ''}
                        </div>
                      </div>
                      <div class="flex items-center gap-2.5">
                        <div class="text-right">
                          <div class="text-xs sm:text-sm font-extrabold text-terracotta">${formatKrw(krwAmt)}</div>
                          ${subAmt ? `<div class="text-[10px] text-gray-500 font-semibold">${subAmt}</div>` : ''}
                        </div>
                        <button type="button" onclick="editSettlementExpense('${escapeHtml(ex.id)}')" class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-navy text-[11px] font-bold text-navy cursor-pointer">수정</button>
                        <button type="button" onclick="deleteSettlementExpense('${escapeHtml(ex.id)}')" class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-red-300 text-[11px] font-bold text-gray-400 hover:text-red-600 cursor-pointer">삭제</button>
                      </div>
                    </div>`;
                }).join('')}
              </div>` : '<div class="rounded-2xl bg-ivory/50 border border-dashed border-gray-300 p-5 text-center text-xs text-gray-400">아직 기록된 지출이 없습니다. 여행 중 지출이 생길 때마다 추가해 보세요!</div>'}
          </div>

          <!-- 4. 정산 & 정산하기 -->
          <div class="rounded-3xl bg-navy text-white p-5 space-y-4">
            <div>
              <div class="text-xs text-amber-300 font-bold">정산</div>
              <div class="text-xl sm:text-2xl font-extrabold mt-0.5">${formatKrw(summary.totalKrw)}</div>
              ${subTotals.length ? `<div class="text-[11px] text-white/70 mt-0.5">외화 지출 포함: ${escapeHtml(subTotals.join(' · '))}</div>` : ''}
            </div>

            ${summary.balances.length ? `
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                ${summary.balances.map(b => `
                  <div class="rounded-2xl bg-white/10 p-3 space-y-0.5 text-xs">
                    <div class="font-bold text-white truncate">${escapeHtml(b.member.name)}</div>
                    <div class="text-[11px] text-white/70">낸 돈: ${formatKrw(b.paid)}</div>
                    <div class="text-[11px] text-white/70">부담액: ${formatKrw(b.owed)}</div>
                    <div class="text-[11px] font-extrabold ${b.net >= 0 ? 'text-emerald-300' : 'text-amber-300'}">
                      ${b.net >= 0 ? `+${formatKrw(b.net)} 받기` : `${formatKrw(b.net)} 보내기`}
                    </div>
                  </div>`).join('')}
              </div>` : ''}

            <div class="space-y-2 pt-1">
              <div class="text-xs font-bold text-white/80">💸 정산하기</div>
              ${summary.transfers.length ? summary.transfers.map(tr => {
                const rawAcc = getMemberAccountRaw(tr.to);
                const acc = classifyMemberAccount(rawAcc);
                let actionHtml = '';
                if (acc.type === 'kakao' || acc.type === 'toss' || acc.type === 'link') {
                  const linkCls = acc.type === 'kakao'
                    ? 'bg-[#FEE500] hover:brightness-95 text-[#191F28]'
                    : 'bg-terracotta hover:bg-terracotta/90 text-white';
                  actionHtml = `<a href="${escapeHtml(acc.href)}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-xl ${linkCls} text-xs font-extrabold transition inline-flex items-center gap-1">송금 링크 ↗</a>`;
                } else if (acc.type === 'bank') {
                  actionHtml = `<button type="button" onclick="copyTextValue(${jsStringAttr(rawAcc)}, ${jsStringAttr(tr.to.name + '님 계좌번호가 복사되었습니다!')})" class="px-3.5 py-2 rounded-xl bg-ivory hover:bg-gray-200 text-navy text-xs font-bold cursor-pointer">계좌번호 복사</button>`;
                }
                return `
                  <div class="rounded-2xl bg-white text-navy p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div class="text-xs sm:text-sm font-bold">
                      <span class="text-terracotta">${escapeHtml(tr.from.name)}</span>
                      <span class="mx-1 text-gray-400">→</span>
                      <span class="text-sage">${escapeHtml(tr.to.name)}</span>에게
                      <span class="ml-1 text-base font-extrabold text-navy">${formatKrw(tr.amount)}</span>
                    </div>
                    ${actionHtml ? `<div class="flex items-center gap-1.5">${actionHtml}</div>` : ''}
                  </div>`;
              }).join('') : '<div class="rounded-2xl bg-white/10 p-3.5 text-center text-xs text-white/75">정산할 송금 내역이 없습니다. (지출을 기록하면 자동 계산됩니다)</div>'}
            </div>
          </div>
        </div>
      `;

      const accInp = document.getElementById('st-new-member-account');
      if (accInp && accInp.value) updateMemberAccountDetectBadge(accInp.value);
    }

    function updateMemberAccountDetectBadge(val) {
      const badge = document.getElementById('st-member-account-detect');
      if (!badge) return;
      const info = classifyMemberAccount(val);
      if (info.type === 'none') {
        badge.className = 'hidden';
        badge.textContent = '';
        return;
      }
      badge.className = `absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-[10px] font-bold pointer-events-none ${info.badgeCls}`;
      badge.textContent = info.label;
    }

    function updateSettlementRate() {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      const usdVal = parseFloat(document.getElementById('st-usd-rate')?.value);
      if (usdVal > 0) rec.settlement.usdRate = usdVal;
      const localCode = String(rec.settlement.localCurrency || 'KRW').toUpperCase();
      if (localCode === 'USD') {
        rec.settlement.exchangeRate = rec.settlement.usdRate;
      } else if (localCode !== 'KRW') {
        const localEl = document.getElementById('st-local-rate');
        const unit = getCurrencyRateUnit(localCode);
        const localDisplayVal = parseFloat(localEl?.value);
        if (localDisplayVal > 0) rec.settlement.exchangeRate = localDisplayVal / unit;
      }
      rec.settlement.rateUserEdited = true;
      upsertTrip(rec);
      renderSettlementSection();
      showToast('💱 기준 환율이 반영되었습니다.');
    }

    function startEditSettlementMember(memberId) {
      editingMemberId = memberId;
      renderSettlementSection();
      document.getElementById('st-new-member-name')?.focus();
    }

    function cancelEditSettlementMember() {
      editingMemberId = null;
      renderSettlementSection();
    }

    function saveSettlementMember() {
      const name = (document.getElementById('st-new-member-name')?.value || '').trim();
      if (!name) { showToast('참여자 이름을 입력해 주세요!', true); return; }
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      const rawAccount = (document.getElementById('st-new-member-account')?.value || '').trim();
      const acc = classifyMemberAccount(rawAccount);
      const kakaoLink = (acc.type === 'kakao' || acc.type === 'toss' || acc.type === 'link') ? rawAccount : '';
      const bankAccount = acc.type === 'bank' ? rawAccount : '';

      if (editingMemberId) {
        const target = rec.settlement.members.find(m => m.id === editingMemberId);
        if (target) {
          target.name = name;
          target.account = rawAccount;
          target.kakaoLink = kakaoLink;
          target.bankAccount = bankAccount;
        }
        editingMemberId = null;
        upsertTrip(rec);
        renderSettlementSection();
        showToast(`✅ '${name}'님 정보가 수정되었습니다!`);
        return;
      }

      const newMem = { id: 'mem_' + Date.now(), name, account: rawAccount, kakaoLink, bankAccount };
      rec.settlement.members.push(newMem);
      (rec.settlement.expenses || []).forEach(ex => {
        ex.participantIds = Array.isArray(ex.participantIds) ? ex.participantIds : [];
        if (!ex.participantIds.includes(newMem.id)) ex.participantIds.push(newMem.id);
      });
      selectedExpenseParticipants = rec.settlement.members.map(m => m.id);
      upsertTrip(rec);
      renderSettlementSection();
      showToast(`👥 '${name}'님이 멤버에 추가되었습니다!`);
    }

    function removeSettlementMember(memberId) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      rec.settlement.members = rec.settlement.members.filter(m => m.id !== memberId);
      if (editingMemberId === memberId) editingMemberId = null;
      selectedExpenseParticipants = selectedExpenseParticipants.filter(id => id !== memberId);
      upsertTrip(rec);
      renderSettlementSection();
    }

    function toggleExpenseParticipant(memberId) {
      const idx = selectedExpenseParticipants.indexOf(memberId);
      if (idx >= 0) {
        if (selectedExpenseParticipants.length <= 1) { showToast('최소 1명 이상의 정산 대상이 필요합니다.', true); return; }
        selectedExpenseParticipants.splice(idx, 1);
      } else {
        selectedExpenseParticipants.push(memberId);
      }
      renderSettlementSection();
    }

    function saveSettlementExpense() {
      const title = (document.getElementById('st-exp-title')?.value || '').trim();
      const amount = parseFloat(document.getElementById('st-exp-amount')?.value);
      if (!title || isNaN(amount) || amount <= 0) { showToast('지출 내용과 0보다 큰 금액을 입력해 주세요!', true); return; }
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      if (!rec.settlement.members.length) { showToast('먼저 정산에 참여할 멤버를 1명 이상 추가해 주세요!', true); return; }

      const currency = document.getElementById('st-exp-currency')?.value || 'KRW';
      const payerId = document.getElementById('st-exp-payer')?.value || rec.settlement.members[0]?.id;
      const now = new Date();
      const dateStr = `${now.getMonth() + 1}/${now.getDate()}`;

      const item = {
        id: editingExpenseId || ('exp_' + Date.now()),
        title, amount, currency, payerId,
        participantIds: [...selectedExpenseParticipants],
        date: dateStr
      };

      if (editingExpenseId) {
        const idx = rec.settlement.expenses.findIndex(e => e.id === editingExpenseId);
        if (idx >= 0) rec.settlement.expenses[idx] = item;
        editingExpenseId = null;
        showToast('✅ 지출 내역이 수정되었습니다!');
      } else {
        rec.settlement.expenses.unshift(item);
        showToast('💸 지출이 기록되었습니다!');
      }

      upsertTrip(rec);
      selectedExpenseParticipants = rec.settlement.members.map(m => m.id);
      renderSettlementSection();
    }

    function editSettlementExpense(expId) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      const target = rec.settlement.expenses.find(e => e.id === expId);
      if (!target) return;
      editingExpenseId = expId;
      selectedExpenseParticipants = [...(target.participantIds || [])];
      renderSettlementSection();
    }

    function cancelEditExpense() {
      const rec = getCurrentTripRecord();
      editingExpenseId = null;
      if (rec?.settlement?.members) selectedExpenseParticipants = rec.settlement.members.map(m => m.id);
      renderSettlementSection();
    }

    function deleteSettlementExpense(expId) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureRecordBookingsAndSettlement(rec);
      rec.settlement.expenses = rec.settlement.expenses.filter(e => e.id !== expId);
      if (editingExpenseId === expId) editingExpenseId = null;
      upsertTrip(rec);
      renderSettlementSection();
      showToast('지출 내역을 삭제했습니다.');
    }

    // === 지출 추출 (사진 영수증 / 결제 문자) ===
    let stPhotoState = { bound: false, result: null };
    let stSmsState = { bound: false, result: null };

    function applyExtractedExpenseToForm(title, amount, currency) {
      const titleEl = document.getElementById('st-exp-title');
      const amtEl = document.getElementById('st-exp-amount');
      const curEl = document.getElementById('st-exp-currency');
      if (titleEl && title) titleEl.value = title;
      if (amtEl && amount > 0) amtEl.value = amount;
      if (curEl && currency) {
        const hasOpt = Array.from(curEl.options).some(o => o.value === currency);
        if (hasOpt) curEl.value = currency;
      }
      [titleEl, amtEl, curEl].forEach(el => {
        if (!el) return;
        el.classList.remove('st-flash-ring');
        void el.offsetWidth;
        el.classList.add('st-flash-ring');
      });
      showToast('✅ 지출 내용과 금액이 입력되었습니다!');
    }

    function openStPhotoModal() {
      if (blockSampleOnlyFeature('AI 영수증 사진 추출')) return;
      const dlg = document.getElementById('st-photo-dialog');
      if (!dlg) return;
      if (!stPhotoState.bound && typeof bindSafeBackdropClose === 'function') {
        bindSafeBackdropClose(dlg, closeStPhotoModal);
        const dropZone = document.getElementById('st-photo-drop');
        if (dropZone) {
          dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('is-dragover'); });
          dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-dragover'));
          dropZone.addEventListener('drop', e => {
            e.preventDefault();
            dropZone.classList.remove('is-dragover');
            const f = e.dataTransfer?.files?.[0];
            if (f) handleStReceiptFile(f);
          });
          dropZone.addEventListener('paste', e => {
            const item = Array.from(e.clipboardData?.items || []).find(it => it.type.startsWith('image/'));
            if (item) { e.preventDefault(); handleStReceiptFile(item.getAsFile()); }
          });
        }
        stPhotoState.bound = true;
      }
      const isDesktop = isDesktopScreenshotEnv();
      document.getElementById('st-photo-mobile-box').hidden = isDesktop;
      document.getElementById('st-photo-pc-box').hidden = !isDesktop;
      document.getElementById('st-photo-status').textContent = '';
      document.getElementById('st-photo-result-box').hidden = true;
      document.getElementById('st-photo-apply-btn').disabled = true;
      stPhotoState.result = null;
      if (!dlg.open) dlg.showModal();
    }

    function closeStPhotoModal() {
      const dlg = document.getElementById('st-photo-dialog');
      if (dlg?.open) dlg.close();
    }

    async function handleStReceiptFile(file) {
      if (blockSampleOnlyFeature('AI 영수증 사진 추출')) return;
      if (!file) return;
      const apiKey = await guideActionKey('receipt',currentTripId);
      if (isProxyKey(apiKey) && !(await ensureProxyReadyForAction('utility'))) return;
      const statusEl = document.getElementById('st-photo-status');
      const resBox = document.getElementById('st-photo-result-box');
      const applyBtn = document.getElementById('st-photo-apply-btn');
      if (!apiKey) {
        closeStPhotoModal();
        showToast('영수증 자동 추출을 사용하려면 먼저 AI API 키를 등록해 주세요!', true);
        openApiModal();
        return;
      }
      if (statusEl) statusEl.textContent = '✨ 영수증에서 내용과 금액을 추출하는 중...';
      if (resBox) resBox.hidden = true;
      if (applyBtn) applyBtn.disabled = true;

      try {
        const { base64Data, mimeType } = await readImageFileCompressed(file);
        const rec = getCurrentTripRecord();
        const localCode = String(rec?.settlement?.localCurrency || 'KRW').toUpperCase();
        const prompt = `이 영수증 또는 결제 화면 사진에서 대표 지출 내용(title: 가맹점명 또는 대표 품목, 한국어 요약), 총 결제 금액(amount: 숫자), 통화(currency: KRW, USD, 또는 현지통화 ${localCode} 중 하나)를 추출해 순수 JSON만 응답하세요: {"title":"","amount":0,"currency":"${localCode}"}`;
        const raw = await callSelectedAiVisionApi(selectedProvider, apiKey, prompt, base64Data, mimeType, 'st-receipt');
        const parsed = extractJsonFromText(raw);
        const title = String(parsed.title || '').trim();
        const amount = Number(parsed.amount) || 0;
        let curCode = String(parsed.currency || localCode).toUpperCase();
        let currency = 'KRW';
        if (curCode === 'USD') currency = 'USD';
        else if (curCode === 'KRW') currency = 'KRW';
        else currency = localCode === 'KRW' ? 'KRW' : 'LOCAL';

        if (!title && !(amount > 0)) {
          if (statusEl) statusEl.textContent = '영수증에서 내용이나 금액을 찾지 못했어요. 다른 사진으로 다시 시도해 주세요.';
          return;
        }
        stPhotoState.result = { title, amount, currency };
        document.getElementById('st-photo-res-title').value = title;
        document.getElementById('st-photo-res-amount').value = amount > 0 ? amount : '';
        if (statusEl) statusEl.textContent = '✅ 추출 완료! 확인 후 적용해 주세요. (사진은 즉시 폐기됨)';
        if (resBox) resBox.hidden = false;
        if (applyBtn) applyBtn.disabled = false;
      } catch (err) {
        if (statusEl) statusEl.textContent = `추출 오류: ${err.message || err}`;
      }
    }

    function applyStPhotoResult() {
      const title = (document.getElementById('st-photo-res-title')?.value || '').trim();
      const amount = parseFloat(document.getElementById('st-photo-res-amount')?.value) || 0;
      const currency = stPhotoState.result?.currency || 'LOCAL';
      closeStPhotoModal();
      applyExtractedExpenseToForm(title, amount, currency);
    }

    function parsePaymentSmsText(rawText, localCode) {
      const txt = String(rawText || '').trim();
      if (!txt) return { ok: false, reason: 'empty' };
      const cleaned = txt.replace(/\r/g, '\n');

      // 1. Foreign currency match (JPY, USD, EUR, VND, THB, CHF, etc. or ¥ / $)
      let amount = 0, currency = 'KRW';
      const fxMatch = cleaned.match(/\b(USD|JPY|EUR|VND|THB|CHF|TWD|CNY|GBP|PHP|AUD|SGD|HKD)\s*([\d,]+(?:\.\d{1,2})?)/i)
        || cleaned.match(/([\d,]+(?:\.\d{1,2})?)\s*(엔|달러|유로|바트|동|페소|위안|프랑)/)
        || cleaned.match(/(¥|\$|€)\s*([\d,]+(?:\.\d{1,2})?)/);
      const krwMatch = cleaned.match(/([\d,]+)\s*원/);

      if (fxMatch) {
        if (/^[\d,]/.test(fxMatch[1])) {
          amount = parseFloat(fxMatch[1].replace(/,/g, ''));
          const unit = fxMatch[2];
          currency = unit === '달러' ? 'USD' : (localCode === 'KRW' ? 'KRW' : 'LOCAL');
        } else {
          const sym = fxMatch[1].toUpperCase();
          amount = parseFloat(fxMatch[2].replace(/,/g, ''));
          currency = (sym === 'USD' || sym === '$') ? 'USD' : (localCode === 'KRW' ? 'KRW' : 'LOCAL');
        }
      } else if (krwMatch) {
        amount = parseFloat(krwMatch[1].replace(/,/g, ''));
        currency = 'KRW';
      }

      if (!(amount > 0)) return { ok: false, reason: 'no_amount' };

      // Extract merchant / title
      const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean);
      let merchant = '';
      const skipRe = /^(\[?Web발신\]?|승인|체크승인|해외승인|일시불|할부|잔액|누적|\d{2}\/\d{2}|\d{2}:\d{2}|.*카드|.*은행|.*뱅크|.*님|약\s*[\d,]+원)$/i;
      for (let i = lines.length - 1; i >= 0; i--) {
        let cand = lines[i]
          .replace(/\[?Web발신\]?/gi, '')
          .replace(/(?:현대|삼성|신한|국민|KB|우리|하나|롯데|농협|NH|비씨|BC|토스|카카오|기업|IBK)(?:카드|뱅크|은행)?/g, '')
          .replace(/(?:해외)?(?:체크)?승인|일시불|할부|\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}/g, '')
          .replace(/\(?약?\s*[\d,]+(?:\.\d+)?\s*(?:원|엔|달러)\)?/g, '')
          .replace(/\b(?:USD|JPY|EUR|VND|THB|CHF|KRW)\s*[\d,.]+/gi, '')
          .replace(/[가-힣]{1,2}\*+/g, '')
          .replace(/[^\p{L}\p{N}\s.&'-]/gu, ' ')
          .replace(/\s+/g, ' ').trim();
        if (cand && cand.length >= 2 && !skipRe.test(cand) && !/^[\d\s]+$/.test(cand)) {
          merchant = cand.slice(0, 32);
          break;
        }
      }
      return { ok: true, title: merchant || '카드 결제', amount, currency };
    }

    async function openStSmsModal() {
      const dlg = document.getElementById('st-sms-dialog');
      if (!dlg) return;
      if (!stSmsState.bound && typeof bindSafeBackdropClose === 'function') {
        bindSafeBackdropClose(dlg, closeStSmsModal);
        stSmsState.bound = true;
      }
      const ta = document.getElementById('st-sms-textarea');
      if (ta) ta.value = '';
      updateStSmsParsePreview();
      if (!dlg.open) dlg.showModal();

      // Auto-read clipboard so already-copied SMS appears immediately (or shows mismatch warning)
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        try {
          const clip = await navigator.clipboard.readText();
          if (clip && clip.trim() && ta) {
            ta.value = clip.trim();
            updateStSmsParsePreview();
          }
        } catch (e) {}
      }
    }

    function closeStSmsModal() {
      const dlg = document.getElementById('st-sms-dialog');
      if (dlg?.open) dlg.close();
    }

    async function pasteStSmsFromClipboard() {
      const ta = document.getElementById('st-sms-textarea');
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        showToast('입력칸을 길게 눌러 직접 붙여넣어 주세요.', true);
        ta?.focus();
        return;
      }
      try {
        const clip = await navigator.clipboard.readText();
        if (ta) ta.value = (clip || '').trim();
        updateStSmsParsePreview();
      } catch (e) {
        showToast('클립보드 권한이 필요해요. 입력칸에 직접 붙여넣어 주세요.', true);
        ta?.focus();
      }
    }

    function updateStSmsParsePreview() {
      const ta = document.getElementById('st-sms-textarea');
      const okBox = document.getElementById('st-sms-ok-box');
      const warnBox = document.getElementById('st-sms-warn-box');
      const applyBtn = document.getElementById('st-sms-apply-btn');
      const raw = (ta?.value || '').trim();
      const rec = getCurrentTripRecord();
      const localCode = String(rec?.settlement?.localCurrency || 'KRW').toUpperCase();

      if (!raw) {
        stSmsState.result = null;
        if (okBox) okBox.hidden = true;
        if (warnBox) warnBox.hidden = true;
        if (applyBtn) applyBtn.disabled = true;
        return;
      }
      const parsed = parsePaymentSmsText(raw, localCode);
      if (parsed.ok) {
        stSmsState.result = parsed;
        document.getElementById('st-sms-res-title').textContent = parsed.title;
        const unitLbl = parsed.currency === 'USD' ? 'USD' : (parsed.currency === 'LOCAL' ? localCode : '원');
        document.getElementById('st-sms-res-amount').textContent = `${parsed.amount.toLocaleString()} ${unitLbl}`;
        if (okBox) okBox.hidden = false;
        if (warnBox) warnBox.hidden = true;
        if (applyBtn) applyBtn.disabled = false;
      } else {
        stSmsState.result = null;
        if (okBox) okBox.hidden = true;
        if (warnBox) warnBox.hidden = false;
        if (applyBtn) applyBtn.disabled = true;
      }
    }

    function applyStSmsResult() {
      if (!stSmsState.result) return;
      const { title, amount, currency } = stSmsState.result;
      closeStSmsModal();
      applyExtractedExpenseToForm(title, amount, currency);
    }

    // =========================================================================
    // 8. 탭 4: 현지 회화 · 실시간 번역기 · 준비물
    // =========================================================================
    function detectTripLangCode() {
      const meta = currentTripData?.tripMeta || {};
      const joined = `${meta.title || ''} ${meta.currency || ''} ${meta.countryFlag || ''}`;
      if (/일본|후쿠오카|도쿄|오사카|교토|삿포로|오키나와|JPY|🇯🇵/i.test(joined)) return 'ja-JP';
      if (/스위스|독일|오스트리아|CHF|🇨🇭|🇩🇪/i.test(joined)) return 'de-DE';
      if (/프랑스|파리|🇫🇷/i.test(joined)) return 'fr-FR';
      if (/이탈리아|로마|밀라노|🇮🇹/i.test(joined)) return 'it-IT';
      if (/스페인|바르셀로나|마드리드|🇪🇸/i.test(joined)) return 'es-ES';
      if (/베트남|나트랑|다낭|하노이|푸꾸옥|VND|🇻🇳/i.test(joined)) return 'vi-VN';
      if (/태국|방콕|치앙마이|푸켓|THB|🇹🇭/i.test(joined)) return 'th-TH';
      if (/중국|상하이|베이징|대만|타이베이|홍콩|CNY|TWD|🇨🇳|🇹🇼/i.test(joined)) return 'zh-CN';
      return 'en-US';
    }

    function speakLocalText(text, langCode = '') {
      if (!text) return;
      if (typeof window.speechSynthesis === 'undefined') { showToast('이 브라우저는 음성 읽기(TTS)를 지원하지 않습니다.', true); return; }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = langCode || detectTripLangCode();
        utter.rate = 0.92;
        window.speechSynthesis.speak(utter);
      } catch (e) { showToast('음성 재생 중 오류가 발생했습니다.', true); }
    }

    function syncPhrasesTabForTripMode() {
      const isDom = isCurrentTripDomestic();
      const tabBtn = document.querySelector('#guide-main-tabs .guide-tab-btn[data-tab="phrases"]');
      const foreignBox = document.getElementById('phrases-foreign-only');
      if (foreignBox) foreignBox.classList.toggle('hidden', isDom);
      if (tabBtn) {
        const fullLabel = isDom ? '여행 준비물' : '현지 회화 · 준비물';
        const shortLabel = isDom ? '준비물' : '여행팁';
        const iconPaths = isDom
          ? '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'
          : '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>';
        tabBtn.setAttribute('aria-label', fullLabel);
        tabBtn.setAttribute('title', fullLabel);
        const svg = tabBtn.querySelector('.guide-tab-svg');
        const fullEl = tabBtn.querySelector('.guide-tab-full');
        const shortEl = tabBtn.querySelector('.guide-tab-short');
        if (svg) svg.innerHTML = iconPaths;
        if (fullEl) fullEl.textContent = fullLabel;
        if (shortEl) shortEl.textContent = shortLabel;
      }
    }

