"""Smoke-test packaged UI and storage with Chrome, without network access."""
from pathlib import Path
from playwright.sync_api import sync_playwright

def test(browser,width):
    t=browser.new_page(viewport={'width':width,'height':780},is_mobile=True,has_touch=True)
    t.set_default_timeout(3000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    t.goto((Path(__file__).resolve().parents[1]/'app/src/main/assets/index.html').as_uri())
    js=t.evaluate
    def click(a):t.locator('[data-a="'+a+'"]:visible').first.click()
    def back():assert js('onNativeBack()')
    def check():assert js('document.body.scrollWidth<=innerWidth+1'),t.inner_text('body')[:100]
    check()
    assert js('BANK.length===397 && units.length===26 && !onNativeBack()')
    for k,n in [('term',204),('qa',39),('past',57)]:
        click('deck:'+k);check()
        assert js('latestRows.length')==n
        back()
    click('deck:read');click('read:s4.2');check()
    js("$('#hours').value=10;calc()")
    assert '150%' in t.inner_text('#equation')
    click('turn:16');back();back()
    click('tab:lib');t.fill('#find','1-2');click('open:q1.2')
    assert '参考文献' in t.inner_text('main') and '33-38' in t.inner_text('main')
    click('practiceThis');click('step');check();click('reveal');click('rate:3')
    assert js('page.view')=='result'
    js("action('tab:lib')");click('open:r2-002');click('star:r2-002')
    click('note:r2-002');t.fill('#note','实践记录');click('saveNote:r2-002')
    click('practiceThis');click('voice:open');click('voice:edit')
    t.fill('#spoken','人类能动地改变世界的物质活动。');click('voice:compare');check()
    assert '漏背' in t.inner_text('body')
    click('voice:grade');click('voice:g2');t.reload()
    assert js("get('r2-002').level===2 && get('r2-002').star && get('r2-002').note==='实践记录'")
    click('daily');back();t.reload();click('resume:learn');back()
    click('tab:quiz');t.select_option('#deck','past');click('qty:n5');click('startQuiz')
    assert js("state.quiz.ids.every(id=>byId[id].exam)")
    t.fill('#draft','我的回答');back();click('resume:quiz')
    assert t.input_value('#draft')=='我的回答'
    for i in range(5):
        click('reveal');click('rate:'+('2' if not i else '3'))
    assert js('historyHere().length===1 && count("wrong")===1')
    js("let saved=backup();state=defaults();handleBackup(saved)");click('yes')
    assert js("historyHere().length===1 && count('wrong')===1 && state.learn.ids.length===10")
    click('theme');click('settings');click('size');click('font:2');back()
    assert js("state.size===2&&state.dark")
    check()
    failures=js("""()=>{
      let bad=[];
      for(let q of BANK){
        page={id:q.id,view:'detail'};paint();
        if(document.body.scrollWidth>innerWidth+1 || !document.querySelector('#solution') ||
            /undefined|NaN|\\[object Object\\]/.test(app.innerText))bad.push(q.id)
      }
      for(let u of units){
        page={id:u.id,view:'read'};paint();
        if(document.body.scrollWidth>innerWidth+1 || !document.querySelector('.reading'))bad.push(u.id)
      }
      return bad;
    }""")
    assert not failures and not errors,(failures[:6],errors[:2])
    print(width,'passed')
    t.close()

with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome')
    for w in [320,393,448]:test(b,w)
    b.close()
