import { SpuProductAttributes, SpuSkuItem, SpuVariationGroup } from "@/types/product";

export const NEXT_ALL_SPU_LIST_ENDPOINT = "/api/product/spu/all/list";
export const NEXT_DRAFTED_SPU_LIST_ENDPOINT = "/api/product/spu/drafted/list";
export const NEXT_PUBLISHED_SPU_LIST_ENDPOINT = "/api/product/spu/published/list";
export const NEXT_CREATE_SPU_ENDPOINT = "/api/product/spu/create";
export const NEXT_UPDATE_SPU_ENDPOINT = "/api/product/spu/update";
export const NEXT_PUBLISH_SPU_ENDPOINT = "/api/product/spu/publish";
export const NEXT_UNPUBLISH_SPU_ENDPOINT = "/api/product/spu/unpublish";

export const DEFAULT_SPU_VARIATION_IMAGE =
  "https://res.cloudinary.com/dgincjt1i/image/upload/v1751873400/Image-not-found_qxnjwm.png";

export const DEFAULT_THUMB =
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=300&q=80";

export const SPU_LIST_KEYS = [
  "spus",
  "products",
  "items",
  "list",
  "results",
  "docs",
  "data",
  "drafts",
  "published",
] as const;

export interface CreateSpuPayload {
  product_name: string;
  product_thumb: string;
  product_images: string[];
  product_description: string;
  product_price: number;
  product_brand: string;
  product_category: string[];
  product_attributes: SpuProductAttributes;
  product_variations: SpuVariationGroup[];
  sku_list: SpuSkuItem[];
}

export interface SpuListQueryParams {
  limit?: number;
  page?: number;
  skip?: number;
  status?: string;
  sort?: string;
  search?: string;
}

export interface SpuListPaginationMeta {
  total: number | null;
  totalPages: number | null;
  page: number | null;
  limit: number | null;
  hasNextPage: boolean | null;
  allCount: number | null;
  publishedCount: number | null;
  draftedCount: number | null;
  outOfStockCount: number | null;
  archivedCount: number | null;
}

export const EXAMPLE_CREATE_SPU_PAYLOAD: CreateSpuPayload = {
  product_name: "New Jeans Notification 2",
  product_thumb: DEFAULT_SPU_VARIATION_IMAGE,
  product_images: [DEFAULT_SPU_VARIATION_IMAGE],
  product_description:
    "<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Aenean auctor tristique tortor, vel tincidunt nunc cursus vel. Pellentesque habitant morbi tristique senectus et netus et malesuada fames ac turpis egestas. Quisque facilisis mauris sapien. Sed non urna et lorem sodales imperdiet id vel sem. Curabitur metus dui, congue ac tellus sed, pharetra vulputate lectus. Curabitur tempus elit lectus, ut feugiat elit varius vel. Mauris aliquam justo dolor, a consequat tortor facilisis vitae. Nulla cursus id leo vitae suscipit. Pellentesque luctus vestibulum elementum.</p> <p>Donec vitae tortor turpis. In bibendum urna ac sem consequat gravida. Donec non arcu sed ante efficitur lobortis sit amet et massa. Sed id massa sapien. Quisque porta commodo nisl at tempor. Morbi vel dui pellentesque, sagittis purus eget, aliquet odio. Mauris aliquet augue laoreet mattis aliquam. Proin scelerisque, lorem elementum feugiat bibendum, ante sapien lacinia magna, non porta mauris diam auctor ante. Mauris consequat ipsum vitae ligula pharetra, id tincidunt lorem porta. Vestibulum vehicula dolor vitae viverra semper. Interdum et malesuada fames ac ante ipsum primis in faucibus. Duis ac vulputate nisl, eleifend finibus felis.</p> <p>Proin eu euismod nisl. Sed iaculis, nibh ut auctor luctus, justo nisi iaculis sapien, id lacinia metus nisl eget massa. Suspendisse euismod pharetra placerat. Nullam non dui auctor, ornare nibh id, aliquet enim. Donec facilisis congue sapien eget consectetur. Aliquam urna arcu, porttitor at mauris sit amet, semper interdum lacus. Phasellus rutrum eget metus semper venenatis. In tortor risus, interdum at tincidunt non, volutpat in metus. Cras dapibus vel ligula eget blandit. Vestibulum eleifend diam at aliquet volutpat. Praesent eu velit enim. Suspendisse pharetra sollicitudin nisi ut tincidunt.</p> <p> Ut volutpat turpis a posuere maximus. Morbi sit amet massa sed ante tristique viverra. Phasellus turpis enim, pellentesque in augue quis, pulvinar tristique nulla. Pellentesque quis interdum lorem. Etiam quis nunc vitae nulla varius molestie. Fusce tincidunt efficitur sollicitudin. Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p><p>Vestibulum dapibus, nisl et tincidunt ornare, sapien nibh sodales diam, a eleifend nibh ante sit amet nisl. Vivamus at nibh vel tellus luctus dictum. Morbi eu nulla in mauris mollis gravida. Suspendisse tempus non ligula ac pharetra. Sed pretium purus vitae mauris congue feugiat. Aenean gravida varius dui, quis volutpat mauris varius eget. Cras quis eros sed nisl convallis consequat. Morbi quis urna pretium, feugiat ligula vitae, pellentesque leo. Etiam ornare libero lacus, non aliquam orci pulvinar sit amet. Cras ut purus aliquam, sollicitudin dolor non, ultricies massa. In posuere erat ipsum, non ultrices metus egestas ac. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Cras metus elit, efficitur quis aliquet quis, imperdiet vitae est. Cras elementum mauris vel ante fermentum dictum.</p>",
  product_price: 50,
  product_brand: "131820",
  product_category: [],
  product_attributes: {
    attribute_id: 200000,
    attribute_value: [{ value_id: 1 }, { value_id: 2 }],
  },
  product_variations: [
    {
      label: "color",
      value: [
        { label: "Red", value: "red", image: DEFAULT_SPU_VARIATION_IMAGE },
        { label: "Green", value: "green", image: DEFAULT_SPU_VARIATION_IMAGE },
      ],
    },
    {
      label: "size",
      value: [
        { label: "S", value: "s", image: DEFAULT_SPU_VARIATION_IMAGE },
        { label: "M", value: "m", image: DEFAULT_SPU_VARIATION_IMAGE },
      ],
    },
    {
      label: "material",
      value: [
        { label: "Wood", value: "wood", image: DEFAULT_SPU_VARIATION_IMAGE },
        {
          label: "Inox 304",
          value: "inox-304",
          image: DEFAULT_SPU_VARIATION_IMAGE,
        },
      ],
    },
  ],
  sku_list: [
    { sku_tier_idx: [0, 0, 0], sku_price: 55, sku_stock: 10 },
    { sku_tier_idx: [0, 0, 1], sku_price: 56, sku_stock: 10 },
    { sku_tier_idx: [0, 1, 0], sku_price: 57, sku_stock: 10 },
    { sku_tier_idx: [0, 1, 1], sku_price: 58, sku_stock: 10 },
    { sku_tier_idx: [1, 0, 0], sku_price: 59, sku_stock: 10 },
    { sku_tier_idx: [1, 0, 1], sku_price: 60, sku_stock: 10 },
    { sku_tier_idx: [1, 1, 0], sku_price: 61, sku_stock: 10 },
    { sku_tier_idx: [1, 1, 1], sku_price: 62, sku_stock: 10 },
  ],
};
