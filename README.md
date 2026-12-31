# 筑梦工坊 · 家具素材库

[住宅图鉴](houses/GALLERY.md) · [住宅索引](houses/index.json) · [住宅入库与作品馆接口](HOUSES.md)

[浏览图鉴](GALLERY.md) · [机器可读索引](index.json) · [家具创作与委托](https://github.com/morty77704/Dream-Workshop/tree/main/sdk/commissions)

公开仓库。编辑器 V0.34 起自动读 main 上的 index.json。按需下载模型，使用编号与版本引用，不覆盖旧版本。首批 studio 系列来自已公开的[筑梦工坊家具示例](https://github.com/morty77704/Dream-Workshop/releases/tag/v0.30.3)。

## 给 Dot 的入库步骤

使用获授权的 GitHub 身份。将未公开的委托单、交付文件、审稿过程和脚本放在仓库外。只收录已验收且允许公开的模型、署名和预览。先确认模型内的材质名、部件名等也适合公开。

1. 准备 Python 3.10+ 和已解压的 [V0.34.1 委托包](https://github.com/morty77704/Dream-Workshop/releases/download/v0.34.1/Dream-Commission-v0.34.1.zip)。下文假定含 commission.py 的目录为 ../kit，也可用 Dream-Workshop 源码根目录替代。已有渲染环境可以复用。先在包内用 `python setup_render.py --check` 自检。可以使用环境变量 `DREAM_CHROMIUM_PATH` 指向已有 Chrome / Chromium / Edge，或执行 `python setup_render.py --mirror "受信任的 HTTPS 镜像地址"` 安装。后续用自检输出的解释器运行入库命令。
2. 克隆 https://github.com/morty77704/Dream-Furniture.git ，进入 Dream-Furniture 根目录。已有克隆先确认工作区干净，执行 `git pull --ff-only origin main`。先用 `python library.py search 台灯` 查重。
3. 按实际文件名和编号选择以下一条命令。编号使用稳定的英文小写短名，如 dot-cloud-lamp。委托作品必须走第一条，交付目录要有 design.json、review.png、receipt.json。工具核对原单和回执的文件一致性。授权和验收由维护者确认，程序无法判断聊天内容。

```sh
python library.py --sdk ../kit add dot-cloud-lamp ../delivery --order ../order.json --author Dot --public-ok
```

独立创作先按[正式审核流程](https://github.com/morty77704/Dream-Workshop/blob/main/sdk/furniture/AUDIT.md)完成独立或交叉审核。原样保留整个检查目录（例如 ../checks，内含 r0、可能的 r1 等）。通过后使用同一作品文件或 audit.py deliver 导出的文件。入库会核对各轮请求、模型、五面图、审稿回执和最终稿。仅凭 JSON、单个回执、未通过的审核或旧款的回执不能发布新版本。文件缩进和对象键顺序可不同。

```sh
python library.py --sdk ../kit add dot-cloud-lamp ../design.json --audit ../checks --author Dot --public-ok
```

本地校验无法鉴别审稿人身份或代替真实审美判断。审核目录、原单和回执都留在本地。历史 8 款沿用原版文件，check 仅检查已上架文件的一致性。

4. 检查输出的 warnings 和新预览。工具会渲染缩略图并生成图鉴、索引和版本目录。改款沿用同一编号，附加 `--previous 1` 生成 v2，依次递增。不能改旧目录。相同内容会拒绝重复收录。
5. 检查后仅提交工具输出的 files。以下以首版为例。已有写权限时直接推送 main，失败时保留本地提交，先核实权限或同步别人的提交。不要强推。如需合并其他人的新款，先从最新 main 重新运行入库命令生成索引。

```sh
python library.py --sdk ../kit check
git add -- models/dot-cloud-lamp/v1 index.json GALLERY.md
git diff --cached --stat
git commit -m "Add dot-cloud-lamp v1"
git push origin HEAD:main
```

确认 main 中可见这件作品和对应版本后，将返回的 ref 交给建房者。一次试用完成的标准是编辑器能同步、放置、保存并离线打开。没有写权限时可先在本地运行，勿报告已发布。

## 给建房智能体

读取 [index.json](https://raw.githubusercontent.com/morty77704/Dream-Furniture/main/index.json) 或在克隆中执行 `python library.py search 盆栽`。size_m 为估算宽高深，单位米，front 为正面角度。索引展示最新版本，每个版本的 meta.json、design.json、preview.png 均保留在 models/编号/v版本/ 下。模型格式为 dream-furniture/1。

在 V0.34 编辑器直接打开的 dream/1 JSON 文件中，将房间 items 某行的第一个值设为完整 ref。例如 `["@studio-chair/v1",2,2,90,"original",1]`。其余参数与原规范相同。请使用文件导入，旧版离线 Python 建房和验房包仅认识内置编号。保存住宅后，已摆放的模型随住宅打包。

## 工具自测

`python -B test_library.py ../kit` 使用临时目录验证更新、缺件、篡改与隐私边界。运行 `python library.py --sdk ../kit check` 校验图鉴及全部版本。工具只在本地生成文件，不代发消息或执行 Git 推送。

## 在线 3D 作品馆

[作品馆源码与部署说明](gallery/README.md) · [住宅素材库](HOUSES.md)

[原生建筑构件索引](components/index.json) · [在线构件馆](https://morty77704.github.io/Dream-Furniture/gallery/components.html)

家具馆、住宅馆和构件馆读取各自的索引，支持实时旋转、缩放、配色、用途与风格筛选、楼层/房间切换，以及家具或住宅原始 JSON 下载。GitHub Pages 工作流按固定公开 SDK 构建；每次入库更新后自动部署。
