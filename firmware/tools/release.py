"""Prepare release notes and publish only the verified files of a single build."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct

ROOT = Path(__file__).resolve().parents[2]
CHANNEL = ROOT / 'docs/updates'
VERSION = re.compile(r'v(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})')


def number(tag):
    match = VERSION.fullmatch(tag)
    if not match:
        raise ValueError('版本应为 vX.X.X，每段为 0 至 999')
    return tuple(map(int, match.groups()))


def summary(body):
    paragraph = re.split(r'\n[ \t]*\n', body.lstrip('\ufeff').strip(), 1)[0]
    text = ' '.join(paragraph.split())
    if not text or text.startswith(('#', '-', '*', '>', '<', '[', '~~~', '¶', chr(96))):
        raise ValueError('第一段须为纯文本摘要，后面空一行')
    if len(text) > 63 or len(text.encode()) > 143 or any(ord(c)<32 for c in text):
        raise ValueError('设备摘要限 63 字符和 143 个 UTF-8 字节')
    return text


def validate(tag):
    v = number(tag)
    history = json.loads((CHANNEL / 'history.json').read_bytes())
    if any(number(item['version']) >= v for item in history):
        raise ValueError('拒绝重复版本或回退')
    current = (CHANNEL/'latest.sum').read_bytes()
    if len(current) != 600 or current[:4] != b'SUM1' or v <= number('v'+current[20:36].split(b'\0')[0].decode()):
        raise ValueError('通道基线错误或版本未递增')
    body = (ROOT/'docx'/f'{tag}.md').read_text('utf-8-sig')
    return history, summary(body)


def publish(tag, folder, target):
    from cryptography.hazmat.primitives import serialization, hashes
    from cryptography.hazmat.primitives.asymmetric import padding
    history, note = validate(tag)
    js = (ROOT/'docs/serial.js').read_text('utf8')
    trust = re.search(r"const trust='([A-Za-z0-9+/=]+)'", js).group(1)
    key = serialization.load_der_public_key(base64.b64decode(trust,validate=True))
    prefix = 'Sumori-OS-'+tag[1:]
    raw = (folder/'latest.sum').read_bytes()
    if len(raw) != 600:
        raise ValueError('清单长度错误')
    key.verify(raw[216:], raw[:216], padding.PKCS1v15(), hashes.SHA256())
    magic, layout, version, size, digest, notes = struct.unpack('<4s16s16sI32s144s',raw[:216])
    if (magic,layout.rstrip(b'\0'),version.rstrip(b'\0'),notes.rstrip(b'\0')) != (
            b'SUM1',b'rdp-g01-w-ab1',tag[1:].encode(),note.encode()):
        raise ValueError('签名内容与版本说明不一致')
    sha = digest.hex()
    app = (folder/(sha+'.bin')).read_bytes()
    if size!=len(app) or size>0x780000 or hashlib.sha256(app).digest()!=digest:
        raise ValueError('升级镜像错误')
    if (folder/(prefix+'.ota')).read_bytes()!=raw+app:
        raise ValueError('OTA 包错误')
    factory = (folder/(prefix+'.factory')).read_bytes()
    key.verify(factory[-384:],factory[:-384],padding.PKCS1v15(),hashes.SHA256())
    pos = 8+int.from_bytes(factory[4:8],'little')
    meta = json.loads(factory[8:pos])
    if (factory[:4],meta['version'],meta['model'],meta['layout'])!=(b'SMF2',tag[1:],'RDP-G01-W','rdp-g01-w-ab1'):
        raise ValueError('整机包不匹配')
    if [part['address'] for part in meta['files']] != [0,32768,122880,131072]:
        raise ValueError('分区不匹配')
    for part in meta['files']:
        data=factory[pos:pos+part['size']]
        if hashlib.sha256(data).hexdigest()!=part['sha256']:
            raise ValueError('分段摘要错误')
        pos+=part['size']
    if data!=app or pos+384!=len(factory):
        raise ValueError('整机包与升级包不是同一构建')
    target.mkdir(exist_ok=True,parents=True)
    history.insert(0,{'version':tag,'summary':note})
    (target/(sha+'.bin')).write_bytes(app)
    (target/(sha+'.factory')).write_bytes(factory)
    (target/'history.json').write_text(json.dumps(history,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    (target/'latest.sum').write_bytes(raw)
    return sha


if __name__ == '__main__':
    p=argparse.ArgumentParser()
    p.add_argument('tag')
    p.add_argument('--package',type=Path)
    p.add_argument('--target',type=Path,default=CHANNEL)
    args=p.parse_args()
    if args.package:
        print(publish(args.tag,args.package,args.target))
    else:
        print(validate(args.tag)[1])
