import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, BadgeCheck, Banknote, CalendarDays, Check, CheckCircle2, ChevronRight,
  CircleHelp, ClipboardCheck, ClipboardList, Clock3, FileImage, Filter, Flag,
  LayoutDashboard, Link as LinkIcon, LockKeyhole, LogOut, Menu, Plus, Search,
  ShieldCheck, SlidersHorizontal, Upload, UserRound, Users, Wallet, X, ImagePlus
} from 'lucide-react';

const RATE_CARD = {
  'B2B 6': { host: 25, pt: 10, full: 37, pp: 1 },
  'B2B 4': { host: 17, pt: 8, full: 26, pp: 1 },
  'B2B 3': { host: 14, pt: 6, full: 21, pp: 1 },
};
const initialProfile = { name: 'Demo Staff Member', ign: 'BL PLAYER', role: 'Both', phone: '+91 ••••• ••••', upi: '', staffId: 'BL-DEMO-01' };
const today = new Date().toISOString().slice(0, 10);
const starterLobby = { id: 'sample-lobby-1', date: today, time: '11:00', code: '16L1', category: 'B2B 6', createdBy: 'Demo Host', host: 'Demo Host', hostId: 'demo', pt: '', ptId: '', status: 'Open', submissions: [] };
const readStore = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const dateLabel = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const slotLabel = (lobby, slot) => slot === 'host' ? lobby.host : lobby.pt;

function App() {
  const [profile, setProfile] = useState(() => readStore('bl_profile', initialProfile));
  const [lobbies, setLobbies] = useState(() => readStore('bl_lobbies', [starterLobby]));
  const [submissions, setSubmissions] = useState(() => readStore('bl_submissions', []));
  const [payments, setPayments] = useState(() => readStore('bl_payments', []));
  const [screen, setScreen] = useState('overview');
  const [adminMode, setAdminMode] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [lobbyModal, setLobbyModal] = useState(false);
  const [workModal, setWorkModal] = useState(null);
  const [profileEditing, setProfileEditing] = useState(false);

  useEffect(() => localStorage.setItem('bl_profile', JSON.stringify(profile)), [profile]);
  useEffect(() => localStorage.setItem('bl_lobbies', JSON.stringify(lobbies)), [lobbies]);
  useEffect(() => localStorage.setItem('bl_submissions', JSON.stringify(submissions)), [submissions]);
  useEffect(() => localStorage.setItem('bl_payments', JSON.stringify(payments)), [payments]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t); }, [toast]);

  const approved = submissions.filter(s => s.status === 'Approved');
  const pending = submissions.filter(s => s.status === 'Pending');
  const weekTotal = approved.filter(s => inCurrentWeek(s.createdAt)).reduce((sum, s) => sum + s.approvedAmount, 0);
  const openCount = lobbies.reduce((n, l) => n + (!l.host ? 1 : 0) + (!l.pt ? 1 : 0), 0);
  const filteredLobbies = lobbies.filter(l => {
    const text = `${l.code} ${l.category} ${l.createdBy} ${l.date}`.toLowerCase();
    const statusOk = statusFilter === 'All' || (statusFilter === 'Open' ? l.status !== 'Full' : l.status === 'Full');
    return text.includes(query.toLowerCase()) && statusOk;
  });

  function notify(message) { setToast(message); }
  function updateLobbies(next) { setLobbies(next.map(l => ({ ...l, status: l.host && l.pt ? 'Full' : 'Open' }))); }

  function createLobby(form) {
    const code = form.code.trim().toUpperCase();
    const identity = `${form.date}|${form.time}|${code}`;
    if (lobbies.some(l => `${l.date}|${l.time}|${l.code}` === identity)) { notify('This lobby already exists. Find it on the Lobby Board and join an open position.'); return; }
    if (!code) { notify('Enter a lobby ID first.'); return; }
    const role = profile.role;
    const lobby = { id: crypto.randomUUID(), date: form.date, time: form.time, code, category: form.category, createdBy: profile.name, host: '', hostId: '', pt: '', ptId: '', status: 'Open', submissions: [] };
    if (role === 'Host' || role === 'Both') { lobby.host = profile.name; lobby.hostId = profile.staffId; }
    if (role === 'PT Maker' || role === 'Both') { lobby.pt = profile.name; lobby.ptId = profile.staffId; }
    updateLobbies([lobby, ...lobbies]);
    setLobbyModal(false);
    notify(role === 'Both' ? 'Lobby created. You occupy Host and PT positions.' : `Lobby created. Your ${role} position is reserved.`);
  }

  function joinLobby(lobbyId, requestedSlot) {
    const target = lobbies.find(l => l.id === lobbyId);
    if (!target) return;
    const role = profile.role;
    if (role === 'Host' && requestedSlot !== 'host') return notify('Your profile role does not permit joining the PT position.');
    if (role === 'PT Maker' && requestedSlot !== 'pt') return notify('Your profile role does not permit joining the Host position.');
    if (requestedSlot === 'host' && target.host) return notify('The Host position has already been taken.');
    if (requestedSlot === 'pt' && target.pt) return notify('The PT position has already been taken.');
    const next = lobbies.map(l => {
      if (l.id !== lobbyId) return l;
      const copy = { ...l };
      if (role === 'Both' && !copy.host && !copy.pt) { copy.host = profile.name; copy.hostId = profile.staffId; copy.pt = profile.name; copy.ptId = profile.staffId; }
      else if (requestedSlot === 'host') { copy.host = profile.name; copy.hostId = profile.staffId; }
      else { copy.pt = profile.name; copy.ptId = profile.staffId; }
      return copy;
    });
    updateLobbies(next);
    notify('Position claimed successfully.');
  }

  function releasePosition(lobbyId, slot) {
    if (!adminMode) return;
    updateLobbies(lobbies.map(l => l.id === lobbyId ? { ...l, [slot]: '', [`${slot}Id`]: '' } : l));
    notify(`${slot === 'host' ? 'Host' : 'PT'} position released by admin.`);
  }

  function submitWork(form) {
    const lobby = lobbies.find(l => l.id === form.lobbyId);
    if (!lobby) return notify('Lobby not found.');
    const isHost = lobby.hostId === profile.staffId;
    const isPt = lobby.ptId === profile.staffId;
    if (!isHost && !isPt) return notify('You are not assigned to this lobby.');
    const workRole = isHost && isPt ? 'both' : isHost ? 'host' : 'pt';
    const rates = RATE_CARD[lobby.category];
    // Provisional unit rule: base rate is once per approved lobby submission; PP Clear is per reported clear.
    const base = workRole === 'both' ? rates.full : workRole === 'host' ? rates.host : rates.pt;
    const ppCount = Math.max(0, Number(form.ppCount || 0));
    const amount = base + ppCount * rates.pp;
    const item = { id: crypto.randomUUID(), lobbyId: lobby.id, lobbyCode: lobby.code, date: lobby.date, time: lobby.time, category: lobby.category, staffId: profile.staffId, staffName: profile.name, role: workRole, matches: Number(form.matches || 0), ppCount, link: form.link.trim(), proofNames: form.proofNames, requestedAmount: amount, approvedAmount: 0, status: 'Pending', createdAt: new Date().toISOString(), note: '' };
    setSubmissions([item, ...submissions]);
    setWorkModal(null);
    notify('Work submitted for admin verification.');
    setScreen('work');
  }

  function reviewSubmission(id, action, reason = '') {
    if (!adminMode) return;
    const updated = submissions.map(s => s.id === id ? { ...s, status: action, approvedAmount: action === 'Approved' ? s.requestedAmount : 0, note: reason } : s);
    setSubmissions(updated);
    notify(action === 'Approved' ? 'Work approved and added to payable earnings.' : 'Submission rejected.');
  }

  function markPaid() {
    if (!adminMode) return;
    const unpaid = approved.filter(s => !s.paid);
    if (!unpaid.length) return notify('There are no approved unpaid submissions.');
    const total = unpaid.reduce((sum, s) => sum + s.approvedAmount, 0);
    const record = { id: crypto.randomUUID(), week: currentWeekLabel(), amount: total, count: unpaid.length, paidAt: new Date().toISOString() };
    setPayments([record, ...payments]);
    setSubmissions(submissions.map(s => unpaid.some(u => u.id === s.id) ? { ...s, paid: true } : s));
    notify(`Demo payment recorded: ${money(total)}. No real money was transferred.`);
  }

  const nav = [
    ['overview', 'Overview', LayoutDashboard], ['lobbies', 'Lobby Board', ClipboardList],
    ['work', 'My Work & Proofs', FileImage], ['earnings', 'Earnings', Wallet], ['profile', 'My Profile', UserRound],
  ];
  if (adminMode) nav.push(['admin', 'Admin Review', ShieldCheck], ['payments', 'Weekly Payments', Banknote]);

  return <div className="shell">
    <aside className={`sidebar ${mobileMenu ? 'show' : ''}`}>
      <div className="brand"><div className="brand-icon">B</div><div><b>BLOODLINE</b><small>ESPORTS OPERATIONS</small></div><button className="mobile-close" onClick={() => setMobileMenu(false)}><X size={18}/></button></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(([id, label, Icon]) => <button key={id} className={`nav-link ${screen === id ? 'active' : ''}`} onClick={() => { setScreen(id); setMobileMenu(false); }}><Icon size={17}/><span>{label}</span>{screen === id && <ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
      <div className="side-bottom">
        <div className="mode-card"><ShieldCheck size={16}/><span>{adminMode ? 'Admin preview enabled' : 'Staff workspace'}</span></div>
        <button className="switch-mode" onClick={() => { setAdminMode(!adminMode); setScreen('overview'); }}>{adminMode ? 'Switch to staff view' : 'Preview admin view'} <ChevronRight size={14}/></button>
        <div className="mini-profile"><div className="avatar">{initials(profile.name)}</div><div><b>{profile.name}</b><small>{profile.role} · {profile.staffId}</small></div></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><button className="hamburger" onClick={() => setMobileMenu(true)}><Menu size={19}/></button><div className="crumb">Bloodline <span>/</span> {nav.find(n => n[0] === screen)?.[1] || 'Dashboard'}</div><div className="top-actions"><span className="demo-pill"><i/> DEMO MODE</span><div className="top-avatar">{initials(profile.name)}</div></div></header>
      <div className="content">
        <div className="demo-banner"><CircleHelp size={16}/><span><b>Interactive preview only.</b> Data is saved in this browser. OTP login, invitations, multi-user lobby locking, private proof storage and real payouts are not connected yet.</span></div>
        {screen === 'overview' && <Overview profile={profile} lobbies={lobbies} pending={pending} weekTotal={weekTotal} openCount={openCount} approved={approved} setScreen={setScreen} setLobbyModal={setLobbyModal} adminMode={adminMode}/>}
        {screen === 'lobbies' && <LobbyBoard lobbies={filteredLobbies} allLobbies={lobbies} query={query} setQuery={setQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} profile={profile} joinLobby={joinLobby} setLobbyModal={setLobbyModal} setWorkModal={setWorkModal} releasePosition={releasePosition} adminMode={adminMode}/>}
        {screen === 'work' && <WorkPage submissions={submissions.filter(s => s.staffId === profile.staffId)} setWorkModal={setWorkModal} lobbies={lobbies} profile={profile}/>}
        {screen === 'earnings' && <EarningsPage submissions={submissions.filter(s => s.staffId === profile.staffId)} payments={payments} />}
        {screen === 'profile' && <ProfilePage profile={profile} setProfile={setProfile} editing={profileEditing} setEditing={setProfileEditing} notify={notify}/>}
        {screen === 'admin' && <AdminPage submissions={submissions} reviewSubmission={reviewSubmission} adminMode={adminMode}/>}
        {screen === 'payments' && <PaymentsPage submissions={submissions} payments={payments} markPaid={markPaid} adminMode={adminMode}/>}
        <footer className="footer">BLOODLINE ESPORTS <span>•</span> HOST & PT MANAGEMENT <span>•</span> PREVIEW BUILD 0.1.0</footer>
      </div>
    </main>
    {lobbyModal && <CreateLobbyModal close={() => setLobbyModal(false)} create={createLobby}/>}
    {workModal && <WorkModal lobby={workModal} close={() => setWorkModal(null)} submit={submitWork}/>}
    {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </div>;
}

function Overview({ profile, lobbies, pending, weekTotal, openCount, approved, setScreen, setLobbyModal, adminMode }) {
  const myLobbies = lobbies.filter(l => l.hostId === profile.staffId || l.ptId === profile.staffId);
  return <>
    <div className="page-head"><div><div className="eyebrow"><i/> BLOODLINE STAFF OPERATIONS</div><h1>Work. Verified. Paid.</h1><p>Good to see you, {profile.name}. Manage your lobbies and track weekly earnings.</p></div><button className="primary" onClick={() => setLobbyModal(true)}><Plus size={17}/> Create lobby</button></div>
    <div className="stats"><Stat icon={Users} label="My lobby jobs" value={myLobbies.length} note="Created or joined"/><Stat icon={ClipboardList} label="Open positions" value={openCount} note="Across lobby board"/><Stat icon={Clock3} label="Pending approval" value={pending.length} note="Awaiting admin review"/><Stat icon={Wallet} label="Approved this week" value={money(weekTotal)} note="Not yet a real payout"/></div>
    <div className="two-col"><section className="panel"><div className="panel-head"><div><label>YOUR WORKSPACE</label><h2>Lobby workflow</h2></div><button className="subtle-link" onClick={() => setScreen('lobbies')}>Open lobby board <ChevronRight size={15}/></button></div><div className="steps"><Step n="01" title="Create or find a lobby" detail="Enter date, time, lobby ID and B2B category, or search for a lobby already created by another staff member."/><Step n="02" title="Fill Host and PT positions" detail="One Host and one PT Maker per lobby. A Both-role member can take both when both are free."/><Step n="03" title="Submit completed work" detail="Attach screenshot proof, hosted-work link, match count and PP Clear count."/><Step n="04" title="Admin verifies and pays" detail="Only approved work enters the weekly payable statement."/></div></section><section className="panel rate-preview"><div className="panel-head"><div><label>OFFICIAL RATE CARD</label><h2>Fixed staff rates</h2></div><span className="fixed-badge"><LockKeyhole size={13}/> Fixed</span></div><RateTable compact/><button className="outline wide" onClick={() => setScreen('earnings')}>View earnings <ChevronRight size={15}/></button></section></div>
    <section className="panel recent"><div className="panel-head"><div><label>RECENT ACTIVITY</label><h2>{adminMode ? 'Awaiting admin review' : 'Your recent lobbies'}</h2></div><button className="subtle-link" onClick={() => setScreen(adminMode ? 'admin' : 'lobbies')}>View all <ChevronRight size={15}/></button></div>{adminMode ? <div className="empty-row">{pending.length} work submission(s) waiting for approval. <button onClick={() => setScreen('admin')}>Review now</button></div> : myLobbies.length ? <div className="simple-list">{myLobbies.slice(0,4).map(l => <div className="simple-item" key={l.id}><div className="list-icon"><Flag size={16}/></div><div className="list-main"><b>{l.code} <span>{l.category}</span></b><small>{dateLabel(l.date)} · {formatTime(l.time)}</small></div><Status status={l.status}/></div>)}</div> : <div className="empty-row">You have no lobby assignments yet. <button onClick={() => setLobbyModal(true)}>Create your first lobby</button></div>}</section>
  </>;
}
function LobbyBoard({ lobbies, allLobbies, query, setQuery, statusFilter, setStatusFilter, profile, joinLobby, setLobbyModal, setWorkModal, releasePosition, adminMode }) {
  const assigned = l => l.hostId === profile.staffId || l.ptId === profile.staffId;
  return <><div className="page-head"><div><div className="eyebrow"><i/> STAFF-CREATED LOBBIES</div><h1>Lobby board</h1><p>Every lobby is created by a Host or PT Maker. Find an open position or create a new lobby.</p></div><button className="primary" onClick={() => setLobbyModal(true)}><Plus size={17}/> Create lobby</button></div>
    <div className="toolbar"><div className="search-box"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search lobby ID, category or staff..."/></div><div className="filter-box"><Filter size={15}/><select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option>All</option><option>Open</option><option>Full</option></select></div></div>
    <div className="lobby-grid">{lobbies.map(l => <div className="panel lobby-card" key={l.id}><div className="lobby-top"><div><span className="lobby-code">{l.code}</span><span className="category-chip">{l.category}</span></div><Status status={l.status}/></div><div className="lobby-meta"><span><CalendarDays size={14}/>{dateLabel(l.date)}</span><span><Clock3 size={14}/>{formatTime(l.time)}</span></div><div className="slots"><Slot name="HOST" person={l.host} /><Slot name="PT MAKER" person={l.pt}/></div><div className="lobby-created">Created by <b>{l.createdBy}</b></div><div className="lobby-actions">{assigned(l) ? <button className="outline" onClick={() => setWorkModal(l)}><Upload size={15}/> Submit work</button> : <><button className="outline" disabled={profile.role === 'PT Maker' || !!l.host} onClick={() => joinLobby(l.id,'host')}>Join Host</button><button className="outline" disabled={profile.role === 'Host' || !!l.pt} onClick={() => joinLobby(l.id,'pt')}>Join PT</button>{profile.role === 'Both' && !l.host && !l.pt && <button className="primary" onClick={() => joinLobby(l.id,'host')}>Take both</button>}</>}{adminMode && <button className="danger-icon" title="Release Host" onClick={() => releasePosition(l.id,'host')}><X size={15}/></button>}{adminMode && <button className="danger-icon" title="Release PT" onClick={() => releasePosition(l.id,'pt')}><X size={15}/></button>}</div></div>)}</div>
    {!lobbies.length && <div className="panel empty-state"><ClipboardList size={28}/><h3>No matching lobbies</h3><p>Try another search or create a new lobby.</p></div>}
    <div className="info-strip"><ShieldCheck size={17}/><span>Only one person can hold each position. In production, the database will enforce this atomically across all signed-in users. Admin-only release controls are shown in admin preview.</span></div>
  </>;
}
function WorkPage({ submissions, setWorkModal, lobbies, profile }) {
  const ready = lobbies.filter(l => l.hostId === profile.staffId || l.ptId === profile.staffId);
  return <><div className="page-head"><div><div className="eyebrow"><i/> WORK & PROOF</div><h1>My work submissions</h1><p>Submit completed lobby work and track admin verification.</p></div><button className="primary" disabled={!ready.length} onClick={() => setWorkModal(ready[0])}><Plus size={17}/> Submit work</button></div>
    <div className="panel table-panel"><div className="panel-head"><div><label>SUBMISSION HISTORY</label><h2>{submissions.length} submission(s)</h2></div></div>{submissions.length ? <div className="table-wrap"><table><thead><tr><th>Lobby</th><th>Work date</th><th>Role</th><th>Matches</th><th>PP Clear</th><th>Amount</th><th>Status</th></tr></thead><tbody>{submissions.map(s => <tr key={s.id}><td><b>{s.lobbyCode}</b><small>{s.category}</small></td><td>{dateLabel(s.date)}</td><td>{roleName(s.role)}</td><td>{s.matches}</td><td>{s.ppCount}</td><td><b>{money(s.status === 'Approved' ? s.approvedAmount : s.requestedAmount)}</b></td><td><Status status={s.status}/></td></tr>)}</tbody></table></div> : <div className="empty-state"><FileImage size={28}/><h3>No submissions yet</h3><p>Once you are assigned to a lobby, submit screenshots and the hosted-work link here.</p></div>}</div>
  </>;
}
function EarningsPage({ submissions, payments }) {
  const approved = submissions.filter(s => s.status === 'Approved');
  const unpaid = approved.filter(s => !s.paid).reduce((sum,s) => sum + s.approvedAmount,0);
  const paid = approved.filter(s => s.paid).reduce((sum,s) => sum + s.approvedAmount,0);
  return <><div className="page-head"><div><div className="eyebrow"><i/> WEEKLY PAYOUT TRACKER</div><h1>My earnings</h1><p>Only admin-approved work appears in your payable total.</p></div><span className="fixed-badge"><CalendarDays size={14}/> Weekly cycle</span></div><div className="stats three"><Stat icon={Wallet} label="Approved unpaid" value={money(unpaid)} note="Waiting for payment"/><Stat icon={Banknote} label="Paid" value={money(paid)} note="Recorded by admin"/><Stat icon={ClipboardCheck} label="Approved jobs" value={approved.length} note="Verified submissions"/></div><section className="panel table-panel"><div className="panel-head"><div><label>EARNINGS BREAKDOWN</label><h2>Approved work</h2></div></div>{approved.length ? <div className="table-wrap"><table><thead><tr><th>Lobby</th><th>Category</th><th>Role</th><th>PP Clear</th><th>Amount</th><th>Payment</th></tr></thead><tbody>{approved.map(s=><tr key={s.id}><td>{s.lobbyCode}</td><td>{s.category}</td><td>{roleName(s.role)}</td><td>{s.ppCount}</td><td><b>{money(s.approvedAmount)}</b></td><td><Status status={s.paid ? 'Paid' : 'Unpaid'}/></td></tr>)}</tbody></table></div> : <div className="empty-row">No approved earnings yet. Pending submissions do not count as payable.</div>}</section></>;
}
function ProfilePage({ profile, setProfile, editing, setEditing, notify }) {
  const [form, setForm] = useState(profile);
  useEffect(() => setForm(profile), [profile]);
  const save = () => { setProfile({ ...profile, name: form.name.trim() || profile.name, ign: form.ign.trim(), upi: form.upi.trim() }); setEditing(false); notify('Profile updated in this demo.'); };
  return <><div className="page-head"><div><div className="eyebrow"><i/> STAFF IDENTITY</div><h1>My profile</h1><p>Keep your staff name and in-game identity up to date.</p></div>{!editing ? <button className="primary" onClick={() => setEditing(true)}>Edit profile</button> : <div className="head-buttons"><button className="outline" onClick={() => setEditing(false)}>Cancel</button><button className="primary" onClick={save}><Check size={16}/> Save changes</button></div>}</div><div className="profile-layout"><section className="panel profile-card"><div className="profile-avatar">{initials(profile.name)}</div><h2>{profile.name}</h2><p>{profile.ign || 'In-game name not set'}</p><span className="fixed-badge">{profile.role}</span><div className="profile-id">STAFF ID <b>{profile.staffId}</b></div></section><section className="panel form-panel"><div className="panel-head"><div><label>PERSONAL DETAILS</label><h2>Account information</h2></div><LockKeyhole size={18} className="muted-icon"/></div><div className="form-grid"><Field label="Full name"><input disabled={!editing} value={form.name} onChange={e => setForm({...form,name:e.target.value})}/></Field><Field label="In-game name (IGN)"><input disabled={!editing} value={form.ign} onChange={e => setForm({...form,ign:e.target.value})}/></Field><Field label="Phone number · verified"><input disabled value={profile.phone}/></Field><Field label="Staff role"><input disabled value={profile.role}/></Field><Field label="UPI ID (optional)"><input disabled={!editing} placeholder="name@bank" value={form.upi} onChange={e => setForm({...form,upi:e.target.value})}/></Field><Field label="Staff ID"><input disabled value={profile.staffId}/></Field></div><div className="info-strip"><LockKeyhole size={16}/><span>Phone number, role and staff ID are controlled by the secure account system. In production, UPI details must only be visible to the account owner and authorized admins.</span></div></section></div></>;
}
function AdminPage({ submissions, reviewSubmission, adminMode }) {
  const pending = submissions.filter(s => s.status === 'Pending');
  if (!adminMode) return <AdminLocked/>;
  return <><div className="page-head"><div><div className="eyebrow"><i/> ADMIN VERIFICATION</div><h1>Review submissions</h1><p>Check the lobby, proof details and requested amount before approval.</p></div><span className="pending-count"><Clock3 size={15}/>{pending.length} pending</span></div><div className="review-list">{pending.map(s=><div className="panel review-card" key={s.id}><div className="review-head"><div><label>{s.category} · {dateLabel(s.date)}</label><h2>{s.lobbyCode} <span>{formatTime(s.time)}</span></h2></div><Status status={s.status}/></div><div className="review-details"><div><small>Staff member</small><b>{s.staffName}</b></div><div><small>Role</small><b>{roleName(s.role)}</b></div><div><small>Matches</small><b>{s.matches}</b></div><div><small>PP Clear</small><b>{s.ppCount}</b></div><div><small>Requested amount</small><b className="green-text">{money(s.requestedAmount)}</b></div></div><div className="proof-line"><FileImage size={16}/><span>{s.proofNames?.length ? s.proofNames.join(', ') : 'No file name recorded in demo'}</span>{s.link && <a href={s.link} target="_blank" rel="noreferrer"><LinkIcon size={14}/> Open hosted link</a>}</div><div className="review-actions"><button className="reject" onClick={() => {const reason = window.prompt('Reason for rejection?') || 'Please resubmit valid proof.'; reviewSubmission(s.id,'Rejected',reason);}}><X size={15}/> Reject</button><button className="approve" onClick={() => reviewSubmission(s.id,'Approved')}><Check size={15}/> Approve {money(s.requestedAmount)}</button></div></div>)}{!pending.length && <div className="panel empty-state"><BadgeCheck size={29}/><h3>All caught up</h3><p>No work submissions are waiting for verification.</p></div>}</div></>;
}
function PaymentsPage({ submissions, payments, markPaid, adminMode }) {
  if (!adminMode) return <AdminLocked/>;
  const unpaid = submissions.filter(s => s.status === 'Approved' && !s.paid);
  const total = unpaid.reduce((sum,s) => sum + s.approvedAmount,0);
  return <><div className="page-head"><div><div className="eyebrow"><i/> WEEKLY SALARY PROCESSING</div><h1>Weekly payments</h1><p>Review approved earnings and record weekly payout completion.</p></div><button className="primary" disabled={!unpaid.length} onClick={markPaid}><Banknote size={16}/> Mark {money(total)} as paid</button></div><div className="stats three"><Stat icon={Wallet} label="Ready to pay" value={money(total)} note={`${unpaid.length} approved item(s)`}/><Stat icon={CheckCircle2} label="Payment batches" value={payments.length} note="Recorded in this demo"/><Stat icon={Users} label="Staff in queue" value={new Set(unpaid.map(s=>s.staffId)).size} note="Unique staff IDs"/></div><section className="panel table-panel"><div className="panel-head"><div><label>PAYMENT QUEUE</label><h2>Approved unpaid work</h2></div></div>{unpaid.length ? <div className="table-wrap"><table><thead><tr><th>Staff</th><th>Lobby</th><th>Role</th><th>Amount</th></tr></thead><tbody>{unpaid.map(s=><tr key={s.id}><td>{s.staffName}</td><td>{s.lobbyCode}</td><td>{roleName(s.role)}</td><td><b>{money(s.approvedAmount)}</b></td></tr>)}</tbody></table></div> : <div className="empty-row">No approved unpaid submissions.</div>}</section><section className="panel table-panel"><div className="panel-head"><div><label>PAYMENT HISTORY</label><h2>Recorded batches</h2></div></div>{payments.length ? payments.map(p=><div className="simple-item" key={p.id}><div className="list-icon"><Banknote size={16}/></div><div className="list-main"><b>{money(p.amount)}</b><small>{p.count} work item(s) · {new Date(p.paidAt).toLocaleString('en-IN')}</small></div><Status status="Paid"/></div>) : <div className="empty-row">No weekly payment batches recorded yet.</div>}</section><p className="small-warning">Recording a batch in this preview does not transfer real money. Payment integration is not connected.</p></>;
}
function CreateLobbyModal({ close, create }) {
  const [form,setForm] = useState({date:today,time:'11:00',code:'',category:'B2B 6'});
  return <Modal title="Create a lobby" close={close}><p className="modal-intro">Create a lobby record for other staff to find and fill. Your profile role automatically reserves your eligible position(s).</p><form onSubmit={e=>{e.preventDefault();create(form);}}><div className="form-grid"><Field label="Lobby date"><input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></Field><Field label="Lobby time"><input required type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></Field><Field label="Lobby ID"><input required placeholder="e.g. 16L1" value={form.code} onChange={e=>setForm({...form,code:e.target.value})}/></Field><Field label="Lobby category"><select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{Object.keys(RATE_CARD).map(k=><option key={k}>{k}</option>)}</select></Field></div><div className="info-strip"><BadgeCheck size={16}/><span>One lobby is identified by date + time + lobby ID. If it already exists, join its open position instead of creating a duplicate.</span></div><div className="modal-actions"><button type="button" className="outline" onClick={close}>Cancel</button><button className="primary" type="submit"><Plus size={16}/> Create lobby</button></div></form></Modal>;
}
function WorkModal({ lobby, close, submit }) {
  const [form,setForm] = useState({matches:'1',ppCount:'0',link:'',proofNames:[]});
  const [files,setFiles] = useState([]);
  return <Modal title={`Submit work · ${lobby.code}`} close={close}><p className="modal-intro">{lobby.category} · {dateLabel(lobby.date)} · {formatTime(lobby.time)}. Attach proof and send it for admin verification.</p><form onSubmit={e=>{e.preventDefault();submit({...form,lobbyId:lobby.id,proofNames:files.map(f=>f.name)});}}><div className="form-grid"><Field label="Number of matches"><input required type="number" min="1" value={form.matches} onChange={e=>setForm({...form,matches:e.target.value})}/></Field><Field label="PP Clear count"><input required type="number" min="0" value={form.ppCount} onChange={e=>setForm({...form,ppCount:e.target.value})}/></Field></div><Field label="Hosted lobby / work link"><input type="url" placeholder="https://..." value={form.link} onChange={e=>setForm({...form,link:e.target.value})}/></Field><Field label="Screenshot proofs"><label className="upload-box"><ImagePlus size={20}/><span>Choose screenshots</span><small>JPG, PNG or WEBP · Preview only in this build</small><input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={e=>setFiles(Array.from(e.target.files || []))}/></label></Field>{files.length>0 && <div className="file-list">{files.map(f=><span key={f.name}><FileImage size={14}/>{f.name}</span>)}</div>}<div className="info-strip"><CircleHelp size={16}/><span>Estimated earnings use the fixed lobby category rate plus ₹1 per reported PP Clear. Rate unit must be confirmed before live payroll launch.</span></div><div className="modal-actions"><button type="button" className="outline" onClick={close}>Cancel</button><button className="primary" type="submit"><Upload size={16}/> Submit for approval</button></div></form></Modal>;
}
function Modal({title,close,children}) { return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}><div className="modal"><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={close}><X size={18}/></button></div>{children}</div></div>; }
function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label>; }
function Stat({icon:Icon,label,value,note}) { return <div className="stat-card"><div className="stat-label"><Icon size={17}/>{label}</div><strong>{value}</strong><small>{note}</small></div>; }
function Step({n,title,detail}) { return <div className="step"><span>{n}</span><div><b>{title}</b><small>{detail}</small></div></div>; }
function Status({status}) { const cls = status.toLowerCase().replaceAll(' ','-'); return <span className={`status ${cls}`}>{status}</span>; }
function Slot({name,person}) { return <div className="slot"><span>{name}</span><b className={person?'taken':''}>{person || 'Available'}</b></div>; }
function RateTable({compact=false}) { return <div className="table-wrap rate-table"><table><thead><tr><th>Category</th><th>Host</th><th>PT</th><th>Full MGM</th><th>PP Clear</th></tr></thead><tbody>{Object.entries(RATE_CARD).map(([cat,r])=><tr key={cat}><td><b>{cat}</b></td><td>{money(r.host)}</td><td>{money(r.pt)}</td><td className="green-text"><b>{money(r.full)}</b></td><td>{money(r.pp)}</td></tr>)}</tbody></table>{!compact && <p className="table-note">Both-role work earns Full MGM, not Host + PT. PP Clear is additional.</p>}</div>; }
function AdminLocked() { return <div className="panel empty-state"><LockKeyhole size={30}/><h3>Admin view only</h3><p>Switch on Admin preview from the left sidebar to view this demo screen. Real admin permissions will be enforced server-side after authentication is connected.</p></div>; }
function initials(name='') { return name.split(' ').filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join('') || 'BL'; }
function roleName(role) { return role === 'both' ? 'Full MGM (Host + PT)' : role === 'host' ? 'Host' : 'PT Maker'; }
function formatTime(time='') { if (!time) return '—'; const [h,m] = time.split(':').map(Number); return new Date(2000,0,1,h,m).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}); }
function inCurrentWeek(dateText) { const d = new Date(dateText); const now = new Date(); const start = new Date(now); start.setDate(now.getDate()-((now.getDay()+6)%7)); start.setHours(0,0,0,0); return d >= start; }
function currentWeekLabel() { return `Week of ${dateLabel(new Date().toISOString().slice(0,10))}`; }

export default App;
