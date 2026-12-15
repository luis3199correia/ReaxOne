'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Handshake, Loader2, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';

type QuoteStatus = 'NEW' | 'ANSWERED' | 'WON' | 'LOST';
type EntityType = 'SCHOOL' | 'CLUB' | 'OTHER';

interface QuoteRequest {
  id: string;
  createdAt: string;
  entityType: EntityType;
  entityName: string;
  nif: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  quantity: number;
  message: string | null;
  handDelivery: boolean;
  locale: string;
  status: QuoteStatus;
}

const ENTITY_LABELS: Record<EntityType, string> = { SCHOOL: 'Escola', CLUB: 'Clube', OTHER: 'Outro' };

const STATUS_OPTIONS: { value: QuoteStatus; label: string; className: string }[] = [
  { value: 'NEW',      label: 'Novo',       className: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'ANSWERED', label: 'Respondido', className: 'bg-yellow-50 text-yellow-800 border-yellow-200' },
  { value: 'WON',      label: 'Ganho',      className: 'bg-green-50 text-green-700 border-green-200' },
  { value: 'LOST',     label: 'Perdido',    className: 'bg-gray-100 text-gray-600 border-gray-200' },
];

const MESSAGE_PREVIEW_LENGTH = 80;

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' });
}

function statusClass(status: QuoteStatus) {
  return STATUS_OPTIONS.find((o) => o.value === status)?.className ?? '';
}

function MessageCell({ message }: { message: string | null }) {
  const [expanded, setExpanded] = useState(false);
  if (!message) return <span className="text-gray-400">—</span>;
  if (message.length <= MESSAGE_PREVIEW_LENGTH) return <span className="whitespace-pre-wrap">{message}</span>;
  return (
    <div>
      <span className="whitespace-pre-wrap">
        {expanded ? message : `${message.slice(0, MESSAGE_PREVIEW_LENGTH)}…`}
      </span>
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="block text-xs text-brand-primary hover:underline mt-1"
      >
        {expanded ? 'Mostrar menos' : 'Ver tudo'}
      </button>
    </div>
  );
}

export default function AdminOrcamentosPage() {
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<QuoteRequest[]>('/quotes');
      setQuotes(res.data);
    } catch {
      setError('Não foi possível carregar os pedidos de orçamento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function changeStatus(id: string, status: QuoteStatus) {
    setSavingId(id);
    setError('');
    try {
      const res = await api.patch<QuoteRequest>(`/quotes/${id}`, { status });
      setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, status: res.data.status } : q)));
    } catch {
      setError('Não foi possível atualizar o estado do pedido.');
    } finally {
      setSavingId(null);
    }
  }

  const newCount = quotes.filter((q) => q.status === 'NEW').length;

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Orçamentos</h1>
          <p className="text-sm text-gray-500 mt-1">
            Pedidos de escolas, clubes e outras entidades{newCount > 0 ? ` · ${newCount} por responder` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 text-sm text-gray-600 hover:text-brand-dark border border-gray-200 bg-white rounded-lg px-3 py-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {loading && quotes.length === 0 ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : quotes.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-xl p-10 text-center text-gray-500 text-sm">
          Ainda não há pedidos de orçamento.
        </div>
      ) : (
        <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Data</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Entidade</th>
                <th className="px-4 py-3">NIF</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3 text-right">Qtd.</th>
                <th className="px-4 py-3 whitespace-nowrap">Entrega em mão</th>
                <th className="px-4 py-3 min-w-[16rem]">Mensagem</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {quotes.map((q) => (
                <tr key={q.id} className={`align-top ${q.handDelivery ? 'bg-lime-50/60' : ''}`}>
                  <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDateTime(q.createdAt)}</td>
                  <td className="px-4 py-3">{ENTITY_LABELS[q.entityType] ?? q.entityType}</td>
                  <td className="px-4 py-3 font-medium text-brand-dark">
                    {q.entityName}
                    {q.locale === 'en' && <span className="ml-2 text-[10px] font-bold text-gray-400 uppercase">EN</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{q.nif ?? '—'}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-brand-dark">{q.contactName}</p>
                    <a href={`mailto:${q.email}`} className="block text-brand-primary hover:underline break-all">{q.email}</a>
                    {q.phone && (
                      <a href={`tel:${q.phone.replace(/\s+/g, '')}`} className="block text-gray-600 hover:underline whitespace-nowrap">
                        {q.phone}
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{q.quantity}</td>
                  <td className="px-4 py-3">
                    {q.handDelivery ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-green text-brand-dark text-xs font-bold px-2.5 py-1 whitespace-nowrap">
                        <Handshake className="w-3.5 h-3.5" /> Sim + aula
                      </span>
                    ) : (
                      <span className="text-gray-400">Não</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-700"><MessageCell message={q.message} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={q.status}
                        disabled={savingId === q.id}
                        onChange={(e) => changeStatus(q.id, e.target.value as QuoteStatus)}
                        className={`text-xs font-semibold border rounded-lg px-2 py-1.5 ${statusClass(q.status)}`}
                        aria-label={`Estado do pedido de ${q.entityName}`}
                      >
                        {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      {savingId === q.id && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
