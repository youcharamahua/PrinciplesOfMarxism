# 马原手记 · 安卓复习版

[下载签名 APK](https://github.com/youcharamahua/PrinciplesOfMarxism/releases/download/android-v1.0.0/MayuanNotes-1.0.0.apk)　·　[版本说明](https://github.com/youcharamahua/PrinciplesOfMarxism/releases/tag/android-v1.0.0)

<p><img width="31%" src="docs/home.png" alt="每日背诵"> <img width="31%" src="docs/compare.png" alt="文字示例的背诵对照"> <img width="31%" src="docs/quiz.png" alt="随机抽考"></p>

安装后可全程离线复习，无需注册。Android 8.0 及以上，需要支持现代 JavaScript 的 Android System WebView。包名 `cn.mayuan.notes`。本版为 Android Activity 与本地 WebView 应用，题库和语音模型随包安装。上图为界面预览，对照页用手动输入的示例展示。

## 使用

- 打开「背诵」可每天练 10 题，或按章顺背。名词 204 张、复习练习 128 张、课后思考 39 张、随堂辨析 26 张，共 397 张。历年考点是其中的 57 张。26 节讲义可单独阅读，第四章第二节内有剩余价值率滑块。
- 从题库筛选章节、题型和掌握状态，搜索「1-2」可找到第一章第 2 题。点「背这组题」连续练习。参考答案按教材整理，课后题按题意重述，附页码和文献。
- 翻开答案前点「语音背诵」，点「开始录音」后按需授予麦克风权限。首次启动模型需约 65 MiB 额外空间，等到正在听写的提示再开始说。可用文字输入替代，也可修正转写再比对。绿色表示匹配，红色表示遗漏，黄色表示有出入。按字面核对，无法判断同义表达和论述质量。
- 「抽考」支持 5、10、20 题或全部，口述或输入要点后自行核对。自评答错或不完整进入错题本。可看最近 40 次抽考，文字答案优先保留最近约 15 万字。
- 在「手记」右上角的设置里调整字号、夜间模式，导出或恢复 JSON。记录保存在应用内，卸载前请导出。安卓版的备份独立于网页版。应用未申请网络权限，录音与转写不写入学习记录。

## 从仓库根目录构建

使用 Python 3.10+、JDK 17、Android SDK Platform 36 与 Build Tools 36.0.0。配置 ANDROID_HOME 和 JDK 的 PATH。首次运行 deps.py 需要联网获取并校验依赖，之后可以离线构建。题库和插图从仓库根目录的 assets 自动生成和复制。

```sh
cd android
python tools/deps.py
python tools/build.py
node test/diff.test.js
python test/check.py
```

输出在 `out/MayuanNotes-1.0.0.apk`。首次构建会在 local 下生成新签名，请妥善保存。自行构建的不同签名无法覆盖安装正式版。界面测试需要 Python Playwright 和 Chrome。语音测试可在安装 APK 后提供 16 kHz 单声道小端 PCM16 合成语音到 out/probe.pcm，运行 `python test/voice_probe.py emulator-5572`，用实际模拟器编号替换最后一项。测试入口仅在单独的测试包内。

[语音依赖许可](app/src/main/assets/licenses/NOTICE.txt)　·　[Lucide 图标许可](app/src/main/assets/LICENSE-icons.txt)
