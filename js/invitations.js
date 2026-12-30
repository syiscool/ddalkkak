function inviteDate(t){return new Date(t+9*3600000).toISOString().slice(0,16).replace('T',' ')+' (한국 시간)'}
async function reserveTrial(i){
 const uid=i.client.auth.currentUser.uid,path='yogiMembers/'+i.id+'/'+uid;
 if(await inviteCall(i,path))return;
 for(let n=0;n<4;n++){
  const seats=await inviteCall(i,'yogiSeats/'+i.id)||{};
  let slot=Object.keys(seats).find(k=>seats[k]===uid);
  if(!slot){
   const free=Array.from({length:200},(_,j)=>'s'+j).filter(k=>!seats[k]);
   if(!free.length)throw Error('체험 참여가 마감되었습니다. 개인 API 키를 등록해 주세요.');
   slot=free[Math.floor(Math.random()*free.length)];
   try{await inviteCall(i,'yogiSeats/'+i.id+'/'+slot,uid)}catch(e){if(n===3)throw e;continue}
  }
  await inviteCall(i,path,slot);return;
 }
}
async function acceptInvite(code,mode='link'){
 const i=await inviteInfo(code),path='yogiInvites/'+i.id;
 const [kind,created]=await Promise.all(['kind','created'].map(k=>inviteCall(i,path+'/'+k)));
 if(!kind||!created)throw Error('초대 코드를 찾을 수 없습니다. 링크 전체를 확인해 주세요.');
 if(['family','trial'].includes(mode)&&kind!==mode)throw Error(mode==='family'?'가족·동료 API 초대 코드를 입력하세요.':'체험판 초대 코드를 입력하세요.');
 const end=created+(kind==='trial'?60:90)*DAY_MS;
 if(Date.now()>=end)throw Error('사용 기간이 끝났습니다. 새 초대 링크를 요청하거나 개인 API 키를 등록해 주세요.');
 if(kind==='trial'){
  if(localStorage.getItem(TRIAL_ENDED_STORE))throw Error('이 브라우저에서는 개인 API 키 등록으로 체험판이 종료되었습니다. 개인 키를 다시 등록해 주세요.');
  if(mode!=='restore'&&getSavedApiKeys().gemini)throw Error('이미 개인 API 키로 이용 중입니다. 기존 키를 유지하고 앱을 계속 이용해 주세요.');
  if(mode!=='restore'&&await wizardQuestion('여행딸깍 체험판 이용 안내','체험판 링크를 통해 앱을 사용하고 있습니다. 체험 종료: '+inviteDate(end)+' · '+TRIAL_WORK_INFO+' AI 작업 저장은 12시간당 최대 '+TRIAL_LIMIT+'회입니다. 한 브라우저에서 참여해 주세요. '+TRIAL_PERSONAL_NOTICE+' 등록 후 키를 삭제해도 체험판으로 복귀하지 않습니다.',[['yes','체험판 이용하기'],['no','닫기']])!=='yes')return;
  await reserveTrial(i);
 }
 const pack=await liveDecrypt(i,await inviteCall(i,path));
 if(pack.kind!==kind)throw Error('잘못된 초대 링크입니다.');
 if(kind==='trip'){if(pack.value?.type===GUIDE_ACCESS_TYPE)return acceptRoleGuideInvite(code,pack.value,end);return typeof pack.value==='string'?liveJoin(pack.value):joinGuidebookBundle(pack.value)}
 if(kind==='family'){
  pendingEncryptedHash='!'+pack.value;closeFamilyModal();
  byInviteId('fam-unlock-password').value='';
  byInviteId('family-unlock-modal').classList.remove('hidden');return;
 }
 if(kind!=='trial')throw Error('지원하지 않는 초대입니다.');
 if(localStorage.getItem(TRIAL_ENDED_STORE)||getSavedApiKeys().gemini)return;
 localStorage.setItem(TRIAL_STORE,JSON.stringify({code,end}));
 trialSession={id:i.id,end,key:pack.value,code};
 if(!getSavedApiKeys()[selectedProvider]){selectedProvider='gemini';selectProviderInWizard('gemini')}
 updateStep1AiStatusBadge();paintTrial();if(mode!=='restore'){closeFamilyModal();showToast('체험판이 등록되었습니다. 내 API 키를 등록해 개인 키를 사용할 수도 있어요.')}
}
async function enterInvite(code,mode){
 try{await acceptInvite(code.trim(),mode)}
 catch(e){await wizardQuestion('초대를 열지 못했습니다',wizardError(e),[['ok','확인']],e.diagnostic)}
}
function trialPeriod(){return Math.floor((Date.now()+32400000)/43200000)}
function trialQuota(){
 const period=trialPeriod(),name='yeogi.usage.'+trialSession.id;
 const saved=liveRead(name);
 return {name,period,count:saved.period===period?Math.max(0,Math.floor(Number(saved.count)||0)):0};
}
function trialActive(){return !!(trialSession&&Date.now()<trialSession.end&&liveRead(TRIAL_STORE).code===trialSession.code&&!localStorage.getItem(TRIAL_ENDED_STORE)&&selectedProvider==='gemini'&&!getSavedApiKeys().gemini)}
function availableKey(){if(isProxyMode()&&getValidGoogleAuthToken())return PROXY_SENTINEL;return (getSavedApiKeys()[selectedProvider]||'').trim()||(isProxyMode()?PROXY_SENTINEL:(trialActive()?trialSession.key:''))}
function paintTrial(){
 const bar=byInviteId('trialBar'),saved=liveRead(TRIAL_STORE);
 if(localStorage.getItem(TRIAL_ENDED_STORE)&&saved.code)localStorage.removeItem(TRIAL_STORE);
 bar.hidden=!saved.code||!!localStorage.getItem(TRIAL_ENDED_STORE);
 if(bar.hidden){trialSession=null;return}
 const expired=Date.now()>=saved.end;
 if(expired)trialSession=null;
 byInviteId('trialText').textContent=expired?'체험이 끝났습니다. 기존 여행은 계속 볼 수 있어요.':!trialSession?(getSavedApiKeys().gemini?'기존 API 키를 확인하거나 삭제한 후 체험 연결을 확인해 주세요.':'체험 연결을 확인하려면 새로고침해 주세요.'):!trialActive()?'체험 등록됨 · '+(getSavedApiKeys()[selectedProvider]?'기존 개인 키 사용 중':'Gemini 선택 시 체험 가능'):'체험 중 · '+Math.ceil((saved.end-Date.now())/DAY_MS)+'일 남음 · 생성 및 수정 '+Math.max(0,TRIAL_LIMIT-trialQuota().count)+'회 남음 · 한국 시간 0시와 낮 12시에 초기화';
}
async function restoreTrial(){
 const t=liveRead(TRIAL_STORE);paintTrial();
 if(!t.code||localStorage.getItem(TRIAL_ENDED_STORE))return;
 const personal=getSavedApiKeys().gemini;
 if(personal){
  // Legacy installations could save a personal key while a trial was active.
  try{await validatePersonalGeminiKey(personal);if(getSavedApiKeys().gemini===personal)terminateTrialOnPersonalKey()}catch{paintTrial()}
  return;
 }
 if(t.end>Date.now())try{await acceptInvite(t.code,'restore')}catch{paintTrial()}
}
async function makeTrial(btn){
 const el=byInviteId('tryKey'),key=el.value.trim();
 if(!key){showToast('공유할 Gemini API 키를 입력하세요.',true);return}
 btn.disabled=true;
 try{
 if(await wizardQuestion('체험 초대를 만들까요?','지금부터 60일 동안 최대 200개 브라우저에서 참여할 수 있어요. 링크를 가진 사람이 공유된 API 키를 확인할 수 있습니다. 이 키의 사용량과 비용은 배포자에게 귀속됩니다. 이미 전달된 키는 자동 폐기되지 않습니다. 필요 시 발급처에서 폐기하세요.',[['ok','초대 만들기'],['no','취소']])!=='ok')return;
 const result=await newInvite('trial',key);
 el.value='';localStorage.setItem('yeogi.sentTrial',JSON.stringify(result));showSentTrial();
 }catch(e){await wizardQuestion('초대 생성 실패',wizardError(e),[['ok','확인']],e.diagnostic)}finally{btn.disabled=false}
}
function showSentTrial(){
 const sent=liveRead('yeogi.sentTrial');
 byInviteId('sentTrial').hidden=!sent.url;
 if(sent.url){byInviteId('tryURL').value=sent.url;byInviteId('tryEnd').textContent='체험 종료일 · '+inviteDate(sent.end)}
}
inviteButtons('tryURL');
setInterval(paintTrial,30000);
window.addEventListener('storage',e=>{
 if(e.key===null||[TRIAL_STORE,TRIAL_ENDED_STORE,STORAGE_KEYS.API_KEYS].includes(e.key)||e.key?.startsWith('yeogi.usage.')){
  paintTrial();updateStep1AiStatusBadge();
  if(e.key===TRIAL_STORE&&e.newValue&&!trialSession&&!getSavedApiKeys().gemini)restoreTrial();
 }
});
window.addEventListener('hashchange',()=>{const h=location.hash;if(h.startsWith('#i=')){history.replaceState(null,'',location.pathname+location.search);enterInvite(h.slice(3),'link')}});
    // =========================================================================
    // 10. 초기 로드
    // =========================================================================
    window.addEventListener('DOMContentLoaded', async () => {
      renderSavedTripsHome();
      updateGuestSummary();

      const hash = window.location.hash || '';
if(hash.startsWith('#i=')){
 history.replaceState(null,'',location.pathname+location.search);
 await enterInvite(hash.slice(3),'link');
}
else if(hash.startsWith('#l=')){
 const s=hash.slice(3);
 if(!/^[a-zA-Z0-9_-]{75}$/.test(s)){showToast('초대 링크 전체를 다시 복사해 주세요.',true);return}
 await liveJoin(bytesToBase64Url(new TextEncoder().encode(JSON.stringify({v:2,room:s.slice(0,32),secret:s.slice(32)}))));
} else       if (hash.startsWith('#live=')) {
        await liveJoin(hash.slice(6));
      } else if (hash.startsWith('#family=')||hash.startsWith('#f=')) {
        pendingEncryptedHash = hash.startsWith("#f=")?"!"+hash.slice(3):hash.slice('#family='.length);
        document.getElementById('family-unlock-modal').classList.remove('hidden');
      } else if (hash.startsWith('#t=')) {
        await loadSharedTripFromToken(hash.slice('#t='.length));
      } else if (hash.startsWith('#share=')) {
        await loadSharedTripFromHash(hash.slice('#share='.length));
      }
if(!trialSession)await restoreTrial();
      paintProxyUi();
      if(isProxyMode()){
        await refreshProxyStatus();
        const curAuth = getStoredGoogleAuth();
        if (curAuth && !curAuth.isSession && !String(curAuth.token || '').startsWith('ys1.') && proxyStatus.hasSessionSecret) {
          await exchangeGoogleIdTokenForSession(curAuth.token);
          paintProxyUi();
        }
        if(canUseCloudSync())void syncTripsWithCloud({promptUploadLocal:false,silent:true});
      }
    });
