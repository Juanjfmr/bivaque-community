/* 320, 360 e 430 px, e 375 px com letra em 200%: rolagem lateral, texto cortado e alvo menor que 44 px. */
require('fs').mkdirSync('cap',{recursive:true})
const { chromium } = require('playwright');const {abrir}=require('./lib.cjs')
const secoes=['inicio','visitas','encomendas','avisos','mais']
;(async()=>{const b=await chromium.launch()
await Promise.all([[320,1],[360,1],[430,1],[375,2]].map(async([w,z])=>{const p=await abrir(b,w,800);p.setDefaultTimeout(5000)
if(z===2){await p.addStyleTag({content:'html{font-size:200%!important}'});await p.waitForTimeout(300)}
const ver=async t=>{await p.waitForTimeout(450);const r=await p.evaluate(()=>{const W=innerWidth,o=[];if(document.documentElement.scrollWidth>W+1)o.push('rolagem página '+document.documentElement.scrollWidth);for(const el of document.querySelectorAll('button,p,h1,h2,b,label,a,input,select')){if(el.closest('[inert]')||el.closest('.sr-only')||el.closest('.sem-barra.flex')||el.closest('.overflow-x-auto'))continue;const r=el.getBoundingClientRect();if(!r.width||r.bottom<0)continue;if(r.right>W+1||r.left<-1)o.push('fora: '+(el.textContent||el.tagName).slice(0,40)+' '+Math.round(r.left)+'-'+Math.round(r.right));if(el.scrollWidth>el.clientWidth+2&&getComputedStyle(el).overflowX==='hidden'&&el.clientWidth)o.push('corta: '+(el.textContent||'').slice(0,40));if(el.tagName==='BUTTON'&&r.height<43.5&&!el.closest('nav'))o.push('toque '+Math.round(r.height)+': '+(el.textContent||el.ariaLabel||'').slice(0,30))}return [...new Set(o)].slice(0,8)});console.log(w,z+'x',t,r.length?r:'ok');if(z===2||w===320)await p.screenshot({path:`cap/L-${w}-${z}-${t}.png`})}
const b1=n=>p.getByRole('button',{name:n}).last()
const menu=n=>p.getByRole('navigation',{name:'Menu da vila'}).last().getByRole('button',{name:n}).click()
try{await p.getByRole('region',{name:'Minha vila'}).getByRole('button').click();await ver('inicio')
for(const m of ['Visitas','Encomendas','Avisos','Mais']){await menu(m);await ver(m)}
const ir=async(n,t)=>{await b1(n).click();await ver(t)};const v=async()=>{await p.goBack();await p.waitForTimeout(400)}
await ir(/^Reservar/,'reservar');await ir(/^Salão de festas/,'espaco');await v();await v()
await ir(/Minha casa/,'casa');await v();await ir(/Pedidos à admin/,'pedidos');await ir('Novo pedido','pedir');await v();await v()
await ir(/^Regras e doc|Regras e documentos/,'documentos');await v();await ir(/Votações/,'votacoes');await ir(/parquinho/,'votacao');await v();
await menu('Visitas');await p.waitForTimeout(400);await p.getByRole('radio',{name:'Quem vem'}).click();await ir('Liberar entrada','liberar');await p.getByRole('radio',{name:'Toda semana'}).click();await ver('sempre')
}catch(e){console.log(w,z,'FALHA',String(e).slice(0,300));await p.screenshot({path:`cap/falha-L${w}-${z}.png`})}
if(p.erros.length)console.log(w,z,p.erros)}))
await b.close()})()

