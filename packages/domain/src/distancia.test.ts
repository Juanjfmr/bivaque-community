import { describe, expect, it } from "vitest"
import { distanciaAteOsBairros, distanciaKm } from "./distancia"

const a = { lat: 0, lng: 0 }
const centros = new Map([
  ["Perto", { lat: 0, lng: 0.01 }],
  ["Longe", { lat: 0, lng: 0.1 }],
])

describe("distância entre bairros", () => {
  it("mede em km", () => {
    expect(distanciaKm(a, { lat: 0, lng: 1 })).toBeCloseTo(111.19, 1)
  })
  it("usa o bairro atendido mais próximo", () => {
    expect(distanciaAteOsBairros(a, ["Longe", "Perto"], centros)).toBeCloseTo(1.11, 1)
  })
  it("não inventa distância sem origem ou sem bairro conhecido", () => {
    expect(distanciaAteOsBairros(null, ["Perto"], centros)).toBeNull()
    expect(distanciaAteOsBairros(a, [], centros)).toBeNull()
    expect(distanciaAteOsBairros(a, ["Outro"], centros)).toBeNull()
  })
})
