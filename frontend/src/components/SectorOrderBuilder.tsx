import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  ShoppingCart, 
  Search, 
  Copy, 
  Check, 
  Plus, 
  Minus, 
  RefreshCw, 
  Store, 
  Calendar, 
  FileText, 
  Sparkles, 
  Truck, 
  CheckCircle2, 
  AlertCircle,
  ExternalLink,
  MessageSquare,
  Boxes,
  ArrowRight,
  Filter,
  Trash2,
  Phone,
  ChevronDown,
  ChevronUp,
  Mail,
  Send,
  X,
  Radio,
} from 'lucide-react';
import { API_BASE, getHeaders } from '../api';

interface ProductOffer {
  supplier_id: number;
  supplier_name: string;
  price: number;
  source_type?: string;
  uom?: string | null;
}

export interface VariantOffer {
  offer_id: string;
  supplier_id: number;
  supplier_name: string;
  description: string;
  brand?: string | null;
  pack_qty?: number | null;
  volume_ml?: number | null;
  weight_g?: number | null;
  price: number;
  comparison_price?: number | null;
  comparison_unit?: string | null;
}

interface SupplierItem {
  id: number;
  nome_azienda: string;
  attivo_whitelist?: boolean;
}

export interface SectorPriceQuoteSupplierDetail {
  supplier_id: number;
  supplier_name: string;
  partita_iva?: string | null;
  email_contatto?: string | null;
  telefono_contatto?: string | null;
  whatsapp_message: string;
  whatsapp_url: string;
  email_subject: string;
  email_body: string;
  email_mailto_url: string;
  has_capability: boolean;
  capability_reason?: string | null;
}

export interface SectorPriceQuoteResponse {
  product_id?: number | null;
  canonical_name: string;
  settore_categoria: string;
  sottocategoria?: string | null;
  brand?: string | null;
  comparison_unit: string;
  location_nome?: string | null;
  total_fornitori_settore: number;
  fornitori_con_whatsapp: number;
  fornitori_con_email: number;
  broadcast_whatsapp_text: string;
  broadcast_email_subject: string;
  broadcast_email_body: string;
  fornitori: SectorPriceQuoteSupplierDetail[];
}

export interface ProductItem {
  id: number;
  sku_interno: string | null;
  canonical_name: string;
  order_name: string | null;
  brand: string | null;
  category: string | null;
  subcategory: string | null;
  comparison_unit: string;
  is_active: boolean;
  prezzo_listino?: number | null;
  fornitore_consigliato_id?: number | null;
  fornitore_consigliato_nome?: string | null;
  offers?: Record<string, ProductOffer>;
  variant_offers?: VariantOffer[];
}

export interface LocationItem {
  id: number;
  nome_struttura: string;
  indirizzo?: string | null;
  citta?: string | null;
}

interface SupplierOrderItemDetail {
  product_id: number;
  sku_interno?: string | null;
  nome_prodotto: string;
  codice_fornitore?: string | null;
  variante?: string | null;
  quantita: number;
  uom: string;
  prezzo_unitario: number;
  subtotale: number;
  is_concordato: boolean;
  is_omaggio?: boolean;
  note_omaggio?: string | null;
}

export interface SupplierOrderBundle {
  fornitore_id: number;
  fornitore_nome: string;
  partita_iva?: string | null;
  email_contatto?: string | null;
  telefono_contatto?: string | null;
  totale_ordine: number;
  numero_articoli: number;
  totale_colli: number;
  items: SupplierOrderItemDetail[];
  whatsapp_message: string;
  whatsapp_url: string;
}

export interface SectorOrderDraftResponse {
  location_id: number;
  location_nome: string;
  location_indirizzo?: string | null;
  settore?: string | null;
  data_consegna?: string | null;
  note?: string | null;
  totale_complessivo: number;
  totale_fornitori_coinvolti: number;
  totale_articoli: number;
  fornitori_ordini: SupplierOrderBundle[];
}

const MACRO_CATEGORIES = [
  { id: 'all', label: 'Tutti i settori', icon: '🌐', color: 'var(--text-secondary)' },
  { id: 'Beverage', label: 'Beverage', icon: '🍹', color: 'var(--accent-text)' },
  { id: 'Food', label: 'Food', icon: '🍽️', color: 'var(--warn)' },
  { id: 'Materiali di consumo', label: 'Materiali di consumo', icon: '📦', color: 'var(--ok)' }
];

export function orderSector(category?: string | null): string {
  return category?.trim().toLowerCase() === 'materiali'
    ? 'Materiali di consumo'
    : category?.trim() || '';
}

export const SECTOR_UOMS: Record<string, { id: string; label: string; short: string }[]> = {
  Beverage: [
    { id: 'BT', label: 'BT (Bottiglia)', short: 'BT' },
    { id: 'CT', label: 'CT (Cartone)', short: 'CT' },
    { id: 'BOX', label: 'BOX (Box)', short: 'BOX' },
    { id: 'CP', label: 'CP (Coppia)', short: 'CP' },
  ],
  'Materiali di consumo': [
    { id: 'PZ', label: 'PZ (Pezzo)', short: 'PZ' },
    { id: 'CT', label: 'CT (Cartone)', short: 'CT' },
    { id: 'BUSTA', label: 'BUSTA (Busta)', short: 'BUSTA' },
    { id: 'CP', label: 'CP (Coppia)', short: 'CP' },
  ],
  Food: [
    { id: 'PZ', label: 'PZ (Pezzo)', short: 'PZ' },
    { id: 'CT', label: 'CT (Cartone)', short: 'CT' },
    { id: 'KG', label: 'KG (Chilogrammo)', short: 'KG' },
    { id: 'LT', label: 'LT (Litro)', short: 'LT' },
    { id: 'CP', label: 'CP (Coppia)', short: 'CP' },
  ]
};

export function getSectorUoms(category?: string | null): { id: string; label: string; short: string }[] {
  const sector = orderSector(category);
  if (sector && SECTOR_UOMS[sector]) {
    return SECTOR_UOMS[sector];
  }
  return [
    { id: 'CT', label: 'CT (Cartone)', short: 'CT' },
    { id: 'BT', label: 'BT (Bottiglia)', short: 'BT' },
    { id: 'PZ', label: 'PZ (Pezzo)', short: 'PZ' },
    { id: 'BOX', label: 'BOX (Box)', short: 'BOX' },
    { id: 'BUSTA', label: 'BUSTA (Busta)', short: 'BUSTA' },
    { id: 'CP', label: 'CP (Coppia)', short: 'CP' },
  ];
}

export function normalizeDefaultUom(rawUom?: string | null, category?: string | null): string {
  category = orderSector(category);
  if (category === 'Beverage') {
    if (!rawUom) return 'CT';
    const u = rawUom.trim().toUpperCase();
    if (u.includes('BOX')) return 'BOX';
    if (u === 'BT' || u.includes('BOTT')) return 'BT';
    if (u === 'CP' || u.includes('COPP') || u.includes('PAIR')) return 'CP';
    return 'CT';
  }
  if (category === 'Materiali di consumo') {
    if (!rawUom) return 'CT';
    const u = rawUom.trim().toUpperCase();
    if (u.includes('BUST')) return 'BUSTA';
    if (u === 'CP' || u.includes('COPP') || u.includes('PAIR')) return 'CP';
    if (u === 'PZ' || u === 'PIECE' || u === 'PEZZO') return 'PZ';
    return 'CT';
  }
  if (category === 'Food') {
    if (!rawUom) return 'PZ';
    const u = rawUom.trim().toUpperCase();
    if (u === 'KG' || u.includes('CHIL') || u === 'GR' || u === 'ETTO') return 'KG';
    if (u === 'LT' || u.includes('LITR')) return 'LT';
    if (u === 'CP' || u.includes('COPP') || u.includes('PAIR')) return 'CP';
    if (u === 'PZ' || u === 'PIECE' || u === 'PEZZO') return 'PZ';
    if (u === 'BT' || u.includes('BOTT')) return 'BT';
    if (u.includes('BUST')) return 'BUSTA';
    if (u.includes('BOX')) return 'BOX';
    return 'CT';
  }
  if (!rawUom) return 'CT';
  const u = rawUom.trim().toUpperCase();
  if (u === 'KG' || u.includes('CHIL')) return 'KG';
  if (u === 'LT' || u.includes('LITR')) return 'LT';
  if (u === 'BT' || u.includes('BOTT')) return 'BT';
  if (u === 'CP' || u.includes('COPP') || u.includes('PAIR')) return 'CP';
  if (u === 'PIECE' || u === 'PZ' || u === 'PEZZO') return 'PZ';
  if (u.includes('BUST')) return 'BUSTA';
  if (u.includes('BOX')) return 'BOX';
  return 'CT';
}

// ── Promozione Acqua 5+1 Helper ─────────────────────────────
const WATER_EXCLUDE_TERMS = [
  'bicchiere', 'bicchieri', 'acquadelle', 'acquavite',
  'salviett', 'monouso', 'tovagli', 'dispenser', 'cannucc',
  'piatto', 'posat'
];

const WATER_BRANDS = [
  'ferrarelle', 'sorgesana', 'electa', 'lete', 'lilia',
  'san benedetto', 'san_benedetto', 's.benedetto', 'sant\'anna',
  'santanna', 'levissima', 'uliveto', 'rocchetta', 'fiuggi',
  'san bernardo', 'lauretana', 'guizza', 'courmayeur', 'perrier',
  'panna', 'vera', 'evian', 'nepi', 'boario', 'fonte'
];

export function isWaterProduct(prod: ProductItem): boolean {
  const name = (prod.canonical_name || '').toLowerCase();
  const oname = (prod.order_name || '').toLowerCase();
  const cat = orderSector(prod.category).toLowerCase();
  const subcat = (prod.subcategory || '').toLowerCase();

  for (const ex of WATER_EXCLUDE_TERMS) {
    if (name.includes(ex) || oname.includes(ex)) return false;
  }

  if ((cat === 'materiali di consumo' || cat === 'food') && !name.includes('acqua') && !oname.includes('acqua')) {
    return false;
  }

  if (subcat.includes('acqua') || subcat === 'acqua minerale' || subcat === 'acque') return true;
  if (cat === 'acqua' || cat === 'acque' || cat === 'acqua minerale') return true;

  if (/\bacqua\b/i.test(name) || /\bacqua\b/i.test(oname)) return true;
  if (/\bwater\b/i.test(name) || /\bwater\b/i.test(oname)) return true;

  if (cat === 'beverage' || cat === '' || !prod.category) {
    for (const brand of WATER_BRANDS) {
      if (name.includes(brand) || oname.includes(brand)) {
        if (brand === 'panna' && (name.includes('cucina') || cat === 'food')) continue;
        return true;
      }
    }
  }

  return false;
}

export interface SectorOrderUserProfile {
  id: number;
  email: string;
  ruolo: string;
  nome_completo?: string | null;
  ruolo_dettagliato?: string | null;
  settore_abilitato?: string | null;
  location_id?: number | null;
}

// Each card is heavy and the catalog has over a thousand products: drawing them
// all at once froze the browser. Search and filters still cover the whole catalog.
const PRODUCTS_PER_BATCH = 100;

interface SectorOrderBuilderProps {
  userProfile?: SectorOrderUserProfile | null;
}

export default function SectorOrderBuilder({ userProfile }: SectorOrderBuilderProps = {}) {
  const allowedSectors = useMemo(() => {
    if (!userProfile?.settore_abilitato || userProfile.settore_abilitato === 'all') {
      return ['Beverage', 'Materiali di consumo', 'Food'];
    }
    return userProfile.settore_abilitato.split(',').map(s => s.trim()).filter(Boolean);
  }, [userProfile]);

  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<number | ''>(() => userProfile?.location_id || '');
  const [selectedSector, setSelectedSector] = useState<string>(() => {
    if (userProfile?.settore_abilitato && userProfile.settore_abilitato !== 'all') {
      const parts = userProfile.settore_abilitato.split(',').map(s => s.trim()).filter(Boolean);
      return parts.length === 1 ? parts[0] : (parts[0] || 'all');
    }
    return 'all';
  });
  const [deliveryDate, setDeliveryDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  // Giorno su cui sono stati calcolati prezzi e fornitori consigliati (vedi loadData).
  const [pricesDate, setPricesDate] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  const [visibleProductCount, setVisibleProductCount] = useState<number>(PRODUCTS_PER_BATCH);

  // Quantities mapped by product_id
  const [quantities, setQuantities] = useState<Record<number, number>>({});

  // Unit of Measure overrides per product_id
  const [selectedUoms, setSelectedUoms] = useState<Record<number, string>>({});

  // Supplier overrides per product_id: { supplier_id, supplier_name, price }
  const [selectedSuppliers, setSelectedSuppliers] = useState<Record<number, { supplier_id: number; supplier_name: string; price: number | null; offer_id?: string | null }>>({});

  // Freebie product selection for water 5+1 promo
  const [selectedWaterFreebieId, setSelectedWaterFreebieId] = useState<number | null>(null);

  // Helper for effective UoM
  const getEffectiveUom = (prod: ProductItem) => {
    if (selectedSuppliers[prod.id]?.offer_id) return 'conf';
    return selectedUoms[prod.id] || normalizeDefaultUom(prod.comparison_unit, prod.category);
  };

  // Helper for effective Supplier & Price
  const getEffectiveSupplier = useCallback((prod: ProductItem) => {
    if (selectedSuppliers[prod.id]) {
      return selectedSuppliers[prod.id];
    }
    if (prod.variant_offers?.length) {
      return { supplier_id: null, supplier_name: 'Seleziona marca e formato', price: null, offer_id: null as string | null };
    }
    return {
      supplier_id: prod.fornitore_consigliato_id || null,
      supplier_name: prod.fornitore_consigliato_nome || 'Miglior Listino',
      price: prod.prezzo_listino ?? null,
      offer_id: null as string | null,
    };
  }, [selectedSuppliers]);

  // Draft resolution state
  const [draftProcessing, setDraftProcessing] = useState<boolean>(false);
  const [draftResult, setDraftResult] = useState<SectorOrderDraftResponse | null>(null);
  const [copiedSupplierId, setCopiedSupplierId] = useState<number | null>(null);
  const [savingOrders, setSavingOrders] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Phone numbers overrides per supplier
  const [supplierPhones, setSupplierPhones] = useState<Record<number, string>>({});
  
  // Mobile expandable details in floating bottom bar
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState<boolean>(false);
  
  // New Product Modal & RFQ Price Quote Modal States
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState<boolean>(false);
  const [isPriceQuoteModalOpen, setIsPriceQuoteModalOpen] = useState<boolean>(false);
  const [quoteProductTarget, setQuoteProductTarget] = useState<ProductItem | null>(null);
  const [quoteData, setQuoteData] = useState<SectorPriceQuoteResponse | null>(null);
  const [loadingQuote, setLoadingQuote] = useState<boolean>(false);
  const [savingProduct, setSavingProduct] = useState<boolean>(false);
  const [quoteCopied, setQuoteCopied] = useState<boolean>(false);
  const [quoteSupplierPhones, setQuoteSupplierPhones] = useState<Record<number, string>>({});
  const [quoteSupplierEmails, setQuoteSupplierEmails] = useState<Record<number, string>>({});
  const [quoteSuccessMsg, setQuoteSuccessMsg] = useState<string | null>(null);
  
  // New Product Form State
  const [newProductForm, setNewProductForm] = useState<{
    canonical_name: string;
    order_name: string;
    category: string;
    subcategory: string;
    brand: string;
    comparison_unit: string;
    sku_interno: string;
    initial_quantity: number | '';
    specifiche_extra: string;
  }>({
    canonical_name: '',
    order_name: '',
    category: 'Beverage',
    subcategory: '',
    brand: '',
    comparison_unit: 'CT',
    sku_interno: '',
    initial_quantity: '',
    specifiche_extra: ''
  });

  // Responsive screen detection (<= 1024px) for adaptive bottom bar
  const [isMobileScreen, setIsMobileScreen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= 1024;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobileScreen(window.innerWidth <= 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const headers = getHeaders();

  useEffect(() => {
    loadData();
  // Initial order-builder bootstrap; explicit actions refresh data thereafter.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadData() {
    // Fornitori consigliati calcolati sui prezzi del giorno di consegna (aumenti programmati compresi).
    const matrixDate = encodeURIComponent(deliveryDate);
    setPricesDate(deliveryDate);
    setLoading(true);
    setErrorMsg(null);
    try {
      const [locRes, prodRes, matrixRes, fornitoriRes] = await Promise.all([
        fetch(`${API_BASE}/location/`, { headers }),
        fetch(`${API_BASE}/products`, { headers }),
        fetch(`${API_BASE}/smart-price-sheet/matrix?limit=500&data=${matrixDate}`, { headers }),
        fetch(`${API_BASE}/fornitori?attivi=true`, { headers }).catch(() => null)
      ]);

      if (locRes.ok) {
        const locData = await locRes.json();
        if (Array.isArray(locData)) {
          setLocations(locData);
          if (locData.length > 0) setSelectedLocation(locData[0].id);
        }
      }

      if (fornitoriRes && fornitoriRes.ok) {
        const fornitoriData = await fornitoriRes.json();
        if (Array.isArray(fornitoriData)) {
          setAllSuppliers(fornitoriData);
        }
      }

      let prods: ProductItem[] = [];
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        if (Array.isArray(prodData)) {
          prods = prodData.filter(p => p.is_active);
        }
      }

      // Every catalog page needs its offers, including products past position 500.
      if (!matrixRes.ok) throw new Error('Listino non disponibile');
      if (matrixRes.ok) {
        try {
          const matrixData = await matrixRes.json();
          const matrixRows: any[] = [...(matrixData.rows || [])];
          const nextOffsets: number[] = [];
          for (let offset = 500; offset < Number(matrixData.total || 0); offset += 500) {
            nextOffsets.push(offset);
          }
          const nextPages = await Promise.all(nextOffsets.map(async offset => {
            const page = await fetch(`${API_BASE}/smart-price-sheet/matrix?limit=500&offset=${offset}&data=${matrixDate}`, { headers });
            if (!page.ok) throw new Error('Pagina listino non disponibile');
            return (await page.json()).rows || [];
          }));
          nextPages.forEach(rows => matrixRows.push(...rows));
          const matrixMap = new Map<number, any>();
          matrixRows.forEach((r: any) => {
            matrixMap.set(r.product_id, r);
          });

          prods = prods.map(p => {
            const m = matrixMap.get(p.id);
            if (m) {
              const selSupplierId = m.selected_supplier_id || m.recommended_supplier_id;
              const selOffer = selSupplierId && m.offers ? m.offers[String(selSupplierId)] : null;
              const anyOffer = selOffer || Object.values(m.offers || {})[0] as any;
              
              const finalSupId = selSupplierId || (anyOffer ? anyOffer.supplier_id : null);
              const finalSupName = anyOffer ? anyOffer.supplier_name : null;
              const finalPrice = anyOffer ? parseFloat(anyOffer.price) : null;

              const parsedOffers: Record<string, ProductOffer> = {};
              const variantOffers: VariantOffer[] = (m.variant_offers || []).map((off: any) => ({
                offer_id: String(off.offer_id), supplier_id: Number(off.supplier_id),
                supplier_name: String(off.supplier_name), description: String(off.description),
                brand: off.brand || null, pack_qty: off.pack_qty ?? null,
                volume_ml: off.volume_ml ?? null, weight_g: off.weight_g ?? null,
                price: Number(off.price), comparison_price: off.comparison_price == null ? null : Number(off.comparison_price),
                comparison_unit: off.comparison_unit || null,
              }));
              if (m.offers) {
                Object.entries(m.offers).forEach(([sIdStr, off]: [string, any]) => {
                  parsedOffers[sIdStr] = {
                    supplier_id: Number(sIdStr),
                    supplier_name: off.supplier_name,
                    price: parseFloat(off.price) || 0,
                    source_type: off.source_type,
                    uom: off.uom
                  };
                });
              }

              return {
                ...p,
                category: m.category || p.category,
                subcategory: m.subcategory || p.subcategory,
                order_name: m.order_name || p.order_name,
                prezzo_listino: variantOffers.some(off => off.supplier_id === finalSupId) ? null : finalPrice,
                fornitore_consigliato_id: finalSupId,
                fornitore_consigliato_nome: finalSupName,
                offers: parsedOffers,
                variant_offers: variantOffers,
              };
            }
            return p;
          });
        } catch (e) {
          console.error("Errore arricchimento listino:", e);
          throw e;
        }
      }

      setProducts(prods);
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Errore durante il caricamento del catalogo prodotti.");
    } finally {
      setLoading(false);
    }
  }

  // Filtered products
  const subcategories = useMemo(() => {
    const filteredBySector = products.filter(p => 
      selectedSector === 'all' || orderSector(p.category) === selectedSector
    );
    const set = new Set<string>();
    filteredBySector.forEach(p => {
      if (p.subcategory && p.subcategory.trim()) set.add(p.subcategory.trim());
    });
    return Array.from(set).sort();
  }, [products, selectedSector]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchSector = selectedSector === 'all' || orderSector(p.category) === selectedSector;
      const matchSubcat = selectedSubcategory === 'all' || p.subcategory === selectedSubcategory;
      const search = searchTerm.toLowerCase().trim();
      const effSup = getEffectiveSupplier(p);
      const matchSearch = !search 
        || p.canonical_name.toLowerCase().includes(search)
        || (p.order_name && p.order_name.toLowerCase().includes(search))
        || (p.subcategory && p.subcategory.toLowerCase().includes(search))
        || (p.sku_interno && p.sku_interno.toLowerCase().includes(search))
        || (p.brand&& p.brand.toLowerCase().includes(search))
        || (effSup.supplier_name && effSup.supplier_name.toLowerCase().includes(search))
        || (p.offers && Object.values(p.offers).some(o => o.supplier_name.toLowerCase().includes(search)));
      return matchSector && matchSubcat && matchSearch;
    });
  }, [products, selectedSector, selectedSubcategory, searchTerm, getEffectiveSupplier]);

  useEffect(() => {
    setVisibleProductCount(PRODUCTS_PER_BATCH);
  }, [selectedSector, selectedSubcategory, searchTerm]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleProductCount),
    [filteredProducts, visibleProductCount]
  );
  const hiddenProductCount = filteredProducts.length - visibleProducts.length;

  // Quantities and Basket Totals
  const basketItems = useMemo(() => {
    const items: { 
      product: ProductItem; 
      quantity: number; 
      uom: string; 
      supplier_id?: number | null; 
      supplier_name?: string | null; 
      unit_price?: number | null 
      offer_id?: string | null
    }[] = [];

    Object.entries(quantities).forEach(([prodIdStr, qty]) => {
      if (qty > 0) {
        const prod = products.find(p => p.id === Number(prodIdStr));
        if (prod) {
          const effSup = getEffectiveSupplier(prod);
          const uom = effSup.offer_id ? 'conf' : selectedUoms[prod.id] || normalizeDefaultUom(prod.comparison_unit, prod.category);
          items.push({ 
            product: prod, 
            quantity: qty, 
            uom,
            supplier_id: effSup.supplier_id,
            supplier_name: effSup.supplier_name,
            unit_price: effSup.price,
            offer_id: effSup.offer_id,
          });
        }
      }
    });
    return items;
  }, [quantities, products, selectedUoms, getEffectiveSupplier]);

  const basketStats = useMemo(() => {
    const totalItems = basketItems.length;
    const totalUnits = basketItems.reduce((acc, it) => acc + it.quantity, 0);
    const estimatedTotal = basketItems.reduce((acc, it) => {
      const price = it.unit_price || 0;
      return acc + (price * it.quantity);
    }, 0);

    const suppliersSet = new Set<string>();
    basketItems.forEach(it => {
      if (it.supplier_name) {
        suppliersSet.add(it.supplier_name);
      }
    });

    // Calcolo Promozione Acqua 5+1 (1 box omaggio ogni 5 box di acqua qualsiasi tipo)
    const waterItems = basketItems.filter(it => 
      isWaterProduct(it.product) && !['BT', 'PZ', 'PIECE', 'BOTTIGLIA'].includes(it.uom.toUpperCase())
    );
    const totalWaterBoxes = waterItems.reduce((acc, it) => acc + it.quantity, 0);
    const waterFreebies = Math.floor(totalWaterBoxes / 5);
    const waterMissingForNext = 5 - (totalWaterBoxes % 5);
    const waterProductsInBasket = waterItems.map(it => it.product);

    return {
      totalItems,
      totalUnits,
      estimatedTotal,
      supplierCount: suppliersSet.size || (totalItems > 0 ? 1 : 0),
      supplierNames: Array.from(suppliersSet),
      totalWaterBoxes,
      waterFreebies,
      waterMissingForNext,
      waterProductsInBasket
    };
  }, [basketItems]);

  const handleQtyChange = (productId: number, newQty: number) => {
    const safeQty = Math.max(0, Math.round(newQty * 100) / 100);
    setQuantities(prev => {
      if (safeQty === 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: safeQty };
    });
  };

  const handleAddPreset = (productId: number, delta: number) => {
    const current = quantities[productId] || 0;
    handleQtyChange(productId, current + delta);
  };

  const handleResetBasket = () => {
    if (basketItems.length === 0 || window.confirm("Sei sicuro di voler azzerare il carrello dell'ordine?")) {
      setQuantities({});
      setSelectedUoms({});
      setSelectedSuppliers({});
      setSelectedWaterFreebieId(null);
      setDraftResult(null);
      setSaveSuccessMsg(null);
      setMobileDetailsOpen(false);
    }
  };

  // Submit Order for Processing
  const handleProcessOrder = async () => {
    if (basketItems.length === 0) {
      alert("Seleziona almeno un articolo con quantità maggiore di 0.");
      return;
    }
    if (!selectedLocation) {
      alert("Seleziona la sede di destinazione per l'ordine.");
      return;
    }
    const needsVariant = basketItems.find(it => it.product.variant_offers?.length &&
      (!selectedSuppliers[it.product.id] || (!it.offer_id && it.product.variant_offers.some(off => off.supplier_id === it.supplier_id))));
    if (needsVariant) {
      setErrorMsg(`Seleziona una marca e un formato per ${needsVariant.product.canonical_name} prima di preparare l’ordine.`);
      return;
    }

    setDraftProcessing(true);
    setErrorMsg(null);
    setSaveSuccessMsg(null);

    const payload = {
      location_id: Number(selectedLocation),
      settore: selectedSector !== 'all' ? selectedSector : null,
      data_consegna: deliveryDate || null,
      note: orderNotes.trim() || null,
      water_freebie_product_id: selectedWaterFreebieId || (basketStats.waterProductsInBasket.length > 0 ? basketStats.waterProductsInBasket[0].id : null),
      items: basketItems.map(it => ({
        product_id: it.product.id,
        sku_interno: it.product.sku_interno,
        canonical_name: it.product.canonical_name,
        order_name: it.product.order_name,
        quantita: it.quantity,
        comparison_unit: it.uom,
        category: it.product.category,
        preferred_supplier_id: it.supplier_id,
        preferred_offer_id: it.offer_id || null,
        prezzo_unitario: it.unit_price
      }))
    };

    try {
      const res = await fetch(`${API_BASE}/ordini/settore/elabora`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Errore durante l'elaborazione dell'ordine.");
      }

      const data: SectorOrderDraftResponse = await res.json();
      setDraftResult(data);

      // Scroll to bottom/summary
      setTimeout(() => {
        const el = document.getElementById('order-resolution-summary');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err: any) {
      setErrorMsg(err.message || "Si è verificato un errore.");
    } finally {
      setDraftProcessing(false);
    }
  };

  // Copy WhatsApp Message to Clipboard
  const handleCopyWhatsApp = (supplierId: number, message: string) => {
    navigator.clipboard.writeText(message);
    setCopiedSupplierId(supplierId);
    setTimeout(() => setCopiedSupplierId(null), 3000);
  };

  // Open Direct WhatsApp URL with optional phone override
  const handleOpenWhatsApp = (bundle: SupplierOrderBundle) => {
    const rawPhone = supplierPhones[bundle.fornitore_id] || bundle.telefono_contatto || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    
    let url = bundle.whatsapp_url;
    if (cleanPhone.length >= 8) {
      const intlPhone = cleanPhone.startsWith('39') ? cleanPhone : `39${cleanPhone}`;
      const msgEncoded = encodeURIComponent(bundle.whatsapp_message);
      url = `https://wa.me/${intlPhone}?text=${msgEncoded}`;
    }

    window.open(url, '_blank');
  };

  // Save Orders in Database for Invoicing Reconciliation
  const handleSaveOrdersToDb = async () => {
    if (!draftResult) return;

    setSavingOrders(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/ordini/settore/salva`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          location_id: draftResult.location_id,
          settore: draftResult.settore,
          data_consegna: draftResult.data_consegna,
          note: draftResult.note,
          bundles: draftResult.fornitori_ordini
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Errore durante il salvataggio degli ordini.");
      }

      const data = await res.json();
      setSaveSuccessMsg(`🎉 ${data.ordini_creati} Buoni d'ordine registrati con successo nel sistema! Pronti per la riconciliazione automatica con le fatture future.`);
    } catch (err: any) {
      setErrorMsg(err.message || "Errore durante il salvataggio.");
    } finally {
      setSavingOrders(false);
    }
  };

  // Open Add New Product Modal
  const handleOpenAddProduct = () => {
    const defaultCat = selectedSector !== 'all' ? selectedSector : (allowedSectors[0] || 'Beverage');
    const uoms = getSectorUoms(defaultCat);
    setNewProductForm({
      canonical_name: '',
      order_name: '',
      category: defaultCat,
      subcategory: selectedSubcategory !== 'all' ? selectedSubcategory : '',
      brand: '',
      comparison_unit: uoms[0]?.id || 'CT',
      sku_interno: '',
      initial_quantity: 1,
      specifiche_extra: ''
    });
    setErrorMsg(null);
    setIsAddProductModalOpen(true);
  };

  // Open Multi-Supplier Price Quote Modal (RFQ)
  const handleOpenPriceQuote = async (prod: ProductItem) => {
    setQuoteProductTarget(prod);
    setIsPriceQuoteModalOpen(true);
    setLoadingQuote(true);
    setQuoteData(null);
    setErrorMsg(null);
    setQuoteSuccessMsg(null);

    try {
      const res = await fetch(`${API_BASE}/ordini/settore/richiesta-prezzo`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          product_id: prod.id,
          canonical_name: prod.canonical_name,
          order_name: prod.order_name,
          category: prod.category,
          subcategory: prod.subcategory,
          brand: prod.brand,
          comparison_unit: getEffectiveUom(prod),
          sku_interno: prod.sku_interno,
          location_id: selectedLocation ? Number(selectedLocation) : null,
          quantita_stimata: quantities[prod.id] || 1
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Errore nel calcolo dei fornitori del settore.");
      }

      const data: SectorPriceQuoteResponse = await res.json();
      setQuoteData(data);
      
      const phoneMap: Record<number, string> = {};
      const emailMap: Record<number, string> = {};
      data.fornitori.forEach(f => {
        if (f.telefono_contatto) phoneMap[f.supplier_id] = f.telefono_contatto;
        if (f.email_contatto) emailMap[f.supplier_id] = f.email_contatto;
      });
      setQuoteSupplierPhones(phoneMap);
      setQuoteSupplierEmails(emailMap);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Errore durante la generazione della richiesta di prezzo.");
    } finally {
      setLoadingQuote(false);
    }
  };

  // Save New Product in Catalog and optionally launch multi-supplier RFQ
  const handleSaveNewProduct = async (andRequestQuote: boolean) => {
    if (!newProductForm.canonical_name.trim()) {
      alert("Inserisci il nome canonico del prodotto.");
      return;
    }

    setSavingProduct(true);
    setErrorMsg(null);

    const payload = {
      canonical_name: newProductForm.canonical_name.trim(),
      order_name: newProductForm.order_name.trim() || null,
      category: newProductForm.category || (selectedSector !== 'all' ? selectedSector : null),
      subcategory: newProductForm.subcategory.trim() || null,
      brand: newProductForm.brand.trim() || null,
      comparison_unit: newProductForm.comparison_unit || 'CT',
      sku_interno: newProductForm.sku_interno.trim() || null,
      initial_quantity: Number(newProductForm.initial_quantity) || 0
    };

    try {
      const res = await fetch(`${API_BASE}/ordini/settore/prodotti/nuovo`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Errore durante l'importazione del prodotto.");
      }

      const created: any = await res.json();
      
      const newProductItem: ProductItem = {
        id: created.id,
        sku_interno: created.sku_interno,
        canonical_name: created.canonical_name,
        order_name: created.order_name,
        brand: created.brand,
        category: created.category,
        subcategory: created.subcategory,
        comparison_unit: created.comparison_unit,
        is_active: created.is_active,
        prezzo_listino: null,
        fornitore_consigliato_id: null,
        fornitore_consigliato_nome: null,
        offers: {}
      };

      // Add to products list at the beginning
      setProducts(prev => {
        const filtered = prev.filter(p => p.id !== newProductItem.id);
        return [newProductItem, ...filtered];
      });

      // Set initial quantity in basket if specified
      if (Number(newProductForm.initial_quantity) > 0) {
        setQuantities(prev => ({
          ...prev,
          [newProductItem.id]: Number(newProductForm.initial_quantity)
        }));
        setSelectedUoms(prev => ({
          ...prev,
          [newProductItem.id]: newProductItem.comparison_unit
        }));
      }

      setIsAddProductModalOpen(false);

      if (andRequestQuote) {
        // Automatically trigger price quote broadcast for all sector suppliers
        handleOpenPriceQuote(newProductItem);
      } else {
        setSaveSuccessMsg(`Prodotto "${created.canonical_name}" aggiunto con successo al carrello e al catalogo!`);
        setTimeout(() => setSaveSuccessMsg(null), 5000);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Impossibile salvare il prodotto.");
    } finally {
      setSavingProduct(false);
    }
  };

  // Copy Broadcast WhatsApp text
  const handleCopyBroadcastQuote = () => {
    if (!quoteData) return;
    navigator.clipboard.writeText(quoteData.broadcast_whatsapp_text);
    setQuoteCopied(true);
    setTimeout(() => setQuoteCopied(false), 3000);
  };

  // Send Broadcast Email (BCC/Ccn to all sector suppliers)
  const handleSendBroadcastEmail = () => {
    if (!quoteData) return;
    const emails = quoteData.fornitori
      .map(f => (quoteSupplierEmails[f.supplier_id] || f.email_contatto || '').trim())
      .filter(Boolean);
    
    const subjectEnc = encodeURIComponent(quoteData.broadcast_email_subject);
    const bodyEnc = encodeURIComponent(quoteData.broadcast_email_body);
    
    const mailto = emails.length > 0 
      ? `mailto:?bcc=${emails.join(',')}&subject=${subjectEnc}&body=${bodyEnc}`
      : `mailto:?subject=${subjectEnc}&body=${bodyEnc}`;
      
    window.open(mailto, '_blank');
    setQuoteSuccessMsg("Client email avviato con tutti i fornitori del settore in copia nascosta (Ccn)!");
    setTimeout(() => setQuoteSuccessMsg(null), 5000);
  };

  // Open WhatsApp for single supplier in quote modal
  const handleOpenSingleSupplierWhatsApp = (supplier: SectorPriceQuoteSupplierDetail) => {
    const rawPhone = quoteSupplierPhones[supplier.supplier_id] || supplier.telefono_contatto || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    let url = supplier.whatsapp_url;
    if (cleanPhone.length >= 8) {
      const intlPhone = cleanPhone.startsWith('39') ? cleanPhone : `39${cleanPhone}`;
      const msgEncoded = encodeURIComponent(supplier.whatsapp_message);
      url = `https://wa.me/${intlPhone}?text=${msgEncoded}`;
    }
    window.open(url, '_blank');
  };

  // Open Email for single supplier in quote modal
  const handleOpenSingleSupplierEmail = (supplier: SectorPriceQuoteSupplierDetail) => {
    const email = (quoteSupplierEmails[supplier.supplier_id] || supplier.email_contatto || '').trim();
    if (!email) {
      alert("Nessun indirizzo email specificato per questo fornitore.");
      return;
    }
    const subjectEnc = encodeURIComponent(supplier.email_subject);
    const bodyEnc = encodeURIComponent(supplier.email_body);
    window.open(`mailto:${email}?subject=${subjectEnc}&body=${bodyEnc}`, '_blank');
  };

  const selectedLocObj = locations.find(l => l.id === Number(selectedLocation));

  return (
    <div className="sector-builder-container">
      
      {/* Top Banner / Hero */}
      {isMobileScreen ? (
        <div style={{ 
          padding: '12px 14px', 
          background: 'var(--bg-card)',
          border: '1px solid var(--accent-border)',
          borderRadius: 'var(--radius-lg)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          {/* Location Selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Store size={12} color="var(--accent-blue)" /> Sede di Consegna
            </label>
            <select
              value={selectedLocation}
              onChange={e => setSelectedLocation(e.target.value ? Number(e.target.value) : '')}
              style={{
                padding: '7px 10px',
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-glass)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-primary)',
                fontSize: '0.82rem',
                outline: 'none',
                width: '100%',
                boxSizing: 'border-box'
              }}
            >
              {locations.map(loc => (
                <option key={loc.id} value={loc.id} style={{ background: 'var(--bg-card)' }}>
                  {loc.nome_struttura}
                </option>
              ))}
            </select>
          </div>

          {/* Delivery Date & Notes in 2-column row */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ flex: '0 0 44%', display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={12} color="var(--status-green)" /> Data Consegna
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={e => setDeliveryDate(e.target.value)}
                style={{
                  padding: '7px 8px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none',
                  width: '100%',
                  boxSizing: 'border-box'
                }}
              />
              {pricesDate && deliveryDate !== pricesDate && (
                <span style={{ fontSize: '0.7rem', color: 'var(--status-amber, #b45309)' }}>
                  Fornitori consigliati calcolati per il {new Date(`${pricesDate}T12:00:00`).toLocaleDateString('it-IT')}: ricarica la pagina per la nuova data.
                </span>
              )}
            </div>

            <div style={{ flex: '1 1 56%', display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <FileText size={12} color="var(--warn)" /> Note
              </label>
              <input
                type="text"
                placeholder="Es. Entro le 11..."
                value={orderNotes}
                onChange={e => setOrderNotes(e.target.value)}
                style={{
                  padding: '7px 10px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none',
                  width: '100%',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel" style={{ 
          padding: '24px 30px', 
          background: 'var(--bg-card)',
          border: '1px solid var(--accent-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ 
                width: '40px', height: '40px', borderRadius: 'var(--radius-md)', 
                background: 'var(--accent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: 'none'
              }}>
                <ShoppingCart size={22} color="var(--text-on-accent)" />
              </div>
              <div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: 0, letterSpacing: '-0.02em' }}>
                  Sviluppo Ordini Settore
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '3px 0 0' }}>
                  Compila il fabbisogno merci: il sistema assegna i migliori prezzi fornitore e genera i messaggi WhatsApp pronti per i rappresentanti.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Order Header Controls */}
          <div className="sector-hero-controls">
            {/* Location Selector */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Store size={13} color="var(--accent-blue)" /> Sede di Consegna
              </label>
              <select
                value={selectedLocation}
                onChange={e => setSelectedLocation(e.target.value ? Number(e.target.value) : '')}
                style={{
                  padding: '8px 12px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  outline: 'none',
                  minWidth: '180px'
                }}
              >
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id} style={{ background: 'var(--bg-card)' }}>
                    {loc.nome_struttura}
                  </option>
                ))}
              </select>
            </div>

            {/* Delivery Date */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={13} color="var(--status-green)" /> Data Consegna Richiesta
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={e => setDeliveryDate(e.target.value)}
                style={{
                  padding: '7px 12px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  outline: 'none'
                }}
              />
            </div>

            {/* Optional Order Notes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <FileText size={13} color="var(--warn)" /> Note Consegna
              </label>
              <input
                type="text"
                placeholder="Es. Consegna entro le 11:00..."
                value={orderNotes}
                onChange={e => setOrderNotes(e.target.value)}
                style={{
                  padding: '7px 12px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  outline: 'none',
                  minWidth: '200px'
                }}
              />
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div style={{ padding: '14px 18px', borderRadius: 'var(--radius-md)', background: 'var(--status-red-bg)', color: 'var(--status-red)', border: '1px solid var(--crit-border)', display: 'flex', gap: '10px', alignItems: 'center' }}>
          <AlertCircle size={18} />
          <span style={{ fontSize: '0.9rem' }}>{errorMsg}</span>
        </div>
      )}

      {/* Settore / Macro-Category Pills Selector */}
      <div className="sector-pills-wrapper">
        {!isMobileScreen && (
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', marginRight: '4px', whiteSpace: 'nowrap' }}>
            Settore Attivo:
          </span>
        )}
        {MACRO_CATEGORIES
          .filter(cat => {
            if (cat.id === 'all') return allowedSectors.length > 1;
            return allowedSectors.includes(cat.id);
          })
          .map(cat => {
            const isSelected = selectedSector === cat.id;
            const count = cat.id === 'all' 
              ? products.filter(p => allowedSectors.includes(orderSector(p.category))).length 
              : products.filter(p => orderSector(p.category) === cat.id).length;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedSector(cat.id);
                  setSelectedSubcategory('all');
                }}
                style={{
                  padding: isMobileScreen ? '6px 12px' : '8px 16px',
                  borderRadius: '999px',
                  border: isSelected ? `2px solid ${cat.color}` : '1px solid var(--border-glass)',
                  background: isSelected ? 'var(--bg-elevated)' : 'var(--bg-inset)',
                  color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: isSelected ? 700 : 500,
                  fontSize: isMobileScreen ? '0.8rem' : '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: 'none',
                  transition: 'all 0.2s',
                  flexShrink: 0,
                  whiteSpace: 'nowrap'
                }}
              >
                <span>{cat.icon}</span>
                <span>{cat.id === 'all' && allowedSectors.length < 3 ? 'I miei settori' : cat.label}</span>
                <span style={{ 
                  fontSize: '0.72rem', 
                  padding: '2px 6px', 
                  borderRadius: 'var(--radius-md)', 
                  background: isSelected ? cat.color : 'var(--bg-elevated)',
                  color: isSelected ? 'var(--bg-app)' : 'inherit',
                  fontWeight: 700
                }}>
                  {count}
                </span>
              </button>
            );
          })}
      </div>

      {/* Search & Subcategory Bar */}
      <div className="glass-panel" style={{ 
        padding: isMobileScreen ? '10px 12px' : '16px 20px', 
        display: 'flex', 
        gap: '8px', 
        flexDirection: isMobileScreen ? 'column' : 'row',
        alignItems: isMobileScreen ? 'stretch' : 'center',
        width: '100%',
        boxSizing: 'border-box',
        minWidth: 0
      }}>
        {/* Search Input */}
        <div style={{ position: 'relative', flex: isMobileScreen ? 'none' : '1 1 280px', width: '100%', minWidth: 0 }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input
            type="text"
            placeholder="Cerca per nome informale, prodotto, sottocategoria, SKU, marca o fornitore..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px 12px 8px 36px',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              outline: 'none'
            }}
          />
        </div>

        {/* Subcategory dropdown and product count & Add Product Action */}
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          gap: '8px',
          flexWrap: 'wrap',
          width: '100%',
          minWidth: 0
        }}>
          {subcategories.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: isMobileScreen ? '1 1 100%' : 'initial', minWidth: 0 }}>
              <Filter size={13} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
              <select
                value={selectedSubcategory}
                onChange={e => setSelectedSubcategory(e.target.value)}
                style={{
                  padding: '6px 10px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none',
                  cursor: 'pointer',
                  width: '100%',
                  textOverflow: 'ellipsis'
                }}
              >
                <option value="all" style={{ background: 'var(--bg-card)' }}>Tutte le sottocategorie ({subcategories.length})</option>
                {subcategories.map(sub => (
                  <option key={sub} value={sub} style={{ background: 'var(--bg-card)' }}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Button to Import / Add New Product and Request Quotes */}
          <button
            type="button"
            onClick={handleOpenAddProduct}
            style={{
              padding: isMobileScreen ? '7px 12px' : '8px 14px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--accent-border)',
              background: 'var(--accent-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: isMobileScreen ? 'center' : 'flex-start',
              gap: '6px',
              boxShadow: 'none',
              whiteSpace: 'nowrap',
              width: isMobileScreen ? '100%' : 'auto',
              transition: 'all 0.2s'
            }}
            title="Aggiungi nuovo articolo al catalogo e invia richiesta di prezzo ai fornitori del settore"
          >
            <Plus size={15} color="var(--accent-text)" />
            <span>Nuovo Prodotto / Preventivo</span>
            <Sparkles size={13} color="var(--warn)" />
          </button>

          <div style={{ 
            color: 'var(--text-secondary)', 
            fontSize: '0.8rem', 
            marginLeft: isMobileScreen ? '0' : 'auto',
            width: isMobileScreen ? '100%' : 'auto',
            textAlign: isMobileScreen ? 'right' : 'left',
            whiteSpace: 'nowrap'
          }}>
            Visualizzati: <strong>{visibleProducts.length}</strong> di <strong>{filteredProducts.length}</strong>
          </div>
        </div>
      </div>

      {/* Promozione Acqua 5+1 Banner Interattivo */}
      {basketStats.totalWaterBoxes > 0 && (
        <div className="glass-panel" style={{
          padding: '16px 20px',
          background: basketStats.waterFreebies > 0 
            ? 'var(--ok-bg)'
            : 'var(--accent-bg)',
          border: basketStats.waterFreebies > 0 ? '1px solid var(--ok)' : '1px solid var(--accent-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          boxShadow: 'none'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '42px', height: '42px', borderRadius: 'var(--radius-lg)',
              background: basketStats.waterFreebies > 0 ? 'var(--ok)' : 'var(--accent)',
              color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.25rem', boxShadow: 'none'
            }}>
              🎁
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>Promozione Acqua 5+1 (1 Box Omaggio ogni 5 Box)</span>
                <span style={{
                  padding: '2px 8px', borderRadius: 'var(--radius-sm)',
                  background: basketStats.waterFreebies > 0 ? 'var(--ok-bg)' : 'var(--accent-bg)',
                  color: basketStats.waterFreebies > 0 ? 'var(--ok)' : 'var(--accent-text)',
                  fontSize: '0.75rem', fontWeight: 700
                }}>
                  {basketStats.totalWaterBoxes} box ordinati
                </span>
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                {basketStats.waterFreebies > 0 ? (
                  <>
                    🎉 Complimenti! Hai maturato <strong style={{ color: 'var(--ok)' }}>{basketStats.waterFreebies} {basketStats.waterFreebies === 1 ? 'box' : 'box'} in OMAGGIO</strong> (€ 0,00)!
                    {basketStats.totalWaterBoxes % 5 !== 0 && (
                      <span style={{ marginLeft: '4px', opacity: 0.9 }}>
                        (Aggiungi ancora {basketStats.waterMissingForNext} box per sbloccare il prossimo omaggio)
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    Mancano solo <strong style={{ color: 'var(--accent-text)' }}>{basketStats.waterMissingForNext} {basketStats.waterMissingForNext === 1 ? 'box' : 'box'}</strong> di acqua per ricevere <strong>1 BOX IN OMAGGIO</strong>!
                  </>
                )}
              </div>
            </div>
          </div>

          {basketStats.waterFreebies > 0 && basketStats.waterProductsInBasket.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Referenza omaggio:</span>
              <select
                value={selectedWaterFreebieId || basketStats.waterProductsInBasket[0]?.id}
                onChange={e => setSelectedWaterFreebieId(Number(e.target.value))}
                style={{
                  padding: '6px 12px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--ok)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {basketStats.waterProductsInBasket.map(wp => (
                  <option key={wp.id} value={wp.id} style={{ background: 'var(--bg-card)' }}>
                    {wp.order_name || wp.canonical_name} (Omaggio)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Products Catalog Cards Grid */}
      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          <RefreshCw className="spinner" size={28} style={{ margin: '0 auto 12px' }} />
          <div>Caricamento catalogo prodotti e listini in corso...</div>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="glass-panel" style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          <Boxes size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <h3 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>Nessun prodotto trovato</h3>
          <p style={{ fontSize: '0.85rem', margin: 0 }}>Prova a modificare i filtri di ricerca o il settore selezionato.</p>
        </div>
      ) : (
        <>
        <div className="sector-order-grid">
          {visibleProducts.map(prod => {
            const currentQty = quantities[prod.id] || 0;
            const hasQty = currentQty > 0;
            const effSup = getEffectiveSupplier(prod);
            const unitPrice = effSup.price;
            const lineTotal = unitPrice ? unitPrice * currentQty : 0;
            const isSelectedSup = !!selectedSuppliers[prod.id];

            const productOffers = prod.offers ? Object.values(prod.offers) : [];
            const variantSupplierIds = new Set((prod.variant_offers || []).map(o => o.supplier_id));
            const legacyProductOffers = productOffers.filter(o => !variantSupplierIds.has(o.supplier_id));
            const offerSupplierIds = new Set([...productOffers.map(o => o.supplier_id), ...variantSupplierIds]);

            return (
              <div
                key={prod.id}
                className="sector-order-product-card"
                style={{
                  padding: isMobileScreen ? '12px 14px' : '16px 18px',
                  borderRadius: 'var(--radius-lg)',
                  border: hasQty ? '1px solid var(--accent-blue)' : '1px solid var(--border-glass)',
                  background: hasQty ? 'var(--accent-bg)' : 'var(--bg-inset)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '10px',
                  boxShadow: 'none',
                  transition: 'all 0.2s',
                  width: '100%',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                  minWidth: 0,
                  overflow: 'hidden'
                }}
              >
                {/* Product Title & Badges */}
                <div style={{ width: '100%', minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)', lineHeight: '1.3', wordBreak: 'break-word' }}>
                        {prod.order_name || prod.canonical_name}
                      </div>
                      {prod.order_name && prod.canonical_name !== prod.order_name && (
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', marginTop: '2px', wordBreak: 'break-word' }}>
                          {prod.canonical_name}
                        </div>
                      )}
                    </div>

                    {hasQty && (
                      <span style={{ 
                        padding: '3px 8px', 
                        borderRadius: 'var(--radius-sm)', 
                        background: 'var(--accent-blue)', 
                        color: 'var(--text-primary)', 
                        fontSize: '0.75rem', 
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}>
                        {currentQty} {getEffectiveUom(prod)}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px', fontSize: '0.75rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      SKU: <code>{prod.sku_interno || 'N/D'}</code>
                    </span>
                    {prod.subcategory && (
                      <>
                        <span style={{ color: 'var(--text-muted)' }}>•</span>
                        <span style={{ color: 'var(--accent-text)' }}>{prod.subcategory}</span>
                      </>
                    )}
                    {isWaterProduct(prod) && (
                      <>
                        <span style={{ color: 'var(--text-muted)' }}>•</span>
                        <span style={{ 
                          color: 'var(--ok)', 
                          background: 'var(--ok-bg)', 
                          padding: '1px 6px', 
                          borderRadius: 'var(--radius-sm)', 
                          fontWeight: 700,
                          fontSize: '0.7rem' 
                        }}>
                          🎁 Promo 5+1
                        </span>
                      </>
                    )}
                  </div>

                  {/* Recommended / Selected Supplier & Price info */}
                  <div style={{ 
                    marginTop: '8px', 
                    padding: '6px 8px', 
                    borderRadius: 'var(--radius-md)', 
                    background: 'var(--bg-inset)', 
                    border: isSelectedSup ? '1px solid var(--accent-border)' : '1px solid var(--line)',
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center', 
                    gap: '6px',
                    fontSize: '0.8rem',
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flex: '1 1 0', minWidth: 0, overflow: 'hidden' }}>
                      <Truck size={13} color={isSelectedSup ? 'var(--accent-blue)' : 'var(--text-secondary)'} style={{ flexShrink: 0 }} />
                      <select
                        value={effSup.offer_id ? `off:${effSup.offer_id}` : effSup.supplier_id ? `sup:${effSup.supplier_id}` : ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setSelectedSuppliers(prev => {
                              const next = { ...prev };
                              delete next[prod.id];
                              return next;
                            });
                            return;
                          }
                          if (val.startsWith('off:')) {
                            const variant = prod.variant_offers?.find(off => off.offer_id === val.slice(4));
                            if (!variant) return;
                            setSelectedSuppliers(prev => ({ ...prev, [prod.id]: {
                              supplier_id: variant.supplier_id, supplier_name: variant.supplier_name,
                              price: variant.price, offer_id: variant.offer_id,
                            } }));
                            return;
                          }
                          const sId = Number(val.replace(/^sup:/, ''));
                          const matchingOffer = prod.offers ? prod.offers[String(sId)] : null;
                          const matchingSup = allSuppliers.find(s => s.id === sId);
                          setSelectedSuppliers(prev => ({
                            ...prev,
                            [prod.id]: {
                              supplier_id: sId,
                              supplier_name: matchingOffer?.supplier_name || matchingSup?.nome_azienda || `Fornitore #${sId}`,
                              price: matchingOffer ? matchingOffer.price : (prod.prezzo_listino ?? null),
                              offer_id: null,
                            }
                          }));
                        }}
                        style={{
                          background: isSelectedSup ? 'var(--accent-bg)' : 'var(--bg-elevated)',
                          border: isSelectedSup ? '1px solid var(--accent-border)' : '1px solid var(--line)',
                          borderRadius: 'var(--radius-sm)',
                          color: isSelectedSup ? 'var(--accent-text)' : 'var(--text-primary)',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          padding: '3px 4px',
                          outline: 'none',
                          cursor: 'pointer',
                          width: '100%',
                          minWidth: 0,
                          maxWidth: '100%',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden',
                          whiteSpace: 'nowrap'
                        }}
                        title="Cambia fornitore per questo articolo"
                      >
                        {/* Option when no supplier id or default */}
                        {(!effSup.supplier_id || (!productOffers.some(o => o.supplier_id === effSup.supplier_id) && !allSuppliers.some(s => s.id === effSup.supplier_id))) && (
                          <option value="" style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                            {effSup.supplier_name || 'Seleziona fornitore'}
                          </option>
                        )}

                        {/* Offers with known prices first */}
                        {(prod.variant_offers?.length || 0) > 0 && (
                          <optgroup label="Marche e formati approvati · prezzo a confezione" style={{ background: 'var(--bg-card)', color: 'var(--accent-text)' }}>
                            {prod.variant_offers!.map(off => (
                              <option key={off.offer_id} value={`off:${off.offer_id}`} style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                                {off.supplier_name} · {off.brand ? off.brand + ' · ' : ''}{off.description} · € {off.price.toFixed(2)}/conf
                                {off.comparison_price != null && off.comparison_unit ? ` · € ${off.comparison_price.toFixed(2)}/${off.comparison_unit}` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {legacyProductOffers.length > 0 && (
                          <optgroup label="Offerte e listini" style={{ background: 'var(--bg-card)', color: 'var(--accent-text)' }}>
                            {legacyProductOffers.map(off => (
                              <option key={off.supplier_id} value={`sup:${off.supplier_id}`} style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                                {off.supplier_name} {off.price > 0 ? `(€ ${off.price.toFixed(2)})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}

                        {/* Other active suppliers */}
                        {allSuppliers.filter(s => !offerSupplierIds.has(s.id)).length > 0 && (
                          <optgroup label="Tutti i fornitori" style={{ background: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
                            {allSuppliers.filter(s => !offerSupplierIds.has(s.id)).map(sup => (
                              <option key={sup.id} value={`sup:${sup.id}`} style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                                {sup.nome_azienda}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    {unitPrice !== null && unitPrice !== undefined ? (
                      <div style={{ textAlign: 'right', flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 700, color: 'var(--status-green)', fontSize: '0.82rem', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                          € {unitPrice.toFixed(2)} <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 400 }}>/{getEffectiveUom(prod)}</span>
                        </div>
                        {hasQty && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--accent-text)', fontWeight: 700, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                            Tot: € {lineTotal.toFixed(2)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', flexShrink: 0, whiteSpace: 'nowrap' }}>A listino</div>
                    )}
                  </div>
                </div>

                {/* Quantity Controls & UoM Selector */}
                <div style={{ width: '100%', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
                    <button
                      type="button"
                      onClick={() => handleAddPreset(prod.id, -1)}
                      disabled={currentQty <= 0}
                      style={{
                        width: '34px', height: '34px', minWidth: '34px', flexShrink: 0, borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-glass)',
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: currentQty <= 0 ? 'not-allowed' : 'pointer',
                        opacity: currentQty <= 0 ? 0.3 : 1
                      }}
                    >
                      <Minus size={14} />
                    </button>

                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={currentQty === 0 ? '' : currentQty}
                      placeholder="0"
                      onChange={e => handleQtyChange(prod.id, parseFloat(e.target.value) || 0)}
                      style={{
                        flex: '1 1 0',
                        width: '100%',
                        minWidth: '40px',
                        boxSizing: 'border-box',
                        padding: '6px 4px',
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: '1rem',
                        background: hasQty ? 'var(--accent-bg)' : 'var(--bg-inset)',
                        border: hasQty ? '1px solid var(--accent-blue)' : '1px solid var(--border-glass)',
                        borderRadius: 'var(--radius-md)',
                        color: hasQty ? 'var(--accent-text)' : 'var(--text-primary)',
                        outline: 'none'
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => handleAddPreset(prod.id, 1)}
                      style={{
                        width: '34px', height: '34px', minWidth: '34px', flexShrink: 0, borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-glass)',
                        background: 'var(--accent-bg)',
                        color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <Plus size={14} />
                    </button>

                    {/* UoM Select Dropdown */}
                    <select
                      value={getEffectiveUom(prod)}
                      disabled={!!effSup.offer_id}
                      onChange={e => setSelectedUoms(prev => ({ ...prev, [prod.id]: e.target.value }))}
                      title="Unità di misura"
                      style={{
                        padding: '6px 6px',
                        flexShrink: 0,
                        minWidth: '50px',
                        maxWidth: '75px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--accent-bg)',
                        border: '1px solid var(--accent-border)',
                        color: 'var(--accent-text)',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      {effSup.offer_id ? <option value="conf">conf</option> : getSectorUoms(prod.category).map(u => (
                        <option key={u.id} value={u.id} style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                          {u.short}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quick Preset Buttons */}
                  <div style={{ display: 'flex', gap: '5px', marginTop: '8px', width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                    {[1, 5, 10, 20].map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddPreset(prod.id, preset)}
                        style={{
                          flex: '1 1 0',
                          minWidth: 0,
                          padding: '4px 0',
                          fontSize: '0.75rem',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--line)',
                          background: 'var(--bg-inset)',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        +{preset}
                      </button>
                    ))}
                    {hasQty && (
                      <button
                        type="button"
                        onClick={() => handleQtyChange(prod.id, 0)}
                        title="Azzera quantità"
                        style={{
                          flexShrink: 0,
                          padding: '4px 8px',
                          fontSize: '0.75rem',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--crit-border)',
                          background: 'var(--crit-bg)',
                          color: 'var(--status-red)',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>

                  {/* Single-Click RFQ Trigger for this product */}
                  <div style={{ marginTop: '8px', display: 'flex', width: '100%' }}>
                    <button
                      type="button"
                      onClick={() => handleOpenPriceQuote(prod)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--info-border)',
                        background: 'var(--info-bg)',
                        color: 'var(--info)',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        transition: 'all 0.2s',
                        width: '100%',
                        boxSizing: 'border-box',
                        justifyContent: 'center',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                      title="Invia richiesta di quotazione prezzo a tutti i fornitori abilitati nel settore"
                    >
                      <Send size={11} color="var(--info)" style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Richiedi Prezzo Fornitori Settore</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {hiddenProductCount > 0 && (
          <div style={{ textAlign: 'center', margin: '20px 0' }}>
            <button
              type="button"
              className="btn"
              onClick={() => setVisibleProductCount(count => count + PRODUCTS_PER_BATCH)}
            >
              Mostra altri {Math.min(PRODUCTS_PER_BATCH, hiddenProductCount)} ({hiddenProductCount} rimanenti)
            </button>
          </div>
        )}
        </>
      )}

      {/* Floating Bottom Action Bar for Cart */}
      {basketItems.length > 0 && (
        <div 
          className="order-floating-bar"
          style={isMobileScreen ? {
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            width: '100%',
            maxWidth: '100vw',
            margin: 0,
            transform: 'none',
            borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
            border: 'none',
            borderTop: '1px solid var(--accent-border)',
            background: 'var(--bg-card)',
            padding: '8px 12px calc(8px + env(safe-area-inset-bottom, 12px)) 12px',
            boxShadow: 'var(--shadow-pop)',
            zIndex: 9999,
            boxSizing: 'border-box'
          } : undefined}
        >
          {/* MOBILE EXPANDABLE DETAILS DRAWER */}
          {mobileDetailsOpen && (
            <div className="order-floating-bar-mobile-drawer">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Store size={14} color="var(--accent-blue)" />
                  <span>{selectedLocObj?.nome_struttura || 'Sede di Consegna'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDetailsOpen(false)}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-secondary)',
                    padding: '4px 8px',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <span>Chiudi</span>
                  <ChevronDown size={14} />
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--bg-inset)', padding: '3px 8px', borderRadius: 'var(--radius-sm)' }}>
                  <Calendar size={12} color="var(--status-green)" /> Consegna: <strong style={{ color: 'var(--text-primary)' }}>{deliveryDate}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--accent-bg)', color: 'var(--accent-text)', padding: '3px 8px', borderRadius: 'var(--radius-sm)' }}>
                  <Truck size={12} /> {basketStats.supplierCount} {basketStats.supplierCount === 1 ? 'fornitore' : 'fornitori'}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
                <button
                  type="button"
                  onClick={handleResetBasket}
                  style={{
                    background: 'var(--crit-bg)',
                    border: '1px solid var(--crit-border)',
                    color: 'var(--status-red)',
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer'
                  }}
                >
                  <Trash2 size={13} /> Svuota Carrello
                </button>

                {basketStats.estimatedTotal > 0 && (
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--status-green)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                    Spesa: € {basketStats.estimatedTotal.toFixed(2)}
                  </div>
                )}
              </div>
            </div>
          )}

          {isMobileScreen ? (
            /* MOBILE COMPACT BAR ROW (<= 1024px) */
            <div className="order-floating-bar-mobile-only" style={{ width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div 
                onClick={() => setMobileDetailsOpen(prev => !prev)}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '8px', 
                  cursor: 'pointer', 
                  flex: 1, 
                  minWidth: 0,
                  padding: '4px 6px',
                  borderRadius: 'var(--radius-md)',
                  background: mobileDetailsOpen ? 'var(--accent-bg)' : 'transparent',
                  transition: 'background 0.2s'
                }}
              >
                <div style={{
                  width: '34px', height: '34px', borderRadius: 'var(--radius-md)',
                  background: 'var(--ok)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: 'none',
                  flexShrink: 0
                }}>
                  <ShoppingCart size={16} color="var(--text-on-accent)" />
                </div>
                <div style={{ minWidth: 0, overflow: 'hidden', flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span>{basketStats.totalItems} prod.</span>
                    <span style={{ color: 'var(--accent-text)', fontWeight: 600, fontSize: '0.78rem' }}>({basketStats.totalUnits} c.)</span>
                    {basketStats.waterFreebies > 0 && (
                      <span style={{ 
                        background: 'var(--ok-bg)', 
                        color: 'var(--ok)', 
                        padding: '1px 4px', 
                        borderRadius: 'var(--radius-sm)', 
                        fontSize: '0.7rem', 
                        fontWeight: 700 
                      }}>
                        +{basketStats.waterFreebies}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '1px' }}>
                    <span style={{ color: 'var(--status-green)', fontWeight: 700 }}>
                      € {basketStats.estimatedTotal.toFixed(2)}
                    </span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}>
                      · {basketStats.supplierCount} {basketStats.supplierCount === 1 ? 'forn.' : 'forn.'}
                    </span>
                  </div>
                </div>

                <div style={{
                  color: mobileDetailsOpen ? 'var(--accent-text)' : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '2px 4px',
                  flexShrink: 0
                }}>
                  {mobileDetailsOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={draftProcessing}
                onClick={handleProcessOrder}
                style={{
                  padding: '9px 14px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  background: 'var(--accent)',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  flexShrink: 0,
                  boxShadow: 'none'
                }}
              >
                {draftProcessing ? (
                  <>
                    <RefreshCw className="spinner" size={14} />
                    <span>Invio...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>Elabora</span>
                    <ArrowRight size={13} />
                  </>
                )}
              </button>
            </div>
          ) : (
            /* DESKTOP ROW (> 1024px) */
            <div className="order-floating-bar-desktop-only" style={{ width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0, flex: 1 }}>
                <div style={{
                  width: '42px', height: '42px', borderRadius: 'var(--radius-lg)',
                  background: 'var(--ok)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: 'none',
                  flexShrink: 0
                }}>
                  <ShoppingCart size={20} color="var(--text-on-accent)" />
                </div>

                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                      Fabbisogno: {basketStats.totalItems} {basketStats.totalItems === 1 ? 'prodotto' : 'prodotti'} ({basketStats.totalUnits} colli)
                    </span>
                    <span style={{ 
                      padding: '2px 8px', borderRadius: 'var(--radius-sm)', 
                      background: 'var(--accent-bg)', color: 'var(--accent-text)', 
                      fontSize: '0.75rem', fontWeight: 700 
                    }}>
                      {basketStats.supplierCount} {basketStats.supplierCount === 1 ? 'fornitore' : 'fornitori'} coinvolti
                    </span>
                    {basketStats.waterFreebies > 0 && (
                      <span style={{ 
                        padding: '2px 8px', borderRadius: 'var(--radius-sm)', 
                        background: 'var(--ok-bg)', color: 'var(--ok)', 
                        fontSize: '0.75rem', fontWeight: 700,
                        border: '1px solid var(--ok-border)'
                      }}>
                        🎁 +{basketStats.waterFreebies} {basketStats.waterFreebies === 1 ? 'box omaggio' : 'box omaggio'}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Destinazione: <strong>{selectedLocObj?.nome_struttura || 'Sede'}</strong> · Consegna: <strong>{deliveryDate}</strong>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                {basketStats.estimatedTotal > 0 && (
                  <div style={{ textAlign: 'right', marginRight: '4px' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Spesa stimata</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--status-green)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                      € {basketStats.estimatedTotal.toFixed(2)}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResetBasket}
                  style={{ padding: '9px 14px', fontSize: '0.82rem' }}
                >
                  Azzera
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={draftProcessing}
                  onClick={handleProcessOrder}
                  style={{
                    padding: '11px 22px',
                    fontSize: '0.92rem',
                    fontWeight: 700,
                    background: 'var(--accent)',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: 'none'
                  }}
                >
                  {draftProcessing ? (
                    <>
                      <RefreshCw className="spinner" size={16} />
                      <span>Elaborazione...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>Elabora Ordine & WhatsApp</span>
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* RESOLUTION SECTION: Separate Supplier Bundles with WhatsApp Buttons */}
      {draftResult && (
        <div id="order-resolution-summary" className="glass-panel" style={{ 
          padding: '30px', 
          marginTop: '20px',
          background: 'var(--bg-card)',
          border: '1px solid var(--status-green)',
          boxShadow: 'none'
        }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '20px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--status-green)', fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <CheckCircle2 size={18} /> Ordine Elaborato con Successo
              </div>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '6px 0 0' }}>
                Buoni d'Ordine Suddivisi per Fornitore ({draftResult.fornitori_ordini.length})
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '4px 0 0' }}>
                Clicca sul pulsante verde <strong>"Invia su WhatsApp"</strong> di ciascun fornitore per inviare l'ordine istantaneamente al rispettivo rappresentante.
              </p>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Totale Complessivo Ordine</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--status-green)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                € {draftResult.totale_complessivo.toFixed(2)} <span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-secondary)' }}>+ IVA</span>
              </div>
            </div>
          </div>

          {saveSuccessMsg && (
            <div style={{ marginTop: '20px', padding: '16px 20px', borderRadius: 'var(--radius-md)', background: 'var(--ok-bg)', color: 'var(--status-green)', border: '1px solid var(--status-green)', fontWeight: 600 }}>
              {saveSuccessMsg}
            </div>
          )}

          {/* Supplier Cards List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', marginTop: '24px' }}>
            {draftResult.fornitori_ordini.map((bundle, idx) => {
              const isCopied = copiedSupplierId === bundle.fornitore_id;

              return (
                <div 
                  key={bundle.fornitore_id}
                  style={{
                    padding: '24px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-glass)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '18px'
                  }}
                >
                  {/* Supplier Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ 
                        width: '36px', height: '36px', borderRadius: 'var(--radius-md)', 
                        background: 'var(--accent-bg)', color: 'var(--accent-text)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: '0.9rem'
                      }}>
                        #{idx + 1}
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>
                          {bundle.fornitore_nome}
                        </h3>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          {bundle.numero_articoli} articoli · {bundle.totale_colli} colli complessivi
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Importo Fornitore</div>
                        <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                          € {bundle.totale_ordine.toFixed(2)}
                        </div>
                      </div>

                      {/* Phone override input */}
                      <div style={{ position: 'relative', width: '160px' }}>
                        <Phone size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                        <input
                          type="text"
                          placeholder="Tel. WhatsApp..."
                          value={supplierPhones[bundle.fornitore_id] || bundle.telefono_contatto || ''}
                          onChange={e => setSupplierPhones({ ...supplierPhones, [bundle.fornitore_id]: e.target.value })}
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            padding: '8px 8px 8px 30px',
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border-glass)',
                            borderRadius: 'var(--radius-md)',
                            color: 'var(--text-primary)',
                            fontSize: '0.8rem',
                            outline: 'none'
                          }}
                        />
                      </div>

                      {/* Copy WhatsApp text button */}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleCopyWhatsApp(bundle.fornitore_id, bundle.whatsapp_message)}
                        style={{ padding: '9px 14px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        {isCopied ? <Check size={15} color="var(--status-green)" /> : <Copy size={15} />}
                        <span>{isCopied ? 'Copiato!' : 'Copia Testo'}</span>
                      </button>

                      {/* MAIN WHATSAPP BUTTON */}
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsApp(bundle)}
                        style={{
                          padding: '10px 20px',
                          borderRadius: 'var(--radius-md)',
                          border: 'none',
                          background: '#25D366',
                          color: 'var(--text-primary)',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          cursor: 'pointer',
                          boxShadow: 'none',
                          transition: 'all 0.2s'
                        }}
                      >
                        <MessageSquare size={17} />
                        <span>Invia a {bundle.fornitore_nome.split(' ')[0]} su WhatsApp</span>
                        <ExternalLink size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glass)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-inset)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                          <th style={{ padding: '10px 14px' }}>Articolo</th>
                          <th style={{ padding: '10px 14px', textAlign: 'center' }}>Codice Fornitore</th>
                          <th style={{ padding: '10px 14px', textAlign: 'center' }}>Quantità</th>
                          <th style={{ padding: '10px 14px', textAlign: 'right' }}>Prezzo Unitario</th>
                          <th style={{ padding: '10px 14px', textAlign: 'right' }}>Subtotale</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bundle.items.map((it, iIdx) => {
                          const isFreebie = it.is_omaggio || it.prezzo_unitario === 0;
                          return (
                            <tr key={iIdx} style={{ borderTop: '1px solid var(--line)', background: isFreebie ? 'var(--ok-bg)' : 'transparent' }}>
                              <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span>{it.nome_prodotto}{it.variante ? ` · ${it.variante}` : ''}</span>
                                  {isFreebie && (
                                    <span style={{
                                      padding: '2px 8px', borderRadius: 'var(--radius-sm)',
                                      background: 'var(--ok-bg)', color: 'var(--ok)',
                                      fontSize: '0.72rem', fontWeight: 700, border: '1px solid var(--ok-border)'
                                    }}>
                                      🎁 OMAGGIO (Promo 5+1)
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '10px 14px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                <code>{it.codice_fornitore?.startsWith('OFF-') || it.codice_fornitore?.startsWith('SG-') ? it.sku_interno || '—' : it.codice_fornitore || it.sku_interno || '—'}</code>
                              </td>
                              <td style={{ padding: '10px 14px', textAlign: 'center', fontWeight: 700, color: isFreebie ? 'var(--ok)' : 'var(--accent-text)' }}>
                                {it.quantita} {it.uom}
                              </td>
                              <td style={{ padding: '10px 14px', textAlign: 'right', color: isFreebie ? 'var(--ok)' : 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                                {isFreebie ? <strong style={{ color: 'var(--ok)' }}>GRATIS (€ 0,00)</strong> : `€ ${it.prezzo_unitario.toFixed(2)}`}
                              </td>
                              <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: isFreebie ? 'var(--ok)' : 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                                {isFreebie ? <strong style={{ color: 'var(--ok)' }}>€ 0,00</strong> : `€ ${it.subtotale.toFixed(2)}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Preview of the formatted WhatsApp text box */}
                  <details style={{ background: 'var(--bg-inset)', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent-blue)' }}>
                      👁️ Mostra anteprima del messaggio formattato
                    </summary>
                    <pre style={{ 
                      marginTop: '10px', 
                      padding: '12px', 
                      background: 'var(--bg-inset)', 
                      borderRadius: 'var(--radius-sm)', 
                      whiteSpace: 'pre-wrap', 
                      color: 'var(--ok)', 
                      fontSize: '0.8rem',
                      fontFamily: 'monospace'
                    }}>
                      {bundle.whatsapp_message}
                    </pre>
                  </details>
                </div>
              );
            })}
          </div>

          {/* Bottom Save DB Button */}
          <div style={{ marginTop: '30px', display: 'flex', justifyContent: 'flex-end', gap: '14px', alignItems: 'center', borderTop: '1px solid var(--border-glass)', paddingTop: '20px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Vuoi memorizzare questi ordini per la riconciliazione automatica con le fatture elettroniche future?
            </span>
            <button
              type="button"
              className="btn btn-primary"
              disabled={savingOrders || !!saveSuccessMsg}
              onClick={handleSaveOrdersToDb}
              style={{
                padding: '12px 24px',
                fontSize: '0.95rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              {savingOrders ? <RefreshCw className="spinner" size={16} /> : <FileText size={16} />}
              <span>{saveSuccessMsg ? '✓ Ordini Registrati' : 'Salva Ordini nel Gestionale'}</span>
            </button>
          </div>

        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 1: IMPORTA / AGGIUNGI NUOVO PRODOTTO NEL SELETTORE
      ───────────────────────────────────────────────────────────── */}
      {isAddProductModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'var(--bg-overlay)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--accent-border)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: '650px',
            maxHeight: '92vh',
            overflowY: 'auto',
            boxShadow: 'var(--shadow-pop)',
            padding: '24px',
            color: 'var(--text-primary)',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '42px', height: '42px', borderRadius: 'var(--radius-lg)',
                  background: 'var(--accent)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: 'none'
                }}>
                  <Plus size={22} color="var(--text-on-accent)" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                    Nuovo Prodotto nel Selettore
                  </h3>
                  <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Aggiungi l'articolo al catalogo e invia la richiesta di prezzo ai fornitori del settore.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddProductModalOpen(false)}
                style={{
                  background: 'var(--bg-elevated)',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-secondary)',
                  padding: '6px',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Product Canonical Name */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-text)' }}>
                  Nome Prodotto Completo / Canonico *
                </label>
                <input
                  type="text"
                  placeholder="Es. Gin Mare 70cl, Bicchieri Monouso 200cc..."
                  value={newProductForm.canonical_name}
                  onChange={e => setNewProductForm({ ...newProductForm, canonical_name: e.target.value })}
                  style={{
                    padding: '10px 14px',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none'
                  }}
                  autoFocus
                />
              </div>

              {/* Order Rapido Name & SKU */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Nome informale / rapido per gli ordini
                  </label>
                  <input
                    type="text"
                    placeholder="Es. GIN MARE, BICCHIERI 200..."
                    value={newProductForm.order_name}
                    onChange={e => setNewProductForm({ ...newProductForm, order_name: e.target.value })}
                    style={{
                      padding: '9px 12px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Brand / Marchio
                  </label>
                  <input
                    type="text"
                    placeholder="Es. San Benedetto, San Bernardo..."
                    value={newProductForm.brand}
                    onChange={e => setNewProductForm({ ...newProductForm, brand: e.target.value })}
                    style={{
                      padding: '9px 12px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              {/* Category / Settore Pills Selector */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-text)' }}>
                  Settore / Categoria di Appartenenza *
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {MACRO_CATEGORIES.filter(c => c.id !== 'all').map(cat => {
                    const isSel = newProductForm.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          const uoms = getSectorUoms(cat.id);
                          setNewProductForm({ 
                            ...newProductForm, 
                            category: cat.id,
                            comparison_unit: uoms[0]?.id || 'CT'
                          });
                        }}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '999px',
                          border: isSel ? `2px solid ${cat.color}` : '1px solid var(--border-glass)',
                          background: isSel ? 'var(--bg-elevated)' : 'var(--bg-inset)',
                          color: isSel ? 'var(--text-primary)' : 'var(--text-secondary)',
                          fontSize: '0.82rem',
                          fontWeight: isSel ? 700 : 500,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.2s'
                        }}
                      >
                        <span>{cat.icon}</span>
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subcategory & Unit of Measure */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Sottocategoria
                  </label>
                  <input
                    type="text"
                    placeholder="Es. Birre, Detergenza, Bibite..."
                    value={newProductForm.subcategory}
                    onChange={e => setNewProductForm({ ...newProductForm, subcategory: e.target.value })}
                    style={{
                      padding: '9px 12px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Unità di Misura d'Ordine *
                  </label>
                  <select
                    value={newProductForm.comparison_unit}
                    onChange={e => setNewProductForm({ ...newProductForm, comparison_unit: e.target.value })}
                    style={{
                      padding: '9px 12px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--accent-text)',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    {getSectorUoms(newProductForm.category).map(u => (
                      <option key={u.id} value={u.id} style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quantity to add to cart & SKU */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ok)' }}>
                    Quantità Iniziale nel Carrello
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Es. 1"
                    value={newProductForm.initial_quantity}
                    onChange={e => setNewProductForm({ ...newProductForm, initial_quantity: parseFloat(e.target.value) || '' })}
                    style={{
                      padding: '9px 12px',
                      background: 'var(--ok-bg)',
                      border: '1px solid var(--ok-border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--ok)',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                      outline: 'none'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Codice SKU Interno (Opzionale)
                  </label>
                  <input
                    type="text"
                    placeholder="Auto-generato se vuoto"
                    value={newProductForm.sku_interno}
                    onChange={e => setNewProductForm({ ...newProductForm, sku_interno: e.target.value })}
                    style={{
                      padding: '9px 12px',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsAddProductModalOpen(false)}
                disabled={savingProduct}
                style={{ padding: '10px 16px', fontSize: '0.85rem' }}
              >
                Annulla
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleSaveNewProduct(false)}
                disabled={savingProduct || !newProductForm.canonical_name.trim()}
                style={{ padding: '10px 18px', fontSize: '0.85rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {savingProduct ? <RefreshCw className="spinner" size={14} /> : <FileText size={14} />}
                <span>Salva nel Catalogo</span>
              </button>

              {/* UNICO TASTO: SALVA E RICHIEDI PREZZO A TUTTI I FORNITORI DEL SETTORE */}
              <button
                type="button"
                onClick={() => handleSaveNewProduct(true)}
                disabled={savingProduct || !newProductForm.canonical_name.trim()}
                style={{
                  padding: '11px 22px',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  background: 'var(--accent)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: savingProduct || !newProductForm.canonical_name.trim() ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: 'none',
                  opacity: savingProduct || !newProductForm.canonical_name.trim() ? 0.6 : 1,
                  transition: 'all 0.2s'
                }}
              >
                {savingProduct ? <RefreshCw className="spinner" size={16} /> : <Send size={16} />}
                <span>Salva e Richiedi Prezzo a Tutti i Fornitori 🚀</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 2: RICHIESTA PREZZO MULTI-FORNITORE SETTORE (RFQ)
      ───────────────────────────────────────────────────────────── */}
      {isPriceQuoteModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'var(--bg-overlay)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--info-border)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: '780px',
            maxHeight: '92vh',
            overflowY: 'auto',
            boxShadow: 'var(--shadow-pop)',
            padding: '26px',
            color: 'var(--text-primary)',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '44px', height: '44px', borderRadius: 'var(--radius-lg)',
                  background: 'var(--info)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: 'none'
                }}>
                  <Send size={22} color="var(--text-on-accent)" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 700 }}>
                    Richiesta Prezzo Fornitori del Settore
                  </h3>
                  <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Invia la richiesta di quotazione per incrociare i prezzi e agganciare nuove offerte al sistema.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPriceQuoteModalOpen(false)}
                style={{
                  background: 'var(--bg-elevated)',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-secondary)',
                  padding: '6px',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {quoteSuccessMsg && (
              <div style={{ padding: '12px 16px', borderRadius: 'var(--radius-md)', background: 'var(--ok-bg)', color: 'var(--ok)', border: '1px solid var(--ok-border)', display: 'flex', gap: '10px', alignItems: 'center' }}>
                <CheckCircle2 size={18} />
                <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{quoteSuccessMsg}</span>
              </div>
            )}

            {loadingQuote ? (
              <div style={{ padding: '50px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <RefreshCw className="spinner" size={32} style={{ margin: '0 auto 12px', color: 'var(--info)' }} />
                <div>Individuazione fornitori del settore per "{quoteProductTarget?.canonical_name || 'questo articolo'}" e generazione messaggi di quotazione...</div>
              </div>
            ) : quoteData ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                
                {/* Target Product Summary Banner */}
                <div style={{
                  padding: '14px 18px',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--info-bg)',
                  border: '1px solid var(--info-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}>
                  <div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {quoteData.canonical_name}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px', fontSize: '0.78rem', color: 'var(--info)' }}>
                      <span>Settore: <strong>{quoteData.settore_categoria}</strong></span>
                      {quoteData.sottocategoria && <span>• {quoteData.sottocategoria}</span>}
                      {quoteData.brand && <span>• Brand: {quoteData.brand}</span>}
                      <span>• UoM: <strong>{quoteData.comparison_unit}</strong></span>
                    </div>
                  </div>

                  <div style={{
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--line)',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)'
                  }}>
                    📍 Sede: <strong style={{ color: 'var(--text-primary)' }}>{quoteData.location_nome || 'Tutte'}</strong>
                  </div>
                </div>

                {/* Broadcast Master Action Bar (UNICO TASTO PER TUTTI I FORNITORI) */}
                <div style={{
                  padding: '16px 20px',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--accent-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Radio size={16} color="var(--accent-text)" />
                      <span>Invia Richiesta di Prezzo a Tutti i Fornitori del Settore ({quoteData.total_fornitori_settore})</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      💬 {quoteData.fornitori_con_whatsapp} WhatsApp · ✉️ {quoteData.fornitori_con_email} Email
                    </div>
                  </div>

                  {/* UNICO TASTO MASTER BROADCAST BUTTONS */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobileScreen ? '1fr' : '1fr 1fr', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={handleCopyBroadcastQuote}
                      style={{
                        padding: '12px 18px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid rgba(37, 211, 102, 0.4)',
                        background: 'rgba(37, 211, 102, 0.15)',
                        color: 'var(--text-primary)',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        boxShadow: 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      {quoteCopied ? <Check size={16} color="var(--ok)" /> : <Copy size={16} color="#25D366" />}
                      <span>{quoteCopied ? '✓ Testo Broadcast Copiato!' : '📋 Copia Testo Broadcast WhatsApp'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSendBroadcastEmail}
                      disabled={quoteData.fornitori_con_email === 0}
                      style={{
                        padding: '12px 18px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--accent-border)',
                        background: 'var(--accent-bg)',
                        color: 'var(--text-primary)',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                        cursor: quoteData.fornitori_con_email === 0 ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        boxShadow: 'none',
                        opacity: quoteData.fornitori_con_email === 0 ? 0.5 : 1,
                        transition: 'all 0.2s'
                      }}
                    >
                      <Mail size={16} color="var(--accent-text)" />
                      <span>✉️ Invia a Tutti via Email (BCC/Ccn)</span>
                    </button>
                  </div>
                </div>

                {/* Individual Supplier Cards List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Store size={14} />
                    <span>Fornitori Abilitati nel Settore "{quoteData.settore_categoria}" ({quoteData.fornitori.length})</span>
                  </div>

                  {quoteData.fornitori.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--bg-inset)', borderRadius: 'var(--radius-md)' }}>
                      Nessun fornitore registrato con recapiti in questa categoria.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto', paddingRight: '4px' }}>
                      {quoteData.fornitori.map(sup => {
                        const hasPhone = !!(quoteSupplierPhones[sup.supplier_id] || sup.telefono_contatto);
                        const hasEmail = !!(quoteSupplierEmails[sup.supplier_id] || sup.email_contatto);

                        return (
                          <div
                            key={sup.supplier_id}
                            style={{
                              padding: '12px 16px',
                              borderRadius: 'var(--radius-md)',
                              background: 'var(--bg-inset)',
                              border: '1px solid var(--border-glass)',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: '10px'
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>{sup.supplier_name}</span>
                                <span style={{
                                  padding: '1px 6px', borderRadius: 'var(--radius-sm)',
                                  background: 'var(--accent-bg)', color: 'var(--accent-text)',
                                  fontSize: '0.7rem', fontWeight: 600
                                }}>
                                  {sup.capability_reason || 'Settore'}
                                </span>
                              </div>

                              {/* Editable contact pills */}
                              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '6px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Phone size={12} color={hasPhone ? '#25D366' : 'var(--text-secondary)'} />
                                  <input
                                    type="text"
                                    placeholder="Nessun tel."
                                    value={quoteSupplierPhones[sup.supplier_id] ?? (sup.telefono_contatto || '')}
                                    onChange={e => setQuoteSupplierPhones({ ...quoteSupplierPhones, [sup.supplier_id]: e.target.value })}
                                    style={{
                                      padding: '2px 6px',
                                      background: 'var(--bg-inset)',
                                      border: '1px solid var(--line)',
                                      borderRadius: 'var(--radius-sm)',
                                      color: 'var(--text-primary)',
                                      fontSize: '0.75rem',
                                      width: '110px'
                                    }}
                                  />
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Mail size={12} color={hasEmail ? 'var(--accent-text)' : 'var(--text-secondary)'} />
                                  <input
                                    type="text"
                                    placeholder="Nessuna email"
                                    value={quoteSupplierEmails[sup.supplier_id] ?? (sup.email_contatto || '')}
                                    onChange={e => setQuoteSupplierEmails({ ...quoteSupplierEmails, [sup.supplier_id]: e.target.value })}
                                    style={{
                                      padding: '2px 6px',
                                      background: 'var(--bg-inset)',
                                      border: '1px solid var(--line)',
                                      borderRadius: 'var(--radius-sm)',
                                      color: 'var(--text-primary)',
                                      fontSize: '0.75rem',
                                      width: '140px'
                                    }}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Single Supplier Action Buttons */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => handleOpenSingleSupplierWhatsApp(sup)}
                                style={{
                                  padding: '7px 12px',
                                  borderRadius: 'var(--radius-md)',
                                  border: '1px solid rgba(37, 211, 102, 0.4)',
                                  background: '#25D366',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                                title="Invia richiesta specifica su WhatsApp"
                              >
                                <MessageSquare size={13} />
                                <span>WhatsApp</span>
                              </button>

                              {hasEmail && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSingleSupplierEmail(sup)}
                                  style={{
                                    padding: '7px 12px',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--accent-border)',
                                    background: 'var(--accent-bg)',
                                    color: 'var(--accent-text)',
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '5px'
                                  }}
                                  title="Invia email di richiesta prezzo"
                                >
                                  <Mail size={13} />
                                  <span>Email</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Formatted Text Preview */}
                <details style={{ background: 'var(--bg-inset)', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent-text)' }}>
                    👁️ Mostra anteprima del testo di richiesta quotazione
                  </summary>
                  <pre style={{
                    marginTop: '10px',
                    padding: '12px',
                    background: 'var(--bg-inset)',
                    borderRadius: 'var(--radius-sm)',
                    whiteSpace: 'pre-wrap',
                    color: 'var(--ok)',
                    fontSize: '0.8rem',
                    fontFamily: 'monospace'
                  }}>
                    {quoteData.broadcast_whatsapp_text}
                  </pre>
                </details>

                {/* System enrichment note */}
                <div style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--accent-bg)',
                  border: '1px solid var(--accent-border)',
                  fontSize: '0.78rem',
                  color: 'var(--accent-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <Sparkles size={16} color="var(--warn)" style={{ flexShrink: 0 }} />
                  <span>
                    Quando i fornitori risponderanno con i loro listini o fatture, i dati verranno incrociati e agganciati in automatico a questo articolo per aggiornare le matrici e ottimizzare i futuri ordini.
                  </span>
                </div>

              </div>
            ) : null}

            {/* Modal Footer */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsPriceQuoteModalOpen(false)}
                style={{ padding: '9px 18px', fontSize: '0.85rem' }}
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
