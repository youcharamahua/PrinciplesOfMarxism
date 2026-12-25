'use strict';
const $=s=>document.querySelector(s);
const LICENSE="Lucide icons (https://lucide.dev)\nISC License\n\nCopyright (c) 2022, Lucide Contributors\n\nPermission to use, copy, modify, and/or distribute this software for any\npurpose with or without fee is hereby granted, provided that the above\ncopyright notice and this permission notice appear in all copies.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\" AND THE AUTHOR DISCLAIMS ALL WARRANTIES\nWITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF\nMERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR\nANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES\nWHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN\nACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF\nOR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.\n\nFor icons derived from Feather, MIT License\n\nCopyright (c) 2013-2022 Cole Bemis\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n";
const app=$('#app'), modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=(values,selected)=>Object.entries(values).map(([k,v])=>`<option value="${esc(k)}" ${selected===k?'selected':''}>${esc(v)}</option>`).join('');
Object.assign(GLYPHS,{
 balance:'<path d="M12 3v17M6 21h12M3 7l9-2 9 2M5 7l-4 8q4 4 8 0L5 7m14 0-4 8q4 4 8 0zM1 15h8m6 0h8"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v5m8-5v5M3 11h18m-13 4h1m4 0h3"/>',
 cards:'<path d="m9 4 1-1 10 3 1 2-3 12-1 1-4-1"/><rect x="3" y="6" width="12" height="15" rx="2"/>',
 pause:'<path d="M8 4v16M16 4v16"/>'
});
const icon=(name,size=20)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${GLYPHS[name]||''}</svg>`;
const btn=(a,label,cls='soft',more='')=>`<button class="${cls}" data-a="${esc(a)}" ${more}>${label}</button>`;
const ib=(a,i,label,cls='')=>btn(a,icon(i,22),'iconBtn '+cls,`aria-label="${esc(label)}"`);
const arrow=()=>icon('chevron-right',17);
const book=s=>`<span class="book ${s}">${icon(SUBJECTS[s].icon,23)}<i></i></span>`;
const line=(a,i,title,side='')=>btn(a,`${icon(i)}<span>${title}</span><small>${side}</small>${arrow()}`,'line');
const bar=(n,total)=>`<div class="bar"><i style="width:${total?n/total*100:0}%"></i></div>`;
const subLabel=s=>SUBJECTS[s]?.short||'马原';
const levelTag=q=>{let i=get(q.id);return `${i.star?icon('star',15):''}${i.note?icon('sticky-note',15):''}${i.level?`<em class="l${i.level}">${gradeNames[i.level]}</em>`:''}`};
const count=type=>visible({type}).length;
const h2=(title,tail='')=>`<div class="heading"><h2>${title}</h2>${tail}</div>`;
const blank=(title,hint='',cta='')=>`<div class="blank">${icon('book-open',35)}<h3>${title}</h3><p>${hint}</p>${cta}</div>`;
const themeBtn=()=>ib('theme',state.dark?'sun':'moon',state.dark?'日间模式':'夜间模式');

let page={view:'learn'},stack=[],afterConfirm=null,modalType='',toastId,roundDone=null;
let latestRows=[];
const groupHints={marx:CHAPTERS.map(c=>c.chapter?c.title:c.sub)};
let fQuiz={...emptyFilter(),n:10};
function notifyUser(t){
  clearTimeout(toastId);$('#toast').textContent=t;$('#toast').classList.add('show');
  toastId=setTimeout(()=>$('#toast').classList.remove('show'),2300);
}
window.notifyUser=notifyUser;
function theme(){
  document.documentElement.dataset.mode=state.dark?'dark':'light';
  document.documentElement.style.setProperty('--read',[15,17,20][state.size]+'px');
  if(window.MayuanApp)MayuanApp.setDark(state.dark);
}
function showModal(type,body){
  modalType=type;document.body.classList.add('locked');
  modal.innerHTML=`<div class="shade" data-a="close"></div><section role="dialog" aria-modal="true" class="sheet ${type}">${body}</section>`;
}
function closeModal(){
  document.body.classList.remove('locked');modal.innerHTML='';modalType='';afterConfirm=null;
}
function confirmAction(title,text,act,yes='确定'){
  afterConfirm=act;
  showModal('confirm',`<h2>${title}</h2><p>${esc(text)}</p><div class="pair">${btn('close','取消')+btn('yes',esc(yes),'prime')}</div>`);
}
function go(view,args={},root=false){
  if(page.view==='recite')leaveSpeech();
  if(root)stack=[];
  else stack.push({...page,y:window.scrollY});
  page={view,...args};paint();
}
function back(){
  if(modalType){closeModal();return true}
  if(page.view==='recite')return backFromSpeech();
  if(page.view==='session'){save();notifyUser('进度已保存，随时可以继续')}
  if(stack.length){page=stack.pop();paint(page.y);return true}
  if(course&&page.view!=='learn'){go('learn',{},true);return true}
  
  return false;
}
window.onNativeBack=back;
function appHeader(title,tail='',canBack=stack.length>0,cls=''){
  return `<header class="${cls}">${canBack?ib('back','arrow-left','返回'):''}<h1>${title}</h1><div class="hBtns">${tail}</div></header>`;
}
function nav(active){
  return `<nav>${[['learn','cards','背诵'],['lib','book-open','题库'],['quiz','dice-5','抽考'],['me','notebook-pen','手记']].map(([a,i,t])=>btn('tab:'+a,icon(i,23)+t,active===a?'navOn':'')).join('')}</nav>`;
}
function shell(head,body,active,dock=''){
  return head+`<main class="${dock?'withDock':''}">${body}</main>`+(dock?`<footer>${dock}</footer>`:active?nav(active):'');
}
function paint(y=0){
  theme();
  const view={library,read,lib,learn,quiz:quizSettings,me:mine,settings,recite:reciteView,session,result,history:historyPage,detail,recap};
  app.innerHTML=view[page.view]();
  window.scrollTo(0,y||0);

}
function courseHeader(title,tail=''){
  return appHeader(title,tail,stack.length>0);
}
function resumeBox(mode){
  const x=state[mode];
  return btn('resume:'+mode,`${icon('play',18)}<span>继续${mode==='quiz'?'抽考':'背诵'} · ${esc(x.label)}</span><small>${x.at+1}/${x.ids.length}</small>${arrow()}`,'resume');
}
function learn(){
  const m=SUBJECTS[course], seen=count('seen'),run=state.learn;
  const lines=groups(course).map((g,k)=>{
    const r=visible({group:g});
    return btn('chapter:'+k,`<div class="flex">${esc(g)}${groupHints[course]?`<div class="groupHint">${groupHints[course][k]}</div>`:''}</div><small>${r.filter(q=>get(q.id).level===3).length} / ${r.length} 已掌握</small>${arrow()}`,'group');
  }).join('');
  const resume=run?esc(run.label)+' · '+(run.at+1)+' / '+run.ids.length:m.hint;
  return shell(appHeader('<img class="logo" src="mark.svg" alt="">马原手记',themeBtn()+ib('settings','settings-2','设置'),false,'brand'),`<section class="hero learnHero"><div class="date">${resume}</div><div class="heroTitle">${run||seen?`今日已学 <b>${seen}</b> 题`:'今天背 <b>10</b> 题'}</div>
   ${btn(run?'resume:learn':'daily',(run?'继续背诵':seen?'再背 10 题':'开始背诵')+icon('arrow-right',17),'prime')}
   <img alt="" src="marx.webp"></section>`+
   `<div class="practiceLinks">${[['pending','clock-3','待复习'],['star','star','收藏'],['wrong','book-marked','错题']].map(([type,ic,text])=>btn('practice:'+type,icon(ic,17)+text+' '+count(type),'soft')).join('')}</div>`+
   highlights()+h2('按章节背诵',btn('subLearn',icon('list-ordered',15)+'全书顺背','textBtn'))+
   `<section class="panel">${lines}</section>`,'learn');
}
function chips(selected,name,labels){
  return `<div class="chips">${Object.entries(labels).map(([v,t])=>btn(name+':'+v,esc(t),selected===v?'active':'')).join('')}</div>`;
}

const select=(id,choices,v)=>`<label class="select"><select id="${id}" aria-label="${id==='group'?'章节':id==='deck'?'题型':'学习状态'}">${options(choices,v)}</select>${icon('chevron-down',15)}</label>`;
const groupNames=s=>Object.assign({'':'全部章节'},s?Object.fromEntries(groups(s).map(g=>[g,g])):{});
function listPage(type='all',root=false){go('lib',{f:{...emptyFilter(),type}},root)}
function lib(){
  const f=page.f;
  return shell(courseHeader(f.type==='all'?'题库':typeTitles[f.type],ib('toggleOrder',page.shuffled?'shuffle':'list-ordered',page.shuffled?'切换顺序':'切换乱序')),
    `<div class="find">${icon('search',18)}<input type="search" autocapitalize="off" autocomplete="off" id="find" maxlength="60" value="${esc(f.kw)}" placeholder="在${subLabel(course)}中搜索题目、答案或笔记" aria-label="搜索题目"></div>
    <div class="filters">${select('group',groupNames(course),f.group)}${select('deck',decks,f.deck)}${select('type',types,f.type)}</div>
    <div id="results">${listResults()}</div>`,stack.length?'':'lib');
}
function listResults(){
  const f=page.f;
  latestRows=visible(f);if(page.shuffled)latestRows=shuffle(latestRows);
  const label=f.type==='note'?'笔记':'题目';
  if(!latestRows.length){
    const msg={pending:'背诵时选择「没记住」或「不熟悉」，就会收在这里。',wrong:'抽考后自评为答错或不完整的题目会收在这里。',star:'点题目右上角的星标，就能把它收藏起来。',note:'打开题目后点右上角的笔，可以记下自己的理解。',ok:'背诵或抽考后，标记掌握的题会出现在这里。',seen:'今天还没复习，先从 10 道题开始吧。'};
    return blank('这里暂时没有题目',f.kw||f.group?'试试其他关键词或章节。':msg[f.type]||'换个筛选条件试试。',btn('clearFilters','查看全部题目'));
  }
  return `<div class="resultsTitle"><span>${page.shuffled?'乱序':'共'} ${latestRows.length} 道${label==='笔记'?'笔记题':'题'}</span>${btn('studySet','背这组题 '+icon('arrow-right',15),'textBtn')}</div>
    <div class="panel results">${latestRows.map((q,i)=>row(q,i,f.type==='note'?get(q.id).note:'')).join('')}</div>`;
}
function row(q,i,note='',suffix=''){
  const label=q.title||q.q;
  return btn('open:'+q.id,`<div class="lineInfo"><small>${pad(i+1)}　${subLabel(q.subject)} · ${esc(q.group)} · ${esc(q.kind)}</small>${suffix||levelTag(q)}</div><div class="rowTitle">${esc(label)}</div>${note?`<div class="rowNote">${esc(note)}</div>`:''}`,'questionRow');
}


function quizSettings(){
  const f=fQuiz, rows=unique(visible(f)),n=rows.length;
  const qty=Math.min(f.n||n,n);
  const scope={all:'全部题目',new:'未学习',pending:'待复习',wrong:'错题本',star:'收藏夹',note:'有笔记',ok:'已掌握',seen:'今日已学'};
  return shell(courseHeader('抽考',btn('history','抽考记录'+icon('history',17),'textBtn')),
    (state.quiz?resumeBox('quiz'):'')+
    `<section class="ticket"><div><small>本轮抽考</small><h2><b>${qty}</b> 道题</h2><span>随机抽取 · 同一轮题干不重复</span></div>${icon('dice-5',64)}</section>
    <div class="panel settings">
    
    ${f.sub?`<div class="selectLine"><label for="group">章节</label>${select('group',groupNames(f.sub),f.group)}</div>`:''}
    <div class="selectLine"><label for="deck">专项练习</label>${select('deck',decks,f.deck)}</div><div class="selectLine"><label for="type">出题范围</label>${select('type',scope,f.type)}</div>
    ${f.kw?btn('removeKW','关键词　'+esc(f.kw)+icon('x',15),'mini'):''}
    <h3>抽考题量<small>可抽 ${n} 题</small></h3>
    ${chips('n'+f.n,'qty',{n5:'5 题',n10:'10 题',n20:'20 题',n0:'全部'})}
    </div>
    <p class="caption">${n?'可以口述，也可以写下要点。逐题对照答案自评，自评答错或漏答的题会自动进入错题本。':'当前范围没有可抽考的题目，请切换章节或题型。'}</p>
    ${btn('startQuiz',icon('shuffle')+`开始抽考${qty?' · '+qty+' 题':''}`,'prime wide',qty?'':'disabled')}`,'quiz');
}
function labelOf(f){
  return [subLabel(f.sub),f.group,f.deck?decks[f.deck]:'',f.type!=='all'?types[f.type]:'',f.kw?'搜索结果':''].filter(Boolean).join(' · ');
}
function start(mode,rows,label){
  if(!rows.length||rows.some(q=>q.subject!==course))return notifyUser('当前范围还没有题目');
  const act=()=>{
    state[mode]=newSession(rows.map(q=>q.id),label);save();go('session',{mode});
  };
  if(state[mode]){
    const old=state[mode];
    confirmAction('开始新一轮？',`「${old.label}」还有未完成的题目。已标记的掌握程度会保留，开始后会替换这轮进度。`,act,'开始新一轮');
  }else act();
}
function tags(q){return [q.group,q.kind!==q.group?q.kind:'',q.number?'第 '+q.number+' 题':'',q.exam?'历年考点':''].filter(Boolean).map(esc).join(' · ')}
function cardTools(q){
  const s=get(q.id);
  return ib('note:'+q.id,'square-pen',s.note?'编辑笔记':'记笔记',s.note?'on':'')+ib('star:'+q.id,'star',s.star?'取消收藏':'收藏',s.star?'fav':'');
}
function rich(txt){
  return txt.split('\n').map(s=>{
    return s?`<p>${esc(s)}</p>`:'';
  }).join('');
}
function solution(q){
  const note=get(q.id).note;
  return `<section class="panel answer" id="solution"><div class="answerHead">${icon('book-open-text',18)}参考答案</div>
    <div class="rich">${solutionBody(q)}</div>
    ${q.warning?`<div class="warning"><b>${icon('circle-alert',16)}参考答案提示</b>${esc(q.warning)}</div>`:''}
    <div class="source">教材 ${esc(q.pages)} 页 ${q.year?" · "+esc(q.year):""} ${q.lesson&&page.view!=='session'?btn("read:"+q.lesson,"查看讲义","textBtn"):""}</div></section>
    ${note?btn('note:'+q.id,`<b>${icon('sticky-note',17)} 我的笔记</b><div>${esc(note)}</div>`,'memo'):''}`;
}
function face(q,shown,review=false){
  const term=q.kind==='名词解释';
  const short=q.q.length<70;
  return `<section class="panel face ${term?'term':short?'shortQ':'longQ'} ${!shown&&!review?'hiddenAnswer':''}" ${!shown&&!review?'data-a="reveal"':''}>
    <div class="tags">${tags(q)}</div><div class="stem">${term?`<small>请解释下列名词</small>`:''}${rich(q.q)}</div>
    ${!shown&&!review?`<div class="tap">${icon('eye',18)} 轻触卡片查看答案</div>`:''}</section>`;
}
function paragraphs(q){return q.a.split('\n').filter(s=>s.trim())}
function shownHints(q,n){
  const all=paragraphs(q);
  return `<section class="panel answer hints"><div class="answerHead">${icon('lightbulb',18)}逐段提示　${n} / ${all.length}</div>
    <div class="rich">${rich(all.slice(0,n).join('\n'))}</div>
    <div class="moreHint">还有 ${all.length-n} 段，先自己想一想</div></section>`;
}
function session(){
  const mode=page.mode,run=state[mode],exam=mode==='quiz';
  const id=run.ids[run.at],q=byId[id],n=run.ids.length,idx=run.at+1;
  const trace=`<div class="trace"><div>${exam?`${icon('clock-3',16)}<span id="clock">${timerText(run.seconds)}</span>`:btn('jump',icon('layout-grid',17)+' 选题','jump')}<strong>${idx}<small> / ${n}</small></strong>
    ${exam?btn('back','暂存退出','jump'):btn('mix',icon('shuffle',16)+' 乱序','jump')}</div>${bar(idx,n)}</div>`;
  const input=exam?`<div class="write"><label for="draft">${icon('pencil-line',17)} 我的作答<small>${run.show?'已交卷':'可选，口述也可以'}</small></label>
    ${run.show?`<p>${esc(run.draft)||'本题采用口述作答'}</p>`:`<textarea id="draft" maxlength="4000" placeholder="先凭记忆写下关键词或思路…">${esc(run.draft)}</textarea>`}</div>`:'';
  const show=run.show;
  const hasHints=!exam&&paragraphs(q).length>1;
  const hints=hasHints&&!show?(page.hints||0):0;
  const dock=show?[1,2,3].map((i)=>btn('rate:'+i,icon(['','x','rotate-ccw','check'][i],17)+(exam?scores:gradeNames)[i],'mark m'+i)).join(''):
    (exam?'':btn('prev',hasHints?'上一题':icon('chevron-left',16)+'上一题','soft',run.at?'':'disabled'))+
    (hasHints?btn('step',hints?'提示下一段':'逐段提示','soft hintBtn'):'')+
    btn('reveal',icon('eye',19)+(exam?'交卷并核对':'查看答案'),'prime');
  return shell(appHeader(exam?'随机抽考':'记忆卡片',cardTools(q),true),
    trace+face(q,show||hints,exam)+(!exam&&!show?reciteEntry(q):'')+input+(hints?shownHints(q,hints):'')+(show?solution(q)+btn('hide',icon('eye-off',16)+' 收起答案','textBtn center'):'')+
    (show?`<p class="caption center">${exam?'请对照答案自评，记录后自动进入下一题。':'选择记忆程度，自动进入下一题。'}</p>`:''),'',dock);
}
function detail(){
  const q=byId[page.id];
  const entry=page.fromReview;
  const previous=page.previous;
  const answer=previous?`<div class="write"><label>${icon('pen-line',16)} 当时的作答</label><p>${esc(previous)}</p></div>`:'';
  return shell(appHeader(entry?'抽考复盘':'题目详情',cardTools(q),true),
    face(q,true,true)+answer+solution(q)+`<p class="caption">当前状态 · ${gradeNames[get(q.id).level||0]}　已练 ${get(q.id).times||0} 次</p>`,'',
    btn('practiceThis',icon('cards',18)+'单题背诵')+btn('markWeak',icon('clock-3',17)+(get(q.id).level===1||get(q.id).level===2?'标为已掌握':'加入待复习'),'prime'));
}
function doneRound(run,mode){
  const rec={ids:run.ids,label:run.label,marks:run.marks,answers:run.answers,seconds:run.seconds,time:Date.now()};
  if(mode==='quiz'){storeExam(rec);trimAnswers()}
  state[mode]=null;save();
  page={view:'result',rec,exam:mode==='quiz'};paint();
}
function result(){
  const r=page.rec,n=r.ids.length,exam=page.exam;
  const success=r.ids.filter(id=>r.marks[id]===3).length;
  const partial=r.ids.filter(id=>r.marks[id]===2).length;
  const missed=n-success;
  const unmarked=r.ids.filter(id=>!r.marks[id]).length;
  const title=exam?'抽考结果':unmarked?'本轮小结':'本轮背诵完成';
  const countTitle=exam?'答对率':'掌握率';
  return shell(appHeader(title,'',true),
    `<div class="panel summary"><div class="circle" style="--pct:${success/n*100}%"><div><b>${Math.round(success/n*100)}%</b>${countTitle}</div></div><h2>${esc(r.label)}</h2>
    <small>共 ${n} 题${exam?' · 用时 '+timerText(r.seconds):''}${unmarked?' · '+unmarked+' 道未标记':''}</small>
    <div class="counts">${[success,partial,n-success-partial-unmarked].map((x,k)=>`<div><strong>${x}</strong>${(exam?scores:gradeNames)[3-k]}</div>`).join('')}</div></div>
    ${missed?btn('retry',icon('rotate-ccw',18)+`再练未掌握的 ${missed} 题`,'prime wide'):btn('redo',icon('rotate-ccw',18)+'再来一轮','prime wide')}
    ${btn(exam?'tab:quiz':'tab:learn',exam?'回到抽考':'回到背诵','soft wide')}
    ${h2('逐题回顾')}<div class="panel results">${r.ids.map((id,i)=>row(byId[id],i,'',`<em class="l${r.marks[id]||0}">${(exam?scores:gradeNames)[r.marks[id]||0]}</em>`)).join('')}</div>`,'');
}
function historyPage(){
  const body=historyHere().map((r,i)=>{
    const ok=r.ids.filter(id=>r.marks[id]===3).length;
    return btn('record:'+i,`<div class="flex"><h3>${esc(r.label)}</h3><small>${readable(r.time)} · ${timerText(r.seconds)}</small></div><b>${ok} / ${r.ids.length} 答对</b>${arrow()}`,'record');
  }).join('');
  return shell(appHeader('抽考记录','',true),body?`<div class="panel">${body}</div><p class="caption center">仅在本机保留最近 40 次抽考记录。文字作答优先保留最近的 15 万字。</p>`:blank('还没有抽考记录','完成一轮抽考后，在这里回顾每一道题。',btn('tab:quiz','去抽考')),'');
}
function mine(){
  const stats=[['seen','今日已学'],['ok','已掌握'],['pending','待复习']];
  return shell(courseHeader('手记',ib('settings','settings-2','全局设置')),`<div class="profile panel">${book(course)}<div><h2>${SUBJECTS[course].name}</h2><small>学习记录 · ${count('all')} 道题</small></div></div>
    <div class="stats panel">${stats.map(([key,label])=>btn('list:'+key,`<b>${count(key)}</b>${label}`,'stat')).join('')}</div>
    <div class="panel lines">${line('list:star','star','我的收藏',count('star'))+line('list:note','sticky-note','我的笔记',count('note'))+line('list:wrong','book-marked','错题本',count('wrong'))+line('history','history','抽考记录',historyHere().length)}</div>`,'me');
}
function settings(){
  return shell(appHeader('全局设置','',true),`<div class="panel lines">${line('size','a-large-small','题目字号',['小','标准','大'][state.size])+line('theme',state.dark?'sun':'moon','夜间模式',state.dark?'已开启':'已关闭')}</div>
    ${h2('学习记录备份')}
    <div class="panel lines">${line('export','download','导出学习记录')+line('import','upload','导入学习记录')+line('about','info','资料与说明','1.0.0')}</div>
    <p class="caption">学习记录保存在本机。备份包含马原安卓版的进度、笔记和作答。语音识别离线完成，录音和背诵转写不写入备份。</p>`,'');
}
function recap(){
  return shell(appHeader('资料与说明','',true),`<div class="panel about"><h2>马原手记</h2><p>期末复习版 1.0.0 · 离线使用</p>
    <p>配合《马克思主义基本原理（2023年版）》使用。导论至第七章共 26 节讲义，397 张练习卡片。其中 57 个考点附有历年标注。</p>
    <p>思考题按教材顺序重述。参考答案供学习讨论，具体以教材和课程要求为准。</p>
    <h3>记忆与自评</h3>
    <p>每日练习优先安排待复习题和未学习题。选择「没记住」或「不熟悉」会加入待复习。抽考采用自评，答错或不完整计入错题本。标为已掌握或答对后移出，已完成的抽考记录保持不变。</p>
    <p>导出文件含笔记、进度和抽考作答。请妥善保管。</p>
    <h3>语音背诵</h3><p>使用 Vosk 中文小模型 0.22 离线识别，首次使用需准备模型。对照结果按文字顺序标注，不判断语义。可修正转写后重新比对。</p><p>识别引擎及模型来源 alphacephei.com/vosk，第三方许可随安装包提供。</p>
    <p>图标采用 Lucide，遵循 ISC 许可。${btn('license','查看许可','mini')}</p>
    </div>`,'');
}


function showNote(id){
  showModal('edit',`<h2>我的笔记</h2><p>${esc((byId[id].title||byId[id].q).slice(0,60))}</p>
    <textarea id="note" maxlength="2000" placeholder="记下难点、口诀或自己的理解…">${esc(get(id).note||'')}</textarea>
    <div class="pair">${btn('close','取消')+btn('saveNote:'+id,'保存笔记','prime')}</div>`);
  $('#note').focus();
}
function goCard(r,idx){
  page.hints=0;r.at=idx;r.show=false;r.draft='';save();paint();
}
function restoreFile(raw){
  try{
    const next=restore(raw);
    confirmAction('恢复备份？',`备份中有 ${Object.keys(next.items).length} 条题目记录和 ${next.history.length} 次抽考。恢复后将覆盖本机现有进度和笔记。`,
      ()=>{state=next;save();fQuiz={...emptyFilter(),n:10};go('learn',{},true);notifyUser('已恢复学习记录')},'确认恢复');
  }catch(e){notifyUser('无法识别，请选择马原手记导出的备份')}
}
window.handleBackup=restoreFile;
function action(key){
  const [a,v]=key.split(':');
  if(a==='voice')return voiceAction(v);
  const mode=page.mode,r=mode?state[mode]:null;
  switch(a){
    case 'back':return back();
    case 'tab':
      if(!course)return;
      if(v==='lib')return listPage('all',true);
      if(v==='quiz')fQuiz={...emptyFilter(),n:10};
      if(['me','learn','quiz'].includes(v))return go(v,{},true);
      return;
    case 'settings':return go('settings');
    case 'theme':state.dark=!state.dark;save();return paint(window.scrollY);
    case 'list':return listPage(v);
    case 'deck':return v==='read'?go('library'):go('lib',{f:{...emptyFilter(),deck:v}});
    case 'read':return go('read',{id:v});
    case 'turn':page.id=units[+v].id;return paint();
    case 'unit':return start('learn',BANK.filter(q=>q.lesson===v),units.find(x=>x.id===v).title);
    case 'resetLab':$('#hours').value=8;$('#need').value=4;return calc();
    case 'studySet':return start('learn',latestRows,labelOf(page.f));
    case 'chapter':{
      const group=groups(course)[Number(v)];if(!group)return;
      return start('learn',visible({group}),group);
    }
    case 'daily':{
      const rows=unique([...shuffle(visible({type:'pending'})),...shuffle(visible({type:'new'})),...shuffle(visible({}))]);
      return start('learn',rows.slice(0,10),'每日 10 题');
    }
    case 'practice':{
      const list=visible({type:v});
      if(!list.length)return notifyUser(({star:'在卡片上点星标，就能在这里背诵收藏题',pending:'目前没有待复习题',wrong:'当前题库还没有错题'})[v]);
      return start('learn',list,typeTitles[v]);
    }
    case 'subLearn':return start('learn',visible({}),subLabel(course)+' · 全书');
    case 'resume':return state[v]?go('session',{mode:v}):paint();
    case 'toggleOrder':page.shuffled=!page.shuffled;return paint();
    case 'clearFilters':page.f=emptyFilter();return paint();
    case 'open':if(byId[v]?.subject!==course)return;return go('detail',{id:v,fromReview:page.view==='result',previous:page.rec?.answers?.[v]});
    case 'practiceThis':return start('learn',[byId[page.id]],'单题背诵');
    case 'markWeak':{
      const l=get(page.id).level;
      if(l===1||l===2)grade(page.id,3,false);
      else set(page.id,{level:2,last:today()});
      notifyUser(l===1||l===2?'已标为掌握':'已加入待复习');return paint(window.scrollY);
    }

    case 'qty':fQuiz.n=Number(v.slice(1));return paint(window.scrollY);
    case 'removeKW':fQuiz.kw='';return paint();
    case 'startQuiz':{
      const pool=unique(shuffle(visible(fQuiz)));
      return start('quiz',pool.slice(0,fQuiz.n||pool.length),labelOf(fQuiz));
    }
    case 'step':{
      if(!r||mode!=='learn'||r.show)return;
      page.hints=(page.hints||0)+1;
      if(page.hints>=paragraphs(byId[r.ids[r.at]]).length){
        page.hints=0;r.show=true;save();
      }
      paint();
      const last=$('.answer .rich').lastElementChild;
      if(last.getBoundingClientRect().bottom>innerHeight-140)
        window.scrollTo(0,Math.max(0,last.getBoundingClientRect().top-105));
      return;
    }
    case 'hide':
    case 'reveal':{
      if(!r)return;
      page.hints=0;r.show=a==='reveal';save();paint();
      if(r.show && $('#solution').getBoundingClientRect().top>innerHeight*.55){
        window.scrollTo(0,Math.max(0,$('#solution').getBoundingClientRect().top-128));
      }return;
    }
    case 'prev':return goCard(r,Math.max(r.at-1,0));
    case 'mix':{
      r.ids=shuffle(r.ids);const unmarked=r.ids.findIndex(id=>!r.marks[id]);
      goCard(r,Math.max(0,unmarked));return notifyUser('已打乱顺序，保留本轮标记');
    }
    case 'jump':
      return showModal('jumpList',`<div class="heading"><h2>选择题目</h2>${ib('close','x','关闭')}</div><div class="numbers">${r.ids.map((id,i)=>btn('goto:'+i,String(i+1),'number l'+(r.marks[id]||0)+(i===r.at?' current':''))).join('')}</div>`);
    case 'goto':closeModal();return goCard(r,+v);
    case 'rate':{
      if(!r||!r.show)return;
      const id=r.ids[r.at],g=Number(v);
      r.marks[id]=g;
      if(mode==='quiz'&&r.draft.trim())r.answers[id]=r.draft.trim();
      grade(id,g,mode==='quiz');
      let next=r.ids.findIndex((key,i)=>i>r.at&&!r.marks[key]);
      if(next<0)next=r.ids.findIndex(key=>!r.marks[key]);
      return next<0?doneRound(r,mode):goCard(r,next);
    }
    case 'retry':
    case 'redo':{
      const ids=page.rec.ids.filter(id=>a==='redo'||page.rec.marks[id]!==3);
      return start(page.exam?'quiz':'learn',shuffle(ids.map(id=>byId[id])),a==='redo'?'再次练习':'重点重练');
    }
    case 'star':set(v,{star:!get(v).star});notifyUser(get(v).star?'已加入收藏夹':'已取消收藏');return paint(window.scrollY);
    case 'note':return showNote(v);
    case 'saveNote':set(v,{note:$('#note').value.trim()});closeModal();paint(window.scrollY);return notifyUser(get(v).note?'笔记已保存':'笔记已清空');
    case 'history':return go('history');
    case 'record':return go('result',{rec:historyHere()[+v],exam:true});
    case 'size':return showModal('size',`<h2>题目字号</h2>${['小','标准','大'].map((s,i)=>btn('font:'+i,s+(state.size===i?icon('check'):''),'fontSize',`style="font-size:${[15,17,20][i]}px"`)).join('')}`);
    case 'font':state.size=+v;save();closeModal();return paint(window.scrollY);
    case 'export':{
      if(window.MayuanApp)return MayuanApp.exportBackup(backup());
      const url=URL.createObjectURL(new Blob([backup()],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='马原手记-'+today()+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),2000);return;
    }
    case 'import':if(window.MayuanApp)return MayuanApp.importBackup();$('#file').value='';return $('#file').click();
    case 'about':return go('recap');
    case 'license':return showModal('license',`<div class="heading"><h2>图标许可</h2>${ib('close','x','关闭')}</div><pre>${esc(LICENSE)}</pre>`);
    case 'close':return closeModal();
    case 'yes':{const act=afterConfirm;closeModal();return act?.()}
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]');
  if(!el||el.disabled||(!modal.contains(el)&&modalType))return;
  if(el.classList.contains('face')&&window.getSelection()?.toString())return;
  action(el.dataset.a);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();back()}
});
document.addEventListener('input',e=>{
  if(e.target.id==='find'){
    page.f.kw=e.target.value;$('#results').innerHTML=listResults();

  }
  if(e.target.id==='draft'&&page.mode==='quiz'){state.quiz.draft=e.target.value;save()}
});
document.addEventListener('change',e=>{
  if(e.target.id==='type'||e.target.id==='group'||e.target.id==='deck'){
    const f=page.view==='quiz'?fQuiz:page.f;
    f[e.target.id]=e.target.value;paint();
  }
  if(e.target.id==='file'){
    const file=e.target.files[0];if(!file)return;
    if(file.size>4194304)return notifyUser('备份文件过大');
    file.text().then(restoreFile).catch(()=>notifyUser('备份读取失败'));
  }
});
setInterval(()=>{
  if(page.mode==='quiz'&&page.view==='session'&&!document.hidden&&state.quiz){
    state.quiz.seconds++;
    if($('#clock'))$('#clock').textContent=timerText(state.quiz.seconds);
    if(state.quiz.seconds%5===0)save();
  }
},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)save();else if(page.view==='learn')paint(window.scrollY)});
paint();

