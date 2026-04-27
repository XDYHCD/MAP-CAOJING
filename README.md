# 漕泾五古互动地图入口页 V7 Ultimate

可直接打开 `index.html` 预览，也可部署到 GitHub Pages。

## V7 更新

- 增加地图惯性拖动与边界吸附
- 建筑与文字分层慢跟随缩放，文字更清晰
- 优化点位呼吸、选中光圈、水面微光、加载页转场
- 保留 iframe 内嵌小游戏、返回地图按钮与 loading.gif 加载层
- 适配移动端竖屏与 iPhone 安全区域

## 素材替换

请将你的正式素材放入 `public/`，保持以下命名：

- map.png
- title.png
- yantian.png / xianzhi.png / gangshen.png / haiguan.png / haitang.png
- text-yan.png / text-xian.png / text-gang.png / text-hai.png / text-shang.png
- explain.png / start1.png / start2.png / start2-yan.png / start2-xian.png / start2-gang.png
- zoomin.png / zoomout.png
- loading.gif

如需修改点位位置，在 `index.html` 中调整每个 `.spot` 的 `--x`、`--y`、`--w`。

V7.2 更新：文字说明 PNG 已拆分到独立 labelLayer，不再随地图缩放层一起缩放，以改善手机端文字发糊问题。

V8 调整：古海塘建筑点位放大，并向左下移动以避开河道；古海塘介绍文案改为“古代筑堤护岸，现代化身绿地”的人水共生与人定胜天精神。


V8.1：已更新三个小游戏入口网址：制盐 V2、考古 V2、古县治/镇治 V2。
