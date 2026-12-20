# 直播动作谱和控制接口

> 公开复算版包含完整音频引擎和实验室。文中直播间画面、实时控制和美术相关步骤适用于另备美术资产的完整版本。

## 开始主持

在项目根目录运行以下命令。首次打开页面后点一次播放，即可在该页使用实时控制。如果浏览器还没有解锁声音，先发的动作谱会排队，接口返回 `needsTap:true`。

```powershell
node whale.mjs open
node whale.mjs status
node whale.mjs list
node whale.mjs cue left 棉签 9 6 .6 --zone canal --depth .5
node whale.mjs cue right 水豆腐 8 18 .65 --motion shake --distance 40 --append
node whale.mjs append examples/whale.json
node whale.mjs mix force=.52 wet=.18 spread=.9
node whale.mjs wait 8 30
node whale.mjs listen 3
node whale.mjs pause
node whale.mjs play
node whale.mjs stop
```

`cue` 的位置参数依次是 side、tool、总秒数、动作次数和力度。支持 left、right、both。每次动作都可以另外指定手法、区域、角度、距离；文件路径请用引号包住。命令行支持中文道具名和英文 ID。

`perform` 立即替换，`append` 追加，`--queue-only` 只装载。把 JSON 文件路径换成 `-` 就能从标准输入读取 UTF-8 JSON。回听写入 takes 目录。通过 `auto` 或 `touch` 交还本地控制，`close` 结束本机服务。停止播放请先执行 `stop`，已经运行的页面不依赖服务继续合成。

## MCP 工具

MCP 的标准输入输出入口是 [control/mcp.mjs](../control/mcp.mjs)。如需使用，请在自己的客户端中指定 Node.js 和脚本位置。此处没有附带本机配置。

| 工具 | 作用 |
| --- | --- |
| open_studio | 复用本机服务，没有在线页面时打开直播间 |
| catalog | 返回全部项目、别名、默认手法、选项和可采耳道具 |
| observe | 读取当前页面状态、动作进度、revision 和最近一条点播 |
| perform | 参数为 score 对象、append 和 play。后两项默认 false 和 true |
| wait_for_cue | 提供上次看到的 revision。队列剩余时间小于 seconds、点播或控制版本变化、暂停或断开时返回。timeout 上限 45 秒 |
| listen | 读取当前页面最近 0.25 至 6 秒的双耳合成声，返回状态与 WAV 音频块 |
| mix | 调整体感参数、自动模式的手法或定时 |
| transport | 传入 action，支持 play、pause、stop、auto 和 touch |
| render_take | 无需浏览器即可将 score 写成新的 WAV。MCP 每次上限 10 分钟，长节目用 CLI |

读到听众点播后，按 `request.id` 判断是否已经处理。点播保存于服务内存，只保留最近一条。点播不会在后台自发调用模型。模型可以在当前一段播放时提前准备后续节目，或者用 `append:false` 打断。暂停、定时和手动接管以用户当前操作为准。

## 两只手和一条尾巴

```json
{
  "title": "耳边的潮水",
  "fadeOut": 2,
  "end": "pause",
  "steps": [
    {
      "seconds": 9,
      "label": "右侧摇水，左侧轻扫",
      "left": {"tool": "化妆刷", "motion": "sweep", "cycles": 3, "pressure": 0.48},
      "right": {"tool": "tofu", "motion": "shake", "cycles": 21, "distance": 35}
    },
    {"seconds": 0.6},
    {
      "seconds": 8,
      "left": {"tool": "swab", "zone": "canal", "depth": 0.4, "cycles": 5}
    },
    {"seconds": 1.5, "turn": "away"},
    {
      "seconds": 8,
      "tail": {"side": "right", "motion": "circle", "cycles": 2, "pressure": 0.67}
    }
  ]
}
```

- 每份 score 有 1 至 256 个 steps。每段 0.25 至 180 秒，省略某侧使其休息，两手和尾鳍都省略就留白。左右始终按听众的耳机声道定义。鲸尾用单独的 `tail` 轨道指定 `side`。转身扫尾时双手放在腿上，旧谱中同段写入的手部道具也会休息。若想穿插手部演奏，分成单独段落，在转回正面后再启用。
- end 可为 pause、rest 或 auto。分别表示自然结束后暂停、保持音频会话静音等待续写、交还本地演奏。fadeOut 是队列末端渐弱的秒数。连续主持时提前追加，最后一段再淡出。
- pressure 在 0 到 1 之间。cycles 是每段动作次数，phase 是一个周期内的起始偏移。常用耳部动作为 sweep、circle、tap、press、hold。x 为朝外的相对位置，y 为高低，dx、dy 是行程，均为 −1 到 1。angle 调握柄倾角，18 至 52 度。
- 采耳时 zone 可选 roam、rim、bowl、canal，对应巡游、耳廓、耳窝和耳道。只有 canal 使用 depth，0 到 1 表示该道具相对于虚拟行程上限的探入量。棉签行程最长，其余由模型尺寸约束。可用道具见 catalog。
- 自由空间手法按道具区分。shake 摇动，squeeze 挤压，swirl 绕转，pour 倾倒，peel 剥离，extend 伸缩，riffle 拨牌，stir 搅拌，crush 揉捏，scrape 刮擦，pierce 戳刺，rub 搓手。rake 拨一束木片，pinch 捏单根麦秆，twist 拧一把麦秆。distance 可在 −100 至 100 毫米内偏移声源的远近。

## 控制节奏、切换和声场

[《今夜有鲸》完整动作谱](../examples/whale-night.json) 和 [回眸与鲸尾](../examples/shoulder-turn.json) 可直接用于 `perform`、`render` 或节目单。点击节目单里的章节选择器可以从一章起播到结尾。命令行用 `node whale.mjs check examples/whale-night.json` 校验。

- 单轨的 `timing` 在时长上等间隔指定相对速度，含 2 到 16 个 0.2 至 2 的数值。搭配 `cycles`，速度积分会归一化，整段的动作次数保持不变。超过每秒 5 圈的局部速度会被拒绝。
- 单段的 `ease` 控制接入动作的过渡时长，范围 0.1 到 3 秒，上限为本段的 26%。经过区域映射的目标、悬空物体位置和握力均参与过渡。换向时容器里的液体仍然受惯性影响。
- `mix` 只作用在当前段。可指定 `wet`、`spread`（0 到 1），`gainDb`（−24 到 6）和 `ramp`（0 到 15 秒，接近目标值的时间）。省略参数会跟随播放器。听众的音量和静音开关始终优先。
- 独立的 `turn` 段落让大肥鱼转身或转回，值为 `away` 或 `home`。这时不填写手和鲸尾。建议留 1.3 到 1.6 秒，房间余音会自然收束。
- 口腔音可选 `mouth/circle`（轻弹舌）和 `mouth/patter`（连弹舌）。亲亲可选 `kiss/press`（轻吻）和 `kiss/peck`（双吻）。一段里指定一侧。双吻的一个动作周期内有两次唇缘释放，切换耳侧时留出横移时间。
- `observe` 和 `node whale.mjs status` 的 `state.model` 提供累计立体声采样帧数、动力学步数、正在生效的混响与宽度。每路包含空间处理前的 RMS、摩擦力、估算滑动功率、撞击和水袋激励。静音时源头依然可以有电平，实际输出则回到静音。

```json
{
  "title": "从近到远",
  "steps": [
    {
      "label": "水袋从右方靠近",
      "seconds": 9,
      "right": { "tool": "tofu", "motion": "shake", "cycles": 20, "timing": [0.7, 1.2, 1, 0.6], "distance": 21 },
      "ease": 0.75,
      "mix": { "wet": 0.12, "spread": 0.93, "ramp": 1.6 }
    },
    { "seconds": 1.5, "turn": "away" },
    { "seconds": 15, "tail": { "side": "left", "cycles": 4, "pressure": 0.58 }, "mix": { "wet": 0.24 } },
    { "seconds": 1.5, "turn": "home" }
  ],
  "end": "pause"
}
```

## 共用一件道具

用 `node whale.mjs list` 或 MCP 的 `catalog` 查看每项的 `paired`。左右轨选择同一件道具和相同的配合手法，就会共用一个物体。通常让两边的 cycles 和 phase 相同，靠双手的相对位移驱动声音。伸缩管整体移动时不会平白触发折纹。节目可以在不同段落改变物品、速度、力度或轨迹。

| 手法 | 道具 |
| --- | --- |
| peel、extend | 宽胶带、伸缩管或黏胶 |
| riffle、rake | 卡牌、雪糕棍 |
| scrape、pierce | 松塔和刮刮板、海绵针 |
| pinch、twist | 单根和成束麦秆 |
| stir、pour、rub | 木头汤、跳跳糖、搓手 |

麦杆默认捏单根，使用 `motion:"circle"` 可切换到采耳。每只手也可以拿不同道具。两条手轨都使用口腔音时，只有一个发声点，会先退开再换边。精确安排口部靠近哪一侧时，只给对应一条轨写入口腔音。distance 使用负值可以退远，正向位移在耳廓处受限。例子见[靠近一点](../examples/close.json)和[手心到耳畔](../examples/study.json)。

```powershell
node whale.mjs cue both tube 9 4 .68 --motion extend
node whale.mjs cue both straw 8 5 .7 --motion twist --append
node whale.mjs cue left kiss 6 9 .62 --distance -8 --append
node whale.mjs check examples/study.json
```

## 自由路径

接触路径的每个点为 `[周期内时间, 向耳廓外侧, 向上, 压力]`。时间从 0 严格递增到 1，坐标和压力为 −1 到 1。负压表示抬手。默认使用保形三次插值，curve 也可以设为 linear。示例见 [月潮](../examples/tide.json)。

```json
{"seconds": 5, "left": {"tool":"brush", "path":[[0,0.2,0.7,-0.3],[0.3,0.6,0.2,0.8],[0.71,0.4,-0.7,0.64],[1,0.2,0.7,-0.3]]}}
```

悬空路径的每个点为 `[周期内时间, 向外毫米, 高度毫米, 朝听众毫米, 握力]`。声源坐标原点为人头麦中心。向外范围 19 到 218，高度 −66 到 100，朝听众 −91 到 115，握力 0 到 1。系统会为麦克风外壳和桌面留出空间。超出手臂可达范围时，以实际握点为准。双手共用物体时还会约束两手间距和前后落差。给出 path3d 时，输入点控制手的具体位置。要持续摇动，请写入交替换向的点，或省略 path3d，直接指定 shake 与 cycles。示例见 [水豆腐](../examples/water.json)。

## 反馈和边界

- observe 中的 `worldMm` 为现场三维坐标，x 正方向是画面右侧，y 向上，z 向听众。`mm` 为贴耳触点的局部坐标。空中动作优先看 worldMm、motionEnergy 和 squeeze。采耳看 zone、insertionMm、forceN 和 mmPerSecond。
- `mouth` 提供口部当前侧、三维坐标、估算间距 gapMm 和开合量。take、frame、progress 表示当前动作片段、姿势帧编号和片段相位。双手手法可以看 paired、stroke 和 relativeMmPerSecond，水瓶看 tiltDegrees 和 flow。口部的 pressure 是相对量。
- `levelsDb` 是双耳短时电平估计。回听对象由本机音频处理器内部保留，未使用麦克风。系统不会向任何模型供应商发送音频，主持的模型显式调用 listen 时才会收到音频块。
- mix 的 volume、force、wet、spread、insertion 均为 0 到 1，muted 为布尔值。timer 是实际播放秒数，0 取消。传 tool 会接回本地道具，tempo、cycle、focus 和 technique 作用于本地模式。要改变已经排好的道具或轨迹，请发送新谱。
- 主持控制与回听仅限 127.0.0.1。局域网和 Tailscale 的播放器独立运行，不参与控制权切换。本机网页通过 WebSocket 交换状态，CLI 和 MCP 使用本机临时会话凭据。不要分享 .local 目录。多页时，正在播放的页面持有控制权。
