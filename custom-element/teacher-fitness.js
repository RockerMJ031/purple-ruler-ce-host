/* Teacher Fitness Dashboard — Wix Custom Element (web component).
 * 视觉来自单一真源 assets/pr-design.css（shadow DOM 内 @import）。改那一个文件 → 本页随之更新。
 * 数据:Velo 页代码 setAttribute('snapshot', JSON) 喂入;无属性时回退内置 sample。
 * 约定见 ARCHITECTURE.md。 */
(function () {
  if (customElements.get('teacher-fitness-dashboard')) return;

  // pr-design.css 相对“本脚本自身”定位:生产=github.io、本地测试=localhost,两边都对。
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const PR_CSS = SELF ? new URL('../assets/pr-design.css', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-design.css';

  const MOCK_SNAPSHOT = {
    generatedAt: '2026-06-10T15:43:29.000Z',
    totals: { teachers: 6, byAssignedTemplate: { T1: 2, T2: 1, T4: 1, NONE: 2 } },
    teachers: [
      { teacherId: 't1', name: 'Amelia Hart', category: 'Established', assignedTemplate: 'T1',
        cov: { T1: 100, T2: 100, T4: 100 }, nextUnlock: null, missingSlots: { T1: [], T2: [], T4: [] }, larkOpenId: 'ou_amelia' },
      { teacherId: 't2', name: 'Esha Patel', category: 'Established', assignedTemplate: 'T1',
        cov: { T1: 100, T2: 100, T4: 100 }, nextUnlock: null, missingSlots: { T1: [], T2: [], T4: [] }, larkOpenId: 'ou_esha' },
      { teacherId: 't3', name: 'Ben Vale', category: 'Developing', assignedTemplate: 'T2',
        cov: { T1: 72, T2: 100, T4: 60 }, nextUnlock: { template: 'T1', missingCount: 5 },
        missingSlots: { T1: ['Mon-AM-1', 'Mon-AM-2', 'Tue-PM-3', 'Wed-AM-1', 'Thu-PM-2'], T2: [], T4: ['Fri-PM-4', 'Fri-PM-5'] }, larkOpenId: 'ou_ben' },
      { teacherId: 't4', name: 'Daniel Okeke', category: 'Developing', assignedTemplate: 'T4',
        cov: { T1: 60, T2: 80, T4: 100 }, nextUnlock: { template: 'T2', missingCount: 2 },
        missingSlots: { T1: ['Mon-AM-1', 'Tue-AM-1', 'Wed-PM-2'], T2: ['Thu-AM-1', 'Thu-AM-2'], T4: [] }, larkOpenId: 'ou_daniel' },
      { teacherId: 't5', name: 'Chloe Lowe', category: 'Emerging', assignedTemplate: 'NONE',
        cov: { T1: 40, T2: 55, T4: 30 }, nextUnlock: { template: 'T2', missingCount: 3 },
        missingSlots: { T1: ['Mon-AM-1', 'Mon-AM-2', 'Tue-AM-1', 'Wed-AM-1'], T2: ['Mon-AM-1', 'Tue-AM-2', 'Wed-AM-1'], T4: ['Fri-PM-4'] }, larkUserId: 'on_unionid_chloe' },
      { teacherId: 't6', name: 'Finn Carter', category: 'Emerging', assignedTemplate: 'NONE',
        cov: { T1: 20, T2: 35, T4: 15 }, nextUnlock: { template: 'T2', missingCount: 6 },
        missingSlots: { T1: ['Mon-AM-1', 'Tue-AM-1', 'Wed-AM-1'], T2: ['Mon-AM-1', 'Tue-AM-1', 'Wed-AM-1', 'Thu-AM-1', 'Fri-AM-1', 'Mon-PM-1'], T4: ['Fri-PM-4', 'Fri-PM-5'] } },
    ],
  };

  // 仅本页特有的少量样式;通用视觉全部来自 pr-design.css
  const STYLE = `
    @import url('${PR_CSS}');
    :host { display:block; background:var(--pr-bg); color:var(--pr-ink); font-family:var(--pr-font); padding:22px; letter-spacing:-.011em; }
    .tf-head { margin:0 0 16px; }
    .tf-head h2 { font-size:24px; font-weight:800; letter-spacing:-.03em; margin:0 0 3px; }
    .tf-head p { color:var(--pr-muted); font-size:14px; margin:0; font-weight:500; }
    .tf-loading { color:var(--pr-muted); padding:30px; text-align:center; font-weight:500; }
    .tf-error { background:#fdecea; border:1px solid var(--pr-red); color:#9c241c; padding:12px 14px; border-radius:10px; margin:0 22px 14px; }
    .tf-controls { display:flex; gap:10px; align-items:center; flex-wrap:wrap; padding:0 22px 14px; }
    .tf-controls label { color:var(--pr-muted); font-size:12.5px; font-weight:600; display:flex; align-items:center; gap:6px; }
    .tf-controls select, .tf-controls input { background:#fff; border:1px solid var(--pr-line); border-radius:9px; padding:7px 10px; font:500 13px var(--pr-font); color:var(--pr-ink); }
    .tf-controls .rowcount { margin-left:auto; color:var(--pr-faint); font-size:12.5px; font-weight:600; }
    .tf-sep td { background:#f3f1f9 !important; color:var(--pr-muted); font-size:11px; font-weight:700; letter-spacing:.04em; text-align:center; padding:6px 14px; }
    .tf-drill { margin-top:16px; padding:18px 22px; }
    .tf-drill h3 { font-size:16px; font-weight:700; letter-spacing:-.02em; margin:0 0 10px; }
    .tf-line { padding:4px 0; font-size:13.5px; }
    .tf-line b { color:var(--pr-p700); font-weight:700; }
    .tf-easiest { background:var(--pr-p100); color:var(--pr-p700); border-radius:6px; padding:1px 7px; font-size:11px; font-weight:700; margin-left:4px; }
    .tf-num-inline { font-family:var(--pr-mono); color:var(--pr-ink); font-weight:600; }
    @media (max-width:820px){ :host{ padding:14px; } .tf-controls{ padding:0 0 14px; } .tf-drill{ padding:16px; } }
  `;

  const MARKUP = `
    <div class="tf-head">
      <h2>Teacher fitness</h2>
      <p id="generatedAt">谁已就绪、谁差几步、最容易解锁哪个模板 —— 一屏看清。</p>
    </div>
    <div id="error" class="tf-error" style="display:none"></div>
    <div id="loading" class="tf-loading">Loading fitness snapshot…</div>
    <div id="blockC" style="display:none">
      <div class="pr-card">
        <div class="pr-card-h"><h3>Per-teacher fitness</h3><span id="genTag" class="pr-gen"></span></div>
        <div class="pr-filters" id="bucketBar"></div>
        <div class="tf-controls">
          <label>Category
            <select id="filterCategory"><option>All</option><option>Established</option><option>Developing</option><option>Emerging</option></select>
          </label>
          <input id="filterSearch" type="text" placeholder="Search name…">
          <span id="rowCount" class="rowcount"></span>
        </div>
        <table class="pr-table">
          <thead><tr><th>Name</th><th>Category</th><th>Assigned</th><th style="text-align:right">T1</th><th style="text-align:right">T2</th><th style="text-align:right">T4</th><th>Action</th><th>Lark</th><th></th></tr></thead>
          <tbody id="teacherTbody"></tbody>
        </table>
      </div>
    </div>
    <div id="blockD" class="pr-card tf-drill" style="display:none">
      <h3 id="blockDHeading">Unlock plan</h3>
      <div id="drillDown"></div>
    </div>
  `;

  class TeacherFitnessDashboard extends HTMLElement {
    static get observedAttributes() { return ['snapshot']; }
    attributeChangedCallback(name, _o, val) {
      if (name === 'snapshot' && val && this._applySnapshot) {
        try { this._applySnapshot(JSON.parse(val)); } catch (_) {}
      }
    }
    connectedCallback() {
      if (this._mounted) return;
      this._mounted = true;
      const sr = this.attachShadow({ mode: 'open' });
      sr.innerHTML = `<style>${STYLE}</style>${MARKUP}`;

      let selection = null, allTeachers = [], lastSnap = null;
      let f = { assigned: 'All', category: 'All', search: '' };
      const TPL_LABEL = { T1: 'T1 FULL', T2: 'T2 AM', T4: 'T4 PEAK' };
      const BUCKET_ORDER = { T1: 0, T2: 1, T4: 2, NONE: 3 };
      const TIER = { Established: 'est', Developing: 'dev', Emerging: 'emg' };

      const $ = id => sr.getElementById(id);
      function showError(msg) { const e = $('error'); e.textContent = msg; e.style.display = 'block'; $('loading').style.display = 'none'; }
      function covCls(p) { return p === 100 ? 'g' : p >= 50 ? 'a' : 'm'; }
      // PR-ESC-BEGIN · 真源 tests/arch/pr-esc.canonical.txt(ARCH-017 族①)· 改模板后跑 node scripts/sync-canonical.js
      const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      // PR-ESC-END
      function larkApplink(t) {
        const id = (t.larkOpenId && t.larkOpenId.startsWith('ou_')) ? t.larkOpenId
                 : (t.larkUserId && t.larkUserId.startsWith('ou_')) ? t.larkUserId : null;
        return id ? `https://applink.larksuite.com/client/chat/open?openId=${encodeURIComponent(id)}` : null;
      }

      function renderBucketBar(snap) {
        const b = snap.totals.byAssignedTemplate || { T1: 0, T2: 0, T4: 0, NONE: 0 };
        const pill = (label, n, key) => `<span class="pr-fp${f.assigned === key ? ' on' : ''}" data-bucket="${key}">${label} <span class="n">${n}</span></span>`;
        const bar = $('bucketBar');
        bar.innerHTML = pill('All', snap.totals.teachers, 'All') + pill('T1', b.T1, 'T1') + pill('T2', b.T2, 'T2') + pill('T4', b.T4, 'T4') + pill('NONE', b.NONE, 'NONE');
        bar.querySelectorAll('[data-bucket]').forEach(el => el.addEventListener('click', () => { f.assigned = el.dataset.bucket; redraw(); }));
      }

      function redraw() {
        renderBucketBar(lastSnap);
        const rows = allTeachers.filter(t =>
          (f.assigned === 'All' || t.assignedTemplate === f.assigned) &&
          (f.category === 'All' || t.category === f.category) &&
          (!f.search || t.name.toLowerCase().includes(f.search)));
        rows.sort((a, b) => (BUCKET_ORDER[a.assignedTemplate] - BUCKET_ORDER[b.assignedTemplate]) || (b.cov.T1 - a.cov.T1));
        $('rowCount').textContent = `${rows.length} of ${allTeachers.length} teachers`;
        const tb = $('teacherTbody'); tb.innerHTML = ''; let prev = null;
        for (const t of rows) {
          if (t.assignedTemplate !== prev) {
            const sep = document.createElement('tr'); sep.className = 'tf-sep';
            sep.innerHTML = `<td colspan="9">· · · ${t.assignedTemplate} bucket · · ·</td>`;
            tb.appendChild(sep); prev = t.assignedTemplate;
          }
          const tr = document.createElement('tr');
          tr.addEventListener('click', () => onRow(t));
          const href = larkApplink(t);
          const act = t.nextUnlock ? `<span class="pr-act">+${t.nextUnlock.missingCount} → ${t.nextUnlock.template}</span>` : `<span class="pr-full">✓ Full</span>`;
          tr.innerHTML = `
            <td class="pr-name" data-label="Name">${esc(t.name)}</td>
            <td data-label="Category"><span class="pr-tier ${TIER[t.category] || 'emg'}">${t.category}</span></td>
            <td data-label="Assigned"><span class="pr-badge${t.assignedTemplate === 'NONE' ? ' none' : ''}">${t.assignedTemplate}</span></td>
            <td class="pr-num ${covCls(t.cov.T1)}" data-label="T1">${t.cov.T1}%</td>
            <td class="pr-num ${covCls(t.cov.T2)}" data-label="T2">${t.cov.T2}%</td>
            <td class="pr-num ${covCls(t.cov.T4)}" data-label="T4">${t.cov.T4}%</td>
            <td data-label="Action">${act}</td>
            <td data-label="Lark">${href ? `<a class="pr-linkbtn" href="${href}" target="_blank" rel="noopener">Lark ↗</a>` : '<span style="color:var(--pr-faint)">—</span>'}</td>
            <td class="pr-cell-chev"><span class="pr-chev">›</span></td>`;
          tb.appendChild(tr);
        }
      }

      function onRow(t) {
        const same = selection && selection.value === t.teacherId;
        selection = same ? null : { value: t.teacherId };
        drill();
      }
      function drill() {
        const head = $('blockDHeading'), root = $('drillDown');
        if (!selection || !lastSnap) { head.textContent = 'Unlock plan'; root.innerHTML = '<div style="color:var(--pr-muted);font-size:13px">Click a row in the table above to drill in.</div>'; return; }
        const t = lastSnap.teachers.find(x => x.teacherId === selection.value);
        if (!t) { head.textContent = 'Unlock plan'; root.innerHTML = ''; return; }
        head.textContent = `Unlock plan — ${t.name.trim()}`;
        const order = ['T1', 'T2', 'T4'].map(T => ({ T, m: t.missingSlots[T] || [], cov: t.cov[T] }))
          .sort((a, b) => (a.m.length - b.m.length) || (BUCKET_ORDER[a.T] - BUCKET_ORDER[b.T]));
        const easiest = t.nextUnlock ? t.nextUnlock.template : null;
        const lines = order.map(({ T, m, cov }) => {
          if (cov === 100) return `<div class="tf-line"><b>→ ${TPL_LABEL[T]}</b> <span style="color:var(--pr-muted)">achieved ✓</span></div>`;
          const tag = T === easiest ? `<span class="tf-easiest">easiest</span>` : '';
          return `<div class="tf-line"><b>→ ${TPL_LABEL[T]}</b> <span style="color:var(--pr-muted)">needs +${m.length} slot${m.length === 1 ? '' : 's'}:</span> <span class="tf-num-inline">${esc(m.join(', '))}</span>${tag}</div>`;
        }).join('');
        const href = larkApplink(t);
        root.innerHTML = `<div style="border-left:3px solid var(--pr-p700);padding:6px 0 6px 12px">
          <div style="color:var(--pr-muted);font-size:12.5px;margin-bottom:8px">Assigned <span class="pr-badge${t.assignedTemplate === 'NONE' ? ' none' : ''}">${t.assignedTemplate}</span> · <span class="pr-tier ${TIER[t.category] || 'emg'}">${t.category}</span></div>
          ${lines}
          ${href ? `<div style="margin-top:10px"><a class="pr-linkbtn" href="${href}" target="_blank" rel="noopener">Open in Lark ↗</a></div>` : ''}</div>`;
      }

      function fmtGen(iso) { try { return new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; } }

      this._applySnapshot = (snap) => {
        try {
          selection = null; lastSnap = snap; allTeachers = snap.teachers.slice();
          $('error').style.display = 'none'; $('loading').style.display = 'none';
          $('blockC').style.display = ''; $('blockD').style.display = '';
          $('genTag').textContent = 'Generated ' + fmtGen(snap.generatedAt);
          // 绑定一次次级筛选
          if (!this._bound) {
            this._bound = true;
            $('filterCategory').addEventListener('change', e => { f.category = e.target.value; redraw(); });
            $('filterSearch').addEventListener('input', e => { f.search = e.target.value.toLowerCase(); redraw(); });
          }
          redraw(); drill();
        } catch (e) { showError('Render failed: ' + e.message); }
      };

      const initial = this.getAttribute('snapshot');
      if (initial) { try { this._applySnapshot(JSON.parse(initial)); } catch (e) { showError('Bad snapshot JSON: ' + e.message); } }
      else { this._applySnapshot(MOCK_SNAPSHOT); }
    }
  }

  customElements.define('teacher-fitness-dashboard', TeacherFitnessDashboard);
})();
