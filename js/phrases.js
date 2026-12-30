    function renderPhrasesTab() {
      syncPhrasesTabForTripMode();
      if (isCurrentTripDomestic()) return;
      syncTranslatorVoiceUi();
      const grid = document.getElementById('phrases-grid');
      const phrases = currentTripData?.phrases || [];
      const langCode = detectTripLangCode();
      if (!phrases.length) {
        grid.innerHTML = '<div class="sm:col-span-2 bg-white rounded-2xl border border-dashed border-gray-300 text-center text-xs text-gray-500 py-8">등록된 회화 카드가 없습니다. 아래 실시간 번역기를 이용해 보세요!</div>';
        return;
      }
      grid.innerHTML = phrases.map((p, idx) => `
        <div onclick="openPhraseBigModal(${idx})" class="bg-white rounded-2xl p-4 border border-gray-200 hover:border-terracotta text-left space-y-1.5 transition cursor-pointer flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <div class="text-xs font-bold text-terracotta">${escapeHtml(p.ko || '')}</div>
            <div class="text-base font-extrabold text-navy break-keep">${escapeHtml(p.local || '')}</div>
            <div class="text-[11px] text-gray-500">${escapeHtml(p.pron || '')}</div>
          </div>
          <button type="button" onclick="event.stopPropagation();speakLocalText(${jsStringAttr(p.local || '')}, ${jsStringAttr(langCode)});" class="shrink-0 w-9 h-9 rounded-xl bg-ivory hover:bg-terracotta hover:text-white text-navy text-sm flex items-center justify-center transition cursor-pointer" title="발음 듣기">
            🔊
          </button>
        </div>
      `).join('');
    }

    function openPhraseBigModal(idx) {
      const p = (currentTripData?.phrases || [])[idx];
      if (!p) return;
      bigModalSpeechState = { text: p.local || '', langCode: detectTripLangCode() };
      document.getElementById('phrase-big-ko').textContent = p.ko || '';
      document.getElementById('phrase-big-local').textContent = p.local || '';
      document.getElementById('phrase-big-pron').textContent = p.pron || '';
      document.getElementById('phrase-big-modal').classList.remove('hidden');
    }

    function speakBigModalPhrase() { speakLocalText(bigModalSpeechState.text, bigModalSpeechState.langCode); }

    const TRANSLATOR_AUTO_RUN_KEY = 'yeogi.translatorVoiceAuto.v1';
    let translatorRecognition = null;
    let translatorListening = false;
    let translatorSttPrevText = '';
    let translatorSttFinal = '';
    let translatorSttHadResult = false;
    let translatorSttAborted = false;

    function getSpeechRecognitionCtor() {
      return window.SpeechRecognition || window.webkitSpeechRecognition || null;
    }

    function saveTranslatorVoicePref() {
      const cb = document.getElementById('translator-auto-run');
      if (!cb) return;
      try { localStorage.setItem(TRANSLATOR_AUTO_RUN_KEY, cb.checked ? '1' : '0'); } catch {}
    }

    function syncTranslatorVoiceUi() {
      const micBtn = document.getElementById('translator-mic-btn');
      const cb = document.getElementById('translator-auto-run');
      if (cb) {
        try {
          const saved = localStorage.getItem(TRANSLATOR_AUTO_RUN_KEY);
          if (saved === '0' || saved === '1') cb.checked = saved === '1';
        } catch {}
      }
      if (!micBtn) return;
      const supported = !!getSpeechRecognitionCtor() && window.isSecureContext !== false;
      micBtn.classList.toggle('is-unsupported', !supported && !translatorListening);
      micBtn.title = supported
        ? '한국어로 말하면 자동으로 텍스트가 입력됩니다'
        : '현재 브라우저에서는 음성 인식이 제한될 수 있습니다 (Chrome/Safari 권장)';
    }

    function setTranslatorListeningState(active, statusText = '') {
      translatorListening = active;
      const micBtn = document.getElementById('translator-mic-btn');
      const statusBar = document.getElementById('translator-stt-status');
      const statusTxt = document.getElementById('translator-stt-status-text');
      if (micBtn) {
        micBtn.classList.toggle('is-listening', active);
        micBtn.setAttribute('aria-pressed', String(active));
        micBtn.textContent = active ? '⏹️ 듣는 중… (종료)' : '🎙️ 말로 입력';
      }
      if (statusBar) statusBar.hidden = !active;
      if (statusTxt && statusText) statusTxt.textContent = statusText;
    }

    function stopTranslatorVoiceInput(abortOnly = false) {
      translatorSttAborted = !!abortOnly;
      const rec = translatorRecognition;
      translatorRecognition = null;
      if (rec) {
        try {
          if (abortOnly) rec.abort();
          else rec.stop();
        } catch {}
      }
      setTranslatorListeningState(false);
    }

    function toggleTranslatorVoiceInput() {
      if (translatorListening) {
        stopTranslatorVoiceInput(false);
        return;
      }
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        showToast('이 브라우저에서는 음성 인식을 지원하지 않아요. Chrome·Safari에서 열거나 키보드 마이크 버튼을 이용해 주세요.', true);
        return;
      }
      if (window.isSecureContext === false) {
        showToast('음성 인식은 HTTPS 주소(GitHub Pages 등)에서만 사용할 수 있어요.', true);
        return;
      }
      try { if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel(); } catch {}

      const inputEl = document.getElementById('translator-ko-input');
      translatorSttPrevText = (inputEl?.value || '').trim();
      translatorSttFinal = '';
      translatorSttHadResult = false;
      translatorSttAborted = false;

      const rec = new Ctor();
      rec.lang = 'ko-KR';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      translatorRecognition = rec;

      rec.onstart = () => {
        setTranslatorListeningState(true, '한국어로 말씀해 주세요… (말이 끝나면 자동으로 멈춥니다)');
      };

      rec.onresult = (event) => {
        let finalSeg = '';
        let interimSeg = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = String(event.results[i]?.[0]?.transcript || '');
          if (event.results[i].isFinal) finalSeg += piece;
          else interimSeg += piece;
        }
        const combined = (finalSeg + interimSeg).trim();
        if (combined) {
          translatorSttHadResult = true;
          translatorSttFinal = finalSeg.trim() || combined;
          if (inputEl) inputEl.value = combined;
          const stTxt = document.getElementById('translator-stt-status-text');
          if (stTxt) stTxt.textContent = `인식 중: "${combined}"`;
        }
      };

      rec.onerror = (event) => {
        const code = String(event?.error || '');
        if (code === 'aborted' || translatorSttAborted) return;
        const msgMap = {
          'not-allowed': '마이크 권한이 거부되었어요. 브라우저 주소창 왼쪽 설정에서 마이크 권한을 허용해 주세요.',
          'service-not-allowed': '이 브라우저 또는 앱 내 화면에서는 음성 인식이 제한되어 있어요. Chrome·Safari에서 열어 주세요.',
          'no-speech': '음성이 들리지 않았어요. 마이크 가까이에서 다시 말씀해 주세요.',
          'audio-capture': '사용 가능한 마이크를 찾지 못했어요. 기기 마이크 연결을 확인해 주세요.',
          'network': '음성 인식 네트워크가 불안정해요. 잠시 후 다시 시도해 주세요.'
        };
        showToast(msgMap[code] || `음성 인식 중 오류가 발생했어요. (${code || 'unknown'})`, true);
      };

      rec.onend = () => {
        const hadResult = translatorSttHadResult;
        const wasAborted = translatorSttAborted;
        const recognized = (document.getElementById('translator-ko-input')?.value || translatorSttFinal || '').trim();
        translatorRecognition = null;
        setTranslatorListeningState(false);

        if (wasAborted) return;
        if (!hadResult) {
          if (inputEl && !inputEl.value.trim() && translatorSttPrevText) {
            inputEl.value = translatorSttPrevText;
          }
          return;
        }
        const autoRun = document.getElementById('translator-auto-run')?.checked;
        if (recognized && autoRun) {
          void translateKoreanToLocal(true);
        } else if (recognized) {
          showToast('음성이 입력되었어요. 오타를 확인한 뒤 [현지어로 번역하기]를 눌러 주세요.');
          inputEl?.focus();
        }
      };

      try {
        rec.start();
      } catch (err) {
        translatorRecognition = null;
        setTranslatorListeningState(false);
        showToast('마이크를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      }
    }

    window.addEventListener('pagehide', () => stopTranslatorVoiceInput(true));

    async function translateKoreanToLocal(fromVoice = false) {
      if (translatorListening) stopTranslatorVoiceInput(true);
      if (blockSampleOnlyFeature('AI 실시간 번역')) return;
      const inputEl = document.getElementById('translator-ko-input');
      const koText = (inputEl?.value || '').trim();
      if (!koText) { showToast('번역할 한국어 문장을 입력하거나 말로 입력해 주세요.', true); inputEl?.focus(); return; }
      const apiKey = await guideActionKey('translation',currentTripId);
      if (isProxyKey(apiKey) && !(await ensureProxyReadyForAction('utility'))) return;
      if (!apiKey) { showToast('먼저 상단 [🔑 API 키]에서 AI API 키를 입력해 주세요.', true); openApiModal(); return; }

      const btn = document.getElementById('translator-run-btn');
      const origText = btn.textContent;
      btn.disabled = true; btn.textContent = '🌐 번역 중...'; btn.classList.add('opacity-60');

      try {
        const meta = currentTripData?.tripMeta || {};
        const selectedLang = document.getElementById('translator-target-lang')?.value || 'AUTO';
        const langGuide = selectedLang === 'AUTO'
          ? `여행지("${meta.title || ''}", 통화:"${meta.currency || ''}")에서 현지인에게 가장 자연스럽게 통하는 대표 현지어`
          : selectedLang;
        const prompt = `한국어 "${koText}"를 목표 언어(${langGuide})로 정중하게 번역하여 순수 JSON만 응답하세요: {"langLabel":"언어명","langCode":"BCP-47 코드","local":"현지어 번역","pron":"한글 발음 표기"}`;

        const raw = await callSelectedAiApi(selectedProvider, apiKey, prompt,'translation');
        const parsed = extractJsonFromText(raw);
        if (!parsed?.local) throw new Error('번역 결과를 파싱하지 못했습니다.');

        lastTranslatorResult = {
          ko: koText, local: parsed.local, pron: parsed.pron || '',
          langCode: parsed.langCode || detectTripLangCode(), langLabel: parsed.langLabel || '현지어'
        };

        const checkNote = document.getElementById('translator-voice-check-note');
        if (checkNote) {
          if (fromVoice) {
            checkNote.textContent = `🎙️ 인식된 한국어: "${koText}" — 알레르기·주문 등 중요한 문장은 오타가 없는지 확인해 주세요.`;
            checkNote.hidden = false;
          } else {
            checkNote.hidden = true;
          }
        }
        document.getElementById('translator-result-lang-badge').textContent = lastTranslatorResult.langLabel;
        document.getElementById('translator-result-local').textContent = lastTranslatorResult.local;
        document.getElementById('translator-result-pron').textContent = lastTranslatorResult.pron ? `🗣️ 발음: ${lastTranslatorResult.pron}` : '';
        document.getElementById('translator-result-box').classList.remove('hidden');
      } catch (err) {
        showToast(`번역 오류: ${err.message || err}`, true);
      } finally {
        btn.disabled = false; btn.textContent = origText; btn.classList.remove('opacity-60');
      }
    }

    function speakTranslatorResult() { if (lastTranslatorResult.local) speakLocalText(lastTranslatorResult.local, lastTranslatorResult.langCode); }

    function openTranslatorBigModal() {
      if (!lastTranslatorResult.local) return;
      bigModalSpeechState = { text: lastTranslatorResult.local, langCode: lastTranslatorResult.langCode };
      document.getElementById('phrase-big-ko').textContent = lastTranslatorResult.ko;
      document.getElementById('phrase-big-local').textContent = lastTranslatorResult.local;
      document.getElementById('phrase-big-pron').textContent = lastTranslatorResult.pron;
      document.getElementById('phrase-big-modal').classList.remove('hidden');
    }

    function checklistItemKeys(group, gIdx, item) {
      const scope = group?.id ? group.id : `cat:${String(group?.category || '준비물').trim()}`;
      return {
        stable: `${scope}::${item}`,
        legacy: `${gIdx}_${item}`
      };
    }

    function renderChecklistTab() {
      const container = document.getElementById('checklist-container');
      if (!container) return;
      const rec = getCurrentTripRecord();
      const checked = rec?.checkedItems || [];
      const groups = currentTripData?.checklistData || [];

      if (!groups.length) {
        container.innerHTML = '<div class="bg-white rounded-3xl p-6 border border-dashed border-gray-300 text-center text-xs text-gray-400">등록된 준비물이 없습니다. 위에서 카테고리를 직접 추가해 보세요!</div>';
        return;
      }

      container.innerHTML = groups.map((g, gIdx) => `
        <div class="bg-white rounded-3xl p-4 sm:p-5 border border-gray-200 space-y-3 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs sm:text-sm font-extrabold text-terracotta flex items-center gap-1.5">
              <span>🎒</span> ${escapeHtml(g.category || '준비물')}
              <span class="px-2 py-0.5 rounded-full bg-terracottaLight text-terracotta text-[10px] font-bold">${(g.items || []).length}</span>
            </h4>
            <button type="button" onclick="deleteChecklistCategory(${gIdx})" class="text-[11px] text-gray-400 hover:text-red-500 font-semibold cursor-pointer">카테고리 삭제</button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${(g.items || []).map((item, iIdx) => {
              const keys = checklistItemKeys(g, gIdx, item);
              const isChecked = checked.includes(keys.stable) || checked.includes(keys.legacy);
              return `
                <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-ivory border border-gray-200/80 hover:border-terracotta transition">
                  <label class="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                    <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="toggleChecklistItem(${gIdx}, ${iIdx})" class="w-4 h-4 accent-terracotta rounded cursor-pointer shrink-0" />
                    <span class="text-xs truncate ${isChecked ? 'line-through text-gray-400' : 'text-navy font-semibold'}">${escapeHtml(item)}</span>
                  </label>
                  <button type="button" onclick="deleteChecklistItem(${gIdx}, ${iIdx})" class="shrink-0 w-6 h-6 rounded-lg text-gray-400 hover:text-red-500 text-xs font-bold cursor-pointer" title="항목 삭제">✕</button>
                </div>`;
            }).join('')}
          </div>

          <div class="flex items-center gap-2 pt-1">
            <input id="checklist-add-item-${gIdx}" type="text" placeholder="이 카테고리에 준비물 추가" onkeydown="if(event.key==='Enter'){event.preventDefault();addChecklistItem(${gIdx});}" class="flex-1 rounded-xl bg-ivory border border-gray-200 px-3 py-1.5 text-xs focus:outline-none focus:border-terracotta" />
            <button type="button" onclick="addChecklistItem(${gIdx})" class="shrink-0 px-3 py-1.5 rounded-xl bg-sageLight hover:bg-sage hover:text-white text-sage text-xs font-bold transition cursor-pointer">+ 항목 추가</button>
          </div>
        </div>
      `).join('');
    }

    function addChecklistCategory() {
      const inp = document.getElementById('new-checklist-category-input');
      const name = (inp?.value || '').trim();
      if (!name) { showToast('추가할 카테고리 이름을 입력해 주세요.', true); inp?.focus(); return; }
      const rec = getCurrentTripRecord();
      if (!rec || !currentTripData) return;
      currentTripData.checklistData = currentTripData.checklistData || [];
      const catId = 'chk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      currentTripData.checklistData.push({ id: catId, category: name, items: [] });
      rec.data = currentTripData;
      upsertTrip(rec);
      inp.value = '';
      renderChecklistTab();
      showToast(`🎒 '${name}' 카테고리가 추가되었습니다.`);
    }

    function deleteChecklistCategory(gIdx) {
      const rec = getCurrentTripRecord();
      const groups = currentTripData?.checklistData;
      if (!rec || !Array.isArray(groups) || !groups[gIdx]) return;
      const nextChecked = new Set(Array.isArray(rec.checkedItems) ? rec.checkedItems : []);
      // Migrate legacy index-based keys on surviving categories before removing gIdx.
      groups.forEach((grp, idx) => {
        (grp.items || []).forEach(item => {
          const keys = checklistItemKeys(grp, idx, item);
          if (idx === gIdx) {
            nextChecked.delete(keys.stable);
            nextChecked.delete(keys.legacy);
          } else if (nextChecked.has(keys.legacy)) {
            nextChecked.delete(keys.legacy);
            nextChecked.add(keys.stable);
          }
        });
      });
      groups.splice(gIdx, 1);
      rec.checkedItems = [...nextChecked];
      rec.data = currentTripData;
      upsertTrip(rec);
      renderChecklistTab();
      showToast('준비물 카테고리를 삭제했습니다.');
    }

    function addChecklistItem(gIdx) {
      const inp = document.getElementById(`checklist-add-item-${gIdx}`);
      const val = (inp?.value || '').trim();
      if (!val) { showToast('추가할 준비물 이름을 입력해 주세요.', true); inp?.focus(); return; }
      const rec = getCurrentTripRecord();
      if (!rec || !currentTripData?.checklistData?.[gIdx]) return;
      currentTripData.checklistData[gIdx].items = currentTripData.checklistData[gIdx].items || [];
      currentTripData.checklistData[gIdx].items.push(val);
      rec.data = currentTripData;
      upsertTrip(rec);
      renderChecklistTab();
    }

    function deleteChecklistItem(gIdx, iIdx) {
      const rec = getCurrentTripRecord();
      const group = currentTripData?.checklistData?.[gIdx];
      if (!rec || !Array.isArray(group?.items)) return;
      const [removed] = group.items.splice(iIdx, 1);
      if (removed !== undefined && !group.items.includes(removed) && Array.isArray(rec.checkedItems)) {
        const keys = checklistItemKeys(group, gIdx, removed);
        rec.checkedItems = rec.checkedItems.filter(k => k !== keys.stable && k !== keys.legacy);
      }
      rec.data = currentTripData;
      upsertTrip(rec);
      renderChecklistTab();
    }

    function toggleChecklistItem(gIdx, iIdx) {
      const rec = getCurrentTripRecord();
      const group = currentTripData?.checklistData?.[gIdx];
      const item = group?.items?.[iIdx];
      if (!rec || item === undefined) return;
      rec.checkedItems = rec.checkedItems || [];
      const keys = checklistItemKeys(group, gIdx, item);
      const isChecked = rec.checkedItems.includes(keys.stable) || rec.checkedItems.includes(keys.legacy);
      if (isChecked) {
        rec.checkedItems = rec.checkedItems.filter(k => k !== keys.stable && k !== keys.legacy);
      } else {
        rec.checkedItems.push(keys.stable);
      }
      upsertTrip(rec);
      renderChecklistTab();
    }

    // =========================================================================
    // 9. 탭 5: 가족 공유 메모 & 초단축 클라우드 공유 링크
    // =========================================================================
    function ensureFamilyMemoData(rec) {
      if (!rec) return { tags: [], memos: [] };
      let changed = false;
      if (!Array.isArray(rec.memoTags) || !rec.memoTags.length) {
        rec.memoTags = DEFAULT_MEMO_TAGS.map(t => ({ ...t }));
        changed = true;
      }
      if (!Array.isArray(rec.memos)) {
        rec.memos = [];
        changed = true;
      }
      if (changed) upsertTrip(rec);
      return { tags: rec.memoTags, memos: rec.memos };
    }

    function formatMemoTimestamp(dateObj) {
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, '0');
      const d = String(dateObj.getDate()).padStart(2, '0');
      const hh = String(dateObj.getHours()).padStart(2, '0');
      const mm = String(dateObj.getMinutes()).padStart(2, '0');
      return `${y}.${m}.${d} ${hh}:${mm}`;
    }

    // 여기어때 잘난체 고딕 여행 딩뱃 선택기 (교통 / 숙소 / 음식 / 여행 통합)
    const DINGBAT_COLOR_PRESETS = [
      { name: '코발트 블루', hex: '#3182F6' },
      { name: '딥 차콜', hex: '#191F28' },
      { name: '에메랄드', hex: '#118A64' },
      { name: '코랄 레드', hex: '#E11D48' },
      { name: '선셋 오렌지', hex: '#EA580C' },
      { name: '앰버 골드', hex: '#D97706' },
      { name: '로열 퍼플', hex: '#7C3AED' },
      { name: '스카이 시안', hex: '#0284C7' },
      { name: '포레스트 그린', hex: '#16A34A' },
      { name: '핑크 로즈', hex: '#DB2777' }
    ];
    const DINGBAT_CAT_TABS = [
      { key: 'all', label: '전체' },
      { key: 'transport', label: '교통' },
      { key: 'stay', label: '숙소' },
      { key: 'food', label: '음식' },
      { key: 'travel', label: '여행' }
    ];
    const DINGBAT_CANDIDATE_MAP = {
      transport: [
        '#항공', '#비행기', '#기차', '#열차', '#KTX', '#지하철', '#버스', '#자동차', '#렌터카', '#렌트카',
        '#택시', '#배', '#크루즈', '#요트', '#자전거', '#오토바이', '#킥보드', '#케이블카', '#열기구',
        '#드라이브', '#주차', '#주유소', '#도보', '#이동'
      ],
      stay: [
        '#호텔', '#숙소', '#모텔', '#펜션', '#리조트', '#풀빌라', '#게스트하우스', '#캠핑', '#글램핑',
        '#카라반', '#한옥', '#료칸', '#홈', '#집', '#침대', '#룸서비스', '#수영장', '#온천', '#스파',
        '#사우나', '#바베큐', '#BBQ', '#조식', '#체크인', '#열쇠', '#욕조', '#와이파이'
      ],
      food: [
        '#맛집', '#음식', '#식사', '#식당', '#레스토랑', '#카페', '#커피', '#디저트', '#케이크', '#빵',
        '#베이커리', '#아이스크림', '#빙수', '#맥주', '#술', '#와인', '#칵테일', '#소주', '#치킨', '#피자',
        '#버거', '#햄버거', '#초밥', '#스시', '#라멘', '#라면', '#우동', '#국수', '#쌀국수', '#똠얌꿍',
        '#파스타', '#스테이크', '#고기', '#삼겹살', '#해산물', '#회', '#과일', '#간식', '#음료', '#차',
        '#와플', '#도넛', '#타코', '#카레'
      ],
      // 관광 명소 + 여행지 + 표시·날씨 통합 ('여행' 카테고리)
      travel: [
        '#여행', '#관광', '#명소', '#지도', '#나침반', '#캐리어', '#배낭', '#여권', '#티켓', '#카메라',
        '#사진', '#쇼핑', '#선물', '#기념품', '#놀이공원', '#테마파크', '#관람차', '#박물관', '#미술관',
        '#공연', '#축제', '#불꽃놀이', '#서핑', '#스키', '#스노보드', '#골프', '#등산', '#낚시', '#다이빙',
        '#스노클링', '#산책', '#피크닉', '#야경', '#일출', '#일몰', '#전망대', '#성', '#타워', '#에펠탑',
        '#자유의여신상', '#피라미드', '#콜로세움', '#도리이', '#남산타워', '#경복궁', '#한라산',
        '#서울', '#부산', '#제주', '#제주도', '#강릉', '#강원', '#경주', '#여수', '#전주', '#인천',
        '#대구', '#대전', '#광주', '#속초', '#양양', '#가평', '#춘천', '#통영', '#거제', '#남해',
        '#포항', '#울산', '#수원', '#한국', '#일본', '#도쿄', '#오사카', '#후쿠오카', '#교토', '#삿포로',
        '#오키나와', '#유후인', '#베트남', '#다낭', '#나트랑', '#푸꾸옥', '#태국', '#방콕', '#치앙마이',
        '#싱가포르', '#대만', '#타이베이', '#홍콩', '#중국', '#미국', '#뉴욕', '#하와이', '#괌', '#사이판',
        '#유럽', '#파리', '#프랑스', '#런던', '#영국', '#스위스', '#이탈리아', '#로마', '#스페인', '#독일',
        '#호주', '#시드니', '#발리',
        '#날씨', '#해', '#태양', '#맑음', '#구름', '#흐림', '#비', '#우산', '#눈', '#눈사람',
        '#번개', '#무지개', '#바람', '#달', '#별', '#바다', '#해변', '#야자수', '#섬', '#산',
        '#숲', '#나무', '#꽃', '#벚꽃', '#단풍', '#하트', '#좋아요', '#추천', '#인기', '#최고',
        '#할인', '#쿠폰', '#이벤트', '#무료', '#체크', '#주의', '#위치', '#핀', '#시간', '#시계',
        '#달력', '#돈', '#카드', '#환전', '#반려동물', '#강아지', '#고양이', '#아이', '#가족',
        '#커플', '#친구', '#부모님', '#힐링', '#휴가', '#휴식', '#여기어때', '#잘난체'
      ]
    };

    let dingbatVerifiedCache = null;
    let dingbatPickerState = { cat: 'all', token: '', color: '#3182F6', backdropBound: false };

    function sanitizeHexColor(c, fallback = '#3182F6') {
      return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim()) ? c.trim().toUpperCase() : fallback;
    }

    function parseDingbatValue(rawVal) {
      const s = String(rawVal || '').trim();
      if (!s.startsWith('dingbat:')) return null;
      const body = s.slice(8);
      const sep = body.lastIndexOf('|');
      const token = (sep >= 0 ? body.slice(0, sep) : body).trim();
      const color = sanitizeHexColor(sep >= 0 ? body.slice(sep + 1) : '#3182F6');
      if (!token || !/^#[\p{L}\p{N}_-]{1,16}$/u.test(token)) return null;
      return { token, color };
    }

    function encodeDingbatValue(token, color) {
      return `dingbat:${token}|${sanitizeHexColor(color)}`;
    }

    async function detectAvailableJalnanDingbats() {
      if (dingbatVerifiedCache) return dingbatVerifiedCache;
      try {
        if (document.fonts && typeof document.fonts.load === 'function') {
          await Promise.race([
            document.fonts.load('40px JalnanGothic'),
            new Promise(r => setTimeout(r, 3500))
          ]);
        }
      } catch (e) {}

      const host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;white-space:nowrap;font-family:"JalnanGothic","여기어때 잘난체 고딕",sans-serif;font-size:40px;font-weight:400;line-height:1;';
      const spOn = document.createElement('span');
      spOn.style.cssText = 'font-variant-ligatures:common-ligatures contextual;font-feature-settings:"liga" 1,"clig" 1,"calt" 1;';
      const spOff = document.createElement('span');
      spOff.style.cssText = 'font-variant-ligatures:none;font-feature-settings:"liga" 0,"clig" 0,"calt" 0;';
      host.append(spOn, spOff);
      document.body.append(host);

      const out = { transport: [], stay: [], food: [], travel: [] };
      const seen = new Set();
      try {
        for (const [cat, list] of Object.entries(DINGBAT_CANDIDATE_MAP)) {
          for (const token of list) {
            if (seen.has(token)) continue;
            spOn.textContent = token;
            spOff.textContent = token;
            const wOn = spOn.getBoundingClientRect().width;
            const wOff = spOff.getBoundingClientRect().width;
            if (wOff > 0 && wOn > 0 && wOn < wOff * 0.78) {
              seen.add(token);
              out[cat].push({ token, label: token.slice(1), cat });
            }
          }
        }
      } finally {
        host.remove();
      }
      const totalFound = Object.values(out).reduce((sum, arr) => sum + arr.length, 0);
      if (totalFound > 0) dingbatVerifiedCache = out;
      return out;
    }

    function getCustomMemoEmojis() {
      try {
        const raw = JSON.parse(localStorage.getItem(CUSTOM_EMOJI_STORAGE_KEY) || '[]');
        return Array.isArray(raw) ? raw.filter(v => typeof v === 'string' && v.trim()).slice(0, 40) : [];
      } catch (e) { return []; }
    }

    function saveCustomMemoEmojis(list) {
      try { localStorage.setItem(CUSTOM_EMOJI_STORAGE_KEY, JSON.stringify(list.slice(0, 40))); } catch (e) {}
    }

    function resolveTagIconValue(tag) {
      const val = String(tag?.emoji || '').trim();
      if (val.startsWith('icon:') || val.startsWith('dingbat:')) return val;
      if (tag?.id && LEGACY_DEFAULT_TAG_ICONS[tag.id] && ['👨', '👩', '🍪', '🍽️', '🎒', '🛍️'].includes(val)) {
        return LEGACY_DEFAULT_TAG_ICONS[tag.id];
      }
      return val;
    }

    function renderMemoIconHtml(rawVal) {
      const val = String(rawVal || '').trim();
      if (!val) return '';
      if (val.startsWith('icon:')) {
        const key = val.slice(5);
        const def = MEMO_SVG_ICONS[key];
        if (def) {
          return `<svg class="memo-icon-svg" style="color:${def.color}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${def.svg}</svg>`;
        }
        return '';
      }
      const db = parseDingbatValue(val);
      if (db) {
        return `<span class="jalnan-dingbat memo-dingbat-glyph" style="color:${db.color}" aria-hidden="true">${escapeHtml(db.token)}</span>`;
      }
      return `<span class="memo-emoji-glyph" aria-hidden="true">${escapeHtml(val)}</span>`;
    }

    function formatTagDisplay(tag) {
      const val = resolveTagIconValue(tag);
      const label = (tag?.label || '').trim();
      if (label) return label;
      if (val.startsWith('icon:')) return MEMO_SVG_ICONS[val.slice(5)]?.name || '태그';
      const db = parseDingbatValue(val);
      if (db) return db.token.slice(1);
      return val || '태그';
    }

    function renderTagContentHtml(tag, extraText = '') {
      const iconHtml = renderMemoIconHtml(resolveTagIconValue(tag));
      const label = (tag?.label || '').trim();
      return `${iconHtml}${label ? `<span>${escapeHtml(label)}</span>` : ''}${extraText ? `<span>${escapeHtml(extraText)}</span>` : ''}`;
    }

    function syncPickedMemoEmojiPreview() {
      const val = (document.getElementById('memo-new-tag-emoji')?.value || '').trim();
      const prev = document.getElementById('memo-new-tag-preview');
      if (prev) {
        if (val) {
          prev.classList.remove('is-empty');
          prev.innerHTML = renderMemoIconHtml(val);
        } else {
          prev.classList.add('is-empty');
          prev.textContent = '선택';
        }
      }
      document.querySelectorAll('#memo-add-tag-panel .memo-preset-btn[data-icon-val]').forEach(btn => {
        btn.classList.toggle('is-picked', btn.dataset.iconVal === val);
      });
    }

    function pickMemoIcon(val) {
      const inp = document.getElementById('memo-new-tag-emoji');
      if (inp) inp.value = val;
      syncPickedMemoEmojiPreview();
    }

    function clearPickedMemoEmoji() {
      pickMemoIcon('');
    }

    function renderCustomMemoEmojiList() {
      const box = document.getElementById('memo-custom-emoji-list');
      const delToggle = document.getElementById('memo-custom-del-toggle');
      if (!box) return;
      const list = getCustomMemoEmojis();
      if (delToggle) {
        delToggle.hidden = !list.length;
        delToggle.textContent = isCustomEmojiDeleteMode ? '삭제 완료 ✓' : '삭제';
        delToggle.classList.toggle('is-active', isCustomEmojiDeleteMode);
      }
      if (!list.length) {
        isCustomEmojiDeleteMode = false;
        box.hidden = true;
        box.innerHTML = '';
        return;
      }
      box.hidden = false;
      box.innerHTML = list.map((em, idx) => {
        const db = parseDingbatValue(em);
        const titleText = db ? db.token.slice(1) : em;
        if (isCustomEmojiDeleteMode) {
          return `<button type="button" onclick="removeCustomMemoEmoji(${idx})" class="memo-preset-btn" title="삭제: ${escapeHtml(titleText)}" aria-label="${escapeHtml(titleText)} 삭제">${renderMemoIconHtml(em)}<span class="memo-custom-del-x" aria-hidden="true">✕</span></button>`;
        }
        return `<button type="button" data-icon-val="${escapeHtml(em)}" onclick="pickMemoIcon(this.dataset.iconVal)" class="memo-preset-btn" title="${escapeHtml(titleText)}" aria-label="${escapeHtml(titleText)} 선택">${renderMemoIconHtml(em)}</button>`;
      }).join('');
      syncPickedMemoEmojiPreview();
    }

    function toggleCustomEmojiDeleteMode() {
      isCustomEmojiDeleteMode = !isCustomEmojiDeleteMode;
      renderCustomMemoEmojiList();
    }

    function removeCustomMemoEmoji(idx) {
      const list = getCustomMemoEmojis();
      const removed = list.splice(idx, 1)[0];
      saveCustomMemoEmojis(list);
      if (removed && document.getElementById('memo-new-tag-emoji')?.value === removed) {
        clearPickedMemoEmoji();
      }
      renderCustomMemoEmojiList();
    }

    async function openDingbatPicker() {
      const dlg = document.getElementById('dingbat-picker-dialog');
      if (!dlg) return;
      if (!dingbatPickerState.backdropBound && typeof bindSafeBackdropClose === 'function') {
        bindSafeBackdropClose(dlg, closeDingbatPicker);
        dingbatPickerState.backdropBound = true;
      }
      const cur = parseDingbatValue(document.getElementById('memo-new-tag-emoji')?.value || '');
      if (cur) {
        dingbatPickerState.token = cur.token;
        dingbatPickerState.color = cur.color;
      }
      renderDingbatColorSwatches();
      renderDingbatCatTabs(null);
      const grid = document.getElementById('db-grid');
      if (grid && !dingbatVerifiedCache) {
        grid.innerHTML = '<div class="db-empty-state" style="grid-column:1/-1;">잘난체 여행 딩뱃을 불러오는 중입니다...</div>';
      }
      syncDingbatPreview();
      if (!dlg.open) dlg.showModal();

      const map = await detectAvailableJalnanDingbats();
      const allItems = [...map.transport, ...map.stay, ...map.food, ...map.travel];
      if (allItems.length && !allItems.some(x => x.token === dingbatPickerState.token)) {
        dingbatPickerState.token = allItems[0].token;
      }
      renderDingbatCatTabs(map);
      renderDingbatGrid(map);
      syncDingbatPreview();
    }

    function closeDingbatPicker() {
      const dlg = document.getElementById('dingbat-picker-dialog');
      if (dlg?.open) dlg.close();
    }

    function renderDingbatColorSwatches() {
      const box = document.getElementById('db-color-swatches');
      const nativeInp = document.getElementById('db-color-native');
      const activeHex = sanitizeHexColor(dingbatPickerState.color);
      if (nativeInp) nativeInp.value = activeHex;
      if (!box) return;
      box.innerHTML = DINGBAT_COLOR_PRESETS.map(p => `
        <button type="button" onclick="setDingbatPickerColor('${p.hex}')" class="db-swatch${p.hex === activeHex ? ' is-active' : ''}" style="background:${p.hex}" title="${escapeHtml(p.name)}" aria-label="${escapeHtml(p.name)} 색상"></button>
      `).join('');
    }

    function setDingbatPickerColor(hex) {
      dingbatPickerState.color = sanitizeHexColor(hex);
      renderDingbatColorSwatches();
      document.querySelectorAll('#db-grid .db-item-btn .jalnan-dingbat').forEach(el => {
        el.style.color = dingbatPickerState.color;
      });
      syncDingbatPreview();
    }

    function renderDingbatCatTabs(map) {
      const bar = document.getElementById('db-cat-bar');
      if (!bar) return;
      const counts = map ? {
        all: map.transport.length + map.stay.length + map.food.length + map.travel.length,
        transport: map.transport.length,
        stay: map.stay.length,
        food: map.food.length,
        travel: map.travel.length
      } : null;
      bar.innerHTML = DINGBAT_CAT_TABS.map(tab => {
        const cnt = counts ? counts[tab.key] : null;
        if (counts && tab.key !== 'all' && cnt === 0) return '';
        const active = dingbatPickerState.cat === tab.key;
        return `<button type="button" role="tab" aria-selected="${active}" onclick="selectDingbatCat('${tab.key}')" class="db-cat-btn${active ? ' is-active' : ''}">${escapeHtml(tab.label)}${cnt !== null ? ` (${cnt})` : ''}</button>`;
      }).join('');
    }

    function selectDingbatCat(catKey) {
      dingbatPickerState.cat = catKey;
      if (dingbatVerifiedCache) {
        renderDingbatCatTabs(dingbatVerifiedCache);
        renderDingbatGrid(dingbatVerifiedCache);
      }
    }

    function renderDingbatGrid(map) {
      const grid = document.getElementById('db-grid');
      if (!grid) return;
      const items = dingbatPickerState.cat === 'all'
        ? [...map.transport, ...map.stay, ...map.food, ...map.travel]
        : (map[dingbatPickerState.cat] || []);

      if (!items.length) {
        grid.innerHTML = '<div class="db-empty-state" style="grid-column:1/-1;">현재 환경에서 잘난체 고딕 딩뱃 폰트를 불러오지 못했어요.<br/>네트워크 연결을 확인하거나 기본 아이콘 28종을 이용해 주세요.</div>';
        return;
      }
      const color = sanitizeHexColor(dingbatPickerState.color);
      grid.innerHTML = items.map(it => {
        const sel = it.token === dingbatPickerState.token;
        return `<button type="button" data-token="${escapeHtml(it.token)}" onclick="selectDingbatItem(this.dataset.token)" class="db-item-btn${sel ? ' is-selected' : ''}" title="${escapeHtml(it.label)}">
          <span class="jalnan-dingbat" style="color:${color}" aria-hidden="true">${escapeHtml(it.token)}</span>
          <span class="db-item-lbl">${escapeHtml(it.label)}</span>
        </button>`;
      }).join('');
    }

    function selectDingbatItem(token) {
      dingbatPickerState.token = token;
      document.querySelectorAll('#db-grid .db-item-btn').forEach(btn => {
        btn.classList.toggle('is-selected', btn.dataset.token === token);
      });
      syncDingbatPreview();
    }

    function syncDingbatPreview() {
      const tile = document.getElementById('db-preview-tile');
      const nameEl = document.getElementById('db-preview-name');
      const subEl = document.getElementById('db-preview-sub');
      const chipEl = document.getElementById('db-preview-chip');
      const applyBtn = document.getElementById('db-apply-btn');
      const tok = dingbatPickerState.token;
      const color = sanitizeHexColor(dingbatPickerState.color);

      if (!tok) {
        if (tile) tile.innerHTML = '<span style="font-size:12px;color:#94A3B8;">없음</span>';
        if (nameEl) nameEl.textContent = '딩뱃을 골라주세요';
        if (subEl) { subEl.textContent = ''; subEl.hidden = true; }
        if (chipEl) chipEl.hidden = true;
        if (applyBtn) applyBtn.disabled = true;
        return;
      }
      const label = tok.slice(1);
      if (tile) tile.innerHTML = `<span class="jalnan-dingbat" style="color:${color}">${escapeHtml(tok)}</span>`;
      if (nameEl) nameEl.textContent = label;
      if (subEl) { subEl.textContent = `${tok} · ${color}`; subEl.hidden = false; }
      if (chipEl) {
        chipEl.hidden = false;
        chipEl.innerHTML = `<span class="jalnan-dingbat memo-dingbat-glyph" style="color:${color}" aria-hidden="true">${escapeHtml(tok)}</span><span>${escapeHtml(label)}</span>`;
      }
      if (applyBtn) applyBtn.disabled = false;
    }

    function applyPickedDingbat() {
      if (!dingbatPickerState.token) return;
      const val = encodeDingbatValue(dingbatPickerState.token, dingbatPickerState.color);
      const list = getCustomMemoEmojis();
      if (!list.includes(val)) {
        list.push(val);
        saveCustomMemoEmojis(list);
      }
      isCustomEmojiDeleteMode = false;
      renderCustomMemoEmojiList();
      pickMemoIcon(val);
      closeDingbatPicker();
      showToast(`'${dingbatPickerState.token.slice(1)}' 딩뱃을 내 이모티콘에 추가하고 선택했어요!`);
    }

    function linkifyMemoText(rawText) {
      const escaped = escapeHtml(rawText || '');
      return escaped.replace(/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi, (match) => {
        const href = match.startsWith('http') ? match : `https://${match}`;
        return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="text-terracotta underline font-semibold break-all hover:text-navy transition">${match}</a>`;
      });
    }

