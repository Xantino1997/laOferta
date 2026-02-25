"use client";

import { useAuth } from "../context/authContext";
import { useEffect, useState } from "react";
import MainLayout from "../componentes/MainLayout";
import "../styles/negocio.css";
import "../styles/negocio-products.css";
import { useRouter, useParams } from "next/navigation";

import {
  MapPin, Package, Star, CheckCircle, Edit, Save,
  Camera, Plus, Pencil, Trash2, ShoppingBag, X,
  ArrowRight, LayoutList, UserPlus, MessageCircle,
  Heart, Users, Phone, TrendingUp, Cpu, Shirt,
  UtensilsCrossed, Home, Dumbbell, Sparkles,
  PawPrint, Gamepad2, Navigation,
} from "lucide-react";

import {
  getMyProducts, createProduct, updateProduct,
  deleteProduct, CATEGORIES, type Product,
} from "../lib/productService";
import ProductModal from "../componentes/ProductModal";
import LocationPicker from "../componentes/localtionPicker";
import LocationPermissionModal from "../componentes/locationPermisoModal";
import { useUserLocation } from "../hooks/Useuserlocation";

const API = "https://oferta-backen-vercel.vercel.app/api";

// ─── Categorías ───────────────────────────────────────────────────────────────
const BUSINESS_CATEGORIES = [
  { slug: "tecnologia", name: "Tecnología", Icon: Cpu },
  { slug: "ropa",       name: "Ropa",       Icon: Shirt },
  { slug: "alimentos",  name: "Alimentos",  Icon: UtensilsCrossed },
  { slug: "hogar",      name: "Hogar",      Icon: Home },
  { slug: "deportes",   name: "Deportes",   Icon: Dumbbell },
  { slug: "belleza",    name: "Belleza",    Icon: Sparkles },
  { slug: "mascotas",   name: "Mascotas",   Icon: PawPrint },
  { slug: "juguetes",   name: "Juguetes",   Icon: Gamepad2 },
];

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface Business {
  _id?: string;
  name: string;
  description: string;
  city: string;
  phone: string;
  logo?: string;
  logoPublicId?: string;
  rating?: number;
  totalRatings?: number;
  totalProducts?: number;
  verified?: boolean;
  owner?: string;
  followers?: string[];
  categories?: string[];
  location?: { type: string; coordinates: [number, number] };
  address?: string;
}

interface SocialStatus {
  following: boolean;
  saved: boolean;
  myRating: number;
  followersCount: number;
  rating: number;
  totalRatings: number;
}

const negocioVacio: Business = {
  name: "", description: "", city: "", phone: "",
  logo: "/assets/offerton.jpg",
  rating: 0, totalProducts: 0, verified: false,
  followers: [], categories: [], address: "",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function ProductPrice({ price, discount }: { price: number; discount?: number }) {
  if (!discount || discount === 0)
    return <span className="ng-price">${price.toLocaleString()}</span>;
  const final = (price * (1 - discount / 100)).toFixed(2);
  return (
    <div className="ng-price-wrap">
      <span className="ng-price-final">${Number(final).toLocaleString()}</span>
      <span className="ng-price-original">${price.toLocaleString()}</span>
    </div>
  );
}

function getRankInfo(rating: number, total: number) {
  if (total < 3)    return { label: "Nueva tienda",     color: "#6b7280", bg: "#f3f4f6" };
  if (rating >= 4.5) return { label: "Top vendedor",    color: "#92400e", bg: "#fef3c7" };
  if (rating >= 4.0) return { label: "Muy valorado",    color: "#065f46", bg: "#d1fae5" };
  if (rating >= 3.0) return { label: "Buena reputación",color: "#1e40af", bg: "#dbeafe" };
  return { label: "En desarrollo", color: "#6b7280", bg: "#f3f4f6" };
}

function CategorySelector({ selected, onChange }: { selected: string[]; onChange: (cats: string[]) => void }) {
  const toggle = (slug: string) => {
    if (selected.includes(slug)) onChange(selected.filter(s => s !== slug));
    else if (selected.length < 2) onChange([...selected, slug]);
  };
  return (
    <div>
      <p style={{ margin: "0 0 0.5rem", fontSize: "0.8rem", color: "rgba(255,255,255,0.75)", fontWeight: 600 }}>
        Categorías del negocio
        <span style={{ fontWeight: 400, marginLeft: 4 }}>({selected.length}/2 seleccionadas)</span>
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
        {BUSINESS_CATEGORIES.map(({ slug, name, Icon }) => {
          const active   = selected.includes(slug);
          const disabled = !active && selected.length >= 2;
          return (
            <button key={slug} type="button" onClick={() => toggle(slug)} disabled={disabled}
              style={{
                display: "flex", alignItems: "center", gap: "0.35rem",
                padding: "0.38rem 0.85rem", borderRadius: 20,
                border: `1.5px solid ${active ? "#f97316" : disabled ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.3)"}`,
                background: active ? "rgba(249,115,22,0.25)" : disabled ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.1)",
                color: active ? "#fdba74" : disabled ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.8)",
                fontSize: "0.8rem", fontWeight: active ? 700 : 500,
                cursor: disabled ? "not-allowed" : "pointer", transition: "all 0.18s", opacity: disabled ? 0.5 : 1,
              }}
            >
              <Icon size={13} />{name}
            </button>
          );
        })}
      </div>
      {selected.length === 2 && (
        <p style={{ fontSize: "0.73rem", color: "#fdba74", marginTop: "0.35rem", fontWeight: 600 }}>
          Máximo 2 categorías.
        </p>
      )}
    </div>
  );
}

function CategoryBadges({ categories }: { categories?: string[] }) {
  if (!categories || categories.length === 0) return null;
  return (
    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
      {categories.map(slug => {
        const cat = BUSINESS_CATEGORIES.find(c => c.slug === slug);
        if (!cat) return null;
        const { Icon, name } = cat;
        return (
          <span key={slug} style={{
            display: "flex", alignItems: "center", gap: "0.3rem",
            background: "rgba(249,115,22,0.2)", color: "#fdba74",
            border: "1px solid rgba(249,115,22,0.35)", borderRadius: 20,
            padding: "0.25rem 0.7rem", fontSize: "0.75rem", fontWeight: 600,
          }}>
            <Icon size={11} />{name}
          </span>
        );
      })}
    </div>
  );
}

function PartialStar({ fill, size = 16 }: { fill: number; size?: number }) {
  const id  = `ps-${Math.random().toString(36).slice(2, 8)}`;
  const pct = `${Math.max(0, Math.min(1, fill)) * 100}%`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0, display: "block" }}>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset={pct} stopColor="#f97316" />
          <stop offset={pct} stopColor="#e5e7eb" />
          <stop offset="100%" stopColor="#e5e7eb" />
        </linearGradient>
      </defs>
      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
        fill={`url(#${id})`} stroke={fill > 0 ? "#f97316" : "#d1d5db"} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function StarRating({ current, total, myRating, onRate, readonly = false }: {
  current: number; total: number; myRating: number; onRate?: (n: number) => void; readonly?: boolean;
}) {
  const [hovered, setHovered] = useState(0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
      <div style={{ display: "flex", gap: 2 }}>
        {[1, 2, 3, 4, 5].map(s => {
          if (readonly) return <PartialStar key={s} fill={Math.min(1, Math.max(0, current - (s - 1)))} size={16} />;
          const active = (hovered || myRating) >= s;
          return (
            <Star key={s} size={16} style={{ cursor: "pointer", transition: "transform 0.1s", flexShrink: 0 }}
              fill={active ? "#f97316" : "none"} stroke={active ? "#f97316" : "#d1d5db"}
              onMouseEnter={() => setHovered(s)} onMouseLeave={() => setHovered(0)}
              onClick={() => onRate?.(s)} />
          );
        })}
      </div>
      <span style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.6)" }}>
        {!readonly && myRating ? `Tu voto: ${myRating}★ · ` : ""}
        {current.toFixed(1)} ({total} {total === 1 ? "voto" : "votos"})
      </span>
    </div>
  );
}

function OwnerStars({ rating, total }: { rating: number; total: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5 }} className="stars">
      {[1, 2, 3, 4, 5].map(s => (
        <PartialStar key={s} fill={Math.min(1, Math.max(0, rating - (s - 1)))} size={15} />
      ))}
      <span style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.6)", marginLeft: 2 }}>
        {rating.toFixed(1)} ({total})
      </span>
    </div>
  );
}

function VisitorPanel({ business, social, onFollow, onLike, onContact }: {
  business: Business; social: SocialStatus;
  onFollow: () => void; onLike: () => void; onContact: () => void;
}) {
  return (
    <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
      <button onClick={onFollow} style={{
        display: "flex", alignItems: "center", gap: "0.4rem",
        padding: "0.55rem 1.1rem", borderRadius: "10px",
        border: `1.5px solid ${social.following ? "#f97316" : "rgba(255,255,255,0.3)"}`,
        background: social.following ? "rgba(249,115,22,0.2)" : "rgba(255,255,255,0.1)",
        color: social.following ? "#fdba74" : "rgba(255,255,255,0.85)",
        fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
      }}>
        <UserPlus size={15} />
        {social.following ? "Siguiendo" : "Seguir negocio"}
      </button>
      <button onClick={onLike} style={{
        display: "flex", alignItems: "center", gap: "0.4rem",
        padding: "0.55rem 1.1rem", borderRadius: "10px",
        border: `1.5px solid ${social.saved ? "#ef4444" : "rgba(255,255,255,0.3)"}`,
        background: social.saved ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.1)",
        color: social.saved ? "#fca5a5" : "rgba(255,255,255,0.85)",
        fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
      }}>
        <Heart size={15} fill={social.saved ? "#fca5a5" : "none"} />
        {social.saved ? "Guardado" : "Favorito"}
      </button>
      <button onClick={onContact} style={{
        display: "flex", alignItems: "center", gap: "0.4rem",
        padding: "0.55rem 1.25rem", borderRadius: "10px", border: "none",
        background: "linear-gradient(135deg,#f97316,#ea580c)", color: "#fff",
        fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
        boxShadow: "0 2px 8px rgba(249,115,22,0.35)",
      }}>
        <MessageCircle size={15} /> Contactar
      </button>
    </div>
  );
}

// ─── Página Principal ─────────────────────────────────────────────────────────
export default function NegocioPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const bizIdParam = params?.id as string | undefined;

  const [business, setBusiness]               = useState<Business>(negocioVacio);
  const [editing, setEditing]                 = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [token, setToken]                     = useState<string | null | undefined>(undefined);
  const [loading, setLoading]                 = useState(true);
  const [saving, setSaving]                   = useState(false);
  const [selectedFile, setSelectedFile]       = useState<File | null>(null);
  const [logoPreview, setLogoPreview]         = useState<string | null>(null);
  const [isOwner, setIsOwner]                 = useState(false);
  const [products, setProducts]               = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [modalOpen, setModalOpen]             = useState(false);
  const [editTarget, setEditTarget]           = useState<Product | null>(null);
  const [productSaving, setProductSaving]     = useState(false);
  const [locationError, setLocationError]     = useState("");

  // ── Ubicación del negocio en edición ─────────────────────────────────────
  const [bizLocation, setBizLocation] = useState<{
    lat: number; lng: number; address: string;
  } | null>(null);

  // ── Ubicación del usuario (hook compartido comprador/vendedor) ────────────
  const {
    coords: userCoords,
    city: userCity,
    requestLocation,
  } = useUserLocation({
    lat: (user as any)?.lat,
    lng: (user as any)?.lng,
    locationEnabled: (user as any)?.locationEnabled,
  });

  // ── Modal de permiso de ubicación ─────────────────────────────────────────
  const [showLocationModal, setShowLocationModal] = useState(false);

  const [social, setSocial] = useState<SocialStatus>({
    following: false, saved: false, myRating: 0,
    followersCount: 0, rating: 0, totalRatings: 0,
  });
  const [unreadChats, setUnreadChats]     = useState(0);
  const [latestConvId, setLatestConvId]   = useState<string | null>(null);

  // ── Token ──
  useEffect(() => {
    setToken(localStorage.getItem("marketplace_token"));
    // Si el user no tiene coords guardadas, intentar obtenerlas silenciosamente
    if (!(user as any)?.lat) {
      requestLocation().catch(() => {});
    }
  }, []);

  // ── Fetch negocio ──
  useEffect(() => {
    if (token === undefined) return;
    if (!bizIdParam && !token) return;
    const fetchBusiness = async () => {
      try {
        if (bizIdParam) {
          const res = await fetch(`${API}/business/${bizIdParam}`);
          if (res.ok) {
            const data = await res.json();
            setBusiness(data);
            setSelectedCategories(data.categories || []);
            const userId = (user as any)?._id || (user as any)?.id;
            setIsOwner(data.owner === userId || data.owner?._id === userId);
            // Cargar ubicación existente
            if (data.location?.coordinates?.length) {
              setBizLocation({
                lat: data.location.coordinates[1],
                lng: data.location.coordinates[0],
                address: data.address || "",
              });
            }
          }
        } else {
          setIsOwner(true);
          const res = await fetch(`${API}/business/my-business`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = await res.json();
            setBusiness(data);
            setSelectedCategories(data.categories || []);
            if (data.location?.coordinates?.length) {
              setBizLocation({
                lat: data.location.coordinates[1],
                lng: data.location.coordinates[0],
                address: data.address || "",
              });
            }
          } else if (res.status === 404) {
            setBusiness(negocioVacio);
            setSelectedCategories([]);
            setEditing(true);
          }
        }
      } catch (e) {
        console.error("Error cargando negocio:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchBusiness();
  }, [token, bizIdParam, user]);

  // ── Fetch social ──
  useEffect(() => {
    if (!bizIdParam || !token) return;
    fetch(`${API}/business/${bizIdParam}/social`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (data) setSocial(data); })
      .catch(console.error);
  }, [bizIdParam, token]);

  // ── Fetch productos ──
  useEffect(() => {
    if (token === undefined) return;
    if (!bizIdParam && !token) return;
    const fetchProducts = async () => {
      try {
        setProductsLoading(true);
        if (bizIdParam) {
          const res = await fetch(`${API}/products?businessId=${bizIdParam}&limit=20`);
          const data = await res.json();
          setProducts(data.products || []);
        } else {
          setProducts(await getMyProducts());
        }
      } catch {
        setProducts([]);
      } finally {
        setProductsLoading(false);
      }
    };
    fetchProducts();
  }, [token, bizIdParam]);

  // ── Polling chats ──
  useEffect(() => {
    if (!token || !isOwner) return;
    const checkChats = async () => {
      try {
        const res = await fetch(`${API}/chat/conversations`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data: any[] = await res.json();
        const unread = data.filter((c: any) => (c.unreadCount ?? c.unread ?? 0) > 0);
        setUnreadChats(unread.length);
        if (unread.length > 0) setLatestConvId(unread[0]._id);
      } catch {}
    };
    checkChats();
    const interval = setInterval(checkChats, 15000);
    return () => clearInterval(interval);
  }, [token, isOwner]);

  // ── Activar edición con verificación de ubicación ──
  const handleStartEditing = () => {
    // Si no tiene coords del browser todavía, pedir permiso
    if (!userCoords && !bizLocation) {
      setShowLocationModal(true);
    } else {
      setEditing(true);
    }
  };

  const handleLocationGranted = async (coords: { lat: number; lng: number }) => {
    setShowLocationModal(false);
    setEditing(true);
    // Las coords ya fueron guardadas por el hook vía LocationPermissionModal
  };

  // ── Logo ──
  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  // ── Guardar ──
  const handleSave = async () => {
    if (!token) return;
    setLocationError("");

    if (!business.phone.trim()) {
      showToast("error", "El número de celular es obligatorio.");
      return;
    }

    // Validar ubicación (obligatoria)
    if (!bizLocation || !bizLocation.lat || !bizLocation.lng) {
      setLocationError("La ubicación del negocio es obligatoria. Ingresá y seleccioná una dirección.");
      return;
    }

    try {
      setSaving(true);
      const esNuevo = !business._id;
      const fd = new FormData();
      fd.append("name", business.name);
      fd.append("description", business.description);
      fd.append("city", business.city);
      fd.append("phone", business.phone.trim());
      fd.append("categories", JSON.stringify(selectedCategories));
      fd.append("lat", bizLocation.lat.toString());
      fd.append("lng", bizLocation.lng.toString());
      fd.append("address", bizLocation.address);
      if (selectedFile) fd.append("logo", selectedFile);

      const res = await fetch(`${API}/business`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Error guardando");

      setBusiness(data);
      setSelectedCategories(data.categories || []);
      setEditing(false);
      setSelectedFile(null);
      setLogoPreview(null);
      showToast("success", esNuevo ? "¡Negocio creado con éxito!" : "¡Negocio actualizado!");
    } catch (error: any) {
      showToast("error", error.message || "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setSelectedFile(null);
    setLogoPreview(null);
    setLocationError("");
    setSelectedCategories(business.categories || []);
    // Restaurar ubicación desde el negocio guardado
    if (business.location?.coordinates?.length) {
      setBizLocation({
        lat: business.location.coordinates[1],
        lng: business.location.coordinates[0],
        address: business.address || "",
      });
    }
  };

  const requireAuth = async () => {
    const Swal = (await import("sweetalert2")).default;
    Swal.fire({ icon: "info", title: "Iniciá sesión", text: "Necesitás una cuenta para hacer esto.", timer: 2000, showConfirmButton: false });
  };

  const handleFollow = async () => {
    if (!token) { requireAuth(); return; }
    const isFollowing = social.following;
    const res = await fetch(`${API}/business/${bizIdParam}/${isFollowing ? "unfollow" : "follow"}`, {
      method: "POST", headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setSocial(prev => ({ ...prev, following: !isFollowing, followersCount: data.followersCount }));
      showToast("success", !isFollowing ? `Siguiendo a ${business.name}` : "Dejaste de seguir");
    }
  };

  const handleLike = async () => {
    if (!token) { requireAuth(); return; }
    const isSaved = social.saved;
    const res = await fetch(`${API}/business/${bizIdParam}/${isSaved ? "unfavorite" : "favorite"}`, {
      method: "POST", headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setSocial(prev => ({ ...prev, saved: !isSaved }));
      showToast("success", !isSaved ? "Guardado en favoritos" : "Quitado de favoritos");
    }
  };

  const handleRate = async (rating: number) => {
    if (!token) { requireAuth(); return; }
    const res = await fetch(`${API}/business/${bizIdParam}/rate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
    if (res.ok) {
      const data = await res.json();
      setSocial(prev => ({ ...prev, myRating: rating, rating: data.rating, totalRatings: data.totalRatings }));
      showToast("success", `Votaste con ${rating} estrellas`);
    }
  };

  const handleContact = async () => {
    if (!token) { requireAuth(); return; }
    try {
      const convRes = await fetch(`${API}/chat/start`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId: typeof business?.owner === "object"
            ? (business.owner as any)?._id
            : business?.owner,
        }),
      });
      if (!convRes.ok) throw new Error();
      const conv = await convRes.json();
      router.push(`/chatpage?conversationId=${conv._id}`);
    } catch {
      showToast("error", "No se pudo abrir el chat. Intentá de nuevo.");
    }
  };

  const openCreate = () => { setEditTarget(null); setModalOpen(true); };
  const openEdit   = (p: Product) => { setEditTarget(p); setModalOpen(true); };

  const handleProductSubmit = async (formData: FormData) => {
    try {
      setProductSaving(true);
      if (editTarget) {
        const updated = await updateProduct(editTarget._id, formData);
        setProducts(prev => prev.map(p => (p._id === updated._id ? updated : p)));
      } else {
        const created = await createProduct(formData);
        setProducts(prev => [created, ...prev]);
      }
      setModalOpen(false);
      showToast("success", editTarget ? "Producto actualizado" : "¡Producto agregado!");
    } catch (e: any) {
      showToast("error", e.message || "Error al guardar");
    } finally {
      setProductSaving(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    const Swal = (await import("sweetalert2")).default;
    const { isConfirmed } = await Swal.fire({
      title: "¿Eliminar producto?",
      text: `"${p.name}" será eliminado permanentemente.`,
      icon: "warning", showCancelButton: true,
      confirmButtonText: "Eliminar", cancelButtonText: "Cancelar",
      confirmButtonColor: "#ef4444",
    });
    if (!isConfirmed) return;
    try {
      await deleteProduct(p._id);
      setProducts(prev => prev.filter(x => x._id !== p._id));
      showToast("success", "Producto eliminado");
    } catch (e: any) {
      showToast("error", e.message || "Error al eliminar");
    }
  };

  const showToast = async (icon: "success" | "error", title: string) => {
    const Swal = (await import("sweetalert2")).default;
    Swal.fire({ icon, title, timer: 1800, showConfirmButton: false, toast: true, position: "top-end" });
  };

  const getCategoryLabel = (value: string) =>
    CATEGORIES.find(c => c.value === value)?.label ?? value;

  const currentLogo = logoPreview || business.logo || "/assets/offerton.jpg";
  const followersCount = isOwner ? (business.followers?.length ?? 0) : social.followersCount;
  const displayRating  = isOwner ? (business.rating ?? 0) : social.rating;
  const displayTotal   = isOwner ? (business.totalRatings ?? 0) : social.totalRatings;
  const rankInfo       = getRankInfo(displayRating, displayTotal);

  // ¿El negocio tiene ubicación guardada?
  const hasLocation = !!(business.location?.coordinates?.length);

  if (loading) {
    return (
      <MainLayout>
        <div className="negocio-loading-full">
          <div className="negocio-spinner" />
          <p>Cargando negocio...</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      {/* ── Modal de permiso de ubicación ── */}
      <LocationPermissionModal
        open={showLocationModal}
        onAllow={handleLocationGranted}
        businessName={business.name || undefined}
      />

      {/* ── Banner chats no leídos ── */}
      {isOwner && unreadChats > 0 && (
        <div style={{ maxWidth: 960, margin: "1rem auto 0", padding: "0 1.5rem" }}>
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            background: "linear-gradient(135deg,#fff7ed,#ffedd5)",
            border: "1.5px solid #fed7aa", borderRadius: 14,
            padding: "0.85rem 1.25rem", gap: "0.75rem", flexWrap: "wrap",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{
                background: "#f97316", color: "#fff", borderRadius: "50%",
                width: 36, height: 36, display: "flex", alignItems: "center",
                justifyContent: "center", fontSize: "0.85rem", fontWeight: 800,
                flexShrink: 0, boxShadow: "0 2px 8px rgba(249,115,22,0.4)",
              }}>
                {unreadChats}
              </div>
              <div>
                <p style={{ margin: 0, fontWeight: 700, color: "#9a3412", fontSize: "0.93rem" }}>
                  {unreadChats === 1 ? "Tenés 1 mensaje nuevo" : `Tenés ${unreadChats} chats sin leer`}
                </p>
                <p style={{ margin: 0, color: "#c2410c", fontSize: "0.78rem" }}>
                  Clientes esperando tu respuesta
                </p>
              </div>
            </div>
            <button
              onClick={() => router.push(latestConvId ? `/chatpage?conversationId=${latestConvId}` : "/chatpage")}
              style={{
                background: "#f97316", color: "#fff", border: "none", borderRadius: 10,
                padding: "0.5rem 1.2rem", fontWeight: 700, fontSize: "0.85rem", cursor: "pointer",
                display: "flex", alignItems: "center", gap: 6,
                boxShadow: "0 2px 8px rgba(249,115,22,0.35)", whiteSpace: "nowrap",
              }}
            >
              <MessageCircle size={14} /> Ver chat
            </button>
          </div>
        </div>
      )}

      {/* ── Banner: ubicación faltante (owner) ── */}
      {isOwner && !editing && !hasLocation && (
        <div style={{ maxWidth: 960, margin: "1rem auto 0", padding: "0 1.5rem" }}>
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            background: "linear-gradient(135deg,rgba(239,68,68,0.12),rgba(239,68,68,0.06))",
            border: "1.5px solid rgba(239,68,68,0.35)", borderRadius: 14,
            padding: "0.85rem 1.25rem", gap: "0.75rem", flexWrap: "wrap",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Navigation size={22} style={{ color: "#f87171", flexShrink: 0 }} />
              <div>
                <p style={{ margin: 0, fontWeight: 700, color: "#fca5a5", fontSize: "0.9rem" }}>
                  Tu negocio no tiene ubicación
                </p>
                <p style={{ margin: 0, color: "rgba(252,165,165,0.75)", fontSize: "0.78rem" }}>
                  Los compradores no pueden encontrarte por cercanía. Editá tu negocio y agregá una dirección.
                </p>
              </div>
            </div>
            <button
              onClick={handleStartEditing}
              style={{
                background: "#ef4444", color: "#fff", border: "none", borderRadius: 10,
                padding: "0.5rem 1.1rem", fontWeight: 700, fontSize: "0.83rem", cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap",
              }}
            >
              <MapPin size={13} /> Agregar ubicación
            </button>
          </div>
        </div>
      )}

      {/* ── HERO ── */}
      <div className="negocio-hero">
        <div className="negocio-wrapper">

          {/* Avatar */}
          <div className="negocio-avatar-container">
            <img src={currentLogo} alt={business.name} className="negocio-avatar" />
            {editing && isOwner && (
              <label className="avatar-upload" title="Cambiar foto">
                <Camera size={15} />
                <input type="file" accept="image/*" hidden onChange={handleLogoChange} />
              </label>
            )}
          </div>

          {/* Info */}
          <div className="negocio-info">
            {isOwner && !bizIdParam && !business._id && editing && (
              <div style={{
                background: "rgba(249,115,22,0.15)", border: "1.5px dashed rgba(249,115,22,0.5)",
                borderRadius: 12, padding: "0.75rem 1rem", marginBottom: "0.75rem",
                color: "#fdba74", fontSize: "0.85rem", fontWeight: 600,
              }}>
                Bienvenido. Completá los datos de tu negocio y guardá para crearlo.
              </div>
            )}

            {editing && isOwner ? (
              /* ── FORMULARIO ── */
              <div className="negocio-edit-fields">
                <input className="negocio-input" placeholder="Nombre del negocio"
                  value={business.name} onChange={e => setBusiness({ ...business, name: e.target.value })} />
                <textarea className="negocio-textarea" placeholder="Descripción"
                  value={business.description} onChange={e => setBusiness({ ...business, description: e.target.value })} />
                <input className="negocio-input" placeholder="Ciudad"
                  value={business.city} onChange={e => setBusiness({ ...business, city: e.target.value })} />
                <input className="negocio-input" placeholder="Número de celular (ej: +54 9 341 000-0000)"
                  value={business.phone} onChange={e => setBusiness({ ...business, phone: e.target.value })} />
                {!business.phone.trim() && (
                  <p style={{ margin: "0.15rem 0 0", fontSize: "0.75rem", color: "#fca5a5", fontWeight: 600 }}>
                    * Este campo es obligatorio.
                  </p>
                )}

                {/* ── SELECTOR DE UBICACIÓN ── */}
                <LocationPicker
                  value={bizLocation}
                  onChange={(loc: { lat: number; lng: number; address: string }) => { setBizLocation(loc); setLocationError(""); }}
                  userLat={userCoords?.lat}
                  userLng={userCoords?.lng}
                  userCity={userCity}
                  error={locationError}
                />

                <CategorySelector selected={selectedCategories} onChange={setSelectedCategories} />
              </div>
            ) : (
              /* ── VISTA ── */
              <>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <h1 className="negocio-title">{business.name || "Tu Negocio"}</h1>
                  <span style={{
                    background: rankInfo.bg, color: rankInfo.color,
                    fontSize: "0.72rem", fontWeight: 700, padding: "3px 9px", borderRadius: 20,
                    display: "flex", alignItems: "center", gap: 3,
                  }}>
                    <TrendingUp size={10} /> {rankInfo.label}
                  </span>
                </div>

                {business.verified
                  ? <span className="negocio-badge"><CheckCircle size={13} /> Verificado</span>
                  : <span className="negocio-badge unverified">Comercio no verificado</span>
                }
                <CategoryBadges categories={business.categories} />
                <p className="negocio-description">
                  {business.description || "Agrega una descripción de tu negocio."}
                </p>

                <div className="negocio-meta">
                  <span>
                    <MapPin size={13} />
                    {business.address || business.city || "Dirección no definida"}
                  </span>
                  {/* Indicador visual de ubicación confirmada */}
                  {hasLocation && (
                    <span style={{ display: "flex", alignItems: "center", gap: 3, color: "#4ade80", fontSize: "0.78rem", fontWeight: 600 }}>
                      <Navigation size={12} /> Ubicación verificada
                    </span>
                  )}
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Phone size={13} />
                    <a href={`https://wa.me/${(business.phone || "").replace(/\D/g, "")}`}
                      target="_blank" rel="noopener noreferrer"
                      style={{ color: "#4ade80", fontWeight: 600, textDecoration: "none" }}>
                      {business.phone || "Sin teléfono"}
                    </a>
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 600 }}>
                    <Users size={13} />
                    {followersCount} {followersCount === 1 ? "seguidor" : "seguidores"}
                  </span>
                  {isOwner
                    ? <OwnerStars rating={displayRating} total={displayTotal} />
                    : <StarRating current={social.rating} total={social.totalRatings} myRating={social.myRating} onRate={handleRate} />
                  }
                  <span><Package size={13} /> {products.length} productos</span>
                </div>
              </>
            )}
          </div>

          {/* Acciones */}
          <div className="negocio-hero-actions">
            {isOwner ? (
              editing ? (
                <>
                  {business._id && (
                    <button onClick={handleCancelEdit} className="negocio-btn cancel" disabled={saving}>
                      <X size={14} /> Cancelar
                    </button>
                  )}
                  <button onClick={handleSave} className="negocio-btn save" disabled={saving}>
                    <Save size={14} />
                    {saving ? "Guardando..." : business._id ? "Guardar" : "Crear negocio"}
                  </button>
                </>
              ) : (
                <button onClick={handleStartEditing} className="negocio-btn">
                  <Edit size={14} /> Editar negocio
                </button>
              )
            ) : (
              <VisitorPanel business={business} social={social}
                onFollow={handleFollow} onLike={handleLike} onContact={handleContact} />
            )}
          </div>
        </div>
      </div>

      {/* ── PRODUCTOS ── */}
      <div className="negocio-products-section">
        <div className="negocio-products-header">
          <div>
            <h2 className="negocio-products-title"><ShoppingBag size={19} /> Productos publicados</h2>
            <p className="negocio-products-subtitle">
              {products.length} producto{products.length !== 1 ? "s" : ""}
              {isOwner && products.length >= 20 && <span className="negocio-limit-warn"> · Límite alcanzado</span>}
            </p>
          </div>
          {isOwner && (
            <div className="ng-header-actions">
              <button className="ng-btn-manage" onClick={() => router.push("/mis-productos")}>
                <LayoutList size={15} /> Gestionar productos <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>

        {productsLoading ? (
          <div className="negocio-products-loading">
            <div className="negocio-spinner" />
            <p>Cargando productos...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="negocio-products-empty">
            <ShoppingBag size={52} strokeWidth={1} />
            <h3>No hay productos aún</h3>
            <p>{isOwner ? "Publicá tu primer producto y empezá a vender." : "Este negocio aún no tiene productos publicados."}</p>
            {isOwner && (
              <button className="negocio-btn-add" style={{ marginTop: "0.5rem" }} onClick={openCreate}>
                <Plus size={15} /> Agregar producto
              </button>
            )}
          </div>
        ) : (
          <div className="negocio-products-grid">
            {products.map(p => (
              <div key={p._id} className="negocio-product-card">
                <div className="negocio-product-img-wrap">
                  <img
                    src={p.image || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&size=400&background=f97316&color=fff`}
                    alt={p.name} className="negocio-product-img"
                  />
                  <span className="negocio-product-category">{getCategoryLabel(p.category)}</span>
                  {p.discount && p.discount > 0 ? <span className="ng-ribbon">-{p.discount}%</span> : null}
                  {isOwner && (
                    <div className="negocio-product-actions">
                      <button className="negocio-product-action-btn" title="Editar" onClick={() => openEdit(p)}>
                        <Pencil size={13} />
                      </button>
                      <button className="negocio-product-action-btn danger" title="Eliminar" onClick={() => handleDeleteProduct(p)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="negocio-product-info">
                  <h3 className="negocio-product-name">{p.name}</h3>
                  {p.description && (
                    <p className="negocio-product-desc">
                      {p.description.slice(0, 60)}{p.description.length > 60 ? "…" : ""}
                    </p>
                  )}
                  <div className="negocio-product-footer">
                    <ProductPrice price={p.price} discount={p.discount} />
                    <span className={`negocio-product-stock ${(p.stock ?? 0) < 5 ? "low" : "ok"}`}>
                      Stock: {p.stock ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isOwner && (
        <ProductModal
          open={modalOpen} onClose={() => setModalOpen(false)}
          onSubmit={handleProductSubmit} initial={editTarget} loading={productSaving}
        />
      )}
    </MainLayout>
  );
}