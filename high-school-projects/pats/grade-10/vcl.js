// Browser stand-in for the Delphi forms, controls and files that the program uses
"use strict";
(() => {
const css = v => { if (typeof v !== 'number') return v; return 'rgb(' + (v & 255) + ',' + (v >> 8 & 255) + ',' + (v >> 16 & 255) + ')'; };
const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
const images = () => window.IMAGES;
const run = (H, name, ...a) => { const f = H.obj[name]; if (!f || H.enabled === false) return;
  const fail = e => { console.error(e); document.getElementById('err').textContent = 'Something broke: ' + (e.fMessage || e.message || e); };
  try { const r = f(H.obj, ...a); if (r && r.then) r.catch(fail); } catch (e) { fail(e); } };

const VCL = window.VCL = {
  make(kind, obj) {
    const tag = {button:'button', bitbtn:'button', memo:'textarea'}[kind] || 'div';
    const e = el(tag, 'c ' + kind);
    const H = {kind, obj, el: e, x: 0, y: 0, w: 0, h: 0};
    if (kind === 'form') { H.bar = el('div', 'bar', e); H.title = el('span', '', H.bar); H.xbtn = el('b', '', H.bar); H.xbtn.textContent = '✕'; H.client = el('div', 'client', e); H.xbtn.onclick = () => obj.Close(); }
    if (kind === 'button' || kind === 'bitbtn') { e.type = 'button'; H.img = el('img', 'glyph', e); H.img.hidden = true; H.span = el('span', '', e); }
    if (kind === 'image') { H.img = el('img', '', e); H.img.hidden = true; H.img.draggable = false; }
    if (kind === 'edit' || kind === 'date') { H.input = el('input', '', e); H.input.type = kind === 'date' ? 'date' : 'text'; H.input.spellcheck = false; H.input.autocomplete = 'off';
      H.input.addEventListener('input', () => run(H, 'OnChange')); H.input.addEventListener('blur', () => run(H, 'OnExit')); }
    if (kind === 'memo') { H.input = e; e.spellcheck = false; }
    if (kind === 'rich') { H.items = []; H.attr = {}; }
    e.addEventListener('click', ev => { if (kind === 'radio' || kind === 'form') return; ev.stopPropagation(); run(H, 'OnClick'); });
    e.addEventListener('mousedown', ev => { if (!H.obj.OnMouseDown) return; ev.preventDefault(); run(H, 'OnMouseDown', 0, {}, ev.offsetX, ev.offsetY); });
    e.addEventListener('mouseup', ev => run(H, 'OnMouseUp', 0, {}, ev.offsetX, ev.offsetY));
    e.addEventListener('mouseleave', () => run(H, 'OnMouseLeave'));
    return H;
  },
  // properties taken from the .dfm
  init(H, p) {
    H.p = p;
    for (const k of ['x', 'y', 'w', 'h']) if (k in p) H[k] = p[k];
    const s = H.el.style;
    if (H.kind === 'form') { H.client.style.width = H.w + 'px'; H.client.style.height = H.h + 'px'; }
    else { s.left = H.x + 'px'; s.top = H.y + 'px';
      if (!(H.kind === 'label' && p.autosize !== false)) { s.width = H.w + 'px'; s.height = H.h + 'px'; } }
    if (p.fontName) s.fontFamily = `'${p.fontName}', ` + (p.fontName === 'Viner Hand ITC' ? "'Kalam', cursive" : p.fontName === 'Arial Narrow' ? "'JPNarrow', sans-serif" : 'sans-serif');
    if (p.fontPx) s.fontSize = p.fontPx + 'px';
    if (p.bold !== undefined) s.fontWeight = p.bold ? 'bold' : 'normal';
    if (p.underline) s.textDecoration = 'underline';
    if (p.center) s.textAlign = 'center';
    if (p.wrap) { H.el.classList.add('wrap'); if (H.kind === 'label') s.whiteSpace = 'pre-wrap'; }
    if (p.fontColor !== undefined) VCL.set(H, 'fontColor', p.fontColor);
    if (p.color !== undefined && H.kind !== 'label') VCL.set(H, 'color', p.color);
    if (p.maxLength && H.input) H.input.maxLength = p.maxLength;
    if (p.textHint && H.input) H.input.placeholder = p.textHint;
    if (p.password) H.input.type = 'password';
    if (p.layout) H.el.classList.add(p.layout);
    if (p.margin === 0) H.el.classList.add('flush');
    if (p.items) { H.radios = p.items.map((t, i) => { const l = el('label', '', H.el), r = el('input', '', l); r.type = 'radio'; r.name = 'rg'; l.append(t);
      r.onchange = () => { H.index = i; run(H, 'OnClick'); }; return r; }); }
    if (p.pic) { H.img.src = images()[p.pic]; H.img.hidden = false; }
    if (p.glyph) { H.img.src = images()[p.glyph]; H.img.hidden = false; }
    if (p.stretch) H.el.classList.add('stretch');
    if (p.proportional) H.el.classList.add('proportional');
    for (const k of ['text', 'hint', 'showHint', 'cursor', 'visible', 'enabled']) if (k in p) VCL.set(H, k, p[k]);
    if (p.date) H.input.value = VCL.dstr(p.date).replaceAll('/', '-');
  },
  set(H, k, v) {
    const s = H.el.style;
    H[k] = v;
    if (k === 'w') s.width = v + 'px';
    else if (k === 'pic') { H.img.removeAttribute('src'); H.img.hidden = true; }
    else if (k === 'visible') { if (H.kind !== 'form') s.display = v ? '' : 'none'; }
    else if (k === 'enabled') { H.el.classList.toggle('off', !v); if (H.kind === 'button' || H.kind === 'bitbtn') H.el.disabled = !v; }
    else if (k === 'color') { (H.client || H.input || H.el).style.backgroundColor = css(v); }
    else if (k === 'fontColor') { if (!/button|bitbtn|radio/.test(H.kind)) (H.input || H.el).style.color = css(v); }
    else if (k === 'text') { if (H.title) H.title.textContent = v; else if (H.span) H.span.textContent = v;
      else if (H.kind === 'radio') { const l = el('div', 'legend'); l.textContent = v; H.el.prepend(l); }
      else if (H.kind === 'label' || H.kind === 'static' || H.kind === 'panel') { if (!H.cap) { H.cap = el('span', 'cap'); H.el.prepend(H.cap); } H.cap.textContent = v; } }
    else if (k === 'hint' || k === 'showHint') H.el.title = H.showHint ? (H.hint || '') : '';
    else if (k === 'cursor') (H.input || H.el).style.cursor = ['', 'pointer', 'help'][v] || '';
    else if (k === 'index') { (H.radios || []).forEach((r, i) => r.checked = i === v); }
  },
  parent(H, P) { (P.client || P.el).appendChild(H.el); },
  page(P, sheet) { for (const c of P.el.children) c.style.display = c === sheet.el ? '' : 'none'; },
  load(H, key, file) {
    const name = file.toLowerCase().replaceAll('\\', '/');
    const src = images()[key === 'glyph' ? name + '#t' : name];
    if (!src) throw new Error('Missing picture: ' + file);
    H.img.src = src; H.img.hidden = false;
  },
  setText(H, v) { if (H.input.value === v) return; H.input.value = v; run(H, 'OnChange'); },
  caret(H, n) { if (document.activeElement === H.input) try { H.input.setSelectionRange(n, n); } catch (e) {} },
  lines(H) { return H.kind === 'memo' ? (H.input.value === '' ? [] : H.input.value.replace(/\n$/, '').split('\n')) : H.items; },
  addLine(H, t) {
    H.items.push(t);
    const d = el('div', 'line', H.el), a = H.attr; d.textContent = t || ' ';
    if (a.color !== undefined) d.style.color = css(a.color);
    if (a.size) d.style.fontSize = (a.size * 4 / 3) + 'px';
    if (a.bold !== undefined) d.style.fontWeight = a.bold ? 'bold' : 'normal';
    if (H.tab) d.style.tabSize = H.tab * 2 + 'px';
  },
  clearLines(H) { if (H.kind === 'memo') { H.input.value = ''; return; } H.items.length = 0; H.attr = {}; H.el.textContent = ''; },
  attr(H, k, v) { H.attr[k] = v; },

  showModal(form) {
    const H = form.H;
    return new Promise(res => {
      H.done = res;
      const veil = H.veil = el('div', 'veil', document.getElementById('stage'));
      veil.appendChild(H.el);
      run(H, 'OnActivate');
    });
  },
  close(form) {
    const H = form.H; if (!H.done) return;

    H.veil.remove(); const d = H.done; H.done = null; d();
  },
  confirm(msg) {
    return new Promise(res => {
      const veil = el('div', 'veil', document.getElementById('stage')), box = el('div', 'c form dlg', veil);
      const bar = el('div', 'bar', box); bar.textContent = 'Confirm';
      const p = el('p', '', box); p.textContent = msg;
      for (const [t, r] of [['Yes', 6], ['No', 7]]) { const b = el('button', 'btn', box); b.textContent = t; b.onclick = () => { veil.remove(); res(r); }; }
    });
  },
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  // Delphi dates: days since 30 December 1899
  today() { const d = new Date(); return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5; },
  dstr(n) { return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10).replaceAll('-', '/'); },
  sdate(s) { const [y, m, d] = s.split('/').map(Number); return y ? (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5 : 0; }
};

// Text files, kept in this browser only. All demo accounts are made up.
const enc = p => [...p].reverse().map(c => String.fromCharCode(c.charCodeAt(0) + 1)).join('');
const demo = () => ({
  'users.txt': [['Dumbledore', 'lemondrop', 1996, 'Owner', 'Gryffindor'], ['Harry_P', 'hedwig123', 2010, 'Learner', 'Gryffindor'],
    ['Hermione_G', 'leviosa1', 2009, 'Learner', 'Gryffindor'], ['Luna_L', 'nargles1', 2011, 'Learner', 'Ravenclaw'], ['Cho_C', 'seeker12', 2009, 'Learner', 'Ravenclaw'],
    ['Cedric_D', 'triwizard', 2008, 'Learner', 'Hufflepuff'], ['Tonks', 'metamorph', 2008, 'Learner', 'Hufflepuff'], ['Draco_M', 'ferret123', 2010, 'Learner', 'Slytherin']]
    .map(([u, p, y, s, h]) => [u, enc(p), y, s, h].join(',') + '\r\n').join(''),
  'mail.txt': 'User: Harry_P\r\nTitle: My scar\r\nDear Professor,\r\nMy scar has been hurting again.\r\nHarry\r\nEnd*\r\nUser: Luna_L\r\nTitle: Nargles\r\nThey have taken my shoes.\r\nEnd*\r\n'
});
const KEY = 'hogwarts-pat-v1';
let disk; try { disk = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
disk = disk || demo();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(disk)); } catch (e) {} };
const key = n => n.toLowerCase();
window.FS = {
  exists: n => key(n) in disk,
  reset(f) { if (!(key(f.name) in disk)) throw new Error('File not found: ' + f.name); f.pos = 0; },
  rewrite(f) { disk[key(f.name)] = ''; f.pos = 0; save(); },
  append(f) {},
  readln(f) { const t = disk[key(f.name)]; if (f.pos >= t.length) return ''; let i = t.indexOf('\r\n', f.pos); if (i < 0) i = t.length; const s = t.slice(f.pos, i); f.pos = i + 2; return s; },
  writeln(f, s) { disk[key(f.name)] = (disk[key(f.name)] || '') + s + '\r\n'; save(); },
  eof: f => f.pos >= disk[key(f.name)].length,
  wipe() { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }
};
})();
