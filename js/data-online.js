/* ═══════════════════════════════════════════════════════════════════
   Detetive Global — camada de dados ONLINE (Supabase) + offline-first
   -------------------------------------------------------------------
   Se window.DG_CONFIG tiver URL+chave e o SDK carregou, este arquivo
   SOBRESCREVE window.API / window.Auth com implementações que:
     • guardam a sessão do Supabase (joga offline depois do 1º login)
     • leem sempre de um estado em memória (espelhado no localStorage)
     • escrevem no estado + localStorage + Supabase; se offline, enfileiram
     • esvaziam a fila e re-sincronizam quando a conexão volta
   Também expõe window.OnlineTrades (mural + oferta direta + realtime).
   Sem config → não faz nada (o jogo fica 100% local, como antes).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  const C = window.DG_CONFIG || {};
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY || !window.supabase) {
    window.DG_ONLINE = false;
    return;
  }
  window.DG_ONLINE = true;

  // até a v29 o service worker guardava as leituras do banco e devolvia a cópia
  // velha na visita seguinte. O sw.js novo não faz isso, mas o antigo ainda
  // controla a página no primeiro acesso depois da atualização: apaga a cópia
  // antes de cada leitura.
  async function dropCachedRead(u, o) {
    if (!window.caches || (o && o.method && o.method !== 'GET')) return;
    try {
      for (const k of await caches.keys()) {
        if (k.startsWith('runtime-')) await (await caches.open(k)).delete(String(u), { ignoreVary: true });
      }
    } catch (e) {}
  }

  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    // nunca servir leitura do banco pelo cache do navegador — depois de uma
    // troca / abertura de pacote o estado tem que vir fresco na hora
    global: { fetch: async (u, o) => { await dropCachedRead(u, o); return fetch(u, { ...o, cache: 'no-store' }); } },
  });
  const EMAIL_DOMAIN = '@detetiveglobal.app';
  const emailFor = (u) => (u || '').trim().toLowerCase().replace(/\s+/g, '-') + EMAIL_DOMAIN;
  // o "dia" do jogo é local e vira às 6h; aqui a data é UTC. Dois dias de folga
  // garantem que a linha de hoje sempre venha (antes ela sumia das 21h às 6h e
  // as metas do dia zeravam, pagando os mesmos pacotes de novo)
  const dailySince = () => new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);

  // cliente sem sessão — pra convidado (sem conta) entrar numa sala de festa
  let _anon = null;
  const sbAnon = () => (_anon || (_anon = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })));

  let uid = null, uname = null, uavatar = '🌍', uIsAdmin = false, uMustChange = false;
  let online = navigator.onLine;
  let readyResolve;
  const ready = new Promise((r) => (readyResolve = r));

  // estado em memória (populado por pullAll ou pelo localStorage)
  const st = {
    progress: {}, stickers: [],
    packs: { count: 0, last_daily_at: null, streak_count: 0, streak_last: null },
    journey: 1, achievements: [], daily: {},
  };

  // ---------- localStorage mirror ----------
  const lkey = (k) => `dgo_${uid}_${k}`;
  function lget(k) { try { return JSON.parse(localStorage.getItem(lkey(k))); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(lkey(k), JSON.stringify(v)); } catch (e) {} }
  // tabelas cujo estado é confiável (veio do servidor ou de um espelho salvo).
  // Só elas são espelhadas: gravar o valor vazio de uma tabela que nunca
  // carregou faria o próximo acesso tratá-lo como progresso de verdade.
  const MIRROR_KEY = { country_progress: 'progress', stickers: 'stickers', packs: 'packs',
    journey: 'journey', achievements: 'achievements', daily_progress: 'daily' };
  const known = new Set();
  const allKnown = () => Object.keys(MIRROR_KEY).every((t) => known.has(t));
  function mirror() {
    for (const [t, k] of Object.entries(MIRROR_KEY)) if (known.has(t)) lset(k, st[k]);
  }
  function loadMirror() {
    st.progress = lget('progress') || {};
    st.stickers = lget('stickers') || [];
    st.packs = lget('packs') || { count: 0, last_daily_at: null, streak_count: 0, streak_last: null };
    st.journey = lget('journey') || 1;
    st.achievements = lget('achievements') || [];
    st.daily = lget('daily') || {};
    known.clear();
    for (const [t, k] of Object.entries(MIRROR_KEY)) if (lget(k) !== null) known.add(t);
  }

  // ---------- fila de sincronização ----------
  const qkey = () => `dgo_syncq_${uid}`;
  function qLoad() { try { return JSON.parse(localStorage.getItem(qkey())) || []; } catch (e) { return []; } }
  function qSave(a) { try { localStorage.setItem(qkey(), JSON.stringify(a)); return true; } catch (e) { return false; } }
  function pkStr(table, row) {
    if (table === 'country_progress') return row.user_id + '|' + row.code;
    if (table === 'stickers') return row.user_id + '|' + row.codigo;
    if (table === 'daily_progress') return row.user_id + '|' + row.day;
    if (table === 'achievements') return row.user_id + '|' + row.key;
    if (table === 'ranking') return row.user_id + '|' + row.mode + '|' + row.played_at;
    return row.user_id; // packs, journey
  }
  function enqueue(table, row) {
    const q = qLoad();
    const p = pkStr(table, row);
    const i = q.findIndex((x) => x.table === table && pkStr(x.table, x.row) === p);
    if (i >= 0) q[i] = { table, row }; else q.push({ table, row });
    return qSave(q);
  }
  // O Supabase tem uma janela de ~1s em que uma leitura (de outra conexão) ainda
  // vê o valor ANTIGO logo depois de uma escrita. Guardamos quais tabelas foram
  // escritas há pouco pra o pullAll não sobrescrever o estado local bom com um
  // retrato velho do servidor.
  const RECENT_WRITE_MS = 4000;
  const recentWrites = {};
  const wroteNow = (t) => { recentWrites[t] = Date.now(); };
  const wroteRecently = (t) => (Date.now() - (recentWrites[t] || 0)) < RECENT_WRITE_MS;

  let flushing = false;
  // um envio de cada vez: cada chamada entra no fim da mesma corrente
  let sending = Promise.resolve();
  function sendQueue() {
    sending = sending.then(drainQueue).catch((e) => console.warn('[sync]', e));
    return sending;
  }
  async function drainQueue() {
    const who = uid, refused = new Set();
    while (online && who && uid === who) {
      const item = qLoad().find((x) => !refused.has(JSON.stringify(x)));
      if (!item) return;
      const sent = JSON.stringify(item);
      const { error, status } = await sb.from(item.table).upsert(item.row);
      if (uid !== who) return;
      if (error) {
        console.warn('[sync]', item.table, error.message);
        if (!status || status >= 500) return; // sem rede/servidor fora: tenta depois
        refused.add(sent); // linha recusada fica na fila, mas não trava as outras
        continue;
      }
      wroteNow(item.table);
      // relê a fila: pode ter entrado coisa nova enquanto enviava
      const q = qLoad();
      const i = q.findIndex((x) => JSON.stringify(x) === sent);
      if (i >= 0) { q.splice(i, 1); qSave(q); }
    }
  }
  async function flush() {
    if (flushing || !online || !uid) return;
    flushing = true;
    try {
      await sendQueue();
      // tabela com linha ainda na fila não é adotada (canAdopt), as outras sim
      await new Promise((r) => setTimeout(r, 1200));
      await pullAll({ retry: true });
    } finally { flushing = false; }
  }

  // ---------- escrita (estado + mirror + fila) ----------
  // entra na fila ANTES de enviar e só sai quando o servidor confirma: se o app
  // for fechado no meio, o envio acontece no próximo acesso.
  async function put(table, ...rows) {
    rows.forEach((row) => { row.user_id = uid; });
    const notQueued = rows.filter((row) => !enqueue(table, row)); // armazenamento cheio
    mirror();
    wroteNow(table);
    if (!online) return;
    for (const row of notQueued) await sb.from(table).upsert(row);
    await sendQueue();
  }

  // ---------- pull inicial ----------
  const mapProg = (r) => ({
    acertos: r.acertos, erros: r.erros, streak: r.streak, ease: r.ease, mastery: r.mastery,
    lastSeen: r.last_seen_at ? Date.parse(r.last_seen_at) : undefined,
    nextReview: r.next_review_at ? Date.parse(r.next_review_at) : undefined,
    avgMs: r.avg_ms || undefined, hist: r.hist || [],
  });
  // a API devolve no máximo 1000 linhas por consulta e o álbum tem mais que
  // isso -- busca em páginas. Qualquer página com erro invalida a tabela toda.
  const PAGE = 500;
  async function selectAll(table, columns, orderBy) {
    const all = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await sb.from(table).select(columns).eq('user_id', uid)
        .order(orderBy).range(from, from + PAGE - 1);
      if (error) return { data: null, error };
      all.push(...data);
      if (data.length < PAGE) return { data: all, error: null };
    }
  }
  let repullTimer = null;
  async function pullAll(opt) {
    if (!online || !uid) return;
    const startedAt = Date.now(), who = uid;
    const adopted = new Set();
    let skipped = false;
    try {
      const [pr, stk, pk, jr, ac, dp] = await Promise.all([
        selectAll('country_progress', '*', 'code'),
        selectAll('stickers', '*', 'codigo'),
        sb.from('packs').select('*').eq('user_id', uid).maybeSingle(),
        sb.from('journey').select('*').eq('user_id', uid).maybeSingle(),
        selectAll('achievements', 'key', 'key'),
        sb.from('daily_progress').select('*').eq('user_id', uid).gte('day', dailySince()),
      ]);
      // só adota o retrato do servidor se a leitura deu certo (erro NÃO é o
      // mesmo que "vazio": tratar como vazio apagava o progresso), se não há
      // escrita esperando na fila e se não acabamos de escrever na tabela (a
      // leitura pode estar ~1s atrasada).
      if (uid !== who) return; // trocou de conta no meio
      const queued = new Set(qLoad().map((x) => x.table));
      const canAdopt = (table, res) => {
        if (res.error) console.warn('[pullAll]', table, res.error.message);
        // escrita feita depois que este download começou: o retrato já é velho
        const adopt = !res.error && !queued.has(table) && !wroteRecently(table)
          && (recentWrites[table] || 0) < startedAt;
        if (adopt) { known.add(table); adopted.add(table); } else skipped = true;
        return adopt;
      };
      if (canAdopt('country_progress', pr)) {
        st.progress = {};
        (pr.data || []).forEach((r) => { st.progress[r.code] = mapProg(r); });
      }
      if (canAdopt('stickers', stk)) {
        st.stickers = (stk.data || []).map((r) => ({ codigo: r.codigo, colada: r.colada, pilha: r.pilha || [] }));
      }
      if (canAdopt('packs', pk) && pk.data) {
        st.packs = { count: pk.data.count, last_daily_at: pk.data.last_daily_at,
          streak_count: pk.data.streak_count, streak_last: pk.data.streak_last };
      }
      if (canAdopt('journey', jr)) st.journey = jr.data ? jr.data.level : 1;
      if (canAdopt('achievements', ac)) st.achievements = (ac.data || []).map((r) => r.key);
      if (canAdopt('daily_progress', dp)) {
        st.daily = {};
        (dp.data || []).forEach((r) => {
          st.daily[r.day] = { day: r.day, acertos: r.acertos, masteredToday: r.mastered,
            modes: r.modes || {}, bonus: r.bonus || {} };
        });
      }
      mirror();
      // o jogo trabalha numa cópia própria (_cache): sem avisar, a próxima gravação
      // mandava essa cópia velha por cima do que acabou de chegar
      if (adopted.size && window.DG_onPull) { try { window.DG_onPull(adopted); } catch (e) { console.warn('[onPull]', e); } }
      if (skipped && opt && opt.retry) {
        clearTimeout(repullTimer);
        repullTimer = setTimeout(() => pullAll(), RECENT_WRITE_MS + 500);
      }
    } catch (e) { console.warn('[pullAll]', e); }
  }

  // ---------- sessão ----------
  async function adoptSession(session) {
    if (!session || !session.user) { uid = null; uname = null; uIsAdmin = false; uMustChange = false; return; }
    uid = session.user.id;
    uMustChange = !!(session.user.user_metadata && session.user.user_metadata.must_change);
    loadMirror();
    const fallbackName = (session.user.email || '').replace(EMAIL_DOMAIN, '');
    // profile (nome/avatar) — cria na 1ª vez (contas feitas no painel do Supabase)
    if (online) {
      // is_admin só existe depois de rodar supabase/admin.sql — cai pro select simples se faltar
      const readProfile = async () => {
        let q = await sb.from('profiles').select('username,avatar,is_admin').eq('id', uid).maybeSingle();
        if (q.error) q = await sb.from('profiles').select('username,avatar').eq('id', uid).maybeSingle();
        return q.data;
      };
      let data = await readProfile();
      if (!data) {
        await sb.rpc('bootstrap_profile', { p_username: fallbackName, p_avatar: '🌍' });
        data = await readProfile();
      }
      if (data) { uname = data.username; uavatar = data.avatar || '🌍'; uIsAdmin = data.is_admin === true; }
    }
    if (!uname) uname = fallbackName;
    try { localStorage.setItem('dgo_lastuser', JSON.stringify({ name: uname, avatar: uavatar })); } catch (e) {}
    // primeiro envia o que foi feito sem internet, só depois baixa
    if (online) await sendQueue();
    await pullAll();
    watchTrades();
  }

  // alguém topou uma oferta minha: as figurinhas mudaram no servidor
  let tradeWatch = null, tradeWatchUid = null;
  function watchTrades() {
    if (!online || !uid || tradeWatchUid === uid || !sb.channel) return;
    if (tradeWatch) { try { sb.removeChannel(tradeWatch); } catch (e) {} }
    tradeWatchUid = uid;
    tradeWatch = sb.channel('trade-watch-' + uid)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trades', filter: `from_user=eq.${uid}` }, async (ev) => {
        const row = ev.new || {};
        if (row.status !== 'aceita') return;
        await sendQueue();
        await pullStickers();
        if (window.DG_onTrade) window.DG_onTrade(row);
      })
      .subscribe();
  }
  // lê as figurinhas logo depois de uma troca. Com a fila vazia o servidor já
  // tem tudo que é nosso, então a proteção de "gravei há pouco" não se aplica
  async function pullStickers() {
    if (!qLoad().some((x) => x.table === 'stickers')) recentWrites.stickers = 0;
    await pullAll({ retry: true });
  }

  let leaving = false; // saiu pelo botão "Sair"
  sb.auth.getSession().then(async ({ data }) => {
    await adoptSession(data.session);
    readyResolve();
  });
  sb.auth.onAuthStateChange((_evt, session) => {
    if (session && session.user && session.user.id !== uid) adoptSession(session);
    if (!session) {
      const had = uid;
      uid = null; uname = null;
      // sessão caiu sozinha: sem avisar, a pessoa seguia jogando sem salvar nada
      if (had && !leaving && window.DG_onSignedOut) window.DG_onSignedOut();
    }
  });

  window.addEventListener('online', () => { online = true; watchTrades(); flush(); });
  window.addEventListener('offline', () => { online = false; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && online) flush(); });

  // ═══════════════ API ═══════════════
  const traduzErro = (m) => {
    m = (m || '').toLowerCase();
    if (m.includes('invalid login')) return 'Usuário ou senha incorretos.';
    if (m.includes('already registered') || m.includes('duplicate')) return 'Esse usuário já existe. Tente entrar.';
    if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'Criar conta está fechado. Peça uma conta pro dono do jogo.';
    if (m.includes('email not confirmed')) return 'Ligue "Confirm email = OFF" no Supabase e tente de novo.';
    if (m.includes('password')) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (m.includes('network') || m.includes('fetch') || m.includes('load failed')) return 'Sem internet. Verifique a conexão.';
    return 'Não deu certo. Tente de novo.';
  };

  window.API = {
    async getProfiles() { return []; },
    async createProfile() { return { error: 'indisponível' }; },
    async deleteProfile() {},

    async getProgress() { return JSON.parse(JSON.stringify(st.progress)); },
    async saveProgress(_name, data) {
      // upsert só o que mudou (data é uma cópia; st.progress é o canônico)
      const rows = [];
      for (const code of Object.keys(data || {})) {
        const a = data[code], b = st.progress[code];
        if (b && JSON.stringify(a) === JSON.stringify(b)) continue;
        st.progress[code] = JSON.parse(JSON.stringify(a));
        rows.push({
          code,
          acertos: a.acertos | 0, erros: a.erros | 0, streak: a.streak | 0,
          ease: a.ease || 2.3, mastery: a.mastery | 0,
          last_seen_at: a.lastSeen ? new Date(a.lastSeen).toISOString() : null,
          next_review_at: a.nextReview ? new Date(a.nextReview).toISOString() : null,
          avg_ms: a.avgMs || null, hist: a.hist || [],
        });
      }
      if (rows.length) await put('country_progress', ...rows);
    },

    async getStickers() { return JSON.parse(JSON.stringify(st.stickers)); },
    async saveStickers(_name, arr) {
      const byCode = {}; st.stickers.forEach((s) => (byCode[s.codigo] = s));
      st.stickers = JSON.parse(JSON.stringify(arr || []));
      const rows = [];
      for (const s of st.stickers) {
        const old = byCode[s.codigo];
        if (old && old.colada === s.colada && JSON.stringify(old.pilha) === JSON.stringify(s.pilha)) continue;
        rows.push({ codigo: s.codigo, colada: s.colada || null, pilha: s.pilha || [] });
      }
      if (rows.length) await put('stickers', ...rows);
    },

    async getPacks() { return { count: st.packs.count, last_daily_at: st.packs.last_daily_at }; },
    async savePacks(_name, count, last_daily_at) {
      st.packs.count = Number(count) || 0;
      if (last_daily_at) st.packs.last_daily_at = last_daily_at;
      await put('packs', { count: st.packs.count, last_daily_at: st.packs.last_daily_at,
        streak_count: st.packs.streak_count, streak_last: st.packs.streak_last });
    },

    async getStreak() { return { count: st.packs.streak_count || 0, last: st.packs.streak_last || null }; },
    async saveStreak(_name, s) {
      st.packs.streak_count = s.count | 0; st.packs.streak_last = s.last || null;
      await put('packs', { count: st.packs.count, last_daily_at: st.packs.last_daily_at,
        streak_count: st.packs.streak_count, streak_last: st.packs.streak_last });
    },

    async getJourney() { return { level: st.journey }; },
    async saveJourney(_name, level) {
      st.journey = Number(level) || 1;
      await put('journey', { level: st.journey });
    },

    async getDaily(_name, day) { return st.daily[day] || null; },
    async saveDaily(_name, day, obj) {
      st.daily[day] = { day, acertos: obj.acertos | 0, masteredToday: obj.masteredToday | 0,
        modes: obj.modes || {}, bonus: obj.bonus || {} };
      mirror();
      await put('daily_progress', {
        day, acertos: obj.acertos | 0, mastered: obj.masteredToday | 0,
        modes: obj.modes || {}, bonus: obj.bonus || {},
      });
    },

    // leituras síncronas do estado (pro código legado que não é async)
    _sync: {
      streak: () => ({ count: st.packs.streak_count || 0, last: st.packs.streak_last || null }),
      daily: (day) => st.daily[day] || null,
      ach: () => st.achievements.slice(),
      progress: () => JSON.parse(JSON.stringify(st.progress)),
      stickers: () => JSON.parse(JSON.stringify(st.stickers)),
      packs: () => st.packs.count,
      journey: () => st.journey,
    },

    async getAchievements() { return st.achievements.slice(); },
    async addAchievement(key) {
      if (st.achievements.includes(key)) return;
      st.achievements.push(key);
      await put('achievements', { key });
    },

    async getRanking() {
      // devolve linhas cruas (renderRanking faz dedup + período)
      if (!online) return (lget('ranking_cache') || []);
      // as 600 partidas mais recentes (hoje / 7 dias) + o recorde de cada
      // jogador por modo, que pode ser mais antigo que elas ("Sempre")
      const cols = 'username,avatar,score,mode,played_at';
      const [recent, best] = await Promise.all([
        sb.from('ranking').select(cols).order('played_at', { ascending: false }).limit(600),
        sb.from('ranking_best').select(cols).order('score', { ascending: false }).limit(1000),
      ]);
      if (recent.error && best.error) return (lget('ranking_cache') || []);
      const rows = [...(recent.data || []), ...(best.data || [])].map((r) => ({
        nome: r.username, avatar: r.avatar, score: r.score, mode: r.mode, played_at: r.played_at,
      }));
      lset('ranking_cache', rows);
      return rows;
    },
    async addRanking(_nome, score, mode) {
      const row = { user_id: uid, username: uname, avatar: uavatar, score: Number(score) || 0, mode, played_at: new Date().toISOString() };
      if (online) { const { error } = await sb.from('ranking').insert(row); if (error) enqueue('ranking', row); }
      else enqueue('ranking', row);
    },
  };

  // ═══════════════ Auth ═══════════════
  window.Auth = {
    onReady: () => ready,
    isOnline: () => online,
    // o progresso deste usuário está carregado? (tenta baixar de novo se não)
    async ensureLoaded() {
      if (uid && !allKnown()) await pullAll();
      return !!uid && allKnown();
    },
    // envia o que falta e baixa o que mudou
    async refresh() { if (online && uid) { await sendQueue(); await pullAll(); } },
    currentName: () => uname,
    currentUid: () => uid,

    list() {
      try { const l = JSON.parse(localStorage.getItem('dgo_lastuser')); return l ? [l] : []; }
      catch (e) { return []; }
    },
    avatarOf(name) { return name && name === uname ? uavatar : '🌍'; },
    removeAccount() { try { localStorage.removeItem('dgo_lastuser'); } catch (e) {} },

    async signup(name, password, avatar) {
      name = (name || '').trim();
      if (name.length < 2 || name.length > 16) return { error: 'O usuário precisa ter de 2 a 16 caracteres.' };
      if (!/^[\p{L}\p{N} _.\-]+$/u.test(name)) return { error: 'Use letras, números, espaço, ponto ou hífen.' };
      if ((password || '').length < 6) return { error: 'A senha precisa ter pelo menos 6 caracteres.' };
      if (!online) return { error: 'Você precisa de internet pra criar a conta.' };
      const { data, error } = await sb.auth.signUp({ email: emailFor(name), password });
      if (error) return { error: traduzErro(error.message) };
      // pode não vir sessão se "confirm email" estiver ligado — tenta logar
      if (!data.session) {
        const r = await sb.auth.signInWithPassword({ email: emailFor(name), password });
        if (r.error) return { error: 'Conta criada. Desligue "Confirm email" no Supabase e entre.' };
      }
      const { error: e2 } = await sb.rpc('bootstrap_profile', { p_username: name, p_avatar: avatar || '🌍' });
      if (e2 && /duplicate|unique/i.test(e2.message)) { await sb.auth.signOut(); return { error: 'Esse usuário já existe.' }; }
      uavatar = avatar || '🌍';
      await adoptSession((await sb.auth.getSession()).data.session);
      return { name: uname, avatar: uavatar };
    },

    async login(name, password) {
      name = (name || '').trim();
      if (!online) return { error: 'Sem internet — não dá pra entrar agora.' };
      const { error } = await sb.auth.signInWithPassword({ email: emailFor(name), password });
      if (error) return { error: traduzErro(error.message) };
      await adoptSession((await sb.auth.getSession()).data.session);
      return { name: uname, avatar: uavatar, mustChange: uMustChange };
    },

    async logout() {
      // 'local': sai só deste aparelho. O padrão derrubava a conta em todos, e o
      // outro aparelho continuava jogando sem salvar
      leaving = true;
      try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
      leaving = false;
      uid = null; uname = null; uIsAdmin = false; uMustChange = false;
    },

    // ---- troca de senha obrigatória no 1º acesso ----
    needsPasswordChange: () => uMustChange,
    async changeMyPassword(newPw) {
      if (!online) return { error: 'Precisa de internet.' };
      if ((newPw || '').length < 6) return { error: 'A senha precisa ter pelo menos 6 caracteres.' };
      const { error } = await sb.auth.updateUser({ password: newPw, data: { must_change: false } });
      if (error) return { error: traduzErro(error.message) };
      uMustChange = false;
      return { ok: true };
    },

    // ---- painel do dono (chama a Netlify Function) ----
    isAdmin: () => uIsAdmin,
    admin: {
      async _call(action, extra) {
        if (!online) return { error: 'Precisa de internet.' };
        const { data: s } = await sb.auth.getSession();
        const token = s && s.session && s.session.access_token;
        if (!token) return { error: 'Sessão expirada — entre de novo.' };
        let r;
        try {
          r = await fetch('/.netlify/functions/admin', {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify(Object.assign({ action }, extra || {})),
          });
        } catch (e) { return { error: 'Servidor de contas fora do ar.' }; }
        let j = {};
        try { j = await r.json(); } catch (e) {}
        if (!r.ok) return { error: j.error || ('erro ' + r.status) };
        return j;
      },
      list() { return this._call('list'); },
      create(username, password) { return this._call('create', { username, password }); },
      reset(userId, password) { return this._call('reset', { userId, password }); },
    },
  };

  // ═══════════════ OnlineTrades (mural + direto + realtime) ═══════════════
  window.OnlineTrades = {
    available: true,
    myName: () => uname,
    async findUser(name) {
      if (!online) return null;
      const { data } = await sb.from('profiles').select('id,username,avatar')
        .eq('username_lower', (name || '').trim().toLowerCase()).maybeSingle();
      return data || null;
    },
    async mural() {
      if (!online) return [];
      const { data } = await sb.from('trades').select('*')
        .eq('kind', 'mural').eq('status', 'aberta').neq('from_user', uid)
        .order('created_at', { ascending: false }).limit(60);
      return data || [];
    },
    async mine() {
      if (!online) return [];
      const { data } = await sb.from('trades').select('*')
        .or(`from_user.eq.${uid},to_user.eq.${uid}`)
        .order('created_at', { ascending: false }).limit(60);
      return data || [];
    },
    // offer/request = [{codigo, rarity}]
    async create(kind, toUser, offer, request) {
      if (!online) return { error: 'Sem internet.' };
      const row = {
        kind, from_user: uid, from_username: uname,
        to_user: kind === 'direto' ? (toUser && toUser.id) : null,
        to_username: kind === 'direto' ? (toUser && toUser.username) : null,
        offer, request,
      };
      const { data, error } = await sb.from('trades').insert(row).select().single();
      return error ? { error: error.message } : { ok: true, trade: data };
    },
    async accept(id, fulfill) {
      // o servidor precisa ter meu álbum em dia antes de mexer nele
      await sendQueue();
      if (!online || qLoad().some((x) => x.table === 'stickers')) {
        return { error: 'Seu álbum ainda está sendo salvo. Confira a internet e tente de novo.' };
      }
      const { data, error } = await sb.rpc('accept_trade', { p_trade: id, p_fulfill: fulfill || [] });
      if (error) return { error: error.message }; if (data && data.error) return data;
      // a leitura logo após o RPC às vezes ainda vê o estado antigo (lag do
      // pooler/edge) — re-puxa algumas vezes até a troca aparecer resolvida
      for (let i = 0; i < 4; i++) {
        await new Promise((r) => setTimeout(r, i ? 500 : 250));
        const done = await sb.from('trades').select('status').eq('id', id).maybeSingle();
        if (done.data && done.data.status !== 'aberta') break;
      }
      await pullStickers();
      return { ok: true };
    },
    async cancel(id) { const { data } = await sb.rpc('cancel_trade', { p_trade: id }); return data || {}; },
    async reject(id) { const { data } = await sb.rpc('reject_trade', { p_trade: id }); return data || {}; },
    subscribe(cb) {
      if (!online) return () => {};
      const ch = sb.channel('trades-' + uid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trades', filter: `to_user=eq.${uid}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trades', filter: `from_user=eq.${uid}` }, cb)
        .subscribe();
      return () => { try { sb.removeChannel(ch); } catch (e) {} };
    },
  };

  // ═══════════════ OnlineDuels (desafio assíncrono entre amigos) ═══════════════
  window.OnlineDuels = {
    available: true,
    myUid: () => uid,
    async findUser(name) {
      if (!online) return null;
      const { data } = await sb.from('profiles').select('id,username,avatar')
        .eq('username_lower', (name || '').trim().toLowerCase()).maybeSingle();
      return data || null;
    },
    // toUser = {id, username} ou null (mural). questions = [{code, opts:[...]}]
    async create(mode, difficulty, questions, toUser) {
      if (!online) return { error: 'Precisa de internet pra criar um desafio.' };
      const row = {
        kind: 'async', mode, difficulty: difficulty || 1, questions,
        from_user: uid, from_username: uname,
        to_user: (toUser && toUser.id) || null,
        to_username: (toUser && toUser.username) || null,
      };
      const { data, error } = await sb.from('duels').insert(row).select().single();
      return error ? { error: error.message } : { ok: true, duel: data };
    },
    async mine() {
      if (!online) return [];
      const { data } = await sb.from('duels').select('*')
        .or(`from_user.eq.${uid},to_user.eq.${uid}`)
        .order('created_at', { ascending: false }).limit(50);
      return data || [];
    },
    async mural() {
      if (!online) return [];
      const { data } = await sb.from('duels').select('*')
        .is('to_user', null).eq('status', 'aberto').neq('from_user', uid)
        .order('created_at', { ascending: false }).limit(40);
      return data || [];
    },
    async get(id) {
      if (!online) return null;
      const { data } = await sb.from('duels').select('*').eq('id', id).maybeSingle();
      return data || null;
    },
    async submitScore(id, score) {
      if (!online) return { error: 'Sem internet — joga de novo quando voltar.' };
      const { data, error } = await sb.rpc('submit_duel_score', { p_duel: id, p_score: score | 0 });
      if (error) return { error: error.message };
      return data || { ok: true };
    },
    async cancel(id) { const { data } = await sb.rpc('cancel_duel', { p_duel: id }); return data || {}; },
    subscribe(cb) {
      if (!online) return () => {};
      const ch = sb.channel('duels-' + uid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'duels', filter: `to_user=eq.${uid}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'duels', filter: `from_user=eq.${uid}` }, cb)
        .subscribe();
      return () => { try { sb.removeChannel(ch); } catch (e) {} };
    },

    // ─────────────── DUELO AO VIVO ───────────────
    myName: () => uname,
    myAvatar: () => uavatar,
    async createLive(mode, difficulty, questions, invited) {
      if (!online) return { error: 'Precisa de internet.' };
      const row = {
        mode, difficulty: difficulty || 1, questions,
        host_user: uid, host_name: uname, host_avatar: uavatar,
        invited_user: (invited && invited.id) || null,
      };
      const { data, error } = await sb.from('live_duels').insert(row).select().single();
      if (error) {
        if (/live_duels/.test(error.message)) return { error: 'O modo ao vivo ainda não foi ativado no servidor.' };
        return { error: error.message };
      }
      return { ok: true, duel: data };
    },
    async getLive(id) {
      if (!online) return null;
      const { data } = await sb.from('live_duels').select('*').eq('id', id).maybeSingle();
      return data || null;
    },
    async myLive() {
      if (!online) return [];
      const { data } = await sb.from('live_duels').select('*')
        .or(`host_user.eq.${uid},guest_user.eq.${uid},invited_user.eq.${uid}`)
        .in('status', ['aguardando', 'pronto', 'jogando'])
        .order('created_at', { ascending: false }).limit(20);
      return data || [];
    },
    async liveLobby() {
      if (!online) return [];
      const { data } = await sb.from('live_duels').select('*')
        .eq('status', 'aguardando').is('guest_user', null).is('invited_user', null)
        .neq('host_user', uid).order('created_at', { ascending: false }).limit(20);
      return data || [];
    },
    async joinLive(id)   { const { data, error } = await sb.rpc('join_live_duel',  { p_id: id });          return error ? { error: error.message } : (data || {}); },
    async startLive(id)  { const { data, error } = await sb.rpc('start_live_duel', { p_id: id });          return error ? { error: error.message } : (data || {}); },
    async finishLive(id, score) { const { data, error } = await sb.rpc('finish_live_duel', { p_id: id, p_score: score | 0 }); return error ? { error: error.message } : (data || {}); },
    async forfeitLive(id) { const { data, error } = await sb.rpc('forfeit_live_duel', { p_id: id });        return error ? { error: error.message } : (data || {}); },
    async cancelLive(id)  { const { data } = await sb.rpc('cancel_live_duel', { p_id: id });                return data || {}; },

    // avisa quando alguém te convida / entra / termina um duelo ao vivo
    subscribeLive(cb) {
      if (!online) return () => {};
      const ch = sb.channel('live-notif-' + uid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'live_duels', filter: `invited_user=eq.${uid}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'live_duels', filter: `host_user=eq.${uid}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'live_duels', filter: `guest_user=eq.${uid}` }, cb)
        .subscribe();
      return () => { try { sb.removeChannel(ch); } catch (e) {} };
    },

    // sala de tempo real de UM duelo: presença (quem está conectado) + broadcast
    liveRoom(id, handlers) {
      handlers = handlers || {};
      if (!online) return { send() {}, leave() {}, present: () => [] };
      const ch = sb.channel('live-duel-' + id, { config: { presence: { key: uid } } });
      ch.on('presence', { event: 'sync' }, () => {
        const keys = Object.keys(ch.presenceState() || {});
        handlers.onPresence && handlers.onPresence(keys);
      });
      ch.on('presence', { event: 'leave' }, ({ leftPresences }) => {
        handlers.onLeave && handlers.onLeave((leftPresences || []).map((p) => p.user || p.key));
      });
      ['ready', 'go', 'progress', 'done', 'rematch'].forEach((ev) => {
        ch.on('broadcast', { event: ev }, ({ payload }) => {
          handlers.onMsg && handlers.onMsg(ev, payload || {});
        });
      });
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try { await ch.track({ user: uid, name: uname, avatar: uavatar }); } catch (e) {}
          handlers.onReady && handlers.onReady();
        }
      });
      return {
        send: (event, payload) => { try { ch.send({ type: 'broadcast', event, payload: payload || {} }); } catch (e) {} },
        present: () => Object.keys(ch.presenceState() || {}),
        leave: () => { try { sb.removeChannel(ch); } catch (e) {} },
      };
    },
  };

  // ═══════════════ OnlineParty (sala "Conhecimento é Poder": telão + celulares) ═══════════════
  const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I,O,0,1
  const randCode = () => Array.from({ length: 4 }, () => CODE_ALPHA[Math.floor(Math.random() * CODE_ALPHA.length)]).join('');

  window.OnlineParty = {
    available: true,
    // id do participante: uid se logado, senão um id de convidado estável na aba
    myPid() {
      if (uid) return uid;
      let g = null;
      try { g = sessionStorage.getItem('dg_guestpid'); } catch (e) {}
      if (!g) { g = 'g-' + Math.random().toString(36).slice(2, 9); try { sessionStorage.setItem('dg_guestpid', g); } catch (e) {} }
      return g;
    },
    myName: () => uname,
    myAvatar: () => uavatar,
    isLogged: () => !!uid,

    async createRoom(config) {
      if (!online || !uid) return { error: 'Precisa estar logado pra criar a sala.' };
      for (let i = 0; i < 6; i++) {
        const code = randCode();
        const { data, error } = await sb.from('party_rooms')
          .insert({ code, host_user: uid, host_name: uname, config: config || {} })
          .select().single();
        if (!error) return { ok: true, code, id: data.id };
        if (/party_rooms/.test(error.message)) return { error: 'A sala em grupo ainda não foi ativada no servidor.' };
        if (!/duplicate|unique/i.test(error.message)) return { error: error.message };
      }
      return { error: 'Não deu pra criar a sala. Tenta de novo.' };
    },
    async findRoom(code) {
      code = (code || '').trim().toUpperCase();
      if (!code) return null;
      const cli = sbAnon();
      const { data } = await cli.from('party_rooms').select('id,code,host_name,status,config')
        .eq('code', code).neq('status', 'closed').maybeSingle();
      return data || null;
    },
    async setRoomStatus(id, status, results) {
      if (!online || !uid) return;
      const patch = { status };
      if (results !== undefined) patch.results = results;
      try { await sb.from('party_rooms').update(patch).eq('id', id); } catch (e) {}
    },

    // canal de tempo real da sala. handlers: onPresence(list) / onLeave(pids) / onMsg(ev,payload)
    // events broadcast: lobby, config, start, question, tick, lock, reveal, sabotage-open,
    //                   sabotage-cast, sabotage-hit, scoreboard, gameover, answer, bye
    joinChannel(code, me, handlers) {
      code = (code || '').trim().toUpperCase();
      handlers = handlers || {};
      const cli = uid ? sb : sbAnon();
      // jogador ganha um id por aba: com a mesma conta no telão e no celular os
      // dois tinham o mesmo id, e o celular nunca aparecia na sala
      let pid = this.myPid();
      if (me.role === 'player' && uid) {
        let t = null;
        try { t = sessionStorage.getItem('dg_tab'); } catch (e) {}
        if (!t) { t = Math.random().toString(36).slice(2, 7); try { sessionStorage.setItem('dg_tab', t); } catch (e) {} }
        pid += '-' + t;
      }
      const ch = cli.channel('party-' + code, {
        config: { presence: { key: pid }, broadcast: { self: false } },
      });
      ch.on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState() || {};
        const list = Object.keys(st).map((k) => {
          const p = (st[k] && st[k][0]) || {};
          return { pid: k, name: p.name, avatar: p.avatar, role: p.role };
        });
        handlers.onPresence && handlers.onPresence(list);
      });
      ch.on('presence', { event: 'leave' }, ({ leftPresences }) => {
        handlers.onLeave && handlers.onLeave((leftPresences || []).map((p) => p.presence_ref ? p.key : (p.key || p.pid)));
      });
      const EVENTS = ['lobby', 'config', 'start', 'question', 'tick', 'lock', 'reveal',
        'sabotage-open', 'sabotage-cast', 'sabotage-hit', 'scoreboard', 'gameover', 'answer', 'bye'];
      EVENTS.forEach((ev) => ch.on('broadcast', { event: ev }, ({ payload }) => {
        handlers.onMsg && handlers.onMsg(ev, payload || {});
      }));
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try { await ch.track({ name: me.name, avatar: me.avatar, role: me.role, pid }); } catch (e) {}
          handlers.onReady && handlers.onReady();
        }
      });
      return {
        pid,
        send: (event, payload) => { try { ch.send({ type: 'broadcast', event, payload: payload || {} }); } catch (e) {} },
        present: () => {
          const st = ch.presenceState() || {};
          return Object.keys(st).map((k) => ({ pid: k, ...((st[k] && st[k][0]) || {}) }));
        },
        leave: () => { try { cli.removeChannel(ch); } catch (e) {} },
      };
    },
  };
})();
