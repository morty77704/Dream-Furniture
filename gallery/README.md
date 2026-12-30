# 筑梦工坊 · 在线 3D 作品馆

家具馆读取仓库根目录 index.json；住宅馆读取 houses/index.json。两种编号空间独立。预览按需加载、切换作品清理 WebGL 资源；根目录入口自动进入 gallery/。作品、版本、作者、房间、组件列表均来自真实索引和存档。历史版本按原引用下载，不自动升级。

- 家具：实际 3D、旋转缩放、预设视角、原色/配色、单件下载、相关住宅。
- 住宅：整栋外观（有屋顶的完整住宅）、楼层剖视、房间入口、组件点选、原始存档和设计稿下载。内置部件另有公开渲染器格式的几何下载（不是可直接导入的独立家具 JSON）。
- 数据与显示全程只读，不访问编辑器、审稿或私有数据，不提交用户交互信息。

## 运行

使用公开 Dream-Workshop 固定渲染版本（需保留许可证）：

```sh
git clone https://github.com/morty77704/Dream-Workshop.git ../Dream-Workshop
git -C ../Dream-Workshop checkout aa460a03fa650ec81dacc50bbbd12505145eefaa
python gallery/build.py --sdk ../Dream-Workshop --out ../gallery-out
python -m http.server 8080 --directory ../gallery-out
```

打开 http://localhost:8080/ 。需要 WebGL2；不支持时保留封面与下载。build.py 仅复制公开数据，锁定引擎与 SHA-256；不读取私有编辑器。

## GitHub Pages

仓库 Settings → Pages → Build and deployment → Source 选择 GitHub Actions。
`.github/workflows/gallery-pages.yml` 将公开数据和固定版本渲染组件打包成静态站点。入库 main 后自动重建，使用项目路径前缀。无需后台服务或环境变量。
