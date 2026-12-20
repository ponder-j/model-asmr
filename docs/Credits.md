# 数据、视觉素材与动作参考

## 数值数据

- Hark Braren 与 Janina Fels，RWTH Aachen University，2020 年。[A High-Resolution Head-Related Transfer Function Data Set and 3D-Scan of KEMAR](https://publications.rwth-aachen.de/record/807373)，DOI 10.18154/RWTH-2020-11307。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本项目从人工头扫描中取出一侧耳廓，转换局部坐标、平滑、烘焙遮蔽与接触高度，另一侧镜像使用。派生文件为 pinna.bin 和 contact.bin。
- Johannes M. Arend，TH Köln Audio Group。[Neumann KU100 近场 HRIR](https://audiogroup.web.th-koeln.de/ku100nfhrir.html) 的 [SOFA 文件](https://sofacoustics.org/data/database/thk/) HRIR_CIRC360_NF025、HRIR_L2702_NF050。源文件元数据标注 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)，[作者发表的说明](https://audiogroup.web.th-koeln.de/FILES/Arend_TMT2016.pdf) 同时列出 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。本项目对数据做了插值、归一化、相位与时延分离和截短量化。派生表 ku100.bin 按 CC BY-SA 4.0 提供。
- 接触激励和模态合成的设计思路参考 [FoleyAutomatic](https://www.cs.mcgill.ca/~kry/pubs/foleyautomatic/foleyautomatic.pdf)。双耳麦克风形式参考双侧带人工耳廓的 [Free Space](https://3diosound.com/collections/fs-series-microphones/products/free-space-binaural-microphone)。项目内的鲸鱼面板、指示灯、触发参数和手势均按本项目制作，未使用厂商标识。

## 声音参考与画面

[参考记录](References.md)仅列出来源、听感和测量。角色设定图与视觉素材未随仓库提供。动画结合辅助绘制、MiniMax H3 和 Three.js，音频由公开的数值模型与动作谱合成。手的立体曲面由代码构造，掌弓和指节关系参考了[手部解剖示意](https://anatomy4sculptors.com/blog/hand-anatomy-for-artists/)。其他署名见 [NOTICE.txt](../public/NOTICE.txt)。
