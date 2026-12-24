/*!
 * pr-enrolprogress.v1.js — Purple Ruler CE 共享层:报名进展卡片渲染器 v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * spec:docs/SPEC-enrol-progress-card.md(pages#1336);契约 ENROL-PROGRESS-PORTAL §八′③④⑤(Card / Envelope 形状)。
 * 消费者:school-home(Overview,本地 import 同一 URL)与 trust-dashboard(Enrolments 节,`renderSchoolBlock`)。
 *
 * 🔴 只按契约 Card 键渲染,不认调用方是谁 —— 姊妹件 pr-groupcards 当年按一页的数据形状写,另一页卡面从上线起全空。
 * 🔴 只画后端给了的项:无键 / 值表外 ⇒ 那一行不出,绝不画「已完成」也不画「未完成」占位(契约 EARS 6)。
 * 🔴 卡标题按 CT-047 v1.1 口径链取第一个成立的:Course ID(courseIdFirst,courseIdMore > 0 时后接 +N)→ 课程名 → v1.0 学生名
 *    (pupilNames / pupilCount 三条判据都成立才认)→ 兜底常量;Course ID 作标题时课程名降为副标题。pupilsByYear 合法时标题下画名单区
 *    (每个年级一行,末行是没显示的人数)。名字与 Course ID 只经 textContent 进可见文本,不进任何属性、日志、存储。
 * 🔴 IT 项永不出现 allowed / access confirmed / whitelisted by(契约 EARS 4);cardId 只作 data-card,永不进可见文本(EARS 9)。
 * 🔴 日期不经 `new Date(ymd)`(UTC 零点,BST 下会前移一天):YYYY-MM-DD 按日历日切;时刻按 Europe/London。
 * 所有文本 textContent 写入;零网络、零全局副作用,只导出渲染函数与 `makeTimetableConfirmer`。
 * 🔴 **交互态只住宿主持有的 confirmer 里**(课表区块的 Confirm 四态):共享件本身仍无模块级状态 ——
 *    按钮的样式 / 位置 / 四态归共享件,出栈动作归宿主,经 `opts.timetableConfirm` 注入(契约 ③)。
 *    没注入 ⇒ sent 卡也只画只读区块、零按钮(fail-closed)。哪一页出按钮由宿主决定,共享件不认调用方是谁。
 * 🔴 「Request changes」反馈回调同样由宿主经 `opts.timetableFeedback` 注入,不注入(或不是函数)⇒ 零按钮;
 *    出 Confirm / Request changes / School confirmation 行还要卡上有合法的卡级 `timetableSummary`(ENR-PROGRESS-SCHOOL-ACTIONS · CT-046 §三)。
 *
 * 版本契约:`pr-enrolprogress.v1.js` 是冻结文件名,消费者 pin 绝对 Pages URL;bugfix 原地改 v1,破坏性改动出 v2。
 * 必须登记在 deploy-allowlist.txt —— 不登记 = 线上 404。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */
export const VERSION = 1;

/* 冻结文案表(spec §10 默认口径 7):改字只动这里;消费者按常量断言,不抄字面(Trust spec §十 Q4 ④)。 */
export const COPY = {
  title: 'Enrolment progress',
  loading: 'Loading enrolment progress…',
  failed: 'Enrolment progress is temporarily unavailable',
  unavailable: 'We could not load this school right now',
  noEnrolments: 'No enrolments waiting to start',
  truncated: 'Showing the first 200 enrolments',
  allowList: 'IT allow-list for Purple Ruler lessons',
  courseFallback: 'Purple Ruler course',
  yearUnknown: 'Year unknown',
  /* 课表区块(SCH-TIMETABLE-IN-DASHBOARD 契约 ④,Architect 2026-10-02 11:4x 冻结键名;字面可改,键名不可改)。 */
  timetableTitle: 'Timetable',
  timetableConfirm: 'Confirm timetable',
  timetableSent: 'Confirmation sent',
  timetableFailed: 'We could not send your confirmation. Please try again',
  timetableTooMany: 'This timetable is being checked by our team',
  timetableAll: 'View full timetable',
  confDone: 'School confirmation: confirmed',
  confSent: 'School confirmation: sent',
  confWait: 'School confirmation: waiting for you',
  confPending: 'School confirmation: pending',
  ttPrelimTitle: 'Preliminary schedule in progress',   // ENR-PROGRESS-PRELIM-TT 2026-11-29:CRAFT 卡课表未发出;≠ 已发出而读不出的 being prepared
  ttPrelimBody: 'We’re preparing your preliminary schedule. When it’s ready it will appear here, and you can confirm it or request changes.',   // 2026-11-30 MJ 待办第 137 条「甲」:原灰字行改成阶段条下的提示块(紫左边条 + 浅紫底 + 日历图标 + 紫标题)
  timetableFeedback: 'Request changes',
  stages: ['Request received', 'Preparing your course', 'Lessons running', 'Course completed'],
  ownBlockTitle: 'Your organisation’s own enrolments',
  nothingToConfirm: 'Nothing waiting for your confirmation',
};
const STAGE_OF = { new: 0, craft: 1, trial: 2, service: 2, trial_completed: 3, completion: 3 };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* YYYY-MM-DD ⇒ UTC 日历日的 Date;不是合法日历日(2026-13-40、2026-02-30)⇒ null。 */
function ymd(s) {
  const m = typeof s === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}
export function fmtPlanned(s) {   // 'Tue 29 Sep 2026'
  const d = ymd(s);
  return d ? `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : null;
}
function fmtDayMonth(s) {         // '22 Sep'
  const d = ymd(s);
  return d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : null;
}
export function fmtUpdated(s) {   // ISO 时刻 ⇒ 伦敦 '28 Sep 14:05';解不开 ⇒ null
  const ms = typeof s === 'string' ? Date.parse(s) : NaN;
  if (!Number.isFinite(ms)) return null;
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
  return `${+p.day} ${MONTHS[+p.month - 1]} ${p.hour}:${p.minute}`;
}

/* 卡标题的学生名(CT-047 v1.0 §一 P2 → P3 → P4):任一条不成立 ⇒ null,标题照课程名。下面定界区与 pr-po-collect.v1.js 的同名区
   逐字节相同(tests/pr-po-collect.spec.js PO-PUPILS-SAME-VALIDATOR 钉住),改判据两边一起改;调用前已判过 isObj。 */
// PR-PUPILS-BEGIN
const PUPILS_MORE = '+{n} more';
/* 返回对象不返回字符串:空数组配 0 那份毒值在去掉 P2 后会得到空串,对象让它真的进显示位、刀才打得红。 */
function pupilSummary(c) {
  const n = c.pupilCount, p = c.pupilNames;
  if (!Number.isSafeInteger(n) || n < 1) return null;
  if (!Array.isArray(p) || p.length !== Math.min(3, n)) return null;
  if (!p.every((x) => typeof x === 'string' && x.trim() !== '')) return null;
  const more = n - p.length;
  return { t: p.join(', ') + (more > 0 ? ' ' + PUPILS_MORE.replace('{n}', String(more)) : '') };
}
// PR-PUPILS-END

// CT047V11-BEGIN(v1.1 三键的判据与名单区;PO-PUPILS-SAME-VALIDATOR 把本区从「片段外」剥出去另核:区内不许出现 v1.0 名字键)
/* CT-047 v1.1(Course ID 对 + 按年级名单;冻结件 cma docs/rules/contracts/CT-047v1.1-course-id-pupils-by-year-erratum.md §一 Q2–Q3 / R1–R6、§三):
   三族各自认键、互不牵连;判不出 ⇒ null(当没有),不留痕。CE 不拆名、不排序、不去重、不补齐;Course ID 不 trim、不改大小写。
   规格 cma docs/specs/SPEC-NCP-CE-COURSEID-PUPILS-BY-YEAR-2026-11-09.md §四 冻结码。 */
const CID_MAX = 64;
// eslint-disable-next-line no-control-regex
const CID_CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;
const UNKNOWN_YEAR = 'unknown';
const isText = (s) => typeof s === 'string' && s.trim() !== '';
const isCount = (n, min) => Number.isSafeInteger(n) && n >= min;

/* Q2–Q3:标题用的 Course ID(+N);任一条不成立 ⇒ null。 */
function courseIdPair(c) {
  const f = c.courseIdFirst, m = c.courseIdMore;
  if (!isText(f)) return null;
  if (f.length > CID_MAX) return null;
  if (CID_CONTROL_RE.test(f)) return null;
  if (!isCount(m, 0)) return null;
  return { t: f + (m > 0 ? ' +' + m : '') };
}

/* 标题口径链(契约 §三 2):① Course ID(+N)→ ② courseLabel → ③ 学生名(v1.0)→ ④ 兜底常量。 */
function titleOf(cid, label, who) {
  if (cid) return cid.t;
  if (label) return label;
  if (who) return who.t;
  return COPY.courseFallback;
}

/* R2(CT-073 v1.0 第五节改读):序号 = 两个函数之和,一个组码至多一边非 0。Y1–Y13 ⇒ 1–13;GK、G1–G12 ⇒ 14–26;unknown ⇒ 27(只能殿后);都是 0 ⇒ 判不出。不用带竖线的正则,便于逐行破坏。 */
const GRADE_CODES = ['GK', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'];
const gradeRank = (code) => (GRADE_CODES.indexOf(code) >= 0 ? 14 + GRADE_CODES.indexOf(code) : 0);
function yearRankOf(y) {
  if (y === UNKNOWN_YEAR) return 27;
  if (typeof y !== 'string') return 0;
  if (!/^Y[1-9][0-9]?$/.test(y)) return 0;
  const n = Number(y.slice(1));
  return n <= 13 ? n : 0;
}

/* R1–R6:按年级名单;任一条不成立 ⇒ null(名单区不渲染,标题不受影响)。每条判断单独一行,一刀只拆一条。 */
function pupilsByYearOf(c) {
  const p = c.pupilsByYear;
  if (!isObj(p)) return null;
  if (!Array.isArray(p.groups)) return null;
  const g = p.groups;
  if (g.length < 1) return null;
  if (g.length > 3) return null;
  let prev = -1, shown = 0;
  for (const x of g) {
    if (!isObj(x)) return null;
    const code = x.yearGroup;
    const rank = gradeRank(code) + yearRankOf(code);
    if (rank === 0) return null;
    if (rank <= prev) return null;
    prev = rank;
    if (!Array.isArray(x.names)) return null;
    if (x.names.length < 1) return null;
    if (x.names.length > 3) return null;
    if (!x.names.every(isText)) return null;
    if (!isCount(x.count, x.names.length)) return null;
    shown += x.count;
  }
  if (!isCount(p.yearCount, g.length)) return null;
  if (!isCount(p.pupilCount, shown)) return null;
  return { groups: g, trail: g.length < p.yearCount ? p.pupilCount - shown : 0 };
}

const yearLabel = (y) => (y === UNKNOWN_YEAR ? COPY.yearUnknown : gradeRank(y) ? 'Grade ' + y.slice(1) : y);   // G 组写全称(GK ⇒ Grade K);与 Y 组不换算
function rowText(g) {
  const more = g.count - g.names.length;
  return yearLabel(g.yearGroup) + ': ' + g.names.join(', ') + (more > 0 ? ' +' + more : '');
}

/* 名单区:标题 / 副标题之下、阶段条之上;每组一行,末行是没显示的年级里的人数(契约 §三 3,人数口径;末行文本无前导空格,规格 nit ①)。 */
function pbyBlock(card, c) {
  const p = pupilsByYearOf(c);
  if (!p) return;
  const ul = card.appendChild(el('ul', 'epc-pby'));
  p.groups.forEach((g) => { ul.appendChild(el('li', null, rowText(g))); });
  if (p.trail > 0) ul.appendChild(el('li', 'epc-pby-more', '+' + p.trail));
}
// CT047V11-END

const CSS = `
.epc{container-type:inline-size;min-width:0}
.epc-say,.epc-top{margin:0 0 10px;font-size:13px;color:var(--pr2-ink-500,#6e6a78)}
.epc-grid{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@container (min-width:641px){.epc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container (min-width:1025px){.epc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.epc-card{border:1px solid var(--pr2-line,#e8e6ee);border-radius:10px;padding:12px 14px;min-width:0;background:var(--pr2-card,#fff)}
.epc-hd{display:flex;gap:8px;align-items:baseline;justify-content:space-between;margin-bottom:8px}
.epc-t{margin:0;font-size:14px;font-weight:600;min-width:0;overflow-wrap:anywhere}
.epc-sub{margin:-4px 0 8px;font-size:12px;color:var(--pr2-ink-500,#6e6a78);overflow-wrap:anywhere}
.epc-pby{margin:-2px 0 10px;padding:0;list-style:none;display:grid;gap:2px;font-size:12px;color:var(--pr2-ink-700,#3d3947)}
.epc-pby li{overflow-wrap:anywhere}
.epc-upd{flex:none;font-size:11px;color:var(--pr2-ink-500,#6e6a78)}
.epc-stages{display:flex;gap:4px;margin:0 0 10px;padding:0;list-style:none}
.epc-stages li{flex:1;min-width:0;font-size:11px;line-height:1.3;padding:6px 6px 0;border-top:3px solid var(--pr2-line,#e8e6ee);color:var(--pr2-ink-500,#6e6a78)}
.epc-stages li.done{border-top-color:var(--pr2-p300,#b9a5e4)}
.epc-stages li[aria-current]{border-top-color:var(--pr2-p700,#4b2e83);color:var(--pr2-ink-900,#17141f);font-weight:600}
@container (max-width:640px){.epc-stages{flex-direction:column}}
.epc-prelim{display:flex;gap:10px;align-items:flex-start;margin:0 0 10px;padding:12px 14px;border-left:4px solid var(--pr2-p700,#4b2e83);background:var(--pr2-p50,#f5f1fc);border-radius:8px}
.epc-prelim-ic{flex:none;margin-top:1px;color:var(--pr2-p700,#4b2e83)}
.epc-prelim-t{display:block;margin:0 0 2px;font-size:13.5px;font-weight:600;color:var(--pr2-p700,#4b2e83)}
.epc-prelim p{margin:0;font-size:12.5px;line-height:1.45;color:var(--pr2-ink-700,#3d3947);overflow-wrap:anywhere}
.epc-rows{margin:0;padding:0;list-style:none;display:grid;gap:4px;font-size:13px}
.epc-rows li{overflow-wrap:anywhere}
.epc-ok::before{content:'\\2713  ';color:var(--pr2-green,#1f7a4d)}
.epc-todo::before{content:'\\25CB  ';color:var(--pr2-ink-400,#928e9c)}
.epc-due{font-weight:600;color:var(--pr2-amber,#8a5c00)}
.epc-it{margin-top:12px}
.epc-it summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-size:13px;font-weight:600}
.epc-it summary::before{content:'\\25B8';margin-right:8px;color:var(--pr2-p700,#4b2e83)}
.epc-it[open] summary::before{content:'\\25BE'}
.epc-it h5{margin:8px 0 4px;font-size:12px}
.epc-it ul{margin:0;padding-left:18px;font-size:12px}
.epc-it li{overflow-wrap:anywhere}
.epc-tt{margin-top:12px;border-top:1px solid var(--pr2-line,#e8e6ee);padding-top:10px}
.epc-tt-t{margin:0 0 6px;font-size:12px;font-weight:600}
.epc-tt-rows{margin:0;padding:0;list-style:none;display:grid;gap:4px;font-size:12px}
.epc-tt-rows li{overflow-wrap:anywhere}
.epc-tt-g{display:grid;gap:2px}
.epc-tt-g+.epc-tt-g{margin-top:6px}
.epc-tt-gh{font-weight:600}
.epc-tt-gd span{white-space:nowrap}
.epc-tt-gs{color:var(--pr2-ink-500,#6e6a78)}
.epc-tt-sum{margin:0;padding:0;list-style:none;display:grid;gap:4px;font-size:12px;overflow-wrap:anywhere}
.epc-tt-say{margin:6px 0 0;font-size:12px;color:var(--pr2-ink-500,#6e6a78)}
.epc-tt-act{margin-top:10px}
.epc-tt-btn{min-height:var(--pr2-tap,44px);padding:0 14px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid var(--pr2-p700,#4b2e83);background:var(--pr2-p700,#4b2e83);color:#fff}
.epc-tt-btn[disabled]{opacity:.55;cursor:default}
.epc-tt-fb{min-height:var(--pr2-tap,44px);margin-top:8px;padding:0 14px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid var(--pr2-line,#e8e6ee);background:var(--pr2-card,#fff);color:var(--pr2-ink-900,#17141f)}
.epc-tt-all summary{min-height:var(--pr2-tap,44px);display:flex;align-items:center;cursor:pointer;font-size:12px;color:var(--pr2-p700,#4b2e83)}
`;
/* 样式随挂点所在的根(shadow root / document / 尚未挂上时的那棵游离子树)注入一次;已有带 data-epc 的就不再注入。 */
function ensureStyle(mount) {
  const root = typeof mount.getRootNode === 'function' ? mount.getRootNode() : null;
  if (root && typeof root.querySelector === 'function' && root.querySelector('style[data-epc]')) return;
  mount.appendChild(el('style', null, CSS)).setAttribute('data-epc', '');
}
function frame(mount) {
  mount.textContent = '';
  mount.appendChild(el('style', null, CSS)).setAttribute('data-epc', '');
  return mount.appendChild(el('div', 'epc'));
}

/* ══ 课表区块(SCH-TIMETABLE-IN-DASHBOARD · 跨端契约 v1.0 冻结 2026-10-02 11:4x)══════════
   入栈两个**可选**键,与既有 `timetable` 状态枚举并列:
     `timetableRows?: Row[]` 非空、≤2000(CT-046 v1.1 起,原 200);另有 `ownedByViewerTrust?: true`(看的这个信托自己提交的,v1.5,见 `canConfirm`;卡上的 `trustCreated` 本件不读);
     `Row` 五必需键(都是非空字符串)+ 三可选键(判据只看**类型**:非字符串 ⇒ 整块不渲染;空串是合法字符串,只是不画出来)
     `timetableHold?: 'too_many'` 闭合枚举,只在该课被 TIMETABLE_TOO_MANY 拒时出现
   🔴 **判不出一律整块不渲染、零按钮**(编排者 2026-10-02 11:40 裁第 5 条):缺键 / 不是数组 / 空数组 /
      超 2000 / 任一行不是对象 / 任一必需键不是非空字符串 / 任一可选键不是字符串 / 两个键同时出现 /
      `timetableHold` 取表外值 / `timetable ∉ {sent, confirmed}`。
      ★ 判别位:**半份课表比没有课表更危险** —— 学校会照着一份缺课次的表去确认。 */
const TT_STATES = ['sent', 'confirmed'];
const TT_REQ = ['classId', 'day', 'localStartTime', 'localEndTime', 'subject'];
const TT_OPT = ['yearGroup', 'productType', 'termInfo'];
const TT_MAX = 2000;   // CT-046 v1.1 E5:与后端单卡上限同值
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const txt = (v) => typeof v === 'string' && v.trim() !== '';

/* 该卡能画的课表形:行数组 ⇒ 返回原序数组;hold ⇒ 返回 'too_many';都判不出 ⇒ null。 */
export function timetableFace(c) {
  if (!isObj(c) || !TT_STATES.includes(c.timetable)) return null;
  const hasRows = has(c, 'timetableRows'), hasHold = has(c, 'timetableHold');
  if (hasRows && hasHold) return null;                       // 多元素:两个键同时出现 ⇒ 判不出
  if (hasHold) return c.timetableHold === 'too_many' ? 'too_many' : null;   // 未知枚举 ⇒ 判不出
  if (!hasRows) return null;
  const r = c.timetableRows;
  if (!Array.isArray(r) || r.length === 0 || r.length > TT_MAX) return null;
  const ok = r.every((row) => isObj(row)
    && TT_REQ.every((k) => txt(row[k]))
    && TT_OPT.every((k) => !has(row, k) || typeof row[k] === 'string'));
  return ok ? r : null;   // 🔴 一行坏 ⇒ 整块不渲染,不是「丢那一行」
}

/* 课表摘要(ENR-PROGRESS-SCHOOL-ACTIONS P5 · 契约 CT-046 v1.0 §一 S1–S7、§三):只核与取用卡上的 `timetableSummary`,不从课表行推出摘要、不解析时刻。
   任一条不成立 ⇒ null(当作没有合法摘要:不出摘要、不出确认行、不出 Confirm、不出 Request changes)。一科一行:同科多个 classId 并成一行。 */
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const SUM_KEYS = ['classId', 'subject', 'slots', 'sessionCount', 'firstDate', 'lastDate', 'skipWeeks'];
const isMon = (w) => { const d = ymd(w); return !!d && d.getUTCDay() === 1; };
const wkMon = (v) => { const d = ymd(v); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
export function cardSummary(c, face) {
  const s = isObj(c) ? c.timetableSummary : null;
  if (!Array.isArray(face) || !Array.isArray(s)) return null;
  const okItem = (x) => isObj(x) && Object.keys(x).length === SUM_KEYS.length && SUM_KEYS.every((k) => has(x, k))   // S1
    && Array.isArray(x.slots) && x.slots.length > 0 && x.slots.every((t) => isObj(t) && Object.keys(t).length === 3   // S3
      && WD.includes(t.day) && HM.test(t.startTime) && HM.test(t.endTime) && t.startTime < t.endTime)
    && new Set(x.slots.map((t) => `${t.day} ${t.startTime} ${t.endTime}`)).size === x.slots.length
    && !!ymd(x.firstDate) && !!ymd(x.lastDate) && x.firstDate <= x.lastDate   // S5
    && Array.isArray(x.skipWeeks) && x.skipWeeks.length <= 60 && x.skipWeeks.every((w, k) => isMon(w)   // S6
      && (k === 0 || w > x.skipWeeks[k - 1]) && w > wkMon(x.firstDate) && w < wkMon(x.lastDate));
  if (!s.every(okItem)) return null;
  const sid = new Set(s.map((x) => x.classId));
  if (sid.size !== s.length) return null;   // S2
  const cnt = new Map(), subj = new Map();
  face.forEach((r) => { cnt.set(r.classId, (cnt.get(r.classId) || 0) + 1); subj.set(r.classId, !subj.has(r.classId) || subj.get(r.classId) === r.subject ? r.subject : null); });
  if (sid.size !== cnt.size || Array.from(sid).some((k) => !cnt.has(k))) return null;   // S7a
  if (s.some((x) => cnt.get(x.classId) !== x.sessionCount || subj.get(x.classId) !== x.subject)) return null;   // S7b / S7c
  const by = new Map();
  s.forEach((x) => {
    const g = by.get(x.subject) || by.set(x.subject, { slots: [], n: 0, a: x.firstDate, z: x.lastDate, skip: new Set() }).get(x.subject);
    x.slots.forEach((t) => { const k = `${t.day} ${t.startTime}–${t.endTime}`; if (!g.slots.includes(k)) g.slots.push(k); });
    g.n += x.sessionCount;
    if (x.firstDate < g.a) g.a = x.firstDate;
    if (x.lastDate > g.z) g.z = x.lastDate;
    x.skipWeeks.forEach((w) => g.skip.add(w));
  });
  const lines = [...by].map(([subj, g]) => `${subj} · ${g.slots.join(', ')} · ${g.n} session${g.n === 1 ? '' : 's'} · ${fmtDayMonth(g.a)} – ${fmtDayMonth(g.z)}`
    + (g.skip.size ? ` · no lessons w/c ${[...g.skip].sort().map(fmtDayMonth).join(', ')}` : ''));
  const all = [...by.values()];
  return { lines, first: all.reduce((m, g) => (g.a < m ? g.a : m), all[0].a), last: all.reduce((m, g) => (g.z > m ? g.z : m), all[0].z),
    skip: new Map(s.map((x) => [x.classId, x.skipWeeks])) };
}

/* EPC-TT-COMPACT(MJ 2026-10-19 拍「A 紧凑表格」):「View full timetable」展开区按 classId + 科目 + 星期 + 起止时刻(+ 三个可选键)分组,
   组头写一次,下面只列日期。只在卡上有合法摘要(折叠区才存在)时走这里;可选键进分组键,所以不同可选值分成两组,不丢字。
   🔴 任一行的起止不是 `YYYY/MM/DD HH:mm`、不是真实日历日、起止不在同一天、或起不早于止 ⇒ 回 null,
      调用处整块退回逐行原样文本 —— 不丢行、不猜;半张表比原样长句更危险(学校会照着它确认)。
   星期由日期推出(同后端 timetableSummary 口径,`day` 列不读);组内日期按时刻升序;组序 = 各组首次出现的顺序(行序由后端按 UTC 排好)。
   无课周只取摘要里该班的 skipWeeks(不自己算),且只列落在本组首周与末周之间的;全表日期跨了年 ⇒ 每个日期都带年份。 */
const LT = /^(\d{4})\/(\d{2})\/(\d{2}) ((?:[01]\d|2[0-3]):[0-5]\d)$/;
function slotOf(r) {
  const a = LT.exec(r.localStartTime), b = LT.exec(r.localEndTime), iso = a && `${a[1]}-${a[2]}-${a[3]}`, d = a && ymd(iso);
  return d && b && a[1] + a[2] + a[3] === b[1] + b[2] + b[3] && a[4] < b[4] ? { iso, at: r.localStartTime, wd: WD[(d.getUTCDay() + 6) % 7], s: a[4], e: b[4] } : null;
}
function compactGroups(face, skipOf) {
  const p = face.map(slotOf);
  if (p.some((x) => !x)) return null;
  const yr = new Set(p.map((x) => x.iso.slice(0, 4))).size > 1, fmt = (iso) => fmtDayMonth(iso) + (yr ? ` ${iso.slice(0, 4)}` : '');
  const by = new Map();
  face.forEach((r, i) => {
    const x = p[i], extra = TT_OPT.map((k) => r[k]).filter(txt), k = JSON.stringify([r.classId, r.subject, x.wd, x.s, x.e, extra]);
    (by.get(k) || by.set(k, { cls: r.classId, head: `${r.subject} · ${x.wd} ${x.s}–${x.e}${extra.length ? ` · ${extra.join(' · ')}` : ''}`, at: [] }).get(k)).at.push(x);
  });
  return [...by.values()].map((g) => {
    g.at.sort((m, n) => (m.at < n.at ? -1 : m.at > n.at ? 1 : 0));
    const a = wkMon(g.at[0].iso), z = wkMon(g.at[g.at.length - 1].iso);
    return { head: g.head, dates: g.at.map((x) => fmt(x.iso)), skip: (skipOf.get(g.cls) || []).filter((w) => w > a && w < z).map(fmt) };
  });
}

/**
 * 宿主造一个发送器交进来(契约 ③)。`send(cardId) → Promise`,语义**按两页真桥**:
 * **resolve ⇒ 已发出**(真桥 resolve 的是 `data`,如 `{ sent: true }`,**没有 `ok` 键**);
 * **reject ⇒ 失败**,除了码是 `CONFIRM_ALREADY` 时也算已发出(上游已收下过)。
 *
 * 🔴 **码在 `Error.message` 里,不在 `.code`**(Trust-CE 2026-10-02 现读出的真缺陷,详见决策台 SCH-TIMETABLE 契约行):
 *    `trust-dashboard.js:1198-1202` reject `new Error(errCode(r.error))`;school 的
 *    `lifecycle-01.js:271` → `lib/misc.js:46-52` 的 `normalizeErr` 也是 `new Error(code)`(另挂 `.detail`)。
 *    所以取码一律 `e.code || e.message`,判 `CONFIRM_ALREADY` 用**同一个取法** ——
 *    只比 `.code` 的话这条腿在两页都永不触发。
 * 🔴 **上一版按 pr-result 信封判(`r.ok === true`)是真 bug**:两页桥 resolve 的都是 `data`、没有 `ok` 键
 *    ⇒ 生产上**每次确认成功都会显示失败文案**。改判据的同时把 harness 的桩也改成真桥形 ——
 *    ★ 判别位:**桩比生产干净,判据的缺陷会被桩喂绿**(本仓同族:夹具比生产干净 = 测了不存在的形状)。
 * 四态记在返回的这个对象里,所以宿主整片重画后「已发出」还在;换快照时丢掉重造即可。
 * 🔴 重复点击(契约 ② a–d):同一拍同步置 `inflight` 并重画(按钮当场禁用)· 在飞再点无效 ·
 *    已发出后这张卡不再出按钮(就算快照里仍是 sent,上游每小时才回流)· 其它码 / reject / 30s
 *    看门狗 ⇒ 回 `failed`,按钮恢复 + 失败文案,**只有手势会再发,不自动重发**。
 *
 * 🔴 第二个参数 `viewer ∈ {'school','trust'}`(契约 v1.1 引入、v1.3 保留签名)。
 *    **表外值(含缺省)⇒ 返回 `null`** ⇒ 宿主拿到的是「没有发送器」⇒ 零按钮。
 *    判不出看的人是谁,就不给他按钮 —— 这比默认按 school 放行安全。
 *    `'trust'` 是合法取值(造得出发送器);它获不获得确认资格由 `canConfirm` 按卡上的 `ownedByViewerTrust` 定(v1.5)。
 */
/** 从真桥的 reject 值里取码:两页都把码放在 `Error.message`,`.code` 只是将来可能有的那一支。 */
const codeOf = (e) => (e && (e.code || e.message)) || 'INTERNAL';

export function makeTimetableConfirmer(send, viewer) {
  if (viewer !== 'school' && viewer !== 'trust') return null;
  const st = new Map();
  const api = {
    viewer,
    stateOf: (id) => st.get(id) || 'idle',
    run(id, repaint) {
      const now = api.stateOf(id);
      if (now === 'inflight' || now === 'sent') return false;
      st.set(id, 'inflight');
      if (typeof repaint === 'function') repaint();
      let done = false;
      const settle = (next) => {
        if (done) return;
        done = true;
        st.set(id, next);
        if (typeof repaint === 'function') repaint();
      };
      const wd = setTimeout(() => settle('failed'), 30000);
      Promise.resolve().then(() => send(id)).then(() => {
        clearTimeout(wd);
        settle('sent');                       // 真桥 resolve = 上游收下了(resolve 的是 data,没有 ok 键)
      }, (e) => {
        clearTimeout(wd);
        settle(codeOf(e) === 'CONFIRM_ALREADY' ? 'sent' : 'failed');
      });
      return true;
    },
  };
  return api;
}

/* 动作行:按 confirmer 的四态重画自己。`confirmed` 的卡根本不进这里(只读)。 */
function ttAction(wrap, cardId, conf, fb) {
  wrap.textContent = '';
  const s = conf.stateOf(cardId);
  if (s === 'sent') { wrap.appendChild(el('p', 'epc-tt-say', COPY.timetableSent)); confRow(wrap, COPY.confSent, 'epc-ok'); fbBtn(wrap, fb); return; }
  const b = wrap.appendChild(el('button', 'epc-tt-btn', COPY.timetableConfirm));
  b.type = 'button';
  if (s === 'inflight') b.disabled = true;
  b.addEventListener('click', () => conf.run(cardId, () => ttAction(wrap, cardId, conf, fb)));
  if (s === 'failed') wrap.appendChild(el('p', 'epc-tt-say', COPY.timetableFailed));
}

/**
 * 出按钮的**四条件**:`timetable === 'sent'` · 行形合法(由 `timetableFace` 判) · 宿主给了发送器 ·
 * 看的人有资格 —— `viewer === 'school'` 一律有;`viewer === 'trust'` **只对信托自建报名的卡**
 * (v1.5 起 `card.ownedByViewerTrust === true`;该键缺失或畸形一律当没有)。缺一 ⇒ 只画只读区块、零按钮。
 *
 * 🔴 **这条腿的口径三天内摆过三次,这里记住最后那一次,免得下一个人照中间某一版改**:
 *    11:50 信托也要出按钮(只对自建报名)⇒ 12:24 回退(信托 / LA 机构在系统里就是学校账号、走学校腿)
 *    ⇒ **14:24 MJ 拍方案 B 定稿:真正的信托账号(mat / la 型)自己也提交报名、要能确认自己的课表**
 *    ⇒ 信托腿**恢复**,仍以 `card.trustCreated === true` 为闸(不是「读范围内所有 sent 卡」那个方案 A)。
 *    v1.3 那次摘除作废。表外 viewer 仍在 `makeTimetableConfirmer` 那一层回 `null`。
 *    ⇒ **v1.5(10-05)闸从 `trustCreated` 换成 `ownedByViewerTrust`**,口径(自建报名才出)不变,换的是哪把键:
 *    `trustCreated` 答「**某个**信托提交过」,后端收单看「**看的这个**信托提交的」—— 成员校换过信托后,
 *    旧卡上会出一个点了必被拒的按钮。`trustCreated` 仍可能在卡上,本件不再读它;新件遇旧后端 = 键缺 = 零按钮。
 *    ★ 判别位:**口径反复过的判据,注释要记【最后定稿那一次】并标明它推翻了谁** ——
 *      只写当前规则,下一个人无法判断自己手里的旧口径是不是更新的。
 */
/* 反馈键(P7):宿主给了回调才出;点它把这张卡的 cardId 与课程名交回宿主(School 宿主打开 Raise a ticket 表单)。 */
function fbBtn(wrap, fb) {
  if (typeof fb !== 'function') return;
  const b = wrap.appendChild(el('button', 'epc-tt-fb', COPY.timetableFeedback));
  b.type = 'button';
  b.addEventListener('click', () => fb());
}
/* 发出确认后同一张卡上的 School confirmation 行跟着改(不等整片重画)。 */
function confRow(wrap, text, cls) {
  const li = wrap.closest('.epc-card') && wrap.closest('.epc-card').querySelector('[data-epc-conf]');
  if (li) { li.textContent = text; li.className = cls; }
}

function canConfirm(c, conf) {
  if (c.timetable !== 'sent' || !cardSummary(c, timetableFace(c))) return false;
  if (!conf || typeof conf.stateOf !== 'function' || typeof conf.run !== 'function') return false;
  if (conf.viewer === 'school') return true;
  return conf.viewer === 'trust' && c.ownedByViewerTrust === true;
}

/* 把课表区块挂到卡上。有合法摘要 ⇒ 折叠区画分组紧凑表(`compactGroups`);没有摘要、或紧凑表判不出 ⇒ 逐行**原样文本**:
   不解析、不换时区、不排序(顺序由后端定)。 */
function ttBlock(card, c, conf, fb) {
  const face = timetableFace(c);
  if (!face) return;
  const sec = card.appendChild(el('section', 'epc-tt'));
  sec.appendChild(el('h5', 'epc-tt-t', COPY.timetableTitle));
  if (face === 'too_many') { sec.appendChild(el('p', 'epc-tt-say', COPY.timetableTooMany)); return; }
  const sum = face === 'too_many' ? null : cardSummary(c, face);
  if (sum) { const su = sec.appendChild(el('ul', 'epc-tt-sum')); sum.lines.forEach((t) => su.appendChild(el('li', null, t))); }
  const all = sum ? sec.appendChild(el('details', 'epc-tt-all')) : sec;
  if (sum) all.appendChild(el('summary', null, COPY.timetableAll));
  const ul = all.appendChild(el('ul', 'epc-tt-rows')), grp = sum && compactGroups(face, sum.skip);
  if (grp) grp.forEach((g) => {
    const li = ul.appendChild(el('li', 'epc-tt-g')), d = (li.appendChild(el('div', 'epc-tt-gh', g.head)), li.appendChild(el('div', 'epc-tt-gd')));
    g.dates.forEach((t, i) => { if (i) d.appendChild(document.createTextNode(' · ')); d.appendChild(el('span', null, t)); });   // 日期整个不断开,只在「 · 」处换行
    if (g.skip.length) li.appendChild(el('div', 'epc-tt-gs', `no lessons w/c ${g.skip.join(', ')}`));
  });
  else face.forEach((r) => {
    const extra = TT_OPT.map((k) => r[k]).filter(txt);
    ul.appendChild(el('li', null,
      `${r.day} ${r.localStartTime}–${r.localEndTime} · ${r.subject}${extra.length ? ` · ${extra.join(' · ')}` : ''}`));
  });
  const cb = typeof fb === 'function' ? () => fb(c.cardId, typeof c.courseLabel === 'string' && c.courseLabel.trim() ? c.courseLabel : COPY.courseFallback) : null;
  if (canConfirm(c, conf)) ttAction(sec.appendChild(el('div', 'epc-tt-act')), c.cardId, conf, cb);
  else if (c.timetable === 'confirmed' && sum) fbBtn(sec.appendChild(el('div', 'epc-tt-act')), cb);
}

/* 2026-11-30 ENR-PROGRESS-PRELIM-HINT(MJ 待办第 137 条「甲」):CRAFT 卡课表未发出时阶段条下的提示块;图标是静态 SVG 常量,字只走 textContent。 */
const PRELIM_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M12 14v3l2 1"/></svg>';
function prelimBlock() {
  const box = el('div', 'epc-prelim'), ic = box.appendChild(el('span', 'epc-prelim-ic')), tx = box.appendChild(el('div'));
  box.setAttribute('data-epc-prelim', ''), (ic.innerHTML = PRELIM_ICON);
  tx.appendChild(el('span', 'epc-prelim-t', COPY.ttPrelimTitle)), tx.appendChild(el('p', null, COPY.ttPrelimBody));
  return box;
}
/* 一张卡;判不出稳定键或阶段 ⇒ null(整张不出,同批其余照出)。 */
function renderCard(c, top, conf, fb) {
  if (!isObj(c) || typeof c.cardId !== 'string' || c.cardId === '' || !Object.prototype.hasOwnProperty.call(STAGE_OF, c.phase)) return null;
  const card = el('article', 'epc-card');
  card.dataset.card = c.cardId;
  const hd = card.appendChild(el('div', 'epc-hd'));
  const label = typeof c.courseLabel === 'string' && c.courseLabel.trim() ? c.courseLabel : null, who = pupilSummary(c);
  const cid = courseIdPair(c);
  hd.appendChild(el('h4', 'epc-t', titleOf(cid, label, who)));
  const upd = isObj(top) && top.stale === true ? fmtUpdated(top.lastUpdatedAt) : null;
  if (upd) hd.appendChild(el('span', 'epc-upd', `Last updated ${upd}`));
  if (cid && label) card.appendChild(el('p', 'epc-sub', label));
  pbyBlock(card, c);
  const at = STAGE_OF[c.phase], ol = card.appendChild(el('ol', 'epc-stages'));
  COPY.stages.forEach((t, i) => {
    const li = ol.appendChild(el('li', i < at ? 'done' : null, t));
    if (i === at) li.setAttribute('aria-current', 'step');
  });
  const rows = [];
  const tf = timetableFace(c), ts = tf && tf !== 'too_many' ? cardSummary(c, tf) : null;
  const start = fmtPlanned(ts ? ts.first : c.plannedStartDate);   // 有合法课表摘要 ⇒ 写第一节课那天,计划日不再出(SPEC-ENR-PROGRESS-FIRST-LESSON)
  if (start) rows.push(`${ts ? 'First lesson' : 'Planned start'}: ${start}`);
  if (ts) rows.push([`Timetable: ${fmtDayMonth(ts.first)} – ${fmtDayMonth(ts.last)}`, 'epc-ok']);
  else if (c.timetable === 'sent' || c.timetable === 'confirmed') rows.push(['Timetable: being prepared', 'epc-todo']);
  else if (c.phase === 'craft') ol.after(prelimBlock());   // 2026-11-30 MJ 第 137 条甲:提示块紧跟阶段条,清单里不再有这一行
  if (c.timetable === 'confirmed' && ts) rows.push([COPY.confDone, 'epc-ok', 1]);
  else if (c.timetable === 'sent' && ts) rows.push(conf && conf.stateOf && conf.stateOf(c.cardId) === 'sent' ? [COPY.confSent, 'epc-ok', 1] : conf && conf.viewer === 'school' ? [COPY.confWait, 'epc-todo epc-due', 1] : [COPY.confPending, 'epc-todo', 1]);
  if (c.teacherAssigned === true) rows.push(['Teacher assigned', 'epc-ok']);
  else if (c.teacherAssigned === false) rows.push(['Teacher being arranged', 'epc-todo']);
  if (c.pupilAccounts === 'ready') rows.push(['Pupil accounts: ready', 'epc-ok']);
  else if (c.pupilAccounts === 'in_progress') rows.push(['Pupil accounts: in progress', 'epc-todo']);
  const wl = c.itWhitelist, on = isObj(wl) ? fmtDayMonth(wl.sentAt) : null;
  if (on && Array.isArray(wl.sentTo) && wl.sentTo.length && wl.sentTo.every((x) => typeof x === 'string' && x.trim())) {
    rows.push([`Whitelist details sent to ${wl.sentTo.join(', ')} on ${on}`, 'epc-ok']);
  }
  if (c.confirmationLetter === 'sent') rows.push(['Confirmation letter sent', 'epc-ok']);
  else if (c.confirmationLetter === 'pending') rows.push(['Confirmation letter being prepared', 'epc-todo']);
  if (typeof c.poNumber === 'string' && c.poNumber.trim()) rows.push([`PO number: ${c.poNumber}`, 'epc-ok']);
  else if (c.poNumber === null) rows.push(['PO number: not yet received', 'epc-todo']);   // 无键 ≠ null(契约 R4):无键不出行
  if (rows.length) {
    const ul = card.appendChild(el('ul', 'epc-rows'));
    rows.forEach((r) => { const li = Array.isArray(r) ? ul.appendChild(el('li', r[1], r[0])) : ul.appendChild(el('li', null, r)); if (Array.isArray(r) && r[2]) li.setAttribute('data-epc-conf', ''); });
  }
  ttBlock(card, c, conf, fb);
  return card;
}

function cards(host, items, top, conf, fb) {
  const grid = el('div', 'epc-grid');
  items.forEach((c) => { const n = renderCard(c, top, conf, fb); if (n) grid.appendChild(n); });
  host.appendChild(grid);
  return grid.children.length;
}

/* IT 清单:整块只画一次(与学校无关)。坏段丢弃、好段照列;全坏 ⇒ 不画,返回 false。 */
export function renderAllowList(mount, itAllowList) {
  const secs = isObj(itAllowList) && Array.isArray(itAllowList.sections)
    ? itAllowList.sections.filter((s) => isObj(s) && Array.isArray(s.entries) && s.entries.some((e) => typeof e === 'string' && e.trim()))
    : [];
  if (!secs.length) return false;
  /* 单独调用时(Trust 整节一次,可能一所学校块都没画)样式不能靠「别的块先 frame 过」—— 自己保证在场(pages#1353 r1)。 */
  ensureStyle(mount);
  const d = mount.appendChild(el('details', 'epc-it'));
  d.appendChild(el('summary', null, COPY.allowList));
  secs.forEach((s) => {
    if (typeof s.title === 'string' && s.title.trim()) d.appendChild(el('h5', null, s.title));
    const ul = d.appendChild(el('ul'));
    s.entries.forEach((e) => { if (typeof e === 'string' && e.trim()) ul.appendChild(el('li', null, e)); });
  });
  return true;
}

/* 整块(School = 本校)。返回 { state: 'failed' | 'empty' | 'cards', cards }。
   判不出(信封不是 ok:true、data 不是对象、items 不是数组)= 中性失败句,不画空列表冒充「没有报名」。 */
export function renderEnrolProgress(mount, env, opts) {
  const box = frame(mount), d = isObj(env) && env.ok === true ? env.data : null;
  if (!isObj(d) || !Array.isArray(d.items)) { box.appendChild(el('p', 'epc-say', COPY.failed)); return { state: 'failed', cards: 0 }; }
  if (d.truncated === true) box.appendChild(el('p', 'epc-top', COPY.truncated));
  const n = d.items.length ? cards(box, d.items, d, (opts || {}).timetableConfirm, (opts || {}).timetableFeedback) : 0;
  if (!d.items.length) box.appendChild(el('p', 'epc-say', COPY.noEnrolments));
  renderAllowList(box, d.itAllowList);
  return { state: d.items.length ? 'cards' : 'empty', cards: n };
}

/* Trust 每所学校一块。标题默认画、opts.noTitle 不画;从不画 IT 清单(整节一次,用 renderAllowList;opts.noAllowList 兼容接受)。 */
export function renderSchoolBlock(mount, school, top, opts) {
  const o = opts || {}, box = frame(mount);
  if (!o.noTitle && isObj(school) && typeof school.schoolName === 'string') box.appendChild(el('h3', 'epc-sch', school.schoolName));
  if (!isObj(school) || school.unavailable === true || !Array.isArray(school.items)) { box.appendChild(el('p', 'epc-say', COPY.unavailable)); return { state: 'failed', cards: 0 }; }
  if (!school.items.length) { box.appendChild(el('p', 'epc-say', COPY.noEnrolments)); return { state: 'empty', cards: 0 }; }
  if (school.truncated === true) box.appendChild(el('p', 'epc-top', COPY.truncated));
  return { state: 'cards', cards: cards(box, school.items, top, o.timetableConfirm, o.timetableFeedback) };
}

/* TRUST-OVERVIEW-PARITY §3.8(信托 Overview 待确认卡):只收课表已发出、且卡上 ownedByViewerTrust === true 的卡;不可用的学校整校不收。
   自建块的标题用本件 COPY.ownBlockTitle(冻结码读的是本件 COPY,与 pr-provision-extend 的同名句同字)。 */
export function trustToConfirm(memberSchools, ownItems) {
  const keep = (items) => (Array.isArray(items) ? items.filter((c) => isObj(c) && c.timetable === 'sent' && c.ownedByViewerTrust === true) : []);
  const out = [];
  if (Array.isArray(memberSchools)) {
    for (const s of memberSchools) {
      if (!isObj(s)) continue;
      if (s.unavailable === true) continue;
      const items = keep(s.items);
      if (items.length) out.push({ schoolId: s.schoolId, schoolName: s.schoolName, items });
    }
  }
  const mine = keep(ownItems);
  if (mine.length) out.push({ schoolId: null, schoolName: COPY.ownBlockTitle, items: mine });
  return out;
}
