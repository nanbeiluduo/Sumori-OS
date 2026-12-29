// Optional card record. Older firmware still reads the original cumulative counters.
typedef struct { uint32_t day,seconds; } reading_day_t;
static reading_day_t days[30];
static bool days_dirty;
static int period=2;
static uint32_t local_day(void){
    time_t now=time(NULL);
    return now>=1735689600?(uint32_t)((now+8*3600)/86400):0;
}
static void record_second(void){
    uint32_t today=local_day();
    if(!today)return;
    reading_day_t *item=&days[today%30];
    if(item->day!=today)*item=(reading_day_t){today,0};
    if(item->seconds<86400)item->seconds++;
    days_dirty=true;
}
static unsigned day_seconds(uint32_t day){
    const reading_day_t *d=&days[day%30];
    return day && d->day==day && d->seconds<=86400?d->seconds:0;
}
static unsigned streak(uint32_t day){
    if(!day)return 0;
    unsigned n=0;
    while(n<30 && day_seconds(day-n))n++;
    return n;
}
static void statistics(uint8_t *fb){
    char line[80];
    uint32_t today=local_day();
    const int spans[]={1,7,30};
    const char *tabs[]={"今日","近 7 天","近 30 天","累计"};
    label(fb,36,135,48,"阅读统计");
    for(int i=0;i<4;i++){
        EpdRect r={36+i*153,192,150,72};
        int active=today?period:3;
        ui_draw_round_rect(fb,r,12,i==active?0:0xbb);
        if(i==active)ui_draw_round_rect(fb,(EpdRect){r.x+2,194,146,68},10,0);
        middle(fb,r.x+75,228,27,tabs[i],false);
    }
    unsigned total=0;
    if(period==3 || !today)total=seconds;
    else for(int i=0;i<spans[period];i++)total+=day_seconds(today-i);
    label(fb,36,330,27,period==3||!today?"累计阅读":"阅读时长");
    snprintf(line,sizeof(line),"%u 小时  %u 分钟",total/3600,total/60%60);
    label(fb,36,417,48,line);
    ui_hairline(fb,500,36,612,0xaa);
    label(fb,36,566,31,"阅读热力图");
    ui_text_vc(fb,648,566,25,"近 30 天",EPD_DRAW_ALIGN_RIGHT,false);
    if(today){
        for(int i=0;i<30;i++){
            unsigned s=day_seconds(today-29+i);
            int shade=!s?0xee:s<600?0xbb:s<1800?0x88:s<3600?0x44:0;
            ui_fill_round_rect(fb,(EpdRect){36+i%10*62,620+i/10*58,54,50},6,shade);
        }
        snprintf(line,sizeof(line),"连续阅读 %u 天",streak(today));
        label(fb,36,841,26,line);
        ui_text_vc(fb,648,841,24,"颜色越深，阅读越久",EPD_DRAW_ALIGN_RIGHT,false);
    }else label(fb,36,705,26,"校时后开始按日记录，当前显示累计时长");
    ui_hairline(fb,914,36,612,0xaa);
    snprintf(line,sizeof(line),"累计向后翻页 %lu 次",(unsigned long)turns);
    label(fb,36,989,30,line);
}
