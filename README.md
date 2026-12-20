# 鲸眠 · 今夜有鲸

[在哔哩哔哩观看 30 分钟正片](https://www.bilibili.com/video/BV1STUszsEMD/)　·　[上传原件及各章节的校验数据](proof/edition.json)

BV1STUszsEMD 对应手部修订版。视频简介保留全部 16 个时间点，播放器进度条把相邻段落合为 10 章。原件的 SHA-256 以 `11d1b8e0b2ae` 开头，平台转码后可按下文比对音轨。

《今夜有鲸》是一场 30 分钟的虚拟双耳 ASMR 演奏。最先出场的是大肥鱼的鲸尾。它掠过硅胶耳廓时，尾鳍的弯曲、回弹、接触力和相对速度共同驱动声音。

这里公开声音引擎、动作谱、直播间与录制程序的源码，以及将演奏复算到母带所用的数据。演奏包括 21 种触发音、160 段动作和 15 章正片。前 36 秒是从同一次演奏里剪出的九个片段。

## 先听正片开头的 11 秒

下载仓库，在根目录运行以下命令。只需 Node.js 24，参考环境为 Windows x64 上的 Node.js v24.20.0。此步骤不安装依赖，不访问网络，也不用申请密钥。

```sh
node tools/night/verify-source.mjs --quick --write .local/first-brush
```

打开 `.local/first-brush/brush.wav`。这是画面时间 **00:36 至 00:47** 的化妆刷，保留响度整理前的原始电平。每个输出目录只写一次，可换个新目录再运行。只想看摘要时，去掉 `--write .local/first-brush`。

程序先核对输入，再按动作谱计算 528,000 个双声道采样帧。参考 SHA-256 如下，计算范围不含 WAV 文件头。

```text
e858d82cd7e598d89ebe5a82769192b8dd6fd0def69cac487f652188f9b93217
```

## 换个材质，听同样两下敲击

```sh
npm ci
npm run lab
```

用浏览器打开 `.local/lab/index.html`。网页构建后可以断网使用，所有声音在本机计算，点击试听才播放。页面可保存第一段 WAV，也可以逐章核对正片。

在「同轨换材质」里，敲击点、轨迹、探头和随机种子保持不变。只交换木质和玻璃的模态响应，还能手动调节玻璃的阻尼。默认参数下，3,000 对接触力与冲击读数完全一致，96,000 个双声道采样帧里有 85,439 帧改变。再算一次玻璃，差异为零。可以用 `node tools/replay-experiment.mjs` 重做这组实验。

浏览器和 Node.js 的数学函数在浮点末位上可能不同。逐章页面独立列出 Float32 和 16 位整数两种校验值。「仅 16 位一致」表示用 `Math.round(x * 32767)` 量化后逐字节相同。要核对原始 Float32，请使用参考版本的 Node.js。

## 从动作谱复算到母带

只检查整场原始合成结果，运行 `node tools/night/verify-source.mjs` 即可。它会连续跑完整场，逐章比较，不在章节之间重置随机状态、滤波器或房间反射。

要重做含预览的母带，先准备约 2 GB 工作空间和独立的 Python 环境。参考版本为 Python 3.14.7 和 [requirements.txt](tools/night/requirements.txt) 中的版本。下面的命令都从仓库根目录运行。

```sh
node tools/night/verify-source.mjs --write .local/replay
node tools/night/portable-hashes.mjs .local/replay
python -m pip install -r tools/night/requirements.txt
python tools/night/audit.py .local/replay
python tools/night/master.py .local/replay
python tools/night/assemble-audio.py .local/replay
node tools/night/check-master.mjs .local/replay
```

| 文件 | 内容 | 双声道采样帧 |
| --- | --- | ---: |
| `studio.f32` | 29 分 24 秒原始演奏，48 kHz，左右交错 Float32LE | 84,672,000 |
| `main.f32` | 根据分段响度调整增益，双耳联动限峰，加入淡入淡出 | 84,672,000 |
| `master.wav` | 按[剪辑点](tools/night/highlights.json)取九段各 4 秒放在片头，48 kHz，24 位 | 86,400,000 |

[逐章清单](proof/sources.json)记录动作谱和两张测量表的摘要、种子与各章范围。[动作时间表](proof/performance.json)用于分段响度处理。[母带清单](proof/master.json)同时保存整个 WAV 和剔除文件头后的采样摘要。[16 位清单](proof/pcm16.json)便于复查不同运行环境的差异。

### 核对交付文件

[送审文件清单](proof/edition.json)记录了全片、预览、无损音轨的 SHA-256、16 个章节时间和编码后波形的比对结果。对上传前的原件可以运行 `node tools/night/delivery-proof.mjs my-original.mp4`。目录里只存摘要和测量数值，不附带媒体。

### 比对自己持有的视频

如有包含开头 36 秒预览的本地视频，可以在重建母带后，用 FFmpeg 和下面的脚本检查有损编码后的实际波形。脚本只读本地文件。

```sh
python tools/night/compare-audio.py .local/replay/master.wav my-copy.mp4
```

程序用片头的四个位置估计整条音轨的固定偏移量，再按每四秒、每个声道分别计算相关系数。输出包含中位数、最低值及低于 0.9 的时段，便于定位和试听。数值会受平台转码、剪辑和声道处理影响。只在起始处做一次时移校准，不会逐段移动或拉伸时间去匹配。

### 声音是怎样算出来的

1. [动作谱](examples/whale-night.json)指定手法、耳侧、轨迹、节奏、压力、探入深度、双耳宽度与空间混响。[Studio](src/engine/studio.ts) 每 32 个音频采样更新一次动力学，每秒 1,500 次。
2. [接触模型](src/engine/gesture.ts)在扫描得到的耳廓表面计算形变和运动。[激励器](src/engine/exciter.ts)将接触、滑动和撞击转成振动。悬空的[水豆腐](src/engine/water.ts)、[尾鳍](src/engine/fin.ts)和[非语言口腔拟音](src/engine/oral.ts)各有自己的状态和声源模型。它们是面向听感的物理近似与程序拟音。
3. [空间处理](src/engine/space.ts)按声源方向插值，分别计算两耳的滤波、时差与房间反射。视频里的波形、频谱和电平取自送去编码的立体声母带，[动作读数](src/engine/trace.ts)来自对应时刻的模型状态。
4. [后期处理](tools/night/master.py)只处理这次演奏的信号。没有加载主播表演录音、道具采样包或生成式音频模型。Codex 参与了程序开发与演奏编排，画面使用 AI 辅助插画和动作帧。

### 这里包含哪些测量数据

| 数据 | 用途 |
| --- | --- |
| [contact.bin](src/assets/contact.bin) | KEMAR 耳廓的 6 层接触高度，65 × 81 网格，单位 0.01 毫米。 |
| [ku100.bin](src/assets/ku100.bin) | 从 KU100 实测头部相关脉冲响应派生的双耳滤波表。19 个仰角、72 个方位，每耳含时延和 64 个滤波系数。 |
| [pinna.bin](src/assets/pinna.bin) | 可视化耳廓网格。声音复算不读取它。 |

KU100 表含有实测声学响应。它给合成声增加方向特征，没有刷毛、水袋或任何一段表演内容。处理脚本、研究者署名和数据许可见[数据来源](docs/Credits.md)及 [NOTICE](public/NOTICE.txt)。

母带与上传前 MP4 的实测偏移和每耳相关系数见[文件清单](proof/edition.json)。

**验证范围**　复算可验证公开算法和输入能否重建清单记录的声音。摘要本身无法证明版权归属。投稿文件中的 AAC 和平台转码都会改变采样，请勿拿播放器录回的音频直接比较原始 SHA-256。

## 手部修订版的演奏细节

- 04:12 与 26:12 各有一段鲸尾独奏。大肥鱼转身时双手留在腿上。第二段用尾鳍换侧、绕耳和轻压，预览最后 4 秒取自左耳画圈的动作。[尾部模型](src/stage/whale.ts)换耳时先降到桌沿以下。两章的演奏画面共 14,034 帧，没有同时启用手持道具。

- [弹舌与轻吻](src/engine/mouth.ts)在耳廓上方发声，唇部跟随画面位置。没有给硅胶耳朵施加摩擦力。[气流](src/engine/oral.ts)随每次唇舌释压衰减，避免在动作间隙持续产生风噪。
- [搓手](src/stage/rub.ts)用同一接触面定位两只手。[连续的掌腕曲面](src/stage/hand-surface.ts)保留虎口的结构。搓动时，拇指向食指收拢，四根手指分别屈伸。模型把两手之间的相对行程送给发声器，同时移动两只手只改变声源位置。肩部、上臂、肘、腕和袖口一起运动。
- 捂耳和搓手使用同一个五指网格。捂耳时，指节随受力弯曲。网格和演奏状态测试见[手掌测试](tests/palms.test.mjs)和[全片动作检查](tools/night/check-motion.mjs)。修订只改动画，保留鲸尾独奏版的声音和动作时间。复算时请使用同一版本的源码、动作谱和摘要。

## 开发与可见范围

执行 `npm ci` 后，可用 `npm test` 运行单元测试，`node whale.mjs list` 查看目录，`node whale.mjs render examples/water.json` 离线渲染一段水豆腐。更多动作见[动作谱说明](docs/Performance.md)和[建模说明](docs/Extending.md)。

本公开版的默认构建目标为声源实验室。完整直播间的界面、肩臂绑定、尾鳍、MCP 控制与逐帧录制代码保留在源码里。角色、房间和道具插画、贴麦和转身动画素材、私人配置、成片与录音未随仓库发布。完整演播室的画面构建及相关集成测试需要另行提供这些美术资源。声音引擎、复算、同轨实验和离线音频渲染不依赖它们。
