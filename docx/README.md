# 发布 Sumori OS

本目录保存每个版本的正式说明。提交文件不会触发发布。只有维护者在 main 手动运行 [Publish Sumori OS](https://github.com/nanbeiluduo/Sumori-OS/actions/workflows/release.yml) 才会创建 Release。

## 首次配置

1. 在 [Actions Secrets](https://github.com/nanbeiluduo/Sumori-OS/settings/secrets/actions) 配置 SUMORI_SIGNING_KEY，值为与既有设备和网页公钥匹配的 RSA-3072 签名私钥 PEM 全文。可以通过已认证的 GitHub CLI 从受信路径重定向输入。不要提交密钥、打印到日志或粘贴到对话。只允许受信任的维护者修改 main 和签名流程。正式量产前单独规划生产签名与已有信任链的迁移。
2. 保持 Pages 来源为 main 的 /docs。默认工作流令牌需要 contents: write、pages: write 权限以及向 main 提交更新目录的权限。如果使用保护规则，请在发版前确认本仓库允许该流程。只使用受信任的 main 分支，勿执行来自外部 PR 的签名构建。
3. 先在测试机完成首次安装、升级后书库与偏好核对、断电与回滚验收。检查发行依赖的再分发条款，包括上游 Read Pico、epdiy、字体和 Unihan 许可。开发版不能视为真机验收结论。

## 每次发版

1. 新建 docx/vX.X.X.md，每段版本号为 0 至 999，不能带多余前导零。第一段直接写纯文本摘要，最多 63 个字符且不超过 143 个 UTF-8 字节，空一行后使用 Markdown 写完整更新说明。参考 [v0.1.2.md](v0.1.2.md)。不能复用版本号。v0.1.0 是无公开包的初始记录，v0.1.1 为本地演练版本。
2. 本地执行 `python firmware/tools/release.py v0.1.2`，通过后将说明和源码一起推送。Actions 选择 Publish Sumori OS → Run workflow → main，填入 v0.1.2。请勿同时合并其他提交。
3. 流程固定 ESP-IDF v6.1 和官方源码 6a247cc，在容器中执行 firmware/tools/build-release.sh。firmware/patch.py 组装独立工程，tools/package.py 校验应用签名并打包，tools/release.py 核对浏览器公钥、版本摘要、分区和各包的一致性。密钥从临时只读挂载提供，不进入输出。
4. 完整 Markdown 用作 GitHub Release 正文。附件包括 .factory、.ota、应用镜像、latest.sum、SHA256SUMS.txt 和重建材料。docs/updates 保存以应用 SHA-256 命名的 .bin 和 .factory，以及签名清单 latest.sum、摘要索引 history.json。官网首页、安装页、更新记录页共用此索引，正文通过 Release 链接查看。清单和包一次提交到 main，显式请求 Pages 部署并比较公网四个文件。
5. 首次安装需要下载模式与型号复核。SMF2 整机容器包含四个分段及包签名，网页额外向专用 install 分区写入保留策略。升级使用 SUM1 签名清单和备用应用槽，不重写启动程序或分区表。设备的检查更新会对比 Pages、GitHub Raw、gh-proxy.com、ghproxy.net 的有效签名版本。镜像只能接收到公共文件请求及网络连接信息，不提供任何签名密钥、书库或 Wi-Fi 信息。

## 故障恢复

若 Release 已创建但工作流随后报错，先核对标签、main 的 docs/updates 和 Pages 构建记录。不要覆盖原发行包或重新签同一版本。若站点提交失败，可下载该 Release 的附件，安装 Python cryptography，在该提交的仓库运行 `python firmware/tools/release.py vX.X.X --package 附件目录`，验证通过后只提交 docs/updates。若 main 已更新，仅需重试 Pages 部署并核对文件。保留旧摘要文件供已下载清单的设备使用。修复问题请发布更高版本。

## 存储边界

- 卡上使用 /books、/fonts、/Sumori/images、/Sumori/cache、/Sumori/read_pico、/Sumori/sumori 和 /Sumori/rp_books。偏好与进度按键保留两个带校验的代次。首次迁移请先插入原卡；拔卡后需重启识别。
- Flash 保留系统、升级与回滚元数据、首次安装策略、迁移标记、Wi-Fi 凭据和板级状态。不会把凭据以明文放进可拔卡。重置偏好需要全新安装时取消保留，并在设备上再次确认。该操作不会格式化卡或删除书籍，亦不等同于安全擦除。
