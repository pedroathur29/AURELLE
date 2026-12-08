/*
 * The AURELLE collection, as data. The collection section, its step filter,
 * its layout and the routine recommendation are all built from this list:
 * adding a product means adding an entry here (and its cut-out image), never
 * touching the layout. A first catalogue of 30 products is planned.
 *
 * Only what the project documents goes here: no invented products, photos,
 * ingredients or claims. Prices are illustrative; nothing is for sale.
 */

export type StepId = "limpar" | "tratar" | "hidratar" | "proteger";

export interface Step {
  id: StepId;
  number: string;
  label: string;
}

/** The four gestures of the routine, in the order they happen. */
export const STEPS: Step[] = [
  { id: "limpar", number: "01", label: "Limpar" },
  { id: "tratar", number: "02", label: "Tratar" },
  { id: "hidratar", number: "03", label: "Hidratar" },
  { id: "proteger", number: "04", label: "Proteger" },
];

export interface Product {
  /** Used for the card's anchor (#produto-<slug>) and its details panel. */
  slug: string;
  step: StepId;
  name: string;
  /** Illustrative price in reais. */
  price: number;
  description: string;
  highlights: string[];
  packaging: string;
  /** Packaging on a transparent background (served from src/assets). */
  image: { src: string; width: number; height: number; alt: string };
  /** Studio photograph for the collection. Without one, the cut-out is shown,
      so products can join before their photograph is produced. */
  photo?: { src: string; width: number; height: number; focus: string };
  /** The "Descubra sua rotina" need this product answers, if any. */
  need?: "hidratacao" | "luminosidade" | "equilibrio" | "protecao-solar";
}

export const PRODUCTS: Product[] = [
  {
    slug: "gel",
    step: "limpar",
    name: "Gel de Limpeza Facial",
    price: 69,
    description:
      "Limpeza suave que respeita a barreira da pele, preparando o terreno para o restante da rotina.",
    highlights: ["Limpeza suave", "Respeita a barreira da pele", "Prepara a rotina"],
    packaging: "Frasco de vidro transparente com válvula pump champanhe",
    image: {
      src: "/src/assets/products/cutout/gel.webp",
      width: 296,
      height: 760,
      alt: "Frasco transparente com válvula pump dourada.",
    },
    need: "equilibrio",
    photo: { src: "/src/assets/products/studio/gel.webp", width: 768, height: 1376, focus: "50% 56%" },
  },
  {
    slug: "serum",
    step: "tratar",
    name: "Sérum Facial",
    price: 119,
    description:
      "Textura leve e de rápida absorção, formulada para equilibrar e revelar luminosidade no dia a dia.",
    highlights: ["Textura leve", "Rápida absorção", "Luminosidade no dia a dia"],
    packaging: "Frasco de vidro fosco com conta-gotas",
    image: {
      src: "/src/assets/products/cutout/serum.webp",
      width: 266,
      height: 760,
      alt: "Frasco de vidro fosco com conta-gotas e rótulo taupe.",
    },
    need: "luminosidade",
    photo: { src: "/src/assets/products/studio/serum.webp", width: 848, height: 1264, focus: "50% 54%" },
  },
  {
    slug: "hidratante",
    step: "hidratar",
    name: "Hidratante Facial",
    price: 89,
    description: "Hidratação duradoura em textura macia, para uma pele confortável e em equilíbrio.",
    highlights: ["Textura macia", "Hidratação duradoura", "Pele confortável"],
    packaging: "Pote baixo e fosco com tampa metálica champanhe",
    image: {
      src: "/src/assets/products/cutout/hidratante.webp",
      width: 526,
      height: 515,
      alt: "Pote baixo e fosco com tampa metálica champanhe.",
    },
    need: "hidratacao",
    photo: { src: "/src/assets/products/studio/hidratante.webp", width: 768, height: 1376, focus: "50% 60%" },
  },
  {
    slug: "protetor",
    step: "proteger",
    name: "Protetor Solar FPS 50",
    price: 99,
    description: "Proteção diária com toque seco, pensada para fechar a rotina sem pesar na pele.",
    highlights: ["FPS 50", "Toque seco", "Fecha a rotina"],
    packaging: "Bisnaga creme com tampa champanhe",
    image: {
      src: "/src/assets/products/cutout/protetor.webp",
      width: 309,
      height: 760,
      alt: "Bisnaga creme com tampa champanhe e indicação FPS 50.",
    },
    need: "protecao-solar",
    photo: { src: "/src/assets/products/studio/protetor.webp", width: 768, height: 1376, focus: "50% 50%" },
  },
];

export const MAX_PRODUCTS = 30;
