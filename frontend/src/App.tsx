import { useState, useEffect, useRef, Suspense } from 'react'
import { lazyPage, PageErrorBoundary, rememberActiveTab, restoreTabAfterUpdate } from './lazyPage'
import { AlertTriangle, LogOut, LayoutDashboard, Settings, FileUp, FileText, Lock, Mail, Grid, Menu, X, TrendingUp, Percent, Layers, HandCoins, BellRing, ChevronDown, Boxes, ShoppingCart, Bell, ClipboardList, Star, Loader2, Search } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Dashboard from './components/Dashboard'
import NotificationCenterModal from './components/NotificationCenterModal'

// Lazy-loaded heavy modules for instant first load & optimal memory
const ValidationRoom = lazyPage(() => import('./components/ValidationRoom'))
const PriceListManager = lazyPage(() => import('./components/PriceListManager'))
const ManualUpload = lazyPage(() => import('./components/ManualUpload'))
const PriceSearch = lazyPage(() => import('./components/PriceSearch'))
const FattureList = lazyPage(() => import('./components/FattureList'))
const SettingsPage = lazyPage(() => import('./components/SettingsPage'))
const SkuManager = lazyPage(() => import('./components/SkuManager'))
const ProductConsumptionReport = lazyPage(() => import('./components/ProductConsumptionReport'))
const SmartPriceSheet = lazyPage(() => import('./components/SmartPriceSheet'))
const TopProductsPriceList = lazyPage(() => import('./components/TopProductsPriceList'))
const PriceTrendAnalyzer = lazyPage(() => import('./components/PriceTrendAnalyzer'))
const ExcludedProducts = lazyPage(() => import('./components/ExcludedProducts'))
const CommercialAgreements = lazyPage(() => import('./components/CommercialAgreements'))
const ProductIdentityManager = lazyPage(() => import('./components/ProductIdentityManager'))
const CategorySupplierManager = lazyPage(() => import('./components/CategorySupplierManager'))
const OrderReconciliations = lazyPage(() => import('./components/OrderReconciliations'))
const DisputeManagement = lazyPage(() => import('./components/DisputeManagement'))
const OperationalAlerts = lazyPage(() => import('./components/OperationalAlerts'))
const ClientOnboarding = lazyPage(() => import('./components/ClientOnboarding'))
const SectorOrderBuilder = lazyPage(() => import('./components/SectorOrderBuilder'))
const SimpleOrderFlow = lazyPage(() => import('./components/SimpleOrderFlow'))
const OrderRegistry = lazyPage(() => import('./components/OrderRegistry'))
const GoodsReceipt = lazyPage(() => import('./components/GoodsReceipt'))
const ProductReviewPage = lazyPage(() => import('./components/ProductReviewPage'))
const GodModeControlRoom = lazyPage(() => import('./components/GodModeControlRoom'))
const UnlistedProductsResolver = lazyPage(() => import('./components/UnlistedProductsResolver'))
const SupplierPriceForms = lazyPage(() => import('./components/SupplierPriceForms'))
const SupplierPricePublicForm = lazyPage(() => import('./components/SupplierPricePublicForm'))
const SupplierOpenPriceList = lazyPage(() => import('./components/SupplierOpenPriceList'))
const PriceListChanges = lazyPage(() => import('./components/PriceListChanges'))
import { API_BASE, fetchWithAuth, getHeaders, logoutSession, refreshAuthSession, storeSession } from './api'

type UserProfile = {
  id: number
  email: string
  nome_completo?: string | null
  ruolo: 'admin' | 'manager'
  ruolo_dettagliato?: string | null
  settore_abilitato?: string | null
  location_id?: number | null
  tenant_id?: number | null
}

type NavItem = {
  id: string
  label: string
  icon: LucideIcon
  adminOnly?: boolean
  // A menu entry grouping several pages, shown as tabs on top of the page.
  members?: { id: string; label: string; adminOnly?: boolean }[]
}

type NavSection = {
  id: string
  label: string
  items: NavItem[]
}

const NAV_SECTIONS: NavSection[] = [
  {
    id: 'operations',
    label: 'Operatività',
    items: [
      { id: 'upload', label: 'Carica fatture', icon: FileUp, adminOnly: true },
      { id: 'unlistedproducts', label: 'Prodotti fuori listino', icon: Layers, adminOnly: true },
      { id: 'fatture', label: 'Registro fatture', icon: FileText },
      { id: 'validation', label: 'Anomalie da validare', icon: AlertTriangle, adminOnly: true },
      { id: 'disputes', label: 'Contestazioni', icon: HandCoins, adminOnly: true },
      // 'reconciliations' is hidden: it needs the LiquidStock integration, not connected yet.
    ],
  },
  {
    id: 'purchasing',
    label: 'Acquisti',
    items: [
      { id: 'sectororders', label: 'Sviluppo ordini settore', icon: ShoppingCart },
      // 'goodsreceipt' (Ricezione merci) is archived: hidden from the menu, page code kept.
      { id: 'orderregistry', label: 'Registro ordini', icon: ClipboardList },
      { id: 'productreviews', label: 'Recensioni prodotti', icon: Star },
      { id: 'supplierforms', label: 'Moduli fornitori', icon: ClipboardList, adminOnly: true },
      { id: 'pricechanges', label: 'Variazioni listini', icon: TrendingUp, adminOnly: true },
    ],
  },
  {
    id: 'analytics',
    label: 'Prezzi e analisi',
    items: [
      { id: 'pricesearch', label: 'Cerca prezzi', icon: Search },
      { id: 'crosssupplier', label: 'Listino Smart', icon: Grid },
      // 'listini' (Listini master) is archived: hidden from the menu, page code kept.
      { id: 'accordicommerciali', label: 'Accordi commerciali', icon: Percent, adminOnly: true },
      { id: 'priceanalysis', label: 'Analisi prezzi', icon: TrendingUp, members: [
        { id: 'priceanalysis', label: 'Oscillazioni prezzi' },
        { id: 'topproducts', label: 'Top prodotti', adminOnly: true },
        { id: 'productconsumption', label: 'Consumi per prodotto', adminOnly: true },
      ] },
    ],
  },
  {
    id: 'catalog',
    label: 'Catalogo',
    items: [
      { id: 'productidentity', label: 'Prodotti', icon: Layers, adminOnly: true, members: [
        { id: 'productidentity', label: 'Prodotti e alias', adminOnly: true },
        { id: 'skumanager', label: 'Gestione SKU', adminOnly: true },
        { id: 'excludedproducts', label: 'Prodotti esclusi', adminOnly: true },
      ] },
      { id: 'categories', label: 'Categorie e fornitori', icon: Boxes, adminOnly: true },
    ],
  },
  {
    id: 'administration',
    label: 'Amministrazione',
    items: [
      { id: 'monitor', label: 'Monitor operativo', icon: BellRing, adminOnly: true },
      { id: 'settings', label: 'Impostazioni', icon: Settings, adminOnly: true, members: [
        { id: 'settings', label: 'Generali', adminOnly: true },
        { id: 'onboarding', label: 'Configurazione sede', adminOnly: true },
      ] },
    ],
  },
]

const navItemIncludes = (item: NavItem, tab: string) =>
  item.id === tab || Boolean(item.members?.some(member => member.id === tab))
const hubForTab = (tab: string) =>
  NAV_SECTIONS.flatMap(section => section.items).find(item => item.members && navItemIncludes(item, tab))

export function isItemPermitted(item: NavItem, profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (profile.ruolo === 'admin') return true;
  if (item.members) {
    return item.members.some(member => isItemPermitted({ ...member, icon: item.icon }, profile));
  }

  const det = profile.ruolo_dettagliato || 'manager_sede';
  if (det.startsWith('responsabile_')) {
    return (
      item.id === 'sectororders' ||
      item.id === 'orderregistry' ||
      item.id === 'goodsreceipt' ||
      item.id === 'productreviews' ||
      item.id === 'fatture' ||
      item.id === 'crosssupplier' ||
      item.id === 'pricesearch' ||
      item.id === 'priceanalysis'
    );
  }

  // Manager di sede vedono le funzioni operative non adminOnly
  return !item.adminOnly;
}

export default function App() {
  const [isGodMode, setIsGodMode] = useState(() => {
    return window.location.pathname === '/god' || window.location.hash === '#god' || window.location.search.includes('page=god') || window.location.search.includes('god=1');
  });

  const [activeTab, setActiveTab] = useState(() => restoreTabAfterUpdate() ?? 'dashboard')
  // Invoice to show when the Registro fatture is opened from Analisi prezzi or Cerca prezzi.
  const [invoiceFocus, setInvoiceFocus] = useState<{ id: number; numero: string } | null>(null)
  useEffect(() => {
    if (activeTab !== 'fatture') setInvoiceFocus(null)
  }, [activeTab])
  const [isAuth, setIsAuth] = useState(false)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    operations: true,
    purchasing: true,
    analytics: true,
    catalog: false,
    administration: false,
  })

  useEffect(() => {
    const handleUrlChange = () => {
      setIsGodMode(
        window.location.pathname === '/god' || 
        window.location.hash === '#god' || 
        window.location.search.includes('page=god') || 
        window.location.search.includes('god=1')
      );
    };
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);

  // Notification center & order redirect state
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [pendingFeedbacksCount, setPendingFeedbacksCount] = useState(0);
  const [recentOrdersCount, setRecentOrdersCount] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [unlistedProductsCount, setUnlistedProductsCount] = useState(0);
  const [priceChangesCount, setPriceChangesCount] = useState(0);
  const [pendingSupplierResponsesCount, setPendingSupplierResponsesCount] = useState(0);

  // White-Label & Company Branding
  const [companySettings, setCompanySettings] = useState<{
    company_name: string;
    app_subtitle?: string | null;
    primary_color?: string;
    support_email?: string | null;
    currency_symbol?: string;
  }>({
    company_name: 'PRICE SENTINEL',
    app_subtitle: 'Audit & Purchasing Platform',
    primary_color: '#3b82f6',
    currency_symbol: '€',
  });

  const isSettingsTab = activeTab === 'settings';
  useEffect(() => {
    fetch(`${API_BASE}/settings/company/`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d && d.company_name) setCompanySettings(d);
      })
      .catch(() => {});
  // Branding is near-static: load once, and again when entering/leaving Settings (where it can be saved).
  }, [isSettingsTab]);

  // The polling interval is created once; read the latest profile through a ref so admin counters work.
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const loadNotificationStats = async () => {
    if (document.hidden) return;
    try {
      const isAdm = profileRef.current?.ruolo === 'admin';
      const promises: Promise<Response>[] = [
        fetch(`${API_BASE}/ordini/notifications/feed?limit=10`, { headers: getHeaders() })
      ];

      if (isAdm) {
        promises.push(
          fetch(`${API_BASE}/feedbacks/pending-count`, { headers: getHeaders() }),
          fetch(`${API_BASE}/product-identity/match-candidates/work-queue/count`, { headers: getHeaders() }),
          fetch(`${API_BASE}/supplier-price-forms/notifications/pending`, { headers: getHeaders() }),
          fetch(`${API_BASE}/supplier-price-links/overview/count`, { headers: getHeaders() })
        );
      }

      const results = await Promise.all(promises);
      const ordRes = results[0];
      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setRecentOrdersCount(ordData.count || 0);
      }

      if (isAdm && results.length >= 4) {
        const feedRes = results[1];
        const unlistedRes = results[2];
        const supplierFormsRes = results[3];

        if (feedRes.ok) {
          const feedData = await feedRes.json();
          setPendingFeedbacksCount(feedData.pending_count ?? feedData.count ?? 0);
        }
        if (unlistedRes.ok) {
          const unlistedData = await unlistedRes.json();
          setUnlistedProductsCount(unlistedData.pending_count || 0);
        }
        if (supplierFormsRes.ok) {
          const supplierFormsData = await supplierFormsRes.json();
          setPendingSupplierResponsesCount(supplierFormsData.pending_count || 0);
        }
        const priceChangesRes = results[4];
        if (priceChangesRes?.ok) {
          const priceChangesData = await priceChangesRes.json();
          setPriceChangesCount(priceChangesData.pending_count || 0);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isAuth) {
      loadNotificationStats();
      const interval = setInterval(loadNotificationStats, 60000);
      const onVisible = () => { if (!document.hidden) loadNotificationStats(); };
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }
  // Authentication changes are the only intended polling lifecycle trigger.
  }, [isAuth]);

  // Refresh counters once the profile (and therefore the admin role) is known.
  useEffect(() => {
    if (isAuth && profile?.ruolo) loadNotificationStats();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.ruolo]);

  // Login form states
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)
  const [loggingIn, setLoggingIn] = useState(false)

  useEffect(() => {
    rememberActiveTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    // Listen for unauthorized 401 events from fetchWithAuth
    const handleUnauthorized = () => {
      setIsAuth(false);
      setProfile(null);
    };
    window.addEventListener('unauthorized', handleUnauthorized);
    return () => window.removeEventListener('unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (!isAuth) return;

    const renewIfNeeded = () => {
      void refreshAuthSession();
    };
    const interval = window.setInterval(renewIfNeeded, 5 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') renewIfNeeded();
    };

    window.addEventListener('focus', renewIfNeeded);
    document.addEventListener('visibilitychange', onVisibility);
    renewIfNeeded();

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', renewIfNeeded);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuth]);

  useEffect(() => {
    if (!isAuth) return

    let cancelled = false
    fetchWithAuth('/auth/me')
      .then(data => {
        if (!cancelled) {
          const prof = data as UserProfile;
          setProfile(prof);
          if (prof.ruolo_dettagliato && prof.ruolo_dettagliato.startsWith('responsabile_')) {
            setActiveTab('sectororders');
            setOpenSections({
              operations: true,
              purchasing: true,
              analytics: true,
              catalog: false,
              administration: false
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })

    return () => {
      cancelled = true
    }
  }, [isAuth])

  useEffect(() => {
    if (profile) {
      const isAdm = profile.ruolo === 'admin';
      const det = profile.ruolo_dettagliato || 'manager_sede';
      if (det.startsWith('responsabile_')) {
        if (activeTab !== 'sectororders' && activeTab !== 'orderregistry' && activeTab !== 'crosssupplier' && activeTab !== 'pricesearch' && activeTab !== 'fatture' && activeTab !== 'priceanalysis') {
          setActiveTab('sectororders');
        }
      } else if (!isAdm && (activeTab === 'dashboard' || activeTab === 'settings' || activeTab === 'listini' || activeTab === 'onboarding')) {
        setActiveTab('validation');
      }
    }
  }, [activeTab, profile]);

  useEffect(() => {
    const activeSection = NAV_SECTIONS.find(section =>
      section.items.some(item => navItemIncludes(item, activeTab)),
    )
    if (activeSection) {
      setOpenSections(current => ({ ...current, [activeSection.id]: true }))
    }
  }, [activeTab])

  useEffect(() => {
    async function autoLogin() {
      const devEmail = (import.meta as any).env?.VITE_DEV_EMAIL;
      const devPassword = (import.meta as any).env?.VITE_DEV_PASSWORD;

      if ((import.meta as any).env?.DEV && devEmail && devPassword) {
        try {
          const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email: devEmail, password: devPassword })
          });
          if (res.ok) {
            const data = await res.json();
            storeSession(data);
            setIsAuth(true);
            setProfile({
              id: 1,
              email: devEmail,
              nome_completo: data.nome_completo,
              ruolo: data.ruolo,
              ruolo_dettagliato: data.ruolo_dettagliato,
              settore_abilitato: data.settore_abilitato,
              location_id: data.location_id
            });
            return;
          }
        } catch {
          // fallback to manual token check
        }
      }

      const token = localStorage.getItem('token')
      if (token) {
        setIsAuth(true)
      }
    }
    autoLogin()
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError(null)
    setLoggingIn(true)

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        // FastAPI returns validation issues as an array, not a string.
        // Coercing that array to an Error previously displayed "[object Object]".
        const detail: unknown = errorData?.detail
        let message = 'Credenziali non valide'
        if (typeof detail === 'string') {
          message = detail
        } else if (Array.isArray(detail)) {
          const issues = detail
            .map((issue: unknown) => {
              if (typeof issue === 'object' && issue !== null && 'msg' in issue && typeof issue.msg === 'string') {
                return issue.msg
              }
              return null
            })
            .filter((issue): issue is string => typeof issue === 'string')
          message = issues.join('; ') || 'Dati di accesso non validi'
        } else if (res.status === 422) {
          message = 'Controlla che email e password siano validi'
        }
        throw new Error(message)
      }

      const data = await res.json()
      storeSession(data)
      setIsAuth(true)
      const userProf: UserProfile = {
        id: data.id || 0,
        email: email,
        nome_completo: data.nome_completo,
        ruolo: data.ruolo,
        ruolo_dettagliato: data.ruolo_dettagliato,
        settore_abilitato: data.settore_abilitato,
        location_id: data.location_id
      };
      setProfile(userProf);

      if (data.ruolo_dettagliato && data.ruolo_dettagliato.startsWith('responsabile_')) {
        setActiveTab('sectororders');
        setOpenSections({
          operations: true,
          purchasing: true,
          analytics: true,
          catalog: false,
          administration: false
        });
      } else {
        setActiveTab(data.ruolo === 'admin' ? 'dashboard' : 'validation');
      }
    } catch (err: any) {
      setLoginError(err.message || 'Errore durante l\'accesso')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleLogout = async () => {
    await logoutSession();
    window.location.reload();
  };

  const getRoleLabel = () => {
    if (!profile) return 'Operatore';
    if (profile.ruolo === 'admin') return '👑 Amministratore';
    if (profile.ruolo_dettagliato === 'responsabile_beverage') return '🍹 Resp. Beverage';
    if (profile.ruolo_dettagliato === 'responsabile_materiali') return '📦 Resp. Materiali';
    if (profile.ruolo_dettagliato === 'responsabile_food') return '🍽️ Resp. Food';
    if (profile.ruolo_dettagliato === 'manager_sede') return '🏢 Store Manager';
    return '👤 Operatore';
  };

  const renderContent = () => {
    const supplierFormMatch = window.location.pathname.match(/^\/fornitore\/listino\/([^/]+)\/?$/);
    if (supplierFormMatch) return <SupplierPricePublicForm token={decodeURIComponent(supplierFormMatch[1])} />;
    const openPriceListMatch = window.location.pathname.match(/^\/fornitore\/prezzi\/([^/]+)\/?$/);
    if (openPriceListMatch) return <SupplierOpenPriceList token={decodeURIComponent(openPriceListMatch[1])} />;
    if (isGodMode || activeTab === 'god') {
      return (
        <GodModeControlRoom
          onExit={() => {
            setIsGodMode(false);
            setActiveTab('dashboard');
            if (window.location.hash === '#god') {
              window.location.hash = '';
            }
            if (window.location.pathname === '/god') {
              window.history.pushState({}, '', '/');
            }
          }}
        />
      );
    }

    if (!isAuth) {
      return (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          background: 'var(--bg-app)',
          padding: '20px',
          width: '100vw',
          position: 'fixed',
          top: 0,
          left: 0,
          zIndex: 9999
        }}>
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: '420px',
            padding: '40px',
            display: 'flex',
            boxSizing: 'border-box',
            flexDirection: 'column',
            gap: '24px',
            boxShadow: 'var(--shadow-pop)',
            border: '1px solid var(--line)'
          }}>
            <div style={{ textAlign: 'center' }}>
              <img src="/logo.svg" alt="" width={64} height={64} style={{ display: 'inline-block', marginBottom: '16px' }} />
              <h2 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '8px', letterSpacing: '-0.03em' }}>{companySettings.company_name}</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{companySettings.app_subtitle || 'Accedi con le tue credenziali operatore'}</p>
            </div>

            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {loginError && (
                <div style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--crit-bg)',
                  color: 'var(--crit)',
                  border: '1px solid var(--crit-border)',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <AlertTriangle size={16} />
                  {loginError}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Email</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                  <input
                    type="email"
                    required
                    placeholder="email@pricesentinel.it"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '12px 12px 12px 38px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      fontSize: '0.9rem',
                      transition: 'var(--transition-smooth)'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '12px 12px 12px 38px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      fontSize: '0.9rem',
                      transition: 'var(--transition-smooth)'
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={loggingIn}
                style={{
                  width: '100%',
                  padding: '14px',
                  fontSize: '0.95rem',
                  justifyContent: 'center',
                  marginTop: '10px'
                }}
              >
                {loggingIn ? 'Accesso in corso...' : 'Accedi'}
              </button>
            </form>
          </div>
        </div>
      );
    }

    if (!profile) {
      return <div style={{ color: 'var(--text-secondary)', padding: '24px' }}>Caricamento profilo…</div>
    }
    
    switch (activeTab) {
      case 'dashboard': return <Dashboard />;
      case 'upload': return <ManualUpload isAdmin={profile.ruolo === 'admin'} onNavigate={setActiveTab} />;
      case 'unlistedproducts': return <UnlistedProductsResolver onNavigate={setActiveTab} />;
      case 'fatture': return <FattureList key={invoiceFocus?.id ?? 'all'} focus={invoiceFocus} />;
      case 'pricesearch': return <PriceSearch onOpenInvoice={(id, numero) => { setInvoiceFocus({ id, numero }); setActiveTab('fatture'); }} />;
      case 'validation': return <ValidationRoom />;
      case 'listini': return <PriceListManager />;
      case 'supplierforms': return <SupplierPriceForms />;
      case 'pricechanges': return <PriceListChanges />;
      case 'topproducts': return <TopProductsPriceList />;
      case 'crosssupplier': return <SmartPriceSheet isAdmin={profile.ruolo === 'admin'} />;
      case 'productconsumption': return <ProductConsumptionReport />;
      case 'priceanalysis': return <PriceTrendAnalyzer onOpenInvoice={(id, numero) => { setInvoiceFocus({ id, numero }); setActiveTab('fatture'); }} />;
      case 'sectororders': return <SectorOrderBuilder userProfile={profile} />;
      case 'goodsreceipt': return <GoodsReceipt userProfile={profile} />;
      case 'orderregistry': return (
        <OrderRegistry
          isAdmin={profile.ruolo === 'admin'}
          selectedOrderId={selectedOrderId}
          onOrderClose={() => setSelectedOrderId(null)}
        />
      );
      case 'productreviews': return <ProductReviewPage userProfile={profile} />;
      case 'ordini': return <SectorOrderBuilder userProfile={profile} />;
      case 'skumanager': return <SkuManager />;
      case 'categories': return <CategorySupplierManager />;
      case 'productidentity': return <ProductIdentityManager />;
      case 'reconciliations': return <OrderReconciliations isAdmin={profile?.ruolo === 'admin'} />;
      case 'disputes': return <DisputeManagement />;
      case 'monitor': return <OperationalAlerts />;
      case 'onboarding': return <ClientOnboarding />;
      case 'excludedproducts': return <ExcludedProducts />;
      case 'accordicommerciali': return <CommercialAgreements />;
      case 'settings': return <SettingsPage />;
      default: return <Dashboard />;
    }
  }

  // Tabs for menu entries that group several pages (e.g. Analisi prezzi).
  const renderHubTabs = () => {
    if (!profile) return null
    const hub = hubForTab(activeTab)
    const members = (hub?.members || []).filter(member => isItemPermitted({ ...member, icon: hub!.icon }, profile))
    if (members.length < 2) return null
    return (
      <div role="tablist" aria-label={hub!.label} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {members.map(member => (
          <button
            key={member.id}
            type="button"
            role="tab"
            aria-selected={activeTab === member.id}
            className={`btn ${activeTab === member.id ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab(member.id)}
          >
            {member.label}
          </button>
        ))}
      </div>
    )
  }

  const getAccountDisplayName = () => {
    if (profile?.tenant_id === 2 || profile?.nome_completo?.toLowerCase().includes('bar la sosta') || profile?.email?.toLowerCase().includes('bar.it')) {
      return 'Bar la sosta';
    }
    if (profile?.nome_completo && !profile.nome_completo.toLowerCase().includes('amministratore principale')) {
      return profile.nome_completo.replace(/^Admin\s+/i, '');
    }
    return companySettings.company_name || 'Aura Network';
  };

  const accountName = getAccountDisplayName();

  const getHeaderInfo = () => {
    switch (activeTab) {
      case 'dashboard': return { title: `Panoramica - ${accountName}`, sub: `Indicatori economici e operativi di ${accountName}` };
      case 'upload': return { title: 'Carica Fatture', sub: 'Ingestione manuale file XML e archivi ZIP' };
      case 'unlistedproducts': return { title: 'Prodotti Fuori Listino', sub: 'Inserimento a listino e mappatura alias per voci non riconosciute' };
      case 'fatture': return { title: 'Registro Fatture', sub: 'Visualizza, filtra e gestisci tutte le fatture' };
      case 'validation': return { title: 'Anomalie da validare', sub: 'Controllo anomalie e gestione rincari' };
      case 'listini': return { title: 'Gestione Listini Master', sub: 'Importazione e versioning prezzi concordati' };
      case 'supplierforms': return { title: 'Moduli fornitori', sub: 'Raccogli conferme e proposte senza modificare il listino ufficiale' };
      case 'pricechanges': return { title: 'Variazioni listini', sub: 'Cosa cambiano i fornitori dal link fisso, e chi va sollecitato' };
      case 'topproducts': return { title: 'Top prodotti', sub: 'Analizza prezzi e volumi dei prodotti più acquistati' };
      case 'crosssupplier': return { title: 'Listino Smart', sub: 'Prezzi, qualità fornitori e regole di acquisto in un’unica matrice' };
      case 'productconsumption': return { title: 'Analisi Consumi per Prodotto', sub: 'Rapporto di consumo aggregato e andamento storico dei volumi di acquisto' };
      case 'priceanalysis': return { title: 'Analisi Oscillazioni Prezzi', sub: 'Confronta l\'andamento storico e le oscillazioni dei prezzi di acquisto' };
      case 'sectororders': return { title: 'Sviluppo Ordini Settore', sub: 'Compilazione fabbisogno per responsabili, assegnazione fornitori e invio WhatsApp' };
      case 'goodsreceipt': return { title: 'Ricezione & Scarico Merci', sub: 'Controllo quantitativo merci consegnate vs ordinate e segnalazione difformità' };
      case 'orderregistry': return { title: 'Registro Ordini', sub: 'Storico e consultazione ordini d\'acquisto, articoli e comunicazioni WhatsApp' };
      case 'productreviews': return { title: 'Recensioni & Qualità Prodotti', sub: 'Valutazione gradimento, resa qualitativa e segnalazioni per esclusione' };
      case 'ordini': return { title: 'Sviluppo Ordini Settore', sub: 'Compilazione fabbisogno per responsabili, assegnazione fornitori e invio WhatsApp' };
      case 'skumanager': return { title: 'Gestione SKU', sub: 'Organizza e rinomina gli SKU interni del catalogo' };
      case 'categories': return { title: 'Categorie & Fornitori', sub: 'Catalogo categorie merci e mappatura settori fornitori' };
      case 'productidentity': return { title: 'Prodotti e alias', sub: 'Gestione catalogo canonico, alias e proposte di matching' };
      case 'reconciliations': return { title: 'Riconciliazioni ordini', sub: 'Confronto ordine, ricezione e fattura con revisione manuale' };
      case 'disputes': return { title: 'Contestazioni e recuperi', sub: 'Comunicazioni fornitori, risposte e note di credito tracciate' };
      case 'monitor': return { title: 'Monitor operativo', sub: 'Scadenze, anomalie importanti e integrazioni da verificare' };
      case 'onboarding': return { title: 'Configurazione sede', sub: 'Attivazione guidata e soglie esplicite per ogni sede' };
      case 'excludedproducts': return { title: 'Prodotti Esclusi', sub: 'Gestisci la blacklist globale dei prodotti da escludere dalle analisi' };
      case 'accordicommerciali': return { title: 'Accordi Commerciali (PFA)', sub: 'Rientri di fine anno, volumi d\'acquisto e calcolo prezzi netti' };
      case 'settings': return { title: 'Impostazioni', sub: 'Configurazione sistema e gestione utenti' };
      default: return { title: accountName, sub: 'Audit System' };
    }
  }

  const info = getHeaderInfo();

  const isSectorResp = profile?.ruolo_dettagliato && profile.ruolo_dettagliato.startsWith('responsabile_');
  const supplierPublicMatch = window.location.pathname.match(/^\/fornitore\/listino\/([^/]+)\/?$/);
  const openPriceListPublicMatch = window.location.pathname.match(/^\/fornitore\/prezzi\/([^/]+)\/?$/);

  if (openPriceListPublicMatch) {
    return (
      <PageErrorBoundary>
        <Suspense fallback={<main style={{ minHeight: '100vh', padding: 24, background: 'var(--bg-app)', color: 'var(--text-primary)' }}>Caricamento listino…</main>}>
          <SupplierOpenPriceList token={decodeURIComponent(openPriceListPublicMatch[1])} />
        </Suspense>
      </PageErrorBoundary>
    );
  }

  // Sector managers (responsabile_*) only place orders: they get the simple flow, full screen.
  if (isAuth && profile && isSectorResp && !isGodMode) {
    return (
      <PageErrorBoundary>
        <Suspense fallback={<main style={{ minHeight: '100vh', padding: 24, background: 'var(--bg-app)', color: 'var(--text-primary)' }}>Caricamento…</main>}>
          <SimpleOrderFlow userProfile={profile} accountName={companySettings.company_name || 'Price Sentinel'} onLogout={handleLogout} />
        </Suspense>
      </PageErrorBoundary>
    );
  }

  if (supplierPublicMatch) {
    return (
      <PageErrorBoundary>
        <Suspense fallback={<main style={{ minHeight: '100vh', padding: 24, background: 'var(--bg-app)', color: 'var(--text-primary)' }}>Caricamento modulo…</main>}>
          <SupplierPricePublicForm token={decodeURIComponent(supplierPublicMatch[1])} />
        </Suspense>
      </PageErrorBoundary>
    );
  }

  return (
    <div className="app-container">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div 
          className="sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside className={`sidebar ${mobileSidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-header" style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src="/logo.svg" alt="" width={32} height={32} style={{ display: 'block', flexShrink: 0 }} />
            <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700, letterSpacing: '0.5px' }}>
              {accountName.toUpperCase()}
            </h2>
          </div>
          {/* Mobile Close Drawer Button */}
          <button
            className="mobile-sidebar-close" 
            onClick={() => setMobileSidebarOpen(false)}
            style={{ display: 'none' }}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Navigazione principale">
          {!isSectorResp && (profile?.ruolo === 'admin') && (
            <button
              className={`sidebar-nav-item ${activeTab === 'dashboard' ? 'is-active' : ''}`}
              onClick={() => { setActiveTab('dashboard'); setMobileSidebarOpen(false); }}
            >
              <LayoutDashboard size={18} /> Panoramica - {accountName}
            </button>
          )}

          {NAV_SECTIONS.map(section => {
            const visibleItems = section.items.filter(item => isItemPermitted(item, profile))
            if (visibleItems.length === 0) return null

            const isOpen = openSections[section.id]
            const hasActiveItem = visibleItems.some(item => navItemIncludes(item, activeTab))

            return (
              <div className="sidebar-section" key={section.id}>
                <button
                  className={`sidebar-section-toggle ${hasActiveItem ? 'has-active-item' : ''}`}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`nav-section-${section.id}`}
                  onClick={() => setOpenSections(current => ({
                    ...current,
                    [section.id]: !current[section.id],
                  }))}
                >
                  <span>{section.label}</span>
                  <ChevronDown className={isOpen ? 'is-open' : ''} size={16} />
                </button>

                {isOpen && (
                  <div className="sidebar-section-items" id={`nav-section-${section.id}`}>
                    {visibleItems.map(item => {
                      const Icon = item.icon
                      return (
                        <button
                          className={`sidebar-nav-item ${navItemIncludes(item, activeTab) ? 'is-active' : ''}`}
                          key={item.id}
                          onClick={() => { setActiveTab(item.id); setMobileSidebarOpen(false); }}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Icon size={17} /> {item.label}
                          </span>
                          {item.id === 'pricechanges' && priceChangesCount > 0 && (
                            <span style={{
                              background: 'var(--warn)', color: 'var(--bg-app)', fontSize: '0.72rem', fontWeight: 700,
                              fontFamily: 'var(--font-mono)', padding: '2px 7px', borderRadius: '999px', lineHeight: 1,
                            }}>
                              {priceChangesCount}
                            </span>
                          )}
                          {item.id === 'unlistedproducts' && unlistedProductsCount > 0 && (
                            <span style={{
                              background: 'var(--warn)',
                              color: 'var(--bg-app)',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              fontFamily: 'var(--font-mono)',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              lineHeight: 1
                            }}>
                              {unlistedProductsCount}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-summary">
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{getRoleLabel()}</span>
            <small>{profile?.nome_completo || profile?.email || 'Profilo in caricamento…'}</small>
          </div>
          <button type="button" className="sidebar-nav-item" onClick={handleLogout} style={{ marginTop: 8, width: '100%' }}>
            <LogOut size={17} /> Esci
          </button>
        </div>
      </aside>

      {/* Main UI Area */}
      <main className="main-content">
        {/* Background glow effects */}
        <div style={{ position: 'absolute', top: '-10%', right: '-5%', width: '400px', height: '400px', background: 'var(--accent-blue)', filter: 'blur(150px)', opacity: 0, pointerEvents: 'none', borderRadius: '50%' }}></div>
        <div style={{ position: 'absolute', bottom: '-10%', left: '20%', width: '300px', height: '300px', background: 'var(--status-red)', filter: 'blur(150px)', opacity: 0, pointerEvents: 'none', borderRadius: '50%' }}></div>

        <header className="app-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '40px', position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* Hamburger button shown ONLY on mobile */}
            <button 
              className="hamburger-btn" 
              onClick={() => setMobileSidebarOpen(true)}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-md)',
                width: '40px',
                height: '40px',
                display: 'none',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)'
              }}
            >
              <Menu size={20} />
            </button>
            
            <div>
              <h1 className="header-title" style={{ fontSize: '2rem', marginBottom: '8px' }}>{info.title}</h1>
              <p className="header-subtitle" style={{ color: 'var(--text-secondary)' }}>{info.sub}</p>
            </div>
          </div>
          
          <div className="header-profile" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              type="button"
              onClick={() => pendingSupplierResponsesCount > 0 ? setActiveTab('supplierforms') : setNotificationModalOpen(true)}
              title={pendingSupplierResponsesCount > 0 ? `${pendingSupplierResponsesCount} risposte fornitori da revisionare` : 'Centro Notifiche: Nuovi Ordini & Segnalazioni'}
              style={{
                position: 'relative',
                background: (pendingFeedbacksCount > 0 || recentOrdersCount > 0 || pendingSupplierResponsesCount > 0) ? 'var(--accent-bg)' : 'var(--bg-card)',
                border: pendingFeedbacksCount > 0 ? '1px solid var(--crit-border)' : (recentOrdersCount > 0 ? '1px solid var(--accent-border)' : '1px solid var(--line)'),
                borderRadius: 'var(--radius-md)',
                width: '40px',
                height: '40px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: pendingFeedbacksCount > 0 ? 'var(--crit)' : (recentOrdersCount > 0 ? 'var(--accent-text)' : 'var(--text-secondary)'),
                cursor: 'pointer',
                transition: 'var(--transition-fast)'
              }}
            >
              <Bell size={18} />
              {(pendingFeedbacksCount > 0 || recentOrdersCount > 0 || pendingSupplierResponsesCount > 0) && (
                <span style={{
                  position: 'absolute',
                  top: '-4px',
                  right: '-4px',
                  background: pendingFeedbacksCount > 0 ? 'var(--crit)' : 'var(--accent)',
                  color: 'var(--text-on-accent)',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  borderRadius: '999px',
                  padding: '1px 5px',
                  boxShadow: 'none'
                }}>
                  {pendingFeedbacksCount + recentOrdersCount + pendingSupplierResponsesCount}
                </span>
              )}
            </button>

            <div className="profile-info" style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{getRoleLabel()}</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{profile?.nome_completo || profile?.email || 'Profilo in caricamento…'}</div>
            </div>
            <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--bg-elevated)', border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: 'var(--accent-text)' }}>
              {profile?.nome_completo ? profile.nome_completo.charAt(0).toUpperCase() : (profile?.email?.charAt(0).toUpperCase() || '…')}
            </div>
          </div>
        </header>

        {/* Dynamic Content with Code-Splitting */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <PageErrorBoundary key={activeTab}>
          <Suspense fallback={
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '400px',
              gap: '16px',
              color: 'var(--text-secondary)'
            }}>
              <Loader2 size={32} className="spin" style={{ color: 'var(--accent-text)' }} />
              <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>Caricamento modulo in corso…</span>
            </div>
          }>
            {renderHubTabs()}
            {renderContent()}
          </Suspense>
          </PageErrorBoundary>
        </div>
      </main>

      {/* Notification Center Modal */}
      <NotificationCenterModal
        isOpen={notificationModalOpen}
        onClose={() => setNotificationModalOpen(false)}
        onViewOrder={(orderId) => {
          setSelectedOrderId(orderId);
          setActiveTab('orderregistry');
        }}
        onViewReviews={() => setActiveTab('productreviews')}
        onRefreshCounts={loadNotificationStats}
      />
    </div>
  )
}
