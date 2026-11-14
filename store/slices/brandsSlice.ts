import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { ProductBrand } from '@/types/product';

export interface BrandsState {
  items: ProductBrand[];
}

export const INITIAL_BRANDS: ProductBrand[] = [];

const initialState: BrandsState = {
  items: [],
};

export const brandsSlice = createSlice({
  name: 'brands',
  initialState,
  reducers: {
    addBrand(
      state,
      action: PayloadAction<Omit<ProductBrand, 'id'> & { id?: string }>
    ) {
      const resolvedId = action.payload.id || `brand-${Date.now()}`;
      const newBrand: ProductBrand = {
        ...action.payload,
        id: resolvedId,
        brand_active: action.payload.brand_active ?? true,
        productCount: action.payload.productCount ?? 0,
      };
      state.items.unshift(newBrand);
    },
    updateBrand(state, action: PayloadAction<ProductBrand>) {
      const index = state.items.findIndex((b) => b.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = action.payload;
      }
    },
    deleteBrand(state, action: PayloadAction<string>) {
      state.items = state.items.filter((b) => b.id !== action.payload);
    },
    toggleBrandStatus(
      state,
      action: PayloadAction<{ id: string; brand_active?: boolean }>
    ) {
      const target = state.items.find((b) => b.id === action.payload.id);
      if (target) {
        target.brand_active =
          action.payload.brand_active !== undefined
            ? action.payload.brand_active
            : !target.brand_active;
      }
    },
    setBrands(state, action: PayloadAction<ProductBrand[]>) {
      state.items = action.payload;
    },
    // Drag and Drop reorder brands by priority
    reorderBrands(
      state,
      action: PayloadAction<ProductBrand[] | { sourceId: string; targetId: string }>
    ) {
      const payload = action.payload;
      if (Array.isArray(payload)) {
        state.items = payload.map((b, idx) => ({
          ...b,
          priority: idx + 1,
        }));
        return;
      }

      const { sourceId, targetId } = payload;
      const srcIdx = state.items.findIndex((b) => b.id === sourceId);
      const destIdx = state.items.findIndex((b) => b.id === targetId);

      if (srcIdx >= 0 && destIdx >= 0 && srcIdx !== destIdx) {
        const [moved] = state.items.splice(srcIdx, 1);
        state.items.splice(destIdx, 0, moved);
        state.items.forEach((b, idx) => {
          b.priority = idx + 1;
        });
      }
    },
  },
});

export const {
  addBrand,
  updateBrand,
  deleteBrand,
  toggleBrandStatus,
  setBrands,
  reorderBrands,
} = brandsSlice.actions;

export default brandsSlice.reducer;
