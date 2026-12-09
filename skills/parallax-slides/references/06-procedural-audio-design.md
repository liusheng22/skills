# 06 · 事件驱动的程序化配乐

## 在分镜里写出声音的变化

为这部作品写一个能认出的音乐动机，定下首次出现、发生变化、静下去或回收的位置。先想观众在每个时刻听到了什么新信息，再配节奏、音色与声部。物件声音锁定可见动作，音乐可以在画面变化前建立期待，也可以在落点之后让余音结束。用户选择无声时，以画面节奏表达这些关系。

## 先为可见动作编排声响

一个声响对应一个可追踪的对象与一次事件。`select` 可代表选择或锁定，`layerCross` 代表进出层，`contact` 和 `detach` 代表接触与脱离。记录事件的对象 ID 和实际时间，用事件首次越过阈值的帧触发。音量、位置、音色可以读接触点、速度或材料。

用当前镜头速度调节乐句的密度和滤波。静镜头的发音和快速掠过均有范围，避免速度微小变化造成音量抖动。把场景声桥的时间落到可见动作上，例如物件进场前的环境声、交接之后能听见的旧材料余尾。v5 的暂停、回看与逐帧定位会进入静默。按自然正向播放验证实际发音，并在跳转后验证旧排程已经释放。

浏览器以首次可信交互激活 AudioContext。启动可预排第一段乐谱，保留 M 静音键。观察者听完片后应能认出与主母题对应的音乐段落与可见触点。分别采样活跃、静默和静音窗口，记录波形、RMS、峰值和实际事件时差。审听响度、噪声、余音和接缝，发声调度应在视觉事件的一帧内。 [05 · 运行时审片](05-presenter-ux-and-dailies-qa.md)

## v5 乐谱与帧事件接口

- `score` 或 `audio.setScene(score, { delayMs })` 接收 `bpm`、`phrases` 和可选的 `motion`。用 `{ everyBeats, offset, play(step, when) }` 写乐句。加上 `motion: { notes, voice, strength }` 并令作者帧返回 `speed`（`0–1`），即可把速度映射到实时滤波和发音密度。
- 已知触点可声明成 `events: [{ at, id, type, sound, strength, pan, pitch }]`，其中 `at` 为秒。运行时允许为可预测事件预排起音。由交互或物理求值决定的触点，在发生帧返回 `events`，使用唯一 ID 让一次接触只响一次。
- 作者帧可返回 `scoreSilent: true`，让配乐、环境声和它们的混响静下来，同时保留物件拟音的预排与触发。需要作品整体无声时返回 `silent: true`。
- 用 `audio.metrics()` 查看混音与拟音的 `rms`、`peak`、事件时间和速度声部状态。区分视觉时刻与音频输出时钟估计。声道延迟、扬声器和房间仍需在实际播放环境审听。 [速度配乐与越层事件示例](../examples/copper.html)

## 配器、推进与回响

音乐段落由作品决定。主导动机可以是一组短音程、一句节奏或一次变化的音色。调式与音区跟随题材，结尾可保留一处观众能认出的标记。下表给出三种可用的编排职责。

| 音乐阶段 | 配器与速度参考 | 引入与回收 |
| --- | --- | --- |
| I · 铺陈 | `60–72 BPM`，钢琴或稀疏拨弦，留句间气口 | 定好主音、关键音程，给前景物件第一次动作留听觉空间 |
| II · 推进与高潮 | `76–108 BPM`，大提琴音区与拨弦带动，木琴强调关键齿合或节奏。峰值可加弦乐群与一次低频冲击 | 通过移调、倒影、缩短时值或改变重音回用动机。在最重要的可见冻结点留一段有边界的戏剧静默 |
| III · 回响 | `56–66 BPM`，稀疏高音钢琴、开放五度或轻弦乐 | 放下密集打击，改用独奏或延长间隔回收开头的节奏和音程 |

BPM、和声密度、音区和声部数量跟随题材。拟音与音乐可共享节奏，但要能指出画面上产生拟音的那一击。短促的电子提示音不足以承担铺陈、推进和回响。

## v4 兼容 · 六声部与短句调度

启动时保持 `muted = false`，在 `window.ready = true` 前调用 `audio.setScene(scenes[0].score)` 预装 `pendingScore`。鼠标或触摸的可信交互、演讲键触发 `audio.unlock(event)`。主题随 AudioContext 解锁，黑屏与画面停留可以有自己的音乐段落。`M` 保留静音切换，确定性定位保持静默。

| API | 声音与可调参数 |
| --- | --- |
| `piano(note,{vel,dur,pan,when})` | 毡槌感的键击、分音与衰减，适合留下主题辨识度 |
| `bass(note,{dur,gain,pan,when})` | 弓弦音头、轻颤音与低音根基 |
| `strings(notes,{atk,hold,rel,gain,brightness,when})` / `swells` | 低通扫频的弦乐群，完整起音、保持、释放与有限停止时间 |
| `pluck(note,{gain,pan,decay,bright,when})` | Karplus–Strong 拨弦，适合重复脉冲与对答 |
| `marimba(note,{gain,pan,when})` | 短促敲击与较快衰减的分音 |
| `boom(gain,when)` | 有限时长的低频冲击，用于在画面产生峰值时落点 |

`audio.noteToFreq()` 支持 `'D4'`、`'F#3'`、`'Bb1'`、数字 MIDI `0–127`、大于 `127` 的数字 Hz，或 `'110 Hz'` 这类明确指定频率的字符串。乐句使用 `phrases: [{ everyBeats, offset, play(step, when) }]`，`offset` 与 `everyBeats` 以音乐拍为单位，`when` 是 AudioContext 的秒时标。遇到空音符时跳过发音，构成休止。作曲使用这条时钟，物理动作使用画面实秒。

```js
const motif = ['D4', null, 'G#4', 'A4', 'E5', null];
const openingScore = {
  bpm: 66,
  air: .045,
  airFreq: 430,
  airQ: .9,
  phrases: [{
    everyBeats: 1,
    offset: 0,
    play(step, when) {
      const note = motif[step % motif.length];
      if (note) audio.piano(note, { vel: .62, dur: 2.7, when });
    }
  }]
};
```

### J-Cut 预入与 L-Cut 留尾

`audio.setScene({ bpm, air, airFreq, airQ, onEnter, phrases }, { delayMs })` 切换声场与乐句。`onEnter(schedule,now)` 在新的音频入场时间到达时回调。`delayMs` 用毫秒。

- **L-Cut。** 页面发动视觉转场时停止产生旧乐句的新音，撤销尚未开始的旧声部和待执行的幕内定时器。已发音的钢琴、弦乐释放与厅堂混响继续自然消退。
- **J-Cut。** 视觉切换开始时，环境声向新幕参数平滑过渡。主题可用 `delayMs: Math.round(dur * 350)` 在转场实秒的约 35% 处预入。按转场触点校准延迟。直接 `jump()` 时用零延迟切换乐谱，保留引擎短调度预量。
- `audio.schedule(ms,fn)` 服务当前幕的小回声和短序列，随 `setScene()` 换幕清理。帧锁拟音采用场景节拍或转场进度钩子。

### 帧锁物理拟音与同步静默

幕内在 `scene.update(st)` 中用 `st.cue(id,beat,seconds,fn)`，跨幕用 `audio.registerTransitionSound(name,({dur,reverse,pan,schedule,cue,foley}) => …)`。其中注册回调的 `schedule(ms,fn)` 将事件加入转场时间轴，`cue(frac,sound,opts)` 接收 `0–1` 进度，反向播放由引擎反排进度。与注册转场一样，拟音名要对应真实发生的事件。可用音色有 `key`、`tear`、`fold`、`wash`、`flap`、`slam`、`chime`。

```js
// 在作品中把拍号、秒数和视觉接触同时调到对应位置。
function update(st) {
  st.cue('paper-contact', 1, .48, () => audio.foley('key', { gain: .06 }));
}

audio.registerTransitionSound('my-paper-seam', ({ cue }) => {
  cue(.42, 'tear', { gain: .15 });
});
```

逐帧标出首次裂开、折翼接触、浪峰撞击、翻片过轴或压印落点。听到响声时画面里必须发生相应动作。需要戏剧静默时，用同一个幕、拍、实秒窗口约束视觉和发音，停掉新的乐句与拟音，提前预留混响衰减。复拍正向、逆向、快速推进和停讲，核对旧幕的定时器有没有误入静默窗。 [04 · 七套转场的可见触点](04-tactile-surfaces-and-sound.md)

### 响度、空间与零底噪

引擎将干声与厅堂卷积混响送入主混音，经 `DynamicsCompressorNode` 与 `AnalyserNode` 输出。`audio.metrics()` 返回 `{ rms, peak, muted, hasPhraseScore }`。可信交互后采集真实活跃乐句、高潮瞬间、环境底和静默段。活跃乐句可用 `rms ≈ 0.015–0.14`、`peak < 0.92` 作为听感调校范围。静音后检查 `0.001` 以下，同时实听有无削波、底噪和硬切。阈值是调校参考，片中静默段应比活跃乐句安静。 [05 · 宿主审片](05-presenter-ux-and-dailies-qa.md)

环境声从轻量随机游走噪声和带通滤波出发。安静场景允许 `air = 0`，自然环境可从 `0.04–0.16` 试起，再按题材选择 `airFreq` 和 `airQ`。每个 `createOscillator()` 必须有有限的 `.stop()` 并在结束时断开连接。禁止无限正弦振荡器、循环正弦叠加缓冲及用恒定嗡鸣填充留白。
