/**
 * pr-calendar.v1.js — 共享「课表日历」渲染器(**mount 形**)。
 * 契约:CT-033 v1.0 §四(Architect 2026-09-06 07:5x 冻结)。立意 = 双消费者共用一份形状,
 * 页面差异全部由调用方注入 —— 同 `pr-groupcards.v1.js` / `pr-scrcards.v1.js` 的上收先例。
 *
 * 消费者:`school-home`(从页内 `_renderCalendar` 迁入)+ `trust-dashboard`(TRU-CAL-SHARED)。
 *
 * ── 🔴 为什么是 mount 形而不是返回 HTML 串(本件与 school 原实现最大的一处不同)──
 * school 页内版是 `body.innerHTML = 模板串`,数据靠 `esc()` 拼进去。那在 school 里不是漏洞,
 * 但 **trust-dashboard 的安全律更严**,文件头逐字写着:
 *     `:69`  innerHTML is used ONLY for the static, author-written shell (never with data).
 *     `:536` safe DOM builders (data is ALWAYS textContent, never innerHTML).
 * ⇒ 带数据的 HTML 串进不了 trust。所以上收**不是搬运,是改写**:整个渲染层从字符串拼接
 *    换成 DOM 构建,`ygBadge` 这类返回 HTML 片段的 helper 也一并改成返回元素。
 * ★ 判据:**共享件的形态要取两个消费者里更严的那一边** —— 取松的那边等于把一端的
 *   安全律降到另一端,而降级是静默的(拼串照样渲染得出来,没有任何东西会红)。
 *
 * ── 断点:只有一个数,而且量的是【容器宽度】不是 window ──
 * CT-033 v1.0 §四:「是不是卡片档」由 `pr-design-v2.css` 的 **≤1024** 决定,640 只管列数;
 * 日历的列表视图分档**对齐 ≤1024**,不再另立 820(school 页内版曾是
 * `@media (max-width:820px){ .cal{display:none} .callist{display:block} }`)。
 * 🔴 两处改动一起做才对:
 *   ① school 原版用 **CSS media** 切列表/网格 —— media 读的是 **window** 宽度;
 *      而 CLAUDE.md 响应式规范写的是「断点按**组件容器**宽度」,CE 嵌在 Wix 里两者不等。
 *      本件改用 JS 量容器宽度,CSS 只留 `[data-view]` 两个终态,不写 media。
 *   ② school 原版 `_calPerCell()` 是 `w <= 1024 ? 2 : 3`。对齐 1024 之后 **≤1024 全是列表**,
 *      那个 `2` 分支**永远走不到** —— 死分支比错分支更难发现(它不会错,它只是不存在)。
 *      本件把 cap 定成网格档唯一值 `GRID_CAP`,并把「为什么不再分档」写在这里。
 *
 * ── ⚠️ 宿主 resize 必须重调 `renderCalendar`(gate r1 N2 实测)──
 * 档位在**渲染那一刻**按容器宽算一次,之后容器变窄**不会自动重渲**(1440 渲染 → 压到 390,
 * `data-view` 仍是 grid;页面不溢出,网格自身 `overflow:hidden` 兜住了,但它不再是该档的形态)。
 * school 页内版用 CSS media 会随 window 自动切 —— 这是改写带来的**一处行为差**,不是缺陷:
 * 组件不持有状态、由宿主决定何时重渲(见下)。**消费者接 ResizeObserver 或在自己的重渲链里带上它。**
 *
 * ── 组件不持有状态 ──
 * 当前月 / 年级筛选 / 科目筛选一律由调用方存,经 `opts` 传入、经回调传出。
 * 理由同 `pr-groupcards`:宿主重渲染时组件若自己记着状态,会把用户切的维打回默认。
 */

/* ── 皮肤:本件不重定义任何设计 token,只用 pr-design-v2.css 已有的变量 ─────────── */
const CSS = `
.prc-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px}
.prc-bar .sp{flex:1}
.prc-bar select.pr2-input{width:auto;min-width:132px;max-width:190px;flex:0 1 auto}
.prc-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:1px;background:var(--pr2-line);border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);overflow:hidden;margin-top:14px}
.prc-grid>div{background:var(--pr2-card);min-width:0}
.prc-grid .ch{padding:8px 10px;text-align:center;font-size:10.5px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--pr2-ink-400)}
.prc-grid .cd{min-height:96px;padding:8px 8px 10px;display:flex;flex-direction:column;gap:4px}
.prc-grid .cd .dn{font:500 12px var(--pr2-mono);color:var(--pr2-ink-500)}
.prc-grid .cd.out{background:var(--pr2-inset)}
.prc-grid .cd.out .dn{color:var(--pr2-ink-300)}
.prc-grid .cd.closed{background:repeating-linear-gradient(135deg,var(--pr2-inset),var(--pr2-inset) 6px,var(--pr2-card) 6px,var(--pr2-card) 12px)}
.prc-grid .cd.closed .cl{font-size:10.5px;color:var(--pr2-ink-400);margin-top:auto}
.prc-grid .cd.today{background:var(--pr2-p100);box-shadow:inset 0 0 0 1.5px var(--pr2-brand)}
.prc-grid .cd.today .dn{color:var(--pr2-brand);font-weight:700}
.prc-grid .ev{font-size:11px;line-height:1.3;padding:3px 6px;border-radius:6px}
.prc-grid .ev .tm{font:500 10px var(--pr2-mono);color:inherit;display:block}
.prc-grid .ev .ygb{display:inline-block;margin-left:4px;padding:0 4px;border-radius:4px;font:600 9.5px var(--pr2-mono);background:var(--pr2-line-soft,#f0eff4);color:inherit}
.prc-grid .cd .more{margin-top:2px;font-size:10.5px;font-weight:500;color:var(--pr2-brand);letter-spacing:.01em}
.prc-grid .cd.has{cursor:pointer}
.prc-grid .cd.has:hover{box-shadow:inset 0 0 0 1px var(--pr2-brand)}
.prc-grid .cd.has:focus-visible{outline:2px solid var(--pr2-brand);outline-offset:-2px}
/* 🔴 列表档这五个值【逐项取自 school 切换前的既有值】,不是本件自选的(TRU-CAL r1 判死 ②,2026-09-06)。
   事故形状:school 原来是一条**双选择器** 「.callist .clrow .tm, #calDayBody .clrow .tm」;
   切换单删掉 「.callist」 半边、留下 「#calDayBody」 半边 ⇒ 同一个功能里的两张课时清单
   (列表档 / 日弹窗)时间列一个中灰自适应、一个近黑 52px 定宽,而 diff 上看不出来——
   活着的那半让删除看起来无害。两棵树同探针实测的差是 5 项,不是 1 项:
     color ink-500→ink-900 · width auto→52px · 列表 margin-top 0→14px
     · clrow align-items baseline→normal · .s.pr2-subj 内边距/圆角 0→2px 8px/6px。
   ★ 判据:**删共享 CSS 规则时不看「共享件有没有同名类」,看「逐属性 computed 值对不对得上」。**
   钉死它的是 school 侧 「school-cal-shared.spec.js」 的 CALX-11(逐属性断 computed == 切换前实测值),
   不是这段注释;要改这五个值,先让那一格红。 */
.prc-list{margin-top:14px}
.prc-list .cld{padding:12px 0}
.prc-list .cld+.cld{border-top:1px solid var(--pr2-line-soft)}
.prc-list .cldh{font-size:11px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--pr2-ink-400);margin-bottom:6px}
.prc-list .cldh.today{color:var(--pr2-brand)}
.prc-list .clrow{display:flex;gap:12px;padding:6px 0}
.prc-list .clrow .tm{font:500 12px var(--pr2-mono);color:var(--pr2-ink-900);width:52px;flex:none}
.prc-list .clrow .s{font-size:13px}
.prc-list .clrow .s.pr2-subj{padding:2px 8px;border-radius:6px}
.prc-wcall{background:var(--pr2-card);color:var(--pr2-ink-800);border:1px solid var(--pr2-line);border-left:3px solid var(--pr2-amber)}
.clrow .s.prc-wcall{padding:2px 8px;border-radius:6px}
.prc-wcall .wci{display:inline-block;width:12px;height:12px;margin-right:4px;vertical-align:-2px;color:var(--pr2-amber)}
/* 取消的课(NO.10366):白底灰虚线框、不用科目色;划线只套科目那一段,后面的 Cancelled 不划。学校页当日弹窗那一行同吃这几条。 */
.prc-grid .ev.prc-cxl,.clrow .s.prc-cxl{background:var(--pr2-card);color:var(--pr2-ink-500);border:1px dashed var(--pr2-ink-300)}
.clrow .s.prc-cxl{padding:2px 8px;border-radius:6px}
.prc-cxl .wci{display:inline-block;width:12px;height:12px;margin-right:4px;vertical-align:-2px}
.prc-cxl .prc-x{text-decoration:line-through}
/* 超长无空格的科目名要在取消块里断行,否则 Cancelled 被推出格外;只套取消块,正常课原样。 */
.prc-cxl{min-width:0;overflow-wrap:anywhere}
/* 🔴 视图切换【不用 @media】—— media 读 window 宽度,而 CE 嵌在 Wix 里 window ≠ 组件容器。
   两个终态由 JS 按容器宽度打 data-view,CSS 只负责显隐。见文件头「断点」段。 */
.prc[data-view="grid"] .prc-list{display:none}
.prc[data-view="list"] .prc-grid{display:none}
.prc[data-view="list"] .prc-list{display:block}
`;

/** 列表 / 网格的分界:容器宽度 ≤ 此值走列表(CT-033 v1.0 §四,与卡片档同一个数)。 */
const LIST_MAX = 1024;
/** 网格档每格最多渲几条,其余折成「+n more」。列表档不截断(它没有格子高度的约束)。
    🔴 只有一个值:对齐 1024 之后网格只在 >1024 出现,school 原版的「≤1024 给 2 条」是死分支。 */
const GRID_CAP = 3;

/* ── DOM builders:数据一律走 textContent,永不 innerHTML ───────────────────────── */
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
};
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/* ── 科目 / 年级(自 src/school-home/lib/subjects.js 上收,行为逐字不变)─────────── */
const SUBJ_DEPT = {
  english: ['english', 'english language', 'english literature', 'literacy'],
  maths: ['maths', 'mathematics', 'math', 'numeracy', 'further maths'],
  science: ['science', 'biology', 'chemistry', 'physics', 'combined science'],
  humanities: ['history', 'geography', 're', 'religious education', 'psychology', 'sociology'],
  arts: ['art', 'music', 'drama', 'design technology', 'media'],
  pe: ['pe', 'physical education', 'sport'],
  computing: ['computing', 'computer science', 'ict'],
  languages: ['french', 'spanish', 'german', 'mfl'],
};
const subjNorm = (v) => String(v == null ? '' : v).trim().toLowerCase();
const SUBJ_LOOKUP = (() => {
  const m = new Map();
  Object.keys(SUBJ_DEPT).forEach((d) => SUBJ_DEPT[d].forEach((s) => m.set(subjNorm(s), d)));
  return m;
})();
/* 空科目也返回 'other' —— 「没有科目」也是一种看得见的状态,而不是让课卡退回默认底色
   (那样它会跟「有科目但没分类」长得不一样,多一种长相就多一种要解释的东西)。 */
const subjDept = (v) => {
  const t = subjNorm(v);
  return (t && SUBJ_LOOKUP.get(t)) || 'other';
};
const ygKey = (v) => String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' ');
/* 🔴 `-` / `–` 是**区间不是列表,刻意不拆**(编排者 E 裁定):按 `-` 拆 `Year 9-11` 得到
   [9, 11],**10 凭空消失**;展开成 [9,10,11] 又是替数据猜它是不是连续的。
   ⇒ 整串保留成一个独立选项:点单年级筛不到它,但它自己那个选项还在,不会消失。
   拆完补回共享前缀:`Year 9/10/11` 切出的后两片是裸 `10`/`11`,补前缀不是美化上游值,
   是还原被分隔符切断的共享前缀 —— 只在「原串有前缀 + 该片是纯数字」时补。 */
const ygSplit = (raw) => {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return [];
  if (!/[/、,]/.test(s)) return [s];
  const prefix = (s.match(/^\s*([A-Za-z]+)\s*\d/) || [])[1] || '';
  return s.split(/[/、,]/).map((t) => t.trim()).filter(Boolean)
    .map((t) => (prefix && /^\d+$/.test(t) ? prefix + ' ' + t : t));
};
/* 🔴 只有【恰好含一个数字】才按数字归一。`Year 9-11` 含两个 ⇒ 退回原串 key ——
   否则它会被抽成 `9` 与真正的 Year 9 混成一个选项,而我们**并不知道**这个区间是否真含 9
   (拆不拆区间的裁定就是「不猜」,归一时猜回来等于绕过那条裁定)。
   school 首轮实现用 `match(/\d+/)` 抽第一个数字,用例当场抓到:点 Year 9 把区间课也点亮了。 */
const ygNumKey = (v) => {
  const m = String(v == null ? '' : v).match(/\d+/g);
  return m && m.length === 1 ? m[0] : ygKey(v);
};
const ygSetOf = (raw) => [...new Set(ygSplit(raw).map(ygNumKey))];
/* 自然序:纯字符串排序会给出 `Year 1, Year 10, Year 2`。取不到数字的按字母序垫在后面。 */
const ygSort = (a, b) => {
  const num = (x) => { const m = String(x).match(/\d+/); return m ? +m[0] : Infinity; };
  return (num(a) - num(b)) || String(a).localeCompare(String(b));
};
/* 🔴 mount 形:school 版 `ygBadge` 返回 HTML 串 `<i class="ygb">…</i>`,这里返回**元素**。
   值逐字透传(契约禁止大小写美化);空 ⇒ 返回 null,由调用处跳过 —— 空不显示,不填 Unknown。 */
const ygBadge = (v) => {
  const t = String(v == null ? '' : v).trim();
  return t ? el('i', 'ygb', t) : null;
};

/* ── 回包形状闸 ────────────────────────────────────────────────────────────────── */
/**
 * 只认**恒存在**的两个键。
 * 🔴 **绝不能查「所有顶层键都在」** —— 后端在 `subjects` 读失败时**刻意不下发那个键**
 *    (下发 `[]` 会让调用方的回落不启动,下拉一个选项都没有,比事故本身更糟)。
 *    把可选键当必需 ⇒ 一个**健康的降级回包**会被判成故障,比现在更坏。
 * 🔴 判不出 ⇒ false ⇒ 走失败出口:`{ok:true}` 空信封渲染出来是**一张正常的空日历**,
 *    「接口坏了」与「这个月真的没课」在屏幕上逐字同形,而两者的下一步完全相反。
 */
/* 🔴 **不按 CT-PARITY-04 的 trust 信封白名单收紧**(v1.0.1 §一 列了 month/sessions/total/timezone/
   connected 五个恒在键)—— 那是 **trust 腿**的白名单,而本件是**双消费者**:school 腿
   (`getSchoolCalendar`)的信封没有 `connected`。按 trust 的白名单判,school 的健康回包会被判坏形状。
   ★ 共享件的**形态**取更严的一侧(mount 形),但**形状闸**只能取两端的交集 —— 前者是我们自己的
     实现选择,后者是别人给的事实,方向刚好相反。 */
/* 🔴 gate r1 N4:`month` 判到 `yyyy-MM` 形状,不只判 `typeof string` —— 否则「接口给了坏月份」
   会静默回落成当月,与「就是当月」屏上逐字同形,而两者的下一步完全不同。 */
export const calShapeOk = (x) => !!x && typeof x.month === 'string'
  && /^\d{4}-\d{2}$/.test(x.month) && Array.isArray(x.sessions);

/* 闭合词表。🔴 **词表外的码不新造一句**,一律回落通用失败文案 ——
   认不出就是「我们不知道是哪种坏」,这时给一句更具体的话是编的。 */
const CAL_ERR = Object.assign(Object.create(null), {
  FORBIDDEN: ['You don’t have access to the timetable', 'Your role doesn’t include this timetable. Contact the Purple Ruler team if that looks wrong.'],
  NOT_LOGGED_IN: ['Please sign in again', 'Your session has ended. Sign in again to see the timetable.'],
  UNKNOWN_METHOD: ['Not switched on yet', 'Please contact the Purple Ruler team.'],
});

/**
 * 失败态 —— 返回**元素**(mount 形)。调用方拿到直接 append,不经 innerHTML。
 * @param {*} e 桥抛出的错误;`e.code` 命中闭合词表 ⇒ 说具体的那句,否则通用「加载不出来」。
 */
export function calFailNode(e, supportEmail) {
  const code = (e && typeof e.code === 'string') ? e.code : '';
  const say = CAL_ERR[code];
  const box = el('div', 'pr2-empty');
  box.appendChild(el('h3', null, say ? say[0] : 'We couldn’t load the timetable'));
  box.appendChild(el('p', null, say ? say[1]
    : ('Please refresh the page' + (supportEmail ? ', or email ' + supportEmail + ' if it keeps happening.' : '.'))));
  return box;
}

/* ── 主渲染 ────────────────────────────────────────────────────────────────────── */
/**
 * renderCalendar — 把一个月的课渲成「月网格(>1024)/ 日列表(≤1024)」。
 *
 * @param {Element} mount 渲染容器(会被清空)。必须已在文档/ShadowRoot 里,样式才注得进去。
 * @param {Object} opts
 *   @param {Object}   opts.data        后端回包:{month, sessions[], timezone?, subjects?, degraded?, degradedReasons?}
 *                                      非法形状请调用方先用 calShapeOk 挡掉 —— 本函数不替它判。
 *   @param {string}  [opts.timezone]   **页级时区真源**(school 给 snapshot.school.timezone,
 *                                      trust 给自己的)。只用来标注「这页按哪个时区显示」,
 *                                      🔴 绝不拿它二次换算任何时刻 —— 每节课的 timeStr 是后端按
 *                                      【该行自己的 timeZone】算好的,谁二次换算,非英国校集体错位。
 *   @param {string}  [opts.filterYg]   当前年级筛选(归一 key)或 'all'
 *   @param {string}  [opts.filterSubj] 当前科目筛选(原值)或 'all'
 *   @param {Function}[opts.onFilter]   fn(kind, value):用户改了筛选。kind = 'yg' | 'subj'
 *   @param {Function}[opts.onMonth]    fn(dir):'prev' | 'today' | 'next'
 *   @param {Function}[opts.onDayOpen]  fn(dayNumber, items[]):整格/整行被点开
 */
export function renderCalendar(mount, opts) {
  if (!mount) return;
  const o = isObj(opts) ? opts : {};
  const data = isObj(o.data) ? o.data : {};
  ensureCss(mount);
  mount.textContent = '';

  const now = new Date();
  const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = /^\d{4}-\d{2}$/.test(String(data.month)) ? String(data.month) : curKey;
  const [y, mo] = month.split('-').map(Number);

  /* 一节课属于哪一天 = 它的【当地墙钟日期】(dateStr,后端在该行 zone 渲染的 yyyy-MM-dd)。
     ⚠️ 不能用 dateISO —— 那是 UTC 瞬时,对非英国校会跨零点:当地 17:00 之后的课 UTC 已是次日,
        拿它定格子会把课放进【次日】格;月末更糟,UTC 连月份都变 → 被下面的月过滤【整节丢弃】。
     回落:dateStr 缺失/形状不对 → 退回 dateISO 前 10 位;两者都拿不到 → 丢弃该节,从不猜。 */
  const localDay = (x) => {
    const pick = (x && typeof x.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x.dateStr))
      ? x.dateStr
      : (x && typeof x.dateISO === 'string' ? x.dateISO : '');
    return /^\d{4}-\d{2}-\d{2}/.test(pick) ? pick.slice(0, 10) : '';
  };

  const sessions = (Array.isArray(data.sessions) ? data.sessions : [])
    .filter((x) => localDay(x).slice(0, 7) === month)
    .sort((a, b) => (a.startTs || 0) - (b.startTs || 0));

  const fYg = o.filterYg || 'all';
  const fSubj = o.filterSubj || 'all';
  /* 🔴 **在渲染期过滤,不是切 CSS 类**:下面有 cap 截断,多出来的压根不在 DOM 里。
     切 class 会出两种错:① 唯一一节 Year 9 排在第 4 位而 cap=3 ⇒ 它不在 DOM ⇒ 永远显示不出来
     (最难发现:像数据没有,不像功能坏了);② 前几条被筛掉 ⇒ 格子空了却还挂着「+2 more」。
     ⇒ 过滤 → 分格 → 再算 cap,顺序不可换。
     ⚠️ 选项(下拉候选)仍从**未过滤的** sessions 算 —— 否则筛完选项自己就缩了,再也切不回去
        (「一个会自己变的筛选器不是筛选器」)。 */
  const shown = sessions.filter((x) => {
    const ygOk = fYg === 'all' || ygSetOf(x.yearGroup).includes(fYg);
    const subjOk = fSubj === 'all' || String(x.subject || '') === fSubj;
    return ygOk && subjOk;
  });
  const byDay = {};
  shown.forEach((x) => { const d = +localDay(x).slice(8, 10); (byDay[d] = byDay[d] || []).push(x); });

  const root = el('div', 'prc');
  root.setAttribute('data-view', viewOf(mount));
  root.appendChild(buildBar(sessions, fYg, fSubj, o));
  root.appendChild(buildGrid(y, mo, month, curKey, now, byDay, o));
  root.appendChild(buildList(y, mo, byDay, now, month, curKey, o));
  if (!sessions.length) root.appendChild(el('div', 'spec-note', 'No lessons scheduled this month.'));
  root.appendChild(buildNote(o.timezone, data));
  mount.appendChild(root);
}

/** 视图档:量**容器**宽度,不是 window(CE 嵌在 Wix 里两者不等;CLAUDE.md 响应式规范)。 */
function viewOf(mount) {
  const w = (mount.getBoundingClientRect && mount.getBoundingClientRect().width) || 0;
  /* 宽度量不到(display:none / 尚未布局)⇒ 退列表:列表在任何宽度都读得下,
     而月网格在窄屏会横向溢出 —— 判不出时选那个「错了也不会更坏」的。 */
  return (w > LIST_MAX) ? 'grid' : 'list';
}

/* 一节课的格子条目。🔴 学生数读 `studentCount`(CT-033 v1.0 §四):
   school 页内版读的是 `studentNames.length`(姓名数组只为取长度 = 把 PII 送进浏览器),
   而 trust 腿发的是 `studentCount`。不改这一行 ⇒ `Array.isArray(undefined)=false ⇒ 0`
   ⇒ 学生数永不显示,且与「这节课没人」在屏幕上逐字同形。
   非有限数(含 null / '3' / -1)⇒ 只显科目,**绝不编一个数字出来**。 */
function eventNode(x) {
  const n = el('span', 'ev ' + boxCls(x)), cxl = isCancelled(x);
  n.setAttribute('data-subject', String(x.subject || ''));
  n.setAttribute('data-yg', ygSetOf(x.yearGroup).join('|'));
  n.appendChild(el('span', 'tm', x.timeStr || '—'));
  subjText(n, x.subject, cxl);
  const badge = ygBadge(x.yearGroup);
  if (badge) n.appendChild(badge);
  const c = x.studentCount;
  if (!cxl && typeof c === 'number' && Number.isFinite(c) && c > 0) {
    n.appendChild(document.createTextNode(' · ' + c));
  }
  return n;
}

/* ── CT-033 v1.0.3 · 月导航箭头(Architect 2026-09-07 裁,School-CE 切换单实测报)──
   病:v1.0 的 buildBar 是纯文字,而 school 原版是 `ic("i-arrow",13)` + 文字。按钮因此变窄
   ⇒ 手机 390(栏宽约 362)第一个下拉挤进第 1 行、第二个独占第 3 行 ⇒ 日历栏由 2 行变 3 行,
   撞 school-home-groups-finance.spec.js:1132(MJ 2026-08-05 人验「太丑了」定的「绝不许三层」)。
   裁:**补回,不重裁 1132** —— 人验定的产品口径不因实现方便改。

   🔴 用 createElementNS 建元素,不拼 HTML 串:它是静态的作者手写标记、不带任何数据,
      所以不违 trust 页的 textContent 律;一旦写成拼串,R15 守卫会红(它禁的是
      innerHTML/outerHTML/insertAdjacentHTML/document.write/createContextualFragment 整类)。
   🔴 **不引用消费者页内的 sprite**(school 有 #i-arrow,trust 没有)——
      接了 sprite,trust 接入那天会再窄一次,而那时没人会想到是这里。
   路径逐字取自 school 的 symbol(icons.js:17);prev 在文字前、next 在文字后;prev 那颗水平翻转朝左(NO.7890,MJ 2026-11-15 乙)
   (原先两颗同朝右,是复刻 school 当时的现状;翻转只改 transform,宽度不变,不影响「绝不许三层」)。
   aria-hidden:箭头是装饰,按钮自带文字标签。 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const ARROW_D = 'M5 12h14M13.5 6.5 19 12l-5.5 5.5';
function navArrow(flip) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'pr2-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('style', 'width:13px;height:13px' + (flip ? ';transform:scaleX(-1)' : ''));
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ARROW_D);
  svg.appendChild(path);
  return svg;
}

/* NO.7759(MJ 2026-11-15 选 A):福利电话不是一节课,别画成灰底虚线的「其它」(像缺课)——
   白底、琥珀左边、电话图标,字写 Welfare call。判据同后端:科目去首尾空白、转小写 = welfare call。
   图标同 navArrow 自建、不引用页内 sprite(trust 没有);路径逐字取自 school 的 i-phone。 */
const PHONE_D = 'M7.6 4.5c.6 0 1.4 1.5 1.8 2.7.3 1-.4 1.7-1.1 2.3.8 2 2.3 3.6 4.2 4.5.6-.7 1.3-1.4 2.2-1.1 1.2.4 2.8 1.2 2.8 1.8 0 1.6-1.4 2.9-3 2.8C10 17.1 6.9 14 6.5 9.5c-.1-1.6.1-5 1.1-5Z';
const isWelfare = (v) => typeof v === 'string' && v.trim().toLowerCase() === 'welfare call';
const subjCls = (v) => (isWelfare(v) ? 'prc-wcall' : 'pr2-subj ' + subjDept(v));
function subjText(n, v, cxl) {
  const name = isWelfare(v) ? 'Welfare call' : v || '—';
  if (isWelfare(v)) {
    const svg = navArrow(), path = svg.firstChild;
    svg.setAttribute('class', 'pr2-icon wci'), svg.removeAttribute('style'), path.setAttribute('d', PHONE_D);
    n.appendChild(svg);
  }
  if (cxl) n.append(el('span', 'prc-x', name), document.createTextNode(' Cancelled'));
  else n.appendChild(document.createTextNode(name));
  return n;
}

/* 取消的课只认布尔 true(缺键、非布尔一律照正常课画)。朗读标签只数要上的课,取消的另写一段。 */
export const isCancelled = (x) => !!x && x.cancelled === true;
const boxCls = (x) => (isCancelled(x) ? 'prc-cxl' : subjCls(x.subject));
const countLabel = (items) => {
  const gone = items.filter(isCancelled).length, on = items.length - gone;
  return [on ? `${on} lesson${on > 1 ? 's' : ''}` : '', gone ? `${gone} cancelled` : ''].filter(Boolean).join(', ');
};

function buildBar(sessions, fYg, fSubj, o) {
  const bar = el('div', 'prc-bar');
  [['prev', 'Previous'], ['today', 'Today'], ['next', 'Next']].forEach(([dir, label]) => {
    const b = el('button', 'pr2-btn ' + (dir === 'today' ? 'quiet' : 'ghost') + ' sm', label);
    if (dir === 'prev') b.insertBefore(navArrow(true), b.firstChild);
    if (dir === 'next') b.appendChild(navArrow());
    b.type = 'button';
    b.setAttribute('data-cal', dir);
    if (typeof o.onMonth === 'function') b.addEventListener('click', () => o.onMonth(dir));
    bar.appendChild(b);
  });
  bar.appendChild(el('span', 'sp'));

  /* 年级下拉:🔴 **只列 payload 里真实出现过的年级**,绝不硬编码 Year 1–13 ——
     契约说值逐字透传不做美化,CMS 里可能是 `year 9` / `9` / `Year 10` 混着来,任何预设词表都对不上。
     🔴 空态:一个年级都没有时下拉**仍然渲染**,只有 All 且 disabled(看得见、点不动)。
        原来是「整个不渲染」—— 那让暑假月/只剩过去课的月份不留任何痕迹,正是
        「看不到年级筛选」那次报障的成因。★ 默认可见胜过静默:「没有可筛的东西」与
        「这功能不存在」必须长得不一样。 */
  const ygSeen = new Map();
  sessions.forEach((x) => ygSplit(x.yearGroup).forEach((p) => {
    const k = ygNumKey(p);
    if (!ygSeen.has(k)) ygSeen.set(k, p);
  }));
  const ygList = [...ygSeen.entries()].sort((a, b) => ygSort(a[1], b[1]));
  /* UK「Year」/ US「Grade」:🔴 **不硬编码国别、也不猜学校在哪** —— 从数据里真实出现过的值判:
     全部年级值都提到 Grade 且没有一个提 Year ⇒ 这校说 Grade;混着来 / 一个都没有 ⇒ 退回
     `All years`(安全默认)。年级本身早就是原值透传,只有这个「全部」是我们自己的词。 */
  const raws = ygList.map(([, r]) => String(r || ''));
  const saysGrade = raws.length > 0 && raws.some((v) => /grade/i.test(v)) && !raws.some((v) => /year/i.test(v));
  bar.appendChild(selectNode('ygFilter', saysGrade ? 'Filter by grade' : 'Filter by year group',
    saysGrade ? 'All grades' : 'All years', ygList.map(([k, raw]) => [k, raw]), fYg,
    (v) => { if (typeof o.onFilter === 'function') o.onFilter('yg', v); }));

  /* 科目下拉走 `data.subjects`(全校/全 trust 在读课程科目全集,后端已去重字母序):
     🔴 **切月份时选项完全相同**。原来是按当月 sessions 现算 ⇒ 换个月选项就变
     ——「一个会自己变的筛选器不是筛选器」。回落:后端没给(旧形状)→ 按窗口现算,不比现在更差。 */
  const subjects = Array.isArray(o.data && o.data.subjects)
    ? o.data.subjects.filter(Boolean)
    : [...new Set(sessions.map((x) => x.subject).filter(Boolean))];
  bar.appendChild(selectNode('subjFilter', 'Filter by subject', 'All subjects',
    subjects.map((s) => [s, s]), fSubj,
    (v) => { if (typeof o.onFilter === 'function') o.onFilter('subj', v); }));
  return bar;
}

function selectNode(id, aria, allLabel, pairs, current, onChange) {
  const sel = el('select', 'pr2-input');
  sel.id = id;
  sel.setAttribute('aria-label', aria);
  if (!pairs.length) sel.disabled = true;        // 看得见、点不动 —— 不是整个消失
  const all = el('option', null, allLabel);
  all.value = 'all';
  if (current === 'all') all.selected = true;
  sel.appendChild(all);
  pairs.forEach(([value, label]) => {
    const op = el('option', null, label);        // 显示用原值,逐字透传
    op.value = value;
    if (current === value) op.selected = true;
    sel.appendChild(op);
  });
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

function buildGrid(y, mo, month, curKey, now, byDay, o) {
  const grid = el('div', 'prc-grid');
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((d) => grid.appendChild(el('div', 'ch', d)));
  const daysIn = new Date(y, mo, 0).getDate();
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;      // Monday-first
  const prevDays = new Date(y, mo - 1, 0).getDate();
  const todayDay = (month === curKey) ? now.getDate() : null;
  const monthName = new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long' });

  for (let i = lead - 1; i >= 0; i--) {
    const c = el('div', 'cd out');
    c.appendChild(el('span', 'dn', prevDays - i));
    grid.appendChild(c);
  }
  for (let d = 1; d <= daysIn; d++) {
    const dow = new Date(y, mo - 1, d).getDay();
    const weekend = dow === 0 || dow === 6;
    const items = byDay[d] || [];
    const kind = d === todayDay ? ' today' : weekend ? ' closed' : '';
    const cell = el('div', 'cd' + (items.length ? ' has' : '') + kind);
    cell.appendChild(el('span', 'dn', d));
    if (weekend && !items.length) cell.appendChild(el('span', 'cl', 'Closed'));
    /* 整格可点:平板格子仅约 117px 宽,一个 ≥44px 的独立按钮塞不进去,整格反而是最大的触摸目标。
       只有【当天有课】才可点、才进 tab 序 —— 空日/周末打开一个空弹层没有意义。 */
    if (items.length) {
      cell.setAttribute('data-calday', String(d));
      cell.setAttribute('role', 'button');
      cell.setAttribute('tabindex', '0');
      cell.setAttribute('aria-label', `${d} ${monthName}, ${countLabel(items)}`);
      if (typeof o.onDayOpen === 'function') {
        cell.addEventListener('click', () => o.onDayOpen(d, items));
        cell.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onDayOpen(d, items); }
        });
      }
      items.slice(0, GRID_CAP).forEach((x) => cell.appendChild(eventNode(x)));
      const rest = items.length - Math.min(items.length, GRID_CAP);
      if (rest > 0) cell.appendChild(el('span', 'more', '+' + rest + ' more'));
    }
    grid.appendChild(cell);
  }
  const tail = (7 - (lead + daysIn) % 7) % 7;
  for (let d = 1; d <= tail; d++) {
    const c = el('div', 'cd out');
    c.appendChild(el('span', 'dn', d));
    grid.appendChild(c);
  }
  return grid;
}

function buildList(y, mo, byDay, now, month, curKey, o) {
  const list = el('div', 'prc-list');
  const todayDay = (month === curKey) ? now.getDate() : null;
  Object.keys(byDay).map(Number).sort((a, b) => a - b).forEach((d) => {
    const day = el('div', 'cld');
    const label = new Date(y, mo - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });
    day.appendChild(el('div', 'cldh' + (d === todayDay ? ' today' : ''), label + (d === todayDay ? ' · today' : '')));
    byDay[d].forEach((x) => {
      const row = el('div', 'clrow');
      row.appendChild(el('span', 'tm', x.timeStr || '—'));
      row.appendChild(subjText(el('span', 's ' + boxCls(x)), x.subject, isCancelled(x)));
      day.appendChild(row);
    });
    if (typeof o.onDayOpen === 'function') {
      /* 🔴 gate r1 N3:列表档整行可点,却没有 role/tabindex ⇒ **≤1024 的键盘用户打不开当日**,
         而网格档有。同一个能力在两个档位上不该只有一半可达。姿态与网格档逐字相同。 */
      day.setAttribute('data-calday', String(d));
      day.setAttribute('role', 'button');
      day.setAttribute('tabindex', '0');
      day.setAttribute('aria-label', `${label}, ${countLabel(byDay[d])}`);
      day.addEventListener('click', () => o.onDayOpen(d, byDay[d]));
      day.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onDayOpen(d, byDay[d]); }
      });
    }
    list.appendChild(day);
  });
  return list;
}

/**
 * 页脚一行:时区标注 + 降级留痕。
 * 🔴 **常显**,不是条件渲染:两者都空时整条消失 ⇒ 用户无从知道「这些时间按哪个时区显示」。
 * 🔴 契约说 timezone「永远非空」,但**「契约说不会发生」不等于「发生了也没事」**:
 *    拿不到时**不假装** —— 明说时区不可知,而不是默默按看的人自己的时区显示。
 * 🔴 `degradedReasons` 是**数组**(CT-014 v2.3.1 登记;SCR 腿的 `degradedReason` 是逗号串,
 *    两条腿分开读、不合并消费)。判 `data.degraded` 而不是 `=== false`;**未知码照显**。
 *    非数组 ⇒ 按「读不到」处理:不静默吞掉(CT-033 v1.0 §六)。
 */
function buildNote(pageTz, data) {
  const note = el('div', 'spec-note');
  const tz = (typeof pageTz === 'string' && pageTz.trim()) ? pageTz.trim()
    : ((typeof data.timezone === 'string' && data.timezone.trim()) ? data.timezone.trim() : '');
  if (tz) {
    note.appendChild(document.createTextNode('All times in '));
    note.appendChild(el('span', 'pr2-mono', tz));
    note.appendChild(document.createTextNode('.'));
  } else {
    note.appendChild(document.createTextNode(
      'Time zone unavailable — times may not match the local time.'));
  }
  const raw = data.degradedReasons;
  /* 🔴 gate r1 ③(failopen):原式在 `degraded:true` 而 `degradedReasons` **缺席**时给出空数组
     ⇒ 零降级痕,note 只剩「All times in …」——「降级了但说不出是哪种」与「没降级」屏上同形。
     缺席与非数组是**同一族**(降级信号自己坏了),同姿态留 `unreadable` 痕。 */
  const reasons = data.degraded
    ? (Array.isArray(raw) ? raw.filter(Boolean) : ['unreadable'])
    : [];
  if (reasons.length) {
    note.appendChild(document.createTextNode(' Some calendar details couldn’t be loaded — '));
    note.appendChild(el('span', 'pr2-mono', reasons.join(', ')));
  }
  /* 🔴 `zoneMissing`(CT-033 v1.0.1 §一 新增的 `data` 内条件键):多少行的 `timeZone` 缺失、被回落
     成 London。契约 §六 定「行**不隐藏**」——「少显示一行比显示错时间更坏」;但**不说出来**是另一种
     坏:那几行的时刻可能是错的,屏幕上却和正确的行一模一样。⇒ 说出来。
     🔴 判 `> 0` 而**不是判键存不存在** —— 契约说 0 也发、恒在;用键存在性判会给每个健康回包
        挂一句「0 lessons…」。
     ⚠️ 契约只规定这个键要**出栏**,没规定 CE 怎么渲染 —— 这句文案是本件按「默认可见胜过静默」
        自己定的,**待 Architect 认**;判为不显示就删这三行。 */
  const zm = data.zoneMissing;
  if (typeof zm === 'number' && Number.isFinite(zm) && zm > 0) {
    note.appendChild(document.createTextNode(
      ` ${zm} lesson${zm > 1 ? 's' : ''} had no time zone and ${zm > 1 ? 'are' : 'is'} shown in London time.`));
  }
  return note;
}

/** 样式注入一次即可;同一个 root 重复渲染不叠加(幂等闸,同 pr-groupcards 的姿态)。 */
function ensureCss(mount) {
  const root = mount.getRootNode ? mount.getRootNode() : document;
  const host = (root && root.nodeType === 11) ? root : document.head;
  if (!host || host.querySelector('style[data-prc]')) return;
  const s = document.createElement('style');
  s.setAttribute('data-prc', '1');
  s.textContent = CSS;
  host.appendChild(s);
}
