/* view-recordings.js — 学生「我的录像」CE(REC-01 续篇)。tag=view-recordings(冻结契约,Wix Server URL 指向
   https://rockermj031.github.io/purple-ruler-pages-V2/custom-element/view-recordings.js)。
   ── 列出 ≤90 天有录像的课(科目/日期/时间)；点某节 → pr-call getLessonRecordingUrl(sessionUuid) → 新窗口
      打开授权 URL(交互 + 错误态照抄 student-dashboard 的 Recording 按钮)。数据经 `recordings` attribute 由
      Velo 桥喂(键名契约待 SD-V2-Velo 联络日志定稿；先按 [{classId,subject,lessonDateStr,timeStr,sessionUuid}]
      假设 + 防御读)。fail-safe:字段缺失/类型不对 → 该行不显示或整列空态,绝不报错。视觉走 pr-design-v2。 */
(function () {
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const PR_CSS = SELF ? new URL('../assets/pr-design-v2.css', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-design-v2.css';

  // M1 consumption: the shared viewport-fit shell (installFitHost) is pinned to this absolute,
  // version-frozen GitHub Pages URL (see assets/pr-shell.v1.js version contract). CE bundles are
  // classic <script>, so we consume it via a RUNTIME dynamic import() in connectedCallback — never a
  // static import (illegal in a classic script). bugfix → edit v1 in place; breaking → new v2 URL.
  const PR_SHELL_URL = 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-shell.v1.js';

  // PR-ESC-BEGIN · 真源 tests/arch/pr-esc.canonical.txt(ARCH-017 族①)· 改模板后跑 node scripts/sync-canonical.js
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // PR-ESC-END

  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dateMs(ds) {                       // 'YYYY-MM-DD' → local ms | NaN
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ds || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN;
  }
  function dayShort(ds) {                      // '2026-07-03' → 'Fri 3 Jul'
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ds || ''));
    if (!m) return '';
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return `${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}`;
  }
  const REC_WINDOW_MS = 90 * 86400000;
  /* 保留期天数 —— 【上屏文案一律从这里派生,禁止再写字面量】(编排者 2026-07-29 裁决)。
     为什么:天数原先被写死在多处上屏文案里,而真值是上面那个常量 —— 谁改了常量,页面就会对学生
     撒谎,而且【没有任何东西会红】。BUILD 标记至少还看得出它旧了,这条连线索都没有。
     守卫:tests/arch/rec-window-single-source.test.js(源码级)+ 两侧 spec 的运行时断言。
     取整规则:**Math.round**。窗口本该是整天数;万一被配成 89.5 天,四舍五入到 90 比截断成 89
     更贴近我们对学生的承诺 —— 宁可不少报保留时长。规则写在这里,下一个人不用猜。
     单数形式:窗口若小到 1 天,文案必须是「1 day」而不是「1 days」。 */
  const REC_WINDOW_DAYS = Math.round(REC_WINDOW_MS / 86400000);
  const REC_WINDOW_LABEL = `${REC_WINDOW_DAYS} day${REC_WINDOW_DAYS === 1 ? '' : 's'}`;
  // defensive read of one recording row; returns null if it can't be played (no sessionUuid).
  function normRec(r) {
    if (!r || typeof r !== 'object') return null;
    const sid = typeof r.sessionUuid === 'string' ? r.sessionUuid.trim() : '';
    if (!sid) return null;
    return {
      sessionUuid: sid,
      subject: (typeof r.subject === 'string' && r.subject.trim()) ? r.subject.trim() : 'Lesson',
      lessonDateStr: typeof r.lessonDateStr === 'string' ? r.lessonDateStr : '',
      timeStr: typeof r.timeStr === 'string' ? r.timeStr : '',
      ms: dateMs(r.lessonDateStr),
    };
  }

  const STYLE = `@import url('${PR_CSS}');
    :host{display:flex;flex-direction:column;min-height:0}   /* .vr-root fills the fitHost min-height → bg covers the whole frame (no band) */
    *{box-sizing:border-box}
    .vr-root{position:relative;flex:1;width:var(--customElementWidth,100%);min-height:0;background:var(--pr2-bg);
      font-family:var(--pr2-sans)}
    .vr-wrap{max-width:680px;margin:0 auto;padding:28px var(--pr2-pad,20px) 40px}
    .vr-head .eyebrow{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--pr2-brand)}
    .vr-head h1{font:500 clamp(26px,4vw,34px)/1.1 var(--pr2-serif);color:var(--pr2-ink-900);margin:6px 0 4px;letter-spacing:-.01em}
    .vr-head .sub{font-size:13px;color:var(--pr2-ink-500)}
    .vr-list{margin-top:18px}
    .rec-row{display:flex;align-items:center;gap:14px;padding:14px 0}
    .rec-row+.rec-row{border-top:1px solid var(--pr2-line-soft)}
    .rec-row .rb{flex:1;min-width:0}
    .rec-row .rb .s{font-size:14px;font-weight:500;color:var(--pr2-ink-900)}
    .rec-row .rb .m{font-size:11.5px;color:var(--pr2-ink-500);margin-top:2px}
    .rec-row .pr2-btn{flex:none}
    @media (max-width:640px){ .rec-row{flex-wrap:wrap} .rec-row .pr2-btn{flex:1 1 100%} }
    .vr-toast{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:70;max-width:min(90%,420px);
      background:var(--pr2-ink-900);color:#fff;font:500 13px/1.45 var(--pr2-sans);padding:11px 16px;border-radius:10px;
      box-shadow:0 8px 30px rgba(0,0,0,.28);text-align:center}
    .vr-root [hidden]{display:none!important}`;

  const MARKUP = `
<div class="vr-root">
  <div class="vr-toast" id="recToast" hidden role="alert" aria-live="polite"></div>
  <div class="vr-wrap">
    <div class="vr-head">
      <div class="eyebrow">My learning</div>
      <h1>My recordings</h1>
      <div class="sub">Watch back a lesson — recordings appear the morning after each lesson, and are kept for ${REC_WINDOW_LABEL}.</div>
    </div>
    <div class="pr2-card" style="margin-top:18px">
      <div class="vr-list" id="recList"></div>
    </div>
  </div>
</div>`;

  class ViewRecordings extends HTMLElement {
    /* ⚠️ 'recordings-degraded' 是【兄弟属性】:数据属性 'recordings' 被冻结成裸数组,数组上没有地方挂
       降级标记,所以宿主(src/public/recordingsAttrs.js:101)只能另设一个属性来说「这份列表不健康」。
       它必须列在这里 —— 不在 observedAttributes 里的属性,按 Web Components 规范**永远不触发**
       attributeChangedCallback。缺了它不是「没人接」,是【接不上】:宿主照契约设了,CE 这边一声不响,
       测试全绿。这是 2026-07-29 跨层诊断查出的活缺陷,守卫见 tests/arch/ce-host-attrs.test.js。 */
    static get observedAttributes() { return ['recordings', 'recordings-degraded', 'pr-config', 'pr-result', 'pr-denied']; }

    connectedCallback() {
      if (this._mounted) return; this._mounted = true;
      this._fitFallback();   // inline host min-height first frame (no white band) — also satisfies the frame-band guard
      this.sr = this.attachShadow({ mode: 'open' });
      this.sr.innerHTML = `<style>${STYLE}</style>${MARKUP}`;
      this._recs = [];
      this._denied = null;
      this._degraded = '';   // 见 _consume 的 'recordings-degraded' 分支

      // ONE bridge (same pr-call/pr-result/pr-ack protocol as student-dashboard).
      this._pending = new Map(); this._seq = 0;
      this._bridgeCall = (method, ...args) => new Promise((resolve, reject) => {
        const reqId = `r${++this._seq}`;
        // REC-BRIDGE1:30s → 9s。30s 里学生只看到转圈,分不清慢和坏;9s 内给结论更诚实。
        // 本 CE 的桥只用于 getLessonRecordingUrl(只读),但重试留给调用方决定 —— 播放要的是
        // 一个新鲜的授权 URL,自动重试可能拿到已过期的那一份,不如让学生自己再点一次。
        const timer = setTimeout(() => { this._pending.delete(reqId); reject(new Error('TIMEOUT')); }, 9000);
        this._pending.set(reqId, { resolve, reject, timer });
        this.dispatchEvent(new CustomEvent('pr-call', { detail: { reqId, method, args }, bubbles: true, composed: true }));
      });

      // consume attributes set before upgrade
      ['pr-config', 'pr-denied', 'recordings', 'recordings-degraded', 'pr-result'].forEach((n) => {
        const v = this.getAttribute(n); if (v != null) this._consume(n, v);
      });

      this.sr.addEventListener('click', (e) => {
        const rec = e.target instanceof Element ? e.target.closest('[data-rec]') : null;
        if (rec) this._openRecording(rec.getAttribute('data-rec'));
      });

      // M1: consume the shared pr-shell.v1 for the full viewport-fit (window resize + visualViewport +
      // 30s self-heal tick + post-mount settle burst + RO/MO). Replaces the local #86 clone this page
      // used to carry: a clone never inherits shared-shell fixes (RO(<html>) / MO(host.style) landed in
      // #166 and this page never got them), and ce-shell-guard by design does not look at pages outside
      // the migrated list — so the drift had nothing watching it. fail-safe 承重墙: if the versioned
      // Pages module can't load (offline / cross-origin CORS inside the Wix embed) we degrade to a
      // minimal inline fit so we NEVER regress to a white band — the one-shot _fitFallback() at the top
      // of connectedCallback already painted a correct first frame. cleanup() runs on disconnect.
      this._shellCleanup = null;
      this._loadSharedShell();

      this._render();
    }

    disconnectedCallback() {
      if (this._shellCleanup) { this._shellCleanup(); this._shellCleanup = null; }
    }

    attributeChangedCallback(name, _o, val) { if (this.sr && val != null) this._consume(name, val); }

    _consume(name, val) {
      if (name === 'pr-result') { this._consumeResult(val); return; }
      if (name === 'pr-denied') { this._denied = val || null; this._render(); return; }
      if (name === 'recordings-degraded') { this._degraded = String(val || '').trim(); this._render(); return; }
      if (name === 'recordings') {
        /* 健康路径的容错(spec 落地清单 §4):宿主是 `if (degraded) setAttribute(...)` —— 它【不清除】
           上一轮的旧标记。投递顺序固定是先 set 'recordings' 再(可能)set 'recordings-degraded',
           所以这里先把标记清掉;若这一轮真的降级了,紧随其后的那次 attributeChangedCallback 会再设上。
           ⚠️ 已知局限:setAttribute 写入【同值】不触发回调,所以两轮投递内容完全一致时无法重置 ——
           那是宿主不显式清除留下的窗口,已上报请宿主侧补 removeAttribute。CE 这边只能尽力。 */
        this._degraded = '';
        let arr = [];
        try { const p = JSON.parse(val); if (Array.isArray(p)) arr = p; } catch (_) { arr = []; }   // fail-safe: bad JSON → empty
        const now = Date.now();
        this._recs = arr.map(normRec).filter(Boolean)
          .filter((r) => !(Number.isFinite(r.ms) && (now - r.ms) > REC_WINDOW_MS))   // outside the retention window (parseable only)
          .sort((a, b) => (Number.isFinite(b.ms) ? b.ms : 0) - (Number.isFinite(a.ms) ? a.ms : 0));
        this._render();
      }
      // pr-config consumed but unused: Velo gates + feeds server-side; the CE just renders what it's given.
    }

    _consumeResult(val) {
      let parsed; try { parsed = JSON.parse(val); } catch (_) { return; }
      const results = (parsed && parsed.results) || [];
      const acked = [];
      for (const r of results) {
        const slot = this._pending.get(r.reqId);
        if (!slot) continue;
        clearTimeout(slot.timer); this._pending.delete(r.reqId);
        r.ok ? slot.resolve(r.data) : slot.reject(new Error(r.error || 'ERROR'));
        acked.push(r.reqId);
      }
      if (acked.length) this.dispatchEvent(new CustomEvent('pr-ack', { detail: { reqIds: acked }, bubbles: true, composed: true }));
    }

    _render() {
      const list = this.$('recList'); if (!list) return;
      if (this._denied) {
        list.innerHTML = `<div class="pr2-empty"><h3>Please sign in</h3><p>${esc(this._denied)}</p></div>`;
        return;
      }
      /* 降级优先:'unavailable' / 'error' / 'forbidden' 三种情况下宿主给的 recordings 就是 [],
         若先判空就会渲染成「暂无录像」—— 把取不到伪装成本来就没有。全仓今天已数到第四次
         (#222 / #173 / #243 / parent),这里不许有第五次:取不到就说取不到。
         码本身从不上屏;未知码也必须【可见】地兜底,不能静默当健康。 */
      const dg = this._degraded;
      if (dg && dg !== 'truncated') {
        const hard = {
          unavailable: ['We couldn&rsquo;t reach your recordings just now',
            'This is a loading problem &mdash; <strong>not</strong> an empty list. Nothing has been deleted. Please refresh, and tell us if it keeps happening.'],
          error: ['We couldn&rsquo;t load your recordings just now',
            'The server answered, but not with a list we could use. Your recordings aren&rsquo;t lost &mdash; please refresh, and tell us if it keeps happening.'],
          forbidden: ['Your account can&rsquo;t open recordings at the moment',
            'This is a permissions setting, not an empty list. If you think that&rsquo;s wrong, ask us and we&rsquo;ll check it.'],
        }[dg] || ['We hit a problem loading your recordings',
          'Nothing is lost &mdash; we just couldn&rsquo;t show them this time. Ask us and we&rsquo;ll pull them up for you.'];
        list.innerHTML = `<div class="pr2-empty"><h3>${hard[0]}</h3><p>${hard[1]}</p></div>`;
        return;
      }
      if (!this._recs.length) {
        list.innerHTML = `<div class="pr2-empty"><h3>No recordings to watch yet</h3>
          <p>When a lesson has a recording available, it&rsquo;ll appear here for ${REC_WINDOW_LABEL}.</p></div>`;
        return;
      }
      const truncNote = this._degraded === 'truncated'
        ? `<div class="pr2-empty" style="text-align:left;padding:12px 14px;margin:0 0 10px"><p style="margin:0">
            <strong>This isn&rsquo;t your full history.</strong> Only your most recent recordings are shown &mdash;
            if an older lesson is missing, ask us and we&rsquo;ll pull it up.</p></div>`
        : '';
      list.innerHTML = truncNote + this._recs.map((r) => {
        const when = [dayShort(r.lessonDateStr), r.timeStr].filter(Boolean).join(' · ');
        return `<div class="rec-row">
          <div class="rb"><div class="s">${esc(r.subject)}</div>${when ? `<div class="m"><span class="pr2-mono">${esc(when)}</span></div>` : ''}</div>
          <button class="pr2-btn ghost sm" data-rec="${esc(r.sessionUuid)}" title="Watch this recording">Watch recording</button>
        </div>`;
      }).join('');
    }

    /* watch a recording — same interaction as student-dashboard's Recording button. popup-safe: open a blank
       tab in the click gesture + sever opener, redirect once the authorised URL arrives; friendly error toast. */
    _openRecording(sid) {
      sid = (sid || '').trim();
      if (!sid) return;
      // REC-02: do NOT sever opener here — nulling w.opener makes the initial about:blank origin OPAQUE,
      // so the later w.location.href = url throws SecurityError and the tab stays blank forever. Navigate
      // FIRST, then best-effort sever; wrap so a SecurityError falls back to a fresh noopener window
      // instead of breaking the promise chain (jsdom can't see this — verified in chromium).
      const w = window.open('about:blank', '_blank');
      this._bridgeCall('getLessonRecordingUrl', { sessionUuid: sid }).then((res) => {
        const url = res && typeof res.url === 'string' ? res.url.trim() : '';
        if (!url) { if (w && !w.closed) w.close(); this._recError('INTERNAL'); return; }
        try {
          if (w && !w.closed) { w.location.href = url; try { w.opener = null; } catch (_) { /* cross-origin now — fine */ } }
          else window.open(url, '_blank', 'noopener');
        } catch (_) {
          if (w && !w.closed) w.close();
          window.open(url, '_blank', 'noopener');   // opaque-origin / SecurityError → fresh noopener window
        }
      }).catch((err) => {
        if (w && !w.closed) w.close();
        this._recError((err && err.message) || 'INTERNAL');
      });
    }
    _recError(code) {
      const t = this.$('recToast'); if (!t) return;
      const map = {
        EXPIRED: `Recordings are kept for ${REC_WINDOW_LABEL} — this one has expired`,
        NOT_FOUND: 'We couldn’t find this recording.',
        NOT_LOGGED_IN: 'Please sign in to watch this recording.',
        FORBIDDEN: 'This recording isn’t available on your account.',
      };
      t.textContent = map[code] || 'We couldn’t open this recording just now — please try again.';
      t.hidden = false;
      clearTimeout(this._recToastT);
      this._recToastT = setTimeout(() => { t.hidden = true; }, 6000);
    }

    // PR-LOADER-BEGIN
    /* 共享件 loader(参数化标准片段)· 真源 tests/arch/pr-loader.canonical.txt · 改它跑 sync-canonical.js
       🔴 动手前必读 docs/STD-pr-loader.md 的「两个坑」:① 同 URL 重试是 no-op(必须 ?retry=N 破 module map)
       ② 换 URL 拿到的是另一个模块实例(必须 spec.installed() 幂等闸,且测闸要用【重入】场景不是 abort) */
    _loadShared(spec, attempt) {
      attempt = attempt || 0;
      const BACKOFF = [400, 1200, 2500];
      const url = attempt === 0 ? spec.url : `${spec.url}?retry=${attempt}`;
      import(url)
        .then((m) => {
          if (!this.isConnected) return;
          if (spec.installed()) return;                        // 幂等闸:已装好 → 丢弃后到者
          if (!m || typeof m[spec.exportName] !== 'function') throw new Error('bad module: ' + spec.exportName);
          spec.onReady(m);
        })
        .catch(() => {
          if (!this.isConnected || spec.installed()) return;
          if (attempt < BACKOFF.length) {
            setTimeout(() => { if (this.isConnected && !spec.installed()) this._loadShared(spec, attempt + 1); }, BACKOFF[attempt]);
            return;
          }
          spec.onFail();      // 增强件 → 静默内联兜底;内容渲染器 → 显式错误态(空态会被当成"真的没有")
        });
    }
    // PR-LOADER-END
    /* 保住原调用点与既有用例:把 pr-shell 的差异写成 spec 传给上面的通用 loader。
       onFail = 增强件语义(静默落内联兜底,用户看不出差别)—— 内容渲染器要用显式错误态,见 STD §四。 */
    _loadSharedShell() {
      this._loadShared({
        url: PR_SHELL_URL,
        exportName: 'installFitHost',
        installed: () => !!this._shellCleanup,
        onReady: (m) => { this._shellCleanup = m.installFitHost(this); },
        onFail: () => this._installInlineFallback(),
      });
    }
    // Canonical inline fallback — byte-synced across allowlist pages by tests/arch/ce-shell-guard.test.js
    // against tests/arch/pr-shell-fallback.canonical.txt. For a v1→v2 fallback change edit the canonical
    // file (all consumers are then forced to match), NOT here. Markers below are the exact region compared.
    // PR-SHELL-FALLBACK-BEGIN
    /* viewport-fit inline fallback (承重墙). host min-height = max(window.innerHeight − top, 0): inline
       beats the Wix Editor-frame stylesheet rule (#67), so short content fills to the window bottom (no
       grey band) and tall content grows past the floor (never clips). NO vh (#29). The full 3-signal +
       settle machinery lives in the shared pr-shell.v1 (installFitHost), consumed via M1 import() above.
       This one-shot copy stays INLINE for two load-bearing reasons: (a) it paints a correct first frame
       before the async shared module resolves; (b) it is the degrade target if that import() rejects
       (offline / cross-origin CORS in the Wix embed) — so we never regress to a white band. It also keeps
       this deep-shell CE carrying an inline `this.style.minHeight =` assignment, which the frame-band
       static guard (scripts/check-ce-embed-height.sh) requires. Deliberately NOT named _fitHost /
       _settleFit: once a page consumes the shared shell, the ce-shell-guard forbids those local names. */
    _fitFallback() {
      const top = this.getBoundingClientRect().top + (Number.isFinite(window.scrollY) ? window.scrollY : 0);
      this.style.minHeight = Math.max(window.innerHeight - top, 0) + 'px';
    }

    /* Minimal inline fallback wiring — installed ONLY when the shared pr-shell import() rejects. Mirrors
       just enough of installFitHost (window resize + visualViewport + a post-mount settle burst) to keep
       the host glued to the window bottom without the shared module; drops the 30s fit self-heal tick to
       stay "minimal" (the CE's own _renderAll tick still keeps content fresh). Sets this._shellCleanup so
       disconnectedCallback tears it down exactly as it would the shared cleanup. */
    _installInlineFallback() {
      const fit = () => this._fitFallback();
      let raf = 0;
      const onResize = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; fit(); }); };
      window.addEventListener('resize', onResize);
      const vv = window.visualViewport || null;
      if (vv) vv.addEventListener('resize', onResize);
      const timers = [150, 500, 1200, 2500].map((ms) => setTimeout(fit, ms));
      fit();
      this._shellCleanup = () => {
        window.removeEventListener('resize', onResize);
        if (vv) vv.removeEventListener('resize', onResize);
        if (raf) cancelAnimationFrame(raf);
        timers.forEach((t) => clearTimeout(t));
      };
    }
    // PR-SHELL-FALLBACK-END
    $(id) { return this.sr && this.sr.getElementById(id); }
  }

  if (!customElements.get('view-recordings')) customElements.define('view-recordings', ViewRecordings);
})();
