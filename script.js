/* ============ 1. CONSTANTS & HELPERS ============ */
const KEY = 'swp_data';
const $ = s => document.querySelector(s);
const CATS = ['IT Support','Hardware Problem','Software Problem','Internet Connectivity','Electrical Issue','Furniture Issue','Office Maintenance','Other'];
const PRI = ['Low','Medium','High','Critical'];
const STAT = ['Open','In Progress','Pending','Resolved'];
const DEPTS = ['IT','HR','Finance','Operations','Sales'];
const LOCS = ['Floor 1','Floor 2','Floor 3','Conference Wing','Cafeteria'];
const RCATS = ['Meeting Room','Projector','Laptop','Desktop','Office Equipment','Conference Room','Printer'];
const ICONS = {'Meeting Room':'users','Projector':'projector','Laptop':'laptop','Desktop':'monitor','Office Equipment':'briefcase','Conference Room':'presentation','Printer':'printer'};
const COLORS = ['#2f5bea','#7c3aed','#16a34a','#f59e0b','#dc2626','#0ea5e9','#64748b','#ec4899'];
const PAGES = [['dashboard','Dashboard','layout-dashboard'],['issues','Issue Management','clipboard-list'],['report','Report an Issue','plus-circle'],['resources','Resource Management','package'],['booking','Resource Booking','calendar-check'],['employees','Employee Management','users'],['analytics','Analytics & Reports','bar-chart-3'],['notifications','Notifications','bell'],['settings','Settings','settings']];

let db, cur = 'dashboard', charts = {};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const today = () => new Date().toISOString().slice(0, 10);
const cls = s => s.replace(' ', '-');
const badge = s => `<span class="badge ${cls(s)}">${s}</span>`;

/* ============ 2. DATA (localStorage) ============ */
function seed() {
  const d = n => { const t = new Date(); t.setDate(t.getDate() - n); return t.toISOString().slice(0, 10); };
  const I = (n, t, c, p, s, dep, by, ago) => ({ id: 'ISS-' + n, title: t, category: c, priority: p, status: s, department: dep, employee: by, location: 'Floor 1', description: 'Sample issue from demo data.', date: d(ago), image: '' });
  const E = (n, name, dep, des) => ({ id: 'EMP-00' + n, name, email: name.split(' ')[0].toLowerCase() + '@company.com', department: dep, designation: des, contact: '98765432' + n + '0', joined: '2023-0' + n + '-15' });
  const R = (name, category, total) => ({ id: uid(), name, category, total });
  return {
    counter: 1006, empCounter: 6,
    issues: [I(1001,'Laptop not booting','Hardware Problem','High','Open','IT','Asha Kumar',2), I(1002,'WiFi drops in Room 3','Internet Connectivity','Critical','In Progress','Operations','Ravi Patel',9), I(1003,'Broken chair','Furniture Issue','Low','Resolved','HR','Meena Rao',35), I(1004,'Printer paper jam','Hardware Problem','Medium','Pending','Finance','John Doe',50), I(1005,'Light flickering','Electrical Issue','Medium','Resolved','Sales','Asha Kumar',70)],
    resources: [R('Meeting Room A','Meeting Room',1), R('Epson Projector','Projector',3), R('Dell Laptop','Laptop',10), R('HP Desktop','Desktop',8), R('Conference Hall','Conference Room',1), R('Laser Printer','Printer',2)],
    employees: [E(1,'Asha Kumar','IT','Developer'), E(2,'Ravi Patel','Operations','Manager'), E(3,'Meena Rao','HR','HR Executive'), E(4,'John Doe','Finance','Accountant'), E(5,'Priya Nair','Sales','Sales Lead')],
    bookings: [], notifs: [], activities: [], prefs: { notify: true }, user: { name: 'Admin User', email: 'admin@company.com' }
  };
}
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
function load() { db = JSON.parse(localStorage.getItem(KEY) || 'null') || seed(); save(); }

/* ============ 3. TOAST + NOTIFICATIONS ============ */
function toast(msg, type = 'success') {
  if (!db.prefs.notify && type === 'success') return;
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 3000);
}
function notify(msg) {
  const time = new Date().toLocaleString();
  db.notifs.unshift({ id: uid(), msg, time, read: false });
  db.activities.unshift({ msg, time });
  db.notifs = db.notifs.slice(0, 50); db.activities = db.activities.slice(0, 20);
  save(); toast(msg); updateBadge();
}
function updateBadge() {
  const n = db.notifs.filter(x => !x.read).length;
  $('#badge').textContent = n; $('#badge').style.display = n ? 'block' : 'none';
}

/* ============ 4. GENERIC FORM BUILDER ============ */
// fields: {name,label,type,options,req}
function formHTML(fields, v = {}) {
  return fields.map(f => {
    const val = v[f.name] ?? '';
    let inp;
    if (f.type === 'select') inp = `<select name="${f.name}">${f.options.map(o => `<option ${o == val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') inp = `<textarea name="${f.name}" rows="3">${esc(val)}</textarea>`;
    else if (f.type === 'file') inp = `<input name="${f.name}" type="file" accept="image/*">`;
    else inp = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}">`;
    return `<div class="field"><label>${f.label}${f.req ? ' *' : ''}</label>${inp}<small class="error"></small></div>`;
  }).join('') + '<div class="form-actions"><button class="btn primary">Save</button></div>';
}
function bindForm(form, fields, handler) {
  form.onsubmit = async e => {
    e.preventDefault();
    const data = {}; let ok = true;
    for (const f of fields) {
      const el = form.elements[f.name], err = el.parentElement.querySelector('.error');
      let val = el.value.trim(); err.textContent = '';
      if (f.type === 'file') {
        val = '';
        if (el.files[0]) val = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(el.files[0]); });
      }
      if (f.req && !val) { err.textContent = f.label + ' is required'; ok = false; }
      else if (f.type === 'email' && val && !/^\S+@\S+\.\S+$/.test(val)) { err.textContent = 'Enter a valid email'; ok = false; }
      data[f.name] = val;
    }
    if (ok && handler(data) !== false) { form.reset(); closeModal(); }
  };
}
function openModal(title, fields, values, handler) {
  $('#modal-title').textContent = title;
  const form = $('#modal-form'); form.innerHTML = formHTML(fields, values);
  bindForm(form, fields, handler);
  $('#modal').classList.add('show');
}
function openView(title, html) {
  $('#modal-title').textContent = title;
  $('#modal-form').innerHTML = `<div class="detail">${html}</div>`;
  $('#modal').classList.add('show');
}
const closeModal = () => $('#modal').classList.remove('show');

/* ============ 5. FIELD DEFINITIONS ============ */
const empNames = () => db.employees.map(e => e.name);
const issueFields = (withStatus) => [
  { name: 'title', label: 'Issue Title', req: 1 },
  { name: 'category', label: 'Category', type: 'select', options: CATS },
  { name: 'description', label: 'Description', type: 'textarea', req: 1 },
  { name: 'priority', label: 'Priority', type: 'select', options: PRI },
  { name: 'department', label: 'Department', type: 'select', options: DEPTS },
  { name: 'employee', label: 'Employee Name', req: 1 },
  { name: 'location', label: 'Location', type: 'select', options: LOCS },
  ...(withStatus ? [{ name: 'status', label: 'Status', type: 'select', options: STAT }] : []),
  { name: 'image', label: 'Image (optional)', type: 'file' }
];
const resFields = [
  { name: 'name', label: 'Resource Name', req: 1 },
  { name: 'category', label: 'Category', type: 'select', options: RCATS },
  { name: 'total', label: 'Total Quantity', type: 'number', req: 1 }
];
const empFields = [
  { name: 'name', label: 'Full Name', req: 1 }, { name: 'email', label: 'Email', type: 'email', req: 1 },
  { name: 'department', label: 'Department', type: 'select', options: DEPTS },
  { name: 'designation', label: 'Designation', req: 1 }, { name: 'contact', label: 'Contact Number', req: 1 },
  { name: 'joined', label: 'Joining Date', type: 'date', req: 1 }
];

/* ============ 6. NAVIGATION ============ */
function buildNav() {
  $('#nav').innerHTML = PAGES.map(p => `<a data-p="${p[0]}"><i data-lucide="${p[2]}"></i>${p[1]}</a>`).join('') +
    `<a id="logout"><i data-lucide="log-out"></i>Logout</a>`;
  $('#nav').onclick = e => {
    const a = e.target.closest('a'); if (!a) return;
    if (a.id === 'logout') return logout();
    go(a.dataset.p);
  };
}
function go(id) {
  cur = id;
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === id));
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.p === id));
  $('#page-title').textContent = PAGES.find(p => p[0] === id)[1];
  $('#sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  render();
}
function render() {
  ({ dashboard: rDash, issues: rIssues, report: () => {}, resources: rResources, booking: rBookings, employees: rEmployees, analytics: rAnalytics, notifications: rNotifs, settings: rSettings })[cur]();
  updateBadge(); lucide.createIcons();
}

/* ============ 7. CHARTS & COUNTERS ============ */
function chart(id, type, labels, data, label) {
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart($('#' + id), {
    type, data: { labels, datasets: [{ label, data, backgroundColor: type === 'line' ? 'rgba(47,91,234,.15)' : COLORS, borderColor: '#2f5bea', fill: true, tension: .4 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: ['doughnut', 'pie'].includes(type) } } }
  });
}
function count(el, target) {
  let n = 0; const step = Math.max(1, Math.ceil(target / 25));
  const t = setInterval(() => { n = Math.min(target, n + step); el.textContent = n; if (n >= target) clearInterval(t); }, 30);
}
function statCards(box, items) {
  $(box).innerHTML = items.map(i => `<div class="card stat"><div class="ico" style="background:${i[3]}"><i data-lucide="${i[2]}"></i></div><div><b data-n="${i[1]}">0</b><small>${i[0]}${i[4] ? '<br>' + i[4] : ''}</small></div></div>`).join('');
  document.querySelectorAll(box + ' b').forEach(b => isNaN(b.dataset.n) ? b.textContent = b.dataset.n : count(b, +b.dataset.n));
}
const countBy = (arr, key, list) => list.map(x => arr.filter(i => i[key] === x).length);
function monthly() {
  const labels = [], data = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setMonth(d.getMonth() - i);
    const m = d.toISOString().slice(0, 7);
    labels.push(d.toLocaleString('default', { month: 'short' }));
    data.push(db.issues.filter(x => x.date.startsWith(m)).length);
  }
  return [labels, data];
}
// How many units of a resource are in use right now
function inUse(r) {
  const now = new Date().toTimeString().slice(0, 5);
  return db.bookings.filter(b => b.resource === r.id && bStatus(b) === 'Booked' && b.date === today() && b.start <= now && now < b.end).length;
}

/* ============ 8. DASHBOARD ============ */
function rDash() {
  const I = db.issues, avail = db.resources.reduce((s, r) => s + Math.max(0, r.total - inUse(r)), 0);
  statCards('#stats', [
    ['Total Issues', I.length, 'clipboard-list', 'linear-gradient(135deg,#2f5bea,#0f1b4c)', 'All reported'],
    ['Open Issues', I.filter(i => i.status === 'Open').length, 'alert-circle', '#dc2626', 'Need attention'],
    ['In Progress', I.filter(i => i.status === 'In Progress').length, 'loader', '#f59e0b', 'Being fixed'],
    ['Resolved', I.filter(i => i.status === 'Resolved').length, 'check-circle', '#16a34a', 'Completed'],
    ['Employees', db.employees.length, 'users', '#7c3aed', 'Registered'],
    ['Available Resources', avail, 'package', '#0ea5e9', 'Ready to use']
  ]);
  chart('c-overview', 'doughnut', STAT, countBy(I, 'status', STAT));
  chart('c-priority', 'bar', PRI, countBy(I, 'priority', PRI), 'Issues');
  const [ml, md] = monthly(); chart('c-monthly', 'line', ml, md, 'Issues');
  chart('c-util', 'bar', db.resources.map(r => r.name), db.resources.map(r => Math.round(inUse(r) / r.total * 100)), 'In use %');
  const recent = [...I].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  $('#recent-issues').innerHTML = `<table><thead><tr><th>ID</th><th>Title</th><th>Priority</th><th>Status</th></tr></thead><tbody>${recent.map(i => `<tr><td>${i.id}</td><td>${esc(i.title)}</td><td>${badge(i.priority)}</td><td>${badge(i.status)}</td></tr>`).join('')}</tbody></table>`;
  $('#activities').innerHTML = db.activities.slice(0, 6).map(a => `<li><span>${esc(a.msg)}</span><small class="muted">${a.time}</small></li>`).join('') || '<li class="empty">No activity yet</li>';
}

/* ============ 9. ISSUES ============ */
function fillSelect(id, list, all) { $(id).innerHTML = `<option value="">${all}</option>` + list.map(x => `<option>${x}</option>`).join(''); }
function rIssues() {
  const q = $('#i-search').value.toLowerCase(), c = $('#i-cat').value, p = $('#i-pri').value, s = $('#i-stat').value, so = $('#i-sort').value;
  let list = db.issues.filter(i => (!q || (i.title + i.id + i.employee).toLowerCase().includes(q)) && (!c || i.category === c) && (!p || i.priority === p) && (!s || i.status === s));
  list.sort((a, b) => so === 'old' ? a.date.localeCompare(b.date) : so === 'pri' ? PRI.indexOf(b.priority) - PRI.indexOf(a.priority) : so === 'title' ? a.title.localeCompare(b.title) : b.date.localeCompare(a.date));
  $('#issue-table').innerHTML = list.length ? `<table><thead><tr><th>ID</th><th>Title</th><th>Category</th><th>Reported By</th><th>Priority</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead><tbody>${list.map(i => `<tr><td>${i.id}</td><td>${esc(i.title)}</td><td>${i.category}</td><td>${esc(i.employee)}</td><td>${badge(i.priority)}</td>
    <td><select onchange="setStatus('${i.id}',this.value)">${STAT.map(x => `<option ${x === i.status ? 'selected' : ''}>${x}</option>`).join('')}</select></td><td>${i.date}</td>
    <td><button class="act" onclick="viewIssue('${i.id}')"><i data-lucide="eye"></i></button><button class="act" onclick="editIssue('${i.id}')"><i data-lucide="pencil"></i></button><button class="act" onclick="delIssue('${i.id}')"><i data-lucide="trash-2"></i></button></td></tr>`).join('')}</tbody></table>` : '<p class="empty">No issues found</p>';
  lucide.createIcons();
}
function setStatus(id, status) {
  const i = db.issues.find(x => x.id === id); i.status = status;
  notify(`Issue ${id} status changed to ${status}`); rIssues();
}
function viewIssue(id) {
  const i = db.issues.find(x => x.id === id);
  openView('Issue ' + i.id, ['title','category','priority','status','department','employee','location','date','description'].map(k => `<p><b>${k}:</b> ${esc(i[k])}</p>`).join('') + (i.image ? `<img src="${i.image}" style="max-width:100%;border-radius:10px;margin-top:8px">` : ''));
}
function editIssue(id) {
  const i = db.issues.find(x => x.id === id);
  openModal('Edit Issue ' + id, issueFields(true), i, d => { if (!d.image) d.image = i.image; Object.assign(i, d); save(); notify('Issue ' + id + ' updated'); rIssues(); });
}
function delIssue(id) {
  if (!confirm('Delete issue ' + id + '?')) return;
  db.issues = db.issues.filter(x => x.id !== id); save(); toast('Issue deleted'); rIssues();
}
function initReport() {
  const f = issueFields(false);
  $('#report-form').innerHTML = formHTML(f, { employee: db.user.name });
  bindForm($('#report-form'), f, d => {
    const id = 'ISS-' + db.counter++;
    db.issues.push({ ...d, id, status: 'Open', date: today() });
    notify('New issue reported: ' + id); go('issues');
  });
}

/* ============ 10. RESOURCES ============ */
function rResources() {
  const q = $('#r-search').value.toLowerCase(), c = $('#r-cat').value;
  const list = db.resources.filter(r => (!q || r.name.toLowerCase().includes(q)) && (!c || r.category === c));
  $('#resource-grid').innerHTML = list.map(r => {
    const a = Math.max(0, r.total - inUse(r));
    return `<div class="card res"><div class="ico"><i data-lucide="${ICONS[r.category]}"></i></div><h3>${esc(r.name)}</h3><p>${r.category}</p><p>Total: ${r.total} | Available: ${a}</p>${badge(a ? 'Available' : 'Full')}
    <div style="margin-top:10px"><button class="act" onclick="editRes('${r.id}')"><i data-lucide="pencil"></i></button><button class="act" onclick="delRes('${r.id}')"><i data-lucide="trash-2"></i></button></div></div>`;
  }).join('') || '<p class="empty">No resources found</p>';
  lucide.createIcons();
}
function editRes(id) {
  const r = db.resources.find(x => x.id === id);
  openModal('Edit Resource', resFields, r, d => { if (+d.total < 1) { toast('Quantity must be at least 1', 'error'); return false; } Object.assign(r, d, { total: +d.total }); save(); notify('Resource updated: ' + r.name); rResources(); });
}
function delRes(id) {
  if (!confirm('Delete this resource?')) return;
  db.resources = db.resources.filter(x => x.id !== id);
  db.bookings = db.bookings.filter(b => b.resource !== id); save(); toast('Resource deleted'); rResources();
}

/* ============ 11. BOOKINGS ============ */
const bStatus = b => b.cancelled ? 'Cancelled' : (new Date(b.date + 'T' + b.end) < new Date() ? 'Completed' : 'Booked');
function rBookings() {
  $('#booking-table').innerHTML = db.bookings.length ? `<table><thead><tr><th>Employee</th><th>Resource</th><th>Date</th><th>Time</th><th>Purpose</th><th>Status</th><th>Action</th></tr></thead><tbody>${[...db.bookings].reverse().map(b => {
    const r = db.resources.find(x => x.id === b.resource), s = bStatus(b);
    return `<tr><td>${esc(b.employee)}</td><td>${esc(r ? r.name : 'Deleted')}</td><td>${b.date}</td><td>${b.start} - ${b.end}</td><td>${esc(b.purpose)}</td><td>${badge(s)}</td><td>${s === 'Booked' ? `<button class="act" onclick="cancelBooking('${b.id}')"><i data-lucide="x-circle"></i></button>` : ''}</td></tr>`;
  }).join('')}</tbody></table>` : '<p class="empty">No bookings yet</p>';
  lucide.createIcons();
}
function newBooking() {
  if (!db.resources.length || !db.employees.length) return toast('Add employees and resources first', 'error');
  const fields = [
    { name: 'employee', label: 'Employee Name', type: 'select', options: empNames() },
    { name: 'resource', label: 'Resource', type: 'select', options: db.resources.map(r => r.name) },
    { name: 'date', label: 'Booking Date', type: 'date', req: 1 },
    { name: 'start', label: 'Start Time', type: 'time', req: 1 },
    { name: 'end', label: 'End Time', type: 'time', req: 1 },
    { name: 'purpose', label: 'Purpose', req: 1 }
  ];
  openModal('Book a Resource', fields, { date: today() }, d => {
    const r = db.resources.find(x => x.name === d.resource);
    if (d.date < today()) { toast('Cannot book a past date', 'error'); return false; }
    if (d.end <= d.start) { toast('End time must be after start time', 'error'); return false; }
    const clash = db.bookings.filter(b => b.resource === r.id && !b.cancelled && b.date === d.date && b.start < d.end && b.end > d.start).length;
    if (clash >= r.total) { toast('This resource is already booked for that time', 'error'); return false; }
    db.bookings.push({ ...d, id: uid(), resource: r.id, cancelled: false });
    notify(`${d.employee} booked ${r.name} on ${d.date}`); rBookings();
  });
}
function cancelBooking(id) {
  const b = db.bookings.find(x => x.id === id); b.cancelled = true;
  notify('Booking cancelled for ' + b.employee); rBookings();
}

/* ============ 12. EMPLOYEES ============ */
function rEmployees() {
  const q = $('#e-search').value.toLowerCase(), d = $('#e-dept').value;
  const list = db.employees.filter(e => (!q || (e.name + e.email + e.id).toLowerCase().includes(q)) && (!d || e.department === d));
  $('#employee-table').innerHTML = list.length ? `<table><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Department</th><th>Designation</th><th>Contact</th><th>Joined</th><th>Actions</th></tr></thead><tbody>${list.map(e => `<tr><td>${e.id}</td><td>${esc(e.name)}</td><td>${esc(e.email)}</td><td>${e.department}</td><td>${esc(e.designation)}</td><td>${esc(e.contact)}</td><td>${e.joined}</td>
  <td><button class="act" onclick="viewEmp('${e.id}')"><i data-lucide="eye"></i></button><button class="act" onclick="editEmp('${e.id}')"><i data-lucide="pencil"></i></button><button class="act" onclick="delEmp('${e.id}')"><i data-lucide="trash-2"></i></button></td></tr>`).join('')}</tbody></table>` : '<p class="empty">No employees found</p>';
  lucide.createIcons();
}
function viewEmp(id) {
  const e = db.employees.find(x => x.id === id);
  openView(e.name, Object.entries(e).map(([k, v]) => `<p><b>${k}:</b> ${esc(v)}</p>`).join(''));
}
function editEmp(id) {
  const e = db.employees.find(x => x.id === id);
  openModal('Edit Employee', empFields, e, d => { Object.assign(e, d); save(); toast('Employee updated'); rEmployees(); });
}
function delEmp(id) {
  if (!confirm('Delete this employee?')) return;
  db.employees = db.employees.filter(x => x.id !== id); save(); toast('Employee deleted'); rEmployees();
}

/* ============ 13. ANALYTICS ============ */
function rAnalytics() {
  const I = db.issues, res = I.filter(i => i.status === 'Resolved').length;
  const catCounts = countBy(I, 'category', CATS), top = Math.max(...catCounts, 0);
  statCards('#a-stats', [
    ['Total Reported', I.length, 'clipboard-list', '#2f5bea'], ['Resolved', res, 'check-circle', '#16a34a'],
    ['Pending (not resolved)', I.length - res, 'clock', '#f59e0b'],
    ['Resolution Rate', I.length ? Math.round(res / I.length * 100) + '%' : '0%', 'trending-up', '#7c3aed'],
    ['Top Category: ' + (top ? CATS[catCounts.indexOf(top)] : 'None'), top, 'award', '#dc2626']
  ]);
  chart('c-dept', 'bar', DEPTS, countBy(I, 'department', DEPTS), 'Issues');
  chart('c-usage', 'bar', db.resources.map(r => r.name), db.resources.map(r => db.bookings.filter(b => b.resource === r.id && !b.cancelled).length), 'Bookings');
  const [ml, md] = monthly(); chart('c-month2', 'line', ml, md, 'Issues');
}

/* ============ 14. NOTIFICATIONS & SETTINGS ============ */
function rNotifs() {
  $('#notif-list').innerHTML = db.notifs.map(n => `<li class="${n.read ? '' : 'unread'}"><span>${esc(n.msg)}</span><small class="muted">${n.time}</small></li>`).join('') || '<li class="empty">No notifications</li>';
}
function rSettings() {
  $('#s-name').value = db.user.name; $('#s-email').value = db.user.email;
  $('#s-dark').checked = document.body.dataset.theme === 'dark'; $('#s-notify').checked = db.prefs.notify;
}
function setTheme(dark) {
  document.body.dataset.theme = dark ? 'dark' : 'light';
  localStorage.setItem('swp_theme', dark ? 'dark' : 'light');
}

/* ============ 15. LOGIN / LOGOUT ============ */
function showApp() {
  $('#login-page').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#avatar').textContent = db.user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  buildNav(); initReport(); go('dashboard');
}
function logout() {
  sessionStorage.removeItem('swp_login'); localStorage.removeItem('swp_login');
  $('#app').classList.add('hidden'); $('#login-page').classList.remove('hidden');
}
function login(remember) {
  sessionStorage.setItem('swp_login', '1');
  if (remember) localStorage.setItem('swp_login', '1');
  showApp();
}

/* ============ 16. START UP & EVENTS ============ */
document.addEventListener('DOMContentLoaded', () => {
  load(); setTheme(localStorage.getItem('swp_theme') === 'dark');
  fillSelect('#i-cat', CATS, 'All Categories'); fillSelect('#i-pri', PRI, 'All Priorities'); fillSelect('#i-stat', STAT, 'All Status');
  fillSelect('#r-cat', RCATS, 'All Categories'); fillSelect('#e-dept', DEPTS, 'All Departments');
  ['#i-search', '#i-cat', '#i-pri', '#i-stat', '#i-sort'].forEach(s => $(s).oninput = rIssues);
  ['#r-search', '#r-cat'].forEach(s => $(s).oninput = rResources);
  ['#e-search', '#e-dept'].forEach(s => $(s).oninput = rEmployees);

  $('#add-resource').onclick = () => openModal('Add Resource', resFields, {}, d => {
    if (+d.total < 1) { toast('Quantity must be at least 1', 'error'); return false; }
    db.resources.push({ id: uid(), ...d, total: +d.total }); notify('Resource added: ' + d.name); rResources();
  });
  $('#add-employee').onclick = () => openModal('Add Employee', empFields, {}, d => {
    db.employees.push({ id: 'EMP-' + String(db.empCounter++).padStart(3, '0'), ...d }); notify('Employee added: ' + d.name); rEmployees();
  });
  $('#add-booking').onclick = newBooking;
  $('#mark-read').onclick = () => { db.notifs.forEach(n => n.read = true); save(); rNotifs(); updateBadge(); };
  $('#bell').onclick = () => go('notifications');
  $('#menu-btn').onclick = () => $('#sidebar').classList.toggle('open');
  $('#theme-btn').onclick = () => setTheme(document.body.dataset.theme !== 'dark');
  $('#modal-close').onclick = closeModal;
  $('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };

  $('#profile-form').onsubmit = e => {
    e.preventDefault();
    db.user = { name: $('#s-name').value.trim() || db.user.name, email: $('#s-email').value.trim() || db.user.email };
    save(); $('#avatar').textContent = db.user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(); toast('Profile saved');
  };
  $('#s-dark').onchange = e => setTheme(e.target.checked);
  $('#s-notify').onchange = e => { db.prefs.notify = e.target.checked; save(); };
  $('#clear-data').onclick = () => {
    if (!confirm('Reset all data to the original demo data?')) return;
    localStorage.removeItem(KEY); load(); initReport(); toast('Demo data reset'); go('dashboard');
  };

  // Login
  $('#toggle-pw').onclick = () => { const p = $('#password'); p.type = p.type === 'password' ? 'text' : 'password'; };
  if (localStorage.getItem('swp_remember')) $('#email').value = localStorage.getItem('swp_remember');
  $('#demo-login').onclick = () => login(false);
  $('#login-form').onsubmit = e => {
    e.preventDefault();
    const email = $('#email').value.trim(), pw = $('#password').value, err = $('#login-error');
    if (!/^\S+@\S+\.\S+$/.test(email)) return err.textContent = 'Enter a valid email address';
    if (pw.length < 4) return err.textContent = 'Password must be at least 4 characters';
    err.textContent = '';
    if ($('#remember').checked) localStorage.setItem('swp_remember', email); else localStorage.removeItem('swp_remember');
    login($('#remember').checked);
  };
  lucide.createIcons();
  if (sessionStorage.getItem('swp_login') || localStorage.getItem('swp_login')) showApp();
});