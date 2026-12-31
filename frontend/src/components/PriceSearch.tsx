import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, FileText, Search, X } from 'lucide-react';
import { API_BASE, getHeaders } from '../api';

interface Purchase {
  data: string;
  prezzo: number;
  quantita: number;
  sede: string | null;
  fattura_id: number;
  numero_documento: string;
}

interface Article {
  articolo: string;
  fornitore: string;
  unita: string;
  prodotto: string | null;
  ultimo: Purchase;
  prezzo_min: number;
  prezzo_max: number;
  acquisti: number;
  storico: Purchase[];
}

interface SearchResult { articoli: Article[]; totale: number; parziale: boolean }
interface Location { id: number; nome_struttura: string }

const euro = (value: number) =>
  value.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const day = (iso: string) => iso.split('-').reverse().join('/');
const unitLabel = (unit: string) => (unit === 'N.D.' ? 'unità non indicata' : unit);

const mono: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' };
const field: React.CSSProperties = {
  padding: '10px 12px', background: 'var(--bg-inset)', border: '1px solid var(--line)',
  borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: '1rem', maxWidth: '100%',
};
const outlined: React.CSSProperties = { background: 'transparent', border: '1px solid var(--line)', gap: 6 };
const muted: React.CSSProperties = { fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 };
const cell: React.CSSProperties = { padding: 8, textAlign: 'left' };

export default function PriceSearch({ onOpenInvoice }: { onOpenInvoice: (id: number, numero: string) => void }) {
  const [query, setQuery] = useState('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState('');
  const [sort, setSort] = useState('recenti');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const text = query.trim();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/location/`, { headers: getHeaders(), signal: controller.signal })
      .then(res => (res.ok ? res.json() : []))
      .then(data => { if (Array.isArray(data)) setLocations(data); })
      .catch(() => undefined); // the location filter is optional
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setOpenKey(null);
    setError(null);
    if (text.length < 2) {
      setResult(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: text });
        if (locationId) params.set('location_id', locationId);
        const res = await fetch(`${API_BASE}/price-search?${params}`, { headers: getHeaders(), signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        setResult(await res.json());
      } catch (e: any) {
        if (e.name === 'AbortError') return;
        setResult(null);
        setError('Ricerca non riuscita. Controlla la connessione e riprova.');
      }
      if (!controller.signal.aborted) setLoading(false);
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text, locationId]);

  const articles = useMemo(() => {
    const list = result?.articoli ?? [];
    return sort === 'prezzo' ? [...list].sort((a, b) => a.ultimo.prezzo - b.ultimo.prezzo) : list;
  }, [result, sort]);

  const status = () => {
    if (error) return error;
    if (loading) return 'Ricerca in corso…';
    if (!result) return 'Scrivi almeno 2 lettere.';
    if (result.totale === 0) return `Nessun prezzo trovato per «${text}». Prova con una parola sola o abbreviata, come la scrive il fornitore.`;
    const count = `${result.totale.toLocaleString('it-IT')} ${result.totale === 1 ? 'articolo' : 'articoli'}`;
    return result.parziale ? `${count}: sono tanti, mostro i più recenti. Aggiungi una parola per restringere.` : count;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="glass-panel" style={{ padding: 20 }}>
        <div style={{ position: 'relative' }}>
          <Search size={18} aria-hidden style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input
            type="text"
            autoFocus
            value={query}
            maxLength={120}
            onChange={e => setQuery(e.target.value)}
            aria-label="Cerca un articolo"
            placeholder="Cerca un articolo: gin hendrick, tostapane…"
            style={{ ...field, width: '100%', padding: '12px 44px 12px 40px' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Cancella la ricerca"
              style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', padding: 10, background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          {locations.length > 1 && (
            <select aria-label="Sede" value={locationId} onChange={e => setLocationId(e.target.value)} style={field}>
              <option value="">Tutte le sedi</option>
              {locations.map(l => <option key={l.id} value={l.id}>{l.nome_struttura}</option>)}
            </select>
          )}
          <select aria-label="Ordina" value={sort} onChange={e => setSort(e.target.value)} style={field}>
            <option value="recenti">Prima i più recenti</option>
            <option value="prezzo">Prima il prezzo più basso</option>
          </select>
        </div>
        <p style={{ margin: '12px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Cerca in tutte le fatture, anche tra gli articoli fuori catalogo. Prezzi netti di sconto, senza IVA, per unità di fattura.
        </p>
      </div>

      <div aria-live="polite" style={{ fontSize: '0.85rem', color: error ? 'var(--crit)' : 'var(--text-secondary)' }}>
        {status()}
      </div>

      {articles.map(a => {
        const key = `${a.fornitore}|${a.articolo}|${a.unita}`;
        const open = openKey === key;
        return (
          <div key={key} className="glass-panel" data-testid="price-result" style={{ padding: '16px 20px', opacity: loading ? 0.6 : 1 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', justifyContent: 'space-between' }}>
              <div style={{ flex: '1 1 240px', minWidth: 0, overflowWrap: 'anywhere' }}>
                <div style={{ fontWeight: 600 }}>{a.articolo}</div>
                <div style={{ ...muted, fontSize: '0.85rem' }}>{a.fornitore}</div>
                <div style={muted}>{a.prodotto ? `A catalogo: ${a.prodotto}` : 'Non a catalogo'}</div>
              </div>
              <div>
                <div style={{ ...mono, fontSize: '1.3rem', fontWeight: 600 }}>
                  {euro(a.ultimo.prezzo)}{' '}
                  <span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-secondary)' }}>/ {unitLabel(a.unita)}</span>
                </div>
                <div style={muted}>{day(a.ultimo.data)}{a.ultimo.sede ? ` · ${a.ultimo.sede}` : ''}</div>
                {a.prezzo_max > a.prezzo_min && (
                  <div style={{ ...muted, ...mono }}>da {euro(a.prezzo_min)} a {euro(a.prezzo_max)}</div>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn" onClick={() => onOpenInvoice(a.ultimo.fattura_id, a.ultimo.numero_documento)} style={outlined}>
                <FileText size={14} /> Fattura {a.ultimo.numero_documento}
              </button>
              {a.acquisti > 1 && (
                <button type="button" className="btn" aria-expanded={open} onClick={() => setOpenKey(open ? null : key)} style={outlined}>
                  {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {a.acquisti} acquisti
                </button>
              )}
            </div>
            {open && (
              <div style={{ overflowX: 'auto', marginTop: 12 }}>
                <table className="ds-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr>{['Data', 'Prezzo', 'Quantità', 'Sede', 'Fattura'].map(h => <th key={h} style={cell}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {a.storico.map((p, i) => (
                      <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
                        <td style={{ ...cell, whiteSpace: 'nowrap' }}>{day(p.data)}</td>
                        <td style={{ ...cell, ...mono, whiteSpace: 'nowrap' }}>{euro(p.prezzo)}</td>
                        <td style={{ ...cell, ...mono }}>{p.quantita.toLocaleString('it-IT')}</td>
                        <td style={cell}>{p.sede ?? '—'}</td>
                        <td style={cell}>{p.numero_documento}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {a.acquisti > a.storico.length && <p style={muted}>Ultimi {a.storico.length} acquisti su {a.acquisti}.</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
