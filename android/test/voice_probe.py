"""Build a test-only instrumentation APK. Requires out/probe.pcm (mono 16k PCM16LE)."""
import subprocess,os,sys,zipfile,shutil
from pathlib import Path
base=Path(__file__).resolve().parents[1]
os.chdir(base)
sdk=Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or os.path.expandvars(r'%LOCALAPPDATA%\Android\Sdk'))
bt=sdk/'build-tools/36.0.0'
api=sdk/'platforms/android-36/android.jar'
work=base/'out/probe'
work.mkdir(exist_ok=True)
def run(*cmd):
    subprocess.run(list(map(str,cmd)),check=True)
def tool(name):
    return bt/(name+('.bat' if name in ('d8','apksigner') else '.exe') if os.name=='nt' else name)
manifest=work/'AndroidManifest.xml'
manifest.write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="cn.mayuan.probe">
 <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="36"/>
 <application android:label="Mayuan Notes Voice Probe" android:testOnly="true" android:allowBackup="false"/>
 <instrumentation android:name="cn.mayuan.probe.VoiceProbe" android:targetPackage="cn.mayuan.notes"/>
</manifest>''',encoding='utf8')
run(tool('aapt2'),'link','-o',work/'base.apk','-I',api,'--manifest',manifest)
run('javac','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',api,'-classpath',os.pathsep.join(str(p) for p in [base/'out/classes',*Path('deps').glob('*.jar')]),'-d',work,'test/VoiceProbe.java')
run(tool('d8'),'--lib',api,'--classpath','out/app-classes.jar','--min-api','26','--output',work,*list(work.rglob('*.class')))
with zipfile.ZipFile(work/'base.apk') as old,zipfile.ZipFile(work/'t.apk','w') as dst:
    for i in old.infolist():dst.writestr(i.filename,old.read(i))
    dst.write(work/'classes.dex','classes.dex')
    dst.write('out/probe.pcm','assets/probe.pcm')
run(tool('zipalign'),'-f','4',work/'t.apk',work/'a.apk')
run(tool('apksigner'),'sign','--ks','local/mayuan-notes-release.jks','--ks-pass','file:local/signing.secret','--out',work/'test.apk',work/'a.apk')
if len(sys.argv)>1:
    assert sys.argv[1].startswith('emulator-')
    adb=[sdk/('platform-tools/adb.exe' if os.name=='nt' else 'platform-tools/adb'),'-s',sys.argv[1]]
    run(*adb,'install','-r','-t',work/'test.apk')
    run(*adb,'shell','am','instrument','-w','cn.mayuan.probe/.VoiceProbe')

