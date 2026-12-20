import { Radio, ChevronLeft, FlaskConical, AudioLines, ListMusic, Check, Grid2x2, Search, ChevronRight, Circle, CircleHelp, Ear, EyeOff, Hand, Headphones, Maximize, MessageCircle, Minimize, MoonStar, MousePointer2, Pause, Play, RotateCcw, SendHorizontal, Settings2, SkipBack, SkipForward, Sparkles, Square, Timer, Volume1, Volume2, VolumeX, X, Zap, createElement } from 'lucide'
import { materials } from './engine/models.ts'
import { catalog, TAIL } from './engine/catalog.ts'
import logo from '/whale.svg?url'

const icons={Radio,ChevronLeft,FlaskConical,AudioLines,ListMusic,Check,Grid2x2,Search,ChevronRight,Circle,CircleHelp,Ear,EyeOff,Hand,Headphones,Maximize,MessageCircle,Minimize,MoonStar,MousePointer2,Pause,Play,RotateCcw,SendHorizontal,Settings2,SkipBack,SkipForward,Sparkles,Square,Timer,Volume1,Volume2,VolumeX,X,Zap}
export function icon(key:keyof typeof icons) {return createElement(icons[key]).outerHTML}
const images=import.meta.glob('./assets/prop-*.webp',{ eager:true, import:'default', query:'?url' }) as Record<string,string>
export const propIcon=(index:number)=>images['./assets/prop-'+index+'.webp']??images['./assets/prop-'+catalog[index].basis+'.webp']
export const quickSlots=[0,1,2,3,4,TAIL]
const groups=['全部',...new Set(catalog.map(c=>c.group))]
const slider=(id:string,label:string,min:number,max:number,step:number)=>`
<label class="adjust" for="${id}"><span>${label}</span><output id="${id}-value"></output></label>
<input type="range" id="${id}" min="${min}" max="${max}" step="${step}">`
const tile=(id:string,ic:string,label:string)=>`<button id="${id}" class="round" aria-label="${label}" title="${label}">${ic}</button>`
const close=`<button class="close" aria-label="关闭">${icon('X')}</button>`
export const template=`
<div id="preparing" role="status"><img src="${logo}" alt="">正在布置助眠室</div>
<div class="vignette"></div>
<header>
  <div class="masthead">
    <div class="brand"><img src="${logo}" alt=""><span>鲸眠</span><b>ASMR</b></div>
    <div class="room-label"><i></i>大肥鱼的助眠室</div>
  </div>
  <nav class="actions" aria-label="直播间工具">
    <button class="round withtext" id="timer" title="睡眠定时" aria-label="睡眠定时">${icon('MoonStar')}<span id="time-label">定时</span></button>
    ${tile('programs',icon('ListMusic'),'演奏节目')}
    ${tile('analyze',icon('AudioLines'),'声学观察')}
    ${tile('settings',icon('Settings2'),'声音设置')}
    ${tile('fullscreen',icon('Maximize'),'全屏')}
  </nav>
</header>

<aside id="scope" aria-label="声学观察" hidden>
  <div class="scope-top">
    <button id="scope-back" aria-label="返回频谱" hidden>${icon('ChevronLeft')}</button>
    <b id="scope-title">声学观察</b>
    <span id="scope-state">待播放</span>
    <button id="fold-scope" aria-label="收起声学观察" title="收起声学观察">${icon('X')}</button>
  </div>
  <div class="stereo" title="实际输出波形和均方根电平，满刻度为 0 dBFS">
    ${['L','R'].map((side,i)=>`<div><div class="ear-level"><b>${side} ${i?'右耳':'左耳'}</b><span id="meter-${i}">−∞</span></div>
      <canvas id="osc-${i}" aria-label="${i?'右':'左'}耳输出波形"></canvas></div>`).join('')}
  </div>
  <div class="plot">
    <div class="plot-title"><div role="group" aria-label="分析视图">
      <button id="plot-line" aria-pressed="true">频谱</button>
      <button id="plot-history" aria-pressed="false">声谱图</button>
    </div><span>RMS · dBFS</span></div>
    <canvas id="spectrum" aria-label="左右耳频谱叠加图，对数频率"></canvas>
    <div id="hz-ticks" class="ticks" aria-hidden="true"><span>50 Hz</span><span>200</span><span>800</span><span>3.2k</span><span>12.8k</span></div>
    <div id="time-ticks" class="ticks" aria-hidden="true" hidden><span>−6 秒</span><span>−3 秒</span><span>现在</span></div>
  </div>
  <div id="forces" aria-label="物理模型实时状态">
    ${[0,1,2].map(i=>`<div id="force-${i}" hidden><b></b><span></span><span></span></div>`).join('')}
  </div>
  <button id="source-open" aria-controls="source-panel" aria-expanded="false">
    ${icon('Radio')}<b>实时物理合成</b><span>声源追踪</span>${icon('ChevronRight')}
  </button>
  <div id="source-panel" hidden>
    <div class="signal-tabs" role="group" aria-label="建模音源">
      <button id="source-live" aria-pressed="true">合成过程</button>
      <button id="source-compare" aria-pressed="false">同轨试听</button>
      <button id="source-data" aria-pressed="false">数据来源</button>
    </div>
    <section id="trace-live">
      <div id="source-choices" role="group" aria-label="追踪声源">
        ${['左侧','右侧','鲸尾'].map((_,i)=>`<button id="pick-${i}" hidden></button>`).join('')}
      </div>
      <p id="source-note"></p>
      <div class="model-series">
        ${[0,1,2].map(i=>`<div><div class="signal-head"><span id="signal-key-${i}"></span><b id="signal-value-${i}"></b></div><canvas id="signal-${i}" aria-hidden="true"></canvas></div>`).join('')}
      </div>
      <div class="axis-time"><span>−4 秒</span><span>−2 秒</span><span>现在</span></div>
      <div id="source-units"></div>
      <div class="signal-head model-bus"><b>双耳输出</b><span id="source-space"></span></div>
    </section>
    <section id="trace-compare" hidden>
      <p>同一根探头轻叩两次。保持质量、轨迹和力度不变，替换共振材料或调整阻尼。</p>
      <div class="experiment-controls"><b>B 组材质</b><div class="signal-tabs"><button id="trial-wood">木质</button><button id="trial-glass">玻璃</button></div></div>
      <div class="signal-head"><label for="trial-loss">B 组阻尼</label><output id="trial-loss-value"></output></div>
      <input id="trial-loss" type="range" min="50" max="300" value="100" step="5">
      <div class="axis-time"><span>余音更长</span><span>衰减更快</span></div>
      <div id="trial-results">
        ${['A','B'].map((k,i)=>`<div class="trial-row">
          <div class="signal-head"><b id="trial-name-${i}">${k}</b><span id="trial-mode-${i}"></span><button id="trial-play-${i}" aria-label="试听 ${k} 组">${icon('Play')}试听</button></div>
          <canvas id="trial-curve-${i}" aria-label="${k} 组双声道短时电平"></canvas>
        </div>`).join('')}
      </div>
      <div id="trial-same"></div>
      <div id="trial-check" aria-live="polite"></div>
      <div class="bench-foot"><button id="trial-repeat">${icon('RotateCcw')}重算核对</button><button id="trial-save">导出实验参数</button></div>
      <small>标称主模态和衰减 60 dB 所需时间。试听期间现场继续运行，试听声不写入录音。</small>
    </section>
    <section id="trace-data" hidden>
      <h4>触发音从哪里来</h4>
      <p>实录音源读取已录好的声音片段。鲸眠把动作送进动力学模型，每 32 帧更新一次受力或内部运动，再逐样本计算振动、纹理和气流。</p>
      <div id="source-counts"><div><b id="count-motion">0</b><span>动力学步数</span></div><div><b id="count-pcm">0</b><span>双声道采样帧</span></div></div>
      <h4>哪些数据来自实测</h4>
      <p><b>KEMAR 耳廓</b>　扫描几何用于判断接触点和挤压深度。<span id="size-ear"></span></p>
      <p><b>KU100 双耳脉冲响应</b>　测得的滤波系数和到达时间，决定声音从哪个方向传来。<span id="size-hrir"></span></p>
      <h4>怎样核对</h4>
      <p>频谱只能显示音色。去「同轨试听」换材质、重算同一组参数，再比较力学输入和输出的逐帧差异。</p>
      <small>道具与口腔声使用物理近似和程序拟音。参考视频只用于听感校准。测量数据署名和复现方法随项目提供。</small>
    </section>
  </div>
</aside>

<div id="status" role="status" aria-live="polite" hidden></div>
<section id="method" aria-label="道具手法" hidden>
  <div id="moves" role="group" aria-label="动作"></div>
  <div id="zones" role="group" aria-label="采耳位置"></div>
  <label id="advance" hidden><span>探入深度</span><input type="range" id="insertion" min="0" max="100" step="1"><output id="insertion-value"></output></label>
</section>
<div id="cue" hidden>
  ${icon('AudioLines')}<div><b id="cue-title"></b><span id="cue-label"></span></div>
  <button id="cancel" aria-label="退出编排" title="退出编排">${icon('X')}</button>
</div>
<div id="hand-guide" hidden>按住耳廓轻扫或点触，松开抬手</div>

<footer>
  <div class="deck">
    <div class="tools" role="group" aria-label="选择道具">
      ${quickSlots.map((i,k)=>`<button class="tool" data-tool="${i}" data-slot="${k}" title="${materials[i].name} · ${catalog[i].hint}  ${k+1}" aria-pressed="${i===0}">
        <img src="${propIcon(i)}" alt="" draggable="false"><span>${materials[i].name}</span><i></i></button>`).join('')}
      <button id="library" class="tool" aria-label="全部道具" title="全部道具 (G)"><b>${icon('Grid2x2')}</b><span>全部</span></button>
    </div>
    <div class="bar">
      <div class="switcher" role="group" aria-label="操作模式">
        <button id="auto" aria-pressed="true">${icon('Sparkles')}自动</button>
        <button id="touch" aria-pressed="false">${icon('Hand')}手动</button>
      </div>
      <div class="transport">
        <button id="prev" class="skip" aria-label="上一个道具" title="上一个道具 (←)">${icon('SkipBack')}</button>
        <button id="play" aria-label="播放" title="播放 (空格)">${icon('Play')}</button>
        <button id="next" class="skip" aria-label="下一个道具" title="下一个道具 (→)">${icon('SkipForward')}</button>
      </div>
      <div class="volume">
        <button id="mute" title="静音 (M)" aria-label="静音">${icon('Volume2')}</button>
        <input id="volume" type="range" value="50" min="0" max="100" aria-label="音量">
        <output id="volume-value">50%</output>
      </div>
    </div>
  </div>
  <div class="aux left-aux">
    ${icon('Headphones')}<span id="clock">建议佩戴耳机</span>
  </div>
  <div class="aux right-aux">
    <button id="wish" hidden title="向主播点播" aria-label="向主播点播">${icon('MessageCircle')}<span>点播</span></button>
    <button id="record" title="录制双耳 WAV" aria-label="开始录制">${icon('Circle')}<span>录制</span></button>
    <button id="hide" title="纯享模式 (H)" aria-label="纯享模式">${icon('EyeOff')}</button>
  </div>
</footer>
<button id="reveal" hidden>显示控制</button>
<div class="sheet library" id="library-panel" role="dialog" aria-labelledby="library-title" hidden>
  <div class="sheet-top"><h2 id="library-title">全部道具 <small id="count">${materials.length}</small></h2>${close}</div>
  <label class="searchbar">${icon('Search')}<input id="search" type="search" placeholder="搜索道具或声音" autocomplete="off" aria-label="搜索道具或声音"></label>
  <div id="categories" role="group" aria-label="按声音分类">${groups.map((g,i)=>`<button data-group="${g}" aria-pressed="${!i}">${g}</button>`).join('')}</div>
  <div id="grid">${catalog.map((m,i)=>`<button data-item="${i}" title="${m.name} · ${m.hint}">
      <img loading="lazy" src="${propIcon(i)}" alt=""><span>${m.name}</span>
    </button>`).join('')}</div>
  <p id="empty" hidden>未找到道具，试试“刷”或“水”。</p>
  <p id="describe"></p>
</div>
<div class="sheet" id="programs-panel" role="dialog" aria-labelledby="programs-title" hidden>
  <div class="sheet-top"><h2 id="programs-title">演奏节目</h2>${close}</div>
  <section id="concert" aria-label="今夜有鲸">
    <div><img src="${propIcon(TAIL)}" alt=""><span><b>今夜有鲸</b><small id="concert-duration"></small></span>
      <button id="play-concert" aria-label="播放今夜有鲸">${icon('Play')}</button>
    </div>
    <select id="concert-section" aria-label="今夜有鲸起播章节"></select>
  </section>
  <div id="program-list"></div>
</div>
<div class="sheet" id="timer-panel" role="dialog" aria-labelledby="timer-title" hidden>
  <div class="sheet-top"><h2 id="timer-title">睡眠定时</h2>${close}</div>
  <p>按播放时长计时，结束前声音会渐弱。</p>
  <div class="presets">${[10,15,30,45,60,90].map(n=>`<button data-min="${n}">${n} 分钟</button>`).join('')}</div>
  <form id="custom-timer">
    <label><input id="minutes" aria-label="自定义分钟数" placeholder="自定义" type="number" min="1" max="240" step="1" required><span>分钟</span></label>
    <button class="primary" type="submit">开始定时</button>
  </form>
  <button id="timer-cancel" class="secondary" hidden>取消定时</button>
</div>
<div class="sheet" id="settings-panel" role="dialog" aria-labelledby="audio-title" hidden>
  <div class="sheet-top"><h2 id="audio-title">声音设置</h2>${close}</div>
  <label class="adjust" for="focus">自动演奏位置</label>
  <div class="focus" id="focus">
    ${['双耳','左耳','右耳','交替'].map((v,i)=>`<button data-focus="${['both','left','right','alternate'][i]}">${v}</button>`).join('')}
  </div>
  ${slider('force','接触力度',0,100,1)}
  ${slider('tempo','自动演奏速度',45,160,5)}
  ${slider('spread','双耳分离度',0,100,1)}
  ${slider('wet','房间混响',0,100,1)}
  <label class="select" for="cycle"><span>自动更换道具</span>
    <select id="cycle"><option value="0">关闭</option><option value="30">30 秒</option><option value="60">1 分钟</option><option value="180">3 分钟</option><option value="300">5 分钟</option><option value="600">10 分钟</option></select>
  </label>
  <button class="option" id="explore">${icon('MousePointer2')}<span>自由视角<small>拖动画面，近看人头麦</small></span>${icon('Check')}</button>
  <button class="option" id="still">${icon('EyeOff')}<span>减少动态效果<small>关闭视差、眨眼和光点漂动</small></span>${icon('Check')}</button>
  <div class="sheet-bottom">
    <button id="help">${icon('CircleHelp')}使用帮助</button><button id="reset">${icon('RotateCcw')}恢复默认</button>
  </div>
</div>
<div class="sheet" id="wish-panel" role="dialog" aria-labelledby="wish-title" hidden>
  <div class="sheet-top"><h2 id="wish-title">向大肥鱼点播</h2>${close}</div>
  <p id="wish-detail">消息会保留在本机。正在主持的 Codex 可以读取并接着演奏。</p>
  <form id="wish-form">
    <textarea id="message" rows="3" placeholder="想听羽毛轻扫左耳，再慢一些…" maxlength="300" required></textarea>
    <button class="primary" type="submit">${icon('SendHorizontal')}发送点播</button>
  </form>
</div>
<div class="sheet" id="help-panel" role="dialog" aria-labelledby="help-title" hidden>
  <div class="sheet-top"><h2 id="help-title">助眠室指南</h2>${close}</div>
  <p>戴好耳机，从较小音量开始。点播放让大肥鱼自动演奏，切换道具可以改变音色。</p>
  <p>手动时按住耳廓滑动，双指可以同时操作两只耳朵。棉签等采耳道具可选耳廓、耳窝和耳道，深度只用于虚拟麦克风。</p>
  <p>选水豆腐可以切换摇晃、挤压和贴麦。按住画面拖动水袋，滚轮调节远近。可在演奏节目里试听完整动作。</p>
  <p>点右上角的波形查看声学观察。蓝色为左耳，紫色为右耳。频谱显示当前声音，声谱图保留最近 6 秒，上方是高频。下方显示道具动作、接触力或位移。</p>
  <p>点「声源追踪」查看物理输入和单声源电平，或去「同轨试听」用同一记轻叩比较木质、玻璃和不同阻尼。试听期间现场继续演奏，录音只收现场。</p>
  <p>口腔音可选轻弹舌或连弹舌，亲亲可选轻吻或双吻。手动模式下按住目标耳朵让她靠近，松开后退回。</p>
  <p>录制只会保存直播间内的合成声。再次点击录制即可下载双声道 WAV，每次最多 30 分钟。</p>
  <p id="live-help"></p>
  <div class="shortcuts"><span>播放或暂停</span><kbd>空格</kbd><span>道具</span><kbd>1 – 6</kbd><span>静音</span><kbd>M</kbd><span>纯享模式</span><kbd>H</kbd><span>声学观察</span><kbd>V</kbd></div>
  <button class="secondary" id="credits">声音与模型来源</button>
</div>
<div class="sheet" id="credits-panel" role="dialog" aria-labelledby="source-title" hidden>
  <div class="sheet-top"><h2 id="source-title">声音与模型来源</h2>${close}</div>
  <p>道具接触、摩擦、碰撞和阻尼振动由模型求解。液体、纤维、气流与口腔声结合程序拟音。示范视频只用于听感校准，演奏引擎没有加载主播的触发音片段。</p>
  <p>麦克风与道具为三维模型。大肥鱼使用分层插画、关节和局部立体曲面。贴麦、转身与眨眼使用本地 MiniMax H3 动作帧。</p>
  <p>耳廓网格与接触面改编自 H. Braren、J. Fels 的 <a target="_blank" rel="noopener" href="https://publications.rwth-aachen.de/record/807373">RWTH Aachen KEMAR 扫描</a>，遵循 <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>。</p>
  <p>近场滤波表改编自 J. M. Arend 的 <a target="_blank" rel="noopener" href="https://audiogroup.web.th-koeln.de/ku100nfhrir.html">TH Köln KU100 测量</a>。经插值、相位分解与截短，改编数据按 <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> 提供。更近的贴耳声场为近似模拟。</p>
</div>`
