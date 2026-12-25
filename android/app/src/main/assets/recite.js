'use strict';
// Only the currently open card can accept recognition callbacks. Never serialize voice data.
let speech=null;
GLYPHS.mic='<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>';
GLYPHS.stop='<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>';
const speechPrompt=q=>q.a.replace(/\[\[figures\/p\d+\.png\]\]/g,'').trim();
function comparisonText(q){return speechPrompt(q)||get(q.id).reference||''}
function reciteEntry(q){
  return btn('voice:open',icon('mic',20)+'语音背诵'+icon('chevron-right',16),'voiceEntry wide');
}
function listening(){
  return speech&&['loading','listening','stopping'].includes(speech.phase);
}
function leaveSpeech(){
  const tmp=speech;speech=null;
  if(tmp?.token&&window.MayuanApp)MayuanApp.cancelVoice(tmp.token);
}
function closeSpeech(rate){
  leaveSpeech();page=stack.pop();
  if(rate){state.learn.show=true;action('rate:'+rate)}
  else paint(page.y||0);
}
function backFromSpeech(){
  if(listening()){
    const {id,text}=speech;leaveSpeech();
    if(!text){closeSpeech();return true}
    speech={id,text,phase:'edit',token:'',error:'已停止录音，可继续核对已识别内容。'};
    paint();
  }
  if(speech?.text)confirmAction('退出语音背诵？','返回这张卡片，清除本次转写。',()=>closeSpeech(),'退出');
  else closeSpeech();
  return true;
}
function beginSpeech(){
  if(!speech||listening())return;
  speech.error='';speech.phase='loading';speech.token='rec-'+Date.now()+'-'+(++voiceId);
  paint();
  try{
    if(!window.MayuanApp?.startVoice)throw Error('bridge');
    MayuanApp.startVoice(speech.token);
  }catch(e){voiceEvent(speech.token,'error','请在安卓应用中录音。也可以输入背诵内容进行比对。')}
}
let voiceId=0;
function voiceEvent(token,status,text){
  if(page.view!=='recite'||!speech||token!==speech.token||!listening())return;
  if(status==='partial'){
    const plain=String(text||'').trim().slice(0,5000);
    if(plain)speech.text=plain;
    const box=$('#transcribing');if(box){box.textContent=speech.text||'正在聆听…';box.scrollTop=box.scrollHeight}
    return;
  }
  if(status==='loading')return;
  if(status==='listening'){
    if(speech.phase==='stopping')return;
    speech.phase='listening';speech.started=Date.now();paint();
    const mic=$('.micPanel');
    if(mic&&mic.getBoundingClientRect().bottom>innerHeight-82)mic.scrollIntoView({block:'center'});
    return;
  }
  if(status!=='final'&&status!=='error')return;
  speech.token='';
  if(status==='error'){
    speech.error=String(text||'暂时无法录音，请检查麦克风权限。');speech.phase='edit';
  }else{
    speech.text=String(text||'').trim().slice(0,5000)||speech.text;
    if(!speech.text){speech.error='没有听清。请靠近麦克风重试，或输入背诵内容。';speech.phase='edit'}
    else speech.phase='results';
  }
  paint();showVoiceArea();
}
window.voiceEvent=voiceEvent;
function showVoiceArea(){
  const area=$('#speechArea');if(area?.getBoundingClientRect().top>innerHeight*.48)
    window.scrollTo(0,area.getBoundingClientRect().top+scrollY-76);
}
function stopSpeech(){
  if(speech?.phase!=='listening')return;
  speech.phase='stopping';paint(window.scrollY);
  try{MayuanApp.stopVoice(speech.token)}catch(e){voiceEvent(speech.token,'error','录音已停止，可以手动核对转写。')}
}
function clipResults(q){
  const original=`<section class="panel transcript"><div class="compareHead"><strong>我的转写</strong>${btn('voice:edit',icon('pencil-line',16)+'修正转写','textBtn')}</div><p>${esc(speech.text)}</p></section>`;
  const reference=`<div class="imageNote"><p class="caption">原资料仅含图片。可直接看图核对，或按自己的背诵顺序录入对照稿，保存后启用三色比对。</p>${btn('voice:ref',get(q.id).reference?'修改我的对照稿':'录入我的对照稿','soft wide')}</div>`;
  if(!comparisonText(q))return original+reference+solution(q);
  const match=compareRecitation(comparisonText(q),speech.text);
  const colors={ok:'正确',miss:'漏背',issue:'有出入'};
  const labels=Object.keys(colors).map(key=>`<span class="chip-${key}"><i></i>${colors[key]} <b>${match.counts[key]}</b></span>`).join('');
  const html=match.parts.map(p=>p.type==='extra'?`<span class="saidMore">＋${esc(p.heard)}</span>`:`<span class="word-${p.type}">${esc(p.text)}</span>`).join('');
  const issue=match.parts.filter(p=>p.type==='issue'&&p.heard&&p.text!==p.heard);
  const distinct=issue.map(p=>`<li><b>${esc(p.text)}</b>　听成「${esc(p.heard)}」</li>`).join('');
  const proportion=match.total?Math.round(100*match.counts.ok/match.total):0;
  return `<section class="panel compare">
    <div class="compareHead"><strong>${speechPrompt(q)?'原文对照':'我的对照稿'}</strong><small>字面匹配 ${proportion}%</small></div>
    <div class="legend">${labels}</div>
    <div class="annotated">${html}</div>
    ${match.counts.extra?`<p class="moreWords">带「＋」的是多说的内容，共 ${match.counts.extra} 字。</p>`:''}
    ${distinct?`<details class="heard"><summary>查看有出入的词句</summary><ul>${distinct}</ul></details>`:''}
    </section>
    ${original}${speechPrompt(q)?'':reference}
    <p class="caption">按字面顺序比对，忽略常见标点和分点序号。识别可能听错专业术语，同义表达也可能标黄，掌握程度由你判断。</p>
    ${q.warning?`<div class="warning">${esc(q.warning)}</div>`:''}
    ${q.a.includes('[[figures/')?`<div class="panel answer"><b>附图请单独核对</b>${rich(q.a.split('\n').filter(s=>s.startsWith('[[figures/')).join('\n'))}</div>`:''}`;
}
function reciteView(){
  const q=byId[speech.id],mode=speech.phase;
  let box,dock;
  const finished=mode==='results',editing=mode==='edit';
  if(finished){
    box=clipResults(q);
    dock=btn('voice:again',icon('rotate-ccw',16)+'再背一次')+btn('voice:grade','自评并继续 '+icon('arrow-right',16),'prime');
  }else if(editing){
    box=`<div class="write"><label for="spoken">背诵内容</label>
     ${speech.error?`<p class="micError">${esc(speech.error)}</p>`:''}
     <textarea id="spoken" maxlength="5000" placeholder="输入你背出的内容，或修正识别有误的词…">${esc(speech.text)}</textarea></div>`;
    dock=btn('voice:again',icon('mic',17)+'重新录音')+btn('voice:compare','对照原文','prime');
  }else{
    const active=mode==='listening',ready=mode==='ready';
    box=`<section class="micPanel panel">
      <div class="micSign ${active?'live':''}">${icon('mic',34)}</div>
      <h3>${ready?'准备好后，开始背诵':active?'正在听你背诵':mode==='loading'?'正在准备离线模型…':'正在整理转写…'}</h3>
      ${active?'<b id="speechTimer">00:00</b>':''}
      ${ready||mode==='loading'?`<p>中文识别在手机上完成，录音不保存。<br>首次使用需准备模型，请稍等片刻。</p>`:`<p id="transcribing">${esc(speech.text)||'正在聆听…'}</p>`}
      </section>
      ${q.a.includes('[[figures/')?`<p class="caption">${speechPrompt(q)?'仅比对文字部分，附图请自行核对。':get(q.id).reference?'本题将使用你录入的对照稿。':'本题答案仅含图片，可口述后看图核对。'}</p>`:''}
      ${ready?btn('voice:edit',icon('pencil-line',15)+'改用文字输入','textBtn center'):''}`;
    dock=ready?btn('voice:start',icon('mic')+'开始录音','prime'):active?btn('voice:stop',icon('stop')+'结束并比对','prime'):btn('voice:abort','取消本次录音','soft');
  }
  const question=q.q.length>100?`<details class="panel questionFold" ${!finished&&!editing?'open':''}><summary>${esc(q.title||'查看题目')}</summary>${rich(q.q)}</details>`:face(q,true,true);
  return shell(appHeader(finished?'背诵对照':'语音背诵','',true),question+`<div id="speechArea">${box}</div>`,'',dock);
}
function voiceAction(v){
  if(v==='open'){
    if(page.view!=='session'||page.mode!=='learn'||state.learn.show)return;
    const id=state.learn.ids[state.learn.at];
    speech={id,phase:'ready',text:'',token:'',error:''};go('recite');return;
  }
  if(page.view!=='recite'||!speech)return;
  switch(v){
    case 'start':return beginSpeech();
    case 'stop':return stopSpeech();
    case 'abort':{
      const id=speech.id;leaveSpeech();speech={id,phase:'ready',text:'',token:'',error:''};paint();return;
    }
    case 'edit':speech.error='';speech.phase='edit';paint();showVoiceArea();$('#spoken').focus();return;
    case 'compare':{
      const text=$('#spoken').value.trim();
      if(!text)return notifyUser('请先写下背诵内容');
      speech.text=text;speech.phase='results';paint();showVoiceArea();return;
    }
    case 'again':speech.text='';speech.phase='ready';speech.error='';return beginSpeech();
    case 'ref':{
      const q=byId[speech.id];
      if(speechPrompt(q))return;
      return showModal('edit',`<h2>我的对照稿</h2><p>按图表内容写下要背的文字。只在本题使用，原图保留。</p><div class="refSheet">${rich(q.a)}</div><textarea id="reference" maxlength="1500" placeholder="录入自己整理的文字…">${esc(get(q.id).reference||'')}</textarea><div class="pair">${btn('close','取消')+btn('voice:saveRef','保存并比对','prime')}</div>`);
    }
    case 'saveRef':{
      const ref=$('#reference').value.trim();
      set(speech.id,{reference:ref});closeModal();paint();showVoiceArea();return;
    }
    case 'grade':
      return showModal('chooseGrade',`<h2>这一题记住了吗？</h2><p>按实际掌握情况标记，继续下一题。</p><div class="pair">${[1,2,3].map(n=>btn('voice:g'+n,gradeNames[n],'mark m'+n)).join('')}</div>`);
    case 'g1':case 'g2':case 'g3':closeModal();return closeSpeech(Number(v[1]));
  }
}
document.addEventListener('input',e=>{if(e.target.id==='spoken'&&speech)speech.text=e.target.value});
setInterval(()=>{
  if(speech?.phase==='listening'&&$('#speechTimer')){
    const elapsed=Math.floor((Date.now()-speech.started)/1000);
    $('#speechTimer').textContent=timerText(elapsed);
  }
},500);

