// Included after the shelf state declarations in the pinned reader.
extern const app_desc_t app_transfer;
void sumori_metadata(const char *path,char title[128],char author[96]);
bool sumori_continue;

bool sumori_book_surface(void){
    return s_view==SEARCH || (s_view==SHELF && !s_resume_path[0] && !s_clear_confirm);
}
static bool matches_book(const shelf_entry_t *b,const char *q){
    return read_pico_search_match(b->name,q) ||
        (*b->title && read_pico_search_match(b->title,q)) ||
        (*b->author && read_pico_search_match(b->author,q));
}
static void book_preview(uint8_t *fb,const char *term){
    int hits=0;
    for(int i=0;i<s_count && hits<3;i++){
        const shelf_entry_t *b=&s_shelf[i];
        if(b->removed || (s_filter && b->is_flash!=(s_filter==2)) || !matches_book(b,term))continue;
        int y=325+hits++*82;
        limited(fb,36,y,31,390,*b->title?b->title:b->name);
        limited(fb,446,y,25,200,b->author);
        ui_hairline(fb,y+40,36,612,0xcc);
    }
    if(!hits)label(fb,36,360,29,"没有匹配项");
}
static void draw_library(app_ctx_t *ctx,uint8_t *fb){
    ui_clear_page(fb);sumori_status(fb);sumori_nav(fb,1);
    label(fb,36,126,48,"书架");
    icon(fb,514,126,FIND);icon(fb,616,126,PLUS);
    char line[80];
    snprintf(line,sizeof(line),"%d 本",s_visible_count);
    label(fb,174,130,26,line);
    const char *filters[]={s_filter==0?"全部来源":s_filter==1?"存储卡":"内置",
        s_recent_sort?"最近阅读":"按名称","批量管理"};
    for(int i=0;i<3;i++){
        ui_draw_round_rect(fb,(EpdRect){36+206*i,184,200,72},12,i?0xbb:0);
        middle(fb,136+i*206,220,27,filters[i],false);
    }
    limited(fb,36,294,24,612,*s_message?s_message:*s_shelf_warning?s_shelf_warning:
            *s_query?s_query:s_visible_count?"长按图书查看详情":"没有匹配的图书");
    for(int row=0;row<BOOK_ROWS;row++){
        int i=ctx->leaf*BOOK_ROWS+row;
        if(i>=s_visible_count)break;
        const shelf_entry_t *b=&s_shelf[i];
        int y=322+row*132;
        bool epub=*b->name && (b->name[strlen(b->name)-1]=='b'||b->name[strlen(b->name)-1]=='B');
        ui_fill_round_rect(fb,(EpdRect){36,y+10,82,110},5,0);
        middle(fb,77,y+65,22,epub?"EPUB":"TXT",true);
        limited(fb,146,y+30,32,492,*b->title?b->title:b->name);
        limited(fb,146,y+73,24,360,b->removed?"已删除，待清理":*b->author?b->author:b->is_flash?"内置":"存储卡");
        if(b->has_progress)snprintf(line,sizeof(line),"%u%%",b->pct);
        else strcpy(line,"未读");
        ui_text_vc(fb,646,y+82,25,line,EPD_DRAW_ALIGN_RIGHT,false);
        progress(fb,146,y+103,375,b->pct);
        ui_hairline(fb,y+131,146,502,0xcc);
    }
    icon(fb,74,1030,PREV);icon(fb,610,1030,NEXT);
    snprintf(line,sizeof(line),"%d / %d",ctx->leaf+1,leaves());
    middle(fb,342,1030,26,s_save_failed?"进度未保存，点此重试":line,false);
}
