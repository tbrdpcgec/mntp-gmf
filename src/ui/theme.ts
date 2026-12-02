import { useSyncExternalStore } from 'react';

/* =====================================================================
   TEMA UI APLIKASI (teal #00919f)
   Pakai di semua menu:  import * as ui from '../ui/theme';
   ===================================================================== */

export const COLOR = {
  primary: '#00919f',
  primarySoft: '#e6f4f6',
  primaryText: '#4dd0dd',
  pageBg: '#1e1e1e',
  toolbarInput: '#2a2a2a',
} as const;

/* ---------- Halaman ---------- */
// tinggi = layar penuh dikurangi navbar (ubah 4rem sesuai navbar Anda)
export const pageCls =
  'flex h-[calc(100vh-4rem)] flex-col gap-2 bg-[#1e1e1e] p-3 text-xs text-gray-100';
export const toolbarRow = 'flex flex-wrap items-center gap-2';

/* ---------- Toolbar (selalu gelap) ---------- */
export const inputCls =
  'rounded-md border border-zinc-500 bg-[#2a2a2a] px-2.5 py-1.5 text-xs text-gray-100 placeholder-gray-500 [color-scheme:dark] focus:border-[#00919f] focus:outline-none';

export const btn =
  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40';
export const btnBlue = `${btn} bg-blue-600 hover:bg-blue-500`;          // Refresh
export const btnGreen = `${btn} bg-green-600 hover:bg-green-500`;        // Input Data
export const btnTeal = `${btn} bg-[#00919f] hover:opacity-90`;           // aksi utama
export const btnOutline = `${btn} border border-zinc-500 hover:bg-zinc-700`; // Import, Actions, Reset
export const btnLink = `${btn} border border-[#00919f] text-[#4dd0dd] hover:bg-zinc-700`; // Folder Arsip
export const searchIconBtn = 'rounded-md bg-[#00919f] p-2 text-white hover:opacity-90';

/* ---------- Tombol toggle dark/light ---------- */
export const toggleBtn =
  'flex items-center gap-1.5 rounded-full border border-zinc-500 bg-[#2a2a2a] py-1 pl-1 pr-2.5 text-[11px] font-bold text-gray-200';
export const toggleTrack = (dark: boolean) =>
  `flex h-4 w-7 items-center rounded-full p-0.5 transition ${dark ? 'bg-[#00919f]' : 'bg-zinc-500'}`;
export const toggleKnob = (dark: boolean) =>
  `h-3 w-3 rounded-full bg-white transition ${dark ? 'translate-x-3' : ''}`;

/* ---------- Dropdown Actions ---------- */
export const menuWrap =
  'absolute left-0 top-full z-30 mt-1 w-60 divide-y divide-zinc-600 overflow-hidden rounded-md border border-zinc-600 bg-[#2a2a2a] shadow-xl';
export const menuItem =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-gray-100 hover:bg-zinc-700';
export const menuItemDanger =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-red-400 hover:bg-zinc-700';

/* ---------- Tabel: struktur ---------- */
export const tableScroll = 'min-h-0 flex-1 overflow-auto';
export const tableCls = 'border-separate border-spacing-0 text-left text-xs';

// header teal sticky (sama untuk light & dark)
export const thCls =
  'sticky z-10 h-7 whitespace-nowrap border-b border-r border-white/30 bg-[#00919f] px-2 py-1 text-center text-[11px] font-bold text-white';

// posisi sticky: header baris 1 = 0, baris 2 = 28, baris filter = 56 (jika header 2 baris)
export const STICKY = { row1: 0, row2: 28, filter: 56, filterSingleHeader: 28 } as const;

/* ---------- Tabel: tema gelap / terang ---------- */
export const TABLE_THEME = {
  light: {
    box: 'bg-white text-gray-800',
    td: 'border-b border-r border-gray-200 px-1 py-0.3',
    cell: 'rounded border border-gray-200 bg-white px-1.5 py-0.5 text-xs text-gray-800 hover:border-gray-400 focus:border-[#00919f] focus:bg-white focus:outline-none',
    fth: 'sticky z-10 h-7 border-b border-r border-gray-300 bg-[#e6f4f6] px-1 py-1',
    filter: 'w-full min-w-0 rounded border border-gray-300 bg-white px-1 py-0.5 text-[11px] font-normal text-gray-800 placeholder-gray-400 focus:border-[#00919f] focus:outline-none',
    row: 'hover:bg-gray-50',
    rowMarked: 'bg-[#00919f]/25 hover:bg-[#00919f]/35',
    zebra: 'even:bg-[#f3f6f8]',
    muted: 'text-gray-600',
    del: 'text-red-500 hover:text-red-700',
    empty: 'text-gray-400',
    footer: 'border-t border-gray-200 bg-gray-50 text-gray-600',
    pageBtn: 'rounded border border-gray-300 bg-white px-3 py-1 hover:bg-gray-100 disabled:opacity-40',
  },
  dark: {
    box: 'bg-[#1e1e1e] text-gray-100',
    td: 'border-b border-r border-zinc-700 px-1 py-0.3',
    cell: 'rounded border border-zinc-600 bg-zinc-800 px-1.5 py-0.5 text-xs text-gray-100 [color-scheme:dark] hover:border-zinc-400 focus:border-[#00919f] focus:outline-none',
    fth: 'sticky z-10 h-7 border-b border-r border-zinc-700 bg-[#16393d] px-1 py-1',
    filter: 'w-full min-w-0 rounded border border-zinc-600 bg-zinc-800 px-1 py-0.5 text-[11px] font-normal text-gray-100 placeholder-gray-500 [color-scheme:dark] focus:border-[#00919f] focus:outline-none',
    row: 'hover:bg-zinc-700/60',
    rowMarked: 'bg-[#00919f]/35 hover:bg-[#00919f]/45',
    zebra: 'even:bg-[#262626]',
    muted: 'text-gray-400',
    del: 'text-red-400 hover:text-red-300',
    empty: 'text-gray-500',
    footer: 'border-t border-zinc-700 bg-[#1e1e1e] text-gray-300',
    pageBtn: 'rounded border border-zinc-600 bg-transparent px-3 py-1 hover:bg-zinc-700 disabled:opacity-40',
  },
} as const;

export type TableTheme = (typeof TABLE_THEME)['light'] | (typeof TABLE_THEME)['dark'];

// kelas wrapper tabel (kotak) + helper
export const tableBox = (T: TableTheme) =>
  `flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg ${T.box}`;
export const footerCls = (T: TableTheme) =>
  `flex items-center justify-between px-3 py-1.5 text-xs ${T.footer}`;
export const rowCls = (T: TableTheme, marked: boolean) =>
  `cursor-pointer align-middle ${marked ? T.rowMarked : `${T.row} ${T.zebra}`}`;

/* ---------- Popup ---------- */
export const overlay = 'fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/60 p-6';
export const modalLight = 'w-full max-w-3xl rounded-xl bg-white text-gray-800 shadow-2xl';
export const modalDark = 'w-full max-w-6xl rounded-xl border border-zinc-600 bg-zinc-900 shadow-2xl';
export const modalHead = 'flex items-center justify-between rounded-t-xl bg-[#00919f] px-4 py-2.5';
export const gridInput =
  'rounded border border-zinc-600 bg-zinc-800 px-1.5 py-1 text-xs text-gray-100 placeholder-gray-500 [color-scheme:dark] focus:border-[#00919f] focus:outline-none';

/* =====================================================================
   MODE DARK / LIGHT TABEL (tersimpan & sinkron antar menu)
   ===================================================================== */
const KEY = 'tableDark';
const listeners = new Set<() => void>();

function read(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); }; // sinkron antar tab
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage); };
}

export function setTableDark(v: boolean) {
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* abaikan */ }
  listeners.forEach((l) => l());
}

/** const { dark, T, toggle } = useTableDark(); */
export function useTableDark() {
  const dark = useSyncExternalStore(subscribe, read, () => false);
  return {
    dark,
    T: (dark ? TABLE_THEME.dark : TABLE_THEME.light) as TableTheme,
    toggle: () => setTableDark(!read()),
  };
}