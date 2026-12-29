![Sumori OS — 小纸 Pico 墨水屏阅读系统](assets/banner.jpg)

# Sumori OS

Sumori OS 是为 **小纸 Pico（Read Pico · RDP-G01-W）** 设计的开源墨水屏操作系统。我们希望你拿起阅读器，点一下就能回到上次读的那一段。放下它时，屏幕可以留下一张今天的阅读小票。

> **开发进度**　原生固件仍在真机验证阶段。安装前请备份设备和 microSD 卡。浏览器演示版本号独立于可用固件。

[官网](https://nanbeiluduo.github.io/Sumori-OS/) · [安装与更新](https://nanbeiluduo.github.io/Sumori-OS/install.html) · [更新记录](https://nanbeiluduo.github.io/Sumori-OS/updates.html) · [维护者发版说明](docx/README.md)

首次设置需要可写的 microSD 卡。设备侧的「系统更新」从官网、GitHub 和备用镜像检查已签名的版本清单，下载至备用应用槽。Wi-Fi 凭据保存在设备中，书籍、字体、偏好和阅读进度保存在卡上。暂不支持从其他系统直接保留设置升级。

## 在浏览器里试一试

下载仓库并解压，打开 [docs/index.html](docs/index.html)，选择「在线体验」。也可以在仓库根目录运行 `python -m http.server 8000 --bind 127.0.0.1 --directory docs`，然后访问 [本地官网](http://127.0.0.1:8000/)。

从「连接虚拟设备」开始，完成模拟刷写和首次开机。导入一本书，加上书签，再到「设置 → 系统更新」演练下载、重启与回退。书籍保存在当前浏览器中，清除站点数据会移除本地书库。演示版本号独立于真机。

在「升级故障演练与 1:1 校准」中，用尺子把参考线校准到 50 mm，或选择屏幕像素模式。屏幕刷新速度和功耗需在真机测量。

## 从翻开到合上

| 接着读 | 调整版式 | 今日阅读小票 |
| :---: | :---: | :---: |
| [![主页显示《海边来信》的章节与进度](assets/home.png)](assets/home.png) | [![在正文下方调整字号、行距和缩进](assets/reading.png)](assets/reading.png) | [![待机页列出今天读过的两本书和阅读时长](assets/receipt.png)](assets/receipt.png) |

*以上为 684 × 1216 的界面设计稿，使用示例书目和阅读数据。点击可查看原图。*

### 在原型里可以做什么

- **读自己的书**　导入 TXT 或无 DRM 的 EPUB，按书名、作者或拼音首字母查找。阅读时可以切换章节、添加书签，为单本书调整版式。
- **离线输入中文**　首次开机取名、搜书和查找设置共用一套键盘。全键和九键拼音覆盖 6,763 个汉字，也能切换英文、数字和标点。输入法内置字表，支持离线输入。
- **回顾阅读记录**　按日期查看阅读时长和热力图。待机时可显示阅读小票、当前书封或时钟，也可以隐藏书名。
- **少翻几层菜单**　从屏幕顶部下拉即可打开控制中心，切换刷新模式或手动清屏。侧键短按待机，长按打开全屏电源菜单。

## 开发路线

目标平台为 ESP32-S3。首版固件基于 ESP-IDF、FreeRTOS 和 C 开发，复用小纸官方底层驱动，结合自研桌面与官方阅读组件，逐步改进排版和刷新调度。

1. **先验证硬件。** 在真机上测量翻页延迟、局部刷新残影、待机功耗，以及内置字库和双槽升级所需的空间。
2. **再打通阅读流程。** 从 microSD 导入、排版、翻页到休眠唤醒，验证换字号和重启后都能回到原文位置。
3. **最后开放安装与更新。** 开发版提供独立的 USB 安装工具与设备端 Wi-Fi 更新路径。发布前需在实机上验证断电恢复、保留数据更新与失败回滚。

## 参与讨论

欢迎在 [Issues](https://github.com/nanbeiluduo/Sumori-OS/issues) 分享阅读习惯或提出建议。比如，单手握持时你最想把哪个动作交给底部触摸键？

Sumori OS 是独立社区项目。感谢 MindReset 提供[官方固件源码](https://github.com/MindReset/read_pico_firmware)和 [DIY 固件开发文档](https://dot.mindreset.tech/docs/read_0/firmware)。

[Sumori OS 矢量字标](assets/sumori-os.svg) · [项目横幅](assets/banner.jpg)
