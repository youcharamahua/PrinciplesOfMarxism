'use strict';
// Run with node test/diff.test.js. No packages and no network required.
const assert = require('node:assert/strict');
const path = require('node:path');
global.window = {};
require('../app/src/main/assets/diff.js');
const compare = window.compareRecitation;
assert.equal(typeof compare, 'function');

function check(ref, heard) {
  const out = compare(ref, heard);
  const counts = {ok:0, miss:0, issue:0, extra:0};
  let reconstructed = '', prev = '';
  for (const part of out.parts) {
    const {type, text, heard} = part;
    assert(['plain', 'ok', 'miss', 'issue', 'extra'].includes(type));
    assert.notEqual(prev, type);
    prev = type;
    assert.equal(text === '', type === 'extra');
    assert.equal(heard === '', type === 'miss' || type === 'plain');
    reconstructed += text;
    if (type !== 'plain') counts[type] += Array.from(type === 'extra' ? heard : text).length;
  }
  assert.equal(reconstructed, ref.replace(/\[\[figures\/[^\]\r\n]+\]\]/gi,''));
  assert.deepEqual(out.counts, counts);
  assert.equal(out.total, counts.ok + counts.miss + counts.issue);
  return out;
}

function perfect(ref, heard) {
  const {total,counts,parts} = check(ref, heard);
  assert.equal(counts.ok, total, JSON.stringify(parts).slice(0,350));
  assert.equal(counts.extra, 0, JSON.stringify(parts).slice(0,350));
}

perfect('', '');
perfect('。 ？！……\n', '...！？');
perfect('第一，科学性；第二，人民性。\n（3）实践性\n4. 发展性', '科学性人民性实践性发展性');
perfect('一、甲\n(2) 乙；3）丙。⑷丁\n第五：戊', '甲乙丙丁戊');
perfect('①自觉能动性、②社会历史性', '自觉能动性。社会历史性！');
perfect('[[figures/p001.png]]\n[[figures/p002.jpeg]]', '');
perfect('甲 [[figures/p001.png]] 乙', '甲乙');
perfect('K＋，Na⁺，Ca²⁺，O₂', 'k+ na+ CA2+ O2');
perfect('ＡＢＣ，pH，ＤＮＡ', 'ABC PH dna');
perfect('3.5℃，65%，2023年', '三点五摄氏度 百分之六十五 二〇二三年');
perfect('2个，十五只，三万零六百人，1.03', '两个 15只 30600人 一点零三');
perfect('十二，四十五，一百零三，三千五百二十九', '12 45 103 3529');
perfect('４×３＝１２，5＋6＞7', '四乘以三等于十二 五加六大于七');
perfect('甲乙，K+→Na+↑；氧气↓', '甲乙K+→Na+↑氧气↓');
assert.equal(check('50%', '百分之五十').total, 3);
assert.equal(check('实践-认识-实践。', '').counts.miss, 6);
assert.equal(check('𠮷字', '𠮷').counts.ok, 1);
assert.deepEqual(check('甲乙丙丁', '甲丁').counts,{ok:2, miss:2, issue:0, extra:0});
assert.deepEqual(check('世界，物质。', '世界精神').parts, [
  {type:'ok',text:'世界',heard:'世界'}, {type:'plain',text:'，',heard:''},
  {type:'issue',text:'物质',heard:'精神'}, {type:'plain',text:'。',heard:''}
]);
assert.deepEqual(check('客观实在性', '客观自在性').parts[1],{type:'issue',text:'实',heard:'自'});
assert.deepEqual(check('甲乙', '甲多余乙').parts[1],{type:'extra',text:'',heard:'多余'});
assert.deepEqual(check('', '有人').counts,{ok:0, miss:0, issue:0, extra:2});
assert.deepEqual(check('实事求是', '事实求是').parts[0],{type:'issue',text:'实事',heard:'事实'});
assert.deepEqual(check('矛盾运动', '运动矛盾').counts,{ok:0, miss:0, issue:4, extra:0});
assert.equal(check('甲乙丙丁戊', '乙甲丙丁己').counts.issue,3);
assert.equal(check('K+↑', 'K-↓').counts.issue,2);
assert.equal(check('123.45', '123.46').counts.issue,1);
assert.equal(check('1.5%', '15%').counts.miss,1);
assert.equal(check('𝟚', '𝟙').counts.issue,1);
assert.equal(check('并不相同', '并相同').counts.miss,1);
assert.deepEqual(compare(null,null),compare('',''));

// Repeated words must stay with their spoken clause rather than jumping to
// the last matching ending or the first matching beginning in another clause.
const m001={a:'马克思主义是由马克思、恩格斯创立并为后继者所不断发展的科学理论体系，是关于自然、社会和人类思维发展一般规律的学说，是关于社会发展规律的学说。'};
const firstClause = check(m001.a,
  '马克思主义是由马克思、恩格斯创立并为后人所发展的理论体系，是关于自然、社会和人类思维发展一般规律的学说。');
const finalWords = firstClause.parts.findIndex(part => part.type === 'ok' &&
  part.text === '社会和人类思维发展一般规律的学说');
assert(finalWords >= 0);
assert(firstClause.parts.slice(finalWords+1).every(p => ['plain','miss'].includes(p.type)));
function correctRuns(ref, heard) {
  return check(ref, heard).parts.filter(p => p.type === 'ok').map(p => p.text);
}
assert.deepEqual(correctRuns('人的基础，人的根本。','人的根本。'), ['人的根本']);
assert.deepEqual(correctRuns('医学是科学，伦理是科学。','医学是科学。'), ['医学是科学']);
assert.deepEqual(correctRuns('人的基础，人的根本。','人的基础。'), ['人的基础']);
assert.deepEqual(correctRuns('人的根本。','人的基础，人的根本。'), ['人的根本']);
assert.equal(check('物质。物质。', '物质。').parts[0].type, 'ok');

// All supplied answers must be perfectly recoverable both with and without
// spoken text. No pictures, numbers or list markers may become speech errors.
let tested = 0;
{
  const source=require('fs').readFileSync(path.join(__dirname,'../app/src/main/assets/bank.js'),'utf8');
  for (const {a} of JSON.parse(source.split(/;\r?\nconst CHAPTERS=/)[0].slice('const BANK='.length))) {
    perfect(a, a);
    const silent = check(a, '');
    assert.equal(silent.total, silent.counts.miss);
    assert.equal(silent.total, compare(a, a).total);
    tested++;
  }
}
// Stress both the exact path and anchoring for larger-than-card pasted texts.
const p = '实践是人类能动地改造世界的社会性的物质活动。'.repeat(240);
const long = check('甲'+p+'乙'+p+'丙', '丁'+p+'乙'+p+'戊');
assert.equal(long.counts.issue,2);
assert.equal(long.counts.extra+long.counts.miss,0);
assert.equal(check('甲'.repeat(10000),'乙').counts.miss,9999);
assert.equal(check('甲','乙'.repeat(10000)).counts.extra,9999);
perfect(' '.repeat(10000)+'医学', '医学');
console.log('Recitation alignment passed. Tested all '+tested+' supplied answers.');
