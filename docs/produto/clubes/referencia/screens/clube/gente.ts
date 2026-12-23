import { DEPENDENTES } from "@/data/clube"

export const FAMILIA = [{ id: "eu", nome: "Você", idade: 0, parentesco: "Titular" }, ...DEPENDENTES]
export const nomeDe = (id: string) => FAMILIA.find((p) => p.id === id)?.nome || ""
export const quando = (em: number) => new Date(em).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })
