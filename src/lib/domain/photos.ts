// One photo per product; the soda has one per brand.
import { SODA_ID } from "./menu";
import { SODA_FLAVORS } from "./types";

export const photoKey = (productId: string, flavor: string) => (productId === SODA_ID ? `${productId}-${flavor}` : productId);

export const PHOTO_KEYS = ["PROD-01", "PROD-02", "PROD-03", "PROD-04", ...SODA_FLAVORS.map((f) => photoKey(SODA_ID, f))];
