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
const knownStyle = {
  "dot-record-cabinet": ["vintage"],
  "dot-star-moon-lamp": ["modern"],
  "studio-cabinet": ["modern"],
  "studio-cat-tower": ["modern"],
  "studio-chair": ["modern"],
  "studio-hydrangea": ["modern"],
  "studio-moon-pillow": ["modern"],
  "studio-orchid": ["modern"],
  "studio-table": ["modern"],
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

export function furnitureFacets(item) {
  const category = String(item.category || "");
  const group = useRules.find(([, pattern]) => pattern.test(category))?.[0] || "other";
  // Explicit tags are optional in future index entries; existing records are
  // classified without rewriting the versioned model or its checksum.
  const supplied = Array.isArray(item.styleTags)
    ? item.styleTags.filter(tag => styleLabels.has(tag) && tag !== "unclassified")
    : [];
  const styles = supplied.length ? supplied
    : knownStyle[item.id] || (String(item.id || "").startsWith("dot-xianju-")
      ? ["chinese-classical", "xianxia"]
      : styleRules.filter(([, pattern]) => pattern.test(category)).map(([tag]) => tag));
  const normalized = [...new Set(styles.length ? styles : ["unclassified"])];
  return { group, groupLabel: groupLabels.get(group), styles: normalized,
    styleLabels: normalized.map(tag => styleLabels.get(tag)) };
}
