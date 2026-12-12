import { combineReducers, Reducer, UnknownAction } from "@reduxjs/toolkit";
import auth from "./auth";
import settings from "./settings";
import products from "./slices/productsSlice";
import categories from "./slices/categoriesSlice";
import brands from "./slices/brandsSlice";
import ui from "./slices/uiSlice";
import scope from "./slices/scopeSlice";

const staticReducers = {
  auth,
  settings,
  products,
  categories,
  brands,
  ui,
  scope,
};

export type RootReducerState = {
  [K in keyof typeof staticReducers]: ReturnType<(typeof staticReducers)[K]>;
};

const rootReducer =
  (asyncReducers?: Record<string, Reducer>) =>
  (state: RootReducerState | undefined, action: UnknownAction) => {
    const combinedReducer = combineReducers({
      ...staticReducers,
      ...asyncReducers,
    });
    return combinedReducer(state as never, action);
  };

export default rootReducer;
