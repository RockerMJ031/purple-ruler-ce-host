/*!
 * pr-family-timetable.v1.js — Purple Ruler CE 共享层:家长课表待办与编辑面 v1(CATC-TIMETABLE-OWNER O4)
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 规格:cma `docs/specs/SPEC-CATC-TIMETABLE-OWNER-2026-11-06.md` §九 单 5(O4);
 * 契约:cma `docs/rules/contracts/CT-CATC-TIMETABLE-OWNER-v1.0-frozen.md` §四 键面 `timetableTodos` / `saveFamilyTimetable`、§五 文案 D1–D8。
 * 消费者:parent-dashboard(运行时 import() 这个冻结 URL;本件是**页专属运行时件**,定位照 pr-student-dashboard-joinhelp.v1.js 先例)。
 *
 * 🔴 **只按契约键渲染,不认调用方是谁**。项的七键由后端 O5 给全:
 *    `{ handoffId, studentFirstName, courseName, schoolName, hoursPerWeek, state, schedule }`。
 * 🔴 **缺键 ≠ 空名单**(契约 §四:未绑定 / ok:false / 查询超 50 行 ⇒ 不带键;零项 = `[]`)。
 *    不带键 ⇒ 回 absent;空数组 ⇒ 回 0 行:**判据层相反、屏上同形**(宿主对两者都收起卡;差别由 CATC-PD-NO-KEY 与 -TODOS-EMPTY-LIST 各自钉住)。画一张「没有待办」的空卡会把
 *    「后端没给」说成「确实没有」—— 同一类事故在姊妹件上付过账。
 * 🔴 **`state` 表外一律不渲染**(`todoFace` 回 `null`):闭集只有 `awaiting_family` / `family_submitted`,
 *    后端哪天多一个态,这里宁可少画一行,也不拿「未知态」当可编辑。
 * 🔴 **姓名与校名只经 textContent 进可见文本**,不进任何属性、日志、存储(家长看板含 PII)。
 *    `handoffId` 只作 `data-handoff`,不进可见文本。
 * 🔴 **D5 的 disabled 只由冻结式 `canSend` 决定**,重叠 / 半填**不并进它** —— 两者合并会让
 *    「0 行也可点」那把刀(T4 V51)打不响:合并后把 canSend 写成恒真,按钮仍因对账条非 ok 而灰,
 *    `CATC-PD-EDITOR-ADD` 一格不红。所以分两层:disabled 走冻结式,重叠 / 半填在**动作里**拒。
 *
 * ── 宿主接线(页里只留一行指针,承重理由住这里;ARCH 2026-11-06 裁:页是产物轨、注释逐行吃额度)──
 * 🔴 **宿主不许先判「键在不在」再决定加不加载本件**。那会是同一条判据的第二个执行点:既违反
 *    「一条判据只有一个执行点」,又会让 T4 V53(把下面 `todosFace` 的 absent 支改成 list)打不响 ——
 *    页先行返回的话,`CATC-PD-NO-KEY` 那一格永远绿。所以宿主一律加载、一律问本件。
 * 🔴 **本件取不到时出 D8 + 留痕,不按「没有待办」处理**:取不到渲染器时谁都不知道有没有待办,
 *    告诉家长「这会儿读不到」才是 fail-closed 的那一边;静默当成「没有」会把一条读失败变成零痕迹。
 * 🔴 **缺键 ≠ 空名单**:契约 §四 把两者判成相反行为,所以宿主的 normalize 用**条件展开**把键原样搬过来,
 *    不写 `Array.isArray(…) ? … : []` 那种取值加默认 —— 一加默认,两件事就被抹成同一个值。
 *
 * 版本契约:`pr-family-timetable.v1.js` 是冻结文件名,消费者 pin 绝对 Pages URL;bugfix 原地改 v1,破坏性改动出 v2。
 * 必须登记在 deploy-allowlist.txt —— 不登记 = 线上 404。
 * 零网络、零全局副作用:本件只收数据、只回 DOM 与判定;发送动作由宿主经 `opts.send` 注入,不注入 ⇒ 零提交钮。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */
export const VERSION = 1;

/* 校名替换位的兜底(CATC-SCHOOLNAME-FALLBACK,2026-11-09)。后端没把 `schoolName` 给全时,原来四句
   (D5 / D6 / D7 / D10)会把 `undefined` 逐字印给家长看 —— 实测 11-08 验收清单那一轮。
   🔴 这里不照抄「空 > 假」那条:页里另外三处校名(顶栏 / 孩子卡副标题 / 切孩子列表)是**独立显示位**,
      留空只是少一个词;本件这四句是**句中替换位**,留空会把句子打断成「Send to  to confirm」。
      所以归一成一个通用替换词,句子仍然读得通、也没有谎称学校是谁。
   🔴 D10 的替换位在**句首**(前面是句号),所以那一句单独取首字母大写的那一份;
      两个值只差大小写,比较用 `=== SCHOOL_FALLBACK`,**绝不对真实校名做大小写加工**
      (真名里有 `deVere` 这种首字母小写的写法,加工 = 改客户的名字)。 🔴 2026-11-12(契约 v1.1 §六,派单 18):D5 / D7 整句换掉后不再带替换位 ⇒ 兜底现在只覆盖 D6 与 D10。 */
export const SCHOOL_FALLBACK = 'your school';
const SCHOOL_FALLBACK_LEAD = 'Your school';
const leadSchool = (t) => (t.schoolName === SCHOOL_FALLBACK ? SCHOOL_FALLBACK_LEAD : t.schoolName);

/* 冻结文案(契约 §五 D1–D8,逐字)。改字只动这里;消费者按常量断言,不抄字面。 */
export const COPY = {
  /* MODAL-POLISH 2026-11-10:`1 hours a week` 是 MJ 在真站上看见的(hoursPerWeek=1 走同一句)。
     🔴 只按 `=== 1` 分单数,不写 `<= 1`:0 与负数不该走到这句(todoFace 只认 awaiting_family,
        而 barState 对非正整数先回 required),真要漏过来,`0 hours` 也比 `0 hour` 读得通。 */
  todo: (t) => `Add ${t.studentFirstName}'s weekly timetable (${t.hoursPerWeek} ${Number(t.hoursPerWeek) === 1 ? 'hour' : 'hours'} a week)`,
  todoBtn: 'Add times',
  editTitle: (t) => `Weekly timetable · ${t.studentFirstName} · ${t.courseName}`,
  editHelp: 'Every lesson is 1 hour. Choose the day and start time for each lesson.',
  send: 'Send lesson times',                                                                                     // D5
  sent: (t) => `Thanks — we've sent these times to ${t.schoolName}. We'll now arrange the lessons.`,          // D6
  waiting: "We've received these times and are arranging the lessons.",                                        // D7
  readFail: "We couldn't load this timetable just now. Please try again in a moment.",
  saveFail: "We couldn't send these times just now. Please try again in a moment.",                                   // D9
  saveClosed: (t) => `These lesson times can no longer be changed here. ${leadSchool(t)} or Purple Ruler will be in touch.`,   // D10(校名在句首 ⇒ 兜底取大写那一份)
  addRow: 'Add a lesson time',
  removeRow: 'Remove',
  dayLabel: 'Day',
  startLabel: 'Start time',
  dayBlank: 'Choose a day',
};

/* 对账条(契约 §五 D4「与 CATC-HOURS-MATCH 同一套」)。字面取自 pages `docs/SPEC-ENR-CATC-HOURS-MATCH-r0.md`
   §四·附 的 `catcBarText`(该单 CE 实现尚未合入 main,所以真源是那份已合规格,不是某份在飞的码)。
   🔴 那边按**半小时格**存(have / want 都是半小时数),家长这边每节固定 1 小时 ⇒ 这里直接按小时数算,
      显示出来的句子逐字同形。两边哪天要合并成一份共享件,合并的是这张表,不是各抄一遍。 */
export const BAR = {
  required: (have) => `Scheduled ${have} h · Enter the hours per week (whole or half hours, above 0).`,
  incomplete: () => 'Finish or remove the incomplete lesson time.',
  overlap: () => 'Two lesson times overlap on the same day. Each lesson is 1 hour.',
  ok: (have, want) => `Scheduled ${have} h / Required ${want} h · matches`,
  mismatch: (have, want) => `Scheduled ${have} h / Required ${want} h · Difference ${Math.abs(want - have)} h`,
};

/* 本件自带样式,由宿主挂进影子树(消费者只有一个 import 点,样式跟着画它的人走:
   页里留一份 CSS 等于两个地方改一件事,而这些类名只有本件用得到)。 */
export const CSS = `/* ——— CATC-TIMETABLE-OWNER O4:家长课表待办与编辑面 ———
   🔴 窄屏一律纵向:日 / 时刻 / 删行三件写成 flex-wrap,不给任何一件写死像素宽 ——
   手机档(≤640)三件挤一行会把删钮顶出视口,而横向溢出在本仓是硬指标。
   触摸目标走 --pr2-tap token,不写字面 44px(rules/ce-ui.md)。 */
.famtt-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 0}
.famtt-row + .famtt-row{border-top:1px solid var(--pr2-line)}
.famtt-txt{flex:1 1 220px;font-size:13px}
.famtt-h{margin:0 0 6px;font-size:16px}
.famtt-help{margin:0 0 12px;font-size:12.5px;color:var(--pr2-ink-500)}
.famtt-r{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 8px}
.famtt-r[data-bad="1"]{outline:2px solid var(--pr2-amber);outline-offset:3px;border-radius:8px}
/* MODAL-POLISH 2026-11-10:日 / 时刻两件改挂设计系统的 pr2-input(类加在元素上),这里只留**布局**。
   原来这两行自造了 border / radius / background / font-size —— 盒子对了,皮肤却是各画各的:
   🔴 实测(1440x900)两件的 boundingBox 本来就都是 44 高,**不齐的不是盒子是皮肤** ——
      <select> 没 appearance:none ⇒ 保留 macOS 原生箭头与内置渲染,<input type=time> 是另一套。
      所以修法不是调高度(调了也白调),是让两件走同一张皮:select.pr2-input 自带 appearance:none
      + 设计系统那枚灰箭头,input 侧拿到同样的 border / radius / focus 色。
   🔴 min-height 仍由本件写 44:.pr2-input 基线是 36,只有 select.pr2-input 提到 44 ——
      照搬会让 time 框比 select 矮 8px(pr-design-v2.css §select 两条自己写明了这个已知后果,
      并指「若判定要等高,正解是把 input 也提到 44」)。本件就是那个判定。
   ⚠️ 本条必须排在设计系统表之后生效(宿主把本件 CSS appendChild 进影子树 ⇒ 天然在后),
      同特异性靠顺序赢;哪天宿主改成先插本件,这里要换成 input.famtt-start 提特异性。 */
.famtt-day,.famtt-start{flex:1 1 130px;min-width:0;min-height:var(--pr2-tap)}
.famtt-add,.famtt-del,.famtt-send,.famtt-open{min-height:var(--pr2-tap)}
/* 加行钮与提交钮同宽(两者都是 sheet-b 这个 1 列 grid 的直接子项 ⇒ 本来就 stretch 成整宽),
   层级靠皮肤分:加行 = ghost(白底细边),提交 = primary(实心)。不给加行写 width,免得与 grid 打架。 */
.famtt-bar{margin:12px 0 0}
.famtt-ro{margin:0;padding-left:18px;font-size:13px}
.famtt-done{margin:12px 0 0;font-size:13px}`;

/* 写失败两支(契约勘误 v1.0.1 §一之四):拒码在闭集里 = 这张单在这里改不动了 ⇒ 收起提交钮(D10 · 留痕 famtt:save-closed);
   其余(调用抛 / BAD_INPUT / HOURS_MISMATCH / 码表外)都按「这会儿没送出去」⇒ 提交钮留着可再试(D9 · 留痕 famtt:save-failed)。
   🔴 判据住本件、只有这一个执行点:页里再写一份 `code === 'NOT_LINKED' || …` 就会让「把两支合成一句」那把刀打不响。
   🔴 文案 D9 / D10 = 勘误 v1.0.1 表里那两句逐字(MJ 2026-11-06 22:16 原话「D9/D10 文案可以」);判据与格在换文案前后一字未动。 */
export const SAVE_CLOSED = Object.freeze(['NOT_LINKED', 'TIMETABLE_NOT_PENDING']);
export function saveFace(code) { return SAVE_CLOSED.indexOf(String(code)) >= 0 ? 'closed' : 'retry'; }
/* 文案与那一支绑死,不让调用方自己挑句子:挑错句 = 屏上说「再试一次」而钮已经收起(或反过来)。 */
export function saveCopy(face, t) { return face === 'closed' ? COPY.saveClosed(t) : COPY.saveFail; }

export const DOWS = Object.freeze(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
export const TRACE_READ_FAILED = 'famtt:read-failed';

/* ── 判定(规格 §三 3.4 冻结片段,逐字照抄;T4 V51–V53 的刀锚就在这三行)──────────────── */
export function todosFace(snap) {
  if (!Object.prototype.hasOwnProperty.call(snap, 'timetableTodos')) return 'absent';
  return Array.isArray(snap.timetableTodos) ? 'list' : 'absent';
}
export function todoFace(t, rowsNow) {
  if (t.state === 'family_submitted') return 'readonly';
  if (t.state !== 'awaiting_family') return null;
  return { face: 'edit', canSend: rowsNow === t.hoursPerWeek };
}

/* ── 行校验(与报名侧 `schedRowOk` 同判据:日在闭集 + HH:mm 且**范围**也对)───────────────
   🔴 只判形状不判范围会把 `25:00` / `09:60` 放行(报名侧为这条留过疤)。 */
export const realHHmm = (v) => {
  const m = /^([0-9]{2}):([0-9]{2})$/.exec(v || '');
  return !!m && +m[1] <= 23 && +m[2] <= 59;
};
export const rowOk = (r) => !!r && DOWS.indexOf(r.day) >= 0 && realHHmm(r.start);
const rowBlank = (r) => !!r && !r.day && !r.start;          // 刚加的空行:不算错,也不计数
const toMin = (t) => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? (+m[1] * 60 + +m[2]) : NaN; };

/* 同日两节开始时间相差不足 60 分钟即重叠;恰 60 分钟是首尾相接,不算(与报名侧 C4 同口径)。 */
export function hasOverlap(rows) {
  const ok = (rows || []).filter(rowOk);
  for (let i = 0; i < ok.length; i += 1) {
    for (let j = i + 1; j < ok.length; j += 1) {
      if (ok[i].day !== ok[j].day) continue;
      if (Math.abs(toMin(ok[i].start) - toMin(ok[j].start)) < 60) return true;
    }
  }
  return false;
}

/* 对账条五态。顺序是判据的一部分:小时数判不出 ⇒ required 先行(不拿 0 去比);
   再判半填、再判重叠,最后才比数 —— 后面三态都要求「每一行都读得懂」。 */
export function barState(rows, hoursPerWeek) {
  const want = Number(hoursPerWeek);
  if (!Number.isInteger(want) || want <= 0) return 'required';
  const list = rows || [];
  if (list.some((r) => !rowOk(r) && !rowBlank(r))) return 'incomplete';
  if (hasOverlap(list)) return 'overlap';
  return list.filter(rowOk).length === want ? 'ok' : 'mismatch';
}
export function barText(rows, hoursPerWeek) {
  const have = (rows || []).filter(rowOk).length;
  const want = Number(hoursPerWeek);
  const st = barState(rows, hoursPerWeek);
  return st === 'required' ? BAR.required(have)
    : st === 'incomplete' ? BAR.incomplete()
      : st === 'overlap' ? BAR.overlap()
        : st === 'ok' ? BAR.ok(have, want) : BAR.mismatch(have, want);
}

/* ── 渲染 ────────────────────────────────────────────────────────────────────────────── */
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;          // 🔴 一律 textContent:姓名 / 校名不进 innerHTML
  return n;
};

/* 待办清单。回 `'absent'`(不带键 / 非数组 ⇒ 宿主整块不渲染)或渲染出来的行数。
   表外态的项**一行都不画**,所以回的数可能小于 `items.length`。
   🔴 每一行画成什么,**只问 `todoFace` 这一个判据**,不在这里再写一次 `t.state === …` ——
      第二份状态判断会让 T4 V52(把 `'readonly'` 改成 `null`)打不响:那把刀改了判据,
      而渲染照着自己那份 state 比较照画,`CATC-PD-SUBMITTED-RO` 一格永远绿。
   🔴 `family_submitted` 的只读课表**就画在清单这一行里**,不另开面:D7 与那份课表是同一句话的
      两半,拆到弹窗里家长要多点一次才看得见「学校在确认什么」。 */
export function renderTodos(box, snap, opts) {
  const face = todosFace(snap);
  if (face === 'absent') { box.textContent = ''; return 'absent'; }
  const o = opts || {};
  box.textContent = '';
  let shown = 0;
  for (const raw of snap.timetableTodos) {
    if (!raw || typeof raw !== 'object') continue;        // 项畸形 ⇒ 那一行不出(不画占位)
    /* 🔴 校名归一**只有这一个执行点**:往下所有拿到这一项的人(本件四句文案、宿主的编辑面与写失败两支,
       都经 opts.open 拿到的就是这个归一后的项)看到的都是同一个值。多归一一次 = 多一个会漂的真源。 */
    const t = (typeof raw.schoolName === 'string' && raw.schoolName.trim()) ? raw : { ...raw, schoolName: SCHOOL_FALLBACK };
    const f = todoFace(t, 0);
    if (f === null) continue;                             // 表外态 ⇒ 不渲染
    const row = el('div', 'famtt-row');
    row.setAttribute('data-handoff', String(t.handoffId || ''));
    row.setAttribute('data-state', String(t.state || ''));
    if (f === 'readonly') {
      row.appendChild(el('span', 'famtt-txt', COPY.waiting));
      row.appendChild(roList(t));
    } else {
      row.appendChild(el('span', 'famtt-txt', COPY.todo(t)));
      if (typeof o.open === 'function') {
        const b = el('button', 'pr2-btn primary famtt-open', COPY.todoBtn);
        b.type = 'button';
        b.addEventListener('click', () => o.open(t));
        row.appendChild(b);
      }
    }
    box.appendChild(row);
    shown += 1;
  }
  return shown;
}

function roList(t) {
  const ro = el('ul', 'famtt-ro');
  for (const r of (t.schedule || [])) {
    if (rowOk(r)) ro.appendChild(el('li', null, `${r.day} · ${r.start}`));
  }
  return ro;
}

/* 编辑面。`state.rows` 由宿主持有(重画不清空家长已填的行);本件不留模块级状态。
   `family_submitted` ⇒ 只读面:零加行钮、零提交钮,只出 D7 与那份课表。 */
export function renderEditor(box, t, state, opts) {
  const o = opts || {};
  const face = todoFace(t, (state.rows || []).filter(rowOk).length);
  box.textContent = '';
  if (face === null) return null;                         // 表外态:整面不渲染
  /* MODAL-POLISH:标题优先交给宿主的 sheet 头(弹窗骨架 `.pr2-sheet-h` 本来就是放标题的位,
     `<h3>` 在左、关闭钮 `margin-left:auto` 在右)。原来标题画在 sheet-b 里,头那行只剩一个 ×,
     屏上是 **82px 空白压着标题**(实测 1440x900:sheet 顶 y=200,标题 y=282)。
     🔴 没接线时仍自画 h2:标题宁可位置不好看也不能丢 —— 这一行是家长分辨「在给谁排课」的唯一处。 */
  if (typeof o.title === 'function') o.title(COPY.editTitle(t));
  else box.appendChild(el('h2', 'famtt-h', COPY.editTitle(t)));
  if (face === 'readonly') {                              // 面开着时行被学校/自己提交了 ⇒ 当场退成只读
    box.appendChild(el('p', 'famtt-help', COPY.waiting));
    box.appendChild(roList(t));
    return 'readonly';
  }
  box.appendChild(el('p', 'famtt-help', COPY.editHelp));
  const list = el('div', 'famtt-rows');
  (state.rows || []).forEach((r, i) => list.appendChild(editRow(r, i, state, o)));
  box.appendChild(list);

  const add = el('button', 'pr2-btn ghost famtt-add', COPY.addRow);   // MODAL-POLISH:裸 `pr2-btn` 只给布局(无底色无边框)⇒ 屏上就是一行字;皮肤住修饰类
  add.type = 'button';
  add.addEventListener('click', () => { state.rows.push({ day: '', start: '' }); o.repaint(); });
  box.appendChild(add);

  const bar = el('div', 'pr2-msg famtt-bar', barText(state.rows, t.hoursPerWeek));
  bar.setAttribute('role', 'status');
  bar.setAttribute('data-catc', barState(state.rows, t.hoursPerWeek));
  bar.setAttribute('data-st', barState(state.rows, t.hoursPerWeek) === 'ok' ? 'ok' : 'err');
  box.appendChild(bar);

  if (state.sent) { box.appendChild(el('p', 'famtt-done', COPY.sent(t))); return 'edit'; }
  if (state.err === 'closed') return 'edit';              // D10:这张单在这里改不动了 ⇒ 收起提交钮,别让家长对着一个必被拒的钮再点
  if (typeof o.send !== 'function') return 'edit';        // 宿主没注入发送 ⇒ 零提交钮(fail-closed)
  const send = el('button', 'pr2-btn primary famtt-send', COPY.send);
  send.type = 'button';
  send.disabled = !face.canSend;                          // 🔴 只认冻结式;重叠 / 半填在下面的动作里拒
  send.addEventListener('click', () => {
    if (barState(state.rows, t.hoursPerWeek) !== 'ok') return;   // 第二层:对账条非 ok 一次都不发
    o.send(t, (state.rows || []).filter(rowOk).map((r) => ({ day: r.day, start: r.start })));
  });
  box.appendChild(send);
  return 'edit';
}

function editRow(r, i, state, o) {
  const wrap = el('div', 'famtt-r');
  wrap.setAttribute('data-row', String(i));
  const day = el('select', 'pr2-input famtt-day');
  day.setAttribute('aria-label', COPY.dayLabel);
  day.appendChild(new Option(COPY.dayBlank, ''));
  DOWS.forEach((d) => day.appendChild(new Option(d, d)));
  day.value = DOWS.indexOf(r.day) >= 0 ? r.day : '';
  day.addEventListener('change', () => { r.day = day.value; o.repaint(); });
  const start = el('input', 'pr2-input famtt-start');
  start.type = 'time';
  start.setAttribute('aria-label', COPY.startLabel);
  start.value = realHHmm(r.start) ? r.start : '';
  start.addEventListener('change', () => { r.start = start.value; o.repaint(); });
  /* MODAL-POLISH:行内删除走 `quiet` 而不是 `ghost` —— pr-design-v2.css §ROW ACTIONS RECEDE:
     行里的动作要让位给主操作。给它 ghost 的边框会让「删这一行」和「加一行」看着一样重。
     也不用 `danger`:删的是一行还没提交的草稿,不是销毁数据。 */
  const del = el('button', 'pr2-btn quiet famtt-del', COPY.removeRow);
  del.type = 'button';
  del.addEventListener('click', () => { state.rows.splice(i, 1); o.repaint(); });
  wrap.appendChild(day);
  wrap.appendChild(start);
  wrap.appendChild(del);
  if (!rowOk(r) && !rowBlank(r)) wrap.setAttribute('data-bad', '1');
  return wrap;
}

/* 读失败面(契约 O4「读失败 ⇒ 红 + 留痕 famtt:read-failed」)。
   🔴 留痕要落在**看得见**的地方:`role="status"` 让读屏也念得到,属性让守卫与用例读得到。 */
export function renderReadFail(box) {
  box.textContent = '';
  const p = el('p', 'pr2-msg famtt-fail', COPY.readFail);
  p.setAttribute('role', 'status');
  p.setAttribute('data-st', 'err');
  p.setAttribute('data-famtt-trace', TRACE_READ_FAILED);
  box.appendChild(p);
  return TRACE_READ_FAILED;
}
