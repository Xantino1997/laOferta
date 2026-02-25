'use client';
// app/profile/page.tsx

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Mail, Store, ShoppingBag, LogOut, Bell, MapPin,
  Package, Save, KeyRound, User, Pin, Camera,
  TrendingUp, Heart, LayoutGrid, MessageCircle,
  ChevronRight, Clock, ExternalLink, X, Star,
  Navigation, CheckCircle2, RefreshCw,
} from 'lucide-react';
import MainLayout from '../componentes/MainLayout';
import { useAuth } from '../context/authContext';
import { io, Socket } from 'socket.io-client';
import '../styles/profile.css';

const API    = 'https://oferta-backen-vercel.vercel.app/api';
const WS_URL = 'https://offertabackend.onrender.com';

const RADIUS_OPTIONS = [
  { label: '3 km',         value: 3000  },
  { label: '5 km',         value: 5000  },
  { label: '10 km',        value: 10000 },
  { label: 'Todo el país', value: 0     },
];

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('marketplace_token');
}

interface Stats { purchases: number; favorites: number; products: number; }
interface ChatParticipant { _id: string; name: string; logo?: string; avatar?: string; }
interface RecentConv {
  _id: string;
  other: ChatParticipant;
  lastMessage?: { text?: string; image?: string; createdAt: string } | null;
  unreadCount: number;
  updatedAt: string;
}
interface FollowedBusiness {
  _id: string; name: string; logo?: string; city?: string;
  rating?: number; totalRatings?: number; verified?: boolean;
}
interface NearbyBusiness {
  _id: string; name: string; logo?: string; city?: string; address?: string;
  rating?: number; totalRatings?: number; verified?: boolean;
  categories?: string[]; distanceMeters: number; distanceLabel: string;
  followers?: string[];
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000)    return 'ahora';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  const d = new Date(iso);
  if (diff < 86_400_000) return d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('es', { day: '2-digit', month: '2-digit' });
}

function avatarUrl(p?: Partial<ChatParticipant> | null) {
  if (p?.logo)   return p.logo;
  if (p?.avatar) return p.avatar;
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.name || '?')}&background=f97316&color=fff&size=80&bold=true`;
}

function bizLogoUrl(name: string, logo?: string) {
  if (logo) return logo;
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f97316&color=fff&size=80&bold=true`;
}

async function saveLocationBackend(lat: number, lng: number) {
  try {
    const token = getToken();
    if (!token) return;
    await fetch(`${API}/user/location`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ lat, lng }),
    });
  } catch {}
}

// ── Selector de radio ─────────────────────────────────────────────────────────
function RadiusSelector({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
      {RADIUS_OPTIONS.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            style={{
              padding: '0.28rem 0.75rem',
              borderRadius: 20,
              border: `1.5px solid ${active ? '#f91616' : 'rgb(6, 1, 1)'}`,
              background: active ? 'rgba(249,115,22,0.22)' : 'rgb(255, 255, 255)',
              color: active ? '#fd7b74' : 'rgb(6, 1, 1)',
              fontSize: '0.75rem',
              fontWeight: active ? 700 : 500,
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.5 : 1,
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export default function ProfilePage() {
  const { user, loading, logout, enableNotifications, updateUser } = useAuth();
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const socketRef      = useRef<Socket | null>(null);

  const [stats, setStats]                 = useState<Stats>({ purchases: 0, favorites: 0, products: 0 });
  const [statsLoading, setStatsLoading]   = useState(true);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarLoading, setAvatarLoading] = useState(false);

  const [profileName,   setProfileName]   = useState('');
  const [profileEmail,  setProfileEmail]  = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd,     setNewPwd]     = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdSaving,  setPwdSaving]  = useState(false);

  const [recentConvs,  setRecentConvs]  = useState<RecentConv[]>([]);
  const [convsLoading, setConvsLoading] = useState(true);
  const [totalUnread,  setTotalUnread]  = useState(0);
  const [latestConvId, setLatestConvId] = useState<string | null>(null);
  const [showBanner,   setShowBanner]   = useState(false);

  const [followedBiz,        setFollowedBiz]        = useState<FollowedBusiness[]>([]);
  const [followedBizLoading, setFollowedBizLoading] = useState(false);

  // ── Negocios cercanos ─────────────────────────────────────────────────────
  const [nearbyBiz,       setNearbyBiz]       = useState<NearbyBusiness[]>([]);
  const [nearbyLoading,   setNearbyLoading]   = useState(false);
  const [nearbyError,     setNearbyError]     = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  // Radio seleccionado (persiste en localStorage)
  const [selectedRadius, setSelectedRadius]   = useState<number>(() => {
    if (typeof window === 'undefined') return 3000;
    const saved = localStorage.getItem('nearbyRadius');
    return saved ? parseInt(saved) : 3000;
  });

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [user, loading, router]);

  useEffect(() => {
    if (user) { setProfileName(user.name); setProfileEmail(user.email); }
  }, [user?.id]);

  // Stats
  useEffect(() => {
    if (!user) return;
    const token = getToken();
    if (!token) { setStatsLoading(false); return; }
    setStatsLoading(true);
    fetch(`${API}/user/profile`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => { const ct = r.headers.get('content-type') || ''; if (!ct.includes('application/json')) throw new Error('HTML'); return r.json(); })
      .then(data => {
        if (data.stats)  setStats(data.stats);
        if (data.name)   setProfileName(data.name);
        if (data.email)  setProfileEmail(data.email);
        if (data.avatar && data.avatar !== user.avatar) updateUser({ avatar: data.avatar });
      })
      .catch(err => console.warn('[profile] Stats:', err.message))
      .finally(() => setStatsLoading(false));
  }, [user?.id]);

  // Tiendas seguidas
  useEffect(() => {
    if (!user) return;
    const token = getToken();
    if (!token) return;
    setFollowedBizLoading(true);
    fetch(`${API}/user/following-businesses`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : [])
      .then(data => setFollowedBiz(Array.isArray(data) ? data : []))
      .catch(() => setFollowedBiz([]))
      .finally(() => setFollowedBizLoading(false));
  }, [user?.id]);

  // Cargar cercanos al montar si ya tiene ubicación
  useEffect(() => {
    if (!user) return;
    const u = user as any;
    if (u.locationEnabled && u.lat && u.lng) {
      fetchNearby(u.lat, u.lng, selectedRadius);
    }
  }, [user?.id]);

  // Re-fetch cuando cambia el radio
  const handleRadiusChange = useCallback((newRadius: number) => {
    setSelectedRadius(newRadius);
    localStorage.setItem('nearbyRadius', String(newRadius));
    const u = user as any;
    if (u?.locationEnabled && u?.lat && u?.lng) {
      fetchNearby(u.lat, u.lng, newRadius);
    }
  }, [user]);

  const fetchNearby = useCallback(async (lat: number, lng: number, radius: number) => {
    setNearbyLoading(true);
    setNearbyError('');
    try {
      // radius=0 significa sin límite → mandamos un radio muy grande
      const effectiveRadius = radius === 0 ? 999999999 : radius;
      const res = await fetch(
        `${API}/business/nearby?lat=${lat}&lng=${lng}&radius=${effectiveRadius}`
      );
      if (!res.ok) throw new Error();
      const data: NearbyBusiness[] = await res.json();
      setNearbyBiz(data);
    } catch {
      setNearbyError('No se pudieron cargar los negocios cercanos.');
    } finally {
      setNearbyLoading(false);
    }
  }, []);

  // Conversations
  const loadConvs = useCallback(async () => {
    const token = getToken();
    if (!token) { setConvsLoading(false); return; }
    setConvsLoading(true);
    try {
      const res  = await fetch(`${API}/chat/conversations`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error();
      const data: RecentConv[] = await res.json();
      const sorted = data.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      setRecentConvs(sorted.slice(0, 5));
      const unread = sorted.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
      setTotalUnread(unread);
      const firstUnread = sorted.find(c => c.unreadCount > 0);
      if (firstUnread) setLatestConvId(firstUnread._id);
      if (unread > 0) setShowBanner(true);
    } catch { setRecentConvs([]); }
    finally { setConvsLoading(false); }
  }, []);

  useEffect(() => { if (user) loadConvs(); }, [user?.id, loadConvs]);

  useEffect(() => {
    const token = getToken();
    if (!token || !user) return;
    const interval = setInterval(async () => {
      try {
        const res  = await fetch(`${API}/chat/conversations`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const data: RecentConv[] = await res.json();
        const sorted = data.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        const unread = sorted.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
        setTotalUnread(unread);
        setRecentConvs(sorted.slice(0, 5));
        const firstUnread = sorted.find(c => c.unreadCount > 0);
        if (firstUnread) setLatestConvId(firstUnread._id);
        if (unread > 0) setShowBanner(true);
      } catch {}
    }, 15_000);

    const socket = io(WS_URL, { auth: { token }, reconnectionAttempts: 5 });
    socketRef.current = socket;
    socket.on('new_message', (msg: any) => {
      const userId = (user as any)?._id || (user as any)?.id || '';
      if (msg.sender?._id === userId) return;
      setRecentConvs(prev => {
        const exists = prev.find(c => c._id === msg.conversation);
        let updated: RecentConv[];
        if (exists) {
          updated = prev.map(c => c._id !== msg.conversation ? c : {
            ...c,
            lastMessage: { text: msg.text, image: msg.image, createdAt: msg.createdAt },
            updatedAt: msg.createdAt, unreadCount: c.unreadCount + 1,
          });
        } else { loadConvs(); return prev; }
        const sorted = [...updated].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        setTotalUnread(sorted.reduce((acc, c) => acc + c.unreadCount, 0));
        const firstUnread = sorted.find(c => c.unreadCount > 0);
        if (firstUnread) setLatestConvId(firstUnread._id);
        setShowBanner(true);
        return sorted;
      });
    });
    return () => { clearInterval(interval); socket.disconnect(); };
  }, [user?.id, loadConvs]);

  if (loading || !user) return null;

  const u = user as any;
  const locationActive = !!u.locationEnabled;

  // ── Toggle ubicación ──────────────────────────────────────────────────────
  const handleLocationToggle = async () => {
    const Swal = (await import('sweetalert2')).default;

    if (locationActive) {
      try {
        const token = getToken();
        if (token) await fetch(`${API}/user/location`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      } catch {}
      updateUser({ locationEnabled: false, lat: undefined, lng: undefined } as any);
      setNearbyBiz([]);
      Swal.fire({ icon: 'info', title: 'Ubicación desactivada', timer: 1500, showConfirmButton: false, toast: true, position: 'top-end' });
      return;
    }

    if (!('geolocation' in navigator)) {
      Swal.fire({ icon: 'error', title: 'No soportado', text: 'Tu navegador no soporta geolocalización.' });
      return;
    }

    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        await saveLocationBackend(lat, lng);
        updateUser({ locationEnabled: true, lat, lng } as any);
        await fetchNearby(lat, lng, selectedRadius);
        setLocationLoading(false);
        const radiusLabel = RADIUS_OPTIONS.find(o => o.value === selectedRadius)?.label || '3 km';
        Swal.fire({
          icon: 'success', title: '¡Ubicación activada!',
          text: `Mostrando negocios en ${radiusLabel}`,
          timer: 2000, showConfirmButton: false,
        });
      },
      () => {
        setLocationLoading(false);
        Swal.fire({
          icon: 'warning', title: 'No se pudo obtener la ubicación',
          html: 'Revisá los permisos del navegador.<br>Hacé click en 🔒 → <b>Ubicación</b> → <b>Permitir</b>',
          confirmButtonColor: '#f97316',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // ── Avatar ────────────────────────────────────────────────────────────────
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setAvatarPreview(reader.result as string);
    reader.readAsDataURL(file);
    const Swal = (await import('sweetalert2')).default;
    setAvatarLoading(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await fetch(`${API}/user/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) throw new Error('Respuesta inválida');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error subiendo avatar');
      updateUser({ avatar: data.avatar });
      Swal.fire({ icon: 'success', title: '¡Avatar actualizado!', timer: 1500, showConfirmButton: false, toast: true, position: 'top-end' });
    } catch (err: any) {
      Swal.fire({ icon: 'error', title: err.message || 'Error', timer: 2500, showConfirmButton: false, toast: true, position: 'top-end' });
      setAvatarPreview(null);
    } finally { setAvatarLoading(false); }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const Swal = (await import('sweetalert2')).default;
    setProfileSaving(true);
    try {
      const res = await fetch(`${API}/user/update`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify({ name: profileName, email: profileEmail }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error');
      updateUser({ name: data.user.name, email: data.user.email });
      Swal.fire({ icon: 'success', title: 'Datos guardados', timer: 1500, showConfirmButton: false, toast: true, position: 'top-end' });
    } catch (err: any) { Swal.fire({ icon: 'error', title: err.message }); }
    finally { setProfileSaving(false); }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const Swal = (await import('sweetalert2')).default;
    if (newPwd !== confirmPwd) { Swal.fire({ icon: 'warning', title: 'Las contraseñas no coinciden' }); return; }
    if (newPwd.length < 6)    { Swal.fire({ icon: 'warning', title: 'Mínimo 6 caracteres' }); return; }
    setPwdSaving(true);
    try {
      const res = await fetch(`${API}/user/change-password`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error');
      setCurrentPwd(''); setNewPwd(''); setConfirmPwd('');
      Swal.fire({ icon: 'success', title: 'Contraseña actualizada', timer: 1800, showConfirmButton: false, toast: true, position: 'top-end' });
    } catch (err: any) { Swal.fire({ icon: 'error', title: err.message }); }
    finally { setPwdSaving(false); }
  };

  const handleNotifToggle = async () => {
    const Swal = (await import('sweetalert2')).default;
    if (user.notificationsEnabled) {
      updateUser({ notificationsEnabled: false });
      Swal.fire({ icon: 'info', title: 'Notificaciones desactivadas', timer: 1500, showConfirmButton: false, toast: true, position: 'top-end' });
      return;
    }
    if (!('Notification' in window)) { Swal.fire({ icon: 'error', title: 'No soportado' }); return; }
    if (Notification.permission === 'denied') {
      Swal.fire({ icon: 'warning', title: 'Permisos bloqueados', html: 'Hacé click en el candado 🔒 → Notificaciones → Permitir', confirmButtonColor: '#f97316' });
      return;
    }
    Swal.fire({ title: 'Activando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const ok = await enableNotifications();
    Swal.close();
    Swal.fire(ok
      ? { icon: 'success', title: '¡Notificaciones activadas!', timer: 2000, showConfirmButton: false, toast: true, position: 'top-end' }
      : { icon: 'warning', title: 'No se pudo activar', confirmButtonColor: '#f97316' }
    );
  };

  const handleLogout = async () => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({ title: '¿Cerrar sesión?', icon: 'question', showCancelButton: true, confirmButtonText: 'Sí, salir', cancelButtonText: 'Cancelar', confirmButtonColor: '#ef4444' });
    if (isConfirmed) { logout(); router.push('/'); }
  };

  const handleUnfollow = async (bizId: string, bizName: string) => {
    const Swal = (await import('sweetalert2')).default;
    const { isConfirmed } = await Swal.fire({
      title: `¿Dejar de seguir a ${bizName}?`, icon: 'question', showCancelButton: true,
      confirmButtonText: 'Sí, dejar', cancelButtonText: 'Cancelar', confirmButtonColor: '#ef4444',
    });
    if (!isConfirmed) return;
    try {
      const res = await fetch(`${API}/business/${bizId}/unfollow`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` } });
      if (res.ok) {
        setFollowedBiz(prev => prev.filter(b => b._id !== bizId));
        Swal.fire({ icon: 'info', title: 'Dejaste de seguir', timer: 1400, showConfirmButton: false, toast: true, position: 'top-end' });
      }
    } catch {}
  };

  const currentAvatar = avatarPreview || user.avatar ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&size=90&background=f97316&color=fff`;

  const statItems = [
    { icon: <TrendingUp size={14} />, value: stats.purchases, label: 'Compras' },
    { icon: <Heart size={14} />,      value: stats.favorites, label: 'Favoritos' },
    ...(user.role === 'seller' ? [{ icon: <LayoutGrid size={14} />, value: stats.products, label: 'Productos' }] : []),
  ];

  const radiusLabel = RADIUS_OPTIONS.find(o => o.value === selectedRadius)?.label || '3 km';

  return (
    <MainLayout>
      <div className="profile-page">

        {showBanner && totalUnread > 0 && (
          <div className="profile-chat-banner">
            <div className="profile-chat-banner-left">
              <div className="profile-chat-banner-badge">{totalUnread > 99 ? '99+' : totalUnread}</div>
              <div>
                <p className="profile-chat-banner-title">
                  💬 {totalUnread === 1 ? 'Tenés 1 mensaje nuevo' : `Tenés ${totalUnread} mensajes sin leer`}
                </p>
                <p className="profile-chat-banner-sub">Alguien está esperando tu respuesta</p>
              </div>
            </div>
            <div className="profile-chat-banner-actions">
              <button className="profile-chat-banner-btn" onClick={() => router.push(latestConvId ? `/chatpage?conversationId=${latestConvId}` : '/chatpage')}>
                <MessageCircle size={14} /> Ver chat
              </button>
              <button className="profile-chat-banner-close" onClick={() => setShowBanner(false)}><X size={15} /></button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="profile-header">
          <div className="profile-avatar-wrap">
            <img src={currentAvatar} alt={user.name} className="profile-avatar" />
            <button className="profile-avatar-btn" onClick={() => avatarInputRef.current?.click()} disabled={avatarLoading}>
              <Camera size={13} />
            </button>
            <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleAvatarChange} />
            {avatarLoading && <div className="profile-avatar-loading" />}
          </div>
          <div className="profile-info">
            <div className="profile-name">{user.name}</div>
            <div className="profile-email"><Mail size={13} strokeWidth={1.75} /> {user.email}</div>
            <span className="profile-role">
              {user.role === 'seller' ? <><Store size={12} strokeWidth={1.75} /> Vendedor</>
                : user.role === 'admin' ? <><LayoutGrid size={12} strokeWidth={1.75} /> Administrador</>
                : <><ShoppingBag size={12} strokeWidth={1.75} /> Comprador</>}
            </span>
          </div>
          <div className="profile-stats">
            {statItems.map(({ icon, value, label }) => (
              <div key={label} className="profile-stat">
                <div className="profile-stat-num">{statsLoading ? <span className="profile-stat-skeleton" /> : value}</div>
                <div className="profile-stat-label">{icon} {label}</div>
              </div>
            ))}
            <div className="profile-stat profile-stat--chat" onClick={() => router.push('/chatpage')}>
              <div className="profile-stat-num">
                {totalUnread > 0
                  ? <span className="profile-stat-unread">{totalUnread > 99 ? '99+' : totalUnread}</span>
                  : <MessageCircle size={20} strokeWidth={1.75} style={{ color: '#f97316' }} />}
              </div>
              <div className="profile-stat-label"><MessageCircle size={14} /> Mensajes</div>
            </div>
          </div>
        </div>

        <div className="profile-body">

          {/* ── Sidebar ── */}
          <div className="profile-sidebar">
            <div className="profile-card">
              <h3>Configuración</h3>

              <div className="profile-setting">
                <div className="profile-setting-info">
                  <h4><Bell size={13} strokeWidth={1.75} /> Notificaciones</h4>
                  <p>{user.notificationsEnabled ? 'Activas' : 'Inactivas'}</p>
                </div>
                <label className="toggle">
                  <input type="checkbox" checked={!!user.notificationsEnabled} onChange={handleNotifToggle} />
                  <span className="toggle-slider" />
                </label>
              </div>

              {/* Toggle ubicación */}
              <div className="profile-setting">
                <div className="profile-setting-info">
                  <h4>
                    <MapPin size={13} strokeWidth={1.75} />
                    {' '}Ubicación
                    {locationActive && <CheckCircle2 size={11} style={{ color: '#4ade80', marginLeft: 4, display: 'inline' }} />}
                  </h4>
                  <p>
                    {locationLoading ? 'Obteniendo ubicación…'
                      : locationActive ? `Activa · ${radiusLabel}`
                      : 'Desactivada'}
                  </p>
                </div>
                <label className="toggle" style={{ opacity: locationLoading ? 0.5 : 1 }}>
                  <input type="checkbox" checked={locationActive} onChange={handleLocationToggle} disabled={locationLoading} />
                  <span className="toggle-slider" />
                </label>
              </div>

              {/* Selector de radio — visible solo con ubicación activa */}
              {locationActive && (
                <div style={{ marginTop: '0.15rem', paddingTop: '0.6rem', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                  <p style={{ fontSize: '0.73rem', color: 'rgba(255,255,255,0.45)', fontWeight: 600, marginBottom: '0.1rem' }}>
                    Radio de búsqueda
                  </p>
                  <RadiusSelector
                    value={selectedRadius}
                    onChange={handleRadiusChange}
                    disabled={nearbyLoading}
                  />
                </div>
              )}

              {u.lat && (
                <div className="profile-coords" style={{ marginTop: '0.5rem' }}>
                  <Pin size={12} strokeWidth={1.75} />
                  {u.lat.toFixed(4)}, {u.lng?.toFixed(4)}
                  <button
                    onClick={() => fetchNearby(u.lat, u.lng, selectedRadius)}
                    title="Actualizar negocios cercanos"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f97316', padding: '0 4px', display: 'inline-flex', alignItems: 'center' }}
                  >
                    <RefreshCw size={11} />
                  </button>
                </div>
              )}
            </div>

            <div className="profile-card">
              <h3>Accesos rápidos</h3>
              <div className="profile-quick-links">
                <Link href="/mis-productos" className="btn btn-outline profile-quick-btn">
                  <Package size={15} strokeWidth={1.75} /> Mis productos
                </Link>
                {u.businessId && (
                  <Link href={`/negocio?id=${u.businessId}`} className="btn btn-outline profile-quick-btn">
                    <Store size={15} strokeWidth={1.75} /> Mi negocio
                  </Link>
                )}
                <Link
                  href={latestConvId && totalUnread > 0 ? `/chatpage?conversationId=${latestConvId}` : '/chatpage'}
                  className="btn profile-quick-btn profile-chat-btn"
                >
                  <MessageCircle size={15} strokeWidth={1.75} />
                  {totalUnread > 0 ? `Ver chats (${totalUnread > 99 ? '99+' : totalUnread})` : 'Ir a mis chats'}
                  {totalUnread > 0
                    ? <span className="profile-chat-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
                    : <ExternalLink size={13} style={{ marginLeft: 'auto', opacity: 0.5 }} />}
                </Link>
                <button className="btn btn-ghost profile-logout-btn" onClick={handleLogout}>
                  <LogOut size={15} strokeWidth={1.75} /> Cerrar sesión
                </button>
              </div>
            </div>
          </div>

          {/* ── Main ── */}
          <div className="profile-main">

            {/* NEGOCIOS CERCANOS */}
            <div className="profile-card">
              <div className="profile-chat-header">
                <h3>
                  <Navigation size={15} strokeWidth={1.75} />
                  Negocios cerca tuyo
                  {nearbyBiz.length > 0 && (
                    <span className="profile-chat-badge profile-chat-badge--title">{nearbyBiz.length}</span>
                  )}
                </h3>
                {locationActive && u.lat && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {/* Radio inline en el header para acceso rápido */}
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      {RADIUS_OPTIONS.map(opt => (
                        <button
                          key={opt.value}
                          onClick={() => handleRadiusChange(opt.value)}
                          disabled={nearbyLoading}
                          style={{
                            padding: '0.22rem 0.6rem',
                            borderRadius: 20,
                            border: `1.5px solid ${opt.value === selectedRadius ? '#f93816' : 'rgba(255,255,255,0.15)'}`,
                            background: opt.value === selectedRadius ? 'rgba(249,115,22,0.2)' : 'rgba(255,255,255,0.5)',
                            color: opt.value === selectedRadius ? '#fd7474' : 'rgba(255,255,255,0.5)',
                            fontSize: '0.7rem',
                            fontWeight: opt.value === selectedRadius ? 700 : 400,
                            cursor: nearbyLoading ? 'not-allowed' : 'pointer',
                            transition: 'all 0.15s',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => fetchNearby(u.lat, u.lng, selectedRadius)}
                      disabled={nearbyLoading}
                      style={{
                        background: 'none', border: '1px solid rgba(249,115,22,0.3)',
                        borderRadius: 8, padding: '0.28rem 0.6rem', color: '#f97316',
                        fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 3,
                      }}
                    >
                      <RefreshCw size={10} style={{ animation: nearbyLoading ? 'spin 1s linear infinite' : 'none' }} />
                    </button>
                  </div>
                )}
              </div>

              {!locationActive ? (
                <div className="profile-chat-empty">
                  <div style={{
                    width: 56, height: 56, borderRadius: '50%', margin: '0 auto 1rem',
                    background: 'linear-gradient(135deg,rgba(249,115,22,0.2),rgba(249,115,22,0.05))',
                    border: '1.5px solid rgba(249,115,22,0.3)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <MapPin size={24} style={{ color: '#f97316' }} />
                  </div>
                  <p style={{ fontWeight: 700, color: 'rgba(255,255,255,0.85)', marginBottom: '0.4rem' }}>
                    Activá tu ubicación
                  </p>
                  <p style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.5)', marginBottom: '0.75rem', lineHeight: 1.5 }}>
                    Descubrí negocios cercanos y elegí el radio que mejor te sirva.
                  </p>
                  {/* Selector de radio en el CTA también */}
                  <div style={{ marginBottom: '1rem' }}>
                    <RadiusSelector value={selectedRadius} onChange={setSelectedRadius} />
                  </div>
                  <button
                    onClick={handleLocationToggle}
                    disabled={locationLoading}
                    style={{
                      background: 'linear-gradient(135deg,#f97316,#ea580c)',
                      border: 'none', borderRadius: 10, padding: '0.6rem 1.4rem',
                      color: '#fff', fontWeight: 700, fontSize: '0.85rem',
                      cursor: locationLoading ? 'wait' : 'pointer',
                      display: 'flex', alignItems: 'center', gap: 6, margin: '0 auto',
                      boxShadow: '0 4px 14px rgba(249,115,22,0.35)',
                    }}
                  >
                    <Navigation size={15} />
                    {locationLoading ? 'Obteniendo ubicación…' : `Activar · buscar en ${radiusLabel}`}
                  </button>
                </div>
              ) : nearbyLoading ? (
                <div className="profile-chat-skeletons">
                  {[...Array(3)].map((_, i) => <div key={i} className="profile-chat-skeleton" />)}
                </div>
              ) : nearbyError ? (
                <div className="profile-chat-empty">
                  <p style={{ color: '#fca5a5' }}>{nearbyError}</p>
                  <button onClick={() => fetchNearby(u.lat, u.lng, selectedRadius)} style={{ marginTop: '0.5rem', color: '#f97316', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                    Reintentar
                  </button>
                </div>
              ) : nearbyBiz.length === 0 ? (
                <div className="profile-chat-empty">
                  <Store size={32} strokeWidth={1} style={{ color: '#d1d5db' }} />
                  <p>No hay negocios en {radiusLabel}.</p>
                  <p style={{ fontSize: '0.8rem', color: '#bbb', marginBottom: '0.75rem' }}>
                    Probá con un radio más amplio:
                  </p>
                  <RadiusSelector value={selectedRadius} onChange={handleRadiusChange} disabled={nearbyLoading} />
                </div>
              ) : (
                <div className="profile-followed-biz-list">
                  {nearbyBiz.map(biz => (
                    <div key={biz._id} className="profile-followed-biz-item">
                      <Link href={`/negocio/${biz._id}`} className="profile-followed-biz-info">
                        <img
                          src={bizLogoUrl(biz.name, biz.logo)}
                          alt={biz.name}
                          className="profile-followed-biz-logo"
                          onError={e => {
                            (e.target as HTMLImageElement).src =
                              `https://ui-avatars.com/api/?name=${encodeURIComponent(biz.name)}&background=f97316&color=fff&size=80`;
                          }}
                        />
                        <div className="profile-followed-biz-meta">
                          <div className="profile-followed-biz-name">
                            {biz.name}
                            {biz.verified && <span style={{ color: '#f97316', fontSize: '0.75rem' }}>✓</span>}
                          </div>
                          <div className="profile-followed-biz-sub">
                            <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#4ade80', fontWeight: 700 }}>
                              <Navigation size={10} />
                              {biz.distanceLabel}
                            </span>
                            {biz.address && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                                <MapPin size={10} /> {biz.address.split(',').slice(0, 2).join(',')}
                              </span>
                            )}
                            {(biz.rating ?? 0) > 0 && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                <Star size={10} fill="#f97316" stroke="#f97316" />
                                {biz.rating?.toFixed(1)} ({biz.totalRatings})
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                      <div className="profile-followed-biz-actions">
                        <Link href={`/negocio/${biz._id}`} className="profile-followed-biz-btn profile-followed-biz-btn--visit">
                          Ver tienda
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mensajes recientes */}
            <div className="profile-card profile-chat-card">
              <div className="profile-chat-header">
                <h3>
                  <MessageCircle size={15} strokeWidth={1.75} />
                  Mensajes recientes
                  {totalUnread > 0 && (
                    <span className="profile-chat-badge profile-chat-badge--title">
                      {totalUnread > 99 ? '99+' : totalUnread} nuevo{totalUnread !== 1 ? 's' : ''}
                    </span>
                  )}
                </h3>
                <Link href={latestConvId && totalUnread > 0 ? `/chatpage?conversationId=${latestConvId}` : '/chatpage'} className="profile-chat-see-all">
                  Abrir chat <ExternalLink size={13} />
                </Link>
              </div>
              {convsLoading ? (
                <div className="profile-chat-skeletons">
                  {[...Array(3)].map((_, i) => <div key={i} className="profile-chat-skeleton" />)}
                </div>
              ) : recentConvs.length === 0 ? (
                <div className="profile-chat-empty">
                  <MessageCircle size={32} strokeWidth={1} style={{ color: '#d1d5db' }} />
                  <p>No tenés conversaciones aún.</p>
                  <p style={{ fontSize: '0.8rem', color: '#bbb' }}>Visitá un negocio y contactalos para comenzar.</p>
                </div>
              ) : (
                <div className="profile-chat-list">
                  {recentConvs.map(conv => {
                    const lastText = conv.lastMessage?.image && !conv.lastMessage?.text ? '📷 Imagen' : conv.lastMessage?.text || '';
                    return (
                      <Link key={conv._id} href={`/chatpage?conversationId=${conv._id}`} className={`profile-conv-item${conv.unreadCount > 0 ? ' has-unread' : ''}`}>
                        <div className="profile-conv-avatar-wrap">
                          <img src={avatarUrl(conv.other)} alt={conv.other?.name || 'Usuario'} className="profile-conv-avatar"
                            onError={e => { (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(conv.other?.name || '?')}&background=f97316&color=fff&size=80`; }} />
                          {conv.unreadCount > 0 && <span className="profile-conv-dot" />}
                        </div>
                        <div className="profile-conv-info">
                          <div className="profile-conv-name">{conv.other?.name || 'Usuario'}</div>
                          <div className={`profile-conv-last${conv.unreadCount > 0 ? ' unread' : ''}`}>
                            {lastText || <span style={{ fontStyle: 'italic', color: '#ccc' }}>Sin mensajes</span>}
                          </div>
                        </div>
                        <div className="profile-conv-meta">
                          {conv.lastMessage && <span className="profile-conv-time"><Clock size={10} /> {timeAgo(conv.lastMessage.createdAt)}</span>}
                          {conv.unreadCount > 0 && <span className="profile-conv-badge">{conv.unreadCount > 99 ? '99+' : conv.unreadCount}</span>}
                        </div>
                      </Link>
                    );
                  })}
                  <Link href="/chatpage" className="profile-chat-all-btn">
                    Ver todas las conversaciones <ChevronRight size={15} />
                  </Link>
                </div>
              )}
            </div>

            {/* Tiendas seguidas */}
            <div className="profile-card">
              <div className="profile-chat-header">
                <h3>
                  <Store size={15} strokeWidth={1.75} />
                  Tiendas que seguís
                  {followedBiz.length > 0 && <span className="profile-chat-badge profile-chat-badge--title">{followedBiz.length}</span>}
                </h3>
              </div>
              {followedBizLoading ? (
                <div className="profile-chat-skeletons">
                  {[...Array(2)].map((_, i) => <div key={i} className="profile-chat-skeleton" />)}
                </div>
              ) : followedBiz.length === 0 ? (
                <div className="profile-chat-empty">
                  <Store size={32} strokeWidth={1} style={{ color: '#d1d5db' }} />
                  <p>No seguís ninguna tienda aún.</p>
                  <Link href="/" className="btn btn-primary" style={{ marginTop: '0.75rem', fontSize: '0.82rem', padding: '0.45rem 1rem' }}>
                    Explorar tiendas
                  </Link>
                </div>
              ) : (
                <div className="profile-followed-biz-list">
                  {followedBiz.map(biz => (
                    <div key={biz._id} className="profile-followed-biz-item">
                      <Link href={`/negocio/${biz._id}`} className="profile-followed-biz-info">
                        <img src={bizLogoUrl(biz.name, biz.logo)} alt={biz.name} className="profile-followed-biz-logo"
                          onError={e => { (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(biz.name)}&background=f97316&color=fff&size=80`; }} />
                        <div className="profile-followed-biz-meta">
                          <div className="profile-followed-biz-name">
                            {biz.name}
                            {biz.verified && <span style={{ color: '#f97316', fontSize: '0.75rem' }}>✓</span>}
                          </div>
                          <div className="profile-followed-biz-sub">
                            {biz.city && <span><MapPin size={10} /> {biz.city}</span>}
                            {(biz.rating ?? 0) > 0 && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                <Star size={10} fill="#f97316" stroke="#f97316" />
                                {biz.rating?.toFixed(1)} ({biz.totalRatings})
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                      <div className="profile-followed-biz-actions">
                        <Link href={`/negocio/${biz._id}`} className="profile-followed-biz-btn profile-followed-biz-btn--visit">Ver tienda</Link>
                        <button className="profile-followed-biz-btn profile-followed-biz-btn--unfollow" onClick={() => handleUnfollow(biz._id, biz.name)}>
                          Dejar de seguir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Datos personales */}
            <div className="profile-card">
              <h3><User size={15} strokeWidth={1.75} /> Datos personales</h3>
              <form className="profile-form" onSubmit={handleSaveProfile}>
                <div className="profile-form-grid">
                  <div className="profile-field">
                    <label>Nombre</label>
                    <input value={profileName} onChange={e => setProfileName(e.target.value)} required />
                  </div>
                  <div className="profile-field">
                    <label>Email</label>
                    <input type="email" value={profileEmail} onChange={e => setProfileEmail(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary profile-save-btn" disabled={profileSaving}>
                  <Save size={15} strokeWidth={1.75} />
                  {profileSaving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </form>
            </div>

            {/* Seguridad */}
            <div className="profile-card">
              <h3><KeyRound size={15} strokeWidth={1.75} /> Seguridad</h3>
              <form className="profile-form" onSubmit={handleChangePassword}>
                <div className="profile-form-grid profile-form-grid-3">
                  <div className="profile-field">
                    <label>Contraseña actual</label>
                    <input type="password" placeholder="••••••" value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} required />
                  </div>
                  <div className="profile-field">
                    <label>Nueva contraseña</label>
                    <input type="password" placeholder="••••••" value={newPwd} onChange={e => setNewPwd(e.target.value)} required />
                  </div>
                  <div className="profile-field">
                    <label>Confirmar nueva</label>
                    <input type="password" placeholder="••••••" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" className="btn btn-outline profile-save-btn" disabled={pwdSaving}>
                  <KeyRound size={15} strokeWidth={1.75} />
                  {pwdSaving ? 'Cambiando...' : 'Cambiar contraseña'}
                </button>
              </form>
            </div>

          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </MainLayout>
  );
}