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
    share: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7"/><path d="M12 3v12M7 8l5-5 5 5"/></svg>',
    cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>'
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
        '<div class="actions"><button type="button" class="btn-outline" data-action="share">' + ICON.share + 'Share</button><button type="button" class="btn-outline" data-action="ics">' + ICON.cal + 'Add to calendar</button></div>';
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
  async function share() {
    const text = planText();
    try {
      if (navigator.share) { await navigator.share({ title: 'My ' + (F.short_name || 'festival') + ' plan', text }); return; }
      await navigator.clipboard.writeText(text); toast('Plan copied — paste it anywhere');
    } catch (e) { if (e && e.name !== 'AbortError') toast('Couldn’t share from this browser'); }
  }
  function ics() {
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = (date, t) => date.replace(/-/g, '') + 'T' + pad(Math.floor(t / 60)) + pad(t % 60) + '00';
    const fold = (s) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const tz = F.timezone || 'Asia/Kolkata';
    const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BLF2026//Planner//EN', 'CALSCALE:GREGORIAN'];
    clashes().picked.forEach((s) => {
      out.push('BEGIN:VEVENT', 'UID:' + s.id + '@blf2026-planner', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        'DTSTART;TZID=' + tz + ':' + stamp(s.date, s.start), 'DTEND;TZID=' + tz + ':' + stamp(s.date, endOf(s)),
        'SUMMARY:' + fold(s.title), 'LOCATION:' + fold(VENUES[s.venue].name + ', ' + (F.location || '')),
        'DESCRIPTION:' + fold(s.all.length ? s.speakers.join(', ') + (s.moderators.length ? ' with ' + s.moderators.join(', ') : '') : ''), 'END:VEVENT');
    });
    out.push('END:VCALENDAR');
    const blob = new Blob([out.join('\r\n')], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'blf2026-my-plan.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Calendar file downloaded');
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
    else if (a === 'share') share();
    else if (a === 'ics') ics();
  });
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
