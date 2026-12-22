"""Build the Windows pilot in a clean x64 Python environment. No credentials required."""
import importlib.metadata
from pathlib import Path
import shutil
import subprocess
import sys

if sys.platform != 'win32' or sys.maxsize <= 2**32:
    raise SystemExit('Use 64-bit Windows Python.')
destination=Path('dist/TrustCloud-Backup')
if destination.exists():
    raise SystemExit('Build in a clean checkout.')
subprocess.run([sys.executable, '-m', 'PyInstaller', '--onedir', '--clean', '--windowed',
                '--noupx', '--name', 'TrustCloud-Backup', '--specpath', 'build',
                '--exclude-module', 'unittest', '--exclude-module', 'setuptools',
                'scripts/trustcloud-backup.py'],check=True)
licences=destination/'Licences'
licences.mkdir()
python=Path(sys.base_prefix)
shutil.copyfile(python/'LICENSE.txt',licences/'Python.txt')
for folder in (python/'tcl').iterdir():
    source=folder/'license.terms'
    if source.is_file():
        shutil.copyfile(source,licences/(folder.name+'.txt'))
for name in ('pyinstaller','pyinstaller-hooks-contrib'):
    distribution=importlib.metadata.distribution(name)
    for file in distribution.files:
        if '.dist-info' in str(file) and file.name.upper().startswith(('LICENSE','COPYING')):
            shutil.copyfile(distribution.locate_file(file),licences/(name+'-'+file.name))
shutil.copyfile('scripts/trustcloud-backup.py',destination/'TrustCloud-Backup.py')
(destination/'Read me.txt').write_text(
    'TrustCloud desktop backup pilot for 64-bit Windows\n\n'
    'Extract all files and keep the _internal folder next to TrustCloud-Backup.exe.\n'
    'This pilot is unsigned. Follow your device security policy. Never turn off protection.\n'
    'Use a dedicated folder of authorised sample videos, up to 16 MB per recording.\n'
    'Check folder tests compatibility locally. To upload, open Evidence Vault and create a pairing code.\n'
    'Paste your code only in your own helper. Confirm permission and choose Start backup.\n'
    'Keep this computer awake and online and leave the helper running. You can close the browser.\n'
    'The upload connection expires after 24 hours. Stop and disconnect before ejecting a card.\n'
    'Keep originals and review verified copies and expiry dates in the Vault.\n\n'
    'https://www.kinsesogroups.co.uk/trust/app/evidence#import\n'
    'The Python source is provided for inspection. See Licences for runtime notices.\n',
    encoding='utf-8')
