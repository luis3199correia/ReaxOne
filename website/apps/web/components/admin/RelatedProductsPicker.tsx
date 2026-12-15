'use client';

import { ArrowDown, ArrowUp, X } from 'lucide-react';

/** Igual a MAX_RELATED_PRODUCTS na API (products/product.dto.ts). */
export const MAX_RELATED_PRODUCTS = 12;

interface Option {
  id: string;
  name: string;
  active: boolean;
}

interface Props {
  options: Option[];
  currentId: string | null;
  value: string[];
  onChange: (ids: string[]) => void;
  /** Textos e limite, para reutilizar o seletor (ex.: cores de um pack). */
  label?: string;
  hint?: string;
  addLabel?: string;
  max?: number;
}

function move(list: string[], from: number, to: number): string[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Produtos relacionados de um produto, pela ordem em que aparecem na loja e no checkout. */
export default function RelatedProductsPicker({
  options,
  currentId,
  value,
  onChange,
  label = 'Produtos relacionados',
  hint = 'Aparecem por esta ordem na página do produto e no checkout. Sem nenhum escolhido, a página mostra outros produtos da mesma categoria.',
  addLabel = '+ Adicionar produto relacionado…',
  max = MAX_RELATED_PRODUCTS,
}: Props) {
  const byId = new Map(options.map((o) => [o.id, o]));
  const available = options.filter((o) => o.id !== currentId && !value.includes(o.id));
  const full = value.length >= max;

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <p className="text-xs text-gray-400 mb-2">{hint}</p>

      {value.length > 0 && (
        <ol className="space-y-1.5 mb-2">
          {value.map((id, index) => {
            const option = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-sm">
                <span className="text-gray-400 w-5">{index + 1}.</span>
                <span className="flex-1 truncate">
                  {option?.name ?? 'Produto removido'}
                  {option && !option.active && <span className="text-xs text-gray-400"> (inativo — não aparece)</span>}
                </span>
                <button type="button" onClick={() => onChange(move(value, index, index - 1))} disabled={index === 0}
                  className="p-1 text-gray-500 hover:text-brand-dark disabled:opacity-30" aria-label="Subir" title="Subir">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onChange(move(value, index, index + 1))} disabled={index === value.length - 1}
                  className="p-1 text-gray-500 hover:text-brand-dark disabled:opacity-30" aria-label="Descer" title="Descer">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onChange(value.filter((v) => v !== id))}
                  className="p-1 text-gray-500 hover:text-red-600" aria-label="Remover" title="Remover">
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <select
        value=""
        disabled={full || available.length === 0}
        onChange={(e) => e.target.value && onChange([...value, e.target.value])}
        className="input text-sm"
      >
        <option value="">{full ? `Máximo de ${max} produtos` : addLabel}</option>
        {available.map((o) => (
          <option key={o.id} value={o.id}>{o.name}{o.active ? '' : ' (inativo)'}</option>
        ))}
      </select>
    </div>
  );
}
