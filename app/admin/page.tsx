'use client';
// app/admin/page.tsx

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/authContext';
import {
  LayoutDashboard, Users, Store, Shield, Ban,
  CheckCircle, XCircle, Search, Trash2, Package,
  Clock, AlertTriangle, Crown, RefreshCw, LogOut,
  X, ChevronRight, CreditCard, Tag, ChevronDown,
} from 'lucide-react';
import '../styles/admin.css';

const API = 'https://oferta-backen-vercel.vercel.app/api';
function getToken() { return typeof window !== 'undefined' ? localStorage.getItem('marketplace_token') : null; }
function authH(): Record<string, string> {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}
async function apiFetch(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${API}/admin${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...authH(), ...(opts.headers || {}) },
  });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) throw new Error(`Error ${res.status}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Error ${res.status}`);
  return data;
}

type Tab = 'dashboard' | 'users' | 'businesses' | 'featured-biz' | 'featured-products';

interface Stats { totalUsers: number; totalBusinesses: number; totalProducts: number; activeFeaturedBiz: number; activeFeaturedProducts: number; blockedUsers: number; blockedBusinesses: number; recentUsers: any[]; }
interface UserRow { _id: string; name: string; email: string; role: string; blocked?: boolean; createdAt: string; }
interface BusinessRow { _id: string; name: string; city: string; logo?: string; verified: boolean; blocked: boolean; blockedReason?: string; owner: { name: string; email: string }; featuredInfo?: any; featuredProductsCount?: number; }
interface FeaturedBizRow { _id: string; business: { _id: string; name: string; city: string; logo?: string; owner: { name: string } }; type: string; startDate: string; endDate: string; note?: string; addedBy?: { name: string }; paid: boolean; days: number; }
interface FeaturedProductRow { _id: string; name: string; price: number; image?: string; category?: string; featured: boolean; featuredPaid: boolean; featuredDays: number; featuredUntil?: string; businessId?: { _id: string; name: string; city: string; logo?: string; blocked?: boolean; }; }
interface BizProduct { _id: string; name: string; price: number; image?: string; category?: string; featured: boolean; featuredPaid: boolean; featuredDays: number; featuredUntil?: string; isActivelyFeatured?: boolean; }

function DetailModal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="adm-modal-overlay" onClick={onClose}>
      <div className="adm-modal" onClick={e => e.stopPropagation()}>
        <div className="adm-modal-header"><h2 style={{ fontSize: '0.95rem' }}>{title}</h2><button onClick={onClose}><X size={17} /></button></div>
        <div className="adm-modal-body">{children}</div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  const [tab, setTab]               = useState<Tab>('dashboard');
  const [stats, setStats]           = useState<Stats | null>(null);
  const [users, setUsers]           = useState<UserRow[]>([]);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [featuredBiz, setFeaturedBiz]         = useState<FeaturedBizRow[]>([]);
  const [featuredProds, setFeaturedProds]     = useState<FeaturedProductRow[]>([]);
  const [search, setSearch]         = useState('');
  const [fetching, setFetching]     = useState(false);

  // ── Modal: destacar NEGOCIO completo ──────────────────────────────────
  const [featBizModal, setFeatBizModal] = useState(false);
  const [featBizId, setFeatBizId]   = useState('');
  const [featBizName, setFeatBizName] = useState('');
  const [featBizType, setFeatBizType] = useState<'daily'|'weekly'|'monthly'|'custom'>('weekly');
  const [featBizDays, setFeatBizDays] = useState('7');
  const [featBizNote, setFeatBizNote] = useState('');
  const [featBizPaid, setFeatBizPaid] = useState(false);
  const [featBizSaving, setFeatBizSaving] = useState(false);

  // ── Modal: destacar PRODUCTOS de un negocio ────────────────────────────
  // Flujo: 1) Admin elige un negocio → 2) Ve sus productos → 3) Selecciona cuáles destacar
  const [bizProdModal,   setBizProdModal]   = useState(false);
  const [bizProdBizId,   setBizProdBizId]   = useState('');
  const [bizProdBizName, setBizProdBizName] = useState('');
  const [bizProdItems,   setBizProdItems]   = useState<BizProduct[]>([]);
  const [bizProdLoading, setBizProdLoading] = useState(false);
  const [bizProdFilter,  setBizProdFilter]  = useState('');
  const [selectedProdIds, setSelectedProdIds] = useState<Set<string>>(new Set());
  const [bizProdDays,   setBizProdDays]   = useState('7');
  const [bizProdNote,   setBizProdNote]   = useState('');
  const [bizProdPaid,   setBizProdPaid]   = useState(false);
  const [bizProdSaving, setBizProdSaving] = useState(false);

  // ── Modal: destacar PRODUCTO individual (búsqueda libre) ──────────────
  const [featProdModal, setFeatProdModal] = useState(false);
  const [prodSearch, setProdSearch]     = useState('');
  const [prodResults, setProdResults]   = useState<any[]>([]);
  const [prodSearching, setProdSearching] = useState(false);
  const [selectedProd, setSelectedProd] = useState<any | null>(null);
  const [featProdDays, setFeatProdDays] = useState('7');
  const [featProdNote, setFeatProdNote] = useState('');
  const [featProdPaid, setFeatProdPaid] = useState(false);
  const [featProdSaving, setFeatProdSaving] = useState(false);
  const prodSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Modal: bloquear negocio ────────────────────────────────────────────
  const [blockModal, setBlockModal]   = useState(false);
  const [blockBizId, setBlockBizId]   = useState('');
  const [blockReason, setBlockReason] = useState('');

  // ── Mobile detail modals ───────────────────────────────────────────────
  const [userDetail, setUserDetail]         = useState<UserRow | null>(null);
  const [bizDetail, setBizDetail]           = useState<BusinessRow | null>(null);
  const [recentUserDetail, setRecentUserDetail] = useState<any | null>(null);

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) router.push('/');
  }, [user, loading]);

  const toast = useCallback(async (icon: 'success'|'error'|'warning', title: string) => {
    const Swal = (await import('sweetalert2')).default;
    Swal.fire({ icon, title, timer: 2200, showConfirmButton: false, toast: true, position: 'top-end' });
  }, []);

  const loadStats        = useCallback(async () => { try { setStats(await apiFetch('/stats')); } catch (e: any) { toast('error', e.message); } }, []);
  const loadUsers        = useCallback(async () => { setFetching(true); try { const d = await apiFetch(`/users?search=${search}&limit=50`); setUsers(d.users); } catch (e: any) { toast('error', e.message); } finally { setFetching(false); } }, [search]);
  const loadBusinesses   = useCallback(async () => { setFetching(true); try { const d = await apiFetch(`/businesses?search=${search}&limit=50`); setBusinesses(d.businesses); } catch (e: any) { toast('error', e.message); } finally { setFetching(false); } }, [search]);
  const loadFeaturedBiz  = useCallback(async () => { setFetching(true); try { setFeaturedBiz(await apiFetch('/featured-businesses')); } catch (e: any) { toast('error', e.message); } finally { setFetching(false); } }, []);
  const loadFeaturedProds= useCallback(async () => { setFetching(true); try { setFeaturedProds(await apiFetch('/featured-products')); } catch (e: any) { toast('error', e.message); } finally { setFetching(false); } }, []);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    if (tab === 'dashboard')              loadStats();
    else if (tab === 'users')             loadUsers();
    else if (tab === 'businesses')        loadBusinesses();
    else if (tab === 'featured-biz')      loadFeaturedBiz();
    else if (tab === 'featured-products') loadFeaturedProds();
  }, [tab, user]);

  useEffect(() => {
    if (tab === 'users') loadUsers();
    else if (tab === 'businesses') loadBusinesses();
  }, [search]);

  // Búsqueda de productos libre con debounce
  useEffect(() => {
    if (!prodSearch.trim()) { setProdResults([]); return; }
    if (prodSearchTimer.current) clearTimeout(prodSearchTimer.current);
    prodSearchTimer.current = setTimeout(async () => {
      setProdSearching(true);
      try { const r = await apiFetch(`/products/search?q=${encodeURIComponent(prodSearch)}&limit=20`); setProdResults(r); }
      catch { /* silencioso */ }
      finally { setProdSearching(false); }
    }, 400);
  }, [prodSearch]);

  // ── Acciones usuarios ──────────────────────────────────────────────────
  const blockUser = async (id: string, name: string, cur: boolean) => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({ title: cur ? `¿Desbloquear a ${name}?` : `¿Bloquear a ${name}?`, icon: 'warning', showCancelButton: true, confirmButtonText: cur ? 'Desbloquear' : 'Bloquear', cancelButtonText: 'Cancelar', confirmButtonColor: cur ? '#16a34a' : '#ef4444' });
    if (!isConfirmed) return;
    try {
      await apiFetch(`/users/${id}/block`, { method: 'PATCH' });
      setUsers(prev => prev.map(u => u._id === id ? { ...u, blocked: !u.blocked } : u));
      if (userDetail?._id === id) setUserDetail(prev => prev ? { ...prev, blocked: !prev.blocked } : null);
      toast('success', cur ? 'Usuario desbloqueado' : 'Usuario bloqueado');
    } catch (e: any) { toast('error', e.message); }
  };

  const changeRole = async (id: string, role: string) => {
    try {
      await apiFetch(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
      setUsers(prev => prev.map(u => u._id === id ? { ...u, role } : u));
      if (userDetail?._id === id) setUserDetail(prev => prev ? { ...prev, role } : null);
      toast('success', 'Rol actualizado');
    } catch (e: any) { toast('error', e.message); }
  };

  // ── Acciones negocios ──────────────────────────────────────────────────
  const verifyBusiness = async (id: string, cur: boolean) => {
    try {
      await apiFetch(`/businesses/${id}/verify`, { method: 'PATCH' });
      setBusinesses(prev => prev.map(b => b._id === id ? { ...b, verified: !cur } : b));
      if (bizDetail?._id === id) setBizDetail(prev => prev ? { ...prev, verified: !cur } : null);
      toast('success', cur ? 'Verificación removida' : '¡Negocio verificado!');
    } catch (e: any) { toast('error', e.message); }
  };

  const openBlockBiz = (id: string) => { setBlockBizId(id); setBlockReason(''); setBlockModal(true); };
  const confirmBlockBiz = async () => {
    try {
      const biz = businesses.find(b => b._id === blockBizId);
      await apiFetch(`/businesses/${blockBizId}/block`, { method: 'PATCH', body: JSON.stringify({ reason: blockReason }) });
      setBusinesses(prev => prev.map(b => b._id === blockBizId ? { ...b, blocked: !b.blocked, blockedReason: blockReason } : b));
      if (bizDetail?._id === blockBizId) setBizDetail(prev => prev ? { ...prev, blocked: !prev.blocked, blockedReason: blockReason } : null);
      toast('success', biz?.blocked ? 'Negocio desbloqueado' : 'Negocio bloqueado');
      setBlockModal(false);
    } catch (e: any) { toast('error', e.message); }
  };

  // ── Destacado de NEGOCIO completo ─────────────────────────────────────
  const openFeatBiz = (biz: BusinessRow) => {
    setFeatBizId(biz._id); setFeatBizName(biz.name);
    setFeatBizType('weekly'); setFeatBizDays('7'); setFeatBizNote(''); setFeatBizPaid(false);
    setFeatBizModal(true);
  };
  const submitFeatBiz = async () => {
    setFeatBizSaving(true);
    try {
      await apiFetch('/featured-businesses', { method: 'POST', body: JSON.stringify({ businessId: featBizId, type: featBizType, days: featBizDays, note: featBizNote, paid: featBizPaid }) });
      toast('success', featBizPaid ? '¡Negocio destacado!' : 'Destacado creado (pendiente de pago)');
      setFeatBizModal(false);
      loadBusinesses(); loadFeaturedBiz();
    } catch (e: any) { toast('error', e.message); }
    finally { setFeatBizSaving(false); }
  };
  const confirmBizPayment = async (featuredId: string) => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({ title: '¿Confirmar pago de negocio?', icon: 'question', showCancelButton: true, confirmButtonText: 'Confirmar', cancelButtonText: 'Cancelar', confirmButtonColor: '#22c55e' });
    if (!isConfirmed) return;
    try {
      await apiFetch(`/featured-businesses/${featuredId}/confirm-payment`, { method: 'PATCH' });
      setFeaturedBiz(prev => prev.map(f => f._id === featuredId ? { ...f, paid: true } : f));
      toast('success', '¡Pago confirmado! Negocio visible en todo el país.');
    } catch (e: any) { toast('error', e.message); }
  };
  const removeFeatBiz = async (businessId: string) => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({ title: '¿Quitar destacado?', icon: 'question', showCancelButton: true, confirmButtonText: 'Quitar', cancelButtonText: 'Cancelar', confirmButtonColor: '#ef4444' });
    if (!isConfirmed) return;
    try {
      await apiFetch(`/featured-businesses/${businessId}`, { method: 'DELETE' });
      setFeaturedBiz(prev => prev.filter(f => f.business._id !== businessId));
      toast('success', 'Destacado de negocio removido');
    } catch (e: any) { toast('error', e.message); }
  };

  // ── Destacado de PRODUCTOS de un negocio ─────────────────────────────
  const openBizProdModal = async (biz: BusinessRow) => {
    setBizProdBizId(biz._id);
    setBizProdBizName(biz.name);
    setBizProdFilter('');
    setSelectedProdIds(new Set());
    setBizProdDays('7');
    setBizProdNote('');
    setBizProdPaid(false);
    setBizProdModal(true);

    setBizProdLoading(true);
    try {
      const products = await apiFetch(`/businesses/${biz._id}/products`);
      setBizProdItems(products);
    } catch (e: any) { toast('error', e.message); }
    finally { setBizProdLoading(false); }
  };

  const toggleProdSelect = (id: string) => {
    setSelectedProdIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    const filtered = bizProdItems.filter(p =>
      !bizProdFilter || p.name.toLowerCase().includes(bizProdFilter.toLowerCase())
    );
    setSelectedProdIds(prev => {
      const next = new Set(prev);
      filtered.forEach(p => next.add(p._id));
      return next;
    });
  };

  const deselectAll = () => setSelectedProdIds(new Set());

  const submitBizProds = async () => {
    if (!selectedProdIds.size) return;
    setBizProdSaving(true);
    try {
      const productIds = [...selectedProdIds];
      const result = await apiFetch('/featured-products/bulk', {
        method: 'POST',
        body: JSON.stringify({ productIds, days: bizProdDays, note: bizProdNote, paid: bizProdPaid }),
      });
      toast('success', result.message);
      setBizProdModal(false);
      loadFeaturedProds();
    } catch (e: any) { toast('error', e.message); }
    finally { setBizProdSaving(false); }
  };

  const removeSingleBizProd = async (productId: string) => {
    try {
      await apiFetch(`/featured-products/${productId}`, { method: 'DELETE' });
      setBizProdItems(prev => prev.map(p => p._id === productId ? { ...p, featured: false, featuredPaid: false, isActivelyFeatured: false } : p));
      toast('success', 'Destacado removido');
    } catch (e: any) { toast('error', e.message); }
  };

  // ── Destacado de PRODUCTO individual (búsqueda libre) ─────────────────
  const openFeatProd = () => {
    setProdSearch(''); setProdResults([]); setSelectedProd(null);
    setFeatProdDays('7'); setFeatProdNote(''); setFeatProdPaid(false);
    setFeatProdModal(true);
  };
  const submitFeatProd = async () => {
    if (!selectedProd) return;
    setFeatProdSaving(true);
    try {
      await apiFetch('/featured-products', { method: 'POST', body: JSON.stringify({ productId: selectedProd._id, days: featProdDays, note: featProdNote, paid: featProdPaid }) });
      toast('success', featProdPaid ? '¡Producto destacado!' : 'Producto marcado (pendiente de pago)');
      setFeatProdModal(false);
      loadFeaturedProds();
    } catch (e: any) { toast('error', e.message); }
    finally { setFeatProdSaving(false); }
  };
  const confirmProdPayment = async (productId: string) => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({ title: '¿Confirmar pago?', icon: 'question', showCancelButton: true, confirmButtonText: 'Confirmar', cancelButtonText: 'Cancelar', confirmButtonColor: '#22c55e' });
    if (!isConfirmed) return;
    try {
      await apiFetch(`/featured-products/${productId}/confirm-payment`, { method: 'PATCH' });
      setFeaturedProds(prev => prev.map(p => p._id === productId ? { ...p, featuredPaid: true } : p));
      toast('success', '¡Pago confirmado! Producto visible como destacado.');
    } catch (e: any) { toast('error', e.message); }
  };
  const removeFeatProd = async (productId: string) => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({ title: '¿Quitar destacado del producto?', icon: 'question', showCancelButton: true, confirmButtonText: 'Quitar', cancelButtonText: 'Cancelar', confirmButtonColor: '#ef4444' });
    if (!isConfirmed) return;
    try {
      await apiFetch(`/featured-products/${productId}`, { method: 'DELETE' });
      setFeaturedProds(prev => prev.filter(p => p._id !== productId));
      toast('success', 'Destacado de producto removido');
    } catch (e: any) { toast('error', e.message); }
  };

  const daysLeft = (d: string) => Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86400000));

  if (loading || !user) return null;
  if (user.role !== 'admin') return null;

  const navItems: { id: Tab; icon: any; label: string }[] = [
    { id: 'dashboard',        icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'users',            icon: Users,           label: 'Usuarios' },
    { id: 'businesses',       icon: Store,           label: 'Negocios' },
    { id: 'featured-biz',     icon: Crown,           label: 'Dest. Negocios' },
    { id: 'featured-products',icon: Tag,             label: 'Dest. Productos' },
  ];

  const paidBiz      = featuredBiz.filter(f => f.paid).length;
  const pendingBiz   = featuredBiz.filter(f => !f.paid).length;
  const paidProds    = featuredProds.filter(p => p.featuredPaid).length;
  const pendingProds = featuredProds.filter(p => !p.featuredPaid).length;

  // Productos del negocio filtrados
  const filteredBizProds = bizProdItems.filter(p =>
    !bizProdFilter || p.name.toLowerCase().includes(bizProdFilter.toLowerCase())
  );

  return (
    <div className="adm-root">
      {/* ── Sidebar ── */}
      <aside className="adm-sidebar">
        <div className="adm-sidebar-top-row">
          <div className="adm-logo"><Shield size={22} /><span>Admin Panel</span></div>
          <div className="adm-sidebar-footer">
            <div className="adm-user-chip">
              <div className="adm-user-dot" />
              <div>
                <div className="adm-user-name">{user.name}</div>
                <div className="adm-user-role">Administrador</div>
              </div>
            </div>
            <button className="adm-logout" onClick={() => { logout(); router.push('/'); }}><LogOut size={15} /></button>
          </div>
        </div>
        <nav className="adm-nav">
          {navItems.map(({ id, icon: Icon, label }) => (
            <button key={id} className={`adm-nav-item ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              <Icon size={17} /><span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* ── Main ── */}
      <main className="adm-main">
        <div className="adm-topbar">
          <div>
            <h1 className="adm-page-title">
              {tab === 'dashboard' && 'Dashboard'}
              {tab === 'users' && 'Usuarios'}
              {tab === 'businesses' && 'Negocios'}
              {tab === 'featured-biz' && 'Destacados · Negocios'}
              {tab === 'featured-products' && 'Destacados · Productos'}
            </h1>
            <p className="adm-page-sub">{new Date().toLocaleDateString('es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          </div>
          <button className="adm-refresh" onClick={() => { if (tab === 'dashboard') loadStats(); else if (tab === 'users') loadUsers(); else if (tab === 'businesses') loadBusinesses(); else if (tab === 'featured-biz') loadFeaturedBiz(); else loadFeaturedProds(); }}>
            <RefreshCw size={15} />
          </button>
        </div>

        {/* ════ DASHBOARD ════ */}
        {tab === 'dashboard' && stats && (
          <div className="adm-content">
            <div className="adm-stats-grid">
              {[
                { label: 'Usuarios',             value: stats.totalUsers,             icon: Users,         color: 'blue'   },
                { label: 'Negocios',             value: stats.totalBusinesses,        icon: Store,         color: 'orange' },
                { label: 'Productos',            value: stats.totalProducts,          icon: Package,       color: 'green'  },
                { label: 'Negocios destacados',  value: stats.activeFeaturedBiz,      icon: Crown,         color: 'gold'   },
                { label: 'Productos destacados', value: stats.activeFeaturedProducts, icon: Tag,           color: 'gold'   },
                { label: 'Negocios bloqueados',  value: stats.blockedBusinesses,      icon: AlertTriangle, color: 'red'    },
              ].map(({ label, value, icon: Icon, color }) => (
                <div key={label} className={`adm-stat-card adm-stat-${color}`}>
                  <div className="adm-stat-icon"><Icon size={20} /></div>
                  <div className="adm-stat-num">{value}</div>
                  <div className="adm-stat-label">{label}</div>
                </div>
              ))}
            </div>
            <div className="adm-card">
              <h3 className="adm-card-title"><Users size={16} /> Usuarios recientes</h3>
              <div className="adm-table-wrap adm-desktop-only">
                <table className="adm-table">
                  <thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Registrado</th></tr></thead>
                  <tbody>
                    {stats.recentUsers.map((u: any) => (
                      <tr key={u._id}>
                        <td><div className="adm-user-cell"><div className="adm-avatar-sm">{u.name[0]}</div><span>{u.name}</span></div></td>
                        <td className="adm-muted">{u.email}</td>
                        <td><span className={`adm-role-badge adm-role-${u.role} adm-role-fixed`}>{u.role}</span></td>
                        <td className="adm-muted">{new Date(u.createdAt).toLocaleDateString('es-AR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="adm-mobile-only adm-list">
                {stats.recentUsers.map((u: any) => (
                  <button key={u._id} className="adm-list-row" onClick={() => setRecentUserDetail(u)}>
                    <div className="adm-avatar-sm" style={{ flexShrink: 0 }}>{u.name[0]}</div>
                    <div className="adm-list-info"><span className="adm-list-name">{u.name}</span><span className={`adm-role-badge adm-role-${u.role} adm-role-fixed`}>{u.role}</span></div>
                    <ChevronRight size={16} style={{ color: 'var(--adm-muted)', flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ════ USUARIOS ════ */}
        {tab === 'users' && (
          <div className="adm-content">
            <div className="adm-search-bar"><Search size={16} /><input placeholder="Buscar por nombre o email..." value={search} onChange={e => setSearch(e.target.value)} /></div>
            <div className="adm-card">
              {fetching ? <div className="adm-loading"><div className="adm-spinner" /></div> : (
                <>
                  <div className="adm-table-wrap adm-desktop-only">
                    <table className="adm-table">
                      <thead><tr><th>Usuario</th><th>Email</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead>
                      <tbody>
                        {users.map(u => (
                          <tr key={u._id} className={u.blocked ? 'adm-row-blocked' : ''}>
                            <td><div className="adm-user-cell"><div className="adm-avatar-sm">{u.name[0]}</div><span>{u.name}</span></div></td>
                            <td className="adm-muted">{u.email}</td>
                            <td><select className={`adm-role-select adm-role-${u.role}`} value={u.role} onChange={e => changeRole(u._id, e.target.value)} disabled={u.role === 'admin'}><option value="user">user</option><option value="seller">seller</option><option value="admin">admin</option></select></td>
                            <td>{u.blocked ? <span className="adm-status blocked"><Ban size={12} /> Bloqueado</span> : <span className="adm-status active"><CheckCircle size={12} /> Activo</span>}</td>
                            <td><button className={`adm-btn-sm ${u.blocked ? 'green' : 'red'}`} onClick={() => blockUser(u._id, u.name, !!u.blocked)} disabled={u.role === 'admin'}>{u.blocked ? <><CheckCircle size={13} /> Desbloquear</> : <><Ban size={13} /> Bloquear</>}</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="adm-mobile-only adm-list">
                    {users.map(u => (
                      <button key={u._id} className={`adm-list-row ${u.blocked ? 'adm-row-blocked' : ''}`} onClick={() => setUserDetail(u)}>
                        <div className="adm-avatar-sm" style={{ flexShrink: 0 }}>{u.name[0]}</div>
                        <div className="adm-list-info"><span className="adm-list-name">{u.name}</span><span className={`adm-role-badge adm-role-${u.role}`}>{u.role}</span>{u.blocked && <span className="adm-status blocked" style={{ fontSize: '0.68rem' }}><Ban size={10} /> Bloq.</span>}</div>
                        <ChevronRight size={16} style={{ color: 'var(--adm-muted)', flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ════ NEGOCIOS ════ */}
        {tab === 'businesses' && (
          <div className="adm-content">
            <div className="adm-search-bar"><Search size={16} /><input placeholder="Buscar negocio..." value={search} onChange={e => setSearch(e.target.value)} /></div>
            <div className="adm-card">
              {fetching ? <div className="adm-loading"><div className="adm-spinner" /></div> : (
                <>
                  <div className="adm-table-wrap adm-desktop-only">
                    <table className="adm-table">
                      <thead><tr><th>Negocio</th><th>Dueño</th><th>Ciudad</th><th>Estado</th><th>Destacados</th><th>Acciones</th></tr></thead>
                      <tbody>
                        {businesses.map(b => (
                          <tr key={b._id} className={b.blocked ? 'adm-row-blocked' : ''}>
                            <td><div className="adm-biz-cell"><img src={b.logo || `https://ui-avatars.com/api/?name=${encodeURIComponent(b.name)}&size=36&background=f97316&color=fff`} alt="" className="adm-biz-logo" /><div><div className="adm-biz-name">{b.name}</div>{b.verified && <span className="adm-verified-chip"><CheckCircle size={10} /> Verificado</span>}</div></div></td>
                            <td><div className="adm-muted">{b.owner?.name}</div><div className="adm-muted" style={{fontSize:'0.75rem'}}>{b.owner?.email}</div></td>
                            <td className="adm-muted">{b.city || '—'}</td>
                            <td>{b.blocked ? <span className="adm-status blocked"><Ban size={12} /> Bloqueado</span> : <span className="adm-status active"><CheckCircle size={12} /> Activo</span>}</td>
                            <td>
                              <div style={{display:'flex',flexDirection:'column',gap:3}}>
                                {b.featuredInfo ? (
                                  <div><span className="adm-featured-chip"><Crown size={11} /> Negocio {daysLeft(b.featuredInfo.endDate)}d</span>{!b.featuredInfo.paid && <div style={{fontSize:'0.68rem',color:'#f59e0b',marginTop:2}}>⏳ Pendiente</div>}</div>
                                ) : null}
                                {(b.featuredProductsCount ?? 0) > 0 && (
                                  <span style={{fontSize:'0.72rem',color:'#f97316',fontWeight:600,display:'flex',alignItems:'center',gap:3}}><Tag size={10} /> {b.featuredProductsCount} prod. dest.</span>
                                )}
                                {!b.featuredInfo && !(b.featuredProductsCount) && <span className="adm-muted" style={{fontSize:'0.78rem'}}>—</span>}
                              </div>
                            </td>
                            <td><div className="adm-action-group">
                              <button className={`adm-btn-sm ${b.verified ? 'orange' : 'green'}`} onClick={() => verifyBusiness(b._id, b.verified)}>{b.verified ? <><XCircle size={12}/> Quitar verif.</> : <><CheckCircle size={12}/> Verificar</>}</button>
                              {/* Botón principal: destacar PRODUCTOS del negocio */}
                              <button className="adm-btn-sm gold" onClick={() => openBizProdModal(b)} title="Destacar productos de este negocio">
                                <Tag size={12} /> Destacar productos
                              </button>
                              <button className="adm-btn-sm" style={{background:'rgba(249,115,22,0.12)',color:'#f97316',border:'1px solid rgba(249,115,22,0.3)'}} onClick={() => openFeatBiz(b)} title="Destacar el negocio completo">
                                <Crown size={12} /> Plan negocio
                              </button>
                              <button className={`adm-btn-sm ${b.blocked ? 'green' : 'red'}`} onClick={() => openBlockBiz(b._id)}>{b.blocked ? <><CheckCircle size={12}/> Desbloquear</> : <><Ban size={12}/> Bloquear</>}</button>
                            </div></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="adm-mobile-only adm-list">
                    {businesses.map(b => (
                      <button key={b._id} className={`adm-list-row ${b.blocked ? 'adm-row-blocked' : ''}`} onClick={() => setBizDetail(b)}>
                        <img src={b.logo || `https://ui-avatars.com/api/?name=${encodeURIComponent(b.name)}&size=36&background=f97316&color=fff`} alt="" className="adm-biz-logo" style={{ flexShrink: 0 }} />
                        <div className="adm-list-info">
                          <span className="adm-list-name">{b.name}</span>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            {b.verified && <span className="adm-verified-chip" style={{fontSize:'0.65rem'}}><CheckCircle size={9} /> Verif.</span>}
                            {b.blocked && <span className="adm-status blocked" style={{fontSize:'0.68rem',padding:'0.1rem 0.4rem'}}><Ban size={10} /> Bloq.</span>}
                            {b.featuredInfo && <span className="adm-featured-chip" style={{fontSize:'0.68rem'}}><Crown size={9} /> {daysLeft(b.featuredInfo.endDate)}d{!b.featuredInfo.paid && ' ⏳'}</span>}
                            {(b.featuredProductsCount ?? 0) > 0 && <span style={{fontSize:'0.68rem',color:'#f97316',fontWeight:700}}><Tag size={9} /> {b.featuredProductsCount}</span>}
                          </div>
                        </div>
                        <ChevronRight size={16} style={{ color: 'var(--adm-muted)', flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ════ DESTACADOS DE NEGOCIO ════ */}
        {tab === 'featured-biz' && (
          <div className="adm-content">
            <div className="adm-featured-header">
              <p className="adm-muted">{paidBiz} pagado{paidBiz !== 1 ? 's' : ''}{pendingBiz > 0 && <span style={{color:'#f59e0b',marginLeft:'0.75rem'}}>· {pendingBiz} pendiente{pendingBiz !== 1 ? 's' : ''}</span>}</p>
            </div>
            {fetching ? <div className="adm-loading"><div className="adm-spinner" /></div> : featuredBiz.length === 0 ? (
              <div className="adm-empty"><Crown size={48} strokeWidth={1} /><p>No hay negocios destacados activos</p></div>
            ) : (
              <div className="adm-featured-grid">
                {featuredBiz.map(f => (
                  <div key={f._id} className="adm-featured-card" style={!f.paid ? { borderColor: 'rgba(245,158,11,0.4)', opacity: 0.85 } : undefined}>
                    <div className="adm-featured-card-top">
                      <img src={f.business.logo || `https://ui-avatars.com/api/?name=${encodeURIComponent(f.business.name)}&size=56&background=f97316&color=fff`} alt={f.business.name} className="adm-featured-logo" />
                      <div className="adm-featured-info">
                        <div className="adm-featured-name">{f.business.name}</div>
                        {f.paid
                          ? <span style={{display:'inline-flex',alignItems:'center',gap:3,background:'rgba(34,197,94,0.12)',color:'#4ade80',border:'1px solid rgba(34,197,94,0.25)',borderRadius:20,padding:'0.12rem 0.5rem',fontSize:'0.68rem',fontWeight:700,marginTop:4}}><CheckCircle size={9} /> Pagado</span>
                          : <span style={{display:'inline-flex',alignItems:'center',gap:3,background:'rgba(245,158,11,0.12)',color:'#f59e0b',border:'1px solid rgba(245,158,11,0.3)',borderRadius:20,padding:'0.12rem 0.5rem',fontSize:'0.68rem',fontWeight:700,marginTop:4}}>⏳ Pendiente de pago</span>}
                        {f.note && <div className="adm-featured-note">"{f.note}"</div>}
                      </div>
                      <button className="adm-remove-feat" onClick={() => removeFeatBiz(f.business._id)}><Trash2 size={14} /></button>
                    </div>
                    <div className="adm-featured-card-footer">
                      <span className="adm-feat-type">{f.type} · {f.days}d</span>
                      <span className="adm-feat-days"><Clock size={12} /> {daysLeft(f.endDate)} días restantes</span>
                      {!f.paid && <button onClick={() => confirmBizPayment(f._id)} style={{display:'inline-flex',alignItems:'center',gap:4,background:'rgba(34,197,94,0.15)',color:'#4ade80',border:'1px solid rgba(34,197,94,0.3)',borderRadius:8,padding:'0.3rem 0.75rem',fontSize:'0.75rem',fontWeight:700,cursor:'pointer',marginLeft:'auto'}}><CreditCard size={12} /> Confirmar pago</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ════ DESTACADOS DE PRODUCTO ════ */}
        {tab === 'featured-products' && (
          <div className="adm-content">
            <div className="adm-featured-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <p className="adm-muted">{paidProds} pagado{paidProds !== 1 ? 's' : ''}{pendingProds > 0 && <span style={{color:'#f59e0b',marginLeft:'0.75rem'}}>· {pendingProds} pendiente{pendingProds !== 1 ? 's' : ''}</span>}</p>
              <button className="adm-btn-sm gold" onClick={openFeatProd}><Tag size={13} /> Destacar producto</button>
            </div>
            {fetching ? <div className="adm-loading"><div className="adm-spinner" /></div> : featuredProds.length === 0 ? (
              <div className="adm-empty"><Tag size={48} strokeWidth={1} /><p>No hay productos destacados activos</p><button className="adm-btn-sm gold" onClick={openFeatProd} style={{marginTop:'1rem'}}><Tag size={13} /> Destacar primer producto</button></div>
            ) : (
              <div className="adm-featured-grid">
                {featuredProds.map(p => (
                  <div key={p._id} className="adm-featured-card" style={!p.featuredPaid ? { borderColor: 'rgba(245,158,11,0.4)', opacity: 0.85 } : undefined}>
                    <div className="adm-featured-card-top">
                      <img src={p.image || `https://via.placeholder.com/56x56?text=${encodeURIComponent(p.name[0])}`} alt={p.name} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--adm-border2)', flexShrink: 0 }} />
                      <div className="adm-featured-info">
                        <div className="adm-featured-name">{p.name}</div>
                        <div className="adm-muted" style={{fontSize:'0.78rem'}}>{p.businessId?.name}{p.businessId?.city ? ` · ${p.businessId.city}` : ''}</div>
                        <div className="adm-muted" style={{fontSize:'0.75rem',marginTop:2}}>${p.price?.toLocaleString()} · {p.category}</div>
                        {p.featuredPaid
                          ? <span style={{display:'inline-flex',alignItems:'center',gap:3,background:'rgba(34,197,94,0.12)',color:'#4ade80',border:'1px solid rgba(34,197,94,0.25)',borderRadius:20,padding:'0.12rem 0.5rem',fontSize:'0.68rem',fontWeight:700,marginTop:4}}><CheckCircle size={9} /> Pagado</span>
                          : <span style={{display:'inline-flex',alignItems:'center',gap:3,background:'rgba(245,158,11,0.12)',color:'#f59e0b',border:'1px solid rgba(245,158,11,0.3)',borderRadius:20,padding:'0.12rem 0.5rem',fontSize:'0.68rem',fontWeight:700,marginTop:4}}>⏳ Pendiente</span>}
                      </div>
                      <button className="adm-remove-feat" onClick={() => removeFeatProd(p._id)}><Trash2 size={14} /></button>
                    </div>
                    <div className="adm-featured-card-footer">
                      <span className="adm-feat-type">{p.featuredDays}d contratados</span>
                      {p.featuredUntil && <span className="adm-feat-days"><Clock size={12} /> {daysLeft(p.featuredUntil)} días restantes</span>}
                      {!p.featuredPaid && <button onClick={() => confirmProdPayment(p._id)} style={{display:'inline-flex',alignItems:'center',gap:4,background:'rgba(34,197,94,0.15)',color:'#4ade80',border:'1px solid rgba(34,197,94,0.3)',borderRadius:8,padding:'0.3rem 0.75rem',fontSize:'0.75rem',fontWeight:700,cursor:'pointer',marginLeft:'auto'}}><CreditCard size={12} /> Confirmar pago</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ── Modal: detalle usuario (mobile) ── */}
      {userDetail && (
        <DetailModal title={`👤 ${userDetail.name}`} onClose={() => setUserDetail(null)}>
          <div className="adm-detail-row"><span className="adm-detail-label">Email</span><span className="adm-detail-val adm-muted">{userDetail.email}</span></div>
          <div className="adm-detail-row"><span className="adm-detail-label">Estado</span><span className="adm-detail-val">{userDetail.blocked ? <span className="adm-status blocked"><Ban size={12} /> Bloqueado</span> : <span className="adm-status active"><CheckCircle size={12} /> Activo</span>}</span></div>
          <div className="adm-detail-row"><span className="adm-detail-label">Rol</span><span className="adm-detail-val"><select className={`adm-role-select adm-role-${userDetail.role}`} value={userDetail.role} onChange={e => changeRole(userDetail._id, e.target.value)} disabled={userDetail.role === 'admin'} style={{fontSize:'0.85rem',padding:'0.35rem 0.7rem'}}><option value="user">user</option><option value="seller">seller</option><option value="admin">admin</option></select></span></div>
          <div className="adm-modal-footer" style={{paddingTop:'0.75rem'}}>
            <button className="adm-btn-cancel" onClick={() => setUserDetail(null)}>Cerrar</button>
            <button className={`adm-btn-confirm ${userDetail.blocked ? 'green' : 'red'}`} onClick={() => blockUser(userDetail._id, userDetail.name, !!userDetail.blocked)} disabled={userDetail.role === 'admin'}>{userDetail.blocked ? <><CheckCircle size={14} /> Desbloquear</> : <><Ban size={14} /> Bloquear</>}</button>
          </div>
        </DetailModal>
      )}

      {/* ── Modal: detalle negocio (mobile) ── */}
      {bizDetail && (
        <DetailModal title={bizDetail.name} onClose={() => setBizDetail(null)}>
          <div className="adm-detail-row"><span className="adm-detail-label">Dueño</span><span className="adm-detail-val adm-muted">{bizDetail.owner?.name}</span></div>
          <div className="adm-detail-row"><span className="adm-detail-label">Estado</span><span className="adm-detail-val">{bizDetail.blocked ? <span className="adm-status blocked"><Ban size={12} /> Bloqueado</span> : <span className="adm-status active"><CheckCircle size={12} /> Activo</span>}</span></div>
          <div className="adm-detail-row"><span className="adm-detail-label">Verificado</span><span className="adm-detail-val">{bizDetail.verified ? <span className="adm-verified-chip"><CheckCircle size={10} /> Sí</span> : <span className="adm-muted" style={{fontSize:'0.82rem'}}>No</span>}</span></div>
          <div style={{display:'flex',flexDirection:'column',gap:'0.5rem',paddingTop:'0.75rem'}}>
            <button className={`adm-btn-sm ${bizDetail.verified ? 'orange' : 'green'}`} style={{justifyContent:'center',padding:'0.55rem'}} onClick={() => verifyBusiness(bizDetail._id, bizDetail.verified)}>{bizDetail.verified ? <><XCircle size={14}/> Quitar verificación</> : <><CheckCircle size={14}/> Verificar</>}</button>
            <button className="adm-btn-sm gold" style={{justifyContent:'center',padding:'0.55rem'}} onClick={() => { setBizDetail(null); openBizProdModal(bizDetail); }}><Tag size={14} /> Destacar productos</button>
            <button className="adm-btn-sm" style={{justifyContent:'center',padding:'0.55rem',background:'rgba(249,115,22,0.12)',color:'#f97316',border:'1px solid rgba(249,115,22,0.3)'}} onClick={() => { setBizDetail(null); openFeatBiz(bizDetail); }}><Crown size={14} /> Plan negocio completo</button>
            <button className={`adm-btn-sm ${bizDetail.blocked ? 'green' : 'red'}`} style={{justifyContent:'center',padding:'0.55rem'}} onClick={() => { setBizDetail(null); openBlockBiz(bizDetail._id); }}>{bizDetail.blocked ? <><CheckCircle size={14}/> Desbloquear</> : <><Ban size={14}/> Bloquear</>}</button>
            <button className="adm-btn-cancel" style={{textAlign:'center'}} onClick={() => setBizDetail(null)}>Cerrar</button>
          </div>
        </DetailModal>
      )}

      {/* ── Modal: usuario reciente (mobile) ── */}
      {recentUserDetail && (
        <DetailModal title={`👤 ${recentUserDetail.name}`} onClose={() => setRecentUserDetail(null)}>
          <div className="adm-detail-row"><span className="adm-detail-label">Email</span><span className="adm-detail-val adm-muted">{recentUserDetail.email}</span></div>
          <div className="adm-detail-row"><span className="adm-detail-label">Rol</span><span className="adm-detail-val"><span className={`adm-role-badge adm-role-${recentUserDetail.role} adm-role-fixed`}>{recentUserDetail.role}</span></span></div>
          <div className="adm-modal-footer" style={{paddingTop:'0.75rem'}}><button className="adm-btn-cancel" onClick={() => setRecentUserDetail(null)}>Cerrar</button></div>
        </DetailModal>
      )}

      {/* ════════════════════════════════════════════
          Modal: DESTACAR PRODUCTOS DE UN NEGOCIO
          Flujo: ver todos los productos → seleccionar → configurar días/pago
          ════════════════════════════════════════════ */}
      {bizProdModal && (
        <div className="adm-modal-overlay" onClick={() => setBizProdModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()} style={{maxWidth:580}}>
            <div className="adm-modal-header">
              <h2><Tag size={18} /> Productos de "{bizProdBizName}"</h2>
              <button onClick={() => setBizProdModal(false)}><X size={17} /></button>
            </div>
            <div className="adm-modal-body">
              {/* Buscador interno */}
              <div className="adm-search-bar" style={{marginBottom:'0.75rem'}}>
                <Search size={15} />
                <input
                  placeholder="Filtrar productos del negocio..."
                  value={bizProdFilter}
                  onChange={e => setBizProdFilter(e.target.value)}
                />
              </div>

              {/* Acciones de selección */}
              <div style={{display:'flex',gap:'0.5rem',marginBottom:'0.75rem',alignItems:'center',flexWrap:'wrap'}}>
                <span style={{fontSize:'0.78rem',color:'var(--adm-muted)',flex:1}}>
                  {selectedProdIds.size > 0
                    ? `${selectedProdIds.size} seleccionado${selectedProdIds.size !== 1 ? 's' : ''}`
                    : 'Seleccioná los productos a destacar'}
                </span>
                <button onClick={selectAllFiltered} style={{fontSize:'0.72rem',padding:'0.25rem 0.6rem',background:'rgba(249,115,22,0.12)',color:'#f97316',border:'1px solid rgba(249,115,22,0.3)',borderRadius:6,cursor:'pointer',fontWeight:700}}>
                  Seleccionar todos ({filteredBizProds.length})
                </button>
                {selectedProdIds.size > 0 && (
                  <button onClick={deselectAll} style={{fontSize:'0.72rem',padding:'0.25rem 0.6rem',background:'var(--adm-surface2)',color:'var(--adm-muted2)',border:'1px solid var(--adm-border2)',borderRadius:6,cursor:'pointer'}}>
                    Deseleccionar
                  </button>
                )}
              </div>

              {/* Lista de productos del negocio */}
              {bizProdLoading ? (
                <div className="adm-loading" style={{height:120}}><div className="adm-spinner" /></div>
              ) : filteredBizProds.length === 0 ? (
                <div style={{textAlign:'center',padding:'1.5rem',color:'var(--adm-muted)',fontSize:'0.85rem'}}>
                  {bizProdFilter ? 'Sin resultados para ese filtro' : 'Este negocio no tiene productos'}
                </div>
              ) : (
                <div style={{maxHeight:260,overflowY:'auto',border:'1px solid var(--adm-border2)',borderRadius:10,marginBottom:'1rem'}}>
                  {filteredBizProds.map(p => {
                    const isSelected = selectedProdIds.has(p._id);
                    const isActive   = p.isActivelyFeatured;
                    return (
                      <div
                        key={p._id}
                        style={{
                          display:'flex', alignItems:'center', gap:'0.65rem',
                          padding:'0.65rem 0.85rem',
                          borderBottom:'1px solid var(--adm-border)',
                          background: isSelected ? 'rgba(249,115,22,0.08)' : 'transparent',
                          cursor: 'pointer', transition: 'background 0.12s',
                        }}
                        onClick={() => !isActive && toggleProdSelect(p._id)}
                      >
                        {/* Checkbox */}
                        <div style={{
                          width: 18, height: 18, borderRadius: 5, flexShrink: 0,
                          border: `2px solid ${isSelected ? '#f97316' : 'var(--adm-border2)'}`,
                          background: isSelected ? '#f97316' : 'transparent',
                          display:'flex', alignItems:'center', justifyContent:'center',
                          opacity: isActive ? 0.4 : 1,
                        }}>
                          {isSelected && <CheckCircle size={12} color="#fff" strokeWidth={3} />}
                        </div>

                        {/* Imagen */}
                        <img
                          src={p.image || `https://via.placeholder.com/36?text=${p.name[0]}`}
                          alt=""
                          style={{width:36,height:36,objectFit:'cover',borderRadius:7,border:'1px solid var(--adm-border2)',flexShrink:0}}
                        />

                        {/* Info */}
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontWeight:700,fontSize:'0.85rem',color:'var(--adm-text)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{p.name}</div>
                          <div style={{fontSize:'0.73rem',color:'var(--adm-muted2)'}}>${p.price?.toLocaleString()} · {p.category}</div>
                        </div>

                        {/* Estado actual */}
                        {isActive ? (
                          <span style={{fontSize:'0.65rem',color:'#4ade80',fontWeight:700,whiteSpace:'nowrap',display:'flex',alignItems:'center',gap:3}}>
                            <Crown size={10} /> Activo
                          </span>
                        ) : p.featured && !p.featuredPaid ? (
                          <span style={{fontSize:'0.65rem',color:'#f59e0b',fontWeight:700,whiteSpace:'nowrap'}}>⏳ Pendiente</span>
                        ) : null}

                        {/* Quitar destacado si ya está activo */}
                        {isActive && (
                          <button
                            onClick={e => { e.stopPropagation(); removeSingleBizProd(p._id); }}
                            style={{background:'rgba(239,68,68,0.12)',color:'#f87171',border:'1px solid rgba(239,68,68,0.25)',borderRadius:6,padding:'0.2rem 0.5rem',fontSize:'0.7rem',cursor:'pointer',flexShrink:0}}
                            title="Quitar destacado"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Configuración de días y pago — solo si hay seleccionados */}
              {selectedProdIds.size > 0 && (
                <div style={{borderTop:'1px solid var(--adm-border)',paddingTop:'0.85rem',display:'flex',flexDirection:'column',gap:'0.65rem'}}>
                  <div className="adm-field" style={{marginBottom:0}}>
                    <label className="adm-label">Días de destacado</label>
                    <input
                      type="number" min="1" max="365"
                      value={bizProdDays}
                      onChange={e => setBizProdDays(e.target.value)}
                      className="adm-input"
                      placeholder="Ej: 7"
                    />
                  </div>
                  <div className="adm-field" style={{marginBottom:0}}>
                    <label className="adm-label">Nota interna (opcional)</label>
                    <input
                      type="text"
                      placeholder="Ej: Paquete 5 productos 30 días"
                      value={bizProdNote}
                      onChange={e => setBizProdNote(e.target.value)}
                      className="adm-input"
                    />
                  </div>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0.65rem 0.85rem',background:bizProdPaid?'rgba(34,197,94,0.08)':'rgba(245,158,11,0.08)',border:`1px solid ${bizProdPaid?'rgba(34,197,94,0.25)':'rgba(245,158,11,0.25)'}`,borderRadius:10}}>
                    <div>
                      <p style={{fontWeight:700,fontSize:'0.82rem',color:bizProdPaid?'#4ade80':'#f59e0b',margin:0}}>{bizProdPaid?'✅ Pago confirmado':'⏳ Pendiente de pago'}</p>
                      <p style={{fontSize:'0.72rem',color:'var(--adm-muted)',margin:'2px 0 0'}}>{bizProdPaid?`${selectedProdIds.size} producto(s) visibles inmediatamente`:'No aparecen hasta confirmar pago'}</p>
                    </div>
                    <label style={{flexShrink:0,cursor:'pointer',display:'flex',alignItems:'center',gap:'0.5rem'}}>
                      <input type="checkbox" checked={bizProdPaid} onChange={e => setBizProdPaid(e.target.checked)} style={{width:18,height:18,accentColor:'#22c55e',cursor:'pointer'}} />
                      <span style={{fontSize:'0.8rem',color:'var(--adm-muted2)',fontWeight:600}}>Pagado</span>
                    </label>
                  </div>
                  <div className="adm-modal-footer" style={{paddingTop:0}}>
                    <button className="adm-btn-cancel" onClick={() => setBizProdModal(false)}>Cancelar</button>
                    <button
                      className={`adm-btn-confirm ${bizProdPaid ? 'green' : 'gold'}`}
                      onClick={submitBizProds}
                      disabled={bizProdSaving || !bizProdDays || selectedProdIds.size === 0}
                    >
                      <Tag size={15} />
                      {bizProdSaving
                        ? 'Guardando...'
                        : bizProdPaid
                          ? `Destacar ${selectedProdIds.size} producto(s) ahora`
                          : `Crear ${selectedProdIds.size} pendiente(s)`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: DESTACAR NEGOCIO completo ── */}
      {featBizModal && (
        <div className="adm-modal-overlay" onClick={() => setFeatBizModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <div className="adm-modal-header"><h2><Crown size={18} /> Plan negocio "{featBizName}"</h2><button onClick={() => setFeatBizModal(false)}><X size={17} /></button></div>
            <div className="adm-modal-body">
              <p style={{fontSize:'0.8rem',color:'var(--adm-muted)',marginBottom:'0.75rem',padding:'0.5rem 0.75rem',background:'rgba(249,115,22,0.07)',borderRadius:8,border:'1px solid rgba(249,115,22,0.2)'}}>
                <Crown size={12} style={{marginRight:4,color:'#f97316',verticalAlign:'middle'}} />
                El plan de negocio destaca hasta 3 productos de este negocio automáticamente en el feed.
                Para control granular, usá "Destacar productos".
              </p>
              <label className="adm-label">Duración</label>
              <div className="adm-feat-options">
                {(['daily','weekly','monthly','custom'] as const).map(t => (
                  <button key={t} className={`adm-feat-opt ${featBizType === t ? 'active' : ''}`} onClick={() => setFeatBizType(t)}>
                    {t === 'daily' && '📅 1 día'}{t === 'weekly' && '📆 1 semana'}{t === 'monthly' && '🗓️ 1 mes'}{t === 'custom' && '⚙️ Personalizado'}
                  </button>
                ))}
              </div>
              {featBizType === 'custom' && <div className="adm-field"><label className="adm-label">Días</label><input type="number" min="1" max="365" value={featBizDays} onChange={e => setFeatBizDays(e.target.value)} className="adm-input" /></div>}
              <div className="adm-field"><label className="adm-label">Nota interna</label><input type="text" placeholder="Ej: Plan Premium pagado" value={featBizNote} onChange={e => setFeatBizNote(e.target.value)} className="adm-input" /></div>
              <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0.75rem',background:featBizPaid?'rgba(34,197,94,0.08)':'rgba(245,158,11,0.08)',border:`1px solid ${featBizPaid?'rgba(34,197,94,0.25)':'rgba(245,158,11,0.25)'}`,borderRadius:10}}>
                <div><p style={{fontWeight:700,fontSize:'0.85rem',color:featBizPaid?'#4ade80':'#f59e0b',margin:0}}>{featBizPaid?'✅ Pago confirmado':'⏳ Pendiente de pago'}</p><p style={{fontSize:'0.75rem',color:'var(--adm-muted)',margin:'2px 0 0'}}>{featBizPaid?'Visible en todo el país inmediatamente':'No aparece hasta confirmar pago'}</p></div>
                <label style={{flexShrink:0,cursor:'pointer',display:'flex',alignItems:'center',gap:'0.5rem'}}>
                  <input type="checkbox" checked={featBizPaid} onChange={e => setFeatBizPaid(e.target.checked)} style={{width:18,height:18,accentColor:'#22c55e',cursor:'pointer'}} />
                  <span style={{fontSize:'0.8rem',color:'var(--adm-muted2)',fontWeight:600}}>Pagado</span>
                </label>
              </div>
              <div className="adm-modal-footer">
                <button className="adm-btn-cancel" onClick={() => setFeatBizModal(false)}>Cancelar</button>
                <button className={`adm-btn-confirm ${featBizPaid ? 'green' : 'gold'}`} onClick={submitFeatBiz} disabled={featBizSaving}><Crown size={15} /> {featBizSaving ? 'Guardando...' : featBizPaid ? 'Activar ahora' : 'Crear pendiente'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: DESTACAR PRODUCTO INDIVIDUAL (búsqueda libre) ── */}
      {featProdModal && (
        <div className="adm-modal-overlay" onClick={() => setFeatProdModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()} style={{maxWidth:520}}>
            <div className="adm-modal-header"><h2><Tag size={18} /> Destacar producto individual</h2><button onClick={() => setFeatProdModal(false)}><X size={17} /></button></div>
            <div className="adm-modal-body">
              {!selectedProd ? (
                <>
                  <label className="adm-label">Buscar producto (cualquier negocio)</label>
                  <div className="adm-search-bar" style={{marginBottom:'0.75rem'}}>
                    <Search size={15} />
                    <input autoFocus placeholder="Nombre del producto..." value={prodSearch} onChange={e => setProdSearch(e.target.value)} />
                    {prodSearching && <div className="adm-spinner" style={{width:16,height:16,borderWidth:2,flexShrink:0}} />}
                  </div>
                  {prodResults.length > 0 && (
                    <div style={{maxHeight:260,overflowY:'auto',border:'1px solid var(--adm-border2)',borderRadius:10}}>
                      {prodResults.map(p => (
                        <button key={p._id} onClick={() => setSelectedProd(p)}
                          style={{display:'flex',alignItems:'center',gap:'0.65rem',padding:'0.7rem 1rem',width:'100%',background:'transparent',border:'none',borderBottom:'1px solid var(--adm-border)',cursor:'pointer',textAlign:'left',transition:'background 0.12s'}}
                          onMouseEnter={e => (e.currentTarget.style.background = 'var(--adm-surface2)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                        >
                          <img src={p.image || `https://via.placeholder.com/40?text=${p.name[0]}`} alt="" style={{width:40,height:40,objectFit:'cover',borderRadius:8,border:'1px solid var(--adm-border2)',flexShrink:0}} />
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontWeight:700,fontSize:'0.88rem',color:'var(--adm-text)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{p.name}</div>
                            <div style={{fontSize:'0.75rem',color:'var(--adm-muted2)'}}>{p.businessId?.name} · ${p.price?.toLocaleString()}</div>
                            {p.featuredPaid && <span style={{fontSize:'0.65rem',color:'#f97316',fontWeight:700}}>Ya destacado</span>}
                          </div>
                          <ChevronRight size={15} style={{color:'var(--adm-muted)',flexShrink:0}} />
                        </button>
                      ))}
                    </div>
                  )}
                  {prodSearch && !prodSearching && prodResults.length === 0 && (
                    <p style={{color:'var(--adm-muted)',fontSize:'0.82rem',textAlign:'center',padding:'1rem'}}>Sin resultados para "{prodSearch}"</p>
                  )}
                </>
              ) : (
                <>
                  <div style={{display:'flex',alignItems:'center',gap:'0.75rem',padding:'0.75rem',background:'var(--adm-surface2)',borderRadius:10,border:'1px solid var(--adm-border2)',marginBottom:'0.75rem'}}>
                    <img src={selectedProd.image || `https://via.placeholder.com/48?text=${selectedProd.name[0]}`} alt="" style={{width:48,height:48,objectFit:'cover',borderRadius:8,border:'1px solid var(--adm-border2)',flexShrink:0}} />
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontWeight:700,color:'var(--adm-text)',fontSize:'0.9rem'}}>{selectedProd.name}</div>
                      <div style={{fontSize:'0.78rem',color:'var(--adm-muted2)'}}>{selectedProd.businessId?.name} · ${selectedProd.price?.toLocaleString()}</div>
                    </div>
                    <button onClick={() => setSelectedProd(null)} style={{background:'transparent',border:'none',color:'var(--adm-muted2)',cursor:'pointer',padding:4}}><X size={15} /></button>
                  </div>
                  <div className="adm-field"><label className="adm-label">Días de destacado</label><input type="number" min="1" max="365" value={featProdDays} onChange={e => setFeatProdDays(e.target.value)} className="adm-input" placeholder="Ej: 7" /></div>
                  <div className="adm-field"><label className="adm-label">Nota interna (opcional)</label><input type="text" placeholder="Ej: Plan individual básico" value={featProdNote} onChange={e => setFeatProdNote(e.target.value)} className="adm-input" /></div>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0.75rem',background:featProdPaid?'rgba(34,197,94,0.08)':'rgba(245,158,11,0.08)',border:`1px solid ${featProdPaid?'rgba(34,197,94,0.25)':'rgba(245,158,11,0.25)'}`,borderRadius:10}}>
                    <div><p style={{fontWeight:700,fontSize:'0.85rem',color:featProdPaid?'#4ade80':'#f59e0b',margin:0}}>{featProdPaid?'✅ Pago confirmado':'⏳ Pendiente de pago'}</p><p style={{fontSize:'0.75rem',color:'var(--adm-muted)',margin:'2px 0 0'}}>{featProdPaid?'Visible en el carousel inmediatamente':'No aparece hasta confirmar pago'}</p></div>
                    <label style={{flexShrink:0,cursor:'pointer',display:'flex',alignItems:'center',gap:'0.5rem'}}>
                      <input type="checkbox" checked={featProdPaid} onChange={e => setFeatProdPaid(e.target.checked)} style={{width:18,height:18,accentColor:'#22c55e',cursor:'pointer'}} />
                      <span style={{fontSize:'0.8rem',color:'var(--adm-muted2)',fontWeight:600}}>Pagado</span>
                    </label>
                  </div>
                  <div className="adm-modal-footer">
                    <button className="adm-btn-cancel" onClick={() => setFeatProdModal(false)}>Cancelar</button>
                    <button className={`adm-btn-confirm ${featProdPaid ? 'green' : 'gold'}`} onClick={submitFeatProd} disabled={featProdSaving || !featProdDays}><Tag size={15} /> {featProdSaving ? 'Guardando...' : featProdPaid ? 'Destacar ahora' : 'Crear pendiente'}</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: bloquear negocio ── */}
      {blockModal && (
        <div className="adm-modal-overlay" onClick={() => setBlockModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <div className="adm-modal-header"><h2><Ban size={18} /> Bloquear negocio</h2><button onClick={() => setBlockModal(false)}><X size={17} /></button></div>
            <div className="adm-modal-body">
              <div className="adm-field"><label className="adm-label">Motivo</label><input type="text" placeholder="Ej: Incumplimiento de términos" value={blockReason} onChange={e => setBlockReason(e.target.value)} className="adm-input" /></div>
              <div className="adm-modal-footer"><button className="adm-btn-cancel" onClick={() => setBlockModal(false)}>Cancelar</button><button className="adm-btn-confirm red" onClick={confirmBlockBiz}><Ban size={15} /> Confirmar bloqueo</button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}