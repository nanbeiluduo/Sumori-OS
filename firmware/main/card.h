#pragma once
#include "nvs.h"
#include <stdbool.h>
typedef struct { const char *ns; esp_err_t err; } card_handle_t;
bool card_ready(void);
bool card_prepare(void);
bool card_reset_requested(void);
bool card_confirm_reset(bool reset);
esp_err_t card_open(const char *, nvs_open_mode_t, card_handle_t *);
esp_err_t card_get_blob(card_handle_t,const char *,void *,size_t *);
esp_err_t card_set_blob(card_handle_t,const char *,const void *,size_t);
esp_err_t card_get_str(card_handle_t,const char *,char *,size_t *);
esp_err_t card_set_str(card_handle_t,const char *,const char *);
esp_err_t card_get_u8(card_handle_t,const char *,uint8_t *);
esp_err_t card_set_u8(card_handle_t,const char *,uint8_t);
esp_err_t card_get_u32(card_handle_t,const char *,uint32_t *);
esp_err_t card_set_u32(card_handle_t,const char *,uint32_t);
esp_err_t card_erase_key(card_handle_t,const char *);
static inline esp_err_t card_commit(card_handle_t h){return h.err;}
static inline void card_close(card_handle_t h){(void)h;}
