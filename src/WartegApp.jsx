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
