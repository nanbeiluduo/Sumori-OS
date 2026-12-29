#include "sumori.h"
#include "ui_kit.h"
#include <string.h>
#include <stdio.h>
extern const uint8_t table[] asm("_binary_pinyin_bin_start");
static char name[56],raw[7];
static int mode,page,selected;
static const char *const modes[]={"拼音","九键","abc","ABC","123","标点"};
static const char *const keys[]={"qwertyuiopasdfghjklzxcvbnm","23456789","qwertyuiopasdfghjklzxcvbnm","QWERTYUIOPASDFGHJKLZXCVBNM","1234567890",".,?!-+_@#&:/()'"};
static unsigned le(const uint8_t *p){return p[0]+256u*p[1];}
static void clear(void){raw[0]=0;page=0;selected=0;}
void ime_begin(const char *s){mode=0;clear();snprintf(name,sizeof(name),"%s",s);}
static const uint8_t *match(int *count){
    const uint8_t *result=NULL;
    int n=0;
    for(int i=0;raw[0]&&i<411;i++){
        const uint8_t *e=table+16+i*10;
        char k[7]={0};memcpy(k,e,6);
        if(mode==1)for(int j=0;k[j];j++)k[j]="22233344455566677778889999"[k[j]-'a'];
        if(!strcmp(k,raw)){if(n==selected)result=e;n++;}
    }
    *count=n;return result;
}
static void han(const uint8_t *e,int i,char out[4]){
    unsigned v=le(table+4126+2*(le(e+6)+i));
    out[0]=0xe0|(v>>12);out[1]=0x80|((v>>6)&63);out[2]=0x80|(v&63);out[3]=0;
}
static void cell(uint8_t *fb,int x,int y,int w,const char *label,bool active){
    ui_draw_button(fb,(EpdRect){x+3,y,w-6,82},label,active);
}
void ime_render(uint8_t *fb){
    ui_clear_page(fb);
    ui_text(fb,36,60,40,"机主姓名",EPD_DRAW_ALIGN_LEFT,false);
    ui_text(fb,36,154,31,*name?name:"请输入姓名",EPD_DRAW_ALIGN_LEFT,false);
    for(int i=0;i<6;i++)cell(fb,12+110*i,250,110,modes[i],i==mode);
    int n;const uint8_t *e=match(&n);char t[55];
    snprintf(t,sizeof(t),"%s   %.6s",raw,e?(const char*)e:"");
    ui_text(fb,22,383,32,t,EPD_DRAW_ALIGN_LEFT,false);
    if(n>1)cell(fb,438,350,230,"切换音节",false);
    if(e){
        for(int j=0;j<6&&page*6+j<le(e+8);j++){
            han(e,page*6+j,t);cell(fb,12+94*j,449,94,t,false);
        }
        cell(fb,576,449,94,">",false);
    }
    int cols=mode==1||mode==4?3:9;
    const char *k=keys[mode];
    const char *nine[]={"2 abc","3 def","4 ghi","5 jkl","6 mno","7 pqrs","8 tuv","9 wxyz"};
    for(int i=0;k[i];i++){
        t[0]=k[i];t[1]=0;
        cell(fb,12+(i%cols)*(657/cols),560+i/cols*99,657/cols,mode==1?nine[i]:t,false);
    }
    cell(fb,12,991,200,"清空",false);cell(fb,212,991,200,"退格",false);cell(fb,412,991,260,"完成",true);
}
static void append(const char *s){
    int n=0;
    for(char *p=name;*p;p++)if((*p&0xc0)!=0x80)n++;
    if(n<18&&strlen(name)+strlen(s)<sizeof(name))strcat(name,s);
}
bool ime_tap(int x,int y,char out[56]){
    if(x<12||x>=672)return false;
    x-=12;
    int n; const uint8_t *e=match(&n);
    if(y>=250&&y<332){mode=x/110;clear();}
    else if(y>=350&&y<432&&x>=426&&n>1){selected=(selected+1)%n;page=0;}
    else if(y>=449&&y<531&&e){
        int j=x/94;char t[4];
        if(j==6)page=(page+1)%((le(e+8)+5)/6);
        else if(j<6&&page*6+j<le(e+8)){han(e,page*6+j,t);append(t);clear();}
    }else if(y>=560&&y<940&&(y-560)%99<82){
        int cols=mode==1||mode==4?3:9;
        int i=((y-560)/99)*cols+x/(657/cols);
        if(x<cols*(657/cols)&&i<strlen(keys[mode])){
            char t[2]={keys[mode][i],0};
            if(mode<2){if(strlen(raw)<6)strcat(raw,t);selected=0;page=0;}
            else append(t);
        }
    }else if(y>=991&&y<1073){
        if(x<200){clear();name[0]=0;}
        else if(x<400){
            if(*raw){raw[strlen(raw)-1]=0;page=0;selected=0;}
            else if(*name){int i=strlen(name)-1;while(i>0&&(name[i]&0xc0)==0x80)i--;name[i]=0;}
        }else{strcpy(out,name);return true;}
    }
    return false;
}
