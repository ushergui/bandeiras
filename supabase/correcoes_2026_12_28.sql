-- ===========================================================================
--  Correções da revisão de 28/12/2026. Rode UMA vez no SQL Editor (pode repetir).
--  Não apaga nem altera progresso, figurinhas, pacotes ou contas.
--  Só troca funções e um gatilho.
-- ===========================================================================

begin;  -- se algo der erro, nada muda

-- 1) ninguém vira dono do jogo sozinho: a trava só valia ao ALTERAR o perfil,
--    não ao CRIAR
create or replace function public.block_self_admin()
returns trigger language plpgsql as $$
begin
  -- SQL Editor (sem login) e service_role passam livres
  if auth.uid() is not null and coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.is_admin := false;
    elsif new.is_admin is distinct from old.is_admin then
      new.is_admin := old.is_admin;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists t_profiles_no_self_admin on public.profiles;
create trigger t_profiles_no_self_admin
  before insert or update on public.profiles
  for each row execute function public.block_self_admin();

-- 2) troca: se a figurinha acabou no meio do caminho (duas ofertas com a mesma
--    cópia aceitas juntas), desfaz tudo em vez de criar uma figurinha "vazia"
create or replace function public.accept_trade(p_trade uuid, p_fulfill jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  tr        public.trades;
  me        uuid := auth.uid();
  partner   uuid;
  item      jsonb;
  cod       text;
  s_rec     public.stickers;
  give_rar  text;
  req_codes text[] := '{}';
  wild_i    int := 0;
begin
  if me is null then return jsonb_build_object('error','Entre na sua conta.'); end if;
  select * into tr from public.trades where id = p_trade for update;
  if not found then return jsonb_build_object('error','Troca não existe mais.'); end if;
  if tr.status <> 'aberta' then return jsonb_build_object('error','Essa troca já foi resolvida.'); end if;

  if tr.kind = 'direto' then
    if tr.to_user is distinct from me then return jsonb_build_object('error','Essa oferta não é pra você.'); end if;
  else
    if tr.from_user = me then return jsonb_build_object('error','Você não pode aceitar a própria oferta.'); end if;
  end if;
  partner := tr.from_user;

  -- resolve o request: item com codigo usa ele; curinga puxa do p_fulfill
  for item in select * from jsonb_array_elements(tr.request) loop
    if (item->>'codigo') is not null then
      req_codes := req_codes || (item->>'codigo');
    else
      cod := (p_fulfill -> wild_i) ->> 'codigo';
      wild_i := wild_i + 1;
      if cod is null then return jsonb_build_object('error','Faltou escolher a figurinha da troca.'); end if;
      req_codes := req_codes || cod;
    end if;
  end loop;

  begin  -- tudo ou nada
    -- move `offer`: partner -> me  (dá a cópia mais fraca de cada codigo)
    for item in select * from jsonb_array_elements(tr.offer) loop
      cod := item->>'codigo';
      select * into s_rec from public.stickers where user_id = partner and codigo = cod for update;
      give_rar := public._pilha_weakest(s_rec.pilha);
      if give_rar is null then
        raise exception 'Quem ofertou já não tem uma das figurinhas.' using errcode = 'DG001';
      end if;
      update public.stickers set pilha = public._pilha_remove_one(pilha, give_rar)
        where user_id = partner and codigo = cod;
      insert into public.stickers (user_id, codigo, pilha) values (me, cod, jsonb_build_array(give_rar))
      on conflict (user_id, codigo) do update set pilha = public.stickers.pilha || jsonb_build_array(give_rar);
    end loop;

    -- move os req_codes: me -> partner
    foreach cod in array req_codes loop
      select * into s_rec from public.stickers where user_id = me and codigo = cod for update;
      give_rar := public._pilha_weakest(s_rec.pilha);
      if give_rar is null then
        raise exception 'Você não tem essa figurinha repetida pra dar.' using errcode = 'DG001';
      end if;
      update public.stickers set pilha = public._pilha_remove_one(pilha, give_rar)
        where user_id = me and codigo = cod;
      insert into public.stickers (user_id, codigo, pilha) values (partner, cod, jsonb_build_array(give_rar))
      on conflict (user_id, codigo) do update set pilha = public.stickers.pilha || jsonb_build_array(give_rar);
    end loop;
  exception when sqlstate 'DG001' then
    return jsonb_build_object('error', sqlerrm);
  end;

  update public.trades set status = 'aceita', to_user = me,
    to_username = (select username from public.profiles where id = me),
    resolved_at = now()
  where id = p_trade;

  return jsonb_build_object('ok', true);
end $$;

-- 3) duelo ao vivo: só quem está no duelo pode encerrar, e quem já terminou a
--    parte dele não perde por sair da tela
create or replace function public.forfeit_live_duel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.live_duels; me uuid := auth.uid();
begin
  select * into d from public.live_duels where id = p_id for update;
  if not found then return jsonb_build_object('error','Duelo não existe.'); end if;
  if me is null or (me is distinct from d.host_user and me is distinct from d.guest_user) then
    return jsonb_build_object('error','Esse duelo não é seu.');
  end if;
  if d.status = 'terminado' then
    return jsonb_build_object('ok', true, 'winner', d.winner);
  end if;
  if d.status <> 'jogando' then return jsonb_build_object('error','Esse duelo não começou.'); end if;
  if (me = d.host_user and d.guest_done) or (me = d.guest_user and d.host_done) then
    return jsonb_build_object('ok', true, 'opp_done', true);
  end if;
  update public.live_duels
     set status = 'terminado', resolved_at = now(), winner = me,
         host_done = true, guest_done = true
   where id = p_id;
  return jsonb_build_object('ok', true, 'winner', me, 'wo', true);
end $$;

create or replace function public.start_live_duel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.live_duels; me uuid := auth.uid();
begin
  select * into d from public.live_duels where id = p_id for update;
  if not found then return jsonb_build_object('error','Duelo não existe.'); end if;
  if d.host_user is distinct from me then return jsonb_build_object('error','Só o anfitrião começa.'); end if;
  if d.guest_user is null then return jsonb_build_object('error','Ninguém entrou ainda.'); end if;
  if d.status not in ('aguardando','pronto') then
    return jsonb_build_object('ok', true, 'started_at', d.started_at, 'already', true);
  end if;
  update public.live_duels set status = 'jogando', started_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'started_at', now());
end $$;

commit;

-- 4) conferência: quem é dono do jogo hoje? (deve aparecer só você)
select username, is_admin from public.profiles where is_admin;
