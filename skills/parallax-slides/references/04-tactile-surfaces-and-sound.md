# 04 · 物理转场与 GPU 纹理连续性

## 先找到可见触发物

把幕间切口安在上一幕已出现的实体或动作上。纸面受力可沿接缝撕开，流体越过玻璃可折射旧图，机械锁扣触发翻牌波次。让下一幕从这个接触点出现，并继承动向、速度或视觉锚点。没有强材料事件时沿用共享平面做 `one-take`。 [01 · 幕间连续性矩阵](01-editorial-dramaturgy-and-meta.md)

## 七套 WebGL2 物理切换与连续演化

| 转场 | 材质机制 | 五帧胶片条上要能指出的细节 |
| --- | --- | --- |
| `tear` | 按 CSS px 求值的多倍频 fBm 决定裂线，旧纸左右半片绕外侧铰点离开 | 细纤维、不规则 3–5 px 白色纸芯斜切边、内侧墨唇和落在新幕上的纸边阴影。裂口中央直接露出不透明新幕，勿用粗锯齿或半透叠影 |
| `fold` | 折翼绕折线透视翻起，折谷与折脊接受不同光向 | 翼面发生透视缩短，折谷加深，折脊短促亮起，投影随折角移动 |
| `wash` | 扫描前沿局部折射，波后由滑落水珠提供少量二次折射 | 未冲区域是旧幕，清澈区直接是新幕。前沿可见折射、微弱泡沫和高光。水珠滑落且渐消 |
| `flaps` | 网格沿空间波次绕轴翻面，上下叶受光不同 | 未翻、已翻的牌面分别直接取旧、新幕。深色中缝和金属高光只在过轴区域出现，高光包络为 `pow(clamp(sin(3.14159 * localP), 0.0, 1.0), 6.0) * 0.28` |
| `slam` | 压力前沿沿纸纹吃墨，湿墨短时挤压到字缘 | 压印落点可辨，湿墨暗边逐渐干透，终点恢复新幕字形的清晰轮廓 |
| `portal` | 两幕从同一归一化锚点做严格向内 UV 缩放 | 两个锚点先在画面上对准，缩放全程取样在 `[0,1]`，四边无条形拖影。`portalAnchor` 用底部为原点的 UV |
| `line` | 炽热扫描核心、局部光晕和衰减荧光 | 扫描缝推进后露出新幕，余辉随距离与时间衰减，小字附近高光收束 |
| `one-take` | 共用 `Plane` 对象或 `morphKey` 使对应平面延续，插值相机、姿态及空间关系 | 让观众一路追踪刻度、数据或轮廓。无匹配的平面可渐入退出，编排时为重要物体提供可见的进出依据 |

## 注册自定义转场

用 `registerTransition(name,{dur,fs,bind})` 注册，再把名称赋给目标幕的 `enterWith`。`dur` 为实秒。`fs` 是定义 `vec3 transition(vec2 uv,float t)` 的 GLSL 片段，接收场景线性颜色，返回同一空间的 RGB。模板为它提供 `oldFrame(uv)`、`newFrame(uv)`、`uTexA`、`uTexB`、`uResolution`（CSS px）、`uReverse` 和常用 GLSL 函数。包装器固定首尾为完整的 A/B，使用非有限值防线保护后期。

```js
registerTransition('register-shift', {
  dur: 1.1,
  fs: `
    uniform vec2 uAnchor;
    vec3 transition(vec2 uv, float t) {
      float lens = 1.0 - 0.24 * sin(3.14159265 * t);
      vec2 src = mix(uAnchor, uv, lens);
      return mix(oldFrame(src), newFrame(src), smoothstep(.44, .56, t));
    }
  `,
  bind(p, { scB }) {
    const anchor = scB.portalAnchor || [.5, .5];
    p.v2('uAnchor', anchor.map(n => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : .5));
  }
});
```

例子演示注册与安全采样。成品在已有对象的屏幕锚点上校准，按叙事需要替换透镜、曝光或扫描机制。`bind(p,{scA,scB,stA,stB,pNorm,aspect,reverse})` 可通过 `p.f`、`p.v2` 等传入自定义统一变量。自定参数先限制范围，离场和入场使用兼容坐标。转场拟音用同名 `registerTransitionSound()`，按对应物理接触帧注册。 [06 · 声桥与拟音](06-procedural-audio-design.md)

## 颜色、UV 与排版安全

1. **严格向内缩放。** `src = mix(anchor, uv, s)` 中 `anchor` 在 `[0,1]`、`s` 在 `[0,1]`。硬纸半片和翻面逆投影可以得到域外坐标，先判断形状覆盖及 UV 是否有效，再选择底图。禁止靠对域外坐标做 `clamp()` 扩展边缘像素。
2. **先治理数值再合成。** 对分母、角度和幂函数限定定义域，平方写乘法。出现黑块、无根据的交叉淡化或双层字影时，优先检查 `NaN`、`Infinity` 和纹理输入。在实际宿主逐帧看裂口、波后清澈区和翻牌中缝。
3. **场景与文字共用离屏合成。** 两幕的几何、材质、文字和标注都先进入各自 GPU 场景纹理，转场统一取样，最后统一曝光与色调映射。编辑桥只承担输入，离场时撤掉，修改后的文字已有 GPU 版本。禁止用可见 DOM 文字另做一套延时淡入淡出。
4. **对正反向和竖屏分别取帧。** 使用 `test.trans(from,to,t,rev,nameOverride)` 检查起止、`0.10/0.30/0.50/0.70/0.90`、反向和实际速度。固定指针后对齐位置，再恢复活体播放检查动量。 [05 · 五帧胶片条与 QA](05-presenter-ux-and-dailies-qa.md)
