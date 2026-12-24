"""Print the 39 questions from the course data to a bookmarked, text-searchable A4 PDF.

Run from the project root: python tools/print_answers.py
Requires Playwright, Chrome or Chromium, PyMuPDF, and Chinese fonts.
"""

from html import escape
from pathlib import Path
import os
import re
import unicodedata

import pymupdf as fitz
from playwright.sync_api import sync_playwright

import json
def pack():
    src=Path('assets/course.js').read_text(encoding='utf-8').strip()
    return json.loads(src.removeprefix('const COURSE=').removesuffix(';'))


ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / 'answers.pdf'
TITLE = '马克思主义基本原理（2023年版）· 思考题参考答案'

CSS = """
@page {size: A4; margin: 0}
:root{
  --red:#952c27; --light:#bc5d4c; --line:#dbd3c7; --text:#252526; --muted:#635f59;
  --song:"Noto Serif CJK SC","Source Han Serif SC","Songti SC","SimSun",serif;
  --hei:"Microsoft YaHei","Noto Sans CJK SC","PingFang SC",sans-serif;
}
*{margin:0;padding:0;box-sizing:border-box}
body{color:var(--text);font-family:var(--song);line-break:strict;
  print-color-adjust:exact;-webkit-print-color-adjust:exact}
.sheet{width:210mm;height:296.8mm;padding:13.2mm 18.3mm 12mm;
  display:flex;flex-direction:column;break-after:page;position:relative}
.sheet:last-child{break-after:auto}
header{display:flex;align-items:center;justify-content:space-between;
  border-bottom:.75pt solid var(--red);padding-bottom:2.8mm;color:var(--muted);
  font:9.3pt/1.35 var(--hei)}
header .brand{color:var(--red);font-weight:700;letter-spacing:.035em}
header .version{margin-left:1.4mm;font-weight:400;color:var(--muted);letter-spacing:0}
.sep{display:inline-block;width:.6pt;height:9pt;background:var(--line);vertical-align:-1pt;margin:0 2.8mm}
header .chapter-label{margin-right:2mm;color:var(--red);font-weight:700}
main{flex:none;padding-top:var(--vspace);font-size:var(--body)}
.head{display:flex;align-items:center;gap:3.6mm;margin-bottom:var(--vspace)}
.head .num{font:600 11pt/1.5 var(--hei);background:var(--red);color:white;
  padding:1mm 2.1mm 1.15mm;white-space:nowrap}
h1{font-size:20pt;font-weight:700;line-height:1.42;color:var(--red);letter-spacing:.022em}
.head .source{margin-left:auto;text-align:right;font:9.4pt/1.4 var(--hei);color:var(--muted);white-space:nowrap}
.question{font-size:var(--question);font-weight:500;line-height:var(--qheight);text-align:justify;text-wrap:pretty}
.hint{display:flex;gap:3mm;align-items:baseline;margin-top:var(--space);
  padding:var(--inset,2.5mm) 3.5mm;background:#f8f4ee;border-left:1.8pt solid var(--light);
  font:10.25pt/1.8 var(--hei);color:#493f38}
.hint span{flex:1;text-wrap:balance}
.hint strong{flex:none;color:var(--red);letter-spacing:.035em}
h2{display:flex;align-items:center;gap:2.4mm;color:var(--red);font:700 11.2pt/1.45 var(--hei);
  letter-spacing:.04em;margin:var(--vspace) 0 0}
h2:after{content:"";height:.55pt;background:#e2cec6;flex:1}
section{margin-top:var(--space)}
h3{display:flex;align-items:baseline;gap:2mm;font-size:1.014em;font-weight:700;line-height:1.5;color:#352a27}
h3 b{color:var(--red);font:700 1em/1.2 Georgia,"Times New Roman",serif;font-variant-numeric:lining-nums}
h3 span{margin-left:auto;white-space:nowrap;color:var(--muted);font:9pt/1.4 var(--hei)}
section p{margin-top:var(--pGap);line-height:var(--leading);text-align:justify;text-wrap:pretty}
footer{margin-top:auto;flex:none}
.foothead{display:flex;align-items:center;gap:2.4mm;
  font:700 9pt/1.5 var(--hei);color:var(--red);margin-bottom:1.2mm}
.foothead:after{content:"";height:.6pt;background:var(--line);flex:1}
.refs{font:9.6pt/1.48 "Times New Roman",var(--song);color:#494645}
.ref{padding-left:1.65em;text-indent:-1.65em}
.ref + .ref{margin-top:1mm}
.ref a{color:#603e38;text-decoration:none}
.folio{margin-top:3.4mm;display:flex;align-items:center;justify-content:space-between;
  color:var(--muted);font:9pt/1.2 var(--hei);letter-spacing:.06em}
.folio .counter{font:10pt/1.2 Georgia,"Times New Roman",serif;letter-spacing:.04em}
.folio .counter b{font-weight:700;color:var(--red);font-size:11pt}
"""

# The design grid and headers stay fixed. Only the vertical spacing, body size
# and leading are tuned to fit variable-length prompts without clipping.
FIT = """
async () => {
  await document.fonts.ready;
  const results = [];
  const sheets = [...document.querySelectorAll('.sheet')];
  for (const sheet of sheets) {
    const main = sheet.querySelector('main');
    const footer = sheet.querySelector('footer');
    const fixedSection = sheet.querySelector('.head');
    const hint=sheet.querySelector('.hint span');
    for(let sz=10.5; sz>=8.875; sz-=.125) {
      hint.style.fontSize=sz+'pt';
      if(hint.offsetHeight<parseFloat(getComputedStyle(hint).lineHeight)*1.5) break;
    }
    function adjust(t) {
      const params = {
        '--body': (10.7 + 2.22 * Math.min(1, t / .86)) + 'pt',
        '--question': (10.45 + 1.65 * Math.min(1, t / .86)) + 'pt',
        '--vspace': (3.3 + 4.9*t) + 'mm',
        '--space': (2.05 + 3.65*t) + 'mm',
        '--pGap': (.4 + 1.0*t) + 'mm',
        '--inset': (2.25 + 1.4*t) + 'mm',
        '--leading': (1.44 + .445*t).toString(),
        '--qheight': (1.48 + .35*t).toString()
      };
      for (const [key,v] of Object.entries(params)) sheet.style.setProperty(key,v);
      const bottom = sheet.getBoundingClientRect().bottom - parseFloat(getComputedStyle(sheet).paddingBottom);
      return bottom - footer.getBoundingClientRect().height - main.getBoundingClientRect().bottom;
    }
    let low=0,high=1;
    if (adjust(1)>=18) low=1;
    else for(let k=0;k<11;k++){
      const mid=(low+high)/2;
      if(adjust(mid)>=18) low=mid;
      else high=mid;
    }
    const gap=adjust(low);
    const wide=[...sheet.querySelectorAll('main, h1, h3, p, section, .ref, header, .head, .hint')]
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.outerHTML.slice(0,70));
    if(gap<12 || wide.length || fixedSection.offsetHeight>50 || sheet.scrollHeight>sheet.clientHeight+1)
      throw Error(sheet.id+' overflow, gap '+gap+'px, overwide '+JSON.stringify(wide));
    results.push({id:sheet.id,gap:Math.round(gap),size:parseFloat(getComputedStyle(main).fontSize)*.75});
  }
  return results;
}
"""


def pg(pages):
    return '第 ' + str(pages).replace('-', '–').replace(',', '、') + ' 页'


def chapter(ch):
    return ch['label'] if not ch['chapter'] else ch['label']+'　'+ch['title']


def ref_line(raw):
    text = escape(raw)
    text = re.sub(r'(北京[:：].*)$',r'<span style="white-space:nowrap">\1</span>',text)
    text = re.sub(r'(https?://[^\s]+)(?=\.$)', r'<a href="\1">\1</a>', text)
    return '<div class="ref">'+text+'</div>'


def sheet(q, ch, no, total):
    p = str(q['page'])
    if q['endPage'] != q['page']:
        p += '-' + str(q['endPage'])
    label = escape(ch['label'])
    ch_text = f'<span class="chapter-label">{label}</span>'
    if ch['chapter']:
        ch_text += escape(ch['title'])
    sections = ''.join(
        f'<section><h3><b>{i:02}</b>{escape(h)}<span>教材{pg(pages)}</span></h3>'
        f'<p>{escape(body)}</p></section>'
        for i,(h,body,pages) in enumerate(q['paragraphs'],1))
    refs = ref_line(q['ref']) + (ref_line(q['extra']) if q.get('extra') else '')
    return f"""
    <article id="{escape(q['id'])}" class="sheet">
      <header>
        <div><span class="brand">马克思主义基本原理</span><span class="version">2023 年版</span><i class="sep"></i>思考题参考答案</div>
        <div>{ch_text}</div>
      </header>
      <main>
        <div class="head"><span class="num">第 {q['number']} 题</span>
          <h1>{escape(q['title'])}</h1><div class="source">原题{pg(p)}</div>
        </div>
        <p class="question"><strong>题意重述</strong>　{escape(q['text'])}</p>
        <div class="hint"><strong>作答思路</strong><span>{escape(q['hint'])}</span></div>
        <h2>参考答案</h2>
        {sections}
      </main>
      <footer>
        <div class="foothead">参考文献</div>
        <div class="refs">{refs}</div>
        <div class="folio"><span>{label}　·　思考题 {q['number']}</span>
          <div class="counter"><b>{no:02}</b>　/　{total:02}</div>
        </div>
      </footer>
    </article>"""


def normalize(text):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', text))


def generate(course):
    ch,qs = course['ch'],course['qs']
    assert len(qs) == 39
    content = ''.join(sheet(q, ch[q['chapter']], i, len(qs)) for i,q in enumerate(qs,1))
    html = f'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>{TITLE}</title><style>{CSS}</style><body>{content}</body></html>'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel=None if Path(pw.chromium.executable_path).is_file() else 'chrome')
        page = browser.new_page()
        page.emulate_media(media='print')
        page.set_content(html, wait_until='load')
        metrics = page.evaluate(FIT)
        pdf = page.pdf(format='A4', prefer_css_page_size=True, print_background=True)
        browser.close()
    print('Minimum body size %.2f pt, gaps before references %d to %d px' % (
        min(x['size'] for x in metrics),min(x['gap'] for x in metrics),max(x['gap'] for x in metrics)))
    toc=[]
    with fitz.open(stream=pdf, filetype='pdf') as doc:
        assert len(doc) == len(qs), (len(doc),len(qs))
        for i,(p,q) in enumerate(zip(doc,qs),1):
            if q['number']==1:
                toc.append([1,chapter(ch[q['chapter']]),i])
            toc.append([2,f"{q['number']}. {q['title']}",i])
            text = normalize(p.get_text())
            assert not any(c in text for c in ('\ufffd','\x00','□')), i
            expected=[q['title'],q['text'],q['hint'],q['ref'],q.get('extra','')]
            for h,body,pgs in q['paragraphs']:
                expected.extend([h,body,pg(pgs)])
            for part in expected:
                if normalize(part) not in text:
                    raise ValueError(f"Page {i}, missing text {part!r}. Extracted {text}")
            assert all(p.rect.contains(fitz.Rect(b[:4])) for b in p.get_text('blocks')), i
        doc.set_toc(toc)
        doc.set_metadata(dict(title=TITLE,subject='导论及第一至七章，逐题作答与教材依据'))
        output_bytes = doc.tobytes(garbage=4,deflate=True)
    OUTPUT.write_bytes(output_bytes)
    print(f'{len(qs)} pages checked, {len(toc)} bookmarks. Saved {OUTPUT.name}')


if __name__ == '__main__':
    os.chdir(ROOT)
    generate(pack())
