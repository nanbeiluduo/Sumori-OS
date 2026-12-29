// Private SD records. Each value has two generations. Never overwrite the last valid copy.
#include "card.h"
#include "read_pico_sd.h"
#include "esp_partition.h"
#include "esp_crc.h"
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <sys/stat.h>
#include <unistd.h>

#define ROOT "/sdcard/Sumori"
#define CAP 384
typedef struct { uint32_t crc,gen,len; uint8_t data[CAP]; } record;
static bool ready;
static bool mounted(void){
    read_pico_sd_info_t info={0};
    return read_pico_sd_get_info(&info)==ESP_OK && info.mounted && info.present;
}
bool card_ready(void){return ready && mounted();}
esp_err_t card_open(const char *ns,nvs_open_mode_t mode,card_handle_t *out){
    (void)mode;
    if(!card_ready())return ESP_ERR_INVALID_STATE;
    *out=(card_handle_t){ns,ESP_OK};
    return ESP_OK;
}
static uint32_t checksum(record *r){
    return esp_crc32_le(0,(const uint8_t*)&r->gen,8+r->len);
}
static void path(char dst[80],card_handle_t h,const char *key,unsigned slot){
    snprintf(dst,80,ROOT "/%s/%s.%u",h.ns,key,slot);
}
static esp_err_t read_latest(card_handle_t h,const char *key,record *out){
    if(!card_ready())return ESP_ERR_INVALID_STATE;
    out->gen=0;
    int missing=0;
    for(unsigned slot=0;slot<2;slot++){
        record r;
        char file[80];path(file,h,key,slot);
        FILE *f=fopen(file,"rb");
        if(!f){if(errno==ENOENT)missing++;else return ESP_FAIL;continue;}
        size_t n=fread(&r,1,sizeof r,f);
        bool ok=!ferror(f);
        fclose(f);
        if(!ok)return ESP_FAIL;
        if(n>=12 && r.len<=CAP && n==12+r.len && r.gen%2==slot &&
           r.gen>out->gen && r.crc==checksum(&r))memcpy(out,&r,n);
    }
    if(out->gen)return ESP_OK;
    return missing==2?ESP_ERR_NVS_NOT_FOUND:ESP_ERR_INVALID_CRC;
}
esp_err_t card_get_blob(card_handle_t h,const char *key,void *dest,size_t *n){
    record r;
    esp_err_t e=read_latest(h,key,&r);
    if(e!=ESP_OK)return e;
    if(!r.len)return ESP_ERR_NVS_NOT_FOUND;
    if(dest&&*n<r.len)return ESP_ERR_NVS_INVALID_LENGTH;
    if(dest)memcpy(dest,r.data,r.len);
    *n=r.len;
    return ESP_OK;
}
esp_err_t card_set_blob(card_handle_t h,const char *key,const void *data,size_t n){
    if(n>CAP)return ESP_ERR_INVALID_SIZE;
    record r={0};
    esp_err_t e=read_latest(h,key,&r);
    if(e!=ESP_OK&&e!=ESP_ERR_NVS_NOT_FOUND)return e;
    if(r.len==n&&(!n||!memcmp(data,r.data,n)))return ESP_OK;
    r.gen++;r.len=n;
    if(n)memcpy(r.data,data,n);
    r.crc=checksum(&r);
    char file[80];path(file,h,key,r.gen%2);
    FILE *f=fopen(file,"wb");
    if(!f)return ESP_FAIL;
    bool ok=fwrite(&r,1,n+12,f)==n+12 && fflush(f)==0 && fsync(fileno(f))==0;
    return fclose(f)==0&&ok?ESP_OK:ESP_FAIL;
}
esp_err_t card_get_str(card_handle_t h,const char *k,char *s,size_t *n){
    esp_err_t e=card_get_blob(h,k,s,n);
    if(e==ESP_OK&&s&&s[*n-1]){s[0]=0;return ESP_ERR_INVALID_ARG;}
    return e;
}
esp_err_t card_set_str(card_handle_t h,const char *k,const char *s){return card_set_blob(h,k,s,strlen(s)+1);}
esp_err_t card_erase_key(card_handle_t h,const char *k){return card_set_blob(h,k,NULL,0);}
static esp_err_t number(card_handle_t h,const char *k,void *p,size_t len){
    size_t n=len;
    esp_err_t e=card_get_blob(h,k,p,&n);
    return e==ESP_OK&&n!=len?ESP_ERR_INVALID_SIZE:e;
}
esp_err_t card_get_u8(card_handle_t h,const char *k,uint8_t *v){return number(h,k,v,1);}
esp_err_t card_get_u32(card_handle_t h,const char *k,uint32_t *v){return number(h,k,v,4);}
esp_err_t card_set_u8(card_handle_t h,const char *k,uint8_t v){return card_set_blob(h,k,&v,1);}
esp_err_t card_set_u32(card_handle_t h,const char *k,uint32_t v){return card_set_blob(h,k,&v,4);}

static bool migrate(const char *ns){
    nvs_handle_t old;
    esp_err_t e=nvs_open(ns,NVS_READONLY,&old);
    if(e==ESP_ERR_NVS_NOT_FOUND)return true;
    if(e!=ESP_OK)return false;
    card_handle_t h={ns,ESP_OK};
    nvs_iterator_t it=NULL;
    e=nvs_entry_find("nvs",ns,NVS_TYPE_ANY,&it);
    while(e==ESP_OK){
        nvs_entry_info_t info;
        if(nvs_entry_info(it,&info)!=ESP_OK){e=ESP_FAIL;break;}
        const char *k=info.key;
        size_t n=CAP;uint8_t data[CAP];
        if(strcmp(k,"pending")&&strspn(k,"abcdefghijklmnopqrstuvwxyz0123456789_")==strlen(k)&&
           card_get_blob(h,k,NULL,&n)==ESP_ERR_NVS_NOT_FOUND){
            n=CAP;
            if(info.type==NVS_TYPE_U8){e=nvs_get_u8(old,k,data);n=1;}
            else if(info.type==NVS_TYPE_U32){uint32_t v=0;e=nvs_get_u32(old,k,&v);memcpy(data,&v,4);n=4;}
            else if(info.type==NVS_TYPE_STR)e=nvs_get_str(old,k,(char*)data,&n);
            else if(info.type==NVS_TYPE_BLOB)e=nvs_get_blob(old,k,data,&n);
            else n=0;
            if(e!=ESP_OK || (n&&card_set_blob(h,k,data,n)!=ESP_OK)){e=ESP_FAIL;break;}
        }
        e=nvs_entry_next(&it);
    }
    nvs_release_iterator(it);nvs_close(old);
    return e==ESP_ERR_NVS_NOT_FOUND;
}
static const esp_partition_t *policy(void){
    return esp_partition_find_first(ESP_PARTITION_TYPE_DATA,0x40,"install");
}
bool card_reset_requested(void){
    const esp_partition_t *p=policy();
    char sig[8];
    return p&&esp_partition_read(p,0,sig,8)==ESP_OK&&!memcmp(sig,"SMRESET1",8);
}
bool card_confirm_reset(bool reset){
    const esp_partition_t *p=policy();
    if(!p||!card_ready()||!card_reset_requested())return false;
    if(reset){
        card_handle_t prefs={"read_pico",ESP_OK},sys={"sumori",ESP_OK};
        const char *keys[]={"font","sleep","bk_px","pickup","bk_shake"};
        for(size_t i=0;i<sizeof(keys)/sizeof(*keys);i++)
            if(card_erase_key(prefs,keys[i])!=ESP_OK)return false;
        if(card_erase_key(sys,"owner")||card_erase_key(sys,"setup")||card_erase_key(sys,"frequency"))return false;
        nvs_handle_t wifi;
        if(nvs_open("rp_wifi",NVS_READWRITE,&wifi)!=ESP_OK)return false;
        esp_err_t err=nvs_erase_key(wifi,"credentials");
        if(err==ESP_ERR_NVS_NOT_FOUND)err=ESP_OK;
        if(err==ESP_OK)err=nvs_commit(wifi);
        nvs_close(wifi);
        if(err!=ESP_OK)return false;
    }
    return esp_partition_erase_range(p,0,4096)==ESP_OK;
}
bool card_prepare(void){
    if(!mounted())return false;
    const char *dirs[]={ROOT,ROOT "/read_pico",ROOT "/sumori",ROOT "/rp_books",
        ROOT "/cache",ROOT "/images","/sdcard/books","/sdcard/fonts"};
    for(size_t i=0;i<sizeof(dirs)/sizeof(*dirs);i++){
        struct stat st;
        if(mkdir(dirs[i],0777)!=0&&errno!=EEXIST)return false;
        if(stat(dirs[i],&st)!=0||!S_ISDIR(st.st_mode))return false;
    }
    ready=true;
    card_handle_t sys={"sumori",ESP_OK};
    uint8_t schema=0;
    esp_err_t rc=card_get_u8(sys,"schema",&schema);
    if(rc!=ESP_ERR_NVS_NOT_FOUND&&(rc!=ESP_OK||schema!=1))return false;
    nvs_handle_t meta;
    if(nvs_open("sumori",NVS_READWRITE,&meta)!=ESP_OK)return false;
    uint8_t migrated=0;
    esp_err_t err=nvs_get_u8(meta,"sd_migrated",&migrated);
    bool ok=err==ESP_OK||err==ESP_ERR_NVS_NOT_FOUND;
    if(ok&&!migrated&&!schema)
        ok=migrate("read_pico")&&migrate("rp_books")&&migrate("sumori");
    if(ok&&!schema)ok=card_set_u8(sys,"schema",1)==ESP_OK;
    if(ok&&!migrated)ok=nvs_set_u8(meta,"sd_migrated",1)==ESP_OK&&nvs_commit(meta)==ESP_OK;
    nvs_close(meta);
    // Exercise the inactive generation on every boot, including read-only cards.
    uint8_t probe=0;
    card_get_u8(sys,"probe",&probe);
    ready=ok&&card_set_u8(sys,"probe",probe^1)==ESP_OK;
    return ready;
}
