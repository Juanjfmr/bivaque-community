// RECON-027 — domínio de anúncio (Mercado e Moradia), conforme
// ADR-20260909-anuncios-mercado-e-moradia. Este arquivo é lógica pura: sem
// acesso a banco, sem React. As telas e as Server Actions consomem daqui.

export type ListingKind = "item" | "property"
export type ListingStatus = "draft" | "active" | "paused" | "reserved" | "sold" | "closed"
export type ListingDeal = "rent" | "sale"
export type PropertyType = "apartment" | "house" | "studio" | "room" | "land" | "commercial"
export type ListingCondition = "new" | "like_new" | "used" | "needs_repair"

export const LISTING_DEAL_LABELS: Record<ListingDeal, string> = {
  rent: "Aluguel",
  sale: "Venda",
}

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  apartment: "Apartamento",
  house: "Casa",
  studio: "Kitnet/Studio",
  room: "Quarto",
  land: "Terreno",
  commercial: "Comercial",
}

// Espelha o check de `listings.title` na migration.
export const TITLE_MIN = 2
export const TITLE_MAX = 120
// Espelha o limite do bucket de mídia (10 MB) e o teto da prancha 65 (12 fotos).
export const MAX_LISTING_PHOTOS = 12
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
