import { useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { FiPlus, FiUpload, FiTrash2 } from 'react-icons/fi';
import { supabase } from '../supabaseClient'; // sesuaikan path client Anda
import OrderPicker from '../components/OrderPicker';

const PAGE_SIZE = 25;
const empty = { kode_material: '', nama_material: '', qty: '', satuan: '', keterangan: '' };

export default function Material() {
  const [order, setOrder] = useState(null);
  const [form, setForm] = useState(empty);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    let q = supabase.from('mntp_material').select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (search.trim()) {
      const s = search.trim().replace(/[,()]/g, '');
      q = q.or(`kode_material.ilike.%${s}%,nama_material.ilike.%${s}%`);
    }
    const { data, count, error } = await q;
    if (error) return Swal.fire('Gagal', error.message, 'error');
    setRows(data); setTotal(count ?? 0);
  }, [page, search]);

  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    if (!order) return Swal.fire('Pilih order dulu', '', 'warning');

    const { error } = await supabase.from('mntp_material').insert({
      order: order.order,
      ...form,
      qty: Number(form.qty) || 0,
    });
    if (error) {
      const msg = error.message.includes('tidak ditemukan')
        ? 'Order tidak valid, pilih order yang terdaftar.' : error.message;
      return Swal.fire('Gagal', msg, 'error');
    }
    Swal.fire({ icon: 'success', title: 'Tersimpan', timer: 1000, showConfirmButton: false });
    setForm(empty); load(); // order tetap terpilih agar input material berikutnya cepat
  }

  async function remove(id) {
    const ok = await Swal.fire({
      title: 'Hapus material ini?', icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Hapus',
    });
    if (!ok.isConfirmed) return;
    const { error } = await supabase.from('mntp_material').delete().eq('id', id);
    if (error) Swal.fire('Gagal', error.message, 'error'); else load();
  }

  // Header Excel: order, kode_material, nama_material, qty, satuan, keterangan
  async function importExcel(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const wb = XLSX.read(await file.arrayBuffer());
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const data = raw.map((r) => ({
      order: Number(String(r.order).trim()),
      kode_material: String(r.kode_material).trim(),
      nama_material: String(r.nama_material).trim(),
      qty: Number(r.qty) || 0,
      satuan: String(r.satuan).trim(),
      keterangan: String(r.keterangan).trim(),
    })).filter((r) => r.order && r.kode_material);

    if (!data.length) return Swal.fire('File kosong / kolom tidak sesuai', '', 'warning');

    // validasi: semua order harus ada di mntp_tcr
    const uniq = [...new Set(data.map((r) => r.order))];
    const found = new Set();
    for (let i = 0; i < uniq.length; i += 200) {
      const { data: d, error } = await supabase.from('mntp_tcr')
        .select('order').in('order', uniq.slice(i, i + 200));
      if (error) return Swal.fire('Gagal', error.message, 'error');
      d.forEach((x) => found.add(Number(x.order)));
    }
    const missing = uniq.filter((o) => !found.has(o));
    if (missing.length) {
      return Swal.fire({
        icon: 'error',
        title: `${missing.length} order belum ada di mntp_tcr`,
        text: missing.slice(0, 20).join(', ') + (missing.length > 20 ? ' ...' : ''),
      });
    }

    Swal.fire({ title: 'Mengimpor...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    for (let i = 0; i < data.length; i += 500) {
      const { error } = await supabase.from('mntp_material').insert(data.slice(i, i + 500));
      if (error) return Swal.fire('Gagal di baris ' + (i + 1), error.message, 'error');
    }
    Swal.fire('Berhasil', `${data.length} material diimpor`, 'success');
    load();
  }

  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none';
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-semibold">Material per Order</h1>

      <form onSubmit={save} className="grid gap-4 rounded-xl border bg-white p-4 md:grid-cols-3">
        <div className="md:col-span-3"><OrderPicker value={order} onChange={setOrder} /></div>
        <input className={input} placeholder="Kode material *" required
               value={form.kode_material} onChange={(e) => setForm({ ...form, kode_material: e.target.value })} />
        <input className={input} placeholder="Nama material"
               value={form.nama_material} onChange={(e) => setForm({ ...form, nama_material: e.target.value })} />
        <div className="flex gap-2">
          <input className={input} type="number" min="0" step="any" placeholder="Qty"
                 value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
          <input className={input} placeholder="Satuan"
                 value={form.satuan} onChange={(e) => setForm({ ...form, satuan: e.target.value })} />
        </div>
        <input className={`${input} md:col-span-3`} placeholder="Keterangan"
               value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} />
        <div className="flex gap-2 md:col-span-3">
          <button disabled={!order}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-40">
            <FiPlus /> Simpan
          </button>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-gray-50">
            <FiUpload /> Import Excel
            <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={importExcel} />
          </label>
        </div>
      </form>

      <div className="rounded-xl border bg-white p-4">
        <input className={`${input} mb-3 max-w-xs`} placeholder="Cari kode / nama material..."
               value={search} onChange={(e) => { setPage(0); setSearch(e.target.value); }} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-gray-600">
              <tr>
                {['Order', 'Kode', 'Nama', 'Qty', 'Satuan', 'Keterangan', 'Dibuat', ''].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium">{r.order}</td>
                  <td className="px-3 py-2">{r.kode_material}</td>
                  <td className="px-3 py-2">{r.nama_material}</td>
                  <td className="px-3 py-2">{r.qty}</td>
                  <td className="px-3 py-2">{r.satuan}</td>
                  <td className="px-3 py-2">{r.keterangan}</td>
                  <td className="px-3 py-2">{dayjs(r.created_at).format('DD/MM/YY HH:mm')}</td>
                  <td className="px-3 py-2">
                    <button onClick={() => remove(r.id)} className="text-red-500 hover:text-red-700">
                      <FiTrash2 />
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan="8" className="px-3 py-6 text-center text-gray-400">Belum ada data</td></tr>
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