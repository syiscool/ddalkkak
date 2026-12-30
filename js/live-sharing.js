    const LIVE_CONFIG = 'yogi_live_config_v1', LIVE_ROOMS = 'yogi_live_rooms_v1', LIVE_QUEUE = 'yogi_live_queue_v1';
    const LIVE_PUBLIC = Object.freeze({apiKey:'AIzaSyCcqHpVJNeDNXeu703y4AyauDwMCihBfq0',authDomain:'tripguidemaker.firebaseapp.com',projectId:'tripguidemaker',databaseURL:'https://tripguidemaker-default-rtdb.firebaseio.com',storageBucket:'tripguidemaker.firebasestorage.app',messagingSenderId:'187235537527',appId:'1:187235537527:web:4992adefe5cdedf2db6c72'});
    const liveClients = new Map(), liveBusy = new Set();
    // Role invitations use the existing encrypted, short-lived invite format.
    // Browser-only roles are UX restrictions, not a server-side security boundary.
    // Store only a capability reference; decrypted AI key lives in memory, not travel data or global personal keys.
    const GUIDE_ACCESS_STORE='yeogi.guideAccess.v1',GUIDE_ACCESS_TYPE='guide-access-v1';
    const guideAccessCache=new Map(),guideAccessPending=new Map();
    function guideShareAccess(id){
      if(!id)return null;
      const a=liveRead(GUIDE_ACCESS_STORE)[id],room=liveRead(LIVE_ROOMS)[id];
      return a&&room&&a.room===room.room&&['user','editor'].includes(a.role)?a:null;
    }
    function guideShareRole(id){return guideShareAccess(id)?.role||'owner';}
    function shareRoleLabel(id){const role=guideShareAccess(id)?.role;return role==='user'?'사용자 권한':role==='editor'?'편집자 권한':'';}
    function canEditGuide(id=currentTripId){
      return guideShareRole(id)!=='user';
    }
    function mayEditGuide(id=currentTripId){
      const role=guideShareRole(id);
      if(role==='user'){
        showToast('사용자 권한에서는 일정·장소·예약을 수정할 수 없어요.',true);
        return false;
      }
      if(role==='editor'&&isProxyMode()&&needsGoogleLoginForProxy()){
        openGoogleLoginDialog();
        showToast('편집자 권한으로 수정하려면 먼저 구글 로그인을 해주세요.',true);
        return false;
      }
      return true;
    }
    function forgetGuideAccess(id){
      const grants=liveRead(GUIDE_ACCESS_STORE);delete grants[id];liveWrite(GUIDE_ACCESS_STORE,grants);guideAccessCache.delete(id);
    }
    function paintGuideAccess(){
      const box=document.getElementById('guide-access-status');if(!box)return;
      const id=currentTripId,role=guideShareRole(id),a=guideShareAccess(id),cache=guideAccessCache.get(id);
      document.getElementById('guide-view').dataset.shareRole=role;
      const title=document.getElementById('edit-header-title');
      if(title){title.disabled=role==='user';title.title=title.disabled?'사용자 권한 · 제목 수정 불가':'제목을 눌러 수정';}
      const leaveBtn=document.getElementById('live-leave-btn');
      if(leaveBtn)leaveBtn.classList.toggle('hidden',role!=='owner'||!liveRead(LIVE_ROOMS)[id]);
      if(!a){box.textContent='';return;}
      if(role==='editor'){
        box.textContent='편집자 권한 · '+(getValidGoogleAuthToken()?'구글 로그인됨 · 모든 편집 가능':'편집하려면 구글 로그인 필요');
        return;
      }
      const hasGuest=!!(a.guestToken||cache?.guestToken);
      const hasLegacyKey=!!(cache?.code===a.code&&cache.key);
      box.textContent='사용자 권한 · '+(Date.now()>=a.end?'공유 기간 종료 · 새 링크 필요':(hasGuest||hasLegacyKey||getSavedApiKeys().gemini||getValidGoogleAuthToken())?'찜·메모·준비물·정산·번역·영수증 가능':guideAccessPending.has(id)?'공유 연결 확인 중':'찜·메모·준비물·정산 가능');
    }
    async function readGuideAccessInvite(code){
      const i=await inviteInfo(code),path='yogiInvites/'+i.id,raw=await inviteCall(i,path);
      if(raw?.kind!=='trip'||!Number.isFinite(raw.created))throw Error('공유 초대를 찾을 수 없습니다.');
      const end=raw.created+90*DAY_MS;if(Date.now()>=end)throw Error('공유 링크 사용 기간(90일)이 끝났어요. 제작자에게 새 링크를 요청하세요.');
      const pack=await liveDecrypt(i,raw);
      if(pack.kind!=='trip'||pack.value?.type!==GUIDE_ACCESS_TYPE)throw Error('권한별 초대가 아닙니다.');
      return {value:pack.value,end};
    }
    function validRolePack(value){
      if(!value||value.type!==GUIDE_ACCESS_TYPE||!['user','editor'].includes(value.role)||!!value.rooms===!!value.bundleCode)throw Error('권한별 공유 정보가 올바르지 않습니다.');
      const hasLegacyKey=typeof value.key==='string'&&value.key.trim().length>0&&value.key.length<=512;
      const hasGuestToken=typeof value.guestToken==='string'&&value.guestToken.startsWith('yg1.')&&value.guestToken.length<=1024;
      const isProxyEditor=value.role==='editor'&&value.proxy===true;
      if(!hasLegacyKey&&!hasGuestToken&&!isProxyEditor)throw Error('권한별 공유 인증 정보가 올바르지 않습니다.');
      return value;
    }
    async function roleGuideTokens(value){
      validRolePack(value);
      if(value.rooms)return readGuideBundleTokens({type:BUNDLE_TYPE,rooms:value.rooms});
      const i=await inviteInfo(value.bundleCode),raw=await inviteCall(i,'yogiInvites/'+i.id);
      if(raw?.kind!=='trip'||!Number.isFinite(raw.created)||Date.now()>=raw.created+90*DAY_MS)throw Error('전체 공유 초대가 만료되었습니다.');
      const pack=await liveDecrypt(i,raw);if(pack.kind!=='trip')throw Error('전체 초대가 올바르지 않습니다.');
      return readGuideBundleTokens(pack.value);
    }
    function rememberGuideAccess(id,room,code,role,end,key='',guestToken=''){
      const grants=liveRead(GUIDE_ACCESS_STORE);
      grants[id]={room:room.room,code,role,end,...(guestToken?{guestToken}:{})};
      liveWrite(GUIDE_ACCESS_STORE,grants);
      guideAccessCache.set(id,{code,key:key||'',guestToken:guestToken||'',end,checked:Date.now()});
    }
    async function restoreGuideAccess(id,force=false){
      const a=guideShareAccess(id);if(!a)return {key:'',guestToken:''};
      const cached=guideAccessCache.get(id);
      if(Date.now()>=a.end){guideAccessCache.delete(id);paintGuideAccess();return {key:'',guestToken:''};}
      if(!force&&a.guestToken&&a.guestToken.startsWith('yg1.')){
        guideAccessCache.set(id,{code:a.code,key:cached?.key||'',guestToken:a.guestToken,end:a.end,checked:Date.now()});
        if(currentTripId===id)paintGuideAccess();
        return {key:cached?.key||'',guestToken:a.guestToken};
      }
      if(!force&&cached?.code===a.code&&cached.end>Date.now()&&Date.now()-cached.checked<60000){
        return {key:cached.key||'',guestToken:cached.guestToken||''};
      }
      if(guideAccessPending.has(id))return guideAccessPending.get(id);
      const work=(async()=>{
        try{
          const {value,end}=await readGuideAccessInvite(a.code),tokens=await roleGuideTokens(value),room=liveRead(LIVE_ROOMS)[id];
          if(value.role!==a.role||!room||!tokens.some(t=>{const x=parseGuideRoom(t);return x.room===room.room&&x.secret===room.secret}))throw Error('공유 권한이 변경되었습니다.');
          const client=await liveClient(room.config),owner=await liveGet(room,client,'/owner');
          if(!owner.value)throw Error('실시간 공유가 해제되었습니다.');
          const latest=guideShareAccess(id);if(latest?.code!==a.code)return {key:'',guestToken:''};
          const gTok=typeof value.guestToken==='string'&&value.guestToken.startsWith('yg1.')?value.guestToken:'';
          const legacyKey=typeof value.key==='string'?value.key:'';
          if(gTok&&latest.guestToken!==gTok){
            const grants=liveRead(GUIDE_ACCESS_STORE);
            if(grants[id]){grants[id]={...grants[id],guestToken:gTok};liveWrite(GUIDE_ACCESS_STORE,grants);}
          }
          guideAccessCache.set(id,{code:a.code,key:legacyKey,guestToken:gTok,end,checked:Date.now()});
          return {key:legacyKey,guestToken:gTok};
        }catch(e){guideAccessCache.delete(id);return {key:'',guestToken:''};}
        finally{guideAccessPending.delete(id);if(currentTripId===id)paintGuideAccess();}
      })();
      guideAccessPending.set(id,work);if(currentTripId===id)paintGuideAccess();return work;
    }
    function guideActionAllowed(purpose,id){return guideShareRole(id)!=='user'||['translation','receipt'].includes(purpose)}
    function guideActionKeyCached(purpose,id){
      if(!guideActionAllowed(purpose,id))return '';
      const role=guideShareRole(id);
      if(role==='editor'&&isProxyMode()&&needsGoogleLoginForProxy())return '';
      if(isProxyMode()&&getValidGoogleAuthToken())return PROXY_SENTINEL;
      const personal=(getSavedApiKeys().gemini||'').trim();if(personal)return personal;
      const a=guideShareAccess(id),cache=guideAccessCache.get(id);
      if(role==='user'){
        const gTok=a?.guestToken||cache?.guestToken||'';
        if(gTok&&isProxyMode()&&Date.now()<(a?.end||0))return PROXY_GUEST_PREFIX+gTok;
        if(a&&cache?.code===a.code&&cache.end>Date.now()&&cache.key)return cache.key;
      }
      return availableKey();
    }
    async function guideActionKey(purpose,id){
      if(!guideActionAllowed(purpose,id))return '';
      const role=guideShareRole(id);
      if(role==='editor'&&isProxyMode()&&needsGoogleLoginForProxy()){
        openGoogleLoginDialog();
        showToast('편집자 권한은 구글 로그인 후 이용할 수 있어요.',true);
        return '';
      }
      if(isProxyMode()&&getValidGoogleAuthToken())return PROXY_SENTINEL;
      const personal=(getSavedApiKeys().gemini||'').trim();if(personal)return personal;
      if(role==='user'&&guideShareAccess(id)){
        const restored=await restoreGuideAccess(id);
        if(restored?.guestToken&&isProxyMode())return PROXY_GUEST_PREFIX+restored.guestToken;
        if(restored?.key)return restored.key;
        if(!trialActive())showToast('공유 링크의 무료 번역·영수증 연결을 확인하지 못했어요. 제작자에게 새 링크를 요청해 주세요.',true);
        return '';
      }
      return availableKey();
    }
    function guideUsesTrial(key){return !!key&&trialActive()&&key===trialSession.key}
    async function requestShareGuestTokenFromProxy(roomId=''){
      const base=getProxyWorkerUrl(),token=getValidGoogleAuthToken();
      if(!base||!token)throw Error('공유 링크를 만들려면 먼저 구글 로그인을 해주세요.');
      const res=await fetch(base+'/api/auth/share-guest',{
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({roomId:String(roomId||'').slice(0,120)}),
        cache:'no-store'
      });
      const data=await res.json().catch(()=>null);
      if(!res.ok||!data?.ok||!data?.token){
        if(res.status===401){clearStoredGoogleAuth();paintProxyUi();openGoogleLoginDialog();}
        throw Error(data?.error?.message||'비로그인 공유 게스트 토큰 발급에 실패했습니다. Worker가 v54로 배포되어 있는지 확인해 주세요.');
      }
      return data.token;
    }
    const LIVE_BUNDLE_LINKS='yogi_live_bundle_links_v1';
    let lastLiveShareCtx=null;
    function bundleShareKey(ids,role){return role+':'+[...ids].sort().join(',');}
    function bundleRoomsSignature(ids){
      const rooms=liveRead(LIVE_ROOMS);
      const parts=[];
      for(const id of [...ids].sort()){
        const rm=rooms[id];
        if(!rm||rm.v!==2||!rm.room)return '';
        parts.push(id+':'+rm.room);
      }
      return parts.join('|');
    }
    function isValidSavedShareLink(entry){
      return !!(entry&&typeof entry.url==='string'&&entry.url&&Number(entry.end||0)>Date.now()+60000);
    }
    function getSavedShareLink(ids,role){
      if(!Array.isArray(ids)||!ids.length||!['user','editor'].includes(role))return null;
      if(ids.length===1){
        const room=liveRead(LIVE_ROOMS)[ids[0]];
        if(!room||room.v!==2||!room.room)return null;
        const entry=room.shareLinks?.[role];
        return isValidSavedShareLink(entry)?entry:null;
      }
      const sig=bundleRoomsSignature(ids);
      if(!sig)return null;
      const store=liveRead(LIVE_BUNDLE_LINKS);
      const entry=store[bundleShareKey(ids,role)];
      if(entry&&entry.roomsSig===sig&&isValidSavedShareLink(entry))return entry;
      return null;
    }
    function saveShareLink(ids,role,entry){
      if(!Array.isArray(ids)||!ids.length||!['user','editor'].includes(role)||!entry?.url)return;
      if(ids.length===1){
        const rooms=liveRead(LIVE_ROOMS);
        const room=rooms[ids[0]];
        if(room){
          room.shareLinks={...(room.shareLinks&&typeof room.shareLinks==='object'?room.shareLinks:{}),[role]:entry};
          const email=getStoredGoogleAuth()?.email||'';
          if(email&&!room.ownerEmail)room.ownerEmail=email;
          liveWrite(LIVE_ROOMS,rooms);
          const recNow=getSavedTrips().find(t=>t.id===ids[0]);
          if(recNow){
            recNow.updatedAt=Date.now();
            const list=getSavedTrips();
            const idx=list.findIndex(t=>t.id===recNow.id);
            if(idx>=0){list[idx]=recNow;saveAllTrips(list);}
            void cloudPushTrip(recNow);
          }
        }
        return;
      }
      const sig=bundleRoomsSignature(ids);
      if(!sig)return;
      const store=liveRead(LIVE_BUNDLE_LINKS);
      store[bundleShareKey(ids,role)]={...entry,roomsSig:sig,ids:[...ids].sort()};
      liveWrite(LIVE_BUNDLE_LINKS,store);
    }
    function clearBundleLinksForTrip(tripId){
      const store=liveRead(LIVE_BUNDLE_LINKS);
      let changed=false;
      for(const [k,v] of Object.entries(store)){
        if(Array.isArray(v?.ids)&&v.ids.includes(tripId)){delete store[k];changed=true;}
      }
      if(changed)liveWrite(LIVE_BUNDLE_LINKS,store);
    }
    function reissueCurrentLiveGuideLink(){
      if(!lastLiveShareCtx||!Array.isArray(lastLiveShareCtx.ids)||!lastLiveShareCtx.ids.length)return;
      document.getElementById('live-share-dialog').classList.add('hidden');
      void shareRoleGuidebooks(lastLiveShareCtx.ids,lastLiveShareCtx.role,true);
    }
    async function shareRoleGuidebooks(ids,role,forceNew=false){
      if(liveSharing||working||!['user','editor'].includes(role))return;
      ids=[...new Set(ids)];if(!ids.length||ids.length>BUNDLE_MAX)return;
      if(ids.some(id=>guideShareRole(id)!=='owner')){
        return wizardQuestion('공유 권한 확인','공유 링크 생성은 가이드북 제작자만 할 수 있어요.',[['ok','확인']]);
      }
      if(!forceNew){
        const saved=getSavedShareLink(ids,role);
        if(saved){
          if(ids.length===1&&liveIsViewing(ids[0])&&!liveSession)void liveStart(ids[0]);
          showLiveGuideLink(saved.url,ids.length===1?null:ids.length,role,{end:saved.end,reused:true,ids});
          return;
        }
      }
      const useProxy=isProxyMode();
      let legacyKey='';
      if(useProxy){
        if(!(await ensureProxyReadyForAction('utility')))return;
      }else{
        legacyKey=(getSavedApiKeys().gemini||'').trim();
        if(!legacyKey){
          const action=await wizardQuestion('내 API 연결 필요','권한별 실시간 공유에는 공유자의 개인 Gemini API 키가 필요해요.',[['register','내 API 키 등록'],['cancel','취소']]);
          if(action==='register')openApiModal();return;
        }
      }
      liveSharing=true;const ui=wizardProgress();
      try{
        const label=role==='user'?'사용자':'편집자';
        const confirmDesc=forceNew
          ?'기존 참여자와의 실시간 연결은 그대로 유지한 채, 90일간 유효한 새 '+label+' 권한 초대 링크를 발급합니다. 계속할까요?'
          :(useProxy
            ?(role==='user'
              ?ids.length+'개 여행을 사용자 권한으로 공유합니다. 받는 사람은 구글 로그인 없이 열람·찜·메모·준비물·정산·실시간 번역·영수증 추출만 이용할 수 있으며, 일정 수정·공유·사본 만들기는 불가합니다. 링크는 90일간 유효합니다.'
              :ids.length+'개 여행을 편집자 권한으로 공유합니다. 받는 사람은 구글 로그인 후 일정·장소·예약 편집, AI 추천, 이전 버전 복구, 사본 만들기를 이용할 수 있습니다. (새 공유 링크 생성과 공유 해제는 제작자만 가능 · 링크 90일 유효)')
            :ids.length+'개 여행과 내 Gemini API 이용 권한을 공유합니다. 링크는 90일간 유효합니다. 신뢰하는 사람에게만 보내세요.');
        if(await ui.ask(forceNew?label+' 권한 새 링크 만들기':label+' 권한으로 공유할까요?',confirmDesc,[['ok',forceNew?'새 링크 발급':'동의하고 링크 만들기'],['cancel','취소']])!=='ok')return;
        ui.show('공유 링크 생성 중','여행과 권한 정보를 안전하게 준비하고 있어요.');
        const tokens=[];
        let firstRoomId='';
        const myEmail=getStoredGoogleAuth()?.email||'';
        for(const id of ids){
          const room=await ensureGuideRoom(id);
          if(room.v!==2)throw Error('이전 공유방은 새 권한 링크를 만들 수 없어요. 기존 공유를 해제한 후 다시 공유하세요.');
          const client=await liveClient(room.config),owner=(await liveGet(room,client,'/owner')).value;
          const isOwnerDevice=owner===client.auth.currentUser.uid
            ||(guideShareRole(id)==='owner'&&(!room.ownerEmail||!myEmail||room.ownerEmail===myEmail));
          if(!isOwnerDevice)throw Error('이 가이드북의 제작자만 새 공유 링크를 만들 수 있어요.');
          if(!firstRoomId)firstRoomId=room.room;
          tokens.push(guideRoomToken(room));
          // 공유방이 새로 열렸으면 제작자 D1에도 liveRoom 반영
          const recNow=getSavedTrips().find(t=>t.id===id);
          if(recNow)scheduleCloudPushTrip(recNow);
        }
        let guestToken='';
        if(useProxy&&role==='user'){
          guestToken=await requestShareGuestTokenFromProxy(firstRoomId);
        }
        let value=useProxy
          ?{type:GUIDE_ACCESS_TYPE,role,proxy:true,key:'',guestToken,rooms:tokens}
          :{type:GUIDE_ACCESS_TYPE,role,key:legacyKey,rooms:tokens};
        if(new TextEncoder().encode(JSON.stringify({kind:'trip',value})).length>BUNDLE_PLAINTEXT_LIMIT){
          const bundle=await makeGuideBundleInvite(tokens);
          value=useProxy
            ?{type:GUIDE_ACCESS_TYPE,role,proxy:true,key:'',guestToken,bundleCode:bundle.code}
            :{type:GUIDE_ACCESS_TYPE,role,key:legacyKey,bundleCode:bundle.code};
        }
        const result=await newInvite('trip',value);
        const shareUrl=inviteBase()+'?v=75#i='+result.code;
        saveShareLink(ids,role,{url:shareUrl,code:result.code,end:result.end,createdAt:Date.now()});
        showLiveGuideLink(shareUrl,ids.length===1?null:ids.length,role,{end:result.end,reused:false,ids});
      }catch(e){await ui.ask('공유 링크를 만들지 못했습니다',wizardError(e),[['ok','확인']]);}
      finally{ui.close();liveSharing=false;renderSavedTripsHome();}
    }
    async function acceptRoleGuideInvite(code,value,end){
      validRolePack(value);if(working||liveSharing)throw Error('다른 작업을 마치고 다시 열어 주세요.');
      const tokens=await roleGuideTokens(value),role=value.role,label=role==='user'?'사용자':'편집자';
      liveSharing=true;const ui=wizardProgress();
      try{
        const desc=tokens.length+'개 여행을 연결합니다. '+(role==='user'
          ?'구글 로그인 없이 바로 열람할 수 있으며, 찜·메모·준비물·정산·실시간 번역·영수증 추출을 이용할 수 있습니다. (일정·장소·예약 수정, 사본 만들기, 재공유 불가)'
          :'제작자처럼 일정·장소·예약 편집, AI 추천, 이전 버전 복구, 사본 만들기를 이용할 수 있습니다. 편집 및 AI 기능 사용 시 구글 로그인이 필요합니다.')+' 연결 기간: '+inviteDate(end)+'.';
        if(await ui.ask(label+' 권한으로 가이드북 공유받기',desc,[['ok','공유받기'],['cancel','취소']])!=='ok')return;
        let good=0,bad=0,last=null;
        for(const token of tokens){
          try{
            const room=parseGuideRoom(token);
            if(room.v!==2)throw Error('이전 공유방');
            ui.show('가이드북 연결 중',(good+bad+1)+' / '+tokens.length+'개를 연결합니다.');
            const r=await joinGuideRoom(token);
            const client=await liveClient(room.config),owner=(await liveGet(room,client,'/owner')).value;
            // Owner opening their own link must not downgrade the owner's own permissions.
            if(owner!==client.auth.currentUser.uid){
              rememberGuideAccess(r.id,room,code,role,end,value.key||'',value.guestToken||'');
              if(canUseCloudSync())scheduleCloudPushTrip(r);
            }
            good++;last=r;
          }catch(e){bad++}
        }
        if(good){if(tokens.length===1)openSavedTrip(last.id);else showHomeView();}
        await ui.ask(bad?'일부 가이드북을 연결하지 못했어요':'공유 가이드북이 연결되었어요',good+'개 연결 완료'+(bad?' · '+bad+'개 실패. 새 링크를 요청하거나 다시 시도하세요.':' · '+label+' 권한으로 이용할 수 있어요.'),[['ok','확인']]);
        if(good&&role==='editor'&&isProxyMode()&&needsGoogleLoginForProxy()){
          openGoogleLoginDialog();
          showToast('편집자 권한으로 수정·AI 기능을 쓰려면 구글 로그인을 완료해 주세요.');
        }
      }finally{ui.close();liveSharing=false;renderSavedTripsHome();}
    }

    let liveSession=null, liveStarting=false, liveRetryAt=0, liveHiddenAt=0, liveSharing=false;
    const LIVE_LIMIT=80, LIVE_LEASE_MS=90000, LIVE_HEARTBEAT=30000, LIVE_IDLE_MS=300000;
    const liveDelay=()=>35000+Math.floor(Math.random()*35000);
    let liveUnsubscribe = null, liveConnectionUnsubscribe=null, liveActiveId = null, liveRefreshPending = false, liveEpoch = 0;
    const liveRead = (k) => { try { return JSON.parse(localStorage.getItem(liveStorageKey(k)) || '{}'); } catch { return {}; } };
    const liveWrite = (k,v) => localStorage.setItem(liveStorageKey(k),JSON.stringify(v));
    const liveRandom = n => bytesToBase64Url(crypto.getRandomValues(new Uint8Array(n)));
    const liveEqual = (a,b) => JSON.stringify(a) === JSON.stringify(b);
    function liveStatus(s) { const el = document.getElementById('live-sync-status'); if (el) el.textContent = s; const b=document.getElementById('live-retry-btn'); if(b)b.classList.toggle('hidden', !/대기|실패|오류|중단/.test(s)); }
    function liveValidConfig(c) {
      if (!c || typeof c.apiKey !== 'string' || !c.apiKey.trim() || typeof c.projectId !== 'string' || !/^[a-z0-9-]+$/.test(c.projectId)) throw Error('Firebase 설정을 확인해 주세요.');
      const u = new URL(c.databaseURL);
      if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash || u.pathname !== '/' || !/^[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)$/.test(u.hostname)) throw Error('Firebase 데이터베이스 주소를 확인해 주세요.');
      return {apiKey:c.apiKey.trim(),projectId:c.projectId,databaseURL:u.origin};
    }
    // Kept as compatibility entry points; ordinary users never configure Firebase.
    function openLiveSettings(){showToast('가이드북 공유에서 [실시간 공유]를 선택하세요.');}
    function saveLiveSettings(){openLiveSettings();}
    async function liveClient(c) {
      c=liveValidConfig(c); const k=JSON.stringify(c);
      if(!liveClients.has(k)) {
        const promise=(async()=>{
          const [a,b,d]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js')]);
          const app=a.initializeApp(c,'yogi-live-'+c.projectId+'-'+c.databaseURL.replace(/[^a-z0-9]/gi,'')); const auth=b.getAuth(app);
          await auth.authStateReady(); if(!auth.currentUser) await b.signInAnonymously(auth);
          const db=d.getDatabase(app); d.goOffline(db); return {auth,db,d};
        })(); liveClients.set(k,promise); promise.catch(()=>liveClients.delete(k));
      } return liveClients.get(k);
    }
    async function liveCrypt(room,record) {
      const key=await crypto.subtle.importKey('raw',base64UrlToBytes(room.secret),'AES-GCM',false,['encrypt']);
      const iv=crypto.getRandomValues(new Uint8Array(12));
      let plain=new TextEncoder().encode(JSON.stringify(record));
      // Self-describing gzip magic bytes; old JSON payloads remain readable. No rule schema change for legacy rooms.
      if(room.v===2&&typeof CompressionStream==='function'){
        const zipped=new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
        if(zipped.length<plain.length)plain=zipped;
      }
      const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
      return {iv:bytesToBase64Url(iv),cipher:bytesToBase64Url(new Uint8Array(cipher))};
    }
    async function liveDecrypt(room,p) {
      if(!p || typeof p.iv!=='string' || typeof p.cipher!=='string') throw Error('공유 데이터를 찾을 수 없습니다.');
      const key=await crypto.subtle.importKey('raw',base64UrlToBytes(room.secret),'AES-GCM',false,['decrypt']);
      let plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:base64UrlToBytes(p.iv)},key,base64UrlToBytes(p.cipher)));
      if(plain[0]===31&&plain[1]===139){if(typeof DecompressionStream!=='function')throw Error('브라우저를 최신 버전으로 업데이트해 주세요.');plain=new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}
      return JSON.parse(new TextDecoder().decode(plain));
    }
    const liveSafeField=k=>/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(k)&&!['constructor','prototype'].includes(k);
    async function liveInvite(room){return bytesToBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('yogi-invite-v2:'+room.secret))));}
    async function liveEncodeFields(room,record){const out={};for(const [k,v] of Object.entries(record))if(liveSafeField(k))out[k]=await liveCrypt(room,{present:true,value:v});return out;}
    async function liveDecodeFields(room,fields){const out={};for(const [k,p] of Object.entries(fields||{}))if(liveSafeField(k)){const x=await liveDecrypt(room,p);if(x.present)out[k]=x.value;}if(!out.id||!out.data)throw Error('여행 데이터 오류');return out;}
    function livePath(room){return (room.v===2?'yogiRoomsV2/':'yogiRooms/')+room.room;}
    // Three-way merge: independent object properties / ID-based list items / set entries survive concurrent changes.
    function liveMerge(base,local,remote) {
      if(liveEqual(base,local)) return remote;
      if(liveEqual(base,remote) || liveEqual(local,remote)) return local;
      if(Array.isArray(base)&&Array.isArray(local)&&Array.isArray(remote)) {
        if([...base,...local,...remote].every(x=>typeof x==='string')) return [...new Set([...remote.filter(x=>!base.includes(x)||local.includes(x)),...local.filter(x=>!base.includes(x))])];
        if([...base,...local,...remote].every(x=>x&&typeof x.id==='string')) {
          const ids=[...new Set([...local,...remote].map(x=>x.id))];
          return ids.map(id=>liveMerge(base.find(x=>x.id===id),local.find(x=>x.id===id),remote.find(x=>x.id===id))).filter(x=>x!==undefined);
        }
      }
      if([base,local,remote].every(x=>x && typeof x==='object' && !Array.isArray(x))) {
        const out={}; for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])) {
          if(['__proto__','constructor','prototype'].includes(k)) continue;
          const v=liveMerge(base[k],local[k],remote[k]); if(v!==undefined) out[k]=v;
        } return out;
      }
      return local; // simultaneous edit of the same value: latest successful save wins
    }
    function liveQueueChange(before,after) {
      if(!before || liveEqual(before,after) || !liveRead(LIVE_ROOMS)[after.id]) return;
      const q=liveRead(LIVE_QUEUE), room=liveRead(LIVE_ROOMS)[after.id];
      const changes=q[after.id] ||= [];
      if(room.v===2){
        // Queue only modified sections. Coalesce offline edits, never mutate the in-flight entry.
        const b={},a={};for(const k of new Set([...Object.keys(before),...Object.keys(after)]))if(liveSafeField(k)&&!liveEqual(before[k],after[k])){if(before[k]!==undefined)b[k]=before[k];if(after[k]!==undefined)a[k]=after[k];}
        if(!Object.keys(b).length&&!Object.keys(a).length)return;
        const last=changes[changes.length-1];
        if(last&&(!liveBusy.has(after.id)||changes.length>1)){
          for(const k of new Set([...Object.keys(b),...Object.keys(a)])){
            if(!Object.hasOwn(last.before,k)&&!Object.hasOwn(last.after,k)&&Object.hasOwn(b,k))last.before[k]=b[k];
            if(Object.hasOwn(a,k))last.after[k]=a[k];else delete last.after[k];
          }
        }else changes.push({before:b,after:a});
      }else changes.push({before,after});
      try{liveWrite(LIVE_QUEUE,q);}catch(e){showToast('기기 저장 공간 부족: 변경사항 공유 대기열을 저장하지 못했습니다.',true);return;}
      if(liveSession?.id===after.id)liveFlush(after.id);
    }
    function liveStoreRemote(r) {
      const list=getSavedTrips(), i=list.findIndex(t=>t.id===r.id);
      if(i>=0)list[i]=r; else list.unshift(r); saveAllTrips(list);
      if(currentTripId===r.id) {currentTripData=r.data; liveRefreshPending=true; liveRefresh();}
      else if(!document.getElementById('home-view').classList.contains('hidden')) renderSavedTripsHome();
    }
    function liveRefresh() {
      if(!liveRefreshPending || document.getElementById('guide-view').classList.contains('hidden')) return;
      const active=document.activeElement;
      if(editingMemoId || isBookingFormOpen || editingBookingId || editingExpenseId || editingMemberId || (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) return;
      liveRefreshPending=false; updateHeaderWishlistBadge(); refreshEditHeader();
      const panel=[...document.querySelectorAll('.guide-tab-panel')].find(p=>!p.classList.contains('hidden'));
      if(panel) switchGuideTab(panel.id.replace('tab-panel-',''));
    }
    async function liveRequest(config,client,path,method='GET',body,etag,refresh=false) {
      const token=await client.auth.currentUser.getIdToken(refresh);
      const url=config.databaseURL+'/'+path+'.json?auth='+encodeURIComponent(token);
      const headers=method==='GET'?{'X-Firebase-ETag':'true'}:{'Content-Type':'application/json'};
      if(etag)headers['if-match']=etag;
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
      let response;try{response=await fetch(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:controller.signal});}finally{clearTimeout(timer);}

      if(response.status===401&&!refresh)return liveRequest(config,client,path,method,body,etag,true);
      return response;
    }
    async function liveRest(room,client,method='GET',body,etag,suffix='') {return liveRequest(room.config,client,livePath(room)+suffix,method,body,etag);}
    async function liveGet(room,client,suffix='',rejoined=false) {
      const r=await liveRest(room,client,'GET',undefined,undefined,suffix);
      if((r.status===401||r.status===403)&&!rejoined&&room?.v===2&&room?.secret){
        const uid=client.auth.currentUser.uid,invite=await liveInvite(room);
        const join=await liveRest(room,client,'PUT',invite,undefined,'/members/'+uid);
        if(join.ok)return liveGet(room,client,suffix,true);
      }
      if(!r.ok)throw Error('읽기 실패 ('+r.status+')');
      return {value:await r.json(),etag:r.headers.get('etag')};
    }
    // Fixed 80 lease slots. REST admission before opening a persistent listener; abandoned leases expire.
    async function liveAcquire(room,client){
      const config=room.config, uid=client.auth.currentUser.uid, token=liveRandom(18);
      const all=await liveRequest(config,client,'yogiSlots');if(!all.ok)throw Error('공유 연결 규칙을 확인해 주세요 ('+all.status+')');
      const slots=await all.json()||{}, start=Math.floor(Math.random()*LIVE_LIMIT);
      for(let i=0;i<LIVE_LIMIT;i++){
        const n=(start+i)%LIVE_LIMIT, path='yogiSlots/'+n;
        if(slots[n]?.expires>Date.now())continue;
        const get=await liveRequest(config,client,path);if(!get.ok)continue;
        const old=await get.json(),etag=get.headers.get('etag');if(!etag||old?.expires>Date.now())continue;
        const expires=Date.now()+LIVE_LEASE_MS;
        const put=await liveRequest(config,client,path,'PUT',{uid,token,expires},etag);
        if(put.ok)return {config,client,path,uid,token,expires};
      }return null;
    }
    async function liveRelease(lease){if(!lease)return;try{const {config,client,path,token}=lease;const r=await liveRequest(config,client,path);if(!r.ok)return;const v=await r.json(),etag=r.headers.get('etag');if(v?.token===token&&etag)await liveRequest(config,client,path,'PUT',null,etag);}catch{}}
    async function liveRenew(session){
      if(session.renewing)return;session.renewing=true;
      try{const l=session.lease,{config,client,path,token,uid}=l;const r=await liveRequest(config,client,path);if(!r.ok)throw Error();const v=await r.json(),etag=r.headers.get('etag');if(v?.token!==token||!etag||liveSession!==session)throw Error();const expires=Date.now()+LIVE_LEASE_MS;const p=await liveRequest(config,client,path,'PUT',{uid,token,expires},etag);if(!p.ok)throw Error();l.expires=expires;}
      catch{if(liveSession===session){liveStop();liveRetryAt=Date.now()+liveDelay();liveStatus('⚠️ 공유 연결 대기 · 내 기기에 저장 중');}}
      finally{session.renewing=false;}
    }
    async function liveFlush(id,explicit=null) {
      const session=explicit||liveSession;
      const active=()=>explicit?liveRead(LIVE_ROOMS)[id]?.room===explicit.room.room:liveSession===session&&session.lease.expires>Date.now();
      if(!session||session.id!==id||!active()||liveBusy.has(id))return;
      const {room,client}=session;liveBusy.add(id);let failed=false;
      try {
        while(active()&&(liveRead(LIVE_QUEUE)[id]||[]).length) {
          const change=liveRead(LIVE_QUEUE)[id][0];let merged=change.after;
          if(!explicit)liveStatus('☁️ 변경사항 공유 중…');
          if(room.v===2){
            merged={...change.after};
            for(const k of new Set([...Object.keys(change.before),...Object.keys(change.after)])){
              if(!liveSafeField(k)||liveEqual(change.before[k],change.after[k]))continue;
              let committed=false;
              for(let attempt=0;attempt<6;attempt++){
                if(!active())throw Error('연결 중단');
                const suffix='/fields/'+k,{value,etag}=await liveGet(room,client,suffix);if(!etag)throw Error('동시 수정 확인 실패');
                const old=value?await liveDecrypt(room,value):{present:false};const v=liveMerge(change.before[k],change.after[k],old.present?old.value:undefined);
                const p=await liveRest(room,client,'PUT',await liveCrypt(room,v===undefined?{present:false}:{...old,present:true,value:v}),etag,suffix);
                if(p.status===412)continue;if(!p.ok)throw Error('저장 실패 ('+p.status+')');
                if(v===undefined)delete merged[k];else merged[k]=v;committed=true;break;
              }if(!committed)throw Error('동시 수정 재시도 필요');
            }
          }else{
            let committed=false;
            for(let attempt=0;attempt<6;attempt++){
              if(!active())throw Error('연결 중단');
              const {value,etag}=await liveGet(room,client);if(!etag)throw Error('동시 수정 확인 실패');
              const remote=await liveDecrypt(room,value);if(remote.id!==id)throw Error('여행 ID 오류');
              merged=liveMerge(change.before,change.after,remote);
              const p=await liveRest(room,client,'PUT',await liveCrypt(room,merged),etag);if(p.status===412)continue;if(!p.ok)throw Error('저장 실패');committed=true;break;
            }if(!committed)throw Error('동시 수정 재시도 필요');
          }
          const q=liveRead(LIVE_QUEUE);if(q[id]?.length){q[id].shift();liveWrite(LIVE_QUEUE,q);}
          const local=getSavedTrips().find(t=>t.id===id);if(local&&active())liveStoreRemote(liveMerge(change.after,local,merged));
        }
      }catch(e){failed=true;if(explicit)throw e;if(liveSession===session)liveStatus('⚠️ 공유 대기 · 수정사항은 내 기기에 저장됨');}
      finally{liveBusy.delete(id);if(!failed&&liveSession===session)liveStatus(session.connected?'● 실시간 공유중':'⚠️ 공유 연결 대기 · 내 기기에 저장 중');}
    }
    function liveStop(){liveEpoch++;if(liveUnsubscribe)liveUnsubscribe();if(liveConnectionUnsubscribe)liveConnectionUnsubscribe();liveConnectionUnsubscribe=null;liveUnsubscribe=null;const session=liveSession;liveSession=null;liveActiveId=null;liveRefreshPending=false;if(session){session.client.d.goOffline(session.client.db);void liveRelease(session.lease);}}
    function liveIsViewing(id){return currentTripId===id&&!document.getElementById('guide-view').classList.contains('hidden');}
    async function liveStart(id) {
      if(liveStarting||!liveIsViewing(id)||document.hidden||!liveRead(LIVE_ROOMS)[id])return;
      if(liveSession?.id===id)return;
      liveStop();const epoch=liveEpoch,room=liveRead(LIVE_ROOMS)[id];liveStarting=true;liveActiveId=id;liveStatus('☁️ 실시간 공유 연결 중…');let lease=null;
      try {
        const client=await liveClient(room.config);if(epoch!==liveEpoch)return;
        if(room.v===2){try{await liveGet(room,client,'/owner');}catch{}}
        lease=await liveAcquire(room,client);if(epoch!==liveEpoch||!liveIsViewing(id)||document.hidden){void liveRelease(lease);return;}
        if(!lease){liveRetryAt=Date.now()+liveDelay();liveStatus('⏳ 공유 이용자가 많아요 · 내 기기에 저장하며 연결 대기');return;}
        const session={id,room,client,lease,lastRenew:Date.now(),connected:false};liveSession=session;client.d.goOnline(client.db);
        liveConnectionUnsubscribe=client.d.onValue(client.d.ref(client.db,'.info/connected'),snap=>{if(liveSession===session){session.connected=snap.val()===true;if(!session.connected)liveStatus('⚠️ 공유 연결 대기 · 내 기기에 저장 중');}});
        let revision=0;
        liveUnsubscribe=client.d.onValue(client.d.ref(client.db,livePath(room)+(room.v===2?'/fields':'')),async snap=>{
          const rev=++revision;try{
            let r=room.v===2?await liveDecodeFields(room,snap.val()):await liveDecrypt(room,snap.val());
            if(liveSession!==session||rev!==revision||r.id!==id)return;
            for(const c of liveRead(LIVE_QUEUE)[id]||[])r=liveMerge(c.before,c.after,r);
            if(!liveEqual(r,getSavedTrips().find(t=>t.id===id)))liveStoreRemote(r);
            liveStatus((liveRead(LIVE_QUEUE)[id]||[]).length?'☁️ 변경사항 공유 중…':session.connected?'● 실시간 공유중':'⚠️ 공유 연결 대기 · 내 기기에 저장 중');
          }catch{if(liveSession===session)liveStatus('⚠️ 공유 데이터 읽기 오류');}
        },()=>{if(liveSession===session){liveStop();liveRetryAt=Date.now()+liveDelay();liveStatus('⚠️ 공유 연결 오류 · 다시 연결 대기');}});
        if((liveRead(LIVE_QUEUE)[id]||[]).length)liveFlush(id);
      }catch(e){if(lease)void liveRelease(lease);if(epoch===liveEpoch){liveStop();liveRetryAt=Date.now()+liveDelay();liveStatus('⚠️ 공유 연결 실패 · 인터넷 또는 보안 규칙 확인');}}
      finally{liveStarting=false;}
    }
    function liveRetry(){liveRetryAt=0;if(currentTripId)liveStart(currentTripId);}
    // Existing per-guide encrypted rooms, grouped only by an encrypted invitation manifest.
    // A manifest has no live API credentials or authority to discover future trips.
    const BUNDLE_TYPE='guidebooks-v1',BUNDLE_MAX=2000,BUNDLE_PLAINTEXT_LIMIT=5400;
    function guideRoomToken(room){
      const raw=room.v===2?{v:2,room:room.room,secret:room.secret}:room;
      return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(raw)));
    }
    function parseGuideRoom(encoded){
      if(typeof encoded!=='string'||encoded.length>2400)throw Error('잘못된 여행 초대 링크');
      const raw=JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded)));
      if(!/^[A-Za-z0-9_-]{32}$/.test(raw.room)||!/^[A-Za-z0-9_-]{43}$/.test(raw.secret))throw Error('잘못된 여행 초대 링크');
      return {v:raw.v===2?2:1,config:liveValidConfig(raw.v===2?LIVE_PUBLIC:raw.config),room:raw.room,secret:raw.secret};
    }
    async function ensureGuideRoom(id){
      const rec=getSavedTrips().find(t=>t.id===id);if(!rec)throw Error('저장된 가이드북을 찾을 수 없습니다.');
      let room=liveRead(LIVE_ROOMS)[id];
      if(!room){
        const config=liveValidConfig(LIVE_PUBLIC),client=await liveClient(config);
        room={v:2,config,room:liveRandom(24),secret:liveRandom(32),ownerEmail:getStoredGoogleAuth()?.email||''};
        const invite=await liveInvite(room),uid=client.auth.currentUser.uid;
        const initial=await liveRest(room,client,'PUT',{owner:uid,invite,members:{[uid]:invite},fields:await liveEncodeFields(room,rec)});
        if(!initial.ok)throw Error('Firebase 저장 실패 ('+initial.status+')');
        const rooms=liveRead(LIVE_ROOMS);rooms[id]=room;liveWrite(LIVE_ROOMS,rooms);
        const latest=getSavedTrips().find(t=>t.id===id);if(latest)liveQueueChange(rec,latest);
      }
      const client=await liveClient(room.config);
      // Check the existing membership before including the link. An already deleted room is not silently replaced.
      const check=await liveGet(room,client,room.v===2?'/owner':'/iv');
      if(!check.value)throw Error('기존 공유방이 해제되었습니다. 해당 가이드북의 실시간 공유를 해제한 뒤 다시 공유하세요.');
      const deadline=Date.now()+20000;
      while(liveBusy.has(id)&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,100));
      if(liveBusy.has(id))throw Error('기존 수정사항을 전송 중입니다. 잠시 후 다시 시도하세요.');
      if((liveRead(LIVE_QUEUE)[id]||[]).length)await liveFlush(id,{id,room,client});
      if((liveRead(LIVE_QUEUE)[id]||[]).length)throw Error('전송되지 않은 수정사항이 남아 있습니다. 잠시 후 다시 시도하세요.');
      if(liveIsViewing(id)){document.getElementById('live-leave-btn')?.classList.remove('hidden');liveStart(id);}
      return room;
    }
    function showLiveGuideLink(url,count=null,role=null,meta={}){
      const roleLabel=role==='user'?'사용자 권한':role==='editor'?'편집자 권한':'';
      document.getElementById('live-share-title').textContent=(count===null?'실시간 공유':'전체 실시간 공유')+(roleLabel?'('+roleLabel+')':'');
      const expText=meta?.end?' · 유효기간: '+inviteDate(meta.end)+'까지':' (90일간 유효)';
      const reuseLead=meta?.reused?'기존에 생성된 링크입니다. 그대로 복사해 다른 참여자에게 보내도 기존 접속자는 끊기지 않아요. ':'새 링크가 생성되었습니다. 다음부터는 같은 메뉴를 누르면 이 링크가 바로 표시됩니다. ';
      let msg=(count===null?'':count+'개 가이드북의 초대 링크입니다. ')+
        '받은 사람이 읽고 수정할 수 있으니 신뢰할 수 있는 사람에게만 보내세요. 새 초대는 90일간 유효하며 이미 참여한 사람은 계속 이용할 수 있습니다.'+
        (count===null?'':' 공유 시점에 포함된 여행만 공유되며, 이후 새로 만드는 여행은 자동으로 공개되지 않습니다.');
      if(role){
        msg=reuseLead+(isProxyMode()
          ?(role==='user'
            ?'받는 사람은 구글 로그인 없이 열람·찜·메모·준비물·정산·실시간 번역·영수증 추출을 이용할 수 있습니다'
            :'받는 사람은 구글 로그인 후 모든 편집·AI 추천·사본 만들기를 이용할 수 있습니다')
          :roleLabel+' 초대 링크입니다. 신뢰하는 사람에게만 전달하세요')+expText+(count===null?'':' (공유 시점 '+count+'개 여행 포함)');
      }
      document.getElementById('live-share-message').textContent=msg;
      document.getElementById('live-share-url').value=url;
      const reissueBtn=document.getElementById('live-share-reissue-btn');
      if(meta?.ids&&role){
        lastLiveShareCtx={ids:meta.ids,role};
        if(reissueBtn)reissueBtn.hidden=false;
      }else{
        lastLiveShareCtx=null;
        if(reissueBtn)reissueBtn.hidden=true;
      }
      document.getElementById('live-share-dialog').classList.remove('hidden');
    }
    async function shareCurrentTripWithFamily(id=null){return openGuidebookShare(id??currentTripId);}
    // Split large manifests into private, expiring child invitations so the existing 8192-character Firebase rule remains valid.
    async function makeGuideBundleInvite(tokens){
      if(!tokens.length||tokens.length>BUNDLE_MAX)throw Error('공유할 가이드북 수를 확인하세요.');
      const groups=[];let batch=[];
      const size=x=>new TextEncoder().encode(JSON.stringify({kind:'trip',value:{type:BUNDLE_TYPE,rooms:x}})).length;
      for(const token of tokens){
        if(size([...batch,token])>BUNDLE_PLAINTEXT_LIMIT&&batch.length){groups.push(batch);batch=[]}
        batch.push(token);
        if(size(batch)>BUNDLE_PLAINTEXT_LIMIT)throw Error('가이드북 초대 정보가 너무 큽니다.');
      }
      if(batch.length)groups.push(batch);
      if(groups.length===1)return newInvite('trip',{type:BUNDLE_TYPE,rooms:groups[0]});
      if(groups.length>200)throw Error('한 번에 공유할 수 있는 초대 정보량을 초과했습니다.');
      const chunks=[];
      for(const rooms of groups)chunks.push((await newInvite('trip',{type:BUNDLE_TYPE,rooms})).code);
      return newInvite('trip',{type:BUNDLE_TYPE,chunks});
    }
    async function shareGuidebookBundle(ids){return openGuidebookShare(null);}
    async function readGuideBundleTokens(value){
      if(!value||value.type!==BUNDLE_TYPE||!!value.rooms===!!value.chunks)throw Error('지원하지 않는 전체 가이드북 초대입니다.');
      let tokens=[];
      if(value.rooms){
        if(!Array.isArray(value.rooms))throw Error('잘못된 초대 목록입니다.');
        tokens=value.rooms;
      }else{
        if(!Array.isArray(value.chunks)||!value.chunks.length||value.chunks.length>200)throw Error('잘못된 초대 목록입니다.');
        for(const code of [...new Set(value.chunks)]){
          const i=await inviteInfo(code),path='yogiInvites/'+i.id;
          const raw=await inviteCall(i,path);
          if(!raw||raw.kind!=='trip'||!Number.isFinite(raw.created)||Date.now()>=raw.created+90*DAY_MS)throw Error('전체 초대의 일부가 만료되었습니다.');
          const part=await liveDecrypt(i,raw);
          if(part.kind!=='trip'||part.value?.type!==BUNDLE_TYPE||!Array.isArray(part.value.rooms)||part.value.chunks)throw Error('잘못된 초대 목록입니다.');
          tokens.push(...part.value.rooms);
          if(tokens.length>BUNDLE_MAX)throw Error('초대 목록이 너무 큽니다.');
        }
      }
      if(!tokens.length||tokens.length>BUNDLE_MAX)throw Error('초대 목록이 올바르지 않습니다.');
      tokens=[...new Set(tokens)];
      for(const token of tokens)parseGuideRoom(token);
      return tokens;
    }
    async function joinGuideRoom(encoded){
      const room=parseGuideRoom(encoded),client=await liveClient(room.config);
      let r;
      if(room.v===2){
        const uid=client.auth.currentUser.uid,invite=await liveInvite(room);
        const join=await liveRest(room,client,'PUT',invite,undefined,'/members/'+uid);
        if(!join.ok)throw Error('초대 권한 확인 실패 ('+join.status+')');
        r=await liveDecodeFields(room,(await liveGet(room,client,'/fields')).value);
      }else r=await liveDecrypt(room,(await liveGet(room,client)).value);
      if(!r||typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(r.id)||!r.data)throw Error('여행 데이터 오류');
      const rooms=liveRead(LIVE_ROOMS),prior=rooms[r.id];
      if(prior&&prior.room!==room.room)throw Error('이미 다른 공유방에 연결된 여행입니다.');
      // Preserve an independently edited local copy if its ID matches an incoming, previously unlinked trip.
      const local=getSavedTrips().find(t=>t.id===r.id);
      if(local&&!prior&&!liveEqual(local,r))saveAllTrips([{...local,id:'trip_copy_'+liveRandom(18)},...getSavedTrips()]);
      if(!(liveRead(LIVE_QUEUE)[r.id]||[]).length)liveStoreRemote(r);
      rooms[r.id]=room;liveWrite(LIVE_ROOMS,rooms);
      return r;
    }
    async function joinGuidebookBundle(value){
      if(working||liveSharing)throw Error('다른 작업이 진행 중입니다. 잠시 후 초대를 다시 열어주세요.');
      liveSharing=true;const ui=wizardProgress();
      try{
        ui.show('전체 가이드북 초대 확인 중','초대 정보를 확인하고 있어요.');
        const tokens=await readGuideBundleTokens(value);
        if(await ui.ask('전체 가이드북을 실시간 공유받을까요?',tokens.length+'개 여행을 내 목록에 추가합니다. 각 여행을 열면 다른 참여자의 변경사항이 동기화되며, 나의 수정도 반영됩니다. API 키와 다른 로컬 여행은 공유되지 않습니다.',[['ok','공유받기'],['cancel','취소']])!=='ok')return;
        let good=0,bad=0;
        for(const [i,token] of tokens.entries()){
          ui.show('가이드북 연결 중',(i+1)+' / '+tokens.length+'개를 불러오고 있어요.');
          try{await joinGuideRoom(token);good++}catch(e){bad++}
        }
        if(good)showHomeView();
        await ui.ask(bad?'일부 가이드북을 연결하지 못했습니다':'전체 가이드북을 공유받았습니다',good+'개 연결 완료'+(bad?' · '+bad+'개 실패. 초대 링크를 다시 열어 재시도하거나 공유자에게 확인해 주세요.':' · 각 가이드북을 내 목록에서 열 수 있습니다.'),[['ok','확인']]);
      }catch(e){await ui.ask('전체 초대를 열지 못했습니다',wizardError(e),[['ok','확인']])}
      finally{ui.close();liveSharing=false;renderSavedTripsHome()}
    }

    async function liveLeave(){
      if(liveSharing)return;const rec=getCurrentTripRecord(),room=rec&&liveRead(LIVE_ROOMS)[rec.id];if(!room)return;
      if(guideShareRole(rec.id)!=='owner'){showToast('실시간 공유 해제는 제작자만 할 수 있어요.',true);return;}
      liveSharing=true;
      try{
        let removeServer=false;
        if(room.v===2){
          let client=null,owner=null;try{client=await liveClient(room.config);owner=(await liveGet(room,client,'/owner')).value;}catch{}
          if(client&&owner===client.auth.currentUser.uid)removeServer=confirm('모든 참여자의 실시간 공유방을 서버에서 삭제할까요? 참여자의 브라우저에 이미 저장된 여행은 삭제되지 않습니다. 취소하면 이 기기에서만 공유를 해제할 수 있습니다.');
          if(removeServer){liveStop();const res=await liveRest(room,client,'PUT',null);if(!res.ok)throw Error('서버 삭제 실패 ('+res.status+')');}
        }
        if(!removeServer&&!confirm('이 기기에서만 실시간 공유를 해제할까요? 여행 내용은 유지됩니다. 아직 전송하지 않은 변경은 내 기기에만 남습니다.'))return;
        if(liveSession?.id===rec.id)liveStop();const rooms=liveRead(LIVE_ROOMS),q=liveRead(LIVE_QUEUE);delete rooms[rec.id];delete q[rec.id];forgetGuideAccess(rec.id);liveWrite(LIVE_ROOMS,rooms);liveWrite(LIVE_QUEUE,q);clearBundleLinksForTrip(rec.id);
        const latestRec=getSavedTrips().find(t=>t.id===rec.id);
        if(latestRec){latestRec.updatedAt=Date.now();const list=getSavedTrips();const idx=list.findIndex(t=>t.id===rec.id);if(idx>=0){list[idx]=latestRec;saveAllTrips(list);}void cloudPushTrip(latestRec);}
        if(liveIsViewing(rec.id)){document.getElementById('live-leave-btn')?.classList.add('hidden');liveStatus('내 기기에 저장된 여행');paintGuideAccess();}
        showToast(removeServer?'공유방을 삭제했습니다.':'이 기기의 공유를 해제했습니다.');
      }catch(e){showToast('공유 해제 실패: '+e.message,true);}finally{liveSharing=false;}
    }
    async function liveJoin(encoded) {
      try{
        const r=await joinGuideRoom(encoded);
        openSavedTrip(r.id);history.replaceState(null,'',location.href.split('#')[0]);showToast(guideShareAccess(r.id)?'공유 가이드북을 저장했습니다!':'기존 공유 링크로 연결했어요. API 연결이 필요한 경우 공유자에게 새 사용자·편집자 링크를 요청하세요.');
      }catch(e){showToast('공유 여행 연결 실패: '+wizardError(e),true);}
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden){liveHiddenAt=Date.now();}else{if(liveSession&&(Date.now()-liveHiddenAt>=LIVE_IDLE_MS||liveSession.lease.expires<=Date.now()))liveStop();liveHiddenAt=0;liveRetryAt=0;liveRetry();}});
    window.addEventListener('pagehide',()=>liveStop());
    window.addEventListener('pageshow',()=>{if(!document.hidden)liveRetry();});
    window.addEventListener('online',()=>liveRetry());
    setInterval(()=>{
      const now=Date.now(),session=liveSession;
      if(document.hidden&&liveHiddenAt&&now-liveHiddenAt>=LIVE_IDLE_MS){if(session){liveStop();liveStatus('공유 연결 중단 · 화면을 열면 다시 연결');}return;}
      if(session){if(session.lease.expires<=now){liveStop();liveRetryAt=now+liveDelay();liveStatus('⏳ 공유 연결 대기 · 내 기기에 저장');return;}if(now-session.lastRenew>=LIVE_HEARTBEAT){session.lastRenew=now;void liveRenew(session);}if((liveRead(LIVE_QUEUE)[session.id]||[]).length)liveFlush(session.id);}
      else if(!document.hidden&&now>=liveRetryAt&&currentTripId&&liveIsViewing(currentTripId)&&liveRead(LIVE_ROOMS)[currentTripId])liveStart(currentTripId);
      liveRefresh();
    },4000);


    // Travel editor: snapshots are encrypted inside the server data field, never in localStorage.
    let tripEditDraft=null,tripEditBase=null,tripEditId=null,tripEditBusy=false,tripHistoryCache=[];
