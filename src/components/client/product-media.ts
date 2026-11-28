// Pictures and short titles of each product on the diner's menu.
// Photos live in public/productos (not in git); drawings are the team's fallback.
import type { Lang } from "@/lib/i18n";
import { SODA_ID, type SodaFlavor } from "@/lib/domain/menu";

interface Titles {
  title: string;
  subtitle: string;
  label: string;
}

interface Media {
  photo: string;
  drawing: string;
  fit: "cover" | "contain";
  accent: string;
  names: Record<Lang, Titles>;
}

const media = (file: string, drawing: string, rest: Omit<Media, "photo" | "drawing">): Media => ({
  photo: `/productos/${file}`,
  drawing: `/ilustraciones/${drawing}.svg`,
  ...rest,
});

const MEDIA: Record<string, Media> = {
  "PROD-01": media("clasico.jpg", "clasico", {
    fit: "cover",
    accent: "#f6a37c",
    names: { es: { title: "Silpancho", subtitle: "Clásico", label: "Clásico" }, en: { title: "Classic", subtitle: "Silpancho", label: "Classic" } },
  }),
  "PROD-02": media("especial.jpg", "especial", {
    fit: "cover",
    accent: "#f5c451",
    names: { es: { title: "Silpancho", subtitle: "Especial", label: "Especial" }, en: { title: "Special", subtitle: "Silpancho", label: "Special" } },
  }),
  // "contain": this picture is always shown whole, with whatever marks it carries.
  "PROD-03": media("trancapecho.jpg", "trancapecho", {
    fit: "contain",
    accent: "#e89b5b",
    names: {
      es: { title: "Silpancho en pan", subtitle: "Trancapecho", label: "Trancapecho" },
      en: { title: "Silpancho sandwich", subtitle: "Trancapecho", label: "Trancapecho" },
    },
  }),
  "PROD-04": media("jugo.png", "jugo", {
    fit: "contain",
    accent: "#fbb03b",
    names: { es: { title: "Jugo de", subtitle: "Naranja", label: "Jugo" }, en: { title: "Fresh orange", subtitle: "Juice", label: "Juice" } },
  }),
  [SODA_ID]: media("soda-cocacola.png", "soda-cocacola", {
    fit: "contain",
    accent: "#e8958c",
    names: { es: { title: "Gaseosa", subtitle: "Personal", label: "Soda" }, en: { title: "Personal", subtitle: "Soda", label: "Soda" } },
  }),
};

/** The soda picture follows the brand the diner is looking at. */
export function productMedia(id: string, flavor: SodaFlavor): Media {
  const base = MEDIA[id];
  return id === SODA_ID ? { ...base, photo: `/productos/soda-${flavor}.png`, drawing: `/ilustraciones/soda-${flavor}.svg` } : base;
}
