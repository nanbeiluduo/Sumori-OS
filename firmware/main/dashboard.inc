#include "days.inc"
// Main tabs share a status bar and navigation with the native book list.
static int requested_tab,return_view;
static char filter[65],last_title[256];
static int percent;
static const char *greeting;
static const struct { const char *name; int glyph; } settings[]={
    {"无线网络与传书",WIFI},{"阅读字体",TYPE},{"休眠设置",MOON},
    {"系统更新",REFRESH},{"电池与供电",BATTERY},{"关于本机",INFO_ICON},{"机主姓名",USER}
};
static void recent(void){
    char path[BOOK_STORE_PATH_MAX];struct stat st;book_progress_t p;
    last_title[0]=0;percent=0;
    if(!book_progress_last_path(path,sizeof(path)) || stat(path,&st)!=0 ||
       !book_progress_load(path,st.st_size,&p))return;
    const char *base=strrchr(path,'/');
    if(!base || strlen(base+1)>=sizeof(last_title))return;
    strcpy(last_title,base+1);
    char *dot=strrchr(last_title,'.');
    if(dot)*dot=0;
    percent=p.pct;
}
void sumori_status(uint8_t *fb){
    const pmu_snapshot_t *p=read_pico_pmu_get();
    char line[80];
    time_t now=time(NULL)+8*3600;
    struct tm tm;gmtime_r(&now,&tm);
    bool valid=now>1735689600;
    greeting=!valid?"你好":tm.tm_hour<12?"上午好":tm.tm_hour<18?"下午好":"晚上好";
    if(valid)strftime(line,sizeof(line),"%H:%M    %m/%d",&tm);
    else strcpy(line,"Sumori OS");
    label(fb,36,40,26,line);
    if(p && p->status_ok && p->soc_permille<=1000){
        int level=p->soc_permille/10;
        snprintf(line,sizeof(line),"%s%d%%",p->charge_state==PMU_CHARGE_CHARGING?"+ ":"",level);
        ui_text_vc(fb,578,40,26,line,EPD_DRAW_ALIGN_RIGHT,false);
        ui_draw_round_rect(fb,(EpdRect){592,26,52,28},5,0);
        ui_fill_round_rect(fb,(EpdRect){646,34,4,12},1,0);
        if(level>=3)ui_fill_round_rect(fb,(EpdRect){596,30,44*level/100,20},0,0);
    }
}
void sumori_nav(uint8_t *fb,int tab){
    ui_hairline(fb,1081,0,684,0x99);
    for(int i=0;i<5;i++){
        int x=68+i*137;
        if(i==tab)ui_fill_round_rect(fb,(EpdRect){x-36,1081,72,7},2,0);
        icon(fb,x,1127,i);
        middle(fb,x,1180,25,titles[i],false);
    }
}
void sumori_tab(app_ctx_t *ctx,int tab){
    open_control=tab==SHELF;
    requested_tab=open_control?HOME:tab;
    ctx->request_app=&sumori_shell;
}
static void tab_to(app_ctx_t *ctx,int tab){
    filter[0]=0;
    if(tab==SHELF){sumori_continue=false;ctx->request_app=&app_book;}
    else view=tab;
}
static void metrics(uint8_t *fb,int y){
    char line[48];
    uint32_t day=local_day();
    label(fb,36,y,26,day?"今日阅读":"累计阅读");
    label(fb,364,y,26,day?"连续阅读":"向后翻页");
    snprintf(line,sizeof(line),"%lu 分钟",(unsigned long)(day?day_seconds(day):seconds)/60);
    limited(fb,36,y+78,43,300,line);
    if(day)snprintf(line,sizeof(line),"%u 天",streak(day));
    else snprintf(line,sizeof(line),"%lu 次",(unsigned long)turns);
    limited(fb,364,y+78,43,280,line);
    ui_fill_round_rect(fb,(EpdRect){340,y-10,2,120},0,0xbb);
}
static void setting_preview(uint8_t *fb,const char *q){
    int hits=0;
    for(int i=0;i<7 && hits<3;i++)if(read_pico_search_match(settings[i].name,q))
        label(fb,36,326+hits++*78,30,settings[i].name);
    if(!hits)label(fb,36,340,29,"没有匹配项");
}
static int setting_index(int row){
    for(int i=0;i<(*filter?7:6);i++)
        if(read_pico_search_match(settings[i].name,filter) && row--==0)return i;
    return -1;
}
static void dashboard(app_ctx_t *ctx,uint8_t *fb){
    char line[110];
    if(view==HOME){
        snprintf(line,sizeof(line),"%s，%s",greeting,*owner?owner:"读者");
        limited(fb,36,132,44,495,line);avatar(fb,564,88);
        art(fb,36,198,612,282,0,false);
        label(fb,36,531,27,*last_title?"正在阅读":"从这里开始");
        if(*last_title){
            snprintf(line,sizeof(line),"%d%%",percent);
            ui_text_vc(fb,648,531,28,line,EPD_DRAW_ALIGN_RIGHT,false);
        }
        limited(fb,36,613,42,504,*last_title?last_title:"打开我的书架");
        icon(fb,604,613,ARROW);
        label(fb,36,676,25,*last_title?"继续上次阅读":"TXT   /   EPUB");
        progress(fb,36,722,612,percent);
        metrics(fb,796);ui_hairline(fb,950,36,612,0xaa);
        icon(fb,64,1014,UPLOAD);label(fb,119,1014,31,"无线传书");icon(fb,615,1014,NEXT);
    }else if(view==STATS){
        statistics(fb);
    }else if(view==APPS){
        label(fb,36,135,48,"应用");
        ui_fill_round_rect(fb,(EpdRect){36,208,612,222},22,0);
        ui_text_vc(fb,76,265,29,"番茄钟",EPD_DRAW_ALIGN_LEFT,true);
        int min=until>ctx->now_ms?(until-ctx->now_ms+59999)/60000:25;
        snprintf(line,sizeof(line),"%02d:00",min);
        ui_text_vc(fb,76,354,67,line,EPD_DRAW_ALIGN_LEFT,true);
        ui_fill_round_rect(fb,(EpdRect){503,264,108,108},54,255);
        icon(fb,557,318,until>ctx->now_ms?TIMER_ICON:PLAY);
        label(fb,36,510,28,"所有应用");
        const int ids[]={UPLOAD,TIMER_ICON,REFRESH,BATTERY,BOOK,TYPE};
        const char *names[]={"传书","番茄钟","刷新测试","电池","阅读样章","字体"};
        for(int i=0;i<6;i++){
            int x=102+160*(i%4),y=638+i/4*220;
            ui_draw_round_rect(fb,(EpdRect){x-53,y-53,106,106},25,0x88);
            icon(fb,x,y,ids[i]);middle(fb,x,y+101,27,names[i],false);
        }
    }else if(view==PREFS){
        label(fb,36,135,48,"设置");icon(fb,610,135,FIND);
        if(*filter){
            limited(fb,36,246,32,500,filter);icon(fb,610,246,CLOSE);
            if(setting_index(0)<0)label(fb,36,388,30,"没有匹配项");
        }else{
            avatar(fb,36,210);limited(fb,146,231,34,404,*owner?owner:"读者");
            label(fb,146,278,24,"本地机主");icon(fb,610,251,NEXT);
        }
        for(int j=0;j<7;j++){
            int i=setting_index(j);if(i<0)break;
            int y=391+j*103;
            icon(fb,58,y,settings[i].glyph);label(fb,112,y,31,settings[i].name);
            icon(fb,610,y,NEXT);ui_hairline(fb,y+51,36,612,0xbb);
        }
    }
    sumori_nav(fb,view);
}
static void edit_owner(void){
    return_view=view;
    ime_begin(setup?RENAME:OWNER_NAME,owner,NULL);view=NAME;
}
static void dashboard_tap(app_ctx_t *ctx,int x,int y){
    if(y>=1081){tab_to(ctx,x/137);return;}
    if(view==APPS && y>=563 && y<1003 && x>=22 && x<662){
        int i=(y-563)/220*4+(x-22)/160;
        const app_desc_t *apps[]={&app_transfer,NULL,&app_refresh,&app_power,&app_reading,&app_font_pick};
        if(i==1)view=FOCUS;
        else if(i<6)ctx->request_app=apps[i];
        return;
    }
    if(x<36 || x>=648)return;
    if(view==HOME){
        if(y<190 && x>540)edit_owner();
        else if(y>=198 && y<750){sumori_continue=*last_title!=0;ctx->request_app=&app_book;}
        else if(y>=750 && y<950)view=STATS;
        else if(y>=950)ctx->request_app=&app_transfer;
    }else if(view==STATS && y>=192 && y<264){
        period=(x-36)/153;
    }else if(view==APPS && y>=208 && y<430){
        if(x>=503 && until<=ctx->now_ms)until=ctx->now_ms+1500000;
        view=FOCUS;
    }else if(view==PREFS){
        if(y<185 && x>=555){ime_begin(SETTING_QUERY,filter,setting_preview);view=LOOKUP;}
        else if(y>=190 && y<310){
            if(*filter)filter[0]=0;
            else edit_owner();
        }else if(y>=340){
            switch(setting_index((y-340)/103)){
            case 0:ctx->request_app=&app_transfer;break;
            case 1:ctx->request_app=&app_font_pick;break;
            case 2:ctx->request_app=&app_sleep;break;
            case 3:ctx->request_app=&sumori_update;break;
            case 4:ctx->request_app=&app_power;break;
            case 5:view=ABOUT;break;
            case 6:edit_owner();break;
            }
        }
    }
}
