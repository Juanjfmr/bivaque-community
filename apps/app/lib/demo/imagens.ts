export const IMAGENS: Readonly<Record<string, string>> = {
  chegada: "/app/demo/chegada.webp",
  friends: "/app/demo/friends.webp",
  arrival: "/app/demo/arrival.webp",
  community: "/app/demo/community.webp",
  mesa: "/app/demo/mesa.webp",
  sunset: "/app/demo/sunset.webp",
  classroom: "/app/demo/classroom.jpg",
  cake: "/app/demo/cake.jpg",
  apartment: "/app/demo/apartment.jpg",
  fridge: "/app/demo/fridge.jpg",
  kitchen: "/app/demo/kitchen.jpg",
  interior: "/app/demo/interior.jpg",
  sofa: "/app/demo/sofa.jpg",
  crib: "/app/demo/crib.jpg",
  moving: "/app/demo/moving.jpg",
  workshop: "/app/demo/workshop.jpg",
  dentist: "/app/demo/dentist.jpg",
  service: "/app/demo/service.jpg",
  pets: "/app/demo/pets.jpg",
  "landing-hero": "/app/demo/landing-hero.webp",
  "landing-hero-retrato": "/app/demo/landing-hero-retrato.webp",
  "landing-encontro": "/app/demo/landing-encontro.webp",
  "landing-app-inicio": "/app/demo/landing-app-inicio.webp",
  "landing-app-comunidade": "/app/demo/landing-app-comunidade.webp",
}

/** Aceita a imagem embutida ou resolve só uma chave conhecida do catálogo. */
export function imagemDeDemonstracao(referencia: string): string {
  if (referencia.startsWith("data:image/")) return referencia
  return IMAGENS[referencia] ?? ""
}
