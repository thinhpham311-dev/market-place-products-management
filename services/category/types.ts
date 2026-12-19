export const NEXT_CATEGORY_ALL_LIST_ENDPOINT = "/api/category/all/list";
export const NEXT_CATEGORY_CREATE_ENDPOINT = "/api/category/create";
export const NEXT_CATEGORY_UPDATE_ENDPOINT = "/api/category/update";
export const NEXT_CATEGORY_DELETE_ENDPOINT = "/api/category/delete";

export interface CreateCategoryPayload {
  category_name: string;
  category_description?: string;
  category_slug?: string;
  category_active?: boolean;
  category_thumb?: string;
  parent_id?: string | number | null;
  sort_order?: number;
}

export interface UpdateCategoryPayload {
  id: string;
  categoryId?: string | number;
  category_active: boolean;
  category_name?: string;
  category_slug?: string;
  category_description?: string;
  category_thumb?: string;
  category_image?: string;
  parent_id?: string | number | null;
  sort_order?: number;
}

export const CATEGORY_ARRAY_KEYS = [
  "categories",
  "category",
  "tree",
  "children",
  "items",
  "list",
  "results",
  "docs",
  "rows",
  "data",
] as const;

export const CATEGORY_CHILD_KEYS = [
  "children",
  "category_children",
  "category_child",
  "category_childs",
  "childs",
  "categories",
  "subCategories",
  "sub_categories",
  "subcategories",
  "child",
  "items",
  "nodes",
] as const;
