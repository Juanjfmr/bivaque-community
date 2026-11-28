"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { FalhaDaApi } from "@/lib/api/cliente"
import { type AvatarDaConta, enviarAvatar, removerAvatar } from "@/lib/dados/voce"

const TIPOS = new Set(["image/png", "image/jpeg", "image/webp"])
const LIMITE = 5 * 1024 * 1024

function mensagemDoErro(falha: unknown): string {
  if (falha instanceof FalhaDaApi && falha.mensagem !== null) return falha.mensagem
  if (falha instanceof FalhaDaApi && falha.codigo === "invalido")
    return "Use uma imagem PNG, JPG ou WebP de até 5 MB."
  if (falha instanceof FalhaDaApi && falha.codigo === "indisponivel")
    return "Não foi possível gravar a foto agora. Tente de novo."
  return "Não foi possível gravar a foto agora. Tente de novo."
}

export function FolhaDeFoto({
  aberto,
  aoFechar,
  avatar,
  aoAlterado,
}: {
  readonly aberto: boolean
  readonly aoFechar: () => void
  readonly avatar: AvatarDaConta
  readonly aoAlterado: () => void
}) {
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [problema, setProblema] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    if (arquivo === null) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(arquivo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [arquivo])

  const escolher = (escolhido: File | undefined) => {
    if (escolhido === undefined) return
    if (!TIPOS.has(escolhido.type) || escolhido.size === 0 || escolhido.size > LIMITE) {
      setArquivo(null)
      setProblema("Use uma imagem PNG, JPG ou WebP de até 5 MB.")
      return
    }
    setProblema(null)
    setArquivo(escolhido)
  }

  const salvar = async () => {
    if (arquivo === null) {
      setProblema("Escolha uma imagem antes de enviar.")
      return
    }
    setOcupado(true)
    setProblema(null)
    try {
      await enviarAvatar(arquivo)
      setArquivo(null)
      aoAlterado()
      aoFechar()
    } catch (falha) {
      setProblema(mensagemDoErro(falha))
    } finally {
      setOcupado(false)
    }
  }

  const remover = async () => {
    setOcupado(true)
    setProblema(null)
    try {
      await removerAvatar()
      setArquivo(null)
      aoAlterado()
      aoFechar()
    } catch (falha) {
      setProblema(mensagemDoErro(falha))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Sheet
      open={aberto}
      onOpenChange={(proximo) => {
        if (!proximo) aoFechar()
      }}
    >
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Sua foto</SheetTitle>
          <SheetDescription>
            A imagem aparece para os membros da sua cidade. Você pode trocá-la ou removê-la.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-3">
          {(preview ?? avatar.url) ? (
            <img
              src={preview ?? avatar.url ?? ""}
              alt="Prévia da sua foto"
              className="h-40 w-40 rounded-2xl object-cover"
            />
          ) : (
            <p className="text-sm text-(--on-surface-variant)">Você ainda não tem foto.</p>
          )}
          <label className="grid gap-1 text-sm">
            Escolher imagem
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Escolher imagem de perfil"
              onChange={(evento) => escolher(evento.target.files?.[0])}
            />
          </label>
          {problema === null ? null : (
            <p role="alert" className="text-sm text-(--destructive)">
              {problema}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={ocupado || arquivo === null}
              onClick={() => void salvar()}
            >
              {ocupado ? "Gravando…" : "Enviar foto"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={ocupado || !avatar.temFoto}
              onClick={() => void remover()}
            >
              Remover foto
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
