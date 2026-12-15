'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
  Plus, Pencil, ToggleLeft, ToggleRight, X, Check, Loader2,
  AlertCircle, Trash2, ImagePlus, Upload, Star, Download,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/money';
import FeaturedOrderCard, { type FeaturedItem } from '@/components/admin/FeaturedOrderCard';
import RelatedProductsPicker from '@/components/admin/RelatedProductsPicker';

interface Product {
  id: string;
  name: string;
  nameEn?: string;
  slug: string;
  slugPt?: string | null;
  sku?: string | null;
  description: string;
  descriptionEn?: string;
  color?: string;
  colorEn?: string;
  groupId?: string;
  price: number;
  stock: number;
  category?: { id: string; name: string; slug: string };
  images: string[];
  active: boolean;
  featured: boolean;
  featuredOrder: number;
  pinnedInShop?: boolean;
  relatedIds?: string[];
  downloadUrl?: string | null;
  downloadUrlEn?: string | null;
  ebookFile?: string | null;
  ebookFileEn?: string | null;
  /** Pack para grupos: nº de bolas (null = não é pack), cores (ids, por ordem) e guia em PDF. */
  packSize?: number | null;
  packComponentIds?: string[];
  guideFile?: string | null;
  guideFileEn?: string | null;
}

/** Iguais aos limites da API (products/product.dto.ts). */
const MIN_PACK_SIZE = 2;
const MAX_PACK_SIZE = 500;
const MAX_PACK_COMPONENTS = 12;

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface AvailableImage {
  path: string;
  folder: string;
}

const EMPTY_FORM = {
  name: '',
  nameEn: '',
  slug: '',
  slugPt: '',
  sku: '',
  description: '',
  descriptionEn: '',
  color: '',
  colorEn: '',
  groupId: '',
  price: '',
  stock: '',
  categoryId: '',
  images: [] as string[],
  active: true,
  featured: false,
  pinnedInShop: false,
  relatedIds: [] as string[],
  downloadUrl: '',
  downloadUrlEn: '',
  ebookFile: '',
  ebookFileEn: '',
  packSize: '',
  packComponentIds: [] as string[],
  guideFile: '',
  guideFileEn: '',
};

/** Campo vazio = não é pack; senão um inteiro dentro dos limites (NaN = inválido). */
function parsePackSize(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const size = Number(trimmed);
  return Number.isInteger(size) && size >= MIN_PACK_SIZE && size <= MAX_PACK_SIZE ? size : NaN;
}

/* ─── Pack para grupos ─────────────────────────────────────────────────── */

type ProductForm = typeof EMPTY_FORM;

function PackSection({
  form,
  onField,
  options,
}: {
  form: ProductForm;
  onField: (key: keyof ProductForm, value: string | boolean | string[]) => void;
  options: { id: string; name: string; active: boolean }[];
}) {
  const isPack = form.packSize.trim() !== '';
  return (
    <div className="col-span-2 border border-gray-200 rounded-xl p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-800">Pack para grupos</h3>
        <p className="text-xs text-gray-400">
          Ex.: Pack Turma (12 bolas). O cliente reparte as bolas pelas cores escolhidas aqui; sem escolha vão sortidas.
          O stock do pack vem do stock das cores. Deixa o nº de bolas vazio se este produto não for um pack.
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nº de bolas por pack</label>
        <input
          type="number"
          min={MIN_PACK_SIZE}
          max={MAX_PACK_SIZE}
          step={1}
          value={form.packSize}
          onChange={(e) => onField('packSize', e.target.value)}
          className="input text-sm w-32"
          placeholder="ex.: 12"
        />
      </div>
      {isPack && (
        <>
          <RelatedProductsPicker
            options={options}
            currentId={null}
            value={form.packComponentIds}
            onChange={(ids) => onField('packComponentIds', ids)}
            label="Cores do pack"
            hint="Produtos físicos (uma bola por cor), pela ordem em que aparecem na página do produto. As cores inativas não aparecem."
            addLabel="+ Adicionar cor…"
            max={MAX_PACK_COMPONENTS}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Guia em PDF no R2 <span className="text-gray-400 font-normal">(Português)</span></label>
              <input
                type="text"
                value={form.guideFile}
                onChange={(e) => onField('guideFile', e.target.value)}
                className="input text-sm font-mono"
                placeholder="ebooks/guia-professor-pt.pdf"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Guia em PDF no R2 <span className="text-gray-400 font-normal">(English)</span></label>
              <input
                type="text"
                value={form.guideFileEn}
                onChange={(e) => onField('guideFileEn', e.target.value)}
                className="input text-sm font-mono"
                placeholder="ebooks/teacher-guide-en.pdf"
              />
            </div>
          </div>
          <p className="text-xs text-gray-400">
            Guia do professor/treinador: nome do ficheiro no bucket R2 privado. Depois do pagamento, o cliente recebe-o por email em anexo, como os ebooks.
          </p>
        </>
      )}
    </div>
  );
}

/* ─── Image Picker Overlay ─────────────────────────────────────────────── */

function ImagePicker({
  selected,
  onToggle,
  onClose,
}: {
  selected: string[];
  onToggle: (path: string) => void;
  onClose: () => void;
}) {
  const [images, setImages] = useState<AvailableImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/images')
      .then((r) => r.json())
      .then((data) => setImages(data))
      .finally(() => setLoading(false));
  }, []);

  const [uploadError, setUploadError] = useState('');

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/images', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.path) {
        setImages((prev) => [{ path: data.path, folder: 'images/produtos' }, ...prev]);
        onToggle(data.path);
      } else {
        setUploadError(data.error ?? 'Upload falhou');
      }
    } catch {
      setUploadError('Erro de rede — tenta novamente');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const filtered = images.filter((img) =>
    img.path.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl flex flex-col max-h-[85vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
          <h3 className="text-lg font-bold text-brand-dark">Escolher imagem</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 border-b flex-shrink-0 space-y-2">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrar imagens..."
              className="input flex-1 text-sm py-2"
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="btn-secondary flex items-center gap-2 text-sm whitespace-nowrap"
            >
              {uploading
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Upload className="w-4 h-4" />}
              Upload
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUpload}
            />
          </div>
          {uploadError && (
            <p className="text-red-500 text-xs flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {uploadError}
            </p>
          )}
        </div>

        {/* Grid */}
        <div className="overflow-y-auto p-4 flex-1">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> A carregar...
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-gray-400 py-16 text-sm">Nenhuma imagem encontrada.</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {filtered.map((img) => {
                const isSelected = selected.includes(img.path);
                return (
                  <button
                    key={img.path}
                    onClick={() => onToggle(img.path)}
                    className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                      isSelected
                        ? 'border-brand-primary ring-2 ring-brand-primary/30'
                        : 'border-transparent hover:border-gray-300'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.path} alt="" className="w-full h-full object-cover" />
                    {isSelected && (
                      <div className="absolute inset-0 bg-brand-primary/30 flex items-center justify-center">
                        <div className="bg-brand-primary rounded-full p-1">
                          <Check className="w-4 h-4 text-white" />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex-shrink-0 flex items-center justify-between">
          <p className="text-sm text-gray-500">
            {selected.length} imagem{selected.length !== 1 ? 's' : ''} selecionada{selected.length !== 1 ? 's' : ''}
          </p>
          <button onClick={onClose} className="btn-primary">
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Page ────────────────────────────────────────────────────────── */

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Edit / create modal
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [langTab, setLangTab] = useState<'pt' | 'en'>('pt');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Image picker
  const [showPicker, setShowPicker] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  function fetchProducts() {
    setLoading(true);
    Promise.all([
      api.get('/products?all=true'),
      api.get('/categories?all=true'),
    ])
      .then(([prodRes, catRes]) => {
        setProducts(prodRes.data);
        setCategories(catRes.data);
      })
      .catch(() => setError('Erro ao carregar produtos.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchProducts(); }, []);

  /* ── Modal helpers ── */

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSaveError('');
    setLangTab('pt');
    setModal('create');
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      nameEn: p.nameEn ?? '',
      slug: p.slug,
      slugPt: p.slugPt ?? '',
      sku: p.sku ?? '',
      description: p.description ?? '',
      descriptionEn: p.descriptionEn ?? '',
      color: p.color ?? '',
      colorEn: p.colorEn ?? '',
      groupId: p.groupId ?? '',
      price: String(p.price),
      stock: String(p.stock),
      categoryId: p.category?.id ?? '',
      images: p.images ?? [],
      active: p.active,
      featured: p.featured ?? false,
      pinnedInShop: p.pinnedInShop ?? false,
      relatedIds: p.relatedIds ?? [],
      downloadUrl: p.downloadUrl ?? '',
      downloadUrlEn: p.downloadUrlEn ?? '',
      ebookFile: p.ebookFile ?? '',
      ebookFileEn: p.ebookFileEn ?? '',
      packSize: p.packSize ? String(p.packSize) : '',
      packComponentIds: p.packComponentIds ?? [],
      guideFile: p.guideFile ?? '',
      guideFileEn: p.guideFileEn ?? '',
    });
    setSaveError('');
    setLangTab('pt');
    setModal('edit');
  }

  function closeModal() {
    setModal(null);
    setEditing(null);
    setSaving(false);
    setSaved(false);
    setSaveError('');
  }

  const isEbooksCategory = categories.find((c) => c.id === form.categoryId)?.slug === 'ebooks';

  function handleField(key: keyof typeof EMPTY_FORM, value: string | boolean | string[]) {
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'name' && typeof value === 'string' && modal === 'create') {
        next.slug = value
          .toLowerCase()
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .replace(/[^a-z0-9\s-]/g, '')
          .trim()
          .replace(/\s+/g, '-');
      }
      return next;
    });
  }

  /* ── Image helpers ── */

  function toggleImage(path: string) {
    setForm((f) => {
      const already = f.images.includes(path);
      return {
        ...f,
        images: already ? f.images.filter((p) => p !== path) : [...f.images, path],
      };
    });
  }

  function removeImage(path: string) {
    setForm((f) => ({ ...f, images: f.images.filter((p) => p !== path) }));
  }

  /* ── Save ── */

  async function handleSave() {
    const packSize = parsePackSize(form.packSize);
    if (Number.isNaN(packSize)) {
      setSaveError(`O nº de bolas do pack tem de ser um número inteiro entre ${MIN_PACK_SIZE} e ${MAX_PACK_SIZE} (vazio = não é pack).`);
      return;
    }
    const price = parseFloat(form.price);
    // Pack: o stock não se edita — vem das bolas de cada cor (a API calcula-o)
    const stock = packSize ? 0 : parseInt(form.stock, 10);
    const missing = [
      !form.name.trim() && 'nome',
      isNaN(price) && 'preço',
      isNaN(stock) && 'stock',
    ].filter(Boolean);
    if (missing.length > 0) {
      setSaveError(`Preenche os campos obrigatórios: ${missing.join(', ')}.`);
      return;
    }

    const payload = {
      name: form.name,
      nameEn: form.nameEn || undefined,
      slug: form.slug,
      // vazio → null: o URL em PT volta a usar o slug principal
      slugPt: form.slugPt.trim() || null,
      // vazio na edição mantém o SKU atual; na criação é gerado automaticamente
      ...(form.sku.trim() ? { sku: form.sku.trim() } : {}),
      description: form.description,
      descriptionEn: form.descriptionEn || undefined,
      color: form.color.trim(),
      colorEn: form.colorEn.trim(),
      groupId: form.groupId.trim(),
      price,
      stock,
      images: form.images,
      active: form.active,
      featured: form.featured,
      pinnedInShop: form.pinnedInShop,
      relatedIds: form.relatedIds,
      // vazio → null, para se poder apagar o link
      downloadUrl: form.downloadUrl.trim() || null,
      downloadUrlEn: form.downloadUrlEn.trim() || null,
      ebookFile: form.ebookFile.trim() || null,
      ebookFileEn: form.ebookFileEn.trim() || null,
      // Pack para grupos: vazio → null (deixa de ser pack e perde as cores)
      packSize,
      packComponentIds: packSize ? form.packComponentIds : [],
      guideFile: form.guideFile.trim() || null,
      guideFileEn: form.guideFileEn.trim() || null,
      ...(form.categoryId ? { categoryId: form.categoryId } : {}),
    };

    setSaving(true);
    setSaveError('');
    try {
      if (modal === 'create') {
        await api.post('/products', payload);
      } else if (editing) {
        await api.patch(`/products/${editing.id}`, payload);
      }
      setSaved(true);
      setTimeout(() => {
        closeModal();
        fetchProducts();
      }, 700);
    } catch (err: any) {
      setSaveError(err?.response?.data?.message ?? 'Erro ao guardar.');
      setSaving(false);
    }
  }

  /* ── Toggle active ── */

  async function toggleActive(p: Product) {
    setProducts((prev) =>
      prev.map((x) => (x.id === p.id ? { ...x, active: !x.active } : x)),
    );
    try {
      await api.patch(`/products/${p.id}`, { active: !p.active });
    } catch {
      setProducts((prev) =>
        prev.map((x) => (x.id === p.id ? { ...x, active: p.active } : x)),
      );
    }
  }

  /* ── Toggle featured ── */

  async function toggleFeatured(p: Product) {
    // Um novo destaque vai para o fim da lista (o backend faz o mesmo)
    const lastOrder = Math.max(-1, ...products.filter((x) => x.featured).map((x) => x.featuredOrder));
    setProducts((prev) =>
      prev.map((x) =>
        x.id === p.id
          ? { ...x, featured: !x.featured, featuredOrder: x.featured ? x.featuredOrder : lastOrder + 1 }
          : x,
      ),
    );
    try {
      await api.patch(`/products/${p.id}`, { featured: !p.featured });
    } catch {
      setProducts((prev) =>
        prev.map((x) => (x.id === p.id ? { ...x, featured: p.featured } : x)),
      );
    }
  }

  /* ── Exportar catálogo para a Batch ── */

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  async function exportBatchCsv() {
    setExporting(true);
    setExportError('');
    try {
      const res = await api.get('/products/export/batch', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data as Blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'reaxone-produtos-batch.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Erro ao exportar o catálogo. Tenta novamente.');
    } finally {
      setExporting(false);
    }
  }

  /* ── Featured order ── */

  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState('');

  // sort estável: empates mantêm a ordem da API (mais recentes primeiro), como no backend
  const featuredItems: FeaturedItem[] = products
    .filter((p) => p.featured)
    .sort((a, b) => a.featuredOrder - b.featuredOrder);

  async function reorderFeatured(next: FeaturedItem[]) {
    const previous = products;
    const orderById = new Map(next.map((p, i) => [p.id, i]));
    setProducts((prev) =>
      prev.map((x) => (orderById.has(x.id) ? { ...x, featuredOrder: orderById.get(x.id)! } : x)),
    );
    setOrderSaving(true);
    setOrderError('');
    try {
      await api.patch('/products/featured/order', { ids: next.map((p) => p.id) });
    } catch (err: any) {
      setProducts(previous);
      setOrderError(err?.response?.data?.message ?? 'Erro ao guardar a ordem.');
    } finally {
      setOrderSaving(false);
    }
  }

  /* ── Delete ── */

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err: any) {
      setDeleteError(err?.response?.data?.message ?? 'Erro ao apagar o produto.');
    } finally {
      setDeleting(false);
    }
  }

  /* ─────────────────────────────────────────────────────────────────────── */

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Produtos</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {loading ? '...' : `${products.length} produto${products.length !== 1 ? 's' : ''}`}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row w-full sm:w-auto">
          <button
            onClick={exportBatchCsv}
            disabled={exporting}
            className="btn-secondary flex items-center justify-center gap-2 w-full sm:w-auto"
            title="CSV no formato do template da Batch (só produtos físicos)"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Exportar para a Batch (CSV)
          </button>
          <button onClick={openCreate} className="btn-primary flex items-center justify-center gap-2 w-full sm:w-auto">
            <Plus className="w-4 h-4" />
            Novo produto
          </button>
        </div>
      </div>
      {exportError && (
        <p className="text-red-500 text-sm flex items-center gap-1 -mt-6 mb-6">
          <AlertCircle className="w-4 h-4" /> {exportError}
        </p>
      )}

      {error && (
        <div className="flex items-center gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-6 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-20 text-brand-muted">
          <Loader2 className="w-5 h-5 animate-spin mr-2" />
          A carregar...
        </div>
      )}

      {!loading && (
        <FeaturedOrderCard
          items={featuredItems}
          saving={orderSaving}
          error={orderError}
          onReorder={reorderFeatured}
        />
      )}

      {/* Table */}
      {!loading && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Produto</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Categoria</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Preço</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide hidden sm:table-cell">Stock</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Estado</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide" title="Destaque na página inicial">⭐</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-gray-400 text-sm">
                    Nenhum produto. Clica em "Novo produto" para começar.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-brand-light flex-shrink-0">
                          {p.images[0] && (
                            <Image src={p.images[0]} alt={p.name} fill className="object-cover" sizes="40px" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-brand-dark leading-tight">{p.name}</p>
                          <p className="text-xs text-gray-400">
                            {p.slug}{p.sku && <span className="font-mono"> · {p.sku}</span>}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 hidden md:table-cell">
                      {p.category?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-brand-dark">
                      {formatPrice(p.price, 'pt')}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <span className={`text-sm font-medium ${
                        p.stock === 0 ? 'text-red-500' : p.stock < 10 ? 'text-yellow-600' : 'text-gray-700'
                      }`}>
                        {p.stock}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleActive(p)}
                        className="flex items-center gap-1.5 text-xs font-medium transition-colors"
                        title={p.active ? 'Clica para desativar' : 'Clica para ativar'}
                      >
                        {p.active
                          ? <><ToggleRight className="w-5 h-5 text-brand-green" /><span className="text-brand-green hidden sm:inline">Ativo</span></>
                          : <><ToggleLeft className="w-5 h-5 text-gray-400" /><span className="text-gray-400 hidden sm:inline">Inativo</span></>
                        }
                      </button>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => toggleFeatured(p)}
                        title={p.featured ? 'Em destaque — clica para remover' : 'Clica para colocar em destaque'}
                        className="p-1.5 rounded-lg transition-colors hover:bg-yellow-50"
                      >
                        <Star
                          className={`w-4 h-4 transition-colors ${
                            p.featured ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300 hover:text-yellow-300'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEdit(p)}
                          className="text-gray-400 hover:text-brand-primary transition-colors p-1.5 rounded-lg hover:bg-brand-primary/10"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { setDeleteTarget(p); setDeleteError(''); }}
                          className="text-gray-400 hover:text-red-500 transition-colors p-1.5 rounded-lg hover:bg-red-50"
                          title="Apagar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Delete confirmation modal ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <h2 className="text-base font-bold text-brand-dark">Apagar produto?</h2>
                <p className="text-sm text-gray-500">{deleteTarget.name}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-5">
              Esta ação é irreversível. Se o produto tiver encomendas associadas, não poderá ser apagado.
            </p>
            {deleteError && (
              <div className="flex items-start gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                {deleteError}
              </div>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => { setDeleteTarget(null); setDeleteError(''); }}
                disabled={deleting}
                className="btn-secondary flex-1"
              >
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg font-semibold bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Apagar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit / Create modal ── */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
              <h2 className="text-lg font-bold text-brand-dark">
                {modal === 'create' ? 'Novo produto' : 'Editar produto'}
              </h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-5 flex-1">
              <div className="grid grid-cols-2 gap-4">

                {/* ── Language tabs ── */}
                <div className="col-span-2">
                  <div className="flex rounded-lg border border-gray-200 overflow-hidden mb-4 w-fit">
                    <button
                      type="button"
                      onClick={() => setLangTab('pt')}
                      className={`px-4 py-1.5 text-sm font-medium transition-colors flex items-center gap-1.5 ${
                        langTab === 'pt'
                          ? 'bg-brand-dark text-white'
                          : 'bg-white text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      🇵🇹 Português
                    </button>
                    <button
                      type="button"
                      onClick={() => setLangTab('en')}
                      className={`px-4 py-1.5 text-sm font-medium transition-colors flex items-center gap-1.5 border-l border-gray-200 ${
                        langTab === 'en'
                          ? 'bg-brand-dark text-white'
                          : 'bg-white text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      🇬🇧 English
                      {form.nameEn ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-green inline-block" title="Preenchido" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-300 inline-block" title="Por preencher" />
                      )}
                    </button>
                  </div>

                  {langTab === 'pt' ? (
                    <>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Nome * <span className="text-gray-400 font-normal">(Português)</span></label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => handleField('name', e.target.value)}
                        className="input"
                        placeholder="Bola de Reação Verde"
                      />
                    </>
                  ) : (
                    <>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Nome <span className="text-gray-400 font-normal">(English)</span></label>
                      <input
                        type="text"
                        value={form.nameEn}
                        onChange={(e) => handleField('nameEn', e.target.value)}
                        className="input"
                        placeholder="Green Reaction Ball"
                      />
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Slug (URL)</label>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => handleField('slug', e.target.value)}
                    className="input text-sm font-mono"
                    placeholder="bola-reacao-verde"
                  />
                  <p className="text-xs text-gray-400 mt-1">URL em inglês (e em PT, se o slug PT ficar vazio). É também o ID do produto no Google e na Meta.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Slug PT (URL em português)</label>
                  <input
                    type="text"
                    value={form.slugPt}
                    onChange={(e) => handleField('slugPt', e.target.value)}
                    className="input text-sm font-mono"
                    placeholder="pack-padel-sem-lesoes"
                  />
                  <p className="text-xs text-gray-400 mt-1">Opcional. Os links antigos com o slug principal redirecionam para este.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">SKU (Batch)</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => handleField('sku', e.target.value)}
                    className="input text-sm font-mono"
                    placeholder={modal === 'create' ? 'Automático (RX-0001…)' : ''}
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    Referência do artigo no armazém da Batch. Se mudares, atualiza também na Batch.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Categoria</label>
                  <select
                    value={form.categoryId}
                    onChange={(e) => handleField('categoryId', e.target.value)}
                    className="input"
                  >
                    <option value="">— Sem categoria —</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  {langTab === 'pt' ? (
                    <>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Cor <span className="text-gray-400 font-normal">(Português)</span></label>
                      <input
                        type="text"
                        value={form.color}
                        onChange={(e) => handleField('color', e.target.value)}
                        className="input"
                        placeholder="Branco/Preto"
                      />
                    </>
                  ) : (
                    <>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Color <span className="text-gray-400 font-normal">(English)</span></label>
                      <input
                        type="text"
                        value={form.colorEn}
                        onChange={(e) => handleField('colorEn', e.target.value)}
                        className="input"
                        placeholder="White/Black"
                      />
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Grupo de cores <span className="text-gray-400 font-normal">(Google Shopping)</span></label>
                  <input
                    type="text"
                    value={form.groupId}
                    onChange={(e) => handleField('groupId', e.target.value)}
                    className="input text-sm font-mono"
                    placeholder="meias-reaxone-performance-casual"
                  />
                  <p className="text-xs text-gray-400 mt-1">Igual em todas as cores do mesmo produto.</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Preço (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.price}
                    onChange={(e) => handleField('price', e.target.value)}
                    className="input"
                    placeholder="14.99"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Stock {form.packSize.trim() ? <span className="text-gray-400 font-normal">(calculado pelas cores do pack)</span> : '*'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.packSize.trim() ? '' : form.stock}
                    onChange={(e) => handleField('stock', e.target.value)}
                    disabled={!!form.packSize.trim()}
                    className="input disabled:bg-gray-100 disabled:text-gray-400"
                    placeholder={form.packSize.trim() ? '—' : '50'}
                  />
                </div>

                <div className="col-span-2">
                  {langTab === 'pt' ? (
                    <>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Descrição <span className="text-gray-400 font-normal">(Português)</span></label>
                      <textarea
                        rows={3}
                        value={form.description}
                        onChange={(e) => handleField('description', e.target.value)}
                        className="input resize-none"
                        placeholder="Descrição do produto em português..."
                      />
                    </>
                  ) : (
                    <>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Description <span className="text-gray-400 font-normal">(English)</span></label>
                      <textarea
                        rows={3}
                        value={form.descriptionEn}
                        onChange={(e) => handleField('descriptionEn', e.target.value)}
                        className="input resize-none"
                        placeholder="Product description in English..."
                      />
                    </>
                  )}
                </div>

                {isEbooksCategory && (
                  <div className="col-span-2">
                    {langTab === 'pt' ? (
                      <>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Ficheiro PDF no R2 — ebook pago <span className="text-gray-400 font-normal">(Português)</span></label>
                        <input
                          type="text"
                          value={form.ebookFile}
                          onChange={(e) => handleField('ebookFile', e.target.value)}
                          className="input text-sm font-mono mb-3"
                          placeholder="ebooks/nome-do-ebook-pt.pdf"
                        />
                        <label className="block text-sm font-medium text-gray-700 mb-1">Link de download <span className="text-gray-400 font-normal">(Português)</span></label>
                        <input
                          type="url"
                          value={form.downloadUrl}
                          onChange={(e) => handleField('downloadUrl', e.target.value)}
                          className="input text-sm font-mono"
                          placeholder="https://..."
                        />
                      </>
                    ) : (
                      <>
                        <label className="block text-sm font-medium text-gray-700 mb-1">PDF file in R2 — paid ebook <span className="text-gray-400 font-normal">(English)</span></label>
                        <input
                          type="text"
                          value={form.ebookFileEn}
                          onChange={(e) => handleField('ebookFileEn', e.target.value)}
                          className="input text-sm font-mono mb-3"
                          placeholder="ebooks/ebook-name-en.pdf"
                        />
                        <label className="block text-sm font-medium text-gray-700 mb-1">Download link <span className="text-gray-400 font-normal">(English)</span></label>
                        <input
                          type="url"
                          value={form.downloadUrlEn}
                          onChange={(e) => handleField('downloadUrlEn', e.target.value)}
                          className="input text-sm font-mono"
                          placeholder="https://..."
                        />
                      </>
                    )}
                    <p className="text-xs text-gray-400 mt-1">
                      <strong>Ebook pago:</strong> nome do ficheiro no bucket R2 privado. Depois do pagamento, o cliente recebe por email os PDFs dos dois idiomas que existirem, em anexo.<br />
                      <strong>Ebook gratuito (preço 0):</strong> usa o link de download — a loja mostra o botão de download no idioma do cliente em vez de &quot;Adicionar ao carrinho&quot;.
                    </p>
                  </div>
                )}

                {/* ── Imagens ── */}
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Imagens</label>
                  <div className="flex flex-wrap gap-2">
                    {form.images.map((src, idx) => (
                      <div key={src} className="relative w-20 h-20 rounded-lg overflow-hidden bg-brand-light group flex-shrink-0">
                        <Image src={src} alt="" fill className="object-cover" sizes="80px" />
                        <button
                          onClick={() => removeImage(src)}
                          className="absolute top-1 right-1 w-5 h-5 bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3 text-white" />
                        </button>
                        <span className="absolute bottom-1 left-1 text-[10px] font-bold bg-black/50 text-white rounded px-1">
                          {idx + 1}
                        </span>
                      </div>
                    ))}

                    <button
                      onClick={() => setShowPicker(true)}
                      className="w-20 h-20 rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-400 hover:border-brand-primary hover:text-brand-primary transition-colors gap-1 flex-shrink-0"
                    >
                      <ImagePlus className="w-5 h-5" />
                      <span className="text-[10px] font-medium">Adicionar</span>
                    </button>
                  </div>
                  {form.images.length === 0 && (
                    <p className="text-xs text-gray-400 mt-1">A primeira imagem é usada como capa na loja.</p>
                  )}
                </div>

                <div className="col-span-2 space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => handleField('active', e.target.checked)}
                      className="w-4 h-4 rounded accent-brand-primary"
                    />
                    <span className="text-sm font-medium text-gray-700">Produto ativo (visível na loja)</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => handleField('featured', e.target.checked)}
                      className="w-4 h-4 rounded accent-yellow-400"
                    />
                    <span className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
                      <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                      Destaque na página inicial
                    </span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.pinnedInShop}
                      onChange={(e) => handleField('pinnedInShop', e.target.checked)}
                      className="w-4 h-4 rounded accent-brand-primary"
                    />
                    <span className="text-sm font-medium text-gray-700">Mostrar primeiro na loja (ex.: o Pack na categoria Ebooks)</span>
                  </label>
                </div>

                {!isEbooksCategory && (
                  <PackSection
                    form={form}
                    onField={handleField}
                    options={products
                      .filter((x) => x.id !== editing?.id && !x.packSize && x.category?.slug !== 'ebooks' && !x.ebookFile && !x.ebookFileEn)
                      .map((x) => ({ id: x.id, name: x.color ? `${x.name} — ${x.color}` : x.name, active: x.active }))}
                  />
                )}

                <div className="col-span-2">
                  <RelatedProductsPicker
                    options={products.map((x) => ({ id: x.id, name: x.name, active: x.active }))}
                    currentId={editing?.id ?? null}
                    value={form.relatedIds}
                    onChange={(ids) => handleField('relatedIds', ids)}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 px-6 py-4 border-t bg-gray-50 rounded-b-2xl flex-shrink-0">
              {saveError && (
                <div className="flex items-start gap-2 text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  {saveError}
                </div>
              )}
              <div className="flex gap-3">
                <button onClick={closeModal} className="btn-secondary flex-1">
                  Cancelar
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg font-semibold transition-all duration-200 ${
                    saved
                      ? 'bg-brand-green text-brand-dark'
                      : 'bg-brand-primary text-white hover:bg-red-700'
                  }`}
                >
                  {saving && !saved && <Loader2 className="w-4 h-4 animate-spin" />}
                  {saved ? <><Check className="w-4 h-4" /> Guardado!</> : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Image Picker overlay ── */}
      {showPicker && (
        <ImagePicker
          selected={form.images}
          onToggle={toggleImage}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
