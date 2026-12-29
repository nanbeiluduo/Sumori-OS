#!/usr/bin/env bash
set -eo pipefail
. "$IDF_PATH/export.sh"
set -u
cd /src
tag="$1"
summary=$(python firmware/tools/release.py "$tag")
git init /tmp/pico
git -C /tmp/pico fetch --depth=1 https://github.com/MindReset/read_pico_firmware.git 6a247cc94420b85c650b32a6b2c063a360070eee
git -C /tmp/pico checkout --detach FETCH_HEAD
python firmware/patch.py /tmp/pico /tmp/fw /run/sign.pem --version "${tag#v}"
cd /tmp/fw
IDF_TARGET=esp32s3 idf.py build
python /src/firmware/tools/package.py build /run/sign.pem /output "$summary"
pkg="/output/Sumori-OS-${tag#v}"
python /src/firmware/tools/release.py "$tag" --package "$pkg" --target /output/updates
# Redistributable inputs for rebuilding with a different display driver and signing key.
cp -r /src/firmware "$pkg/source"
cp -r /tmp/pico/components/epdiy "$pkg/source/epdiy"
cp /tmp/pico/LICENSE "$pkg/source/UPSTREAM-LICENSE"
tar -czf "$pkg/sources.tar.gz" -C "$pkg" source
cd "$pkg"
sha256sum sources.tar.gz >> SHA256SUMS.txt
