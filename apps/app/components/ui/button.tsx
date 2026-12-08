import { cva, type VariantProps } from "class-variance-authority"
import type * as React from "react"
import { cn } from "@/lib/utils"

// Copiado do apps/prototipo (shadcn/ui) com uma única adaptação: sem `asChild`.
// O app não compõe o botão por cima de outro elemento, e o Slot do radix-ui
// conflita com os tipos do React 19 neste tsconfig.
// `transition` e não `transition-all`: o foco é contorno, e com `-all` a largura
// do contorno animava de 0 a 2 px — o primeiro quadro do foco saía invisível.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition outline-none select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-(--foco-botao) active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-(--destructive) aria-invalid:ring-3 aria-invalid:ring-(--destructive)/20 dark:aria-invalid:border-(--destructive)/50 dark:aria-invalid:ring-(--destructive)/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-(--primary) text-(--primary-foreground) hover:bg-(--primary-hover) active:bg-(--primary-hover)",
        brasa:
          "bg-(--brasa) text-(--brasa-foreground) hover:brightness-95 active:bg-(--borda-criar)",
        outline:
          "border-(--border) bg-(--background) hover:bg-(--muted) hover:text-(--foreground) active:bg-(--accent) aria-expanded:bg-(--muted) aria-expanded:text-(--foreground) dark:border-(--input) dark:bg-(--input)/30 dark:hover:bg-(--input)/50",
        // O hover do tonal é um token, não `color-mix`: o valor computado de
        // `color-mix` sai como `oklch()/color(srgb …)` e a medição de contraste
        // que lê `backgroundColor` como rgb lia 1,36:1 num botão de 12,5:1.
        secondary:
          "bg-(--secondary) text-(--secondary-foreground) hover:bg-(--surface-highest) active:bg-(--accent) aria-expanded:bg-(--secondary) aria-expanded:text-(--secondary-foreground)",
        ghost:
          "hover:bg-(--muted) hover:text-(--foreground) active:bg-(--accent) aria-expanded:bg-(--muted) aria-expanded:text-(--foreground) dark:hover:bg-(--muted)/50",
        destructive:
          "bg-(--destructive)/10 text-(--destructive) hover:bg-(--destructive)/20 active:bg-(--destructive)/25 dark:bg-(--destructive)/20 dark:hover:bg-(--destructive)/30",
        link: "text-(--primary) underline-offset-4 hover:underline",
      },
      size: {
        default:
          "min-h-11 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "min-h-11 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-11 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-12 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-11",
        "icon-xs":
          "size-11 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-11 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  void asChild

  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
