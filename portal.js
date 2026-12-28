// Portal session and access. No UI here; fetch and storage are injected so node can test it.
export const PORTAL_KEY = 'talento-portal-session';
// Apps on this same origin that keep their session in localStorage. Each one gets its OWN session: refresh tokens are single-use, so sharing one would log apps out.
// Entregas is out on purpose: it has a PIN and an offline queue in IndexedDB, so it keeps its own login.
export const CHAVES = { compras: 'compras-sessao', cobranca: 'talento-cobranca-session', painel: 'talento-panel-session', trocas: 'conf-sessao', conferencia: 'conf-sessao', frota: 'talento-fleet-session-v2' }; // Trocas and Conferência read the same key: one session for both

const erro = (msg, extra) => Object.assign(new Error(msg), extra);

export function criarPortal({ url, key, fetch, storage }) {
  const ler = (k) => { try { return JSON.parse(storage.getItem(k) || 'null'); } catch { return null; } };
  const gravar = (k, v) => (v ? storage.setItem(k, JSON.stringify(v)) : storage.removeItem(k));
  const pedir = async (caminho, token, corpo) => {
    try {
      return await fetch(url + caminho, { method: corpo ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), keepalive: caminho.includes('/logout'), headers: { apikey: key, Authorization: 'Bearer ' + (token || key), 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) });
    } catch { throw erro('Sem conexão com o servidor. Confira a internet e tente de novo.'); }
  };
  const senha = async (email, password) => {
    const r = await pedir('/auth/v1/token?grant_type=password', null, { email, password });
    if (r.ok) return r.json();
    throw erro(r.status === 429 ? 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.' : r.status >= 500 ? 'O servidor não respondeu. Tente de novo em instantes.' : 'E-mail ou senha não conferem.');
  };

  let renovando = null; // parallel requests share one refresh
  const renovar = () => (renovando ||= (async () => {
    const antes = ler(PORTAL_KEY);
    const r = await pedir('/auth/v1/token?grant_type=refresh_token', null, { refresh_token: antes?.refresh_token });
    const nova = r.ok ? await r.json() : null, agora = ler(PORTAL_KEY);
    if (agora?.refresh_token !== antes?.refresh_token) { // "Sair", another person or another tab got here first: never write over it
      if (nova) encerrar(nova);
      if (agora && agora.user?.id === antes?.user?.id) return;
      throw erro('Esta entrada foi encerrada. Entre de novo.', { expirou: true });
    }
    if (nova) return gravar(PORTAL_KEY, nova);
    if (r.status === 429 || r.status >= 500) throw erro('O servidor não respondeu. Tente de novo em instantes.');
    gravar(PORTAL_KEY, null);
    throw erro('Sua entrada venceu. Entre de novo.', { expirou: true });
  })().finally(() => { renovando = null; }));

  // Ends one session on the server. scope=local: only this one, never the driver app on someone's phone.
  const encerrar = async (s) => {
    try {
      const r = await pedir('/auth/v1/logout?scope=local', s.access_token, {});
      if (r.status !== 401 && r.status !== 403) return;
      const n = await pedir('/auth/v1/token?grant_type=refresh_token', null, { refresh_token: s.refresh_token }); // token expired (1h): renew once just to be able to end it
      if (n.ok) await pedir('/auth/v1/logout?scope=local', (await n.json()).access_token, {});
    } catch { /* offline: already gone from this device */ }
  };

  const consultar = async (caminho, corpo, tentar = true) => {
    const token = ler(PORTAL_KEY)?.access_token;
    if (!token) throw erro('Entre com seu e-mail e senha.', { expirou: true });
    const r = await pedir(caminho, token, corpo);
    if (r.status === 401 && tentar) { if (ler(PORTAL_KEY)?.access_token === token) await renovar(); return consultar(caminho, corpo, false); }
    if (!r.ok) throw erro('Não consegui conferir os seus acessos. Tente de novo.');
    return r.json();
  };

  // Who sees what comes from the rules each app already uses; the Portal only hides cards, the database is what blocks.
  // app_metadata.agenda (only an admin can set it) is for who uses just the Agenda; the Agenda itself still checks the Google account.
  // A failed check never blocks the other apps and never becomes "no access": it goes to `falhou`.
  const modulos = async () => {
    const r = await Promise.allSettled([
      consultar('/rest/v1/rpc/is_panel_owner', {}), consultar('/rest/v1/rpc/eh_escritorio', {}), consultar('/rest/v1/rpc/cob_autorizado', {}),
      consultar('/rest/v1/compras_usuarios?select=user_id&limit=1'), consultar('/rest/v1/listas?select=id&limit=1'), consultar('/rest/v1/claim_users?select=user_id&limit=1'),
      consultar('/rest/v1/rpc/pode_conferir', {}), consultar('/rest/v1/compras_vendedor_login?select=user_id&limit=1'), // salespeople: Compras shows them only the request screen
      consultar('/rest/v1/fleet_users?select=user_id&limit=1'),
    ]);
    const erros = r.filter((x) => x.status === 'rejected').map((x) => x.reason), fim = erros.find((e) => e.expirou);
    if (fim || erros.length === r.length) throw fim || erros[0];
    const [dono, escritorio, cobranca, compras, listas, trocas, confere, vendedor, frota] = r.map((x) => (x.status === 'fulfilled' ? x.value : null)); // null = could not check
    const tem = { agenda: ler(PORTAL_KEY)?.user?.app_metadata?.agenda === true || escritorio, entregas: listas && listas.length > 0, compras: compras?.length || vendedor?.length ? true : compras && vendedor ? false : null, cobranca, painel: dono, trocas: trocas && trocas.length > 0, conferencia: confere, frota: frota && frota.length > 0 };
    const nomes = Object.keys(tem);
    return { pode: nomes.filter((m) => tem[m] === true), falhou: nomes.filter((m) => tem[m] === null) };
  };

  return {
    usuario: () => ler(PORTAL_KEY)?.user || null,
    modulos,
    async entrar(email, password) {
      const s = await senha(email, password), minha = () => ler(PORTAL_KEY)?.user?.id === s.user?.id;
      gravar(PORTAL_KEY, s);
      // One person per computer: another person's session must not stay open behind the new login.
      for (const k of Object.values(CHAVES)) { const o = ler(k); if (o && o.user?.id !== s.user?.id) { gravar(k, null); encerrar(o); } }
      let lista;
      try { lista = await modulos(); } catch (e) { if (minha()) gravar(PORTAL_KEY, null); encerrar(s); throw e; }
      // If one of these fails, that app just asks for its own login.
      await Promise.allSettled([...new Set(lista.pode.map((m) => CHAVES[m]).filter(Boolean))].map(async (k) => { const n = await senha(email, password); minha() ? gravar(k, n) : encerrar(n); }));
      if (!minha()) throw erro('Esta entrada foi encerrada em outra aba. Entre de novo.', { expirou: true });
      return lista;
    },
    async sair() { // storage is cleared before the first await
      const eu = ler(PORTAL_KEY)?.user?.id, fim = [];
      for (const k of [PORTAL_KEY, ...Object.values(CHAVES)]) { const s = ler(k); if (s && s.user?.id === eu) { fim.push(s); gravar(k, null); } }
      await Promise.all(fim.map(encerrar));
    },
  };
}

// The Agenda address is not in this public code. Whoever uses it pastes it once on that computer.
export const linkAgenda = (t) => String(t).trim().match(/^(https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|(?:a\/)?macros)(?:\/u\/\d+)?\/s\/[\w-]+\/exec)(?:[?#].*)?$/)?.[1] || '';
