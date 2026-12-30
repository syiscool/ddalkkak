    function renderFamilyMemoTab() {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      const { tags, memos } = ensureFamilyMemoData(rec);

      const totalBadge = document.getElementById('family-memo-total-badge');
      if (totalBadge) totalBadge.textContent = `${isSampleTripId(rec.id)?'체험 예시 · ':''}총 ${memos.length}개`;

      const presetBox = document.getElementById('memo-emoji-presets');
      if (presetBox) {
        presetBox.innerHTML = MEMO_ICON_GROUPS.map(grp => `
          <div class="memo-preset-group">
            <div class="memo-preset-glabel">${escapeHtml(grp.label)}</div>
            <div class="memo-preset-grid">
              ${grp.keys.map(k => {
                const val = 'icon:' + k;
                const name = MEMO_SVG_ICONS[k]?.name || k;
                return `<button type="button" data-icon-val="${val}" onclick="pickMemoIcon(this.dataset.iconVal)" class="memo-preset-btn" title="${escapeHtml(name)}" aria-label="${escapeHtml(name)}">${renderMemoIconHtml(val)}</button>`;
              }).join('')}
            </div>
          </div>
        `).join('');
        renderCustomMemoEmojiList();
      }

      const delBtn = document.getElementById('memo-tag-delete-mode-btn');
      if (delBtn) {
        delBtn.textContent = isMemoTagDeleteMode ? '삭제 완료 ✓' : '태그 삭제';
        delBtn.className = isMemoTagDeleteMode
          ? 'px-3 py-1 rounded-xl bg-red-600 text-white text-xs font-bold transition cursor-pointer'
          : 'px-3 py-1 rounded-xl bg-ivory hover:bg-gray-200 text-gray-600 text-xs font-bold transition cursor-pointer';
      }

      const selectorEl = document.getElementById('family-memo-tag-selector');
      if (selectorEl) {
        selectorEl.innerHTML = tags.map(tag => {
          const isSelected = selectedMemoTagIds.includes(tag.id);
          if (isMemoTagDeleteMode) {
            return `
              <button type="button" onclick="deleteCustomTag('${escapeHtml(tag.id)}')" class="memo-tag-chip" style="border-color:#FECACA;background:#FFF5F5;color:#D92D20;">
                ${renderTagContentHtml(tag)}
                <span class="w-4 h-4 rounded-full bg-red-500 text-white text-[10px] inline-flex items-center justify-center">✕</span>
              </button>`;
          }
          return `
            <button type="button" onclick="toggleMemoTagSelect('${escapeHtml(tag.id)}')" class="memo-tag-chip${isSelected ? ' is-active' : ''}">
              ${renderTagContentHtml(tag)}
            </button>`;
        }).join('');
      }

      const filterEl = document.getElementById('family-memo-filter-bar');
      if (filterEl) {
        const allActive = memoFilterTagId === 'ALL';
        const filterBtns = [
          `<button type="button" onclick="setMemoFilter('ALL')" class="memo-tag-chip shrink-0${allActive ? ' is-filter-all' : ''}">전체 (${memos.length})</button>`
        ];
        tags.forEach(tag => {
          const cnt = memos.filter(m => (m.tagIds || []).includes(tag.id)).length;
          const active = memoFilterTagId === tag.id;
          filterBtns.push(`
            <button type="button" onclick="setMemoFilter('${escapeHtml(tag.id)}')" class="memo-tag-chip shrink-0${active ? ' is-active' : ''}">${renderTagContentHtml(tag, cnt > 0 ? `(${cnt})` : '')}</button>
          `);
        });
        filterEl.innerHTML = filterBtns.join('');
      }

      const listEl = document.getElementById('family-memo-list');
      if (!listEl) return;
      const filteredMemos = memoFilterTagId === 'ALL' ? memos : memos.filter(m => (m.tagIds || []).includes(memoFilterTagId));

      if (!filteredMemos.length) {
        listEl.innerHTML = `
          <div class="bg-white rounded-3xl border border-dashed border-gray-300 p-8 text-center text-xs text-gray-500">
            ${memos.length ? '선택한 태그에 해당하는 메모가 없습니다.' : '아직 작성된 메모가 없습니다. 위에서 첫 메모를 남겨보세요!'}
          </div>`;
        return;
      }

      const tagMap = new Map(tags.map(t => [t.id, t]));
      listEl.innerHTML = filteredMemos.map(m => {
        const badgesHtml = (m.tagIds || []).map(tid => {
          const t = tagMap.get(tid);
          return t ? `<span class="memo-tag-badge">${renderTagContentHtml(t)}</span>` : '';
        }).filter(Boolean).join('');

        return `
          <article class="bg-white rounded-3xl p-5 border border-gray-200 shadow-2xs space-y-3">
            ${badgesHtml ? `<div class="flex flex-wrap gap-1.5">${badgesHtml}</div>` : ''}
            <div class="text-sm text-navy leading-relaxed whitespace-pre-wrap break-words">${linkifyMemoText(m.text)}</div>
            <div class="pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
              <div class="text-[11px] text-gray-400 font-medium">
                🕒 ${escapeHtml(m.createdAt || '')} ${m.edited ? '<span class="text-terracotta font-bold">(수정됨)</span>' : ''}
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="editFamilyMemo('${escapeHtml(m.id)}')" class="px-3 py-1 rounded-xl bg-ivory hover:bg-gray-200 text-navy text-xs font-bold transition cursor-pointer">수정</button>
                <button type="button" onclick="deleteFamilyMemo('${escapeHtml(m.id)}')" class="px-3 py-1 rounded-xl bg-ivory hover:bg-red-50 text-gray-500 hover:text-red-600 text-xs font-bold transition cursor-pointer">삭제</button>
              </div>
            </div>
          </article>`;
      }).join('');
    }

    function toggleMemoTagSelect(tagId) {
      const idx = selectedMemoTagIds.indexOf(tagId);
      if (idx >= 0) selectedMemoTagIds.splice(idx, 1);
      else selectedMemoTagIds.push(tagId);
      renderFamilyMemoTab();
    }

    function toggleTagDeleteMode() { isMemoTagDeleteMode = !isMemoTagDeleteMode; renderFamilyMemoTab(); }

    function toggleAddTagPanel(forceOpen) {
      const panel = document.getElementById('memo-add-tag-panel');
      if (!panel) return;
      const shouldShow = typeof forceOpen === 'boolean' ? forceOpen : panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !shouldShow);
      if (shouldShow) {
        isCustomEmojiDeleteMode = false;
        document.getElementById('memo-new-tag-emoji').value = '';
        document.getElementById('memo-new-tag-label').value = '';
        renderCustomMemoEmojiList();
        syncPickedMemoEmojiPreview();
        document.getElementById('memo-new-tag-label').focus();
      }
    }

    function confirmAddCustomTag() {
      const emoji = (document.getElementById('memo-new-tag-emoji')?.value || '').trim();
      const label = (document.getElementById('memo-new-tag-label')?.value || '').trim();
      if (!emoji && !label) { showToast('아이콘(이모티콘) 또는 태그 이름 중 하나 이상을 입력해 주세요!', true); return; }
      const rec = getCurrentTripRecord();
      if (!rec) return;
      const { tags } = ensureFamilyMemoData(rec);
      const newTag = { id: 'tag_' + Date.now(), emoji, label };
      tags.push(newTag);
      upsertTrip(rec);
      selectedMemoTagIds.push(newTag.id);
      toggleAddTagPanel(false);
      renderFamilyMemoTab();
      showToast(`🏷️ '${formatTagDisplay(newTag)}' 태그가 추가되었습니다!`);
    }

    function deleteCustomTag(tagId) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureFamilyMemoData(rec);
      rec.memoTags = rec.memoTags.filter(t => t.id !== tagId);
      rec.memos.forEach(m => { m.tagIds = (m.tagIds || []).filter(id => id !== tagId); });
      selectedMemoTagIds = selectedMemoTagIds.filter(id => id !== tagId);
      if (memoFilterTagId === tagId) memoFilterTagId = 'ALL';
      upsertTrip(rec);
      renderFamilyMemoTab();
      showToast('태그를 삭제했습니다.');
    }

    function setMemoFilter(tagId) { memoFilterTagId = tagId; renderFamilyMemoTab(); }

    function saveFamilyMemo() {
      const inp = document.getElementById('family-memo-input');
      const text = (inp?.value || '').trim();
      if (!text) { showToast('메모 내용을 입력해 주세요!', true); inp?.focus(); return; }
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureFamilyMemoData(rec);

      if (editingMemoId) {
        const target = rec.memos.find(m => m.id === editingMemoId);
        if (target) { target.text = text; target.tagIds = [...selectedMemoTagIds]; target.createdAt = formatMemoTimestamp(new Date()); target.edited = true; }
        editingMemoId = null;
        showToast('✅ 메모가 수정되었습니다!');
      } else {
        rec.memos.unshift({ id: 'memo_' + Date.now(), text, tagIds: [...selectedMemoTagIds], createdAt: formatMemoTimestamp(new Date()), edited: false });
        showToast('💾 메모가 저장되었습니다!');
      }

      upsertTrip(rec);
      inp.value = '';
      selectedMemoTagIds = [];
      document.getElementById('memo-edit-banner').classList.add('hidden');
      document.getElementById('family-memo-cancel-btn').classList.add('hidden');
      document.getElementById('family-memo-save-btn').textContent = '💾 메모 저장';
      renderFamilyMemoTab();
    }

    function editFamilyMemo(memoId) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureFamilyMemoData(rec);
      const target = rec.memos.find(m => m.id === memoId);
      if (!target) return;

      editingMemoId = memoId;
      selectedMemoTagIds = [...(target.tagIds || [])];
      const inp = document.getElementById('family-memo-input');
      inp.value = target.text;
      document.getElementById('memo-edit-banner').classList.remove('hidden');
      document.getElementById('family-memo-cancel-btn').classList.remove('hidden');
      document.getElementById('family-memo-save-btn').textContent = '💾 수정 저장';
      renderFamilyMemoTab();
      inp.focus();
      inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function cancelEditFamilyMemo() {
      editingMemoId = null;
      selectedMemoTagIds = [];
      document.getElementById('family-memo-input').value = '';
      document.getElementById('memo-edit-banner').classList.add('hidden');
      document.getElementById('family-memo-cancel-btn').classList.add('hidden');
      document.getElementById('family-memo-save-btn').textContent = '💾 메모 저장';
      renderFamilyMemoTab();
    }

    function deleteFamilyMemo(memoId) {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      ensureFamilyMemoData(rec);
      rec.memos = rec.memos.filter(m => m.id !== memoId);
      if (editingMemoId === memoId) cancelEditFamilyMemo();
      upsertTrip(rec);
      renderFamilyMemoTab();
      showToast('메모를 삭제했습니다.');
    }

    // Gzip 압축 + 초단축 클라우드 공유 링크
    async function compressStringToBase64Url(str) {
      if (typeof CompressionStream !== 'undefined') {
        try {
          const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
          const buf = await new Response(stream).arrayBuffer();
          return 'gz_' + bytesToBase64Url(new Uint8Array(buf));
        } catch (e) {}
      }
      return bytesToBase64Url(new TextEncoder().encode(str));
    }

    async function decompressBase64UrlToString(encoded) {
      if (encoded.startsWith('gz_')) {
        const bytes = base64UrlToBytes(encoded.slice(3));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return await new Response(stream).text();
      }
      return new TextDecoder().decode(base64UrlToBytes(encoded));
    }

    async function uploadCompressedSharePayload(compressedStr) {
      try {
        const fd = new URLSearchParams();
        fd.append('content', compressedStr);
        fd.append('expiry_days', '365');
        const res = await fetch('https://dpaste.com/api/v2/', { method: 'POST', body: fd });
        if (res.ok) {
          const loc = (await res.text()).trim();
          const m = loc.match(/dpaste\.com\/([A-Za-z0-9]+)/);
          if (m && m[1]) return 'dp_' + m[1];
        }
      } catch (e) {}

      try {
        const res2 = await fetch('https://paste.rs/', { method: 'POST', body: compressedStr });
        if (res2.ok) {
          const loc2 = (await res2.text()).trim();
          const m2 = loc2.match(/paste\.rs\/([A-Za-z0-9]+)/);
          if (m2 && m2[1]) return 'pr_' + m2[1];
        }
      } catch (e) {}

      return null;
    }

    async function fetchCompressedSharePayload(token) {
      if (token.startsWith('dp_')) {
        const id = token.slice(3);
        const res = await fetch(`https://dpaste.com/${encodeURIComponent(id)}.txt`);
        if (res.ok) return (await res.text()).trim();
      } else if (token.startsWith('pr_')) {
        const id = token.slice(3);
        const res = await fetch(`https://paste.rs/${encodeURIComponent(id)}`);
        if (res.ok) return (await res.text()).trim();
      }
      return null;
    }

    async function shareCurrentTripSnapshotLegacy() {
      const rec = getCurrentTripRecord();
      if (!rec) return;
      showToast('⏳ 짧은 공유 링크를 생성하고 있습니다...');
      try {
        const jsonStr = JSON.stringify(rec);
        const encoded = await compressStringToBase64Url(jsonStr);
        const baseUrl = window.location.href.split('#')[0];

        const shortToken = await uploadCompressedSharePayload(encoded);
        if (shortToken) {
          const shortUrl = `${baseUrl}#t=${shortToken}`;
          copyTextValue(shortUrl, '🔗 짧은 가족 공유 링크가 복사되었습니다! (가이드북 전체 포함)');
          return;
        }

        const fallbackUrl = `${baseUrl}#share=${encoded}`;
        copyTextValue(fallbackUrl, '🔗 압축된 가족 공유 링크가 복사되었습니다! (가이드북 전체 포함)');
      } catch (e) {
        showToast('공유 링크 생성 중 오류가 발생했습니다.', true);
      }
    }

    async function loadSharedTripFromToken(token) {
      showToast('⏳ 공유받은 여행 가이드북을 불러오는 중...');
      try {
        const compressedStr = await fetchCompressedSharePayload(token);
        if (!compressedStr) throw new Error('저장된 여행 데이터를 찾을 수 없습니다.');
        await loadSharedTripFromHash(compressedStr);
      } catch (e) {
        console.error('단축 링크 로드 실패:', e);
        showToast('공유 링크가 만료되었거나 불러오지 못했습니다. 새 공유 링크를 요청해 주세요.', true);
      }
    }

    async function loadSharedTripFromHash(encoded) {
      try {
        const decodedText = await decompressBase64UrlToString(encoded);
        let rec = null;
        try { rec = JSON.parse(decodedText); }
        catch (parseErr) { rec = extractJsonFromText(decodedText); }
        if (!rec || !rec.data) throw new Error('유효한 여행 데이터가 아닙니다.');
        rec.id = rec.id || ('shared_' + Date.now());
        upsertTrip(rec);
        currentTripId = rec.id;
        currentTripData = rec.data;
        renderGuidebookView();
        showToast('📥 공유받은 여행 가이드북을 열었습니다!');
      } catch (e) {
        console.error('공유 링크 로드 실패:', e);
        showToast('공유 링크 일부가 잘렸습니다. 새 짧은 공유 링크로 다시 받아주세요.', true);
      }
    }

    // Family live sync: public Firebase web configuration (not an AI or administrator secret).
