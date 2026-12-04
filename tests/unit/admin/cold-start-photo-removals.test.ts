import { describe, expect, it, vi } from "vitest"
import { removeColdStartPhotos } from "web/lib/admin/cold-start-photo-removals"

describe("remoção de fotos comunitárias", () => {
  it("varre reservas abandonadas e confirma exclusões só após o Storage", async () => {
    const remove = vi.fn().mockResolvedValue({ error: null })
    const rpc = vi.fn(async (name: string) => {
      if (name === "list_abandoned_cold_start_photos") {
        return { data: [{ id: "a", photo_path: "abandonada.webp" }], error: null }
      }
      if (name === "list_cold_start_photo_deletions") {
        return { data: [{ id: "b", photo_path: "removida.webp" }], error: null }
      }
      return { data: null, error: null }
    })
    const client = { rpc, storage: { from: () => ({ remove }) } }
    expect(await removeColdStartPhotos(client as never)).toBe(true)
    expect(remove).toHaveBeenCalledWith(["abandonada.webp"])
    expect(remove).toHaveBeenCalledWith(["removida.webp"])
    expect(rpc).toHaveBeenCalledWith("ack_cold_start_photo_deletion", { p_id: "b" })
  })

  it("mantém a exclusão pendente se o Storage falhar", async () => {
    const remove = vi.fn().mockResolvedValue({ error: { message: "falha" } })
    const rpc = vi.fn(async (name: string) =>
      name === "list_abandoned_cold_start_photos"
        ? { data: [], error: null }
        : { data: [{ id: "b", photo_path: "removida.webp" }], error: null },
    )
    expect(
      await removeColdStartPhotos({ rpc, storage: { from: () => ({ remove }) } } as never),
    ).toBe(false)
    expect(rpc).not.toHaveBeenCalledWith("ack_cold_start_photo_deletion", expect.anything())
  })
})
