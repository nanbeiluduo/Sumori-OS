static app_redraw_t library_touch(app_ctx_t *ctx,const ui_gesture_event_t *ev){
    int x=ev->x0,y=ev->y0;
    if(s_scan_pending)return APP_REDRAW_NONE;
    if(s_view==SEARCH){
        if(ev->type==UI_GESTURE_LONG_PRESS && ime_hold(x,y))return APP_REDRAW_PAGE;
        if(ev->type!=UI_GESTURE_TAP)return APP_REDRAW_NONE;
        int result=ime_tap(x,y,s_search_draft);
        if(result)search_finish(ctx,result>0);
        return APP_REDRAW_PAGE;
    }
    if((ev->type==UI_GESTURE_SWIPE_D || ev->type==UI_GESTURE_TAP) && y<80){
        sumori_tab(ctx,1);
        return APP_REDRAW_NONE;
    }
    if(ev->type==UI_GESTURE_LONG_PRESS && y>=322 && y<982 && x>=36 && x<648){
        int i=ctx->leaf*BOOK_ROWS+(y-322)/132;
        if(i>=s_visible_count)return APP_REDRAW_NONE;
        s_managed=s_shelf[i];s_view=MANAGE;s_clear_confirm=false;
        s_delete_confirm=s_file_removed=s_managed.removed;
        copy_text(s_manage_message,sizeof(s_manage_message),s_file_removed?"文件已删除，进度清理失败，请重试":"");
        return APP_REDRAW_PAGE;
    }
    if(ev->type==UI_GESTURE_SWIPE_L || ev->type==UI_GESTURE_SWIPE_R){
        int next=ctx->leaf+(ev->type==UI_GESTURE_SWIPE_L?1:-1);
        if(next>=0 && next<leaves())ctx->leaf=next;
        return APP_REDRAW_PAGE;
    }
    if(ev->type!=UI_GESTURE_TAP)return APP_REDRAW_NONE;
    if(y>=1081){
        if(x/137!=1)sumori_tab(ctx,x/137);
    }else if(y>=80 && y<176 && x>=464 && x<666){
        if(x<565)search_begin();
        else ctx->request_app=&app_transfer;
    }else if(y>=184 && y<256 && x>=36 && x<648){
        int index=(x-36)/206;
        if((x-36)%206>=200)return APP_REDRAW_NONE;
        if(index==2){s_view=BULK;s_batch_confirm=false;}
        else {
            if(index==0){s_filter=(s_filter+1)%3;clear_selection();s_batch_message[0]=0;}
            else s_recent_sort=!s_recent_sort;
            sort_shelf(ctx);
        }
    }else if(y>=322 && y<982 && x>=36 && x<648){
        int i=ctx->leaf*BOOK_ROWS+(y-322)/132;
        if(i>=s_visible_count)return APP_REDRAW_NONE;
        if(s_shelf[i].removed){
            s_managed=s_shelf[i];s_view=MANAGE;s_file_removed=s_delete_confirm=true;s_clear_confirm=false;
            copy_text(s_manage_message,sizeof(s_manage_message),"文件已删除，进度清理失败，请重试");
        }else open_book(ctx,s_shelf[i].path);
    }else if(y>=982 && y<1081){
        if(x<140 && ctx->leaf>0)ctx->leaf--;
        else if(x>544 && ctx->leaf+1<leaves())ctx->leaf++;
        else if(x>=140 && x<=544 && s_save_failed)retry_progress();
    }
    return ctx->request_app?APP_REDRAW_NONE:APP_REDRAW_PAGE;
}
