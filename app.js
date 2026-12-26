/* أجندة مسؤول التدريب — تطبيق الواجهة */
'use strict';

var API_URL = 'https://script.google.com/macros/s/AKfycbxqK9AFdkJuUswCJfgye_x2x5RBB5272sJLuMwjtYoffVUEWjmrI8Wb2T-Mm36AyIQCVw/exec';
var LS_PIN = 'agenda_pin';
var LS_TOKEN = 'agenda_token';
var TOKEN = '';
var GOOGLE_CLIENT_ID = '999746223757-rjov6e792t53ucabkkps0aevtgopcmd8.apps.googleusercontent.com';
var LS_MODE = 'agenda_mode2';

var PIN = '';
var MODE = 'post';
var DB = { courses: [], trainees: [], nominations: [], tasks: [], visits: [], reports: [], alerts: [], settings: {}, dashboard: {}, today: '' };
var VIEW = 'dash';
var CAL = { mode: 'month', cursor: new Date(), selected: null };

/* ============ أدوات ============ */
function $(id) { return document.getElementById(id); }
function openPrintWindow(html) {
  var w = null;
  try { w = window.open('', '_blank'); } catch (e) { w = null; }
  if (!w || !w.document) return false;
  try { w.document.write(html); w.document.close(); return true; } catch (e2) { return false; }
}

function addHtml(container, html) {
  var t = document.createElement('div');
  t.innerHTML = html;
  while (t.firstChild) container.appendChild(t.firstChild);
  return container;
}

function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function toast(msg, isErr) {
  var t = $('toast'); t.textContent = msg; t.className = 'on' + (isErr ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(function () { t.className = ''; }, 2800);
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseD(s) { if (!s) return null; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; return new Date(+m[1], +m[2] - 1, +m[3]); }
var AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var AR_DAYS = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
function fmtDate(s) {
  var d = parseD(s); if (!d) return s || '—';
  return d.getDate() + ' ' + AR_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}
function fmtShort(s) { var d = parseD(s); if (!d) return s || ''; return d.getDate() + ' ' + AR_MONTHS[d.getMonth()]; }
function daysUntil(s) {
  var d = parseD(s); if (!d) return null;
  var t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 86400000);
}
function relDay(s) {
  var n = daysUntil(s);
  if (n === null) return '';
  if (n === 0) return 'اليوم';
  if (n === 1) return 'غدًا';
  if (n === -1) return 'أمس';
  if (n > 0) return 'بعد ' + n + ' يوم';
  return 'متأخر ' + Math.abs(n) + ' يوم';
}
function todayStr() { return iso(new Date()); }

/* ============ الاتصال ============ */
function jsonpCall(params) {
  return new Promise(function (resolve, reject) {
    var cb = 'agcb' + Date.now() + Math.floor(Math.random() * 9999);
    var qs = [];
    for (var k in params) { if (params[k] !== undefined && params[k] !== null) qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k])); }
    qs.push('callback=' + cb);
    var url = API_URL + '?' + qs.join('&');
    var s = document.createElement('script');
    var done = false;
    var timer = setTimeout(function () { if (done) return; done = true; cleanup(); reject(new Error('انتهت مهلة الاتصال')); }, 30000);
    function cleanup() { clearTimeout(timer); try { delete window[cb]; } catch (e) { window[cb] = undefined; } if (s.parentNode) s.parentNode.removeChild(s); }
    window[cb] = function (data) { if (done) return; done = true; cleanup(); resolve(data); };
    s.onerror = function () { if (done) return; done = true; cleanup(); reject(new Error('فشل الاتصال بالخادم')); };
    s.src = url;
    document.body.appendChild(s);
  });
}

function postCall(params) {
  var fd = new FormData();
  for (var k in params) { if (params[k] !== undefined && params[k] !== null) fd.append(k, typeof params[k] === 'object' ? JSON.stringify(params[k]) : params[k]); }
  return fetch(API_URL, { method: 'POST', body: fd, redirect: 'follow' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
}

function call(action, data) {
  var params = { action: action, t: TOKEN, pin: PIN, _t: String(Date.now()) + Math.floor(Math.random() * 1000) };
  if (data) { for (var k in data) params[k] = (typeof data[k] === 'object' && data[k] !== null) ? JSON.stringify(data[k]) : data[k]; }
  if (MODE === 'jsonp') return jsonpCall(params);
  return postCall(params).catch(function () {
    return postCall(params).catch(function () { return jsonpCall(params); });
  });
}

/* ============ نافذة ============ */
function modal(title, contentHtml, buttons) {
  closeModal();
  var wrap = el('div', 'modal-wrap');
  var m = el('div', 'modal');
  var head = el('header');
  head.appendChild(el('h3', null, esc(title)));
  var x = el('button', 'icon-btn', '✕');
  x.style.background = '#eef3f6'; x.style.color = '#68808f';
  x.onclick = closeModal;
  head.appendChild(x);
  var content = el('div', 'content', contentHtml);
  m.appendChild(head); m.appendChild(content);
  if (buttons && buttons.length) {
    var foot = el('footer');
    buttons.forEach(function (b) {
      var btn = el('button', 'btn ' + (b.cls || ''), b.label);
      btn.onclick = function () { b.onClick(content, btn); };
      foot.appendChild(btn);
    });
    m.appendChild(foot);
  }
  wrap.appendChild(m);
  wrap.onclick = function (e) { if (e.target === wrap) closeModal(); };
  $('modalRoot').appendChild(wrap);
  return content;
}
function closeModal() { $('modalRoot').innerHTML = ''; }
function val(scope, name) { var e = scope.querySelector('[name="' + name + '"]'); return e ? e.value.trim() : ''; }
function setVal(scope, name, v) { var e = scope.querySelector('[name="' + name + '"]'); if (e) e.value = v === undefined || v === null ? '' : v; }

/* ============ تسجيل الدخول ============ */
function showLogin(msg) {
  $('login').classList.remove('hide');
  $('app').classList.add('hide');
  if (msg) $('loginErr').textContent = msg;
}
function doLogin() {
  var pin = $('pinInput').value.trim();
  if (!pin) { $('loginErr').textContent = 'أدخل رمز الدخول'; return; }
  $('loginBtn').disabled = true;
  $('loginErr').textContent = '';
  PIN = pin;
  call('login').then(function (r) {
    $('loginBtn').disabled = false;
    if (!r || !r.ok) { PIN = ''; $('loginErr').textContent = (r && r.error) || 'تعذر الدخول'; return; }
    try { localStorage.setItem(LS_PIN, pin); } catch (e) {}
    $('login').classList.add('hide');
    $('app').classList.remove('hide');
    loadAll();
    try { maybeAutoBackup(); } catch (e) {}
  }).catch(function (e) {
    $('loginBtn').disabled = false;
    PIN = '';
    $('loginErr').textContent = 'تعذر الاتصال: ' + e.message;
  });
}

/* ============ تحميل ============ */
function loadAll(silent) {
  if (!silent) { $('view').innerHTML = '<div class="empty"><span class="e">⏳</span>جارٍ التحميل…</div>'; }
  return call('bootstrap').then(function (r) {
    if (!r || !r.ok) {
      if (r && r.authFailed) { try { localStorage.removeItem(LS_PIN); } catch (e) {} PIN = ''; showLogin(r.error); return; }
      toast((r && r.error) || 'خطأ في التحميل', true); return;
    }
    DB = r;
    DB.today = r.today || todayStr();
    if (!window.LOOKUPS) {
      call('lookups').then(function (l) { if (l && l.ok) window.LOOKUPS = l; }).catch(function () {});
    }
    var unread = (DB.alerts || []).filter(function (a) { return a.status === 'new'; }).length;
    $('alertDot').classList.toggle('hide', unread === 0);
    render();
  }).catch(function (e) { toast('تعذر التحميل: ' + e.message, true); });
}

function render() {
  var v = $('view');
  v.innerHTML = '';
  if (VIEW === 'dash') v.appendChild(viewDash());
  else if (VIEW === 'cal') v.appendChild(viewCal());
  else if (VIEW === 'courses') v.appendChild(viewCourses());
  else if (VIEW === 'trainees') v.appendChild(viewTrainees());
  else if (VIEW === 'tasks') v.appendChild(viewTasks());
  else if (VIEW === 'visits') v.appendChild(viewVisits());
  else if (VIEW === 'reports') v.appendChild(viewReports());
  else if (VIEW === 'alerts') v.appendChild(viewAlerts());
  else if (VIEW === 'settings') v.appendChild(viewSettings());
  else if (VIEW === 'more') v.appendChild(viewMore());
  else if (VIEW === 'search') v.appendChild(viewSearch());
  else if (VIEW === 'sheet') v.appendChild(viewSheet());
  else if (VIEW === 'followup') v.appendChild(viewFollowup());
  else if (VIEW === 'annual') v.appendChild(viewAnnual());
  else if (VIEW === 'docs') v.appendChild(viewDocs());
  else if (VIEW === 'plan2027') v.appendChild(viewPlan2027());
  window.scrollTo(0, 0);
  document.querySelectorAll('#nav button').forEach(function (b) {
    var target = b.getAttribute('data-view');
    var on = (target === VIEW) || (target === 'more' && ['trainees', 'visits', 'reports', 'alerts', 'settings', 'search', 'sheet', 'followup', 'annual', 'docs', 'plan2027'].indexOf(VIEW) >= 0);
    b.classList.toggle('on', on);
  });
}
function go(view) { VIEW = view; render(); }

/* ============ لوحة التحكم ============ */
function viewDash() {
  var d = DB.dashboard || {};
  var box = el('div');
  var today = parseD(DB.today) || new Date();
  var logoutBar = el('div', 'card tight');
  logoutBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;flex-wrap:wrap';
  logoutBar.innerHTML = '<div style="font-size:11.5px;color:var(--muted);line-height:1.6">إدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح</div>';
  var logoutBtn = el('button', 'btn ghost sm', '🚪 تسجيل الخروج');
  logoutBtn.style.cssText = 'white-space:nowrap';
  logoutBtn.onclick = function () { doLogout(); };
  logoutBar.appendChild(logoutBtn);
  box.appendChild(logoutBar);

  var head = el('div', 'card');
  head.innerHTML = '<div style="display:flex;align-items:center;gap:10px">' +
    '<div style="width:46px;height:46px;border-radius:13px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:22px">📅</div>' +
    '<div><div style="font-size:13px;color:var(--muted)">' + AR_DAYS[today.getDay()] + '</div>' +
    '<div style="font-size:17px;font-weight:800;color:var(--navy)">' + fmtDate(DB.today) + '</div></div></div>';
  box.appendChild(head);

  var stats = el('div', 'stats');
  stats.appendChild(statCard(d.upcomingCount || 0, 'دورات قادمة', 'navy', function () { go('courses'); }));
  stats.appendChild(statCard(d.traineeCount || 0, 'متدربون مسجلون', '', function () { go('trainees'); }));
  stats.appendChild(statCard(d.openTaskCount || 0, 'مهام مفتوحة', '', function () { go('tasks'); }));
  stats.appendChild(statCard(d.overdueTaskCount || 0, 'مهام متأخرة', 'bad', function () { go('tasks'); }));
  box.appendChild(stats);

  if (d.nearest) {
    var n = d.nearest;
    var nc = el('div', 'card');
    nc.style.borderRight = '4px solid var(--teal)';
    nc.innerHTML = '<div style="font-size:11.5px;color:var(--teal-2);font-weight:700;margin-bottom:3px">أقرب موعد تدريب</div>' +
      '<div style="font-size:15.5px;font-weight:800;color:var(--navy)">' + esc(n.name) + '</div>' +
      '<div style="font-size:12.5px;color:var(--muted);margin-top:3px">' + fmtDate(n.startDate) + ' · ' + relDay(n.startDate) +
      (n.place ? ' · ' + esc(n.place) : '') + '</div>';
    nc.classList.add('clickable');
    nc.onclick = function () { openCourse(n.id); };
    box.appendChild(nc);
  }

  if (d.overdueTaskCount) {
    var ot = el('div', 'card');
    ot.appendChild(secTitle('مهام متأخرة', d.overdueTaskCount));
    (d.overdueTasks || []).forEach(function (t) { ot.appendChild(taskItem(t)); });
    box.appendChild(ot);
  }

  if ((d.upcoming || []).length) {
    var up = el('div', 'card');
    up.appendChild(secTitle('الدورات القادمة', d.upcomingCount));
    d.upcoming.forEach(function (c) {
      up.appendChild(el('div', 'item clickable', '<div class="body"><div class="t">' + esc(c.name) + '</div>' +
        '<div class="s">' + fmtDate(c.startDate) + ' · ' + relDay(c.startDate) + '</div>' +
        '<div class="meta">' + esc(c.place || '—') + ' · ' + statusBadge(c.status) + '</div></div>'));
      up.lastChild.onclick = function () { openCourse(c.id); };
    });
    box.appendChild(up);
  }

  if ((d.pendingReports || []).length) {
    var pr = el('div', 'card');
    pr.appendChild(secTitle('تقارير مطلوب إعدادها', d.pendingReportCount));
    d.pendingReports.forEach(function (r) {
      pr.appendChild(el('div', 'item clickable', '<div class="body"><div class="t">' + esc(r.title) + '</div>' +
        '<div class="s">' + (r.dueDate ? fmtDate(r.dueDate) + ' · ' + relDay(r.dueDate) : 'بدون موعد') + '</div></div>' +
        '<span class="badge b-warn">' + esc(r.status || 'مطلوب') + '</span>'));
      pr.lastChild.onclick = function () { openReport(r.id); };
    });
    box.appendChild(pr);
  }

  if ((d.visitsSoon || []).length) {
    var vs = el('div', 'card');
    vs.appendChild(secTitle('زيارات خلال ٧ أيام', d.visitsSoon.length));
    d.visitsSoon.forEach(function (v) {
      vs.appendChild(el('div', 'item clickable', '<div class="body"><div class="t">' + esc(v.facility) + '</div>' +
        '<div class="s">' + fmtDate(v.visitDate) + ' · ' + relDay(v.visitDate) + '</div></div>'));
      vs.lastChild.onclick = function () { openVisit(v.id); };
    });
    box.appendChild(vs);
  }

  var al = el('div', 'card');
  al.appendChild(secTitle('تنبيهات المواعيد القادمة', d.unreadAlerts));
  var unread = (DB.alerts || []).filter(function (a) { return a.status === 'new'; }).slice(0, 5);
  if (!unread.length) al.appendChild(el('div', 'empty', '<span class="e">🔔</span>لا توجد تنبيهات جديدة'));
  unread.forEach(function (a) { al.appendChild(alertItem(a)); });
  if ((DB.alerts || []).filter(function (a) { return a.status === 'new'; }).length > 5) {
    var more = el('button', 'btn ghost sm block', 'كل التنبيهات');
    more.onclick = function () { go('alerts'); };
    al.appendChild(more);
  }
  box.appendChild(al);
  return box;
}

function statCard(n, label, cls, onClick) {
  var c = el('div', 'stat ' + (cls || ''), '<div class="n">' + n + '</div><div class="l">' + esc(label) + '</div>');
  if (onClick) c.onclick = onClick;
  return c;
}
function secTitle(t, count) {
  var d = el('div', 'sec-title');
  d.innerHTML = '<h2>' + esc(t) + '</h2>' + (count !== undefined && count !== null ? '<span class="count">' + count + '</span>' : '');
  return d;
}
function statusBadge(s) {
  var map = {
    'مخطط': 'b-navy', 'جارٍ التحضير': 'b-warn', 'تم التنفيذ': 'b-ok', 'مؤجل': 'b-warn', 'ملغى': 'b-gray',
    'مرشح': 'b-navy', 'تم تأكيد الترشيح': 'b-teal', 'حضر': 'b-ok', 'لم يحضر': 'b-bad', 'اعتذر': 'b-gray',
    'لم تبدأ': 'b-gray', 'قيد التنفيذ': 'b-warn', 'مكتملة': 'b-ok', 'متأخرة': 'b-bad',
    'مطلوب': 'b-warn', 'جارٍ الإعداد': 'b-teal', 'تم': 'b-ok',
    'عاجل': 'b-bad', 'متوسط': 'b-warn', 'عادي': 'b-navy'
  };
  return '<span class="badge ' + (map[s] || 'b-gray') + '">' + esc(s || '—') + '</span>';
}
function taskItem(t) {
  var n = daysUntil(t.dueDate);
  var late = n !== null && n < 0 && t.status !== 'مكتملة';
  var it = el('div', 'item clickable');
  it.innerHTML = '<div class="body"><div class="t">' + esc(t.title) + '</div>' +
    '<div class="s">' + (t.dueDate ? fmtDate(t.dueDate) + ' · ' + relDay(t.dueDate) : 'بدون موعد') + '</div>' +
    '<div class="meta">' + statusBadge(t.priority) + ' ' + statusBadge(t.status) + '</div></div>';
  if (late) it.style.borderRight = '3px solid var(--danger)';
  it.onclick = function () { openTask(t.id); };
  return it;
}
function alertItem(a) {
  var over = /overdue|متأخر/.test(a.kind + ' ' + a.title);
  var it = el('div', 'alert-item' + (a.status === 'new' ? ' new' : '') + (over ? ' overdue' : ''));
  var icon = over ? '⚠️' : (/course/.test(a.kind) ? '🎓' : (/visit/.test(a.kind) ? '🏥' : (/report/.test(a.kind) ? '📄' : '🔔')));
  it.innerHTML = '<div class="ic">' + icon + '</div><div class="b"><div class="t">' + esc(a.title) + '</div>' +
    '<div class="d">' + esc(a.body) + '</div></div>';
  return it;
}

/* ============ الأجندة ============ */
function coursesOn(dateStr) {
  return (DB.courses || []).filter(function (c) {
    if (c.status === 'ملغى') return false;
    var s = c.startDate, e = c.endDate || c.startDate;
    return dateStr >= s && dateStr <= e;
  });
}
function viewCal() {
  var box = el('div');
  var seg = el('div', 'seg');
  [['month', 'شهري'], ['week', 'أسبوعي'], ['day', 'يومي'], ['year', 'سنوي']].forEach(function (m) {
    var b = el('button', CAL.mode === m[0] ? 'on' : '', m[1]);
    b.onclick = function () { CAL.mode = m[0]; render(); };
    seg.appendChild(b);
  });
  box.appendChild(seg);

  var head = el('div', 'cal-head');
  var prev = el('button', 'btn gray sm', '›');
  var next = el('button', 'btn gray sm', '‹');
  var lbl = el('div', 'lbl');
  var c = CAL.cursor;
  if (CAL.mode === 'month') lbl.textContent = AR_MONTHS[c.getMonth()] + ' ' + c.getFullYear();
  else if (CAL.mode === 'year') lbl.textContent = String(c.getFullYear());
  else if (CAL.mode === 'week') {
    var st = startOfWeek(c);
    lbl.textContent = fmtShort(iso(st)) + ' — ' + fmtShort(iso(new Date(st.getTime() + 6 * 86400000)));
  } else lbl.textContent = AR_DAYS[c.getDay()] + ' ' + fmtDate(iso(c));
  prev.onclick = function () { shiftCal(-1); };
  next.onclick = function () { shiftCal(1); };
  head.appendChild(next); head.appendChild(lbl); head.appendChild(prev);
  var tbtn = el('button', 'btn ghost sm', 'اليوم');
  tbtn.onclick = function () { CAL.cursor = new Date(); render(); };
  head.appendChild(tbtn);
  box.appendChild(head);

  if (CAL.mode === 'month') box.appendChild(calMonth());
  else if (CAL.mode === 'week') box.appendChild(calWeek());
  else if (CAL.mode === 'day') box.appendChild(calDay());
  else box.appendChild(calYear());

  var add = el('button', 'btn block', '➕ إضافة دورة تدريبية');
  add.style.marginTop = '12px';
  add.onclick = function () { openCourse(null, CAL.selected || iso(CAL.cursor)); };
  box.appendChild(add);
  return box;
}
function shiftCal(dir) {
  var c = CAL.cursor;
  if (CAL.mode === 'month') CAL.cursor = new Date(c.getFullYear(), c.getMonth() + dir, 1);
  else if (CAL.mode === 'year') CAL.cursor = new Date(c.getFullYear() + dir, c.getMonth(), 1);
  else if (CAL.mode === 'week') CAL.cursor = new Date(c.getTime() + dir * 7 * 86400000);
  else CAL.cursor = new Date(c.getTime() + dir * 86400000);
  render();
}
function startOfWeek(d) {
  var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - x.getDay());
  return x;
}
function calMonth() {
  var wrap = el('div');
  var grid = el('div', 'cal-grid');
  ['أحد','اثن','ثلا','أرب','خمي','جمع','سبت'].forEach(function (d) { grid.appendChild(el('div', 'cal-dow', d)); });
  var c = CAL.cursor;
  var first = new Date(c.getFullYear(), c.getMonth(), 1);
  var start = startOfWeek(first);
  var t = todayStr();
  for (var i = 0; i < 42; i++) {
    var d = new Date(start.getTime() + i * 86400000);
    var ds = iso(d);
    var cell = el('div', 'cal-day' + (d.getMonth() !== c.getMonth() ? ' other' : '') + (ds === t ? ' today' : ''));
    cell.innerHTML = '<div class="dnum">' + d.getDate() + '</div>';
    var evs = coursesOn(ds);
    evs.slice(0, 2).forEach(function (e) {
      var cls = e.status === 'تم التنفيذ' ? 'st-done' : (e.status === 'مؤجل' ? 'st-late' : '');
      cell.appendChild(el('div', 'ev ' + cls, esc(e.name)));
    });
    if (evs.length > 2) cell.appendChild(el('div', 'more', '+' + (evs.length - 2)));
    (function (dateStr) {
      cell.onclick = function () { CAL.selected = dateStr; CAL.cursor = parseD(dateStr); CAL.mode = 'day'; render(); };
    })(ds);
    grid.appendChild(cell);
  }
  wrap.appendChild(grid);
  return wrap;
}
function calWeek() {
  var wrap = el('div', 'week-row');
  var st = startOfWeek(CAL.cursor);
  for (var i = 0; i < 7; i++) {
    var d = new Date(st.getTime() + i * 86400000);
    var ds = iso(d);
    var col = el('div', 'week-col');
    col.innerHTML = '<h4>' + AR_DAYS[d.getDay()] + '<br><span style="font-weight:400;color:var(--muted)">' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()] + '</span></h4>';
    var evs = coursesOn(ds);
    if (!evs.length) col.appendChild(el('div', 'empty', '—')).style.padding = '8px 0';
    evs.forEach(function (e) {
      var b = el('div', 'ev2', '<b style="font-size:11px;color:var(--navy)">' + esc(e.name) + '</b>');
      b.onclick = function () { openCourse(e.id); };
      col.appendChild(b);
    });
    wrap.appendChild(col);
  }
  return wrap;
}
function calDay() {
  var ds = iso(CAL.cursor);
  var wrap = el('div', 'card day-list');
  wrap.appendChild(secTitle(fmtDate(ds), coursesOn(ds).length));
  var evs = coursesOn(ds);
  if (!evs.length) wrap.appendChild(el('div', 'empty', '<span class="e">📭</span>لا توجد دورات في هذا اليوم'));
  evs.forEach(function (c) {
    var it = el('div', 'item clickable');
    it.innerHTML = '<div class="body"><div class="t">' + esc(c.name) + '</div>' +
      '<div class="s">' + esc(c.topic || '') + '</div>' +
      '<div class="meta">' + esc(c.place || '—') + ' · ' + statusBadge(c.status) + '</div></div>';
    it.onclick = function () { openCourse(c.id); };
    wrap.appendChild(it);
  });
  var vis = (DB.visits || []).filter(function (v) { return v.visitDate === ds; });
  if (vis.length) {
    wrap.appendChild(el('div', 'sec-title', '<h2 style="font-size:14px;color:var(--teal-2)">زيارات</h2>'));
    vis.forEach(function (v) {
      var it = el('div', 'item clickable');
      it.innerHTML = '<div class="body"><div class="t">' + esc(v.facility) + '</div><div class="s">' + esc(v.purpose || '') + '</div></div>';
      it.onclick = function () { openVisit(v.id); };
      wrap.appendChild(it);
    });
  }
  var tks = (DB.tasks || []).filter(function (k) { return k.dueDate === ds; });
  if (tks.length) {
    wrap.appendChild(el('div', 'sec-title', '<h2 style="font-size:14px;color:var(--teal-2)">مهام مستحقة</h2>'));
    tks.forEach(function (k) { wrap.appendChild(taskItem(k)); });
  }
  return wrap;
}
function calYear() {
  var wrap = el('div');
  var y = CAL.cursor.getFullYear();
  for (var m = 0; m < 12; m++) {
    var card = el('div', 'card tight');
    var cnt = (DB.courses || []).filter(function (c) {
      return String(c.startDate).substring(0, 7) === y + '-' + pad(m + 1) && c.status !== 'ملغى';
    }).length;
    card.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center">' +
      '<b style="color:var(--navy);font-size:14px">' + AR_MONTHS[m] + '</b>' +
      '<span class="badge ' + (cnt ? 'b-teal' : 'b-gray') + '">' + cnt + ' دورة</span></div>';
    (function (mm) {
      card.onclick = function () { CAL.cursor = new Date(y, mm, 1); CAL.mode = 'month'; render(); };
    })(m);
    wrap.appendChild(card);
  }
  return wrap;
}

/* ============ الدورات ============ */
var GRP = 'all';
function viewCourses() {
  var box = el('div');
  var head = el('div', 'row');
  head.style.marginBottom = '10px';
  var add = el('button', 'btn', '➕ دورة جديدة');
  add.onclick = function () { openCourse(null); };
  head.appendChild(add);
  var se = el('button', 'btn ghost', '🔍 بحث');
  se.onclick = function () { go('search'); };
  head.appendChild(se);
  box.appendChild(head);

  var f = el('div', 'card tight');
  f.innerHTML = '<div class="row" style="gap:8px">' +
    '<select id="fYear" style="flex:1;padding:9px;border-radius:10px;border:1.5px solid var(--line)"><option value="">كل السنوات</option></select>' +
    '<select id="fStatus" style="flex:1;padding:9px;border-radius:10px;border:1.5px solid var(--line)">' +
    '<option value="">كل الحالات</option>' + ['مخطط','جارٍ التحضير','تم التنفيذ','مؤجل','ملغى'].map(function (s) { return '<option>' + s + '</option>'; }).join('') +
    '</select></div>';
  box.appendChild(f);
  var years = {};
  (DB.courses || []).forEach(function (c) { if (c.startDate) years[String(c.startDate).substring(0, 4)] = 1; });
  var ySel = f.querySelector('#fYear');
  Object.keys(years).sort().reverse().forEach(function (y) { ySel.appendChild(el('option', null, y)).value = y; });
  ySel.value = DB.today.substring(0, 4);

  // شريط الحصر
  var strip = el('div', 'card');
  strip.style.marginBottom = '10px';
  box.appendChild(strip);

  // تبويبات المجموعة
  var tabs = el('div', 'row no-print');
  tabs.style.cssText = 'gap:6px;margin-bottom:10px;flex-wrap:wrap';
  box.appendChild(tabs);

  var list = el('div');
  box.appendChild(list);

  function grpOf(c) { return c.status === 'تم التنفيذ' ? 'done' : 'soon'; }
  function nomCount(id, attendedOnly) {
    return (DB.nominations || []).filter(function (n) {
      return String(n.courseId) === String(id) && (!attendedOnly || n.status === 'حضر');
    }).length;
  }
  function drawStrip() {
    var y0 = ySel.value, st0 = f.querySelector('#fStatus').value;
    var pool = (DB.courses || []).filter(function (c) {
      if (y0 && String(c.startDate).substring(0, 4) !== y0) return false;
      if (st0 && c.status !== st0) return false;
      return true;
    });
    var hidden = (DB.courses || []).filter(function (c) {
      return y0 && String(c.startDate).substring(0, 4) !== y0;
    }).length;
    var done = pool.filter(function (c) { return grpOf(c) === 'done'; });
    var soon = pool.filter(function (c) { return grpOf(c) === 'soon'; });
    var doneT = 0, soonT = 0, doneA = 0;
    done.forEach(function (c) { doneT += nomCount(c.id); doneA += nomCount(c.id, true); });
    soon.forEach(function (c) { soonT += nomCount(c.id); });
    strip.innerHTML =
      '<div class="row" style="gap:8px;align-items:stretch">' +
        '<div style="flex:1;background:#e8f6ef;border:1px solid #bfe4d3;border-radius:12px;padding:10px;text-align:center">' +
          '<div style="font-size:19px;font-weight:800;color:#0a7a4a">' + done.length + '</div>' +
          '<div style="font-size:12px;color:#0a7a4a;font-weight:700">تم تنفيذها</div>' +
          '<div style="font-size:11px;color:#4d6b5d;margin-top:2px">' + doneT + ' متدرب · ' + doneA + ' حضروا</div>' +
        '</div>' +
        '<div style="flex:1;background:#eef4fb;border:1px solid #c9dcef;border-radius:12px;padding:10px;text-align:center">' +
          '<div style="font-size:19px;font-weight:800;color:#0f3d5c">' + soon.length + '</div>' +
          '<div style="font-size:12px;color:#0f3d5c;font-weight:700">لسه هتتنفذ</div>' +
          '<div style="font-size:11px;color:#4d6473;margin-top:2px">' + soonT + ' متدرب مرشح</div>' +
        '</div>' +
      '</div>' +
      (hidden ? '<div style="margin-top:8px;font-size:11.5px;color:#8a6d1f;background:#fdf6e3;border:1px solid #f0e0b0;border-radius:10px;padding:7px 9px">' +
        'فيه ' + hidden + ' دورة في سنة تانية مش ظاهرة بسبب فلتر السنة — ' +
        '<b style="text-decoration:underline;cursor:pointer" id="showAllYears">اعرض كل السنوات</b></div>' : '');
  }
  function drawTabs() {
    var groups = [['all', 'الكل'], ['done', 'تم تنفيذها'], ['soon', 'لسه هتتنفذ']];
    tabs.innerHTML = '';
    groups.forEach(function (g) {
      var on = GRP === g[0];
      var b = el('button', 'btn sm' + (on ? '' : ' ghost'), g[1]);
      b.style.cssText = 'padding:7px 13px;font-size:12.5px';
      b.onclick = function () { GRP = g[0]; draw(); };
      tabs.appendChild(b);
    });
    var ex = el('button', 'btn ghost sm', '📊 حصر الدورات');
    ex.style.cssText = 'padding:7px 13px;font-size:12.5px;margin-inline-start:auto';
    ex.onclick = function () {
      exportAny('inventory', { year: ySel.value }, 'xlsx');
    };
    tabs.appendChild(ex);
  }
  function draw() {
    drawStrip();
    drawTabs();
    list.innerHTML = '';
    var y = ySel.value, st = f.querySelector('#fStatus').value;
    var items = (DB.courses || []).filter(function (c) {
      if (y && String(c.startDate).substring(0, 4) !== y) return false;
      if (st && c.status !== st) return false;
      if (GRP !== 'all' && grpOf(c) !== GRP) return false;
      return true;
    }).sort(function (a, b) { return String(b.startDate).localeCompare(String(a.startDate)); });

    function groupBlock(title, arr, color) {
      if (!arr.length) return;
      var h = el('div', 'sec-title');
      h.innerHTML = '<h2 style="color:' + color + '">' + title + '</h2><span class="count">' + arr.length + '</span>';
      list.appendChild(h);
      var card = el('div', 'card');
      arr.forEach(function (c) {
        var cnt = nomCount(c.id);
        var it = el('div', 'item clickable');
        it.innerHTML = '<div class="body"><div class="t">' + esc(c.name) + '</div>' +
          '<div class="s">' + fmtDate(c.startDate) + (c.endDate && c.endDate !== c.startDate ? ' — ' + fmtDate(c.endDate) : '') + '</div>' +
          '<div class="meta">' + esc(c.nominationPlace || c.place || '—') + ' · ' + cnt + ' مرشح</div>' +
          (c.attendancePlace ? '<div class="meta">📍 ' + esc(c.attendancePlace) + '</div>' : '') + '</div>' +
          '<div class="side">' + statusBadge(c.status) + '</div>';
        it.onclick = function () { openCourse(c.id); };
        card.appendChild(it);
      });
      list.appendChild(card);
    }

    if (GRP === 'all') {
      groupBlock('تم تنفيذها', items.filter(function (c) { return grpOf(c) === 'done'; }), '#0a7a4a');
      groupBlock('لسه هتتنفذ', items.filter(function (c) { return grpOf(c) === 'soon'; }), '#0f3d5c');
      if (!items.length) list.appendChild(el('div', 'card empty', '<span class="e">🎓</span>لا توجد دورات — أضف أول دورة'));
    } else {
      groupBlock(GRP === 'done' ? 'تم تنفيذها' : 'لسه هتتنفذ', items, GRP === 'done' ? '#0a7a4a' : '#0f3d5c');
      if (!items.length) list.appendChild(el('div', 'card empty', '<span class="e">🎓</span>لا توجد دورات في هذه المجموعة'));
    }
  }
  ySel.onchange = draw; f.querySelector('#fStatus').onchange = draw;
  draw();
  var sa = strip.querySelector('#showAllYears');
  if (sa) sa.onclick = function () { ySel.value = ''; draw(); };
  return box;
}

function openCourse(id, defaultDate) {
  var c = id ? (DB.courses || []).filter(function (x) { return String(x.id) === String(id); })[0] : null;
  c = c || { status: 'مخطط', startDate: defaultDate || DB.today, endDate: defaultDate || DB.today };
  var html =
    field('اسم الدورة التدريبية', '<input name="name" value="' + esc(c.name) + '" placeholder="مثال: معايير الجودة الأساسية">') +
    field('موضوع التدريب', '<input name="topic" value="' + esc(c.topic) + '">') +
    '<div class="grid2">' +
    field('تاريخ البداية', '<input type="date" name="startDate" value="' + esc(c.startDate) + '">') +
    field('تاريخ النهاية', '<input type="date" name="endDate" value="' + esc(c.endDate || c.startDate) + '">') +
    '</div>' +
    '<div class="grid2">' +
    field('مكان التنفيذ', '<input name="place" value="' + esc(c.place) + '">') +
    field('مكان الترشيحات', '<input name="nominationPlace" value="' + esc(c.nominationPlace) + '" placeholder="مثال: مديرية الشؤون الصحية بمطروح">') +
    field('مكان الحضور الفعلي', '<input name="attendancePlace" value="' + esc(c.attendancePlace) + '" placeholder="مثال: قاعة التدريب بديوان عام الوزارة">') +
    field('الجهة المنظمة', '<input name="organizer" value="' + esc(c.organizer) + '">') +
    '</div>' +
    '<div class="grid2">' +
    field('الفئة المستهدفة', '<input name="audience" value="' + esc(c.audience) + '" placeholder="مسؤولو الجودة في الوحدات">') +
    field('عدد المستهدفين', '<input type="number" name="targetCount" value="' + esc(c.targetCount) + '">') +
    '</div>' +
    '<div class="grid2">' +
    field('المسؤول عن التنفيذ', '<input name="owner" value="' + esc(c.owner || DB.settings.ownerName || '') + '">') +
    field('حالة التدريب', '<select name="status">' + ['مخطط','جارٍ التحضير','تم التنفيذ','مؤجل','ملغى'].map(function (s) {
      return '<option' + (c.status === s ? ' selected' : '') + '>' + s + '</option>';
    }).join('') + '</select>') +
    '</div>' +
    field('ملاحظات', '<textarea name="notes">' + esc(c.notes) + '</textarea>') +
    field('مرفقات (روابط ملفات)', '<textarea name="attachments" placeholder="الصق روابط ملفات Drive أو غيرها، رابط في كل سطر">' + esc(c.attachments) + '</textarea>');

  var content = modal(id ? 'تعديل الدورة' : 'دورة تدريبية جديدة', html, [
    { label: 'إلغاء', cls: 'gray', onClick: closeModal },
    { label: 'حفظ', onClick: function (scope, btn) { saveCourse(scope, btn, c); } }
  ]);
  if (id) {
    var extra = el('div', 'row');
    extra.style.marginTop = '4px';
    var nb = el('button', 'btn ghost', '👥 المرشحون (' + (DB.nominations || []).filter(function (n) { return String(n.courseId) === String(id); }).length + ')');
    nb.onclick = function () { openNominations(c); };
    extra.appendChild(nb);
    var abtn = el('button', 'btn ghost', '📥 رفع كشف الحضور');
    abtn.onclick = function () { closeModal(); openAttendance(c.id); };
    extra.appendChild(abtn);
    var rbtn = el('button', 'btn ghost', '📄 تقرير الدورة');
    rbtn.onclick = function () { openCourseReport(c.id); };
    extra.appendChild(rbtn);
    var sbtn = el('button', 'btn ghost', '📋 بيانات المتدربين');
    sbtn.onclick = function () { SHEET_COURSE = c.id; closeModal(); go('sheet'); };
    extra.appendChild(sbtn);
    var db = el('button', 'btn danger sm', '🗑 حذف الدورة');
    db.onclick = function () { confirmDelete('حذف الدورة', 'سيتم حذف الدورة وكل ترشيحاتها. هل أنت متأكد؟', function () {
      call('deleteCourse', { id: id }).then(function (r) {
        if (r.ok) { toast('تم حذف الدورة'); closeModal(); loadAll(true); } else toast(r.error || 'تعذر الحذف', true);
      });
    }); };
    extra.appendChild(db);
    content.appendChild(extra);
  }
}
function field(label, inputHtml) {
  return '<div class="field"><label>' + label + '</label>' + inputHtml + '</div>';
}
function saveCourse(scope, btn, orig) {
  var data = {
    id: orig.id || '',
    name: val(scope, 'name'), topic: val(scope, 'topic'),
    startDate: val(scope, 'startDate'), endDate: val(scope, 'endDate'),
    place: val(scope, 'place'), organizer: val(scope, 'organizer'),
    nominationPlace: val(scope, 'nominationPlace'), attendancePlace: val(scope, 'attendancePlace'),
    audience: val(scope, 'audience'), targetCount: val(scope, 'targetCount'),
    owner: val(scope, 'owner'), status: val(scope, 'status'),
    notes: val(scope, 'notes'), attachments: val(scope, 'attachments')
  };
  if (!data.name) { toast('اكتب اسم الدورة', true); return; }
  if (!data.startDate) { toast('حدد تاريخ البداية', true); return; }
  btn.disabled = true;
  call('saveCourse', { data: data }).then(function (r) {
    btn.disabled = false;
    if (!r.ok) { toast(r.error || 'تعذر الحفظ', true); return; }
    if (r.dateChanged) toast('تم تغيير الموعد وتحديث التنبيهات تلقائيًا');
    else toast('تم الحفظ');
    closeModal();
    loadAll(true);
  }).catch(function (e) { btn.disabled = false; toast('تعذر الحفظ: ' + e.message, true); });
}

function openNominations(c) {
  var noms = (DB.nominations || []).filter(function (n) { return String(n.courseId) === String(c.id); });
  var html = '<div class="notice info">الدورة: <b>' + esc(c.name) + '</b></div>';
  html += '<div id="nomList"></div>';
  html += '<div class="field" style="margin-top:14px"><label>إضافة مرشح</label>' +
    '<div class="row"><select id="pickTrainee" style="flex:1;padding:10px;border-radius:11px;border:1.5px solid var(--line)">' +
    '<option value="">— اختر متدربًا مسجلًا —</option>' +
    (DB.trainees || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); })
      .map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + (t.workplace ? ' — ' + esc(t.workplace) : '') + '</option>'; }).join('') +
    '</select><button class="btn sm" id="addNomBtn">إضافة</button></div>' +
    '<div class="hint">إذا لم يكن مسجلًا، أضفه من قسم المتدربين أولًا.</div></div>';

  var content = modal('المرشحون للدورة', html, [
    { label: '📊 تصدير الورقة الرسمية', cls: 'ghost', onClick: function () {
        exportAny('nominationSheet', { courseId: c.id }, 'xlsx');
      } },
    { label: 'تم', onClick: function () { closeModal(); loadAll(true); } }
  ]);
  var listBox = content.querySelector('#nomList');
  function draw() {
    listBox.innerHTML = '';
    var cur = (DB.nominations || []).filter(function (n) { return String(n.courseId) === String(c.id); });
    if (!cur.length) { listBox.appendChild(el('div', 'empty', 'لا يوجد مرشحون بعد')); return; }
    cur.forEach(function (n) {
      var t = (DB.trainees || []).filter(function (x) { return String(x.id) === String(n.traineeId); })[0] || { name: '(محذوف)' };
      var row = el('div', 'item');
      row.innerHTML = '<div class="body"><div class="t">' + esc(t.name) + '</div>' +
        '<div class="s">' + esc(t.job || '') + (t.workplace ? ' · ' + esc(t.workplace) : '') + '</div></div>';
      var sel = el('select');
      sel.style.cssText = 'padding:6px;border-radius:9px;border:1.5px solid var(--line);font-size:12px';
      ['مرشح','تم تأكيد الترشيح','حضر','لم يحضر','اعتذر'].forEach(function (s) {
        var o = el('option', null, s); if (n.status === s) o.selected = true; sel.appendChild(o);
      });
      sel.onchange = function () {
        call('saveNomination', { data: { id: n.id, courseId: c.id, traineeId: n.traineeId, status: sel.value, score: n.score, notes: n.notes } })
          .then(function (r) { if (r.ok) { n.status = sel.value; toast('تم التحديث'); } else toast(r.error || 'خطأ', true); });
      };
      var extra = el('div');
      extra.style.cssText = 'display:flex;gap:6px;margin-top:6px;width:100%';
      var sc = el('input');
      sc.placeholder = 'التقييم'; sc.value = n.score || '';
      sc.style.cssText = 'flex:1;padding:6px;border-radius:8px;border:1.5px solid var(--line);font-size:12px';
      sc.onchange = function () {
        call('saveNomination', { data: { id: n.id, courseId: c.id, traineeId: n.traineeId, status: n.status, score: sc.value, certificate: n.certificate, notes: n.notes } })
          .then(function (r) { if (r.ok) { n.score = sc.value; toast('تم حفظ التقييم'); } else toast(r.error || 'خطأ', true); });
      };
      var ce = el('input');
      ce.placeholder = 'الشهادة'; ce.value = n.certificate || '';
      ce.style.cssText = 'flex:1.4;padding:6px;border-radius:8px;border:1.5px solid var(--line);font-size:12px';
      ce.onchange = function () {
        call('saveNomination', { data: { id: n.id, courseId: c.id, traineeId: n.traineeId, status: n.status, score: n.score, certificate: ce.value, notes: n.notes } })
          .then(function (r) { if (r.ok) { n.certificate = ce.value; toast('تم حفظ الشهادة'); } else toast(r.error || 'خطأ', true); });
      };
      extra.appendChild(sc); extra.appendChild(ce);
      row.querySelector('.body').appendChild(extra);
      var del = el('button', 'icon-btn', '🗑');
      del.style.cssText = 'background:#fdecea;color:#c0392b;width:32px;height:32px;font-size:13px';
      del.onclick = function () {
        call('deleteNomination', { id: n.id }).then(function (r) {
          if (r.ok) { DB.nominations = DB.nominations.filter(function (x) { return x.id !== n.id; }); draw(); toast('تم الحذف'); }
        });
      };
      row.appendChild(sel); row.appendChild(del);
      listBox.appendChild(row);
    });
  }
  draw();
  content.querySelector('#addNomBtn').onclick = function () {
    var tid = content.querySelector('#pickTrainee').value;
    if (!tid) { toast('اختر متدربًا', true); return; }
    call('saveNomination', { data: { courseId: c.id, traineeId: tid, status: 'مرشح' } }).then(function (r) {
      if (!r.ok) { toast(r.error || 'خطأ', true); return; }
      toast('تمت إضافة المرشح');
      loadAll(true).then(function () {
        var fresh = (DB.nominations || []).filter(function (n) { return String(n.courseId) === String(c.id); });
        DB.nominations = fresh.length ? DB.nominations : DB.nominations;
        openNominations(c);
      });
    });
  };
}

function confirmDelete(title, msg, onYes) {
  modal(title, '<p style="margin:0;font-size:14px;line-height:1.7">' + esc(msg) + '</p>', [
    { label: 'إلغاء', cls: 'gray', onClick: closeModal },
    { label: 'نعم، احذف', cls: 'danger', onClick: function () { closeModal(); onYes(); } }
  ]);
}

/* ============ المتدربون ============ */
var TRAINEE_CATS = ['أطباء (بشري)','أسنان','تمريض','صيادلة','فنيون','إداريون'];

function catOf(t) { return String((t && t.category) || '').trim(); }

function catCounts() {
  var c = {};
  (DB.trainees || []).forEach(function (t) {
    var k = catOf(t) || 'غير محدد';
    c[k] = (c[k] || 0) + 1;
  });
  return c;
}

function viewTrainees() {
  var box = el('div');
  var row = el('div', 'row'); row.style.marginBottom = '10px';
  var add = el('button', 'btn', '➕ متدرب جديد');
  add.onclick = function () { openTrainee(null); };
  row.appendChild(add);
  var ex = el('button', 'btn ghost', '📤 تصدير');
  ex.onclick = function () { openReportBuilder('trainees'); };
  row.appendChild(ex);
  box.appendChild(row);

  var sb = el('div', 'searchbox');
  sb.innerHTML = '<input id="trQ" placeholder="ابحث بالاسم أو الوظيفة أو الفئة أو جهة العمل">';
  box.appendChild(sb);

  var chips = el('div');
  chips.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px';
  box.appendChild(chips);
  var counts = catCounts();
  function paintChips() {
    chips.innerHTML = '';
    var tabs = [['', 'الكل', (DB.trainees || []).length]];
    TRAINEE_CATS.forEach(function (c) { tabs.push([c, c, counts[c] || 0]); });
    tabs.push(['__none__', 'غير محدد', counts['غير محدد'] || 0]);
    tabs.forEach(function (t) {
      var on = (window._catFilter || '') === t[0];
      var b = el('button', 'chip' + (on ? ' on' : ''), t[1] + ' (' + t[2] + ')');
      b.onclick = function () { window._catFilter = t[0]; paintChips(); draw(); };
      chips.appendChild(b);
    });
  }

  var list = el('div', 'card');
  box.appendChild(list);
  function draw() {
    var q = (sb.querySelector('#trQ').value || '').trim();
    list.innerHTML = '';
    var catF = window._catFilter || '';
    var items = (DB.trainees || []).filter(function (t) {
      if (catF) {
        var c = catOf(t);
        if (catF === '__none__') { if (c) return false; }
        else if (c !== catF) return false;
      }
      if (!q) return true;
      return (t.name + ' ' + t.job + ' ' + catOf(t) + ' ' + (t.categorySpec || '') + ' ' + t.workplace + ' ' + t.directorate + ' ' + t.phone).indexOf(q) >= 0;
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    list.appendChild(secTitle('قاعدة بيانات المتدربين', items.length));
    if (!items.length) list.appendChild(el('div', 'empty', '<span class="e">👥</span>لا يوجد متدربون'));
    items.forEach(function (t) {
      var cnt = (DB.nominations || []).filter(function (n) { return String(n.traineeId) === String(t.id); }).length;
      var att = (DB.nominations || []).filter(function (n) { return String(n.traineeId) === String(t.id) && n.status === 'حضر'; }).length;
      var it = el('div', 'item clickable');
      it.innerHTML = '<div class="body"><div class="t">' + esc(t.name) + '</div>' +
        '<div class="s">' + (catOf(t) ? '<span style="color:#0f3d5c;font-weight:700">' + esc(catOf(t)) + (t.categorySpec ? ' — ' + esc(t.categorySpec) : '') + '</span> · ' : '') + esc(t.job || '—') + ' · ' + esc(t.workplace || '—') + '</div>' +
        '<div class="meta">' + cnt + ' ترشيح · حضر ' + att + '</div></div>';
      it.onclick = function () { openTraineeRecord(t); };
      list.appendChild(it);
    });
  }
  sb.querySelector('#trQ').oninput = draw;
  paintChips();
  draw();
  return box;
}

function opts(list, sel, placeholder) {
  var h = '<option value="">' + (placeholder || '— اختر —') + '</option>';
  (list || []).forEach(function (v) {
    var val = typeof v === 'string' ? v : v.name;
    h += '<option value="' + esc(val) + '"' + (String(sel) === String(val) ? ' selected' : '') + '>' + esc(val) + '</option>';
  });
  return h;
}

function openTrainee(t) {
  t = t || {};
  var L = window.LOOKUPS || {};
  var html =
    field('الاسم الرباعي *', '<input name="name" value="' + esc(t.name) + '">') +
    '<div class="grid2">' +
    field('الرقم القومي', '<input name="nationalId" inputmode="numeric" value="' + esc(t.nationalId) + '">') +
    field('التليفون', '<input name="phone" inputmode="tel" value="' + esc(t.phone) + '">') +
    '</div>' +
    field('البريد الألكتروني', '<input name="email" inputmode="email" value="' + esc(t.email) + '">') +
    '<div class="grid2">' +
    field('هل يعمل بديوان عام الوزارة؟', '<select name="isDiwan">' + opts(['نعم','لا'], t.isDiwan, '— اختر —') + '</select>') +
    field('القطاع', '<select name="sector" id="fSector">' + opts(L.sectors, t.sector) + '</select>') +
    '</div>' +
    field('الادارة', '<select name="administration" id="fAdmin">' + opts(L.administrations, t.administration) + '</select>') +
    '<div class="grid2">' +
    field('المحافظة', '<select name="governorate" id="fGov">' + opts(L.governorates, t.governorate) + '</select>') +
    field('الادارة الطبية', '<select name="medicalAdmin" id="fMedAdmin">' + opts(L.medicalAdmins, t.medicalAdmin) + '</select>') +
    '</div>' +
    field('المنشأة الطبية', '<select name="facility" id="fFacility"><option value="">' + esc(t.facility || '— اختر المحافظة والإدارة الطبية أولًا —') + '</option></select>') +
    '<div class="grid2">' +
    field('المؤهل الأساسي', '<select name="qualification">' + opts(L.qualifications, t.qualification) + '</select>') +
    field('التخصص', '<select name="specialization">' + opts(L.specializations, t.specialization) + '</select>') +
    '</div>' +
    field('الوظيفة', '<select name="job">' + opts(L.jobs, t.job) + '</select>') +
    '<div class="grid2">' +
    field('الفئة', '<select name="category" id="fCat">' + opts(TRAINEE_CATS, t.category, '— غير محدد —') + '</select>') +
    field('تخصص الطبيب (لأطباء بشري)', '<input name="categorySpec" value="' + esc(t.categorySpec) + '">') +
    '</div>' +
    '<div class="grid2">' +
    field('الدراسات العليا في التخصص', '<input name="higherSpec" value="' + esc(t.higherSpec) + '">') +
    field('الدراسات العليا في الإدارة', '<input name="higherMgmt" value="' + esc(t.higherMgmt) + '">') +
    '</div>' +
    field('ملاحظات', '<textarea name="notes">' + esc(t.notes) + '</textarea>');

  var content = modal(t.id ? 'تعديل بيانات متدرب' : 'متدرب جديد', html, [
    { label: 'إلغاء', cls: 'gray', onClick: closeModal },
    { label: 'حفظ', onClick: function (scope, btn) {
      var data = { id: t.id || '', name: val(scope, 'name'), nationalId: val(scope, 'nationalId'),
        phone: val(scope, 'phone'), email: val(scope, 'email'), isDiwan: val(scope, 'isDiwan'),
        sector: val(scope, 'sector'), administration: val(scope, 'administration'),
        governorate: val(scope, 'governorate'), medicalAdmin: val(scope, 'medicalAdmin'),
        facility: val(scope, 'facility'), qualification: val(scope, 'qualification'),
        specialization: val(scope, 'specialization'), job: val(scope, 'job'),
        category: val(scope, 'category'), categorySpec: val(scope, 'categorySpec'),
        higherSpec: val(scope, 'higherSpec'), higherMgmt: val(scope, 'higherMgmt'), notes: val(scope, 'notes') };
      if (!data.name) { toast('اكتب الاسم الرباعي', true); return; }
      btn.disabled = true;
      call('saveTrainee', { data: data }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) {
          if (r.duplicate) { toast('مسجل بالفعل: ' + (r.existing ? r.existing.name : ''), true); }
          else toast(r.error || 'تعذر الحفظ', true);
          return;
        }
        toast('تم الحفظ'); closeModal(); loadAll(true);
      }).catch(function (e) { btn.disabled = false; toast('خطأ: ' + e.message, true); });
    } }
  ]);

  var selSector = content.querySelector('#fSector');
  var selAdmin = content.querySelector('#fAdmin');
  var selGov = content.querySelector('#fGov');
  var selMed = content.querySelector('#fMedAdmin');
  var selFac = content.querySelector('#fFacility');

  function fillAdmin() {
    var sec = selSector.value;
    var list = (window.LOOKUPS.administrations || []).filter(function (a) { return !sec || a.sector === sec; });
    selAdmin.innerHTML = opts(list, selAdmin.value);
  }
  function fillMed() {
    var g = selGov.value;
    var list = (window.LOOKUPS.medicalAdmins || []).filter(function (m) { return !g || m.gov === g; });
    selMed.innerHTML = opts(list, selMed.value);
    loadFacilities();
  }
  function loadFacilities() {
    var g = selGov.value, m = selMed.value;
    selFac.innerHTML = '<option value="">— اختر —</option>';
    if (t.facility) {
      var o = document.createElement('option'); o.value = t.facility; o.textContent = t.facility;
      o.selected = true; selFac.appendChild(o);
    }
    if (!g && !m) return;
    call('facilities', { governorate: g, medicalAdmin: m }).then(function (r) {
      if (!r.ok) return;
      var cur = selFac.value;
      selFac.innerHTML = '<option value="">— اختر —</option>';
      r.items.forEach(function (f) {
        var o = document.createElement('option');
        o.value = f.name; o.textContent = f.name;
        if (f.name === cur) o.selected = true;
        selFac.appendChild(o);
      });
    });
  }
  selSector.onchange = fillAdmin;
  selGov.onchange = fillMed;
  selMed.onchange = loadFacilities;
  if (t.governorate) loadFacilities();

  if (t.id) {
    var del = el('button', 'btn danger sm', '🗑 حذف المتدرب');
    del.onclick = function () { confirmDelete('حذف متدرب', 'سيتم حذف المتدرب وكل ترشيحاته. متأكد؟', function () {
      call('deleteTrainee', { id: t.id }).then(function (r) { if (r.ok) { toast('تم الحذف'); closeModal(); loadAll(true); } });
    }); };
    content.appendChild(del);
  }
}

function exportTrainee(traineeId, format) {
  exportAny('trainee', { courseId: traineeId }, format || 'pdf');
}

function openTraineeRecord(t) {
  modal('السجل التدريبي — ' + t.name, '<div class="empty"><span class="e">⏳</span>جارٍ التحميل…</div>', [
    { label: 'تعديل البيانات', cls: 'ghost', onClick: function () { closeModal(); openTrainee(t); } },
    { label: '📄 PDF', cls: 'ghost', onClick: function () { exportTrainee(t.id, 'pdf'); } },
    { label: '📊 Excel', cls: 'ghost', onClick: function () { exportTrainee(t.id, 'xlsx'); } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
  call('traineeRecord', { traineeId: t.id }).then(function (r) {
    if (!r.ok) { toast(r.error || 'خطأ', true); return; }
    var html = '<div class="stats" style="grid-template-columns:repeat(2,1fr);margin-bottom:12px">' +
      '<div class="stat"><div class="n">' + r.stats.nominations + '</div><div class="l">ترشيح</div></div>' +
      '<div class="stat"><div class="n">' + r.stats.attended + '</div><div class="l">حضور</div></div>' +
      '<div class="stat warn"><div class="n">' + r.stats.absent + '</div><div class="l">غياب</div></div>' +
      '<div class="stat navy"><div class="n">' + (r.stats.avgScore === '' ? '—' : r.stats.avgScore) + '</div><div class="l">متوسط التقييم</div></div>' +
      '</div>';
    html += '<div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">' + esc(t.job || '') + ' · ' + esc(t.workplace || '') +
      (t.phone ? ' · ' + esc(t.phone) : '') + '</div>';
    if (!r.record.length) html += '<div class="empty">لا يوجد سجل تدريبي بعد</div>';
    else {
      html += '<div class="table-wrap"><table class="rep"><thead><tr><th>الدورة</th><th>التاريخ</th><th>الحالة</th><th>التقييم</th></tr></thead><tbody>';
      r.record.forEach(function (x) {
        html += '<tr><td>' + esc(x.courseName) + '</td><td>' + esc(x.startDate) + '</td><td>' + statusBadge(x.status) + '</td><td>' + esc(x.score || '—') + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    var content = $('modalRoot').querySelector('.content');
    if (content) content.innerHTML = html;
  });
}

/* ============ المهام ============ */
function viewTasks() {
  var box = el('div');
  var row = el('div', 'row'); row.style.marginBottom = '10px';
  var add = el('button', 'btn', '➕ مهمة جديدة');
  add.onclick = function () { openTask(null); };
  row.appendChild(add);
  box.appendChild(row);

  var seg = el('div', 'seg');
  var tab = window._taskTab || 'open';
  [['open', 'المفتوحة'], ['late', 'المتأخرة'], ['done', 'المكتملة']].forEach(function (m) {
    var b = el('button', tab === m[0] ? 'on' : '', m[1]);
    b.onclick = function () { window._taskTab = m[0]; render(); };
    seg.appendChild(b);
  });
  box.appendChild(seg);

  var list = el('div', 'card');
  box.appendChild(list);
  var items = (DB.tasks || []).filter(function (t) {
    var n = daysUntil(t.dueDate);
    if (tab === 'done') return t.status === 'مكتملة';
    if (tab === 'late') return t.status !== 'مكتملة' && n !== null && n < 0;
    return t.status !== 'مكتملة';
  }).sort(function (a, b) { return String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')); });
  list.appendChild(secTitle('المهام', items.length));
  if (!items.length) list.appendChild(el('div', 'empty', '<span class="e">✅</span>لا توجد مهام هنا'));
  items.forEach(function (t) { list.appendChild(taskItem(t)); });
  return box;
}

function openTask(t) {
  t = t || { status: 'لم تبدأ', priority: 'متوسط', assignedDate: DB.today };
  var linkOptions = function (type, sel) {
    var arr = type === 'course' ? (DB.courses || []) : (type === 'visit' ? (DB.visits || []) : (DB.reports || []));
    return arr.map(function (x) {
      var label = type === 'course' ? x.name : (type === 'visit' ? x.facility : x.title);
      return '<option value="' + esc(x.id) + '"' + (String(sel) === String(x.id) ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
  };
  var html =
    field('عنوان المهمة', '<input name="title" value="' + esc(t.title) + '">') +
    field('وصف المهمة', '<textarea name="desc">' + esc(t.desc) + '</textarea>') +
    '<div class="grid2">' +
    field('تاريخ التكليف', '<input type="date" name="assignedDate" value="' + esc(t.assignedDate) + '">') +
    field('موعد التسليم', '<input type="date" name="dueDate" value="' + esc(t.dueDate) + '">') +
    '</div>' +
    '<div class="grid2">' +
    field('الأولوية', '<select name="priority">' + ['عاجل','متوسط','عادي'].map(function (s) {
      return '<option' + (t.priority === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>') +
    field('حالة التنفيذ', '<select name="status">' + ['لم تبدأ','قيد التنفيذ','مكتملة'].map(function (s) {
      return '<option' + (t.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>') +
    '</div>' +
    '<div class="grid2">' +
    field('ربط بـ', '<select name="linkType" id="linkType"><option value="">بدون ربط</option>' +
      '<option value="course"' + (t.linkType === 'course' ? ' selected' : '') + '>دورة</option>' +
      '<option value="visit"' + (t.linkType === 'visit' ? ' selected' : '') + '>زيارة</option>' +
      '<option value="report"' + (t.linkType === 'report' ? ' selected' : '') + '>تقرير</option></select>') +
    field('السجل المرتبط', '<select name="linkId" id="linkId">' + (t.linkType ? linkOptions(t.linkType, t.linkId) : '') + '</select>') +
    '</div>' +
    field('ملاحظات', '<textarea name="notes">' + esc(t.notes) + '</textarea>') +
    field('ملفات مرفقة (روابط)', '<textarea name="attachments" placeholder="رابط في كل سطر">' + esc(t.attachments) + '</textarea>');

  var content = modal(t.id ? 'تعديل مهمة' : 'مهمة جديدة', html, [
    { label: 'إلغاء', cls: 'gray', onClick: closeModal },
    { label: 'حفظ', onClick: function (scope, btn) {
      var data = { id: t.id || '', title: val(scope, 'title'), desc: val(scope, 'desc'),
        assignedDate: val(scope, 'assignedDate'), dueDate: val(scope, 'dueDate'),
        priority: val(scope, 'priority'), status: val(scope, 'status'),
        linkType: val(scope, 'linkType'), linkId: val(scope, 'linkId'),
        notes: val(scope, 'notes'), attachments: val(scope, 'attachments') };
      if (!data.title) { toast('اكتب عنوان المهمة', true); return; }
      btn.disabled = true;
      call('saveTask', { data: data }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { toast(r.error || 'تعذر الحفظ', true); return; }
        toast('تم حفظ المهمة'); closeModal(); loadAll(true);
      }).catch(function (e) { btn.disabled = false; toast('خطأ: ' + e.message, true); });
    } }
  ]);
  var lt = content.querySelector('#linkType'), li = content.querySelector('#linkId');
  lt.onchange = function () { li.innerHTML = linkOptions(lt.value, ''); };
  if (t.id) {
    var row = el('div', 'row');
    if (t.status !== 'مكتملة') {
      var done = el('button', 'btn ghost sm', '✔ إتمام المهمة');
      done.onclick = function () {
        call('saveTask', { data: { id: t.id, title: t.title, desc: t.desc, assignedDate: t.assignedDate, dueDate: t.dueDate,
          priority: t.priority, status: 'مكتملة', linkType: t.linkType, linkId: t.linkId, notes: t.notes } })
          .then(function (r) { if (r.ok) { toast('تم إتمام المهمة'); closeModal(); loadAll(true); } });
      };
      row.appendChild(done);
    }
    var db = el('button', 'btn danger sm', '🗑 حذف');
    db.onclick = function () { confirmDelete('حذف مهمة', 'حذف هذه المهمة نهائيًا؟', function () {
      call('deleteTask', { id: t.id }).then(function (r) { if (r.ok) { toast('تم الحذف'); closeModal(); loadAll(true); } });
    }); };
    row.appendChild(db);
    content.appendChild(row);
  }
}

/* ============ الزيارات ============ */
function viewVisits() {
  var box = el('div');
  var row = el('div', 'row'); row.style.marginBottom = '10px';
  var add = el('button', 'btn', '➕ زيارة جديدة');
  add.onclick = function () { openVisit(null); };
  row.appendChild(add);
  box.appendChild(row);
  var list = el('div', 'card');
  box.appendChild(list);
  var items = (DB.visits || []).slice().sort(function (a, b) { return String(b.visitDate).localeCompare(String(a.visitDate)); });
  list.appendChild(secTitle('الزيارات والمتابعة', items.length));
  if (!items.length) list.appendChild(el('div', 'empty', '<span class="e">🏥</span>لا توجد زيارات مسجلة'));
  items.forEach(function (v) {
    var it = el('div', 'item clickable');
    it.innerHTML = '<div class="body"><div class="t">' + esc(v.facility) + '</div>' +
      '<div class="s">' + fmtDate(v.visitDate) + ' · ' + esc(v.purpose || '') + '</div>' +
      '<div class="meta">' + (v.nextFollowUp ? 'متابعة: ' + fmtDate(v.nextFollowUp) + ' · ' : '') + statusBadge(v.recStatus || 'لم يبدأ') + '</div></div>';
    it.onclick = function () { openVisit(v.id); };
    list.appendChild(it);
  });
  return box;
}

function openVisit(id) {
  var v = id ? (DB.visits || []).filter(function (x) { return String(x.id) === String(id); })[0] : null;
  v = v || { visitDate: DB.today, recStatus: 'لم يبدأ' };
  var html =
    field('اسم المنشأة', '<input name="facility" value="' + esc(v.facility) + '">') +
    '<div class="grid2">' +
    field('الإدارة التابعة لها', '<input name="directorate" value="' + esc(v.directorate) + '">') +
    field('تاريخ الزيارة', '<input type="date" name="visitDate" value="' + esc(v.visitDate) + '">') +
    '</div>' +
    field('الهدف من الزيارة', '<input name="purpose" value="' + esc(v.purpose) + '">') +
    field('موضوعات التدريب أو المتابعة', '<textarea name="topics">' + esc(v.topics) + '</textarea>') +
    field('الملاحظات', '<textarea name="notes">' + esc(v.notes) + '</textarea>') +
    field('التوصيات', '<textarea name="recommendations">' + esc(v.recommendations) + '</textarea>') +
    field('الإجراءات المطلوبة', '<textarea name="actions">' + esc(v.actions) + '</textarea>') +
    '<div class="grid2">' +
    field('موعد المتابعة القادمة', '<input type="date" name="nextFollowUp" value="' + esc(v.nextFollowUp) + '">') +
    field('حالة تنفيذ التوصيات', '<select name="recStatus">' + ['لم يبدأ','جارٍ','تم'].map(function (s) {
      return '<option' + (v.recStatus === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>') +
    '</div>';
  var content = modal(id ? 'تعديل زيارة' : 'زيارة ميدانية جديدة', html, [
    { label: 'إلغاء', cls: 'gray', onClick: closeModal },
    { label: 'حفظ', onClick: function (scope, btn) {
      var data = { id: v.id || '', facility: val(scope, 'facility'), directorate: val(scope, 'directorate'),
        visitDate: val(scope, 'visitDate'), purpose: val(scope, 'purpose'), topics: val(scope, 'topics'),
        notes: val(scope, 'notes'), recommendations: val(scope, 'recommendations'), actions: val(scope, 'actions'),
        nextFollowUp: val(scope, 'nextFollowUp'), recStatus: val(scope, 'recStatus') };
      if (!data.facility) { toast('اكتب اسم المنشأة', true); return; }
      if (!data.visitDate) { toast('حدد تاريخ الزيارة', true); return; }
      btn.disabled = true;
      call('saveVisit', { data: data }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { toast(r.error || 'تعذر الحفظ', true); return; }
        toast('تم الحفظ'); closeModal(); loadAll(true);
      }).catch(function (e) { btn.disabled = false; toast('خطأ: ' + e.message, true); });
    } }
  ]);
  if (id) {
    var db = el('button', 'btn danger sm', '🗑 حذف الزيارة');
    db.onclick = function () { confirmDelete('حذف زيارة', 'حذف هذه الزيارة نهائيًا؟', function () {
      call('deleteVisit', { id: id }).then(function (r) { if (r.ok) { toast('تم الحذف'); closeModal(); loadAll(true); } });
    }); };
    content.appendChild(db);
  }
}

/* ============ التقارير ============ */
var REPORT_TYPES = [
  { id: 'courses', name: 'تقرير الدورات التدريبية', icon: '🎓' },
  { id: 'attendance', name: 'تقرير الحضور والغياب', icon: '👥' },
  { id: 'nominations', name: 'تقرير الترشيحات', icon: '📝' },
  { id: 'visits', name: 'تقرير الزيارات والمتابعة', icon: '🏥' },
  { id: 'tasks', name: 'تقرير المهام', icon: '✅' },
  { id: 'monthly', name: 'تقرير الإنجاز الشهري', icon: '📊' },
  { id: 'planned_vs_done', name: 'المخطط مقابل المنفذ', icon: '🎯' },
  { id: 'trainees', name: 'قاعدة بيانات المتدربين', icon: '👥' }
];

function viewReports() {
  var box = el('div');
  var mo = el('div', 'card');
  mo.appendChild(secTitle('التقرير الشهري الرسمي', ''));
  mo.innerHTML += '<div class="hint" style="font-size:12px;color:var(--muted);line-height:1.8;margin-bottom:8px">' +
    'نفس أعمدة الشيت الرسمي، وفيه الدورات اللي <b>تم تنفيذها</b> في الشهر المختار. القاعدة: شيت شهر يناير يحتوي دورات <b>ديسمبر</b> — يعني اختاري الشهر اللي اتنفذت فيه الدورة.</div>';
  var nowY = new Date().getFullYear(), nowM = new Date().getMonth() + 1;
  var ySel = el('select', 'inp'); var mSel = el('select', 'inp');
  for (var yy = nowY - 1; yy <= nowY + 1; yy++) {
    var o1 = el('option', '', String(yy)); o1.value = String(yy); if (yy === nowY) o1.selected = true; ySel.appendChild(o1);
  }
  var AR_M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  for (var mm = 1; mm <= 12; mm++) {
    var o2 = el('option', '', AR_M[mm - 1] + ' ' + nowY); o2.value = String(mm); if (mm === nowM) o2.selected = true; mSel.appendChild(o2);
  }
  mo.appendChild(ySel); mo.appendChild(mSel);
  var moBtn = el('button', 'btn block', '⬇️ تنزيل التقرير الشهري (Excel)');
  moBtn.style.marginTop = '8px';
  moBtn.onclick = function () {
    moBtn.disabled = true;
    exportAny('monthly_official', JSON.stringify({ year: ySel.value, month: mSel.value }), 'xlsx');
    moBtn.disabled = false;
  };
  mo.appendChild(moBtn);
  box.appendChild(mo);

  var card = el('div', 'card');
  card.appendChild(secTitle('التقارير', REPORT_TYPES.length));
  REPORT_TYPES.forEach(function (r) {
    var it = el('div', 'item clickable');
    it.innerHTML = '<div style="width:34px;height:34px;border-radius:10px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:16px">' + r.icon + '</div>' +
      '<div class="body"><div class="t">' + esc(r.name) + '</div><div class="s">عرض وتصدير Excel / PDF / طباعة</div></div>';
    it.onclick = function () { openReportBuilder(r.id); };
    card.appendChild(it);
  });
  var catItem = el('div', 'item clickable');
  catItem.innerHTML = '<div style="width:34px;height:34px;border-radius:10px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:16px">🧩</div>' +
    '<div class="body"><div class="t">توزيع المتدربين على الفئات</div><div class="s">أطباء · أسنان · تمريض · صيادلة · فنيون · إداريون · غير محدد</div></div>';
  catItem.onclick = function () { openCategoryReport(); };
  card.appendChild(catItem);
  box.appendChild(card);

  var req = el('div', 'card');
  var h = secTitle('التقارير المطلوبة', (DB.reports || []).length);
  var addBtn = el('button', 'btn sm', '➕');
  addBtn.onclick = function () { openReport(null); };
  h.appendChild(addBtn);
  req.appendChild(h);
  var items = (DB.reports || []).slice().sort(function (a, b) { return String(a.dueDate).localeCompare(String(b.dueDate)); });
  if (!items.length) req.appendChild(el('div', 'empty', 'لا توجد تقارير مطلوبة مسجلة'));
  items.forEach(function (r) {
    var it = el('div', 'item clickable');
    it.innerHTML = '<div class="body"><div class="t">' + esc(r.title) + '</div>' +
      '<div class="s">' + (r.dueDate ? fmtDate(r.dueDate) + ' · ' + relDay(r.dueDate) : 'بدون موعد') + '</div></div>' + statusBadge(r.status);
    it.onclick = function () { openReport(r.id); };
    req.appendChild(it);
  });
  box.appendChild(req);
  return box;
}

function openReport(id) {
  var r = id ? (DB.reports || []).filter(function (x) { return String(x.id) === String(id); })[0] : null;
  r = r || { status: 'مطلوب', type: 'تقرير تنفيذ دورات' };
  var html =
    field('عنوان التقرير', '<input name="title" value="' + esc(r.title) + '">') +
    '<div class="grid2">' +
    field('نوع التقرير', '<input name="type" value="' + esc(r.type) + '">') +
    field('الفترة', '<input name="period" value="' + esc(r.period) + '" placeholder="مثال: ديسمبر ٢٠٢٦">') +
    '</div>' +
    '<div class="grid2">' +
    field('موعد التسليم', '<input type="date" name="dueDate" value="' + esc(r.dueDate) + '">') +
    field('الحالة', '<select name="status">' + ['مطلوب','جارٍ الإعداد','تم'].map(function (s) {
      return '<option' + (r.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>') +
    '</div>' +
    field('ملاحظات', '<textarea name="notes">' + esc(r.notes) + '</textarea>');
  var content = modal(id ? 'تعديل تقرير' : 'تقرير مطلوب', html, [
    { label: 'إلغاء', cls: 'gray', onClick: closeModal },
    { label: 'حفظ', onClick: function (scope, btn) {
      var data = { id: r.id || '', title: val(scope, 'title'), type: val(scope, 'type'), period: val(scope, 'period'),
        dueDate: val(scope, 'dueDate'), status: val(scope, 'status'), notes: val(scope, 'notes') };
      if (!data.title) { toast('اكتب عنوان التقرير', true); return; }
      btn.disabled = true;
      call('saveReport', { data: data }).then(function (res) {
        btn.disabled = false;
        if (!res.ok) { toast(res.error || 'تعذر الحفظ', true); return; }
        toast('تم الحفظ'); closeModal(); loadAll(true);
      });
    } }
  ]);
  if (id) {
    var db = el('button', 'btn danger sm', '🗑 حذف');
    db.onclick = function () { confirmDelete('حذف تقرير', 'حذف هذا التقرير من القائمة؟', function () {
      call('deleteReport', { id: id }).then(function (x) { if (x.ok) { toast('تم الحذف'); closeModal(); loadAll(true); } });
    }); };
    content.appendChild(db);
  }
}

function openReportBuilder(type) {
  var meta = REPORT_TYPES.filter(function (r) { return r.id === type; })[0] || { name: 'تقرير' };
  var y = DB.today.substring(0, 4);
  var html = '<div class="grid2">' +
    field('السنة', '<select name="year">' + (function () {
      var out = ''; for (var i = 0; i < 5; i++) { var yy = (Number(y) - i); out += '<option>' + yy + '</option>'; } return out;
    })() + '</select>') +
    field('الشهر (اختياري)', '<select name="month"><option value="">كل الشهور</option>' +
      AR_MONTHS.map(function (m, i) { return '<option value="' + pad(i + 1) + '">' + m + '</option>'; }).join('') + '</select>') +
    '</div>' +
    field('الإدارة الصحية (اختياري)', '<input name="directorate" placeholder="اتركه فارغًا للكل">');
  var content = modal(meta.name, html, [
    { label: 'عرض', cls: 'ghost', onClick: function (scope) { runReport(type, scope, false); } },
    { label: 'تصدير', onClick: function (scope, btn) { runReport(type, scope, true); } }
  ]);
}
function reportParams(scope) {
  return { year: val(scope, 'year'), month: val(scope, 'month'), directorate: val(scope, 'directorate') };
}
function runReport(type, scope, doExport) {
  var params = reportParams(scope);
  if (doExport) {
    exportAny(type, params, 'xlsx');
    return;
  }
  call('report', { type: type, params: params }).then(function (r) {
    if (!r.ok) { toast(r.error || 'خطأ', true); return; }
    showReport(r, params, type);
  });
}
function showReport(r, params, type) {
  var html = '<div class="sec-title"><h2 style="font-size:15px">' + esc(r.title) + '</h2><span class="count">' + r.rows.length + ' سجل</span></div>';
  if (!r.rows.length) html += '<div class="empty">لا توجد بيانات لهذه الفترة</div>';
  else {
    html += '<div class="table-wrap"><table class="rep"><thead><tr>';
    r.columns.forEach(function (c) { html += '<th>' + esc(c) + '</th>'; });
    html += '</tr></thead><tbody>';
    r.rows.forEach(function (row) {
      html += '<tr>';
      row.forEach(function (cell) { html += '<td>' + esc(cell) + '</td>'; });
      html += '</tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '<div style="font-size:11px;color:var(--muted);margin-top:8px">أُنشئ: ' + esc(r.generatedAt) + '</div>';
  var content = modal(r.title, html, [
    { label: '🖨 طباعة', cls: 'ghost', onClick: function () { printReport(r); } },
    { label: '📊 Excel', cls: 'ghost', onClick: function () { exportReport(type, params, 'xlsx'); } },
    { label: '📄 PDF', cls: 'ghost', onClick: function () { exportReport(type, params, 'pdf'); } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
}
function exportReport(type, params, format) {
  exportAny(type, params, format);
}

/* تصدير داخل المتصفح مباشرة: لا يُنشئ أي ملف على الدرايف ولا أي رابط عام */
function exportAny(type, params, format) {
  format = String(format || 'xlsx').toLowerCase();
  toast('جارٍ تجهيز الملف…');
  call('report', { type: type, params: params }).then(function (r) {
    if (!r || !r.ok) { toast((r && r.error) || 'تعذر تجهيز التقرير', true); return; }
    if (format === 'pdf') { printReport(r); return; }
    var safe = String(r.title || 'تقرير').replace(/[\\\/:*?"<>|]/g, ' ').trim() || 'تقرير';
    if (format === 'csv') {
      var csv = [r.columns].concat(r.rows).map(function (row) {
        return row.map(function (c) { var v = (c === null || c === undefined) ? '' : String(c); return '"' + v.replace(/"/g, '""') + '"'; }).join(',');
      }).join('\r\n');
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = safe + '.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      toast('تم تنزيل الملف على جهازك');
      return;
    }
    if (typeof XLSX === 'undefined') { toast('محرك Excel لم يُحمّل بعد — جرّب الطباعة/PDF', true); return; }
    var aoa = [r.columns].concat(r.rows.map(function (row) {
      return row.map(function (c) { return (c === null || c === undefined) ? '' : String(c); });
    }));
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = r.columns.map(function (c, i) {
      var w = String(c).length;
      aoa.forEach(function (row) { var v = (row[i] === null || row[i] === undefined) ? '' : String(row[i]); if (v.length > w) w = v.length; });
      return { wch: Math.min(40, w + 2) };
    });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'تقرير');
    XLSX.writeFile(wb, safe + '.xlsx');
    toast('تم تنزيل الملف على جهازك (' + r.rows.length + ' سجل)');
  }).catch(function (e) { toast('تعذر الاتصال: ' + e.message, true); });
}
function printReport(r) {
  var html = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' + esc(r.title) + '</title>' +
    '<style>body{font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl;padding:18px}' +
    'h1{font-size:17px;color:#0f3d5c;margin:0 0 2px}.sub{color:#68808f;font-size:12px;margin-bottom:12px}' +
    'table{width:100%;border-collapse:collapse;font-size:11px}th{background:#0f3d5c;color:#fff;padding:6px;text-align:right}' +
    'td{padding:5px 6px;border-bottom:1px solid #dfe8ee}tr:nth-child(even) td{background:#f7fafb}' +
    '@media print{@page{size:A4 landscape;margin:10mm}}</style></head><body>' +
    '<h1>' + esc(r.title) + '</h1><div class="sub">إدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح · ' + esc(r.generatedAt) + '</div><table><thead><tr>';
  r.columns.forEach(function (c) { html += '<th>' + esc(c) + '</th>'; });
  html += '</tr></thead><tbody>';
  r.rows.forEach(function (row) { html += '<tr>'; row.forEach(function (c) { html += '<td>' + esc(c) + '</td>'; }); html += '</tr>'; });
  html += '</tbody></table><script>window.onload=function(){setTimeout(function(){window.print()},350)}<\/script></body></html>';
  if (!openPrintWindow(html)) toast('تعذر فتح نافذة الطباعة — جرّبي من متصفح آخر', true);
}


/* تصدير جدول جاهز من داخل المتصفح (بدون أي ملف على الدرايف) */
function exportTable(title, columns, rows, format) {
  format = String(format || 'xlsx').toLowerCase();
  var safe = String(title || 'تقرير').replace(/[\\\/:*?"<>|]/g, ' ').trim() || 'تقرير';
  if (format === 'pdf') {
    printReport({ title: title, columns: columns, rows: rows, generatedAt: new Date().toLocaleString('ar-EG') });
    return;
  }
  if (typeof XLSX === 'undefined') { toast('محرك Excel لم يُحمّل — جرّب الطباعة', true); return; }
  var aoa = [columns].concat(rows.map(function (r) { return r.map(function (c) { return (c === null || c === undefined) ? '' : String(c); }); }));
  var ws = XLSX.utils.aoa_to_sheet(aoa);
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير');
  XLSX.writeFile(wb, safe + '.xlsx');
  toast('تم تنزيل الملف على جهازك');
}

function categoryStats() {
  var cats = (typeof TRAINEE_CATS !== 'undefined') ? TRAINEE_CATS : [];
  var T = {};
  (DB.trainees || []).forEach(function (t) { T[String(t.id)] = t; });
  var totals = {}; var blank = 0;
  (DB.trainees || []).forEach(function (t) {
    var c = String(t.category || '').trim();
    if (c) totals[c] = (totals[c] || 0) + 1; else blank++;
  });
  var byCourse = [];
  (DB.courses || []).forEach(function (c) {
    var noms = (DB.nominations || []).filter(function (n) { return String(n.courseId) === String(c.id) && n.status === 'حضر'; });
    if (!noms.length) return;
    var per = {}; var nb = 0;
    noms.forEach(function (n) {
      var t = T[String(n.traineeId)] || {};
      var k = String(t.category || '').trim();
      if (k) per[k] = (per[k] || 0) + 1; else nb++;
    });
    byCourse.push({ course: c, total: noms.length, per: per, blank: nb });
  });
  return { cats: cats, totals: totals, blank: blank, byCourse: byCourse };
}

function openCategoryReport() {
  var st = categoryStats();
  var h = '<div class="sec-title"><h2 style="font-size:15px">توزيع المتدربين على الفئات</h2><span class="count">' + (DB.trainees || []).length + ' متدرب</span></div>';
  h += '<div class="table-wrap"><table class="rep"><thead><tr><th>الفئة</th><th>العدد</th></tr></thead><tbody>';
  st.cats.forEach(function (c) { h += '<tr><td>' + esc(c) + '</td><td>' + (st.totals[c] || 0) + '</td></tr>'; });
  h += '<tr><td><b>غير محدد</b></td><td><b>' + st.blank + '</b></td></tr>';
  h += '</tbody></table></div>';
  if (st.byCourse.length) {
    h += '<div class="sec-title" style="margin-top:12px"><h2 style="font-size:14px">الحاضرون في كل دورة حسب الفئة</h2></div>';
    h += '<div class="table-wrap"><table class="rep"><thead><tr><th>الدورة</th>';
    st.cats.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
    h += '<th>غير محدد</th><th>الإجمالي</th></tr></thead><tbody>';
    st.byCourse.forEach(function (b) {
      h += '<tr><td>' + esc(b.course.name) + '</td>';
      st.cats.forEach(function (c) { h += '<td>' + (b.per[c] || 0) + '</td>'; });
      h += '<td>' + b.blank + '</td><td><b>' + b.total + '</b></td></tr>';
    });
    h += '</tbody></table></div>';
  }
  var cols1 = ['الفئة', 'العدد'];
  var rows1 = st.cats.map(function (c) { return [c, st.totals[c] || 0]; });
  rows1.push(['غير محدد', st.blank]);
  modal('توزيع الفئات', h, [
    { label: '📊 Excel', cls: 'ghost', onClick: function () { exportTable('توزيع فئات المتدربين', cols1, rows1, 'xlsx'); } },
    { label: '🖨 طباعة', cls: 'ghost', onClick: function () {
        var cols = ['الدورة'].concat(st.cats).concat(['غير محدد', 'الإجمالي']);
        var rows = st.byCourse.map(function (b) {
          return [b.course.name].concat(st.cats.map(function (c) { return b.per[c] || 0; })).concat([b.blank, b.total]);
        });
        exportTable('توزيع الحاضرين على الفئات', cols, rows, 'pdf');
      } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
}

/* ============ التنبيهات ============ */
function viewAlerts() {
  var box = el('div');
  var card = el('div', 'card');
  var unread = (DB.alerts || []).filter(function (a) { return a.status === 'new'; });
  card.appendChild(secTitle('التنبيهات', unread.length + ' جديد'));
  if (!unread.length) card.appendChild(el('div', 'empty', '<span class="e">🔔</span>لا توجد تنبيهات جديدة'));
  unread.forEach(function (a) {
    var it = alertItem(a);
    it.classList.add('clickable');
    it.onclick = function () {
      call('setAlertStatus', { id: a.id, status: 'read' }).then(function () {
        a.status = 'read'; render();
      });
    };
    card.appendChild(it);
  });
  box.appendChild(card);

  var old = (DB.alerts || []).filter(function (a) { return a.status !== 'new'; }).slice(0, 40);
  if (old.length) {
    var c2 = el('div', 'card');
    c2.appendChild(secTitle('تنبيهات سابقة', old.length));
    old.forEach(function (a) { c2.appendChild(alertItem(a)); });
    box.appendChild(c2);
  }
  var test = el('button', 'btn ghost block', '🔔 إرسال تنبيه تجريبي');
  test.onclick = function () {
    test.disabled = true;
    call('alertTest').then(function (r) {
      test.disabled = false;
      if (r.ok) { toast('تم إرسال تنبيه تجريبي على البريد'); loadAll(true); }
      else toast(r.error || 'خطأ', true);
    });
  };
  box.appendChild(test);
  return box;
}

/* ============ الإعدادات ============ */
function viewSettings() {
  var s = DB.settings || {};
  var box = el('div');
  var card = el('div', 'card');
  card.appendChild(secTitle('إعدادات التنبيهات'));
  card.innerHTML +=
    '<div class="field"><label>إيميلات التنبيهات (مفصولة بفاصلة)</label><input id="sEmails" value="' + esc(s.alertEmails) + '"></div>' +
    '<div class="field"><label>التنبيهات مفعّلة</label><select id="sEnabled"><option value="true"' + (s.alertsEnabled !== 'false' ? ' selected' : '') + '>نعم</option><option value="false"' + (s.alertsEnabled === 'false' ? ' selected' : '') + '>لا</option></select></div>' +
    '<div class="field"><label>تنبيهات البريد</label><select id="sEmail"><option value="true"' + (s.emailAlerts !== 'false' ? ' selected' : '') + '>نعم</option><option value="false"' + (s.emailAlerts === 'false' ? ' selected' : '') + '>لا</option></select></div>' +
    '<div class="field"><label>تنبيهات التقويم (إشعار على الموبايل)</label><select id="sCal"><option value="true"' + (s.calendarAlerts !== 'false' ? ' selected' : '') + '>نعم</option><option value="false"' + (s.calendarAlerts === 'false' ? ' selected' : '') + '>لا</option></select></div>' +
    '<div class="field"><label>ملخص يومي ٧ صباحًا</label><select id="sDigest"><option value="true"' + (s.dailyDigest !== 'false' ? ' selected' : '') + '>نعم</option><option value="false"' + (s.dailyDigest === 'false' ? ' selected' : '') + '>لا</option></select></div>' +
    '<div class="field"><label>تذكير الدورة قبل (أيام مفصولة بفاصلة)</label><input id="sLead" value="' + esc(s.leadDays) + '"></div>' +
    '<div class="field"><label>تذكير المهمة قبل (أيام)</label><input id="sTaskLead" value="' + esc(s.taskLeadDays) + '"></div>' +
    '<div class="field"><label>تذكير التقرير قبل (أيام)</label><input id="sReportLead" value="' + esc(s.reportLeadDays) + '"></div>' +
    '<div class="field"><label>اسم المسؤول</label><input id="sOwner" value="' + esc(s.ownerName) + '"></div>';
  var save = el('button', 'btn block', 'حفظ الإعدادات');
  save.onclick = function () {
    save.disabled = true;
    call('saveSettings', { data: {
      alertEmails: $('sEmails').value, alertsEnabled: $('sEnabled').value, emailAlerts: $('sEmail').value,
      calendarAlerts: $('sCal').value, dailyDigest: $('sDigest').value, leadDays: $('sLead').value,
      taskLeadDays: $('sTaskLead').value, reportLeadDays: $('sReportLead').value, ownerName: $('sOwner').value
    } }).then(function (r) {
      save.disabled = false;
      if (r.ok) { DB.settings = r.settings; toast('تم الحفظ'); }
      else toast(r.error || 'خطأ', true);
    });
  };
  card.appendChild(save);
  box.appendChild(card);

  /* ---- الرقم السري ---- */
  var pinCard = el('div', 'card');
  pinCard.appendChild(secTitle('الرقم السري', ''));
  addHtml(pinCard,
    '<div style="font-size:11.5px;color:#5b7284;line-height:1.8;margin-bottom:8px">' +
    'غيّر الرقم السري اللي بتدخل بيه. أول ما تحفظ الرقم الجديد، الرقم القديم بيلغي نفسه فورًا. ' +
    'الرقم من ٤ إلى ٨ أرقام، ومش رقم سهل زي 1111 أو 1234.</div>' +
    '<div class="field"><label>الرقم السري الحالي</label><input class="inp" id="pinCur" type="password" inputmode="numeric" maxlength="8" dir="ltr" autocomplete="off"></div>' +
    '<div class="field"><label>الرقم الجديد</label><input class="inp" id="pinNew" type="password" inputmode="numeric" maxlength="8" dir="ltr" autocomplete="off"></div>' +
    '<div class="field"><label>تأكيد الرقم الجديد</label><input class="inp" id="pinNew2" type="password" inputmode="numeric" maxlength="8" dir="ltr" autocomplete="off"></div>' +
    '<div class="auth-link" id="pinUsePass" style="font-size:12px">معايا كلمة سر الحساب بدل الرقم الحالي</div>' +
    '<div id="pinPassWrap" class="hide" style="margin-top:8px">' +
      '<div class="field"><label>البريد الإلكتروني</label><input class="inp" id="pinEmail" type="email" dir="ltr" autocomplete="username"></div>' +
      '<div class="field"><label>كلمة سر الحساب</label><input class="inp" id="pinPass" type="password" dir="ltr" autocomplete="current-password"></div>' +
    '</div>');
  var pinBtn = el('button', 'btn block', '🔑 تغيير الرقم السري');
  pinBtn.style.marginTop = '8px';
  pinBtn.onclick = function () {
    var cur = ($('pinCur').value || '').trim();
    var np = ($('pinNew').value || '').trim();
    var np2 = ($('pinNew2').value || '').trim();
    var em = ($('pinEmail') ? $('pinEmail').value : '').trim();
    var pw = ($('pinPass') ? $('pinPass').value : '');
    if (!/^\d{4,8}$/.test(np)) { toast('الرقم الجديد لازم من ٤ إلى ٨ أرقام', true); return; }
    if (np !== np2) { toast('الرقمين الجديدين مش متطابقين', true); return; }
    if (/^(\d)\1+$/.test(np)) { toast('الرقم ده سهل جدًا (أرقام متكررة) — اختار رقم تاني', true); return; }
    if (/^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)/.test(np)) { toast('الرقم ده سهل (تسلسل) — اختار رقم تاني', true); return; }
    var verify;
    if (em && pw) {
      verify = call('loginPassword', { email: em, password: pw }).then(function (r) {
        if (!r || !r.ok) throw new Error(r && r.error ? r.error : 'البريد أو كلمة السر غلط');
        return true;
      });
    } else {
      if (!/^\d{4,8}$/.test(cur)) { toast('اكتب الرقم السري الحالي الأول', true); return; }
      verify = call('login', { pin: cur }).then(function (r) {
        if (!r || !r.ok) throw new Error('الرقم السري الحالي غلط');
        return true;
      });
    }
    pinBtn.disabled = true;
    verify.then(function () {
      return call('changePin', { newPin: np });
    }).then(function (r) {
      pinBtn.disabled = false;
      if (!r || !r.ok) { toast((r && r.error) || 'تعذر تغيير الرقم', true); return; }
      try { localStorage.removeItem(LS_PIN); } catch (e) {}
      $('pinCur').value = ''; $('pinNew').value = ''; $('pinNew2').value = '';
      modal('تم تغيير الرقم السري', '<div style="font-size:13px;line-height:1.9">' +
        'الرقم السري الجديد اتحفظ (مشفّر على الخادم، ومش بيظهر في أي شاشة).<br>' +
        'الرقم القديم اتلغى فورًا ومبقاش ينفع في الدخول — استخدم الرقم الجديد من المرة الجاية.</div>',
        [{ label: 'تمام', onClick: closeModal }]);
      toast('تم تغيير الرقم السري');
    }).catch(function (e) {
      pinBtn.disabled = false;
      toast(e && e.message ? e.message : 'تعذر تغيير الرقم', true);
    });
  };
  pinCard.appendChild(pinBtn);
  addHtml(pinCard, '<div style="font-size:11px;color:#5b7284;margin-top:8px">نسيت الرقم الحالي؟ استخدم «معايا كلمة سر الحساب» فوق، أو «نسيت كلمة السر» من شاشة الدخول.</div>');
  box.appendChild(pinCard);
  var usePass = pinCard.querySelector('#pinUsePass');
  if (usePass) usePass.onclick = function () { pinCard.querySelector('#pinPassWrap').classList.toggle('hide'); };

  var bk = el('div', 'card');
  bk.appendChild(secTitle('النسخ الاحتياطي والاستعادة'));
  var b1 = el('button', 'btn ghost block', '💾 نسخة احتياطية كاملة الآن');
  b1.style.marginBottom = '8px';
  b1.onclick = function () {
    b1.disabled = true;
    toast('جارٍ إنشاء النسخة…');
    call('backup').then(function (r) {
      b1.disabled = false;
      if (!r || !r.ok) { toast((r && r.error) || 'خطأ', true); return; }
      try { localStorage.setItem('agenda_lastBackup', String(Date.now())); } catch (e) {}
      openBackupResult(r);
    }).catch(function (e) { b1.disabled = false; toast('تعذر الاتصال: ' + e.message, true); });
  };
  bk.appendChild(b1);
  var b2 = el('button', 'btn gray block', '📂 عرض النسخ السابقة والاستعادة');
  b2.onclick = openBackups;
  bk.appendChild(b2);
  addHtml(bk, '<div class="hint" style="margin-top:8px;font-size:11.5px;color:var(--muted)">النسخ تُحفظ في مجلد «' + esc('أجندة التدريب — نسخ احتياطية') + '» على Google Drive.</div>');
  box.appendChild(bk);

  var ab = el('div', 'card');
  ab.appendChild(secTitle('عن التطبيق'));
  addHtml(ab, '<div style="font-size:12.5px;color:var(--muted);line-height:1.8">أجندة مسؤول التدريب — إدارة سلامة المرضى بمديرية الشؤون الصحية بمطروح<br>' +
    'الإصدار: ' + esc(DB.version || '1.0.0') + '<br>' +
    'البيانات محفوظة في Google Sheets على حساب التدريب، والتنبيهات تعمل من الخادم كل ١٥ دقيقة حتى لو كان التطبيق مغلقًا.</div>');
  var out = el('button', 'btn danger block', '🚪 خروج');
  out.style.marginTop = '10px';
  out.onclick = function () { doLogout(); };
  ab.appendChild(out);
  box.appendChild(ab);
  return box;
}

function openBackupResult(r) {
  var dl = 'https://docs.google.com/spreadsheets/d/' + r.fileId + '/export?format=xlsx';
  var h = '<div style="font-size:13px;line-height:1.9">' +
    '<div>تم إنشاء نسخة كاملة من قاعدة البيانات (' + esc(r.name) + ') فيها كل الجداول: الدورات، الترشيحات، المتدربون، المهام، الزيارات، التقارير، التنبيهات.</div>' +
    '<div style="color:#5b6b76;font-size:12px;margin-top:6px">«تنزيل على الجهاز» يحفظ ملف Excel واحد على جهازك. النسخة نفسها محفوظة أيضًا في مجلد النسخ على الدرايف.</div></div>';
  modal('نسخة احتياطية', h, [
    { label: '⬇️ تنزيل على الجهاز', cls: '', onClick: function () { window.open(dl, '_blank'); closeModal(); } },
    { label: 'فتح في الدرايف', cls: 'ghost', onClick: function () { window.open(r.url, '_blank'); closeModal(); } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
}

function maybeAutoBackup() {
  try {
    var last = Number(localStorage.getItem('agenda_lastBackup') || 0);
    if (last && (Date.now() - last) < 6.5 * 86400000) return;
    localStorage.setItem('agenda_lastBackup', String(Date.now()));
    call('backup').then(function (r) {
      if (r && r.ok) { toast('تم إنشاء نسخة احتياطية تلقائية على الدرايف'); }
      else { try { localStorage.removeItem('agenda_lastBackup'); } catch (e) {} }
    }).catch(function () { try { localStorage.removeItem('agenda_lastBackup'); } catch (e) {} });
  } catch (e) {}
}

function openBackups() {
  modal('النسخ الاحتياطية', '<div class="empty"><span class="e">⏳</span>جارٍ التحميل…</div>', [{ label: 'إغلاق', cls: 'gray', onClick: closeModal }]);
  call('listBackups').then(function (r) {
    var content = $('modalRoot').querySelector('.content');
    if (!content) return;
    if (!r.ok || !r.backups.length) { content.innerHTML = '<div class="empty">لا توجد نسخ بعد</div>'; return; }
    content.innerHTML = '';
    r.backups.forEach(function (b) {
      var it = el('div', 'item');
      it.innerHTML = '<div class="body"><div class="t">' + esc(b.name) + '</div>' +
        '<div class="s">' + esc(String(b.date).substring(0, 10)) + '</div></div>';
      var open = el('button', 'btn ghost sm', 'فتح');
      open.onclick = function () { window.open(b.url, '_blank'); };
      var rs = el('button', 'btn danger sm', 'استعادة');
      rs.onclick = function () { confirmDelete('استعادة نسخة', 'سيتم استبدال البيانات الحالية ببيانات هذه النسخة. متأكد؟', function () {
        call('restoreBackup', { fileId: b.fileId }).then(function (x) {
          if (x.ok) { toast('تمت الاستعادة'); loadAll(true); } else toast(x.error || 'خطأ', true);
        });
      }); };
      it.appendChild(open); it.appendChild(rs);
      content.appendChild(it);
    });
  });
}

/* ============ المزيد ============ */
function viewMore() {
  var box = el('div');
  var card = el('div', 'card');
  var items = [
    ['sheet', '📋', 'بيانات المتدربين (الورقة الرسمية)', 'لكل دورة — عرض وطباعة وتصدير'],
    ['trainees', '👥', 'قاعدة المتدربين', (DB.trainees || []).length + ' متدرب'],
    ['tasks', '✅', 'المهام', (DB.tasks || []).filter(function (t) { return t.status !== 'done'; }).length + ' مفتوحة'],
    ['visits', '🏥', 'الزيارات والمتابعة', (DB.visits || []).length + ' زيارة'],
    ['annual', '📅', 'التقرير السنوي', 'مؤشرات ورسوم حسب الشهر والإدارة'],
    ['plan2027', '🗓️', 'الخطة السنوية ٢٠٢٧', 'الأنشطة التسعة وخريطة الشهور والمعايير'],
    ['docs', '📁', 'المستندات', 'ملفاتك المرفوعة — بحث وعرض وتنزيل'],
    ['followup', '📈', 'متابعة الدورات (نسب)', 'المستهدف · المرشحون · الحضور · النسب'],
    ['reports', '📊', 'التقارير', 'تصدير Excel و PDF'],
    ['alerts', '🔔', 'التنبيهات', (DB.alerts || []).filter(function (a) { return a.status === 'new'; }).length + ' جديد'],
    ['search', '🔍', 'البحث الشامل', 'دورات · متدربون · مهام · زيارات'],
    ['settings', '⚙️', 'الإعدادات والنسخ الاحتياطي', '']
  ];
  items.forEach(function (it) {
    var d = el('div', 'item clickable');
    d.innerHTML = '<div style="width:34px;height:34px;border-radius:10px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:16px">' + it[1] + '</div>' +
      '<div class="body"><div class="t">' + it[2] + '</div><div class="s">' + esc(it[3]) + '</div></div>';
    d.onclick = function () { go(it[0]); };
    card.appendChild(d);
  });
  box.appendChild(card);
  return box;
}

/* ============ البحث ============ */
function viewSearch() {
  var box = el('div');
  var sb = el('div', 'searchbox');
  sb.innerHTML = '<input id="sq" placeholder="ابحث عن دورة، متدرب، مهمة، منشأة، تقرير…" value="' + esc(window._lastQ || '') + '">';
  box.appendChild(sb);
  var filt = el('div', 'card tight');
  filt.innerHTML = '<div class="row" style="gap:8px">' +
    '<select id="sy" style="flex:1;padding:9px;border-radius:10px;border:1.5px solid var(--line)"><option value="">كل السنوات</option></select>' +
    '<select id="sm" style="flex:1;padding:9px;border-radius:10px;border:1.5px solid var(--line)"><option value="">كل الشهور</option></select>' +
    '</div>';
  box.appendChild(filt);
  var ySel = filt.querySelector('#sy'), mSel = filt.querySelector('#sm');
  var years = {}; (DB.courses || []).forEach(function (c) { if (c.startDate) years[String(c.startDate).substring(0, 4)] = 1; });
  Object.keys(years).sort().reverse().forEach(function (y) { var o = el('option', null, y); o.value = y; ySel.appendChild(o); });
  AR_MONTHS.forEach(function (m, i) { var o = el('option', null, m); o.value = pad(i + 1); mSel.appendChild(o); });

  var res = el('div', 'card');
  box.appendChild(res);
  function run() {
    var q = sb.querySelector('#sq').value.trim();
    window._lastQ = q;
    res.innerHTML = '<div class="empty"><span class="e">⏳</span>جارٍ البحث…</div>';
    call('search', { q: q, year: ySel.value, month: mSel.value }).then(function (r) {
      res.innerHTML = '';
      if (!r.ok) { toast(r.error || 'خطأ', true); return; }
      res.appendChild(secTitle('نتائج البحث', r.count));
      if (!r.results.length) res.appendChild(el('div', 'empty', '<span class="e">🔍</span>لا توجد نتائج'));
      r.results.forEach(function (x) {
        var it = el('div', 'item clickable');
        var icon = x.type === 'course' ? '🎓' : x.type === 'trainee' ? '👤' : x.type === 'task' ? '✅' : x.type === 'visit' ? '🏥' : x.type === 'report' ? '📄' : '📝';
        it.innerHTML = '<div style="width:32px;height:32px;border-radius:9px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:15px">' + icon + '</div>' +
          '<div class="body"><div class="t">' + esc(x.title) + '</div><div class="s">' + esc(x.sub) + '</div></div>';
        it.onclick = function () {
          if (x.type === 'course') openCourse(x.id);
          else if (x.type === 'trainee') { var t = DB.trainees.filter(function (y) { return y.id === x.id; })[0]; if (t) openTraineeRecord(t); }
          else if (x.type === 'task') openTask(x.id);
          else if (x.type === 'visit') openVisit(x.id);
          else if (x.type === 'report') openReport(x.id);
          else if (x.type === 'nomination') { var c = DB.courses.filter(function (y) { return y.id === x.id; })[0]; }
        };
        res.appendChild(it);
      });
    });
  }
  var t; sb.querySelector('#sq').oninput = function () { clearTimeout(t); t = setTimeout(run, 450); };
  ySel.onchange = run; mSel.onchange = run;
  if (window._lastQ) run();
  return box;
}

/* ============ تثبيت التطبيق ============ */
var deferredPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault(); deferredPrompt = e;
  var b = $('btnInstall'); if (b) b.style.display = 'flex';
});
window.addEventListener('appinstalled', function () {
  toast('تم تثبيت التطبيق على جهازك');
  var b = $('btnInstall'); if (b) b.style.display = 'none';
});

/* ============ بدء التشغيل ============ */
var GIS_TRIES = 0;
var GOOGLE_ENABLED = false;
function initGoogle() {
  if (!GOOGLE_ENABLED) { var gb = $('gbtn'); if (gb) gb.style.display = 'none'; if ($('pinBox')) $('pinBox').classList.remove('hide'); return; }
  if (!(window.google && google.accounts && google.accounts.id)) {
    if (GIS_TRIES++ < 60) { setTimeout(initGoogle, 300); }
    else { $('loginErr').textContent = 'تعذر تحميل الدخول بجوجل — تأكد من الاتصال بالإنترنت'; }
    return;
  }
  try {
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: onGoogleCredential,
      auto_select: false,
      cancel_on_tap_outside: true
    });
    var el = $('gbtn');
    el.innerHTML = '';
    google.accounts.id.renderButton(el, { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'ar' });
  } catch (e) { $('loginErr').textContent = 'تعذر تهيئة الدخول بجوجل'; }
  if ($('pinBox')) $('pinBox').classList.remove('hide');
}

function onGoogleCredential(resp) {
  var idToken = resp && resp.credential;
  $('loginErr').textContent = '';
  if (!idToken) { $('loginErr').textContent = 'تعذر الدخول بحساب جوجل'; return; }
  call('authWithGoogle', { idToken: idToken }).then(function (r) {
    if (!r || !r.ok) { $('loginErr').textContent = (r && r.error) || 'هذا الحساب غير مسموح له باستخدام التطبيق'; return; }
    TOKEN = r.token;
    try { localStorage.setItem(LS_TOKEN, TOKEN); } catch (e) {}
    $('login').classList.add('hide');
    $('app').classList.remove('hide');
    loadAll();
  }).catch(function (e) { $('loginErr').textContent = 'تعذر الاتصال: ' + e.message; });
}

function boot() {
  $('loginBtn').onclick = doLogin;
  var eye = $('pinEye');
  if (eye) eye.onclick = function () {
    var inp = $('pinInput');
    if (!inp) return;
    var show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    eye.textContent = show ? '\ud83d\ude48' : '\ud83d\udc41';
  };
  $('pinInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  document.querySelectorAll('#nav button').forEach(function (b) {
    b.onclick = function () { go(b.getAttribute('data-view')); };
  });
  $('btnAlerts').onclick = function () { go('alerts'); };
  $('btnSearch').onclick = function () { go('search'); };
  $('btnInstall').onclick = function () {
    if (!deferredPrompt) { toast('من قائمة المتصفح اختر «إضافة إلى الشاشة الرئيسية»'); return; }
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      try { reg.update(); } catch (e) {}
      if (reg.waiting) { try { reg.waiting.postMessage('SKIP_WAITING'); } catch (e) {} }
      if (reg.addEventListener) reg.addEventListener('updatefound', function () {
        try { if (reg.installing) reg.installing.postMessage('SKIP_WAITING'); } catch (e) {}
      });
    }).catch(function () {});
  }
  var saved = '';
  try { saved = localStorage.getItem(LS_TOKEN) || ''; } catch (e) {}
  if (saved) {
    TOKEN = saved;
    call('login').then(function (r) {
      if (r && r.ok) { $('login').classList.add('hide'); $('app').classList.remove('hide'); loadAll(); try { maybeAutoBackup(); } catch (e) {} }
      else { TOKEN = ''; try { localStorage.removeItem(LS_TOKEN); } catch (e) {} showLogin('انتهت الجلسة — سجّل الدخول بحساب جوجل'); initGoogle(); }
    }).catch(function () { showLogin('تعذر الاتصال بالخادم'); initGoogle(); });
  } else {
    showLogin();
    initGoogle();
  }
}
document.addEventListener('DOMContentLoaded', boot);

/* ============ بيانات المتدربين (ورقة رسمية لكل دورة) ============ */
var SHEET_COURSE = '';

var OFFICIAL_COLS = ['الاسم الرباعي','الرقم القومي','التليفون','البريد الألكتروني','هل يعمل بديوان عام الوزارة؟',
  'القطاع','الادارة','المحافظة','الادارة الطبية','المنشأة الطبية','المؤهل الأساسي','التخصص','الوظيفة',
  'الدرسات العليا في التخصص','الدرسات العليا في الادارة'];
var OFFICIAL_KEYS = ['name','nationalId','phone','email','isDiwan','sector','administration','governorate',
  'medicalAdmin','facility','qualification','specialization','job','higherSpec','higherMgmt'];

function sheetRows(courseId) {
  var tmap = {};
  (DB.trainees || []).forEach(function (t) { tmap[t.id] = t; });
  var rows = [];
  (DB.nominations || []).forEach(function (n) {
    if (String(n.courseId) !== String(courseId)) return;
    var t = tmap[n.traineeId];
    if (!t) return;
    rows.push({ nom: n, t: t });
  });
  rows.sort(function (a, b) { return String(a.t.id).localeCompare(String(b.t.id)); });
  return rows;
}

function viewSheet() {
  var box = el('div');
  if (!DB.courses || !DB.courses.length) {
    box.appendChild(el('div', 'card empty', '<span class="e">🎓</span>لا توجد دورات بعد'));
    return box;
  }
  if (!SHEET_COURSE) SHEET_COURSE = DB.courses[0].id;
  var cur = (DB.courses || []).filter(function (c) { return String(c.id) === String(SHEET_COURSE); })[0] || DB.courses[0];

  var sel = el('div', 'card tight');
  sel.innerHTML = '<div class="field" style="margin:0"><label>الدورة</label><select id="sheetCourse">' +
    DB.courses.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (String(c.id) === String(SHEET_COURSE) ? ' selected' : '') + '>' +
        esc(c.name) + ' — ' + esc(c.startDate || '') + '</option>';
    }).join('') + '</select></div>';
  box.appendChild(sel);
  sel.querySelector('#sheetCourse').onchange = function () { SHEET_COURSE = this.value; render(); };

  var rows = sheetRows(cur.id);
  var head = el('div', 'sec-title');
  head.innerHTML = '<h2>' + esc(cur.name) + '</h2><span class="count">' + rows.length + ' متدرب</span>';
  box.appendChild(head);

  var bar = el('div', 'row no-print');
  bar.style.marginBottom = '10px';
  var pr = el('button', 'btn ghost sm', '🖨 طباعة');
  pr.onclick = function () { printSheet(cur, rows); };
  bar.appendChild(pr);
  var ex = el('button', 'btn sm', '📊 تصدير Excel');
  ex.onclick = function () {
    exportAny('nominationSheet', { courseId: cur.id }, 'xlsx');
  };
  bar.appendChild(ex);
  box.appendChild(bar);

  if (!rows.length) {
    box.appendChild(el('div', 'card empty', '<span class="e">👥</span>لا يوجد مرشحون في هذه الدورة'));
    return box;
  }

  var card = el('div', 'card');
  card.style.padding = '8px';
  var wrap = el('div', 'table-wrap');
  var tbl = el('table', 'rep');
  var thead = el('thead');
  var tr = el('tr');
  OFFICIAL_COLS.forEach(function (c) { tr.appendChild(el('th', null, esc(c))); });
  thead.appendChild(tr); tbl.appendChild(thead);
  var tbody = el('tbody');
  rows.forEach(function (r) {
    var row = el('tr');
    OFFICIAL_KEYS.forEach(function (k) {
      var v = r.t[k] === undefined || r.t[k] === null ? '' : String(r.t[k]);
      row.appendChild(el('td', null, esc(v)));
    });
    tbody.appendChild(row);
  });
  tbl.appendChild(tbody);
  wrap.appendChild(tbl);
  card.appendChild(wrap);
  box.appendChild(card);

  var hint = el('div');
  hint.style.cssText = 'font-size:11.5px;color:var(--muted);margin-top:8px;text-align:center';
  hint.textContent = 'اسحب الجدول يمين وشمال لرؤية كل الأعمدة';
  box.appendChild(hint);
  return box;
}

function printSheet(course, rows) {
  var h = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' + esc(course.name) + '</title><style>' +
    'body{font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl;padding:10px}' +
    'h1{font-size:15px;color:#0f3d5c;margin:0 0 2px}.sub{color:#68808f;font-size:11px;margin-bottom:8px}' +
    'table{width:100%;border-collapse:collapse;font-size:8.5px}th{background:#0f3d5c;color:#fff;padding:4px;text-align:right;border:1px solid #9bb0be}' +
    'td{padding:3px 4px;border:1px solid #cbd8e1;text-align:right}' +
    '@media print{@page{size:A4 landscape;margin:8mm}thead{display:table-header-group}tr{page-break-inside:avoid}}' +
    '</style></head><body><h1>' + esc(course.name) + '</h1>' +
    '<div class="sub">إدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح · ' + esc(course.startDate || '') +
    (course.endDate && course.endDate !== course.startDate ? ' إلى ' + esc(course.endDate) : '') +
    ' · عدد المتدربين: ' + rows.length + '</div><table><thead><tr>';
  OFFICIAL_COLS.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
  h += '</tr></thead><tbody>';
  rows.forEach(function (r) {
    h += '<tr>';
    OFFICIAL_KEYS.forEach(function (k) { h += '<td>' + esc(r.t[k] || '') + '</td>'; });
    h += '</tr>';
  });
  h += '</tbody></table><script>window.onload=function(){setTimeout(function(){window.print()},350)}<\/script></body></html>';
  if (!openPrintWindow(h)) toast('تعذر فتح نافذة الطباعة — جرّبي من متصفح آخر', true);
}
/* ============ شاشة الدخول: بريد إلكتروني + كلمة سر ============ */
var AUTH_STATE = { hasPassword: false, needSetup: true, pinEnabled: true, minLength: 8 };
var AUTH_MODE = 'pin';
var AUTH_VIEW = 'login'; /* login | create | forgot | reset */

function authErr(msg) { var e = $('loginErr'); if (e) e.textContent = msg || ''; }
function authBusy(b) {
  var bs = document.querySelectorAll('#login .btn');
  for (var i = 0; i < bs.length; i++) bs[i].disabled = !!b;
}
function aVal(id) { var e = $(id); return e ? String(e.value || '').trim() : ''; }

function authAfterLogin(r) {
  TOKEN = r.token || '';
  PIN = '';
  try { localStorage.setItem(LS_TOKEN, TOKEN); localStorage.removeItem(LS_PIN); } catch (e) {}
  $('login').classList.add('hide');
  $('app').classList.remove('hide');
  loadAll();
  try { maybeAutoBackup(); } catch (e) {}
  var keep = function () {
    if (!TOKEN) return;
    $('login').classList.add('hide');
    $('app').classList.remove('hide');
  };
  setTimeout(keep, 400); setTimeout(keep, 1500); setTimeout(keep, 3500);
}

function authRender() {
  var card = document.querySelector('#login .login-card');
  if (!card) return;
  var tabs = '<div class="auth-tabs">' +
    '<button type="button" data-m="password" class="' + (AUTH_MODE === 'password' ? 'on' : '') + '">البريد وكلمة السر</button>' +
    '<button type="button" data-m="pin" class="' + (AUTH_MODE === 'pin' ? 'on' : '') + '">الرقم السري</button>' +
    '</div>';
  var body = '';
  if (AUTH_MODE === 'pin') {
    body = '<div class="pin-wrap">' +
      '<input id="pinInput" class="pin-input" type="password" inputmode="text" maxlength="24" placeholder="الرقم السري" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" dir="ltr">' +
      '<button type="button" class="pin-eye" id="pinEye" aria-label="إظهار">👁</button></div>' +
      '<button class="btn block" id="loginBtn" style="margin-top:6px">دخول بالرقم السري</button>';
  } else if (AUTH_VIEW === 'create') {
    body = '<div class="auth-hint" style="font-weight:700;color:#0f3d5c">لسه مفيش كلمة سر — اعمليها الأول</div>' +
      '<input id="aEmail" class="inp" type="email" inputmode="email" dir="ltr" placeholder="البريد الإلكتروني" autocomplete="username">' +
      '<input id="aPin" class="inp" type="password" dir="ltr" placeholder="الرقم السري الحالي (للتأكيد)" autocomplete="off">' +
      '<input id="aPass" class="inp" type="password" dir="ltr" placeholder="كلمة السر الجديدة" autocomplete="new-password">' +
      '<input id="aPass2" class="inp" type="password" dir="ltr" placeholder="تأكيد كلمة السر" autocomplete="new-password">' +
      '<div class="auth-hint">' + AUTH_STATE.minLength + ' حروف على الأقل، وفيها رقم وحرف.</div>' +
      '<button class="btn block" id="aGo">إنشاء كلمة السر والدخول</button>' +
      '<div class="auth-link" id="aBack">رجوع</div>';
  } else if (AUTH_VIEW === 'forgot') {
    body = '<div class="auth-hint">اكتب بريدك، وهيوصلك كود من 6 أرقام على الإيميل.</div>' +
      '<input id="aEmail" class="inp" type="email" inputmode="email" dir="ltr" placeholder="البريد الإلكتروني">' +
      '<button class="btn block" id="aGo">أرسل الكود</button>' +
      '<div class="auth-link" id="aBack">رجوع</div>';
  } else if (AUTH_VIEW === 'reset') {
    body = '<div class="auth-hint">وصل الكود على بريدك. اكتبه وحدد كلمة السر الجديدة.</div>' +
      '<input id="aEmail" class="inp" type="email" inputmode="email" dir="ltr" placeholder="البريد الإلكتروني">' +
      '<input id="aCode" class="inp" type="tel" inputmode="numeric" dir="ltr" placeholder="الكود" maxlength="6">' +
      '<input id="aPass" class="inp" type="password" dir="ltr" placeholder="كلمة السر الجديدة">' +
      '<button class="btn block" id="aGo">حفظ ودخول</button>' +
      '<div class="auth-link" id="aBack">رجوع</div>';
  } else {
    body = '<input id="aEmail" class="inp" type="email" inputmode="email" dir="ltr" placeholder="البريد الإلكتروني" autocomplete="username">' +
      '<input id="aPass" class="inp" type="password" dir="ltr" placeholder="كلمة السر" autocomplete="current-password">' +
      '<button class="btn block" id="aGo">دخول</button>' +
      '<div class="auth-row"><span class="auth-link" id="aForgot">نسيت كلمة السر</span>' +
      (AUTH_STATE.needSetup ? '<span class="auth-link" id="aCreate">إنشاء كلمة السر</span>' : '') + '</div>';
  }
  card.innerHTML = '<div class="logo"><img src="logo.png" alt="شعار منظومة التدريب"></div>' +
    '<h1>أجندة مسؤول التدريب</h1>' +
    '<p>إدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح</p>' +
    tabs + body +
    '<div class="login-err" id="loginErr"></div>' +
    '<div class="pin-warn">الدخول لحسابك المسجّل فقط. بيانات المتدربين محفوظة على سيرفر جوجل ولا تُعرض لأي شخص بدون كلمة السر.</div>';
  authWire();
}

function authWire() {
  var tabs = document.querySelectorAll('#authTabs button, .auth-tabs button');
  for (var i = 0; i < tabs.length; i++) {
    tabs[i].onclick = function () { AUTH_MODE = this.getAttribute('data-m'); AUTH_VIEW = 'login'; authRender(); };
  }
  var eye = $('pinEye');
  if (eye) eye.onclick = function () {
    var inp = $('pinInput'); if (!inp) return;
    var show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    eye.textContent = show ? '🙈' : '👁';
  };
  var lb = $('loginBtn');
  if (lb) lb.onclick = function () {
    var pin = aVal('pinInput');
    if (!pin) { authErr('أدخل الرقم السري'); return; }
    authBusy(true); authErr('');
    PIN = pin; TOKEN = '';
    call('whoami').then(function (r) {
      authBusy(false);
      if (!r || !r.ok) { PIN = ''; authErr((r && r.error) || 'الرقم غير صحيح'); return; }
      try { localStorage.setItem(LS_PIN, pin); localStorage.removeItem(LS_TOKEN); } catch (e) {}
      $('login').classList.add('hide');
      $('app').classList.remove('hide');
      loadAll();
    }).catch(function (e) { authBusy(false); PIN = ''; authErr('تعذر الاتصال: ' + e.message); });
  };
  var go = $('aGo');
  if (go) go.onclick = function () {
    authErr('');
    if (AUTH_VIEW === 'forgot') {
      var em = aVal('aEmail');
      if (!em) { authErr('اكتب البريد'); return; }
      authBusy(true);
      call('forgotPassword', { email: em }).then(function (r) {
        authBusy(false);
        if (!r || !r.ok) { authErr((r && r.error) || 'تعذر إرسال الكود'); return; }
        AUTH_VIEW = 'reset'; authRender();
        var e2 = $('aEmail'); if (e2) e2.value = em;
        authErr(r.message || 'لو البريد مسجّل هيوصلك كود');
      }).catch(function (e) { authBusy(false); authErr('تعذر الاتصال: ' + e.message); });
      return;
    }
    if (AUTH_VIEW === 'reset') {
      var em2 = aVal('aEmail'), code = aVal('aCode'), pw = aVal('aPass');
      if (!em2 || !code || !pw) { authErr('اكمل البيانات'); return; }
      authBusy(true);
      call('resetPassword', { email: em2, code: code, password: pw }).then(function (r) {
        authBusy(false);
        if (!r || !r.ok) { authErr((r && r.error) || 'تعذر الحفظ'); return; }
        authAfterLogin(r);
      }).catch(function (e) { authBusy(false); authErr('تعذر الاتصال: ' + e.message); });
      return;
    }
    if (AUTH_VIEW === 'create') {
      var em3 = aVal('aEmail'), p1 = aVal('aPass'), p2 = aVal('aPass2'), pn = aVal('aPin');
      if (!em3 || !p1 || !pn) { authErr('اكمل البيانات'); return; }
      if (p1 !== p2) { authErr('كلمتا السر غير متطابقتين'); return; }
      authBusy(true);
      call('registerPassword', { email: em3, password: p1, password2: p2, pin: pn }).then(function (r) {
        authBusy(false);
        if (!r || !r.ok) { authErr((r && r.error) || 'تعذر إنشاء كلمة السر'); return; }
        authAfterLogin(r);
      }).catch(function (e) { authBusy(false); authErr('تعذر الاتصال: ' + e.message); });
      return;
    }
    if (!AUTH_STATE.hasPassword) { AUTH_VIEW = 'create'; authRender(); authErr('لسه مفيش كلمة سر — اعمليها الأول'); return; }
    var em4 = aVal('aEmail'), pw4 = aVal('aPass');
    if (!em4 || !pw4) { authErr('اكتب البريد وكلمة السر'); return; }
    authBusy(true);
    call('loginPassword', { email: em4, password: pw4 }).then(function (r) {
      authBusy(false);
      if (!r || !r.ok) { authErr((r && r.error) || 'البريد أو كلمة السر غير صحيحة'); return; }
      authAfterLogin(r);
    }).catch(function (e) { authBusy(false); authErr('تعذر الاتصال: ' + e.message); });
  };
  var f = $('aForgot'); if (f) f.onclick = function () { AUTH_VIEW = 'forgot'; authRender(); };
  var c = $('aCreate'); if (c) c.onclick = function () { AUTH_VIEW = 'create'; authRender(); };
  var b = $('aBack'); if (b) b.onclick = function () { AUTH_VIEW = 'login'; authRender(); };
}

function doLogout() {
  TOKEN = '';
  PIN = '';
  try { localStorage.removeItem(LS_TOKEN); } catch (e) {}
  try { localStorage.removeItem(LS_PIN); } catch (e) {}
  try { sessionStorage.clear(); } catch (e) {}
  try { DB = null; } catch (e) {}
  try { closeModal(); } catch (e) {}
  try { var v = $('view'); if (v) v.innerHTML = ''; } catch (e) {}
  try { $('app').classList.add('hide'); } catch (e) {}
  AUTH_VIEW = 'login';
  AUTH_MODE = 'pin';
  try { $('login').classList.remove('hide'); } catch (e) {}
  try { authRender(); } catch (e) {}
  try { authInit(); } catch (e) {}
}

function authInit() {
  var settled = false;
  var fallback = setTimeout(function () {
    if (settled) return;
    if (TOKEN) return;
    try { $('login').classList.remove('hide'); $('app').classList.add('hide'); } catch (e) {}
    try { authRender(); } catch (e) {}
  }, 3500);
  call('authState').then(function (r) {
    if (r && r.ok) { AUTH_STATE = r; if (r.needSetup) AUTH_VIEW = 'create'; }
  }).catch(function () {}).then(function () {
    settled = true;
    try { clearTimeout(fallback); } catch (e) {}
    var saved = '';
    try { saved = localStorage.getItem(LS_TOKEN) || ''; } catch (e) {}
    if (saved) {
      TOKEN = saved;
      call('whoami').then(function (r) {
        if (r && r.ok) { $('login').classList.add('hide'); $('app').classList.remove('hide'); loadAll(); try { maybeAutoBackup(); } catch (e) {} }
        else { TOKEN = ''; try { localStorage.removeItem(LS_TOKEN); } catch (e) {} authRender(); }
      }).catch(function () { authRender(); });
      return;
    }
    authRender();
  });
}

document.addEventListener('DOMContentLoaded', function () { setTimeout(authInit, 0); });

/* ============ رفع كشف الحضور ومطابقة الأسماء ============ */
function openAttendance(courseId) {
  var course = (DB.courses || []).filter(function (c) { return String(c.id) === String(courseId); })[0];
  if (!course) { toast('اختر دورة أولًا', true); return; }
  var body =
    '<div class="field"><label>كشف الحضور</label>' +
      '<input type="file" id="attFile" accept=".xlsx,.xls,.csv,image/*,application/pdf">' +
      '<div class="hint" style="font-size:11.5px;color:#5b7284;margin-top:4px">ملف Excel أو CSV ← مطابقة تلقائية · صورة أو PDF ← تتعرض للمراجعة وتكتبي الأسماء بنفسك</div></div>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start;margin-top:8px">' +
      '<div id="attStage" style="flex:1 1 260px;min-width:220px"></div>' +
      '<div class="field" style="flex:1 1 220px;min-width:200px;margin:0"><label>الأسماء (اسم في كل سطر)</label>' +
        '<textarea id="attManual" rows="8" placeholder="اسم في كل سطر"></textarea>' +
        '<div class="hint" style="font-size:11.5px;color:#5b7284;margin-top:4px">لو الملف صورة: اكتبي الأسماء من الصورة هنا أو الصقيها، والمطابقة بتحصل بنفس طريقة الإكسل.</div></div>' +
    '</div>';
  var m = modal('رفع كشف الحضور — ' + course.name, body, [
    { label: 'مطابقة الأسماء', onClick: function (c, btn) { runMatch(course, c, btn); } }
  ]);
  m.querySelector('#attFile').onchange = function () { previewFile(this, m); };
}

var ATT_SHEET_RE = /\.(xlsx|xlsm|xlsb|xls|csv|tsv)$/i;
var ATT_IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|heic|heif|tif|tiff)$/i;
var ATT_PDF_RE = /\.pdf$/i;

function attKindOf(f) {
  var n = String((f && f.name) || '');
  var t = String((f && f.type) || '');
  if (ATT_SHEET_RE.test(n) || /spreadsheet|ms-excel|csv/i.test(t)) return 'sheet';
  if (ATT_PDF_RE.test(n) || /pdf/i.test(t)) return 'pdf';
  if (ATT_IMAGE_RE.test(n) || /^image\//i.test(t)) return 'image';
  return 'other';
}

function looksLikeTraineeName(v) {
  if (typeof v !== 'string') return false;
  var s = v.trim();
  if (s.length < 3 || s.length > 80) return false;
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd]/.test(s)) return false;
  var letters = (s.match(/[\u0600-\u06FFA-Za-z]/g) || []).length;
  var visible = s.replace(/\s/g, '').length;
  if (visible < 3) return false;
  if (letters / visible < 0.6) return false;
  return true;
}

function previewFile(input, scope) {
  var f = input.files && input.files[0];
  var stage = scope.querySelector('#attStage');
  scope._names = [];
  if (!f) { stage.innerHTML = ''; return; }
  var kind = attKindOf(f);

  if (kind === 'image' || kind === 'pdf') {
    var url = URL.createObjectURL(f);
    var prev = kind === 'image'
      ? '<img src="' + url + '" alt="" style="width:100%;max-height:360px;object-fit:contain;border-radius:10px;border:1px solid var(--line);background:#fff">'
      : '<iframe src="' + url + '" style="width:100%;height:360px;border:1px solid var(--line);border-radius:10px;background:#fff"></iframe>';
    stage.innerHTML = '<div class="card tight">' + prev +
      (kind === 'image'
        ? '<button class="btn sm" id="attOcrBtn" style="margin-top:8px">🔍 قراءة الأسماء من الصورة (على جهازك)</button>' +
          '<div id="attOcrStat" style="font-size:11.5px;color:#5b7284;line-height:1.8;margin-top:6px">القراءة بتتم جوه جهازك — مفيش أي صورة بتطلع من التطبيق، ومفيش مفتاح ولا اشتراك. ' +
          'خط الإيد بيتقرأ غلط كتير، فالأسماء لازم تتراجع وتتعدّل قبل المطابقة.</div>'
        : '<div style="font-size:12px;color:#5b7284;line-height:1.8;margin-top:8px"><b>الصورة معروضة للمراجعة فقط.</b> ' +
          'الـ PDF مش بيتقري تلقائيًا — لو عايزة القراءة التلقائية حوّلي الصفحة لصورة (JPG/PNG) وارفعيها هنا.</div>') +
      '<div style="font-size:11.5px;color:#5b7284;line-height:1.8;margin-top:8px">في الحالتين: اكتبي أو الصقي الأسماء في الخانة اللي جانبها (اسم في كل سطر) وهي هتتطابق مع قاعدة المتدربين زي ملف الإكسل بالظبط.</div></div>';
    if (kind === 'image') {
      var ob = stage.querySelector('#attOcrBtn');
      if (ob) ob.onclick = function () { attOcrRun(scope, f, ob); };
    }
    return;
  }

  if (kind === 'other') {
    stage.innerHTML = '<div class="login-err" style="line-height:1.8">الملف ده مش ملف Excel/CSV (اسمه: ' + esc(f.name) + ').<br>' +
      'للمطابقة التلقائية اختاري ملف ‎.xlsx أو ‎.xls أو ‎.csv — أما الصور والـ PDF فبتتعرض للمراجعة وتكتبي الأسماء يدويًا.</div>';
    return;
  }

  if (typeof XLSX === 'undefined') { stage.innerHTML = '<div class="login-err">تعذر تحميل قارئ Excel — اكتبي الأسماء يدويًا أو أعد تحميل الصفحة</div>'; return; }
  var reader = new FileReader();
  reader.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      var ws = wb.Sheets[wb.SheetNames[0]];
      var rows = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false });
      var best = -1;
      rows.slice(0, 5).forEach(function (r) {
        (r || []).forEach(function (cell, i) {
          if (typeof cell === 'string' && /اسم|الاسم|name/i.test(cell)) { best = i; }
        });
      });
      if (best < 0) {
        var widest = 0, idx = 0;
        (rows[0] || []).forEach(function (cell, i) { if (String(cell || '').length > widest) { widest = String(cell).length; idx = i; } });
        best = idx;
      }
      var raw = [];
      rows.forEach(function (r) {
        var v = r && r[best];
        if (typeof v === 'string' && v.trim() && !/^اسم$|^name$/i.test(v.trim())) raw.push(v.trim());
      });
      var names = raw.filter(looksLikeTraineeName);
      if (raw.length >= 12 && names.length < raw.length * 0.5) {
        scope._names = [];
        stage.innerHTML = '<div class="login-err" style="line-height:1.8">الملف مفتوح لكن محتواه مش جدول أسماء مفهوم (' + raw.length + ' صف غير متوقع).<br>' +
          'اختاري ملف Excel فيه عمود الأسماء، أو حوّلي الكشف لصورة واكتبي الأسماء يدويًا.</div>';
        return;
      }
      if (!names.length) {
        scope._names = [];
        stage.innerHTML = '<div class="login-err">مفيش أسماء في الملف — تأكدي إن عمود الأسماء موجود، أو اكتبي الأسماء يدويًا.</div>';
        return;
      }
      scope._names = names;
      stage.innerHTML = '<div class="card tight"><b>تم قراءة ' + names.length + ' اسم</b>' +
        '<div style="font-size:12px;color:#68808f;margin-top:4px">أول ٣: ' + names.slice(0, 3).map(esc).join(' · ') + '</div>' +
        (raw.length !== names.length ? '<div style="font-size:11.5px;color:#a35a00;margin-top:4px">تم تجاهل ' + (raw.length - names.length) + ' صف مش شكله اسم.</div>' : '') +
        '</div>';
    } catch (err) {
      scope._names = [];
      stage.innerHTML = '<div class="login-err">تعذر قراءة الملف: ' + esc(err.message) + '</div>';
    }
  };
  reader.readAsArrayBuffer(f);
}

function attOcrLoad() {
  return new Promise(function (res, rej) {
    if (window.Tesseract) return res(window.Tesseract);
    var sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    sc.onload = function () { window.Tesseract ? res(window.Tesseract) : rej(new Error('تعذر تحميل القارئ')); };
    sc.onerror = function () { rej(new Error('تعذر تحميل القارئ — تأكدي من الاتصال بالإنترنت')); };
    document.head.appendChild(sc);
  });
}

var ATT_STOP = ['كشف','الحضور','حضور','الانصراف','انصراف','المتدربين','المتدربون','الدورة','التدريبية','وزارة','الصحة','السكان','الإدارة','الادارة','العامة','سلامة','المرضى','يوم','الموافق','توقيع','ساعة','ساعه','الاسم','بداية','نهاية','كود','مطروح','الجودة','متطلبات','أساسية','اساسية','وحدات','الصحية','الرعاية','الرعايه','المركزية','لجودة','دورة','مستشفى'];

function attKnownTokens() {
  var set = {};
  ((typeof DB !== 'undefined' && DB.trainees) ? DB.trainees : []).forEach(function (t) {
    String(t.name || '').split(/\s+/).forEach(function (w) {
      w = String(w).replace(/[\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
      if (w.length >= 3) set[w] = 1;
    });
  });
  return set;
}

function attNamesFromText(txt) {
  var lines = String(txt || '').split(/\r?\n/);
  var seen = {}, out = [];
  lines.forEach(function (l) {
    var s = String(l)
      .replace(/[\u0640]/g, '')
      .replace(/[0-9\u0660-\u0669]+/g, ' ')
      .replace(/[^\u0600-\u06FF\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s || s.length < 6) return;
    var words = s.split(' ').filter(function (w) { return w.length > 1; });
    if (words.length < 2) return;
    var norm = words.join(' ').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    var stop = false;
    ATT_STOP.forEach(function (w) { if (norm.indexOf(w) >= 0) stop = true; });
    if (stop) return;
    var known = attKnownTokens();
    var hit = words.some(function (w) {
      var x = String(w).replace(/[\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
      return known[x] || known[x.replace(/^ال/, '')];
    });
    if (!hit) return;
    var n = words.join(' ');
    if (seen[n]) return;
    seen[n] = 1; out.push(n);
  });
  return out;
}

function attOcrRun(scope, file, btn) {
  var stat = scope.querySelector('#attOcrStat');
  btn.disabled = true;
  if (stat) stat.textContent = 'جارٍ تجهيز القارئ… (أول مرة بتنزّل ملفات القراءة)';
  attOcrLoad().then(function (T) {
    return T.recognize(file, 'ara', {
      logger: function (m) {
        if (!stat || !m) return;
        var pct = (typeof m.progress === 'number') ? Math.round(m.progress * 100) : null;
        var lbl = m.status === 'recognizing text' ? 'جارٍ قراءة الصورة' : 'جارٍ تجهيز القارئ';
        stat.textContent = lbl + (pct !== null ? ' — ' + pct + '%' : '…');
      }
    });
  }).then(function (res) {
    var txt = (res && res.data && res.data.text) || '';
    var names = attNamesFromText(txt);
    var ta = scope.querySelector('#attManual');
    var existing = (ta.value || '').trim();
    if (names.length) {
      ta.value = (existing ? existing + '\n' : '') + names.join('\n');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      if (stat) stat.innerHTML = '<b>تم استخراج ' + names.length + ' سطر.</b> راجعي الأسماء وعدّليها قبل المطابقة — خط الإيد بيتقرأ غلط كتير، والقراءة حصلت على جهازك.';
      toast('تم استخراج ' + names.length + ' سطر — راجعيهم قبل المطابقة');
    } else {
      if (stat) stat.innerHTML = '<b>مقدرتش أقرأ أسماء من الصورة.</b> اكتبي الأسماء يدويًا من الصورة اللي جانبك.';
      toast('مفيش أسماء مقروءة — اكتبيها يدويًا', true);
    }
    btn.disabled = false;
  }).catch(function (e) {
    if (stat) stat.textContent = 'تعذر تشغيل القارئ: ' + ((e && e.message) || e);
    btn.disabled = false;
  });
}

function runMatch(course, scope, btn) {
  var names = scope._names || [];
  var manual = (scope.querySelector('#attManual').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  if (manual.length) names = names.concat(manual);
  if (!names.length) { toast('ارفع ملف أو اكتب أسماء', true); return; }
  btn.disabled = true;
  call('matchAttendance', { courseId: course.id, names: JSON.stringify(names) }).then(function (r) {
    btn.disabled = false;
    if (!r.ok) { toast(r.error || 'تعذر المطابقة', true); return; }
    showMatchReview(course, r);
  }).catch(function (e) { btn.disabled = false; toast('تعذر المطابقة: ' + e.message, true); });
}

var MATCH_LABEL = {
  exact: ['مطابق تمامًا', '#0a7a4a', '#e8f6ef'],
  strong: ['تشابه قوي — راجع', '#8a6d00', '#fff6d9'],
  uncertain: ['غير مؤكد — راجع', '#a35a00', '#fdf0e0'],
  new: ['غير موجود بالقاعدة', '#b4232c', '#fdeaea'],
  duplicate: ['مكرر داخل الملف', '#6b4fa8', '#f1ecfb']
};

function showMatchReview(course, res) {
  var decisions = {};
  res.rows.forEach(function (row, i) {
    decisions[i] = { traineeId: row.suggestedTraineeId || '', status: 'حضر', note: row.status };
  });
  var html = '<div class="card tight" style="margin-bottom:10px"><b>' + res.rows.length + ' اسم في الكشف</b>' +
    '<div style="font-size:12px;color:#68808f">مطابق: ' + (res.counts.exact || 0) +
    ' · يحتاج مراجعة: ' + ((res.counts.strong || 0) + (res.counts.uncertain || 0)) +
    ' · جديد: ' + (res.counts.new || 0) + ' · مكرر: ' + (res.counts.duplicate || 0) + '</div></div>' +
    '<div id="revList"></div>';
  var m = modal('مراجعة مطابقة الحضور — ' + course.name, html, [
    { label: 'اعتماد الحضور', onClick: function (c, btn) {
        var list = [];
        Object.keys(decisions).forEach(function (k) {
          var d = decisions[k], row = res.rows[k];
          if (d.skip) return;
          if (d.traineeId) list.push({ traineeId: d.traineeId, status: 'حضر', note: row.input });
          else if (d.newName) list.push({ newName: d.newName, status: 'حضر', note: row.input });
        });
        if (!list.length) { toast('مفيش أسماء معتمدة', true); return; }
        btn.disabled = true;
        call('commitAttendance', { courseId: course.id, decisions: JSON.stringify(list) }).then(function (r) {
          btn.disabled = false;
          if (!r.ok) { toast(r.error || 'تعذر الاعتماد', true); return; }
          toast('تم اعتماد الحضور: ' + r.marked + ' ترشيح · ' + r.added + ' حضور جديد');
          closeModal(); loadAll(true);
        }).catch(function (e) { btn.disabled = false; toast('تعذر الاعتماد: ' + e.message, true); });
      } }
  ]);
  var list = m.querySelector('#revList');
  res.rows.forEach(function (row, i) {
    var meta = MATCH_LABEL[row.status] || ['', '#333', '#fff'];
    var card = el('div', 'card tight');
    card.style.cssText = 'margin-bottom:8px;border-right:4px solid ' + meta[1];
    var opts = row.candidates.map(function (cand) {
      return '<option value="' + esc(cand.traineeId) + '"' + (cand.traineeId === row.suggestedTraineeId ? ' selected' : '') + '>' +
        esc(cand.name) + ' — ' + Math.round(cand.score * 100) + '%</option>';
    }).join('');
    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
        '<b style="font-size:13.5px">' + esc(row.input) + '</b>' +
        '<span style="background:' + meta[2] + ';color:' + meta[1] + ';font-size:11px;padding:3px 8px;border-radius:8px">' + meta[0] + '</span>' +
      '</div>' +
      '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
        '<select class="revSel" style="flex:1;min-width:150px;padding:7px;border-radius:9px;border:1.5px solid var(--line)">' +
          '<option value="">— اختر متدرب —</option>' + opts + '</select>' +
        '<label style="font-size:12px;display:flex;align-items:center;gap:4px"><input type="checkbox" class="revNew"> متدرب جديد</label>' +
        '<label style="font-size:12px;display:flex;align-items:center;gap:4px"><input type="checkbox" class="revSkip"> تجاهل</label>' +
      '</div>';
    var sel = card.querySelector('.revSel');
    var chkNew = card.querySelector('.revNew');
    var chkSkip = card.querySelector('.revSkip');
    if (row.status === 'new') { chkNew.checked = true; decisions[i].newName = row.input; }
    sel.onchange = function () { decisions[i].traineeId = sel.value; if (sel.value) { chkNew.checked = false; decisions[i].newName = ''; } };
    chkNew.onchange = function () { decisions[i].newName = chkNew.checked ? row.input : ''; if (chkNew.checked) { sel.value = ''; decisions[i].traineeId = ''; } };
    chkSkip.onchange = function () { decisions[i].skip = chkSkip.checked; };
    list.appendChild(card);
  });
}
/* ============ شاشة المتابعة: نسب الترشيح والحضور ============ */
function _normName(s) {
  s = String(s || '');
  s = s.replace(/[\u064B-\u0652]/g, '');
  s = s.replace(/أ/g, 'ا').replace(/إ/g, 'ا').replace(/آ/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  return s.replace(/\s+/g, ' ').trim();
}
function _pct(a, b) { if (!b) return '—'; return Math.round((a / b) * 100) + '%'; }

function followupStats() {
  var courses = (DB.courses || []).slice();
  var noms = DB.nominations || [];
  var tr = {};
  (DB.trainees || []).forEach(function (t) { tr[String(t.id)] = t; });
  var rows = courses.map(function (c) {
    var list = noms.filter(function (n) { return String(n.courseId) === String(c.id); });
    var att = list.filter(function (n) { return n.status === 'حضر'; });
    var target = Number(c.targetCount || 0);
    var ids = att.map(function (n) { return String(n.traineeId); });
    var byNid = {}, byName = {};
    ids.forEach(function (id) {
      var t = tr[id] || {};
      var nid = String(t.nationalId || '').trim();
      if (nid) byNid[nid] = 1; else byName[_normName(t.name)] = 1;
    });
    return {
      course: c,
      target: target,
      nominated: list.length,
      attended: att.length,
      unique: Object.keys(byNid).length + Object.keys(byName).length,
      nomPct: target ? Math.round((list.length / target) * 100) : null,
      attPct: list.length ? Math.round((att.length / list.length) * 100) : null
    };
  });
  var totTarget = 0, totNom = 0, totAtt = 0;
  var allNid = {}, allName = {};
  rows.forEach(function (r) {
    totTarget += r.target; totNom += r.nominated; totAtt += r.attended;
    var ids = (noms.filter(function (n) { return String(n.courseId) === String(r.course.id) && n.status === 'حضر'; }))
      .map(function (n) { return String(n.traineeId); });
    ids.forEach(function (id) {
      var t = tr[id] || {};
      var nid = String(t.nationalId || '').trim();
      if (nid) allNid[nid] = 1; else allName[_normName(t.name)] = 1;
    });
  });
  var uniqueAll = Object.keys(allNid).length + Object.keys(allName).length;
  return { rows: rows, totTarget: totTarget, totNom: totNom, totAtt: totAtt, uniqueAll: uniqueAll };
}

function viewFollowup() {
  var box = el('div');
  var st = followupStats();
  var head = el('div', 'card');
  head.appendChild(secTitle('متابعة الدورات — النسب', st.rows.length));
  var cell = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;' +
    'padding:10px 6px;background:#f4f8fb;border:1px solid #e2ecf2;border-radius:12px;min-width:0;text-align:center';
  var num = 'font-weight:800;font-size:20px;color:#0f3d5c;line-height:1.1;direction:ltr';
  var lab = 'font-size:10.5px;color:#5b7284;line-height:1.35;display:block';
  head.innerHTML += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">' +
    '<div style="' + cell + '"><span style="' + num + '">' + st.totAtt + '</span><span style="' + lab + '">إجمالي المتدربين</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + st.uniqueAll + '</span><span style="' + lab + '">المتدربين بعد حذف التكرار</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + st.totNom + '</span><span style="' + lab + '">إجمالي الترشيحات</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + st.totTarget + '</span><span style="' + lab + '">المستهدف الكلي</span></div>' +
    '</div>' +
    '<div style="font-size:11.5px;color:#5b7284;line-height:1.7;margin-top:8px">' +
    '«إجمالي المتدربين» = كل تسجيل حضور (الشخص اللي حضر دورتين بيتحسب مرتين). ' +
    '«بعد حذف التكرار» = أشخاص فريدون بالرقم القومي، وإلا بالاسم المطبَّع.</div>';
  box.appendChild(head);

  st.rows.forEach(function (r) {
    var card = el('div', 'card');
    var t = r.course;
    card.innerHTML = '<div class="row" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
      '<div><div style="font-weight:800;color:var(--navy);font-size:13.5px">' + esc(t.name || '') + '</div>' +
      '<div style="font-size:11.5px;color:var(--muted)">' + esc(fmtDate(t.startDate) || '') + ' · ' + esc(t.status || '') + '</div></div>' +
      '<div style="font-size:11.5px;font-weight:700;color:' + (r.attPct === null ? '#8aa0ad' : (r.attPct >= 80 ? '#1c8a5c' : (r.attPct >= 50 ? '#b8860b' : '#c0392b'))) + '">' + (r.attPct === null ? '—' : 'حضور ' + r.attPct + '%') + '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px;text-align:center">' +
      '<div><div style="font-weight:800;color:var(--navy)">' + r.target + '</div><div style="font-size:10.5px;color:var(--muted)">المستهدف</div></div>' +
      '<div><div style="font-weight:800;color:var(--navy)">' + r.nominated + '</div><div style="font-size:10.5px;color:var(--muted)">مرشحون</div></div>' +
      '<div><div style="font-weight:800;color:var(--teal)">' + r.attended + '</div><div style="font-size:10.5px;color:var(--muted)">إجمالي المتدربين</div></div>' +
      '<div><div style="font-weight:800;color:var(--navy)">' + r.unique + '</div><div style="font-size:10.5px;color:var(--muted)">بعد حذف التكرار</div></div>' +
      '</div>' +
      '<div style="margin-top:8px;font-size:11.5px;color:var(--muted)">نسبة الترشيح من المستهدف: <b>' + (r.nomPct === null ? '—' : r.nomPct + '%') + '</b> · نسبة الحضور من المرشحين: <b>' + (r.attPct === null ? '—' : r.attPct + '%') + '</b></div>';
    box.appendChild(card);
  });
  if (!st.rows.length) box.appendChild(el('div', 'empty', 'لا توجد دورات'));
  return box;
}
/* ============ تقرير الدورة النهائي (Word + PDF) ============ */
function courseReportData(courseId) {
  var c = (DB.courses || []).filter(function (x) { return String(x.id) === String(courseId); })[0];
  if (!c) return null;
  var tr = {};
  (DB.trainees || []).forEach(function (t) { tr[String(t.id)] = t; });
  var noms = (DB.nominations || []).filter(function (n) { return String(n.courseId) === String(courseId); });
  var att = noms.filter(function (n) { return n.status === 'حضر'; });
  var target = Number(c.targetCount || 0);
  var byNid = {}, byName = {};
  att.forEach(function (n) {
    var t = tr[String(n.traineeId)] || {};
    var nid = String(t.nationalId || '').trim();
    if (nid) byNid[nid] = 1; else byName[_normName(t.name)] = 1;
  });
  return {
    course: c, noms: noms, att: att, target: target,
    nominated: noms.length, attended: att.length,
    unique: Object.keys(byNid).length + Object.keys(byName).length,
    nomPct: target ? Math.round(noms.length / target * 100) : null,
    attPct: noms.length ? Math.round(att.length / noms.length * 100) : null,
    trainees: tr
  };
}

function courseReportHtml(courseId) {
  var d = courseReportData(courseId);
  if (!d) return '';
  var c = d.course;
  var rows = d.att.map(function (n, i) {
    var t = d.trainees[String(n.traineeId)] || {};
    return '<tr><td>' + (i + 1) + '</td><td>' + esc(t.name || '') + '</td><td>' + esc(t.job || '') +
      '</td><td>' + esc(t.workplace || '') + '</td><td>' + esc(t.directorate || '') + '</td><td>' + esc(t.nationalId || '') + '</td></tr>';
  }).join('');
  return '<div dir="rtl" style="font-family:Cairo,Tahoma,Arial,sans-serif;color:#0f3d5c">' +
    '<h1 style="font-size:19px;margin:0 0 2px">تقرير الدورة التدريبية النهائي</h1>' +
    '<div style="font-size:12px;color:#5b7284;margin-bottom:12px">إدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح</div>' +
    '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:12px">' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8;width:32%">اسم البرنامج</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(c.name || '') + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">الموضوع</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(c.topic || '') + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">تاريخ التنفيذ</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(fmtDate(c.startDate) || '') + (c.endDate && c.endDate !== c.startDate ? ' — ' + esc(fmtDate(c.endDate)) : '') + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">مكان التنفيذ</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(c.attendancePlace || c.place || '') + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">الفئة المستهدفة</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(c.audience || '') + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">القائم بالتدريب</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(c.coordinator || c.owner || '') + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">حالة الدورة</td><td style="border:1px solid #cbd8e1;padding:6px">' + esc(c.status || '') + '</td></tr>' +
    '</table>' +
    '<h2 style="font-size:14px;margin:12px 0 6px">المؤشرات</h2>' +
    '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:12px">' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">المستهدف</td><td style="border:1px solid #cbd8e1;padding:6px">' + d.target + '</td>' +
    '<td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">المرشحون</td><td style="border:1px solid #cbd8e1;padding:6px">' + d.nominated + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">إجمالي المتدربين</td><td style="border:1px solid #cbd8e1;padding:6px">' + d.attended + '</td>' +
    '<td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">المتدربين بعد حذف التكرار</td><td style="border:1px solid #cbd8e1;padding:6px">' + d.unique + '</td></tr>' +
    '<tr><td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">نسبة الترشيح من المستهدف</td><td style="border:1px solid #cbd8e1;padding:6px">' + (d.nomPct === null ? '—' : d.nomPct + '%') + '</td>' +
    '<td style="border:1px solid #cbd8e1;padding:6px;background:#eef4f8">نسبة الحضور من المرشحين</td><td style="border:1px solid #cbd8e1;padding:6px">' + (d.attPct === null ? '—' : d.attPct + '%') + '</td></tr>' +
    '</table>' +
    '<h2 style="font-size:14px;margin:12px 0 6px">كشف الحضور (' + d.att.length + ')</h2>' +
    '<table style="width:100%;border-collapse:collapse;font-size:11px">' +
    '<thead><tr><th style="border:1px solid #9bb0be;background:#0f3d5c;color:#fff;padding:5px">م</th>' +
    '<th style="border:1px solid #9bb0be;background:#0f3d5c;color:#fff;padding:5px">الاسم</th>' +
    '<th style="border:1px solid #9bb0be;background:#0f3d5c;color:#fff;padding:5px">الوظيفة</th>' +
    '<th style="border:1px solid #9bb0be;background:#0f3d5c;color:#fff;padding:5px">جهة العمل</th>' +
    '<th style="border:1px solid #9bb0be;background:#0f3d5c;color:#fff;padding:5px">الإدارة</th>' +
    '<th style="border:1px solid #9bb0be;background:#0f3d5c;color:#fff;padding:5px">الرقم القومي</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    '<div style="margin-top:18px;font-size:11.5px;color:#5b7284">تم إنشاء التقرير: ' + esc(new Date().toLocaleString('ar-EG')) + '</div>' +
    '</div>';
}

function openCourseReport(courseId) {
  var html = courseReportHtml(courseId);
  if (!html) { toast('الدورة غير موجودة', true); return; }
  var d = courseReportData(courseId);
  modal('تقرير الدورة النهائي', '<div style="max-height:52vh;overflow:auto;font-size:12px">' + html + '</div>', [
    { label: '⬇️ تنزيل Word', onClick: function () { downloadCourseWord(courseId); } },
    { label: '🖨 طباعة / PDF', cls: 'ghost', onClick: function () { printCourseReport(courseId); } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
  markReportSaved(courseId);
}

function downloadCourseWord(courseId) {
  var d = courseReportData(courseId);
  var body = courseReportHtml(courseId);
  var doc = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" dir="rtl">' +
    '<head><meta charset="utf-8"><title>تقرير الدورة</title>' +
    '<style>@page{size:A4;margin:18mm}body{font-family:Tahoma,Arial,sans-serif;direction:rtl}</style></head><body>' + body + '</body></html>';
  var blob = new Blob(['\ufeff' + doc], { type: 'application/msword' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'تقرير الدورة — ' + String(d.course.name || '').replace(/[\\/:*?"<>|]/g, ' ') + '.doc';
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
  toast('تم تنزيل التقرير بصيغة Word');
}

function printCourseReport(courseId) {
  var d = courseReportData(courseId);
  var PRINT_HTML = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' +
    esc(d.course.name || 'تقرير الدورة') + '</title><style>body{font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl;padding:14px}' +
    'table{page-break-inside:auto}tr{page-break-inside:avoid}@media print{@page{size:A4;margin:14mm}}</style></head><body>' +
    courseReportHtml(courseId) + '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>';
  if (!openPrintWindow(PRINT_HTML)) toast('تعذر فتح نافذة الطباعة', true);
}

function markReportSaved(courseId) {
  var c = (DB.courses || []).filter(function (x) { return String(x.id) === String(courseId); })[0];
  if (!c) return;
  var stamp = 'تقرير الدورة النهائي — ' + new Date().toISOString().substring(0, 10);
  var list = String(c.attachments || '');
  if (list.indexOf(stamp) >= 0) return;
  c.attachments = list ? (list + ' | ' + stamp) : stamp;
  call('saveCourse', { data: JSON.stringify(c) }).then(function (r) {
    if (r && r.ok) { DB.courses = DB.courses.map(function (x) { return String(x.id) === String(c.id) ? (r.course || c) : x; }); }
  }).catch(function () {});
}
/* ============ التقرير السنوي ============ */
var ANNUAL_YEAR = null;
var AR_MONTHS_SHORT = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function annualData(year) {
  var tr = {};
  (DB.trainees || []).forEach(function (t) { tr[String(t.id)] = t; });
  var courses = (DB.courses || []).filter(function (c) { return String(c.startDate || '').substring(0, 4) === String(year); });
  var noms = DB.nominations || [];
  var rows = courses.map(function (c) {
    var list = noms.filter(function (n) { return String(n.courseId) === String(c.id); });
    var att = list.filter(function (n) { return n.status === 'حضر'; });
    var nid = {}, nm = {};
    att.forEach(function (n) {
      var t = tr[String(n.traineeId)] || {};
      var x = String(t.nationalId || '').trim();
      if (x) nid[x] = 1; else nm[_normName(t.name)] = 1;
    });
    return {
      c: c, target: Number(c.targetCount || 0), nominated: list.length, attended: att.length,
      unique: Object.keys(nid).length + Object.keys(nm).length,
      done: c.status === 'تم التنفيذ'
    };
  });
  var months = [0,0,0,0,0,0,0,0,0,0,0,0];
  var monthAtt = [0,0,0,0,0,0,0,0,0,0,0,0];
  rows.forEach(function (r) {
    var m = Number(String(r.c.startDate || '').substring(5, 7)) - 1;
    if (m >= 0 && m < 12) { months[m] += 1; if (r.done) monthAtt[m] += r.attended; }
  });
  var admins = {};
  rows.forEach(function (r) {
    var list = noms.filter(function (n) { return String(n.courseId) === String(r.c.id) && n.status === 'حضر'; });
    list.forEach(function (n) {
      var t = tr[String(n.traineeId)] || {};
      var a = String(t.directorate || '').trim() || 'غير محدد';
      admins[a] = (admins[a] || 0) + 1;
    });
  });
  var adminArr = Object.keys(admins).map(function (k) { return { name: k, n: admins[k] }; })
    .sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
  var totAtt = 0, totNom = 0, totTarget = 0, doneCount = 0;
  var allNid = {}, allNm = {};
  rows.forEach(function (r) {
    totAtt += r.attended; totNom += r.nominated; totTarget += r.target;
    if (r.done) doneCount++;
    var list = noms.filter(function (n) { return String(n.courseId) === String(r.c.id) && n.status === 'حضر'; });
    list.forEach(function (n) {
      var t = tr[String(n.traineeId)] || {};
      var x = String(t.nationalId || '').trim();
      if (x) allNid[x] = 1; else allNm[_normName(t.name)] = 1;
    });
  });
  return {
    year: year, rows: rows, months: months, monthAtt: monthAtt, admins: adminArr,
    totAtt: totAtt, totNom: totNom, totTarget: totTarget, doneCount: doneCount,
    unique: Object.keys(allNid).length + Object.keys(allNm).length,
    courses: rows.length
  };
}

function barChart(title, items, unit) {
  var max = 1;
  items.forEach(function (i) { if (i.v > max) max = i.v; });
  var html = '<div class="card"><div style="font-weight:800;color:var(--navy);font-size:13px;margin-bottom:8px">' + esc(title) + '</div>';
  items.forEach(function (i) {
    var w = Math.round((i.v / max) * 100);
    html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
      '<div style="width:64px;font-size:11px;color:#5b7284;text-align:left;flex:0 0 auto">' + esc(i.k) + '</div>' +
      '<div style="flex:1;background:#eef4f8;border-radius:8px;height:16px;overflow:hidden">' +
      '<div style="width:' + w + '%;height:100%;background:linear-gradient(90deg,#0f6f8c,#2aa7a0)"></div></div>' +
      '<div style="width:34px;font-size:11.5px;font-weight:800;color:#0f3d5c;text-align:center;flex:0 0 auto">' + i.v + '</div></div>';
  });
  return html + '</div>';
}

function viewAnnual() {
  if (!ANNUAL_YEAR) ANNUAL_YEAR = String(new Date().getFullYear() + 1);
  var box = el('div');
  var d = annualData(ANNUAL_YEAR);

  var top = el('div', 'card');
  top.appendChild(secTitle('التقرير السنوي', d.year));
  var sel = el('select', 'inp');
  [d.year - 1, d.year, d.year + 1].forEach(function (y) {
    var o = el('option', '', String(y)); o.value = String(y);
    if (String(y) === String(ANNUAL_YEAR)) { o.selected = true; o.setAttribute('selected', 'selected'); }
    sel.appendChild(o);
  });
  sel.onchange = function () { ANNUAL_YEAR = sel.value; render(); };
  top.appendChild(sel);

  var cell = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:10px 6px;background:#f4f8fb;border:1px solid #e2ecf2;border-radius:12px;min-width:0;text-align:center';
  var num = 'font-weight:800;font-size:20px;color:#0f3d5c;line-height:1.1';
  var lab = 'font-size:10.5px;color:#5b7284;line-height:1.35;display:block';
  top.innerHTML += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">' +
    '<div style="' + cell + '"><span style="' + num + '">' + d.courses + '</span><span style="' + lab + '">عدد الدورات</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + d.doneCount + '</span><span style="' + lab + '">تم تنفيذها</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + d.totAtt + '</span><span style="' + lab + '">إجمالي المتدربين</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + d.unique + '</span><span style="' + lab + '">المتدربين بعد حذف التكرار</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + d.totNom + '</span><span style="' + lab + '">إجمالي الترشيحات</span></div>' +
    '<div style="' + cell + '"><span style="' + num + '">' + d.totTarget + '</span><span style="' + lab + '">المستهدف الكلي</span></div>' +
    '</div>';
  var btns = el('div', 'row'); btns.style.marginTop = '10px';
  var bx = el('button', 'btn ghost', '⬇️ تنزيل Excel');
  bx.onclick = function () { annualExcel(d); };
  var bp = el('button', 'btn ghost', '🖨 طباعة / PDF');
  bp.onclick = function () { annualPrint(d); };
  btns.appendChild(bx); btns.appendChild(bp);
  top.appendChild(btns);
  box.appendChild(top);

  addHtml(box, barChart('الدورات حسب الشهر — ' + d.year,
    AR_MONTHS_SHORT.map(function (m, i) { return { k: m, v: d.months[i] }; }), 'دورة'));

  addHtml(box, barChart('الحضور حسب الإدارة',
    (d.admins.length ? d.admins.map(function (a) { return { k: a.name, v: a.n }; }) : [{ k: 'لا يوجد', v: 0 }]), 'متدرب'));

  var tbl = el('div', 'card');
  tbl.appendChild(secTitle('تفصيل الدورات', d.rows.length));
  var h = '<table style="width:100%;border-collapse:collapse;font-size:11.5px"><thead><tr>' +
    ['الدورة', 'التاريخ', 'الحالة', 'المستهدف', 'مرشحون', 'إجمالي المتدربين', 'بعد حذف التكرار'].map(function (x) {
      return '<th style="border:1px solid #cbd8e1;background:#0f3d5c;color:#fff;padding:5px;font-size:10.5px">' + x + '</th>';
    }).join('') + '</tr></thead><tbody>';
  d.rows.forEach(function (r) {
    h += '<tr>' +
      '<td style="border:1px solid #cbd8e1;padding:5px">' + esc(r.c.name || '') + '</td>' +
      '<td style="border:1px solid #cbd8e1;padding:5px;white-space:nowrap">' + esc(fmtDate(r.c.startDate) || '') + '</td>' +
      '<td style="border:1px solid #cbd8e1;padding:5px">' + esc(r.c.status || '') + '</td>' +
      '<td style="border:1px solid #cbd8e1;padding:5px;text-align:center">' + r.target + '</td>' +
      '<td style="border:1px solid #cbd8e1;padding:5px;text-align:center">' + r.nominated + '</td>' +
      '<td style="border:1px solid #cbd8e1;padding:5px;text-align:center">' + r.attended + '</td>' +
      '<td style="border:1px solid #cbd8e1;padding:5px;text-align:center">' + r.unique + '</td></tr>';
  });
  h += '</tbody></table>';
  if (!d.rows.length) h = '<div class="empty">لا توجد دورات في ' + d.year + '</div>';
  tbl.innerHTML += h;
  box.appendChild(tbl);
  return box;
}

function annualExcel(d) {
  if (typeof XLSX === 'undefined') { toast('تعذر تحميل محرك Excel — جرّب الطباعة/PDF', true); return; }
  var aoa = [['التقرير السنوي ' + d.year], [],
    ['عدد الدورات', d.courses, 'تم تنفيذها', d.doneCount],
    ['إجمالي المتدربين', d.totAtt, 'المتدربين بعد حذف التكرار', d.unique],
    ['إجمالي الترشيحات', d.totNom, 'المستهدف الكلي', d.totTarget], [],
    ['الدورة', 'التاريخ', 'الحالة', 'المستهدف', 'مرشحون', 'إجمالي المتدربين', 'بعد حذف التكرار']];
  d.rows.forEach(function (r) {
    aoa.push([r.c.name || '', r.c.startDate || '', r.c.status || '', r.target, r.nominated, r.attended, r.unique]);
  });
  aoa.push([], ['الشهر', 'عدد الدورات', 'الحضور']);
  AR_MONTHS_SHORT.forEach(function (m, i) { aoa.push([m, d.months[i], d.monthAtt[i]]); });
  aoa.push([], ['الإدارة', 'الحضور']);
  d.admins.forEach(function (a) { aoa.push([a.name, a.n]); });
  var ws = XLSX.utils.aoa_to_sheet(aoa);
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'التقرير السنوي');
  XLSX.writeFile(wb, 'التقرير السنوي ' + d.year + '.xlsx');
  toast('تم تنزيل التقرير السنوي');
}

function annualPrint(d) {
  var rows = d.rows.map(function (r) {
    return '<tr><td>' + esc(r.c.name || '') + '</td><td>' + esc(fmtDate(r.c.startDate) || '') + '</td><td>' + esc(r.c.status || '') +
      '</td><td>' + r.target + '</td><td>' + r.nominated + '</td><td>' + r.attended + '</td><td>' + r.unique + '</td></tr>';
  }).join('');
  var PRINT_HTML = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>التقرير السنوي ' + d.year + '</title>' +
    '<style>body{font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl;padding:16px;color:#0f3d5c}h1{font-size:18px}' +
    'table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}th{background:#0f3d5c;color:#fff;padding:5px;border:1px solid #9bb0be}' +
    'td{border:1px solid #cbd8e1;padding:4px}@media print{@page{size:A4;margin:12mm}}</style></head><body>' +
    '<h1>التقرير السنوي للتدريب — ' + d.year + '</h1>' +
    '<div style="font-size:12px;color:#5b7284">إدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح</div>' +
    '<table style="margin-top:10px"><tr><th>عدد الدورات</th><th>تم تنفيذها</th><th>إجمالي المتدربين</th><th>بعد حذف التكرار</th><th>إجمالي الترشيحات</th><th>المستهدف الكلي</th></tr>' +
    '<tr><td>' + d.courses + '</td><td>' + d.doneCount + '</td><td>' + d.totAtt + '</td><td>' + d.unique + '</td><td>' + d.totNom + '</td><td>' + d.totTarget + '</td></tr></table>' +
    '<table><thead><tr><th>الدورة</th><th>التاريخ</th><th>الحالة</th><th>المستهدف</th><th>مرشحون</th><th>إجمالي المتدربين</th><th>بعد حذف التكرار</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>';
  if (!openPrintWindow(PRINT_HTML)) toast('تعذر فتح نافذة الطباعة', true);
}
/* ============ المستندات ============ */
var DOCS = null, DOC_LOADING = false, DOC_READY = null;
var DOC_Q = '', DOC_TOPIC = 'الكل';
var DOC_TOPICS = ['محاضرات', 'امتحانات', 'تقارير', 'قرارات ومراسلات', 'صور وفعاليات', 'مستشفيات', 'وحدات', 'أخرى'];

function docKind(d) {
  var m = String(d.mime || ''), n = String(d.name || '').toLowerCase();
  if (m.indexOf('pdf') >= 0 || /\.pdf$/.test(n)) return { i: '📕', t: 'PDF' };
  if (m.indexOf('word') >= 0 || /\.docx?$/.test(n)) return { i: '📘', t: 'Word' };
  if (m.indexOf('sheet') >= 0 || /\.xlsx?$/.test(n)) return { i: '📗', t: 'Excel' };
  if (m.indexOf('image') >= 0 || /\.(png|jpe?g|webp|gif|heic)$/.test(n)) return { i: '🖼', t: 'صورة' };
  if (m.indexOf('presentation') >= 0 || /\.pptx?$/.test(n)) return { i: '📙', t: 'عرض' };
  return { i: '📄', t: 'ملف' };
}

function docSize(b) {
  var n = Number(b || 0);
  if (n < 1024) return n + ' بايت';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' ك.ب';
  return (Math.round(n / 104857.6) / 10) + ' م.ب';
}

/* الدورات أولًا (الموضوع = اسم الدورة)، وبعدها موضوعات عامة */
function docCourseNames() {
  var out = [];
  (DB.courses || []).forEach(function (c) {
    var n = String(c.name || '').trim();
    if (n && out.indexOf(n) < 0) out.push(n);
  });
  return out;
}

function docTopicPicker(current, onPick) {
  var wrap = el('div');
  var sel = el('select', 'inp');
  var courses = docCourseNames();
  if (courses.length) {
    var g1 = document.createElement('optgroup');
    g1.label = 'الدورات';
    courses.forEach(function (n) {
      var o = document.createElement('option');
      o.value = n; o.textContent = n;
      if (n === current) o.setAttribute('selected', 'selected');
      g1.appendChild(o);
    });
    sel.appendChild(g1);
  }
  var g2 = document.createElement('optgroup');
  g2.label = 'موضوعات عامة';
  DOC_TOPICS.forEach(function (n) {
    var o = document.createElement('option');
    o.value = n; o.textContent = n;
    if (n === current) o.setAttribute('selected', 'selected');
    g2.appendChild(o);
  });
  sel.appendChild(g2);
  /* موضوع حر (لو مش دورة ولا من القائمة) */
  if (current && courses.indexOf(current) < 0 && DOC_TOPICS.indexOf(current) < 0) {
    var o2 = document.createElement('option');
    o2.value = current; o2.textContent = current;
    o2.setAttribute('selected', 'selected');
    sel.insertBefore(o2, sel.firstChild);
  }
  sel.value = current || (courses[0] || DOC_TOPICS[0]);
  if (onPick) sel.onchange = function () { onPick(sel.value); };
  wrap.appendChild(sel);
  var free = el('input', 'inp');
  free.placeholder = 'أو اكتب موضوع / اسم دورة جديد…';
  free.style.marginTop = '8px';
  free.oninput = function () {
    var v = this.value.trim();
    if (!v) return;
    var exists = [].slice.call(sel.options).filter(function (o) { return o.value === v; })[0];
    if (!exists) {
      var o3 = document.createElement('option');
      o3.value = v; o3.textContent = v;
      sel.insertBefore(o3, sel.firstChild);
    }
    sel.value = v;
    if (onPick) onPick(v);
  };
  wrap.appendChild(free);
  return { wrap: wrap, sel: sel };
}

function loadDocs(force) {
  if (DOCS && !force) return Promise.resolve(DOCS);
  DOC_LOADING = true;
  return call('listDocuments').then(function (r) {
    DOC_LOADING = false;
    if (!r || !r.ok) throw new Error((r && r.error) || 'تعذر تحميل المستندات');
    DOC_READY = (r.ready !== false);
    DOCS = r.docs || [];
    return DOCS;
  }).catch(function (e) { DOC_LOADING = false; throw e; });
}

function viewDocs() {
  var box = el('div');

  /* --- رفع مستند --- */
  if (DOC_READY === null) {
    var wait = el('div', 'card');
    wait.innerHTML = '<div class="empty">جاري التحميل…</div>';
    box.appendChild(wait);
    loadDocs(true).then(function () { render(); }).catch(function (e) {
      wait.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    });
    return box;
  }
  if (DOC_READY === false) {
    var up0 = el('div', 'card');
    up0.appendChild(secTitle('المستندات', ''));
    up0.innerHTML += '<div style="font-size:12.5px;color:#0f3d5c;line-height:1.8;padding:6px 2px">' +
      'تخزين المستندات بيتظبط دلوقتي — <b>مفيش أي ملف هيتحفظ على الدرايف</b>. ' +
      'المستندات اللي كانت مرفوعة اتشالت، والملفات اللي عايزة تحتفظي بيها موجودة عندي وتبعتهالك. ' +
      'أول ما يتم اختيار مكان التخزين الجديد، الرفع والبحث والفلترة هيرجعوا يشتغلوا زي الأول.</div>';
    box.appendChild(up0);
    return box;
  }

  var up = el('div', 'card');
  up.appendChild(secTitle('رفع مستند', ''));
  up.innerHTML += '<div style="font-size:11.5px;color:#5b7284;margin:-4px 0 10px">PDF · Word · Excel · صور — الملفات تتحفظ في تخزين التطبيق الخاص (مش على الدرايف) ومحدش يشوفها غيرك بعد تسجيل الدخول. الموضوع هنا هو اسم الدورة، وبكده الملف بيتحفظ «باسم الدورة».</div>';

  var picker = docTopicPicker('');
  up.appendChild(picker.wrap);

  var fileWrap = el('div');
  fileWrap.style.marginTop = '8px';
  fileWrap.innerHTML = '<input type="file" id="docFile" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif" style="width:100%;font-size:12px;padding:8px;border:1px dashed #b9cdd9;border-radius:10px;background:#f8fbfd">';
  up.appendChild(fileWrap);

  var nameWrap = el('div');
  nameWrap.style.marginTop = '8px';
  nameWrap.innerHTML = '<input class="inp" id="docName" placeholder="اسم المستند (يظهر في البحث) — سيبه فاضي لاستخدام اسم الملف">';
  up.appendChild(nameWrap);

  var bar = el('div', 'row');
  bar.style.marginTop = '10px';
  var bUp = el('button', 'btn', '⬆️ رفع المستند');
  var stat = el('span');
  stat.style.fontSize = '11.5px';
  stat.style.color = '#5b7284';
  bUp.onclick = function () {
    var f = $('docFile').files[0];
    if (!f) { toast('اختار ملف الأول', true); return; }
    if (f.size > 9 * 1024 * 1024) { toast('الملف أكبر من 9 ميجا — صغّره الأول', true); return; }
    var nm = ($('docName').value || '').trim() || f.name;
    var topic = picker.sel.value;
    bUp.disabled = true; stat.textContent = 'جاري الرفع…';
    var fr = new FileReader();
    fr.onload = function () {
      var b64 = String(fr.result).split(',')[1] || '';
      call('saveDocument', { name: nm, topic: topic, mime: f.type || 'application/octet-stream', data: b64 })
        .then(function (r) {
          bUp.disabled = false; stat.textContent = '';
          if (!r || !r.ok) { toast((r && r.error) || 'فشل الرفع', true); return; }
          toast('تم رفع «' + nm + '» تحت «' + topic + '»');
          $('docFile').value = ''; $('docName').value = '';
          DOCS = null; render();
        })
        .catch(function (e) { bUp.disabled = false; stat.textContent = ''; toast('فشل الرفع: ' + e.message, true); });
    };
    fr.onerror = function () { bUp.disabled = false; stat.textContent = ''; toast('تعذر قراءة الملف', true); };
    fr.readAsDataURL(f);
  };
  bar.appendChild(bUp); bar.appendChild(stat);
  up.appendChild(bar);
  box.appendChild(up);

  /* --- البحث --- */
  var sb = el('div', 'searchbox');
  sb.innerHTML = '<input id="docQ" placeholder="ابحث باسم المستند أو الدورة…" value="' + esc(DOC_Q) + '">';
  sb.querySelector('input').oninput = function () { DOC_Q = this.value; paintDocs(list); };
  box.appendChild(sb);

  var chips = el('div');
  chips.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px';
  var list = el('div');

  function topics() {
    var t = [];
    (DOCS || []).forEach(function (d) { var x = String(d.topic || '').trim(); if (x && t.indexOf(x) < 0) t.push(x); });
    docCourseNames().forEach(function (n) { if (t.indexOf(n) < 0) t.push(n); });
    DOC_TOPICS.forEach(function (n) { if (t.indexOf(n) < 0) t.push(n); });
    return t;
  }
  function paintChips() {
    chips.innerHTML = '';
    ['الكل'].concat(topics()).forEach(function (t) {
      var c = el('button', 'chip' + (DOC_TOPIC === t ? ' on' : ''), esc(t));
      c.onclick = function () { DOC_TOPIC = t; paintChips(); paintDocs(list); };
      chips.appendChild(c);
    });
  }
  function paintDocs(host) {
    host.innerHTML = '';
    if (DOC_LOADING) { host.innerHTML = '<div class="empty">جاري التحميل…</div>'; return; }
    if (!DOCS) {
      host.innerHTML = '<div class="empty">جاري التحميل…</div>';
      loadDocs(true).then(function () { paintChips(); paintDocs(host); }).catch(function (e) {
        host.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
      });
      return;
    }
    var q = DOC_Q.trim().toLowerCase();
    var arr = DOCS.filter(function (d) {
      if (DOC_TOPIC !== 'الكل' && String(d.topic || '') !== DOC_TOPIC) return false;
      if (!q) return true;
      return (String(d.name || '') + ' ' + String(d.topic || '')).toLowerCase().indexOf(q) >= 0;
    });
    var card = el('div', 'card');
    card.appendChild(secTitle('المستندات', arr.length));
    if (!arr.length) {
      card.innerHTML += '<div class="empty">' + (DOCS.length ? 'مفيش مستند بالبحث ده' : 'لسه مفيش مستندات — ارفعي أول ملف من فوق') + '</div>';
      host.appendChild(card);
      return;
    }
    /* تجميع حسب الدورة/الموضوع */
    var groups = [], byKey = {};
    arr.forEach(function (d) {
      var k = String(d.topic || '').trim() || 'بدون موضوع';
      if (!byKey[k]) { byKey[k] = []; groups.push(k); }
      byKey[k].push(d);
    });
    groups.forEach(function (k) {
      var g = el('div');
      g.style.cssText = 'margin-top:6px';
      g.innerHTML = '<div style="font-size:11.5px;font-weight:800;color:#0f6f8c;background:#eaf4f7;border-radius:8px;padding:5px 9px;margin:10px 0 4px">' +
        esc(k) + ' <span style="color:#5b7284;font-weight:600">(' + byKey[k].length + ')</span></div>';
      byKey[k].forEach(function (d) {
        var kk = docKind(d);
        var row = el('div', 'item');
        row.innerHTML = '<div style="width:34px;height:34px;border-radius:10px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:16px">' + kk.i + '</div>' +
          '<div class="body"><div class="t">' + esc(d.name) + '</div><div class="s">' + kk.t + ' · ' + docSize(d.size) + ' · ' + esc(fmtDate(String(d.at || '').substring(0, 10))) + '</div></div>';
        var acts = el('div');
        acts.style.cssText = 'display:flex;gap:6px;flex:0 0 auto';
        var bView = el('button', 'btn ghost', '👁 عرض');
        bView.style.padding = '5px 9px'; bView.style.fontSize = '11px';
        bView.onclick = function () { openDoc(d); };
        var bTag = el('button', 'btn ghost', '🏷');
        bTag.style.padding = '5px 9px'; bTag.style.fontSize = '11px';
        bTag.title = 'تغيير الموضوع';
        bTag.onclick = function () { refileDoc(d); };
        var bDel = el('button', 'btn ghost', '🗑');
        bDel.style.padding = '5px 9px'; bDel.style.fontSize = '11px';
        bDel.onclick = function () {
          if (!confirm('حذف «' + d.name + '»؟ الملف هيتشال من قائمة المستندات.')) return;
          call('deleteDocument', { id: d.id }).then(function (r) {
            if (!r || !r.ok) { toast((r && r.error) || 'فشل الحذف', true); return; }
            toast('تم الحذف'); DOCS = null; render();
          }).catch(function (e) { toast('فشل الحذف: ' + e.message, true); });
        };
        acts.appendChild(bView); acts.appendChild(bTag); acts.appendChild(bDel);
        row.appendChild(acts);
        g.appendChild(row);
      });
      card.appendChild(g);
    });
    host.appendChild(card);
  }

  paintChips();
  paintDocs(list);
  box.appendChild(chips);
  box.appendChild(list);
  return box;
}

function refileDoc(d) {
  var current = String(d.topic || '');
  var host = el('div');
  var pk = docTopicPicker(current);
  host.appendChild(pk.wrap);
  var note = el('div');
  note.style.cssText = 'font-size:11.5px;color:#5b7284;margin-top:8px';
  note.textContent = 'الملف نفسه مش هيتغير — الموضوع بس.';
  host.appendChild(note);
  modal('تغيير موضوع — ' + d.name, '', [
    { label: 'حفظ', onClick: function () {
        var v = pk.sel.value;
        if (!v) { toast('اختار موضوع', true); return; }
        call('updateDocumentTopic', { id: d.id, topic: v }).then(function (r) {
          if (!r || !r.ok) { toast((r && r.error) || 'فشل التغيير', true); return; }
          toast('اتحفظ تحت «' + v + '»');
          closeModal(); DOCS = null; render();
        }).catch(function (e) { toast('فشل التغيير: ' + e.message, true); });
      } },
    { label: 'إلغاء', cls: 'ghost', onClick: closeModal }
  ]);
  var c = document.querySelector('.modal .content');
  if (c) { c.innerHTML = ''; c.appendChild(host); }
}

function openDoc(d) {
  var c = modal('عرض — ' + d.name, '<div style="padding:14px;text-align:center;color:#5b7284">جاري فتح المستند…</div>',
    [{ label: 'تنزيل', cls: 'ghost', onClick: function () { downloadDoc(d); } }, { label: 'إغلاق', onClick: closeModal }]);
  call('getDocument', { id: d.id }).then(function (r) {
    if (!r || !r.ok) {
      c.innerHTML = '<div style="padding:16px;color:#b3261e;font-size:12.5px">' + esc((r && r.error) || 'تعذر فتح الملف') + '</div>' +
        '<div style="padding:0 16px 16px;font-size:12px;color:#5b7284">تقدر تنزّله من زر «تنزيل».</div>';
      return;
    }
    var mime = r.mime || d.mime || 'application/octet-stream';
    var bin = atob(r.data);
    var buf = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([buf], { type: mime }));
    if (mime.indexOf('image') >= 0) {
      c.innerHTML = '<div style="padding:8px;text-align:center"><img src="' + url + '" style="max-width:100%;border-radius:10px"></div>';
    } else if (mime.indexOf('pdf') >= 0) {
      c.innerHTML = '<iframe src="' + url + '" style="width:100%;height:60vh;border:0;border-radius:10px"></iframe>';
    } else {
      c.innerHTML = '<div style="padding:16px;font-size:12.5px;color:#0f3d5c">الملف من نوع ' + esc(docKind(d).t) + ' — مش بيتعرض جوه التطبيق. نزّله وافتحه على جهازك.</div>' +
        '<div style="padding:0 16px 16px"><button class="btn" id="docDl2">⬇️ تنزيل الملف</button></div>';
      setTimeout(function () {
        var b = document.getElementById('docDl2');
        if (b) b.onclick = function () { downloadDoc(d); };
      }, 30);
    }
  }).catch(function (e) {
    c.innerHTML = '<div style="padding:16px;color:#b3261e;font-size:12.5px">تعذر الفتح: ' + esc(e.message) + '</div>';
  });
}

function downloadDoc(d) {
  call('getDocument', { id: d.id }).then(function (r) {
    if (!r || !r.ok) { toast((r && r.error) || 'تعذر التنزيل', true); return; }
    var bin = atob(r.data);
    var buf = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([buf], { type: r.mime || 'application/octet-stream' }));
    var a = document.createElement('a');
    a.href = url; a.download = d.name || 'document';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }).catch(function (e) { toast('تعذر التنزيل: ' + e.message, true); });
}
/* ============ الخطة السنوية ٢٠٢٧ ============ */
var PLAN2027_DEFAULT = {"activities": [{"no": "1", "goal": ". ترسيخ مفاهيم وثقافة سلامة المرضى", "sub": "• تعريف العاملين بمفهوم سلامة المرضى والضرر القابل للمنع.\n• تعزيز ثقافة عادلة غير عقابية تركز على التعلم والتحسين.\n• توضيح أدوار العاملين وحقوق المريض ومشاركته في الرعاية.\n• توحيد المفاهيم الأساسية ومبادئ التواصل الآمن.", "act": "تنفيذ جلسات تأسيسية قصيرة لجميع الفئات عن مفاهيم سلامة المرضى وثقافة السلامة.\n2) مناقشة حالات تعليمية مبسطة من بيئة العمل دون ذكر بيانات تعريفية.\nتنفيذ اختبار قبلي وبعدي وتوثيق الحضور والنتائج.", "owner": "إدارة سلامة المرضى بالمديرية", "months": [0, 1, 3, 6, 9], "fund": "موارد تدريب داخلية", "mon": "• سجل حضور ونسبة تغطية حسب الفئة.\n• اختبار قبلي/بعدي\nجولة ملاحظة/مقابلات عشوائية", "rep": "كل ٣ شهور + مدخل معايير GAHAR/APC في فبراير", "note": ""}, {"no": "2", "goal": "الإبلاغ عن الحوادث والأحداث الوشيكة والتعلم منها", "sub": "التمييز بين الحدث الضار والحدث الوشيك والظرف غير الآمن والحدث الجسيم.\n• معرفة ما يجب الإبلاغ عنه ومتى وكيف ولمن.\n• إتقان استكمال نموذج الإبلاغ وحماية سرية المعلومات.\n• فهم فرز البلاغات والتحقيق واستخلاص الدروس والإجراءات التصحيحية", "act": ") شرح نظام الإبلاغ المعتمد بالمنشأة ومسارات التصعيد والإبلاغ الفوري.\n2) تدريب عملي على تعبئة نموذج بلاغ باستخدام سيناريوهات واقعية/افتراضية.\n3) محاكاة استقبال بلاغ وفرزه وتصنيفه وتحديد مستوى التحليل المطلوب.\n4) تدريب القيادات والفرق المختصة على توثيق الإجراءات التصحيحية ومتابعة إغلاقها.\n5) عقد مراجعة تعليمية دورية لبلاغ أو حدث وشيك بعد إخفاء بيانات التعريف", "owner": "إدارة سلامة المرضى بالمديرية", "months": [2, 5, 8, 11], "fund": "النماذج والسجلات المعتمدة؛", "mon": "اختبار سيناريوهات قبل/بعد.\n• تدقيق عينة من البلاغات للتحقق من اكتمال البيانات وسرعة التصعيد.\n• قياس نسبة البلاغات التي تم فرزها وتحليلها وإغلاق إجراءاتها.\n• مراجعة شهرية للاتجاهات، مع عدم اعتبار زيادة البلاغات وحدها تراجعًا في الأداء؛ فقد تعكس تحسن ثقافة الإبلاغ.", "rep": "كل ٣ شهور", "note": ""}, {"no": "3", "goal": "سلامة الدواء", "sub": "تطبيق مبادئ الاستخدام الآمن للدواء في مراحل الوصف والصرف والتحضير والإعطاء والمتابعة.\n• التعرف على الأدوية عالية الخطورة والمتشابهة في الاسم/الشكل.\n• تعزيز التحقق من هوية المريض والحساسية والتاريخ الدوائي والمصالحة الدوائية.\n• الإبلاغ عن أخطاء الدواء والأحداث الوشيكة والتفاعلات الدوائية", "act": "تدريب الأطباء والصيادلة والتمريض على نقاط التحقق الأساسية قبل وصف/صرف/إعطاء الدواء.\n2) ورشة تطبيقية على الأدوية عالية الخطورة والأدوية المتشابهة، والتخزين والوسم والفصل الآمن.\n3) تدريب على مراجعة الحساسية والتاريخ الدوائي والمصالحة الدوائية عند انتقال الرعاية حسب نطاق الخدمة.\n4) تطبيق سيناريوهات لحساب الجرعات والتحقق المستقل عند انطباقه، دون تجاوز صلاحيات الممارس.\n5) شرح الإبلاغ عن الخطأ والحدث الوشيك وتحليل أسبابه", "owner": "إدارة الصيدلة بالمديرية/المنشأة؛ الصيدلي المسؤول؛ الإدارة الطبية والتمريض؛ إدارة سلامة المرضى والجودة؛", "months": [5, 11], "fund": "قوائم الأدوية المعتمدة ونماذج المنشأة", "mon": "• اختبار معرفي وحالات تطبيقية.\n• قوائم تحقق لتخزين ووسم الأدوية عالية الخطورة والمتشابهة.\n• ملاحظة مباشرة لعينة من خطوات الإعطاء الآمن.\n• تحليل بلاغات أخطاء الدواء والاتجاهات قبل/بعد التدريب، مع توثيق إجراءات التحسين.", "rep": "كل ٦ شهور", "note": ""}, {"no": "4", "goal": "الوقاية من العدوى المرتبطة بالرعاية الصحية", "sub": "تطبيق نظافة الأيدي والاحتياطات القياسية ووسائل الوقاية الشخصية.\n• الالتزام بممارسات الحقن الآمن والتعامل الآمن مع الأدوات الحادة.\n• تطبيق مبادئ الوقاية من العدوى المرتبطة بالأجهزة والإجراءات حسب خدمات المنشأة.\n• تعزيز التنظيف والتطهير والتعامل الآمن مع النفايات والبيئة", "act": "جلسات نظرية وعملية عن لحظات نظافة الأيدي الخمس وتقنياتها.\n2) محطات تدريب على اختيار وارتداء وخلع معدات الوقاية الشخصية.\n3) محاكاة الحقن الآمن والتخلص من الأدوات الحادة والتعامل مع التعرض المهني.\n4) بالمستشفيات: تدريب موجّه للأقسام عالية الخطورة على حزم الوقاية من عدوى القساطر والأجهزة التنفسية والجروح وفق الخدمات المقدمة.\n5) بالرعاية الأولية: تدريب على نظافة الأيدي والحقن الآمن والتطهير والتعامل مع الأدوات والنفايات في غرف التطعيم والإجراءات والعيادات.\n6) جولات ملاحظة وتغذية راجعة فورية", "owner": "إدارة/فريق مكافحة العدوى؛ إدارة سلامة المرضى؛", "months": [2, 5, 8, 11], "fund": "المستلزمات المتاحة للتدريب العملي؛ ملصقات وإرشادات؛ أدوات محاكاة بسيطة", "mon": "قائمة ملاحظة مباشرة لنظافة الأيدي ومعدات الوقاية والحقن الآمن.\n• اختبار عملي قصير باستخدام قائمة تحقق.\n• قياس الالتزام في جولات دورية ومقارنة النتائج بخط الأساس.\n• متابعة مؤشرات العدوى المرتبطة بالرعاية في المستشفيات وفق نظام الترصد المعتمد، دون نسبة أي تغير للتدريب وحده", "rep": "كل ٣ شهور + ملاحظة مباشرة شهرية", "note": ""}, {"no": "5", "goal": "التواصل الفعال والتسليم الآمن واستمرارية الرعاية", "sub": "استخدام أسلوب منظم لتسليم المعلومات السريرية.\n• تحسين التواصل بين النوبات والأقسام ومستويات الرعاية.\n• توثيق المعلومات الحرجة وخطط المتابعة بوضوح.\n• تعزيز مشاركة المريض/مرافقه والتحقق من فهم التعليمات", "act": "تدريب عملي على نموذج SBAR أو النموذج المعتمد بالمنشأة.\n2) تمثيل أدوار لتسليم الحالات بين النوبات والتحويلات الداخلية والخارجية.\n3) تدريب على الإبلاغ الشفهي/الهاتفي عن الأوامر والنتائج الحرجة وإعادة القراءة عند انطباق السياسة.\n4) تدريب العاملين بالرعاية الأولية على الإحالة الآمنة واستكمال بيانات الإحالة والمتابعة.\n5) مراجعة عينات من نماذج التسليم والإحالة وتقديم تغذية راجعة", "owner": "إدارة التمريض", "months": [1, 7], "fund": "نماذج التسليم والإحالة المعتمدة؛ حالات تدريبية", "mon": "قياس اكتمال العناصر الأساسية في النموذج.\n• متابعة حالات التأخير/سوء التواصل المبلغ عنها والإجراءات المتخذة", "rep": "كل ٦ شهور", "note": ""}, {"no": "6", "goal": "سلامة الإجراءات والرعاية والتعرف على المخاطر السريرية", "sub": "تعزيز التحقق الصحيح من هوية المريض قبل تقديم الرعاية.\n• تطبيق التحقق قبل الإجراءات والتدخلات حسب نوع الخدمة.\n• الوقاية من السقوط وتقرحات الضغط ومخاطر نقل الدم/العينات عند انطباقها.\n• تعزيز الاستجابة الأولية للحالات الطارئة داخل نطاق اختصاص العاملين", "act": "تدريب على استخدام معرفين للمريض وفق سياسة المنشأة، وعدم الاعتماد على رقم الغرفة/المكان.\n2) بالمستشفيات: تدريب الفرق المعنية على قوائم التحقق قبل الإجراءات الجراحية/التداخلية، وتحديد الموضع والتوقف الآمن (time-out) حسب نوع الإجراء.\n3) بالرعاية الأولية: تطبيق التحقق من الهوية قبل التطعيم وسحب العينات وصرف الدواء والإجراءات.\n4) تدريب على تقييم خطر السقوط والتدخلات الوقائية في المواقع التي تقدم رعاية تستلزم ذلك.\n5) محاكاة استدعاء المساعدة/الاستجابة الأولية للطوارئ وفق بروتوكولات المنشأة", "owner": "", "months": [0, 3, 6, 9], "fund": "قوائم التحقق والنماذج؛ أدوات محاكاة متاحة", "mon": "• قوائم تحقق وملاحظة مباشرة قبل الإجراء/التطعيم/سحب العينة.\n• تدقيق عينة من الملفات والنماذج.\n• قياس الالتزام بهوية المريض والتوقف الآمن حيث ينطبق.\n• تسجيل فجوات التطبيق وخطة تصحيحية ومسؤول وموعد إغلاق", "rep": "كل ٣ شهور", "note": ""}, {"no": "7", "goal": "إدارة المخاطر وتحليل الأسباب الجذرية وأدوات التحسين", "sub": "التعرف على مصادر الخطر وتقييم احتمالية الحدوث وشدة الأثر.\n• استخدام أدوات تحليل مناسبة للحوادث والأحداث الجسيمة.\n• التمييز بين الأسباب النظامية والعوامل المساهمة واللوم الفردي.\n• بناء إجراءات تصحيحية ووقائية قابلة للقياس والتحقق من فعاليتها", "act": "تدريب على تحديد المخاطر وإعداد/تحديث سجل المخاطر بالمنشأة.\n2) ورشة عملية على تحليل السبب الجذري (RCA) باستخدام حالة تعليمية.\n3) تدريب على مخطط عظمة السمكة، و5 لماذا، وباريتو عند توافر البيانات.\n4) تدريب على تحليل أنماط الإخفاق وآثاره (FMEA) للعمليات عالية الخطورة عند توافر فريق متعدد التخصصات.\n5) إعداد خطة إجراء تصحيحي تتضمن السبب والإجراء والمسؤول والموعد ومؤشر الفاعلية", "owner": "إدارة سلامة المرضى بالمديرية؛ فرق الجودة وسلامة المرضى بالمنشآت؛ لجنة المخاطر/", "months": [3, 4, 9], "fund": "نماذج سجل المخاطر والتحليل؛", "mon": "تقييم عملي لحالة تحليلية وفق قائمة تحقق.\n• مراجعة جودة تحليلات الحوادث وخطط العمل.\n• نسبة الإجراءات التصحيحية المغلقة في موعدها.\n• التحقق من الفاعلية بعد التنفيذ وعدم تكرار الخلل أو انخفاضه وفق المؤشر المناسب", "rep": "كل ٦ شهور", "note": ""}, {"no": "8", "goal": "سلامة المرضى في الرعاية الصحية الأولية", "sub": "• تطبيق ممارسات سلامة المريض الملائمة للخدمات المقدمة بالوحدة/المركز.\n• تحسين التعرف على المريض، وسلامة الدواء، ونظافة الأيدي، والحقن الآمن.\n• ضمان التواصل والإحالة والمتابعة الآمنة والنتائج الحرجة.\n• إدماج الإبلاغ عن الحوادث والأحداث الوشيكة في العمل اليومي", "act": ") تنفيذ يوم تدريبي تطبيقي داخل كل منشأة/مجموعة منشآت للرعاية الأولية.\n2) محطات تدريب على هوية المريض قبل التطعيم وسحب العينات وصرف الدواء.\n3) مراجعة الأدوية عالية الخطورة والمتشابهة والتخزين والوسم وفق نطاق الخدمة.\n4) تطبيق نظافة الأيدي والاحتياطات القياسية والحقن الآمن في غرف التطعيم والإجراءات.\n5) تمثيل سيناريوهات النتائج الحرجة والإحالة والاتصال بالمريض والمتابعة.\n6) تدريب العاملين على الإبلاغ عن الحوادث والظروف غير الآمنة.", "owner": "", "months": [3, 9], "fund": "", "mon": "قائمة تحقق ميدانية خاصة بالرعاية الأولية.\n• اختبار قبلي/بعدي", "rep": "كل ٦ شهور", "note": "يوم تطبيقي في كل منشأة"}, {"no": "9", "goal": ". قياس أثر التدريب والتحسين المستمر", "sub": "قياس المعرفة والمهارات قبل التدريب وبعده.\n• التحقق من انتقال أثر التدريب إلى الممارسة الفعلية.\n• تحليل الفجوات وتحديد إجراءات التحسين والاستدراك.\n• إعداد تقرير سنوي يوضح التغطية والنتائج والتوصيات لعام 2028", "act": "اعتماد أدوات موحدة: سجل حضور، اختبار قبلي/بعدي، تقييم مهارة، قائمة ملاحظة، ونموذج متابعة تطبيق.\n2) تجميع بيانات التدريب شهريًا من المنشآت في سجل موحد.\n3) تنفيذ مراجعة ربع سنوية لنتائج التدريب ومؤشرات التطبيق والحوادث ذات الصلة.\n4) إعادة تدريب العاملين الذين لم يجتازوا التقييم أو لم يثبت تطبيقهم للممارسة.\n5) إعداد تقرير ختامي يتضمن نسب التغطية والتحسن والفجوات والموارد المطلوبة وخطة الاستدامة", "owner": "إدارة سلامة المرضى بالمديرية؛", "months": [2, 5, 8, 10, 11], "fund": "", "mon": "مراجعة ربع سنوية للأداء والتطبيق.\n• تدقيق عينة من الأدلة والسجلات.\n• تقرير سنوي نهائي يوضح ما تحقق وما لم يتحقق وأسباب الفجوات والإجراءات المقترحة", "rep": "تجميع بيانات شهري + مراجعة ربع سنوية (مارس · يونيو · سبتمبر · ديسمبر)", "note": "نوفمبر: مؤشرات الأداء QPI.05–QPI.08"}], "map": [{"month": "يناير", "std": "متطلبات السلامة العامة وثقافة سلامة المريض", "codes": "GSR.01–GSR.29 / PCC.01", "prog": "المفاهيم الأساسية لسلامة المرضى وثقافة السلامة"}, {"month": "فبراير", "std": "متطلبات الاعتماد المسبقة ومدخل معايير GAHAR 2025", "codes": "APC", "prog": "متطلبات سلامة المرضى ذات الصلة بمعايير GAHAR 2025"}, {"month": "مارس", "std": "الإبلاغ عن الحوادث والأحداث الوشيكة والأحداث الجسيمة", "codes": "QPI.10 / QPI.11", "prog": "الإبلاغ عن الأحداث العارضة والأخطاء الوشيكة"}, {"month": "أبريل", "std": "برنامج إدارة المخاطر", "codes": "QPI.09", "prog": "تحديد المخاطر وتقييمها وإدارتها"}, {"month": "مايو", "std": "تحليل الأسباب الجذرية والتحسين المستدام", "codes": "QPI.12", "prog": "تحليل الأسباب الجذرية للحوادث والإجراءات التصحيحية"}, {"month": "يونيو", "std": "سلامة الدواء", "codes": "MMS.01–MMS.17", "prog": "سلامة الدواء ومنع الأخطاء الدوائية"}, {"month": "يوليو", "std": "التعريف الصحيح بالمريض والتواصل الآمن", "codes": "ACT.03 / ICD.18 / ICD.19", "prog": "التعريف الصحيح بالمريض والتواصل الآمن"}, {"month": "أغسطس", "std": "تسليم الحالات وانتقال الرعاية", "codes": "ACT.08", "prog": "تسليم وتسلم الحالات وانتقال الرعاية"}, {"month": "سبتمبر", "std": "الممارسات الآمنة والوقاية من المخاطر", "codes": "ICD.10 / ICD.11 / ICD.12 / ICD.22  CSS.02 / CSS.03 / CSS.05 / IPC.04", "prog": "الممارسات الآمنة والوقاية من المخاطر المرتبطة برعاية المرضى"}, {"month": "أكتوبر", "std": "سلامة المرضى في وحدات ومراكز الرعاية الأولية", "codes": "معايير وحدات الرعاية الأولية 2025", "prog": "سلامة المرضى في وحدات ومراكز الرعاية الأولية"}, {"month": "نوفمبر", "std": "مؤشرات الأداء وقياس النتائج", "codes": "QPI.05–QPI.08", "prog": "مؤشرات سلامة المرضى وقياس الأداء وإعداد خطط التحسين"}, {"month": "ديسمبر", "std": "تأهيل المدربين وقياس أثر التدريب", "codes": "WFM.01", "prog": "إعداد المدربين وقياس أثر التدريب والتقييم السنوي"}]};

var PLAN_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function plan2027() {
  var raw = DB && DB.settings && DB.settings.annualPlan;
  if (raw) {
    try {
      var p = JSON.parse(raw);
      if (p && p.activities && p.activities.length) {
        if (!p.map || !p.map.length) p.map = PLAN2027_DEFAULT.map;
        return p;
      }
    } catch (e) {}
  }
  return JSON.parse(JSON.stringify(PLAN2027_DEFAULT));
}

function savePlan2027(p) {
  return call('saveSettings', { data: { annualPlan: JSON.stringify(p) } }).then(function (r) {
    if (r && r.ok) {
      DB.settings = r.settings || DB.settings || {};
      DB.settings.annualPlan = JSON.stringify(p);
      toast('تم الحفظ');
      render();
    } else toast((r && r.error) || 'تعذر الحفظ', true);
  }).catch(function (e) { toast('تعذر الحفظ: ' + e.message, true); });
}

function planMonthChips(a) {
  var ms = a.months || [];
  if (!ms.length) return '<span style="font-size:11px;color:#a35a00;background:#fdf0e0;padding:2px 8px;border-radius:8px">الشهور غير محددة</span>';
  return ms.slice().sort(function (x, y) { return x - y; }).map(function (i) {
    return '<span style="font-size:11px;color:#0f3d5c;background:var(--teal-soft);padding:2px 8px;border-radius:8px;margin-inline-end:4px">' + PLAN_MONTHS[i] + '</span>';
  }).join('');
}

function viewPlan2027() {
  var p = plan2027();
  var box = el('div');

  var top = el('div', 'card');
  top.appendChild(secTitle('الخطة السنوية ٢٠٢٧', p.activities.length + ' نشاط'));
  addHtml(top, '<div style="font-size:11.5px;color:#5b7284;line-height:1.8;margin-top:2px">' +
    'الخطة التدريبية لإدارة سلامة المرضى — مديرية الشؤون الصحية بمطروح. اضغط على أي نشاط لتعديله أو تحديد شهوره، والتعديل بيتحفظ ويفضل على أي جهاز.</div>');
  var counts = {};
  p.activities.forEach(function (a) { (a.months || []).forEach(function (i) { counts[i] = (counts[i] || 0) + 1; }); });
  var strip = el('div');
  strip.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding:8px 0 2px';
  PLAN_MONTHS.forEach(function (m, i) {
    var c = el('div');
    c.style.cssText = 'min-width:62px;text-align:center;background:' + (counts[i] ? 'var(--teal-soft)' : '#f4f8fb') + ';border:1px solid #e2ecf2;border-radius:10px;padding:6px 4px';
    c.innerHTML = '<div style="font-size:15px;font-weight:800;color:#0f3d5c">' + (counts[i] || 0) + '</div><div style="font-size:10px;color:#5b7284">' + m + '</div>';
    strip.appendChild(c);
  });
  top.appendChild(strip);
  box.appendChild(top);

  var listCard = el('div', 'card');
  listCard.appendChild(secTitle('الأنشطة', p.activities.length));
  p.activities.forEach(function (a, idx) {
    var it = el('div', 'item clickable');
    it.style.cssText = 'align-items:flex-start;flex-wrap:wrap';
    it.innerHTML = '<div style="width:28px;height:28px;border-radius:9px;background:var(--teal-soft);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:#0f3d5c">' + esc(a.no || (idx + 1)) + '</div>' +
      '<div class="body"><div class="t">' + esc(a.goal || '') + '</div>' +
      '<div class="s" style="line-height:1.7">' + esc(String(a.act || '').slice(0, 130)) + (String(a.act || '').length > 130 ? '…' : '') + '</div>' +
      (a.rep ? '<div class="s" style="margin-top:4px;color:#0f3d5c">🔁 ' + esc(a.rep) + '</div>' : '') +
      (a.note ? '<div class="s" style="margin-top:2px;color:#a35a00">' + esc(a.note) + '</div>' : '') +
      '<div style="margin-top:6px">' + planMonthChips(a) + '</div></div>';
    it.onclick = function () { openPlanActivity(p, idx); };
    listCard.appendChild(it);
  });
  box.appendChild(listCard);

  var mapCard = el('div', 'card');
  mapCard.appendChild(secTitle('خريطة الشهور والمعايير', p.map.length + ' شهر'));
  p.map.forEach(function (m, i) {
    var it = el('div', 'item clickable');
    it.style.cssText = 'align-items:flex-start;flex-wrap:wrap';
    it.innerHTML = '<div style="width:28px;height:28px;border-radius:9px;background:#f4f8fb;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#0f3d5c">' + (i + 1) + '</div>' +
      '<div class="body"><div class="t">' + esc(m.month) + ' — ' + esc(m.std) + '</div>' +
      '<div class="s" style="line-height:1.7">' + esc(m.prog) + '</div>' +
      '<div class="s" style="color:#0a7a4a;direction:ltr;text-align:right;margin-top:3px">' + esc(m.codes) + '</div></div>';
    it.onclick = function () { openPlanMonth(p, i); };
    mapCard.appendChild(it);
  });
  box.appendChild(mapCard);
  return box;
}

function openPlanActivity(p, idx) {
  var a = p.activities[idx];
  var fld = function (label, id, val, rows) {
    return '<div class="field" style="margin-bottom:8px"><label>' + label + '</label>' +
      (rows ? '<textarea id="' + id + '" rows="' + rows + '">' + esc(val || '') + '</textarea>' : '<input class="inp" id="' + id + '" value="' + esc(val || '') + '">') + '</div>';
  };
  var monthsHtml = '<div class="field" style="margin-bottom:8px"><label>شهور التنفيذ</label><div style="display:flex;flex-wrap:wrap;gap:6px">' +
    PLAN_MONTHS.map(function (m, i) {
      return '<label style="font-size:12px;display:flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:9px;padding:5px 8px">' +
        '<input type="checkbox" class="planM" value="' + i + '"' + ((a.months || []).indexOf(i) >= 0 ? ' checked' : '') + '>' + m + '</label>';
    }).join('') + '</div></div>';
  var html = fld('الهدف الرئيسي', 'plGoal', a.goal, 2) + fld('الهدف الفرعي', 'plSub', a.sub, 3) +
    fld('النشاط', 'plAct', a.act, 3) + fld('المسؤول عن التنفيذ', 'plOwner', a.owner, 2) +
    fld('التكرار', 'plRep', a.rep, 0) + fld('ملاحظة', 'plNote', a.note, 0) +
    monthsHtml + fld('التمويل / الموارد', 'plFund', a.fund, 2) + fld('المتابعة والتقييم', 'plMon', a.mon, 2);
  modal('النشاط ' + (a.no || (idx + 1)) + ' — الخطة السنوية', html, [
    { label: 'حفظ التعديل', onClick: function (c, btn) {
        var sc = c || document;
        var val = function (id) { var e = sc.querySelector('#' + id); return e ? e.value : ''; };
        a.goal = val('plGoal').trim(); a.sub = val('plSub').trim(); a.act = val('plAct').trim();
        a.owner = val('plOwner').trim(); a.fund = val('plFund').trim(); a.mon = val('plMon').trim();
        a.rep = val('plRep').trim(); a.note = val('plNote').trim();
        a.months = [];
        sc.querySelectorAll('.planM').forEach(function (chk) { if (chk.checked) a.months.push(Number(chk.value)); });
        btn.disabled = true;
        savePlan2027(p).then(function () { closeModal(); });
      } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
}

function openPlanMonth(p, i) {
  var m = p.map[i];
  var linked = p.activities.filter(function (a) { return (a.months || []).indexOf(i) >= 0; });
  var html = '<div style="font-size:12px;color:#5b7284;line-height:1.8;margin-bottom:8px">' + esc(m.prog) + '</div>' +
    '<div style="font-size:12px;color:#0a7a4a;direction:ltr;text-align:right;margin-bottom:10px">' + esc(m.codes) + '</div>' +
    '<div style="font-size:12px;color:#0f3d5c;font-weight:700;margin-bottom:4px">الأنشطة المخططة في ' + esc(m.month) + '</div>' +
    (linked.length
      ? '<ul style="margin:0 0 10px 0;padding-inline-start:18px;font-size:12px;line-height:1.9">' + linked.map(function (a) { return '<li>' + esc(a.goal) + '</li>'; }).join('') + '</ul>'
      : '<div style="font-size:12px;color:#a35a00;margin-bottom:10px">مفيش أنشطة مربوطة بالشهر ده — تقدر تربطها من تعديل النشاط.</div>') +
    '<div class="field" style="margin-bottom:8px"><label>المعيار</label><input class="inp" id="pmStd" value="' + esc(m.std) + '"></div>' +
    '<div class="field" style="margin-bottom:8px"><label>الأكواد</label><input class="inp" id="pmCodes" value="' + esc(m.codes) + '"></div>' +
    '<div class="field"><label>برنامج الشهر</label><textarea id="pmProg" rows="3">' + esc(m.prog) + '</textarea></div>';
  modal('خريطة ' + m.month, html, [
    { label: 'حفظ التعديل', onClick: function (c, btn) {
        var sc = c || document;
        var g = function (id) { var e = sc.querySelector('#' + id); return e ? e.value.trim() : ''; };
        m.std = g('pmStd'); m.codes = g('pmCodes'); m.prog = g('pmProg');
        btn.disabled = true;
        savePlan2027(p).then(function () { closeModal(); });
      } },
    { label: 'إغلاق', cls: 'gray', onClick: closeModal }
  ]);
}
