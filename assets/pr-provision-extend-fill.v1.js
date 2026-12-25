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

/* 2026-12-10 组续不再问隔周(CT-056 v0.1.59;规格 docs/specs/SPEC-SCH-GROUPNOW-PASTWEEK-CE-r0.md GNP-NO-AB):隔周输入的画、读、校验整段删,组续只剩每周课表。 */
const SUBJECT_RE = /^[\p{L}\p{N}](?:[\p{L}\p{N} &'(),.\/+\-]*[\p{L}\p{N}&'(),.\/+\-])?$/u;   // 照抄后端 subjectText.js 的判形
const startOk = (v) => { const m = /^(\d{2}):([03]0)$/.exec(typeof v === 'string' ? v : ''); return !!m && +m[1] < 24 && +m[1] * 60 + +m[2] + 60 <= 1440; };   // 问 3 已裁(MJ 11-18):只许整点 / 半点
/* US-GRADE-ENTRY(2026-12-23,cma 规格 SPEC-US-GRADE-ENTRY-2026-12-23 D3):补年级列哪一套只看回包顶层 yearGroupSystem,严格等于 grade 才列美国十三项(值即字面),
   其余每一种值与缺键都列 Year。本件不能 import,这份闭集逐字同 src/shared/year-system.js 的 GRADES(USG-CE-FILL-SYSTEM 守)。 */
export const FILL_GRADES = Object.freeze(['Grade K', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12']);
export const fillYears = (yearGroupSystem) => (yearGroupSystem === 'grade' ? FILL_GRADES.map((g) => ({ id: g, label: g })) : Array.from({ length: 13 }, (_, i) => ({ id: `Y${i + 1}`, label: `Year ${i + 1}` })));
/* GROUPNOW-C(v0.1.28 第七节):group.memberCount 只读一句;不合形 / 键不在 / 非 groupNow ⇒ 不出。 */
function grpLine(dlg, n) {
  if (!n) return esiDrop(dlg, 'pxr-grp');
  const box = esiPart(dlg, 'pxr-grp');
  box.className = 'pxr-grp pr2-field full', box.setAttribute('data-group-count', ''), (box.textContent = fill(COPY.groupCount, n));
}
/* 补项输入:清单(按名)不变就不重建 —— 已填的值留着;清单变了按名留旧值。 */
function fillControl(k, opts, onFill, years, label) {
  const w = el('div', 'pr2-field full pxr-fillf'), id = `pxrFill_${k}`;
  w.setAttribute('data-fill', k);
  const lab = el('label', null, label(k));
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
  } else if (k === 'customTiming') {
    /* GROUPNOW-C(v0.1.28 第四、七节):单选不给默认 —— 不替学校选(同 v0.1.24 §二)。 */
    const g = el('div', 'pxr-radios');
    for (const [v, t] of [['yes', COPY.ctYes], ['no', COPY.ctNo]]) {
      const l = el('label', 'pxr-ropt'), r = el('input');
      r.type = 'radio', (r.name = `${id}_ct`), (r.value = v), r.setAttribute('data-ct', '');
      hook(r), l.append(r, ' ' + t), g.appendChild(l);
    }
    w.appendChild(g);
  } else {
    let n;
    if (k === 'yearGroup' || k === 'subCategory') {
      const sel = el('select', 'pr2-input');
      sel.appendChild(el('option', null, '—')).value = '';
      const list = k === 'yearGroup' ? years : opts;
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
function fillBox(dlg, asked, opts, onFill, years, label) {
  if (!asked.length) return esiDrop(dlg, 'pxr-fill');
  const box = esiPart(dlg, 'pxr-fill');
  const have = [...box.querySelectorAll(':scope > [data-fill]')].map((n) => n.getAttribute('data-fill'));
  if (have.join() === asked.join()) return;
  const keep = new Map([...box.querySelectorAll(':scope > [data-fill]')].map((n) => [n.getAttribute('data-fill'), n]));
  box.textContent = '';
  for (const k of asked) box.appendChild(keep.get(k) || fillControl(k, opts, onFill, years, label));
}
/* 读某一项的值(送进 fill 的形):课表 ⇒ 填全了的行 [{ day, start }](有半行 ⇒ null,判不合格);其余 ⇒ 剥空白的串。 */
function fillRead(dlg, k) {
  const w = dlg.querySelector(`.pxr-fill [data-fill="${k}"]`);
  if (!w) return k === 'schedule' ? null : '';
  if (k === 'customTiming') { const c = w.querySelector('[data-ct]:checked'); return c ? c.value === 'yes' : ''; }   // GROUPNOW-C:严格布尔,没选 ⇒ ''
  if (k !== 'schedule') return w.querySelector('input, select').value.trim();
  const rows = [...w.querySelectorAll('[data-sched-row]')].map((r) => ({ day: r.querySelector('[data-day]').value, start: r.querySelector('[data-start]').value }));
  if (rows.some((r) => !r.day !== !r.start)) return null;
  return rows.filter((r) => r.day && r.start);
}
/* 有没有动过(决定该不该出红字):空着 = 还没填,不出红字;动过而不合格才出。 */
function fillRaw(dlg, k) {
  const w = dlg.querySelector(`.pxr-fill [data-fill="${k}"]`);
  if (!w) return false;
  if (k === 'customTiming') return !!w.querySelector('input:checked');   // 单选:点过才算动过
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
  let years = fillYears();   // 画那一格时定下;之后的回包不再要补年级、也就不带 yearGroupSystem,不许因此换回 Year
  const label = (k) => (k === 'yearGroup' && years[0].id === FILL_GRADES[0] ? 'Grade' : FILL_LABEL[k]);
  const FILL_CHECK = {
    yearGroup: (v) => years.some((r) => r.id === v),
    subject: (v) => v.length >= 2 && v.length <= 64 && v !== '__other' && SUBJECT_RE.test(v),
    subCategory: (v) => c.subOpts().some((r) => r.id === v),
    startDate: (v) => isIsoDay(v) && v >= londonToday(),
    schedule: (v) => Array.isArray(v) && v.length >= 1 && v.length <= SCHED_MAX && v.every((r) => r && DAYS.includes(r.day) && startOk(r.start)),
    customTiming: (v) => typeof v === 'boolean',
  };
  return {
    label,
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
      if (!c.dlg.querySelector('.pxr-fill [data-fill="yearGroup"]')) years = fillYears(q.yearGroupSystem);
      fillBox(c.dlg, ask, c.subOpts(), onFill, years, label);
    },
  };
}
