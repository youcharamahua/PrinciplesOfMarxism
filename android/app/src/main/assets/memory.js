'use strict';
const SUBJECTS={
  marx:{name:'马克思主义基本原理',short:'马原',icon:'book-open',hint:'2023 年版 · 397 张卡片'},
};
const byId=Object.fromEntries(BANK.map(q=>[q.id,q]));
const groups=s=>[...new Set(BANK.filter(q=>q.subject===s).map(q=>q.group))];
const safeId=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(byId,id);
const today=(date=new Date())=>[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
const pad=n=>String(n).padStart(2,'0');
const readable=t=>{let d=new Date(t);return `${d.getMonth()+1} 月 ${d.getDate()} 日  ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const timerText=n=>pad(Math.floor(n/60))+':'+pad(n%60);
const KEY='mayuan-android-1';
const course='marx';
function defaults(){
  const data={dark:false,size:1,items:{},history:[],rounds:{}};
  for(const k of Object.keys(SUBJECTS))data.rounds[k]={quiz:null,learn:null};
  for(const mode of ['quiz','learn'])Object.defineProperty(data,mode,{
    get(){return this.rounds[course]?.[mode]||null},
    set(r){if(!this.rounds[course]||r?.ids.some(id=>byId[id].subject!==course))throw Error('course');
      this.rounds[course][mode]=r}
  });
  return data;
}
function historyHere(){return state.history.filter(r=>byId[r.ids[0]].subject===course)}
function storeExam(r){
  state.history.unshift(r);
  const counts=new Map();
  state.history=state.history.filter(record=>{
    const s=byId[record.ids[0]].subject, n=(counts.get(s)||0)+1;
    counts.set(s,n);return n<=40;
  });
}
const emptyFilter=()=>({sub:course,deck:"",group:'',type:'all',kw:''});
const types={all:'全部',new:'未学习',pending:'待复习',wrong:'错题',star:'收藏',note:'有笔记',ok:'已掌握',seen:'今日已学'};
const typeTitles={all:'全部题库',new:'未学习',pending:'待复习',wrong:'错题本',star:'我的收藏',note:'我的笔记',ok:'已掌握',seen:'今日已学'};
const gradeNames=['未标记','没记住','不熟悉','已掌握'];
const scores=['未答','答错了','不完整','答对了'];
function normalize(s){return s.replace(/[\s，。！？、,.?！：:；;“”《》]/g,'').toLowerCase()}
const searchTexts=new Map(BANK.map(q=>[q.id,normalize([q.q,q.title,q.a,q.group,q.source,q.kind,q.year,q.id,q.id.replace(/^q/,"").replace(".","-")].join(' '))]));
function get(id){return state.items[id]||{}}
function set(id,change){state.items[id]=Object.assign({},get(id),change);save()}
function visible(f){
  const kw=normalize(f.kw||'');
  return BANK.filter(q=>{
    const item=get(q.id);
    if(!inDeck(q,f.deck)||q.subject!==(course||f.sub)||(f.group && q.group!==f.group))return false;
    if(kw && !searchTexts.get(q.id).includes(kw) && !normalize(item.note||'').includes(kw))return false;
    switch(f.type){
      case 'new':return !item.level;
      case 'wrong':return item.wrong;
      case 'pending':return item.level===1||item.level===2;
      case 'note':return !!item.note;
      case 'star':return item.star;
      case 'ok':return item.level===3;
      case 'seen':return item.last===today();
      default:return true;
    }
  });
}
function grade(qid,mark,quiz){
  const item=get(qid);
  const error=quiz&&mark<3;
  set(qid,{last:today(),level:mark,wrong:mark===3?false:(error||!!item.wrong),
      times:(item.times||0)+1,errors:(item.errors||0)+Number(error)});
}
function shuffle(arr){
  const res=[...arr];
  for(let i=res.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[res[i],res[j]]=[res[j],res[i]]}
  return res;
}
function unique(rows){
  const seen=new Set();
  return rows.filter(q=>{const key=q.subject+normalize(q.q);if(seen.has(key))return false;seen.add(key);return true});
}
function newSession(ids,label){return {ids,label,at:0,marks:{},answers:{},draft:'',show:false,seconds:0}}
function trimAnswers(){
  let used=0;
  for(const r of [...Object.values(state.rounds).map(x=>x.quiz),...state.history]){
    if(!r?.answers)continue;
    for(const id of Object.keys(r.answers).reverse()){
      used+=r.answers[id].length;
      if(used>150000)delete r.answers[id];
    }
  }
}
function save(){
  trimAnswers();
  try{localStorage.setItem(KEY,JSON.stringify(state))}
  catch(e){notifyUser('本机存储空间不足，请先导出备份')}
}
function backup(){return JSON.stringify({app:'MayuanAndroid',v:2,data:state})}
function restore(raw){
  const obj=JSON.parse(raw);
  if(obj.app!=='MayuanAndroid'||![1,2].includes(obj.v)||!obj.data||!obj.data.items)throw Error('backup');
  const input=obj.data,out=defaults();
  function num(v,max){if(!Number.isInteger(v)||v<0||v>max)throw Error('number');return v}
  function string(v,max){if(typeof v!=='string'||v.length>max)throw Error('string');return v}
  function readRound(r,completed){
    if(!Array.isArray(r.ids)||!r.ids.length||r.ids.length>BANK.length||!r.ids.every(safeId)||new Set(r.ids).size!==r.ids.length)throw Error('ids');
    const rec=newSession(r.ids,string(r.label,180));
    for(const [id,v] of Object.entries(r.marks)){
      if(!r.ids.includes(id)||!v)throw Error('mark');rec.marks[id]=num(v,3)
    }
    for(const [id,text] of Object.entries(r.answers||{})){
      if(!rec.marks[id]||!safeId(id))throw Error('text');
      rec.answers[id]=string(text,4000);
    }
    rec.seconds=num(r.seconds,1e8);
    if(completed){
      rec.time=num(r.time,1e14);
      if(Object.keys(rec.marks).length!==r.ids.length)throw Error('incomplete');
    }else{
      rec.at=num(r.at,r.ids.length-1);rec.draft=string(r.draft||'',4000);rec.show=!!r.show;
    }
    return rec;
  }
  for(const [id,v] of Object.entries(input.items)){
    if(!safeId(id)) throw Error('bad id');
    out.items[id]={level:num(v.level||0,3),last:string(v.last||'',16),star:!!v.star,note:string(v.note||'',2000),reference:string(v.reference||'',1500),
      wrong:!!v.wrong,times:num(v.times||0,1e8),errors:num(v.errors||0,1e8)};
  }
  out.dark=!!input.dark;out.size=num(input.size,2);
  // Older backups may contain mixed sessions. Split them once without copying a
  // draft into another subject. A mixed timer has no reliable per-course split.
  function split(r,s,complete=false){
    const ids=r.ids.filter(id=>byId[id].subject===s);
    if(!ids.length)return null;
    if(ids.length===r.ids.length){r.label=r.label.replace(/^全部科目/,SUBJECTS[s].short);return r}
    const active=r.ids[r.at];
    const z=newSession(ids,SUBJECTS[s].short+' · 旧版记录');
    if(complete)z.time=r.time;
    for(const id of ids){
      if(r.marks[id])z.marks[id]=r.marks[id];
      if(r.answers[id])z.answers[id]=r.answers[id];
    }
    if(!complete){
      if(ids.includes(active)){z.at=ids.indexOf(active);z.show=r.show;z.draft=r.draft}
      else{z.at=ids.findIndex(id=>!z.marks[id]);if(z.at<0)return null}
    }
    return z;
  }
  const history=input.history.slice(0,120).map(r=>readRound(r,true));
  for(const s of Object.keys(SUBJECTS)){
    out.history.push(...history.map(r=>split(r,s,true)).filter(Boolean).slice(0,40));
    for(const k of ['quiz','learn']){
      const raw=input.rounds?input.rounds[s]?.[k]:input[k];
      if(raw)out.rounds[s][k]=split(readRound(raw,false),s);
    }
  }
  out.history.sort((a,b)=>b.time-a.time);
  if(JSON.stringify(out).length>1800000)throw Error('too large');
  return out;
}
let state=defaults();
try{const old=localStorage.getItem(KEY);if(old)state=restore('{"app":"MayuanAndroid","v":1,"data":'+old+'}')}catch(e){console.warn('无法载入学习记录')}

