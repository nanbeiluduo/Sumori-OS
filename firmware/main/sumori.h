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
void ime_begin(const char *saved);
void ime_render(uint8_t *fb);
bool ime_tap(int x,int y,char out[56]);
