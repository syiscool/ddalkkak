const Feedback102=(()=>{
 const el=id=>document.getElementById(id);
 const kinds={good:'👍 좋았어요',idea:'💡 기능 제안',hard:'😥 불편해요',bug:'🐛 오류 신고',other:'💬 기타'};
 const states={new:'미확인',review:'검토 중',seen:'확인 완료',done:'반영 완료'};
 const dlg=el('fb102'),form=el('fbForm'),message=el('fbMessage'),anon=el('fbAnon');
 let sending=false,identity='',device,pending=null,lastSent=0;
 const kind=()=>form.elements.kind.value;
 el('fbKinds').innerHTML=Object.entries(kinds).map(([k,v])=>
  `<label><input type="radio" name="kind" value="${k}" required><span>${v}</span></label>`).join('');
 function platform(){
  const u=navigator.userAgent;
  const os=/Android/i.test(u)?'Android':/iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?'iOS':/Windows/.test(u)?'Windows':/Mac/.test(u)?'macOS':'기타';
  const browser=/KAKAOTALK/i.test(u)?'카카오톡':/NAVER/i.test(u)?'네이버':/Edg/i.test(u)?'Edge':/Firefox|FxiOS/.test(u)?'Firefox':/Chrome|CriOS/.test(u)?'Chrome':/Safari/.test(u)?'Safari':'기타';
  const type=/Mobi|Android|iPhone|iPad/i.test(u)||os==='iOS'?'모바일':'PC';
  return {type,version:document.querySelector('[aria-label="앱 버전"]').textContent.trim(),os,browser,screen:innerWidth+'×'+innerHeight};
 }
 function paint(){
  el('fbStatus').textContent='';
  el('fbCount').textContent=message.value.length+' / 1,000';
  el('fbDeviceRow').hidden=kind()!=='bug';
  if(kind()!=='bug')el('fbDevice').checked=false;
  el('fbIdentity').textContent=anon.checked?
    '이메일과 여행 정보는 보내지 않아요. 반복 제출 방지용 네트워크 식별값은 의견과 별도로 집계해요.'+(identity?'':' 로그인하면 이메일을 함께 보낼 수도 있어요.'):
    '관리자에게 구글 계정 이메일('+identity+')이 함께 전달돼요.';
 }
 function open(){
  form.reset();pending=null;
  identity=getValidGoogleAuthToken()?accountName():'';
  anon.checked=true;anon.disabled=!identity;
  device=platform();el('fbPreview').textContent=Object.values(device).join(' · ');
  el('fbStatus').textContent='';paint();dlg.showModal();
 }
 form.oninput=paint;
 form.onchange=paint;
 el('fbClose').onclick=el('fbCancel').onclick=()=>{if(!sending)dlg.close()};
 dlg.oncancel=e=>{if(sending)e.preventDefault()};
 dlg.onclose=()=>{form.reset();pending=null;identity='';el('fbIdentity').textContent=''};
 async function api(path,token,body){
  const host=getProxyWorkerUrl();
  if(!host)throw Error('의견을 받을 서버가 연결되지 않았어요.');
  const headers={};
  if(token)headers.Authorization='Bearer '+token;
  if(body)headers['Content-Type']='application/json';
  let res;
  try{
   res=await fetch(host+'/api/'+path,{method:body?'POST':'GET',headers,credentials:'omit',referrerPolicy:'no-referrer',
    cache:'no-store',signal:AbortSignal.timeout(15000),body:body?JSON.stringify(body):undefined});
  }catch{throw Error('연결을 확인하고 다시 시도해 주세요.')}
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data)throw Error(data?.message||'서버에서 처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
  return data;
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  if(sending)return;
  const status=el('fbStatus'),send=el('fbSend');
  const token=anon.checked?'':getValidGoogleAuthToken();
  if(!message.value.trim()){status.textContent='의견을 적어 주세요.';message.focus();return}
  if(!anon.checked&&(!token||identity!==accountName())){status.textContent='계정이 바뀌었어요. 익명으로 보내거나 다시 열어 주세요.';return}
  if(Date.now()-lastSent<15000){status.textContent='방금 접수했어요. 15초 후 다시 보내 주세요.';return}
  const body={kind:kind(),anonymous:anon.checked,message:message.value.trim()};
  if(kind()==='bug'&&el('fbDevice').checked)body.device=device;
  const signature=JSON.stringify(body);
  if(pending?.signature!==signature)pending={signature,id:crypto.randomUUID()};
  sending=true;send.disabled=true;status.textContent='';send.textContent='보내는 중…';
  const controls=[...form.elements].filter(x=>!x.disabled);
  controls.forEach(x=>x.disabled=true);
  try{
   const result=await api('feedback',token,{...body,requestId:pending.id});
   if(!result.ok)throw Error('접수를 확인하지 못했어요. 다시 시도해 주세요.');
   lastSent=Date.now();dlg.close();showToast('한마디 고맙습니다! 보내주신 의견을 확인할게요.');
  }catch(err){status.textContent=err.message}
  finally{sending=false;controls.forEach(x=>x.disabled=false);send.disabled=false;send.textContent='의견 보내기'}
 };
 const out=el('results82'),dash=el('dash82');
 let tab=false,filter={},pages=[0];
 function select(active){
  tab=active;
  el('adminInbox102').setAttribute('aria-pressed',String(active));
  el('adminStats102').setAttribute('aria-pressed',String(!active));
 }
 function reset(){filter={};pages=[0];select(false);el('adminInbox102').textContent='사용자 의견'}
 function badge(n){el('adminInbox102').textContent='사용자 의견'+(n?' · '+n+'건 미확인':'')}
 function stats(){
  select(false);
  const token=getValidGoogleAuthToken();
  if(token)api('admin/feedback?count=1',token).then(d=>{
   if(dash.open&&!tab&&token===getValidGoogleAuthToken())badge(d.unread);
  }).catch(()=>{});
 }
 const options=(dict,chosen)=>Object.entries(dict).map(([k,v])=>`<option value="${k}" ${k===chosen?'selected':''}>${v}</option>`).join('');
 const stamp=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 const url=before=>'admin/feedback?'+new URLSearchParams({...filter,before});
 const csvCell=v=>{
  let s=String(v??'');
  if(/^[\s\uFEFF]*[=+@\-]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 };
 async function download(token,valid){
  const lines=[['접수일(한국 시간)','분류','의견','상태','기기 정보','관리자 메모']];
  let before=0;
  do{
   const data=await api(url(before),token);
   if(!valid())return;
   for(const row of data.rows)lines.push([stamp(row.created),kinds[row.kind],row.message,states[row.state],row.device,row.note]);
   before=data.next;
  }while(before);
  const csv='\uFEFF'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.download='여행딸깍-사용자-의견.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
 }
 async function inbox(){
  const token=getValidGoogleAuthToken();
  if(!token||!activeLibrary||activeLibrary!==accountName())return hideAdmin82();
  const seq=++adminSeq82;
  select(true);
  const valid=()=>dash.open&&tab&&seq===adminSeq82&&token===getValidGoogleAuthToken();
  out.textContent='의견을 불러오고 있어요…';
  try{
   const data=await api(url(pages.at(-1)),token);
   if(!valid())return;
   if(!Array.isArray(data.rows))throw Error('서버 버전을 확인해 주세요.');
   if(!data.rows.length&&pages.length>1){pages.pop();return inbox()}
   badge(data.unread);
   out.innerHTML=`<div class="fb-tools">
    <select id="fbFilter" aria-label="의견 분류"><option value="">모든 분류</option>${options(kinds,filter.kind)}</select>
    <select id="fbState" aria-label="처리 상태"><option value="">모든 상태</option>${options(states,filter.state)}</select>
    <button id="fbCsv" ${data.rows.length?'':'disabled'}>CSV 저장</button></div>
    <p>접수 시간은 한국 기준입니다. CSV에는 선택한 조건의 모든 의견과 관리자 메모가 포함돼요. 이메일은 제외됩니다.</p>
    <div class="fb-list"></div><div class="fb-tools">
    <button id="fbPrev" ${pages.length===1?'disabled':''}>이전</button>${pages.length}쪽
    <button id="fbNext" ${!data.next?'disabled':''}>다음</button></div>`;
   const list=out.querySelector('.fb-list');
   if(!data.rows.length)list.textContent='해당하는 의견이 없어요.';
   el('fbFilter').onchange=el('fbState').onchange=()=>{
    filter={kind:el('fbFilter').value,state:el('fbState').value};pages=[0];inbox();
   };
   el('fbPrev').onclick=()=>{pages.pop();inbox()};
   el('fbNext').onclick=()=>{pages.push(data.next);inbox()};
   el('fbCsv').onclick=async e=>{
    const button=e.target;button.disabled=true;
    try{await download(token,valid)}catch(err){if(valid())button.textContent='저장 실패 · 다시 시도'}
    finally{button.disabled=false}
   };
   for(const row of data.rows){
    const item=document.createElement('details');
    item.innerHTML=`<summary><strong>${kinds[row.kind]} · ${states[row.state]}</strong> <small>${stamp(row.created)}</small><br>${escapeHtml(row.message.slice(0,60))}${row.message.length>60?'…':''}</summary>
     <div class="fb-body">${escapeHtml(row.message)}</div>
     <small>${escapeHtml(row.email||'익명')} ${escapeHtml(row.device)}</small>
     <label>처리 상태<select>${options(states,row.state)}</select></label>
     <label>관리자 메모<textarea rows="2" maxlength="1000">${escapeHtml(row.note)}</textarea></label>
     <div class="fb-buttons"><button class="fb-danger">삭제</button><button class="fb-save">저장</button></div>
     <div class="fb-note" role="status"></div>`;
    list.append(item);
    const del=item.querySelector('.fb-danger'),save=item.querySelector('.fb-save'),status=item.querySelector('.fb-note');
    async function update(action){
     if(!valid())return;
     del.disabled=save.disabled=true;
     try{
      await api('admin/feedback',token,{action,id:row.id,rev:row.rev,state:item.querySelector('select').value,note:item.querySelector('textarea').value});
      if(valid())await inbox();
     }catch(err){status.textContent=err.message;del.disabled=save.disabled=false}
    }
    save.onclick=()=>update('save');
    del.onclick=()=>{
     status.textContent='이 의견과 메모를 삭제할까요? 복구할 수 없어요. ';
     const yes=document.createElement('button'),no=document.createElement('button');
     yes.textContent='삭제 확인';no.textContent='취소';status.append(yes,no);
     no.onclick=()=>status.replaceChildren();
     yes.onclick=()=>{status.replaceChildren();update('delete')};
    };
   }
  }catch(err){if(valid())out.textContent=err.message}
 }
 return {open,reset,inbox,stats,refresh:()=>tab?inbox():loadAdmin82()};
})();
