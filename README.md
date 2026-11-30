# 桌宠 Desktop Pet

一只会在桌面上游来游去的小宠物：
- 在屏幕上随机游动（多屏也行），一边游一边上下浮动，转弯时会侧身
- **单击**：弹一下，随机做一个互动动作并出声
- **拖拽**：拎起来换个地方放下
- 闲着的时候会自己做小动作（吐泡泡、打瞌睡……），每个动作都可以配声音
- **右键**：静音 / 回到屏幕中间 / 退出
- 透明的地方不挡鼠标，只有点在角色身上才算点中

## 运行

需要 [Node.js](https://nodejs.org) 22+。

```bash
npm install
npm start
```

## 换成自己的形象和声音

所有素材都在 `assets/` 文件夹里，由 `assets/pet.json` 决定哪个状态用哪张图、哪个声音。

**最简单的方法：直接用同名文件覆盖。** 比如把你的待机图存成 `idle.png`，然后把 `pet.json` 里的 `idle.svg` 改成 `idle.png`。

| 状态 | 默认文件 | 什么时候出现 |
|---|---|---|
| `idle` | idle.svg | 停着发呆 |
| `swim` | swim.svg + swim.mp3 | 游动中（声音按 `soundChance` 的概率播放） |
| `drag` | drag.svg + drag.mp3 | 被拎起来 |
| `interactions` | happy / shy | 被点击时随机挑一个 |
| `actions` | bubble / sleep | 闲着时随机做的小动作 |

- **图片**：png / gif / webp / apng / svg 都行。动图（GIF、APNG）会直接动。背景要透明，**角色要朝右**（朝左的话把 `faceRight` 改成 `false`）。
- **声音**：mp3 / wav / ogg / m4a。放进 `assets/` 并在 `sounds` 里写上文件名就行。`sounds` 里写多个时随机播一个。
  - 声音文件还没放进来的时候，会先用一个合成的"啵"声代替，方便提前试效果。
- **想加更多点击反应或小动作？** 在 `interactions` / `actions` 数组里照格式加一条：
  ```json
  { "image": "wave.gif", "sounds": ["hi.mp3", "hello.mp3"], "duration": 2000 }
  ```
  `duration` 是这个动作持续多少毫秒。

其他可以调的参数：

| 参数 | 含义 |
|---|---|
| `size` | 宠物窗口大小（像素） |
| `swimSpeed` | 游动速度 |
| `bobAmount` | 上下浮动幅度，0 = 不浮动 |
| `volume` | 音量 0–1 |
| `actionChance` | 闲着时做小动作（而不是继续游）的概率 |

改完 `pet.json` 后重启一下就能生效。

## 打包成 App 发给别人

```bash
npm run dist:mac   # 生成 .dmg
npm run dist:win   # 生成 Windows 免安装 .exe（建议在 Windows 上打包）
```

产物在 `dist/` 里。没签名的 Mac App 第一次打开时要右键 → 打开。
