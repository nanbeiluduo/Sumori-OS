#include "sumori.h"
#include "paper.h"
#include <stdio.h>

extern const uint8_t table[] asm("_binary_pinyin_bin_start");
enum { PINYIN, NINE, LOWER, UPPER, NUM, SYMBOL };
static const char *const modes[]={"拼音","九键","abc","ABC","数字","符号"};
static const char *const titles[]={"机主姓名","机主资料","搜索书籍","查找设置"};
static const char *const rows[][3]={
    {"qwertyuiop","asdfghjkl","zxcvbnm"},
    {"123","456","789"},
    {"qwertyuiop","asdfghjkl","zxcvbnm"},
    {"QWERTYUIOP","ASDFGHJKL","ZXCVBNM"},
    {"123","456","789"},
    {"，。！？：；、…","（）《》“”【】",".,!?-_@/"}
};
static const char *const groups[]={"选字","ABC","DEF","GHI","JKL","MNO","PQRS","TUV","WXYZ"};
static char value[65],raw[65];
static int mode,preferred,page,selected,count,used;
static enum ime_field field;
static ime_preview_t preview;
static const char *notice;
static const uint8_t *matches[411];

static unsigned le(const uint8_t *p){return p[0]+256u*p[1];}
static int chars(const char *s){
    int n=0;
    for(;*s;s++)if((*s&0xc0)!=0x80)n++;
    return n;
}
static void erase(char *s){
    size_t n=strlen(s);
    if(!n)return;
    do { n--; } while(n && (s[n]&0xc0)==0x80);
    s[n]=0;
}
static void compose(void){
    page=selected=count=0;
    int len=strlen(raw);
    if(!len||len>6)return;
    // PIM1 is alphabetical. Prefer shorter completions, then retain dictionary order.
    for(int size=len;size<=6;size++){
        for(int i=0;i<le(table+4) && count<411;i++){
            const uint8_t *e=table+16+i*le(table+10);
            if(!e[size-1] || (size<6 && e[size]))continue;
            int j=0;
            while(j<len && raw[j]==(mode==NINE?"22233344455566677778889999"[e[j]-'a']:e[j]))j++;
            if(j==len)matches[count++]=e;
        }
        if(mode==NINE && size==len && count)break;
    }
}
static void reset(void){raw[0]=0;compose();}
void ime_begin(enum ime_field target,const char *saved,ime_preview_t draw){
    used=0;field=target; preview=draw; mode=preferred; notice=NULL;
    snprintf(value,sizeof(value),"%s",saved);
    reset();
}
static int candidates(void){return count?le(matches[selected]+8):0;}
static void syllable(char out[7],int i){
    memcpy(out,matches[i],6);out[6]=0;
}
static void han(int i,char out[4]){
    const uint8_t *e=matches[selected];
    unsigned base=16+le(table+4)*le(table+10);
    unsigned v=le(table+base+2*(le(e+6)+page*6+i));
    out[0]=0xe0|(v>>12);out[1]=0x80|((v>>6)&63);out[2]=0x80|(v&63);out[3]=0;
}
static const char *pending(char buf[7]){
    if(mode!=NINE||!count)return raw;
    syllable(buf,selected);return buf;
}
static void append(const char *s){
    if(!preview && chars(value)>=18){notice="姓名最多 18 个字符";return;}
    if(strlen(value)+strlen(s)>64){notice="搜索最多 64 字节";return;}
    strcat(value,s);reset();
}

// A single set of rectangles drives both the phone keyboard and tap handling.
enum { CANCEL, CLEAR, DEL, SPACE, OK, ZERO, SYLL_LEFT, SYLL_RIGHT, PAGE_LEFT, PAGE_RIGHT,
       MODE_KEY=10, PUNCT=16, SYLL_KEY=20, HAN_KEY=30, INPUT_KEY=40 };
typedef struct { EpdRect rect; int id; char text[4]; } ime_key_t;
static ime_key_t buttons[64];
static void add(EpdRect r,int id,const char *s){
    if(used>=64 || (s && strlen(s)>3))return;
    ime_key_t *k=&buttons[used++];
    k->rect=r;k->id=id;
    if(s)strcpy(k->text,s);
}
static void keycap(uint8_t *fb,int id,int x,int y,int w,const char *s,int px){
    EpdRect r={x+4,y,w-8,96};
    add(r,id,id>=INPUT_KEY?s:NULL);
    bool dark=id==OK || (id==MODE_KEY+LOWER && mode==UPPER);
    bool plain=id>=INPUT_KEY || id==SPACE || id==DEL || id==ZERO;
    ui_fill_round_rect(fb,(EpdRect){r.x,r.y+3,r.width,r.height},12,0x88);
    ui_fill_round_rect(fb,r,12,dark?0:plain?255:0xcc);
    int mid=x+w/2;
    if(id==DEL){icon(fb,mid,y+48,DELETE_ICON);return;}
    if(id>=INPUT_KEY && mode==NINE){
        int digit=s[0]-'1';
        middle(fb,mid,y+30,30,s,false);
        middle(fb,mid,y+69,24,groups[digit],false);
    }else if(id>=INPUT_KEY && id<INPUT_KEY+10 && mode!=NUM && mode!=SYMBOL){
        char hint[]={"1234567890"[id-INPUT_KEY],0};
        middle(fb,mid,y+19,18,hint,false);
        middle(fb,mid,y+60,38,s,false);
    }else middle(fb,mid,y+48,px,s,dark);
}
static void arrow(uint8_t *fb,int x,int y,int id,bool on){
    if(!on)return;
    add((EpdRect){x-30,y-36,60,72},id,NULL);
    icon(fb,x,y,id==SYLL_LEFT||id==PAGE_LEFT?PREV:NEXT);
}
static void candidate_bar(uint8_t *fb){
    char text[8];
    int total=candidates();
    ui_hairline(fb,567,0,684,0xaa);
    if(!*raw){
        const char *punct[]={"，","。","？","！","、","：","…","@"};
        const char *ascii[]={",",".","?","!","-","_","'","@"};
        middle(fb,342,610,24,mode==PINYIN?"中文全键":mode==NINE?"中文九键":modes[mode],false);
        for(int i=0;i<8;i++){
            const char *c=mode<2?punct[i]:ascii[i];
            add((EpdRect){6+84*i,650,84,92},PUNCT,c);
            middle(fb,48+84*i,694,36,c,false);
        }
        return;
    }
    const char *part=raw;
    if(strlen(part)>7)part+=strlen(part)-7;
    limited(fb,14,610,26,133,part);
    int first=selected/4*4;
    arrow(fb,177,610,SYLL_LEFT,first>0);
    for(int j=0;j<4 && first+j<count;j++){
        syllable(text,first+j);
        EpdRect r={207+j*103,578,101,64};
        add(r,SYLL_KEY+j,NULL);
        bool active=first+j==selected;
        if(active)ui_fill_round_rect(fb,r,12,0);
        middle(fb,r.x+50,610,23,text,active);
    }
    arrow(fb,650,610,SYLL_RIGHT,first+4<count);
    if(!total){
        middle(fb,342,694,26,preview?"可直接搜索拼音或首字母":"没有匹配的音节",false);
        return;
    }
    arrow(fb,36,694,PAGE_LEFT,page>0);
    for(int j=0;j<6 && page*6+j<total;j++){
        han(j,text);
        add((EpdRect){66+j*92,650,92,94},HAN_KEY+j,NULL);
        middle(fb,112+j*92,694,42,text,false);
    }
    arrow(fb,648,694,PAGE_RIGHT,(page+1)*6<total);
}
static void phone_keys(uint8_t *fb){
    ui_fill_round_rect(fb,(EpdRect){0,752,684,464},0,0xee);
    bool pad=mode==NINE || mode==NUM;
    for(int r=0;r<3;r++){
        int y=766+111*r;
        const char *p=rows[mode][r];
        int n=chars(p);
        int margin=pad?6:mode==SYMBOL?(r==2?52:6):r==0?6:r==1?39:107;
        int span=pad?552:684-margin*2;
        for(int i=0;i<n;i++){
            int len=(*p&128)?3:1;
            char c[4]={0};memcpy(c,p,len);p+=len;
            int x=margin+i*span/n;
            keycap(fb,INPUT_KEY+r*10+i,x,y,margin+(i+1)*span/n-x,c,mode==SYMBOL?30:38);
        }
    }
    if(pad){
        keycap(fb,DEL,558,766,120,"",30);
        keycap(fb,ZERO,558,877,120,"0",29);
        keycap(fb,MODE_KEY+PINYIN,558,988,120,"全键",27);
    }else if(mode==SYMBOL){
        keycap(fb,DEL,558,1099,120,"",30);
    }else{
        int target=mode==PINYIN?NINE:mode==LOWER?UPPER:LOWER;
        keycap(fb,MODE_KEY+target,6,988,101,mode==PINYIN?"九键":mode==LOWER?"大写":"小写",25);
        keycap(fb,DEL,577,988,101,"",30);
    }
    int toggle=mode<2?LOWER:preferred;
    keycap(fb,MODE_KEY+(mode==NUM?preferred:NUM),6,1099,100,mode==NUM?"返回":"123",28);
    keycap(fb,MODE_KEY+(mode==SYMBOL?preferred:SYMBOL),106,1099,89,mode==SYMBOL?"返回":"符",28);
    int width=mode==SYMBOL?145:243;
    keycap(fb,SPACE,195,1099,width,candidates()?"选首字":"空格",27);
    keycap(fb,MODE_KEY+toggle,195+width,1099,95,mode<2?"英":"中",29);
    keycap(fb,OK,290+width,1099,mode==SYMBOL?123:145,preview?"搜索":field==RENAME?"保存":"完成",30);
}
void ime_render(uint8_t *fb){
    used=0;ui_clear_page(fb);
    add((EpdRect){12,16,80,88},CANCEL,NULL);icon(fb,52,60,BACK);
    label(fb,108,60,39,titles[field]);label(fb,530,60,24,"本机输入");
    add((EpdRect){584,122,88,90},CLEAR,NULL);icon(fb,628,167,CLOSE);
    char line[132],sy[7];
    snprintf(line,sizeof(line),"%s%s",value,preview?pending(sy):"");
    const char *tail=line;
    while(*tail && ttf_text_width_px(34,tail)>528){
        do { tail++; } while((*tail&0xc0)==0x80);
    }
    label(fb,36,167,34,*tail?tail:preview?"输入关键词":"请输入姓名");
    if(*tail)ui_fill_round_rect(fb,(EpdRect){40+ttf_text_width_px(34,tail),145,3,44},1,0);
    ui_hairline(fb,214,36,612,0);
    if(preview){
        if(strlen(line)<=64)preview(fb,line);
    }else{
        avatar(fb,36,320);limited(fb,150,362,36,492,*value?value:"设备主人");
    }
    if(preview)snprintf(line,sizeof(line),"%u / 64 字节   ·   支持全拼与首字母",(unsigned)(strlen(value)+strlen(raw)));
    else snprintf(line,sizeof(line),"%d / 18   ·   本地机主",chars(value));
    label(fb,36,254,25,notice?notice:line);
    candidate_bar(fb);
    phone_keys(fb);
}
bool ime_hold(int x,int y){
    if(mode==NINE || mode==NUM || mode==SYMBOL)return false;
    for(int i=0;i<used;i++){
        int col=buttons[i].id-INPUT_KEY;
        if(col<0 || col>=10 || !ui_rect_hit(buttons[i].rect,x,y))continue;
        char digit[]={"1234567890"[col],0};
        notice=NULL;
        if(*raw)notice="请先选字";
        else append(digit);
        return true;
    }
    return false;
}
int ime_tap(int x,int y,char *out){
    int i=0;
    while(i<used && !ui_rect_hit(buttons[i].rect,x,y))i++;
    if(i==used)return 0;
    ime_key_t *k=&buttons[i];
    int id=k->id;
    used=0;notice=NULL;
    if(id==CANCEL)return -1;
    if(id==OK){
        if(*raw && !preview){notice="请先选字，或退格删除拼音";return 0;}
        char sy[7];
        if(*raw)append(pending(sy));
        if(*raw)return 0;
        char *start=value;
        while(*start==' ')start++;
        size_t n=strlen(start);
        while(n && start[n-1]==' ')start[--n]=0;
        if(!n && field==RENAME){notice="请输入姓名";return 0;}
        strcpy(out,start);return 1;
    }
    if(id==CLEAR){value[0]=0;reset();}
    else if(id==PUNCT)append(k->text);
    else if(id==DEL){if(*raw){erase(raw);compose();}else erase(value);}
    else if(id==PAGE_LEFT)page--;
    else if(id==PAGE_RIGHT)page++;
    else if(id==SYLL_LEFT || id==SYLL_RIGHT || (id>=SYLL_KEY && id<HAN_KEY)){
        selected=selected/4*4+(id==SYLL_LEFT?-4:id==SYLL_RIGHT?4:id-SYLL_KEY);
        page=0;
    }else if(id>=MODE_KEY && id<SYLL_KEY){
        if(mode!=id-MODE_KEY){
            if(*raw)notice="已取消未提交的拼音";
            mode=id-MODE_KEY;if(mode<2)preferred=mode;
            reset();
        }
    }else if(id==ZERO){if(*raw)notice="请先选字";else append("0");}
    else if(id==SPACE || (mode==NINE && id==INPUT_KEY) || (id>=HAN_KEY && id<INPUT_KEY)){
        if(count){char c[4];han(id>=HAN_KEY?id-HAN_KEY:0,c);append(c);}
        else if(!*raw)append(" ");
    }else if(mode>=LOWER)append(k->text);
    else if(strlen(raw)>=(preview?64-strlen(value):6))notice=preview?"搜索最多 64 字节":"请先选字";
    else {strcat(raw,k->text);compose();}
    return 0;
}
