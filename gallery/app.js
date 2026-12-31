import { furnitureFacets, furnitureGroups, styleOptions, styleLabel } from "./taxonomy.js";
const app = document.querySelector("#app"),
  toastEl = document.querySelector("#toast"),
  dialog = document.querySelector("#component"),
  dialogBody = document.querySelector("#component-body");
const repoRoot = new URL("../", location.href);
const state = {
  catalog: [],
  houses: [],
  view: "furniture",
  search: "",
  category: "",
  style: "",
  author: "",
  sort: "default",
  token: 0,
  controller: null,
  modalController: null,
  modalToken: 0,
};
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = String(txt);
  return n;
};
const append = (parent, ...children) => {
  for (const child of children)
    if (child !== null && child !== undefined) parent.append(child);
  return parent;
};
const button = (label, cls, fn) => {
  const b = el("button", cls, label);
  b.type = "button";
  b.addEventListener("click", fn);
  return b;
};
const link = (label, url, cls) => {
  const a = el("a", cls, label);
  a.href = url;
  return a;
};
function pathURL(path) {
  if (
    typeof path !== "string" ||
    !path ||
    path.includes("\\") ||
    path.includes("?") ||
    path.includes("#") ||
    path.split("/").some((x) => x === ".." || x === "." || !x) ||
    !/^([a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/.test(path)
  )
    throw Error("无效的资源路径");
  return new URL(path, repoRoot);
}
async function read(path, options = {}) {
  const res = await fetch(pathURL(path), options);
  if (!res.ok) throw Error("无法读取 " + path + " (" + res.status + ")");
  return res.json();
}
function img(path, alt, cls) {
  const i = el("img", cls);
  i.src = pathURL(path).href;
  i.alt = alt || "";
  i.loading = "lazy";
  i.decoding = "async";
  return i;
}
let toastTimer;
function toast(s) {
  toastEl.textContent = s;
  toastEl.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("on"), 2600);
}
async function copy(s) {
  try {
    await navigator.clipboard.writeText(s);
  } catch {
    const t = el("textarea");
    t.value = s;
    document.body.append(t);
    t.select();
    if (!document.execCommand("copy")) {
      t.remove();
      toast("无法复制，请手动选择编号");
      return;
    }
    t.remove();
  }
  toast("已复制 " + s);
}
function saveBlob(blob, name) {
  const u = URL.createObjectURL(blob);
  const a = link("", u);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
}
async function download(path, name) {
  try {
    const res = await fetch(pathURL(path));
    if (!res.ok) throw Error("文件下载失败");
    saveBlob(await res.blob(), name || path.split("/").pop());
    toast("下载已开始");
  } catch (e) {
    toast(e.message);
  }
}
function downloadJSON(obj, name) {
  saveBlob(
    new Blob([JSON.stringify(obj, null, 2) + "\n"], {
      type: "application/json",
    }),
    name,
  );
  toast("下载已开始");
}
function route(view, id) {
  return "#" + view + (id ? "/" + encodeURIComponent(id) : "");
}
function safeDispose(c) {
  try {
    c?.dispose();
  } catch (e) {
    console.warn("dispose", e);
  }
}
function clearController() {
  safeDispose(state.controller);
  state.controller = null;
}
function closeComponent() {
  state.modalToken++;
  safeDispose(state.modalController);
  state.modalController = null;
  dialogBody.replaceChildren();
}
dialog.addEventListener("close", closeComponent);
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
function selectionButtons(
  container,
  items,
  select,
  { cls = "tool-btn", current = null } = {},
) {
  const map = new Map();
  for (const [value, label] of items) {
    const b = button(label, cls, () => {
      select(value);
      set(value);
    });
    map.set(value, b);
    container.append(b);
  }
  function set(v) {
    for (const [k, b] of map) {
      b.classList.toggle("active", k === v);
      b.setAttribute("aria-pressed", String(k === v));
    }
  }
  set(current);
  return { set, map };
}
const viewAngles = [
  ["iso", "斜视"],
  ["front", "正面"],
  ["left", "左侧"],
  ["right", "右侧"],
  ["back", "背面"],
  ["top", "俯视"],
];
function card(item, kind) {
  const a = link("", route(kind, item.id), "card");
  a.dataset.kind = kind;
  a.setAttribute("aria-label", "浏览 " + item.name);
  const visual = el("div", "card-visual");
  append(
    visual,
    img(kind === "furniture" ? item.preview : item.cover, item.name),
    el(
      "span",
      "chip",
      kind === "furniture"
        ? furnitureFacets(item).groupLabel
        : item.kind === "interior"
          ? "室内样板"
          : item.floors + " 层住宅",
    ),
  );
  const info = el("div", "card-info"),
    sub = el("div", "card-sub");
  append(
    sub,
    el("span", "", item.author),
    el(
      "span",
      "",
      kind === "furniture" ? furnitureFacets(item).styleLabels[0] + " · V" + item.version : item.rooms + " 个空间",
    ),
  );
  append(
    info,
    el("h3", "card-title", item.name),
    sub,
    el("span", "card-arrow", "↗"),
  );
  return append(a, visual, info);
}
function hero(kind) {
  const h = el("section", "hero"),
    c = el("div", "hero-copy"),
    art = link(
      "",
      route(
        kind,
        (kind === "furniture"
          ? state.catalog.find((i) => i.id === "dot-record-cabinet") ||
            state.catalog[0]
          : state.houses.find((i) => i.id === "moon") || state.houses[0]
        )?.id,
      ),
      "hero-art",
    );
  const first =
    kind === "furniture"
      ? state.catalog.find((i) => i.id === "dot-record-cabinet") ||
        state.catalog[0]
      : state.houses.find((i) => i.id === "moon") || state.houses[0];
  append(
    c,
    el(
      "div",
      "eyebrow",
      kind === "furniture"
        ? "01 / FURNITURE COLLECTION"
        : "02 / RESIDENCE COLLECTION",
    ),
    el(
      "h1",
      "",
      kind === "furniture"
        ? "物有温度，\n家有故事。"
        : "一方天地，\n无限想象。",
    ),
    el(
      "p",
      "",
      kind === "furniture"
        ? "以一件件精心设计的家具，构筑日常里的诗意。探索每个作品的造型、材质与配色。"
        : "从午后的会客厅，到月光下的双层小楼。走进不同设计师构筑的生活场景。",
    ),
  );
  c.querySelector("h1").style.whiteSpace = "pre-line";
  const stats = el("div", "hero-stats");
  for (const [n, l] of [
    [state.catalog.length, "家具作品"],
    [state.houses.length, "住宅作品"],
  ])
    append(
      stats,
      append(
        el("span"),
        el("b", "", String(n).padStart(2, "0")),
        document.createTextNode(l),
      ),
    );
  append(c, stats);
  if (first)
    append(
      art,
      img(kind === "furniture" ? first.preview : first.cover, first.name),
      el("span", "hero-tag", "精选 / " + first.name + " ↗"),
    );
  return append(h, c, art);
}
function selectOptions(label, options, onChange, value) {
  const select = el("select");
  select.setAttribute("aria-label", label);
  for (const [v, t] of options) {
    const opt = el("option", "", t);
    opt.value = v;
    select.append(opt);
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}
function collection(kind) {
  state.view = kind;
  const arr = kind === "furniture" ? state.catalog : state.houses;
  const h = hero(kind),
    head = el("div", "section-head");
  append(
    head,
    append(
      el("div"),
      el("h2", "", kind === "furniture" ? "所有家具" : "所有住宅"),
      el(
        "p",
        "",
        kind === "furniture"
          ? "实时三维 · 可下载模型 · 版本化素材"
          : "实时三维 · 俯瞰全屋 · 探索空间",
      ),
    ),
  );
  const toolbar = el("div", "toolbar"),
    search = el("div", "search");
  const icon = el("span");
  icon.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  const input = el("input");
  input.type = "search";
  input.placeholder = "搜索作品、作者或编号";
  input.setAttribute("aria-label", "搜索");
  input.value = state.search;
  append(search, icon, input);
  const categories =
    kind === "furniture"
      ? furnitureGroups.filter(([id]) => arr.some(i => furnitureFacets(i).group === id))
      : [
          ["house", "完整住宅"],
          ["interior", "室内样板"],
          ["multi", "多层住宅"],
        ];
  const cat = selectOptions(
    kind === "furniture" ? "家具用途" : "作品类型",
    [["", kind === "furniture" ? "全部用途" : "全部类型"], ...categories],
    (v) => {
      state.category = v;
      update();
    },
    state.category,
  );
  const style = kind === "furniture" ? selectOptions(
    "家具风格",
    [["", "全部风格"], ...styleOptions(arr, i => furnitureFacets(i).primary)],
    v => { state.style = v; update(); },
    state.style,
  ) : null;
  const authors = [...new Set(arr.map((i) => i.author))];
  const auth = selectOptions(
    "作者",
    [["", "全部作者"], ...authors.map((x) => [x, x])],
    (v) => {
      state.author = v;
      update();
    },
    state.author,
  );
  const sort = selectOptions(
      "排序",
      [
        ["default", "默认排序"],
        ["name", "名称排序"],
        ["version", "版本排序"],
      ],
      (v) => {
        state.sort = v;
        update();
      },
      state.sort,
    ),
    count = el("span", "count"),
    grid = el("div", "cards");
  append(toolbar, search, cat, style, auth, sort, count);
  append(app, h, head, toolbar, grid);
  input.addEventListener("input", () => {
    state.search = input.value;
    update();
  });
  function update() {
    let list = arr.filter((i) => {
      const q = state.search.trim().toLowerCase();
      const facets = kind === "furniture" ? furnitureFacets(i) : null;
      return (
        (!q ||
          [i.name, i.author, i.id, i.category, i.ref, facets?.groupLabel, ...(facets?.styleLabels || []), ...(i.furniture || [])]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q)) &&
        (!state.author || i.author === state.author) &&
        (!state.style || !facets || facets.primary === state.style) &&
        (!state.category ||
          (facets ? facets.group === state.category : state.category === "multi"
            ? i.floors > 1
            : i.kind === state.category))
      );
    });
    if (state.sort === "name")
      list.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    if (state.sort === "version") list.sort((a, b) => b.version - a.version);
    count.textContent = list.length + " / " + arr.length + " 件作品";
    grid.replaceChildren(...list.map((i) => card(i, kind)));
    if (!list.length) {
      const noStyle = kind === "furniture" && state.style &&
        !arr.some(i => furnitureFacets(i).primary === state.style);
      const empty = el("div", "empty", noStyle
        ? styleLabel(state.style) + "家具暂未收录。"
        : "没有匹配的作品。换个关键词试试。");
      if (noStyle && state.style === "european") {
        empty.append(el("br"), link("查看已收录的欧式建筑构件 ↗", "./components.html?style=european", "facet-link"));
      }
      empty.style.gridColumn = "1/-1";
      grid.append(empty);
    }
  }
  update();
}
function facts(values) {
  return append(
    el("div", "facts"),
    ...values.map(([v, k]) =>
      append(el("div", "fact"), el("b", "", v), el("small", "", k)),
    ),
  );
}
function section(panel, title, ...content) {
  const s = append(
    el("section", "info-section"),
    el("h3", "", title),
    ...content,
  );
  panel.append(s);
  return s;
}
function refBox(ref) {
  return append(
    el("div", "ref"),
    el("code", "", ref),
    button("复制", "tiny", () => copy(ref)),
  );
}
function makeStage(preview, name, kind) {
  const stage = el("div", "stage"),
    host = el("div", "stage-render"),
    cover = img(preview, name, "stage-cover"),
    status = append(
      el("div", "stage-state"),
      el("span", "dot"),
      el("span", "", "正在加载 3D 模型…"),
    ),
    hint = el("div", "stage-help", "拖动旋转 · 滚轮 / 双指缩放"),
    err = el("div", "stage-error"),
    tools = el("div", "stage-tools"),
    wrap = el("section", "stage-wrap");
  cover.loading = "eager";
  host.setAttribute("aria-label", name + " 三维视图");
  stage.append(host, cover, status, hint, err);
  wrap.append(
    stage,
    tools,
    append(
      el("div", "stage-caption"),
      el(
        "span",
        "",
        kind === "houses"
          ? "场景按公开存档实时渲染"
          : "材质与配色均来自原始作品",
      ),
      el("span", "", "实时 · WebGL"),
    ),
  );
  return {
    stage,
    host,
    cover,
    status,
    err,
    tools,
    wrap,
    ready() {
      stage.classList.add("ready");
      status.lastChild.textContent = "实时 3D";
      err.style.display = "none";
      tools.querySelectorAll("button").forEach((b) => (b.disabled = false));
    },
    fail(e) {
      status.lastChild.textContent = "预览图模式";
      err.textContent =
        "3D 加载失败：" + (e?.message || e) + "。仍可下载原始文件。";
      err.style.display = "block";
      stage.classList.remove("ready");
    },
  };
}
function stageControls(s, controller) {
  const angles = selectionButtons(
    s.tools,
    viewAngles,
    (v) => controller()?.setView(v),
    { current: "iso" },
  );
  s.resetAngles = () => angles.set("iso");
  append(
    s.tools,
    button("＋", "tool-btn", () => controller()?.zoomIn?.()),
    button("－", "tool-btn", () => controller()?.zoomOut?.()),
    button("复位", "tool-btn", () => {
      controller()?.reset?.();
      angles.set("iso");
    }),
  );
  s.tools.querySelectorAll("button").forEach((b) => (b.disabled = true));
}
function renderRelated(title, list, kind) {
  if (!list.length) return;
  const r = el("section", "related");
  append(
    r,
    append(
      el("div", "section-head"),
      append(
        el("div"),
        el("h2", "", title),
        el("p", "", "关联作品 · 版本精确匹配"),
      ),
    ),
    append(el("div", "cards"), ...list.map((i) => card(i, kind))),
  );
  app.append(r);
}
function startDetail(item, kind) {
  const token = state.token;
  const crumbs = append(
    el("div", "crumb"),
    link("← 返回" + (kind === "houses" ? "住宅馆" : "家具馆"), route(kind)),
    el("span", "", "/"),
    el("span", "", item.name),
  );
  const grid = el("div", "detail-grid"),
    s = makeStage(
      kind === "houses" ? item.cover : item.preview,
      item.name,
      kind,
    ),
    p = el("aside", "info-panel");
  append(
    p,
    el(
      "div",
      "eyebrow",
      kind === "houses"
        ? "RESIDENCE / " + item.kind.toUpperCase()
        : "FURNITURE / " + item.category,
    ),
    el("h1", "", item.name),
    el("p", "byline", item.author + " · 版本 V" + item.version + (kind === "furniture" ? " · " + furnitureFacets(item).styleLabels.join(" / ") : "")),
  );
  append(grid, s.wrap, p);
  append(app, crumbs, grid);
  stageControls(s, () => (token === state.token ? state.controller : null));
  return { token, s, p, alive: () => token === state.token };
}
async function furniture(item) {
  const { s, p, alive } = startDetail(item, "furniture");
  const d = item.size_m || [];
  append(
    p,
    facts([
      [(d[0] * 100).toFixed(1), "宽 / cm"],
      [(d[1] * 100).toFixed(1), "高 / cm"],
      [(d[2] * 100).toFixed(1), "深 / cm"],
    ]),
  );
  const colors = el("div", "pills"),
    colorSection = section(p, "款式配色", colors);
  section(p, "素材编号", refBox(item.ref));
  section(
    p,
    "获取作品",
    button("↓ 下载家具 JSON", "primary", () =>
      download(item.model, item.id + "-v" + item.version + ".json"),
    ),
    button("下载渲染缩略图", "secondary", () =>
      download(item.preview, item.id + "-v" + item.version + ".png"),
    ),
    link(
      "查看仓库原始文件 ↗",
      "https://github.com/morty77704/Dream-Furniture/blob/main/" + item.model,
      "secondary",
    ),
  );
  const note = el(
    "p",
    "desc",
    "模型以版本化编号收录，可在筑梦工坊编辑器中导入。",
  );
  section(p, "作品信息", note);
  renderRelated(
    "使用这件家具的住宅",
    state.houses.filter((h) => h.furniture.includes(item.ref)),
    "houses",
  );
  try {
    const [design, mod] = await Promise.all([
      read(item.model),
      import("./furniture3d.js"),
    ]);
    if (!alive()) return;
    const choices = [
      ["原色", "原色"],
      ...(item.palettes || []).map((v) => [v, v]),
    ];
    const cc = selectionButtons(
      colors,
      choices,
      (v) => state.controller?.setPalette(v),
      { cls: "palette-btn", current: "原色" },
    );
    for (const [k, b] of cc.map) {
      const material =
        k === "原色"
          ? Object.values(design.materials || {})[0]
          : Object.values(design.palettes?.[k] || {})[0];
      const color = typeof material === "string" ? material : material?.color;
      if (/^#[0-9a-f]{6}$/i.test(color || "")) {
        const swatch = el("span", "palette-swatch");
        swatch.style.backgroundColor = color;
        b.prepend(swatch);
      }
      b.disabled = true;
    }
    if (design.description) note.textContent = String(design.description);
    const controller = await mod.mountFurniture(s.host, design, {
      palette: "原色",
      onError: (e) => {
        if (alive()) s.fail(e);
      },
    });
    if (!alive()) {
      safeDispose(controller);
      return;
    }
    state.controller = controller;
    for (const b of cc.map.values()) b.disabled = false;
    s.ready();
  } catch (e) {
    if (alive()) {
      s.fail(e);
      console.error(e);
      colorSection.append(el("p", "desc", "配色需加载 3D 模型后可切换。"));
    }
  }
}
function componentButtons(meta, onSelect, scope = null) {
  const box = el("div", "components");
  const deps = scope
    ? meta.dependencies.filter((d) => scope.has(d.id))
    : meta.dependencies;
  for (const d of deps) {
    const b = button("", "component-row", () => onSelect(d));
    const txt = append(
      el("div", "comp-text"),
      el("b", "", d.name),
      el(
        "small",
        "",
        (d.source === "builtin" ? "内置" : "云端") +
          " · " +
          (scope?.get(d.id) ?? d.count) +
          " 件",
      ),
    );
    append(
      b,
      el("span", "component-icon", d.source === "builtin" ? "内" : "云"),
      txt,
    );
    b.title = d.name + " · " + d.ref;
    box.append(b);
  }
  return box;
}
function requiredEditor(house) {
  if (house.version === 22) {
    const european = (house.levels || [house]).some(level =>
      (level.room?.doors || []).some(d => d.kind === "euro-panel") ||
      (level.room?.windows || []).some(w => w.kind === "euro-arch") ||
      (level.room?.railings || []).some(r => ["euro-colonnade","euro-balustrade"].includes(r[2])) ||
      (level.finishes?.floors || []).some(f => f.style?.id === "euro-marble") ||
      (level.finishes?.walls || []).some(f => f.style?.id === "euro-boiserie") ||
      level.finishes?.facade?.base?.id === "euro-limestone" ||
      (level.finishes?.facade?.faces || []).some(f => f.style?.id === "euro-limestone")
    );
    return european
      ? "V22 · 含欧式原生构件：请使用「筑梦工坊-欧式构件Beta.html」或更新版本。早期构件 Beta2 虽同为 V22，但无法打开此住宅。"
      : "V22 · 含原生建筑/灵境构件：使用构件 Beta V0.37 或更新的欧式构件 Beta 编辑器。";
  }
  if (house.lot) return "V21 · 含独立庭院：使用庭院 Beta 2 或更新编辑器，旧版 V0.34 无法打开。";
  return "";
}
async function houses(item) {
  const { s, p, alive } = startDetail(item, "houses");
  append(
    p,
    facts([
      [item.floors, "楼层"],
      [item.rooms, "空间"],
      [item.items, "家具实例"],
    ]),
  );
  const floorPanel = el("div", "floor-panel"),
    floorPills = el("div", "pills"),
    roomPills = el("div", "pills"),
    roomLabel = el("div", "label", "空间");
  roomLabel.style.marginTop = "13px";
  append(
    floorPanel,
    el("div", "label", "楼层视角"),
    floorPills,
    roomLabel,
    roomPills,
  );
  s.wrap.prepend(floorPanel);
  const editorNote = el("p", "desc", "正在确认住宅所需的编辑器版本…");
  section(
    p,
    "获取住宅",
    editorNote,
    button("↓ 下载完整住宅 JSON", "primary", () =>
      download(item.house, item.id + "-v" + item.version + ".json"),
    ),
    item.plan
      ? button("下载原始设计稿", "secondary", () =>
          download(item.plan, item.id + "-plan.json"),
        )
      : null,
    button("下载默认封面", "secondary", () =>
      download(item.cover, item.id + "-cover.webp"),
    ),
  );
  const compSection = section(
      p,
      "住宅内的家具",
      el("p", "desc", "可点击场景中的家具，或从此处选择。"),
    ),
    links = section(p, "素材编号", refBox(item.id + "/v" + item.version));
  let controller = null,
    meta = null,
    house = null,
    floor = item.kind === "house" ? 0 : 1,
    room = null,
    fb = null;
  function selectDep(d) {
    const custom =
      d.source === "catalog"
        ? (house?.customFurniture || [])[d.embeddedIndex]
        : null;
    openComponent({
      ...(controller
        ?.getScene?.()
        .picks?.find((x) => x.userData.galleryPick?.dependency.id === d.id)
        ?.userData.galleryPick || {}),
      dependency: d,
      design: custom,
      house,
      meta,
      controller,
    });
  }
  function countIds(rows) {
    const out = new Map();
    for (const id of rows)
      if (id !== undefined) out.set(id, (out.get(id) || 0) + 1);
    return out;
  }
  function refreshComponents() {
    compSection.querySelector(".components")?.remove();
    let ids = null;
    if (floor > 0) {
      const lev = house.levels?.[floor - 1] || house;
      if (room !== null) {
        const roomMeta = meta.levels
          .find((l) => l.floor === floor)
          .rooms.find((r) => r.index === room);
        ids = countIds(roomMeta.items.map((i) => lev.items[i]?.[0]));
      } else ids = countIds([...lev.items, ...(floor===1 ? house.lot?.items || [] : [])].map((r) => r[0]));
    }
    compSection.append(componentButtons(meta, selectDep, ids));
  }
  function refreshRooms() {
    roomPills.replaceChildren();
    const l = meta.levels.find((l) => l.floor === floor);
    roomLabel.hidden = !l;
    roomPills.hidden = !l;
    if (l)
      selectionButtons(
        roomPills,
        [[null, floor===1&&house.lot?"整层 + 庭院":"整层"], ...l.rooms.map((r) => [r.index, r.name])],
        (v) => {
          room = v;
          controller?.setRoom(v);
          s.resetAngles?.();
          refreshComponents();
        },
        { cls: "room-btn", current: room },
      );
    roomPills
      .querySelectorAll("button")
      .forEach((b) => (b.disabled = !controller));
  }
  function setFloor(v) {
    floor = v;
    room = null;
    controller?.setFloor(v);
    s.resetAngles?.();
    refreshRooms();
    refreshComponents();
  }
  const related = state.catalog.filter((i) => item.furniture.includes(i.ref));
  renderRelated("住宅采用的云端家具", related, "furniture");
  try {
    [meta, house] = await Promise.all([read(item.meta), read(item.house)]);
    if (!alive()) return;
    editorNote.textContent = requiredEditor(house);
    editorNote.hidden = !editorNote.textContent;
    fb = selectionButtons(
      floorPills,
      [
        ...(item.kind === "house" ? [[0, "整栋外观"]] : []),
        ...meta.levels.map((l) => [l.floor, l.floor + "F"]),
      ],
      setFloor,
      { cls: "floor-btn", current: floor },
    );
    for (const b of fb.map.values()) b.disabled = true;
    refreshRooms();
    refreshComponents();
    const mod = await import("./house3d.js");
    if (!alive()) return;
    controller = await mod.mountHouse(s.host, house, meta, {
      onSelect: (payload) => {
        if (alive() && payload?.dependency)
          openComponent({ ...payload, house, meta, controller });
      },
      onError: (e) => {
        if (alive()) s.fail(e);
      },
    });
    if (!alive()) {
      safeDispose(controller);
      return;
    }
    state.controller = controller;
    controller.setFloor(floor);
    for (const b of fb.map.values()) b.disabled = false;
    refreshRooms();
    s.ready();
  } catch (e) {
    if (alive()) {
      if (!house) editorNote.textContent = "无法读取住宅存档版本；请使用最新版构件编辑器。";
      s.fail(e);
      floorPanel.append(
        el("p", "desc", "实时场景未就绪，原始文件及预览仍可使用。"),
      );
      console.error(e);
    }
  }
}
async function openComponent(payload) {
  const { dependency: d, design: embedded, house, meta, controller } = payload;
  if (!d) return;
  closeComponent();
  const token = state.modalToken;
  const inner = el("div", "dialog-inner"),
    title = append(
      el("div"),
      el(
        "div",
        "eyebrow",
        d.source === "builtin" ? "BUILT-IN COMPONENT" : "CATALOG COMPONENT",
      ),
      el("h2", "", d.name),
      el("p", "byline", d.ref),
    ),
    head = append(
      el("div", "dialog-top"),
      title,
      button("×", "close", () => dialog.close()),
    ),
    stage = el("div", "dialog-stage"),
    stageStat = append(
      el("div", "stage-state"),
      el("span", "dot"),
      el("span", "", "加载中…"),
    ),
    host = el("div", "stage-render"),
    actions = el("div", "modal-actions");
  stage.append(host, stageStat);
  append(inner, head, append(el("div", "dialog-grid"), stage, actions));
  dialogBody.append(inner);
  if (!dialog.open) dialog.showModal();
  const catalogItem = state.catalog.find((i) => i.ref === d.ref);
  const alive = () => dialog.open && token === state.modalToken;
  if (d.source === "catalog") {
    append(
      actions,
      el("p", "", "房屋使用的原始版本，下载不会自动替换为最新版。"),
      refBox(d.ref),
      button("↓ 单独下载家具 JSON", "primary", () =>
        download(d.model, d.ref.replace("@", "").replace("/", "-") + ".json"),
      ),
      catalogItem
        ? link(
            "查看家具馆详情",
            route("furniture", catalogItem.id),
            "secondary",
          )
        : null,
    );
    try {
      const [actual, mod] = await Promise.all([
        read(d.model),
        import("./furniture3d.js"),
      ]);
      if (!alive()) return;
      const selectedPalette = payload.row?.[7] || "原色";
      const c = await mod.mountFurniture(host, actual, {
        palette: selectedPalette,
        onError: (e) => {
          if (alive()) stageStat.lastChild.textContent = e.message;
        },
      });
      if (!alive()) {
        safeDispose(c);
        return;
      }
      state.modalController = c;
      stageStat.lastChild.textContent = "独立 3D 预览";
      const ps = el("div", "pills");
      actions.append(ps);
      const keys = ["原色", ...Object.keys(actual.palettes || {})];
      selectionButtons(
        ps,
        keys.map((v) => [v, v]),
        (v) => c.setPalette(v),
        {
          cls: "palette-btn",
          current: keys.includes(selectedPalette) ? selectedPalette : "原色",
        },
      );
    } catch (e) {
      if (!alive()) return;
      stageStat.lastChild.textContent = "独立预览失败；仍可下载";
      if (catalogItem) host.append(img(catalogItem.preview, d.name));
    }
  } else {
    append(
      actions,
      el(
        "p",
        "",
        "这是 V0.34 编辑器内置家具。可复制内置编号；原始几何是公开渲染器格式，并非可直接导入的独立家具 SDK JSON。",
      ),
      refBox(d.ref),
    );
    try {
      const hm = await import("./house3d.js");
      let model =
        payload.model ??
        payload.builtinModel ??
        controller?.getBuiltinModel?.(d.id) ??
        (await hm.getBuiltinModel(d.id, d.name));
      if (model?.then) model = await model;
      if (!alive()) return;
      if (model)
        actions.append(
          button("↓ 下载内置渲染模型", "primary", () =>
            downloadJSON(model, "builtin-" + d.id + ".json"),
          ),
        );
      else
        actions.append(
          link("查看内置模型资源 ↗", meta.builtin.models, "secondary"),
        );
      if (!alive()) return;
      if (hm.mountBuiltin) {
        const c = await hm.mountBuiltin(host, d, payload.row, {
          onError: (e) => {
            if (alive()) stageStat.lastChild.textContent = e.message;
          },
        });
        if (!alive()) {
          safeDispose(c);
          return;
        }
        state.modalController = c;
        stageStat.lastChild.textContent = "独立 3D 预览";
        if (c.variants?.length) {
          const ps = el("div", "pills");
          actions.append(ps);
          selectionButtons(
            ps,
            [
              ["original", "原色"],
              ...c.variants.filter((v) => v !== "original").map((v) => [v, v]),
            ],
            (v) => c.setPalette(v),
            { cls: "palette-btn", current: payload.row?.[7] || "original" },
          );
        }
      } else {
        stageStat.lastChild.textContent = "内置组件 " + d.id;
        const pl = el("div", "empty", "内置模型 · " + d.name);
        pl.style.minHeight = "100%";
        host.append(pl);
      }
    } catch (e) {
      if (alive()) stageStat.lastChild.textContent = "内置资源暂不可用";
    }
  }
}
function handleRoute() {
  const hash = location.hash.slice(1).split("/");
  const kind = hash[0] === "houses" ? "houses" : "furniture";
  let id;
  try {
    id = decodeURIComponent(hash[1] || "");
  } catch {
    id = "";
  }
  if (kind !== state.view) {
    state.search = "";
    state.category = "";
    state.style = "";
    state.author = "";
  }
  state.view = kind;
  state.token++;
  clearController();
  if (dialog.open) dialog.close();
  app.replaceChildren();
  document
    .querySelector("#nav-furniture")
    .classList.toggle("active", kind === "furniture");
  document
    .querySelector("#nav-houses")
    .classList.toggle("active", kind === "houses");
  const item = (kind === "furniture" ? state.catalog : state.houses).find(
    (i) => i.id === id,
  );
  if (item) {
    document.title = item.name + " · 筑梦工坊";
    if (kind === "houses") houses(item);
    else furniture(item);
  } else {
    document.title = "筑梦工坊 · 作品馆";
    collection(kind);
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}
async function boot() {
  try {
    const [f, h] = await Promise.all([
      read("index.json", { cache: "no-cache" }),
      read("houses/index.json", { cache: "no-cache" }),
    ]);
    if (f.format !== "dream-catalog/1" || h.format !== "dream-houses/1")
      throw Error("不支持的素材索引格式");
    state.catalog = f.items;
    state.houses = h.items;
    handleRoute();
    window.addEventListener("hashchange", handleRoute);
  } catch (e) {
    app.replaceChildren(
      append(
        el("div", "error-card"),
        el("h2", "", "作品索引未能加载"),
        el("p", "", e.message),
        button("重试", "primary", () => location.reload()),
      ),
    );
  }
}
boot();
