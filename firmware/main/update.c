// Sumori OS • shared, signed OTA path. The UI is the only initiator.
#include "sumori.h"
#include "card.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdatomic.h>
#include <time.h>
#include "esp_ota_ops.h"
#include "esp_app_desc.h"
#include "esp_http_client.h"
#include "esp_crt_bundle.h"
#include "esp_netif_sntp.h"
#include "esp_timer.h"
#include "esp_system.h"
#include "nvs.h"
#include "psa/crypto.h"
#include "driver/usb_serial_jtag.h"
#include "read_pico_transfer.h"
#include "read_pico_pmu.h"
#include "ui_gesture.h"
#include "ui_menu.h"
#include "ui_kit.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#if !CONFIG_SECURE_SIGNED_ON_UPDATE || !CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE
#error "Sumori requires verified OTA and rollback"
#endif

typedef struct {
    char magic[4],layout[16],version[16];
    uint32_t length;
    uint8_t digest[32];
    char notes[144];
    uint8_t sig[384];
} manifest;
_Static_assert(sizeof(manifest)==600,"SUM1 wire format");
extern const uint8_t trust_start[] asm("_binary_trust_der_start");
extern const uint8_t trust_end[] asm("_binary_trust_der_end");
static manifest offer;
static atomic_bool busy, cancel;
static atomic_int progress;
enum {CHECK,DOWNLOAD,USB,INSTALL};
enum {IDLE,CURRENT,FOUND,STAGED,ERROR,POWER,NETWORK,INVALID,STOPPED,WAIT_USB,READY};
static atomic_int result;
static int frequency, shown=-1;
static int64_t due_ms;
static const char *const periods[]={"关闭","每天","每周"};
static const char *const messages[]={"等待检查","当前已是最新版本","有可用更新","已下载，等待安装","更新未完成，请重试","电量不足或状态未知","请检查无线网络和时间","更新包无效或不兼容","已取消，保留当前系统","连接电脑，打开更新网页","准备重启"};
static uint8_t buf[4096];

static bool powered(void) {
    const pmu_snapshot_t *s=read_pico_pmu_get();
    return s && s->status_ok && s->charge_state!=PMU_CHARGE_FAULT && s->soc_permille>=300 && s->soc_permille<=1000;
}
bool sumori_busy(void){return atomic_load(&busy);}
static bool trial(void){
    esp_ota_img_states_t state;
    return esp_ota_get_state_partition(esp_ota_get_running_partition(),&state)==ESP_OK &&
           (state==ESP_OTA_IMG_PENDING_VERIFY||state==ESP_OTA_IMG_NEW);
}
static bool store(const char *name,void *data,size_t bytes,bool write){
    if(!strcmp(name,"frequency")||!strcmp(name,"lastcheck")){
        card_handle_t pref;
        if(card_open("sumori",NVS_READWRITE,&pref)!=ESP_OK)return false;
        size_t n=bytes;
        esp_err_t err=write?card_set_blob(pref,name,data,n):card_get_blob(pref,name,data,&n);
        return err==ESP_OK&&n==bytes;
    }
    nvs_handle_t h;
    if(nvs_open("sumori",write?NVS_READWRITE:NVS_READONLY,&h)!=ESP_OK)return false;
    size_t n=bytes;
    esp_err_t e=write?nvs_set_blob(h,name,data,bytes):nvs_get_blob(h,name,data,&n);
    if(write && e==ESP_OK)e=nvs_commit(h);
    nvs_close(h);
    return e==ESP_OK&&n==bytes;
}
void sumori_trial(bool passed){
    if(!trial())return;
    nvs_handle_t h;
    if(passed && nvs_open("sumori",NVS_READWRITE,&h)==ESP_OK){
        nvs_close(h);
        if(esp_ota_mark_app_valid_cancel_rollback()==ESP_OK)return;
    }
    esp_ota_mark_app_invalid_rollback_and_reboot();
    esp_restart();
}
static int version(const char *v){
    int a,b,c; char tail;
    if(sscanf(v,"%3d.%3d.%3d%c",&a,&b,&c,&tail)!=3||a<0||b<0||c<0)return -1;
    return a*1000000+b*1000+c;
}
static const esp_partition_t *target(void){
    const esp_partition_t *run=esp_ota_get_running_partition(),*dst=esp_ota_get_next_update_partition(NULL);
    const esp_partition_t *boot=esp_ota_get_boot_partition();
    if(!run||!dst||!boot||run->address!=boot->address||run->address==dst->address||
       run->size!=SUMORI_SLOT||dst->size!=SUMORI_SLOT||trial())return NULL;
    if((run->address==0x20000 && dst->address==0x7a0000)||(dst->address==0x20000 && run->address==0x7a0000))return dst;
    return NULL;
}
static bool valid(const manifest *m,const esp_partition_t *dst){
    if(!dst||memcmp(m->magic,"SUM1",4)||strncmp(m->layout,SUMORI_LAYOUT,16)||
        m->version[15]||m->notes[143]||m->length<4096||m->length>dst->size)return false;
    psa_key_attributes_t attr=PSA_KEY_ATTRIBUTES_INIT;
    psa_key_id_t id=0;
    psa_algorithm_t alg=PSA_ALG_RSA_PKCS1V15_SIGN(PSA_ALG_SHA_256);
    psa_set_key_type(&attr,PSA_KEY_TYPE_RSA_PUBLIC_KEY);
    psa_set_key_usage_flags(&attr,PSA_KEY_USAGE_VERIFY_HASH);
    psa_set_key_algorithm(&attr,alg);
    uint8_t hash[32];size_t n;
    if(psa_crypto_init()!=PSA_SUCCESS ||
       psa_hash_compute(PSA_ALG_SHA_256,(const uint8_t*)m,offsetof(manifest,sig),hash,32,&n)!=PSA_SUCCESS||
       psa_import_key(&attr,trust_start,trust_end-trust_start,&id)!=PSA_SUCCESS)return false;
    bool ok=psa_verify_hash(id,alg,hash,n,m->sig,sizeof(m->sig))==PSA_SUCCESS;
    psa_destroy_key(id);
    return ok && version(m->version)>=0;
}
static bool verify_image(const esp_partition_t *p,const manifest *m){
    esp_app_desc_t desc;
    if(esp_ota_get_partition_description(p,&desc)!=ESP_OK||
       strncmp(desc.project_name,"sumori_ab1",sizeof(desc.project_name))||
       strncmp(desc.version,m->version,sizeof(desc.version)))return false;
    psa_hash_operation_t hash=PSA_HASH_OPERATION_INIT;
    if(psa_hash_setup(&hash,PSA_ALG_SHA_256)!=PSA_SUCCESS)return false;
    for(uint32_t pos=0;pos<m->length;){
        size_t n=m->length-pos;if(n>sizeof(buf))n=sizeof(buf);
        if(cancel||esp_partition_read(p,pos,buf,n)!=ESP_OK||psa_hash_update(&hash,buf,n)!=PSA_SUCCESS){
            psa_hash_abort(&hash);return false;
        }
        pos+=n;
    }
    return psa_hash_verify(&hash,m->digest,32)==PSA_SUCCESS;
}
static uint64_t no_files(void *unused){return 0;}
static bool connect_sta(void){
    read_pico_transfer_cfg_t cfg={.station_only=true,.mode=READ_PICO_TRANSFER_MODE_STA,.root_dir="/",.free_bytes_cb=no_files};
    if(read_pico_transfer_start(&cfg)!=ESP_OK)return false;
    for(int i=0;i<160&&!cancel;i++){
        read_pico_transfer_service_poll();
        read_pico_transfer_status_t s;
        read_pico_transfer_get_status(&s);
        if(s.network_ready){
            if(time(NULL)>1735689600)return true;
            esp_sntp_config_t ntp=ESP_NETIF_SNTP_DEFAULT_CONFIG("pool.ntp.org");
            if(esp_netif_sntp_init(&ntp)!=ESP_OK)return false;
            bool ok=esp_netif_sntp_sync_wait(pdMS_TO_TICKS(10000))==ESP_OK;
            esp_netif_sntp_deinit();
            return ok;
        }
        vTaskDelay(pdMS_TO_TICKS(125));
    }
    return false;
}
#define RAW "https://raw.githubusercontent.com/nanbeiluduo/Sumori-OS/main/docs/updates/"
static const char *const sources[]={SUMORI_URL,RAW,"https://gh-proxy.com/" RAW,"https://ghproxy.net/" RAW};
#define SOURCES (sizeof(sources)/sizeof(sources[0]))
static int preferred;
static esp_http_client_handle_t fetch(int source,const char *file,int size){
    char url[256];
    snprintf(url,sizeof url,"%s%s",sources[source],file);
    esp_http_client_config_t cfg={.url=url,.crt_bundle_attach=esp_crt_bundle_attach,
        .timeout_ms=7500,.disable_auto_redirect=true,.buffer_size=4096};
    esp_http_client_handle_t h=esp_http_client_init(&cfg);
    if(h && esp_http_client_open(h,0)==ESP_OK){
        int64_t len=esp_http_client_fetch_headers(h);
        if((len==size || (len==0&&esp_http_client_is_chunked_response(h))) &&
           esp_http_client_get_status_code(h)==200)return h;
    }
    if(h)esp_http_client_cleanup(h);
    return NULL;
}
static bool receive(esp_http_client_handle_t h,void *dest,int size){
    uint8_t *ptr=dest;
    int64_t timeout=esp_timer_get_time()+15000000;
    while(size>0&&!cancel){
        int n=h?esp_http_client_read(h,(char*)ptr,size):usb_serial_jtag_read_bytes(ptr,size,pdMS_TO_TICKS(200));
        if(n<0||(!n&&h)||esp_timer_get_time()>timeout)return false;
        ptr+=n;size-=n;
    }
    return size==0;
}
static void reply(const char *msg){
    usb_serial_jtag_write_bytes(msg,strlen(msg),pdMS_TO_TICKS(500));
}
static int transfer(int mode,const esp_partition_t *dst){
    const char *local=esp_app_get_description()->version;
    if(!dst||version(local)<0||!card_ready())return INVALID;
    if(mode==INSTALL){
        if(!valid(&offer,dst)||version(offer.version)<=version(local)||!verify_image(dst,&offer))return INVALID;
        if(cancel||!powered())return POWER;
        if(esp_ota_set_boot_partition(dst)!=ESP_OK)return INVALID;
        return READY;
    }
    if(mode==CHECK){
        int newest=-1;
        bool invalid=false;
        for(int i=0;i<SOURCES&&!cancel;i++){
            progress=i*100/SOURCES;
            esp_http_client_handle_t h=fetch(i,"latest.sum",sizeof(offer));
            if(!h)continue;
            manifest info;
            bool ok=receive(h,&info,sizeof(info));
            esp_http_client_cleanup(h);
            if(!ok||!valid(&info,dst)){invalid=true;continue;}
            int candidate=version(info.version);
            if(candidate>newest){newest=candidate;offer=info;preferred=i;}
        }
        if(cancel)return STOPPED;
        if(newest<0)return invalid?INVALID:NETWORK;
        int64_t now=time(NULL);
        store("lastcheck",&now,sizeof now,true);
        return newest>version(local)?FOUND:CURRENT;
    }
    if(mode==USB){
        uint8_t cmd[4];
        int64_t deadline=esp_timer_get_time()+90000000;
        for(;;){
            if(cancel||esp_timer_get_time()>deadline)return STOPPED;
            if(usb_serial_jtag_read_bytes(cmd,1,pdMS_TO_TICKS(200))!=1||cmd[0]!='S')continue;
            if(!receive(NULL,cmd+1,3))return STOPPED;
            if(!memcmp(cmd,"SUM?",4))break;
        }
        char greeting[90];
        snprintf(greeting,sizeof(greeting),"\nSUM1 %s %s %lu\n",SUMORI_LAYOUT,local,(unsigned long)dst->size);
        reply(greeting);
        if(!receive(NULL,&offer,sizeof(offer)))return STOPPED;
    }
    if(!valid(&offer,dst)||version(offer.version)<=version(local))return INVALID;
    if(!powered())return POWER;
    esp_http_client_handle_t h=NULL;
    if(mode==DOWNLOAD){
        char file[70];
        for(int i=0;i<32;i++)snprintf(file+i*2,3,"%02x",offer.digest[i]);
        strcpy(file+64,".bin");
        for(int n=0;n<SOURCES&&!h&&!cancel;n++)h=fetch((preferred+n)%SOURCES,file,offer.length);
        if(!h)return NETWORK;
    }
    esp_ota_handle_t ota=0;
    int result_code=ERROR;
    if(esp_ota_begin(dst,OTA_WITH_SEQUENTIAL_WRITES,&ota)!=ESP_OK)goto done;
    for(uint32_t pos=0;pos<offer.length;){
        int n=offer.length-pos>sizeof(buf)?sizeof(buf):offer.length-pos;
        if(!h)reply("SUM NEXT\n");
        if(cancel||!receive(h,buf,n)||esp_ota_write(ota,buf,n)!=ESP_OK){
            esp_ota_abort(ota);goto done;
        }
        pos+=n;progress=pos*100/offer.length;
    }
    if(esp_ota_end(ota)!=ESP_OK||!verify_image(dst,&offer)){result_code=INVALID;goto done;}
    if(store("pending",&offer,sizeof(offer),true))result_code=STAGED;
done:
    if(h)esp_http_client_cleanup(h);
    return result_code;
}
static void worker(void *arg){
    int mode=(int)(intptr_t)arg;
    int r=ERROR;
    if(mode==USB){
        bool owned=!usb_serial_jtag_is_driver_installed();
        usb_serial_jtag_driver_config_t cfg={.rx_buffer_size=8192,.tx_buffer_size=1024};
        if(!owned||usb_serial_jtag_driver_install(&cfg)==ESP_OK){
            r=transfer(mode,target());
            reply(r==STAGED?"SUM SAVED\n":"SUM ERROR\n");
            usb_serial_jtag_wait_tx_done(pdMS_TO_TICKS(800));
            if(owned)usb_serial_jtag_driver_uninstall();
        }
    } else if(mode==INSTALL)r=transfer(mode,target());
    else{
        r=connect_sta()?transfer(mode,target()):NETWORK;
        read_pico_transfer_stop();
    }
    result=(cancel&&r!=READY&&r!=STAGED)?STOPPED:r;
    busy=false;
    vTaskDelete(NULL);
}
static void start(int mode){
    if(busy)return;
    if(!card_ready()){result=ERROR;return;}
    if(read_pico_pmu_poll()!=ESP_OK||!powered()){result=POWER;return;}
    result=mode==USB?WAIT_USB:IDLE;progress=0;cancel=false;busy=true;shown=-1;
    if(xTaskCreatePinnedToCore(worker,"sum-update",16384,(void*)(intptr_t)mode,4,NULL,0)!=pdPASS){
        result=ERROR;busy=false;
    }
}
static bool auto_mode, confirm, waiting;
static int64_t slot_due;
static void schedule(void){
    int n=0;
    store("frequency",&n,sizeof(n),false);
    frequency=n>=0&&n<3?n:0;
    int64_t last=0,now=time(NULL),period=(frequency==2?7LL:1LL)*86400;
    bool known=store("lastcheck",&last,sizeof last,false)&&last>1735689600&&now>=last;
    int64_t wait=known?period-(now-last):60;
    due_ms=esp_timer_get_time()/1000+(wait<60?60:wait)*1000;
}
static bool pending(void){
    manifest m;
    if(!store("pending",&m,sizeof(m),false)||!valid(&m,target())||
       version(m.version)<=version(esp_app_get_description()->version))return false;
    offer=m;return true;
}
void sumori_auto(app_ctx_t *ctx){
    if(!due_ms)schedule();
    if(!frequency||ctx->now_ms<due_ms||busy||!powered())return;
    due_ms=ctx->now_ms+3600000;
    if(pending())return;
    auto_mode=true;
    ctx->request_app=&sumori_update;
}
static void enter(app_ctx_t *ctx){
    confirm=false;waiting=false;shown=-1;
    if(!due_ms)schedule();
    if(!busy){
        result=pending()?STAGED:IDLE;
        if(auto_mode&&result==IDLE){start(CHECK);waiting=true;}
    }
}
static void btn(uint8_t *fb,int y,const char *text,bool active){
    ui_draw_button(fb,(EpdRect){36,y,612,96},text,active);
}
static void render(app_ctx_t *ctx,uint8_t *fb){
    ui_clear_page(fb);
    char line[95];
    ui_text(fb,36,55,48,"系统更新",EPD_DRAW_ALIGN_LEFT,false);
    snprintf(line,sizeof(line),"Sumori OS %s    /    RDP-G01-W",esp_app_get_description()->version);
    ui_text(fb,36,149,27,line,EPD_DRAW_ALIGN_LEFT,false);
    bool working=busy;
    int r=result;
    if(working){
        snprintf(line,sizeof(line),"%s   %d%%",r==WAIT_USB?"USB 更新":"正在处理",progress);
        ui_text(fb,342,345,38,line,EPD_DRAW_ALIGN_CENTER,false);
        ui_text(fb,342,450,26,r==WAIT_USB?"在电脑上选择保留数据更新":"请保持供电",EPD_DRAW_ALIGN_CENTER,false);
        if(!confirm)btn(fb,962,"取消",false);
        return;
    }
    ui_text(fb,342,257,37,confirm?"确认安装并重新启动？":messages[r],EPD_DRAW_ALIGN_CENTER,false);
    bool has=r==FOUND||r==STAGED;
    if(has){
        snprintf(line,sizeof(line),"%s    /    %lu KiB",offer.version,(unsigned long)offer.length/1024);
        ui_text(fb,342,344,32,line,EPD_DRAW_ALIGN_CENTER,false);
        const char *p=offer.notes;
        for(int row=0;row<3&&*p;row++){
            int n=0;
            for(int k=0;k<21&&p[n];k++){ n++;while((p[n]&0xc0)==0x80)n++; }
            snprintf(line,sizeof(line),"%.*s",n,p);p+=n;
            ui_text(fb,36,407+row*46,25,line,EPD_DRAW_ALIGN_LEFT,false);
        }
    }else{
        ui_text(fb,342,388,26,"请先在传书页配置 Wi-Fi",EPD_DRAW_ALIGN_CENTER,false);
        ui_text(fb,342,444,26,"更新保留个人数据，电量至少 30%",EPD_DRAW_ALIGN_CENTER,false);
    }
    if(r==READY)return;
    if(!has)ui_text(fb,342,510,21,"GitHub / gh-proxy.com / ghproxy.net",EPD_DRAW_ALIGN_CENTER,false);
    btn(fb,602,confirm?"确认重启":r==STAGED?"安装已下载的版本":r==FOUND?"仅下载":"检查 Wi-Fi 更新",true);
    if(!confirm){
        if(!has)btn(fb,718,"USB 保留数据更新",false);
        else if(r==STAGED)btn(fb,718,"移除下载记录",false);
        snprintf(line,sizeof(line),"自动检查    %s",periods[frequency]);
        btn(fb,834,line,false);
    }
    btn(fb,962,confirm?"取消":has?"稍后再说":"返回",false);
}
static app_redraw_t event(app_ctx_t *ctx,const ui_gesture_event_t *e){
    if(e->type!=UI_GESTURE_TAP||e->x0<36||e->x0>=648)return APP_REDRAW_NONE;
    int y=e->y0;
    if(busy){if(!confirm&&y>=962&&y<1058)cancel=true;return APP_REDRAW_NONE;}
    if(result==READY)return APP_REDRAW_NONE;
    if(y>=962&&y<1058){
        if(confirm)confirm=false;
        else {ctx->request_app=&sumori_shell;auto_mode=false;}
    }else if(y>=602&&y<698){
        if(confirm){start(INSTALL);waiting=true;}
        else if(result==STAGED)confirm=true;
        else {start(result==FOUND?DOWNLOAD:CHECK);waiting=true;}
    }else if(!confirm&&y>=718&&y<814){
        if(result==STAGED){
            manifest empty={0};
            if(store("pending",&empty,sizeof(empty),true))result=IDLE;
        }else if(result!=FOUND){start(USB);waiting=true;}
    }else if(!confirm&&y>=834&&y<930){
        int n=(frequency+1)%3;
        if(store("frequency",&n,sizeof(n),true))schedule();
    }
    return APP_REDRAW_PAGE;
}
static app_redraw_t key(app_ctx_t *ctx,int k){
    if(!busy&&result!=READY){auto_mode=false;ctx->request_app=&sumori_shell;}
    return APP_REDRAW_NONE;
}
static app_redraw_t tick(app_ctx_t *ctx){
    if(busy){
        int p=progress/10;
        if(p!=shown&&ctx->now_ms>=slot_due){shown=p;slot_due=ctx->now_ms+1200;return APP_REDRAW_PAGE;}
    }else if(waiting){
        waiting=false;confirm=false;
        if(result==READY)esp_restart();
        if(result==FOUND||result==CURRENT)schedule();
        if(auto_mode&&result!=FOUND)ctx->request_app=&sumori_shell;
        auto_mode=false;
        return APP_REDRAW_PAGE;
    }
    return APP_REDRAW_NONE;
}
const app_desc_t sumori_update={
    .title="系统更新",.detail="Wi-Fi / USB",.enter_full=true,.owns_keys=true,
    .on_enter=enter,.render=render,.on_gesture=event,.on_key=key,.on_tick=tick
};
