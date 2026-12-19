---
date: 2026-08-05 11:54:00
app: primeplayer
pin: -1
category: support
featured: false
titleZh: PrimePlayer 开发者技术支持
titleEn: PrimePlayer Technical Support
excerptZh: 了解如何导入视频、编辑外挂字幕、投屏和迁移 IPTV 频道列表，排查网络播放、浏览器导入与会员问题。
excerptEn: Get help importing videos, editing external subtitles, casting, transferring IPTV lists, and troubleshooting online playback, Browser Import, and Pro purchases.
---
<!-- zh -->
使用 PrimePlayer 时遇到问题？你可以在下面查看常见问题、订阅帮助和故障排查步骤，也可以联系我们获取进一步支持。

**系统要求：iOS/iPadOS 18.0 或更高版本**

## 常见问题

### 如何导入视频？

打开 PrimePlayer 的“视频传输”页面，按视频来源选择导入方式。

- **“相册视频”：** 从系统相册导入视频。
- **“本地文件”：** 从“文件”App 中选择视频。
- **“浏览器导入”** 可免费将同一 Wi-Fi 下另一台手机或电脑中的视频上传到媒体库。
- **“网络视频”** 可添加视频链接，在线播放或下载支持离线观看的内容。添加链接需要 PrimePlayer Pro。

如需在另一台设备与系统“文件”App 之间双向传输文件，请使用“视频传输”>“工具”>“浏览器文件传输”。这项功能需要 Pro。

### 支持哪些视频格式？

PrimePlayer 支持多种格式，包括 MP4、MOV、MKV、AVI、WebM、FLV、M4V、MPEG、TS、M3U8、RMVB、WMV、ISO，以及 BDMV、VIDEO_TS 和 DVDMEDIA 目录中的主视频。

实际播放效果取决于媒体容器、编码设置、文件完整性和设备性能。文件扩展名受支持，并不表示使用该扩展名的每个文件都能兼容。

不支持蓝光和 DVD 菜单、BD-J，以及对 AACS 或 BD+ 等受保护内容的解密。

### 如何添加外挂字幕？

播放视频时，打开播放设置并选择“外挂字幕”>“添加外挂字幕”，然后从“文件”App 中选择字幕文件。

支持的格式包括 ASS、SSA、SRT、SUB/IDX、SUP、SMI、TTML、DFXP、VTT、DVB、MPL、MPL2、TMP、TXT 和 XSUB。

VobSub 字幕需要文件名相同的 .idx 和 .sub 两个文件。

### 如何修改或删除外挂字幕？

添加字幕后，打开“外挂字幕”>“编辑字幕”。轻点文件可重命名，能读取文本的字幕还可以直接修改内容并保存。图像字幕只能改名或移除。向左滑动可删除一条字幕，点“清空”并确认会移除当前视频的全部外挂字幕，无法撤销。

### 为什么投屏时电视上没有字幕？

使用 Pro 投屏时，先在播放页开启外挂字幕并调好延迟，再点底部左侧的“投屏”选择 DLNA。兼容的电视可以显示一条 SRT 或 VTT 外挂字幕，使用开始投屏时的延迟。此功能不传送内嵌字幕或 ASS、SSA 等其他格式的字幕。部分电视不支持外挂字幕。

AirPlay 不会传送外挂字幕。需要在电视上看到与手机相同的画面和字幕时，可尝试系统的“屏幕镜像”。

### 为什么无法连接“浏览器导入”？

请检查以下项目：

- iPhone 或 iPad 与另一台设备连接到同一个 Wi-Fi 网络。
- PrimePlayer 已获得本地网络访问权限。
- “浏览器导入”页面保持打开并位于前台。
- 浏览器中输入的地址与 App 显示的一致。如果开启了身份验证，还需核对用户名和密码。
- 没有使用 VPN、访客网络，路由器也没有启用客户端隔离。

部分公共网络和访客网络会阻止设备之间相互通信。请尝试改用普通家庭 Wi-Fi 网络或个人热点。

### 为什么网络视频无法播放？

请确认输入的是视频文件或媒体流的直接链接，而不是普通网页地址。

PrimePlayer 支持 HTTP/HTTPS（包括 HLS/M3U8）、FTP/FTPS、RTMP/RTMPS、RTP、RTSP/RTSPS 和部分 MMS 流。如果链接已经过期、服务器限制访问、网络不稳定或内容受 DRM 保护，播放或下载可能失败。

### 如何导入和整理 IPTV 频道订阅？

导入 IPTV 订阅需要 PrimePlayer Pro。在“视频传输”>“网络视频”中粘贴 M3U 订阅地址，点击“解析视频”，确认后导入为频道列表。之后从“播放列表”打开，可以搜索频道、按分组筛选、调整顺序和刷新订阅，也可以移出频道或恢复已移出的频道。IPTV 频道保存在独立列表中，不会混入本地媒体库。

PrimePlayer 不提供频道内容。无法导入或播放时，请确认订阅地址仍然有效、当前网络可以访问，并检查来源是否需要额外授权；部分格式有误或协议不受支持的频道会被跳过，并提示数量。详细介绍见[IPTV 频道订阅文章](/journal/primeplayer-iptv-channel-subscriptions/)。

### IPTV 频道列表能迁移到另一台设备吗？

使用 Pro 时，在“视频传输”>“工具”>“数据迁移”中验证身份并选择 IPTV 订阅，将列表信息、频道顺序、分组和已移出状态迁移到附近设备。接收设备已存在同一订阅时会跳过，保留原有列表。完成前请保持两台设备上的 PrimePlayer 都在前台。

### 播放缓慢或画面显示异常时应该怎么办？

请尝试：

- 在播放设置或 App 设置中关闭“硬件解码”，然后再次尝试。
- 确认视频已经完整下载。
- 关闭其他可能占用大量系统资源的 App。
- 重新导入视频或重新启动 PrimePlayer。
- 将设备更新到可用的最新系统版本。

画中画、AirPlay 和硬件解码是否可用，可能因设备、系统版本和视频格式而异。

### Pro 到期后，原来的保护设置还在吗？

会员到期后，文件夹的密码和生物识别验证会暂停。原有设置会保留，续费后自动恢复。已单独设置密码或生物识别的播放列表仍需验证。

### 如何恢复购买？

确认设备已登录购买 PrimePlayer Pro 时使用的同一 Apple 账户，然后：

- 打开 PrimePlayer。
- 前往“设置”。
- 打开会员页面。
- 轻点“恢复购买”。

恢复购买不会再次向你收费。

### 如何取消自动续订订阅？

请至少在当前订阅或免费试用期结束前 24 小时取消：

“设置”>“Apple 账户”>“订阅”>“PrimePlayer”

你可以在这里管理或取消订阅。取消后，会员权益通常会持续到当前订阅周期结束。账单和退款申请由 Apple 处理。

## 联系支持

如果以上信息没有解决你的问题，请发送邮件至：

[MichaelSilvesterCN+PrimePlayer@gmail.com](mailto:MichaelSilvesterCN+PrimePlayer@gmail.com)

为了帮助我们排查，请提供：

- PrimePlayer 版本；
- 设备型号；
- iOS 或 iPadOS 版本；
- 可以复现问题的操作步骤；
- 任何错误信息或截图；
- 相关文件格式或网络协议。

请勿通过邮件发送密码、私人视频或其他敏感信息。请尽可能使用不含个人内容的测试文件。

## 相关链接

- [隐私政策](/journal/primeplayer-privacy-policy/)
- [用户协议](/journal/primeplayer-terms-of-use/)

© 2026 PrimePlayer。保留所有权利。

<!-- en -->
Having trouble using PrimePlayer? Find answers to common questions, subscription assistance, and troubleshooting steps below, or contact us for further support.

**System Requirements: iOS/iPadOS 18.0 or later**

## Frequently Asked Questions

### How do I import videos?

Open Video Transfer in PrimePlayer and choose how to import your video.

- **“Video from Photos”:** Import videos from your photo library.
- **“Local File”:** Select videos from the Files app.
- **Browser Import** lets you upload videos to your library for free from a phone or computer on the same Wi-Fi network.
- **Online Video** lets you play videos by URL and download supported videos for offline viewing. Adding a URL requires PrimePlayer Pro.

To transfer files in either direction between another device and the Files app, open Video Transfer > Tools > Browser File Transfer. This requires Pro.

### Which video formats are supported?

PrimePlayer supports a wide range of formats, including MP4, MOV, MKV, AVI, WebM, FLV, M4V, MPEG, TS, M3U8, RMVB, WMV, and ISO. You can also play the main video in a BDMV, VIDEO_TS, or DVDMEDIA folder.

Actual playback depends on the media container, encoding settings, file integrity, and device performance. A supported file extension does not guarantee compatibility with every file using that extension.

Blu-ray and DVD menus, BD-J, and decryption of protected content such as AACS or BD+ are not supported.

### How do I add external subtitles?

While playing a video, open the playback settings and select “External Subtitles” > “Add External Subtitles,” then choose the subtitle files from the Files app.

Supported formats include ASS, SSA, SRT, SUB/IDX, SUP, SMI, TTML, DFXP, VTT, DVB, MPL, MPL2, TMP, TXT, and XSUB.

VobSub subtitles require both .idx and .sub files with matching filenames.

### How do I edit or remove external subtitles?

After adding subtitles, open External Subtitles > Edit Subtitles. Tap a file to rename it. If the player can read the subtitle text, you can edit and save it here. Image-based subtitles can only be renamed or removed. Swipe left to delete one entry. Choosing Clear and confirming removes all external subtitles for this video and cannot be undone.

### Why don’t subtitles appear on my TV?

With Pro, enable external subtitles and adjust their timing before you tap Cast at the bottom left and select DLNA. Compatible TVs can display one external SRT or VTT track with the timing in effect when casting starts. Embedded tracks and other formats such as ASS and SSA are unsupported. Some TVs cannot display external subtitles.

AirPlay does not send external subtitles. Try Screen Mirroring to show the picture and subtitles as they appear on your device.

### Why can’t I connect to Browser Import?

Please check the following:

- Your iPhone or iPad and the other device are connected to the same WiFi network.
- PrimePlayer has permission to access the local network.
- The “Browser Import” screen remains open and in the foreground.
- The address in your browser matches the one in PrimePlayer. If authentication is on, check the username and password too.
- You are not using a VPN, guest network, or router with client isolation enabled.

Some public and guest networks prevent devices from communicating with each other. Try using a standard home WiFi network or a personal hotspot instead.

### Why won’t an online video play?

Make sure you entered a direct link to a video file or media stream, rather than a regular webpage address.

PrimePlayer supports HTTP/HTTPS, including HLS/M3U8, FTP/FTPS, RTMP/RTMPS, RTP, RTSP/RTSPS, and selected MMS streams. Playback or downloads may fail if the link has expired, the server restricts access, the network is unstable, or the content is DRM-protected.

### How do I import and organize IPTV subscriptions?

Importing IPTV subscriptions requires PrimePlayer Pro. Paste an M3U subscription URL into Video Transfer > Online Video, tap “Analyze Video,” and confirm the import as a channel list. Open it from Playlists to search channels, filter by group, change their order, refresh the subscription, or remove and restore channels. IPTV channels stay in dedicated lists, separate from your local library.

PrimePlayer does not provide channel content. If importing or playback fails, check that the URL remains valid, your network can reach it, and the source does not require additional authorization. Some entries with formatting problems or unsupported protocols are skipped with a count. See the [IPTV subscription article](/journal/primeplayer-iptv-channel-subscriptions/?lang=en) for more details.

### Can I transfer IPTV channel lists to another device?

With Pro, open Video Transfer > Tools > Data Migration, verify your identity, and select IPTV subscriptions to send list information, channel order, groups, and removed-channel states to a nearby device. A subscription already present on the receiving device is skipped, preserving the existing list. Keep PrimePlayer in the foreground on both devices until the transfer finishes.

### What should I do if playback is slow or the video appears incorrectly?

Try the following:

- Turn off “Hardware Decoding” in the playback settings or app settings, then try again.
- Make sure the video has been downloaded completely.
- Close other apps that may be using significant system resources.
- Import the video again or restart PrimePlayer.
- Update your device to the latest available system version.

Picture in Picture, AirPlay, and hardware decoding availability may vary depending on the device, system version, and video format.

### What happens to my protection settings when Pro expires?

Folder passcode and biometric checks pause when Pro expires. Your settings are retained and checks resume when you renew. Playlists with their own password or biometric protection still require verification.

### How do I restore my purchases?

Make sure your device is signed in with the same Apple Account used to purchase PrimePlayer Pro, then:

- Open PrimePlayer.
- Go to “Settings.”
- Open the membership screen.
- Tap “Restore Purchases.”

Restoring purchases will not charge you again.

### How do I cancel an auto-renewing subscription?

Cancel at least 24 hours before the end of the current subscription or free-trial period:

“Settings” > “Apple Account” > “Subscriptions” > “PrimePlayer”

You can manage or cancel your subscription there. After cancellation, membership benefits generally remain available until the end of the current subscription period. Billing and refund requests are handled by Apple.

## Contact Support

If the information above does not resolve your issue, contact us at:

[MichaelSilvesterCN+PrimePlayer@gmail.com](mailto:MichaelSilvesterCN+PrimePlayer@gmail.com)

To help us investigate, please include:

- PrimePlayer version
- Device model
- iOS or iPadOS version
- Steps that reproduce the issue
- Any error messages or screenshots
- The relevant file format or network protocol

Do not email passwords, private videos, or other sensitive information. Whenever possible, use a test file that contains no personal content.

## Related Links

- [Privacy Policy](/journal/primeplayer-privacy-policy/)
- [Terms of Use](/journal/primeplayer-terms-of-use/)

© 2026 PrimePlayer. All rights reserved.
