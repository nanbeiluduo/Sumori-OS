// Included by book_epub.c to reuse its bounded ZIP and XML readers.
// Missing or unsupported metadata always falls back to the filename.
void sumori_metadata(const char *path,char title[128],char author[96]){
    book_epub_t *book=psram(sizeof(*book));
    if(!book)return;
    memset(book,0,sizeof(*book));
    char opf[EPUB_PATH_CAP]={0};
    char *text=NULL;
    size_t len=0;
    if(zip_open(path,&book->zip)==ESP_OK && container_path(book,opf)==ESP_OK &&
       load_entry_limit(book,zip_find(book->zip,opf),&text,&len,256*1024)==ESP_OK){
        xml_t xml;token_t t;
        xml_reader(&xml,text,len);
        size_t depth=0;
        char *dst=NULL;
        while(xml_next(&xml,&t)){
            if(t.kind==XML_OPEN && local_name(t.name,"metadata"))depth=t.depth;
            if(!depth)continue;
            if(t.kind==XML_CLOSE && t.depth==depth)break;
            if(t.kind==XML_OPEN && t.depth==depth+1){
                dst=local_name(t.name,"title") && !*title?title:
                    local_name(t.name,"creator") && !*author?author:NULL;
            }
            if(t.kind==XML_TEXT && dst && t.depth==depth+1){
                if(!decode(t.text,dst,dst==title?128:96,true,t.cdata))dst[0]=0;
                dst=NULL;
            }
            if(*title && *author)break;
        }
        free(text);
    }
    book_epub_close(book);
}
