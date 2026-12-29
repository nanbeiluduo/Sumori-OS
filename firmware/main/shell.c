#include "sumori.h"
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "esp_app_desc.h"
#include "esp_system.h"
#include "esp_timer.h"
#include "ui_kit.h"
#include "ui_menu.h"
#include "ui_gesture.h"
#include "card.h"
#include "settings.h"
#include "read_pico_pmu.h"
#include "read_pico_sd.h"

extern const app_desc_t app_book,app_reading,app_transfer,app_font_pick,app_power,app_sleep,app_refresh;
extern const uint8_t mark[] asm("_binary_mark_bin_start");
enum {HOME,SHELF,STATS,APPS,PREFS,INTRO,NAME,HELP,CONTROL,ABOUT,POWER,SHUTDOWN,REBOOT,FOCUS,CARD,RESET};
static int view,previous;
static bool setup,loaded;
static char owner[56];
static uint32_t turns,seconds;
static int64_t last_sample,last_saved,until;
static int minute=-1;
static const char *const titles[]={"主页","书架","统计","应用","设置","欢迎","机主姓名","认识小纸","控制中心","关于本机","电源","确认关机","确认重启","番茄钟","存储卡","重置设置"};

static void logo(uint8_t *fb,int y){
    for(int n=0;n<424*92;n++){
        uint8_t c=(n&1)?mark[n/2]&15:mark[n/2]>>4;
        epd_draw_pixel(130+n%424,y+n/424,17*c,fb);
    }
}
void sumori_splash(uint8_t *fb){ui_clear_page(fb);logo(fb,562);}
static bool save(void){
    card_handle_t h;
    if(card_open("sumori",NVS_READWRITE,&h)!=ESP_OK)return false;
    bool ok=card_set_u32(h,"pages",turns)==ESP_OK && card_set_u32(h,"seconds",seconds)==ESP_OK &&
        card_set_str(h,"owner",owner)==ESP_OK && card_set_u8(h,"setup",setup)==ESP_OK;
    card_close(h);last_saved=esp_timer_get_time();return ok;
}
void sumori_activity(bool reading,bool forward){
    int64_t now=esp_timer_get_time();
    if(forward)turns++;
    if(!reading){last_sample=0;return;}
    if(!last_sample||now-last_sample>3000000)last_sample=now;
    if(now-last_sample>=1000000){seconds++;last_sample+=1000000;}
    if(now-last_saved>=60000000)save();
}
static int64_t next_probe;
static bool tried,write_error;
static void enter(app_ctx_t *ctx){
    if(!loaded||!card_ready()){view=CARD;next_probe=0;return;}
    if(last_sample){save();last_sample=0;}
    view=setup?HOME:INTRO;
}
static void load_card(void){
    if(!card_prepare()){write_error=true;return;}
    if(card_reset_requested()){view=RESET;return;}
    app_settings_init();
    if(!loaded){
        card_handle_t h;
        if(card_open("sumori",NVS_READWRITE,&h)==ESP_OK){
            uint8_t value=0;size_t len=sizeof(owner);
            card_get_u8(h,"setup",&value);setup=value==1;
            card_get_str(h,"owner",owner,&len);
            card_get_u32(h,"pages",&turns);card_get_u32(h,"seconds",&seconds);
            card_close(h);
        }
        loaded=true;
    }
    view=setup?HOME:INTRO;
}
static void center(uint8_t *fb,int y,int size,const char *s){
    ui_text(fb,342,y,size,s,EPD_DRAW_ALIGN_CENTER,false);
}
static void row(uint8_t *fb,int k,const char *s,bool dark){
    ui_draw_button(fb,(EpdRect){36,388+k*133,612,104},s,dark);
}
static void render(app_ctx_t *ctx,uint8_t *fb){
    if(view==NAME){ime_render(fb);return;}
    ui_clear_page(fb);
    const pmu_snapshot_t *p=read_pico_pmu_get();
    char line[96]="";
    if(p&&p->status_ok)snprintf(line,sizeof(line),"%s %d%%",p->charge_state==PMU_CHARGE_CHARGING?"+":"",p->soc_permille/10);
    ui_text(fb,646,32,28,line,EPD_DRAW_ALIGN_RIGHT,false);
    time_t now=time(NULL)+8*3600;
    struct tm t;gmtime_r(&now,&t);
    if(now>1735689600)strftime(line,sizeof(line),"%H:%M    %m / %d",&t);
    else strcpy(line,"Sumori OS");
    ui_text(fb,36,32,28,line,EPD_DRAW_ALIGN_LEFT,false);
    ui_hairline(fb,96,36,612,0x99);
    if(view!=INTRO && view!=ABOUT)ui_text(fb,36,146,52,titles[view],EPD_DRAW_ALIGN_LEFT,false);
    read_pico_sd_info_t sd={0};read_pico_sd_get_info(&sd);
    const char *card=sd.mounted?"已挂载 microSD":sd.present?"存储卡未挂载":"未插卡，可试读内置样章";
    switch(view){
    case CARD:
        center(fb,360,34,!sd.present?"请插入 microSD 卡":write_error?"无法读写系统目录":"正在检查存储卡");
        center(fb,502,26,"书籍、字体、图片和系统偏好保存在卡上");
        center(fb,566,25,"若检测失败，请检查格式及剩余空间");
        row(fb,3,loaded?"重新启动并检测":"重新检测",true);
        break;
    case RESET:
        center(fb,322,32,"全新安装后重置偏好和 Wi-Fi？");
        center(fb,414,26,"保留卡上的图书、字体和阅读记录");
        row(fb,2,"保留原设置",true);
        row(fb,3,"确认重置",false);
        if(write_error)center(fb,1000,25,"操作失败，请检查卡后重新启动");
        break;
    case INTRO:
        logo(fb,208);center(fb,426,38,"欢迎使用小纸 Pico");center(fb,550,30,card);
        center(fb,648,26,"离线也可以开始设置");row(fb,4,"开始设置",true);break;
    case HELP:
        row(fb,0,"从顶部下拉打开控制中心",false);
        center(fb,566,31,"短按侧键待机，再按唤醒");
        center(fb,662,27,"桌面触摸键：向前、主页、返回");
        row(fb,4,"开始阅读",true);break;
    case HOME:
        snprintf(line,sizeof(line),"%.54s",*owner?owner:"读者");
        ui_text(fb,36,253,30,line,EPD_DRAW_ALIGN_LEFT,false);
        row(fb,0,sd.mounted?"打开我的书架":"阅读内置样章",true);
        row(fb,1,"无线传书与配网",false);
        snprintf(line,sizeof(line),"累计阅读 %lu 分钟   /   %lu 次向后翻页",(unsigned long)seconds/60,(unsigned long)turns);
        center(fb,763,26,line);center(fb,883,25,card);break;
    case SHELF:
        center(fb,269,28,card);row(fb,0,"TXT / EPUB 书架",true);row(fb,1,"阅读样章",false);
        row(fb,2,"无线传书与配网",false);row(fb,3,"阅读字体",false);break;
    case STATS:
        snprintf(line,sizeof(line),"%lu 分钟",(unsigned long)seconds/60);
        center(fb,371,75,line);center(fb,502,26,"累计阅读");
        snprintf(line,sizeof(line),"%lu 次",(unsigned long)turns);center(fb,664,65,line);
        center(fb,788,26,"向后翻页");center(fb,984,23,"只统计打开的外部书籍，含重读");break;
    case APPS:
        row(fb,0,"番茄钟",true);row(fb,1,"无线传书",false);row(fb,2,"屏幕刷新测试",false);row(fb,3,"电池与供电",false);break;
    case PREFS:
        row(fb,0,"系统更新",true);row(fb,1,"Wi-Fi 与传书",false);row(fb,2,"机主姓名",false);
        row(fb,3,"休眠设置",false);row(fb,4,"关于本机",false);break;
    case CONTROL:
        row(fb,0,"清除残影",true);row(fb,1,"无线传书与配网",false);row(fb,2,"系统更新",false);
        row(fb,3,"电源菜单",false);row(fb,4,"收起",false);break;
    case ABOUT:
        logo(fb,185);center(fb,403,34,"Read Pico   /   RDP-G01-W");
        center(fb,541,29,esp_app_get_description()->version);center(fb,636,28,"ESP32-S3   /   16 MB Flash");
        center(fb,728,28,card);row(fb,4,"返回设置",false);break;
    case POWER:row(fb,0,"重启",false);row(fb,1,"关机",false);row(fb,4,"返回",false);break;
    case SHUTDOWN:case REBOOT:row(fb,1,"确认",true);row(fb,3,"取消",false);break;
    case FOCUS:{
        int remaining=until>ctx->now_ms?(until-ctx->now_ms+59999)/60000:0;
        snprintf(line,sizeof(line),"%d 分钟",remaining);
        center(fb,390,69,line);row(fb,2,remaining?"结束专注":"开始 25 分钟",true);row(fb,4,"返回",false);break;
    }}
    if(view<=PREFS){
        ui_hairline(fb,1081,0,684,0x99);
        for(int i=0;i<5;i++){
            int x=68+i*137;
            if(i==view)ui_fill_round_rect(fb,(EpdRect){x-38,1080,76,7},1,0);
            ui_text(fb,x,1127,i==view?33:30,titles[i],EPD_DRAW_ALIGN_CENTER,false);
        }
    }
}
static app_redraw_t gesture(app_ctx_t *ctx,const ui_gesture_event_t *e){
    int x=e->x0,y=e->y0;
    if(e->type==UI_GESTURE_SWIPE_D&&y<80&&view<=PREFS){previous=view;view=CONTROL;return APP_REDRAW_PAGE;}
    if(e->type==UI_GESTURE_SWIPE_U&&view==CONTROL){view=previous;return APP_REDRAW_PAGE;}
    if(e->type!=UI_GESTURE_TAP)return APP_REDRAW_NONE;
    if(view<=PREFS&&y<95){previous=view;view=CONTROL;return APP_REDRAW_PAGE;}
    if(view<=PREFS&&y>=1081){view=x/137;return APP_REDRAW_PAGE;}
    if(view==CARD||view==RESET){
        if(x<36||x>=648)return APP_REDRAW_NONE;
        bool lower=y>=787&&y<891;
        if(view==RESET){
            if(lower||(y>=654&&y<758)){
                if(card_confirm_reset(lower))esp_restart();
                write_error=true;
            }
        }else if(lower){
            if(loaded)esp_restart();
            tried=false;write_error=false;next_probe=0;
        }
        return APP_REDRAW_PAGE;
    }
    if(view==NAME){
        if(ime_tap(x,y,owner)){save();view=setup?PREFS:HELP;}
        return APP_REDRAW_PAGE;
    }
    if(x<36||x>648||y<388||(y-388)%133>=104)return APP_REDRAW_NONE;
    int i=(y-388)/133;
    if(i>4)return APP_REDRAW_NONE;
    if((view==INTRO&&i==4)||(view==PREFS&&i==2)){ime_begin(owner);view=NAME;}
    else if(view==HELP&&i==4){setup=true;if(save())view=HOME;else{setup=false;write_error=true;view=CARD;}}
    else if(view==HOME&&i==0){read_pico_sd_info_t sd={0};read_pico_sd_get_info(&sd);ctx->request_app=sd.mounted?&app_book:&app_reading;}
    else if((view==HOME&&i==1)||(view==APPS&&i==1)||(view==PREFS&&i==1)||(view==SHELF&&i==2)||(view==CONTROL&&i==1))ctx->request_app=&app_transfer;
    else if(view==SHELF){if(i==0)ctx->request_app=&app_book;if(i==1)ctx->request_app=&app_reading;if(i==3)ctx->request_app=&app_font_pick;}
    else if(view==APPS){if(i==0)view=FOCUS;if(i==2)ctx->request_app=&app_refresh;if(i==3)ctx->request_app=&app_power;}
    else if(view==PREFS){if(i==0)ctx->request_app=&sumori_update;if(i==3)ctx->request_app=&app_sleep;if(i==4)view=ABOUT;}
    else if(view==ABOUT&&i==4)view=PREFS;
    else if(view==CONTROL){
        if(i==0){view=previous;return APP_REDRAW_FULL;}
        if(i==2)ctx->request_app=&sumori_update;
        if(i==3)view=POWER;
        if(i==4)view=previous;
    }else if(view==POWER){if(i==0)view=REBOOT;if(i==1)view=SHUTDOWN;if(i==4)view=CONTROL;}
    else if(view==SHUTDOWN||view==REBOOT){
        if(i==1){save();if(view==REBOOT)esp_restart();else if(read_pico_pmu_power_off()!=ESP_OK)view=POWER;}
        if(i==3)view=POWER;
    }else if(view==FOCUS){if(i==2)until=until>ctx->now_ms?0:ctx->now_ms+1500000;if(i==4)view=APPS;}
    return ctx->request_app?APP_REDRAW_NONE:APP_REDRAW_PAGE;
}
static app_redraw_t key(app_ctx_t *ctx,int k){
    if(view==CARD||view==RESET)return APP_REDRAW_NONE;
    if(!setup){if(view==NAME)view=INTRO;else if(view==HELP){ime_begin(owner);view=NAME;}}
    else if(k==UI_KEY_1&&view<=PREFS)view=(view+4)%5;
    else if(k==UI_KEY_3&&view==CONTROL)view=previous;
    else view=HOME;
    return APP_REDRAW_PAGE;
}
static app_redraw_t tick(app_ctx_t *ctx){
    if(ctx->now_ms>=next_probe){
        next_probe=ctx->now_ms+650;
        read_pico_sd_info_t sd={0};
        esp_err_t state=read_pico_sd_get_info(&sd);
        if(state==ESP_ERR_NOT_FINISHED)return APP_REDRAW_NONE;
        if(view!=CARD&&!sd.mounted){view=CARD;tried=false;return APP_REDRAW_PAGE;}
        if(view==CARD&&!loaded){
            if(!sd.present){bool changed=tried||write_error;tried=false;write_error=false;return changed?APP_REDRAW_PAGE:APP_REDRAW_NONE;}
            if(sd.mounted&&!write_error){load_card();return APP_REDRAW_PAGE;}
            if(!tried){tried=true;read_pico_sd_remount();return APP_REDRAW_PAGE;}
            if(!write_error){write_error=true;return APP_REDRAW_PAGE;}
        }
    }
    if(view==HOME)sumori_auto(ctx);
    int m=ctx->now_ms/60000;
    if(minute==m)return APP_REDRAW_NONE;
    minute=m;
    return view<=PREFS||view==FOCUS?APP_REDRAW_PAGE:APP_REDRAW_NONE;
}
const app_desc_t sumori_shell={.title="Sumori OS",.detail="主页",.enter_full=true,.owns_keys=true,
    .on_enter=enter,.render=render,.on_gesture=gesture,.on_key=key,.on_tick=tick};
