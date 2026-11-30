/* BLF 2026 — Build your festival
 * Everything on screen comes from the CSV files in /data.
 * Shortlisted sessions are saved in this browser (localStorage), keyed by session id.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'blf2026.hearts.v1';
  const DEFAULT_DURATION = 30; // used only when a session has no end time
  const $view = document.getElementById('view');
  const $toast = document.getElementById('toast');
  const $badge = document.getElementById('plan-badge');

  const ICON = {
    heart: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.1 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B5F66" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    warn: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/></svg>',
    chevron: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8E95" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    share: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7"/><path d="M12 3v12M7 8l5-5 5 5"/></svg>'
  };

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') inQuotes = false;
        else field += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some((v) => v.trim() !== '')) rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.some((v) => v.trim() !== '')) rows.push(row);
    const head = rows.shift().map((h) => h.trim());
    return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }
  const fetchCSV = (path) => fetch(path, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(path + ' → HTTP ' + r.status);
    return r.text();
  }).then(parseCSV);

  // ---------- helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toMin = (hhmm) => { if (!hhmm) return null; const m = hhmm.match(/^(\d{1,2}):(\d{2})$/); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const list = (s) => (s ? s.split(';').map((x) => x.trim()).filter(Boolean) : []);
  function clock(t) { let h = Math.floor(t / 60); const m = t % 60; const ap = h >= 12 ? 'pm' : 'am'; if (h > 12) h -= 12; if (h === 0) h = 12; return { c: h + ':' + String(m).padStart(2, '0'), ap }; }
  const fmt = (t) => { const k = clock(t); return k.c + ' ' + k.ap; };
  const endOf = (s) => (s.end != null ? s.end : s.start + DEFAULT_DURATION);
  function range(s) {
    const a = clock(s.start);
    if (s.end == null) return a.c + ' ' + a.ap + ' onwards';
    const b = clock(s.end);
    return a.c + (a.ap === b.ap ? '' : ' ' + a.ap) + '–' + b.c + ' ' + b.ap;
  }
  function mins(m) { return m >= 60 ? Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; }
  const dur = (s) => (s.end == null ? 'open-ended' : mins(s.end - s.start));
  function initials(n) { const w = n.replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/); return ((w[0] || '')[0] || '').toUpperCase() + (w.length > 1 ? (w[w.length - 1][0] || '').toUpperCase() : ''); }
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));

  // ---------- data ----------
  let F = {}, VENUES = {}, VENUE_ORDER = [], DAYS = [], SESSIONS = [], BY_ID = {}, PEOPLE = [];
  const KIND = { performance: 'Performance', prize: 'Book prize', tbc: 'To be announced' };

  function build(festival, venues, schedule) {
    festival.forEach((r) => { F[r.key] = r.value; });
    venues.forEach((v) => { VENUES[v.code] = v; VENUE_ORDER.push(v.code); });
    const dates = [...new Set(schedule.map((r) => r.date))].sort();
    DAYS = dates.map((d, i) => {
      const dt = new Date(d + 'T12:00:00');
      return {
        n: i + 1, date: d,
        short: dt.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + dt.getDate(),
        long: dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
      };
    });
    SESSIONS = schedule.map((r) => {
      const speakers = list(r.speakers), moderators = list(r.moderators);
      const all = speakers.concat(moderators);
      return {
        id: r.id, date: r.date, day: dates.indexOf(r.date) + 1,
        start: toMin(r.start), end: toMin(r.end), venue: r.venue,
        title: r.title, speakers, moderators, all,
        type: (r.type || 'talk').toLowerCase(), note: r.notes || '',
        search: (r.title + ' ' + all.join(' ') + ' ' + (r.notes || '')).toLowerCase()
      };
    }).filter((s) => s.start != null && VENUES[s.venue])
      .sort((a, b) => a.day - b.day || a.start - b.start || VENUE_ORDER.indexOf(a.venue) - VENUE_ORDER.indexOf(b.venue));
    SESSIONS.forEach((s) => { BY_ID[s.id] = s; });
    const map = {};
    SESSIONS.forEach((s) => s.all.forEach((n) => { (map[n] = map[n] || { name: n, ids: [], days: new Set() }).ids.push(s.id); map[n].days.add(s.day); }));
    PEOPLE = Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
  }

  // ---------- state ----------
  const state = { tab: 'programme', day: 1, venue: 'all', q: '', pq: '', person: null, hearts: loadHearts() };
  function loadHearts() { try { return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')); } catch (e) { return new Set(); } }
  function saveHearts() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.hearts])); } catch (e) { /* private mode */ } }

  function clashes() {
    const picked = SESSIONS.filter((s) => state.hearts.has(s.id));
    const map = {}; let pairs = 0;
    picked.forEach((a) => {
      const o = picked.filter((b) => b.id !== a.id && b.day === a.day && a.start < endOf(b) && b.start < endOf(a));
      if (o.length) { map[a.id] = o; pairs += o.length; }
    });
    return { picked, map, pairs: pairs / 2 };
  }
  function clashText(s, map) {
    const o = map[s.id]; if (!o) return '';
    const b = o[0];
    const m = Math.min(endOf(s), endOf(b)) - Math.max(s.start, b.start);
    return 'Overlaps ' + m + ' min with “' + b.title + '” (' + range(b) + ', ' + VENUES[b.venue].name + ')' + (o.length > 1 ? ' +' + (o.length - 1) + ' more' : '');
  }

  // ---------- render pieces ----------
  const venueTag = (code) => { const v = VENUES[code]; return '<span class="venue" style="background:' + esc(v.color) + ';color:' + esc(v.text_color) + '">' + esc(v.name) + '</span>'; };
  const warn = (text) => (text ? '<div class="warn">' + ICON.warn + '<span>' + esc(text) + '</span></div>' : '');
  const clockCell = (t) => { const k = clock(t); return '<div class="clock"><b>' + k.c + '</b><small>' + k.ap + '</small></div>'; };

  function peopleLine(s) {
    if (!s.all.length) return '';
    const btn = (n) => '<button type="button" class="name' + (n === state.person ? ' is-active' : '') + '" data-action="person" data-name="' + esc(n) + '">' + esc(n) + '</button>';
    let html = s.speakers.map(btn).join(', ');
    if (s.moderators.length) html += (s.speakers.length ? ' with ' : 'With ') + s.moderators.map(btn).join(', ');
    return '<p class="people">' + html + '</p>';
  }

  function card(s, cl) {
    const on = state.hearts.has(s.id);
    const clash = on && cl.map[s.id];
    const cls = clash ? ' is-clash' : on ? ' is-picked' : '';
    const heart = s.type === 'tbc' ? '' :
      '<button type="button" class="heart" data-action="heart" data-id="' + esc(s.id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Remove from my plan: ' : 'Add to my plan: ') + esc(s.title) + '">' + ICON.heart + '</button>';
    return '<article class="card' + cls + '"><div class="card-main">' +
      '<div class="card-meta">' + venueTag(s.venue) + '<span class="meta-text">till ' + (s.end != null ? fmt(s.end) : 'late') + ' · ' + dur(s) + '</span>' +
      (KIND[s.type] ? '<span class="kind">' + KIND[s.type] + '</span>' : '') + '</div>' +
      '<h3 class="card-title">' + esc(s.title) + '</h3>' + peopleLine(s) +
      (s.note ? '<span class="note">' + esc(s.note) + '</span>' : '') +
      (clash ? warn(clashText(s, cl.map)) : '') +
      '</div>' + heart + '</article>';
  }

  function searchBox(name, value, placeholder, label) {
    return '<label class="search">' + ICON.search + '<span class="sr-only">' + label + '</span>' +
      '<input type="search" data-input="' + name + '" value="' + esc(value) + '" placeholder="' + placeholder + '" autocomplete="off"></label>';
  }

  // ---------- views ----------
  function programme() {
    const cl = clashes();
    const q = state.q.trim().toLowerCase();
    const base = SESSIONS.filter((s) => !q || s.search.includes(q));
    const scoped = base.filter((s) => (state.person ? s.all.includes(state.person) : s.day === state.day));
    const rows = scoped.filter((s) => state.venue === 'all' || s.venue === state.venue);

    let head = '<header class="head"><div class="head-titles"><span class="eyebrow">' + esc(F.name || '') + '</span><h1 class="title">Build your festival</h1></div>';
    if (state.person) {
      head += '<div class="person-banner"><span class="avatar">' + esc(initials(state.person)) + '</span><div class="person-banner-text"><small>All sessions featuring</small><strong>' + esc(state.person) + '</strong></div>' +
        '<button type="button" class="icon-btn" data-action="clear-person" aria-label="Clear person filter">' + ICON.close + '</button></div>';
    } else {
      head += '<div class="days" role="tablist" aria-label="Festival day">' + DAYS.map((d) => {
        const n = base.filter((s) => s.day === d.n && (state.venue === 'all' || s.venue === state.venue)).length;
        const mine = cl.picked.filter((s) => s.day === d.n).length;
        return '<button type="button" role="tab" class="day" data-action="day" data-day="' + d.n + '" aria-selected="' + (d.n === state.day) + '"><span class="day-label">' + esc(d.short) + '</span><span class="day-sub">' + n + ' sessions' + (mine ? ' · ♥ ' + mine : '') + '</span></button>';
      }).join('') + '</div>';
    }
    head += searchBox('q', state.q, 'Search a person, topic or title', 'Search sessions or people');
    head += '<div class="chips">' + ['all'].concat(VENUE_ORDER).map((v) => {
      const count = scoped.filter((s) => v === 'all' || s.venue === v).length;
      const dot = v === 'all' ? '' : '<span class="chip-dot" style="background:' + esc(VENUES[v].color) + '"></span>';
      return '<button type="button" class="chip' + (count ? '' : ' is-empty') + '" data-action="venue" data-venue="' + v + '" aria-pressed="' + (state.venue === v) + '">' + dot + '<span>' + esc(v === 'all' ? 'All venues' : VENUES[v].name) + '</span><span class="chip-count">' + count + '</span></button>';
    }).join('') + '</div></header>';

    let body = '';
    if (!rows.length) {
      body = '<div class="empty">' + ICON.search.replace('18', '40').replace('18', '40') + '<h2>No sessions match</h2><p>Try another day or venue, or clear your search.</p><button type="button" class="btn-outline" data-action="reset">Reset filters</button></div>';
    } else {
      let lastKey = null, lastDay = null, open = false;
      rows.forEach((s) => {
        const key = s.day + '-' + s.start;
        if (key !== lastKey) {
          if (open) body += '</div></section>';
          if (state.person && s.day !== lastDay) body += '<h2 class="day-heading">' + esc(DAYS[s.day - 1].long) + '</h2>';
          body += '<section class="slot">' + clockCell(s.start) + '<div class="slot-items">';
          open = true; lastKey = key; lastDay = s.day;
        }
        body += card(s, cl);
      });
      if (open) body += '</div></section>';
    }

    const n = cl.picked.length;
    const bar = n ? '<button type="button" class="planbar" data-action="tab" data-tab="plan"><span class="planbar-count">' + n + '</span><span class="planbar-text"><b>' + plural(n, 'session') + ' in your plan</b><small class="' + (cl.pairs ? 'has-clash' : '') + '">' + (cl.pairs ? plural(cl.pairs, 'overlap') + ' to sort out' : 'No overlaps so far') + '</small></span><span class="planbar-cta">View plan</span>' + ICON.chevron.replace('#8A8E95', 'currentColor') + '</button>' : '';
    return head + '<main class="body" data-scroll="programme">' + body + '</main>' + bar;
  }

  function people() {
    const pq = state.pq.trim().toLowerCase();
    const rows = PEOPLE.filter((p) => !pq || p.name.toLowerCase().includes(pq));
    let head = '<header class="head"><div class="head-titles"><span class="eyebrow">' + PEOPLE.length + ' speakers, hosts &amp; performers</span><h1 class="title">Follow the people</h1><p class="lede">Pick a writer, moderator or performer to see every session they’re in.</p></div>' +
      searchBox('pq', state.pq, 'Search by name', 'Search people') + '</header>';
    let body = '', letter = null;
    rows.forEach((p) => {
      const ch = p.name[0].toUpperCase();
      const L = /[A-Z]/.test(ch) ? ch : '#';
      if (L !== letter) { if (letter !== null) body += '</div>'; body += '<h2 class="letter">' + L + '</h2><div class="group">'; letter = L; }
      const picked = p.ids.filter((id) => state.hearts.has(id)).length;
      const days = [...p.days].sort().map((d) => DAYS[d - 1].short.split(' ')[0]).join(', ');
      body += '<button type="button" class="person" data-action="person" data-name="' + esc(p.name) + '"><span class="avatar">' + esc(initials(p.name)) + '</span><span class="person-text"><b>' + esc(p.name) + '</b><small>' + plural(p.ids.length, 'session') + ' · ' + days + '</small></span>' +
        (picked ? '<span class="person-picked">' + ICON.heart.replace('width="24" height="24"', 'width="12" height="12"').replace('fill="none"', 'fill="#D2372A"') + picked + '</span>' : '') + ICON.chevron + '</button>';
    });
    if (letter !== null) body += '</div>';
    if (!rows.length) body = '<div class="empty"><h2>No one by that name</h2><p>Check the spelling or try a surname.</p></div>';
    return head + '<main class="body" data-scroll="people">' + body + '</main>';
  }

  function plan() {
    const cl = clashes();
    const n = cl.picked.length;
    const days = DAYS.map((d) => ({ d, items: cl.picked.filter((s) => s.day === d.n) })).filter((x) => x.items.length);
    let head = '<header class="head"><div class="head-row"><div class="head-titles"><span class="eyebrow">' + esc(F.location || '') + '</span><h1 class="title">My festival</h1></div></div>';
    if (n) {
      head += '<div class="stats"><div class="stat"><b>' + n + '</b><small>' + (n === 1 ? 'session' : 'sessions') + '</small></div><div class="stat"><b>' + days.length + '</b><small>' + (days.length === 1 ? 'day' : 'days') + '</small></div>' +
        '<div class="stat' + (cl.pairs ? ' is-clash' : '') + '"><b>' + cl.pairs + '</b><small>' + (cl.pairs === 1 ? 'overlap' : 'overlaps') + '</small></div></div>' +
        '<div class="actions"><button type="button" class="btn-outline" data-action="share">' + ICON.share + 'Share</button></div>';
    }
    head += '</header>';
    let body = '';
    if (!n) {
      body = '<div class="empty"><span class="empty-icon">' + ICON.heart.replace('width="24" height="24"', 'width="32" height="32"') + '</span><h2>Your plan is empty</h2><p>Tap the heart on any session and it lands here, sorted by day and time — with a heads-up when two picks overlap.</p><button type="button" class="btn" data-action="tab" data-tab="programme">Browse the programme</button></div>';
    }
    days.forEach(({ d, items }) => {
      const dc = items.filter((s) => cl.map[s.id]).length;
      body += '<div class="plan-day-head"><h2>' + esc(d.long) + '</h2><small>' + plural(items.length, 'session') + (dc ? ' · ' + dc + ' overlapping' : '') + '</small></div><ol class="timeline">';
      items.forEach((s, i) => {
        const c = !!cl.map[s.id];
        body += '<li class="tl-row">' + clockCell(s.start) +
          '<div class="rail"><i class="top' + (i ? '' : ' hide') + '"></i><span class="dot' + (c ? ' is-clash' : '') + '"></span><i class="bottom' + (i < items.length - 1 ? '' : ' hide') + '"></i></div>' +
          '<div class="tl-card"><div class="card' + (c ? ' is-clash' : '') + '"><div class="card-main"><div class="card-meta">' + venueTag(s.venue) + '<span class="meta-text">' + range(s) + ' · ' + dur(s) + '</span></div>' +
          '<span class="card-title">' + esc(s.title) + '</span>' +
          (s.all.length ? '<span class="people">' + esc(s.speakers.join(', ') + (s.moderators.length ? (s.speakers.length ? ' with ' : 'With ') + s.moderators.join(', ') : '')) + '</span>' : '') +
          (c ? warn(clashText(s, cl.map)) : '') + '</div>' +
          '<button type="button" class="heart" data-action="heart" data-id="' + esc(s.id) + '" aria-pressed="true" aria-label="Remove from my plan: ' + esc(s.title) + '">' + ICON.heart + '</button></div></div></li>';
        const next = items[i + 1];
        if (next && next.start - endOf(s) >= 15) body += '<li class="tl-row gap" aria-hidden="true"><span></span><span class="rail"><i></i></span><span>' + mins(next.start - endOf(s)) + ' free</span></li>';
      });
      body += '</ol>';
    });
    if (n) body += '<p class="fineprint">Times come from the <a href="' + esc(F.source_url || '#') + '" target="_blank" rel="noopener">official schedule</a> (last synced ' + esc(F.last_synced || '—') + '). The festival may change timings — check on the day.</p>';
    return head + '<main class="body" data-scroll="plan">' + body + '</main>';
  }

  // ---------- render loop ----------
  const scrollPos = {};
  function render(opts) {
    const keepScroll = !(opts && opts.resetScroll);
    const prev = $view.querySelector('[data-scroll]');
    if (prev) scrollPos[prev.dataset.scroll] = prev.scrollTop;
    const focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.input;
    const caret = focused ? document.activeElement.selectionStart : null;

    $view.innerHTML = state.tab === 'people' ? people() : state.tab === 'plan' ? plan() : programme();

    const sc = $view.querySelector('[data-scroll]');
    if (sc) sc.scrollTop = keepScroll ? (scrollPos[sc.dataset.scroll] || 0) : 0;
    if (focused) { const el = $view.querySelector('[data-input="' + focused + '"]'); if (el) { el.focus(); el.setSelectionRange(caret, caret); } }
    document.querySelectorAll('.tab').forEach((t) => { if (t.dataset.tab === state.tab) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
    $badge.hidden = !state.hearts.size; $badge.textContent = state.hearts.size;
  }

  let toastTimer;
  function toast(msg) { $toast.textContent = msg; $toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.hidden = true; }, 2400); }

  function planText() {
    const cl = clashes();
    const lines = ['My ' + (F.name || 'festival') + ' plan', ''];
    DAYS.forEach((d) => {
      const items = cl.picked.filter((s) => s.day === d.n);
      if (!items.length) return;
      lines.push(d.long);
      items.forEach((s) => lines.push('  ' + range(s) + ' · ' + s.title + ' — ' + VENUES[s.venue].name));
      lines.push('');
    });
    return lines.join('\n').trim();
  }
  // ---------- share as image ----------
  const HEART_PATH = 'M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.1 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z';
  const SANS = 'Inter, system-ui, -apple-system, sans-serif';
  const DISP = '"Space Grotesk", Inter, system-ui, sans-serif';

  function wrap(ctx, text, maxW, maxLines) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = '';
    const push = (l) => lines.push(l);
    words.forEach((w) => {
      const tryLine = line ? line + ' ' + w : w;
      if (ctx.measureText(tryLine).width <= maxW) { line = tryLine; return; }
      if (line) push(line);
      line = w;
      while (ctx.measureText(line).width > maxW) { // a single over-long word: break it
        let i = line.length; while (i > 1 && ctx.measureText(line.slice(0, i)).width > maxW) i--;
        push(line.slice(0, i)); line = line.slice(i);
      }
    });
    if (line) push(line);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      let last = kept[maxLines - 1] + '…';
      while (ctx.measureText(last).width > maxW && last.length > 2) last = last.slice(0, -2) + '…';
      kept[maxLines - 1] = last;
      return kept;
    }
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function heart(ctx, x, y, size, color) { ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24); ctx.fillStyle = color; ctx.fill(new Path2D(HEART_PATH)); ctx.restore(); }
  function spaced(ctx, v) { if ('letterSpacing' in ctx) ctx.letterSpacing = v; }

  // Lays out (and, if draw is true, paints) the plan card. Returns the total height.
  function paintPlan(ctx, draw) {
    const W = 1080, P = 64, TIME_W = 132, GAP = 24;
    const cl = clashes();
    const days = DAYS.map((d) => ({ d, items: cl.picked.filter((s) => s.day === d.n) })).filter((x) => x.items.length);
    const contentX = P + 32 + TIME_W + GAP, contentW = W - contentX - P - 32;
    let y = P;

    if (draw) { ctx.fillStyle = '#F5F3EE'; ctx.fillRect(0, 0, W, ctx.canvas.height); }

    // header
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 24px ' + SANS; spaced(ctx, '3px');
    if (draw) { ctx.fillStyle = '#5B5F66'; ctx.fillText((F.name || '').toUpperCase(), P, y + 24); }
    spaced(ctx, '0px');
    y += 24 + 28;
    if (draw) heart(ctx, P, y + 6, 76, '#D2372A');
    ctx.font = '700 92px ' + DISP;
    if (draw) { ctx.fillStyle = '#16181D'; ctx.fillText('My festival', P + 92, y + 76); }
    y += 76 + 30;
    const first = DAYS[0], last = DAYS[DAYS.length - 1];
    const span = first && last ? new Date(first.date + 'T12:00:00').getDate() + '–' + new Date(last.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
    ctx.font = '500 30px ' + SANS;
    if (draw) { ctx.fillStyle = '#5B5F66'; ctx.fillText([span, F.location].filter(Boolean).join(' · '), P, y + 30); }
    y += 30 + 22;
    ctx.font = '600 26px ' + SANS;
    const chips = [plural(cl.picked.length, 'session'), plural(days.length, 'day')];
    let cx = P;
    chips.forEach((t) => {
      const w = ctx.measureText(t).width + 40;
      if (draw) { roundRect(ctx, cx, y, w, 52, 26); ctx.fillStyle = '#16181D'; ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.fillText(t, cx + 20, y + 35); }
      cx += w + 12;
    });
    y += 52 + 44;

    days.forEach(({ d, items }) => {
      ctx.font = '700 40px ' + DISP;
      if (draw) { ctx.fillStyle = '#16181D'; ctx.fillText(d.long, P, y + 40); }
      y += 40 + 20;
      const cardTop = y;
      // measure rows first so the card can be drawn behind them
      const rows = items.map((s) => {
        ctx.font = '600 36px ' + SANS; const tl = wrap(ctx, s.title, contentW, 3);
        ctx.font = '400 26px ' + SANS;
        const ppl = s.all.length ? s.speakers.join(', ') + (s.moderators.length ? (s.speakers.length ? ' with ' : 'With ') + s.moderators.join(', ') : '') : '';
        const pl = ppl ? wrap(ctx, ppl, contentW, 2) : [];
        const clash = !!cl.map[s.id];
        const h = Math.max(32 + 40 + 16 + tl.length * 46 + (pl.length ? 6 + pl.length * 36 : 0) + (clash ? 12 + 34 : 0), 110) + 32;
        return { s, tl, pl, clash, h };
      });
      const cardH = rows.reduce((a, r) => a + r.h, 0);
      if (draw) {
        ctx.save(); ctx.shadowColor = 'rgba(22,24,29,0.08)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
        roundRect(ctx, P, cardTop, W - 2 * P, cardH, 28); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore();
      }
      rows.forEach((r, i) => {
        const { s } = r;
        let ry = y + 32;
        if (draw) {
          if (i) { ctx.fillStyle = '#EEEAE2'; ctx.fillRect(P + 32, y, W - 2 * P - 64, 2); }
          const k = clock(s.start);
          ctx.fillStyle = '#16181D'; ctx.font = '600 40px ' + DISP; ctx.fillText(k.c, P + 32, ry + 36);
          ctx.fillStyle = '#5B5F66'; ctx.font = '600 22px ' + SANS; ctx.fillText(k.ap.toUpperCase(), P + 32, ry + 70);
          ctx.font = '500 22px ' + SANS;
          if (s.end != null) { const e = clock(s.end); ctx.fillText('till ' + e.c + (e.ap === k.ap ? '' : ' ' + e.ap), P + 32, ry + 100); }
          else ctx.fillText('onwards', P + 32, ry + 100);
          // venue pill + duration
          const v = VENUES[s.venue];
          ctx.font = '600 22px ' + SANS;
          const pw = ctx.measureText(v.name).width + 32;
          roundRect(ctx, contentX, ry, pw, 40, 20); ctx.fillStyle = v.color; ctx.fill();
          ctx.fillStyle = v.text_color; ctx.fillText(v.name, contentX + 16, ry + 28);
          ctx.fillStyle = '#5B5F66'; ctx.font = '500 24px ' + SANS; ctx.fillText(dur(s), contentX + pw + 16, ry + 29);
        }
        ry += 40 + 16;
        ctx.font = '600 36px ' + SANS;
        r.tl.forEach((l) => { if (draw) { ctx.fillStyle = '#16181D'; ctx.fillText(l, contentX, ry + 36); } ry += 46; });
        if (r.pl.length) {
          ry += 6; ctx.font = '400 26px ' + SANS;
          r.pl.forEach((l) => { if (draw) { ctx.fillStyle = '#5B5F66'; ctx.fillText(l, contentX, ry + 27); } ry += 36; });
        }
        if (r.clash && draw) {
          ry += 12; ctx.font = '600 24px ' + SANS;
          const t = 'Overlaps with another pick';
          const tw = ctx.measureText(t).width + 28;
          roundRect(ctx, contentX, ry, tw, 34, 17); ctx.fillStyle = '#FFF6EA'; ctx.fill();
          ctx.fillStyle = '#8A4200'; ctx.fillText(t, contentX + 14, ry + 25);
        }
        y += r.h;
      });
      y += 44;
    });

    // footer
    const link = (location.host + location.pathname).replace(/index\.html$/, '').replace(/\/$/, '');
    if (draw) { ctx.fillStyle = '#D6D1C6'; ctx.fillRect(P, y, W - 2 * P, 2); }
    y += 2 + 36;
    if (draw) {
      heart(ctx, P, y - 4, 32, '#D2372A');
      ctx.fillStyle = '#16181D'; ctx.font = '600 28px ' + SANS; ctx.fillText('Build your own festival', P + 44, y + 22);
      ctx.fillStyle = '#5B5F66'; ctx.font = '500 26px ' + SANS;
      const lw = ctx.measureText(link).width; ctx.fillText(link, W - P - lw, y + 22);
    }
    y += 28 + P;
    return y;
  }

  async function makePlanImage() {
    try {
      await Promise.all(['700 92px "Space Grotesk"', '600 40px "Space Grotesk"', '400 26px Inter', '600 36px Inter', '500 26px Inter'].map((f) => document.fonts.load(f)));
    } catch (e) { /* fall back to system fonts */ }
    const measure = document.createElement('canvas').getContext('2d');
    measure.canvas.width = 1080; measure.canvas.height = 10;
    const h = Math.ceil(paintPlan(measure, false));
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = Math.max(h, 1350);
    paintPlan(canvas.getContext('2d'), true);
    return new Promise((res) => canvas.toBlob(res, 'image/png'));
  }

  let shareFile = null;
  async function openShare() {
    const sheet = document.createElement('div');
    sheet.className = 'sheet-backdrop';
    sheet.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="Share your plan"><div class="sheet-head"><b>Share your plan</b><button type="button" class="sheet-close" data-action="close-share" aria-label="Close">' + ICON.close + '</button></div>' +
      '<div class="sheet-preview"><p class="loading">Making your image…</p></div><div class="sheet-actions"></div></div>';
    document.getElementById('app').appendChild(sheet);
    sheet.addEventListener('click', (e) => { if (e.target === sheet) closeShare(); });
    const blob = await makePlanImage();
    if (!blob) { sheet.querySelector('.sheet-preview').innerHTML = '<p class="loading">Couldn’t make the image on this browser.</p>'; }
    else {
      shareFile = new File([blob], 'blf2026-my-plan.png', { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      sheet.dataset.url = url;
      sheet.querySelector('.sheet-preview').innerHTML = '<img src="' + url + '" alt="Your festival plan as an image">';
    }
    const canFiles = !!(shareFile && navigator.canShare && navigator.canShare({ files: [shareFile] }));
    sheet.querySelector('.sheet-actions').innerHTML =
      (shareFile ? '<button type="button" class="btn" data-action="' + (canFiles ? 'share-image' : 'save-image') + '">' + (canFiles ? 'Share image' : 'Save image') + '</button>' : '') +
      '<button type="button" class="btn-outline" data-action="copy-text">Copy as text</button>';
  }
  function closeShare() {
    const s = document.querySelector('.sheet-backdrop');
    if (s) { if (s.dataset.url) URL.revokeObjectURL(s.dataset.url); s.remove(); }
    shareFile = null;
  }
  async function shareImage() {
    try { await navigator.share({ files: [shareFile], title: 'My ' + (F.short_name || 'festival') + ' plan' }); closeShare(); }
    catch (e) { if (e && e.name !== 'AbortError') saveImage(); }
  }
  function saveImage() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(shareFile); a.download = shareFile.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Image saved');
  }
  async function copyText() {
    try { await navigator.clipboard.writeText(planText()); toast('Plan copied as text'); closeShare(); }
    catch (e) { toast('Couldn’t copy from this browser'); }
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action;
    if (a === 'tab') { state.tab = el.dataset.tab; render(); }
    else if (a === 'day') { state.day = +el.dataset.day; render({ resetScroll: true }); }
    else if (a === 'venue') { state.venue = el.dataset.venue; render({ resetScroll: true }); }
    else if (a === 'person') { Object.assign(state, { person: el.dataset.name, tab: 'programme', q: '', venue: 'all' }); render({ resetScroll: true }); }
    else if (a === 'clear-person') { state.person = null; render({ resetScroll: true }); }
    else if (a === 'reset') { Object.assign(state, { q: '', venue: 'all', person: null }); render({ resetScroll: true }); }
    else if (a === 'heart') { const id = el.dataset.id; if (state.hearts.has(id)) state.hearts.delete(id); else state.hearts.add(id); saveHearts(); render(); }
    else if (a === 'share') openShare();
    else if (a === 'close-share') closeShare();
    else if (a === 'share-image') shareImage();
    else if (a === 'save-image') saveImage();
    else if (a === 'copy-text') copyText();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeShare(); });
  document.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.input;
    if (!k) return;
    state[k] = e.target.value; render({ resetScroll: true });
  });

  // ---------- data checker: open the page with ?check ----------
  function checkData(festival, venues, schedule) {
    const issues = [];
    const cols = ['id', 'date', 'start', 'end', 'venue', 'title', 'speakers', 'moderators', 'type', 'notes'];
    const have = Object.keys(schedule[0] || {});
    cols.forEach((c) => { if (!have.includes(c)) issues.push('schedule.csv is missing the column “' + c + '”'); });
    const codes = new Set(venues.map((v) => v.code));
    venues.forEach((v) => ['color', 'text_color'].forEach((k) => { if (!/^#[0-9a-f]{6}$/i.test(v[k] || '')) issues.push('venues.csv ' + v.code + ': ' + k + ' should look like #1F3A5F'); }));
    const seen = {}, byVenue = {};
    schedule.forEach((r, i) => {
      const at = 'schedule.csv line ' + (i + 2) + ' (' + (r.id || 'no id') + ')';
      if (!r.id) issues.push(at + ': missing id');
      else if (seen[r.id]) issues.push(at + ': duplicate id, also on line ' + seen[r.id]);
      seen[r.id] = i + 2;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) issues.push(at + ': date should be YYYY-MM-DD');
      const s = toMin(r.start), e = toMin(r.end);
      if (s == null) issues.push(at + ': start should be 24h HH:MM, e.g. 16:30');
      if (r.end && e == null) issues.push(at + ': end should be 24h HH:MM or blank');
      if (s != null && e != null && e <= s) issues.push(at + ': end ' + r.end + ' isn’t after start ' + r.start);
      if (!codes.has(r.venue)) issues.push(at + ': venue “' + r.venue + '” isn’t in venues.csv');
      if (!r.title) issues.push(at + ': missing title');
      if (r.type && !['talk', 'performance', 'prize', 'tbc'].includes(r.type)) issues.push(at + ': type should be talk, performance, prize or tbc');
      if (/,/.test(r.speakers + r.moderators)) issues.push(at + ': separate names with “;” not “,”');
      if (s != null) (byVenue[r.date + ' ' + r.venue] = byVenue[r.date + ' ' + r.venue] || []).push({ s, e: e != null ? e : s + DEFAULT_DURATION, t: r.title });
    });
    Object.keys(byVenue).forEach((k) => {
      const xs = byVenue[k].sort((a, b) => a.s - b.s);
      for (let i = 1; i < xs.length; i++) if (xs[i].s < xs[i - 1].e) issues.push(k + ': “' + xs[i - 1].t + '” and “' + xs[i].t + '” overlap in the same venue');
    });
    return issues;
  }
  function showCheck(issues, count) {
    const box = document.createElement('div');
    box.className = 'checker';
    box.innerHTML = '<strong>' + (issues.length ? issues.length + ' data issue' + (issues.length === 1 ? '' : 's') : 'Data looks good') + '</strong> · ' + count + ' sessions' +
      (issues.length ? '<ul>' + issues.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') +
      '<button type="button" aria-label="Close data check">×</button>';
    box.querySelector('button').onclick = () => box.remove();
    document.getElementById('app').appendChild(box);
  }

  // ---------- boot ----------
  Promise.all([fetchCSV('data/festival.csv'), fetchCSV('data/venues.csv'), fetchCSV('data/schedule.csv')])
    .then(([f, v, s]) => {
      if (new URLSearchParams(location.search).has('check')) showCheck(checkData(f, v, s), s.length);
      build(f, v, s);
      // open on today's festival day if it's on, else day 1
      const today = new Date().toISOString().slice(0, 10);
      const d = DAYS.find((x) => x.date === today);
      state.day = d ? d.n : 1;
      // drop hearts for sessions that no longer exist in the CSV
      [...state.hearts].forEach((id) => { if (!BY_ID[id]) state.hearts.delete(id); });
      render();
    })
    .catch((err) => {
      $view.innerHTML = '<div class="error"><p><strong>Couldn’t load the schedule.</strong></p><p>' + esc(err.message) + '</p><p>If you opened <code>index.html</code> straight from your computer, the browser blocks the CSV files — open the GitHub Pages link instead.</p></div>';
    });
})();
