#pragma once
#include <string.h>
#include "ui_kit.h"
#include "ttf_font.h"

enum { HOUSE, LIBRARY, CHART, GRID, SLIDERS, FIND, PLUS, ARROW, NEXT, USER,
       WIFI, MOON, REFRESH, INFO_ICON, TIMER_ICON, UPLOAD, BATTERY, BOOK, TYPE,
       POWER_ICON, BACK, CLOSE, DELETE_ICON, PLAY, PREV, DOWN, FILE_UP, CLOCK_ICON };

extern const uint8_t atlas[] asm("_binary_art_bin_start");
static inline void art(uint8_t *fb,int x,int y,int w,int h,int offset,bool invert){
    for(int i=0;i<w*h;i++){
        int v=atlas[offset+i/2];
        v=i&1?v&15:v>>4;
        epd_draw_pixel(x+i%w,y+i/w,17*(invert?15-v:v),fb);
    }
}
static inline void icon(uint8_t *fb,int x,int y,int id){
    art(fb,x-20,y-20,40,40,(612*282+84*84)/2+id*800,false);
}
static inline void avatar(uint8_t *fb,int x,int y){
    art(fb,x,y,84,84,612*282/2,false);
}
static inline void label(uint8_t *fb,int x,int y,int size,const char *s){
    ui_text_vc(fb,x,y,size,s,EPD_DRAW_ALIGN_LEFT,false);
}
static inline void middle(uint8_t *fb,int x,int y,int size,const char *s,bool dark){
    ui_text_vc(fb,x,y,size,s,EPD_DRAW_ALIGN_CENTER,dark);
}
static inline void limited(uint8_t *fb,int x,int y,int px,int width,const char *text){
    char line[260];
    size_t n=strlen(text);
    if(n>=sizeof(line))n=sizeof(line)-1;
    while(n && (text[n]&0xc0)==0x80)n--;
    memcpy(line,text,n);line[n]=0;
    while(n && ttf_text_width_px(px,line)>width){
        do { n--; } while(n && (line[n]&0xc0)==0x80);
        line[n]=0;
    }
    label(fb,x,y,px,line);
}
static inline void progress(uint8_t *fb,int x,int y,int w,int percent){
    ui_fill_round_rect(fb,(EpdRect){x,y,w,7},3,0xdd);
    int fill=w*percent/100;
    if(fill>0 && fill<=w)ui_fill_round_rect(fb,(EpdRect){x,y,fill,7},fill<6?0:3,0);
}
void sumori_status(uint8_t *fb);
void sumori_nav(uint8_t *fb,int tab);
void sumori_tab(app_ctx_t *ctx,int tab);
bool sumori_book_surface(void);
extern bool sumori_continue;
