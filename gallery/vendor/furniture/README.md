# 家具 3D 内核
`furniture3d.js` 的几何、材质和取景算法来自公开 Dream-Workshop SDK
`sdk/furniture/viewer.js`。使用固定版本
`aa460a03fa650ec81dacc50bbbd12505145eefaa` 的 `sdk/furniture/three.min.js`
(Three.js r183 + RoundedBoxGeometry)，不依赖最新 main。加载时按 SHA-256 核对原始内核字节。
Three.js 许可随本目录附上。

房屋渲染可复用 `await ensureKit()` 和 `buildGroup(design, palette, options)`；
返回的 group 无灯光或展台阴影，默认与 SDK 一致居中 X/Z、矫正负 Y 底部。
支持编辑器 `original/custom1/custom2` 样式键和原始命名配色。
每件家具的摆放旋转、缩放、高度由上层住宅渲染器控制。
