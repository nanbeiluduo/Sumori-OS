"""Create development artifacts from flasher_args.json. Does not talk to a device."""
from pathlib import Path
import sys,json,subprocess,hashlib,struct,zipfile,shutil
from channel import make,serialization,hashes,padding
out,keypath,dest=map(Path,sys.argv[1:4])
if keypath.resolve().is_relative_to(dest.resolve()):raise ValueError('keep private keys outside outputs')
config=(out/'config/sdkconfig.h').read_text('utf8')
for flag in ['BOOTLOADER_APP_ROLLBACK_ENABLE','SECURE_SIGNED_ON_UPDATE','SECURE_SIGNED_APPS_NO_SECURE_BOOT','IDF_TARGET_ESP32S3']:
 if f'#define CONFIG_{flag} 1' not in config:raise ValueError(flag)
if '#define CONFIG_SECURE_BOOT 1' in config:raise ValueError('hardware secure boot must remain off')
key=serialization.load_pem_private_key(keypath.read_bytes(),password=None)
args=json.loads((out/'flasher_args.json').read_bytes())
files=sorted((int(k,0),out/v) for k,v in args['flash_files'].items())
if [k for k,v in files]!=[0,0x8000,0x1e000,0x20000]:raise ValueError('layout')
app=files[-1][1]
subprocess.run([sys.executable,'-m','espsecure','verify-signature','--version','2','--keyfile',str(keypath),str(app)],check=True)
payload=app.read_bytes()
manifest,sha,v=make(payload,key,sys.argv[4])
dest.mkdir(exist_ok=True,parents=True)
name='Sumori-OS-'+v
dest=dest/name
dest.mkdir(exist_ok=True)
data=bytearray()
sections=[]
for (address,p),maximum in zip(files,[32768,4096,8192,0x780000]):
 raw=p.read_bytes()
 if not 0<len(raw)<=maximum:raise ValueError(p)
 data+=raw
 sections.append(dict(address=address,size=len(raw),sha256=hashlib.sha256(raw).hexdigest()))
header=json.dumps(dict(model='RDP-G01-W',layout='rdp-g01-w-ab1',version=v,files=sections),separators=(',',':')).encode()
container=b'SMF2'+struct.pack('<I',len(header))+header+data
(dest/(name+'.factory')).write_bytes(container+key.sign(container,padding.PKCS1v15(),hashes.SHA256()))
(dest/(name+'.ota')).write_bytes(manifest+payload)
(dest/'latest.sum').write_bytes(manifest)
(dest/(sha+'.bin')).write_bytes(payload)
(dest/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256(f.read_bytes()).hexdigest()+'  '+f.name+'\n' for f in sorted(dest.iterdir()) if f.suffix in {'.factory','.ota','.sum','.bin'}),encoding='utf8')
print(v, len(payload), len(payload)/0x780000,sha)
