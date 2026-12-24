{
  const el = document
  const calmo = matchMedia("(prefers-reduced-motion:reduce)").matches
  /* Medição: só o nome do evento, sem texto digitado, cidade ou identificador. Nada sai da página até o site ligar um destino. */
  const mede = (nome) => dispatchEvent(new CustomEvent("bivaque:medida", { detail: nome }))
  const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    faixa = (p, a, b) => lim((p - a) / (b - a)),
    suave = (t) => t * t * (3 - 2 * t)

  /* A vila amanhece com a rolagem */
  {
    const palco = el.querySelector(".palco"),
      cena = el.querySelector(".cena"),
      pet = el.querySelector(".petalas"),
      falas = [...el.querySelectorAll(".fala")],
      bal = [...el.querySelectorAll(".balao")],
      ex = el.querySelector(".exemplo"),
      top = el.querySelector(".topo"),
      tela = el.querySelector(".tela")
    let pedido = 0
    pet.innerHTML = Array.from(
      { length: 6 },
      (_, k) =>
        `<i style="left:${(k * 37) % 90}%;animation-delay:${-k * 2.3}s;animation-duration:${11 + (k % 4) * 1.7}s;--v:${-60 - ((k * 53) % 130)}px;--t:${11 + (k % 3) * 3}px"></i>`,
    ).join("")
    new IntersectionObserver(([x]) => tela.classList.toggle("parada", !x.isIntersecting)).observe(
      tela,
    )
    /* A câmera começa aberta e se aproxima de quem chega */
    const desenha = () => {
      pedido = 0
      const L = tela.clientWidth,
        A = tela.clientHeight,
        p = lim(-palco.getBoundingClientRect().top / (palco.offsetHeight - A)),
        estreito = L <= 900,
        x0 = estreito ? 1240 : 0
      const minimo = L / (2720 - x0),
        e0 = Math.max(minimo, A / (estreito ? 1800 : 1530)),
        e1 = estreito ? Math.max(minimo, A / 1130) : e0 * 1.28,
        z = suave(faixa(p, 0.04, 0.62)),
        e = e0 * (e1 / e0) ** z
      const x = lim((estreito ? 1975 : 1930) - L / e / 2, x0, 2720 - L / e),
        y = 1530 - A / e
      cena.style.transform = `translate3d(${-x * e}px,${-y * e}px,0) scale(${e})`
      const op = [
        1 - faixa(p, 0.06, 0.16),
        Math.min(faixa(p, 0.2, 0.28), 1 - faixa(p, 0.47, 0.51)),
        faixa(p, 0.52, 0.58),
      ]
      falas.forEach((f, i) => {
        f.style.opacity = op[i]
        f.style.visibility = op[i] > 0.01 ? "visible" : "hidden"
        f.style.transform = i ? "" : `translateY(${-60 * faixa(p, 0.05, 0.18)}px)`
      })
      top.classList.toggle("solido", palco.getBoundingClientRect().bottom < 110)
      bal.forEach((b, i) => {
        b.classList.toggle("on", p > +b.dataset.em)
        let bx = (b.dataset.x - x) * e - (b.dataset.dir ? b.offsetWidth : 0),
          by = (b.dataset.y - y) * e - b.offsetHeight
        if (estreito) {
          bx = [16, L - b.offsetWidth - 16, 16][i]
          by = (1175 - y) * e - bal.slice(0, i + 1).reduce((h, o) => h + o.offsetHeight + 10, -10)
        }
        b.style.transform = `translate(${lim(bx, 16, L - b.offsetWidth - 16)}px,${by}px)`
      })
      ex.classList.toggle("on", p > 0.3)
    }
    const pede = () => {
      pedido ||= requestAnimationFrame(desenha)
    }
    addEventListener("scroll", pede, { passive: true })
    addEventListener("resize", pede)
    desenha()
    document.fonts.ready.then(pede)
  }

  /* A pergunta muda com o objeto */
  const ITENS = [
    [
      "aparelho",
      "Geladeira e ar",
      "quem conserte geladeira?",
      "Veio no mesmo dia e mostrou a peça que trocou.",
      "Aqui também. Deu garantia por escrito.",
    ],
    [
      "conserto",
      "Conserto em casa",
      "quem faça conserto em casa?",
      "Arrumou o portão e a pia numa visita só.",
      "Peça o orçamento antes. Comigo ele cumpriu.",
    ],
    [
      "faxina",
      "Faxina",
      "quem faça faxina toda semana?",
      "Está com a gente desde que chegamos.",
      "Tem horário na quinta. Pergunta hoje.",
    ],
    [
      "comida",
      "Bolo e marmita",
      "quem faça bolo para sábado?",
      "Encomendei o do meu filho. Sobrou só o prato.",
      "Ela entrega. Avise com três dias.",
    ],
    [
      "usado",
      "Comprar usado",
      "quem venda um sofá usado?",
      "Vou ser transferida e o meu fica. Quer ver?",
      "Tenho uma poltrona, se servir.",
    ],
    [
      "frete",
      "Frete",
      "quem faça frete até outra cidade?",
      "Levou a nossa mudança inteira, sem um arranhão.",
      "Feche o preço com a lista do que vai.",
    ],
    [
      "festa",
      "Festa",
      "quem monte festa de criança?",
      "Montou cedo e desmontou no mesmo dia.",
      "Alugo mesa e cadeira com ela sempre.",
    ],
    [
      "beleza",
      "Cabelo e unhas",
      "quem corte cabelo em casa?",
      "Atende os três aqui numa tarde.",
      "Tem paciência com criança pequena.",
    ],
  ]
  const escolhas = el.querySelector(".escolhas")
  escolhas.insertAdjacentHTML(
    "beforeend",
    ITENS.map(
      (i, k) =>
        `<label><input class="so" type="radio" name="item" value="${k}" ${k ? "" : "checked"}><img src="/pagina-inicial/${i[0]}-p.webp" alt="" loading="lazy" width="72" height="62">${i[1]}</label>`,
    ).join(""),
  )
  const seguro = (s) => {
    const d = el.createElement("i")
    d.textContent = s
    return d.innerHTML
  }
  let relogios = []
  const mostra = (pedida, img, respostas) => {
    const frase = pedida
    let falas = respostas
    relogios.forEach(clearTimeout)
    relogios = []
    const s = el.createElement("span")
    s.textContent = frase
    s.classList.toggle("longa", frase.length > 30)
    el.querySelector(".dito h2 span").replaceWith(s)
    let f = seguro(frase)
    const obj = el.querySelector(".objeto")
    obj.classList.toggle("sozinha", !img)
    obj.innerHTML =
      (img ? `<img src="/pagina-inicial/${img}.webp" alt="" loading="lazy">` : "") +
      `<div class="respostas"><p class="minha">Alguém indica ${f}</p></div>`
    const c = obj.lastChild,
      poe = (ms, g) => relogios.push(setTimeout(g, calmo ? 0 : ms))
    const digita = () =>
        c.insertAdjacentHTML("beforeend", '<p class="digita"><i></i><i></i><i></i></p>'),
      tira = () => c.querySelector(".digita")?.remove()
    if (falas) {
      let q = 500
      falas.forEach((x, i) => {
        poe(q, digita)
        q += 900
        poe(q, () => {
          tira()
          c.insertAdjacentHTML("beforeend", `<p>${x}</p>`)
          if (i) c.insertAdjacentHTML("beforeend", "<small>Respostas de exemplo</small>")
        })
        q += 350
      })
    } else
      poe(500, () =>
        c.insertAdjacentHTML(
          "beforeend",
          `<p>Esta é só sua. Para as famílias da cidade responderem, crie a conta e pergunte lá.</p><a class="bt" data-ev="criar_pergunta" href="/signup">Criar conta grátis</a>`,
        ),
      )
    if (!falas) {
      f = "quem conserte geladeira?"
      falas = [
        "Veio no mesmo dia e mostrou a peça que trocou.",
        "Aqui também. Deu garantia por escrito.",
      ]
    }
    const [r1, r2] = falas
    el.querySelector(".grupo").innerHTML = [
      ["q", `Alguém indica ${f}`],
      ["b", r1],
      ["", "Bom dia, grupo!"],
      ["m", "Quem perdeu uma chave na portaria?"],
      ["", "Parabéns pelo bebê!"],
      ["m", "O mercado abre no feriado?"],
      ["", "Abre até meio-dia."],
      ["m", "Vendo mesa de quatro lugares"],
      ["", "A reunião mudou para quinta"],
      ["m", "Choveu forte aí também?"],
      ["", "Aqui caiu até a luz"],
      ["m", "Alguém tem o número da escola?"],
      ["q", `Alguém indica ${f}`],
      ["", "De novo essa pergunta?"],
    ]
      .map(([c, x]) => `<p class="${c}">${x}</p>`)
      .join("")
    el.querySelector(".guarda .fim").innerHTML =
      `<small>No Bivaque</small><h3>Alguém indica ${f}</h3><p>${r1}</p><p>${r2}</p><small>Exemplo</small>`
    dispatchEvent(new Event("scroll"))
  }
  const troca = (k) => {
    const [img, , frase, a, b] = ITENS[k]
    mostra(frase, img, [a, b])
  }
  const PISTAS = [
    /geladeira|freezer|m[áa]quina|fog[ãa]o|ar.condicionado|\bar\b|split/i,
    /eletricista|encanador|pedreiro|pintor|conserto|conserte|torneira|chuveiro|port[ãa]o|marceneir/i,
    /faxin|diarista|limpe|limpeza|passadeira/i,
    /bolo|marmita|comida|salgad|doce|almo[çc]o/i,
    /usad|sof[áa]|m[óo]ve|cama|mesa/i,
    /frete|mudan[çc]a|carreto|caminh/i,
    /festa|anivers|bal[ãa]o|decora/i,
    /cabelo|unha|manicure|barbeir|sobrancelha|maquia/i,
  ]
  el.querySelector(".sua").addEventListener("submit", (e) => {
    e.preventDefault()
    const campo = el.getElementById("sua")
    let v = campo.value
      .trim()
      .replace(/\s+/g, " ")
      .replace(/^algu[ée]m (me )?indica\s*/i, "")
      .replace(/[?.!]+$/, "")
    if (!v) {
      campo.focus()
      return
    }
    v = v[0].toLowerCase() + v.slice(1) + "?"
    const k = PISTAS.findIndex((x) => x.test(v))
    escolhas.querySelectorAll("input").forEach((r, i) => {
      r.checked = i === k
    })
    mostra(v, k < 0 ? "" : ITENS[k][0])
    mede("escreveu_pergunta")
    campo.blur()
    if (innerWidth <= 900)
      el.querySelector(".objeto").scrollIntoView({
        block: "center",
        behavior: calmo ? "auto" : "smooth",
      })
  })
  escolhas.addEventListener("change", (e) => {
    troca(+e.target.value)
    const r = e.target.parentNode
    escolhas.scrollTo({
      left: r.offsetLeft - escolhas.clientWidth / 2 + r.offsetWidth / 2,
      behavior: "smooth",
    })
  })
  troca(0)

  /* A indicação sobe com a conversa e some; no Bivaque ela fica */
  {
    const g = el.querySelector(".guarda"),
      pr = g.querySelector(".preso"),
      fl = g.querySelector(".fluxo"),
      gr = g.querySelector(".grupo"),
      fim = () => g.querySelector(".fim")
    let ped = 0
    const anda = () => {
      ped = 0
      if (calmo) {
        g.classList.add("ficou")
        return
      }
      const c = g.getBoundingClientRect()
      if (c.top > innerHeight || c.bottom < 0) return
      const p = lim((68 - c.top) / (g.offsetHeight - pr.offsetHeight)),
        de = Math.max(
          0,
          fl.clientHeight - gr.children[1].offsetTop - gr.children[1].offsetHeight - 30,
        ),
        ate = fl.clientHeight - gr.scrollHeight - 20
      gr.style.transform = `translate3d(0,${de + (ate - de) * suave(faixa(p, 0.04, 0.62))}px,0)`
      g.classList.toggle("ficou", p > 0.68)
    }
    addEventListener(
      "scroll",
      () => {
        ped ||= requestAnimationFrame(anda)
      },
      { passive: true },
    )
    addEventListener("resize", anda)
    document.fonts.ready.then(anda)
    anda()
  }

  /* O app: as abas trocam a tela do celular */
  const abas = [...el.querySelectorAll(".abas button")],
    painel = el.querySelector(".aparelho")
  new IntersectionObserver(
    (xs, o) => {
      if (xs.some((x) => x.isIntersecting)) {
        ;[...painel.children].forEach((v) => {
          v.poster = v.dataset.poster
        })
        o.disconnect()
      }
    },
    { rootMargin: "900px" },
  ).observe(painel)
  const pausa = el.querySelector(".pausa")
  let atual = 0,
    parado = calmo,
    naTela = false,
    volta = 0
  const toca = () => {
    ;[...painel.children].forEach((v, i) => {
      if (i === atual && naTela && !parado) v.play().catch(() => {})
      else v.pause()
    })
    pausa.textContent = parado ? "Tocar vídeo" : "Pausar vídeo"
  }
  const abre = (k, foco) => {
    atual = k
    clearTimeout(volta)
    abas.forEach((a, i) => {
      a.setAttribute("aria-selected", i === k)
      a.tabIndex = i === k ? 0 : -1
    })
    ;[...painel.children].forEach((m, i) => {
      m.classList.toggle("on", i === k)
      m.setAttribute("aria-hidden", i !== k)
      if (i === k && m.currentTime) m.currentTime = 0
    })
    painel.setAttribute("aria-labelledby", "aba-" + k)
    if (foco) abas[k].focus()
    toca()
  }
  ;[...painel.children].forEach((v, i) => {
    v.addEventListener("ended", () => {
      if (i === atual)
        volta = setTimeout(() => {
          v.currentTime = 0
          toca()
        }, 1400)
    })
  })
  pausa.addEventListener("click", () => {
    parado = !parado
    clearTimeout(volta)
    toca()
  })
  new IntersectionObserver(
    ([x]) => {
      naTela = x.isIntersecting
      toca()
    },
    { threshold: 0.25 },
  ).observe(painel)
  abas.forEach((a, k) => {
    a.addEventListener("click", () => abre(k))
    a.addEventListener("keydown", (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
      if (d) {
        e.preventDefault()
        abre((k + d + abas.length) % abas.length, true)
      }
    })
  })
  abre(0)

  /* Mudança: as duas cidades. ABERTAS é a única lista a manter: cidades com indicações de verdade. */
  const ABERTAS = ["Manaus, AM"]
  /* Com nomes iguais, estas vêm primeiro */
  const ANTES = new Set(
    "Anápolis, GO;Aracaju, SE;Bagé, RS;Barreiras, BA;Bauru, SP;Belo Horizonte, MG;Blumenau, SC;Boa Vista, RR;Brasília, DF;Cáceres, MT;Campinas, SP;Campo Grande, MS;Canoas, RS;Cascavel, PR;Corumbá, MS;Cruz Alta, RS;Cruzeiro do Sul, AC;Cuiabá, MT;Curitiba, PR;Dourados, MS;Feira de Santana, BA;Florianópolis, SC;Formosa, GO;Fortaleza, CE;Foz do Iguaçu, PR;Goiânia, GO;Guarapuava, PR;Guaratinguetá, SP;Ijuí, RS;Imperatriz, MA;João Pessoa, PB;Joinville, SC;Juiz de Fora, MG;Lagoa Santa, MG;Lins, SP;Macapá, AP;Maceió, AL;Marabá, PA;Natal, RN;Niterói, RJ;Osasco, SP;Palmas, TO;Pelotas, RS;Petrolina, PE;Petrópolis, RJ;Pirassununga, SP;Ponta Grossa, PR;Ponta Porã, MS;Porto Alegre, RS;Porto Velho, RO;Pouso Alegre, MG;Recife, PE;Resende, RJ;Rio Branco, AC;Rio de Janeiro, RJ;Rio Grande, RS;Rondonópolis, MT;Salvador, BA;Santa Maria, RS;Santarém, PA;Santiago, RS;Santos, SP;São Gabriel da Cachoeira, AM;São João del-Rei, MG;São José dos Campos, SP;São Luís, MA;São Paulo, SP;São Pedro da Aldeia, RJ;Tabatinga, AM;Tefé, AM;Teresina, PI;Três Corações, MG;Uberlândia, MG;Uruguaiana, RS;Vila Velha, ES;Vitória, ES;Manaus, AM;Belém, PA".split(
      ";",
    ),
  )
  let nomes = null,
    pedindo = null
  const limpo = (s) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
  const cidades = () =>
    (pedindo ||= new Promise((ok, nao) => {
      const s = el.createElement("script")
      s.src = "/pagina-inicial/cidades.js"
      s.onload = () => {
        nomes = Object.entries(CIDADES).flatMap(([uf, l]) =>
          l.split("|").map((n) => ({ n: `${n}, ${uf}`, k: limpo(n) + " " + uf.toLowerCase() })),
        )
        ok()
      }
      s.onerror = () => {
        pedindo = null
        nao()
      }
      el.head.append(s)
    }))
  const rota = { de: "", para: "" }
  const planos = () => {
    const d = seguro(rota.de),
      p = seguro(rota.para),
      aberta = ABERTAS.includes(rota.para)
    el.querySelector(".planos").innerHTML =
      `<div><h3>${d ? `Antes de sair de ${d}` : "Antes de sair"}</h3><ul><li>Anuncie o que não cabe no caminhão</li><li>Pergunte quem faz o frete${p ? ` até ${p}` : ""}</li><li>Deixe indicado quem atendeu bem a sua casa</li></ul></div><div><h3>${p ? `Chegando em ${p}` : "Ao chegar"}</h3>${p ? `<p class="estado">${aberta ? "Já tem negócios e indicações para você ver." : "O Bivaque ainda está começando nesta cidade. As primeiras perguntas podem ser as suas."}</p>` : ""}<ul><li>Pergunte sobre bairro e escola antes da viagem</li><li>Ache quem monte os móveis e instale o ar</li><li>Compre usado de quem está de saída</li></ul></div>`
  }
  planos()
  ;["de", "para"].forEach((id) => {
    const c = el.getElementById(id),
      l = el.getElementById(id + "-l")
    let v = -1,
      achados = []
    const fecha = () => {
      l.hidden = true
      c.setAttribute("aria-expanded", false)
      c.removeAttribute("aria-activedescendant")
      v = -1
    }
    const marca = () => {
      ;[...l.children].forEach((o, i) => {
        o.setAttribute("aria-selected", i === v)
      })
      v < 0
        ? c.removeAttribute("aria-activedescendant")
        : c.setAttribute("aria-activedescendant", `${id}-${v}`)
    }
    const fica = (n) => {
      c.value = rota[id] = n
      fecha()
      planos()
      mede("escolheu_cidade")
    }
    const busca = async () => {
      const q = limpo(c.value)
      if (rota[id] && c.value !== rota[id]) {
        rota[id] = ""
        planos()
      }
      if (q.length < 2) return fecha()
      try {
        await cidades()
      } catch {
        return
      }
      if (limpo(c.value) !== q) return
      achados = [
        ...nomes
          .filter((x) => x.k.startsWith(q))
          .sort((a, b) => ANTES.has(b.n) - ANTES.has(a.n) || a.k.length - b.k.length),
        ...nomes.filter((x) => x.k.includes(" " + q)),
      ].slice(0, 5)
      v = -1
      l.innerHTML = achados.length
        ? achados
            .map((x, i) => `<li role="option" id="${id}-${i}" aria-selected="false">${x.n}</li>`)
            .join("")
        : '<li role="option" aria-disabled="true" aria-selected="false">Não achamos. Confira o nome.</li>'
      l.hidden = false
      c.setAttribute("aria-expanded", true)
    }
    c.addEventListener("focus", () => cidades().catch(() => {}))
    c.addEventListener("input", busca)
    c.addEventListener("blur", () => setTimeout(fecha, 120))
    c.addEventListener("keydown", (e) => {
      if (l.hidden) return
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        const n = achados.length
        if (n) {
          v = e.key === "ArrowDown" ? (v + 1) % n : (v <= 0 ? n : v) - 1
          marca()
        }
      } else if (e.key === "Enter" && achados.length) {
        e.preventDefault()
        fica(achados[Math.max(v, 0)].n)
      } else if (e.key === "Escape") fecha()
    })
    l.addEventListener("pointerdown", (e) => e.preventDefault())
    l.addEventListener("click", (e) => {
      const i = [...l.children].indexOf(e.target.closest("li"))
      if (achados[i]) fica(achados[i].n)
    })
  })

  /* Quem está olhando */
  {
    const v = el.querySelector(".veem"),
      n = v.querySelector("[data-esconde]"),
      nome = n.textContent,
      dd = [...v.querySelectorAll("dd")]
    const olha = (o) => {
      v.classList.toggle("outras", o)
      n.textContent = o ? n.dataset.esconde : nome
      dd.forEach((d) => {
        d.setAttribute("aria-hidden", o)
      })
      v.querySelector(".resumo").textContent = o
        ? "Elas veem a pergunta e o bairro, se você informar. Nome, CPF, unidade militar, e-mail e documento nunca aparecem."
        : "Você vê os seus dados. O CPF está aqui só como exemplo: ele não fica guardado."
    }
    v.addEventListener("change", (e) => {
      olha(e.target.value === "outras")
      mede("trocou_visao")
    })
    olha(false)
  }

  /* Seu negócio: cada tipo mostra a sua página */
  {
    const N = [
        ["comida", "Bolos e marmitas"],
        ["conserto", "Consertos em casa"],
        ["beleza", "Cabelo e unhas"],
        ["frete", "Fretes e mudanças"],
      ],
      c = el.querySelector(".cartao"),
      t = el.querySelector(".tipos")
    t.insertAdjacentHTML(
      "beforeend",
      N.map(
        ([i, n], k) =>
          `<label><input class="so" type="radio" name="tipo" value="${k}" ${k ? "" : "checked"}><img src="/pagina-inicial/${i}-p.webp" alt="" loading="lazy" width="54" height="46"><span class="so">${n}</span></label>`,
      ).join(""),
    )
    t.addEventListener("change", (e) => {
      const [i, n] = N[e.target.value],
        m = c.querySelector("img"),
        novo = m.cloneNode()
      novo.src = "/pagina-inicial/" + i + ".webp"
      m.replaceWith(novo)
      c.querySelector("span").textContent = n
    })
  }

  /* Festa: pétalas do ipê quando a cena entra */
  {
    const f = el.querySelector(".festa")
    f.querySelector(".chuva").innerHTML = Array.from(
      { length: innerWidth < 700 ? 22 : 44 },
      (_, k) =>
        `<i style="left:${(k * 61.8) % 100}%;--t:${9 + (k % 5) * 3}px;--v:${(k % 2 ? 1 : -1) * (30 + ((k * 13) % 90))}px;--h:${f.offsetHeight * (0.8 + (k % 4) * 0.08)}px;--d:${6 + (k % 6) * 0.9}s;--a:${(k * 0.37) % 5}s"></i>`,
    ).join("")
    new IntersectionObserver(
      (xs) =>
        xs.forEach((x) => {
          if (x.isIntersecting) f.classList.add("viu")
          f.classList.toggle("parada", !x.isIntersecting)
        }),
      { threshold: 0.12 },
    ).observe(f)
  }

  /* Menu do celular e botão fixo */
  const menu = el.querySelector(".menu")
  el.querySelector(".abre-menu").addEventListener("click", () => menu.showModal())
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a,.fecha-menu")) menu.close()
  })
  const fixo = el.querySelector(".fixo"),
    cobre = new Set() /* some onde já existe um botão ou onde atrapalha */
  const olho = new IntersectionObserver(
    (xs) => {
      xs.forEach((x) => {
        x.isIntersecting ? cobre.add(x.target) : cobre.delete(x.target)
      })
      fixo.classList.toggle("on", !cobre.size)
    },
    { rootMargin: "-68px 0px 0px" },
  )
  el.querySelectorAll(
    ".palco,.festa>.bt,.objeto,.preso,.chave,.sua,.campos,.porta .bt,.dono .bt,.fim-vila,.base",
  ).forEach((x) => {
    olho.observe(x)
  })

  /* O que a medição registra: partes vistas e toques nos botões */
  const visto = new IntersectionObserver(
    (xs) =>
      xs.forEach((x) => {
        if (x.isIntersecting) {
          visto.unobserve(x.target)
          mede("viu_" + (x.target.id || x.target.classList[0]))
        }
      }),
    { threshold: 0.2 },
  )
  el.querySelectorAll("main section").forEach((s) => {
    visto.observe(s)
  })
  el.addEventListener("click", (e) => {
    const a = e.target.closest('a[href*="/signup"]')
    if (a)
      mede(
        a.dataset.ev ||
          "criar_" +
            (a.closest("section")?.id || a.closest("header,footer,.vila")?.classList[0] || "fim"),
      )
  })
}
