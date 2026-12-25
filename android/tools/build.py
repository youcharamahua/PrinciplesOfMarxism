"""Create a signed standalone Android APK from local Android SDK + JDK 17. No project downloads."""
from pathlib import Path
import os, subprocess, secrets, zipfile
from bank import compile_bank, BASE, ASSETS
from deps import prepare, digest
os.chdir(BASE)
out=BASE/'out'
local=BASE/'local'
src=BASE/'app/src/main'
sdk=Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or os.path.expandvars(r'%LOCALAPPDATA%\Android\Sdk'))
bt=sdk/'build-tools'/'36.0.0'
jar=sdk/'platforms'/'android-36'/'android.jar'
for d in [out,local]:d.mkdir(exist_ok=True)
assert jar.exists() and bt.is_dir(), 'Requires SDK Platform 36 and Build Tools 36.0.0'
env=dict(os.environ)
def run(*args):
    subprocess.run(list(map(str,args)),check=True,env=env)
def tool(name):
    if os.name=='nt':
        name+=('.bat' if name in ['d8','apksigner'] else '.exe')
    return bt/name
jars,native=prepare()   # offline only; tools/deps.py can restore missing archives
compile_bank()
classes=out/'classes'
classes.mkdir(exist_ok=True)
for old in classes.rglob('*.class'):old.unlink()
res=out/'resources.zip'
res.unlink(missing_ok=True)
aapt=tool('aapt2')
run(aapt,'compile','--dir',src/'res','-o',res)
run(aapt,'link','-o',out/'raw.apk','-I',jar,'--manifest',src/'AndroidManifest.xml',res)
run('javac','-encoding','UTF-8','-source','8','-target','8','-Xlint:-options',
    '-bootclasspath',jar,'-classpath',os.pathsep.join(map(str,jars)),'-d',classes,
    *sorted((src/'java').rglob('*.java')))
with zipfile.ZipFile(out/'app-classes.jar','w') as code:
    for path in sorted(classes.rglob('*.class')):
        code.write(path,path.relative_to(classes).as_posix())
(out/'dex.zip').unlink(missing_ok=True)
run(tool('d8'),'--lib',jar,'--release','--min-api','26','--output',out/'dex.zip',
    out/'app-classes.jar',*jars)
assets={p.relative_to(src).as_posix():p for p in ASSETS.rglob('*') if p.is_file()}
with zipfile.ZipFile(out/'raw.apk') as raw,zipfile.ZipFile(out/'unpacked.apk','w') as apk,zipfile.ZipFile(out/'dex.zip') as dex:
    for f in raw.infolist():
        apk.writestr(f.filename,raw.read(f),compress_type=f.compress_type)
    # Copy assets once without aapt's exclusion rules. The model includes an empty file.
    for name,path in sorted(assets.items()):
        method=zipfile.ZIP_STORED if path.suffix.lower() in ('.png','.jpg','.webp') else zipfile.ZIP_DEFLATED
        apk.write(path,name,compress_type=method)
    for name in dex.namelist():
        if name.endswith('.dex'):
            apk.writestr(name,dex.read(name),compress_type=zipfile.ZIP_STORED)
    for name,binary in sorted(native.items()):
        apk.writestr(name,binary,compress_type=zipfile.ZIP_STORED)
run(tool('zipalign'),'-f','-P','16','4',out/'unpacked.apk',out/'aligned.apk')
ks=local/'mayuan-notes-release.jks'
pf=local/'signing.secret'
if not ks.exists():
    if not pf.exists():
        pf.write_text(secrets.token_urlsafe(40),encoding='ascii')
    env['MAYUAN_SIGNING']=pf.read_text('ascii').strip()
    run('keytool','-genkeypair','-alias','mayuan-notes','-keyalg','RSA','-keysize','3072','-validity','10000','-storetype','PKCS12','-keystore',ks,'-storepass:env','MAYUAN_SIGNING','-dname','CN=Mayuan Notes, OU=Android')
target=out/'MayuanNotes-1.0.0.apk'
run(tool('apksigner'),'sign','--ks',ks,'--ks-key-alias','mayuan-notes','--ks-pass','file:'+str(pf),'--v4-signing-enabled','false','--out',target,out/'aligned.apk')
run(tool('apksigner'),'verify','--verbose',target)
run(tool('zipalign'),'-c','-P','16','4',target)
with zipfile.ZipFile(target) as apk:
    assert apk.testzip() is None
    assert len(apk.namelist())==len(set(apk.namelist()))
    assert 'classes.dex' in apk.namelist()
    assert {name for name in apk.namelist() if name.startswith('lib/')}==set(native)
    for name,binary in native.items():
        assert apk.getinfo(name).compress_type==zipfile.ZIP_STORED and apk.read(name)==binary,name
    for name,path in assets.items():
        assert apk.read(name)==path.read_bytes(),name
    assert apk.read('assets/bank.js')==(ASSETS/'bank.js').read_bytes()
print(target,target.stat().st_size,digest(target).hex())
