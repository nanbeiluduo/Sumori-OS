#include "sumori.h"
#include "paper.h"
#include "read_pico_search.h"
#include "book_store.h"
#include "book_progress.h"
#include <sys/stat.h>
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
enum {HOME,SHELF,STATS,APPS,PREFS,INTRO,NAME,HELP,CONTROL,ABOUT,POWER,SHUTDOWN,REBOOT,FOCUS,CARD,RESET,LOOKUP};
static int view,previous;
static bool setup,loaded,open_control;
static char owner[56];
static uint32_t turns,seconds;
static int64_t last_sample,last_saved,until;
static int minute=-1;
static const char *const titles[]={"主页","书架","统计","应用","设置","欢迎","机主姓名","认识小纸","控制中心","关于本机","电源","确认关机","确认重启","番茄钟","存储卡","重置设置"};

#include "dashboard.inc"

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
    if(days_dirty && card_set_blob(h,"days1",days,sizeof(days))==ESP_OK)days_dirty=false;
    card_close(h);last_saved=esp_timer_get_time();return ok;
}
void sumori_activity(bool reading,bool forward){
    int64_t now=esp_timer_get_time();
    if(forward)turns++;
    if(!reading){if(last_sample && card_ready())save();last_sample=0;return;}
    if(!last_sample||now-last_sample>3000000)last_sample=now;
    if(now-last_sample>=1000000){seconds++;record_second();last_sample+=1000000;}
    if(now-last_saved>=60000000)save();
}
static int64_t next_probe;
static bool tried,write_error;
static void enter(app_ctx_t *ctx){
    if(!ttf_font_is_builtin())ttf_font_open_builtin();
    if(!loaded||!card_ready()){view=CARD;next_probe=0;return;}
    if(last_sample){save();last_sample=0;}
    view=setup?requested_tab:INTRO;
    requested_tab=HOME;
    if(setup)recent();
    if(setup && open_control){previous=SHELF;view=CONTROL;}
    open_control=false;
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
            size_t bytes=sizeof(days);
            if(card_get_blob(h,"days1",days,&bytes)!=ESP_OK || bytes!=sizeof(days))memset(days,0,sizeof(days));
            card_close(h);
        }
        loaded=true;
    }
    view=setup?requested_tab:INTRO;
    requested_tab=HOME;
    if(setup)recent();
}
static void center(uint8_t *fb,int y,int size,const char *s){
    ui_text(fb,342,y,size,s,EPD_DRAW_ALIGN_CENTER,false);
}
static void row(uint8_t *fb,int k,const char *s,bool dark){
    ui_draw_button(fb,(EpdRect){36,388+k*133,612,104},s,dark);
}
static void render(app_ctx_t *ctx,uint8_t *fb){
    if(view==NAME||view==LOOKUP){ime_render(fb);return;}
    ui_clear_page(fb);
    sumori_status(fb);
    if(view<=PREFS){dashboard(ctx,fb);return;}
    char line[96];
    if(view!=INTRO && view!=ABOUT)label(fb,36,150,46,titles[view]);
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
        label(fb,36,135,28,"01   /   03");progress(fb,36,180,612,33);
        logo(fb,259);art(fb,36,423,612,282,0,false);
        label(fb,36,790,34,"欢迎使用小纸 Pico");
        label(fb,36,865,26,"已连接存储卡，离线也可以开始设置");
        row(fb,4,"开始设置",true);break;
    case HELP:
        icon(fb,644,565,MOON);ui_fill_round_rect(fb,(EpdRect){678,525,4,80},2,0);
        icon(fb,136,1155,PREV);icon(fb,342,1155,HOUSE);icon(fb,548,1155,BACK);
        progress(fb,36,218,612,100);icon(fb,342,320,DOWN);
        center(fb,395,34,"从顶部下拉打开控制中心");
        center(fb,559,30,"短按侧键待机，再按唤醒");
        center(fb,670,27,"桌面触摸键：向前、主页、返回");
        row(fb,4,"开始阅读",true);break;
    case CONTROL:{
        const int ids[]={WIFI,REFRESH,MOON,POWER_ICON};
        const char *items[]={"无线传书","清除残影","休眠设置","电源菜单"};
        icon(fb,605,150,SLIDERS);
        for(int i=0;i<4;i++){
            int x=36+314*(i%2),y=246+i/2*223;
            ui_draw_round_rect(fb,(EpdRect){x,y,298,200},20,0x66);
            icon(fb,x+149,y+65,ids[i]);
            middle(fb,x+149,y+141,31,items[i],false);
        }
        icon(fb,68,792,REFRESH);label(fb,130,792,30,"系统更新");icon(fb,610,792,NEXT);
        ui_hairline(fb,854,36,612,0xbb);
        row(fb,4,"收起",false);break;
    }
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
}
static void dismiss_control(app_ctx_t *ctx){
    if(previous==SHELF){tab_to(ctx,SHELF);view=HOME;}
    else view=previous;
}
static app_redraw_t gesture(app_ctx_t *ctx,const ui_gesture_event_t *e){
    int x=e->x0,y=e->y0;
    if(e->type==UI_GESTURE_SWIPE_D&&y<80&&view<=PREFS){previous=view;view=CONTROL;return APP_REDRAW_PAGE;}
    if(e->type==UI_GESTURE_SWIPE_U&&view==CONTROL){dismiss_control(ctx);return APP_REDRAW_PAGE;}
    if((view==NAME || view==LOOKUP) && e->type==UI_GESTURE_LONG_PRESS && ime_hold(x,y))return APP_REDRAW_PAGE;
    if(e->type!=UI_GESTURE_TAP)return APP_REDRAW_NONE;
    if(view<=PREFS&&y<80){previous=view;view=CONTROL;return APP_REDRAW_PAGE;}
    if(view<=PREFS){dashboard_tap(ctx,x,y);return ctx->request_app?APP_REDRAW_NONE:APP_REDRAW_PAGE;}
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
    if(view==LOOKUP){
        if(ime_tap(x,y,filter))view=PREFS;
        return APP_REDRAW_PAGE;
    }
    if(view==NAME){
        char draft[56];
        int action=ime_tap(x,y,draft);
        if(action<0)view=return_view;
        if(action>0){
            char old[56];strcpy(old,owner);strcpy(owner,draft);
            if(save())view=setup?return_view:HELP;
            else{strcpy(owner,old);write_error=true;view=CARD;}
        }
        return APP_REDRAW_PAGE;
    }
    if(view==CONTROL && x>=36 && x<648){
        if(y>=100 && y<204 && x>=548)tab_to(ctx,PREFS);
        else if(y>=246 && y<669 && (y-246)%223<200 && (x-36)%314<298){
            switch((y-246)/223*2+(x-36)/314){
            case 0:ctx->request_app=&app_transfer;break;
            case 1:dismiss_control(ctx);return APP_REDRAW_FULL;
            case 2:ctx->request_app=&app_sleep;break;
            case 3:view=POWER;break;
            }
        }else if(y>=733 && y<854)ctx->request_app=&sumori_update;
        else if(y>=920 && y<1024)dismiss_control(ctx);
        return ctx->request_app?APP_REDRAW_NONE:APP_REDRAW_PAGE;
    }
    if(x<36||x>648||y<388||(y-388)%133>=104)return APP_REDRAW_NONE;
    int i=(y-388)/133;
    if(i>4)return APP_REDRAW_NONE;
    if(view==INTRO&&i==4)edit_owner();
    else if(view==HELP&&i==4){setup=true;if(save())view=HOME;else{setup=false;write_error=true;view=CARD;}}
    else if(view==ABOUT&&i==4)view=PREFS;
    else if(view==POWER){if(i==0)view=REBOOT;if(i==1)view=SHUTDOWN;if(i==4)view=CONTROL;}
    else if(view==SHUTDOWN||view==REBOOT){
        if(i==1){save();if(view==REBOOT)esp_restart();else if(read_pico_pmu_power_off()!=ESP_OK)view=POWER;}
        if(i==3)view=POWER;
    }else if(view==FOCUS){if(i==2)until=until>ctx->now_ms?0:ctx->now_ms+1500000;if(i==4)view=APPS;}
    return ctx->request_app?APP_REDRAW_NONE:APP_REDRAW_PAGE;
}
static app_redraw_t key(app_ctx_t *ctx,int k){
    if(view==CARD||view==RESET)return APP_REDRAW_NONE;
    if(view==NAME)view=return_view;
    else if(view==LOOKUP)view=PREFS;
    else if(!setup){if(view==HELP){view=INTRO;edit_owner();}}
    else if(k==UI_KEY_1&&view<=PREFS)tab_to(ctx,(view+4)%5);
    else if(k==UI_KEY_3&&view==CONTROL)dismiss_control(ctx);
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
