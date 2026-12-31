# 筑梦工坊 · 住宅入库与作品馆接口

[住宅图鉴](houses/GALLERY.md) · [机器索引](houses/index.json) · [家具图鉴](GALLERY.md)

## 给作品馆开发者

从同一仓库的 [houses/index.json](https://raw.githubusercontent.com/morty77704/Dream-Furniture/main/houses/index.json) 开始。现有家具入口仍是根目录的 index.json。索引和元数据里的路径都相对**仓库根目录**，注意 GitHub Pages 的项目路径前缀。住宅编号和家具编号属于不同集合，不能混用。

```js
const root = new URL("https://raw.githubusercontent.com/morty77704/Dream-Furniture/main/")
const read = async path => {
  const response = await fetch(new URL(path, root))
  if (!response.ok) throw Error(path)
  return response.json()
}
const { items } = await read("houses/index.json")
const card = items.find(item => item.id === "cloud-tea")
const [meta, house] = await Promise.all([read(card.meta), read(card.house)])
const usesOrchid = items.filter(item => item.furniture.includes("@studio-orchid/v1"))
```

- `dream-houses/1` 的 items 每款只列最新版本。id 和 version 共同定位一个具体版本。name、author 为公开作品名及署名。kind 为 house（含屋顶）或 interior（室内样板）。floors、rooms 和 items 分别是层数、空间数和家具实例数。cover 是默认封面，house 是直接进入编辑器的完整存档，plan 只在有匹配的原始设计稿时提供。
- `houses/<id>/v<版本>/meta.json` 为 `dream-residence/1`。levels 中的 floor 从 1 开始，preview 是该层实景。rooms 的 index 从 0 开始，items 是**本层**存档中家具行的下标数组，按家具中心归属。没有命名的空间使用序号。有些房间的家具在原存档中并不连续，单独展示时按这些下标筛选并重映射 supports，避免切错房间。
- 卡片的 furniture 是去重引用数组，支持从家具反查住宅。点击家具时，以家具行的第一项数字编号查找 meta.dependencies 的 id。每项还有 name、ref、source、count。内置家具为 `builtin:数字`，固定资源版本和 SHA-256 见 meta.builtin。云端家具为 `@作者短名-作品/v版本`，使用该条 model 路径或房内 customFurniture[embeddedIndex]，别自动换到最新版。sha256 指公开模型原始文件的摘要。meta.files 中的文件名相对该版本目录。
- 家具行形如 `[id,x,z,角度,sx,sy,sz,款式键?,离地高度?]`。长度以米计，支持第 8 项配色与第 9 项高度。supports 每行是摆件和桌子的本层行号。房屋为 version 15 的单层场景，或包含 levels 的多层格式。可用 `house.levels ?? [{...house,height:2.85,following:false}]` 统一遍历。不要将单层 JSON 的字段丢弃。
- [公开渲染组件](https://github.com/morty77704/Dream-Workshop/tree/ddab84628a6c67c6f866cbe981c5bdfcba088dbc/sdk/architecture/renderer) 包含房屋、楼梯和内置家具的绘制逻辑。models.json 只需共享加载一次，建议先显示 cover，再加载用户选中的房子。公开渲染器原本用于内置家具，展示云端家具时应另用家具绘制组件并保留摆放与配色。可用《云栖茶室》核对 6 款云端家具和两件桌面摆件，用《月下小楼》核对双层与房间入口。可下载的 house.json 已内嵌使用到的云端家具。普通旧版住宅继续使用原有兼容编辑器；含地皮的 V21 住宅需要庭院 Beta，含原生建筑的 V22 住宅需要 V0.37 构件 Beta（《白石公馆》需要新增欧式构件的版本）。
- 若制作可独立运行的离线浏览包，需另附可复用的公开渲染组件、模型资源与相关许可证。展示内容按纯文本处理。此仓库不含私有编辑器源码。

## 原生建筑构件

[构件索引](components/index.json) 使用 `dream-components/1`，每条记录有稳定 ID、`family`（建筑、景观、饰面、灵境）、`attach`（附着位置）、`styleTags` 和可用变体。它们是 SDK 中具有建造语义的原生类型，而非普通家具设计 JSON；下载的是构件描述，建房智能体使用对应 ID 和 V0.37 Beta SDK 编译。构件馆可实时旋转模型并筛选风格。两套公开的 Beta 测试宅为《青檐·原生构件试验庭院》和《白石公馆·欧式构件试验宅》。

## 收录新作品

在 Dream-Furniture 仓库根目录运行。Python 3.10+、Node.js 18+，预览使用 Playwright 和支持 WebGL2 的 Chromium。已装好家具渲染环境时可复用相同解释器。推荐将 [Dream-Workshop](https://github.com/morty77704/Dream-Workshop) 克隆到同级目录，使用上面给出的渲染版本。也可用 `python houses.py --sdk ../kit ...` 指向解压后的 [V0.29 建房包](https://github.com/morty77704/Dream-Workshop/releases/tag/v0.29)。环境变量 DREAM_WORKSHOP 也可指定目录。不要运行来源不明的编辑器或 SDK。

1. 保持原稿和私有资料在仓库之外。确认本次住宅、作者署名、预览和所有内嵌模型都可以公开。仅用 JSON 数据，勿提交 HTML、脚本、私聊、审稿文件或本地路径。先用 `git pull --ff-only origin main` 更新干净的克隆。
2. 在下面两种方式中选择一种。编号使用英文小写短名，后续改版沿用同一编号。公开许可使用 --public-ok 明示。工具只在本地生成文件。

**从标准 dream/1 设计稿收录**

```sh
python houses.py add studio-court ../plan.json --author "作品署名" --public-ok
```

使用公开建房编译器和内置家具，无需私有编辑器。可用 --angle 调整外观角度。编译错误会阻止写入。出现通行或重叠提醒时，请核对实景。若使用版本化云端引用，请先在 V0.34 编辑器打开设计稿、保存完整住宅，再走下面的方式。

**从编辑器存档收录**

```sh
python houses.py add studio-court ../house.json --name "作品名" --author "作品署名" --editor "../本地编辑器.html" --public-ok
```

本机 V0.34 原版 HTML 在隔离的离线浏览器中打开并重新导出，复用编辑器的兼容逻辑。编辑器会按当前边界调整部分旧家具，务必核对预览。家具数量或编号变化会阻止入库。工具只接受与公开家具库中固定版本相符的自定义模型。若遇到未公开素材，先在住宅副本中替换，或完成正式审核并获授权后另行入库。不会代为发布独立家具。

3. 打开版本目录检查外观、各层、原稿（如有）和下载存档。再次发布时，例如从 v1 升级到 v2，增加 `--previous 1`。已发布版本不可原地改写。同一布局不能以其他名称重复收录。工具只维护版本目录、住宅索引及住宅图鉴。请勿手工编辑生成文件。
4. 检查后只提交命令返回的三个路径。以下以首版为例。推送冲突时，基于最新 main 重新入库，保留其他人已提交的内容。

```sh
python houses.py check
git add -- houses/studio-court/v1 houses/index.json houses/GALLERY.md
git diff --cached --stat
git commit -m "Add studio-court v1"
git push origin HEAD:main
```

`check` 检查全部历史文件、摘要、依赖、空间归属和最新索引。执行 `python -B test_houses.py ../Dream-Workshop` 可额外回归验证案例、设计稿重编译、缺件和改版。文件完整性校验不能代替作者授权和视觉审查。

## 庭院 Beta 2 与 V0.36
有 lot 字段的住宅需要配套庭院 Beta 2 编辑器。使用 version 21，新版编辑器保留兼容旧存档，旧 V0.34 将拒绝庭院存档。入库必须提供新编辑器 --editor 路径，实际打开、导出并逐项比较 lot，禁止仅凭静态 JSON 入库。庭院旋转铺装按 V0.36 的 angle 字段解释。室外家具参与原有内置/云端依赖计数和版本验证，景观构件来自公开 lot-scene.js。整栋及 1F 整层可展示庭院，单房间和其他楼层不受影响。

含固定版本云端家具、导入后又吸附桌面摆件的住宅，可同时传入 `--source-plan 原始设计稿.json`。它保留编辑前的 AI 设计稿和房间名（作为 source-plan.json 收录），不替代最终可离线打开的 house.json。入库核对房间边界、固定版本、模型数量、倍率和非吸附家具位置；吸附关系以通过编辑器回读后的存档为准。旧版仅内置素材的 plan.json 流程不变。下载含庭院的存档请用庭院 Beta 2 或兼容版本。
