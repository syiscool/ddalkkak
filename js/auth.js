    // =========================================================================
    // 0. Cloudflare Workers API 중계 설정 (여기에 본인 주소를 입력하면 HTML에 API 키가 전혀 들어가지 않습니다)
    // =========================================================================
    const YEOGI_PROXY_CONFIG = {
      workerUrl: 'https://yeogi-api-proxy.ssenggoo.workers.dev',
      googleClientId: '940196607997-qiv9uoh3ebhl78o5rpfek23sku8enip6.apps.googleusercontent.com'
    };
    const PROXY_SENTINEL = '__YEOGI_PROXY__';
    const PROXY_LOCAL_URL_KEY = 'yeogi.proxyUrl.v1';
    const PROXY_LOCAL_GID_KEY = 'yeogi.proxyGoogleClientId.v1';
    const PROXY_AUTH_STORAGE_KEY = 'yeogi.googleAuth.v1';
    const PAID_GROUNDING_KINDS = new Set(['dining', 'hubs', 'items']);

    let proxyStatus = {
      loaded: false,
      isAdmin: false,
      requireGoogleLogin: false,
      paidUsed: 0,
      paidLimit: 0,
      paidRemaining: 999999,
      paidExhausted: false,
      userUsed: 0,
      userLimit: 0,
      enrolledUsers: 0,
      maxUsers: 50,
      month: '',
      hasPlacesKey: false,
      hasKakaoKey: false,
      hasTourApiKey: false,
      hasDomesticDb: false,
      hasDb: false,
      hasSessionSecret: false,
      sessionTtlDays: 7,
      placesUsed: 0,
      placesLimit: 4500,
      placesRemaining: 4500,
      placesExhausted: false,
      userPlacesUsed: 0,
      userPlacesLimit: 60,
      fallbackToFree: false
    };
    let gisInitializedClientId = '';

    function getProxyWorkerUrl() {
      const cfg = String(YEOGI_PROXY_CONFIG.workerUrl || '').trim();
      const local = String(localStorage.getItem(PROXY_LOCAL_URL_KEY) || '').trim();
      return (cfg || local).replace(/\/+$/, '');
    }

    function getProxyGoogleClientId() {
      const cfg = String(YEOGI_PROXY_CONFIG.googleClientId || '').trim();
      const local = String(localStorage.getItem(PROXY_LOCAL_GID_KEY) || '').trim();
      return cfg || local;
    }

    function isAdminUser() {
      return !!proxyStatus.isAdmin && !!getValidGoogleAuthToken();
    }

    function isProxyMode() {
      return !!getProxyWorkerUrl();
    }

    const PROXY_GUEST_PREFIX = '__YEOGI_GUEST__:';

    function isProxyKey(key) {
      return key === PROXY_SENTINEL;
    }

    function isProxyGuestKey(key) {
      return typeof key === 'string' && key.startsWith(PROXY_GUEST_PREFIX);
    }

    function unwrapProxyGuestToken(key) {
      return isProxyGuestKey(key) ? key.slice(PROXY_GUEST_PREFIX.length) : '';
    }

    function decodeJwtPayloadSafe(jwt) {
      try {
        const part = String(jwt || '').split('.')[1];
        if (!part) return null;
        const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
        const bin = atob(b64.padEnd(b64.length + (4 - b64.length % 4) % 4, '='));
        const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
        return JSON.parse(new TextDecoder('utf-8').decode(bytes));
      } catch { return null; }
    }

    let inMemoryGoogleAuth = null;
    let gsiPollTimer = null;

    function isInAppBrowser() {
      const ua = navigator.userAgent || '';
      return /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|BAND\/|DaumApps|everytimeApp/i.test(ua);
    }

    function openInExternalBrowser() {
      const url = location.href;
      const ua = navigator.userAgent || '';
      if (/KAKAOTALK/i.test(ua)) {
        location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
        return;
      }
      if (/Android/i.test(ua)) {
        const stripped = url.replace(/^https?:\/\//i, '');
        location.href = `intent://${stripped}#Intent;scheme=https;package=com.android.chrome;end`;
        return;
      }
      copyTextValue(url, '주소가 복사되었습니다! Safari 또는 Chrome 주소창에 붙여넣어 열어 주세요.');
    }

    let changingLibrary=false, expiryTimer;
    function reloadLibrary(){
      if(changingLibrary)return;
      changingLibrary=true;
      document.body.hidden=true;
      document.body.style.display='none';
      location.reload();
    }
    function armExpiry(auth){
      clearTimeout(expiryTimer);
      if(!auth)return;
      expiryTimer=setTimeout(()=>{
        const valid=getStoredGoogleAuth();
        if(valid)armExpiry(valid);else reloadLibrary();
      },Math.min(2147483000,Math.max(100,auth.exp*1000-Date.now()-29900)));
    }
    function getStoredGoogleAuth() {
      if (inMemoryGoogleAuth && inMemoryGoogleAuth.exp * 1000 > Date.now() + 30000) {
        return inMemoryGoogleAuth;
      }
      try {
        const raw = localStorage.getItem(PROXY_AUTH_STORAGE_KEY);
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (!obj || !obj.token || !obj.exp) return null;
        if (obj.exp * 1000 <= Date.now() + 30000) {
          clearStoredGoogleAuth();
          return null;
        }
        inMemoryGoogleAuth = obj;
        return obj;
      } catch { return null; }
    }

    function persistStoredAuthObject(auth) {
      if (!auth || !auth.token || !auth.email || !auth.exp) return null;
      inMemoryGoogleAuth = auth;
      const serialized = JSON.stringify(auth);
      try { sessionStorage.removeItem(PROXY_AUTH_STORAGE_KEY); } catch {}
      try { localStorage.setItem(PROXY_AUTH_STORAGE_KEY, serialized); } catch {}
      return auth;
    }

    function setStoredGoogleAuth(idToken) {
      const payload = decodeJwtPayloadSafe(idToken);
      if (!payload || !payload.email || !payload.exp) return null;
      return persistStoredAuthObject({
        token: idToken,
        email: String(payload.email).toLowerCase(),
        name: String(payload.name || payload.email.split('@')[0]),
        exp: Number(payload.exp),
        isSession: false
      });
    }

    function setStoredSessionAuth({ token, email, name, exp, ttlDays }) {
      if (!token || !email || !exp) return null;
      return persistStoredAuthObject({
        token: String(token),
        email: String(email).toLowerCase(),
        name: String(name || String(email).split('@')[0]),
        exp: Number(exp),
        isSession: true,
        ttlDays: Number(ttlDays || 7)
      });
    }

    function formatSessionExpiry(expSec) {
      if (!expSec) return '';
      const d = new Date(Number(expSec) * 1000);
      if (Number.isNaN(d.getTime())) return '';
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${d.getFullYear()}-${mm}-${dd} ${hh}:${mi}`;
    }

    async function exchangeGoogleIdTokenForSession(idToken) {
      const base = getProxyWorkerUrl();
      if (!base || !idToken) return { ok: true, isSession: false };
      try {
        const res = await fetch(base + '/api/auth/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + idToken
          },
          body: '{}',
          cache: 'no-store'
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            code: data?.error?.code || 'AUTH_ERROR',
            message: data?.error?.message || '구글 로그인 확인에 실패했습니다.'
          };
        }
        if (data?.ok && data?.enabled && data?.token && data?.user?.email && data?.exp) {
          const auth = setStoredSessionAuth({
            token: data.token,
            email: data.user.email,
            name: data.user.name,
            exp: data.exp,
            ttlDays: data.ttlDays || 7
          });
          return { ok: true, isSession: true, ttlDays: data.ttlDays || 7, auth };
        }
        return { ok: true, isSession: false };
      } catch (e) {
        console.warn('[Yeogi] Session exchange fallback to Google ID token:', e);
        return { ok: true, isSession: false };
      }
    }

    function clearStoredGoogleAuth() {
      clearTimeout(expiryTimer);
      if(inMemoryGoogleAuth?.email)queueMicrotask(reloadLibrary);
      inMemoryGoogleAuth = null;
      try { sessionStorage.removeItem(PROXY_AUTH_STORAGE_KEY); } catch {}
      try { localStorage.removeItem(PROXY_AUTH_STORAGE_KEY); } catch {}
    }

    function getValidGoogleAuthToken() {
      return getStoredGoogleAuth()?.token || '';
    }

    function needsGoogleLoginForProxy() {
      if (!isProxyMode()) return false;
      const required = !!getProxyGoogleClientId() || !!proxyStatus.requireGoogleLogin;
      return required && !getValidGoogleAuthToken();
    }

    function applyProxyMeta(meta) {
      if (!meta || typeof meta !== 'object') return;
      if (typeof meta.requireGoogleLogin === 'boolean') proxyStatus.requireGoogleLogin = meta.requireGoogleLogin;
      if (typeof meta.paidUsed === 'number') proxyStatus.paidUsed = meta.paidUsed;
      if (typeof meta.paidLimit === 'number') proxyStatus.paidLimit = meta.paidLimit;
      if (typeof meta.paidRemaining === 'number') proxyStatus.paidRemaining = meta.paidRemaining;
      if (typeof meta.paidExhausted === 'boolean') proxyStatus.paidExhausted = meta.paidExhausted;
      if (typeof meta.userUsed === 'number') proxyStatus.userUsed = meta.userUsed;
      if (typeof meta.userLimit === 'number') proxyStatus.userLimit = meta.userLimit;
      if (typeof meta.enrolledUsers === 'number') proxyStatus.enrolledUsers = meta.enrolledUsers;
      if (typeof meta.maxUsers === 'number') proxyStatus.maxUsers = meta.maxUsers;
      if (typeof meta.month === 'string') proxyStatus.month = meta.month;
      if (typeof meta.hasPlacesKey === 'boolean') proxyStatus.hasPlacesKey = meta.hasPlacesKey;
      if (typeof meta.hasKakaoKey === 'boolean') proxyStatus.hasKakaoKey = meta.hasKakaoKey;
      if (typeof meta.hasTourApiKey === 'boolean') proxyStatus.hasTourApiKey = meta.hasTourApiKey;
      if (typeof meta.hasDomesticDb === 'boolean') proxyStatus.hasDomesticDb = meta.hasDomesticDb;
      if (typeof meta.hasDb === 'boolean') proxyStatus.hasDb = meta.hasDb;
      if (typeof meta.hasSessionSecret === 'boolean') proxyStatus.hasSessionSecret = meta.hasSessionSecret;
      if (typeof meta.sessionTtlDays === 'number') proxyStatus.sessionTtlDays = meta.sessionTtlDays;
      if (typeof meta.placesUsed === 'number') proxyStatus.placesUsed = meta.placesUsed;
      if (typeof meta.placesLimit === 'number') proxyStatus.placesLimit = meta.placesLimit;
      if (typeof meta.placesRemaining === 'number') proxyStatus.placesRemaining = meta.placesRemaining;
      if (typeof meta.placesExhausted === 'boolean') proxyStatus.placesExhausted = meta.placesExhausted;
      if (typeof meta.userPlacesUsed === 'number') proxyStatus.userPlacesUsed = meta.userPlacesUsed;
      if (typeof meta.userPlacesLimit === 'number') proxyStatus.userPlacesLimit = meta.userPlacesLimit;
      if (typeof meta.fallbackToFree === 'boolean') proxyStatus.fallbackToFree = meta.fallbackToFree;
      else if(meta.placesExhausted===false)proxyStatus.fallbackToFree=false;
      proxyStatus.loaded = true;
      paintProxyUi();
    }

    async function refreshProxyStatus() {
      const base = getProxyWorkerUrl();
      if (!base) { paintProxyUi(); return null; }
      try {
        const token = getValidGoogleAuthToken();
        const res = await fetch(base + '/status', {
          method: 'GET',
          headers: token ? { Authorization: 'Bearer ' + token } : {},
          cache: 'no-store'
        });
        if (!res.ok) return null;
        const data = await res.json();
        const isAdminNow=!!(token&&token===getValidGoogleAuthToken()&&data.isAdmin===true&&data.user?.email===accountName());
        proxyStatus.isAdmin=isAdminNow;
        if(isAdminNow)document.getElementById('admin82').hidden=false;
        else hideAdmin82();
        if(typeof syncWizardSampleControls==='function')syncWizardSampleControls();
        if (data?.quota) {
          applyProxyMeta({ requireGoogleLogin: !!data.requireGoogleLogin, hasPlacesKey: !!data.hasPlacesKey, hasKakaoKey: !!data.hasKakaoKey, hasTourApiKey: !!data.hasTourApiKey, hasDomesticDb: !!data.hasDomesticDb, hasDb: !!data.hasDb, hasSessionSecret: !!data.hasSessionSecret, sessionTtlDays: typeof data.sessionTtlDays === 'number' ? data.sessionTtlDays : 7, ...data.quota });
        }
        return data;
      } catch { return null; }
    }

    function domesticDbLabel() {
      if (proxyStatus.hasKakaoKey && proxyStatus.hasTourApiKey) return '카카오맵·한국관광공사';
      if (proxyStatus.hasKakaoKey) return '카카오맵';
      if (proxyStatus.hasTourApiKey) return '한국관광공사';
      return '';
    }

    function paintProxyUi() {
      if(!getValidGoogleAuthToken())hideAdmin82();
      const active = isProxyMode();
      const auth = getStoredGoogleAuth();
      const needLoginUi = active && (!!getProxyGoogleClientId() || !!proxyStatus.requireGoogleLogin);
      const authBtn = document.getElementById('proxy-auth-btn');
      if (authBtn) {
        authBtn.hidden = !needLoginUi;
        if (needLoginUi) {
          authBtn.innerHTML = auth
            ? `<span aria-hidden="true">👤</span><span class="nav-auth-name">${escapeHtml(auth.name)}</span>`
            : `<span aria-hidden="true">G</span><span class="nav-auth-long">구글 로그인</span><span class="nav-auth-short">로그인</span>`;
          authBtn.title = auth ? `${auth.email} (눌러서 계정·한도 확인)` : '구글 계정으로 로그인';
          authBtn.setAttribute('aria-label', auth ? `${auth.name} 계정 정보` : '구글 계정으로 로그인');
        }
      }

      const bar = document.getElementById('proxyQuotaBar');
      const txt = document.getElementById('proxyQuotaText');
      if (bar && txt) {
        if (!active) {
          bar.hidden = true;
        } else if (needLoginUi && !auth) {
          bar.hidden = false;
          bar.classList.remove('is-exhausted');
          txt.innerHTML = '☁️ <b>구글 로그인</b> 후 AI로 가이드북을 만들 수 있어요. <button type="button" onclick="openGoogleLoginDialog()" class="underline font-bold ml-1 cursor-pointer">로그인하기</button>';
        } else if (proxyStatus.loaded && !proxyStatus.hasPlacesKey && proxyStatus.hasDomesticDb) {
          bar.hidden = false;
          bar.classList.remove('is-exhausted');
          txt.textContent = `✨ 국내 장소는 ${domesticDbLabel()}에서 무료로 확인해요.` + (auth ? ` · ${auth.name}님` : '');
        } else if (proxyStatus.loaded && !proxyStatus.hasPlacesKey) {
          bar.hidden = false;
          bar.classList.remove('is-exhausted');
          txt.innerHTML = '지도 확인 없이 AI가 장소를 추천해요.';
        } else if (proxyStatus.placesExhausted || proxyStatus.paidExhausted || proxyStatus.fallbackToFree) {
          bar.hidden = false;
          bar.classList.add('is-exhausted');
          const domExtra = proxyStatus.hasDomesticDb ? ` · 🇰🇷 국내 ${domesticDbLabel()} 검증은 무료 이용 가능` : '';
          txt.innerHTML = `ℹ️ 새 해외 장소 검색이 제한돼요. 저장된 정보와 AI 추천을 활용해요.${escapeHtml(domExtra)} · <button type="button" onclick="openApiModal()" class="underline font-bold cursor-pointer">내 API 키 등록</button>`;
        } else if (proxyStatus.loaded) {
          bar.hidden = false;
          bar.classList.remove('is-exhausted');
          const uLimit = proxyStatus.userPlacesLimit || proxyStatus.userLimit || 0;
          const uUsed = proxyStatus.userPlacesUsed || proxyStatus.userUsed || 0;
          const gLimit = proxyStatus.placesLimit || proxyStatus.paidLimit || 4500;
          const gUsed = proxyStatus.placesUsed || proxyStatus.paidUsed || 0;
          const hasUserLimit = uLimit > 0;
          const remain = hasUserLimit ? Math.max(0, uLimit - uUsed) : Math.max(0, gLimit - gUsed);
          const total = hasUserLimit ? uLimit : gLimit;
          const domTag = proxyStatus.hasDomesticDb ? ` · 🇰🇷 국내 ${domesticDbLabel()} 무료 검증` : '';
          txt.textContent = `✨ 남은 해외 장소 확인 크레딧 ${remain}/${total}${domTag}` + (auth ? ` · ${auth.name}님` : '');
        } else {
          bar.hidden = true;
        }
      }

      const noteEl = document.getElementById('home-storage-note');
      if (noteEl) {
        if (active && proxyStatus.hasDb && auth) {
          noteEl.innerHTML = `다른 기기에서도 <b>${escapeHtml(auth.email)}</b> 계정으로 로그인하면 저장한 여행을 볼 수 있어요.`;
        } else if (active && proxyStatus.hasDb) {
          noteEl.textContent = '같은 구글 계정으로 로그인하면 다른 기기에서도 여행을 볼 수 있어요. 로그인하지 않으면 이 브라우저에만 저장돼요.';
        } else {
          noteEl.textContent = '다른 사람과 함께 보려면 가이드북을 열고 [가이드북 공유]를 눌러 주세요.';
        }
      }
      if (typeof paintGuideAccess === 'function' && currentTripId) paintGuideAccess();
      if (typeof updateStep1AiStatusBadge === 'function') updateStep1AiStatusBadge();
    }

    async function handleGoogleCredentialResponse(response) {
      const cred = response?.credential;
      if (!cred) {
        showToast('구글 로그인 응답을 받지 못했습니다.', true);
        return;
      }
      let auth = setStoredGoogleAuth(cred);
      if (!auth) {
        showToast('구글 로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.', true);
        return;
      }
      const statusEl = document.getElementById('glogin-status');
      if (statusEl) statusEl.textContent = '로그인하고 있어요…';

      let sessionNote = '';
      if (isProxyMode()) {
        const ex = await exchangeGoogleIdTokenForSession(cred);
        if (!ex.ok) {
          clearStoredGoogleAuth();
          paintProxyUi();
          if (statusEl) statusEl.textContent = ex.message || '접근이 허용되지 않은 계정입니다.';
          showToast(ex.message || '로그인에 실패했습니다.', true);
          return;
        }
        if (ex.isSession && ex.auth) {
          auth = ex.auth;
          sessionNote = ` (${ex.ttlDays || 7}일간 로그인 유지)`;
        }
      }

      if(accountName()!==activeLibrary){
        if(!legacyOpen&&!activeLibrary&&!getSavedTrips().length&&!currentTripId&&!working){
          activeLibrary=accountName();
          renderSavedTripsHome();
        }else{reloadLibrary();return;}
      }
      armExpiry(auth);
      if (statusEl) statusEl.textContent = '';
      paintProxyUi();
      refreshProxyStatus().then(() => {
        if (document.getElementById('google-login-dialog')?.open) renderGoogleLoginDialogContent();
        if (proxyStatus.hasDb) void syncTripsWithCloud({ promptUploadLocal: true, silent: false });
      });
      closeGoogleLoginDialog();
      showToast(`✅ ${auth.name}님으로 로그인되었습니다!${sessionNote}`);
    }

    function renderGoogleLoginDialogContent() {
      const auth = getStoredGoogleAuth();
      const userBox = document.getElementById('glogin-user-box');
      const btnHost = document.getElementById('glogin-btn-host');
      const logoutBtn = document.getElementById('glogin-logout-btn');
      const statusEl = document.getElementById('glogin-status');
      const clientId = getProxyGoogleClientId();

      if (userBox) userBox.hidden = !auth;
      if (logoutBtn) logoutBtn.hidden = !auth;
      if (auth) {
        const nameEl = document.getElementById('glogin-user-name');
        const emailEl = document.getElementById('glogin-user-email');
        const sEl = document.getElementById('glogin-session-line');
        const qEl = document.getElementById('glogin-quota-line');
        if (nameEl) nameEl.textContent = auth.name;
        if (emailEl) emailEl.textContent = auth.email;
        if (sEl) {
          const expStr = formatSessionExpiry(auth.exp);
          const isLong = !!auth.isSession || String(auth.token || '').startsWith('ys1.');
          sEl.textContent = isLong
            ? `🔐 ${auth.ttlDays || proxyStatus.sessionTtlDays || 7}일간 로그인 유지 (~${expStr})`
            : `⏱️ 1시간 기본 로그인 (~${expStr})`;
        }
        if (qEl) {
          const uLimit = proxyStatus.userPlacesLimit || proxyStatus.userLimit || 0;
          const uUsed = proxyStatus.userPlacesUsed || proxyStatus.userUsed || 0;
          if (!proxyStatus.hasPlacesKey) {
            qEl.textContent = '로그인 완료 · 무료 기본 모드 이용 가능';
          } else if (uLimit > 0) {
            qEl.textContent = (proxyStatus.placesExhausted || uUsed >= uLimit)
              ? `새 해외 장소 검색 제한 (${uUsed}/${uLimit}크레딧 · 무료 기본 모드 전환)`
              : `이번 달 내 해외 장소 확인 잔여량: ${Math.max(0, uLimit - uUsed)}/${uLimit}크레딧`;
          } else {
            qEl.textContent = `이번 달 전체 해외 장소 확인 잔여량: ${Math.max(0, proxyStatus.placesLimit - proxyStatus.placesUsed)}/${proxyStatus.placesLimit}크레딧`;
          }
        }
      }

      const inAppEl = document.getElementById('glogin-inapp-warn');
      const retryBtn = document.getElementById('glogin-retry-btn');
      const inApp = !auth && isInAppBrowser();
      if (inAppEl) inAppEl.hidden = !inApp;
      if (retryBtn) retryBtn.hidden = true;

      if (btnHost) {
        btnHost.innerHTML = '';
        if (!auth) {
          if (!clientId) {
            if (statusEl) statusEl.textContent = 'Google OAuth 클라이언트 ID가 설정되지 않았습니다. 관리자에게 문의하세요.';
          } else if (typeof google !== 'undefined' && google.accounts?.id) {
            if (statusEl) statusEl.textContent = inApp ? '위 버튼으로 Safari/Chrome에서 열면 바로 로그인할 수 있어요.' : '';
            try {
              if (gisInitializedClientId !== clientId) {
                google.accounts.id.initialize({
                  client_id: clientId,
                  callback: handleGoogleCredentialResponse,
                  auto_select: false,
                  ux_mode: 'popup',
                  itp_support: true
                });
                gisInitializedClientId = clientId;
              }
              const btnWidth = Math.min(280, Math.max(220, (btnHost.clientWidth || 260) - 8));
              google.accounts.id.renderButton(btnHost, {
                theme: 'outline',
                size: 'large',
                shape: 'pill',
                text: 'signin_with',
                locale: 'ko',
                width: btnWidth
              });
            } catch (e) {
              if (statusEl) statusEl.textContent = '구글 로그인 버튼 표시에 실패했습니다. 아래 다시 불러오기를 누르거나 Chrome/Safari에서 열어 주세요.';
              if (retryBtn) retryBtn.hidden = false;
            }
          } else {
            if (statusEl) statusEl.textContent = '구글 로그인 스크립트를 불러오는 중입니다… 잠시만 기다려 주세요.';
            if (retryBtn) retryBtn.hidden = false;
            scheduleGsiDialogRetry();
          }
        }
      }
    }

    function onGsiScriptLoaded() {
      if (gsiPollTimer) { clearInterval(gsiPollTimer); gsiPollTimer = null; }
      const dlg = document.getElementById('google-login-dialog');
      if (dlg?.open) renderGoogleLoginDialogContent();
    }

    function scheduleGsiDialogRetry() {
      if (gsiPollTimer) return;
      let tries = 0;
      gsiPollTimer = setInterval(() => {
        tries++;
        const dlg = document.getElementById('google-login-dialog');
        if (!dlg?.open) { clearInterval(gsiPollTimer); gsiPollTimer = null; return; }
        if (typeof google !== 'undefined' && google.accounts?.id) {
          clearInterval(gsiPollTimer); gsiPollTimer = null;
          renderGoogleLoginDialogContent();
        } else if (tries >= 20) {
          clearInterval(gsiPollTimer); gsiPollTimer = null;
          const st = document.getElementById('glogin-status');
          if (st) st.textContent = '구글 로그인 스크립트가 차단되었거나 지연되고 있어요. 광고 차단기를 끄거나 Chrome/Safari에서 열어 주세요.';
        }
      }, 300);
    }

    function retryLoadGsiAndRender() {
      if (typeof google !== 'undefined' && google.accounts?.id) {
        renderGoogleLoginDialogContent();
        return;
      }
      const st = document.getElementById('glogin-status');
      if (st) st.textContent = '구글 로그인 스크립트를 다시 불러오는 중입니다…';
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = onGsiScriptLoaded;
      s.onerror = () => {
        if (st) st.textContent = '네트워크 또는 브라우저 설정으로 구글 로그인을 불러오지 못했습니다. Chrome/Safari에서 열어 주세요.';
      };
      document.head.appendChild(s);
    }

    function openGoogleLoginDialog() {
      const dlg = document.getElementById('google-login-dialog');
      if (!dlg) return;
      // 모바일 브라우저에서 숨겨진 <dialog> 안에 GIS iframe이 0px로 렌더되는 문제를 막기 위해 먼저 showModal() 호출 후 렌더
      if (!dlg.open) dlg.showModal();
      requestAnimationFrame(() => renderGoogleLoginDialogContent());
    }

    function closeGoogleLoginDialog() {
      if (gsiPollTimer) { clearInterval(gsiPollTimer); gsiPollTimer = null; }
      const dlg = document.getElementById('google-login-dialog');
      if (dlg?.open) dlg.close();
    }

    function signOutGoogleProxy() {
      clearStoredGoogleAuth();
      if (typeof google !== 'undefined' && google.accounts?.id) {
        try { google.accounts.id.disableAutoSelect(); } catch {}
      }
      reloadLibrary();
    }

    async function ensureProxyReadyForAction(actionType = 'guide', tripMode = '') {
      if (!isProxyMode()) return true;
      if (!getValidGoogleAuthToken() && (getSavedApiKeys().gemini || '').trim()) return true;
      if (needsGoogleLoginForProxy()) {
        openGoogleLoginDialog();
        showToast('먼저 구글 계정으로 로그인해 주세요.', true);
        return false;
      }
      if (!proxyStatus.loaded) await refreshProxyStatus();
      if (tripMode === 'domestic' && proxyStatus.hasDomesticDb) {
        return true;
      }
      if ((proxyStatus.placesExhausted || proxyStatus.paidExhausted) && (actionType === 'guide' || actionType === 'place')) {
        proxyStatus.fallbackToFree = true;
        showToast('저장된 장소와 AI 추천을 활용해요. 방문 전 위치와 영업시간을 확인해 주세요.');
      }
      return true;
    }

    function saveLocalProxyOverride() {
      const u = (document.getElementById('api-proxy-url-input')?.value || '').trim().replace(/\/+$/, '');
      const g = (document.getElementById('api-proxy-gid-input')?.value || '').trim();
      if (u && !/^https:\/\/[^\s]+$/i.test(u)) {
        showToast('Cloudflare Worker 주소는 https:// 로 시작해야 합니다.', true);
        return;
      }
      if (u) localStorage.setItem(PROXY_LOCAL_URL_KEY, u);
      else localStorage.removeItem(PROXY_LOCAL_URL_KEY);
      if (g) localStorage.setItem(PROXY_LOCAL_GID_KEY, g);
      else localStorage.removeItem(PROXY_LOCAL_GID_KEY);
      gisInitializedClientId = '';
      paintProxyUi();
      refreshProxyStatus().then(data => {
        if (data?.ok) showToast('✅ Cloudflare 중계 서버 연결을 확인했습니다!');
        else if (u) showToast('중계 서버 주소를 저장했지만 상태 응답을 받지 못했습니다. 주소를 확인해 주세요.', true);
      });
    }

    function clearLocalProxyOverride() {
      localStorage.removeItem(PROXY_LOCAL_URL_KEY);
      localStorage.removeItem(PROXY_LOCAL_GID_KEY);
      const uEl = document.getElementById('api-proxy-url-input');
      const gEl = document.getElementById('api-proxy-gid-input');
      if (uEl) uEl.value = YEOGI_PROXY_CONFIG.workerUrl || '';
      if (gEl) gEl.value = YEOGI_PROXY_CONFIG.googleClientId || '';
      paintProxyUi();
      showToast('브라우저 테스트용 중계 주소 설정을 해제했습니다.');
    }

    function normalizeGroundKey(text) {
      return String(text || '').toLowerCase().normalize('NFKC').replace(/[^0-9a-z가-힣一-龥ぁ-んァ-ン]/g, '');
    }

    const GROUND_STOP_TOKENS = new Set([
      'cafe', 'coffee', 'restaurant', 'bar', 'shop', 'store', 'kitchen', 'bakery', 'hotel', 'ryokan', 'station',
      'ramen', 'sushi', 'udon', 'izakaya', 'bistro', 'diner', 'grill', 'house', 'room', 'lounge', 'pub', 'tea',
      'japan', 'fukuoka', 'yufuin', 'beppu', 'hakata', 'tenjin', 'osaka', 'tokyo', 'kyoto', 'sapporo', 'okinawa',
      'main', 'branch', 'honten', 'ekimae', 'the', 'and', 'de', 'du', 'la', 'le',
      '카페', '커피', '식당', '맛집', '레스토랑', '베이커리', '디저트', '라멘', '스시', '우동', '이자카야',
      '본점', '지점', '역', '점', '유후인', '후쿠오카', '하카타', '텐진', '벳푸', '일본', '호텔', '료칸'
    ]);

    function tokenizeGroundWords(text) {
      return String(text || '')
        .toLowerCase()
        .normalize('NFKC')
        .split(/[^0-9a-z가-힣一-龥ぁ-んァ-ン]+/)
        .map(w => w.trim())
        .filter(w => w.length >= 2 && !GROUND_STOP_TOKENS.has(w));
    }

    function hasNonLatinScript(s) {
      return /[가-힣一-龥ぁ-んァ-ン]/.test(s);
    }

    function matchPlaceToMapsChunk(place, mapsChunks) {
      if (!place || !Array.isArray(mapsChunks) || !mapsChunks.length) return null;
      const rawCands = [
        place.localName,
        place.name,
        place.commonKo,
        place.englishName,
        [place.localName, place.branch].filter(Boolean).join(' '),
        [place.name, place.branch].filter(Boolean).join(' ')
      ].filter(Boolean);
      const candKeys = [...new Set(rawCands.map(normalizeGroundKey).filter(k => k.length >= 2))];
      const candTokens = [...new Set(rawCands.flatMap(tokenizeGroundWords))];
      if (!candKeys.length) return null;

      let best = null;
      let bestScore = 0;
      for (const ch of mapsChunks) {
        const m = ch?.maps;
        if (!m || !m.uri || !/^https:\/\//i.test(m.uri)) continue;
        const tKey = normalizeGroundKey(m.title);
        if (!tKey || tKey.length < 2) continue;
        for (const ck of candKeys) {
          let score = 0;
          const minSub = (hasNonLatinScript(ck) || hasNonLatinScript(tKey)) ? 2 : 4;
          if (ck === tKey) score = 100;
          else if (tKey.includes(ck) && ck.length >= minSub) score = 74 + Math.min(20, ck.length);
          else if (ck.includes(tKey) && tKey.length >= minSub) score = 66 + Math.min(20, tKey.length);
          if (score > bestScore) { bestScore = score; best = m; }
        }
        if (bestScore < 70 && candTokens.length) {
          const titleTokens = tokenizeGroundWords(m.title);
          if (titleTokens.length) {
            const titleSet = new Set(titleTokens);
            const shared = candTokens.filter(t => titleSet.has(t));
            const strongHit = shared.some(t => t.length >= (hasNonLatinScript(t) ? 2 : 5));
            const ratio = shared.length / Math.max(1, Math.min(candTokens.length, titleTokens.length));
            if (strongHit && ratio >= 0.5) {
              const tokScore = 62 + Math.min(18, shared.length * 8);
              if (tokScore > bestScore) { bestScore = tokScore; best = m; }
            }
          }
        }
      }
      return bestScore >= 62 ? best : null;
    }

    function applyMapsGroundingToPlaceList(list, mapsChunks, strictDrop = false) {
      if (!Array.isArray(list) || !mapsChunks.length) return { list: Array.isArray(list) ? list : [], dropped: 0 };
      const kept = [];
      let dropped = 0;
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const matched = matchPlaceToMapsChunk(item, mapsChunks);
        if (matched) {
          item.groundedMapsUri = matched.uri;
          item.groundedMapsTitle = String(matched.title || '').slice(0, 140);
          item.groundedMapsPlaceId = String(matched.placeId || '').slice(0, 160);
          item.groundedVerified = true;
          kept.push(item);
        } else if (strictDrop) {
          dropped++;
        } else {
          kept.push(item);
        }
      }
      if (strictDrop) {
        list.length = 0;
        list.push(...kept);
      }
      return { list: kept, dropped };
    }

    function enrichResultWithGrounding(obj, groundingChunks, kind, mode = 'international') {
      if (!obj || typeof obj !== 'object' || !Array.isArray(groundingChunks) || !groundingChunks.length) return obj;
      const mapsChunks = groundingChunks.filter(c => c?.maps?.uri && /^https:\/\//i.test(c.maps.uri));
      if (!mapsChunks.length) return obj;
      // 해외 장소 추천은 Google Maps 그라운딩 결과에 실제로 매칭된 장소만 남겨 환각 장소를 제거합니다.
      const strictDrop = mode !== 'domestic';
      let totalDropped = 0;
      if (kind === 'dining' && Array.isArray(obj.items)) {
        for (const row of obj.items) {
          if (Array.isArray(row?.food)) totalDropped += applyMapsGroundingToPlaceList(row.food, mapsChunks, strictDrop).dropped;
          if (Array.isArray(row?.cafe)) totalDropped += applyMapsGroundingToPlaceList(row.cafe, mapsChunks, strictDrop).dropped;
        }
      } else if (kind === 'hubs' && Array.isArray(obj.hubPlacesData)) {
        for (const hub of obj.hubPlacesData) {
          if (hub?.categories && typeof hub.categories === 'object') {
            for (const list of Object.values(hub.categories)) {
              if (Array.isArray(list)) totalDropped += applyMapsGroundingToPlaceList(list, mapsChunks, strictDrop).dropped;
            }
          }
        }
      } else if (kind === 'items' && Array.isArray(obj.items)) {
        totalDropped += applyMapsGroundingToPlaceList(obj.items, mapsChunks, strictDrop).dropped;
      }
      if (totalDropped > 0) console.info('[Yeogi] Google Maps 미검증 장소 제거:', totalDropped);
      return obj;
    }

    async function verifyUnmatchedPlacesViaProxy(obj, kind, mode = 'international') {
      if (!isProxyMode() || !proxyStatus.hasPlacesKey || mode === 'domestic' || !obj || typeof obj !== 'object') return obj;
      const lists = [];
      if (kind === 'dining' && Array.isArray(obj.items)) {
        for (const row of obj.items) {
          if (Array.isArray(row?.food)) lists.push(row.food);
          if (Array.isArray(row?.cafe)) lists.push(row.cafe);
        }
      } else if (kind === 'hubs' && Array.isArray(obj.hubPlacesData)) {
        for (const hub of obj.hubPlacesData) {
          if (hub?.categories && typeof hub.categories === 'object') {
            for (const list of Object.values(hub.categories)) if (Array.isArray(list)) lists.push(list);
          }
        }
      } else if (kind === 'items' && Array.isArray(obj.items)) {
        lists.push(obj.items);
      }

      const toVerify = [];
      const refMap = new Map();
      lists.forEach((list, li) => {
        list.forEach((item, ii) => {
          if (!item || typeof item !== 'object' || item.groundedVerified) return;
          const key = `p_${li}_${ii}`;
          const query = [item.localName || item.name, item.localArea || item.areaKo].filter(Boolean).join(' ').trim();
          if (!query) return;
          toVerify.push({ key, query });
          refMap.set(key, { list, item });
        });
      });
      if (!toVerify.length) return obj;

      try {
        const token = getValidGoogleAuthToken();
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = 'Bearer ' + token;
        const res = await fetch(getProxyWorkerUrl() + '/api/verify-places', {
          method: 'POST',
          headers,
          body: JSON.stringify({ places: toVerify.slice(0, 12) })
        });
        if (!res.ok) return obj;
        const data = await res.json().catch(() => null);
        if (!data?.enabled || !data?.results) return obj;

        const dropItems = new Set();
        for (const [key, v] of Object.entries(data.results)) {
          const ref = refMap.get(key);
          if (!ref) continue;
          const item = ref.item;
          if (!v || !v.exists || !v.operational) {
            dropItems.add(item);
            continue;
          }
          const matched = matchPlaceToMapsChunk(item, [{ maps: { title: v.displayName, uri: v.googleMapsUri || 'https://maps.google.com/', placeId: v.id } }]);
          if (!matched) {
            dropItems.add(item);
            continue;
          }
          if (v.googleMapsUri && /^https:\/\//i.test(v.googleMapsUri)) {
            item.groundedMapsUri = v.googleMapsUri;
            item.groundedMapsTitle = String(v.displayName || item.name).slice(0, 140);
            item.groundedMapsPlaceId = String(v.id || '').slice(0, 160);
            item.groundedVerified = true;
          }
          if (typeof v.rating === 'number' && v.rating >= 1 && v.rating <= 5) item.rating = v.rating;
          if (typeof v.userRatingCount === 'number' && v.userRatingCount > 0) item.reviewCount = v.userRatingCount;
        }
        if (dropItems.size > 0) {
          for (const list of lists) {
            for (let idx = list.length - 1; idx >= 0; idx--) {
              if (dropItems.has(list[idx])) list.splice(idx, 1);
            }
          }
          console.info('[Yeogi] Google Places API 미존재/폐업 장소 제거:', dropItems.size);
        }
      } catch {}
      return obj;
    }

    async function runWithConcurrency(items, concurrency, workerFn, shouldStop = null) {
      const results = new Array(items.length);
      let cursor = 0;
      const limit = Math.max(1, Math.min(concurrency, items.length));
      await Promise.all(Array.from({ length: limit }, async () => {
        while (cursor < items.length) {
          if (shouldStop && shouldStop()) break;
          const idx = cursor++;
          results[idx] = await workerFn(items[idx], idx);
        }
      }));
      return results;
    }

    // =========================================================================
    // 0b. 해외 DB 우선 추천 엔진 (Google Places Text Search Pro + 무료 Gemini 선별)
    // =========================================================================
    const PLACES_CAT_SEARCH_HINT = {
      food: '인기 맛집 식당',
      cafe: '인기 카페 디저트 베이커리',
      bar: '이자카야 바 펍 야경',
      shopping: '쇼핑 기념품 마트 드럭스토어',
      nature: '관광 명소 자연 공원 전망',
      activity: '체험 액티비티 테마파크 온천',
      indoor: '박물관 미술관 실내 전시'
    };
