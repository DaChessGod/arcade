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
    if (kind === 'combo') { H.input = el('select', '', e); H.input.selectedIndex = -1; H.input.addEventListener('change', () => { run(H, 'OnChange'); run(H, 'OnSelect'); run(H, 'OnClick'); }); }
    if (kind === 'spin') { H.input = el('input', '', e); H.input.type = 'number'; H.input.value = 0; H.input.addEventListener('change', () => run(H, 'OnChange')); }
    if (kind === 'check') { H.label = el('label', '', e); H.input = el('input', '', H.label); H.input.type = 'checkbox'; H.span = el('span', '', H.label); H.input.addEventListener('change', () => run(H, 'OnClick')); }
    if (kind === 'list') { H.items = []; }
    if (kind === 'progress') { H.fill = el('i', '', e); H.fill.style.width = '0%'; }
    if (kind === 'radio') { H.items = []; H.radios = []; }
    if (kind === 'edit' || kind === 'combo') e.addEventListener('keydown', ev => { if (!H.obj.OnKeyDown) return; const k = ev.key === 'Enter' ? 13 : ev.key === 'Escape' ? 27 : ev.keyCode; run(H, 'OnKeyDown', {get: () => k, set() {}}, {}); });
    if (kind === 'scroll') e.addEventListener('wheel', ev => { const name = ev.deltaY > 0 ? 'OnMouseWheelDown' : 'OnMouseWheelUp'; if (!H.obj[name]) return;
      const before = e.scrollTop; run(H, name, {}, {}, {get: () => false, set() {}}); if (e.scrollTop !== before) ev.preventDefault(); }, {passive: false});
    e.addEventListener('mouseenter', () => run(H, 'OnMouseEnter'));
    if (kind === 'rich') { H.items = []; H.attr = {}; }
    e.addEventListener('click', ev => { if (kind === 'combo') { ev.stopPropagation(); return; } if (kind === 'radio' || kind === 'form' || kind === 'check') return; ev.stopPropagation(); run(H, 'OnClick'); });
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
    else if (H.kind !== 'sheet') { s.left = H.x + 'px'; s.top = H.y + 'px';
      if (!(H.kind === 'label' && p.autosize !== false)) { s.width = H.w + 'px'; s.height = H.h + 'px'; } }
    else { s.left = H.x + 'px'; s.top = H.y + 'px'; s.width = H.w + 'px'; s.height = H.h + 'px'; }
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
    if (p.items) { p.items.forEach(t => VCL.addLine(H, t)); if (H.kind === 'combo') H.input.selectedIndex = -1; }
    if (p.columns) { H.el.classList.add('cols'); H.el.style.setProperty('--cols', p.columns); }
    if (p.itemIndex !== undefined) VCL.set(H, 'index', p.itemIndex);
    if (p.scrollRange) H.range = p.scrollRange;
    if (p.readonly && H.input) H.input.readOnly = true;
    if (p.numbersOnly && H.input) { H.input.inputMode = 'numeric'; H.input.addEventListener('beforeinput', ev => { if (ev.data && /\D/.test(ev.data)) ev.preventDefault(); }); }
    if (p.value !== undefined && H.kind === 'spin') H.input.value = p.value;
    if (p.noX) H.xbtn.style.visibility = 'hidden';
    if (p.flat) H.el.classList.add('flat');
    if (p.scrollTop) setTimeout(() => H.el.scrollTop = p.scrollTop);
    if (p.min !== undefined) H.input.min = p.min;
    if (p.max !== undefined) H.input.max = p.max;
    if (p.textValue !== undefined) { if (H.kind === 'combo') VCL.comboText(H, p.textValue); else H.input.value = p.textValue; }
    if (p.pic) { H.img.src = images()[p.pic]; H.img.hidden = false; }
    if (p.center && H.kind === 'image') H.el.classList.add('centre');
    if (p.glyph) { H.img.src = images()[p.glyph]; H.img.hidden = false; }
    if (p.stretch) H.el.classList.add('stretch');
    if (p.proportional) H.el.classList.add('proportional');
    for (const k of ['text', 'hint', 'showHint', 'cursor', 'visible', 'enabled', 'position']) if (k in p) VCL.set(H, k, p[k]);
    if (p.date) H.input.value = VCL.dstr(p.date).replaceAll('/', '-');
  },
  set(H, k, v) {
    const s = H.el.style;
    H[k] = v;
    if (k === 'w') s.width = v + 'px';
    else if (k === 'h') s.height = v + 'px';
    else if (k === 'x') s.left = v + 'px';
    else if (k === 'y') s.top = v + 'px';
    else if (k === 'fontPx') s.fontSize = v + 'px';
    else if (k === 'fontName') s.fontFamily = `'${v}', sans-serif`;
    else if (k === 'bold') s.fontWeight = v ? 'bold' : 'normal';
    else if (k === 'italic') s.fontStyle = v ? 'italic' : '';
    else if (k === 'underline') s.textDecoration = v ? 'underline' : '';
    else if (k === 'pic') { H.img.removeAttribute('src'); H.img.hidden = true; }
    else if (k === 'position') { if (H.fill) H.fill.style.width = v + '%'; }
    else if (k === 'visible') { if (H.kind !== 'form') s.display = v ? '' : 'none'; }
    else if (k === 'enabled') { H.el.classList.toggle('off', !v); if (H.kind === 'button' || H.kind === 'bitbtn') H.el.disabled = !v; }
    else if (k === 'color') { (H.client || H.input || H.el).style.backgroundColor = css(v); }
    else if (k === 'fontColor') { if (!/button|bitbtn|radio/.test(H.kind)) (H.input || H.el).style.color = css(v); }
    else if (k === 'text') { if (H.title) H.title.textContent = v; else if (H.span) H.span.textContent = v;
      else if (H.kind === 'radio') { const l = el('div', 'legend'); l.textContent = v; H.el.prepend(l); }
      else if (H.kind === 'label' || H.kind === 'static' || H.kind === 'panel') { if (!H.cap) { H.cap = el('span', 'cap'); H.el.prepend(H.cap); } H.cap.textContent = v; } }
    else if (k === 'hint' || k === 'showHint') H.el.title = H.showHint ? (H.hint || '') : '';
    else if (k === 'cursor') (H.input || H.el).style.cursor = ['', 'pointer', 'help'][v] || '';
    else if (k === 'index') { (H.radios || []).forEach((r, i) => r.checked = i === v); if (H.kind === 'list') [...H.el.children].forEach((c, i) => c.classList.toggle('sel', i === v)); }
  },
  parent(H, P) { (P.client || P.el).appendChild(H.el); },
  remove(H) { H.el.remove(); H.enabled = false; },
  front(H) { H.el.parentNode && H.el.parentNode.appendChild(H.el); },
  back(H) { H.el.parentNode && H.el.parentNode.prepend(H.el); },
  focus(H) { (H.input || H.el).focus(); },
  int(s) { const t = String(s).trim(); if (!/^-?\d+$/.test(t)) throw new Error("'" + s + "' is not a valid integer value"); return Number(t); },
  num(s) { const n = Number(String(s).trim().replace(',', '.')); if (String(s).trim() === '' || isNaN(n)) throw new Error("'" + s + "' is not a valid floating point value"); return n; },
  format(f, a) { let i = 0; return f.replace(/%(?:\.(\d+))?([dsfm%])/g, (m, p, t) => { if (t === '%') return '%'; const v = a[i++]; if (t === 'f') return Number(v).toFixed(p === undefined ? 2 : +p); if (t === 'm') return 'R' + Number(v).toFixed(2); return String(v); }); },
  formatFloat(f, v) { const d = (f.split('.')[1] || '').replace(/[^0#]/g, '').length; return f.replace(/[#0][#0,.]*/, v.toFixed(d)); },
  // pictures: a path, or a picture the person has just chosen
  files: {},
  savePic(H, key, file) { const n = file.toLowerCase().replaceAll('\\', '/'); if (!H.img.getAttribute('src')) return; images()[n] = images()[n + '#t'] = H.img.src; FS.savePicture(n, H.img.src); },
  assignPic(H, from) { if (!from || !from.img || !from.img.getAttribute('src')) { VCL.set(H, 'pic', ''); return; } H.img.src = from.img.src; H.img.hidden = false; },
  pickPicture(dlg) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
      i.onchange = () => { const f = i.files[0]; if (!f) return res(false); const img = new Image(), url = URL.createObjectURL(f);
        img.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, 640 / img.width); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const name = f.name.toLowerCase(); images()[name] = images()[name + '#t'] = c.toDataURL('image/jpeg', .8); URL.revokeObjectURL(url); dlg.FFile = f.name; res(true); };
        img.onerror = () => res(false); img.src = url; };
      i.oncancel = () => res(false);
      i.click();
    });
  },
  page(P, sheet) { for (const c of P.el.children) c.style.display = c === sheet.el ? '' : 'none'; },
  load(H, key, file) {
    const name = file.toLowerCase().replaceAll('\\', '/');
    const src = images()[key === 'glyph' ? name + '#t' : name] || images()[name.split('/').pop()];
    if (!src) throw new Error('Missing picture: ' + file);
    H.img.src = src; H.img.hidden = false;
  },
  setText(H, v) { if (H.input.value === v) return; H.input.value = v; run(H, 'OnChange'); },
  caret(H, n) { if (document.activeElement === H.input) try { H.input.setSelectionRange(n, n); } catch (e) {} },
  // a combo box can show text that is not one of its items, e.g. '<Sort By>'
  comboText(H, v) { const i = [...H.input.options].findIndex(o => o.text === v); H.input.selectedIndex = i;
    if (!H.ph) { H.ph = el('span', 'ph', H.el); H.input.addEventListener('change', () => H.ph.textContent = ''); }
    H.ph.textContent = i < 0 ? v : ''; },
  lines(H) { return H.kind === 'memo' ? (H.input.value === '' ? [] : H.input.value.replace(/\n$/, '').split('\n')) : H.kind === 'combo' ? [...H.input.options].map(o => o.text) : H.items; },
  addLine(H, t) {
    if (H.kind === 'combo') { const o = el('option', '', H.input); o.textContent = t; if (H.input.options.length === 1) H.input.selectedIndex = -1; return; }
    if (H.kind === 'strings') { H.items.push(t); return; }
    if (H.kind === 'memo') { H.input.value += t + '\n'; return; }
    H.items.push(t);
    if (H.kind === 'radio') { const i = H.items.length - 1, l = el('label', '', H.el), r = el('input', '', l); r.type = 'radio'; r.name = H.rg || (H.rg = 'rg' + Math.random()); l.append(t);
      r.onchange = () => { H.index = i; run(H, 'OnClick'); }; H.radios.push(r); return; }
    if (H.kind === 'list') { const i = H.items.length - 1, d = el('div', 'line', H.el); d.textContent = t || ' ';
      d.onclick = () => { VCL.set(H, 'index', i); }; return; }
    const d = el('div', 'line', H.el), a = H.attr; d.textContent = t || ' ';
    if (a.color !== undefined) d.style.color = css(a.color);
    if (a.size) d.style.fontSize = (a.size * 4 / 3) + 'px';
    if (a.bold !== undefined) d.style.fontWeight = a.bold ? 'bold' : 'normal';
    if (H.tab) d.style.tabSize = H.tab * 2 + 'px';
  },
  setLine(H, i, v) { if (H.kind === 'memo') { const l = VCL.lines(H); l[i] = v; H.input.value = l.join('\n') + '\n'; H.input.scrollTop = 0; } else if (H.items) H.items[i] = v; },
  setLines(H, v) { VCL.clearLines(H); v.replace(/\r?\n$/, '').split(/\r?\n/).forEach(t => VCL.addLine(H, t)); },
  clearLines(H) { if (H.kind === 'memo') { H.input.value = ''; return; } if (H.kind === 'combo') { H.input.textContent = ''; return; }
    H.items.length = 0; H.attr = {}; if (H.kind === 'radio') { H.radios.forEach(r => r.parentNode.remove()); H.radios = []; H.index = -1; return; } H.index = -1; if (H.el) H.el.textContent = ''; },
  attr(H, k, v) { H.attr[k] = v; },

  showModal(form) {
    const H = form.H;
    return new Promise(res => {
      H.done = res;
      const veil = H.veil = el('div', 'veil', document.getElementById('stage'));
      veil.appendChild(H.el);
      run(H, 'OnShow');
      run(H, 'OnActivate');
    });
  },
  close(form) {
    const H = form.H; if (!H.done) return;

    H.veil.remove(); const d = H.done; H.done = null; d();
  },
  box(title, msg, buttons, field) {
    return new Promise(res => {
      const veil = el('div', 'veil top', document.getElementById('stage')), box = el('div', 'c form dlg', veil);
      const bar = el('div', 'bar', box); bar.textContent = title;
      const p = el('p', '', box); p.textContent = msg;
      let inp; if (field !== undefined) { inp = el('input', 'ask', box); inp.value = field; }
      const done = r => { veil.remove(); res({r, value: inp && inp.value}); };
      for (const [t, r] of buttons) { const b = el('button', 'btn', box); b.textContent = t; b.onclick = () => done(r); }
      if (inp) { inp.onkeydown = e => { if (e.key === 'Enter') done(1); }; inp.focus(); } else box.querySelector('button').focus();
    });
  },
  confirm: msg => VCL.box('Confirm', msg, [['Yes', 6], ['No', 7]]).then(x => x.r),
  message: msg => VCL.box(document.title, msg, [['OK', 1]]).then(() => {}),
  input: (caption, prompt, def) => VCL.box(caption, prompt, [['OK', 1], ['Cancel', 2]], def).then(x => x.r === 1 ? x.value : def),
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  // Delphi dates: days since 30 December 1899
  today() { const d = new Date(); return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5; },
  dstr(n) { return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10).replaceAll('-', '/'); },
  sdate(s) { const [y, m, d] = s.split('/').map(Number); return y ? (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5 : 0; }
};

// Text files and saved pictures, kept in this browser only. All demo accounts are made up (see data.js).
const KEY = window.STORE_KEY;
let disk; try { disk = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
disk = disk || {files: window.DEMO_FILES(), tables: window.DEMO_TABLES(), pictures: {}};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(disk)); } catch (e) {} };
const key = n => n.toLowerCase().replaceAll('\\', '/');
window.DISK = disk; window.SAVE = save;
window.FS = {
  remove(n) { const k = key(n); let had = k in disk.files || k in disk.pictures; delete disk.files[k]; delete disk.pictures[k]; if (window.IMAGES && k in IMAGES) { had = true; delete IMAGES[k]; delete IMAGES[k + '#t']; } save(); return had; },
  exists: n => key(n) in disk.files || key(n) in (window.IMAGES || {}),
  reset(f) { if (!(key(f.name) in disk.files)) throw new Error('File not found: ' + f.name); f.pos = 0; },
  rewrite(f) { disk.files[key(f.name)] = ''; f.pos = 0; save(); },
  append(f) {},
  readln(f) { const t = disk.files[key(f.name)]; if (f.pos >= t.length) return ''; let i = t.indexOf('\r\n', f.pos); if (i < 0) i = t.length; const s = t.slice(f.pos, i); f.pos = i + 2; return s; },
  writeln(f, s) { disk.files[key(f.name)] = (disk.files[key(f.name)] || '') + s + '\r\n'; save(); },
  eof: f => f.pos >= disk.files[key(f.name)].length,
  savePicture(n, src) { disk.pictures[n] = src; save(); },
  wipe() { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }
};
})();
