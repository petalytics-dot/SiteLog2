import React, { useState, useEffect } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase, ref, onValue, get, set, update, remove } from 'firebase/database';
import { Download, Plus, Trash2, LogOut, Settings, Edit2, Link2 } from 'lucide-react';

// Module-level singleton — survives re-renders, prevents duplicate initializeApp() crash
let _db = null;

const SiteLog = () => {
  const [appState, setAppState] = useState('loading'); // loading | setup | modeSelect | supervisor | employee
  const [configured, setConfigured] = useState(false);h
  const [configInput, setConfigInput] = useState('');

  const [supervisorName, setSupervisorName] = useState('');
  const [employees, setEmployees] = useState([]);
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [supervisorPassword, setSupervisorPassword] = useState('');
  const [enteredPassword, setEnteredPassword] = useState('');

  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState({
    taskName: '', employee: '', timeMinutes: 60, customMinutes: '',
    date: new Date().toISOString().split('T')[0], scope: 'in-scope',
  });
  const [empTask, setEmpTask] = useState({
    taskName: '', timeMinutes: 60, customMinutes: '',
    date: new Date().toISOString().split('T')[0], scope: 'in-scope',
  });

  const [editingTask, setEditingTask] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [showSettings, setShowSettings] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [editEmployeeName, setEditEmployeeName] = useState('');
  const [toast, setToast] = useState(null);
  const [shareUrl, setShareUrl] = useState('');

  // ─── Toast ────────────────────────────────────────────────────────────────
  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ─── Firebase helpers ─────────────────────────────────────────────────────
  const fbSet = (path, val) => {
    if (!_db) return Promise.resolve();
    return set(ref(_db, path), val);
  };
  const fbUpdate = (path, val) => {
    if (!_db) return Promise.resolve();
    return update(ref(_db, path), val);
  };
  const fbRemove = (path) => {
    if (!_db) return Promise.resolve();
    return remove(ref(_db, path));
  };

  // ─── Firebase init ────────────────────────────────────────────────────────
  const initFirebase = async (config) => {
    try {
      // Safely handle duplicate initializeApp calls (e.g., HMR, StrictMode)
      const app = getApps().length > 0 ? getApp() : initializeApp(config);
      _db = getDatabase(app);

      // One-time read: if supervisor name already exists, skip setup screen
      const snap = await get(ref(_db, 'config/supervisorName'));
      setAppState(snap.exists() ? 'modeSelect' : 'setup');

      // Real-time listeners for everything
      onValue(ref(_db, 'config/supervisorName'), s => { if (s.exists()) setSupervisorName(s.val()); });
      onValue(ref(_db, 'config/password'), s => { if (s.exists()) setSupervisorPassword(s.val()); });
      onValue(ref(_db, 'config/employees'), s => setEmployees(s.exists() ? s.val() : []));
      onValue(ref(_db, 'tasks'), s => {
        if (s.exists()) {
          const arr = [];
          s.forEach(c => { arr.push({ id: c.key, ...c.val() }); });
          setTasks(arr.reverse()); // newest first
        } else {
          setTasks([]);
        }
      });
    } catch (err) {
      console.error('Firebase init error:', err);
      setAppState('setup');
      showToast('Could not connect to Firebase. Check your config.', 'error');
    }
  };

  const setupFirebase = (config) => {
    localStorage.setItem('firebaseConfig', JSON.stringify(config));
    setConfigured(true);
    const encoded = btoa(JSON.stringify(config));
    setShareUrl(`${window.location.origin}${window.location.pathname}?config=${encoded}`);
    initFirebase(config);
  };

  useEffect(() => {
    // Check URL for ?config= param (from share link)
    const params = new URLSearchParams(window.location.search);
    const configParam = params.get('config');
    let config = null;

    if (configParam) {
      try {
        config = JSON.parse(atob(configParam));
        localStorage.setItem('firebaseConfig', JSON.stringify(config));
        window.history.replaceState({}, '', window.location.pathname); // clean URL
      } catch { /* invalid param, ignore */ }
    }

    // Fall back to localStorage
    if (!config) {
      try {
        const stored = localStorage.getItem('firebaseConfig');
        if (stored) config = JSON.parse(stored);
      } catch {}
    }

    if (config) {
      setConfigured(true);
      const encoded = btoa(JSON.stringify(config));
      setShareUrl(`${window.location.origin}${window.location.pathname}?config=${encoded}`);
      initFirebase(config);
    } else {
      setAppState('setup');
    }
  }, []);

  // ─── Setup actions ────────────────────────────────────────────────────────
  const handleConfigSubmit = () => {
    try {
      const config = JSON.parse(configInput);
      setupFirebase(config);
    } catch {
      showToast('Invalid JSON — check your Firebase config', 'error');
    }
  };

  const completeSetup = async () => {
    if (!supervisorName.trim()) { showToast('Enter supervisor name', 'error'); return; }
    if (!supervisorPassword.trim()) { showToast('Set a supervisor password', 'error'); return; }
    if (employees.length === 0) { showToast('Add at least one employee', 'error'); return; }
    await fbSet('config/supervisorName', supervisorName);
    await fbSet('config/employees', employees);
    await fbSet('config/password', supervisorPassword);
    setAppState('modeSelect');
    showToast('Team setup complete!');
  };

  // ─── Employee management (all sync to Firebase) ───────────────────────────
  const addEmployee = async () => {
    if (!newEmployeeName.trim()) return;
    const updated = [...employees, newEmployeeName.trim()];
    setEmployees(updated);
    setNewEmployeeName('');
    await fbSet('config/employees', updated);
  };

  const removeEmployee = async (idx) => {
    const updated = employees.filter((_, i) => i !== idx);
    setEmployees(updated);
    await fbSet('config/employees', updated);
  };

  const saveEmployeeName = async (idx) => {
    if (!editEmployeeName.trim()) return;
    const updated = [...employees];
    updated[idx] = editEmployeeName.trim();
    setEmployees(updated);
    setEditingEmployee(null);
    setEditEmployeeName('');
    await fbSet('config/employees', updated);
  };

  // ─── Login ────────────────────────────────────────────────────────────────
  const supervisorLogin = () => {
    if (enteredPassword !== supervisorPassword) {
      showToast('Incorrect password', 'error');
      return;
    }
    setAppState('supervisor');
    setEnteredPassword('');
  };

  const employeeLogin = () => {
    if (!selectedEmployee) { showToast('Select your name', 'error'); return; }
    setAppState('employee');
  };

  // ─── Tasks ────────────────────────────────────────────────────────────────
  const addTask = async () => {
    if (!newTask.taskName.trim()) { showToast('Enter a task description', 'error'); return; }
    if (!newTask.employee) { showToast('Select an employee', 'error'); return; }
    const id = Date.now().toString();
    const mins = newTask.timeMinutes === 0
      ? (parseInt(newTask.customMinutes) || 30)
      : newTask.timeMinutes;
    await fbSet(`tasks/${id}`, {
      taskName: newTask.taskName.trim(), employee: newTask.employee, timeMinutes: mins,
      date: newTask.date, scope: newTask.scope, verified: false, employeeCompleted: false,
      createdAt: new Date().toISOString(),
    });
    setNewTask(prev => ({ ...prev, taskName: '', timeMinutes: 60, customMinutes: '' }));
    showToast('Task added!');
  };

  const addEmpTask = async () => {
    if (!empTask.taskName.trim()) { showToast('Enter a task description', 'error'); return; }
    const id = Date.now().toString();
    const mins = empTask.timeMinutes === 0
      ? (parseInt(empTask.customMinutes) || 30)
      : empTask.timeMinutes;
    await fbSet(`tasks/${id}`, {
      taskName: empTask.taskName.trim(), employee: selectedEmployee, timeMinutes: mins,
      date: empTask.date, scope: empTask.scope, verified: false, employeeCompleted: false,
      createdAt: new Date().toISOString(), loggedByEmployee: true,
    });
    setEmpTask(prev => ({ ...prev, taskName: '', timeMinutes: 60, customMinutes: '' }));
    showToast('Time logged!');
  };

  const startEdit = (task) => {
    setEditingTask(task.id);
    setEditForm({ ...task, customMinutes: '' });
  };

  const saveEdit = async () => {
    if (!editForm.taskName?.trim()) { showToast('Task name required', 'error'); return; }
    const mins = editForm.timeMinutes === 0
      ? (parseInt(editForm.customMinutes) || 30)
      : editForm.timeMinutes;
    await fbUpdate(`tasks/${editingTask}`, {
      taskName: editForm.taskName.trim(), employee: editForm.employee,
      timeMinutes: mins, date: editForm.date, scope: editForm.scope,
    });
    setEditingTask(null);
    showToast('Task updated!');
  };

  const deleteTask = async (id) => {
    if (!window.confirm('Delete this task?')) return;
    await fbRemove(`tasks/${id}`);
    showToast('Task deleted');
  };

  const toggleVerify = async (id) => {
    const task = tasks.find(t => t.id === id);
    await fbUpdate(`tasks/${id}`, { verified: !task.verified });
  };

  const toggleDone = async (id) => {
    const task = tasks.find(t => t.id === id);
    await fbUpdate(`tasks/${id}`, { employeeCompleted: !task.employeeCompleted });
  };

  // ─── Settings ─────────────────────────────────────────────────────────────
  const changePassword = async () => {
    if (!newPassword.trim()) { showToast('Enter a new password', 'error'); return; }
    if (newPassword !== confirmPassword) { showToast('Passwords do not match', 'error'); return; }
    await fbSet('config/password', newPassword);
    setNewPassword('');
    setConfirmPassword('');
    showToast('Password updated!');
  };

  const copyShareLink = () => {
    if (!shareUrl) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl)
        .then(() => showToast('Link copied! Send it to your team — they just open it once.'))
        .catch(() => prompt('Copy this link and send to your team:', shareUrl));
    } else {
      prompt('Copy this link and send to your team:', shareUrl);
    }
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ supervisorName, employees, tasks, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `SiteLog_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const clearAllData = async () => {
    if (!window.confirm('⚠️ Delete ALL tasks? Cannot be undone.')) return;
    if (!window.confirm('Are you absolutely sure?')) return;
    await fbRemove('tasks');
    showToast('All tasks deleted');
  };

  const generateReport = () => {
    const getWeekStart = (d) => {
      const date = new Date(d);
      const day = date.getDay();
      const diff = date.getDate() - day + (day === 0 ? -6 : 1);
      return new Date(date.setDate(diff)).toISOString().split('T')[0];
    };
    const ws = getWeekStart(new Date().toISOString().split('T')[0]);
    const wt = tasks.filter(t => getWeekStart(t.date) === ws);
    if (wt.length === 0) { showToast('No tasks this week yet', 'error'); return; }

    let csv = 'Date,Employee,Task,Minutes,Hours,Scope,Done,Verified\n';
    wt.forEach(t => {
      csv += `${t.date},"${t.employee}","${t.taskName}",${t.timeMinutes},${(t.timeMinutes / 60).toFixed(2)},"${t.scope}","${t.employeeCompleted ? 'Yes' : 'No'}","${t.verified ? 'Yes' : 'No'}"\n`;
    });
    const inScope = wt.filter(t => t.scope === 'in-scope').reduce((s, t) => s + t.timeMinutes, 0);
    const outScope = wt.filter(t => t.scope === 'out-of-scope').reduce((s, t) => s + t.timeMinutes, 0);
    csv += `\n\nSUMMARY\nIn-Scope,${inScope},${(inScope / 60).toFixed(2)}\nOut-of-Scope,${outScope},${(outScope / 60).toFixed(2)}\n`;
    csv += '\nBY EMPLOYEE\nEmployee,In-Scope hrs,Out-of-Scope hrs,Total hrs\n';
    employees.forEach(emp => {
      const et = wt.filter(t => t.employee === emp);
      const ei = et.filter(t => t.scope === 'in-scope').reduce((s, t) => s + t.timeMinutes, 0);
      const eo = et.filter(t => t.scope === 'out-of-scope').reduce((s, t) => s + t.timeMinutes, 0);
      csv += `"${emp}",${(ei / 60).toFixed(2)},${(eo / 60).toFixed(2)},${((ei + eo) / 60).toFixed(2)}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `SiteLog_Report_${ws}.csv`;
    a.click();
  };

  // ─── Stats ────────────────────────────────────────────────────────────────
  const getWeekStart = (d) => {
    const date = new Date(d);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(date.setDate(diff)).toISOString().split('T')[0];
  };
  const ws = getWeekStart(new Date().toISOString().split('T')[0]);
  const weekTasks = tasks.filter(t => getWeekStart(t.date) === ws);
  const totalMin = weekTasks.reduce((s, t) => s + t.timeMinutes, 0);
  const inMin = weekTasks.filter(t => t.scope === 'in-scope').reduce((s, t) => s + t.timeMinutes, 0);
  const outMin = weekTasks.filter(t => t.scope === 'out-of-scope').reduce((s, t) => s + t.timeMinutes, 0);
  const unverifiedCount = weekTasks.filter(t => !t.verified).length;
  const pendingCount = weekTasks.filter(t => !t.employeeCompleted).length;

  // ─── Reusable sub-components ──────────────────────────────────────────────
  const inp = { width: '100%', padding: '11px 12px', border: '1px solid #cbd5e0', borderRadius: '7px', fontSize: '13px', boxSizing: 'border-box', outline: 'none' };
  const sel = { ...inp, width: undefined, flex: '1 1 140px' };

  const TimeSelect = ({ value, customVal, onChangeFn }) => (
    <>
      <select
        value={value === 0 ? 'custom' : value}
        onChange={e => {
          const v = e.target.value;
          if (v === 'custom') onChangeFn({ timeMinutes: 0, customMinutes: '' });
          else onChangeFn({ timeMinutes: Number(v), customMinutes: '' });
        }}
        style={sel}
      >
        <option value={10}>10 min</option>
        <option value={20}>20 min</option>
        <option value={30}>30 min</option>
        <option value={60}>1 hour</option>
        <option value={90}>1.5 hrs</option>
        <option value={120}>2 hours</option>
        <option value={180}>3 hours</option>
        <option value={240}>4 hours</option>
        <option value="custom">Custom…</option>
      </select>
      {value === 0 && (
        <input
          type="number"
          placeholder="Minutes"
          value={customVal || ''}
          onChange={e => onChangeFn({ customMinutes: e.target.value })}
          style={{ ...sel, flex: '1 1 80px' }}
        />
      )}
    </>
  );

  const StatCard = ({ label, value, color, sub }) => (
    <div style={{ background: 'white', borderRadius: '8px', padding: '18px 20px', borderLeft: `4px solid ${color}` }}>
      <p style={{ fontSize: '11px', color: '#718096', margin: '0 0 6px 0', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</p>
      <p style={{ fontSize: '28px', fontWeight: '700', color: '#1a202c', margin: 0 }}>{value}</p>
      {sub && <p style={{ fontSize: '11px', color: '#718096', margin: '4px 0 0 0' }}>{sub}</p>}
    </div>
  );

  const TaskCard = ({ task, isSupervisor }) => {
    const isIn = task.scope === 'in-scope';
    return (
      <div style={{
        background: isIn ? '#f0fdf4' : '#fffbeb',
        border: `1px solid ${isIn ? '#bbf7d0' : '#fde68a'}`,
        borderRadius: '8px', padding: '16px',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontWeight: '600', color: '#1a202c', margin: '0 0 6px 0', fontSize: '14px', wordBreak: 'break-word' }}>{task.taskName}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '11px', background: isIn ? '#dcfce7' : '#fef3c7', color: isIn ? '#166534' : '#92400e', padding: '2px 8px', borderRadius: '4px', fontWeight: '600' }}>
                {isIn ? 'In-Scope' : 'Out-of-Scope'}
              </span>
              {task.employeeCompleted && (
                <span style={{ fontSize: '11px', background: '#dbeafe', color: '#1e40af', padding: '2px 8px', borderRadius: '4px', fontWeight: '600' }}>✓ Done</span>
              )}
              {task.verified && (
                <span style={{ fontSize: '11px', background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: '4px', fontWeight: '600' }}>✓ Verified</span>
              )}
            </div>
          </div>
          {isSupervisor && (
            <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
              <button onClick={() => startEdit(task)} style={{ padding: '5px', background: 'none', border: 'none', cursor: 'pointer', color: '#667eea' }} title="Edit">
                <Edit2 size={15} />
              </button>
              <button onClick={() => deleteTask(task.id)} style={{ padding: '5px', background: 'none', border: 'none', cursor: 'pointer', color: '#e53e3e' }} title="Delete">
                <Trash2 size={15} />
              </button>
            </div>
          )}
        </div>
        <div style={{ fontSize: '12px', color: '#718096', marginBottom: '12px', lineHeight: 1.7 }}>
          <span><strong>Who:</strong> {task.employee}</span>
          {'  ·  '}
          <span><strong>Time:</strong> {task.timeMinutes} min ({(task.timeMinutes / 60).toFixed(1)} h)</span>
          {'  ·  '}
          <span><strong>Date:</strong> {task.date}</span>
        </div>
        {isSupervisor && (
          <div style={{ display: 'flex', gap: '8px', paddingTop: '10px', borderTop: `1px solid ${isIn ? '#bbf7d0' : '#fde68a'}` }}>
            <button
              onClick={() => toggleDone(task.id)}
              style={{ flex: 1, padding: '7px', fontSize: '12px', fontWeight: '600', border: 'none', borderRadius: '5px', cursor: 'pointer', background: task.employeeCompleted ? '#dbeafe' : '#f3f4f6', color: task.employeeCompleted ? '#1e40af' : '#6b7280' }}
            >
              {task.employeeCompleted ? '✓ Done' : 'Mark Done'}
            </button>
            <button
              onClick={() => toggleVerify(task.id)}
              style={{ flex: 1, padding: '7px', fontSize: '12px', fontWeight: '600', border: 'none', borderRadius: '5px', cursor: 'pointer', background: task.verified ? '#dcfce7' : '#f3f4f6', color: task.verified ? '#166534' : '#6b7280' }}
            >
              {task.verified ? '✓ Verified' : 'Verify'}
            </button>
          </div>
        )}
        {!isSupervisor && !task.employeeCompleted && (
          <div style={{ paddingTop: '10px', borderTop: `1px solid ${isIn ? '#bbf7d0' : '#fde68a'}` }}>
            <button
              onClick={() => toggleDone(task.id)}
              style={{ width: '100%', padding: '7px', fontSize: '12px', fontWeight: '600', border: 'none', borderRadius: '5px', cursor: 'pointer', background: '#fef3c7', color: '#92400e' }}
            >
              Mark Done
            </button>
          </div>
        )}
      </div>
    );
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // LOADING
  // ═══════════════════════════════════════════════════════════════════════════
  if (appState === 'loading') {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '16px' }}>
        <div style={{ fontSize: '32px', fontWeight: '700', color: 'white' }}>SiteLog</div>
        <div style={{ width: '32px', height: '32px', border: '3px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SETUP
  // ═══════════════════════════════════════════════════════════════════════════
  if (appState === 'setup') {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ background: 'white', borderRadius: '14px', boxShadow: '0 10px 40px rgba(0,0,0,0.2)', padding: '36px', maxWidth: '480px', width: '100%' }}>
          <h1 style={{ fontSize: '30px', fontWeight: '700', color: '#1a202c', margin: '0 0 4px 0' }}>SiteLog</h1>
          <p style={{ fontSize: '13px', color: '#718096', margin: '0 0 28px 0' }}>Real-time team time tracking</p>

          {!configured ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#2d3748', marginBottom: '8px' }}>
                  Paste your Firebase Config (JSON)
                </label>
                <textarea
                  value={configInput}
                  onChange={e => setConfigInput(e.target.value)}
                  placeholder={'{\n  "apiKey": "AIzaSy...",\n  "authDomain": "...",\n  "projectId": "...",\n  "databaseURL": "https://...",\n  ...\n}'}
                  rows={7}
                  style={{ ...inp, fontFamily: 'monospace', fontSize: '12px', resize: 'vertical' }}
                />
              </div>
              <button
                onClick={handleConfigSubmit}
                style={{ padding: '12px', background: '#667eea', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '600', fontSize: '14px', cursor: 'pointer' }}
              >
                Connect to Firebase →
              </button>
              <p style={{ fontSize: '12px', color: '#718096', margin: 0, textAlign: 'center' }}>
                Get this from Firebase Console → Project Settings → Your apps
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#2d3748', marginBottom: '8px' }}>Your Name (Supervisor)</label>
                <input type="text" value={supervisorName} onChange={e => setSupervisorName(e.target.value)} placeholder="e.g. John" style={inp} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#2d3748', marginBottom: '8px' }}>Supervisor Password</label>
                <input type="password" value={supervisorPassword} onChange={e => setSupervisorPassword(e.target.value)} placeholder="Set a password" style={inp} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#2d3748', marginBottom: '10px' }}>Team Members</label>
                {employees.map((emp, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f7fafc', padding: '9px 12px', borderRadius: '6px', marginBottom: '6px' }}>
                    <span style={{ fontSize: '13px', color: '#2d3748' }}>{emp}</span>
                    <button onClick={() => removeEmployee(i)} style={{ fontSize: '11px', color: '#e53e3e', background: 'none', border: 'none', cursor: 'pointer', fontWeight: '600' }}>Remove</button>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                  <input type="text" value={newEmployeeName} onChange={e => setNewEmployeeName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addEmployee()} placeholder="Employee name" style={{ ...inp, flex: 1 }} />
                  <button onClick={addEmployee} style={{ padding: '11px 16px', background: '#667eea', color: 'white', border: 'none', borderRadius: '7px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Add</button>
                </div>
              </div>
              <button onClick={completeSetup} style={{ padding: '13px', background: '#667eea', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}>
                Start SiteLog →
              </button>
            </div>
          )}
        </div>
        {toast && <ToastBanner toast={toast} />}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODE SELECT (login)
  // ═══════════════════════════════════════════════════════════════════════════
  if (appState === 'modeSelect') {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ background: 'white', borderRadius: '14px', boxShadow: '0 10px 40px rgba(0,0,0,0.2)', padding: '36px', maxWidth: '400px', width: '100%' }}>
          <h1 style={{ fontSize: '28px', fontWeight: '700', color: '#1a202c', textAlign: 'center', margin: '0 0 8px 0' }}>SiteLog</h1>
          <p style={{ textAlign: 'center', fontSize: '13px', color: '#718096', margin: '0 0 28px 0' }}>Who's logging in?</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Supervisor */}
            <div style={{ border: '2px solid #667eea', borderRadius: '10px', padding: '22px' }}>
              <h2 style={{ fontWeight: '600', color: '#2d3748', margin: '0 0 12px 0', fontSize: '15px' }}>🔑 Supervisor</h2>
              <input
                type="password"
                value={enteredPassword}
                onChange={e => setEnteredPassword(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && supervisorLogin()}
                placeholder="Enter password"
                style={{ ...inp, marginBottom: '10px' }}
              />
              <button
                onClick={supervisorLogin}
                style={{ width: '100%', padding: '10px', background: '#667eea', color: 'white', border: 'none', borderRadius: '7px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
              >
                Login as Supervisor
              </button>
            </div>

            <div style={{ textAlign: 'center', fontSize: '12px', color: '#718096' }}>— or —</div>

            {/* Employee */}
            <div style={{ border: '2px solid #48bb78', borderRadius: '10px', padding: '22px' }}>
              <h2 style={{ fontWeight: '600', color: '#2d3748', margin: '0 0 12px 0', fontSize: '15px' }}>👷 Employee</h2>
              <select
                value={selectedEmployee}
                onChange={e => setSelectedEmployee(e.target.value)}
                style={{ ...inp, marginBottom: '10px' }}
              >
                <option value="">Select your name</option>
                {employees.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
              <button
                onClick={employeeLogin}
                style={{ width: '100%', padding: '10px', background: '#48bb78', color: 'white', border: 'none', borderRadius: '7px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
              >
                Login as Employee
              </button>
            </div>
          </div>
        </div>
        {toast && <ToastBanner toast={toast} />}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SUPERVISOR VIEW
  // ═══════════════════════════════════════════════════════════════════════════
  if (appState === 'supervisor') {
    return (
      <div style={{ minHeight: '100vh', background: '#f0f2f5', fontFamily: 'system-ui, sans-serif' }}>
        {/* Header */}
        <div style={{ background: 'white', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0, zIndex: 10 }}>
          <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <span style={{ fontSize: '22px', fontWeight: '700', color: '#1a202c' }}>SiteLog</span>
              <span style={{ fontSize: '12px', color: '#718096', marginLeft: '10px' }}>Supervisor: {supervisorName}</span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => setShowSettings(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', background: '#edf2f7', color: '#4a5568', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: 'pointer' }}>
                <Settings size={14} /> Settings
              </button>
              <button onClick={() => { setAppState('modeSelect'); setEnteredPassword(''); }} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', background: '#fed7d7', color: '#c53030', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: 'pointer' }}>
                <LogOut size={14} /> Logout
              </button>
            </div>
          </div>
        </div>

        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px 20px' }}>
          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginBottom: '24px' }}>
            <StatCard label="Total Hours (Week)" value={`${(totalMin / 60).toFixed(1)}h`} color="#667eea" />
            <StatCard label="In-Scope" value={`${(inMin / 60).toFixed(1)}h`} color="#22863a" sub={`${((inMin / totalMin) * 100 || 0).toFixed(0)}% of total`} />
            <StatCard label="Out-of-Scope" value={`${(outMin / 60).toFixed(1)}h`} color="#d97706" sub={`${((outMin / totalMin) * 100 || 0).toFixed(0)}% of total`} />
            <StatCard label="Needs Verification" value={unverifiedCount} color="#e53e3e" />
            <StatCard label="Waiting on Employee" value={pendingCount} color="#3182ce" />
          </div>

          {/* Log Task Form */}
          <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '22px', marginBottom: '24px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '600', color: '#1a202c', margin: '0 0 16px 0' }}>Log Task</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                placeholder="Task description (e.g. Rewired panel room 4)"
                value={newTask.taskName}
                onChange={e => setNewTask({ ...newTask, taskName: e.target.value })}
                onKeyDown={e => e.key === 'Enter' && addTask()}
                style={inp}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <select
                  value={newTask.employee}
                  onChange={e => setNewTask({ ...newTask, employee: e.target.value })}
                  style={sel}
                >
                  <option value="">Select employee</option>
                  {[supervisorName, ...employees.filter(e => e !== supervisorName)].map(e => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
                <TimeSelect
                  value={newTask.timeMinutes}
                  customVal={newTask.customMinutes}
                  onChangeFn={v => setNewTask(prev => ({ ...prev, ...v }))}
                />
                <input
                  type="date"
                  value={newTask.date}
                  onChange={e => setNewTask({ ...newTask, date: e.target.value })}
                  style={sel}
                />
                <select
                  value={newTask.scope}
                  onChange={e => setNewTask({ ...newTask, scope: e.target.value })}
                  style={sel}
                >
                  <option value="in-scope">In-Scope</option>
                  <option value="out-of-scope">Out-of-Scope</option>
                </select>
              </div>
              <button onClick={addTask} style={{ padding: '12px', background: '#667eea', color: 'white', border: 'none', borderRadius: '7px', fontWeight: '600', fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <Plus size={17} /> Add Task
              </button>
            </div>
          </div>

          {/* Task List */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '600', color: '#1a202c', margin: 0 }}>All Tasks ({tasks.length})</h2>
            <button onClick={generateReport} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '9px 16px', background: '#48bb78', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: 'pointer' }}>
              <Download size={14} /> Weekly CSV Report
            </button>
          </div>
          {tasks.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#718096', padding: '48px 0', background: 'white', borderRadius: '10px', border: '1px dashed #cbd5e0' }}>
              <p style={{ margin: 0, fontSize: '14px' }}>No tasks yet — log your first task above.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '14px' }}>
              {tasks.map(t => <TaskCard key={t.id} task={t} isSupervisor={true} />)}
            </div>
          )}
        </div>

        {/* Edit Modal */}
        {editingTask && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px' }}>
            <div style={{ background: 'white', borderRadius: '12px', padding: '28px', maxWidth: '480px', width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#1a202c', margin: 0 }}>Edit Task</h2>
                <button onClick={() => setEditingTask(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '22px', color: '#718096', lineHeight: 1 }}>×</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#2d3748', marginBottom: '5px' }}>Task Name</label>
                  <input type="text" value={editForm.taskName || ''} onChange={e => setEditForm({ ...editForm, taskName: e.target.value })} style={inp} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#2d3748', marginBottom: '5px' }}>Employee</label>
                  <select value={editForm.employee || ''} onChange={e => setEditForm({ ...editForm, employee: e.target.value })} style={inp}>
                    {[supervisorName, ...employees.filter(e => e !== supervisorName)].map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ flex: '1 1 140px' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#2d3748', marginBottom: '5px' }}>Time (minutes)</label>
                    <input
                      type="number"
                      value={editForm.timeMinutes || ''}
                      onChange={e => setEditForm({ ...editForm, timeMinutes: Number(e.target.value) })}
                      style={inp}
                    />
                  </div>
                  <div style={{ flex: '1 1 140px' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#2d3748', marginBottom: '5px' }}>Date</label>
                    <input type="date" value={editForm.date || ''} onChange={e => setEditForm({ ...editForm, date: e.target.value })} style={inp} />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#2d3748', marginBottom: '5px' }}>Scope</label>
                  <select value={editForm.scope || 'in-scope'} onChange={e => setEditForm({ ...editForm, scope: e.target.value })} style={inp}>
                    <option value="in-scope">In-Scope</option>
                    <option value="out-of-scope">Out-of-Scope</option>
                  </select>
                </div>
                <div style={{ display: 'flex', gap: '10px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                  <button onClick={() => setEditingTask(null)} style={{ flex: 1, padding: '10px', background: '#e2e8f0', color: '#2d3748', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Cancel</button>
                  <button onClick={saveEdit} style={{ flex: 1, padding: '10px', background: '#667eea', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Save Changes</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Settings Modal */}
        {showSettings && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px', overflowY: 'auto' }}>
            <div style={{ background: 'white', borderRadius: '12px', padding: '28px', maxWidth: '520px', width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#1a202c', margin: 0 }}>Settings</h2>
                <button onClick={() => setShowSettings(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '22px', color: '#718096', lineHeight: 1 }}>×</button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                {/* Share Link */}
                <div>
                  <h3 style={{ fontSize: '13px', fontWeight: '700', color: '#1a202c', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Share App with Team</h3>
                  <p style={{ fontSize: '12px', color: '#718096', margin: '0 0 10px 0' }}>
                    Send this link to employees. When they open it, the app auto-connects to your Firebase — no setup needed.
                  </p>
                  <button
                    onClick={copyShareLink}
                    style={{ width: '100%', padding: '10px', background: '#667eea', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <Link2 size={14} /> Copy Share Link
                  </button>
                </div>

                <div style={{ borderTop: '1px solid #e2e8f0' }} />

                {/* Change Password */}
                <div>
                  <h3 style={{ fontSize: '13px', fontWeight: '700', color: '#1a202c', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Change Password</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input type="password" placeholder="New password" value={newPassword} onChange={e => setNewPassword(e.target.value)} style={inp} />
                    <input type="password" placeholder="Confirm password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} style={inp} />
                    <button onClick={changePassword} style={{ padding: '10px', background: '#667eea', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Update Password</button>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #e2e8f0' }} />

                {/* Manage Team */}
                <div>
                  <h3 style={{ fontSize: '13px', fontWeight: '700', color: '#1a202c', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Team Members</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '10px' }}>
                    {employees.map((emp, i) => (
                      <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {editingEmployee === i ? (
                          <>
                            <input type="text" value={editEmployeeName} onChange={e => setEditEmployeeName(e.target.value)} style={{ ...inp, flex: 1 }} />
                            <button onClick={() => saveEmployeeName(i)} style={{ padding: '8px 12px', background: '#48bb78', color: 'white', border: 'none', borderRadius: '5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}>Save</button>
                            <button onClick={() => setEditingEmployee(null)} style={{ padding: '8px 10px', background: '#e2e8f0', color: '#4a5568', border: 'none', borderRadius: '5px', fontSize: '12px', cursor: 'pointer' }}>✕</button>
                          </>
                        ) : (
                          <>
                            <span style={{ flex: 1, fontSize: '13px', color: '#2d3748' }}>{emp}</span>
                            <button onClick={() => { setEditingEmployee(i); setEditEmployeeName(emp); }} style={{ padding: '6px 10px', background: '#edf2f7', color: '#667eea', border: 'none', borderRadius: '5px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}>Edit</button>
                            <button onClick={() => removeEmployee(i)} style={{ padding: '6px 10px', background: '#fed7d7', color: '#c53030', border: 'none', borderRadius: '5px', fontSize: '11px', cursor: 'pointer' }}>Delete</button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input type="text" value={newEmployeeName} onChange={e => setNewEmployeeName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addEmployee()} placeholder="Add employee" style={{ ...inp, flex: 1 }} />
                    <button onClick={addEmployee} style={{ padding: '10px 14px', background: '#667eea', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Add</button>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #e2e8f0' }} />

                {/* Data */}
                <div>
                  <h3 style={{ fontSize: '13px', fontWeight: '700', color: '#1a202c', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Data</h3>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button onClick={exportData} style={{ flex: 1, padding: '10px', background: '#48bb78', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: 'pointer' }}>📥 Export Backup</button>
                    <button onClick={clearAllData} style={{ flex: 1, padding: '10px', background: '#e53e3e', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: 'pointer' }}>🗑 Clear All Tasks</button>
                  </div>
                </div>

                <button onClick={() => setShowSettings(false)} style={{ padding: '11px', background: '#667eea', color: 'white', border: 'none', borderRadius: '7px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Close</button>
              </div>
            </div>
          </div>
        )}

        {toast && <ToastBanner toast={toast} />}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EMPLOYEE VIEW
  // ═══════════════════════════════════════════════════════════════════════════
  if (appState === 'employee') {
    const myTasks = tasks.filter(t => t.employee === selectedEmployee);
    const myPending = myTasks.filter(t => !t.employeeCompleted).length;

    return (
      <div style={{ minHeight: '100vh', background: '#f0f2f5', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ background: 'white', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0, zIndex: 10 }}>
          <div style={{ maxWidth: '900px', margin: '0 auto', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span style={{ fontSize: '20px', fontWeight: '700', color: '#1a202c' }}>SiteLog</span>
              <span style={{ fontSize: '12px', color: '#718096', marginLeft: '10px' }}>{selectedEmployee}</span>
              {myPending > 0 && <span style={{ marginLeft: '8px', background: '#fed7d7', color: '#c53030', fontSize: '11px', fontWeight: '600', padding: '2px 8px', borderRadius: '10px' }}>{myPending} to complete</span>}
            </div>
            <button onClick={() => { setAppState('modeSelect'); setSelectedEmployee(''); }} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', background: '#fed7d7', color: '#c53030', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: 'pointer' }}>
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>

        <div style={{ maxWidth: '900px', margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Log Time */}
          <div style={{ background: 'white', border: '2px solid #48bb78', borderRadius: '10px', padding: '22px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '600', color: '#1a202c', margin: '0 0 16px 0' }}>Log Your Time</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                placeholder="What did you work on?"
                value={empTask.taskName}
                onChange={e => setEmpTask({ ...empTask, taskName: e.target.value })}
                onKeyDown={e => e.key === 'Enter' && addEmpTask()}
                style={inp}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <TimeSelect
                  value={empTask.timeMinutes}
                  customVal={empTask.customMinutes}
                  onChangeFn={v => setEmpTask(prev => ({ ...prev, ...v }))}
                />
                <input
                  type="date"
                  value={empTask.date}
                  onChange={e => setEmpTask({ ...empTask, date: e.target.value })}
                  style={sel}
                />
                <select
                  value={empTask.scope}
                  onChange={e => setEmpTask({ ...empTask, scope: e.target.value })}
                  style={sel}
                >
                  <option value="in-scope">In-Scope</option>
                  <option value="out-of-scope">Out-of-Scope</option>
                </select>
              </div>
              <button onClick={addEmpTask} style={{ padding: '12px', background: '#48bb78', color: 'white', border: 'none', borderRadius: '7px', fontWeight: '600', fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <Plus size={17} /> Log Time
              </button>
            </div>
          </div>

          {/* My Tasks */}
          <div>
            <h2 style={{ fontSize: '16px', fontWeight: '600', color: '#1a202c', margin: '0 0 14px 0' }}>Your Tasks ({myTasks.length})</h2>
            {myTasks.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#718096', padding: '40px 0', background: 'white', borderRadius: '10px', border: '1px dashed #cbd5e0' }}>
                <p style={{ margin: 0, fontSize: '14px' }}>No tasks assigned yet.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                {myTasks.map(t => <TaskCard key={t.id} task={t} isSupervisor={false} />)}
              </div>
            )}
          </div>
        </div>

        {toast && <ToastBanner toast={toast} />}
      </div>
    );
  }

  return null;
};

// Toast notification component (rendered inside each view)
const ToastBanner = ({ toast }) => (
  <div style={{
    position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
    background: toast.type === 'error' ? '#e53e3e' : '#38a169',
    color: 'white', padding: '12px 22px', borderRadius: '8px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.25)', fontSize: '13px', fontWeight: '600',
    zIndex: 9999, whiteSpace: 'nowrap', pointerEvents: 'none',
  }}>
    {toast.msg}
  </div>
);

export default SiteLog;
