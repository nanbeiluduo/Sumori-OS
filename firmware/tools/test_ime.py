"""Run after patch.py with the assembled tree as the argument. CC may be 'zig cc'."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
search = Path(sys.argv[1]).resolve() / 'components/read_pico_search'
header = (root / 'main/sumori.h').read_text('utf8').split('enum ime_field {', 1)[1]
source = (root / 'main/ime.c').read_text('utf8').split('enum { PINYIN', 1)[1]
table = (root / 'resources/pinyin.bin').read_bytes()
stub = r'''
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <assert.h>
#include "read_pico_search.h"
typedef struct { int x,y,width,height; } EpdRect;
static bool ui_rect_hit(EpdRect r,int x,int y){
    return x>=r.x && x<r.x+r.width && y>=r.y && y<r.y+r.height;
}
#define ui_fill_round_rect(...)
#define ui_draw_round_rect(...)
#define ui_clear_page(...)
#define ui_hairline(...)
#define middle(f,x,y,z,s,d) assert((s)!=NULL && strlen(s)<128)
#define icon(...)
#define avatar(...)
#define limited(...)
#define label(...)
#define ttf_text_width_px(px,s) (strlen(s)*16)
'''
tests = r'''
static char result[65];
static void show(uint8_t *fb,const char *q){assert(strlen(q)<=64);}
static int tap(int id){
    ime_render(NULL);
    for(int j=0;j<used;j++){
        EpdRect a=buttons[j].rect;
        assert(a.x>=0 && a.y>=0 && a.x+a.width<=684 && a.y+a.height<=1216);
        for(int k=0;k<j;k++){
            EpdRect b=buttons[k].rect;
            assert(a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y);
        }
    }
    for(int i=0;i<used;i++){
        EpdRect r=buttons[i].rect;
        assert(r.x>=0 && r.y>=0 && r.x+r.width<=684 && r.y+r.height<=1216);
        if(buttons[i].id==id)return ime_tap(r.x+r.width/2,r.y+r.height/2,result);
    }
    assert(0);return 0;
}
static void type(const char *s){
    for(;*s;s++){
        ime_render(NULL);
        int i=0;
        while(i<used && (buttons[i].id<INPUT_KEY || buttons[i].text[0]!=*s))i++;
        assert(i<used);
        tap(buttons[i].id);
    }
}
static void pick(const char *sy,const char *glyph){
    int i=0;
    char buf[7];
    for(;i<count;i++){syllable(buf,i);if(!strcmp(buf,sy))break;}
    assert(i<count);
    while(selected/4<i/4)tap(SYLL_RIGHT);
    tap(SYLL_KEY+i%4);
    for(i=0;i<candidates();i++){
        if(i/6!=page)tap(PAGE_RIGHT);
        han(i%6,buf);
        if(!strcmp(buf,glyph)){tap(HAN_KEY+i%6);return;}
    }
    assert(0);
}
int main(void){
    ime_begin(OWNER_NAME,"",NULL);
    ime_render(NULL);assert(ime_hold(40,802) && !strcmp(value,"1"));tap(DEL);
    type("l");assert(count>1);type("in");
    assert(tap(OK)==0 && !strcmp(raw,"lin"));
    pick("lin","林");
    tap(MODE_KEY+NINE);type("7426");pick("shan","山");
    assert(tap(OK)==1 && !strcmp(result,"林山"));
    ime_begin(RENAME,result,NULL);
    tap(DEL);assert(!strcmp(value,"林"));
    tap(CLEAR);assert(tap(OK)==0 && tap(CANCEL)==-1 && !strcmp(result,"林山"));
    ime_begin(RENAME,result,NULL);
    tap(MODE_KEY+PINYIN);type("shi");tap(PAGE_RIGHT);assert(page==1);
    tap(PAGE_LEFT);assert(page==0);tap(DEL);assert(!strcmp(raw,"sh"));
    tap(CLEAR);type("lv");pick("lv","绿");
    tap(MODE_KEY+LOWER);tap(MODE_KEY+UPPER);type("A");tap(MODE_KEY+LOWER);type("b");
    tap(MODE_KEY+NUM);tap(ZERO);tap(MODE_KEY+SYMBOL);tap(INPUT_KEY);
    assert(tap(OK)==1 && !strcmp(result,"绿Ab0，"));
    ime_begin(RENAME,"你好",NULL);tap(PUNCT);assert(!strcmp(value,"你好，"));
    ime_begin(RENAME,"一二三四五六七八九一二三四五六七八九",NULL);
    tap(MODE_KEY+LOWER);type("z");assert(chars(value)==18 && notice);
    tap(DEL);assert(chars(value)==17 && strlen(value)==51);
    const char *q[]={"hblx","haibianlaixin","linzhou"};
    for(int i=0;i<3;i++){
        ime_begin(BOOK_QUERY,"",show);type(q[i]);assert(tap(OK)==1);
        assert(read_pico_search_match(i==2?"林舟":"海边来信",result));
    }
    ime_begin(SETTING_QUERY,"",show);type("xtgx");assert(tap(OK)==1);
    assert(read_pico_search_match("系统更新",result));
    ime_begin(BOOK_QUERY,"",show);
    for(int i=0;i<65;i++)type("a");
    assert(strlen(raw)==64 && notice && tap(OK)==1 && strlen(result)==64);
    for(int i=0;i<411;i++){
        ime_begin(OWNER_NAME,"",NULL);
        char syll[7]={0};memcpy(syll,table+16+i*10,6);
        type(syll);assert(count && matches[0]==table+16+i*10 && candidates()>0);
    }
    puts("PASS 411 syllables, 7426, paging, UTF-8, cancel, mixed input, search and limits");
}
'''
with tempfile.TemporaryDirectory() as d:
    tmp = Path(d)
    src = tmp / 'test.c'
    src.write_text(stub + '\nenum ime_field {' + header + '\nstatic const uint8_t table[]={' +
                   ','.join(map(str, table)) + '};\nenum { PINYIN' + source + tests, 'utf8')
    exe = tmp / 'test.exe'
    subprocess.run([*os.getenv('CC','cc').split(), '-std=c11', '-I', search / 'include',
                    src, search / 'read_pico_search.c', '-o', exe], check=True)
    subprocess.run([exe], check=True)
