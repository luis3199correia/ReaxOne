import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '@/lib/api';
import { pixelAddToCart } from '@/lib/metaPixel';
import {
  CartItem, CatalogProduct, cartTotal, isFreeEbook, linesFromStorage, pendingItem, refreshFromCatalog, sameLine, toLine,
} from './cart.rules';
import type { PackColor } from '@/lib/packs';

export type { CartItem } from './cart.rules';

const STORAGE_KEY = 'reaxone-cart';
// v1: só se guardam linhas (id, tamanho, quantidade); a v0 guardava preços e total
const STORAGE_VERSION = 1;

interface CartStore {
  items: CartItem[];
  total: number;
  /** false enquanto o carrinho guardado não tem preços do catálogo. */
  ready: boolean;
  lastAdded: CartItem | null;
  addItem: (item: CartItem) => void;
  /** `packColors` identifica a linha de um pack (cada mistura de cores é uma linha). */
  removeItem: (id: string, size?: string, packColors?: PackColor[]) => void;
  updateQuantity: (id: string, size: string | undefined, quantity: number, packColors?: PackColor[]) => void;
  clearCart: () => void;
  clearLastAdded: () => void;
  syncWithCatalog: () => Promise<void>;
}

const withTotal = (items: CartItem[]) => ({ items, total: cartTotal(items) });

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      total: 0,
      ready: false,
      lastAdded: null,

      addItem: (item) => set((state) => {
        if (isFreeEbook(item)) return state;
        // Todos os "adicionar ao carrinho" passam por aqui (página do produto e cartões)
        pixelAddToCart({ slug: item.slug ?? item.id, name: item.name, price: item.price }, item.quantity);
        const exists = state.items.some((i) => sameLine(i, item));
        const items = exists
          ? state.items.map((i) => (sameLine(i, item) ? { ...i, quantity: i.quantity + item.quantity } : i))
          : [...state.items, item];
        return { ...withTotal(items), lastAdded: item };
      }),

      removeItem: (id, size, packColors) => set((state) => withTotal(
        state.items.filter((i) => !sameLine(i, { id, size, packColors })),
      )),

      updateQuantity: (id, size, quantity, packColors) => set((state) => withTotal(
        quantity <= 0
          ? state.items.filter((i) => !sameLine(i, { id, size, packColors }))
          : state.items.map((i) => (sameLine(i, { id, size, packColors }) ? { ...i, quantity } : i)),
      )),

      clearCart: () => set({ items: [], total: 0, ready: true }),
      clearLastAdded: () => set({ lastAdded: null }),

      /** Preços, nomes e imagens sempre do catálogo; produtos que deixaram de estar à venda saem. */
      syncWithCatalog: async () => {
        if (get().items.length === 0) {
          set({ ready: true });
          return;
        }
        try {
          const { data } = await api.get<CatalogProduct[]>('/products');
          // Mantém o que o cliente mudou durante o pedido; só os dados do produto vêm do catálogo
          set((state) => ({ ...withTotal(refreshFromCatalog(state.items, data)), ready: true }));
        } catch {
          // Sem catálogo não há preços fiáveis: o carrinho fica "a carregar" e tenta de novo na próxima visita
        }
      },
    }),
    {
      name:    STORAGE_KEY,
      version: STORAGE_VERSION,
      partialize: (state) => ({ lines: state.items.map(toLine) }),
      migrate: (persisted) => ({ lines: linesFromStorage(persisted) }),
      merge: (persisted, current) => ({ ...current, items: linesFromStorage(persisted).map(pendingItem) }),
      onRehydrateStorage: () => (state) => {
        void state?.syncWithCatalog();
      },
    },
  ),
);
