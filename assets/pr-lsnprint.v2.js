/*!
 * pr-lsnprint.v2.js — Purple Ruler CE 共享层:Lesson reports 浏览器打印 / 存 PDF v2
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * spec:docs/SPEC-sch-lesson-reports-export-ce.md;契约 CT-048 v1.0 §二(顺序 / 失败句 / 页眉页脚 / 移除时机)。
 * v2(契约 CT-048 v1.1,后端仓规格 docs/specs/SPEC-LR-SCHOOL-PRINT-ALL-2026-12-09.md 5.2):相对 v1 三处破坏性改动 ——
 *   ① 没选学生(入参里没有 studentId 键)也能批量:审计 scope 走 school,打印文档按学生分组(order,契约 4.5);
 *   ② onRoll 恰为 false 的报告,页眉末尾多一行 OFF_ROLL(只在 school);③ 上限不再写死,由页里传 max(页面一侧只有一处定义)。
 *   选了一个学生(filtered)与单条(single)的取数、审计、打印文档与 v1 逐字相同。v1 原样留着,不删。
 * 消费者:school-home(Lesson reports 段,wire/lrx.js)。页内传进来两个绑好的桥调用(fetch / audit)、
 * 段渲染函数 sections(与弹窗同一个)、标题函数 title(与弹窗同一个)、查看者名与学校名、toast、sync。
 *
 * 🔴 顺序:批量先取全 → 调审计 → resolve 出非空字符串 auditId 才生成打印件;任何一步判不出就零打印件 + 一句 toast。
 * 🔴 审计与每一页取数各自 15 秒(契约上限 20 秒);结案后到的回包丢弃(代次 gen)。
 * 🔴 打印文档的文字只经 esc 写入(sections 返回的是页内已转义的 HTML);不进 Web Storage、不进 console;
 *    afterprint / 下一次生成前 / 离段 / 断开时移除,离段与断开同时作废在飞那一次(drop;作废后 busy 最长 15 秒才落,见 drop 注)。
 * 🔴 载体 = 宿主影子树里一个隐藏 iframe(spec §三 6:新标签页要在点击当下开窗,取数期间是空白页)。
 *
 * 版本契约:冻结文件名,消费者 pin 绝对 Pages URL;bugfix 原地改 v1,破坏性改动出 v2。
 * 必须登记在 deploy-allowlist.txt —— 不登记 = 线上 404。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */
const COPY = {
  auditFail: 'We couldn’t prepare the printout. Please try again.',
  loadFail: 'We couldn’t load all the reports. Please try again.',
  none: 'No reports to print.',
  conf: 'Confidential — contains pupil information',
  anon: 'Printed from the Purple Ruler school portal',
  offRoll: 'Not linked to a pupil on the current roll',
};
const PAGE = 200, WAIT_MS = 15000;
/* 契约 CT-048 v1.1 第五节 5.2:{N} = 上限按 en-GB 千分位(300 ⇒ 300,1000 ⇒ 1,000);句子只出这一个数。 */
export const tooManySay = (n) => 'Too many reports to print at once (more than ' + new Intl.NumberFormat('en-GB').format(n) + '). Narrow the date range and try again.';
const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric' });
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const txt = (v) => (typeof v === 'string' ? v : '');
/* 打印样式:一条报告一页(最后一页不分页);段名 / 段值沿用弹窗的 .lsn-r / .k / .v;页脚固定在每页底部。 */
const CSS = '@page{size:A4;margin:16mm 14mm 20mm}'
  + 'body{font:12px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#1f1d24;margin:0}'
  + '.rp{break-after:page;padding-bottom:28px}.rp:last-of-type{break-after:auto}'
  + 'h1{font-size:16px;margin:0 0 4px;overflow-wrap:anywhere}.m{margin:0 0 2px;color:#55525c;overflow-wrap:anywhere}'
  + '.sec{margin-top:12px}.lsn-r{margin:0 0 10px}.lsn-r .k{display:block;font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#55525c}'
  + '.v{white-space:pre-wrap;overflow-wrap:anywhere}.v.dim{color:#77737e}.pr2-pill{display:inline-block;border:1px solid #c9c6cf;border-radius:999px;padding:1px 8px;font-size:11px}'
  + 'footer{position:fixed;left:0;right:0;bottom:0;font-size:10px;color:#55525c;border-top:1px solid #dedce2;padding-top:4px;background:#fff}';
let frame = null, gen = 0, busy = false;
export const isBusy = () => busy;
function clear() { if (frame) frame.remove(); frame = null; }
/* drop 只推进代次、移除打印文档;已发出的那一页取数或审计照样在等 —— 最长 15 秒(timed 结案)之后 run 才走到 finally,
   这期间 isBusy() 仍为真、两颗按钮仍禁用。这是有意的:再点一次会和在飞那次撞代次。 */
export function drop() { gen++; clear(); }
function timed(p) {
  return new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('TIMEOUT')), WAIT_MS);
    Promise.resolve(p).then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
  });
}
/* 「取全了」的计数口径(EARS 16 / K3):按回包里整形后的 items.length 累计,与后端按原始行算的 offset / total / hasMore 对账。
   后端整形器会丢掉对不上的行 ⇒ 对不上时分不清是后端丢了行还是自己少拿了页,一律整批作废 —— 有意取最严(spec §三 8)。 */
async function fetchAll(o, my, max) {
  const out = [];
  let total = null;
  for (let offset = 0; ; offset += PAGE) {
    if (my !== gen) throw new Error('GONE');
    const d = await timed(o.fetch(Object.assign({}, o.args, { offset, pageSize: PAGE })));
    if (!d || d.degraded === true || !Array.isArray(d.items) || typeof d.hasMore !== 'boolean') throw new Error('LOAD');
    if (offset > 0 && d.total !== total) throw new Error('LOAD');
    total = d.total;
    if (d.hasMore && d.items.length !== PAGE) throw new Error('LOAD');
    out.push(...d.items);
    if (out.length > max) return null;
    if (!d.hasMore) { if (out.length !== total) throw new Error('LOAD'); return out; }
  }
}
export async function run(o) {
  if (busy) return;
  const my = ++gen;
  busy = true; o.sync();
  try {
    let items = o.item ? [o.item] : null;
    /* 契约 4.3 第 2 条:走哪一种 scope 只看这一份入参有没有 studentId 键(键由页里的入参构造函数按「选了学生」放);
       取数入参与审计入参出自同一份 o.args,不在这里另判一次。上限判不出(页没传或不是正整数)⇒ 不取数,按最严拒。 */
    const school = !Object.prototype.hasOwnProperty.call(o.args, 'studentId'), max = o.max;
    if (!items) {
      if (!Number.isSafeInteger(max) || max < 1) return void o.toast(COPY.loadFail);
      try { items = await fetchAll(o, my, max); } catch (e) { if (my === gen) o.toast(COPY.loadFail); return; }
      if (my !== gen) return;
      if (items === null) return void o.toast(tooManySay(max));
      if (!items.length) return void o.toast(COPY.none);
    }
    const a = o.item
      ? { scope: 'single', count: 1, studentId: txt(o.item.studentId), lessonTime: txt(o.item.lessonTime), subject: txt(o.item.subject) }
      : Object.assign({ scope: school ? 'school' : 'filtered', count: items.length }, o.args);
    let r = null;
    try { r = await timed(o.audit(a)); } catch (e) { r = null; }
    if (my !== gen) return;
    if (!r || typeof r.auditId !== 'string' || !r.auditId) return void o.toast(COPY.auditFail);
    paint(o, o.item || !school ? items.slice().reverse() : order(items), !o.item && school);
  } finally { busy = false; o.sync(); }
}
/* 契约 CT-048 v1.1 4.5(school 的打印文档次序;参照样例 4.6 逐页钉住):
   末组 = studentId 不是去空白后非空的字符串,或 onRoll 恰为 false;其余按 studentId 原值(不去空白、分大小写)归组。
   名字键 = pupilDisplayName 是字符串 ⇒ toLowerCase(),否则空串;比较一律按 UTF-16 码元序(< / >),不用随语言变的比较。
   组序 = 组里接口顺序第一份的名字键,同名按分组键;组内 = 接口顺序倒过来(由旧到新)。
   末组恒排最后:先整体倒过来,再按名字键稳定升序(同名保持由旧到新)。一份不丢。 */
const sidOf = (it) => (typeof it.studentId === 'string' && it.studentId.trim() ? it.studentId : null);
const nameKey = (it) => (typeof it.pupilDisplayName === 'string' ? it.pupilDisplayName.toLowerCase() : '');
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function order(items) {
  const groups = new Map(), tail = [];
  for (const it of items) {
    const k = sidOf(it);
    if (k === null || it.onRoll === false) tail.push(it);
    else if (groups.has(k)) groups.get(k).push(it);
    else groups.set(k, [it]);
  }
  const gs = [...groups].map(([k, l]) => ({ k, n: nameKey(l[0]), l: l.slice().reverse() })).sort((a, b) => cmp(a.n, b.n) || cmp(a.k, b.k));
  const last = tail.slice().reverse().map((it, i) => ({ it, n: nameKey(it), i })).sort((a, b) => cmp(a.n, b.n) || a.i - b.i);
  return gs.flatMap((g) => g.l).concat(last.map((x) => x.it));
}
function paint(o, items, school) {
  clear(); const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  o.host.appendChild(f); frame = f;
  const w = f.contentWindow, d = w.document;
  d.open(); d.write(page(o, items, school)); d.close();
  w.addEventListener('afterprint', () => { if (frame === f) clear(); });
  setTimeout(() => { if (frame === f) { w.focus(); w.print(); } }, 0);
}
function page(o, items, school) {
  const who = txt(o.viewer).trim() ? 'Printed by ' + o.viewer : COPY.anon;
  const foot = [COPY.conf, who].concat(txt(o.school).trim() ? [o.school] : [], [DAY.format(new Date())]).join(' · ');
  return '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Lesson reports</title><style>' + CSS + '</style></head><body>'
    + items.map((it) => '<section class=rp>' + '<h1>' + esc(o.title(it)) + '</h1>' + '<p class=m>' + esc(txt(it.lessonTime)) + '</p>'
      + (txt(it.teacher).trim() ? '<p class=m>Teacher: ' + esc(it.teacher) + '</p>' : '')
      + (school && it.onRoll === false ? '<p class=m>' + esc(COPY.offRoll) + '</p>' : '')
      + '<div class=sec>' + o.sections(it) + '</div></section>').join('')
    + '<footer>' + esc(foot) + '</footer></body></html>';
}
