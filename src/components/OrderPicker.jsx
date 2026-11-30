import { useState, useEffect, useRef } from 'react';
import { FiSearch, FiX } from 'react-icons/fi';
import { supabase } from '../supabaseClient'; // sesuaikan path client Anda

export type OrderOption = {
  order: number;
  ac_reg: string | null;
  description: string | null;
};

type Props = {
  value: OrderOption | null;
  onChange: (v: OrderOption | null) => void;
};

export default function OrderPicker({ value, onChange }: Props) {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<OrderOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value || query.length < 3) { setOptions([]); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('search_order', { q: query });
      setOptions(error ? [] : ((data as OrderOption[]) ?? []));
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [query, value]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const pick = (o: OrderOption) => { onChange(o); setQuery(''); setOpen(false); };
  const clear = () => { onChange(null); setQuery(''); };

  return (
    <div className="relative" ref={boxRef}>
      <label className="mb-1 block text-sm font-medium text-gray-700">Nomor Order</label>

      {value ? (
        <div className="flex items-center justify-between rounded-lg border border-green-500 bg-green-50 px-3 py-2">
          <span className="text-sm">
            <b>{value.order}</b> · {value.ac_reg} · {value.description?.slice(0, 40)}
          </span>
          <button type="button" onClick={clear} className="text-gray-500 hover:text-red-600">
            <FiX />
          </button>
        </div>
      ) : (
        <div className="relative">
          <FiSearch className="absolute left-3 top-3 text-gray-400" />
          <input
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
            placeholder="Ketik min. 3 digit nomor order..."
            value={query}
            onChange={(e) => { setQuery(e.target.value.replace(/\D/g, '')); setOpen(true); }}
            onFocus={() => setOpen(true)}
          />
        </div>
      )}

      {open && !value && query.length >= 3 && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border bg-white shadow-lg">
          {loading && <li className="px-3 py-2 text-sm text-gray-500">Mencari...</li>}
          {!loading && options.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500">Order tidak ditemukan di mntp_tcr</li>
          )}
          {options.map((o) => (
            <li key={o.order} onClick={() => pick(o)}
                className="cursor-pointer px-3 py-2 text-sm hover:bg-blue-50">
              <b>{o.order}</b> · {o.ac_reg} · {o.description?.slice(0, 50)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}