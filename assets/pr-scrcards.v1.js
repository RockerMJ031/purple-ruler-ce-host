/*!
 * pr-scrcards.v1.js — Purple Ruler CE 共享层:Teachers & checks「六组卡」渲染器 v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 契约真源:`CT-014 v2`(六组卡 → 22 个出参键)+ `CT-014 v2.1`(日期形勘误,流内归一 YYYY-MM-DD)。
 * 本文件**只认那份形状,不认调用方是谁** —— 零 school 专有分支、零 trust 专有分支。
 *
 * 为什么上收共享层(Architect 2026-08-28 裁,SCR 六组卡 LOC 案)
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   school-home 产物 6292 行 / HARDCAP 6304(只降不升)⇒ 余量 12 行,而本块实测需 28 行
 *   (归一器 11 + 两组卡 17,六组全做还要再 +30~40)。**页内无路** —— 硬顶连 MJ grant 都抬不动
 *   (grant 抬周预算,抬不了硬顶)。而 CT-014 v2 派单逐字是「School/Trust 的 Teachers & checks 页」
 *   ⇒ 双消费者已排期,按 SHELL-CAPABILITY-MAP §3 判决顺序 = 标准上收件。
 *
 * 🔴 **本件必须按【契约形状】写,不是按某一页现在方便的形状写** —— 这条不是原则,是代价换来的:
 *    姊妹件 `pr-groupcards.v1.js` 当年按 trust 的数据形状写(读 `endDate` / `yearGroup` /
 *    `weeklySlots`),而 school 后端发的是 `endDateStr` 且不发后两个 ⇒ 卡面结构性全空,
 *    **school 从上线第一天起就没显示过内容**,最后在本页整段退役(见 render/sections-06.js 的疤)。
 *    ⇒ 这里的键名逐字取自 CT-014 v2 §二 的 SAFE_KEYS 全集,任何一页想改形状,改契约不改本件。
 *
 * 版本契约(与 pr-shell.v1 / pr-groupcards.v1 同规矩)
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   · `pr-scrcards.v1.js` 是【冻结文件名】。消费者 pin 绝对版本化 Pages URL。
 *   · bugfix(行为不变)→ 原地改 v1;结构性 / 破坏性改动 → 新建 v2 并逐页切换。
 *   · 必须登记在 deploy-allowlist.txt —— **不登记 = 线上 404 = 六组卡整块空白**。
 *
 * 三条语义铁律(每条都有出处,别当防御性冗余删掉)
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   ① **`Not recorded` 不是 `Not checked`,更不是 `Failed`**(CT-014 v1 语义红线一)。
 *      「查不到这条记录」与「核查未通过」在**法律后果上完全不同**,而我们没有做后一句断言的依据。
 *      本文件里 `Failed` / `Not checked` 字样零出现,是刻意的。
 *   ② **认不出的日期原样显示**,不掩不编不空白(v2.1 §三)。SCR 是合规记录,
 *      **错格式的真相比好看重要** —— 毫秒串要看得见才查得到,静默成一个漂亮日期等于把线索抹了。
 *   ③ **禁 `new Date(串)`**:它对 `dd/mm/yyyy` 的解释是 implementation-defined,
 *      同一份数据在两个浏览器上会显示成**两天**(v1 判例)。只按字面切。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * CT-014 v2.1 §三 · 日期显示归一(**只在渲染层**,后端零转换)。
 * 约定形 `YYYY-MM-DD`;容错形 `dd/mm/yyyy` · `yyyy/mm/dd` · ISO 8601 datetime(取日期前缀)。
 * 🔴 含 `/` 时靠**首段是不是 4 位**定年在前后 —— `03/05/2026` 与 `2026/03/05` 只有这一处能分。
 * @returns 归一后的 `d MMM yyyy`(不补零);认不出 ⇒ 原样;空白 ⇒ `''`(调用方显 Not recorded)。
 */
export function scrDate(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (!v) return '';
  let y; let m; let d;
  /* 🔴 **整串匹配,不是前缀匹配**(gate #915 r1 ②)。前缀写法下 `2026-03-05GARBAGE` 会归一成
     「5 Mar 2026」—— **尾巴上的垃圾被静默吃掉**,而那串垃圾恰恰是「上游出问题了」的唯一线索。
     方向与 §三 同:认得出才归一,**认不出一律原样**。ISO 的时间尾巴按 8601 形状收(可有可无),
     `2025-03-28Tbanana` 这种半截货同样落到原样那一支。 */
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(v);
  if (iso) { [, y, m, d] = iso; } else if (v.indexOf('/') > 0) {
    /* ⚠️ 这里**刻意不再加一道**「三段全是纯数字」的前置判据 —— 我加过,破坏验证判它是**冗余**:
       删掉它 S33 照样绿,因为带尾巴的那一段最后总会落到下面三道**逐段形状**判据里
       (`19/03/2015 (copy)` ⇒ 年段不是 4 位数字;`1a/03/2025` ⇒ 日段不是 1–2 位数字)。
       ⇒ 留着它会让人以为那是承重墙,真正承重的是下面那三行 —— **一道删了不红的防线,
         比没有它更坏**:它把注意力从真正在守的那一行引开。 */
    const p = v.split('/');
    if (p.length === 3) { if (p[0].length === 4) { [y, m, d] = p; } else { [d, m, y] = p; } }
  }
  const mi = Number(m) - 1; const dn = Number(d); const yn = Number(y);
  /* 🔴 **不存在的日子要原样显示,不许被格式化成一个像样的日期**(v2 破坏格 V2-E:`31/02/2025`)。
     少了这道,`31/02/2025` 会显示成「31 Feb 2025」—— 一个**看上去已经归一过**的日期,
     读的人再也看不出源数据有问题。SCR 是合规记录,**错格式的真相比好看重要**(v2.1 §三)。
     年份同判:只认 4 位。`20/03/25` 归一成「20 Mar 25」等于替源数据补了个世纪。 */
  if (!/^\d{4}$/.test(String(y || '')) || !/^\d{1,2}$/.test(String(m || ''))
    || !/^\d{1,2}$/.test(String(d || '')) || !(mi >= 0 && mi <= 11)) return v;
  const max = (mi === 1 && ((yn % 4 === 0 && yn % 100 !== 0) || yn % 400 === 0)) ? 29 : DIM[mi];
  if (!(dn >= 1 && dn <= max)) return v;
  return `${dn} ${MON[mi]} ${yn}`;
}

/* 一格。`state` 只做样式钩子与测试锚点,不参与语义判断。 */
const cell = (label, text, state) =>
  `<div class="pr2-kpi" data-scr="${state}"><div class="lab">${esc(label)}</div>`
  + `<div class="val"><b style="font:500 13px var(--pr2-mono)">${esc(text)}</b></div></div>`;

/* 日期格与文本格**刻意分开两个函数**(v1 gate #853 判死过共用):
   共用时非日期值会走「有值」分支被当成已核进 DOM,而文本键的值域根本不是日期。
   **一个函数服务两种值域,就一定有一边被将就。** */
const dateCell = (label, val) => {
  const t = scrDate(val);
  return t ? cell(label, t, 'ok') : cell(label, 'Not recorded', 'unknown');
};
const textCell = (label, val) => {
  const t = String(val == null ? '' : val).trim();
  return t ? cell(label, t, 'ok') : cell(label, 'Not recorded', 'unknown');
};

/* QTS 三态(CT-014 v1.2)。三句话都不能变成「他不合格」这种断言:
     true  ⇒ Checked        后端明确说核过了
     false ⇒ Blank on SCR   **我们有这张 SCR 行,而那一栏是空的** —— 事实陈述,不是评价
     其它  ⇒ Not recorded   null / 键缺 / 非布尔一律按未答期兜底
   ⚠️ `false` 与 `Not recorded` 必须是两句不同的话:前者知道那栏是空的,后者连有没有记录都不知道
      —— 学校的下一步动作不同。 */
const qtsCell = (label, val) => {
  if (val === true) return cell(label, 'Checked', 'ok');
  if (val === false) return cell(label, 'Blank on SCR', 'blank');
  return cell(label, 'Not recorded', 'unknown');
};

/* 六组卡 = 一张配置表,不是六段模板。每行 = [组标题, [[格标签, 出参键, 类型], …]]。
   🔴 DBS 组标题逐字 `Enhanced DBS (incl. children's barred list)` —— MJ 2026-08-27 16:0x
      主会话确认的字样,不是拟的,别顺手改短。
   🔴 `dbsCertificateDate`(证书日)与 `dbsCheckedDate`(核验日)**各表各的,禁互相回填**
      (契约语义钉死;实测同行两值确实不同)。
   ⚠️ OPC2 三键全空时整行不画,判据在 renderScrChecks —— 「有则出」,不伪造。 */
export const SCR_GROUPS = [
  ['Identity', [['Identity checked', 'idCheckedDate', 'date']]],
  ["Enhanced DBS (incl. children's barred list)", [
    ['Status', 'dbsStatus', 'text'], ['Certificate no.', 'dbsCertificateNumber', 'text'],
    ['Certificate date', 'dbsCertificateDate', 'date'], ['Checked', 'dbsCheckedDate', 'date'],
    ['Update service', 'dbsUpdateService', 'text']]],
  ['Overseas police check', [
    ['Type', 'opc1Type', 'text'], ['Certificate date', 'opc1CertDate', 'date'],
    ['Certificate no.', 'opc1CertNo', 'text']]],
  ['Overseas police check 2', [
    ['Type', 'opc2Type', 'text'], ['Certificate date', 'opc2CertDate', 'date'],
    ['Certificate no.', 'opc2CertNo', 'text']]],
  ['Right to work', [['Checked', 'rightToWorkCheckedDate', 'date']]],
  ['Prohibition checks', [
    ['Checked', 'qtsProhibitionsCheckedDate', 'date'], ['Result', 'qtsProhibitionsResult', 'text'],
    ['Prohibition list check', 'qtsChecked', 'qts']]],   /* 2026-10-09 MJ:与徽章全称一致(核的是 DfE 禁教名单是否查过);键 qtsChecked 与三态不动 */
  ['Qualifications & training', [
    ['Level of education', 'levelOfEducation', 'text'], ['Education checked', 'educationCheckedDate', 'date'],
    ['Initial training completed', 'initialTrainingCompletedDate', 'date'],
    ['Safeguarding policy signed', 'safeguardingPolicySignedDate', 'date']]],
];

const CELL = { date: dateCell, text: textCell, qts: qtsCell };
const filled = (v) => String(v == null ? '' : v).trim() !== '';

/**
 * 渲染一位老师的**核查区**(不含姓名行与页面专有文案 —— 那些归调用方)。
 * @param x 一条 SAFE_KEYS 形状的出参对象(CT-014 v2 §二)
 * @returns HTML 串
 */
export function renderScrChecks(x) {
  const row = x || {};
  return SCR_GROUPS.map(([title, cells]) => {
    /* OPC2「有则出」:三键全空 ⇒ 整组不画。判据是**这一组自己的键**有没有值,
       不是「别的组有没有值」—— 后者会让一位没有海外记录的老师凭空多出一张空卡。 */
    if (title === 'Overseas police check 2' && !cells.some(([, k]) => filled(row[k]))) return '';
    return `<div class="pr2-mono" data-scr-group style="font-size:11px;color:var(--pr2-ink-400);margin:10px 0 4px">${esc(title)}</div>`
      + `<section class="pr2-kpis kpis-row" aria-label="${esc(title)}">`
      + cells.map(([lab, key, kind]) => CELL[kind](lab, row[key])).join('') + '</section>';
  }).join('');
}

/* dual 模式:ES export(消费主路径)+ window.PRScrCards 兜底(供全局消费者)。
   与 pr-shell.v1 / pr-groupcards.v1 同规矩,两者并存不冲突。 */
try {
  if (typeof window !== 'undefined') {
    window.PRScrCards = Object.assign(window.PRScrCards || {}, { renderScrChecks, scrDate, SCR_GROUPS });
  }
} catch (_) { /* no-op */ }
