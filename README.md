# 声织 · SoundWeave Studio

一个面向个人创作的轻量编曲工作站：挑个音色弹几句，或从现成的和弦、鼓点开始，最后做成可以接着改的多轨工程。支持桌面 Chromium 浏览器和 Windows x64 便携版，运行时不依赖在线音源。

[下载 Windows 便携版 v0.7.6](https://github.com/3tea-1heart/soundweave-studio/releases/tag/v0.7.6) · [功能和版本记录](docs/progress.md) · [采样来源与许可](docs/samples.md)

## 做出第一段音乐

1. Windows 用户下载 ZIP，完整解压后运行 `SoundWeave.exe`，不要只复制 EXE。浏览器版首次要点击播放或弹一个键才能启动音频。
2. 打开一首示例，或新建工程并拖入编曲块。编曲块里的音符可以改，不是固定录音。用钢琴卷帘写旋律、用鼓步进网格写节奏，也可以用电脑键盘或兼容的 MIDI 键盘演奏。
3. 调好各轨音量、声像和效果，保存为 `.swproj.json`，或导出立体声 WAV、分轨 WAV 和 MIDI。MIDI 不包含混音效果、自动化或导入的音频。

## 你能用哪些工具？

- 71 个内置音色，包括合成音色和立式钢琴、钢弦吉他、电贝斯、原声鼓组四套录音采样，另有 48 个编曲块和 3 首可编辑示例。
- 多轨与音符编辑、WAV 导入、演奏录制、回溯捕捉刚弹过的音符、基础混音和参数自动化。和弦建议可以试听；五线谱仅供查看，改音符请回钢琴卷帘。
- 尚无 macOS/Linux 安装包或手机版。不支持音频轨直接录音、波形编辑或第三方插件；音质仍待人工试听，详见[验证记录](docs/verification.md)。

## 本地运行和版本沿革

建议 Node.js 22.12+，项目已实测 Node 24：

```sh
npm ci
npm run dev
```

在浏览器打开终端给出的地址，不要通过 `file://` 打开构建文件。`npm run build` 生成 `dist/`，`npm test` 运行测试。

声织从合成音色和编曲块起步，随后加入 WAV 音频轨和 Windows 便携版。0.7 系列增添回溯、只读五线谱、和弦建议和 FreePats 录音采样；0.7.6 改善素材恢复和连奏滑音，加入 8-bit 芯片音色。第三方采样按各自许可和署名使用，见[采样清单](docs/samples.md)。更完整的操作和技术记录见[此前的详细手册](https://github.com/3tea-1heart/soundweave-studio/blob/f386ed9076926a747a6a3e0e2b5f3b818b2f4d1c/README.md)。
