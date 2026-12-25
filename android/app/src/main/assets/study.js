'use strict';
const decks={'':'全部题型',term:'名词解释',qa:'课后思考题',review:'复习练习',test:'随堂辨析',past:'历年考点'};
const units=CHAPTERS.flatMap(c=>c.sections);
function inDeck(q,k){
  if(!k)return true;
  if(k==='past')return !!q.exam;
  if(k==='review')return ![decks.term,decks.qa,decks.test].includes(q.kind);
  return q.kind===decks[k];
}
function highlights(){
  return `<div class="shortcuts">${[['term','cards','名词解释','204 词'],['qa','notebook-pen','课后思考','39 题'],['past','target','历年考点','57 项'],['read','book-open','章节讲义','26 节']].map(([key,ic,label,n])=>
    btn('deck:'+key,icon(ic,21)+'<b>'+label+'</b><small>'+n+'</small>','jumpDeck')).join('')}</div>`;
}
function library(){
  return shell(appHeader('章节讲义'),CHAPTERS.map(c=>h2(c.label+' · '+c.sub)+
    '<section class="panel lines">'+c.sections.map(x=>line('read:'+x.id,'book-open',esc(x.title),x.page+' 页')).join('')+'</section>').join(''),'');
}
function read(){
  const x=units.find(t=>t.id===page.id),rows=BANK.filter(q=>q.lesson===x.id);
  const i=units.indexOf(x);
  return shell(appHeader('章节讲义'),`<article class="panel answer reading">
    <small>${CHAPTERS[x.chapter].label}　·　教材 ${x.page}–${x.endPage} 页</small>
    <h2>${esc(x.title)}</h2><blockquote>${esc(x.lead)}</blockquote>
    <div class="rich">${rich(x.notes.join('\n'))}</div></article>
    ${x.id==='s4.2'?experiment():''}
    ${h2('本节练习',btn('unit:'+x.id,'背这组 '+rows.length+' 题','textBtn'))}
    <section class="panel results">${rows.map((q,k)=>row(q,k)).join('')}</section>`,'',
    btn('turn:'+(i-1),'上一节','soft',i===0?'disabled':'')+
    btn('turn:'+(i+1),'下一节','prime',i===units.length-1?'disabled':''));
}
function experiment(){
  return `<section class="panel answer lab"><h3>试算剩余价值率</h3>
    <p class="caption">假设劳动强度不变，拖动滑块比较两种变化。</p>
    <label>工作日<input id="hours" type="range" min="6" max="12" step=".5" value="8"><output>8 小时</output></label>
    <label>必要劳动<input id="need" type="range" min="2" max="5.5" step=".5" value="4"><output>4 小时</output></label>
    <div class="bar"><i style="width:50%"></i></div>
    <p id="equation">剩余价值率　4 ÷ 4 = 100%</p>${btn('resetLab','重置','textBtn')}</section>`;
}
function calc(){
  const h=+$('#hours').value,n=+$('#need').value;
  for(const el of document.querySelectorAll('.lab input'))el.nextElementSibling.value=el.value+' 小时';
  $('.lab i').style.width=n/h*100+'%';
  const rate=100*(h-n)/n;
  $('#equation').textContent=`剩余价值率　${h-n} ÷ ${n} ${Number.isInteger(rate)?'=':'≈'} ${+rate.toFixed(1)}%`;
}
document.addEventListener('input',e=>{if(e.target.closest('.lab'))calc()});
function solutionBody(q){
  if(!q.parts)return rich(q.a);
  return `<blockquote>${esc(q.hint)}</blockquote>`+q.parts.map(([title,body,pp])=>
    `<h3>${esc(title)}</h3><p>${esc(body)}</p><small>教材 ${esc(pp)} 页</small>`).join('')+
    `<details><summary>参考文献</summary><p>${esc(q.ref)}</p></details>`;
}
