import { useState, useEffect, useCallback, useRef } from 'react';
import type { ChangeEvent, ClipboardEvent, KeyboardEvent } from 'react';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import { FiPlus, FiUpload, FiTrash2, FiSave, FiX, FiRefreshCw } from 'react-icons/fi';
import { supabase } from '../supabaseClient'; // sesuaikan path client Anda

/* ===================== TIPE & KONFIGURASI ===================== */

type Material = {
  no: number; order: number; ac_reg: string | null; description: string | null;
  pir: string | null; pn_mat: string; desc_mat: string | null; qty_req: number; uom: string | null;
  alt: string | null; status_mat: string | null; price: number; total_price: number;
  gadc_qty: string; g34_qty: string; note_mat: string | null; vendor: string | null;
  lead_time: number | null;
  req_po: string; po_no: string; cia: string; shipment: string; sto_no: string; migo: string;
  status_delivery: string; to_no: string; batch: string; used: string; note_prod: string;
};

type OrderOption = { order: number; ac_reg: string | null; description: string | null };
type Patch = Record<string, string | number | null>;

type Col = {
  key: keyof Material; label: string;
  kind: 'ro' | 'usd' | 'text' | 'num' | 'select';
  w: string; options?: string[]; fallback?: string; nullable?: boolean;
};

const STATUS_MAT = ['avail gadc', 'avail g34', 'need po', 'need sto', 'onhand g34', 'onhand production'];
const STATUS_DELIVERY = ['NOT YET', 'ONHAND G34'];
const USED = ['NOT YET', 'DONE'];

const COLS_A: Col[] = [
  { key: 'no', label: 'No', kind: 'ro', w: 'w-12' },
  { key: 'ac_reg', label: 'A/C Reg', kind: 'ro', w: 'w-24' },
  { key: 'order', label: 'Order', kind: 'ro', w: 'w-24' },
  { key: 'description', label: 'Description', kind: 'ro', w: 'w-64' },
  { key: 'pir', label: 'PIR', kind: 'text', w: 'w-28' },
  { key: 'pn_mat', label: 'P/N', kind: 'text', w: 'w-36' },
  { key: 'desc_mat', label: 'Desc. Material', kind: 'text', w: 'w-48' },
  { key: 'qty_req', label: 'Qty Req', kind: 'num', w: 'w-20' },
  { key: 'uom', label: 'UoM', kind: 'text', w: 'w-16' },
  { key: 'alt', label: 'Alt', kind: 'text', w: 'w-28' },
  { key: 'status_mat', label: 'Status Mat', kind: 'select', w: 'w-40', options: STATUS_MAT },
  { key: 'price', label: 'Price (USD)', kind: 'num', w: 'w-24' },
  { key: 'total_price', label: 'Total Price', kind: 'usd', w: 'w-28' },
  { key: 'gadc_qty', label: 'GADC Qty', kind: 'text', w: 'w-24', fallback: 'Nill' },
  { key: 'g34_qty', label: 'G34 Qty', kind: 'text', w: 'w-24', fallback: 'Nill' },
  { key: 'note_mat', label: 'Note Mat', kind: 'text', w: 'w-40' },
  { key: 'vendor', label: 'Vendor', kind: 'text', w: 'w-32' },
  { key: 'lead_time', label: 'Lead Time (wk)', kind: 'num', w: 'w-24', nullable: true },
];

const PROCESS: [keyof Material, string][] = [
  ['req_po', 'Req PO'], ['po_no', 'PO No'], ['cia', 'CIA'],
  ['shipment', 'Shipment'], ['sto_no', 'STO No'], ['migo', 'MIGO'],
];
const COLS_P: Col[] = PROCESS.map(([key, label]) => ({
  key, label, kind: 'text' as const, w: 'w-24', fallback: 'N/A',
}));

const COLS_B: Col[] = [
  { key: 'status_delivery', label: 'Status Delivery', kind: 'select', w: 'w-36', options: STATUS_DELIVERY },
  { key: 'to_no', label: 'TO No', kind: 'text', w: 'w-24', fallback: 'N/A' },
  { key: 'batch', label: 'Batch', kind: 'text', w: 'w-24', fallback: 'N/A' },
  { key: 'used', label: 'Used', kind: 'select', w: 'w-28', options: USED },
  { key: 'note_prod', label: 'Note Prod', kind: 'text', w: 'w-40', fallback: 'N/A' },
];

const ALL_COLS = [...COLS_A, ...COLS_P, ...COLS_B];
const PAGE_SIZE = 25;
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const cellCls =
  'rounded border border-transparent bg-transparent px-2 py-1 text-sm text-gray-100 [color-scheme:dark] hover:border-zinc-600 focus:border-teal-400 focus:bg-zinc-800 focus:outline-none';
const inputCls =
  'rounded-lg border border-zinc-600 bg-zinc-800 px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:border-teal-400 focus:outline-none';
const gridInput =
  'rounded border border-zinc-600 bg-zinc-800 px-2 py-1 text-sm text-gray-100 placeholder-gray-500 [color-scheme:dark] focus:border-teal-400 focus:outline-none';
const thCls = 'whitespace-nowrap bg-teal-700 px-2 py-2 text-xs font-semibold uppercase tracking-wide text-white';

/* ===================== SEL EDIT INLINE (TABEL DATA) ===================== */

function TextCell({ value, type = 'text', w, onSave }: {
  value: string | number | null; type?: 'text' | 'number'; w: string; onSave: (v: string) => void;
}) {
  const [v, setV] = useState(String(value ?? ''));
  useEffect(() => setV(String(value ?? '')), [value]);
  return (
    <input
      className={`${cellCls} ${w}`} type={type} step="any" value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v !== String(value ?? '')) onSave(v); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}

/* ===================== SEL ORDER DENGAN SARAN (GRID INPUT) ===================== */

function OrderCell({ value, status, cell, onType, onPick, onEnterDone, onKeyDown, onPaste, onBlurCheck }: {
  value: string;
  status: 'ok' | 'bad' | 'none';
  cell: string;
  onType: (v: string) => void;
  onPick: (o: OrderOption) => void;
  onEnterDone: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onPaste: (e: ClipboardEvent<HTMLInputElement>) => void;
  onBlurCheck: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [opts, setOpts] = useState<OrderOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, width: 0 });

  useEffect(() => {
    if (status === 'ok' || value.length < 3) { setOpts([]); setLoading(false); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_order', { q: value });
      setOpts((data as OrderOption[]) ?? []);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [value, status]);

  function showList() {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ left: r.left, top: r.bottom + 2, width: Math.max(r.width, 360) });
    setOpen(true);
  }

  function pick(o: OrderOption) { onPick(o); setOpen(false); onEnterDone(); }

  const border =
    status === 'ok' ? 'border-green-500' : status === 'bad' ? 'border-red-500 bg-red-950' : '';

  return (
    <>
      <input
        ref={ref}
        data-cell={cell}
        className={`${gridInput} w-28 ${border}`}
        placeholder="ketik order..."
        value={value}
        onChange={(e) => { onType(e.target.value.replace(/\D/g, '')); showList(); }}
        onFocus={showList}
        onBlur={() => { setTimeout(() => setOpen(false), 120); onBlurCheck(); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && open && status !== 'ok' && opts.length) {
            e.preventDefault(); pick(opts[0]); return;
          }
          onKeyDown(e);
        }}
        onPaste={onPaste}
      />
      {open && status !== 'ok' && value.length >= 3 && (
        <ul
          style={{ position: 'fixed', left: pos.left, top: pos.top, width: pos.width }}
          className="z-[100] max-h-60 overflow-auto rounded-lg border border-zinc-600 bg-zinc-800 shadow-xl"
        >
          {loading && <li className="px-3 py-2 text-sm text-gray-400">Mencari...</li>}
          {!loading && !opts.length && (
            <li className="px-3 py-2 text-sm text-gray-400">Order tidak ditemukan di mntp_tcr</li>
          )}
          {opts.map((o) => (
            <li key={o.order}
                onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                className="cursor-pointer px-3 py-2 text-sm text-gray-100 hover:bg-teal-700">
              <b>{o.order}</b> · {o.ac_reg} · {o.description?.slice(0, 50)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ===================== GRID INPUT ===================== */

const EDIT = ['order', 'pir', 'pn_mat', 'desc_mat', 'qty_req', 'uom'] as const;
type EditKey = (typeof EDIT)[number];
type Draft = {
  id: number;
  ok: boolean | null; // null = belum dicek, true = ada di mntp_tcr, false = tidak ada
  ac_reg: string | null;
  description: string | null;
} & Record<EditKey, string>;

const EDIT_W: Record<Exclude<EditKey, 'order'>, string> = {
  pir: 'w-28', pn_mat: 'w-40', desc_mat: 'w-56', qty_req: 'w-20', uom: 'w-16',
};

let draftSeq = 1;
const newDraft = (from?: Draft): Draft => ({
  id: draftSeq++,
  order: from?.order ?? '', ok: from?.ok ?? null,
  ac_reg: from?.ac_reg ?? null, description: from?.description ?? null,
  pir: '', pn_mat: '', desc_mat: '', qty_req: '', uom: '',
});

async function lookupOrders(nums: number[]): Promise<Map<number, OrderOption>> {
  const map = new Map<number, OrderOption>();
  for (let i = 0; i < nums.length; i += 500) {
    const { data, error } = await supabase.rpc('lookup_orders', { arr: nums.slice(i, i + 500) });
    if (error) throw new Error(error.message);
    ((data as OrderOption[]) ?? []).forEach((d) => map.set(Number(d.order), d));
  }
  return map;
}

/* ===================== HALAMAN ===================== */

export default function Material() {
  const [showInput, setShowInput] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([newDraft()]);
  const [saving, setSaving] = useState(false);

  const [rows, setRows] = useState<Material[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('');

  const gridRef = useRef<HTMLTableElement>(null);

  /* ---------- muat data ---------- */
  const load = useCallback(async () => {
    let q = supabase.from('mntp_material').select('*', { count: 'exact' })
      .order('no', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    // catatan: filter kolom "order" harus lewat or()/and(), karena .eq('order') bentrok dengan parameter sort PostgREST
    const s = search.trim().replace(/[,()]/g, '');
    const textOr = s
      ? `or(pn_mat.ilike.%${s}%,desc_mat.ilike.%${s}%,pir.ilike.%${s}%,ac_reg.ilike.%${s}%)`
      : '';
    if (orderFilter && textOr) q = q.and(`order.eq.${Number(orderFilter)},${textOr}`);
    else if (orderFilter) q = q.or(`order.eq.${Number(orderFilter)}`);
    else if (textOr) q = q.or(textOr.slice(3, -1));

    const { data, count, error } = await q;
    if (error) { Swal.fire('Gagal', error.message, 'error'); return; }
    setRows((data as Material[]) ?? []);
    setTotal(count ?? 0);
  }, [page, search, orderFilter]);

  useEffect(() => { load(); }, [load]);

  /* ---------- helper grid ---------- */
  function focusCell(r: number, c: number) {
    setTimeout(() => {
      const el = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`);
      el?.focus(); el?.select();
    }, 30);
  }

  function updateDraft(i: number, changes: Partial<Draft>) {
    setDrafts((p) => p.map((d, idx) => (idx === i ? { ...d, ...changes } : d)));
  }

  // resolve order (hasil paste / blur) ke ac_reg & description
  async function resolveOrders(nums: string[]) {
    const list = [...new Set(nums.filter(Boolean).map(Number))];
    if (!list.length) return;
    try {
      const map = await lookupOrders(list);
      setDrafts((p) => p.map((d) => {
        if (!d.order || !list.includes(Number(d.order))) return d;
        const o = map.get(Number(d.order));
        return o ? { ...d, ok: true, ac_reg: o.ac_reg, description: o.description }
                 : { ...d, ok: false, ac_reg: null, description: null };
      }));
    } catch (e) {
      Swal.fire('Gagal cek order', (e as Error).message, 'error');
    }
  }

  // tombol "+": baris baru di bawah dengan order yang sama
  function addRowBelow(i: number) {
    setDrafts((p) => {
      const n = [...p];
      n.splice(i + 1, 0, newDraft(p[i]));
      return n;
    });
    focusCell(i + 1, 2); // langsung ke pn_mat
  }

  function removeDraft(i: number) {
    setDrafts((p) => (p.length === 1 ? [newDraft(p[0])] : p.filter((_, idx) => idx !== i)));
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>, i: number, c: number) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (i === drafts.length - 1) { if (e.key === 'Enter') addRowBelow(i); }
      else focusCell(i + 1, c);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i > 0) focusCell(i - 1, c);
    }
  }

  // tempel dari Excel (urutan kolom: order, pir, pn_mat, desc_mat, qty_req, uom)
  function onPaste(e: ClipboardEvent<HTMLInputElement>, i: number, c: number) {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\t') && !text.includes('\n')) return;
    e.preventDefault();
    const lines = text.replace(/\r/g, '').split('\n').filter((l, idx, a) => l !== '' || idx < a.length - 1);
    const touched: string[] = [];
    setDrafts((p) => {
      const n = [...p];
      lines.forEach((line, li) => {
        const idx = i + li;
        if (!n[idx]) n[idx] = newDraft(n[idx - 1]);
        line.split('\t').forEach((val, ci) => {
          const key = EDIT[c + ci];
          if (!key) return;
          if (key === 'order') {
            const clean = val.replace(/\D/g, '');
            n[idx] = { ...n[idx], order: clean, ok: null, ac_reg: null, description: null };
            touched.push(clean);
          } else {
            n[idx] = { ...n[idx], [key]: val.trim() };
          }
        });
      });
      return n;
    });
    setTimeout(() => resolveOrders(touched), 0);
  }

  /* ---------- simpan semua baris grid ---------- */
  async function saveAll() {
    const filled = drafts.filter((d) => d.order || d.pn_mat || d.pir || d.desc_mat || d.qty_req || d.uom);
    if (!filled.length) { Swal.fire('Belum ada data', '', 'info'); return; }
    if (filled.some((d) => !d.order || !d.pn_mat.trim())) {
      Swal.fire('Data belum lengkap', 'Setiap baris wajib punya order dan P/N.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const uniq = [...new Set(filled.map((d) => Number(d.order)))];
      const map = await lookupOrders(uniq);
      const missing = uniq.filter((o) => !map.has(o));
      if (missing.length) {
        resolveOrders(missing.map(String));
        Swal.fire('Order tidak ada di mntp_tcr', missing.join(', '), 'error');
        return;
      }

      const payload = filled.map((d) => ({
        order: Number(d.order),
        pir: d.pir.trim() || null,
        pn_mat: d.pn_mat.trim(),
        desc_mat: d.desc_mat.trim() || null,
        qty_req: Number(d.qty_req) || 0,
        uom: d.uom.trim() || null,
      }));

      const { error } = await supabase.from('mntp_material').insert(payload);
      if (error) { Swal.fire('Gagal', error.message, 'error'); return; }

      Swal.fire({ icon: 'success', title: `${payload.length} material tersimpan`, timer: 1000, showConfirmButton: false });
      setDrafts([newDraft(filled[filled.length - 1])]); // order terakhir dipertahankan
      focusCell(0, 2);
      setPage(0);
      load();
    } catch (e) {
      Swal.fire('Gagal', (e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  /* ---------- edit inline tabel data ---------- */
  async function patch(no: number, changes: Patch) {
    const { data, error } = await supabase.from('mntp_material')
      .update(changes).eq('no', no).select().single();
    if (error) { Swal.fire('Gagal menyimpan', error.message, 'error'); load(); return; }
    setRows((prev) => prev.map((r) => (r.no === no ? (data as Material) : r)));
  }

  function saveCell(r: Material, c: Col, raw: string) {
    let val: string | number | null;
    if (c.kind === 'num') {
      val = raw.trim() === '' ? (c.nullable ? null : 0) : Number(raw);
      if (typeof val === 'number' && Number.isNaN(val)) val = 0;
    } else {
      val = raw.trim() === '' ? (c.fallback ?? null) : raw.trim();
    }
    patch(r.no, { [c.key]: val });
  }

  async function remove(no: number) {
    const ok = await Swal.fire({
      title: 'Hapus material ini?', icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Hapus',
    });
    if (!ok.isConfirmed) return;
    const { error } = await supabase.from('mntp_material').delete().eq('no', no);
    if (error) Swal.fire('Gagal', error.message, 'error'); else load();
  }

  /* ---------- import Excel (header: order, pir, pn_mat, desc_mat, qty_req, uom) ---------- */
  async function importExcel(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const wb = XLSX.read(await file.arrayBuffer());
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[wb.SheetNames[0]], { defval: '' });

    const data = raw.map((r) => ({
      order: Number(String(r.order).trim()),
      pir: String(r.pir ?? '').trim() || null,
      pn_mat: String(r.pn_mat ?? '').trim(),
      desc_mat: String(r.desc_mat ?? '').trim() || null,
      qty_req: Number(r.qty_req) || 0,
      uom: String(r.uom ?? '').trim() || null,
    })).filter((r) => r.order && r.pn_mat);

    if (!data.length) { Swal.fire('File kosong / header tidak sesuai', '', 'warning'); return; }

    try {
      const uniq = [...new Set(data.map((r) => r.order))];
      const map = await lookupOrders(uniq);
      const missing = uniq.filter((o) => !map.has(o));
      if (missing.length) {
        Swal.fire({
          icon: 'error',
          title: `${missing.length} order belum ada di mntp_tcr`,
          text: missing.slice(0, 20).join(', ') + (missing.length > 20 ? ' ...' : ''),
        });
        return;
      }
    } catch (err) {
      Swal.fire('Gagal cek order', (err as Error).message, 'error');
      return;
    }

    Swal.fire({ title: 'Mengimpor...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    for (let i = 0; i < data.length; i += 500) {
      const { error } = await supabase.from('mntp_material').insert(data.slice(i, i + 500));
      if (error) { Swal.fire('Gagal di baris ' + (i + 1), error.message, 'error'); return; }
    }
    Swal.fire('Berhasil', `${data.length} material diimpor`, 'success');
    setPage(0);
    load();
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4 bg-zinc-900 p-4 text-gray-100">
      {/* ============ TOOLBAR ============ */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-lg font-semibold">Material per Order</h1>
        <input className={`${inputCls} w-64`} placeholder="Cari P/N / desc / PIR / A/C Reg..."
               value={search} onChange={(e) => { setPage(0); setSearch(e.target.value); }} />
        <input className={`${inputCls} w-40`} placeholder="Filter order"
               value={orderFilter}
               onChange={(e) => { setPage(0); setOrderFilter(e.target.value.replace(/\D/g, '')); }} />
        <button onClick={load}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-500">
          <FiRefreshCw /> Refresh
        </button>
        <button onClick={() => setShowInput(true)}
                className="flex items-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-500">
          <FiPlus /> Input Data
        </button>
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-600 px-3 py-2 text-sm hover:bg-zinc-800">
          <FiUpload /> Import Excel
          <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={importExcel} />
        </label>
      </div>

      {/* ============ TABEL MATERIAL ============ */}
      <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-3">
        <div className="overflow-x-auto">
          <table className="text-left text-sm">
            <thead>
              <tr>
                {COLS_A.map((c) => <th key={c.key} rowSpan={2} className={thCls}>{c.label}</th>)}
                <th colSpan={COLS_P.length} className={`${thCls} border-x border-teal-500 text-center`}>Process</th>
                {COLS_B.map((c) => <th key={c.key} rowSpan={2} className={thCls}>{c.label}</th>)}
                <th rowSpan={2} className={thCls}></th>
              </tr>
              <tr>
                {COLS_P.map((c) => (
                  <th key={c.key} className={`${thCls} border-x border-teal-500`}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.no} className="border-b border-zinc-700 align-middle hover:bg-zinc-800">
                  {ALL_COLS.map((c) => {
                    const v = r[c.key] as string | number | null;
                    return (
                      <td key={c.key} className="px-1 py-1">
                        {c.kind === 'ro' && (
                          <span className={`block truncate px-2 ${c.w}`} title={String(v ?? '')}>{v}</span>
                        )}
                        {c.kind === 'usd' && (
                          <span className={`block px-2 font-medium ${c.w}`}>{usd.format(Number(v) || 0)}</span>
                        )}
                        {(c.kind === 'text' || c.kind === 'num') && (
                          <TextCell value={v} w={c.w} type={c.kind === 'num' ? 'number' : 'text'}
                                    onSave={(raw) => saveCell(r, c, raw)} />
                        )}
                        {c.kind === 'select' && (
                          <select className={`${cellCls} ${c.w}`} value={String(v ?? '')}
                                  onChange={(e) => patch(r.no, { [c.key]: e.target.value || null })}>
                            {c.key === 'status_mat' && <option value="">-</option>}
                            {c.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2">
                    <button onClick={() => remove(r.no)} className="text-red-400 hover:text-red-300">
                      <FiTrash2 />
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={ALL_COLS.length + 1} className="px-3 py-8 text-center text-gray-500">
                  Belum ada data
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center justify-between text-sm text-gray-300">
          <span>{total} material</span>
          <div className="flex items-center gap-2">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}
                    className="rounded border border-zinc-600 px-3 py-1 disabled:opacity-40">Prev</button>
            <span>{page + 1} / {pages}</span>
            <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}
                    className="rounded border border-zinc-600 px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {/* ============ POPUP INPUT DATA ============ */}
      {showInput && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/70 p-6">
          <div className="w-full max-w-6xl rounded-xl border border-zinc-600 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between rounded-t-xl bg-teal-700 px-4 py-3">
              <h2 className="font-semibold text-white">Input Material</h2>
              <button onClick={() => setShowInput(false)} className="text-white hover:text-gray-200">
                <FiX size={20} />
              </button>
            </div>

            <div className="space-y-3 p-4">
              <p className="text-xs text-gray-400">
                Ketik 3 digit order lalu pilih saran (Enter = pilih saran teratas). A/C Reg &amp; Description terisi otomatis.
                Enter / ↓ = baris bawah · Enter di baris terakhir = tambah baris · tombol + = baris baru dengan order sama ·
                bisa paste dari Excel (urutan: order, PIR, P/N, desc, qty, UoM).
              </p>

              <div className="overflow-x-auto pb-24">
                <table ref={gridRef} className="text-left text-sm">
                  <thead>
                    <tr>
                      <th className={thCls}>#</th>
                      <th className={thCls}>Order *</th>
                      <th className={thCls}>A/C Reg</th>
                      <th className={thCls}>Description</th>
                      <th className={thCls}>PIR</th>
                      <th className={thCls}>P/N *</th>
                      <th className={thCls}>Desc. Material</th>
                      <th className={thCls}>Qty Req</th>
                      <th className={thCls}>UoM</th>
                      <th className={thCls}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {drafts.map((d, i) => (
                      <tr key={d.id} className="border-b border-zinc-700">
                        <td className="px-2 text-gray-500">{i + 1}</td>

                        <td className="px-1 py-1">
                          <OrderCell
                            value={d.order}
                            cell={`${i}-0`}
                            status={d.ok === true ? 'ok' : d.ok === false && d.order ? 'bad' : 'none'}
                            onType={(v) => updateDraft(i, { order: v, ok: null, ac_reg: null, description: null })}
                            onPick={(o) => updateDraft(i, {
                              order: String(o.order), ok: true, ac_reg: o.ac_reg, description: o.description,
                            })}
                            onEnterDone={() => focusCell(i, 1)}
                            onKeyDown={(e) => onKey(e, i, 0)}
                            onPaste={(e) => onPaste(e, i, 0)}
                            onBlurCheck={() => { if (d.order && d.ok !== true) resolveOrders([d.order]); }}
                          />
                        </td>

                        {/* otomatis dari mntp_tcr, read-only */}
                        <td className="px-1 py-1">
                          <span className="block w-24 truncate px-2 text-teal-300">{d.ac_reg ?? ''}</span>
                        </td>
                        <td className="px-1 py-1">
                          <span className="block w-64 truncate px-2 text-teal-300" title={d.description ?? ''}>
                            {d.description ?? ''}
                          </span>
                        </td>

                        {EDIT.slice(1).map((k, ci) => {
                          const c = ci + 1;
                          return (
                            <td key={k} className="px-1 py-1">
                              <input
                                data-cell={`${i}-${c}`}
                                className={`${gridInput} ${EDIT_W[k as Exclude<EditKey, 'order'>]}`}
                                type={k === 'qty_req' ? 'number' : 'text'}
                                step="any"
                                value={d[k]}
                                onChange={(e) => updateDraft(i, { [k]: e.target.value })}
                                onKeyDown={(e) => onKey(e, i, c)}
                                onPaste={(e) => onPaste(e, i, c)}
                              />
                            </td>
                          );
                        })}

                        <td className="whitespace-nowrap px-1 py-1">
                          <button onClick={() => addRowBelow(i)} title="Tambah baris (order sama)"
                                  className="rounded border border-teal-500 p-1.5 text-teal-300 hover:bg-teal-900">
                            <FiPlus />
                          </button>
                          <button onClick={() => removeDraft(i)} title="Hapus baris"
                                  className="ml-1 rounded border border-zinc-600 p-1.5 text-red-400 hover:bg-zinc-800">
                            <FiTrash2 />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2 rounded-b-xl border-t border-zinc-700 px-4 py-3">
              <button onClick={() => setShowInput(false)}
                      className="rounded-lg border border-zinc-600 px-4 py-2 text-sm hover:bg-zinc-800">
                Tutup
              </button>
              <button onClick={saveAll} disabled={saving}
                      className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-500 disabled:opacity-40">
                <FiSave /> {saving ? 'Menyimpan...' : 'Simpan semua'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}