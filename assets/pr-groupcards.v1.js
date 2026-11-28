/*!
 * pr-groupcards.v1.js — Purple Ruler CE 共享层：共享组「一行一 group」渲染器 v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 契约真源：后端仓 `meta/arch/ARCH-019-impl-spec.md` §2（**双消费者**：trust + school 共用一份
 * 行形状）。本文件只认那份形状，**不认调用方是谁** —— 零 trust 专有分支、零 school 专有分支。
 * 一切页面差异（哪些动作可用、按钮叫什么、卡上要不要挂一条状态说明）由调用方**注入**。
 *
 * 为什么做成共享层而不是各页抄一份（ARCH-017 §3-a）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   CE 单文件已经顶到行数棘轮上限（tests/arch/ce-loc-baseline.txt），而「按维度分桶 + 卡片网格 +
 *   空值桶 + 三态未知」这一族逻辑两个页面**逐字相同**。抄第二份的那一刻它就开始分叉，而分叉
 *   在 UI 上是无声的：两页看起来都「能用」，只是有一页把某个桶悄悄丢了。
 *
 * 版本契约（与 pr-shell.v1.js 同规矩）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   · `pr-groupcards.v1.js` 是【冻结文件名】。消费者 pin 绝对版本化 Pages URL：
 *       https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-groupcards.v1.js
 *   · bugfix（行为不变）→ 原地改 v1；结构性 / 破坏性改动 → 新建 v2 并逐页切换。
 *   · 🔴 TRUST-GROUPS-ROW(2026-09-02)是**结构性改动却原地改了 v1** —— 判据不是「改得小」,
 *     是**没有第二个消费者会被打断**:实测 `git grep renderGroupCards origin/main -- src/ custom-element/`
 *     只命中 trust 一家(school-home 在 main 上零消费,编排者 08-27 14:1x 已重界定)。
 *     v2 = 新公开 URL + allowlist 登记 + 逐页切换,在零其它消费者时买不到任何东西。
 *     ⚠️ **下一次动它之前先把那条 grep 重跑一遍** —— 这个判据会随 school 接线当天失效。
 *   · 本文件被登记在 deploy-allowlist.txt —— **不登记 = 线上 404 = 组卡整块空白**。
 *
 * 三条形状铁律（每条都有出处，别当防御性冗余删掉）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   ① **null 三态**：`capacity / enrolled / isFull` 为 null 时【不得】渲染成 `0` / `false`，
 *      也【不得】出现任何席位字样。契约 §2.3 写死这三个字段本轮恒 null —— 全库无「已报名数」
 *      的源，0 是一个**用户分辨不出是测量还是缺席**的谎。
 *   ② **空桶必须在**：分组维的值可能是 `''`（如 `subject`）。空值行照常出卡，
 *      进「未标注」桶。丢行在屏幕上和「这个组不存在」长得一模一样。
 *   ③ **维度「留位不渲染」**：维度表里列着满员维，但当**全部**行在该维上都是 null 时跳过它。
 *      日后后端补上数据就是多一档，**零结构改动**。判据是「有没有任何一行有值」，
 *      不是「值是不是真」—— 所以 `''`（未标注）算有值，`null`（未知）不算。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */

/* 维度表。顺序 = 分段控件里的按钮顺序。`isFull` 现在恒 null，按铁律③ 会被跳过（留位）。 */
const DIMS = [
  { key: 'subject', label: 'Subject', untagged: 'Subject not recorded', col: 'Subject' },
  { key: 'isFull', label: 'Availability', untagged: 'Availability not recorded', col: 'Places' },
];

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
};
const clear = (n) => { while (n && n.firstChild) n.removeChild(n.firstChild); };
const isObj = (v) => v !== null && typeof v === 'object';

/* 样式注入。宿主是 Shadow DOM，所以注进 mount 所在的 root（**不是 document.head** —— 注错地方
   的表现是「样式没生效」而不是报错，最难查的一类）。幂等锚 = 固定 id，重渲染不会越注越多。 */
const STYLE_ID = 'pr-groupcards-v1-style';
const CSS = `
.gc-wrap{display:flex;flex-direction:column;gap:0}
/* 🔴 「Group by」这排的呼吸感(MJ 2026-09-02 21:3x:「group by subject 那里留白不够显得太局促了」)。
   三件事一起给,少任何一件它还是挤:
     ① 上下留白 —— 上 18(离卡头)/ 下 20(离列头),不再靠 .gc-wrap 那个 14px 的 gap 兜(已归零,
        间距**只由这一处给**:两处各给一半是下一个人调不动它的原因);
     ② 左右吃 --pr2-pad —— 与卡头、与表格内容**同一条左缘**;原来它比列头靠左 20px,是一处不齐;
     ③ 标签与 pills 之间 gap 12(原 10),让「Group by」不像 pills 的一部分。 */
.gc-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:18px var(--pr2-pad) 20px}
.gc-bar .gc-lbl{font-size:12px;color:var(--pr2-ink-500)}
/* 🔴 TRUST-GROUPS-ROW(MJ 2026-09-02「一行一个 group」)· **视觉族 = 站内既有表**。
   行的字号 / 行高 / 分隔线 / 列头 / hover **一律由皮肤类提供**(pr2-twrap.collapsible /
   pr2-table / pr2-pcards / pr2-pc,真源 pr-design-v2.css)—— 本文件**不重定义任何一项**。
   判据不是「看起来像 Schools 表」,是**同一批 class ⇒ 逐值相同**;R-SKIN 用例逐属性比对。
   ⚠️ 下面每一条 gc-* 都只补皮肤**没有**的那部分(组头行 / 主副行 / +N / 注脚行 / 动作列),
      任何一天你想在这里写 font-size 或 border-bottom,先问「皮肤是不是已经有了」。 */
.gc-grp>th{font:500 12px/1.2 var(--pr2-serif);color:var(--pr2-ink-900);text-align:left;text-transform:none;
  letter-spacing:0;padding:15px var(--pr2-pad) 5px;border-bottom:1px solid var(--pr2-line-soft)}
.gc-grp .n{font:500 11px var(--pr2-mono);color:var(--pr2-ink-500);margin-left:8px}
.gc-nm{display:flex;flex-direction:column;gap:2px;min-width:0}
.gc-t{font:500 13px var(--pr2-mono);color:var(--pr2-ink-900);overflow-wrap:anywhere}
.gc-sub{font:400 12px/1.35 var(--pr2-sans);color:var(--pr2-ink-500);overflow-wrap:anywhere}
/* Weekly 收成一格摘要(MJ 同日「别把五个 Weekly 时间徽章堆成一坨」)。+N 的全量走 title:
   原生 tooltip = 零 JS 状态、键盘可达、不会像绝对定位弹层那样在窄屏溢出(gc-menu 那个坑)。 */
.gc-wkmore{font:500 11px var(--pr2-mono);color:var(--pr2-ink-500);background:var(--pr2-tint,rgba(0,0,0,.04));
  border-radius:999px;padding:1px 6px;margin-left:6px;white-space:nowrap}
/* 琥珀注脚行:**只给异常组**(MJ 同日拍)。它是 noteOf 有话说时才出的第二行,横跨整表宽。
   刻意不收进折叠层 —— 它是那颗禁用按钮 aria-describedby 的唯一目标,藏起来 = 屏读死角。 */
.gc-note-row>td{padding-top:0;border-bottom:1px solid var(--pr2-line-soft)}
.gc-note-row .gc-note{margin:0}
/* 🔴 带注脚的那一行**不画下边框**:皮肤给每个 td 都加了 border-bottom,留着它注脚就落在
   分隔线【下方】—— 屏幕上读起来像「下一个 group 的说明」,而它说的是上一行的事。
   实测桌面截图当场看出来的,不是防御性冗余。 */
.gc-has-note>td{border-bottom:0}
/* 多 tbody 的补偿(见 renderGroupCards 里那条疤):把皮肤 tbody tr:last-child td{border-bottom:0}
   的**原意**恢复回来 —— 组内最后一行照画分隔线,只有最后一个 group 的最后一行不画。
   不写这两行的症状是「整张表一条分隔线都没有」,而那看起来像样式没加载,不像 bug。 */
.pr2-table tbody.gc-g tr:last-child>td{border-bottom:1px solid var(--pr2-line-soft)}
.pr2-table tbody.gc-g:last-child tr:last-child>td{border-bottom:0}
/* 值是按钮的那一格(Pupils):quiet 按钮自带 9px 左内边距,不抵掉它,这一列的值会比
   同列的列头右移 9px —— 一列对不齐,整张表就不像表了。抵 margin 不抵 padding:
   padding 是点按区,削它等于把触摸目标做小(MJ 08-08 那条基线的同一件事)。 */
.pr2-table td>.pr2-btn.quiet,.pr2-pc .val>.pr2-btn.quiet{margin-left:-9px}
/* 动作列:按钮 44px 是 MJ 2026-08-08 亲拍的**全断点**触摸基线(pr-design-v2.css BUTTONS 头注),
   不许为了让行高与 Schools 齐平把它压矮。让步落在 td 的垂直 padding 上(11px → 2px),
   行高因此是 48px 而不是 66px —— 差 Schools 那张表 13px,而 44 那条一个字没动。 */
.gc-actd{padding-top:2px!important;padding-bottom:2px!important;width:1%;white-space:nowrap}
/* 值列收到内容宽,剩下的宽度全给 Group 列 —— 组名是这张表里唯一会长的那一格,
   把余量摊给等宽的日期列只会拉开一条谁也不需要的空白。 */
.gc-acts{display:flex;align-items:center;justify-content:flex-end;gap:4px}
/* ≤1024 的卡片版组头。.pr2-pcards 是皮肤的 2 列网格 ⇒ 组头必须显式跨满整行,
   否则它会占掉一个卡位、被读成「一个没有内容的组」。 */
.gc-pgrp{grid-column:1/-1;background:var(--pr2-card);padding:13px var(--pr2-pad) 3px;
  font:500 12px var(--pr2-serif);color:var(--pr2-ink-900)}
.gc-pgrp .n{font:500 11px var(--pr2-mono);color:var(--pr2-ink-500);margin-left:8px}
.pr2-pc .gc-acts{justify-content:flex-start;margin-top:10px}
.pr2-pc .gc-note{margin:9px 0 0}
.gc-note{font:600 11.5px var(--pr2-sans);color:var(--pr2-amber);white-space:normal}
.gc-tline{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.gc-wk{display:inline-flex;align-items:baseline;white-space:nowrap}
.gc-arrow{color:var(--pr2-ink-300)}
/* ⋯ 用原生 <details>：零 JS 状态、键盘可达、点外面不关也不会卡死用户（再点一次即收）。
   调用方注入的按钮**原样保留 className 与 data-***，所以宿主的事件委托一行都不用改。 */
.gc-more{position:relative}
.gc-more>summary{list-style:none;display:flex;align-items:center;justify-content:center;
  min-width:44px;min-height:44px;cursor:pointer;border-radius:8px;color:var(--pr2-ink-500);
  font:600 15px var(--pr2-sans)}
.gc-more>summary::-webkit-details-marker{display:none}
.gc-more>summary:hover{background:var(--pr2-tint,rgba(0,0,0,.04));color:var(--pr2-ink-900)}
/* 🔴 关着的 <details> 里,绝对定位的子元素**照样参与布局**(实测:open=false 时 menu 仍有
   172×112 的盒子、右沿 488 > 视口 390 ⇒ 用户【不点也横向滚】)。所以不能指望浏览器 UA 样式
   帮你把它藏起来,必须自己显式 display:none —— 这条是量出来的,不是防御性冗余。 */
.gc-more:not([open]) .gc-menu{display:none}
.gc-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:5;display:flex;flex-direction:column;
  gap:6px;padding:8px;min-width:172px;background:var(--pr2-card);border:1px solid var(--pr2-line);
  border-radius:10px;box-shadow:var(--pr2-shadow-md,0 6px 20px rgba(0,0,0,.12))}
.gc-menu .pr2-btn{width:100%;justify-content:flex-start}
/* gate #1006 r1 ①:向上翻转那一档。由 JS 在打开时按剩余空间挂 .up(见 cellsOf 里的 toggle 监听)——
   纯 CSS 判不出「壳还剩多少空间」,而这正是被裁与否的唯一变量。 */
.gc-more.up>.gc-menu{top:auto;bottom:calc(100% + 4px)}
.gc-empty{font-size:12.5px;color:var(--pr2-ink-500);margin:0}
@media (max-width:640px){
  /* 手机单列由皮肤 .pr2-pcards{grid-template-columns:1fr} 负责(TRUST-GROUPS-ROW 起),
     本层原来那条 .gc-grid 已随卡片网格一起退役 —— 别再补一条同义的,那就是第二真源。 */
  /* ⚠️ 这里【曾经】写过 right:auto + left:0,以为是在防窄屏溢出 —— 方向正好反了:
     触发器 ⋯ 贴在卡片右缘,从它的左边往右铺 172px 必然出界(实测右沿 488 / 视口 390)。
     默认的 right:0 让菜单右缘与触发器右缘对齐,反而天然在卡内。**别再"修"回来。** */
}
`;

function ensureStyle(mount) {
  const root = mount && typeof mount.getRootNode === 'function' ? mount.getRootNode() : null;
  if (!root || typeof root.querySelector !== 'function') return;
  if (root.querySelector('#' + STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  (root.head || root).appendChild(s);
}

/* 该维在这批数据上有没有值。铁律③：`''` 算有值（= 未标注，要出空桶），`null`/`undefined` 不算。 */
const dimHasSignal = (items, key) => items.some((g) => isObj(g) && g[key] !== null && g[key] !== undefined);

/* 桶名。`isFull` 是三态布尔，转成人话；其余维直接取字串。 */
function bucketOf(item, dim) {
  const raw = item[dim.key];
  if (raw === null || raw === undefined || raw === '') return { key: '￿', label: dim.untagged };
  if (dim.key === 'isFull') return raw === true ? { key: 'full', label: 'Full' } : { key: 'open', label: 'Places available' };
  const s = String(raw);
  return { key: s, label: s };
}

/* 每周上课时刻,**收成一格摘要**(TRUST-GROUPS-ROW,MJ 2026-09-02「别把五个 Weekly 时间徽章堆成一坨」)。
   格里只印**第一段**,其余压成 `+N`,全量挂 `+N` 的 title —— 一行一 group 的表里,Weekly 是最
   容易把列宽撑爆的一格(生产实测有 5 段的组)。
   🔴 N 数的是**滤过之后**的段数,不是 `weeklySlots.length`:半截/NaN 槽位被 slotTextOf 滤成 ''
   (gate #903 r1 ① 单源判据),它们既不出文本也不该被计进 `+N` —— 否则 `+2` 背后可能一段都没有。
   取不到任何合法段 → 退 `schedule` 预聚合串 → 都没有 → em dash,**不编造时间**。 */
function weeklyInto(box, item) {
  const texts = (Array.isArray(item.weeklySlots) ? item.weeklySlots : []).map(slotTextOf).filter(Boolean);
  if (!texts.length) {
    box.appendChild(el('span', null, (typeof item.schedule === 'string' && item.schedule.trim() !== '') ? item.schedule : '—'));
    return;
  }
  box.appendChild(el('span', null, texts[0]));
  if (texts.length > 1) {
    const more = el('span', 'gc-wkmore', '+' + (texts.length - 1));
    /* title 是**补充**不是唯一载体:第一段本身已经是真文本。全量同时给 title 与 aria-label,
       因为 hover 与读屏是两条路,只给一条就等于对另一半用户把其余时段藏了。 */
    more.setAttribute('title', texts.join(' / '));
    more.setAttribute('aria-label', texts.slice(1).join(' / '));
    box.appendChild(more);
  }
}

/* 槽位文本【单源判据】(gate #903 r1 ①):weekday 与 time 都得是 trim 后非空的**真字符串**
   才算一个槽位;半截槽位(只 day / 只 time)、NaN、数字、null 一律不算数 ⇒ ''(调用方过滤)。
   副行与 meta 的 Weekly chips 共用这一条 —— 判据长两份,修一处漏一处(#903 r1 的病根)。 */
function slotTextOf(s) {
  if (!isObj(s)) return '';
  const wd = typeof s.weekday === 'string' ? s.weekday.trim() : '';
  const tm = typeof s.time === 'string' ? s.time.trim() : '';
  return wd && tm ? wd + ' ' + tm : '';
}

/* ── 日期归一(TRUST-GROUPS-ROW,MJ 2026-09-02 批「日期归一 dd MMM yyyy」)──
   病:`startDateStr` 是 `d MMM yyyy`、`endDate` 是 ISO `YYYY-MM-DD`(两侧命名与形状本来就不一致,
   编排者 08-26 裁「不做 breaking」)。卡片布局里分两行还不扎眼,**排进同一格 `20 Apr 2026 → 2026-08-28`
   就是一眼的坏**。这里只动**显示**,契约键一个字没改。

   两道门照旧(gate pages#885 r1①/r2① 立的判据,原样搬过来,只是多认一种输入形状):
     ① 形状 —— 只认 `d MMM yyyy`(日 1-2 位不补零,全站 helper 定稿)与 `YYYY-MM-DD` 两种;
     ② 这一天真的存在吗 —— 拿 (y, monthIndex, d) 构造 Date 再**逐个回读**,越界日 / 非闰年 2/29 一律拒。
   🔴 判据是**形状校验不是字符过滤**:两种形状都不合就整条丢弃退 `—`,**绝不回显原串** ——
      回显等于把一个我们判不出含义的值当成日期给管理员看。
   ⚠️ 刻意不用 `new Date(字符串)`:非 ISO 串的解析在规范里是 implementation-defined,
      某个引擎不认就会 NaN ⇒ **合法值被误伤**。构造器形式无此歧义;全程本地时区,不混 UTC getter。 */
const DD_MMM_YYYY = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})$/;
const ISO_YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const MMM = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDay(y, mi, d) {
  if (!(mi >= 0 && mi <= 11)) return '';
  const probe = new Date(y, mi, d);
  return (probe.getFullYear() === y && probe.getMonth() === mi && probe.getDate() === d) ? d + ' ' + MMM[mi] + ' ' + y : '';
}
/* 🔴 **两端同一道门:两个字段都收两种形状,输出一律归一成 `d MMM yyyy`**
   (gate #1006 r3 裁定 ——「宽进严出」两边对称)。

   ⚠️ **这条裁定覆盖了 gate pages#885 r2① 的一半**:那次判过「ISO 喂给 `startDateStr` 必须显示 `—`」,
      判据是「契约冻的是 `d MMM yyyy` 这一种写法」。本轮改判为两种都收 —— 我在 r3 主张过维持严进
      并写了理由,**编排者 r3 重申裁定,该主张作废**。这一段留着是为了让那次判决的作废**有据可查**,
      不是静默消失:下一个人看到 `?badstart=iso` 那格从「必须 —」翻成「必须归一」,能在这里读到为什么。
   ⚠️ **宽进宽的是形状,不是校验力**:两种形状都要过存在性回读(越界日 / 平年 2/29 / 0 号一律拒)。
   ⚠️ 判据仍是形状校验不是字符过滤:两种都不合就整条丢弃退 `—`,**绝不回显原串**。 */
function dateOrDash(v) {
  if (typeof v !== 'string') return '—';
  const d = DD_MMM_YYYY.exec(v);
  if (d) return fmtDay(Number(d[3]), MMM.indexOf(d[2]), Number(d[1])) || '—';
  const i = ISO_YMD.exec(v);
  return i ? (fmtDay(Number(i[1]), Number(i[2]) - 1, Number(i[3])) || '—') : '—';
}

/* 固定列名。`Places` 是本层自有的席位列(铁律①:capacity/enrolled/isFull 恒 null 时整列不出现),
   其余列名由调用方经 metaOf 注入 —— 本层**不认识** Pupils/Extend/Remove 里的任何一个。
   ⚠️ 调用方若注入一个也叫 `Places` 的 label,会与本层这列撞名并被合并成一列。今天零命中
      (唯一消费者注入的是 `Pupils`),写在这里是给下一个人的提醒,不是已发生的缺陷。 */
const PLACES = 'Places';
const FIXED = ['Group', 'Subject', 'Weekly', 'Dates'];

/* 列并集:固定五列 +(有席位数据才出的)Places + 注入列按**首次出现顺序**。
   为什么要并集而不是「每行各画各的」:行式布局里列必须跨行对齐,某行缺一格就得**留一个空格子**,
   不能把后面的格子顶上来 —— 顶上来的那一行会把整张表读错位。 */
function colsOf(recs, dim) {
  /* 🔴 **当前分组维那一列不出**(TRUST-GROUPS-ROW):按 Year group 分组时,组头每隔几行就写着 Y10,
     再给 24 行各留一个写着 Y10 的格子,是同一件事说两遍 —— 在 24 行的表里,重复比缺失更伤可扫性。
     切到 Subject 维时 Year 列自己回来、Subject 列让位,列因此跟着「你现在按什么看」走。 */
  const skip = (dim && dim.col) || '';
  const cols = FIXED.filter((c) => c !== skip);
  if (skip !== PLACES && recs.some((r) => r.g.isFull === true || r.g.isFull === false)) cols.push(PLACES);
  recs.forEach((r) => r.extra.forEach((m) => {
    const label = String(m.label || '');
    if (label && cols.indexOf(label) < 0) cols.push(label);
  }));
  return cols;
}

/* 一行的内容元素。**返回内容元素,不含 <td>/<div> 包壳** —— 表版与卡片版各包各的壳,
   行数据只写一遍(与站内 _dataTable 的姿态逐字相同)。
   🔴 表版与卡片版**同时在 DOM 里**(靠皮肤的断点切显隐),所以两次调用生成的 id 必须不同 ——
      `o._seq++` 天然保证;别把它改成按 groupId 拼死的 id,那会造出重复 id 而 aria 指向第一个。
   返回 `{cells, note}`:cells 长度恒 = cols.length + 1(末位是动作列),note 可能为 null。 */
function cellsOf(rec, o, cols) {
  const item = rec.g;
  const gid = item.groupId == null ? '' : String(item.groupId);
  const subj = typeof item.subject === 'string' ? item.subject.trim() : '';
  const nm = typeof item.name === 'string' ? item.name.trim() : '';
  /* 主行**永远有内容**:gid 缺失退 subject 再退 name 再退 `—` —— 一行没有标题,
     在 24 行的表里就是一条无法被指认的横线。 */
  const main = gid || subj || nm || '—';

  const c0 = el('div', 'gc-nm');
  const top = el('div', 'gc-tline');
  top.appendChild(el('span', 'gc-t', main));
  /* 调用方注入的状态徽章(pages#960 gate r1① 逼出来的槽)。为什么必须住在本层:页面只能经
     metaOf 注文本,那条路渲染成裸 `<span>`(无 class 无 title)⇒ 页内造不出「徽章 + hover 整句」。
     ⚠️ 徽章**可以是那颗禁用按钮的 aria 目标**(见下面 describedBy):noteOf 被摘掉时
        (「一件事说一遍」),解释就只剩这颗徽章的 title。 */
  let tagId = '';
  const tag = typeof o.tagOf === 'function' ? o.tagOf(item) : null;
  if (isObj(tag) && tag.text) {
    const t = el('span', 'pr2-pill' + (tag.className ? ' ' + tag.className : ''), String(tag.text));
    if (tag.title) t.setAttribute('title', String(tag.title));
    tagId = 'gct-' + gid.replace(/[^A-Za-z0-9_-]/g, '') + '-' + (o._seq++);
    t.id = tagId;
    top.appendChild(t);
  }
  c0.appendChild(top);
  /* 副行 = `name`。它在卡片时代是被 gid 顶掉的(只在 gid 缺失时才上场),行式下有了容身处。
     与主行相同就不重复印。 */
  if (nm && nm !== main) c0.appendChild(el('span', 'gc-sub', nm));

  const wk = el('span', 'gc-wk');
  weeklyInto(wk, item);
  const dates = el('span', 'date');
  dates.appendChild(el('span', null, dateOrDash(item.startDateStr)));
  dates.appendChild(el('span', 'gc-arrow', ' → '));
  dates.appendChild(el('span', null, dateOrDash(item.endDate)));

  /* 调用方注入的一条状态说明(trust 用它说「已申请移除」)。本层不知道它是什么,只负责显示,
     并把 id 交给动作,好让被禁用的按钮 aria-describedby 指得过去。
     🔴 说明与徽章**至少要有一个**能被禁用按钮指到:noteOf 优先(句子完整),没有就退到徽章。 */
  let noteEl = null;
  let noteId = '';
  const note = typeof o.noteOf === 'function' ? o.noteOf(item) : null;
  if (isObj(note) && note.text) {
    noteId = 'gcn-' + gid.replace(/[^A-Za-z0-9_-]/g, '') + '-' + (o._seq++);
    noteEl = el('p', 'gc-note', note.text);
    noteEl.id = noteId;
  }
  const describedBy = noteId || tagId;

  /* 固定列按 cols 实际给的顺序取 —— 当前分组维那一列已被 colsOf 摘掉,这里跟着摘,
     否则格子会比表头多一个,整行往右错一列(错列在屏幕上不报错,只是每个值都读错)。 */
  const fixedCell = {
    Group: c0,
    Subject: el('span', null, subj),
    Weekly: wk,
    Dates: dates,
  };
  const cells = cols.filter((c) => FIXED.indexOf(c) >= 0).map((c) => fixedCell[c]);
  cols.filter((c) => FIXED.indexOf(c) < 0).forEach((label) => {
    /* 🔴 铁律① 席位:capacity/enrolled/isFull 为 null 时**不得**渲染成 0/false,也不得出现任何
       席位字样 —— 整列由 colsOf 挡在外面,走到这里说明至少有一行是真布尔;这一行仍可能是 null,
       那就是一个**空格子**(不是 `—`:`—` 在本表里读作「有这件事但取不到值」)。 */
    if (label === PLACES) {
      cells.push(el('span', null, (item.isFull === true || item.isFull === false) ? (item.isFull ? 'Full' : 'Available') : ''));
      return;
    }
    const m = rec.extra.filter((x) => String(x.label || '') === label)[0];
    if (!m) { cells.push(el('span', null, '')); return; }
    /* 行的**值可以是一颗按钮**:Trust 的「N pupils」既是数字也是打开学生名单弹层的唯一入口,
       而那个弹层里装着 Remove pupil 这条已上线的写路径。降成纯文本 = 数字对了、功能没了。 */
    if (isObj(m.action)) { cells.push(buttonOf(m.action, item, describedBy)); return; }
    /* 🔴 gate #1006 r1 ②:**没有可用入口 ≠ 这一格不存在**。
       判据用 `'text' in m` 而不是 `m.text == null`,因为这两件事必须分得开:
         · 给了 `text`(哪怕是 null)= 调用方要在这里说一句话 ⇒ 照说,null 退 `—`;
         · 只给了 `label` + 一个取不到的 `action` = 这一行没有可用的入口 ⇒ **留一个空格子**。
       退 `—` 在本表里读作「有这件事但取不到值」,而列头已经说了这一格是什么 ⇒ 空格才是实话。
       关键是**格子还在**:列是固定的,少一格整行就右移一列(错列在屏幕上不报错,只是每个值都读错)。 */
    cells.push(el('span', null, ('text' in m) ? String(m.text == null ? '—' : m.text) : ''));
  });

  const acts = el('div', 'gc-acts');
  const primary = typeof o.primaryAction === 'function' ? o.primaryAction(item) : null;
  const menu = (typeof o.menuActions === 'function' ? (o.menuActions(item) || []) : []).filter(isObj);
  if (isObj(primary)) acts.appendChild(buttonOf(primary, item, describedBy));
  if (menu.length) {
    /* ⋯ 用原生 <details>:零 JS 状态、键盘可达、点外面不关也不会卡死用户(再点一次即收)。
       调用方注入的按钮**原样保留 className 与 data-***,所以宿主的事件委托一行都不用改。 */
    const more = el('details', 'gc-more');
    const sum = document.createElement('summary');
    sum.textContent = '⋯';
    /* 屏读用户听到的必须是动作,不是三个点。一屏有 24 行,所以带上 groupId 区分。 */
    sum.setAttribute('aria-label', 'More actions' + (gid ? ' for ' + gid : ''));
    more.appendChild(sum);
    const box = el('div', 'gc-menu');
    menu.forEach((a) => box.appendChild(buttonOf(a, item, describedBy)));
    more.appendChild(box);
    /* 🔴 gate #1006 r1 ①(P1,实测末行菜单被裁):`.pr2-twrap` 是 `overflow-x:auto`,
       而按规范**一轴非 visible 时另一轴的 visible 被计算成 auto** ⇒ 纵轴也成了裁剪容器。
       菜单是绝对定位、默认向下展开,末行那几个因此被壳裁掉 —— **z-index 救不了,裁剪不是层叠问题**。
       修法 = 打开时量一次剩余空间,哪边够朝哪边。
       ⚠️ 刻意**不改** `.pr2-twrap` 的 overflow:它是站内共享皮肤类,同一个 shadow root 里
          Schools / Team 两张表也在用 —— 为我这一处去掉它们的横滚保护,是拿别人的行为换我的方便。
       ⚠️ 也**不做「壳内留底衬」**:菜单高度随动作条数变(3~4 条),写死的底衬迟早对不上,
          而对不上的那天它是静默的(又一次被裁,没有任何东西会红)。
       ⚠️ 两边都不够时**保持向下**:此刻壳本身比菜单还矮,翻上去一样看不全,
          朝一个固定方向至少是可预期的。 */
    const place = () => {
      if (!more.open) return;
      /* GC-KEBAB-1 互斥(TRU-MENU-EXCLUSIVE,MJ 2026-09-05 17:48 截图报障)——判据见文件头 §GC-KEBAB。
         挂 toggle 而不是 click:toggle 是**所有**打开路径的汇合点(鼠标点、键盘 Enter、
         宿主 `d.open = true`),挂 click 只盖得住第一种。 */
      more.getRootNode().querySelectorAll('details.gc-more[open]')
        .forEach((o) => { if (o !== more) o.open = false; });
      const clip = typeof more.closest === 'function' ? more.closest('.pr2-twrap') : null;
      const t = (typeof more.getBoundingClientRect === 'function') ? more.getBoundingClientRect() : null;
      /* 🔴 TRU-MENU-OVERFLOW(MJ 2026-09-06 报障):原来这里是
         `if (!clip) return;  // 卡片版没有裁剪壳 => 保持默认向下`。
         **「看不见」不需要裁剪** —— <=1024 卡片版确实没有 `.pr2-twrap`,但菜单是绝对定位,
         末几张卡打开时整块落到视口下沿之外。实测(`?groups` 最后一张卡):
           · tablet 810x1080 -> 菜单 948-1110,底部 30px 出屏,Remove group 被切掉半截;
           · mobile 390x664  -> 菜单 668-830,**top 就已经大于 innerHeight**,整块 162px 全在屏外
             => 点了 ⋯ 屏幕上一个像素都不变,与「这颗按钮坏了」逐字同形。
         => 没有壳时参照系换成**视口**,判据与有壳时逐字同构:哪边够朝哪边,两边都不够保持向下。
         ⚠ 有壳时**不改**成「壳 ∩ 视口」:那会动表版既有行为,而表版此刻没有报障 ——
            壳整体滚出视口是另一个洞,留给它自己的单,不在这一刀里顺手改。
         ⚠ 也**不用** `scrollIntoView`:它会在用户没要求时滚动页面,而且把「被裁」这个形状
            洗掉 —— 下次再出屏就没有任何东西会红。 */
      const vh = (self.visualViewport && self.visualViewport.height) || self.innerHeight || 0;
      /* 🔴 gate #1088 r1 ③:「判不出来」要**真的退回不翻转**,而不是只 return。
         只 return 的话,同一颗菜单「先成功上翻 → 再在量不到参照系时重开」会**继续朝上**,
         而那一次我们并没有任何依据说它该朝上 —— 上一次的判断被当成了这一次的结论。
         ⇒ 先摘掉 `.up` 再退出。同族判据:「恢复/重放型状态必须同时钉反向」。
         `getBoundingClientRect` 也做存在性检查:壳在但量不到 = 判不出,同样退回不翻转,
         **不回落到视口** —— 回落等于在表版上悄悄换了参照系。 */
      const cr = (clip && typeof clip.getBoundingClientRect === 'function') ? clip.getBoundingClientRect() : null;
      const c = clip ? cr : (vh ? { top: 0, bottom: vh } : null);
      /* gate #1088 r2 ②:`more` 自己的 rect 也进保护 —— 三个几何来源(自身 / 壳 / 视口)
         同一姿态,少一个就是「判不出却照样算」。任一判不出 ⇒ 摘 `.up` 退回默认向下。 */
      if (!t || !c) { more.classList.remove('up'); return; }
      const need = (box.offsetHeight || 0) + 8;
      const down = c.bottom - t.bottom;
      const up = t.top - c.top;
      /* 🔴 gate #1088 r1 ②:判据是 `up >= need`,不是 `up > down`。
         后者只要求「上方比下方大」—— `need=80 / down=30 / up=60` 时两边都放不下,它仍然翻上去,
         而翻上去一样看不全,还多丢一个「方向可预期」。**两边都不够 ⇒ 保持向下**:
         这句话头注里从 #1006 起就写着,实现直到这一单才对上。 */
      more.classList.toggle('up', down < need && up >= need);
    };
    /* 翻转判定挂在 `toggle` 上:菜单要先铺开(`display` 从 none 变出来)才量得到真高度,
       同步阶段 `offsetHeight` 是 0。⇒ **落位发生在打开后的下一帧**,用例的探针因此取 350ms
       而不是 0ms —— 量 0ms 是在量还没落位的中间态。那一帧确实朝下,是这个修法明码的代价。
       ⚠️ 我一度以为「合成点击下 toggle 根本不派发」,还为此补了一条 click + rAF 的触发。
          **破坏验证证伪了它**:把那条 click 删掉、只留 toggle,用例照样绿(变异 M12b 存活)——
          说明 toggle 一直在派发,不派发的结论来自我把探针放在了 0ms。冗余那条已删。
       ★ 判据:**变异存活先怀疑变异本身,也怀疑上一次的诊断** —— 我这次两样都中了。 */
    more.addEventListener('toggle', place);
    acts.appendChild(more);
  }
  cells.push(acts);
  return { cells, note: noteEl };
}

function buttonOf(spec, item, noteId) {
  const b = el('button', 'pr2-btn quiet' + (spec.className ? ' ' + spec.className : ''), spec.label || '');
  b.type = 'button';
  if (spec.dataset && isObj(spec.dataset)) {
    Object.keys(spec.dataset).forEach((k) => b.setAttribute('data-' + k, String(spec.dataset[k])));
  }
  if (spec.disabled) {
    /* 禁用而**不是隐藏**：按钮消失会被读成「这个功能没了」，而真相通常是「已经申请过了」。
       aria-describedby 指到卡上那条说明 —— 否则一个 disabled 按钮对屏读用户就是纯粹的死角。 */
    b.disabled = true;
    b.setAttribute('aria-disabled', 'true');
    if (noteId) b.setAttribute('aria-describedby', noteId);
  }
  return b;
}

/**
 * renderGroupCards — 把契约 §2.1 的行渲染成「分段控件切维 + 一张表,一行一 group」。
 *
 * 形态(TRUST-GROUPS-ROW,MJ 2026-09-02「一行一个 group」):
 *   >1024  = 单张 `pr2-table`,列 = 固定五列(Group/Subject/Year/Weekly/Dates)+ 有数据才出的
 *            Places + 调用方注入列 + 动作列;分桶走**整行组头**,不拆多表(拆了列就跨桶错位)。
 *   ≤1024  = 皮肤自带的 `.pr2-pcards` 卡片版(与站内 Schools / Team 逐字同款),本层零断点代码。
 *
 * @param {Element} mount  渲染容器（会被清空）。必须已在文档/ShadowRoot 里，样式才注得进去。
 * @param {Object}  opts
 *   @param {Array}    opts.items         契约 §2.1 行数组。非数组 → 当空处理（fail-closed）。
 *   @param {string}  [opts.activeDim]    当前主维 key。调用方存它并在 onDimChange 里更新 ——
 *                                        组件不持有状态，宿主重渲染才不会把用户切的维打回默认。
 *   @param {Function}[opts.onDimChange]  fn(dimKey)：用户点了分段控件。
 *   @param {Function}[opts.noteOf]       fn(item) → {text} | null：卡上一条状态说明。
 *   @param {Function}[opts.tagOf]        fn(item) → {text, title?, className?} | null：标题下的状态徽章
 *                                        (`pr2-pill`)。不传 = 一个字节都不变。徽章会在没有 noteOf 时
 *                                        充当禁用按钮的 aria-describedby 目标。
 *   @param {Function}[opts.primaryAction]fn(item) → 按钮 spec | null：卡底显式那颗。
 *   @param {Function}[opts.menuActions]  fn(item) → 按钮 spec 数组：收进 ⋯ 的那些。
 *   @param {Function}[opts.metaOf]      fn(item) → [{label, text}] 或 [{label, action:<按钮 spec>}]：
 *                                       追加在固定五列之后的**注入列**。**页面差异走这里，不进本文件。**
 *                                       列名取自 label,按首次出现顺序;某行缺这个 label ⇒ 该行留一个
 *                                       **空格子**(不是把后面的格子顶上来 —— 顶上来整行就错列了)。
 *   按钮 spec = { label, className, disabled?, dataset? }。**动作全由调用方给**，
 *   组件不认识 Pupils/Extend/Remove 里的任何一个。
 * @returns {{dims: Array<string>, activeDim: string, buckets: number}} 渲染实况（供调用方留痕/测试）。
 */
/* GC-KEBAB-2/3 外点关 + Esc —— 判据见文件头 §GC-KEBAB。
   🔴 挂 **根域(shadowRoot)** 不是挂 `mount`:菜单外的"任意处"包括页头/侧栏,
      挂 mount 的话点那些地方关不掉,而**没有任何用例会因此变红**(它们都在 mount 里点)。
   ⚠️ **capture 这一项本守卫【不证】**(2026-09-05 破坏验证 M8 实测):把 `true` 改成 `false`,
      21 条 GC-KEBAB **全绿**。原因是监听挂在 shadowRoot 上、事件在 shadow 树【内部】不发生重定向
      ⇒ 冒泡阶段拿到的 target 一样准。「事件冒到 document 时 target 已被重定向」那条论证
      只对 **document 级**监听成立 —— 它是我们**不挂 document** 的理由,不是挂 capture 的理由,
      两件事我一度混成一件。保留 `true` 只是防将来有人在中途 `stopPropagation`,
      **这属于没有反例支撑的防御,别把它写成判据**。
   🔴 幂等闸置在**接完之后**:renderGroupCards 每次渲染都会跑,不挡就一轮叠一层监听。 */
function wireKebabRoot(mount) {
  const root = mount && typeof mount.getRootNode === 'function' ? mount.getRootNode() : null;
  if (!root || typeof root.addEventListener !== 'function' || root.__gcKebabWired) return;
  const closeAll = () => root.querySelectorAll('details.gc-more[open]').forEach((o) => { o.open = false; });
  root.addEventListener('click', (e) => {
    const t = e.target;
    /* 点在**某个菜单内**(含它自己的 summary)⇒ 一个都不关:关自己会让菜单在动作被读到之前
       就合上,关别人是 toggle 那条的活。点在外面 ⇒ 全关。 */
    if (t && typeof t.closest === 'function' && t.closest('details.gc-more')) return;
    closeAll();
  }, true);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); }, true);
  root.__gcKebabWired = true;
}

export function renderGroupCards(mount, opts) {
  const o = isObj(opts) ? opts : {};
  wireKebabRoot(mount);
  const items = (Array.isArray(o.items) ? o.items : []).filter(isObj);
  ensureStyle(mount);
  clear(mount);
  o._seq = 0;

  const wrap = el('div', 'gc-wrap');
  if (!items.length) { mount.appendChild(wrap); return { dims: [], activeDim: '', buckets: 0 }; }

  /* 铁律③：只渲染「这批数据上有信号」的维。全 null 的维**留位不渲染**。 */
  const live = DIMS.filter((d) => dimHasSignal(items, d.key));
  const dims = live.length ? live : [DIMS[0]];
  const wanted = typeof o.activeDim === 'string' ? o.activeDim : '';
  const dim = dims.filter((d) => d.key === wanted)[0] || dims[0];

  /* 只有一个维可切时不出控件：一个只有单个按钮的分段控件是纯噪音。 */
  if (dims.length > 1) {
    const bar = el('div', 'gc-bar');
    bar.appendChild(el('span', 'gc-lbl', 'Group by'));
    const seg = el('div', 'pr2-seg');
    dims.forEach((d) => {
      const b = el('button', 'gc-dim' + (d.key === dim.key ? ' is-active' : ''), d.label);
      b.type = 'button';
      b.setAttribute('data-dim', d.key);
      b.setAttribute('aria-pressed', d.key === dim.key ? 'true' : 'false');
      if (typeof o.onDimChange === 'function') b.addEventListener('click', () => o.onDimChange(d.key));
      seg.appendChild(b);
    });
    bar.appendChild(seg);
    wrap.appendChild(bar);
  }

  /* 每行先把注入 meta 取一次并**随行带走**:列并集要它、渲染也要它,而 metaOf 是调用方的回调,
     调用两次等于让调用方的判据跑两遍(今天无副作用,但那是它的自由不是我的假设)。 */
  const recs = items.map((g) => ({ g, extra: (typeof o.metaOf === 'function' ? (o.metaOf(g) || []) : []).filter(isObj) }));

  /* 分桶。`'￿'` 排序键让「未标注」桶恒在最后 —— 它是兜底不是内容，排在中间会打断字母序。 */
  const buckets = new Map();
  recs.forEach((r) => {
    const b = bucketOf(r.g, dim);
    if (!buckets.has(b.key)) buckets.set(b.key, { label: b.label, rows: [] });
    buckets.get(b.key).rows.push(r);
  });
  const keys = [...buckets.keys()].sort();
  const cols = colsOf(recs, dim);

  /* 🔴 **一张表,不是每桶一张**(TRUST-GROUPS-ROW 的关键一刀)。每桶各起一个 <table> 的话,
     每张表各自算列宽 ⇒ 桶与桶之间列边界错开,24 行看下来像三张不同的表 = 一眼违和。
     分桶改由**整行组头** `<tr class="gc-grp"><th colspan scope="colgroup">` 承担,列因此跨全表对齐。
     ⚠️ 壳与站内 _dataTable 逐字同款(pr2-twrap.collapsible + pr2-table / pr2-pcards + pr2-pc):
        ≤1024 切卡片版是**皮肤自带**的,本层一个断点都不用写。 */
  const twrap = el('div', 'pr2-twrap collapsible');
  const table = el('table', 'pr2-table');
  const thead = el('thead');
  const htr = document.createElement('tr');
  cols.forEach((c) => { const th = document.createElement('th'); th.textContent = c; htr.appendChild(th); });
  /* 动作列没有列名(列头写「Actions」在 24 行的表里是纯噪音),但读屏得知道这一列是什么。 */
  const thA = document.createElement('th'); thA.setAttribute('aria-label', 'Actions'); htr.appendChild(thA);
  thead.appendChild(htr);
  table.appendChild(thead);
  /* 🔴 **一个 group = 一个 `<tbody class="gc-g">`**,不是全表一个 tbody。理由是归属:
     异常组会多出一条琥珀注脚行,它必须和它解释的那一行属于同一个可指认的块 —— 否则
     「这一行连同它的说明」在 DOM 上就没有载体(用例也只能靠相邻性去猜,那是最脆的一种断言)。
     ⚠️ 代价写在下面 CSS 里:多 tbody 会让皮肤的 `tbody tr:last-child` 从「整表最后一行」
        变成「每个 group 的最后一行」⇒ 分隔线会全表消失。那两行补偿是**恢复皮肤原意**,不是新样式。 */
  const cards = el('div', 'pr2-pcards');
  const span = String(cols.length + 1);

  keys.forEach((k) => {
    const b = buckets.get(k);
    const n = b.rows.length + (b.rows.length === 1 ? ' group' : ' groups');
    const gtr = el('tr', 'gc-grp');
    const gth = document.createElement('th');
    gth.setAttribute('colspan', span);
    gth.setAttribute('scope', 'colgroup');
    gth.appendChild(el('span', null, b.label));
    gth.appendChild(el('span', 'n', n));
    gtr.appendChild(gth);
    const gheadBody = el('tbody', 'gc-grph');
    gheadBody.appendChild(gtr);
    table.appendChild(gheadBody);
    const pgh = el('div', 'gc-pgrp');
    pgh.appendChild(el('span', null, b.label));
    pgh.appendChild(el('span', 'n', n));
    cards.appendChild(pgh);

    b.rows
      .slice()
      .sort((x, y) => String(x.g.subject || x.g.groupId || '').localeCompare(String(y.g.subject || y.g.groupId || '')))
      .forEach((r) => {
        /* 表版与卡片版**各建一份 DOM**(同站内 _dataTable):一个节点进不了两棵树,
           而两版同时在 DOM 里、靠断点切显隐。cellsOf 调两次 ⇒ 两份 id 各自唯一(o._seq)。 */
        const tv = cellsOf(r, o, cols);
        const gbody = el('tbody', 'gc-g');
        const tr = el('tr', tv.note ? 'gc-has-note' : null);
        tv.cells.forEach((node, ix) => {
          const td = document.createElement('td');
          if (ix === tv.cells.length - 1) td.className = 'gc-actd';
          td.appendChild(node);
          tr.appendChild(td);
        });
        gbody.appendChild(tr);
        /* 琥珀注脚**只给异常组**(MJ 2026-09-02 拍):noteOf 没话说就一行都不加。
           全给的话它就不再是「这一行有事」的信号,而是每行都有的装饰。 */
        if (tv.note) {
          const ntr = el('tr', 'gc-note-row');
          const ntd = document.createElement('td');
          ntd.setAttribute('colspan', span);
          ntd.appendChild(tv.note);
          ntr.appendChild(ntd);
          gbody.appendChild(ntr);
        }
        table.appendChild(gbody);

        const cv = cellsOf(r, o, cols);
        const pc = el('div', 'pr2-pc');
        const r1 = el('div', 'r1');
        r1.appendChild(cv.cells[0]);
        pc.appendChild(r1);
        cols.slice(1).forEach((label, ix) => {
          const v = cv.cells[ix + 1];
          /* 空格子在表里必须**留位**(不留位整行会错列),在卡片里必须**省掉**
             (卡片是一格一行,留一条只有标签没有值的行等于凭空说「这件事没有」)。 */
          if (!v.firstChild && !v.textContent) return;
          const r2 = el('div', 'r2');
          r2.appendChild(el('span', 'lbl', label));
          const val = el('span', 'val');
          val.appendChild(v);
          r2.appendChild(val);
          pc.appendChild(r2);
        });
        if (cv.note) pc.appendChild(cv.note);
        const acts = cv.cells[cv.cells.length - 1];
        if (acts.firstChild) pc.appendChild(acts);
        cards.appendChild(pc);
      });
  });

  twrap.appendChild(table);
  wrap.appendChild(twrap);
  wrap.appendChild(cards);

  mount.appendChild(wrap);
  return { dims: dims.map((d) => d.key), activeDim: dim.key, buckets: keys.length };
}

/* dual 模式：ES export（消费主路径）+ window.PRGroupCards 兜底（供 <script type="module"> 全局消费者）。
   与 pr-shell.v1.js 同规矩，两者并存不冲突。 */
try {
  if (typeof window !== 'undefined') {
    window.PRGroupCards = Object.assign(window.PRGroupCards || {}, { renderGroupCards });
  }
} catch (_) { /* no-op */ }
