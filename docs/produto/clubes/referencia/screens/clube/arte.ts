/* Arte do clube, no mesmo estilo da vila e dos objetos do Explorar */
import areia from "@/assets/clube/areia.webp"
import boia from "@/assets/clube/boia.webp"
import carteirinha from "@/assets/clube/carteirinha.webp"
import churrasqueira from "@/assets/clube/churrasqueira.webp"
import convite from "@/assets/clube/convite.webp"
import quadra from "@/assets/clube/quadra.webp"
import quiosque from "@/assets/clube/quiosque.webp"
import salao from "@/assets/clube/salao.webp"
import cantina from "@/assets/clube/lugar-cantina.webp"
import lugarAreia from "@/assets/clube/lugar-areia.webp"
import lugarBosque from "@/assets/clube/lugar-bosque.webp"
import lugarQuadra from "@/assets/clube/lugar-quadra.webp"
import lugarQuiosque from "@/assets/clube/lugar-quiosque.webp"
import lugarSalao from "@/assets/clube/lugar-salao.webp"
import piscina from "@/assets/clube/lugar-piscina.webp"
import portaria from "@/assets/clube/lugar-portaria.webp"
import jardim from "@/assets/clube/lugar-jardim.webp"
import verde from "@/assets/clube/lugar-verde.webp"
import { OBJETOS } from "@/ds/componentes/objetos"

export const ARTE = { areia, boia, carteirinha, churrasqueira, convite, quadra, quiosque, salao, festa: OBJETOS.festa, comida: OBJETOS.comida }
export type NomeArte = keyof typeof ARTE
/* os lugares do clube, recortados da mesma cena */
export const LUGAR = { quadra: lugarQuadra, areia: lugarAreia, bosque: lugarBosque, quiosque: lugarQuiosque, salao: lugarSalao, piscina, portaria, cantina, verde, jardim }
export type NomeLugar = keyof typeof LUGAR
export const lugarDoEspaco = (id: string) => LUGAR[id as NomeLugar] || verde
export const LUGAR_DO_EVENTO: Record<string, string> = { manha: verde, pipas: jardim, torneio: lugarQuadra, noite: lugarSalao }
export const LUGAR_DA_TURMA: Record<string, string> = { natacao: piscina, volei: lugarQuadra, beach: lugarAreia, futsal: lugarQuadra }
