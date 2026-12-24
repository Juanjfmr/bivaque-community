/* Sem vila, pedido em análise, recém-chegado, resposta da administração e alguém na portaria. */
require('fs').mkdirSync('cap',{recursive:true})
const { chromium } = require('playwright');const {abrir}=require('./lib.cjs')
;(async()=>{const b=await chromium.launch()
await Promise.all([['Não mora em vila','entrar'],['Pedido em análise.*administração','analise'],['Recém-chegada','vazio'],['administração respondem','responde'],['Alguém chega','chega']].map(async([nome,t])=>{const q=await abrir(b,375,812,2);q.setDefaultTimeout(6000)
try{await q.getByRole('button',{name:'Negócios',exact:true}).last().click();await q.waitForTimeout(500);await q.getByRole('button',{name:'Menu do protótipo'}).click();await q.waitForTimeout(500);const r=q.getByRole('button',{name:new RegExp(nome)}).last();await r.click();await q.waitForTimeout(1200)
if(t==='entrar'){await q.getByRole('button',{name:/Moro em uma vila/}).last().click();await q.waitForTimeout(600);await q.screenshot({path:'cap/40-entrar.png'});await q.getByLabel('Código da vila').fill('IPE4821');await q.getByLabel('Número da casa').fill('7');await q.getByRole('button',{name:'Enviar pedido'}).click();await q.getByText('Pedido em análise').first().waitFor()}
await q.screenshot({path:`cap/41-${t}.png`});console.log('ok',t,q.erros)}catch(e){console.log('FALHA',t,String(e).slice(0,250));await q.screenshot({path:`cap/falha-${t}.png`})}}))
// sem internet, noite e computador
const n=await abrir(b,1280,800,1,{isMobile:false,hasTouch:false});await n.getByRole('region',{name:'Minha vila'}).getByRole('button').click();await n.waitForTimeout(700);await n.screenshot({path:'cap/42-pc.png'})
await b.close()})()
