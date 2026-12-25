"""Compile the same course used on Pages into an offline Android study deck."""
from pathlib import Path
import json,shutil

BASE=Path(__file__).resolve().parents[1]
ASSETS=BASE/'app/src/main/assets'
WEB=BASE.parent/'assets'

def compile_bank():
    data=json.loads((WEB/'course.js').read_text('utf8').partition('=')[2].strip().rstrip(';'))
    chapters=data['ch']
    book=[]
    for c in chapters:
        chapter=c['chapter']
        def add(x,q,a,kind,**meta):
            page=str(x['page'])
            if x['endPage']!=x['page']:page+='–'+str(x['endPage'])
            book.append(dict(id=x['id'],subject='marx',group=c['label'],kind=kind,q=q,a=a,
                        source='马克思主义基本原理（2023年版）',pages=x.get('pages',page),**meta))
        for x in data['rev']:
            if x['chapter']==chapter:
                add(x,x['title'],x['body'],x['kind'],lesson=x['lesson'],year=x.get('year',''),exam=x.get('exam',False))
        for x in data['qs']:
            if x['chapter']==chapter:
                add(x,x['text'],'\n'.join(t+'。'+s for t,s,p in x['paragraphs']),'课后思考题',
                    title=x['title'],hint=x['hint'],ref=x['ref'],parts=x['paragraphs'],number=x['number'])
        for x in c['sections']:
            add(x,'判断并说明理由。'+x['test'],('正确。' if x['correct'] else '错误。')+x['why'],'随堂辨析',lesson=x['id'])
    assert len(book)==len(set(q['id'] for q in book))==397
    assert sum(bool(q.get('exam')) for q in book)==57
    assert all(q['q'] and q['a'] for q in book)
    def line(name,value):
        return 'const '+name+'='+json.dumps(value,ensure_ascii=False,separators=(',',':'))+';\n'
    (ASSETS/'bank.js').write_text(line('BANK',book)+line('CHAPTERS',chapters),'utf8')
    for f in ('mark.svg','marx.webp'):
        shutil.copyfile(WEB/f,ASSETS/f)
    print('Compiled',len(book),'cards')

if __name__=='__main__':compile_bank()
