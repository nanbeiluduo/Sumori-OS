"""Assemble a disposable ESP-IDF project from the pinned Read Pico source and local overlays."""
from pathlib import Path
import argparse, shutil, struct, json, hashlib, subprocess, zlib, re
root=Path(__file__).absolute().parent
res=root/'resources'
REV='6a247cc94420b85c650b32a6b2c063a360070eee'
args=argparse.ArgumentParser()
args.add_argument('upstream',type=Path)
args.add_argument('target',type=Path)
args.add_argument('key',type=Path)
args.add_argument('--version',default='0.1.3')
a=args.parse_args()
if not re.fullmatch(r'[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}',a.version): raise ValueError('version')
if subprocess.check_output(['git','-C',str(a.upstream),'rev-parse','HEAD'],text=True).strip()!=REV:raise ValueError('wrong upstream revision')
if subprocess.check_output(['git','-C',str(a.upstream),'status','--porcelain','--untracked-files=no']):raise ValueError('dirty upstream')
dst=a.target
if dst.exists() and any(dst.iterdir()) and not (dst/'.sumori-build').is_file(): raise ValueError('use a dedicated output directory')
dst.mkdir(exist_ok=True,parents=True)
(dst/'.sumori-build').touch()
key=a.key.absolute()
if not key.is_file() or key.resolve().is_relative_to(root.resolve().parent):raise ValueError('store private key outside the repository')
for name in ['main','components']:
 shutil.copytree(a.upstream/name,dst/name,dirs_exist_ok=True,ignore=shutil.ignore_patterns('*.pyc','__pycache__','search_table.h','lock_4bpp.bin','loading_4bpp.bin','builtin.ttf'))
for name in ['dependencies.lock','CMakeLists.txt','LICENSE']:
 shutil.copyfile(a.upstream/name,dst/name)
for f in json.loads((res/'manifest.json').read_bytes())['files']:
 if hashlib.sha256((res/f['path']).read_bytes()).hexdigest()!=f['sha256']:raise ValueError(f['path'])
shutil.copytree(root/'main',dst/'main',dirs_exist_ok=True)
for src,tgt in [('PagefoldHan-Regular.ttf','builtin.ttf'),('mark.bin','mark.bin'),('art.bin','art.bin'),('pinyin.bin','pinyin.bin')]:
 shutil.copyfile(res/src,dst/'main/assets'/tgt)
shutil.copyfile(root/'partitions.csv',dst/'partitions_16M.csv')
def write(p,s):
 (dst/p).write_text(s,encoding='utf8',newline='\n')
def edit(p,*pairs):
 s=(dst/p).read_text('utf8')
 for old,new in pairs:
  if old not in s: raise ValueError((p,old))
  s=s.replace(old,new)
 write(p,s)
defaults=(a.upstream/'sdkconfig.ci').read_text('utf8')
write('sdkconfig.defaults',defaults+f"""
CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y
CONFIG_SECURE_SIGNED_APPS_NO_SECURE_BOOT=y
CONFIG_SECURE_SIGNED_APPS_RSA_SCHEME=y
CONFIG_SECURE_SIGNED_ON_UPDATE_NO_SECURE_BOOT=y
CONFIG_SECURE_BOOT_BUILD_SIGNED_BINARIES=y
CONFIG_SECURE_BOOT_SIGNING_KEY="{key.as_posix()}"
CONFIG_MBEDTLS_CERTIFICATE_BUNDLE=y
CONFIG_MBEDTLS_CERTIFICATE_BUNDLE_DEFAULT_FULL=y
CONFIG_ESP_HTTPS_OTA_ALLOW_HTTP=n
CONFIG_BOOTLOADER_LOG_LEVEL_WARN=y
CONFIG_LWIP_SNTP_MAX_SERVERS=1
""")
edit('CMakeLists.txt',('project(Read_Pico)',f'set(PROJECT_VER "{a.version}")\nproject(sumori_ab1)'))
edit('main/CMakeLists.txt',('set(main_requires','set(main_requires\n    app_update esp_http_client esp-tls mbedtls lwip esp_netif espressif__cjson esp_partition esp_timer'),
 ('"app_main.c"','"app_main.c" "shell.c" "update.c" "ime.c"'),
 ('"assets/lock_4bpp.bin"','"assets/mark.bin" "assets/art.bin"'),('"assets/loading_4bpp.bin"','"assets/pinyin.bin"'))
p='main/app_main.c'
s=(dst/p).read_text('utf8')
s=s[:s.index('extern const uint8_t lock_')]+'#include "sumori.h"\n'+s[s.index('static bool resolve_vcom'):]
s=s[:s.index('static bool images_match_panel')]+s[s.index('void app_main'):]
write(p,s)
edit(p,('if (!images_match_panel()) return;','if (!vcom_ok || !hw.pmu_ready || !hw.touch_ready) { sumori_trial(false); return; }'),
 ('ui_draw_full_image(framebuffer, loading_4bpp_bin_start);','sumori_splash(framebuffer);'),
 ('ttf_font_init();','if (ttf_font_init()!=ESP_OK || !ttf_font_ready()) { sumori_trial(false); return; }'),
 ('if (read_pico_init(&hw) != ESP_OK) return;', 'if (read_pico_init(&hw) != ESP_OK) { sumori_trial(false); return; }'))
edit('main/sleep.c',('extern const uint8_t lock_4bpp_bin_start[] asm("_binary_lock_4bpp_bin_start");','#include "sumori.h"'),
 ('ui_draw_full_image(framebuffer, lock_4bpp_bin_start);','sumori_splash(framebuffer);'))
edit('main/settings.c',('nvs_flash_erase();\n        err = nvs_flash_init();','ESP_LOGE(TAG, "NVS unavailable; automatic erase disabled");'))
edit('main/book/book_store.c',('.format_if_mount_failed = true','.format_if_mount_failed = false'),
 ('esp_err_t err = flash_root(&out[*n]);','esp_err_t err = ESP_ERR_NOT_FOUND;'),
 ('else s_roots_degraded = true;\n    return *n > 0 ? ESP_OK : err;', 'return *n > 0 ? ESP_OK : err;'),
 ('return flash_root(out);','return ESP_ERR_NOT_FOUND;'),('static esp_err_t flash_root(', 'static __attribute__((unused)) esp_err_t flash_root('))
edit('main/app/app_registry.c',('extern const app_desc_t app_home;', '#include "sumori.h"\nextern const app_desc_t app_home;'),('    &app_home,','    &sumori_shell,\n    &sumori_update,\n    &app_home,'),('return &app_home;', 'return &sumori_shell;'))
edit('main/app/app_loop.c',('#include "app_loop.h"','#include "app_loop.h"\n#include "sumori.h"'),
 ('ESP_LOGI(TAG, "UI ready','sumori_trial(true);\n    ESP_LOGI(TAG, "UI ready'),
 ('if (ctx.request_return || ctx.request_app || ctx.request_menu) {','''if (ctx.request_menu && current != &sumori_shell && current != &sumori_update) {
            ctx.request_menu = false; ctx.request_app = &sumori_shell;
        }
        if (ctx.request_return || ctx.request_app || ctx.request_menu) {'''),
 ('if (read_pico_pmu_ready() && !current->holds_pmu','if (!sumori_busy() && read_pico_pmu_ready() && !current->holds_pmu'))
# Reuse the upstream station state machine but never start an HTTP file server during OTA.
edit('components/read_pico_transfer/include/read_pico_transfer.h',('const char *root_dir;', 'bool station_only;\n    const char *root_dir;'))
edit('components/read_pico_transfer/read_pico_transfer.c',('if (stat(cfg->root_dir,','if (!cfg->station_only) {\n    if (stat(cfg->root_dir,'),
 ('    err = esp_netif_init();\n    if (err != ESP_OK) goto fail;', '    }\n    err = esp_netif_init();\n    if (err != ESP_OK) goto fail;'),
 ('    httpd_config_t http = HTTPD_DEFAULT_CONFIG();','    if (!cfg->station_only) {\n    httpd_config_t http = HTTPD_DEFAULT_CONFIG();'),
 ('    if (cfg->mode == READ_PICO_TRANSFER_MODE_AP) {\n        portENTER_CRITICAL(&s_lock);','    }\n    if (cfg->mode == READ_PICO_TRANSFER_MODE_AP) {\n        portENTER_CRITICAL(&s_lock);'))
# Derive the reverse matcher from the same independent Unihan table used for input.
b=(res/'pinyin.bin').read_bytes()
magic,n,m,total,w,crc=struct.unpack_from('<4sHHHHI',b)
assert (magic,n,m,total,w)==(b'PIM1',411,7361,6763,10) and zlib.crc32(b[16:])==crc
words=[];idx=[];reverse={}
for i in range(n):
 syll,start,count=struct.unpack_from('<6sHH',b,16+i*w)
 idx.append(len(words));words.extend(syll.rstrip(b'\0')+b'\0')
 for cp in struct.unpack_from('<%dH'%count,b,16+n*w+start*2):reverse.setdefault(cp,[]).append(i)
points=sorted(reverse);offsets=[0];readings=[]
for cp in points:
 readings.extend(reverse[cp]);offsets.append(len(readings))
s='// Generated from PIM1, Unihan 17.0.0. See resources/Unicode-LICENSE.txt.\n'
for k,x in [('syllables',words),('syllable_offsets',idx),('codepoints',points),('groups',range(len(points))),('group_offsets',offsets),('readings',readings)]:
 s+='static const '+('char' if k=='syllables' else 'uint16_t')+' search_'+k+'[]={'+','.join(map(str,x))+'};\n'
write('components/read_pico_search/search_table.h',s)
print('Sumori OS', a.version, dst)
from cryptography.hazmat.primitives import serialization
pub=serialization.load_pem_private_key(key.read_bytes(),password=None).public_key()
if pub.key_size!=3072:raise ValueError("RSA-3072 development key required")
(dst/'main/assets/trust.der').write_bytes(pub.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.PKCS1))
edit('main/CMakeLists.txt',('"assets/mark.bin"','"assets/trust.der" "assets/mark.bin"'))
edit('main/app_main.c',('    update_display_from_white(&hl);','    if (update_display_from_white(&hl) != 0) { sumori_trial(false); return; }'))
edit('main/apps/app_book.c',('#include "book_store.h"','#include "book_store.h"\n#include "sumori.h"'),
 ('s_full = (++s_turns','sumori_activity(true,dir>0);\n    s_full = (++s_turns'),
 ('static app_redraw_t on_tick(app_ctx_t* ctx) {','static app_redraw_t on_tick(app_ctx_t* ctx) {\n    sumori_activity(s_view==READING,false);'))
edit('main/app/app_loop.c',('if (key >= 0 && current->owns_keys && !menu_open) {','if (sumori_busy() && (key >= 0 || handle_hit)) { ctx.consumed=true; }\n            else if (key >= 0 && current->owns_keys && !menu_open) {'))

edit("main/app/app_loop.c",
 ('const bool handle_hit = ui_menu_handle_hit_test(touch.x, touch.y);',
  'const bool handle_hit = current!=&sumori_shell && current!=&sumori_update && ui_menu_handle_hit_test(touch.x, touch.y);'),
 ('menu_open = !menu_open;', 'if (!menu_open) { ctx.request_app = &sumori_shell; }\n                else menu_open = false;'),
 ('    sumori_trial(true);','    cst836u_touch_t test_sample = {0};\n    sumori_trial(cst836u_read(config->tp,&test_sample)==ESP_OK);'))
edit("main/apps/app_book.c",
 ('#if APP_GC16_EVERY > 0\n    sumori_activity(true,dir>0);','    sumori_activity(true,dir>0);\n#if APP_GC16_EVERY > 0'))
# Use the SD backend for preferences and per-book progress only. Keep Wi-Fi secrets
# and the bootloader's recovery state off removable media.
edit("main/CMakeLists.txt",('"shell.c"','"shell.c" "card.c"'))
for rel in ("main/settings.c","main/book/book_progress.c"):
 text=(dst/rel).read_text('utf8').replace('#include "nvs.h"','#include "card.h"')
 text=re.sub(r'\bnvs_(?=handle_t|open\(|close\(|get_|set_|erase_key\(|commit\()', 'card_', text)
 write(rel,text)
# Drop stale file handles before allowing another card to supply preferences.
edit("main/app/app_loop.c",
 ("if (!menu_open && !ctx.request_app && !ctx.request_menu && !ctx.request_return && current->on_tick != NULL) {",
 """if (media_invalidated && !media_mounted && !sumori_busy() && current!=&sumori_shell) {
            ctx.request_return=false;ctx.request_menu=false;ctx.request_app=&sumori_shell;
        }
        if (!menu_open && !ctx.request_app && !ctx.request_menu && !ctx.request_return && current->on_tick != NULL) {"""))

# Keep the reader, file management and progress lifecycle in the pinned project.
# Replace its ASCII-only keyboard and the default file list at assembly time.
edit("main/book/book_epub.c",("esp_err_t book_epub_open(", '#include "metadata.inc"\n\nesp_err_t book_epub_open('))
edit("main/app/app_loop.c",
 ('#include "app_registry.h"', '#include "app_registry.h"\nextern const app_desc_t app_book;'),
 ('if (try_load_saved_sd_font(!media_invalidated)) {',
  'if (current!=&sumori_shell && !(current==&app_book && sumori_book_surface()) && try_load_saved_sd_font(!media_invalidated)) {'),
 ('current!=&sumori_update && ui_menu_handle_hit_test',
  'current!=&sumori_update && !(current==&app_book && sumori_book_surface()) && ui_menu_handle_hit_test'))
p="main/apps/app_book.c"
s=(dst/p).read_text('utf8')
def splice(begin,end,replacement=''):
 global s
 start=s.index(begin)
 stop=s.index(end,start+len(begin))
 s=s[:start]+replacement+s[stop:]
splice('static EpdRect search_rect(', 'static size_t selected_count(', '#include "shelf.inc"\n')
splice('static const char* search_keys(', 'static void search_begin(')
splice('static app_redraw_t search_action(', 'static bool pending_reserve(')
splice('static void draw_search(', 'static void draw_batch_confirmation(')
splice('    if (s_view == SEARCH) {\n        for (int i = 0; i < 45;', '    if (s_view == BULK)')
splice('    if (s_view == SEARCH) {\n        for (int i = 0; i < 45;', '    if (s_view == BULK')
write(p,s)
edit(p,('#include "sumori.h"','#include "sumori.h"\n#include "paper.h"'),
 ('#define BOOK_ROWS 7','#define BOOK_ROWS 5'),
 ('char name[256];\n    char path[BOOK_STORE_PATH_MAX];','char name[256];\n    char title[128], author[96];\n    char path[BOOK_STORE_PATH_MAX];'),
 ('static bool open_book(app_ctx_t* ctx, const char* path) {',
  """static bool open_book(app_ctx_t* ctx, const char* path) {
    const char *font=app_settings_font_path();
    if (!ttf_font_path_is_builtin(font) && ttf_font_is_builtin()) ttf_font_open(font);"""),
 ('copy_text(s_resume_path, sizeof(s_resume_path), path);\n                    copy_text(s_resume_name, sizeof(s_resume_name), s_shelf[i].name);',
  'open_book(ctx,path);'),
 ('static bool s_recent_sort;', 'static bool s_recent_sort = true;'),
 ('s_search_parent = s_view;', 's_search_parent = s_view;\n    ime_begin(BOOK_QUERY,s_query,book_preview);'),
 ('read_pico_search_match(s_shelf[i].name, s_query)','matches_book(&s_shelf[i],s_query)'),
 ('item->search_match = read_pico_search_match(item->name, s_query);',
  'if (!strcasecmp(ext,".epub")) sumori_metadata(item->path,item->title,item->author);\n            item->search_match = matches_book(item,s_query);'),
 ('read_pico_search_match(p->entry.name, s_query)','matches_book(&p->entry,s_query)'),
 ('if (s_view == SEARCH) { draw_search(fb); unlock_draw(); return; }',
  'if (sumori_book_surface() && !ttf_font_is_builtin()) ttf_font_open_builtin();\n    if (s_view == SEARCH) { ime_render(fb); unlock_draw(); return; }\n    if (sumori_book_surface()) { draw_library(ctx,fb); unlock_draw(); return; }'),
 ('static app_redraw_t gesture_event(app_ctx_t* ctx, const ui_gesture_event_t* ev) {',
  '#include "shelf_touch.inc"\nstatic app_redraw_t gesture_event(app_ctx_t* ctx, const ui_gesture_event_t* ev) {\n    if (sumori_book_surface()) return library_touch(ctx,ev);'),
 ('s_resume_pending = true;', 's_resume_pending = sumori_continue;\n    sumori_continue = false;'))
