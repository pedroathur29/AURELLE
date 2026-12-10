/*
 * The AURELLE collection, as data. The collection section, its step filter,
 * its layout and the routine recommendation are all built from this list:
 * adding a product means adding an entry here (and its image), never touching
 * the layout. A first catalogue of 30 products is planned.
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
  /** Left out until there is a package to describe. */
  packaging?: string;
  /** Packaging on a transparent background (served from src/assets). */
  image?: { src: string; width: number; height: number; alt: string };
  /** The name of its catalogue picture in src/assets/products/catalog, which
      the card and the sheet show. Without the file, the cut-out stands in;
      without either, the card says the image is coming (vite.config.ts). */
  file?: string;
  /** Studio photograph for the collection. Without one, the cut-out is shown,
      so products can join before their photograph is produced. */
  photo?: { src: string; width: number; height: number; focus: string };
  /** The "Descubra sua rotina" need this product answers, if any. */
  need?: "hidratacao" | "luminosidade" | "equilibrio" | "protecao-solar";
}

export const PRODUCTS: Product[] = [
  {
    slug: "gel",
    file: "gel-limpeza-facial.png",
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
    file: "serum-facial.png",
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
    file: "hidratante-facial.png",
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
    file: "protetor-solar-facial-fps50.png",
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

/* The rest of the shelf. Added after the four above so that, four to a row,
   every column is one step and the first row is still the routine itself. */
PRODUCTS.push(
  {
    slug: "espuma-limpeza-equilibrante",
    step: "limpar",
    name: "Espuma de Limpeza Equilibrante",
    price: 65,
    description: "Uma opção em espuma para o primeiro gesto da rotina.",
    highlights: ["Textura em espuma", "Etapa de limpeza", "Abre a rotina"],
    packaging: "Frasco fosco verde-claro com válvula espumadora marfim",
    file: "espuma-limpeza-equilibrante.png",
  },
  {
    slug: "serum-iluminador",
    step: "tratar",
    name: "Sérum Iluminador",
    price: 129,
    description: "Um sérum para quem busca um aspecto mais luminoso na etapa de tratamento.",
    highlights: ["Sérum", "Etapa de tratamento", "Aspecto luminoso"],
    packaging: "Frasco de vidro com conta-gotas e rótulo marfim",
    file: "serum-iluminador.png",
  },
  {
    slug: "creme-area-dos-olhos",
    step: "hidratar",
    name: "Creme para Área dos Olhos",
    price: 79,
    description: "Um creme dedicado ao contorno dos olhos na etapa de hidratação.",
    highlights: ["Creme", "Área dos olhos", "Etapa de hidratação"],
    packaging: "Pote pequeno de vidro fosco rosado com tampa champanhe",
    file: "creme-area-dos-olhos.png",
  },
  {
    slug: "protetor-solar-com-cor-fps50",
    step: "proteger",
    name: "Protetor Solar com Cor FPS 50",
    price: 109,
    description: "FPS 50 com cor, para fechar a rotina do dia.",
    highlights: ["FPS 50", "Com cor", "Fecha a rotina"],
    packaging: "Bisnaga bege com tampa champanhe",
    file: "protetor-solar-com-cor-fps50.png",
  },
  {
    slug: "agua-micelar-botanica",
    step: "limpar",
    name: "Água Micelar Botânica",
    price: 55,
    description: "Água micelar para começar a limpeza antes dos próximos passos.",
    highlights: ["Água micelar", "Etapa de limpeza", "Começo da rotina"],
    packaging: "Garrafa transparente alta com tampa champanhe",
    file: "agua-micelar-botanica.png",
  },
  {
    slug: "concentrado-calmante",
    step: "tratar",
    name: "Concentrado Calmante",
    price: 139,
    description: "Um concentrado para um momento de conforto na etapa de tratamento.",
    highlights: ["Concentrado", "Etapa de tratamento", "Momento de conforto"],
    packaging: "Frasco de vidro fosco verde-claro com conta-gotas",
    file: "concentrado-calmante.png",
  },
  {
    slug: "mascara-hidratante-noturna",
    step: "hidratar",
    name: "Máscara Hidratante Noturna",
    price: 109,
    description: "Uma máscara para a etapa de hidratação na rotina da noite.",
    highlights: ["Máscara", "Uso noturno", "Etapa de hidratação"],
    packaging: "Pote baixo e fosco cor areia com tampa de madeira",
    file: "mascara-hidratante-noturna.png",
  },
  {
    slug: "balsamo-labial-fps30",
    step: "proteger",
    name: "Bálsamo Labial FPS 30",
    price: 39,
    description: "Um bálsamo para os lábios, com FPS 30, para os cuidados do dia.",
    highlights: ["FPS 30", "Para os lábios", "Cuidado do dia"],
    packaging: "Bastão marfim com base champanhe e tampa",
    file: "balsamo-labial-fps30.png",
  },
);

export const MAX_PRODUCTS = 30;
