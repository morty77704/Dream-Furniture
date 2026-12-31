# 筑梦工坊 · 在线 3D 作品馆

家具馆读取仓库根目录 index.json；住宅馆读取 houses/index.json。两种编号空间独立。预览按需加载、切换作品清理 WebGL 资源；构件馆仅加载固定版本图形引擎与原生几何，内置家具大模型索引在住宅和内置家具预览时才加载，两个资源分别校验；根目录入口自动进入 gallery/。作品、版本、作者、房间、组件列表均来自真实索引和存档。历史版本按原引用下载，不自动升级。

- 家具：实际 3D、旋转缩放、预设视角、原色/配色、单件下载、相关住宅。
- 住宅：整栋外观（有屋顶的完整住宅）、楼层剖视、房间入口、组件点选、原始存档和设计稿下载。内置部件另有公开渲染器格式的几何下载（不是可直接导入的独立家具 JSON）。
- 数据与显示全程只读，不访问编辑器、审稿或私有数据，不提交用户交互信息。

## 素材分类

家具馆使用固定的用途大类与独立风格筛选，支持叠加作者和关键词。旧 `category` 仍作为具体类型供详情和搜索使用，模型、编号、版本及哈希均不变。分类规则位于 `gallery/taxonomy.js`；新增家具优先复用既有用途，无法匹配时归入“其他家具”，不自动新建类别。主风格按作品单独分类：普通中式建筑、家具和庭院归“古风中式”；具有超自然或修炼主题的丹鼎、灵灯、修炼蒲团归“修仙玄幻”。既有作品在 `taxonomy.js` 中逐件确认，新增作品可提供明确的 `primaryStyle`（若入库工具尚不生成该字段，维护映射即可，不要手改生成索引）。所有固定风格选项都显示实际库存数量，空类不冒充有作品。

构件馆读取 `components/index.json`（建筑原生构件、庭院景观、墙地与饰面、玄幻灵境），可按独立主风格筛选；SDK 的 `styleTags` 仍表示兼容风格，不直接用于分类，保证普通古风构件不在玄幻分类重复出现。原生构件与普通家具 JSON 格式不同；V22 样例需相应 Beta 编辑器。

## 建房智能体与编辑器版本

原生构件使用[含欧式增量的 V0.37 Beta SDK（固定版本说明）](https://github.com/morty77704/Dream-Workshop/blob/ddab84628a6c67c6f866cbe981c5bdfcba088dbc/sdk/architecture/COMPONENTS.md)；普通 V0.36 包不能代替它。需要自行打包时，在该公开版本的源代码根目录运行以下命令（需要 Python 3.10+ 和 Node.js，输出路径此前不存在）：

```sh
git clone https://github.com/morty77704/Dream-Workshop.git ../Dream-Workshop
git -C ../Dream-Workshop checkout ddab84628a6c67c6f866cbe981c5bdfcba088dbc
cd ../Dream-Workshop
python -B -X utf8 sdk/architecture/python/pack.py ../Dream-Workshop-v0.37-European-beta
```

从解出的工具包生成欧式示例：`python european_courtyard.py euro-plan.json`，再用 `node inspect.cjs euro-plan.json` 验房。V22 住宅仍需要匹配的欧式构件 Beta 编辑器；本馆不提供私有编辑器源码。

## 运行

使用公开 Dream-Workshop 固定渲染版本（需保留许可证）：

```sh
git clone https://github.com/morty77704/Dream-Workshop.git ../Dream-Workshop
git -C ../Dream-Workshop checkout ddab84628a6c67c6f866cbe981c5bdfcba088dbc
python gallery/build.py --sdk ../Dream-Workshop --out ../gallery-out
python -m http.server 8080 --directory ../gallery-out
```

打开 http://localhost:8080/ 。需要 WebGL2；不支持时保留封面与下载。build.py 仅复制公开数据，锁定引擎与 SHA-256；不读取私有编辑器。

## GitHub Pages

仓库 Settings → Pages → Build and deployment → Source 选择 GitHub Actions。
`.github/workflows/gallery-pages.yml` 将公开数据和固定版本渲染组件打包成静态站点。入库 main 后自动重建，使用项目路径前缀。无需后台服务或环境变量。
