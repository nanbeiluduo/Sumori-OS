#pragma once
#include "app.h"
#include "esp_err.h"
extern const app_desc_t sumori_shell;
extern const app_desc_t sumori_update;
void sumori_splash(uint8_t *fb);
void sumori_trial(bool passed);
void sumori_activity(bool reading, bool forward);
void sumori_auto(app_ctx_t *ctx);
bool sumori_busy(void);
#define SUMORI_URL "https://nanbeiluduo.github.io/Sumori-OS/updates/"
#define SUMORI_LAYOUT "rdp-g01-w-ab1"
#define SUMORI_SLOT 0x780000
enum ime_field { OWNER_NAME, RENAME, BOOK_QUERY, SETTING_QUERY };
typedef void (*ime_preview_t)(uint8_t *fb,const char *query);
void ime_begin(enum ime_field field,const char *saved,ime_preview_t preview);
void ime_render(uint8_t *fb);
bool ime_hold(int x,int y);
int ime_tap(int x,int y,char *out); // -1 cancel, 0 editing, 1 commit
bool sumori_book_surface(void);
