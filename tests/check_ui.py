"""Offline Playwright smoke and content checks, from project root."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
sys.stdout.reconfigure(encoding='utf-8')
url=Path('index.html').resolve().as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome')
    errors=[]
    for width in [1360,390,320]:
        t=b.new_page(viewport=dict(width=width,height=900))
        t.set_default_timeout(3500)
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.on('requestfailed',lambda req:errors.append(req.url))
        t.on('request',lambda req:errors.append('external '+req.url) if req.url.startswith('http') else None)
        t.goto(url)
        t.wait_for_selector('.chapter')
        def count(sel,n):
            got=t.locator(sel).count()
            assert n==got,(sel,n,got,t.url)
        def click(act):
            t.locator('[data-do="'+act+'"]:visible').first.click()
        def go(hash):
            t.evaluate('(s)=>location.hash=s',hash)
            t.wait_for_function('(s)=>route===s.split("/")[0]&&scope===(s.split("/")[1]||"")',arg=hash)
        def overflow():
            assert t.evaluate('document.body.scrollWidth<=innerWidth'),t.url
        count('.chapter',8)
        assert t.evaluate('Object.keys(COURSE).sort().join()')=='ch,qs,rev'
        count('#side .nav',5)
        click('list');count('.linear',1);click('grid')
        if width<901:
            click('menu')
            assert t.locator('#side').is_visible()
            click('menu')
        t.locator('.chapter').nth(1).click()
        t.locator('.entry[href="#s1\\.1"]').click()
        click('quiz:false');assert '再想一想' in t.inner_text('.test')
        click('quiz:true');assert '判断正确' in t.inner_text('.test')
        click('done:s1.1');click('star:s1.1');click('note:s1.1')
        t.fill('#draft','测试 **笔记**\n<script>unsafe()</script>')
        click('preview');count('#preview strong',1);count('#preview script',0);click('saveNote:s1.1')
        t.reload();t.wait_for_selector('.note')
        assert '测试' in t.inner_text('.note')
        click('page:26')
        assert t.locator('#openbook').is_hidden()
        t.set_input_files('#bookfile',str(Path('answers.pdf').resolve()))
        assert t.get_attribute('#openbook','href').endswith('#page=35')
        t.fill('#pageNum','39');t.press('#pageNum','Enter')
        assert t.get_attribute('#openbook','href').endswith('#page=48')
        t.keyboard.press('ArrowRight')
        assert t.get_attribute('#openbook','href').endswith('#page=49')
        t.fill('#offset','3')
        assert t.get_attribute('#openbook','href').endswith('#page=42')
        click('unload')
        assert t.locator('#openbook').is_hidden()
        click('close')
        t.keyboard.press('Control+k');t.fill('#keyword','1-2')
        count('#found a[href="#q1.2"]',1)
        t.locator('#found a[href="#q1.2"]').click()
        t.locator('.hint summary').click()
        click('answer');count('.answer .ref',1);overflow()
        click('later:q1.2')
        go('mine/later');count('main .entry',1)
        go('mine/star');count('main .entry',1)
        click('backup')
        with t.expect_download() as downloaded:click('download')
        filename=downloaded.value.path()
        assert json.loads(filename.read_text(encoding='utf8'))['data']['later']['q1.2']
        t.set_input_files('#restore',str(filename))
        t.wait_for_selector('#modal',state='hidden')
        go('questions');count('main .entry',39)
        t.select_option('#chapterFilter','6');t.wait_for_function("scope==='6'");count('main .entry',6)
        go('terms');count('.termGrid a',204)
        t.fill('#filter','物质统一性');assert t.locator('.termGrid a').count()>0
        go('review');count('main .entry',128)
        go('exam');count('main .entry',57);t.select_option('#kindFilter','材料题');count('main .entry',4)
        t.select_option('#yearFilter','2015–2016');count('main .entry',2)
        go('cards/1');click('shuffle');click('flip');count('.flash span',1);click('know');click('weak');click('prev')
        t.keyboard.press('Space');count('.flash span',1)
        go('s4.2');assert '100%'==t.inner_text('#rate b')
        t.focus('#hours');t.keyboard.press('ArrowRight');assert t.inner_text('#rate b')=='112.5%'
        click('baseline');t.focus('#need');t.keyboard.press('ArrowLeft');assert t.inner_text('#rate b')=='128.6%'
        click('theme');assert t.evaluate('state.theme')=='dark'
        go('home');overflow()
        audit=t.evaluate("""()=>{
          let errors=[],seen=0;
          for (const r of ['home','terms','questions','review','exam','mine','cards',...ch.map(h=>'c'+h.chapter),...Object.keys(byId)]){
            route=r;scope='';chapter=byId[r]?.chapter??(+r[1]||0);current=byId[r];shown=true;kindFilter=yearFilter=filterText='';
            if(r==='cards')initCards();
            paint();seen++;
            if(!main.textContent.trim() || /undefined|\\[object Object\\]|\\bNaN\\b/.test(main.textContent))errors.push('empty or broken '+r)
            for(const a of main.querySelectorAll('a[href^="#"]')){
              let h=a.hash.slice(1).split('/')[0];
              if(!/^(home|c[0-7]|terms|questions|review|exam|mine|cards)$/.test(h)&&!byId[h])errors.push('broken target '+a.hash)
            }
            if(document.body.scrollWidth>innerWidth+1)errors.push('overflow '+r)
            if(current?.number&&main.querySelectorAll('.answer h2').length!==current.paragraphs.length)errors.push('missing answer '+r)
          }
          return {seen,errors}
        }""")
        print(width,audit)
        errors.extend(audit['errors']);t.close()
    b.close()
    assert not errors,errors
