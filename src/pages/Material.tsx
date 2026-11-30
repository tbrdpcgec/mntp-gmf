import { useState, useEffect, useCallback, useRef } from 'react';
import type { ChangeEvent, ClipboardEvent, KeyboardEvent } from 'react';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import { FiPlus, FiUpload, FiTrash2, FiSave } from 'react-icons/fi';
import { supabase } from '../supabaseClient'; // sesuaikan path client Anda

/* ===================== TIPE & KONFIGURASI ===================== */

type Material = {
  no: number;
  order: number;
  ac_reg: string | null;
  description: string | null;
  pir: string | null;
  pn_mat: string;
  desc_mat: string | null;
  qty_req: number;
  uom: string | null;
  alt: string | null;
  status_mat: string | null;
  price: number;
  total_price: number;
  gadc_qty: string;
  g34_qty: string;
  note_mat: string | null;
  vendor: string | null;
  lead_time: number | null;
  req_po: string;
  po_no: string;
  cia: string;
  shipment: string;
  sto_no: string;
  migo: string;
  status_delivery: string;
  to_no: string;
  batch: string;
  used: string;
  note_prod: string;
};

type Patch = Record<string, string | number | null>;

type Col = {
  key: keyof Material;
  label: string;
  kind: 'ro' | 'usd' | 'text' | 'num' | 'select';
  w: string;
  options?: string[];
  fallback?: string;
  nullable?: boolean;
};

const STATUS_MAT = ['avail gadc', 'avail g34', 'need po', 'need sto', 'onhand g34', 'onhand production'];
const STATUS_DELIVERY = ['NOT YET', 'ONHAND G34'];
const USED = ['NOT YET', 'DONE'];

const COLS_A: Col[] = [
  { key: 'no', label: 'NO', kind: 'ro', w: 'w-14' },
  { key: 'order', label: 'order', kind: 'ro', w: 'w-28' },
  { key: 'ac_reg', label: 'ac_reg', kind: 'ro', w: 'w-24' },
  { key: 'description', label: 'description', kind: 'ro', w: 'w-56' },
  { key: 'pir', label: 'pir', kind: 'text', w: 'w-28' },
  { key: 'pn_mat', label: 'pn_mat', kind: 'text', w: 'w-36' },
  { key: 'desc_mat', label: 'desc_mat', kind: 'text', w: 'w-48' },
  { key: 'qty_req', label: 'qty_req', kind: 'num', w: 'w-20' },
  { key: 'uom', label: 'uom', kind: 'text', w: 'w-16' },
  { key: 'alt', label: 'alt', kind: 'text', w: 'w-28' },
  { key: 'status_mat', label: 'status_mat', kind: 'select', w: 'w-40', options: STATUS_MAT },
  { key: 'price', label: 'price (USD)', kind: 'num', w: 'w-24' },
  { key: 'total_price', label: 'total_price', kind: 'usd', w: 'w-28' },
  { key: 'gadc_qty', label: 'gadc_qty', kind: 'text', w: 'w-24', fallback: 'Nill' },
  { key: 'g34_qty', label: 'g34_qty', kind: 'text', w: 'w-24', fallback: 'Nill' },
  { key: 'note_mat', label: 'note_mat', kind: 'text', w: 'w-40' },
  { key: 'vendor', label: 'vendor', kind: 'text', w: 'w-32' },
  { key: 'lead_time', label: 'lead_time (week)', kind: 'num', w: 'w-24', nullable: true },
];

const COLS_P: Col[] = ['req_po', 'po_no', 'cia', 'shipment', 'sto_no', 'migo'].map((k) => ({
  key: k as keyof Material, label: k, kind: 'text' as const, w: 'w-24', fallback: 'N/A',
}));

const COLS_B: Col[] = [
  { key: 'status_delivery', label: 'status_delivery', kind: 'select', w: 'w-36', options: STATUS_DELIVERY },
  { key: 'to_no', label: 'to_no', kind: 'text', w: 'w-24', fallback: 'N/A' },
  { key: 'batch', label: 'batch', kind: 'text', w: 'w-24', fallback: 'N/A' },
  { key: 'used', label: 'used', kind: 'select', w: 'w-28', options: USED },
  { key: 'note_prod', label: 'note_prod', kind: 'text', w: 'w-40', fallback: 'N/A' },
];

const ALL_COLS = [...COLS_A, ...COLS_P, ...COLS_B];
const PAGE_SIZE = 25;
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const cellCls =
  'rounded border border-transparent bg-transparent px-2 py-1 text-sm hover:border-gray-300 focus:border-blue-500 focus:bg-white focus:outline-none';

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

/* ===================== GRID INPUT SEBARIS (EXCEL-LIKE) ===================== */

const EDIT = ['order', 'pir', 'pn_mat', 'desc_mat', 'qty_req', 'uom'] as const;
type EditKey = (typeof EDIT)[number];
type Draft = { id: number } & Record<EditKey, string>;
type OrderInfo = { ac_reg: string | null; description: string | null };

const EDIT_W: Record<EditKey, string> = {
  order: 'w-28', pir: 'w-28', pn_mat: 'w-40', desc_mat: 'w-56', qty_req: 'w-20', uom: 'w-16',
};
const gridInput =
  'rounded border border-gray-200 bg-white px-2 py-1 text-sm focus:border-blue-500 focus:outline-none';

let draftSeq = 1;
const newDraft = (order = ''): Draft =>
  ({ id: draftSeq++, order, pir: '', pn_mat: '', desc_mat: '', qty_req: '', uom: '' });

/* ===================== HALAMAN ===================== */

export default function Material() {
  // grid input
  const [drafts, setDrafts] = useState<Draft[]>([newDraft()]);
  const [info, setInfo] = useState<Record<string, OrderInfo | null>>({});
  const [saving, setSaving] = useState(false);

  // tabel data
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

    if (orderFilter) q = q.eq('order', Number(orderFilter));
    if (search.trim()) {
      const s = search.trim().replace(/[,()]/g, '');
      q = q.or(`pn_mat.ilike.%${s}%,desc_mat.ilike.%${s}%,pir.ilike.%${s}%,ac_reg.ilike.%${s}%`);
    }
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
    }, 0);
  }

  async function lookupOrders(list: string[]) {
    const need = [...new Set(list.filter((o) => o && !(o in info)))];
    if (!need.length) return;
    const { data } = await supabase.from('mntp_tcr')
      .select('order,ac_reg,description').in('order', need.map(Number));
    const found = new Map<string, OrderInfo>();
    ((data as { order: number; ac_reg: string | null; description: string | null }[]) ?? [])
      .forEach((d) => found.set(String(d.order), { ac_reg: d.ac_reg, description: d.description }));
    setInfo((p) => {
      const n = { ...p };
      need.forEach((o) => { n[o] = found.get(o) ?? null; });
      return n;
    });
  }

  function setCell(i: number, key: EditKey, val: string) {
    setDrafts((p) => p.map((d, idx) => (idx === i ? { ...d, [key]: key === 'order' ? val.replace(/\D/g, '') : val } : d)));
  }

  // tombol "+": baris baru di bawah, order sama
  function addRowBelow(i: number) {
    setDrafts((p) => {
      const n = [...p];
      n.splice(i + 1, 0, newDraft(p[i].order));
      return n;
    });
    focusCell(i + 1, 2); // langsung ke pn_mat
  }

  function removeDraft(i: number) {
    setDrafts((p) => (p.length === 1 ? [newDraft(p[0].order)] : p.filter((_, idx) => idx !== i)));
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

  // tempel dari Excel (tab / baris baru)
  function onPaste(e: ClipboardEvent<HTMLInputElement>, i: number, c: number) {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\t') && !text.includes('\n')) return; // paste biasa
    e.preventDefault();
    const lines = text.replace(/\r/g, '').split('\n').filter((l, idx, a) => l !== '' || idx < a.length - 1);
    const touched: string[] = [];
    setDrafts((p) => {
      const n = [...p];
      lines.forEach((line, li) => {
        const idx = i + li;
        if (!n[idx]) n[idx] = newDraft(n[idx - 1]?.order ?? '');
        line.split('\t').forEach((val, ci) => {
          const key = EDIT[c + ci];
          if (!key) return;
          const clean = key === 'order' ? val.replace(/\D/g, '') : val.trim();
          n[idx] = { ...n[idx], [key]: clean };
          if (key === 'order') touched.push(clean);
        });
      });
      return n;
    });
    setTimeout(() => lookupOrders(touched), 0);
  }

  /* ---------- simpan semua baris grid ---------- */
  async function saveAll() {
    const filled = drafts.filter((d) => d.order || d.pn_mat || d.pir || d.desc_mat || d.qty_req || d.uom);
    if (!filled.length) { Swal.fire('Belum ada data', '', 'info'); return; }

    const bad = filled.findIndex((d) => !d.order || !d.pn_mat.trim());
    if (bad >= 0) {
      Swal.fire('Data belum lengkap', 'Setiap baris wajib punya order dan pn_mat.', 'warning');
      return;
    }

    setSaving(true);
    const uniq = [...new Set(filled.map((d) => Number(d.order)))];
    const { data: ok, error: e1 } = await supabase.from('mntp_tcr').select('order').in('order', uniq);
    if (e1) { setSaving(false); Swal.fire('Gagal', e1.message, 'error'); return; }
    const exist = new Set((ok as { order: number }[]).map((x) => Number(x.order)));
    const missing = uniq.filter((o) => !exist.has(o));
    if (missing.length) {
      setSaving(false);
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
    setSaving(false);
    if (error) { Swal.fire('Gagal', error.message, 'error'); return; }

    Swal.fire({ icon: 'success', title: `${payload.length} material tersimpan`, timer: 1000, showConfirmButton: false });
    setDrafts([newDraft(filled[filled.length - 1].order)]); // order terakhir dipertahankan
    focusCell(0, 2);
    setPage(0);
    load();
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

  /* ---------- import Excel ---------- */
  // Header: order, pir, pn_mat, desc_mat, qty_req, uom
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

    const uniq = [...new Set(data.map((r) => r.order))];
    const found = new Set<number>();
    for (let i = 0; i < uniq.length; i += 200) {
      const { data: d, error } = await supabase.from('mntp_tcr')
        .select('order').in('order', uniq.slice(i, i + 200));
      if (error) { Swal.fire('Gagal', error.message, 'error'); return; }
      (d as { order: number }[]).forEach((x) => found.add(Number(x.order)));
    }
    const missing = uniq.filter((o) => !found.has(o));
    if (missing.length) {
      Swal.fire({
        icon: 'error',
        title: `${missing.length} order belum ada di mntp_tcr`,
        text: missing.slice(0, 20).join(', ') + (missing.length > 20 ? ' ...' : ''),
      });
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

  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none';
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const th = 'whitespace-nowrap border-b px-2 py-2 font-medium';

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-semibold">Material per Order</h1>

      {/* ============ GRID INPUT SEBARIS ============ */}
      <div className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-500">
            Enter / ↓ = baris bawah · Enter di baris terakhir = tambah baris · tombol + = baris baru dengan order sama · bisa paste dari Excel
          </p>
          <div className="flex gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50">
              <FiUpload /> Import Excel
              <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={importExcel} />
            </label>
            <button onClick={saveAll} disabled={saving}
                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-40">
              <FiSave /> {saving ? 'Menyimpan...' : 'Simpan semua'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table ref={gridRef} className="text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className={th}>#</th>
                <th className={th}>order *</th>
                <th className={th}>ac_reg</th>
                <th className={th}>description</th>
                <th className={th}>pir</th>
                <th className={th}>pn_mat *</th>
                <th className={th}>desc_mat</th>
                <th className={th}>qty_req</th>
                <th className={th}>uom</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((d, i) => {
                const oi = d.order ? info[d.order] : undefined;
                return (
                  <tr key={d.id} className="border-b">
                    <td className="px-2 text-gray-400">{i + 1}</td>
                    {EDIT.map((k, c) => (
                      <td key={k} className="px-1 py-1">
                        <input
                          data-cell={`${i}-${c}`}
                          className={`${gridInput} ${EDIT_W[k]} ${k === 'order' && oi === null ? 'border-red-500 bg-red-50' : ''}`}
                          type={k === 'qty_req' ? 'number' : 'text'}
                          step="any"
                          value={d[k]}
                          placeholder={k === 'order' ? 'no. order' : ''}
                          onChange={(e) => setCell(i, k, e.target.value)}
                          onBlur={() => { if (k === 'order') lookupOrders([d.order]); }}
                          onKeyDown={(e) => onKey(e, i, c)}
                          onPaste={(e) => onPaste(e, i, c)}
                        />
                      </td>
                    ))}
                    <td className="px-1 py-1">
                      <button onClick={() => addRowBelow(i)} title="Tambah baris (order sama)"
                              className="rounded border border-blue-200 p-1.5 text-blue-600 hover:bg-blue-50">
                        <FiPlus />
                      </button>
                      <button onClick={() => removeDraft(i)} title="Hapus baris"
                              className="ml-1 rounded border border-gray-200 p-1.5 text-red-500 hover:bg-red-50">
                        <FiTrash2 />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ============ TABEL DATA ============ */}
      <div className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <input className={`${input} max-w-xs`} placeholder="Cari pn / desc / pir / ac_reg..."
                 value={search} onChange={(e) => { setPage(0); setSearch(e.target.value); }} />
          <input className={`${input} max-w-[10rem]`} placeholder="Filter order"
                 value={orderFilter}
                 onChange={(e) => { setPage(0); setOrderFilter(e.target.value.replace(/\D/g, '')); }} />
        </div>

        <div className="overflow-x-auto">
          <table className="text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                {COLS_A.map((c) => <th key={c.key} rowSpan={2} className={th}>{c.label}</th>)}
                <th colSpan={COLS_P.length} className={`${th} border-x bg-amber-50 text-center`}>Process</th>
                {COLS_B.map((c) => <th key={c.key} rowSpan={2} className={th}>{c.label}</th>)}
                <th rowSpan={2} className={th}></th>
              </tr>
              <tr>
                {COLS_P.map((c) => (
                  <th key={c.key} className={`${th} border-x bg-amber-50`}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.no} className="border-b align-middle hover:bg-gray-50">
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
                    <button onClick={() => remove(r.no)} className="text-red-500 hover:text-red-700">
                      <FiTrash2 />
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={ALL_COLS.length + 1} className="px-3 py-6 text-center text-gray-400">
                  Belum ada data
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center justify-between text-sm">
          <span>{total} material</span>
          <div className="flex items-center gap-2">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}
                    className="rounded border px-3 py-1 disabled:opacity-40">Prev</button>
            <span>{page + 1} / {pages}</span>
            <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}
                    className="rounded border px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}