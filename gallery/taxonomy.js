// Stable browsing facets. Model category, IDs and versioned files stay untouched.
// Add new uses to an existing group; never generate groups from arbitrary labels.
export const furnitureGroups = [
  ["seating", "沙发与座椅"],
  ["tables", "桌几与书案"],
  ["storage", "柜架与收纳"],
  ["beds", "床具与寝居"],
  ["lighting", "灯具照明"],
  ["decor", "装饰与生活用品"],
  ["plants", "花草绿植"],
  ["garden", "庭院与建筑装饰"],
  ["cultivation", "修炼器具"],
  ["other", "其他家具"],
];

export const furnitureStyles = [
  ["modern", "现代简约"],
  ["vintage", "中古复古"],
  ["chinese-classical", "古风中式"],
  ["xianxia", "修仙玄幻"],
  ["european", "欧式经典"],
  ["japanese", "日式和风"],
  ["rustic", "自然乡居"],
  ["unclassified", "待分类"],
];

// Legacy categories are deliberately grouped by function; order matters for
// ambiguous names such as 猫爬架 or 古风修仙 · 灯具.
const useRules = [
  ["lighting", /灯|照明|烛台/],
  ["plants", /绿植|古树|盆栽|花卉|花草|花盆|竹丛|盆景/],
  ["beds", /卧室家具|床|寝具|抱枕/],
  ["cultivation", /修炼家具|修炼器具|丹炉|炼丹|法阵|法器|蒲团/],
  ["seating", /罗汉榻|沙发|椅|石凳|长凳|坐凳/],
  ["tables", /琴案|书案|茶案|茶几|茶桌|书桌|餐桌|桌几|桌|案几/],
  ["decor", /猫爬架|宠物|茶具|香炉|屏风|挂画|摆件|装饰品|生活用品/],
  ["storage", /柜|博古架|卷轴架|书架|收纳|置物架|衣架|陈列架/],
  ["garden", /庭院|园林|建筑|栏杆|铺地|水景|假山|景观/],
];
// Store a single primary visual style per reviewed asset. An item's series or
// compatibility with another style is not its primary style.
const knownStyle = {
  "dot-record-cabinet": "vintage",
  "dot-star-moon-lamp": "modern",
  "dot-xianju-alchemy-cauldron": "xianxia",
  "dot-xianju-ancient-well": "chinese-classical",
  "dot-xianju-apothecary-cabinet": "chinese-classical",
  "dot-xianju-arched-bridge": "chinese-classical",
  "dot-xianju-bamboo-grove": "chinese-classical",
  "dot-xianju-canopy-bed": "chinese-classical",
  "dot-xianju-carved-window": "chinese-classical",
  "dot-xianju-curio-shelf": "chinese-classical",
  "dot-xianju-incense": "chinese-classical",
  "dot-xianju-landscape-scroll": "chinese-classical",
  "dot-xianju-lotus-lamp": "xianxia",
  "dot-xianju-lotus-pool": "chinese-classical",
  "dot-xianju-luohan": "chinese-classical",
  "dot-xianju-meditation-seat": "xianxia",
  "dot-xianju-moon-gate": "chinese-classical",
  "dot-xianju-moon-screen": "chinese-classical",
  "dot-xianju-pavilion": "chinese-classical",
  "dot-xianju-plum-tree": "chinese-classical",
  "dot-xianju-qin-desk": "chinese-classical",
  "dot-xianju-rockery": "chinese-classical",
  "dot-xianju-roundback-chair": "chinese-classical",
  "dot-xianju-scroll-rack": "chinese-classical",
  "dot-xianju-stone-bench": "chinese-classical",
  "dot-xianju-stone-lantern": "chinese-classical",
  "dot-xianju-stone-paving": "chinese-classical",
  "dot-xianju-stone-railing": "chinese-classical",
  "dot-xianju-tea-service": "chinese-classical",
  "dot-xianju-tea-table": "chinese-classical",
  "dot-xianju-veranda-bay": "chinese-classical",
  "dot-xianju-writing-desk": "chinese-classical",
  "studio-cabinet": "modern",
  "studio-cat-tower": "modern",
  "studio-chair": "modern",
  "studio-hydrangea": "modern",
  "studio-moon-pillow": "modern",
  "studio-orchid": "modern",
  "studio-table": "modern"
};
const styleRules = [
  ["xianxia", /修仙|玄幻|炼丹|修炼|仙侠/],
  ["chinese-classical", /古风|中式|国风|明式|新中式/],
  ["european", /欧式|法式|巴洛克|洛可可|英式/],
  ["japanese", /日式|和风|侘寂/],
  ["modern", /现代|简约/],
  ["vintage", /中古|复古/],
  ["rustic", /乡村|田园|乡居/],
];
const groupLabels = new Map(furnitureGroups);
const styleLabels = new Map(furnitureStyles);

function validStyle(tag) {
  return styleLabels.has(tag) && tag !== "unclassified";
}

export function styleLabel(tag) {
  return styleLabels.get(tag) || styleLabels.get("unclassified");
}

// Fixed option set; empty styles remain visible so the collection's gaps are
// honest and future pieces can be found under the same family.
export function styleOptions(items, primary) {
  const counts = new Map();
  for (const item of items) {
    const key = primary(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return furnitureStyles
    .filter(([id]) => id !== "unclassified" || counts.has(id))
    .map(([id,label]) => [id, `${label}（${counts.get(id) || 0}）`]);
}

export function furnitureFacets(item) {
  const category = String(item.category || "");
  const group = useRules.find(([, pattern]) => pattern.test(category))?.[0] || "other";
  const explicit = validStyle(item.primaryStyle) ? item.primaryStyle : null;
  const supplied = Array.isArray(item.styleTags) ? item.styleTags.find(validStyle) : null;
  const primary = explicit || knownStyle[item.id] || supplied
    || styleRules.find(([, pattern]) => pattern.test(category))?.[0] || "unclassified";
  return { group, groupLabel: groupLabels.get(group), primary,
    styles: [primary], styleLabels: [styleLabel(primary)] };
}

// The SDK's styleTags express what an asset can accompany, not its exclusive
// catalog classification. Do not modify those tags or construction semantics.
export function componentPrimaryStyle(row) {
  if (validStyle(row.primaryStyle)) return row.primaryStyle;
  const tags = Array.isArray(row.styleTags) ? row.styleTags.filter(validStyle) : [];
  if (row.family === "fantasy" && tags.includes("xianxia")) return "xianxia";
  if (tags.includes("chinese-classical")) return "chinese-classical";
  return tags[0] || "unclassified";
}
