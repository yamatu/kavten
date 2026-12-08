import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { APIResponse, Product, CartItem } from '@/types';
import { trackAnalyticsEvent } from '@/lib/analytics-tracker';

function notifySuccess(message: string) {
  void import('react-hot-toast').then(({ toast }) => toast.success(message));
}

export type CartVariant = NonNullable<CartItem['variant']>;

/** A cart line is one product in one configuration. */
export function cartLineKey(productId: number, variantId?: number | null): string {
  return `${productId}:${variantId || 0}`;
}

function itemKey(item: CartItem): string {
  return cartLineKey(item.product.id, item.variant?.id);
}

export function cartItemUnitPrice(item: CartItem): number {
  return Number(item.variant?.price ?? item.product.price) || 0;
}

export function cartItemLabel(item: CartItem): string {
  return item.variant ? `${item.product.name} (${item.variant.name})` : item.product.name;
}

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  total: number;
  itemCount: number;
  _hasHydrated: boolean;
}

interface CartActions {
  setHasHydrated: (value: boolean) => void;
  addItem: (product: Product, quantity?: number, variant?: CartVariant | null) => boolean;
  removeItem: (productId: number, variantId?: number | null) => void;
  updateQuantity: (productId: number, quantity: number, variantId?: number | null) => void;
  clearCart: () => void;
  toggleCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  calculateTotal: () => void;
  getItemQuantity: (productId: number) => number;
  isInCart: (productId: number) => boolean;
  /** Re-reads current prices (promotions start and end) for every cart line. */
  refreshPrices: () => Promise<void>;
}

export const useCartStore = create<CartState & CartActions>()(
  persist(
    (set, get) => ({
      // State
      items: [],
      isOpen: false,
      total: 0,
      itemCount: 0,
      _hasHydrated: false,

      setHasHydrated: (value) => set({ _hasHydrated: value }),

      // Actions
      addItem: (product, quantity = 1, variant = null) => {
        const price = Number(variant?.price ?? product?.price);
        if (!product || price <= 0) {
          void import('react-hot-toast').then(({ toast }) => toast.error('Please contact us for a quote before ordering this product.'));
          return false;
        }
        if (Number(product.stock_quantity) <= 0) {
          void import('react-hot-toast').then(({ toast }) => toast.error('This item is sold out and can\'t be ordered right now.'));
          return false;
        }
        // Keep the persisted cart payload tiny so localStorage never overflows quota on rich PDPs.
        const slimProduct: Product = {
          id: product.id,
          sku: product.sku,
          name: product.name,
          slug: product.slug,
          price: product.price,
          compare_price: product.compare_price,
          stock_quantity: product.stock_quantity,
          weight: product.weight,
          brand: product.brand,
          category_id: product.category_id,
          category: product.category,
          promotion: product.promotion,
          image_urls: product.image_urls,
          images: Array.isArray(product.images) ? product.images.slice(0, 1) : undefined,
        } as Product;
        const key = cartLineKey(product.id, variant?.id);
        const { items } = get();
        const existingItem = items.find((item) => itemKey(item) === key);
        const label = variant ? `${product.name} (${variant.name})` : product.name;

        if (existingItem) {
          set((state) => ({
            items: state.items.map((item) =>
              itemKey(item) === key ? { ...item, quantity: item.quantity + quantity } : item
            ),
          }));
          notifySuccess(`Updated ${label} quantity in cart`);
        } else {
          set((state) => ({
            items: [...state.items, { product: slimProduct, quantity, variant: variant || null }],
          }));
          notifySuccess(`Added ${label} to cart`);
        }

        get().calculateTotal();
        trackAnalyticsEvent('add_to_cart', {
          props: {
            slug: product.slug || product.sku || '',
            sku: product.sku || '',
            name: label,
            quantity,
          },
          value: price * quantity,
        });
        return true;
      },

      removeItem: (productId, variantId = null) => {
        const key = cartLineKey(productId, variantId);
        const item = get().items.find((i) => itemKey(i) === key);

        set((state) => ({
          items: state.items.filter((i) => itemKey(i) !== key),
        }));

        if (item) {
          notifySuccess(`Removed ${cartItemLabel(item)} from cart`);
        }

        get().calculateTotal();
      },

      updateQuantity: (productId, quantity, variantId = null) => {
        if (quantity <= 0) {
          get().removeItem(productId, variantId);
          return;
        }
        const key = cartLineKey(productId, variantId);
        set((state) => ({
          items: state.items.map((item) => (itemKey(item) === key ? { ...item, quantity } : item)),
        }));

        get().calculateTotal();
      },

      clearCart: () => {
        set({
          items: [],
          total: 0,
          itemCount: 0,
        });
      },

      toggleCart: () => {
        set((state) => ({ isOpen: !state.isOpen }));
      },

      openCart: () => {
        set({ isOpen: true });
      },

      closeCart: () => {
        set({ isOpen: false });
      },

      calculateTotal: () => {
        const { items } = get();
        const total = items.reduce((sum, item) => sum + cartItemUnitPrice(item) * item.quantity, 0);
        const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

        set({ total, itemCount });
      },

      getItemQuantity: (productId) => {
        return get().items.filter((item) => item.product.id === productId).reduce((n, item) => n + item.quantity, 0);
      },

      isInCart: (productId) => {
        return get().items.some((item) => item.product.id === productId);
      },

      refreshPrices: async () => {
        const ids = Array.from(new Set(get().items.map((item) => item.product.id))).slice(0, 40);
        if (ids.length === 0) return;
        const { apiClient } = await import('@/lib/api');
        const fresh = new Map<number, Product>();
        await Promise.all(
          ids.map(async (id) => {
            try {
              const res = await apiClient.get<APIResponse<Product>>(`/public/products/${id}`, { silentStatuses: [404] });
              if (res.data?.success && res.data.data) fresh.set(id, res.data.data);
            } catch {
              // Keep the stored price; the server re-prices the order anyway.
            }
          }),
        );
        if (fresh.size === 0) return;
        let changed = false;
        set((state) => ({
          items: state.items.map((item) => {
            const latest = fresh.get(item.product.id);
            if (!latest) return item;
            const latestVariant = item.variant ? (latest.variants || []).find((v) => v.id === item.variant?.id) : undefined;
            const product = { ...item.product, price: latest.price, compare_price: latest.compare_price, promotion: latest.promotion ?? null, stock_quantity: latest.stock_quantity };
            const variant = item.variant && latestVariant ? { ...item.variant, price: Number(latestVariant.price) } : item.variant;
            if (product.price !== item.product.price || (variant?.price ?? 0) !== (item.variant?.price ?? 0)) changed = true;
            return { ...item, product, variant };
          }),
        }));
        get().calculateTotal();
        if (changed) {
          void import('react-hot-toast').then(({ toast }) => toast('Cart prices were updated to the current offer.', { icon: 'ℹ️' }));
        }
      },
    }),
    {
      name: 'cart-storage',
      partialize: (state) => ({
        items: state.items,
        total: state.total,
        itemCount: state.itemCount,
      }),
      onRehydrateStorage: () => (state) => {
        // Recalculate total and mark hydrated so checkout never redirects before storage loads
        if (state) {
          state.calculateTotal();
          state.setHasHydrated(true);
        }
      },
    }
  )
);

// Selectors
export const useCart = () => {
  const store = useCartStore();
  useEffect(() => {
    if (!store._hasHydrated && typeof window !== 'undefined' && useCartStore.persist?.hasHydrated?.()) {
      store.setHasHydrated(true);
    }
  }, [store._hasHydrated, store.setHasHydrated]);
  return {
    items: store.items,
    isOpen: store.isOpen,
    total: store.total,
    itemCount: store.itemCount,
    hasHydrated: store._hasHydrated,
    addItem: store.addItem,
    removeItem: store.removeItem,
    updateQuantity: store.updateQuantity,
    clearCart: store.clearCart,
    toggleCart: store.toggleCart,
    openCart: store.openCart,
    closeCart: store.closeCart,
    getItemQuantity: store.getItemQuantity,
    isInCart: store.isInCart,
  };
};

// Helper hooks
export const useCartItems = () => useCartStore((state) => state.items);
export const useCartTotal = () => useCartStore((state) => state.total);
export const useCartItemCount = () => useCartStore((state) => state.itemCount);
export const useCartOpen = () => useCartStore((state) => state.isOpen);

/** Refresh cart prices when a cart view becomes visible. */
export function useRefreshCartPrices(active = true) {
  const refresh = useCartStore((state) => state.refreshPrices);
  useEffect(() => {
    if (active) void refresh();
  }, [active, refresh]);
}
