"""Package signed firmware for the Sumori stable transport. No credentials in the output."""
from pathlib import Path
import hashlib,struct,json,sys,re,shutil,argparse
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding
FMT='<4s16s16sI32s144s'
def make(image,key,notes):
    if not 256<=len(image)<=0x780000 or image[0]!=0xe9 or image[32:36]!=b'\x32\x54\xcd\xab':
        raise ValueError('invalid ESP32-S3 application')
    if int.from_bytes(image[12:14],'little')!=9: raise ValueError('chip')
    version=image[48:80].split(b'\0')[0]
    if not re.fullmatch(rb'\d{1,3}\.\d{1,3}\.\d{1,3}',version) or image[80:112].split(b'\0')[0]!=b'sumori_ab1':
        raise ValueError('application version or layout')
    if not 0<len(notes.encode())<144 or any(ord(c)<32 for c in notes):raise ValueError('notes')
    sha=hashlib.sha256(image).digest()
    header=struct.pack(FMT,b'SUM1',b'rdp-g01-w-ab1',version,len(image),sha,notes.encode())
    sig=key.sign(header,padding.PKCS1v15(),hashes.SHA256())
    if len(header)!=216 or len(sig)!=384:raise ValueError('key or header')
    key.public_key().verify(sig,header,padding.PKCS1v15(),hashes.SHA256())
    return header+sig,sha.hex(),version.decode()
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for name in ['app','key','output']:p.add_argument(name,type=Path)
    p.add_argument('--notes',required=True)
    a=p.parse_args()
    if a.key.resolve().is_relative_to(a.output.resolve()):raise ValueError('key must remain private')
    key=serialization.load_pem_private_key(a.key.read_bytes(),password=None)
    image=a.app.read_bytes()
    blob,digest,ver=make(image,key,a.notes)
    a.output.mkdir(parents=True,exist_ok=True)
    (a.output/(digest+'.bin')).write_bytes(image)
    (a.output/'latest.sum').write_bytes(blob)
    print(ver,len(image),digest)
