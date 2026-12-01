import { useState, useEffect, useCallback, useRef } from 'react';
import type { ChangeEvent, ClipboardEvent, KeyboardEvent, MouseEvent } from 'react';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import {
  FiPlus, FiUpload, FiTrash2, FiSave, FiX, FiRefreshCw, FiSearch, FiArrowUp, FiArrowDown,
  FiDownload, FiCheckSquare, FiFileText, FiChevronDown, FiArchive, FiExternalLink,
} from 'react-icons/fi';
import { supabase } from '../supabaseClient'; // sesuaikan path client Anda

/* ===================== TIPE & KONFIGURASI ===================== */

type Material = {
  no: number; order: number; ac_reg: string | null; description: string | null;
  pir: string | null; pn_mat: string; desc_mat: string | null; qty_req: number; uom: string | null;
  alt: string | null; status_mat: string | null; price: number; total_price: number;
  gadc_qty: string | null; g34_qty: string | null; note_mat: string | null; vendor: string | null;
  lead_time: number | null;
  req_po: string | null; po_no: string | null; cia: string | null; shipment: string | null;
  sto_no: string | null; migo: string | null;
  status_delivery: string | null; to_no: string | null; batch: string | null;
  delivered: string | null; used: string | null; note_prod: string | null;
};

type OrderOption = { order: number; ac_reg: string | null; description: string | null };
type Patch = Record<string, string | number | null>;

type Col = {
  key: keyof Material; label: string;
  kind: 'ro' | 'usd' | 'text' | 'num' | 'select';
  w: string; options?: string[]; nullable?: boolean;
};

const STATUS_MAT = [
  'Not Exist', 'Avail at GADC', 'Avail at G34',  'Avail at WSSR', 'Avail at Hangar','Need Order', 'Progress RFQ', 'Waiting Create PO', 'Waiting Payment',
  'Waiting Verify', 'Waiting Shipment', 'Need STO', 'STO Requested', 'Onhand G34', 'H/O Production', 'Not Used',
];

const t = (key: keyof Material, label: string, w: string): Col => ({ key, label, kind: 'text', w });

const COLS_BASE: Col[] = [
  { key: 'order', label: 'Order', kind: 'ro', w: 'w-24' },
  { key: 'ac_reg', label: 'A/C Reg', kind: 'ro', w: 'w-20' },
  { key: 'description', label: 'Description', kind: 'ro', w: 'w-56' },
  t('pir', 'PIR', 'w-24'),
  t('pn_mat', 'P/N', 'w-32'),
  t('desc_mat', 'Desc. Material', 'w-44'),
  { key: 'qty_req', label: 'Qty Req', kind: 'num', w: 'w-16' },
  t('uom', 'UoM', 'w-14'),
  t('alt', 'Alt', 'w-24'),
  { key: 'status_mat', label: 'Status Mat', kind: 'select', w: 'w-36', options: STATUS_MAT },
];

const GROUPS: { title: string; cols: Col[] }[] = [
  {
    title: 'COGS',
    cols: [
      { key: 'price', label: 'Price (USD)', kind: 'num', w: 'w-20' },
      { key: 'total_price', label: 'Total Price', kind: 'usd', w: 'w-24' },
      { key: 'lead_time', label: 'Lead Time (wk)', kind: 'num', w: 'w-20', nullable: true },
    ],
  },
  {
    title: 'Availability Checking',
    cols: [t('gadc_qty', 'GADC Qty', 'w-20'), t('g34_qty', 'G34 Qty', 'w-20'), t('note_mat', 'Note Mat', 'w-36')],
  },
  {
    title: 'Purchase Process',
    cols: [t('req_po', 'Req PO', 'w-20'), t('po_no', 'PO No', 'w-20'), t('cia', 'CIA', 'w-20'), t('shipment', 'Shipment', 'w-20')],
  },
  {
    title: 'Logistic Process',
    cols: [
      t('sto_no', 'STO No', 'w-20'), t('migo', 'MIGO', 'w-20'), t('to_no', 'TO No', 'w-20'),
      t('batch', 'Batch', 'w-20'), t('status_delivery', 'Status Delivery', 'w-28'),
    ],
  },
  {
    title: 'Production Verification',
    cols: [t('delivered', 'Delivered', 'w-24'), t('used', 'Used', 'w-20'), t('note_prod', 'Note Prod', 'w-36')],
  },
];

const ALL_COLS: Col[] = [...COLS_BASE, ...GROUPS.flatMap((g) => g.cols)];

// kolom yang dicari lewat kotak "Cari" (semua kecuali order)
const SEARCH_KEYS = ALL_COLS
  .filter((c) => c.kind === 'text' || c.kind === 'select' || c.key === 'ac_reg' || c.key === 'description')
  .map((c) => c.key as string);

// filter khusus per kolom
const FILTER_FIELDS = [
  ['ac_reg', 'A/C Reg'], ['pir', 'PIR'], ['pn_mat', 'P/N'],
  ['desc_mat', 'Desc. Material'], ['req_po', 'Req PO'], ['shipment', 'Shipment'],
] as const;
type FilterKey = (typeof FILTER_FIELDS)[number][0] | 'status_mat';
type Filters = Record<FilterKey, string>;
const EMPTY_FILTERS: Filters = {
  ac_reg: '', pir: '', pn_mat: '', desc_mat: '', req_po: '', shipment: '', status_mat: '',
};
type Applied = { order: string; search: string; f: Filters };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(q: any, a: Applied): any {
  // kolom "order" harus lewat or() karena bentrok dengan parameter sort PostgREST
  if (a.order) q = q.or(`order.eq.${Number(a.order)}`);
  const s = a.search.trim().replace(/[,()*%]/g, '');
  if (s) q = q.or(SEARCH_KEYS.map((k) => `${k}.ilike.%${s}%`).join(','));
  FILTER_FIELDS.forEach(([k]) => {
    const v = a.f[k].trim().replace(/[%*]/g, '');
    if (v) q = q.ilike(k, `%${v}%`);
  });
  if (a.f.status_mat) q = q.eq('status_mat', a.f.status_mat);
  return q;
}

const PAGE_SIZE = 100;
const ARCHIVE_URL = 'https://drive.google.com/drive/folders/1yfrbUVmc-H4OyNnzQwkaueerrxyiLtV5?usp=sharing';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/* ---------- gaya ---------- */
// tabel (putih / abu)
const cellCls =
  'rounded border border-gray-200 bg-white px-1.5 py-0.5 text-xs text-gray-800 hover:border-gray-400 focus:border-[#00919f] focus:outline-none';
// toolbar (gelap)
const inputCls =
  'rounded-md border border-zinc-500 bg-[#2a2a2a] px-2.5 py-1.5 text-xs text-gray-100 placeholder-gray-500 [color-scheme:dark] focus:border-[#00919f] focus:outline-none';
// popup input (gelap)
const gridInput =
  'rounded border border-zinc-600 bg-zinc-800 px-1.5 py-1 text-xs text-gray-100 placeholder-gray-500 [color-scheme:dark] focus:border-[#00919f] focus:outline-none';
const thCls =
  'sticky z-10 h-7 whitespace-nowrap border-b border-r border-white/30 bg-[#00919f] px-2 py-1 text-center text-[11px] font-bold text-white';
const tdCls = 'border-b border-r border-gray-200 px-1 py-0.5';
const btn = 'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40';



const fthCls = 'sticky z-10 h-7 border-b border-r border-gray-300 bg-[#e6f4f6] px-1 py-1';
const filterInput =
  'w-full min-w-0 rounded border border-gray-300 bg-white px-1 py-0.5 text-[11px] font-normal text-gray-800 placeholder-gray-400 focus:border-[#00919f] focus:outline-none';
const FILTER_KEYS = new Set<string>(FILTER_FIELDS.map(([k]) => k));


/* ===================== SEL EDIT INLINE ===================== */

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

/* ===================== SEL ORDER DENGAN SARAN ===================== */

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
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_order', { q: value });
      setOpts((data as OrderOption[]) ?? []);
      setLoading(false);
    }, 250);
    return () => clearTimeout(timer);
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
          {loading && <li className="px-3 py-2 text-xs text-gray-400">Mencari...</li>}
          {!loading && !opts.length && (
            <li className="px-3 py-2 text-xs text-gray-400">Order tidak ditemukan di mntp_tcr</li>
          )}
          {opts.map((o) => (
            <li key={o.order}
                onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                className="cursor-pointer px-3 py-2 text-xs text-gray-100 hover:bg-[#00919f]">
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
  ok: boolean | null;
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

/* ===================== IMPORT EXCEL ===================== */

type ImpRow = {
  order: number; pir: string | null; pn_mat: string; desc_mat: string | null;
  qty_req: number; uom: string | null; price: number;
};
const TEMPLATE_HEADER = ['order', 'pir', 'pn_mat', 'desc_mat', 'qty_req', 'uom', 'price'];

function downloadTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADER,
    [806299918, '', 'P/N CONTOH', 'DESKRIPSI MATERIAL', 1, 'EA', 125.5],
  ]);
  ws['!cols'] = [{ wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 36 }, { wch: 10 }, { wch: 8 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, 'template_import_material.xlsx');
}

/* ===================== HALAMAN ===================== */

export default function Material() {
  const [showInput, setShowInput] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([newDraft()]);
  const [saving, setSaving] = useState(false);

  const [rows, setRows] = useState<Material[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);

  // filter & sort
  const [orderInput, setOrderInput] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [fInput, setFInput] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Applied>({ order: '', search: '', f: EMPTY_FILTERS });
  const [sortKey, setSortKey] = useState('');
  const [asc, setAsc] = useState(true);

  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const [showActions, setShowActions] = useState(false);
  // import
  const [showImport, setShowImport] = useState(false);
  const [impName, setImpName] = useState('');
  const [impRows, setImpRows] = useState<ImpRow[]>([]);
  const [impSkipped, setImpSkipped] = useState(0);
  const [impMissing, setImpMissing] = useState<number[]>([]);
  const [impBusy, setImpBusy] = useState(false);

  const gridRef = useRef<HTMLTableElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // terapkan filter setelah jeda mengetik
  useEffect(() => {
    const timer = setTimeout(() => {
      setApplied({ order: orderInput, search: searchInput, f: fInput });
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [orderInput, searchInput, fInput]);

  /* ---------- muat data ---------- */
  const load = useCallback(async (): Promise<boolean> => {
    let q = supabase.from('mntp_material').select('*', { count: 'exact' });
    q = applyFilters(q, applied);
    if (sortKey) q = q.order(sortKey, { ascending: asc });
    q = q.order('no', { ascending: true });
    q = q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    const { data, count, error } = await q;
    if (error) { Swal.fire('Gagal memuat data', error.message, 'error'); return false; }
    setRows((data as Material[]) ?? []);
    setTotal(count ?? 0);
    return true;
  }, [page, applied, sortKey, asc]);

  useEffect(() => { load(); }, [load]);

  async function refresh() {
    if (await load()) {
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Data dimuat ulang',
                  timer: 1200, showConfirmButton: false });
    }
  }

  function resetFilters() {
    setOrderInput(''); setSearchInput(''); setFInput(EMPTY_FILTERS);
  }

  /* ---------- tandai baris ---------- */
  function toggleMark(no: number, e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest('input,select,button,textarea')) return;
    setMarked((p) => {
      const n = new Set(p);
      if (n.has(no)) n.delete(no); else n.add(no);
      return n;
    });
  }

  // tandai SEMUA baris yang lolos filter (semua halaman)
  async function markAllFiltered() {
    setBusy(true);
    try {
      const all: number[] = [];
      for (let from = 0; ; from += 1000) {
        let q = supabase.from('mntp_material').select('no');
        q = applyFilters(q, applied);
        const { data, error } = await q.order('no', { ascending: true }).range(from, from + 999);
        if (error) throw new Error(error.message);
        const list = (data as { no: number }[]) ?? [];
        all.push(...list.map((d) => d.no));
        if (list.length < 1000) break;
      }
      setMarked((p) => new Set([...p, ...all]));
      Swal.fire({ toast: true, position: 'top-end', icon: 'success',
                  title: `${all.length} baris ditandai`, timer: 1400, showConfirmButton: false });
    } catch (e) {
      Swal.fire('Gagal menandai', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  /* ---------- export COGS ---------- */
  async function exportCogs() {
    if (!marked.size) {
      Swal.fire('Belum ada baris ditandai', 'Klik baris untuk menandai, atau pakai tombol "Tandai semua".', 'info');
      return;
    }
    Swal.fire({ title: 'Menyiapkan Excel...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
      const ids = [...marked];
      const data: Material[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const { data: d, error } = await supabase.from('mntp_material').select('*').in('no', ids.slice(i, i + 200));
        if (error) throw new Error(error.message);
        data.push(...((d as Material[]) ?? []));
      }
      data.sort((a, b) => a.order - b.order || a.no - b.no);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mod: any = await import('exceljs');
      const Workbook = (mod.default ?? mod).Workbook;
      const wb = new Workbook();
      const ws = wb.addWorksheet('COGS');

      const headers = ['No', 'Order', 'A/C Reg', 'Description', 'PIR', 'P/N', 'Desc. Material',
        'Qty Req', 'UoM', 'Price (USD)', 'Total Price', 'Lead Time (wk)', 'Status Mat'];
      const widths = [6, 13, 11, 42, 14, 20, 34, 9, 8, 13, 14, 14, 20];
      ws.columns = widths.map((w) => ({ width: w }));

      const head = ws.addRow(headers);
      data.forEach((r, i) => {
        ws.addRow([
          i + 1, r.order, r.ac_reg ?? '', r.description ?? '', r.pir ?? '', r.pn_mat, r.desc_mat ?? '',
          r.qty_req, r.uom ?? '', Number(r.price) || 0, Number(r.total_price) || 0,
          r.lead_time ?? '', r.status_mat ?? '',
        ]);
      });

      const sum = data.reduce((s, r) => s + (Number(r.total_price) || 0), 0);
      const last = data.length + 1;
      const totalRow = ws.addRow(['TOTAL', '', '', '', '', '', '', '', '', '', { formula: `SUM(K2:K${last})`, result: sum }, '', '']);
      ws.mergeCells(`A${totalRow.number}:J${totalRow.number}`);

      const thin = { style: 'thin', color: { argb: 'FFD0D0D0' } };
      const border = { top: thin, left: thin, bottom: thin, right: thin };

      head.eachCell((c: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
        c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00919F' } };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c.border = border;
      });
      head.height = 22;

      for (let r = 2; r <= totalRow.number; r++) {
        const row = ws.getRow(r);
        for (let c = 1; c <= headers.length; c++) {
          const cell = row.getCell(c);
          cell.border = border;
          cell.font = { size: 10, bold: r === totalRow.number };
          cell.alignment = { vertical: 'middle', horizontal: [1, 2, 8, 9, 12].includes(c) ? 'center' : undefined };
        }
        row.getCell(2).numFmt = '0';
        row.getCell(10).numFmt = '"$"#,##0.00';
        row.getCell(11).numFmt = '"$"#,##0.00';
      }
      const tr = ws.getRow(totalRow.number);
      tr.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
      tr.eachCell((c: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4F6' } };
      });
      ws.views = [{ state: 'frozen', ySplit: 1 }];

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `COGS_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(a.href);
      Swal.fire({ icon: 'success', title: `${data.length} baris diexport`, timer: 1300, showConfirmButton: false });
    } catch (e) {
      Swal.fire('Gagal export', (e as Error).message, 'error');
    }
  }

  /* ---------- import Excel: baca + verifikasi ---------- */
  function openImport() {
    setImpName(''); setImpRows([]); setImpSkipped(0); setImpMissing([]);
    setShowImport(true);
  }

  async function onPickImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImpBusy(true);
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const norm = raw.map((r) => {
        const o: Record<string, unknown> = {};
        Object.keys(r).forEach((k) => { o[k.trim().toLowerCase()] = r[k]; });
        return o;
      });
      const parsed: ImpRow[] = norm.map((r) => ({
        order: Number(String(r.order ?? '').trim()),
        pir: String(r.pir ?? '').trim() || null,
        pn_mat: String(r.pn_mat ?? '').trim(),
        desc_mat: String(r.desc_mat ?? '').trim() || null,
        qty_req: Number(r.qty_req) || 0,
        uom: String(r.uom ?? '').trim() || null,
        price: Number(String(r.price ?? '').replace(/[$,\s]/g, '')) || 0,
      }));
      const valid = parsed.filter((r) => r.order && r.pn_mat);
      const uniq = [...new Set(valid.map((r) => r.order))];
      const map = await lookupOrders(uniq);
      setImpName(file.name);
      setImpRows(valid);
      setImpSkipped(parsed.length - valid.length);
      setImpMissing(uniq.filter((o) => !map.has(o)));
    } catch (err) {
      Swal.fire('Gagal membaca file', (err as Error).message, 'error');
    } finally {
      setImpBusy(false);
    }
  }

  async function doImport() {
    setImpBusy(true);
    for (let i = 0; i < impRows.length; i += 500) {
      const { error } = await supabase.from('mntp_material').insert(impRows.slice(i, i + 500));
      if (error) { setImpBusy(false); Swal.fire('Gagal di baris ' + (i + 1), error.message, 'error'); return; }
    }
    setImpBusy(false);
    setShowImport(false);
    Swal.fire({ icon: 'success', title: `${impRows.length} material diimpor`, timer: 1400, showConfirmButton: false });
    setPage(0);
    load();
  }

  /* ---------- helper grid input ---------- */
  function focusCell(r: number, c: number) {
    setTimeout(() => {
      const el = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`);
      el?.focus(); el?.select();
    }, 30);
  }

  function updateDraft(i: number, changes: Partial<Draft>) {
    setDrafts((p) => p.map((d, idx) => (idx === i ? { ...d, ...changes } : d)));
  }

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

  function addRowBelow(i: number) {
    setDrafts((p) => {
      const n = [...p];
      n.splice(i + 1, 0, newDraft(p[i]));
      return n;
    });
    focusCell(i + 1, 2);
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
      setDrafts([newDraft(filled[filled.length - 1])]);
      focusCell(0, 2);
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
      val = raw.trim() === '' ? null : raw.trim();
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
    if (error) Swal.fire('Gagal', error.message, 'error');
    else { setMarked((p) => { const n = new Set(p); n.delete(no); return n; }); load(); }
  }


/* ---------- Actions: hapus & arsip ---------- */
async function fetchMarked(): Promise<Material[]> {
  const ids = [...marked];
  const out: Material[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('mntp_material').select('*').in('no', ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    out.push(...((data as Material[]) ?? []));
  }
  return out.sort((a, b) => a.order - b.order || a.no - b.no);
}

async function deleteIds(ids: number[]) {
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await supabase.from('mntp_material').delete().in('no', ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
  }
}

async function deleteMarked() {
  setShowActions(false);
  if (!marked.size) { Swal.fire('Belum ada baris ditandai', '', 'info'); return; }
  const ok = await Swal.fire({
    title: `Hapus ${marked.size} baris?`, text: 'Data tidak bisa dikembalikan.',
    icon: 'warning', showCancelButton: true, confirmButtonText: 'Hapus', confirmButtonColor: '#dc2626',
  });
  if (!ok.isConfirmed) return;
  try {
    await deleteIds([...marked]);
    setMarked(new Set());
    await load();
    Swal.fire({ icon: 'success', title: 'Data dihapus', timer: 1200, showConfirmButton: false });
  } catch (e) {
    Swal.fire('Gagal menghapus', (e as Error).message, 'error');
  }
}

// Excel arsip: semua kolom, header berkelompok, warna sama dengan tabel
async function downloadArchive(data: Material[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mod: any = await import('exceljs');
  const wb = new (mod.default ?? mod).Workbook();
  const ws = wb.addWorksheet('Arsip');

  const cols: { label: string; key: keyof Material | null }[] = [
    { label: 'No', key: null },
    ...COLS_BASE.map((c) => ({ label: c.label, key: c.key })),
    ...GROUPS.flatMap((g) => g.cols.map((c) => ({ label: c.label, key: c.key }))),
    { label: 'Vendor', key: 'vendor' },
  ];

  const r1 = ws.addRow([]);
  const r2 = ws.addRow([]);
  const baseCount = 1 + COLS_BASE.length;
  let ci = 1;
  for (; ci <= baseCount; ci++) {
    r1.getCell(ci).value = cols[ci - 1].label;
    ws.mergeCells(1, ci, 2, ci);
  }
  GROUPS.forEach((g) => {
    r1.getCell(ci).value = g.title;
    if (g.cols.length > 1) ws.mergeCells(1, ci, 1, ci + g.cols.length - 1);
    g.cols.forEach((c, k) => { r2.getCell(ci + k).value = c.label; });
    ci += g.cols.length;
  });
  r1.getCell(ci).value = 'Vendor';
  ws.mergeCells(1, ci, 2, ci);

  data.forEach((r, i) => {
    ws.addRow(cols.map((c) => (c.key === null ? i + 1 : (r[c.key] as string | number | null) ?? '')));
  });

  const thin = { style: 'thin', color: { argb: 'FFD0D0D0' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const priceIdx = cols.findIndex((c) => c.key === 'price') + 1;
  const totalIdx = cols.findIndex((c) => c.key === 'total_price') + 1;

  for (let r = 1; r <= data.length + 2; r++) {
    for (let c = 1; c <= cols.length; c++) {
      const cell = ws.getRow(r).getCell(c);
      cell.border = border;
      if (r <= 2) {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00919F' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      } else {
        cell.font = { size: 10 };
        cell.alignment = { vertical: 'middle' };
        if (c === priceIdx || c === totalIdx) cell.numFmt = '"$"#,##0.00';
        if (c === 2) cell.numFmt = '0';
      }
    }
  }
  cols.forEach((c, i) => {
    ws.getColumn(i + 1).width =
      c.key === 'description' || c.key === 'desc_mat' ? 38 : c.key === null ? 6 : 15;
  });
  ws.views = [{ state: 'frozen', ySplit: 2 }];

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Arsip_Material_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function archiveAndDelete() {
  setShowActions(false);
  if (!marked.size) { Swal.fire('Belum ada baris ditandai', '', 'info'); return; }
  const first = await Swal.fire({
    title: `Arsip + hapus ${marked.size} baris?`,
    text: 'File Excel akan diunduh dulu. Data baru dihapus setelah Anda konfirmasi.',
    icon: 'question', showCancelButton: true, confirmButtonText: 'Lanjut',
  });
  if (!first.isConfirmed) return;

  try {
    Swal.fire({ title: 'Menyiapkan arsip...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const data = await fetchMarked();
    await downloadArchive(data);

    const res = await Swal.fire({
      icon: 'success',
      title: `Arsip ${data.length} baris terunduh`,
      html: 'Unggah file ke folder arsip Drive, lalu hapus data dari tabel.',
      showDenyButton: true, showCancelButton: true,
      confirmButtonText: 'Hapus data sekarang', confirmButtonColor: '#dc2626',
      denyButtonText: 'Buka folder arsip', cancelButtonText: 'Jangan hapus',
      preDeny: () => { window.open(ARCHIVE_URL, '_blank', 'noopener'); return false; }, // dialog tetap terbuka
    });
    if (!res.isConfirmed) return;

    await deleteIds(data.map((d) => d.no));
    setMarked(new Set());
    await load();
    Swal.fire({ icon: 'success', title: `${data.length} baris diarsip & dihapus`, timer: 1500, showConfirmButton: false });
  } catch (e) {
    Swal.fire('Gagal', (e as Error).message, 'error');
  }
}

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const setF = (k: FilterKey, v: string) => setFInput((p) => ({ ...p, [k]: v }));

  return (
    // tinggi = layar penuh dikurangi navbar aplikasi Anda (ubah 4rem bila perlu)
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-2 bg-[#1e1e1e] p-3 text-xs text-gray-100">
      {/* ============ TOOLBAR ============ */}
      <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => setShowInput(true)} className={`${btn} bg-[#00919f] hover:bg-green-600`}><FiPlus /> Input Data</button>
     
      <button onClick={openImport} className={`${btn} bg-green-500 hover:bg-green-400`}><FiUpload /> Import Excel</button>

      <button onClick={refresh} className={`${btn} bg-blue-600 hover:bg-blue-500`}><FiRefreshCw /> Refresh</button>

        <input ref={searchRef} className={`${inputCls} w-64`}
               placeholder="Cari di semua kolom (selain order)..."
               value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />

<button onClick={resetFilters} className="rounded-md border border-zinc-500 px-3 py-1.5 hover:bg-zinc-700">
  Reset filter
</button>

        <select className={`${inputCls} w-44`} value={sortKey}
                onChange={(e) => { setSortKey(e.target.value); setPage(0); }}>
          <option value="">Urut: default (input)</option>
          {ALL_COLS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        <button onClick={() => { setAsc((a) => !a); setPage(0); }} disabled={!sortKey}
                className="flex items-center gap-1 rounded-md border border-zinc-500 px-3 py-1.5 hover:bg-zinc-700 disabled:opacity-40">
          {asc ? <FiArrowUp /> : <FiArrowDown />} {asc ? 'A-Z' : 'Z-A'}
        </button>

    


<span className="mx-1 h-5 w-px bg-zinc-600" />

<div className="relative">
  <button onClick={() => setShowActions((s) => !s)}
          className={`${btn} border border-zinc-500 hover:bg-zinc-700`}>
    Actions <FiChevronDown />
  </button>
  {showActions && (
    <>
      <div className="fixed inset-0 z-20" onClick={() => setShowActions(false)} />
      <div className="absolute left-0 top-full z-30 mt-1 w-60 overflow-hidden rounded-md border border-zinc-600 bg-[#2a2a2a] shadow-xl">
  <button onClick={() => { setShowActions(false); exportCogs(); }}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-gray-100 hover:bg-zinc-700">
    <FiDownload /> Download COGS ({marked.size})
  </button>
  <div className="border-t border-zinc-600" />
  <button onClick={deleteMarked}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-red-400 hover:bg-zinc-700">
    <FiTrash2 /> Delete data ({marked.size} ditandai)
  </button>
  <div className="border-t border-zinc-600" />
  <button onClick={archiveAndDelete}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-gray-100 hover:bg-zinc-700">
    <FiArchive /> Archive + Delete ({marked.size})
  </button>
</div>
    </>
  )}
</div>

<a href={ARCHIVE_URL} target="_blank" rel="noreferrer"
   className={`${btn} border border-[#00919f] text-[#4dd0dd] hover:bg-zinc-700`}>
  <FiExternalLink /> Folder Arsip
</a>
      </div>

    

      {/* ============ TABEL MATERIAL ============ */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-white text-gray-800">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr>
                <th rowSpan={2} className={thCls} style={{ top: 0 }}>No</th>
                {COLS_BASE.map((c) => <th key={c.key} rowSpan={2} className={thCls} style={{ top: 0 }}>{c.label}</th>)}
                {GROUPS.map((g) => (
                  <th key={g.title} colSpan={g.cols.length} className={thCls} style={{ top: 0 }}>{g.title}</th>
                ))}
                <th rowSpan={2} className={thCls} style={{ top: 0 }}></th>
              </tr>
              <tr>
                {GROUPS.flatMap((g) => g.cols).map((c) => (
                  <th key={c.key} className={thCls} style={{ top: 28 }}>{c.label}</th>
                ))}
              </tr>

              <tr>
  <th className={fthCls} style={{ top: 56 }}></th>
  {ALL_COLS.map((c) => (
    <th key={c.key} className={fthCls} style={{ top: 56 }}>
      {c.key === 'order' ? (
        <input className={filterInput} inputMode="numeric" placeholder="order"
               value={orderInput}
               onChange={(e) => setOrderInput(e.target.value.replace(/\D/g, ''))} />
      ) : c.key === 'status_mat' ? (
        <select className={filterInput} value={fInput.status_mat}
                onChange={(e) => setF('status_mat', e.target.value)}>
          <option value="">Semua</option>
          {STATUS_MAT.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      ) : FILTER_KEYS.has(c.key as string) ? (
        <input className={filterInput} placeholder="filter"
               value={fInput[c.key as FilterKey]}
               onChange={(e) => setF(c.key as FilterKey, e.target.value)} />
      ) : null}
    </th>
  ))}
  <th className={fthCls} style={{ top: 56 }}></th>
</tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.no} onClick={(e) => toggleMark(r.no, e)}
                    className={`cursor-pointer align-middle ${
                      marked.has(r.no) ? 'bg-[#00919f]/25 hover:bg-[#00919f]/35' : 'hover:bg-gray-50'
                    }`}>
                  <td className={`${tdCls} px-2 text-center text-gray-600`}>{page * PAGE_SIZE + idx + 1}</td>
                  {ALL_COLS.map((c) => {
                    const v = r[c.key] as string | number | null;
                    return (
                      <td key={c.key} className={tdCls}>
                        {c.kind === 'ro' && (
                          <span className={`block truncate px-1.5 ${c.w}`} title={String(v ?? '')}>{v}</span>
                        )}
                        {c.kind === 'usd' && (
                          <span className={`block px-1.5 font-medium ${c.w}`}>{usd.format(Number(v) || 0)}</span>
                        )}
                        {(c.kind === 'text' || c.kind === 'num') && (
                          <TextCell value={v} w={c.w} type={c.kind === 'num' ? 'number' : 'text'}
                                    onSave={(raw) => saveCell(r, c, raw)} />
                        )}
                        {c.kind === 'select' && (
                          <select className={`${cellCls} ${c.w}`} value={String(v ?? '')}
                                  onChange={(e) => patch(r.no, { [c.key]: e.target.value || null })}>
                            <option value="">-</option>
                            {c.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                        )}
                      </td>
                    );
                  })}
                  <td className={`${tdCls} px-2`}>
                    <button onClick={() => remove(r.no)} className="text-red-500 hover:text-red-700"><FiTrash2 /></button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={ALL_COLS.length + 2} className="px-3 py-8 text-center text-gray-400">
                  Tidak ada data
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-600">
        <div className="flex items-center gap-2">
  <button onClick={markAllFiltered} disabled={busy || !total}
          title="Tandai semua baris yang lolos filter (semua halaman)"
          className="flex items-center gap-1.5 rounded bg-[#00919f] px-3 py-1 font-medium text-white hover:opacity-90 disabled:opacity-40">
    <FiCheckSquare /> Tandai semua ({total})
  </button>
  <button onClick={() => setMarked(new Set())} disabled={!marked.size}
          className="rounded border border-gray-300 bg-white px-3 py-1 hover:bg-gray-100 disabled:opacity-40">
    Hapus tanda ({marked.size})
  </button>
  <span className="ml-2">
    {total} material · menampilkan {total ? page * PAGE_SIZE + 1 : 0}–{Math.min(total, (page + 1) * PAGE_SIZE)}
  </span>
</div>
          <div className="flex items-center gap-2">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}
                    className="rounded border border-gray-300 bg-white px-3 py-1 disabled:opacity-40">Prev</button>
            <span>{page + 1} / {pages}</span>
            <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}
                    className="rounded border border-gray-300 bg-white px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {/* ============ POPUP IMPORT EXCEL ============ */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/60 p-6">
          <div className="w-full max-w-3xl rounded-xl bg-white text-gray-800 shadow-2xl">
            <div className="flex items-center justify-between rounded-t-xl bg-[#00919f] px-4 py-2.5">
              <h2 className="text-sm font-bold text-white">Import Excel</h2>
              <button onClick={() => setShowImport(false)} className="text-white"><FiX size={18} /></button>
            </div>

            <div className="space-y-3 p-4">
              <p className="text-xs text-gray-600">
                Header baris pertama harus: <b>{TEMPLATE_HEADER.join(', ')}</b>. Order harus sudah ada di mntp_tcr.
              </p>

              <div className="flex flex-wrap gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs hover:bg-gray-50">
                  <FiFileText /> {impName || 'Pilih file Excel / CSV'}
                  <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={onPickImportFile} />
                </label>
                <button onClick={downloadTemplate}
                        className="flex items-center gap-1.5 rounded-md border border-[#00919f] px-3 py-1.5 text-xs font-medium text-[#00919f] hover:bg-[#00919f]/10">
                  <FiDownload /> Template Excel
                </button>
              </div>

              {impBusy && <p className="text-xs text-gray-500">Memproses...</p>}

              {impName && !impBusy && (
                <>
                  <div className="rounded-md bg-gray-50 p-3 text-xs">
                    <p>Baris valid: <b>{impRows.length}</b>{impSkipped > 0 && <> · dilewati (order / P/N kosong): <b>{impSkipped}</b></>}</p>
                    {impMissing.length > 0 ? (
                      <p className="mt-1 text-red-600">
                        {impMissing.length} order tidak ada di mntp_tcr: {impMissing.slice(0, 15).join(', ')}
                        {impMissing.length > 15 && ' ...'}. Perbaiki file dulu sebelum import.
                      </p>
                    ) : impRows.length > 0 ? (
                      <p className="mt-1 text-green-700">Semua order valid.</p>
                    ) : (
                      <p className="mt-1 text-red-600">Tidak ada baris yang bisa diimpor, cek header file.</p>
                    )}
                  </div>

                  <div className="max-h-72 overflow-auto rounded-md border border-gray-200">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#00919f] text-white">
                        <tr>
                        {['#', 'order', 'pir', 'pn_mat', 'desc_mat', 'qty_req', 'uom', 'price', 'cek'].map((h) => (
                            <th key={h} className="px-2 py-1 text-center font-bold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {impRows.slice(0, 100).map((r, i) => {
                          const bad = impMissing.includes(r.order);
                          return (
                            <tr key={i} className={`border-b border-gray-100 ${bad ? 'bg-red-50' : ''}`}>
                              <td className="px-2 py-0.5 text-gray-500">{i + 1}</td>
                              <td className="px-2 py-0.5">{r.order}</td>
                              <td className="px-2 py-0.5">{r.pir}</td>
                              <td className="px-2 py-0.5">{r.pn_mat}</td>
                              <td className="px-2 py-0.5">{r.desc_mat}</td>
                              <td className="px-2 py-0.5">{r.qty_req}</td>
                              <td className="px-2 py-0.5">{r.uom}</td>
<td className="px-2 py-0.5">{r.price}</td>

                              <td className={`px-2 py-0.5 ${bad ? 'text-red-600' : 'text-green-700'}`}>
                                {bad ? 'order tidak ada' : 'OK'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {impRows.length > 100 && (
                      <p className="p-2 text-center text-[11px] text-gray-500">Pratinjau 100 baris pertama dari {impRows.length}</p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
              <button onClick={() => setShowImport(false)}
                      className="rounded-md border border-gray-300 px-4 py-1.5 text-xs hover:bg-gray-50">Batal</button>
              <button onClick={doImport} disabled={impBusy || !impRows.length || impMissing.length > 0}
                      className="flex items-center gap-1.5 rounded-md bg-green-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-green-500 disabled:opacity-40">
                <FiUpload /> Langsung Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ POPUP INPUT DATA ============ */}
      {showInput && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/70 p-6">
          <div className="w-full max-w-6xl rounded-xl border border-zinc-600 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between rounded-t-xl bg-[#00919f] px-4 py-2.5">
              <h2 className="text-sm font-bold text-white">Input Material</h2>
              <button onClick={() => setShowInput(false)} className="text-white hover:text-gray-200">
                <FiX size={18} />
              </button>
            </div>

            <div className="space-y-3 p-4">
              <p className="text-[11px] text-gray-400">
                Ketik 3 digit order lalu pilih saran (Enter = saran teratas). A/C Reg &amp; Description terisi otomatis.
                Enter / ↓ = baris bawah · Enter di baris terakhir = tambah baris · tombol + = baris baru dengan order sama ·
                bisa paste dari Excel (urutan: order, PIR, P/N, desc, qty, UoM).
              </p>

              <div className="overflow-x-auto pb-24">
                <table ref={gridRef} className="border-collapse text-left text-xs">
                  <thead>
                    <tr>
                      {['#', 'Order *', 'A/C Reg', 'Description', 'PIR', 'P/N *', 'Desc. Material', 'Qty Req', 'UoM', ''].map((h, i) => (
                        <th key={i} className="whitespace-nowrap border border-white/20 bg-[#00919f] px-2 py-1.5 text-center text-[11px] font-bold text-white">{h}</th>
                      ))}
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
                        <td className="px-1 py-1">
                          <span className="block w-24 truncate px-2 text-[#4dd0dd]">{d.ac_reg ?? ''}</span>
                        </td>
                        <td className="px-1 py-1">
                          <span className="block w-64 truncate px-2 text-[#4dd0dd]" title={d.description ?? ''}>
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
                                  className="rounded border border-[#00919f] p-1.5 text-[#4dd0dd] hover:bg-zinc-800">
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
                      className="rounded-lg border border-zinc-600 px-4 py-1.5 text-xs hover:bg-zinc-800">Tutup</button>
              <button onClick={saveAll} disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg bg-green-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-green-500 disabled:opacity-40">
                <FiSave /> {saving ? 'Menyimpan...' : 'Simpan semua'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}