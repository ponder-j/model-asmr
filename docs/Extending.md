# 动作、接触、声音和画面的对应关系

> 公开复算版包含完整音频引擎和实验室。文中直播间画面、实时控制和美术相关步骤适用于另备美术资产的完整版本。

## 实时链路

`Studio` 在 48 kHz 下渲染音频，每 32 个样本更新一次动力学，约每秒 1,500 次。自动手势、手动输入和动作谱共用 [Hand](../src/engine/gesture.ts) 和 [Fin](../src/engine/fin.ts)。声源经各自的双耳滤波器汇合，经过短房间反射、立体声联动限峰、音量与渐弱处理。屏幕只消费状态快照。导出 WAV 调用同一个求解器，画面卡顿不会改变渲染音频所用的物理时间。

### 以麦克风为接触面的动作

[耳廓处理脚本](../tools/bake_ear.py) 对扫描网格做裁切、坐标变换、轻度平滑和环境遮蔽计算。以 1 mm 的网格采样外侧表面，对 6 种探头半径计算球形接触包络。运行时使用双线性插值在局部 u、v 坐标查询表面高度。u 向耳廓外侧，v 朝上，w 沿安装面法向。

手柄通过弹簧和阻尼带动带质量的探头。穿入接触包络后产生单向非线性弹力和与相对法向速度有关的耗散力。切向有两轴黏滞滑动状态，随滑动距离逐步释放。摩擦功率、表面纹理的移动速度、刷毛回弹和碰撞冲量分别驱动 [Exciter](../src/engine/exciter.ts) 里的纹理、纤维噪声和阻尼振动模态。手抬起后，已经被激发的模态自然衰减。

采耳位置会重新映射路径，并改变摩擦面积和声学路径。耳道用 [EarCavity](../src/engine/cavity.ts) 的有损短延迟线、负反射、遮挡滤波和低频传导近似。深度表示模型内的相对行程。耳道没有使用真人个体扫描，模型的行程和材料系数不能解释为人体上的测量结果或操作建议。

### 可在空气中独立发声的动作

[AirMotion](../src/engine/air.ts) 追踪握点的三维轨迹、速度、握力和容器内部质量的相对位移与速度。水袋、沙包和瓶子可以在接触力为零时发声。停止后内部物质仍会继续运动。水豆腐的 [WaterBag](../src/engine/water.ts) 使用软膜低频模态、液体冲击、不同半径的短寿命气泡和湍流。摇动主要由手换向和撞壁激发，挤压主要由握力变化激发。选“贴麦”会回到耳廓接触求解。

[Particles](../src/engine/particles.ts) 有固定上限的瞬态振子组。松塔、沟槽、伸缩管使用空间行程触发，纸球和胶带随折痕或张力阈值触发，木珠和沙粒随容器运动产生小碰撞。口腔类用释压、气流与湿润界面等方式合成，听感为拟音，不含真人录音、语音克隆或台词。

### 相对行程与声源

- [Reach](../src/engine/reach.ts) 在手部积分前约束双指或外部轨迹。两只手共同握持一件物体时，[Link](../src/engine/link.ts) 计算行程、相对速度和辐射位置。改用具时在 `sharedGrip` 和 `cadence` 注册配合方式与建议节拍。
- [Surface](../src/engine/surface.ts) 根据滑动功、材料伸缩和局部接触变化激发毛束、掌纹、泡孔及布袋。[Column](../src/engine/column.ts) 根据流经瓶颈的体积激发气泡。[Bowl](../src/engine/bowl.ts) 处理 19 颗木珠、勺头与碗壁的碰撞，珠子约束在浅液面的切平面上。[Candy](../src/engine/candy.ts) 跟踪颗粒下落、湿润和延迟破裂。
- [Mouth](../src/engine/mouth.ts) 在两耳间移动唯一的口部声源。弹舌与轻吻的目标高度下限是 45.2 mm，麦克风外沿最高为 36 mm。画面使用这条轨迹，耳廓摩擦力为零。气流激励主要跟随唇舌释压脉冲，闭合与停顿时降低直达气流。[Oral](../src/engine/oral.ts) 根据接近程度、唇部释压、气流和薄膜破裂合成非语言口腔声。[Approach](../src/engine/approach.ts) 在左右靠近、左右抬头与换边五条动作片段间切换，逐帧测得的嘴部位置用于定位发声点。画面和待机使用同一个固定曲面，网格不随贴麦距离变形。本仓库只提供声源定位和帧序列代码。

### 双耳和显示

- [bake_hrtf.py](../tools/bake_hrtf.py) 用 25 cm 水平面和 50 cm 球面数据建表。经对数幅度插值、最小相位重建与到时估计，得到 72 个方位、19 个高度、每耳 64 个系数与分数延时。运行时 [space.ts](../src/engine/space.ts) 插值并平滑方向变化，贴耳的更近距离采用有限声源半径与结构传声近似。
- [stage](../src/stage) 统一使用毫米坐标。大肥鱼正面、侧面和回身为分层插画与立体曲面。掌、腕和袖口绑定到同一段，衣袖沿肩肘腕曲线生成。尾鳍网格按绘制的截面轮廓生成，位置、弯曲和回弹来自尾部专用运动轨道。转身期间使用双手垂落的背面坐姿，手持道具和手部激励同时休息。旧动作谱可继续读取，鲸尾优先于同一次动作中的手部轨。
- 属于降阶实时模型。未求解完整的声波传播、流体方程、柔性人体组织和全身骨骼。极端拖动或非正面观察时可能出现局部遮挡偏差。

[声学观察](../src/scope.ts) 在最终立体声输出处分出独立左右声道，使用两个 4096 点分析器读取实时数据。波形按像素内最大和最小值绘制，RMS 窗口约 85 毫秒，频率轴为 50 Hz 至 12.8 kHz 的对数刻度。声谱图按音频时钟保存约 6 秒，隐藏后断开分析分支。动作数据来自物理快照。显示刷新不会反馈到音频力学。

### 可核对的合成过程

[SourceMeter](../src/engine/trace.ts) 在三路单声源进入空间滤波器前，分别积累每 1024 个样本的 RMS，受力、滑动功率和撞击保留该时间窗内的峰值。滑动功率按摩擦力乘滑动速度估计，N × mm/s 对应 mW。原有左右通道的图显示最终电平。响度、插入和张力等数值的具体含义见 [observation](../src/engine/observations.ts)。

[同轨试听](../src/engine/experiment.ts) 在独立线程中求解两次相同的敲击。改变的只有声学模态组和相对阻尼。工作台逐一比较力与碰撞采样、左右声道的浮点输出。固定种子可重复计算。导出的 JSON 只包含参数和计数，执行 `node tools/replay-experiment.mjs "文件路径"` 可重新计算。试听单独连接扬声器，暂时压低演奏监听，不混入录音或 CLI 回听。它能演示模型的因果关系，单凭频谱不能证明声音的出处。

[手臂](../src/stage/arm.ts) 在双骨约束下选择肘部位置。抬手时，肩关节沿锁骨上提并向前移动。以这个移动的关节为起点，在 176 mm 上臂和 148 mm 前臂的约束下求解肘部，桌面对肘关节的摆角施加下限。[上臂网格](../src/stage/humerus.ts) 从肩头连续延伸到肘尖，泡泡袖、双层褶边与三维金饰都由同一根骨骼带动，躯干底图不保留原来的固定袖子。前臂使用跟随肘部的截面和袖料纹理。环握软物和捏持杆件分别绑定画稿。捂耳和搓手共用[连续的手指、掌面和腕部网格](../src/stage/hand-surface.ts)。捂耳时，以耳廓为目标，按实际接触力弯曲四根长指和拇指。搓手时，[两只手](../src/stage/rub.ts)共用一个滑动平面。沿平面的相对位移和 [Link](../src/engine/link.ts) 计算相对速度使用同一个有符号行程。拇指的掌指关节和指间关节独立运动，轻搓时向食指收拢。四根长指分别绕各自的掌指关节、近侧和远侧指间关节弯曲，指垫被限制在接触面外侧。腕部旋转分布在手掌下缘到袖口之间。袖口只给衣料上色。网格测试会在两处高度切过指蹼上方，分别检查五个独立的指端及其指链编号。转身抬臂时，使用独立的背面遮挡层。摄像机在等比画幅中平移和调整视野，保持头部各点的原始投影比例。

## 新增一种道具

1. 在 [catalog.ts](../src/engine/catalog.ts) 的 catalog 末尾增加一项。保留旧 ID 和顺序，可以复用现有外观、动力学基型和激发机制。例如下面的条目复用雪绒球网格和接触面，降低速度、刚度和高频。

```ts
item('silk-puff','丝绒扑','轻扫','轻轻掠过外缘',0,'felt',0xd3c5ff,{
  visual:'snow', tempo:.8, k:.019, air:2260, grain:.061, rub:1.2,
  stem:61, aliases:['绒扑']
})
```

2. `basis` 依次为大刷、羽毛、棉签、泡棉、木器和玻璃六种接触包络。可重写 mass、k、damping、mu、press、grain、rate、air、rub、strike、tuning、decay、tone、density、gain 和 trim。先用现有的半径。若新增半径，要一并重建接触图。
3. 在 uses 中为新 ID 列出允许的手法，第一个是默认动作。新采耳工具同时填写 earTools 和 depthLimit。若需要全新的动作，在 motions 登记中文名，并在 AirMotion 或 Hand 里实现，按是否悬空更新 isAir。
4. 新造型在 [collection.ts](../src/stage/collection.ts) 中增加构造函数并注册到 buildTool，返回按物理状态更新网格的回调。双手公用物体可以参考 [tandem.ts](../src/stage/tandem.ts) 和 [paired.ts](../src/stage/paired.ts)。给新项目添加 `src/assets/prop-序号.webp`，序号从 0 算起。没有独立图标时沿用基型图标。
5. 菜单搜索、CLI、MCP 枚举和自动切换从清单读取。添加道具后运行 `npm test`、`npm run test:fit` 和 `npm run test:studio`。重启本机控制服务和 MCP 进程，让会话读到新清单。

[PoseBank](../src/stage/pose-bank.ts) 从独立的帧包提前解码将要显示的动作。插画端点负责近景口型，角色表面的着色器对运动帧做绿幕合成。完成解码后至多保留 12 张过渡纹理。实时录制与视频导出都按音频时钟选帧。视频导出会等到相应帧就绪，实时浏览器在高负载下可能跳帧。

## 手法复测

每个项目的 `options` 定义可选手法，`trimDb` 按道具和手法分别校准增益。默认物理参数下的音色、响度和旧版对照见[逐项参考](References.md)。使用新的目录导出试听文件，避免覆盖上次的输出。

```powershell
node tools/bank.mjs .local/probes 16
.local/venv/Scripts/python.exe tools/levels.py .local/probes
node tools/audition.mjs .local/probes takes/新试听
```

制作带旧版切换的对照页时，还需要留存旧版默认动作的 48 kHz 双声道浮点文件。以下命令只适合重建当前这套 38 项对照。传 `--local` 将量测结果留在本次试听的工作目录，保留早期的 `docs/measurements.json`。增加新道具后应先在 `docs/references.json` 补齐来源与评注。实时播放器无需此步骤。

```powershell
.local/venv/Scripts/python.exe tools/review.py .local/probes .local/fit/baseline takes/新试听 --local
node tools/report.mjs .local/probes takes/新试听
```

`tests/fit.mjs` 对默认和极限拖动轨迹做投影、腕角、骨长、桌面余量与贴麦定位检查。它抽样部分动作时刻及窗口尺寸，不能替代所有自由轨迹上的人工审看。

## 复现与校准

日常开发只需 Node.js。仓库已经包含运行时贴图和数值表。需要重新制作时才使用下面的命令。

```powershell
npm run bake-art
uv venv .local/venv
uv pip install --python .local/venv/Scripts/python.exe numpy scipy h5py trimesh networkx embreex rtree soundfile pyloudnorm
.local/venv/Scripts/python.exe tools/bake_ear.py
.local/venv/Scripts/python.exe tools/bake_hrtf.py
node tools/render.mjs 30
.local/venv/Scripts/python.exe tools/analyse.py (0..37 | ForEach-Object {".local/$_.raw"})
npm run build
```

两份 Python 预处理脚本只在缺少原始数值文件时从公开数据源取回相应的 STL 和 SOFA。校准时优先比较相同力度下的响度、短时峰值、频带占比、停手后的衰减和左右耳差异。自动场景和用户自定义动作的响度会不同。
