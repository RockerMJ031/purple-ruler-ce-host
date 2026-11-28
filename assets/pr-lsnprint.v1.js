/*!
 * pr-lsnprint.v1.js — Purple Ruler CE 共享层:Lesson reports 浏览器打印 / 存 PDF v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * spec:docs/SPEC-sch-lesson-reports-export-ce.md;契约 CT-048 v1.0 §二(顺序 / 失败句 / 页眉页脚 / 移除时机)。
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
  tooMany: 'Too many reports to print at once (more than 300). Narrow the date range and try again.',
  none: 'No reports to print.',
  conf: 'Confidential — contains pupil information',
  anon: 'Printed from the Purple Ruler school portal',
};
const CAP = 300, PAGE = 200, WAIT_MS = 15000;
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
async function fetchAll(o, my) {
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
    if (out.length > CAP) return null;
    if (!d.hasMore) { if (out.length !== total) throw new Error('LOAD'); return out; }
  }
}
export async function run(o) {
  if (busy) return;
  const my = ++gen;
  busy = true; o.sync();
  try {
    let items = o.item ? [o.item] : null;
    if (!items) {
      if (!txt(o.args.studentId).trim()) return void o.toast(COPY.loadFail);
      try { items = await fetchAll(o, my); } catch (e) { if (my === gen) o.toast(COPY.loadFail); return; }
      if (my !== gen) return;
      if (items === null) return void o.toast(COPY.tooMany);
      if (!items.length) return void o.toast(COPY.none);
    }
    const a = o.item
      ? { scope: 'single', count: 1, studentId: txt(o.item.studentId), lessonTime: txt(o.item.lessonTime), subject: txt(o.item.subject) }
      : Object.assign({ scope: 'filtered', count: items.length }, o.args);
    let r = null;
    try { r = await timed(o.audit(a)); } catch (e) { r = null; }
    if (my !== gen) return;
    if (!r || typeof r.auditId !== 'string' || !r.auditId) return void o.toast(COPY.auditFail);
    paint(o, items.slice().reverse());
  } finally { busy = false; o.sync(); }
}
function paint(o, items) {
  clear(); const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  o.host.appendChild(f); frame = f;
  const w = f.contentWindow, d = w.document;
  d.open(); d.write(page(o, items)); d.close();
  w.addEventListener('afterprint', () => { if (frame === f) clear(); });
  setTimeout(() => { if (frame === f) { w.focus(); w.print(); } }, 0);
}
function page(o, items) {
  const who = txt(o.viewer).trim() ? 'Printed by ' + o.viewer : COPY.anon;
  const foot = [COPY.conf, who].concat(txt(o.school).trim() ? [o.school] : [], [DAY.format(new Date())]).join(' · ');
  return '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Lesson reports</title><style>' + CSS + '</style></head><body>'
    + items.map((it) => '<section class=rp>' + '<h1>' + esc(o.title(it)) + '</h1>' + '<p class=m>' + esc(txt(it.lessonTime)) + '</p>'
      + (txt(it.teacher).trim() ? '<p class=m>Teacher: ' + esc(it.teacher) + '</p>' : '')
      + '<div class=sec>' + o.sections(it) + '</div></section>').join('')
    + '<footer>' + esc(foot) + '</footer></body></html>';
}
