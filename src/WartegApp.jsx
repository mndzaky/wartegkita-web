import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  getDocs,
  deleteDoc
} from 'firebase/firestore';
import {
  Store,
  Users,
  TrendingUp,
  AlertTriangle,
  LogOut,
  Plus,
  Trash2,
  Camera,
  Calendar,
  Wallet,
  Receipt,
  CheckCircle2,
  FileText
} from 'lucide-react';

// ==========================================
// 1. KONFIGURASI FIREBASE WARTEGKITA
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyA54FM9Ljx1YZsZXwSAORSX5fHlrh4Yy6k",
  authDomain: "wartegkita.firebaseapp.com",
  projectId: "wartegkita",
  storageBucket: "wartegkita.firebasestorage.app",
  messagingSenderId: "10100757352",
  appId: "1:10100757352:web:90c0622d90f93583d3fcdd",
  measurementId: "G-R4D6VF61T9"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// ==========================================
// 2. DATA AWAL (SEED DATA) OTOMATIS
// ==========================================
const INITIAL_USERS = [
  { username: 'adminpusat', password: '12345', role: 'admin', name: 'Admin Pusat (Owner)', phone: '081200000001' },
  { username: 'hendra', password: '123', role: 'rekan', name: 'Hendra Wijaya', phone: '081200000002' },
  { username: 'siti', password: '123', role: 'rekan', name: 'Siti Aminah', phone: '081200000003' },
  { username: 'baharijaya', password: '123', role: 'warteg', name: 'Warteg Bahari Jaya', phone: '081211110001', rekanUsername: 'hendra' },
  { username: 'sumberrezeki', password: '123', role: 'warteg', name: 'Warteg Sumber Rezeki', phone: '081211110002', rekanUsername: 'siti' },
];

const formatRp = (num) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(Number(num) || 0);
};

const todayStr = () => new Date().toISOString().split('T')[0];

// Kompresi foto sebelum disimpan ke Firestore
const compressImage = (file, maxWidth = 800, quality = 0.6) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = maxWidth / img.width;
        canvas.width = img.width > maxWidth ? maxWidth : img.width;
        canvas.height = img.width > maxWidth ? img.height * scale : img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
    };
  });

export default function WartegApp() {
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('wartegkita_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [users, setUsers] = useState([]);
  const [dailyReports, setDailyReports] = useState([]);
  const [opExpenses, setOpExpenses] = useState([]);
  const [issues, setIssues] = useState([]);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [periodFilter, setPeriodFilter] = useState('minggu');

  // Seed data awal jika koleksi users masih kosong
  useEffect(() => {
    const seedIfEmpty = async () => {
      const snap = await getDocs(collection(db, 'users'));
      if (snap.empty) {
        for (const u of INITIAL_USERS) {
          await setDoc(doc(db, 'users', u.username), u);
        }
      }
    };
    seedIfEmpty();
  }, []);

  // Sinkronisasi data real-time dari Firestore
  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    const unsubDaily = onSnapshot(
      query(collection(db, 'daily_reports'), orderBy('date', 'desc')),
      (snap) => {
        setDailyReports(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }
    );
    const unsubOp = onSnapshot(
      query(collection(db, 'operational_expenses'), orderBy('date', 'desc')),
      (snap) => {
        setOpExpenses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }
    );
    const unsubIssues = onSnapshot(
      query(collection(db, 'issues'), orderBy('createdAt', 'desc')),
      (snap) => {
        setIssues(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }
    );
    return () => {
      unsubUsers();
      unsubDaily();
      unsubOp();
      unsubIssues();
    };
  }, []);

  const handleLogin = (e) => {
    e.preventDefault();
    const uname = loginUsername.trim().toLowerCase();
    const found = users.find((u) => u.username.toLowerCase() === uname && u.password === loginPassword);
    if (found) {
      setCurrentUser(found);
      localStorage.setItem('wartegkita_user', JSON.stringify(found));
      setLoginError('');
      setActiveTab(found.role === 'warteg' ? 'input_harian' : 'dashboard');
    } else {
      setLoginError('Username atau password salah.');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('wartegkita_user');
    setLoginUsername('');
    setLoginPassword('');
  };

  const allowedWartegs = useMemo(() => {
    const allWartegs = users.filter((u) => u.role === 'warteg');
    if (!currentUser) return [];
    if (currentUser.role === 'admin') return allWartegs;
    if (currentUser.role === 'rekan') return allWartegs.filter((w) => w.rekanUsername === currentUser.username);
    return allWartegs.filter((w) => w.username === currentUser.username);
  }, [users, currentUser]);

  const allowedUsernames = useMemo(() => allowedWartegs.map((w) => w.username), [allowedWartegs]);

  const filteredDaily = useMemo(
    () => dailyReports.filter((r) => allowedUsernames.includes(r.wartegUsername)),
    [dailyReports, allowedUsernames]
  );

  const filteredOp = useMemo(
    () => opExpenses.filter((e) => allowedUsernames.includes(e.wartegUsername)),
    [opExpenses, allowedUsernames]
  );

  const filteredIssues = useMemo(
    () => issues.filter((i) => allowedUsernames.includes(i.wartegUsername)),
    [issues, allowedUsernames]
  );

  const summaryByPeriod = useMemo(() => {
    const now = new Date();
    const days = periodFilter === 'minggu' ? 7 : periodFilter === 'bulan' ? 30 : 365;
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const periodDaily = filteredDaily.filter((r) => new Date(r.date) >= cutoff);
    const periodOp = filteredOp.filter((e) => new Date(e.date) >= cutoff);

    const totalKotor = periodDaily.reduce((s, r) => s + Number(r.pendapatanKotor || 0), 0);
    const totalModal = periodDaily.reduce((s, r) => s + Number(r.modal || 0), 0);
    const totalBensin = periodDaily.reduce((s, r) => s + Number(r.bensin || 0), 0);
    const totalLain = periodDaily.reduce((s, r) => s + Number(r.pengeluaranLain || 0), 0);
    const totalOp = periodOp.reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalBersih = totalKotor - totalModal - totalBensin - totalLain - totalOp;

    return { totalKotor, totalModal, totalBensin, totalLain, totalOp, totalBersih };
  }, [filteredDaily, filteredOp, periodFilter]);

  // Form Input Harian Warteg
  const [dDate, setDDate] = useState(todayStr());
  const [dKotor, setDKotor] = useState('');
  const [dModal, setDModal] = useState('');
  const [dBensin, setDBensin] = useState('');
  const [dLain, setDLain] = useState('');
  const [dCatatanLain, setDCatatanLain] = useState('');

  const handleSaveDaily = async (e) => {
    e.preventDefault();
    const kotor = Number(dKotor) || 0;
    const modal = Number(dModal) || 0;
    const bensin = Number(dBensin) || 0;
    const lain = Number(dLain) || 0;
    const bersih = kotor - modal - bensin - lain;

    await addDoc(collection(db, 'daily_reports'), {
      date: dDate,
      wartegUsername: currentUser.username,
      wartegName: currentUser.name,
      pendapatanKotor: kotor,
      modal,
      bensin,
      pengeluaranLain: lain,
      catatanLain: dCatatanLain.trim(),
      pendapatanBersih: bersih,
      createdAt: new Date().toISOString()
    });
    setDKotor(''); setDModal(''); setDBensin(''); setDLain(''); setDCatatanLain('');
    alert('Laporan harian berhasil disimpan!');
  };

  // Form Biaya Operasional (Admin)
  const [opWarteg, setOpWarteg] = useState('');
  const [opDate, setOpDate] = useState(todayStr());
  const [opCategory, setOpCategory] = useState('Listrik');
  const [opAmount, setOpAmount] = useState('');
  const [opNote, setOpNote] = useState('');

  const handleSaveOp = async (e) => {
    e.preventDefault();
    const target = users.find((u) => u.username === opWarteg);
    if (!target) return alert('Pilih cabang warteg dulu');
    await addDoc(collection(db, 'operational_expenses'), {
      date: opDate,
      wartegUsername: target.username,
      wartegName: target.name,
      category: opCategory,
      amount: Number(opAmount) || 0,
      note: opNote.trim(),
      createdAt: new Date().toISOString()
    });
    setOpAmount(''); setOpNote('');
    alert('Biaya operasional berhasil dicatat!');
  };

  // Form Laporan Masalah + Foto
  const [issueWarteg, setIssueWarteg] = useState('');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [issuePhoto, setIssuePhoto] = useState('');

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const compressed = await compressImage(file);
      setIssuePhoto(compressed);
    }
  };

  const handleSaveIssue = async (e) => {
    e.preventDefault();
    const targetUname = currentUser.role === 'warteg' ? currentUser.username : issueWarteg;
    const target = users.find((u) => u.username === targetUname);
    if (!target) return alert('Pilih cabang warteg dulu');

    await addDoc(collection(db, 'issues'), {
      wartegUsername: target.username,
      wartegName: target.name,
      title: issueTitle,
      description: issueDesc,
      photoBase64: issuePhoto,
      reportedBy: currentUser.name,
      createdAt: new Date().toISOString()
    });
    setIssueTitle(''); setIssueDesc(''); setIssuePhoto('');
    alert('Laporan masalah berhasil dikirim!');
  };

  // Form Tambah Akun (Admin)
  const [newRole, setNewRole] = useState('warteg');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRekan, setNewRekan] = useState('');

  const handleAddUser = async (e) => {
    e.preventDefault();
    const uname = newUsername.trim().toLowerCase().replace(/\s+/g, '');
    if (!uname || !newPassword || !newName) return alert('Lengkapi username, password, dan nama!');
    await setDoc(doc(db, 'users', uname), {
      username: uname,
      password: newPassword,
      role: newRole,
      name: newName,
      phone: newPhone,
      ...(newRole === 'warteg' ? { rekanUsername: newRekan } : {})
    });
    setNewUsername(''); setNewPassword(''); setNewName(''); setNewPhone(''); setNewRekan('');
    alert(`Akun ${uname} berhasil dibuat!`);
  };

  const handleDeleteUser = async (uname) => {
    if (uname === 'adminpusat') return;
    if (window.confirm(`Hapus akun "${uname}"?`)) {
      await deleteDoc(doc(db, 'users', uname));
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-emerald-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8 border border-emerald-100">
          <div className="flex flex-col items-center mb-6">
            <div className="w-14 h-14 bg-emerald-600 text-white rounded-2xl flex items-center justify-center mb-3 shadow-md">
              <Store size={30} />
            </div>
            <h1 className="text-2xl font-bold text-slate-800">WartegKita</h1>
            <p className="text-sm text-slate-500">Pembukuan Digital Transparan Multi-Cabang</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Username</label>
              <input
                type="text"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Contoh: adminpusat"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                required
              />
            </div>
            {loginError && <p className="text-sm text-red-600 font-medium">{loginError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition shadow-sm"
            >
              Masuk
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700 mb-1">Akun Default (Awal):</p>
            <p>• Admin: <b>adminpusat</b> / <b>12345</b></p>
            <p>• Rekan: <b>hendra</b> / <b>123</b></p>
            <p>• Warteg: <b>baharijaya</b> / <b>123</b></p>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    ...(currentUser.role !== 'warteg'
      ? [{ id: 'dashboard', label: 'Ringkasan', icon: TrendingUp }]
      : []),
    ...(currentUser.role === 'warteg'
      ? [{ id: 'input_harian', label: 'Input Harian', icon: Wallet }]
      : []),
    { id: 'laporan_harian', label: 'Laporan Harian', icon: FileText },
    { id: 'biaya_op', label: 'Biaya Operasional', icon: Receipt },
    { id: 'masalah', label: 'Laporan Masalah', icon: AlertTriangle },
    ...(currentUser.role === 'admin'
      ? [{ id: 'akun', label: 'Kelola Akun', icon: Users }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-emerald-700 text-white px-4 py-3 shadow-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Store size={24} />
            <div>
              <h1 className="font-bold text-lg leading-tight">WartegKita</h1>
              <p className="text-xs text-emerald-100">
                {currentUser.name} ({currentUser.role.toUpperCase()})
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 bg-emerald-800 hover:bg-emerald-900 px-3 py-1.5 rounded-lg text-sm transition"
          >
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </header>

      <nav className="bg-white border-b border-slate-200 overflow-x-auto">
        <div className="max-w-6xl mx-auto flex px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
                  active
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon size={16} /> {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="max-w-6xl w-full mx-auto p-4 flex-1 space-y-6">
        {activeTab === 'dashboard' && currentUser.role !== 'warteg' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-800">Ringkasan Keuangan</h2>
              <div className="flex bg-white border border-slate-200 rounded-lg p-1 text-sm">
                {['minggu', 'bulan', 'tahun'].map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriodFilter(p)}
                    className={`px-3 py-1 rounded-md capitalize font-medium transition ${
                      periodFilter === p ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">Pendapatan Kotor</p>
                <p className="text-xl font-bold text-emerald-700 mt-1">{formatRp(summaryByPeriod.totalKotor)}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">Total Modal + Bensin + Lainnya</p>
                <p className="text-xl font-bold text-amber-600 mt-1">
                  {formatRp(summaryByPeriod.totalModal + summaryByPeriod.totalBensin + summaryByPeriod.totalLain)}
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">Biaya Operasional (Listrik/Sewa)</p>
                <p className="text-xl font-bold text-rose-600 mt-1">{formatRp(summaryByPeriod.totalOp)}</p>
              </div>
              <div className="bg-emerald-600 text-white p-4 rounded-xl shadow-sm col-span-2 md:col-span-3">
                <p className="text-xs text-emerald-100">Estimasi Pendapatan Bersih ({periodFilter})</p>
                <p className="text-2xl font-bold mt-1">{formatRp(summaryByPeriod.totalBersih)}</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'input_harian' && currentUser.role === 'warteg' && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-xl">
            <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Calendar size={20} className="text-emerald-600" /> Input Laporan Harian
            </h2>
            <form onSubmit={handleSaveDaily} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={dDate}
                  onChange={(e) => setDDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Pendapatan Kotor (Rp)</label>
                  <input
                    type="number"
                    value={dKotor}
                    onChange={(e) => setDKotor(e.target.value)}
                    placeholder="Contoh: 2500000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Modal Hari Ini (Rp)</label>
                  <input
                    type="number"
                    value={dModal}
                    onChange={(e) => setDModal(e.target.value)}
                    placeholder="Contoh: 1200000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Uang Bensin (Rp)</label>
                  <input
                    type="number"
                    value={dBensin}
                    onChange={(e) => setDBensin(e.target.value)}
                    placeholder="Contoh: 50000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Pengeluaran Lain-lain (Rp)</label>
                  <input
                    type="number"
                    value={dLain}
                    onChange={(e) => setDLain(e.target.value)}
                    placeholder="Contoh: 40000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Catatan Pengeluaran Lain-lain</label>
                <input
                  type="text"
                  value={dCatatanLain}
                  onChange={(e) => setDCatatanLain(e.target.value)}
                  placeholder="Contoh: Beli gas 3kg 2 tabung"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl text-sm flex justify-between items-center">
                <span className="text-emerald-800 font-medium">Estimasi Bersih Harian:</span>
                <span className="font-bold text-emerald-700">
                  {formatRp((Number(dKotor) || 0) - (Number(dModal) || 0) - (Number(dBensin) || 0) - (Number(dLain) || 0))}
                </span>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2"
              >
                <CheckCircle2 size={18} /> Simpan Laporan Harian
              </button>
            </form>
          </div>
        )}

        {activeTab === 'laporan_harian' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-800">Riwayat Laporan Harian</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b">
                  <tr>
                    <th className="p-3">Tanggal</th>
                    <th className="p-3">Warteg</th>
                    <th className="p-3">Kotor</th>
                    <th className="p-3">Modal</th>
                    <th className="p-3">Bensin</th>
                    <th className="p-3">Lain-lain</th>
                    <th className="p-3">Catatan</th>
                    <th className="p-3">Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDaily.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="p-3 whitespace-nowrap">{r.date}</td>
                      <td className="p-3 font-medium">{r.wartegName}</td>
                      <td className="p-3 text-emerald-700">{formatRp(r.pendapatanKotor)}</td>
                      <td className="p-3">{formatRp(r.modal)}</td>
                      <td className="p-3">{formatRp(r.bensin)}</td>
                      <td className="p-3 text-amber-600">{formatRp(r.pengeluaranLain)}</td>
                      <td className="p-3 text-slate-500 text-xs">{r.catatanLain || '-'}</td>
                      <td className="p-3 font-bold text-emerald-700">{formatRp(r.pendapatanBersih)}</td>
                    </tr>
                  ))}
                  {filteredDaily.length === 0 && (
                    <tr><td colSpan="8" className="p-6 text-center text-slate-400">Belum ada laporan harian.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'biaya_op' && (
          <div className="space-y-6">
            {currentUser.role === 'admin' && (
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm max-w-xl">
                <h2 className="text-base font-bold text-slate-800 mb-3">Input Biaya Operasional (Admin)</h2>
                <form onSubmit={handleSaveOp} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={opWarteg}
                      onChange={(e) => setOpWarteg(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
                      required
                    >
                      <option value="">Pilih Cabang Warteg</option>
                      {allowedWartegs.map((w) => (
                        <option key={w.username} value={w.username}>{w.name}</option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={opDate}
                      onChange={(e) => setOpDate(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={opCategory}
                      onChange={(e) => setOpCategory(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    >
                      <option>Listrik</option>
                      <option>Sewa Tempat</option>
                      <option>Biaya Tak Terduga</option>
                    </select>
                    <input
                      type="number"
                      value={opAmount}
                      onChange={(e) => setOpAmount(e.target.value)}
                      placeholder="Nominal (Rp)"
                      className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    value={opNote}
                    onChange={(e) => setOpNote(e.target.value)}
                    placeholder="Keterangan singkat..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                  <button type="submit" className="w-full py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-sm">
                    Simpan Biaya Operasional
                  </button>
                </form>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-200">
                <h2 className="text-lg font-bold text-slate-800">Daftar Biaya Operasional</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b">
                    <tr>
                      <th className="p-3">Tanggal</th>
                      <th className="p-3">Warteg</th>
                      <th className="p-3">Kategori</th>
                      <th className="p-3">Nominal</th>
                      <th className="p-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOp.map((e) => (
                      <tr key={e.id}>
                        <td className="p-3">{e.date}</td>
                        <td className="p-3 font-medium">{e.wartegName}</td>
                        <td className="p-3">{e.category}</td>
                        <td className="p-3 font-bold text-rose-600">{formatRp(e.amount)}</td>
                        <td className="p-3 text-slate-500">{e.note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'masalah' && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm max-w-xl">
              <h2 className="text-base font-bold text-slate-800 mb-3 flex items-center gap-2">
                <Camera size={18} className="text-amber-600" /> Laporkan Kerusakan / Masalah
              </h2>
              <form onSubmit={handleSaveIssue} className="space-y-3">
                {currentUser.role !== 'warteg' && (
                  <select
                    value={issueWarteg}
                    onChange={(e) => setIssueWarteg(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    required
                  >
                    <option value="">Pilih Cabang Warteg</option>
                    {allowedWartegs.map((w) => (
                      <option key={w.username} value={w.username}>{w.name}</option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder="Judul masalah (misal: Kompor gas bocor)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  required
                />
                <textarea
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                  placeholder="Detail kerusakan..."
                  rows="2"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="text-sm text-slate-600"
                />
                {issuePhoto && <img src={issuePhoto} alt="Preview" className="w-40 h-28 object-cover rounded-lg border" />}
                <button type="submit" className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl text-sm">
                  Kirim Laporan Masalah
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredIssues.map((i) => (
                <div key={i.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-bold text-slate-800">{i.title}</p>
                      <p className="text-xs text-slate-500">{i.wartegName} • oleh {i.reportedBy}</p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600">{i.description}</p>
                  {i.photoBase64 && (
                    <img src={i.photoBase64} alt={i.title} className="w-full h-48 object-cover rounded-xl border" />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'akun' && currentUser.role === 'admin' && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm max-w-xl">
              <h2 className="text-base font-bold text-slate-800 mb-3 flex items-center gap-2">
                <Plus size={18} className="text-emerald-600" /> Buat Akun Rekan / Warteg Baru
              </h2>
              <form onSubmit={handleAddUser} className="space-y-3">
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                >
                  <option value="warteg">Akun Warteg (Karyawan)</option>
                  <option value="rekan">Akun Rekan Bisnis</option>
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Username (tanpa spasi)"
                    className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    required
                  />
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Password"
                    className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    required
                  />
                </div>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={newRole === 'warteg' ? 'Nama Cabang Warteg' : 'Nama Lengkap Rekan'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  required
                />
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Nomor Telepon"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
                {newRole === 'warteg' && (
                  <select
                    value={newRekan}
                    onChange={(e) => setNewRekan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  >
                    <option value="">Pilih Rekan Bisnis (Opsional)</option>
                    {users.filter((u) => u.role === 'rekan').map((r) => (
                      <option key={r.username} value={r.username}>{r.name} ({r.username})</option>
                    ))}
                  </select>
                )}
                <button type="submit" className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm">
                  Buat Akun
                </button>
              </form>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-200">
                <h2 className="text-lg font-bold text-slate-800">Daftar Semua Akun</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b">
                    <tr>
                      <th className="p-3">Username</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Nama</th>
                      <th className="p-3">Telepon</th>
                      <th className="p-3">Rekan</th>
                      <th className="p-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.username}>
                        <td className="p-3 font-mono font-medium">{u.username}</td>
                        <td className="p-3 uppercase text-xs font-bold">{u.role}</td>
                        <td className="p-3">{u.name}</td>
                        <td className="p-3">{u.phone || '-'}</td>
                        <td className="p-3">{u.rekanUsername || '-'}</td>
                        <td className="p-3">
                          {u.username !== 'adminpusat' && (
                            <button
                              onClick={() => handleDeleteUser(u.username)}
                              className="text-red-500 hover:text-red-700"
                              title="Hapus akun"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
