"""Verify offline Vosk inputs. Run directly to fetch missing upstream archives."""
from pathlib import Path
import hashlib
import io
import shutil
import struct
import urllib.request
import zipfile

BASE = Path(__file__).resolve().parents[1]
DEPS = BASE / 'deps'
ASSETS = BASE / 'app/src/main/assets'
MODEL = ASSETS / 'asr'
LICENSES = ASSETS / 'licenses'
MAVEN = 'https://repo.maven.apache.org/maven2/'
ABIS = ('arm64-v8a', 'armeabi-v7a', 'x86_64')
# Versions match the Android AAR and its exact JNA dependency in Maven Central.
AARS = (
    ('com/alphacephei/vosk-android/0.3.75/vosk-android-0.3.75.aar',
     'ab2f8b91ac8051561aa325546b35fed9a68b36b8121bac5c6fb927525c4adfad', 'libvosk.so'),
    ('net/java/dev/jna/jna/5.18.1/jna-5.18.1.aar',
     '7f053e3ec99e14dd71259c82c1c8a02738d64a13c31226b2acc170f3060951e0', 'libjnidispatch.so'),
)
MODEL_URL = 'https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip'
MODEL_SHA = '3af8b0e7e0f835ae9d414ce5df580237a3cfb08d586c9fbbb0f7ff29ad5b14ba'
# Fingerprint the expanded tree so the source package need not include two copies.
TREE_SHA = 'a313b87cc3c904138a1830886dcc6b6cdcbbd21c7f95edb72b8d6b751fad03cc'


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.digest()


def archive(url, expected, fetch):
    path = DEPS / url.rsplit('/', 1)[-1]
    if path.is_file() and digest(path).hex() == expected:
        return path
    if not fetch:
        raise RuntimeError(f'Missing or invalid {path.name}. Run python tools/deps.py')
    print('Downloading', url, flush=True)
    partial = path.with_suffix(path.suffix + '.part')
    try:
        with urllib.request.urlopen(url, timeout=180) as src, partial.open('wb') as dest:
            shutil.copyfileobj(src, dest)
        if digest(partial).hex() != expected:
            raise ValueError(f'SHA-256 mismatch for {path.name}')
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)
    return path


def save(path, content):
    if not path.is_file() or path.read_bytes() != content:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def valid_model():
    h = hashlib.sha256()
    for name in sorted(p.relative_to(MODEL).as_posix() for p in MODEL.rglob('*') if p.is_file()):
        h.update(name.encode('utf-8') + b'\0' + digest(MODEL / name))
    return h.hexdigest() == TREE_SHA


def check_elf(data, abi, filename):
    """Validate architecture and the load segments, separately from APK zipalign."""
    elf64 = abi != 'armeabi-v7a'
    machine = {'arm64-v8a': 183, 'armeabi-v7a': 40, 'x86_64': 62}[abi]
    if (data[:4] != b'\x7fELF' or data[4:6] != bytes([2 if elf64 else 1, 1])
            or struct.unpack_from('<H', data, 18)[0] != machine):
        raise ValueError(f'Invalid ELF architecture for {abi}/{filename}')
    offset = struct.unpack_from('<Q' if elf64 else '<I', data, 32 if elf64 else 28)[0]
    stride, count = struct.unpack_from('<HH', data, 54 if elf64 else 42)
    minimum = 16384 if elf64 else 4096
    load = 0
    for n in range(count):
        ph = struct.unpack_from('<IIQQQQQQ' if elf64 else '<8I', data, offset + n * stride)
        if ph[0] == 1:
            load += 1
            pos, va = ph[2:4] if elf64 else ph[1:3]
            if ph[-1] < minimum or (pos - va) % minimum:
                raise ValueError(f'Bad PT_LOAD alignment in {abi}/{filename}')
    if not load:
        raise ValueError(f'No PT_LOAD in {abi}/{filename}')


def prepare(fetch=False):
    """Return the compile classpath and verified, unmodified native libraries."""
    DEPS.mkdir(exist_ok=True)
    jars, native = [], {}
    for key, sha, lib in AARS:
        path = archive(MAVEN + key, sha, fetch)
        with zipfile.ZipFile(path) as aar:
            jar = path.with_suffix('.jar')
            content = aar.read('classes.jar')
            save(jar, content)
            jars.append(jar)
            if lib == 'libjnidispatch.so':
                with zipfile.ZipFile(io.BytesIO(content)) as jna:
                    save(LICENSES / 'JNA.txt', jna.read('META-INF/LICENSE'))
                    save(LICENSES / 'LGPL-2.1.txt', jna.read('META-INF/LGPL2.1'))
            for abi in ABIS:
                binary = aar.read(f'jni/{abi}/{lib}')
                check_elf(binary, abi, lib)
                native[f'lib/{abi}/{lib}'] = binary
    if not valid_model():
        path = archive(MODEL_URL, MODEL_SHA, fetch)
        prefix = path.stem + '/'
        with zipfile.ZipFile(path) as z:
            for entry in z.infolist():
                if entry.is_dir():
                    continue
                target = (MODEL / entry.filename[len(prefix):]).resolve()
                if not entry.filename.startswith(prefix) or MODEL.resolve() not in target.parents:
                    raise ValueError(f'Unexpected model member: {entry.filename}')
                # online_cmvn.conf intentionally has length zero.
                save(target, z.read(entry))
        if not valid_model():
            raise ValueError('Unexpected files in assets/asr or invalid model data')
    for name in ('NOTICE', 'Apache-2.0', 'Vosk', 'Kaldi', 'OpenFst', 'OpenBLAS', 'Libffi', 'JNA'):
        if not (LICENSES / (name + '.txt')).is_file():
            raise FileNotFoundError('Missing bundled license: ' + name)
    return jars, native


if __name__ == '__main__':
    jars, libs = prepare(fetch=True)
    print('Model OK:', MODEL)
    print('Java libraries:', ', '.join(j.name for j in jars))
    print('Verified native libraries:', ', '.join(libs))
