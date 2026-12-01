// Gera site/dados/redes/faixa_t3.json: os vãos T3 com limpeza de faixa (ano da última OS executada), a partir dos
// limpeza.js e dados.js de cada alimentador (site/alimentadores/<AL>/). Uso: node gis/gera_faixa_t3_site.js
const fs=require('fs'),path=require('path');
const RAIZ=path.join(__dirname,'..','site','alimentadores'),SAIDA=path.join(__dirname,'..','site','dados','redes','faixa_t3.json');
const porAno={};let nv=0,nal=0;
for(const al of fs.readdirSync(RAIZ)){
  const pl=path.join(RAIZ,al,'limpeza.js'),pd=path.join(RAIZ,al,'dados.js');
  if(!fs.existsSync(pl)||!fs.existsSync(pd))continue;
  const window={};try{eval(fs.readFileSync(pl,'utf8'));eval(fs.readFileSync(pd,'utf8'));}catch(e){continue;}
  const L=window.LIMPEZA,D=window.D;if(!L||!D||!L.vaos||!D.vaos)continue;
  let usou=false;
  for(const v of D.vaos){
    const tr=D.trechos[v[4]];if(!tr||!String(tr.nome).startsWith('T3'))continue;
    const oss=L.vaos[v[5]];if(!oss)continue;
    let ano=0;for(const i of oss){const o=L.os[i];if(!o||o.sit!=='EXECUTADA')continue;const a=+String(o.data||o.criada||'').slice(0,4);if(a>2000&&a<=2030&&a>ano)ano=a;}
    if(!ano)continue;
    (porAno[ano]=porAno[ano]||[]).push([+v[0].toFixed(5),+v[1].toFixed(5),+v[2].toFixed(5),+v[3].toFixed(5)]);nv++;usou=true;
  }
  if(usou)nal++;
}
fs.writeFileSync(SAIDA,JSON.stringify({gerado:new Date().toISOString().slice(0,10),als:nal,vaos:nv,anos:porAno}));
console.log('alimentadores',nal,'vaos T3',nv,'anos',Object.fromEntries(Object.entries(porAno).map(([a,l])=>[a,l.length])),'bytes',fs.statSync(SAIDA).size);
