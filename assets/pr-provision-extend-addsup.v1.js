/*!
 * pr-provision-extend-addsup.v1.js — 共享续课弹窗的 Add support 件(SPLIT PR-B 2026-11-22,规格 docs/SPEC-PXR-EXTEND-SPLIT-r0.md SP2)。
 * 壳 pr-provision-extend.v1.js 以 addSupport 目标造报价器时先经宿主注入的取件函数取本件,取到且导出合形才发 getAddSupportQuote。
 * 只学校首页用(信托不走 Add support,信托 Velo 包不登本件)。本件不 import,壳的工具经 addsupPartOf(S) 注入;
 * addsupDates / addsupPart 连同头注从壳逐字搬来。零网络;须登 deploy-allowlist.txt。
 */
let isObj, el, COPY, isIsoDay, ADDSUP_ALREADY, estimateFailed, note, ymd;   // 壳注入,addsupPartOf 首调时赋值
export function addsupPartOf(S) {
  ({ isObj, el, COPY, isIsoDay, ADDSUP_ALREADY, estimateFailed, note, ymd } = S);
  return addsupPart;
}

function addsupDates(dlg, d, endIn) {
  dlg.querySelectorAll('.pxr-asdates').forEach((n) => n.remove());
  const at = dlg.querySelector('.pr2-sheet-b');
  if (!at) return;
  const box = el('div', 'pr2-field full pxr-asdates');
  box.append(el('label', null, 'Start date'), el('p', 'pxr-say pxr-asd', ymd(d.startDate) || '—'), el('label', null, 'End date'), endIn || el('p', 'pxr-say pxr-asd', ymd(d.endDate) || '—'));   // Evolve:结束日是输入框(同一节点搬回来)
  at.insertBefore(box, at.firstChild);
}

/* Add support 件:c = { o, dlg, held(), bump(), cur(my), drop(), unprice(), ready(b), gate(), terms(q), show(data), say(t) }。
   send() ⇒ 发 getAddSupportQuote;submitExtra() ⇒ Evolve 下单带 endDate(最近合形回包那个)。 */
function addsupPart(c) {
  const o = c.o;
  const evo = o.target.item === 'evolve', trace = (k) => { if (typeof o.trace === 'function') o.trace(k); };   // ADDSUP-EVO-C(CT-ADD-SUPPORT v0.2;规格 docs/SPEC-SCH-ADDSUP-EVO-CE-r0.md):只 Evolve 一支
  let endVal = null, endOn = false, endShown = null;   // 框里的值 / 学校改过才带进估价 / 最近合形回包的 endDate(下单带它);ORDER_UNCONFIRMED 后锁窗复用下面 GROUPNOW-C 声明的 held(两单合并) · 2026-11-22 PR-A:本行随 Add support 件搬进 addsupPart(c),held 仍是壳里那一个,件内经 c.held() 读
  const endIn = evo && c.dlg ? el('input', 'pr2-input pxr-endin') : null;
  if (endIn) endIn.type = 'date', endIn.setAttribute('aria-label', 'End date'), (endIn.onchange = () => onEnd(endIn.value));

  function addsupSend() {
    const my = c.bump();
    if (evo) c.unprice();   // EC2:在途时清掉旧价 ⇒ 勾条款也点不亮
    c.ready(false);
    return Promise.resolve().then(() => o.call('getAddSupportQuote', Object.assign({ studentId: o.target.studentId, item: o.target.item }, endOn ? { endDate: endVal } : {}))).then(
      (data) => { if (c.cur(my)) addsupTook(data); },
      (e) => { if (c.cur(my)) addsupRefused(e); });
  }
  function onEnd(v) {   // EC2:不是真日期 ⇒ 不发、作废在途那一发、不可点、写无效句(早不早、超不超 52 周只认后端码)
    if (c.held()) return; endVal = v;   // EC6(gate r1 ①):锁窗后改日期不估价、不覆盖 UNCONFIRMED 那句
    if (!isIsoDay(endVal)) return void (c.drop(), c.unprice(), c.gate(), c.say(COPY.endBad));
    endOn = true;
    return addsupSend();
  }
  function addsupRefused(e) {   // EC3 / EC8:Evolve 估价被拒 ⇒ 按码取句(句表住学校页 addsup 件，经 opts.sayOf);没码 = 读失败 ⇒ 留痕 quote-bad
    const k = isObj(e) && typeof e.code === 'string' ? e.code : '';
    c.terms(null), estimateFailed(c.dlg);
    if (!evo) return;
    if (!k) return trace('addsup:quote-bad');
    if (typeof o.sayOf === 'function') c.say(o.sayOf(k, o.target.item));
  }

  function addsupTook(data) {
    /* gate r1 ②:回包形状判据只有一份 —— 卡上的 quoteOk(恰好键集)由 addsup 件经 opts.accept 传入;没传或不过 ⇒ 估价失败、确认不可点。 */
    if (!isObj(data) || typeof o.accept !== 'function' || !o.accept(data, o.target.item) || !Object.prototype.hasOwnProperty.call(ADDSUP_ALREADY, data.item)) { c.terms(null); if (evo) trace('addsup:quote-bad'); return estimateFailed(c.dlg); }
    if (endOn && data.endDate !== endVal) { c.terms(null); trace('addsup:quote-bad'); return estimateFailed(c.dlg); }   // EC8:带了 endDate ⇒ 回包必须原样回显
    if (endIn && endVal === null) endIn.value = endVal = data.endDate, endOn = true;   // EC1:初值 = 第一次合形回包的 endDate;此后重估一律带框里的值(CT-ADD-SUPPORT v0.2 §一,Architect 2026-11-22 契约核)
    if (evo) endShown = data.endDate, c.say('');
    addsupDates(c.dlg, data, endIn);
    if (data.already === true) return note(c.dlg, ADDSUP_ALREADY[data.item]);
    const q = isObj(data.quote) ? data.quote : {};
    return c.show(Object.assign({ exact: true, subtotalPence: q.subtotalPence, vatPence: q.vatPence, totalPence: q.totalPence, credit: null },
      isObj(data.tc) ? { tc: data.tc } : {}, Object.prototype.hasOwnProperty.call(data, 'lfhMissing') ? { lfhMissing: data.lfhMissing } : {}));
  }

  return { send: addsupSend, submitExtra: () => (evo ? { endDate: endShown } : {}) };
}
