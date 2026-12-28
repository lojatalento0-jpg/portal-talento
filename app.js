import { CFG } from './config.js?v=1';
import { criarPortal, linkAgenda, PORTAL_KEY } from './portal.js?v=5';
const $ = (id) => document.getElementById(id), AGENDA = 'talento-portal-agenda';
const demo = new URLSearchParams(location.search).get('demo'); // ?demo=joabe | escritorio | caixa | motorista | agenda | vendedor | vazio
const DEMO = { joabe: ['agenda', 'entregas', 'compras', 'cobranca', 'trocas', 'conferencia', 'painel', 'frota'], escritorio: ['agenda', 'compras', 'conferencia'], caixa: ['cobranca'], motorista: ['entregas', 'frota'], agenda: ['agenda'], vendedor: ['compras'], vazio: [] };
let demoLogado = false, vez = 0; // vez: an answer that arrives after the screen moved on is ignored
const tudo = () => ({ pode: DEMO[demo] || DEMO.joabe, falhou: [] });
const portal = demo !== null
  ? { usuario: () => (demoLogado ? { email: (demo || 'joabe') + '@exemplo' } : null), modulos: async () => tudo(), entrar: async () => { demoLogado = true; return tudo(); }, sair: async () => { demoLogado = false; } }
  : criarPortal({ ...CFG, fetch: (...a) => fetch(...a), storage: localStorage });

const APPS = {
  agenda: { nome: 'Agenda', texto: 'Marcar e acompanhar entregas', icone: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  entregas: { nome: 'Entregas', texto: 'Lista do dia dos motoristas', url: '../entregas-talento/', icone: 'M2 6h12v10H2zM14 9h4l4 4v3h-8zM6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
  compras: { nome: 'Compras', emTeste: true, texto: 'Produtos e pedidos', url: '../compras-talento/', icone: 'M3 4h2l2.4 11h10.2l2-8H6.5M9 20h.01M17 20h.01' },
  cobranca: { nome: 'Cobrança', emTeste: true, texto: 'Quem cobrar hoje', url: '../cobranca-talento/', icone: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 9h.01M18 15h.01' },
  trocas: { nome: 'Trocas e Assistência', emTeste: true, texto: 'Produto com defeito', url: '../conferencia-talento/Trocas_Talento.html', icone: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4' },
  conferencia: { nome: 'Conferência de Entrada', emTeste: true, texto: 'Nota e mercadoria que chegou', url: '../conferencia-talento/', icone: 'M9 4H5v17h14V4h-4M9 2h6v4H9zM8 14l3 3 5-6' },
  painel: { nome: 'Painel', texto: 'Relatos e situação dos apps', url: '../painel-talento/', icone: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  frota: { nome: 'Manutenção da Frota', emTeste: true, texto: 'Problemas e consertos dos veículos', url: '../frota-talento/', icone: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.8-.7-.7-2.8z' },
};
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const aviso = (tipo, texto) => { const p = el('p', { className: 'aviso ' + tipo, textContent: texto }); p.setAttribute('role', tipo === 'erro' ? 'alert' : 'status'); return p; };
function icone(d) { const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; }

function telaLogin(msg) {
  vez++;
  $('topo').hidden = true;
  const iEmail = el('input', { type: 'email', autocomplete: 'username', required: true }), iSenha = el('input', { id: 'senha', type: 'password', autocomplete: 'current-password', required: true });
  const ok = el('button', { type: 'submit', className: 'btn principal largo', textContent: 'Entrar' }), ver = el('button', { type: 'button', className: 'btn', textContent: 'Mostrar' }), avisos = el('div');
  const mostrar = (sim) => { iSenha.type = sim ? 'text' : 'password'; ver.textContent = sim ? 'Ocultar' : 'Mostrar'; ver.setAttribute('aria-label', ver.textContent + ' senha'); };
  mostrar(false); ver.onclick = () => mostrar(iSenha.type === 'password');
  const avisar = (texto) => avisos.replaceChildren(...(texto ? [aviso('erro', texto)] : [])); avisar(msg);
  const form = el('form', { className: 'cartao' }, el('img', { src: 'logo.png', alt: 'Talento Construção, Móveis e Decoração', width: 720, height: 201 }), el('h1', { textContent: 'Entre no Portal' }), avisos, el('label', { className: 'campo' }, 'E-mail', iEmail), el('div', { className: 'campo' }, el('label', { htmlFor: 'senha', textContent: 'Senha' }), el('div', { className: 'senha' }, iSenha, ver)), ok, el('p', { className: 'ajuda', textContent: 'Esqueceu a senha? Fale com o Joabe.' }));
  form.onsubmit = async (ev) => {
    ev.preventDefault(); ok.disabled = true; ok.textContent = 'Entrando…'; mostrar(false); avisar(); const minha = ++vez;
    try { const lista = await portal.entrar(iEmail.value.trim(), iSenha.value); if (minha === vez) telaApps(lista); }
    catch (e) { if (minha === vez) { ok.disabled = false; ok.textContent = 'Entrar'; avisar(e.message); iSenha.select(); } } // the typed password stays: the error may be only the connection
  };
  $('main').replaceChildren(el('div', { className: 'entrada' }, form));
  iEmail.focus();
}

const CADEADO = 'M6 11h12v9H6zM9 11V7a3 3 0 0 1 6 0v4';
function cartao(m, pode, falhou) {
  const a = APPS[m], dentro = [icone(pode || falhou || a.emBreve ? a.icone : CADEADO), el('span', {}, el('b', { textContent: a.nome }), a.emBreve ? el('small', { className: 'em-breve', textContent: 'Em desenvolvimento' }) : el('span', { textContent: pode ? a.texto : falhou ? 'Não consegui conferir agora' : 'Você não tem acesso' }), ...(a.emTeste ? [el('small', { className: 'em-teste', textContent: 'Em teste' })] : []))];
  if (!pode) return el('div', { className: 'cartao app ' + (a.emBreve ? 'vem' : 'bloqueado') }, ...dentro);
  const c = a.url ? el('a', { className: 'cartao app', href: a.url }, ...dentro) : el('button', { type: 'button', className: 'cartao app' }, ...dentro);
  c.onclick = demo !== null ? (ev) => ev.preventDefault() : a.url ? null : abrirAgenda;
  return c;
}
function telaApps({ pode: lista, falhou }) {
  $('topo').hidden = false; $('quem').textContent = portal.usuario()?.email || '';
  const grupo = (m) => (lista.includes(m) ? 0 : falhou.includes(m) ? 1 : APPS[m].emBreve ? 3 : 2), ordem = Object.keys(APPS).sort((a, b) => grupo(a) - grupo(b)); // what the person can open, then what could not be checked, then the locked ones, then what is being built
  $('main').replaceChildren(el('h2', { textContent: lista.length || falhou.length ? 'O que você quer abrir?' : 'Nenhum app liberado para você' }), ...(falhou.length ? [aviso('atencao', 'Não consegui conferir: ' + falhou.map((m) => APPS[m].nome).join(', ') + '. Os outros funcionam normalmente.'), el('button', { type: 'button', className: 'btn', textContent: 'Tentar de novo', onclick: iniciar })] : lista.length ? [] : [aviso('info', 'Fale com o Joabe para liberar o seu acesso.')]), el('ul', { className: 'apps' }, ...ordem.map((m) => el('li', {}, cartao(m, lista.includes(m), falhou.includes(m))))));
  if (demo === null && lista.includes('agenda') && localStorage.getItem(AGENDA)) { const b = el('button', { type: 'button', className: 'btn', textContent: 'Trocar o endereço da Agenda', onclick: pedirAgenda }); b.style.marginTop = '20px'; $('main').append(b); }
  $('main').focus({ preventScroll: true });
}

function abrirAgenda() { const u = linkAgenda(localStorage.getItem(AGENDA) || ''); u ? location.assign(u) : pedirAgenda(); }
function pedirAgenda() { $('eAgenda').hidden = true; $('iAgenda').value = localStorage.getItem(AGENDA) || ''; $('dAgenda').showModal(); }
$('cAgenda').onclick = () => $('dAgenda').close();
$('fAgenda').onsubmit = (ev) => {
  ev.preventDefault(); const u = linkAgenda($('iAgenda').value);
  if (!u) { $('eAgenda').textContent = 'Este não parece ser o endereço da Agenda. Ele começa com https://script.google.com e termina com /exec.'; $('eAgenda').hidden = false; return; }
  localStorage.setItem(AGENDA, u); $('dAgenda').close(); location.assign(u);
};
$('sair').onclick = () => { portal.sair(); telaLogin(); };

async function iniciar() {
  if (!portal.usuario()) return telaLogin();
  const minha = ++vez; $('topo').hidden = false; $('quem').textContent = portal.usuario().email || '';
  const c = el('p', { textContent: 'Carregando…' }); c.setAttribute('role', 'status'); $('main').replaceChildren(c);
  try { const lista = await portal.modulos(); if (minha === vez) telaApps(lista); } catch (e) {
    if (minha !== vez) return;
    if (e.expirou) return telaLogin(e.message);
    $('main').replaceChildren(aviso('erro', e.message), el('button', { type: 'button', className: 'btn principal', textContent: 'Tentar de novo', onclick: iniciar })); $('main').focus({ preventScroll: true });
  }
}
// Left or changed person in another tab: this tab must follow.
addEventListener('storage', (e) => { if (demo === null && (e.key === PORTAL_KEY || e.key === null)) { const id = (t) => { try { return JSON.parse(t)?.user?.id; } catch { return null; } }; if (id(e.oldValue) !== id(e.newValue)) iniciar(); } });
addEventListener('pageshow', (e) => { if (e.persisted) iniciar(); }); // back button: check again who is signed in
$('demo').hidden = demo === null;
iniciar();
