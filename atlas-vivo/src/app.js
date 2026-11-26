import { eventsForState, relationshipsForState, closestNationalMark, validateAtlas, eventIndex } from './model.js';
import { createDraftStore } from './drafts.js';
import { startRoute, routeStop, moveRoute, finishRoute } from './route-session.js';
let DATA,REL=[],states={},byId={},relFilter='Todas';
let state='MG',level='fund',mode='livre',filter='Todos',active=null,notes=createDraftStore(),routeSession=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));


const desc={MG:'Arcadismo, independência, reinvenção da língua e literatura negra e indígena.',RJ:'Identidade nacional, Realismo, racismo, formação do cânone e autoria contemporânea.',PE:'Produção colonial, cordel, rupturas modernistas, cultura negra e autoria indígena.'};
const geoUrl='https://raw.githubusercontent.com/codeforamerica/click_that_hood/master/public/data/brazil-states.geojson';
function projection(p){return [20+(p[0]+75)*10.45,17+(6-p[1])*10.35]}
function ptsPath(ring){return ring.map((pt,i)=>{let p=projection(pt);return (i?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)}).join(' ')+' Z'}
// Simplifies boundaries for visual navigation; sources remain the original GeoJSON at the URL above.
function simplify(a,t=0.06){if(a.length<6)return a;let keep=[0,a.length-1],sq=t*t;function recurse(s,e){let x=a[s][0],y=a[s][1],X=a[e][0],Y=a[e][1],dx=X-x,dy=Y-y,max=0,at=-1;for(let i=s+1;i<e;i++){let px=a[i][0],py=a[i][1],q=dx||dy?Math.max(0,Math.min(1,((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy))):0;let d=(px-x-q*dx)**2+(py-y-q*dy)**2;if(d>max){max=d;at=i}}if(max>sq){keep.push(at);recurse(s,at);recurse(at,e)}}recurse(0,a.length-1);keep.sort((x,y)=>x-y);return keep.map(i=>a[i])}
function initMap(){const g=$('markers');DATA.states.forEach(o=>{const [x,y]=projection([o.lon,o.lat]);let c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',o.ready?7.8:4.0);c.classList.add('statecircle');if(o.ready)c.classList.add('ready');c.dataset.uf=o.uf;c.setAttribute('role','button');c.setAttribute('tabindex','0');c.setAttribute('aria-label',o.name+(o.ready?', linha do tempo disponível':', em preparação'));c.addEventListener('click',()=>setState(o.uf));c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setState(o.uf)}});c.appendChild(document.createElementNS('http://www.w3.org/2000/svg','title')).textContent=o.name;g.appendChild(c);
if(o.ready){let t=document.createElementNS('http://www.w3.org/2000/svg','text');t.setAttribute('x',x+(o.uf==='RJ'?-7:12));t.setAttribute('y',y+(o.uf==='RJ'?24:5));t.setAttribute('text-anchor',o.uf==='RJ'?'middle':'start');t.textContent=o.uf;t.classList.add('pin-label');g.appendChild(t)}});
const sel=$('state-select');DATA.states.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).forEach(o=>{let op=document.createElement('option');op.value=o.uf;op.textContent=o.name+(o.ready?'':' · em preparação');sel.appendChild(op)});sel.addEventListener('change',e=>setState(e.target.value));
const controller=new AbortController();const geoTimer=setTimeout(()=>controller.abort(),8000);fetch(geoUrl,{mode:'cors',signal:controller.signal}).then(r=>{if(!r.ok)throw Error('offline');return r.json()}).then(data=>{let box=$('statepolys');const f=(data.features||[]).filter(a=>states[a.properties?.sigla]);f.forEach(a=>{let uf=a.properties.sigla,geom=a.geometry;const polys=geom.type==='MultiPolygon'?geom.coordinates:[geom.coordinates];let d=polys.map(poly=>ptsPath(simplify(poly[0]))).join(' ');let p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);p.setAttribute('role','button');p.setAttribute('tabindex','0');p.setAttribute('aria-label',states[uf].name+(states[uf].ready?', conteúdo disponível':', em preparação'));p.dataset.uf=uf;p.classList.add('statepath');if(states[uf].ready)p.classList.add('ready');p.addEventListener('click',()=>setState(uf));p.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setState(uf)}});p.appendChild(document.createElementNS('http://www.w3.org/2000/svg','title')).textContent=states[uf].name;box.appendChild(p)});$('background').classList.add('hidden');$('map-status').textContent='Limites estaduais carregados · selecione diretamente cada território.';updateMap()}).catch(()=>{$('map-status').textContent='Modo offline: selecione os pontos do mapa ou use o menu de estados.';}).finally(()=>clearTimeout(geoTimer));
}
function updateMap(){document.querySelectorAll('[data-uf]').forEach(el=>el.classList.toggle('active',el.dataset.uf===state));$('state-select').value=state;let avail=$('state-availability');avail.innerHTML=states[state].ready?`<span class="badge">Conteúdo disponível: ${DATA.stats[state]} marcos</span>`:`<span class="badge pending">${esc(states[state].name)} · em curadoria</span>`;}
function setState(uf,keep=false){state=uf;filter='Todos';document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter));active=keep?active:null;updateMap();render();setView('explorar')}
function setView(v){['explorar','roteiros','sobre'].forEach(x=>{$('view-'+x).classList.toggle('hidden',x!==v);$('nav-'+x).classList.toggle('active',x===v)});if(v==='roteiros'&&DATA&&byId[DATA.routes[0]?.ids[0]])renderRoutes();}
// Capture a hipotese visivel antes de substituir o painel; a textarea pode pertencer ao marco anterior.
function preserveDraft(){const field=$('note-text');if(field?.dataset.eventId)notes.set(field.dataset.eventId,field.value)}
function render(){preserveDraft();if(!states[state].ready){$('state-name').textContent=states[state].name;$('state-description').textContent='Este território será incluído numa próxima etapa.';$('timeline-list').innerHTML='<div class="empty"><h2>Próximo capítulo</h2><p>O protótipo oferece percursos de Minas Gerais, Rio de Janeiro e Pernambuco.</p><p>Selecione um dos três estados para explorar as linhas do tempo.</p></div>';$('count-events').textContent='A desenvolver';$('event-detail').innerHTML='<div class="empty"><h2>Um atlas em construção</h2><p>Os demais estados e o Distrito Federal serão incorporados depois de uma curadoria histórica e literária própria.</p><button class="btn" type="button" id="empty-open-mg">Explorar Minas Gerais</button></div>';$('national-rail').innerHTML='';
$('national-note').textContent='A comparação com o panorama nacional ficará disponível após a curadoria deste estado.';
$('rel-list').innerHTML='<p class="conflict-empty">As conexões deste estado ainda estão em curadoria.</p>';
$('rel-count').textContent='0 relações';
$('empty-open-mg')?.addEventListener('click',()=>setState('MG'));
renderGuidedRoute();return;}
$('state-name').textContent=states[state].name;$('state-description').textContent=desc[state];let entries=eventsForState(DATA,state,filter);
if(!entries.some(e=>e.id===active))active=entries[0]?.id??null;
$('count-events').textContent=entries.length+' marcos';$('timeline-list').innerHTML=entries.map(x=>`<div class="item ${x.id===active?'selected':''}"><button type="button" class="event" data-event="${x.id}" aria-current="${x.id===active?'true':'false'}"><span class="year">${esc(x.yearLabel)}</span><span class="etitle">${esc(x.title)}</span><span class="esub">${esc(x.author)}</span><div class="smalltags">${x.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div></button></div>`).join('');document.querySelectorAll('[data-event]').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.event;render()}));renderDetail();renderNational();renderRelationships();renderGuidedRoute();}
function renderDetail(){preserveDraft();const e=byId[active];if(!e){$('event-detail').innerHTML='<p>Não há itens para o filtro selecionado.</p>';return}
const links=e.connections.map(id=>byId[id]).filter(Boolean);let saved=notes.get(e.id);let teaching=mode==='aula'?`<div class="guide"><strong>Mediação sugerida · 15 minutos</strong><br>1. Peça que a turma identifique uma evidência histórica e uma escolha estética.<br>2. Organize duas interpretações possíveis e solicite justificativas com base na obra e nas fontes.</div>`:'';
$('event-detail').innerHTML=`<div class="yearline"><span>${esc(e.yearLabel)} · ${esc(e.kind)}</span><span class="badge">${esc(e.period)}</span></div><h2 id="event-title" tabindex="-1">${esc(e.title)}</h2><div class="byline"><strong>${esc(e.author)}</strong><br>${esc(e.work)}<br>${esc(e.place)}</div><p class="explain">${esc(e.summary)}</p><div class="sect"><h3>Ruptura, permanência ou disputa</h3><p>${esc(e.rupture)}</p></div><div class="sect"><h3>Contexto histórico e social</h3><p>${esc(e.society)}</p></div><div class="ask"><div class="asklabel">Pergunta investigativa · ${level==='fund'?'Fundamental II':'Ensino Médio'}</div><p>${esc(level==='fund'?e.q2:e.qm)}</p></div>${teaching}<div class="sect"><h3>Conexões para explorar</h3>${links.map(y=>`<button class="connection" type="button" data-conn="${y.id}"><strong>${esc(y.yearLabel)} · ${esc(y.title)}</strong><span>${esc(states[y.uf].name)} · ${esc(y.author)}</span></button>`).join('')||'<p>Sem conexões cadastradas</p>'}</div><div class="sect"><h3>Fontes para conferência</h3><div class="linklist">${e.source.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>`).join('')}</div></div><div class="sect"><h3>Minha hipótese</h3><div class="notehint">Rascunho salvo automaticamente nesta aba; exporte antes de fechar, pois ele não fica guardado para a próxima sessão.</div><textarea class="notearea" id="note-text" data-event-id="${esc(e.id)}" placeholder="Escreva uma interpretação e indique que evidência a sustenta...">${esc(saved)}</textarea><div class="actionrow"><button class="btn" id="save-note" type="button">Guardar reflexão</button><button class="btn secondary" id="export-notes" type="button">Exportar reflexões (.txt)</button></div><div id="note-status" class="notice" aria-live="polite"></div></div>`;
document.querySelectorAll('[data-conn]').forEach(b=>b.addEventListener('click',()=>{let t=byId[b.dataset.conn];state=t.uf;filter='Todos';active=t.id;updateMap();document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='Todos'));render();if(routeSession)$('event-title')?.focus();else $('state-name').scrollIntoView({block:'nearest',behavior:'smooth'})}));$('note-text').addEventListener('input',event=>{notes.set(e.id,event.target.value);$('note-status').textContent='Rascunho atualizado nesta aba.'});$('save-note').addEventListener('click',()=>{notes.set(e.id,$('note-text').value);$('note-status').textContent='Reflexão guardada nesta aba.'});$('export-notes').addEventListener('click',exportNotes);
}
function renderRoutes(){
  $('route-grid').innerHTML=DATA.routes.map((r,i)=>{
    const current=routeSession?.route.id===r.id;
    const label=current?(routeSession.completed?'Ver síntese':'Retomar roteiro'):'Iniciar roteiro';
    return `<article class="card routecard"><div class="eyebrow">Roteiro ${i+1} · ${esc(r.theme)}</div><h2>${esc(r.title)}</h2><p>${esc(r.subtitle)}</p><p><strong>Questão central:</strong> ${esc(r.question)}</p><div class="steps">${r.ids.map(id=>esc(byId[id].yearLabel)).join(' • ')} · ${r.ids.length} paradas</div><button type="button" class="btn" data-route="${esc(r.id)}" aria-label="${label}: ${esc(r.title)}">${label} →</button></article>`;
  }).join('');
  $('route-grid').querySelectorAll('[data-route]').forEach(button=>button.addEventListener('click',()=>{
    const route=DATA.routes.find(r=>r.id===button.dataset.route);
    if(routeSession?.route.id!==route.id)routeSession=startRoute(route);
    openRouteStop();
  }));
}

function openRouteStop(){
  const event=byId[routeStop(routeSession)];
  state=event.uf;active=event.id;filter='Todos';
  document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='Todos'));
  updateMap();render();setView('explorar');
  $('guided-title').focus();
}

function renderGuidedRoute(){
  const panel=$('guided-route');
  panel.classList.toggle('hidden',!routeSession);
  if(!routeSession){panel.replaceChildren();return;}
  const {route,index,completed}=routeSession;
  const event=byId[routeStop(routeSession)];
  const atStop=state===event.uf&&active===event.id;
  const last=index===route.ids.length-1;
  let controls;
  if(completed){
    controls='<button class="btn secondary" type="button" id="guided-restart">Recomeçar roteiro</button><button class="btn secondary" type="button" id="guided-export">Exportar reflexões (.txt)</button>';
  }else if(!atStop){
    controls='<button class="btn" type="button" id="guided-return">Voltar à parada do roteiro</button>';
  }else{
    controls=`<button class="btn secondary" type="button" id="guided-prev" ${index===0?'disabled':''}>Parada anterior</button>
      <button class="btn" type="button" id="guided-next">${last?'Concluir roteiro':'Próxima parada'}</button>`;
  }
  panel.innerHTML=`<div class="eyebrow">Roteiro guiado</div>
    <h2 id="guided-title" tabindex="-1" aria-describedby="guided-progress">${esc(route.title)}</h2>
    <p id="guided-progress"><strong>${completed?'Roteiro concluído':`Parada ${index+1} de ${route.ids.length}`}</strong>${completed?'':` · ${esc(event.title)} (${esc(event.uf)})`}</p>
    ${!completed&&!atStop?'<p>Você está explorando outro marco. Sua posição no roteiro foi mantida.</p>':''}
    <p><strong>${completed?'Questão de síntese':'Questão central'}:</strong> ${esc(route.question)}</p>
    ${completed?'<p>Retome a pergunta usando evidências de dois marcos do percurso. Você pode consultar e exportar as reflexões registradas nas fichas.</p>':''}
    <div class="actionrow">${controls}<button class="btn secondary" type="button" id="guided-exit">Voltar à exploração livre</button></div>`;
  $('guided-prev')?.addEventListener('click',()=>{routeSession=moveRoute(routeSession,-1);openRouteStop()});
  $('guided-next')?.addEventListener('click',()=>{
    routeSession=last?finishRoute(routeSession):moveRoute(routeSession,1);
    openRouteStop();
  });
  $('guided-return')?.addEventListener('click',openRouteStop);
  $('guided-export')?.addEventListener('click',exportNotes);
  $('guided-restart')?.addEventListener('click',()=>{routeSession=startRoute(route);openRouteStop()});
  $('guided-exit')?.addEventListener('click',()=>{
    routeSession=null;renderGuidedRoute();$('state-name').focus();
  });
}
function exportNotes(){preserveDraft();const lines=['ATLAS VIVO — REFLEXÕES DO ESTUDANTE','Nível: '+(level==='fund'?'Fundamental II':'Ensino Médio'),'Arquivo produzido localmente; sem envio à escola ou a servidores.','','HIPÓTESES'];notes.entries().forEach(([id,n])=>{const e=byId[id];lines.push('','['+e.yearLabel+'] '+e.title+' — '+states[e.uf].name,n,'Fontes: '+e.source.map(s=>s.url).join(' | '))});const text=lines.join('\n');let a=document.createElement('a'),blob=new Blob([text],{type:'text/plain;charset=utf-8'});a.href=URL.createObjectURL(blob);a.download='atlas_vivo_reflexoes.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

function goToMilestone(id){const e=byId[id];if(!e)return;state=e.uf;active=e.id;filter='Todos';
document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='Todos'));
updateMap();render();setView('explorar');if(routeSession)$('event-title')?.focus();else document.getElementById('event-detail').scrollIntoView({block:'nearest',behavior:'smooth'});
}
function renderNational(){const e=byId[active];const selected=closestNationalMark(DATA.national,e?.year??0);
$('national-rail').innerHTML=DATA.national.map((n,i)=>`<button class="context-step ${selected===i?'selected':''}" type="button" data-national="${i}" aria-pressed="${selected===i}"><strong>${esc(n.year)}</strong>${esc(n.title)}</button>`).join('');
const explain=(i)=>{let n=DATA.national[i];if(n)$('national-note').innerHTML=`<strong>${esc(n.year)} · ${esc(n.title)}.</strong> ${esc(n.text)}`};explain(selected);
document.querySelectorAll('[data-national]').forEach(b=>b.addEventListener('click',()=>{const index=Number(b.dataset.national);document.querySelectorAll('[data-national]').forEach(c=>{let yes=c===b;c.classList.toggle('selected',yes);c.setAttribute('aria-pressed',String(yes))});explain(index)}));
}
function renderRelationships(){const items=relationshipsForState(DATA,REL,state,relFilter);
$('rel-count').textContent=items.length+(items.length===1?' relação':' relações');
$('rel-list').innerHTML=items.length?items.map(r=>{const a=byId[r.fromEvent],b=byId[r.toEvent];
return `<article class="rel-card"><div class="rel-head"><span class="rel-kind tipo-${esc(r.type)}">${esc(r.type)}</span><strong>${esc(r.title)}</strong></div><div class="rel-path">
<button class="rel-node" type="button" data-open-milestone="${esc(a.id)}" aria-label="Abrir ${esc(a.title)}"><strong>${esc(a.yearLabel)}</strong><span>${esc(a.title)}</span><small>${esc(a.uf)} · ${esc(a.author)}</small></button>
<div class="rel-arrow" aria-hidden="true"><span>${esc(r.type)}</span></div>
<button class="rel-node" type="button" data-open-milestone="${esc(b.id)}" aria-label="Abrir ${esc(b.title)}"><strong>${esc(b.yearLabel)}</strong><span>${esc(b.title)}</span><small>${esc(b.uf)} · ${esc(b.author)}</small></button></div>
<p>${esc(r.summary)}</p><p class="rel-evidence"><strong>Pistas de leitura: </strong>${esc(r.evidence)}</p>
<p><strong>Investigue:</strong> ${esc(level==='fund'?r.q2:r.qm)}</p>
<p class="interpretation">${r.documented?'Relação contextualizada com base em fontes históricas.':'Comparação interpretativa proposta para estudo; não afirma influência direta ou ataque pessoal.'}</p></article>`}).join(''):'<p class="conflict-empty">Nenhuma relação encontrada para este filtro. Escolha outra categoria ou estado.</p>';
document.querySelectorAll('[data-open-milestone]').forEach(b=>b.addEventListener('click',()=>goToMilestone(b.dataset.openMilestone)));
}

document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
document.querySelectorAll('[data-level]').forEach(b=>b.addEventListener('click',()=>{level=b.dataset.level;document.querySelectorAll('[data-level]').forEach(x=>x.classList.toggle('on',x.dataset.level===level));renderDetail();renderRelationships()}));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('on',x.dataset.mode===mode));renderDetail()}));
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x.dataset.filter===filter));active=null;render()}));
$('about-export').addEventListener('click',exportNotes);
document.querySelectorAll('[data-relfilter]').forEach(b=>b.addEventListener('click',()=>{relFilter=b.dataset.relfilter;document.querySelectorAll('[data-relfilter]').forEach(x=>x.classList.toggle('active',x.dataset.relfilter===relFilter));renderRelationships()}));
async function bootstrap(){
 try{
  const [a,b]=await Promise.all([fetch('./dados/piloto.json'),fetch('./dados/relacoes.json')]);
  if(!a.ok||!b.ok)throw Error('Falha ao carregar JSON: '+a.status+' / '+b.status);
  DATA=await a.json();REL=await b.json();const problems=validateAtlas(DATA,REL);
  if(problems.length)throw Error(problems.join('; '));
  states=Object.fromEntries(DATA.states.map(x=>[x.uf,x]));byId=Object.fromEntries(eventIndex(DATA));
  initMap();setState('MG');
 }catch(error){
  console.error('Erro ao iniciar Atlas Vivo:',error);
  $('timeline-list').innerHTML='<div class="loading error">Não foi possível abrir a linha do tempo: os dados estão indisponíveis ou inconsistentes. Tente recarregar a página ou informe o responsável.</div>';
  $('map-status').textContent='Falha ao carregar os dados da aplicação.';
 }
}
bootstrap();
