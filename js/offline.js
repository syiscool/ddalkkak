function buildOfflineGuideHtml(rec) {
  const data = rec.data || {};
  const meta = data.tripMeta || {};
  const isDomestic = rec.mode === 'domestic' || data.planInput?.mode === 'domestic' || /KRW|원/.test(meta.currency || '');
  const title = String(meta.title || '맞춤 여행 가이드북').trim();
  const wishSet = new Set(Array.isArray(rec.wishlist) ? rec.wishlist : []);
  const savedAt = formatMemoTimestamp(new Date());

  const days = Array.isArray(data.timelineDays) ? data.timelineDays : [];
  const hubs = typeof visibleHubs === 'function' ? visibleHubs(data) : (Array.isArray(data.hubPlacesData) ? data.hubPlacesData : []);
  const allCats = typeof allPlaceCategories === 'function' ? allPlaceCategories(data) : PLACE_CATEGORIES;
  const bookings = Array.isArray(rec.bookings) ? rec.bookings : [];
  const res = data.reservations || {};
  const transportTips = Array.isArray(res.transportSummary) ? res.transportSummary : [];
  const budgetTips = Array.isArray(res.budgetSummary) ? res.budgetSummary : [];
  const phrases = !isDomestic && Array.isArray(data.phrases) ? data.phrases : [];
  const checklist = Array.isArray(data.checklistData) ? data.checklistData : [];
  const checkedList = Array.isArray(rec.checkedItems) ? rec.checkedItems : [];
  const memos = Array.isArray(rec.memos) ? rec.memos : [];
  const memoTags = Array.isArray(rec.memoTags) && rec.memoTags.length ? rec.memoTags : DEFAULT_MEMO_TAGS;
  const tagMap = new Map(memoTags.map(t => [t.id, t]));
  const st = rec.settlement && typeof rec.settlement === 'object' ? rec.settlement : null;
  const stSummary = st && ((st.members || []).length || (st.expenses || []).length) && typeof calcSettlementSummary === 'function'
    ? calcSettlementSummary(st)
    : null;

  const navLinks = [
    days.length ? '<a href="#sec-timeline">일정</a>' : '',
    hubs.length ? '<a href="#sec-places">가볼만한 곳</a>' : '',
    (bookings.length || transportTips.length || budgetTips.length) ? '<a href="#sec-bookings">예약·팁</a>' : '',
    phrases.length ? '<a href="#sec-phrases">현지 회화</a>' : '',
    checklist.length ? '<a href="#sec-checklist">준비물</a>' : '',
    memos.length ? '<a href="#sec-memo">메모</a>' : '',
    stSummary ? '<a href="#sec-settlement">경비 정산</a>' : ''
  ].filter(Boolean).join('');

  const dayChips = days.map((d, idx) =>
    `<a class="daypill" href="#day-${idx + 1}">Day ${escapeHtml(d.day || idx + 1)}${d.dateLabel ? ' · ' + escapeHtml(d.dateLabel) : ''}</a>`
  ).join('');

  const timelineHtml = days.map((d, idx) => {
    const stops = (d.mapStops || []).map(s => s?.name).filter(Boolean);
    const eventsHtml = (d.events || []).map(ev => {
      const tr = ev.transit && (ev.transit.mode || ev.transit.route || ev.transit.duration || ev.transit.tip) ? ev.transit : null;
      const tips = Array.isArray(ev.tips) ? ev.tips.filter(Boolean) : [];
      const places = Array.isArray(ev.places) ? ev.places : [];
      return `<article class="ev">
        <div class="ev-head">
          ${ev.time ? `<span class="ev-time">${escapeHtml(ev.time)}</span>` : ''}
          ${ev.badge ? `<span class="ev-badge">${escapeHtml(ev.badge)}</span>` : ''}
          <h4 class="ev-title">${escapeHtml(ev.title || '일정')}</h4>
        </div>
        ${ev.desc ? `<p class="ev-desc">${escapeHtml(ev.desc)}</p>` : ''}
        ${tr ? `<div class="ev-transit"><strong>이동${tr.mode ? ' · ' + escapeHtml(tr.mode) : ''}${tr.duration ? ' (' + escapeHtml(tr.duration) + ')' : ''}</strong>${tr.route ? `<div>${escapeHtml(tr.route)}</div>` : ''}${tr.tip ? `<div class="muted">※ ${escapeHtml(tr.tip)}</div>` : ''}</div>` : ''}
        ${tips.length ? `<ul class="ev-tips">${tips.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : ''}
        ${places.length ? `<div class="pgrid">${places.map(pl => buildOfflinePlaceCardHtml(pl, placeType(pl, ev), isDomestic, wishSet)).join('')}</div>` : ''}
      </article>`;
    }).join('');
    return `<details class="box" id="day-${idx + 1}" open>
      <summary class="box-sum">
        <span class="sum-title">Day ${escapeHtml(d.day || idx + 1)}${d.dateLabel ? ' (' + escapeHtml(d.dateLabel) + ')' : ''}</span>
        <span class="sum-sub">${escapeHtml(d.themeTitle || '')}</span>
      </summary>
      <div class="box-body">
        ${stops.length ? `<div class="route-line">🗺️ 동선: ${stops.map(s => escapeHtml(s)).join(' → ')}</div>` : ''}
        ${eventsHtml || '<p class="muted">등록된 일정이 없습니다.</p>'}
      </div>
    </details>`;
  }).join('');

  const hubsHtml = hubs.map(h => {
    const catBlocks = allCats.map(c => {
      const items = Array.isArray(h.categories?.[c.key]) ? h.categories[c.key] : [];
      if (!items.length) return '';
      return `<div class="cat-block">
        <h4 class="cat-title">${escapeHtml(c.icon || '📍')} ${escapeHtml(c.label)} (${items.length})</h4>
        <div class="pgrid">${items.map(it => buildOfflinePlaceCardHtml(it, c.key, isDomestic, wishSet)).join('')}</div>
      </div>`;
    }).filter(Boolean).join('');
    if (!catBlocks) return '';
    return `<details class="box" open>
      <summary class="box-sum">
        <span class="sum-title">${escapeHtml(h.icon || '📍')} ${escapeHtml(h.hubName || '거점')}</span>
        <span class="sum-sub">${escapeHtml(h.basePoint && h.basePoint !== h.hubName ? h.basePoint : '')}</span>
      </summary>
      <div class="box-body">${catBlocks}</div>
    </details>`;
  }).filter(Boolean).join('');

  const bookingsHtml = bookings.map(b => {
    const bm = BOOKING_CATEGORY_META[b.category] || BOOKING_CATEGORY_META.etc;
    const href = safeOfflineHref(b.url);
    return `<div class="card">
      <div class="ptop"><span class="chip">${escapeHtml(bm.icon)} ${escapeHtml(bm.label)}</span>${b.datetime ? `<span class="subchip">${escapeHtml(b.datetime)}</span>` : ''}</div>
      <div class="pname">${escapeHtml(b.title || '예약')}</div>
      ${b.bookingCode ? `<div class="codebox">예약번호: <strong>${escapeHtml(b.bookingCode)}</strong></div>` : ''}
      ${b.detail ? `<p class="pdesc pre">${escapeHtml(b.detail)}</p>` : ''}
      ${b.aiTip ? `<div class="ptip">💡 ${escapeHtml(b.aiTip)}</div>` : ''}
      ${href ? `<div class="plinks"><a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">예약 링크 (온라인) ↗</a></div>` : ''}
    </div>`;
  }).join('');

  const phrasesHtml = phrases.map(ph => `<div class="card phrase-card">
    <div class="phrase-ko">${escapeHtml(ph.ko || '')}</div>
    <div class="phrase-local">${escapeHtml(ph.local || '')}</div>
    ${ph.pron ? `<div class="phrase-pron">발음: ${escapeHtml(ph.pron)}</div>` : ''}
  </div>`).join('');

  let chkTotal = 0, chkDone = 0;
  const checklistHtml = checklist.map((g, gIdx) => {
    const items = Array.isArray(g.items) ? g.items : [];
    const rows = items.map(item => {
      const keys = checklistItemKeys(g, gIdx, item);
      const isDone = checkedList.includes(keys.stable) || checkedList.includes(keys.legacy);
      chkTotal++;
      if (isDone) chkDone++;
      return `<li class="chk-row${isDone ? ' done' : ''}"><span>${isDone ? '☑' : '☐'}</span><span>${escapeHtml(item)}</span></li>`;
    }).join('');
    return `<div class="card">
      <div class="pname">🎒 ${escapeHtml(g.category || '준비물')} (${items.length})</div>
      <ul class="chk-list">${rows || '<li class="muted">항목 없음</li>'}</ul>
    </div>`;
  }).join('');

  const memosHtml = memos.map(m => {
    const badges = (m.tagIds || []).map(tid => {
      const t = tagMap.get(tid);
      return t ? `<span class="chip">${escapeHtml(formatTagDisplay(t))}</span>` : '';
    }).filter(Boolean).join('');
    return `<div class="card">
      ${badges ? `<div class="ptop">${badges}</div>` : ''}
      <div class="pdesc pre">${escapeHtml(m.text || '')}</div>
      ${m.createdAt ? `<div class="muted small">🕒 ${escapeHtml(m.createdAt)}${m.edited ? ' (수정됨)' : ''}</div>` : ''}
    </div>`;
  }).join('');

  let settlementHtml = '';
  if (stSummary) {
    const localCode = String(st.localCurrency || 'KRW').toUpperCase();
    const memberMap = new Map((st.members || []).map(m => [m.id, m.name]));
    const subParts = [];
    if (stSummary.totalLocal > 0 && localCode !== 'KRW') subParts.push(`${stSummary.totalLocal.toLocaleString()} ${localCode}`);
    if (stSummary.totalUsd > 0) subParts.push(`${stSummary.totalUsd.toLocaleString()} USD`);

    const balRows = (stSummary.balances || []).map(b =>
      `<div class="card"><strong>${escapeHtml(b.member.name)}</strong><div class="small muted">낸 돈 ${formatKrw(b.paid)} · 부담 ${formatKrw(b.owed)}</div><div class="small ${b.net >= 0 ? 'pos' : 'neg'}">${b.net >= 0 ? '+' + formatKrw(b.net) + ' 받기' : formatKrw(b.net) + ' 보내기'}</div></div>`
    ).join('');
    const trRows = (stSummary.transfers || []).map(tr =>
      `<li><strong>${escapeHtml(tr.from.name)}</strong> → <strong>${escapeHtml(tr.to.name)}</strong> : <strong class="accent">${formatKrw(tr.amount)}</strong></li>`
    ).join('');
    const expRows = (st.expenses || []).map(ex => {
      const krw = calcExpenseKrw(ex, st);
      const payer = memberMap.get(ex.payerId) || '미지정';
      const sub = ex.currency === 'LOCAL' ? `${Number(ex.amount).toLocaleString()} ${localCode}` : (ex.currency === 'USD' ? `${Number(ex.amount).toLocaleString()} USD` : '');
      return `<div class="exp-row"><div><strong>${escapeHtml(ex.title || '')}</strong><div class="small muted">결제: ${escapeHtml(payer)}${ex.date ? ' · ' + escapeHtml(ex.date) : ''}</div></div><div class="exp-amt"><strong>${formatKrw(krw)}</strong>${sub ? `<div class="small muted">${escapeHtml(sub)}</div>` : ''}</div></div>`;
    }).join('');

    settlementHtml = `<section class="sec" id="sec-settlement">
      <h2 class="sec-title">💸 여행 경비 정산</h2>
      <div class="card total-card">
        <div class="small muted">총 여행 경비 (저장 시점 환율 기준)</div>
        <div class="total-amt">${formatKrw(stSummary.totalKrw)}</div>
        ${subParts.length ? `<div class="small muted">외화 지출: ${escapeHtml(subParts.join(' · '))}</div>` : ''}
      </div>
      ${balRows ? `<div class="bgrid">${balRows}</div>` : ''}
      ${trRows ? `<div class="card"><div class="pname">최소 송금 정산</div><ul class="ev-tips">${trRows}</ul></div>` : ''}
      ${expRows ? `<div class="card"><div class="pname">지출 내역 (${(st.expenses || []).length}건)</div><div class="exp-list">${expRows}</div></div>` : ''}
    </section>`;
  }

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} — 오프라인 보관본</title>
<style>
  :root{--bg:#F8F7FC;--ink:#262139;--accent:#634291;--accent-soft:#EFE8FF;--line:#E3DEED;--muted:#655E75;--card:#FFFFFF;--ok:#246F50;--warn-bg:#FFFBEB;--warn-line:#F59E0B;--warn-ink:#92400E;}
  *{box-sizing:border-box;}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;font-size:15px;line-height:1.65;word-break:keep-all;}
  .wrap{max-width:860px;margin:0 auto;padding:16px 14px 56px;}
  .banner{background:var(--warn-bg);border:1.5px solid var(--warn-line);color:var(--warn-ink);border-radius:14px;padding:12px 14px;margin-bottom:14px;font-size:13px;line-height:1.55;}
  .banner strong{display:block;font-size:14px;margin-bottom:2px;}
  .hero{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin-bottom:14px;}
  .kicker{font-size:12.5px;font-weight:700;color:var(--accent);margin-bottom:4px;}
  h1{margin:0 0 8px;font-size:23px;line-height:1.35;letter-spacing:-0.02em;}
  .hmeta{font-size:13.5px;color:var(--muted);display:flex;flex-wrap:wrap;gap:6px 14px;}
  .nav{position:sticky;top:0;z-index:10;background:rgba(248,247,252,.96);border-bottom:1px solid var(--line);padding:8px 0;margin:0 0 16px;display:flex;flex-wrap:wrap;gap:6px;}
  .nav a{text-decoration:none;background:var(--card);border:1px solid var(--line);color:var(--ink);font-size:13px;font-weight:700;padding:6px 11px;border-radius:9px;}
  .nav a:hover{border-color:var(--accent);color:var(--accent);}
  .daybar{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;}
  .daypill{text-decoration:none;background:var(--accent-soft);color:var(--accent);font-size:12.5px;font-weight:700;padding:5px 10px;border-radius:8px;}
  .sec{margin-top:24px;}
  .sec-title{font-size:19px;font-weight:800;margin:0 0 12px;padding-left:10px;border-left:4px solid var(--accent);}
  details.box{background:var(--card);border:1px solid var(--line);border-radius:16px;margin-bottom:12px;overflow:hidden;}
  summary.box-sum{list-style:none;cursor:pointer;padding:14px 16px;background:var(--accent-soft);display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px;}
  summary.box-sum::-webkit-details-marker{display:none;}
  .sum-title{font-size:16px;font-weight:800;color:var(--ink);}
  .sum-sub{font-size:13px;font-weight:600;color:var(--accent);}
  .box-body{padding:14px 16px;display:grid;gap:12px;}
  .route-line{font-size:13px;color:var(--muted);background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px 11px;}
  .ev{border:1px solid var(--line);border-radius:13px;padding:13px 14px;background:#fff;display:grid;gap:8px;}
  .ev-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}
  .ev-time{font-size:12.5px;font-weight:800;background:var(--ink);color:#fff;padding:2px 8px;border-radius:6px;}
  .ev-badge{font-size:12px;font-weight:700;background:var(--accent-soft);color:var(--accent);padding:2px 8px;border-radius:6px;}
  .ev-title{margin:0;font-size:16px;font-weight:800;}
  .ev-desc,.pdesc{margin:0;font-size:14px;color:#3B3650;}
  .pre{white-space:pre-wrap;}
  .ev-transit{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:9px 11px;font-size:13px;}
  .ev-tips{margin:0;padding-left:18px;font-size:13px;color:var(--muted);}
  .ev-tips li+li{margin-top:4px;}
  .pgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:4px;}
  .bgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px;}
  .pcard,.card{border:1px solid var(--line);border-radius:13px;padding:12px 13px;background:var(--bg);display:grid;gap:6px;align-content:start;}
  .card{background:var(--card);margin-bottom:10px;}
  .pcard.wished{border:2px solid var(--accent);background:#FAF5FF;}
  .ptop{display:flex;flex-wrap:wrap;align-items:center;gap:5px;}
  .chip{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--accent-soft);color:var(--accent);}
  .subchip{font-size:11.5px;font-weight:600;padding:2px 7px;border-radius:6px;background:#fff;border:1px solid var(--line);color:var(--muted);}
  .wish{font-size:11.5px;font-weight:800;color:#fff;background:var(--accent);padding:2px 7px;border-radius:999px;}
  .pname{font-size:15px;font-weight:800;color:var(--ink);}
  .plocal{font-size:12.5px;font-weight:500;color:var(--muted);}
  .pmeta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12.5px;color:var(--muted);}
  .ptip{font-size:12.5px;color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:9px;padding:7px 9px;}
  .plinks a{display:inline-block;font-size:12.5px;font-weight:700;color:var(--accent);text-decoration:none;border:1px solid var(--line);background:#fff;padding:5px 10px;border-radius:8px;}
  .cat-block{display:grid;gap:8px;}
  .cat-title{margin:0;font-size:14.5px;font-weight:800;color:var(--accent);}
  .codebox{font-size:13px;background:var(--bg);border:1px dashed var(--accent);border-radius:8px;padding:6px 10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;}
  .phrase-card{gap:4px;}
  .phrase-ko{font-size:13px;font-weight:700;color:var(--accent);}
  .phrase-local{font-size:21px;font-weight:800;color:var(--ink);line-height:1.35;}
  .phrase-pron{font-size:13px;color:var(--muted);}
  .chk-list{list-style:none;margin:4px 0 0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;}
  .chk-row{display:flex;gap:6px;font-size:13.5px;padding:6px 8px;border-radius:8px;background:var(--bg);}
  .chk-row.done{color:var(--muted);text-decoration:line-through;}
  .total-card{background:var(--ink);color:#fff;}
  .total-card .muted{color:rgba(255,255,255,.78);}
  .total-amt{font-size:24px;font-weight:800;margin-top:2px;}
  .exp-list{display:grid;gap:8px;}
  .exp-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:8px;border-top:1px solid var(--line);}
  .exp-row:first-child{padding-top:0;border-top:0;}
  .exp-amt{text-align:right;white-space:nowrap;}
  .muted{color:var(--muted);}
  .small{font-size:12.5px;}
  .accent{color:var(--accent);}
  .pos{color:var(--ok);font-weight:700;}
  .neg{color:#B33332;font-weight:700;}
  footer{margin-top:32px;text-align:center;font-size:12px;color:var(--muted);padding-top:14px;border-top:1px solid var(--line);}
  @media(max-width:640px){.pgrid,.bgrid,.chk-list{grid-template-columns:1fr;}}
  @media print{.nav,.daybar{display:none!important;}body{background:#fff;}details.box,.ev,.card,.pcard{break-inside:avoid;}}
</style>
</head>
<body>
<div class="wrap">
  <div class="banner">
    <strong>✈️ 오프라인 열람 전용 보관본 (저장 시각: ${escapeHtml(savedAt)})</strong>
    이 파일은 인터넷 없이도 비행기·지하철에서 볼 수 있도록 저장한 <b>읽기 전용 보관본</b>입니다. <b>실시간 수정·동기화가 되지 않으므로</b> 일정이나 메모가 바뀌면 온라인에서 여행딸깍 웹앱을 열어 다시 저장해 주세요.
  </div>

  <header class="hero">
    <div class="kicker">${escapeHtml(meta.countryFlag || (isDomestic ? '🇰🇷' : '✈️'))} ${isDomestic ? '국내 여행' : '국외 여행'} 가이드북</div>
    <h1>${escapeHtml(title)}</h1>
    <div class="hmeta">
      ${meta.dateRange ? `<span>📅 ${escapeHtml(meta.dateRange)}</span>` : ''}
      ${meta.travelers ? `<span>👥 ${escapeHtml(meta.travelers)}</span>` : ''}
      ${meta.currency ? `<span>💱 ${escapeHtml(meta.currency)}</span>` : ''}
      ${wishSet.size ? `<span>★ 찜한 곳 ${wishSet.size}개</span>` : ''}
    </div>
  </header>

  <nav class="nav" aria-label="바로가기">${navLinks}</nav>

  ${days.length ? `<section class="sec" id="sec-timeline">
    <h2 class="sec-title">🗓️ 날짜별 일정</h2>
    <div class="daybar">${dayChips}</div>
    ${timelineHtml}
  </section>` : ''}

  ${hubsHtml ? `<section class="sec" id="sec-places">
    <h2 class="sec-title">📍 여행지별 가볼만한 곳</h2>
    ${hubsHtml}
  </section>` : ''}

  ${(bookingsHtml || transportTips.length || budgetTips.length) ? `<section class="sec" id="sec-bookings">
    <h2 class="sec-title">🎫 예약 · 교통 · 예산</h2>
    ${bookingsHtml}
    ${transportTips.length ? `<div class="card"><div class="pname">🚆 현지 교통 · 패스 핵심 팁</div><ul class="ev-tips">${transportTips.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul></div>` : ''}
    ${budgetTips.length ? `<div class="card"><div class="pname">💰 예상 경비 · 결제 가이드</div><ul class="ev-tips">${budgetTips.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul></div>` : ''}
  </section>` : ''}

  ${phrasesHtml ? `<section class="sec" id="sec-phrases">
    <h2 class="sec-title">🗣️ 실전 현지 회화</h2>
    <div class="pgrid">${phrasesHtml}</div>
  </section>` : ''}

  ${checklistHtml ? `<section class="sec" id="sec-checklist">
    <h2 class="sec-title">✅ 여행 준비물 체크리스트 (${chkDone} / ${chkTotal})</h2>
    ${checklistHtml}
  </section>` : ''}

  ${memosHtml ? `<section class="sec" id="sec-memo">
    <h2 class="sec-title">📝 메모 (${memos.length}개)</h2>
    ${memosHtml}
  </section>` : ''}

  ${settlementHtml}

  <footer>여행딸깍 오프라인 보관본 · 저장 시각 ${escapeHtml(savedAt)} · 실시간 수정 및 동기화 미지원</footer>
</div>
</body>
</html>`;
}

async function exportOfflineGuideHtml(id = null) {
  if (working || liveSharing) return;
  const targetId = id ?? currentTripId;
  const rec = isSampleTripId(targetId) ? samplePreviewRecord : getSavedTrips().find(t => t.id === targetId);
  if (!rec) return showToast('저장할 가이드북을 찾을 수 없어요.', true);

  const action = await wizardQuestion(
    '오프라인용 HTML로 저장할까요?',
    '비행기·지하철처럼 인터넷 연결이 안 되는 곳에서도 기기의 파일 앱으로 열어 일정·가볼만한 곳·예약·현지 회화·준비물·메모·정산 내역을 볼 수 있습니다.\n\n⚠️ 안내: 저장된 오프라인 HTML 파일은 현재 시점의 읽기 전용 보관본이므로 실시간 수정·동기화가 되지 않습니다. 내용이 바뀌면 온라인에서 다시 저장해 주세요.',
    [['save', '오프라인 HTML 저장', true], ['cancel', '취소']]
  );
  if (action !== 'save') return;

  try {
    const html = buildOfflineGuideHtml(rec);
    const rawTitle = String(rec.data?.tripMeta?.title || '여행딸깍_가이드북').trim();
    const safeTitle = rawTitle.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || '여행딸깍_가이드북';
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const filename = `${safeTitle}_오프라인_${stamp}.html`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('📥 오프라인용 HTML 파일을 저장했어요! (읽기 전용 · 실시간 수정 불가)');
  } catch (e) {
    showToast('오프라인 HTML 저장에 실패했어요: ' + wizardError(e), true);
  }
}


    function openSavedTrip(id) {
      samplePreviewRecord = null;
      const rec = getSavedTrips().find(t => t.id === id);
      if (!rec) return;
      currentTripId = rec.id;
      currentTripData = rec.data;
      renderGuidebookView();
      void restoreGuideAccess(rec.id);
    }

    async function deleteSavedTrip(id) {
      if(deletingTrips.has(id))return;
      if(activeLibrary&&!canUseCloudSync()){
        showToast('클라우드 연결을 확인한 뒤 다시 삭제해 주세요. 기기 사본은 유지했어요.',true);return;
      }
      const rooms=liveRead(LIVE_ROOMS),q=liveRead(LIVE_QUEUE),cloudOn=canUseCloudSync(),role=guideShareRole(id);
      const msg=role!=='owner'
        ?'공유받은 가이드북을 내 목록에서 삭제할까요? 다른 참여자의 공유방에는 영향을 주지 않습니다.'
        :(rooms[id]
          ?(cloudOn?'내 구글 계정과 이 브라우저에서 여행을 삭제합니다. 공유방 자체를 닫으려면 가이드북 안의 [실시간 공유 해제]를 먼저 이용해 주세요. 계속할까요?':'이 브라우저에서 여행을 삭제합니다. 계속할까요?')
          :(cloudOn?'내 구글 계정(클라우드)과 이 브라우저에서 가이드북을 삭제할까요?':'이 브라우저에 저장된 가이드북을 삭제할까요? 삭제 후에는 복구할 수 없어요.'));
      if(!confirm(msg))return;
      if(cloudOn){
        deletingTrips.add(id);deletionRevision++;
        const hadPending=cloudPushTimers.has(id);
        clearTimeout(cloudPushTimers.get(id));cloudPushTimers.delete(id);
        try{
          await tripWrites.get(id);
          if(!await cloudDeleteTrip(id)){
            const local=getSavedTrips().find(t=>t.id===id);
            if(local&&hadPending)scheduleCloudPushTrip(local);
            showToast('서버 삭제를 확인하지 못해 기기 사본을 유지했어요. 연결 확인 후 다시 시도해 주세요.',true);return;
          }
        }finally{deletingTrips.delete(id)}
        Object.assign(rooms,liveRead(LIVE_ROOMS));Object.assign(q,liveRead(LIVE_QUEUE));
      }
      if(liveSession?.id===id)liveStop();delete rooms[id];delete q[id];forgetGuideAccess(id);liveWrite(LIVE_ROOMS,rooms);liveWrite(LIVE_QUEUE,q);
      saveAllTrips(getSavedTrips().filter(t => t.id !== id));mark82(id,null);

      renderSavedTripsHome();
      showToast('저장된 여행 가이드북을 삭제했습니다.');
    }

    // =========================================================================
    // 3. 6단계 위자드 제어
    // =========================================================================
const W=id=>document.getElementById('wiz-'+id), wizardOriginal=document.getElementById('wizard-modal').innerHTML;
let updating=null, working=false;
function wizardPanel(id,title,choices,body){
 return '<section class="choice"><b>'+title+'</b><div>'+choices.map((s,i)=>'<button type="button" onclick="choosePlan(\''+id+'\','+i+')">'+s+'</button>').join('')+'</div><div id="wiz-'+id+'-panel" class="space-y-3">'+body+'</div></section>'
}
function choosePlan(id,n){
 if(id==='stay'&&n===1)n=2; const panel=W(id+'-panel');panel.dataset.choice=n;panel.hidden=n!==(id==='stay'?2:1);
 [...panel.previousElementSibling.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===(id==='stay'&&n===2?1:n)));
}
function syncAirWrapPlacement(){
 const airWrap=W('air-wrap');if(!airWrap)return;
 const isDom=currentWizardMode==='domestic';
 const slot=W(isDom?'dom-air-slot':'intl-air-slot');
 if(slot&&airWrap.parentElement!==slot)slot.append(airWrap);
 const domSelected=getSelectedChipValues('wiz-dom-transport-chips');
 airWrap.hidden=isDom&&!domSelected.includes('국내선 항공');
 const titleEl=airWrap.querySelector('.choice > b');
 if(titleEl)titleEl.textContent=isDom?'✈️ 국내선 항공편을 예약하셨나요?':'항공편을 예약하셨나요?';
 renderFlightCards();
}
function tripStep(){
 const summary=document.getElementById('trip-recommend-summary');
 if(summary)summary.textContent=currentWizardMode==='domestic'?'국내 여행은 식당·카페·명소·체험·전시를 함께 추천해요. 국내 장소 검색에는 크레딧을 쓰지 않아요.':'국외 여행은 식당과 카페를 먼저 추천해요. 명소나 체험은 [장소]에서 추가로 추천받을 수 있어요. 추가 추천에는 크레딧이 사용돼요.';
 const storage=document.getElementById('trip-save-summary');
 if(storage)storage.textContent=canUseCloudSync()?'다른 기기에서도 같은 구글 계정으로 로그인하면 저장한 여행을 볼 수 있어요.':'현재 이 브라우저에 저장돼요. 브라우저 데이터를 지우면 여행이 사라질 수 있어요.';

 const s=currentWizardStep;
 W('step-title').textContent=(updating?'수정 · ':'')+WIZARD_TITLES[s-1];W('jump').value=s;W('jump').hidden=!updating;
 W('fast').hidden=s!==1||!!updating;W('review').hidden=!updating||s===6;
 W('prev-btn').style.display=s===1?'none':'';
 W('step-1').parentElement.scrollTop=0;
 W('period').textContent=W('start-date').value+' ~ '+W('end-date').value+' · 날짜를 비우면 여행 기간을 사용합니다.';
 W('rent-wrap').hidden=!getSelectedChipValues('wiz-'+(currentWizardMode==='domestic'?'dom':'intl')+'-transport-chips').includes('렌터카');
 syncAirWrapPlacement();
 paintDomesticTickets();
 paintRental();
 if(typeof syncWizardSampleControls==='function')syncWizardSampleControls();
}
