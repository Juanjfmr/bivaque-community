const { chromium } = require('playwright')
exports.URL=process.env.APP_URL||'http://127.0.0.1:4871/'
exports.abrir=async(b,w=375,h=812,sc=1,extra={})=>{const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:sc,isMobile:true,hasTouch:true,locale:'pt-BR',timezoneId:'America/Manaus',reducedMotion:'reduce',...extra});const p=await c.newPage();p.erros=[];p.on('pageerror',e=>p.erros.push(String(e)));p.on('console',m=>m.type()==='error'&&p.erros.push(m.text()));await p.goto(exports.URL);await p.waitForTimeout(1200);return p}
