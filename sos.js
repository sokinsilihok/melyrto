// Κοινός κώδικας του κουμπιού πανικού (SOS): τον φορτώνουν η εφαρμογή (index.html) και η ξεχωριστή σελίδα sos.html.
// Ροή: πάτημα → αντίστροφη μέτρηση 5 δευτερολέπτων (με ΑΚΥΡΟ) → αποστολή στη function «loc» με το JWT του χρήστη
// → αναμονή μέχρι κάποιος πατήσει «Την παίρνω». Δεν περιέχει κανένα μυστικό.
(function () {
  const COUNT = 5;
  const css = `
.sosb{display:block;width:100%;border:0;border-radius:24px;color:#fff;font:800 32px/1.15 system-ui,-apple-system,Roboto,sans-serif;letter-spacing:.3px;padding:20px 12px;margin:0 0 14px;cursor:pointer;text-align:center}
.sosb.help{background:#c0191c;min-height:34vh}
.sosb.call{background:#c76400;min-height:19vh;font-size:28px}
.sosb.small{min-height:0;font-size:20px;padding:16px 12px}
.sos112{display:block;text-align:center;font:600 18px/1.3 system-ui,-apple-system,Roboto,sans-serif;margin:6px 0 0;color:inherit}
.sos112 a{display:inline-block;margin-top:8px;padding:12px 22px;border:2px solid currentColor;border-radius:14px;color:inherit;text-decoration:none;font-weight:800;font-size:22px}
.sospill{background:#c0191c;color:#fff;border:0;border-radius:999px;padding:8px 13px;font:800 14px system-ui,-apple-system,Roboto,sans-serif;cursor:pointer;letter-spacing:.3px}
.sosov{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px 20px calc(24px + env(safe-area-inset-bottom));color:#fff;text-align:center;font-family:system-ui,-apple-system,Roboto,sans-serif;overflow:auto}
.sosov.help{background:#a30f12}.sosov.call{background:#a85400}.sosov.ok{background:#17614d}.sosov.err{background:#555}
.sosov .t{font-size:24px;font-weight:800;line-height:1.25}
.sosov .n{font-size:128px;font-weight:900;line-height:1}
.sosov .m{font-size:20px;line-height:1.35}
.sosov .m.s{font-size:16px;opacity:.9}
.sosov button,.sosov a.bt{display:block;width:100%;max-width:420px;border:0;border-radius:18px;padding:20px 12px;font:800 28px/1.1 system-ui,-apple-system,Roboto,sans-serif;background:#fff;color:#222;text-decoration:none;cursor:pointer}
.sosov button.sec,.sosov a.bt.sec{background:transparent;color:#fff;border:2px solid #fff;font-size:20px;padding:14px 12px}
.sosov a.bt.tel{background:#fff;color:#a30f12}
`;
  function inject() {
    if (document.getElementById('soskit-css')) return;
    const s = document.createElement('style'); s.id = 'soskit-css'; s.textContent = css; document.head.appendChild(s);
  }
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k.startsWith('on')) e[k] = v; else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return e;
  }
  const hm = iso => new Date(iso).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });

  // Θέση του κινητού τη στιγμή του πατήματος. Αν δεν δοθεί, ο server βάζει την τελευταία γνωστή του OwnTracks.
  function getPos(ms) {
    return new Promise(res => {
      if (!navigator.geolocation) return res(null);
      let done = false;
      const fin = v => { if (!done) { done = true; clearTimeout(t); res(v) } };
      const t = setTimeout(() => fin(null), ms);
      try {
        navigator.geolocation.getCurrentPosition(
          p => fin({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
          () => fin(null), { enableHighAccuracy: true, timeout: ms, maximumAge: 60000 });
      } catch (e) { fin(null) }
    });
  }

  // Στέλνει στη function με το JWT. Αν λήξει, ανανεώνει μία φορά. Επιστρέφει {status, json} ή ρίχνει σφάλμα δικτύου.
  async function post(ctx, body) {
    const once = async () => {
      const { data: { session } } = await ctx.sb.auth.getSession();
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const to = ac ? setTimeout(() => ac.abort(), 20000) : null;
      try {
        const r = await fetch(ctx.SB_URL + '/functions/v1/loc', {
          method: 'POST', signal: ac ? ac.signal : undefined,
          headers: { 'content-type': 'application/json', apikey: ctx.SB_KEY, authorization: 'Bearer ' + (session ? session.access_token : '') },
          body: JSON.stringify(body),
        });
        let json = null; try { json = await r.json() } catch (e) {}
        return { status: r.status, json };
      } finally { if (to) clearTimeout(to) }
    };
    let r = await once();
    if (r.status === 401) { try { await ctx.sb.auth.refreshSession() } catch (e) {} r = await once(); }
    return r;
  }

  // Ολόκληρη η ροή σε πλήρη οθόνη. kind: 'help' ή 'call'.
  function run(ctx, kind) {
    inject();
    kind = kind === 'call' ? 'call' : 'help';
    if (document.getElementById('sosov')) return;
    const ov = el('div', { id: 'sosov', class: 'sosov ' + kind, role: 'alertdialog', 'aria-live': 'assertive' });
    document.body.appendChild(ov);
    let timer = null, poll = null, closed = false;
    const posP = getPos(8000);   // ξεκινά από την αρχή της μέτρησης, ώστε να είναι έτοιμη στο τέλος της
    const buzz = p => { try { navigator.vibrate && navigator.vibrate(p) } catch (e) {} };
    const close = () => {
      closed = true; clearInterval(timer); clearInterval(poll);
      ov.remove(); if (ctx.onClose) try { ctx.onClose() } catch (e) {}
    };
    const show = (cls, ...kids) => { ov.className = 'sosov ' + cls; ov.replaceChildren(...kids.flat(Infinity).filter(Boolean)) };

    let n = COUNT;
    const paintCount = () => show(kind, el('div', { class: 't' }, kind === 'help' ? 'ΣΤΕΛΝΩ ΑΙΤΗΜΑ ΒΟΗΘΕΙΑΣ ΣΕ' : 'ΖΗΤΩ ΝΑ ΣΕ ΠΑΡΟΥΝ ΤΗΛΕΦΩΝΟ ΣΕ'),
      el('div', { class: 'n', id: 'sosn' }, String(n)),
      el('button', { id: 'soscancel', onclick: () => { buzz(0); close() } }, 'ΑΚΥΡΟ'),
      el('button', { class: 'sec', id: 'sosnow', onclick: () => { clearInterval(timer); send() } }, 'Στείλε τώρα'));
    paintCount(); buzz(80);
    timer = setInterval(() => {
      n--; if (n <= 0) { clearInterval(timer); send(); return }
      const x = ov.querySelector('#sosn'); if (x) x.textContent = String(n); buzz(60);
    }, 1000);

    async function send() {
      show('help', el('div', { class: 't' }, 'Στέλνω…'), el('div', { class: 'm s' }, 'Μην κλείσεις την οθόνη'));
      const pos = await Promise.race([posP, new Promise(r => setTimeout(() => r(null), 3000))]);
      if (closed) return;
      const body = { _type: 'sos', kind };
      if (pos) { body.lat = pos.lat; body.lon = pos.lon; body.acc = pos.acc }
      let res = null, recorded = false;
      try { res = await post(ctx, body) } catch (e) { res = null }
      if (closed) return;
      if (!res || res.status === 401 || res.status >= 500 || !res.json || !res.json.ok) {
        // ο server ειδοποιήσεων δεν απάντησε: καταγράφεται τουλάχιστον το αίτημα, χωρίς ειδοποίηση
        if (!res || res.status !== 401) {
          try {
            const r2 = await ctx.sb.rpc('sos_send', { p_kind: kind, p_lat: pos ? pos.lat : null, p_lon: pos ? pos.lon : null, p_acc: pos ? Math.round(pos.acc) : null });
            recorded = !r2.error;
          } catch (e) {}
        }
        if (closed) return;
        const authErr = res && res.status === 401;
        show('err',
          el('div', { class: 't' }, recorded ? 'ΔΕΝ ΕΦΤΑΣΕ ΕΙΔΟΠΟΙΗΣΗ' : 'ΔΕΝ ΣΤΑΛΘΗΚΕ'),
          el('div', { class: 'm' }, authErr ? 'Βγήκες από την εφαρμογή. Άνοιξε το «Σπίτι» και συνδέσου ξανά.'
            : recorded ? 'Το αίτημα καταγράφηκε, αλλά κανείς δεν ειδοποιήθηκε. Πάρε τηλέφωνο.' : 'Δεν υπάρχει σύνδεση. Δοκίμασε ξανά ή πάρε τηλέφωνο.'),
          el('button', { onclick: () => { close(); run(ctx, kind) } }, 'ΞΑΝΑΔΟΚΙΜΑ'),
          el('button', { class: 'sec', onclick: close }, 'Κλείσιμο'));
        return;
      }
      const j = res.json, id = j.id;
      const lines = [];
      if (j.dup) lines.push('Το είχες ήδη στείλει πριν λίγο.');
      else if (j.sent > 0) lines.push('Η ειδοποίηση στάλθηκε στην οικογένεια ✓');
      else lines.push('Το αίτημα καταγράφηκε, αλλά η ειδοποίηση δεν έφτασε σε κανέναν. ΠΑΡΕ ΤΗΛΕΦΩΝΟ.');
      const warn = !j.dup && !(j.sent > 0);
      const status = el('div', { class: 'm', id: 'sosstatus' }, warn ? '' : 'Περιμένω να σε δουν…');
      show(warn ? 'err' : 'ok',
        el('div', { class: 't', id: 'sosres' }, lines[0]),
        el('div', { class: 'm s' }, `Ώρα ${hm(j.at || new Date().toISOString())} · ` + (j.has_pos ? '📍 με τη θέση σου' : 'χωρίς θέση')),
        status, el('button', { class: 'sec', id: 'sosclose', onclick: close }, 'Κλείσιμο'));
      buzz([200, 100, 200]);
      // ρωτά κάθε 4 δευτερόλεπτα αν κάποιος πάτησε «Την παίρνω»
      let tries = 0;
      poll = setInterval(async () => {
        if (closed || !id) return;
        if (++tries > 450) { clearInterval(poll); return }   // ~30 λεπτά
        try {
          const { data } = await ctx.sb.from('sos_alerts').select('ack_name,ack_at').eq('id', id).maybeSingle();
          if (closed) return;
          if (data && data.ack_name) {
            clearInterval(poll);
            status.textContent = '';
            show('ok', el('div', { class: 't', id: 'sosack' }, `Ανταποκρίθηκε: ${data.ack_name} ✓`),
              el('div', { class: 'm s' }, 'Το είδε και ετοιμάζεται να βοηθήσει.'), el('button', { class: 'sec', onclick: close }, 'Κλείσιμο'));
            buzz([300, 100, 300]);
          }
        } catch (e) {}
      }, 4000);
    }
    return { close };
  }

  // Τα δύο μεγάλα κουμπιά (οθόνη της Ελένης και σελίδα sos.html)
  function buttons(ctx) {
    inject();
    return el('div', { class: 'sosbtns' },
      el('button', { class: 'sosb help', id: 'sos-help', onclick: () => run(ctx, 'help') }, 'ΧΡΕΙΑΖΟΜΑΙ ΒΟΗΘΕΙΑ'),
      el('button', { class: 'sosb call', id: 'sos-call', onclick: () => run(ctx, 'call') }, 'ΠΑΡΤΕ ΜΕ ΤΗΛΕΦΩΝΟ'));
  }
  // Μικρό κόκκινο κουμπί για την κεφαλίδα της εφαρμογής
  function pill(ctx) {
    inject();
    return el('button', { class: 'sospill', id: 'sos-pill', 'aria-label': 'SOS: κουμπί πανικού', onclick: () => run(ctx, 'help') }, '🆘 SOS');
  }
  window.SosKit = { run, buttons, pill, post, getPos };
})();
