'use strict';
const {ch,qs,rev}=COURSE;
const sections=ch.flatMap(h=>h.sections), terms=rev.filter(r=>r.kind==='名词解释'), reviews=rev.filter(r=>r.kind!=='名词解释'),exams=rev.filter(r=>r.exam);
const byId=Object.fromEntries([...sections,...qs,...rev].map(r=>[r.id,r]));
const $=s=>document.querySelector(s), main=$('#main'), side=$('#side'), modal=$('#modal'), md=window.markdownit({breaks:true,html:false});
md.disable('image');
const icon=(n,s=18)=>`<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[n]||''}</svg>`;
const txt=s=>md.utils.escapeHtml(String(s??''));
const btn=(act,html,cls='',label='')=>`<button type="button" data-do="${act}" class="${cls}" ${label?`aria-label="${label}" title="${label}"`:''}>${html}</button>`;
const link=(url,html,cls='')=>`<a href="#${url}" class="${cls}">${html}</a>`;
const ib=(act,ic,l,cls='')=>btn(act,icon(ic,19),'ib '+cls,l);
const pageLink=(p,l='')=>btn('page:'+p,icon('book-open',15)+(l||`第 ${p} 页`),'pg');
const cites=p=>String(p).split(',').map(v=>pageLink(parseInt(v),v.replace('-','–')+' 页')).join('');
const bookRange=r=>pageLink(r.page,`教材 ${r.page}${r.endPage&&r.endPage!==r.page?'–'+r.endPage:''} 页`);
const storageKey='mayuan-shouji-v1';
let state={done:{},star:{},notes:{},later:{},quiz:{},last:'',theme:'light',list:false},stored=true;
try{Object.assign(state,JSON.parse(localStorage.getItem(storageKey)||'{}'))}catch{stored=false}
let timer,route,scope,current,chapter,shown=false,deck,position,flipped,bookPage;
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('on');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('on'),2300)}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(state));stored=true}catch{stored=false;toast('浏览器未允许保存，记录仅在本次打开时可用。')}}
function toggle(field,id){if(state[field][id])delete state[field][id];else state[field][id]=true;save()}
function numDone(list){return list.filter(x=>state.done[x.id]).length}
function nextLesson(h){let items=h?h.sections:sections;return items.find(s=>!state.done[s.id])||items[0]}
function group(r){return r.notes?'讲义':r.kind||'课后思考题'}
function label(r){return ch[r.chapter].label+' · '+(r.number?'第 '+r.number+' 题':r.label||r.kind)}
function crumb(list){return `<nav class="trail">${link('home','学习总览')}${list.map(([u,t])=>icon('chevron-right',14)+(u?link(u,t):`<span>${txt(t)}</span>`)).join('')}</nav>`}
const navs=[['home','layout-grid','学习总览'],['terms','book-a','名词解释'],['questions','clipboard-list','课后思考题'],['review','list-checks','复习与真题'],['mine','bookmark','我的手记']];
function chrome(){
  const top=$('#top'),n=chapter;
  document.documentElement.dataset.mode=state.theme;
  const selected=current?(current.number?'questions':current.kind?(current.kind==='名词解释'?'terms':'review'):''):route==='cards'?'terms':route==='exam'?'review':route;
  let pos=side.querySelector('.scroll')?.scrollTop||0;
  side.innerHTML=`<div class="brand">${link('home','<img alt="" src="assets/mark.svg" width="36" height="36">马原手记')}${ib('menu','x','关闭目录','onlymobile')}</div>
    <div class="scroll"><nav>${navs.map(([u,i,l])=>link(u,icon(i,19)+l+(u==='questions'?'<small>39</small>':''),selected===u?'nav active':'nav')).join('')}</nav>
    <div class="tocLabel">教材目录</div>${ch.map((h,j)=>`<details class="toc" ${n===j?'open':''}><summary><span>${j?'0'+j:'导'}</span>${h.sub}${icon('chevron-right',14)}</summary>
    ${link('c'+j,h.label+'概览',route==='c'+j?'active':'')}${h.sections.map(s=>link(s.id,s.title,(s.id===route?'active ':'')+(state.done[s.id]?'read':''))).join('')}</details>`).join('')}</div>
    <div class="foot">${btn('backup',icon('download',16)+'学习记录备份','quiet')}<a class="quiet repo" href="https://github.com/youcharamahua/PrinciplesOfMarxism" target="_blank" rel="noopener">GitHub ${icon('arrow-up-right',15)}</a></div>`;
  side.querySelector('.scroll').scrollTop=pos;
  top.innerHTML=`<div class="row">${ib('menu','panel-left','切换目录')}<b>${navs.find(m=>m[0]===selected)?.[2]||ch[n]?.label||'章节学习'}</b></div>
    <div class="row">${btn('search',icon('search',17)+'<span>搜索知识点、题目</span><kbd>Ctrl K</kbd>','search','全站搜索')}
    ${btn('page:'+(current?.page||ch[n]?.page||state.book||1),icon('book-open',18)+'<span>教材对照</span>','quiet reader','打开教材对照')}${ib('theme',state.theme==='dark'?'sun':'moon','切换明暗模式')}</div>`;
}
function art(n){return `<span aria-hidden="true" class="art" style="background-position:${(n%4)*100/3}% ${n<4?0:100}%"></span>`}
function stats(h){return [h.sections.length+' 节讲义',terms.filter(t=>t.chapter===h.chapter).length+' 个名词',qs.filter(t=>t.chapter===h.chapter).length+' 道思考题'].join('　·　')}
function home(){
  const last=byId[state.last],count=numDone(sections);
  return `<section class="hero"><div class="edition">${icon('book-open',17)} 2023 年版<span></span>配套学习笔记</div><h1>马克思主义基本原理</h1>
  <p><span class="full">${sections.length} 节讲义　·　${terms.length} 个名词解释　·　${qs.length} 道课后思考题</span><span class="mini">${sections.length} 节课 · ${terms.length} 个名词 · ${qs.length} 道思考题</span></p>
  <div class="row">${link(last&&!state.done[last.id]?last.id:nextLesson().id,(last||count?'继续学习':'开始学习')+icon('arrow-right'),'primary')}${link('cards',icon('layers')+'记忆卡片','outline')}</div></section>
  <div class="sectionHead"><h2>章节学习</h2><div class="row"><span class="progress">已学 ${count} / ${sections.length} 节 <progress value="${count}" max="${sections.length}"></progress></span>
  <div class="seg">${ib('grid','layout-grid','网格视图',!state.list?'act':'')}${ib('list','list','列表视图',state.list?'act':'')}</div></div></div>
  <section class="chapters ${state.list?'linear':''}">${ch.map((h,n)=>link('c'+n,`<div class="chapterBody"><div class="kicker">${n?h.label:'导论'}${numDone(h.sections)?' · 已学 '+numDone(h.sections)+'/'+h.sections.length:''}</div><h3>${n?h.title:'走近马克思主义'}</h3><small>${stats(h)}</small></div>${art(n)}${icon('chevron-right',17)}`,'chapter')).join('')}</section>`
}
function toolsBar(r){
  const id=r.id,actions=`${ib('star:'+id,'bookmark',state.star[id]?'取消收藏':'收藏',state.star[id]?'filled':'')}${ib('note:'+id,'notebook-pen','写笔记',state.notes[id]?'filled':'')}`;
  return `<div class="actions"><div class="row">${r.page?bookRange(r):''}${r.exam?`<small>考查学年　${r.year}</small>`:''}</div><div class="row">${!r.notes?btn('later:'+id,icon(state.later[id]?'check':'clock-3',16)+(state.later[id]?'待复习':'稍后再练'),'quiet '+(state.later[id]?'filled':'')):''}${actions}</div></div>`
}
function mineNote(r){return state.notes[r.id]?`<section class="note"><h3>我的笔记 ${ib('note:'+r.id,'square-pen','编辑笔记')}</h3>${md.render(state.notes[r.id])}</section>`:''}
function row(r,showChapter=true){
  return link(r.id,`<div>${showChapter?`<small>${label(r)}${r.exam?'　·　历年考点':''}</small>`:''}<strong>${txt(r.title)}</strong></div>${state.star[r.id]?icon('bookmark',16):''}${state.done[r.id]?icon('circle-check',18):icon('chevron-right',16)}`,'entry')
}
function chapterPage(h){
 const j=h.chapter,local=rev.filter(x=>x.chapter===j),tasks=qs.filter(q=>q.chapter===j)
 return crumb([['',h.label]])+`<div class="paper"><div class="chapterTitle"><div>${bookRange(h)}<h1>${j?h.title:'导论'}</h1></div>${art(j)}</div>
 <p>${h.goal}</p><div class="row wrap">${link(nextLesson(h).id,(numDone(h.sections)?'继续学习':'开始本章')+icon('arrow-right'),'primary')}${link('terms/'+j,'名词解释','outline')}${link('review/'+j,'复习与真题','outline')}</div>
 <h2>本章讲义</h2>${h.sections.map(s=>link(s.id,`<em>${s.label}</em><strong>${s.title}</strong><small>第 ${s.page} 页</small>${icon(state.done[s.id]?'circle-check':'chevron-right')}`,'entry')).join('')}
 <h2>课后思考题</h2>${tasks.map(q=>row(q)).join('')}</div>`
}
function done(r){return btn('done:'+r.id,icon(state.done[r.id]?'circle-check':'check')+(state.done[r.id]?'已学完':'标记学完'),state.done[r.id]?'outline':'primary')}
function related(r){const h=ch[r.chapter];return crumb([['c'+r.chapter,h.label],['',group(r)]])}
function adjacent(r,items){
 const idx=items.indexOf(r),prev=items[idx-1],next=items[idx+1];
 return `<div class="adjacent">${prev?link(prev.id,icon('arrow-left',16)+'上一'+(r.notes?'节':'题'),'quiet'):'<span></span>'}${done(r)}${next?link(next.id,'下一'+(r.notes?'节':'题')+icon('arrow-right',16),'quiet'):link('home','回总览','quiet')}</div>`
}

function workday(){
 return `<section class="demo work"><div class="kicker">交互练习　·　剩余价值率</div>
 <h3>两种改变工作日构成的办法</h3><p>假设劳动强度不变。先保持必要劳动时间为 4 小时，延长工作日。再点重置，保持工作日为 8 小时，缩短必要劳动时间。比较两次变化。</p>
 <label>工作日 <input type="range" min="6" max="12" step="0.5" value="8" id="hours"><output for="hours" id="hoursOut">8 小时</output></label>
 <label>必要劳动 <input type="range" min="2" max="5.5" step="0.5" value="4" id="need"><output for="need" id="needOut">4 小时</output></label>
 <div class="workgraph" aria-hidden="true"><i></i><i></i></div><div id="rate" aria-live="polite"></div>
 <div class="actions">${pageLink(209,'教材 209–211 页')} ${btn('baseline',icon('rotate-ccw',15)+'重置','quiet')}</div>
 <small>教学假设。左段为必要劳动，右段为剩余劳动，整条刻度为 12 小时。</small></section>`
}
function calc(){
 const h=+$('#hours').value,n=+$('#need').value;
 $('#hoursOut').textContent=h+' 小时';$('#needOut').textContent=n+' 小时';
 $('.workgraph i').style.width=n/12*100+'%';$('.workgraph i+i').style.width=(h-n)/12*100+'%';
 $('#rate').innerHTML=`剩余劳动时间为 ${h} − ${n} = ${h-n} 小时<br>剩余价值率为 ${h-n} ÷ ${n} × 100% ${Number.isInteger((h-n)*100/n)?'=':'≈'} <b>${+((h-n)*100/n).toFixed(1)}%</b>`
}
function lesson(s){
 const n=s.chapter,pack=rev.filter(r=>r.lesson===s.id),picked=state.quiz[s.id],answered=typeof picked==='boolean';
 return related(s)+`<article class="paper">${toolsBar(s)}<h1>${s.title}</h1><p class="lead">${s.lead}</p>
 ${s.notes.map((text,k)=>`${s.topics[k]?`<h2>${s.topics[k].title} ${pageLink(s.topics[k].page)}</h2>`:''}<p>${txt(text)}</p>`).join('')}
 ${s.id==='s4.2'?workday():''}<section class="test"><div class="kicker">随堂辨析</div><h3>${s.test}</h3><div class="row">${[true,false].map(v=>btn('quiz:'+v,v?'正确':'错误',picked===v?'primary':'outline')).join('')}</div><div aria-live="polite">${answered?`<p><b>${picked===s.correct?'判断正确。':'再想一想。'}</b>${s.why}</p>`:''}</div></section>
 ${pack.length?`<h2>关联名词与练习</h2><div class="tags">${pack.filter(r=>terms.includes(r)).map(r=>link(r.id,r.title,'chip')).join('')}</div>
 ${pack.filter(r=>!terms.includes(r)).map(x=>row(x)).join('')}`:''}
 ${link('questions/'+n,icon('clipboard-list')+'查看本章思考题'+icon('arrow-right'),'featured')}${mineNote(s)}${adjacent(s,sections)}</article>`;
}

let filterText='',kindFilter='',yearFilter='';
const sets={terms,questions:qs,review:reviews,exam:exams},heads={terms:'名词解释',questions:'课后思考题',review:'章节复习',exam:'历年真题'};
function tabs(items,key){return `<div class="tabs">${items.map(([u,l])=>link(u,l,key===u?'act':'')).join('')}</div>`}
function selectBox(id,values,label,value){return `<select id="${id}" aria-label="${label}"><option value="">全部${label}</option>${values.map(([k,l])=>`<option value="${k}" ${String(k)===value?'selected':''}>${l}</option>`).join('')}</select>`}
function catalogue(){
 const study=['review','exam'].includes(route),data=sets[route];
 const choices=vs=>[...new Set(vs.filter(Boolean))].sort().map(t=>[t,t]);
 return crumb([['',heads[route]]])+`<section class="paper"><div class="sectionHead"><h1>${study?'复习与真题':heads[route]}</h1>
 ${route==='terms'?link('cards/'+scope,icon('layers')+'记忆卡片','primary'):route==='questions'?`<a href="answers.pdf" target="_blank" class="outline">${icon('file-text')}打印版 PDF</a>`:''}</div>
 ${study?tabs([['review','章节复习'],['exam','历年真题']].map(([u,t])=>[u+'/'+scope,t]),route+'/'+scope):''}
 <div class="filters">${selectBox('chapterFilter',ch.map(h=>[h.chapter,h.label]),'章节',scope)}
 ${study?selectBox('kindFilter',choices(data.map(r=>r.kind)),'题型',kindFilter):''}
 ${route==='exam'?selectBox('yearFilter',choices(data.flatMap(x=>x.year?.split('、')||[])),'学年',yearFilter):''}
 <label>${icon('search',17)}<input id="filter" type="search" placeholder="在本页搜索" aria-label="在本页搜索" value="${txt(filterText)}"></label></div>
 <div id="results"></div></section>`
}
function matches(x,q){
 const norm=v=>String(v).toLowerCase().replace(/\s/g,'');
 return norm([x.title,x.text,x.body,x.test,x.notes,x.year,x.paragraphs,x.lead,x.why,x.number?x.chapter+'-'+x.number:''].join(' ')).includes(norm(q));
}
function showResults(){
 const items=sets[route].filter(x=>(scope===''||x.chapter===+scope)&&(!kindFilter||x.kind===kindFilter)&&(!yearFilter||x.year?.includes(yearFilter))&&matches(x,filterText));
 $('#results').innerHTML=`<p class="summary">共 ${items.length} ${route==='questions'?'道思考题':route==='terms'?'个名词':'条记录'}${route==='exam'?'　同一考点可能跨学年出现，材料题按主题整理。':''}</p>`+(items.length?ch.map(h=>{
   const a=items.filter(x=>x.chapter===h.chapter);if(!a.length)return '';
   return `<h2>${h.chapter?h.label+'　'+h.title:'导论'}</h2>`+(route==='terms'?`<div class="termGrid">${a.map(x=>link(x.id,txt(x.title)+icon(state.done[x.id]?'circle-check':'chevron-right',15))).join('')}</div>`:a.map(x=>row(x)).join(''))
 }).join(''):'<p class="empty">没有匹配项，请调整搜索词或筛选条件。</p>')
}
function question(q){
 return crumb([['questions/'+q.chapter,'课后思考题'],['',label(q)]])+`<article class="paper">${toolsBar(q)}<h1>${q.title}</h1>
 <p class="question"><b class="kicker">题意重述</b>　${txt(q.text)}</p>
 <details class="hint"><summary>${icon('lightbulb')}作答思路${icon('chevron-down',16)}</summary><p>${txt(q.hint)}</p></details>
 <div class="answerControl">${btn('answer',icon(shown?'eye-off':'eye')+(shown?'收起参考答案':'展开参考答案'),'primary')}</div>
 ${shown?`<div class="answer">${q.paragraphs.map(([t,b,p])=>`<h2>${txt(t)}</h2><p>${txt(b)} <sup>[1]</sup> ${cites(p)}</p>`).join('')}
 <div class="ref"><b>参考文献</b><p>${txt(q.ref)}</p>${q.extra?`<p>${txt(q.extra.split('https:')[0])}<a target="_blank" rel="noopener" href="https://users.wfu.edu/cottrell/ope/archive/9910/0003.html">报道存档 ${icon('external-link',14)}</a></p>`:''}</div></div>`:''}
 ${mineNote(q)}${adjacent(q,qs)}</article>`;
}
function reviewItem(r){
 let isTerm=r.kind==='名词解释',page=isTerm?'terms':'review';
 return crumb([[page+'/'+r.chapter,heads[page]],['',label(r)]])+`<article class="paper">${toolsBar(r)}
 <h1>${txt(r.title)}</h1>${r.kind==='材料题'?'<p class="summary">按考查主题整理，以下提供分析方法。</p>':''}${!isTerm?btn('answer',icon(shown?'eye-off':'eye')+(shown?'收起要点':'查看要点'),'outline'):''}
 ${isTerm||shown?`<p class="pre">${txt(r.body)}</p>`:''}
 <div class="row wrap related">${link(r.lesson,icon('book-open-text')+byId[r.lesson].title,'chip')}${r.exam?link('exam/'+r.chapter,'同章真题','chip'):''}</div>
 ${mineNote(r)}${adjacent(r,isTerm?terms:reviews)}</article>`
}
function mine(){
 const list=[['star','收藏'],['notes','笔记'],['later','待复习'],['done','已学完']];
 let k=list.some(a=>a[0]===scope)?scope:'star', saved=Object.keys(state[k]).reverse().map(id=>byId[id]).filter(Boolean)
 return `<div class="paper"><div class="sectionHead"><h1>我的手记</h1>${btn('backup',icon('download')+'备份','outline')}</div>
 ${tabs(list.map(([key,name])=>['mine/'+key,name+' '+Object.keys(state[key]).filter(id=>Object.hasOwn(byId,id)).length]),'mine/'+k)}
 ${saved.map(r=>row(r)+(k==='notes'?mineNote(r):'')).join('')||'<p class="empty">这里暂时没有记录。打开讲义或题目，用标题上方的工具保存内容。</p>'}</div>`
}
function initCards(){
 deck=terms.filter(t=>scope===''||t.chapter===+scope);position=0;flipped=false;
}
function cards(){
 const t=deck[position];
 if(!t)return crumb([['','记忆卡片']])+link('cards','全部名词','primary')
 return crumb([['terms','名词解释'],['','记忆卡片']])+`<section class="paper narrow"><div class="sectionHead">${selectBox('chapterFilter',ch.map(h=>[h.chapter,h.label]),'章节',scope)}
 <span>${position+1} / ${deck.length}</span>${btn('shuffle',icon('shuffle',16)+'打乱','quiet')}</div>
 <button class="flash" data-do="flip"><small>${ch[t.chapter].label}　·　名词解释</small><strong>${t.title}</strong>${flipped?`<span>${txt(t.body)}</span>`:''}<small>${icon('rotate-cw',15)} 点击或按空格${flipped?'收起':'看释义'}</small></button>
 <div class="actions">${ib('prev','arrow-left','上一张')}${btn('weak',icon('clock-3',16)+(state.later[t.id]?'已待复习':'再练'),'outline')}${btn('know',icon('check',17)+'已掌握','primary')}${ib('next','arrow-right','下一张')}</div>
 <div class="row center">${bookRange(t)} ${link(t.id,'查看详情','quiet')}<small>已掌握 ${numDone(deck)} 个</small></div></section>`
}
function paint(){
 if(route==='home')main.innerHTML=home();
 else if(/^c[0-7]$/.test(route))main.innerHTML=chapterPage(ch[chapter]);
 else if(current){main.innerHTML=current.notes?lesson(current):current.number?question(current):reviewItem(current);if(route==='s4.2')calc()}
 else if(Object.hasOwn(sets,route)){main.innerHTML=catalogue();showResults()}
 else if(route==='mine')main.innerHTML=mine();
 else if(route==='cards')main.innerHTML=cards();
 else location.hash='home';
}
function navigate(){
 if(modal.open)modal.close();
 modal.replaceChildren();
 document.body.classList.remove('mobileMenu');
 [route,scope='']=location.hash.slice(1).split('/');
 if(!route)route='home';
 if(route!=='mine'&&!/^[0-7]$/.test(scope))scope='';
 current=Object.hasOwn(byId,route)?byId[route]:null;
 if(!current&&!/^(home|c[0-7]|questions|terms|exam|review|mine|cards)$/.test(route))route='home';
 chapter=current?.chapter??(/^c[0-7]$/.test(route)?+route[1]:/^[0-7]$/.test(scope)?+scope:undefined);
 if(current?.notes){state.last=route;save()}
 shown=false;
 filterText=kindFilter=yearFilter='';
 if(route==='cards')initCards();
 chrome();paint();window.scrollTo(0,0);main.focus({preventScroll:true});
 document.title=(current?.title||main.querySelector('h1')?.textContent||'马克思主义基本原理')+' · 马原手记'
}
function popup(name,title,html){
 modal.className=name;
 modal.innerHTML=`<div class="modalTitle"><strong>${txt(title)}</strong>${ib('close','x','关闭')}</div>${html}`;
 if(!modal.open)modal.showModal()
}
function globalSearch(){
 popup('lookup','全站搜索',`<input id="keyword" type="search" aria-label="搜索关键词" placeholder="输入名词、关键词或题号，如 1-2" autocomplete="off"><div id="found"></div>`);
 $('#keyword').focus();search('')
}
function search(value){
 const bag=[...sections,...qs,...terms,...reviews];
 let key=value.trim().toLowerCase();
 const score=x=>x.number&&key===x.chapter+'-'+x.number?3:x.title===key?2:Number(x.title.includes(key));
 let found=key?bag.filter(x=>matches(x,key)).sort((a,b)=>score(b)-score(a)):[byId[state.last]||nextLesson(),...qs.filter(q=>q.chapter===(byId[state.last]?.chapter??0)).slice(0,3)];
 $('#found').innerHTML=`<div class="summary">${key?'找到 '+found.length+' 项':'讲义与思考题'}</div>`+found.map(x=>row(x)).join('');$('#found').scrollTop=0
}
let pdfFileURL='',pdfName='',firstPage=10;
function discardBook(){
 if(pdfFileURL) URL.revokeObjectURL(pdfFileURL);
 pdfFileURL=''; pdfName='';
}
function viewPage(p){
 bookPage=Math.min(353,Math.max(1,Math.floor(+p||1)));
 state.book=bookPage; save();
 const chapterName=ch.find(h=>bookPage>=h.page&&bookPage<=h.endPage);
 popup('book','教材对照',`
   <div class="locator">
    <div class="kicker">马克思主义基本原理 · 2023 年版</div>
    <h2>${chapterName?txt(chapterName.title):'后记'}</h2>
    <div class="pageControls row">
     ${ib('page:'+(bookPage-1),'chevron-left','上一页')}
     <label>第 <input type="number" aria-label="印刷页码" min="1" max="353" value="${bookPage}" id="pageNum"> 页</label>
     ${ib('page:'+(bookPage+1),'chevron-right','下一页')}
    </div>
   </div>
   <p>请按上方页码翻阅纸质教材。也可以选择自己的教材 PDF，在新标签页打开对应位置。</p>
   <div class="localbook"><label for="bookfile">本机教材 PDF</label>
    <input id="bookfile" type="file" accept=".pdf,application/pdf">
    <small>文件仅在当前浏览器中读取，不会上传。刷新后需重新选择。</small>
    <label class="row wrap" for="offset">正文第 1 页对应 PDF 第 <input type="number" min="1" max="999" id="offset" value="${firstPage}"> 页</label>
    <small>请按所用版本调整起始页。若浏览器未自动跳转，可在阅读器中输入下方页码。</small>
   </div>
   <p id="selected" role="status"></p>
   <div class="actions">${btn('unload','移除文件','quiet')}<a class="primary" rel="noopener" target="_blank" id="openbook" hidden>打开对应页</a></div>`);
 const num=$('#pageNum'),offset=$('#offset'),a=$('#openbook');
 function sync(){
   const target=bookPage+firstPage-1;
   $('#selected').textContent=pdfName||'对应 PDF 第 '+target+' 页';
   a.hidden=!pdfFileURL;
   modal.querySelector('[data-do="unload"]').hidden=!pdfFileURL;
   if(pdfFileURL)a.href=pdfFileURL+'#page='+target;
   else a.removeAttribute('href');
   a.textContent='打开 PDF 第 '+target+' 页';
 }
 num.oninput=()=>{
   if(num.value!==''){
    bookPage=Math.max(1,Math.min(353,Math.floor(+num.value)));
    const h=ch.find(c=>bookPage>=c.page&&bookPage<=c.endPage);
    $('.locator h2').textContent=h?h.title:'后记';
    const arrows=modal.querySelectorAll('.pageControls button');
    arrows[0].dataset.do='page:'+(bookPage-1);arrows[1].dataset.do='page:'+(bookPage+1);
    state.book=bookPage;
    sync()
   }
 };
 num.onchange=()=>{num.value=bookPage;save()};
 offset.oninput=()=>{firstPage=Math.max(1,Math.min(999,Math.floor(+offset.value||1)));sync()};
 offset.onchange=()=>{offset.value=firstPage};
 $('#bookfile').onchange=event=>{
   const f=event.target.files[0];
   if(!f)return;
   if(!/\.pdf$/i.test(f.name)||f.type&&f.type!=='application/pdf'){
     $('#selected').textContent='请选择 PDF 文件。';event.target.value='';return
   }
   discardBook();
   pdfName=f.name;
   pdfFileURL=URL.createObjectURL(new Blob([f],{type:'application/pdf'}));
   sync();
 };
 sync()
}

function notes(id){
 popup('editor',byId[id].title,`<textarea rows="10" id="draft" aria-label="笔记内容" placeholder="在此记录想法，支持 Markdown">${txt(state.notes[id])}</textarea>
 <div class="actions">${btn('preview','预览','quiet')}${btn('saveNote:'+id,'保存笔记','primary')}</div><div id="preview"></div>`);$('#draft').focus()
}
function backup(){
 popup('editor','学习记录备份',`<p>笔记、收藏、练习和进度保存在这个浏览器中。更换浏览器或移动文件前，可先导出本地备份。</p>${btn('download',icon('download')+'导出记录','primary')}<hr><b>导入并合并</b><p>同一条笔记出现不同版本时，保留两份文字。导入不会移除本机已有的进度。</p><input id="restore" type="file" accept=".json"><p id="feedback" role="status"></p>`)
}
async function restore(file){
 if(!file)return;
 try{
  const d=JSON.parse(await file.text());
  if(d.format!==storageKey||!d.data)throw Error();
  const patch={};
  for(const k of ['notes','star','done','later','quiz']){
    patch[k]={...state[k]};
    for(const [id,v] of Object.entries(d.data[k])){
      if(!Object.hasOwn(byId,id))continue;
      if(k==='notes'&&typeof v==='string'){
       const old=state.notes[id]||'';patch[k][id]=old&&!old.includes(v)?old+'\n\n'+v:old||v
      }else if(typeof v==='boolean'&&(v||k==='quiz'))patch[k][id]=v
    }
  }
  Object.assign(state,patch);save();modal.close();chrome();paint();toast('已合并学习记录')
 }catch{$('#feedback').textContent='无法读取，请选择马原手记导出的 JSON 文件。'}
}
function moveCard(step){flipped=false;position=(position+step+deck.length)%deck.length;paint()}
function act(cmd,el){
 const [op,id]=cmd.split(':');
 switch(op){
  case 'menu':document.body.classList.toggle(matchMedia('(max-width:900px)').matches?'mobileMenu':'fold');break;
  case 'theme':state.theme=state.theme==='dark'?'light':'dark';save();chrome();break;
  case 'grid':case 'list':state.list=op==='list';save();paint();break;
  case 'note':notes(id);break;
  case 'preview':$('#preview').innerHTML=md.render($('#draft').value);break;
  case 'saveNote':{
   const t=$('#draft').value.trim();if(t)state.notes[id]=t;else delete state.notes[id];save();modal.close();paint();if(stored)toast(t?'笔记已保存':'已清空笔记');break}
  case 'backup':backup();break;
  case 'download':{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({format:storageKey,data:state})],{type:'application/json'}));
    a.download='马原手记-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);break}
  case 'search':globalSearch();break;
  case 'page':viewPage(id);break;
  case 'unload':discardBook();viewPage(bookPage);break;
  case 'close':modal.close();break;
  case 'star':case 'done':case 'later':toggle(op,id);chrome();paint();break;
  case 'answer':shown=!shown;paint();break;
  case 'quiz':state.quiz[route]=id==='true';save();paint();break;
  case 'flip':flipped=!flipped;paint();break;
  case 'weak':case 'know':{
    const card=deck[position].id;
    if(op==='weak'){state.later[card]=true;delete state.done[card]}else{state.done[card]=true;delete state.later[card]}
    save();moveCard(1);toast(op==='weak'?'已放入待复习':'已标记掌握');break}
  case 'next':case 'prev':moveCard(op==='next'?1:-1);break;
  case 'shuffle':
   for(let j=deck.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[deck[j],deck[k]]=[deck[k],deck[j]]}
   position=0;moveCard(0);break;
  case 'baseline':$('#hours').value=8;$('#need').value=4;calc();break;
 }
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a'),b=e.target.closest('[data-do]');
 if(b)act(b.dataset.do,b);
 if(a&&a.getAttribute('href')==='#main'){e.preventDefault();main.focus()}
 else if(a&&a.hash&&a.hash===location.hash){if(modal.open)modal.close();document.body.classList.remove('mobileMenu');window.scrollTo(0,0)}
 if(e.target===modal&&e.clientX!==0){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}
});
document.addEventListener('input',e=>{
 if(['hours','need'].includes(e.target.id))calc();
 if(e.target.id==='keyword')search(e.target.value);
 if(e.target.id==='filter'){filterText=e.target.value;showResults()}
});
document.addEventListener('change',e=>{
 const {id,value}=e.target;
 if(id==='chapterFilter')location.hash=route+'/'+value;
 if(id==='kindFilter'){kindFilter=value;showResults()}
 if(id==='yearFilter'){yearFilter=value;showResults()}
 if(id==='restore')restore(e.target.files[0])
});
document.addEventListener('keydown',e=>{
 const k=e.key,typing=/INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
 if(modal.open){
   if(e.target.id==='pageNum'&&k==='Enter')viewPage(e.target.value);
   if(e.target.id==='keyword'&&k==='Enter')$('#found a')?.click();
   if(modal.classList.contains('book')&&!typing&&['ArrowRight','ArrowLeft'].includes(k))viewPage(bookPage+(k==='ArrowRight'?1:-1));
   return
 }
 if(k==='Escape')document.body.classList.remove('mobileMenu');
 if(typing)return;
 if(k==='/'||(e.ctrlKey||e.metaKey)&&k.toLowerCase()==='k'){e.preventDefault();globalSearch()}
 if(route==='cards'&&[' ','ArrowRight','ArrowLeft'].includes(k)){e.preventDefault();act(k===' '?'flip':k==='ArrowRight'?'next':'prev')}
});
window.addEventListener('hashchange',navigate);
navigate();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
 window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})});
}
