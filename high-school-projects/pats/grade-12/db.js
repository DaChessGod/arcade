// Stand-in for the Access database: tables held in memory and saved in this browser
"use strict";
(() => {
const DB = window.DB = {
  datasets: new Set(), grids: [], virtual: {}, queries: 0,
  // SELECT queries run in SQLite over a copy of the tables
  run(D) {
    const db = new window.SQLJS.Database(), dates = [];
    try {
      for (const [name, t] of Object.entries(DISK.tables)) {
        db.run(`create table "${name}" (${t.fields.map(f => `"${f}" ${(t.numbers || []).includes(f) ? 'integer' : 'text'}`).join(',')})`);
        for (const r of t.rows) db.run(`insert into "${name}" values (${t.fields.map(() => '?').join(',')})`, t.fields.map(f => r[f] ?? null));
        dates.push(...(t.dates || []));
      }
      const st = db.prepare(D.sql.items.join(' ')), fields = st.getColumnNames(), rows = [];
      while (st.step()) { const v = st.get(); rows.push(Object.fromEntries(fields.map((f, i) => [f, v[i]]))); }
      D.name = D.name || '__query' + (++DB.queries);
      DB.virtual[D.name] = {fields, rows, dates, numbers: []};
    } finally { db.close(); }
  },
  dataset(obj) { const D = {obj, name: '', rows: [], pos: 0, eof: true, bof: true, active: false, sortBy: '', filterText: '', on: false, state: '', buf: null}; DB.datasets.add(D); return D; },
  def(name) { if (DB.virtual[name]) return DB.virtual[name]; const t = Object.keys(DISK.tables).find(k => k.toLowerCase() === name.toLowerCase()); if (!t) throw new Error('No such table: ' + name); return DISK.tables[t]; },
  col(D, n) { const c = DB.def(D.name).fields.find(f => f.toLowerCase() === n.toLowerCase()); if (!c) throw new Error("Field '" + n + "' not found"); return c; },
  check(D, n) { DB.col(D, n); },
  table(D, name) { D.name = name; },
  setActive(D, v) { if (v && D.sql) DB.run(D); D.active = v; D.state = ''; D.buf = null; if (v) { DB.build(D); DB.go(D, 0, true); } else { D.rows = []; D.eof = D.bof = true; D.sortBy = ''; } DB.draw(D); },
  build(D) {
    let rows = DB.def(D.name).rows.slice();
    if (D.on && D.filterText) { const test = DB.where(D, D.filterText); rows = rows.filter(test); }
    if (D.sortBy) { const by = D.sortBy.split(',').map(x => { const [n, dir] = x.trim().split(/\s+/); return [DB.col(D, n), /desc/i.test(dir || '') ? -1 : 1]; });
      rows.sort((a, b) => { for (const [c, s] of by) { const r = DB.cmp(a[c], b[c]); if (r) return r * s; } return 0; }); }
    D.rows = rows;
  },
  cmp(a, b) { if (a === b) return 0; if (a === null) return -1; if (b === null) return 1; if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b), 'en', {sensitivity: 'base'}); },
  // simple "Field = 'value' AND ..." filters
  where(D, text) {
    const parts = text.split(/\s+and\s+/i).map(p => { const m = p.trim().replace(/^\(+|\)+$/g, '').trim().match(/^\[?([^\]=<>]+?)\]?\s*(=|<>|<=|>=|<|>|\slike\s)\s*(.+)$/i); if (!m) throw new Error('Cannot filter on: ' + p);
      const op = m[2].trim().toLowerCase(); let v = m[3].trim(); v = /^['"#]/.test(v) ? v.slice(1, -1).replaceAll("''", "'") : op === 'like' ? v : /^(true|false)$/i.test(v) ? /true/i.test(v) : Number(v);
      return [DB.col(D, m[1].trim()), op, v]; });
    return row => parts.every(([c, op, v]) => { const x = row[c];
      if (op === 'like') return new RegExp('^' + String(v).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*') + '$', 'i').test(x ?? '');
      const r = typeof v === 'string' ? DB.cmp(x === null ? null : String(x), v) : DB.cmp(x === null ? null : Number(x), Number(v));
      return op === '=' ? r === 0 : op === '<>' ? r !== 0 : op === '<' ? r < 0 : op === '>' ? r > 0 : op === '<=' ? r <= 0 : r >= 0; });
  },
  go(D, i, fresh) { const n = D.rows.length; D.pos = Math.max(0, Math.min(n - 1, i)); D.eof = n === 0 || i >= n; D.bof = n === 0 || i < 0 || !!fresh; },
  need(D) { if (!D.active) throw new Error('Cannot perform this operation on a closed dataset'); },
  leave(D) { if (D.state === 'insert' && Object.values(D.buf).every(v => v === null)) return DB.cancel(D); if (D.state) DB.post(D); },
  move(D, how) { DB.need(D); DB.leave(D); if (how === 'first') DB.go(D, 0, true); else if (how === 'last') { DB.go(D, D.rows.length - 1); D.eof = true; } else DB.go(D, D.pos + (how === 'next' ? 1 : -1)); DB.draw(D); },
  moveBy(D, n) { DB.leave(D); const a = D.pos; DB.go(D, D.pos + n); DB.draw(D); return D.pos - a; },
  seek(D, i) { DB.leave(D); DB.go(D, i); DB.draw(D); },
  count: D => D.rows.length,
  cur(D) { DB.need(D); if (D.buf) return D.buf; const r = D.rows[D.pos]; return r || null; },
  get(D, n) { const c = DB.col(D, n), r = DB.cur(D); return r ? r[c] ?? null : null; },
  asString(D, n) { const v = DB.get(D, n), c = DB.col(D, n); if (v === null) return ''; return (DB.def(D.name).dates || []).includes(c) ? VCL.dstr(v) : String(v); },
  put(D, n, v) {
    const c = DB.col(D, n), t = DB.def(D.name);
    if (!D.state) throw new Error('Dataset not in edit or insert mode');
    if ((t.dates || []).includes(c) && typeof v === 'string') v = VCL.sdate(v);
    else if ((t.numbers || []).includes(c) && v !== null) v = VCL.num(v);
    D.buf[c] = v;
  },
  edit(D) { DB.need(D); if (!D.rows.length) return DB.append(D); if (D.state) return; D.state = 'edit'; D.buf = {...D.rows[D.pos]}; },
  append(D) {
    DB.need(D); DB.leave(D); const t = DB.def(D.name);
    D.buf = Object.fromEntries(t.fields.map(f => [f, null])); D.state = 'insert';
  },
  post(D) {
    if (!D.state) throw new Error('Dataset not in edit or insert mode');
    const t = DB.def(D.name); let row;
    if (D.state === 'insert') { row = D.buf; if (t.auto) row[t.auto] = t.rows.reduce((m, r) => Math.max(m, r[t.auto]), 0) + 1; t.rows.push(row); }
    else { row = D.rows[D.pos]; Object.assign(row, D.buf); }
    D.state = ''; D.buf = null; SAVE(); DB.build(D);
    const i = D.rows.indexOf(row); if (i >= 0) DB.go(D, i); DB.draw(D);
  },
  cancel(D) { D.state = ''; D.buf = null; },
  remove(D) { DB.need(D); if (D.state === 'insert') return DB.cancel(D); const t = DB.def(D.name), row = D.rows[D.pos]; if (!row) return; t.rows.splice(t.rows.indexOf(row), 1); D.state = ''; D.buf = null; SAVE(); DB.build(D); DB.go(D, D.pos); DB.draw(D); },
  refresh(D) { if (!D.active) return; const row = D.rows[D.pos]; DB.build(D); const i = D.rows.indexOf(row); DB.go(D, Math.max(0, i)); DB.draw(D); },
  sort(D, v) { D.sortBy = v.trim(); if (D.active) { DB.build(D); DB.go(D, 0, true); DB.draw(D); } },
  filter(D, v) { D.filterText = v; if (D.active && D.on) { DB.build(D); DB.go(D, 0, true); DB.draw(D); } },
  filtered(D, v) { D.on = v; if (D.active) { DB.build(D); DB.go(D, 0, true); DB.draw(D); } },
  locate(D, fields, value, ci, partial) {
    DB.need(D); const c = DB.col(D, fields), norm = x => ci ? String(x ?? '').toLowerCase() : String(x ?? ''), want = norm(value);
    const i = D.rows.findIndex(r => partial ? norm(r[c]).startsWith(want) : norm(r[c]) === want);
    if (i < 0) return false; DB.go(D, i); DB.draw(D); return true;
  },
  grid(H, D) { DB.grids.push({H, D}); DB.draw(D); },
  draw(D) {
    for (const g of DB.grids) if (g.D === D) {
      const e = g.H.el; e.textContent = ''; if (!D.active) continue;
      const t = DB.def(D.name), table = e.appendChild(document.createElement('table')), head = table.insertRow();
      head.appendChild(document.createElement('th'));
      for (const f of t.fields) head.appendChild(document.createElement('th')).textContent = f;
      D.rows.forEach((r, i) => { const tr = table.insertRow(); if (i === D.pos) tr.className = 'cur'; tr.insertCell().textContent = i === D.pos ? '▶' : '';
        for (const f of t.fields) tr.insertCell().textContent = r[f] === null ? '' : (t.dates || []).includes(f) ? VCL.dstr(r[f]) : r[f];
        tr.onclick = () => DB.seek(D, i); });
      const c = table.querySelector('tr.cur'); if (c) { const y = c.offsetTop; if (y < e.scrollTop + c.offsetHeight) e.scrollTop = y - c.offsetHeight; else if (y + c.offsetHeight > e.scrollTop + e.clientHeight) e.scrollTop = y + c.offsetHeight - e.clientHeight; }
    }
  }
};
})();
