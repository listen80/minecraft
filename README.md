# minecraft · 网页方块沙盒

基于 **Three.js** 的手写体素（voxel）引擎：程序化地形、树木、可挖可放的方块世界，第一人称漫游与创造飞行。

- 在线游玩：https://listen80.github.io/minecraft/
- 返回主页：https://listen80.github.io/

## 操作

| 按键 | 功能 |
| --- | --- |
| W A S D | 前后左右移动 |
| 鼠标 | 转动视角（点击画面锁定鼠标） |
| 空格 | 跳跃 / 飞行时上升 |
| Shift | 奔跑 / 飞行时下降 |
| 左键 | 挖掉方块 |
| 右键 | 放置方块 |
| 1 – 8 / 滚轮 | 切换方块 |
| F | 切换飞行模式 |
| Esc | 释放鼠标 |

## 目录结构

```
minecraft/
├── index.html          # 沙盒主页面（入口，含引擎逻辑）
├── lib/
│   └── three.module.js # Three.js r158（离线优先，失败回退 CDN）
└── demo/               # 早期 Three.js 文字平面实验
    ├── index.html
    ├── main.js
    └── threeDemo.js
```

## 本地运行

ES Module 需要通过静态服务器访问，不能直接双击 `file://` 打开：

```bash
npx http-server -p 9000 -c-1
# 打开 http://127.0.0.1:9000/
```
