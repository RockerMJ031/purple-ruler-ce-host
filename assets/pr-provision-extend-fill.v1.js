/*!
 * pr-provision-extend-fill.v1.js — 共享续课弹窗的补项件(SPLIT PR-B 2026-11-22,规格 docs/SPEC-PXR-EXTEND-SPLIT-r0.md SP1;编排者 NO.8238 裁甲)。
 * 只收补项输入的画 / 读 / 单格校验与 groupNow 人数句;派生只读框、加购、联系人四格、闭集判断与各道闸都留在壳 pr-provision-extend.v1.js。
 * 壳在报价回包要补项或目标是 groupNow 时经宿主注入的取件函数取本件;本件不 import(Velo 内联轨解析不到相对地址),壳的工具经 fillPartOf(S) 注入。
 * 除 fillPartOf / fillPart 外各段连同头注从壳逐字搬来;fillPart 是 PR-A 那只工厂一分为二后的补项一半。零网络;须登 deploy-allowlist.txt。
 */
let isObj, el, fill, COPY, isIsoDay, londonToday, esiPart, esiDrop, FILL_LABEL, DAYS, SCHED_MAX;   // 壳注入,fillPartOf 首调时赋值
export function fillPartOf(S) {
  ({ isObj, el, fill, COPY, isIsoDay, londonToday, esiPart, esiDrop, FILL_LABEL, DAYS, SCHED_MAX } = S);
  return fillPart;
}

/* 隔周三值 / 排法二值:照报名页 src/course-enrolment/render/ab-schedule.js 的 AB_TAGS / AB_RULES 与 ab-dialogs.js 的 AB_RULE_OPTS 逐字(机器值同一组)。 */
const AB_TAGS = Object.freeze(['every', 'A', 'B']), AB_AB = Object.freeze(['A', 'B']), AB_RULES = Object.freeze(['restartAfterBreak', 'continuous']);
const AB_RULE_OPTS = Object.freeze([['restartAfterBreak', 'After each school break, restart at Week A'], ['continuous', 'Continue alternating']]);

const SUBJECT_RE = /^[\p{L}\p{N}](?:[\p{L}\p{N} &'(),.\/+\-]*[\p{L}\p{N}&'(),.\/+\-])?$/u;   // 照抄后端 subjectText.js 的判形
const startOk = (v) => { const m = /^(\d{2}):([03]0)$/.exec(typeof v === 'string' ? v : ''); return !!m && +m[1] < 24 && +m[1] * 60 + +m[2] + 60 <= 1440; };   // 问 3 已裁(MJ 11-18):只许整点 / 半点
/* GROUPNOW-C(v0.1.28 第七节):group.memberCount 只读一句;不合形 / 键不在 / 非 groupNow ⇒ 不出。 */
function grpLine(dlg, n) {
  if (!n) return esiDrop(dlg, 'pxr-grp');
  const box = esiPart(dlg, 'pxr-grp');
  box.className = 'pxr-grp pr2-field full', box.setAttribute('data-group-count', ''), (box.textContent = fill(COPY.groupCount, n));
}
/* 补项输入:清单(按名)不变就不重建 —— 已填的值留着;清单变了按名留旧值。 */
function fillControl(k, opts, onFill, abRows) {
  const w = el('div', 'pr2-field full pxr-fillf'), id = `pxrFill_${k}`;
  w.setAttribute('data-fill', k);
  const lab = el('label', null, FILL_LABEL[k]);
  lab.htmlFor = id;
  w.appendChild(lab);
  const hook = (n) => { n.addEventListener('input', () => onFill(false)); n.addEventListener('change', () => onFill(true)); };
  if (k === 'schedule') {
    const box = el('div', 'pxr-fill-sched'), add = el('button', 'pr2-btn quiet', COPY.schedAdd);
    add.type = 'button', add.setAttribute('data-sched-add', '');
    const addRow = () => {
      if (box.querySelectorAll('[data-sched-row]').length >= SCHED_MAX) return;
      const r = el('div', 'pxr-srow'), d = el('select', 'pr2-input'), s = el('input', 'pr2-input'), x = el('button', 'pr2-btn quiet', COPY.schedRemove);
      r.setAttribute('data-sched-row', '');
      d.setAttribute('data-day', ''), d.setAttribute('aria-label', COPY.schedDay);
      d.appendChild(el('option', null, '—')).value = '';
      for (const t of DAYS) d.appendChild(el('option', null, t)).value = t;
      s.type = 'time', (s.step = '1800'), s.setAttribute('data-start', ''), s.setAttribute('aria-label', COPY.schedStart);
      x.type = 'button', x.addEventListener('click', () => { if (box.querySelectorAll('[data-sched-row]').length > 1) r.remove(); onFill(true); });
      hook(d), hook(s);
      r.append(d, s, x);
      box.insertBefore(r, add);
    };
    add.addEventListener('click', () => { addRow(); onFill(false); });
    box.appendChild(add);
    addRow();
    w.appendChild(box);
  } else if (k === 'customTiming' || k === 'abPattern') {
    /* GROUPNOW-C(v0.1.28 第四、七节;v0.1.29.1 第三节):两道单选都不给默认 —— 不替学校选(同 v0.1.24 §二)。 */
    const radios = (vals, attr) => {
      const g = el('div', 'pxr-radios');
      for (const [v, t] of vals) {
        const l = el('label', 'pxr-ropt'), r = el('input');
        r.type = 'radio', (r.name = `${id}_${attr}`), (r.value = v), r.setAttribute(`data-${attr}`, '');
        hook(r), l.append(r, ' ' + t), g.appendChild(l);
      }
      return g;
    };
    if (k === 'customTiming') w.appendChild(radios([['yes', COPY.ctYes], ['no', COPY.ctNo]], 'ct'));
    else {
      const mode = radios([['weekly', COPY.abWeekly], ['fortnightly', COPY.abFortnightly]], 'ab-mode'), fn = el('div', 'pxr-abfn'), rows = el('div', 'pxr-abrows'), d = el('input', 'pr2-input');
      fn.hidden = true;
      mode.addEventListener('change', () => { fn.hidden = !w.querySelector('[data-ab-mode][value="fortnightly"]:checked'); });
      d.type = 'date', d.setAttribute('data-ab-start', ''), d.setAttribute('aria-label', COPY.abStart), hook(d);
      const tags = COPY.abTagOpts.split('|').map((t, i) => [AB_TAGS[i], t]);
      /* 逐行 every / A / B:行 = 回包 group.schedule,或补项 schedule 当前填的行(v0.1.28 第四节末条);行变了按序号留旧选择重画。 */
      w._abSync = () => {
        const list = abRows(), sig = JSON.stringify(list);
        if (rows._sig === sig) return;
        const keep = [...rows.querySelectorAll('select')].map((x) => x.value);
        rows.textContent = '', (rows._sig = sig);
        list.forEach((r, i) => {
          const line = el('div', 'pxr-abrow'), sel = el('select', 'pr2-input');
          line.setAttribute('data-ab-row', ''), sel.setAttribute('aria-label', `${r.day} ${r.start}`);
          sel.appendChild(el('option', null, '—')).value = '';
          for (const [v, t] of tags) sel.appendChild(el('option', null, t)).value = v;
          sel.value = keep[i] || '', hook(sel), line.append(el('span', null, `${r.day} ${r.start}`), sel), rows.appendChild(line);
        });
      };
      fn.append(el('label', null, COPY.abStart), d, rows, el('label', null, COPY.abRule), radios(AB_RULE_OPTS, 'ab-rule'));
      w.append(mode, fn), w._abSync();
    }
  } else {
    let n;
    if (k === 'yearGroup' || k === 'subCategory') {
      const sel = el('select', 'pr2-input');
      sel.appendChild(el('option', null, '—')).value = '';
      const list = k === 'yearGroup' ? Array.from({ length: 13 }, (_, i) => ({ id: `Y${i + 1}`, label: `Year ${i + 1}` })) : opts;
      for (const r of list) sel.appendChild(el('option', null, r.label)).value = r.id;
      sel.value = '';   // 不替学校选第 0 条(v0.1.24 §二)
      n = sel;
    } else {
      n = el('input', 'pr2-input');
      n.type = k === 'startDate' ? 'date' : 'text';
      if (k === 'startDate') n.min = londonToday() || '';
    }
    n.id = id;
    hook(n);
    w.appendChild(n);
  }
  const err = el('span', 'pr2-field-err', COPY.fillErr);
  err.hidden = true;
  w.appendChild(err);
  return w;
}
function fillBox(dlg, asked, opts, onFill, abRows) {
  if (!asked.length) return esiDrop(dlg, 'pxr-fill');
  const box = esiPart(dlg, 'pxr-fill');
  const have = [...box.querySelectorAll(':scope > [data-fill]')].map((n) => n.getAttribute('data-fill'));
  if (have.join() === asked.join()) return;
  const keep = new Map([...box.querySelectorAll(':scope > [data-fill]')].map((n) => [n.getAttribute('data-fill'), n]));
  box.textContent = '';
  for (const k of asked) box.appendChild(keep.get(k) || fillControl(k, opts, onFill, abRows));
}
/* 读某一项的值(送进 fill 的形):课表 ⇒ 填全了的行 [{ day, start }](有半行 ⇒ null,判不合格);其余 ⇒ 剥空白的串。 */
function fillRead(dlg, k) {
  const w = dlg.querySelector(`.pxr-fill [data-fill="${k}"]`);
  if (!w) return k === 'schedule' ? null : '';
  if (k === 'customTiming') { const c = w.querySelector('[data-ct]:checked'); return c ? c.value === 'yes' : ''; }   // GROUPNOW-C:严格布尔,没选 ⇒ ''
  if (k === 'abPattern') {   // GROUPNOW-C:'weekly' 或恰三键对象(v0.1.29.1 第二节);没选 ⇒ ''
    if (w._abSync) w._abSync();
    const m = w.querySelector('[data-ab-mode]:checked'), r = w.querySelector('[data-ab-rule]:checked');
    if (!m) return '';
    return m.value === 'weekly' ? 'weekly' : { abWeekAStart: w.querySelector('[data-ab-start]').value, weeks: [...w.querySelectorAll('[data-ab-row] select')].map((x) => x.value), abResetRule: r ? r.value : '' };
  }
  if (k !== 'schedule') return w.querySelector('input, select').value.trim();
  const rows = [...w.querySelectorAll('[data-sched-row]')].map((r) => ({ day: r.querySelector('[data-day]').value, start: r.querySelector('[data-start]').value }));
  if (rows.some((r) => !r.day !== !r.start)) return null;
  return rows.filter((r) => r.day && r.start);
}
/* 有没有动过(决定该不该出红字):空着 = 还没填,不出红字;动过而不合格才出。 */
function fillRaw(dlg, k) {
  const w = dlg.querySelector(`.pxr-fill [data-fill="${k}"]`);
  if (!w) return false;
  if (k === 'customTiming' || k === 'abPattern') return !!w.querySelector('input:checked');   // 单选:点过才算动过
  if (k !== 'schedule') return w.querySelector('input, select').value !== '';
  return [...w.querySelectorAll('[data-day], [data-start]')].some((n) => n.value !== '');
}
function fillMark(dlg, k, bad) {
  const w = dlg.querySelector(`.pxr-fill [data-fill="${k}"]`);
  if (!w) return;
  w.querySelector('.pr2-field-err').hidden = !bad;
  w.querySelectorAll('input, select').forEach((n) => (bad ? n.setAttribute('aria-invalid', 'true') : n.removeAttribute('aria-invalid')));
}

/* 补项件:c = { dlg, flow, ask(), grp(), subOpts() }。check(ask) ⇒ 本地校验合格的项(并标红不合格的原文);values(ask) ⇒ 各项原值;
   draw(q, ask, onFill) ⇒ 人数句、补项输入。2026-11-22 PR-B 裁甲:PR-A 的 fillPart(c) 一分为二,派生、加购、联系人回壳(esiShell)。 */
function fillPart(c) {
  const FILL_CHECK = {
    yearGroup: (v) => /^Y([1-9]|1[0-3])$/.test(v),
    subject: (v) => v.length >= 2 && v.length <= 64 && v !== '__other' && SUBJECT_RE.test(v),
    subCategory: (v) => c.subOpts().some((r) => r.id === v),
    startDate: (v) => isIsoDay(v) && v >= londonToday(),
    schedule: (v) => Array.isArray(v) && v.length >= 1 && v.length <= SCHED_MAX && v.every((r) => r && DAYS.includes(r.day) && startOk(r.start)),
    customTiming: (v) => typeof v === 'boolean',
    abPattern: (v) => v === 'weekly' || (isObj(v) && Object.keys(v).length === 3 && isIsoDay(v.abWeekAStart) && AB_RULES.includes(v.abResetRule)
      && Array.isArray(v.weeks) && v.weeks.length === abRows().length && v.weeks.every((w) => AB_TAGS.includes(w)) && v.weeks.some((w) => AB_AB.includes(w))),
  };
  /* 隔周逐行的行:补项里有 schedule ⇒ 学校此刻填的行;否则回包 group.schedule;都没有 ⇒ [](填不齐)。 */
  const abRows = () => (c.ask().includes('schedule') ? (fillRead(c.dlg, 'schedule') || []) : ((c.grp() && c.grp().schedule) || []));
  return {
    check: (ask) => {
      const okSet = new Set();
      for (const k of ask) {
        const v = fillRead(c.dlg, k), raw = fillRaw(c.dlg, k);
        const ok = FILL_CHECK[k](v);
        if (ok) okSet.add(k);
        fillMark(c.dlg, k, !ok && raw);
      }
      return okSet;
    },
    values: (ask) => Object.fromEntries(ask.map((k) => [k, fillRead(c.dlg, k)])),
    draw: (q, ask, onFill) => {
      grpLine(c.dlg, c.flow.group && isObj(c.grp()) ? c.grp().memberCount : 0);
      fillBox(c.dlg, ask, c.subOpts(), onFill, abRows);
    },
  };
}
