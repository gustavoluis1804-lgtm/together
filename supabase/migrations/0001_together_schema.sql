-- ═══════════════════════════════════════════════════════════════════
-- Together — schema inicial completo
-- Postgres + Auth + RLS + Storage + Realtime
--
-- Modelo de segurança:
--  • Cada casal é um "espaço" (couples) com no máximo 2 integrantes.
--  • TODAS as tabelas de conteúdo têm couple_id e RLS ativa: um
--    usuário só lê/escreve linhas dos espaços dos quais é membro
--    (funções SECURITY DEFINER evitam recursão entre políticas).
--  • Modo Surpresa: surprise_details só é legível pelo criador, ou
--    por qualquer membro do casal APÓS reveal_at. Antes disso, a
--    linha simplesmente não é retornada ao parceiro.
--  • Valores monetários em centavos inteiros (budget_cents etc.).
-- ═══════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ───────────────────────── Helpers de updated_at ─────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ───────────────────────── Perfis (auth.users) ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  avatar_url text,
  couple_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────────────────── Espaços (casais) ─────────────────────────
create table public.couples (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add constraint profiles_couple_fk
  foreign key (couple_id) references public.couples (id) on delete set null;

create table public.couple_members (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (couple_id, user_id)
);

-- Limite duro de 2 integrantes por espaço
create or replace function public.enforce_couple_member_limit()
returns trigger language plpgsql as $$
declare
  n int;
begin
  select count(*) into n from public.couple_members where couple_id = new.couple_id;
  if n >= 2 then
    raise exception 'Este espaço já possui dois integrantes.';
  end if;
  return new;
end $$;

create trigger trg_couple_member_limit
  before insert on public.couple_members
  for each row execute function public.enforce_couple_member_limit();

create index idx_couple_members_user on public.couple_members (user_id);
create index idx_profiles_couple on public.profiles (couple_id);

-- ───────────────────────── Convites ─────────────────────────
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  code text not null unique,
  email text,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'expired', 'revoked')),
  expires_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index idx_invitations_couple on public.invitations (couple_id);

-- ───────────────────────── Eventos / calendário ─────────────────────────
create table public.events (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'outro'
    check (category in ('viagem','passeio','encontro','aniversario','data_especial','surpresa','outro')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  lat double precision,
  lng double precision,
  color text not null default '#3985F5',
  status text not null default 'planned'
    check (status in ('planned','confirmed','done','cancelled')),
  recurrence text not null default 'none'
    check (recurrence in ('none','weekly','monthly','yearly')),
  recurrence_until timestamptz,
  reminder_minutes int not null default 60 check (reminder_minutes >= 0),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index idx_events_couple_starts on public.events (couple_id, starts_at);

-- ───────────────────────── Viagens e passeios ─────────────────────────
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  name text not null,
  description text,
  destination text,
  lat double precision,
  lng double precision,
  starts_at date,
  ends_at date,
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  cover_url text,
  status text not null default 'planned'
    check (status in ('planned','active','done','cancelled')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index idx_trips_couple on public.trips (couple_id, starts_at);

create table public.outings (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete set null,
  name text not null,
  description text,
  notes text,
  address text,
  lat double precision,
  lng double precision,
  starts_at timestamptz,
  ends_at timestamptz,
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  cover_url text,
  transport text,
  lodging text,
  status text not null default 'planned'
    check (status in ('planned','active','done','cancelled')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index idx_outings_couple_starts on public.outings (couple_id, starts_at);
create index idx_outings_trip on public.outings (trip_id);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  outing_id uuid not null references public.outings (id) on delete cascade,
  title text not null,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  location text,
  lat double precision,
  lng double precision,
  category text not null default 'Atração',
  estimated_cost_cents bigint not null default 0 check (estimated_cost_cents >= 0),
  done boolean not null default false,
  sort_order int not null default 0,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index idx_activities_outing on public.activities (outing_id, starts_at);

-- ───────────────────────── Financeiro ─────────────────────────
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  outing_id uuid references public.outings (id) on delete set null,
  trip_id uuid references public.trips (id) on delete set null,
  description text not null,
  category text not null default 'Outros',
  amount_cents bigint not null check (amount_cents > 0),
  paid_by uuid not null references public.profiles (id) on delete restrict,
  paid_at date not null default current_date,
  status text not null default 'paid' check (status in ('paid','pending')),
  split_mode text not null default 'equal' check (split_mode in ('equal','custom','payer')),
  receipt_url text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_expenses_couple_date on public.expenses (couple_id, paid_at desc);
create index idx_expenses_outing on public.expenses (outing_id);
create index idx_expenses_trip on public.expenses (trip_id);

create table public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  expense_id uuid not null references public.expenses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  share_cents bigint not null check (share_cents >= 0),
  created_at timestamptz not null default now(),
  unique (expense_id, user_id)
);
create index idx_splits_expense on public.expense_splits (expense_id);

create table public.expense_attachments (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  expense_id uuid not null references public.expenses (id) on delete cascade,
  file_url text not null,
  file_name text,
  created_at timestamptz not null default now()
);
create index idx_attachments_expense on public.expense_attachments (expense_id);

-- ───────────────────────── Destinos salvos ─────────────────────────
create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  name text not null,
  category text not null default 'outro'
    check (category in ('restaurante','atracao','hospedagem','transporte','outro')),
  address text,
  lat double precision,
  lng double precision,
  notes text,
  favorite boolean not null default false,
  url text,
  created_at timestamptz not null default now()
);
create index idx_places_couple on public.saved_places (couple_id, favorite desc);

-- ───────────────────────── Lista de desejos ─────────────────────────
create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  name text not null,
  description text,
  photo_url text,
  location text,
  category text not null default 'Experiência',
  priority text not null default 'media' check (priority in ('alta','media','baixa')),
  estimated_cost_cents bigint not null default 0 check (estimated_cost_cents >= 0),
  url text,
  status text not null default 'wish' check (status in ('wish','planned','done')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index idx_wishlists_couple on public.wishlists (couple_id, status);

-- ───────────────────────── Datas especiais ─────────────────────────
create table public.special_dates (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  name text not null,
  date date not null,
  yearly boolean not null default true,
  notes text,
  reminder_days int not null default 1 check (reminder_days >= 0),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index idx_special_dates_couple on public.special_dates (couple_id, date);

-- ───────────────────────── Memórias ─────────────────────────
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  outing_id uuid references public.outings (id) on delete set null,
  trip_id uuid references public.trips (id) on delete set null,
  photo_url text not null,
  caption text,
  taken_at date,
  location text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index idx_memories_couple_date on public.memories (couple_id, taken_at desc);

create table public.memory_comments (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  memory_id uuid not null references public.memories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index idx_comments_memory on public.memory_comments (memory_id, created_at);

-- ───────────────────────── Notificações ─────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null default 'info',
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_notifications_user_unread on public.notifications (user_id, is_read, created_at desc);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  push_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  event_reminders boolean not null default true,
  expense_alerts boolean not null default true,
  special_dates boolean not null default true,
  surprises boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null,
  keys jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

-- ───────────────────────── Modo Surpresa ─────────────────────────
create table public.surprises (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  created_by uuid not null references public.profiles (id) on delete cascade,
  visible_title text not null,
  visible_message text,
  reveal_at timestamptz not null,
  happens_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_surprises_couple on public.surprises (couple_id, reveal_at);

-- ATENÇÃO: detalhes protegidos. Ver política RLS abaixo.
create table public.surprise_details (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  surprise_id uuid not null references public.surprises (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  hidden_title text not null,
  hidden_description text,
  location text,
  notes text,
  created_at timestamptz not null default now(),
  unique (surprise_id)
);

-- ───────────────────────── Checklists ─────────────────────────
create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  outing_id uuid references public.outings (id) on delete cascade,
  title text not null,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  checklist_id uuid references public.checklists (id) on delete cascade,
  outing_id uuid references public.outings (id) on delete cascade,
  label text not null,
  done boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index idx_checklist_items_outing on public.checklist_items (outing_id, sort_order);

-- ───────────────────────── Exclusão de conta (LGPD) ─────────────────────────
create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','done','rejected')),
  created_at timestamptz not null default now()
);

-- Triggers de updated_at
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trg_couples_updated before update on public.couples
  for each row execute function public.set_updated_at();
create trigger trg_events_updated before update on public.events
  for each row execute function public.set_updated_at();
create trigger trg_trips_updated before update on public.trips
  for each row execute function public.set_updated_at();
create trigger trg_outings_updated before update on public.outings
  for each row execute function public.set_updated_at();
create trigger trg_expenses_updated before update on public.expenses
  for each row execute function public.set_updated_at();

-- ───────────────────────── Funções de apoio (SECURITY DEFINER) ─────────────────────────
create or replace function public.is_couple_member(p_couple_id uuid, p_user_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.couple_members
    where couple_id = p_couple_id and user_id = p_user_id
  )
$$;

create or replace function public.my_couple_ids()
returns setof uuid language sql security definer set search_path = public stable as $$
  select couple_id from public.couple_members where user_id = auth.uid()
$$;

create or replace function public.my_couple_id()
returns uuid language sql security definer set search_path = public stable as $$
  select couple_id from public.profiles where id = auth.uid()
$$;

-- Perfil automático ao cadastrar no Auth
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Aceitar convite (valida código, expiração, limite de 2 e troca de espaço)
drop function if exists public.accept_invitation(text);
create or replace function public.accept_invitation(invite_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv public.invitations;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'É preciso estar autenticado.'; end if;
  if exists (select 1 from public.profiles where id = uid and couple_id is not null) then
    raise exception 'Você já pertence a um espaço compartilhado.';
  end if;

  select * into inv from public.invitations
  where code = upper(trim(invite_code)) and status = 'pending'
  for update;

  if not found then raise exception 'Convite inválido ou já utilizado.'; end if;
  if inv.expires_at is not null and inv.expires_at < now() then
    raise exception 'Este convite expirou. Peça um novo código.';
  end if;
  if (select count(*) from public.couple_members where couple_id = inv.couple_id) >= 2 then
    raise exception 'Este espaço já possui dois integrantes.';
  end if;

  insert into public.couple_members (couple_id, user_id, role)
  values (inv.couple_id, uid, 'member');

  update public.profiles set couple_id = inv.couple_id where id = uid;
  update public.invitations set status = 'accepted', accepted_by = uid where id = inv.id;

  insert into public.notifications (couple_id, user_id, type, title, body, link)
  select inv.couple_id, cm.user_id, 'invite', 'Seu parceiro(a) entrou no espaço',
         'Convite aceito. Vocês já estão conectados no Together.', '/'
  from public.couple_members cm
  where cm.couple_id = inv.couple_id and cm.user_id <> uid;

  return inv.couple_id;
end $$;

-- Solicitação de exclusão de conta (LGPD) — processada por job/admin
create or replace function public.request_account_deletion()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'É preciso estar autenticado.'; end if;
  insert into public.account_deletion_requests (user_id) values (auth.uid());
end $$;

-- ═════════════════════════ RLS ═════════════════════════
alter table public.profiles enable row level security;
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.invitations enable row level security;
alter table public.events enable row level security;
alter table public.trips enable row level security;
alter table public.outings enable row level security;
alter table public.activities enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.expense_attachments enable row level security;
alter table public.saved_places enable row level security;
alter table public.wishlists enable row level security;
alter table public.special_dates enable row level security;
alter table public.memories enable row level security;
alter table public.memory_comments enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.surprises enable row level security;
alter table public.surprise_details enable row level security;
alter table public.checklists enable row level security;
alter table public.checklist_items enable row level security;
alter table public.account_deletion_requests enable row level security;

-- Permissões de API: RLS continua sendo a regra de acesso às linhas.
grant usage on schema public to anon, authenticated;
grant all privileges on all tables in schema public to anon, authenticated, service_role;
grant all privileges on all sequences in schema public to anon, authenticated, service_role;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.request_account_deletion() to authenticated;

-- profiles: eu + parceiros dos meus espaços (my_couple_id evita recursão)
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or couple_id = public.my_couple_id());
create policy profiles_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
-- Rede de segurança: o trigger handle_new_user cria o perfil, mas o próprio
-- usuário também pode criá-lo (usado se o trigger demorar/falhar).
create policy profiles_insert on public.profiles for insert
  with check (id = auth.uid());

-- couples
create policy couples_select on public.couples for select
  using (id in (select public.my_couple_ids()) or created_by = auth.uid());
create policy couples_insert on public.couples for insert
  with check (created_by = auth.uid());
create policy couples_update on public.couples for update
  using (id in (select public.my_couple_ids())) with check (id in (select public.my_couple_ids()));

-- couple_members
create policy members_select on public.couple_members for select
  using (user_id = auth.uid() or couple_id in (select public.my_couple_ids()));
create policy members_insert_self on public.couple_members for insert
  with check (user_id = auth.uid());
create policy members_delete on public.couple_members for delete
  using (public.is_couple_member(couple_id, auth.uid()));

-- invitations: membros do espaço gerenciam; leitura do código é do próprio espaço
create policy invitations_select on public.invitations for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy invitations_insert on public.invitations for insert
  with check (created_by = auth.uid() and public.is_couple_member(couple_id, auth.uid()));
create policy invitations_update on public.invitations for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy invitations_delete on public.invitations for delete
  using (public.is_couple_member(couple_id, auth.uid()));

-- Tabelas de conteúdo do casal (mesma regra para os dois integrantes)
create policy events_select on public.events for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy events_insert on public.events for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy events_update on public.events for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy events_delete on public.events for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy trips_select on public.trips for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy trips_insert on public.trips for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy trips_update on public.trips for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy trips_delete on public.trips for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy outings_select on public.outings for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy outings_insert on public.outings for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy outings_update on public.outings for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy outings_delete on public.outings for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy activities_select on public.activities for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy activities_insert on public.activities for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy activities_update on public.activities for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy activities_delete on public.activities for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy expenses_select on public.expenses for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy expenses_insert on public.expenses for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid()
              and public.is_couple_member(couple_id, paid_by));
create policy expenses_update on public.expenses for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy expenses_delete on public.expenses for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy splits_select on public.expense_splits for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy splits_write on public.expense_splits for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and public.is_couple_member(couple_id, user_id));
create policy splits_update on public.expense_splits for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy splits_delete on public.expense_splits for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy attachments_select on public.expense_attachments for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy attachments_insert on public.expense_attachments for insert
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy attachments_delete on public.expense_attachments for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy places_select on public.saved_places for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy places_insert on public.saved_places for insert
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy places_update on public.saved_places for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy places_delete on public.saved_places for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy wishlists_select on public.wishlists for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy wishlists_insert on public.wishlists for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy wishlists_update on public.wishlists for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy wishlists_delete on public.wishlists for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy special_dates_select on public.special_dates for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy special_dates_insert on public.special_dates for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy special_dates_update on public.special_dates for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy special_dates_delete on public.special_dates for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy memories_select on public.memories for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy memories_insert on public.memories for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy memories_update on public.memories for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy memories_delete on public.memories for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy comments_select on public.memory_comments for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy comments_insert on public.memory_comments for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and user_id = auth.uid());
create policy comments_update on public.memory_comments for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy comments_delete on public.memory_comments for delete
  using (user_id = auth.uid() or public.is_couple_member(couple_id, auth.uid()));

create policy checklists_select on public.checklists for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy checklists_insert on public.checklists for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy checklists_update on public.checklists for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy checklists_delete on public.checklists for delete
  using (public.is_couple_member(couple_id, auth.uid()));

create policy checklist_items_select on public.checklist_items for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy checklist_items_insert on public.checklist_items for insert
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy checklist_items_update on public.checklist_items for update
  using (public.is_couple_member(couple_id, auth.uid()))
  with check (public.is_couple_member(couple_id, auth.uid()));
create policy checklist_items_delete on public.checklist_items for delete
  using (public.is_couple_member(couple_id, auth.uid()));

-- surprises (teaser): membros leem; só o criador escreve
create policy surprises_select on public.surprises for select
  using (public.is_couple_member(couple_id, auth.uid()));
create policy surprises_insert on public.surprises for insert
  with check (public.is_couple_member(couple_id, auth.uid()) and created_by = auth.uid());
create policy surprises_update on public.surprises for update
  using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy surprises_delete on public.surprises for delete
  using (created_by = auth.uid());

-- ★ surprise_details: a proteção central do Modo Surpresa.
-- Leitura: criador sempre; parceiro SOMENTE após reveal_at da surpresa-mãe.
create policy surprise_details_select on public.surprise_details for select
  using (
    created_by = auth.uid()
    or (
      public.is_couple_member(couple_id, auth.uid())
      and exists (
        select 1 from public.surprises s
        where s.id = surprise_id and s.reveal_at <= now()
      )
    )
  );
create policy surprise_details_insert on public.surprise_details for insert
  with check (created_by = auth.uid() and public.is_couple_member(couple_id, auth.uid()));
create policy surprise_details_update on public.surprise_details for update
  using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy surprise_details_delete on public.surprise_details for delete
  using (created_by = auth.uid());

-- notifications: cada um lê as suas; membros podem criar para o parceiro
create policy notifications_select on public.notifications for select
  using (user_id = auth.uid());
create policy notifications_insert on public.notifications for insert
  with check (
    public.is_couple_member(couple_id, auth.uid())
    and public.is_couple_member(couple_id, user_id)
  );
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete
  using (user_id = auth.uid());

-- preferências e push: só o próprio usuário
create policy notif_prefs_all on public.notification_preferences for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy push_subs_all on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid()
    and public.is_couple_member(couple_id, auth.uid()));

-- account_deletion_requests: sem políticas para clientes (apenas service_role/admin lê).
-- A inserção ocorre via request_account_deletion() (SECURITY DEFINER).

-- ───────────────────────── Storage (bucket photos) ─────────────────────────
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

-- Caminho esperado: {couple_id}/{user_id}/{arquivo}
create policy storage_photos_select on storage.objects for select
  using (
    bucket_id = 'photos'
    and (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_couple_member(((string_to_array(name, '/'))[1])::uuid, auth.uid())
  );
create policy storage_photos_insert on storage.objects for insert
  with check (
    bucket_id = 'photos'
    and (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_couple_member(((string_to_array(name, '/'))[1])::uuid, auth.uid())
    and (string_to_array(name, '/'))[2] = auth.uid()::text
  );
create policy storage_photos_update on storage.objects for update
  using (
    bucket_id = 'photos'
    and (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_couple_member(((string_to_array(name, '/'))[1])::uuid, auth.uid())
  );
create policy storage_photos_delete on storage.objects for delete
  using (
    bucket_id = 'photos'
    and (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_couple_member(((string_to_array(name, '/'))[1])::uuid, auth.uid())
  );

-- ───────────────────────── Realtime ─────────────────────────
do $$
declare
  t text;
  tables text[] := array[
    'profiles','couples','couple_members','invitations','events','trips','outings',
    'activities','expenses','expense_splits','saved_places','wishlists','special_dates',
    'memories','memory_comments','notifications','surprises','surprise_details',
    'checklists','checklist_items'
  ];
begin
  foreach t in array tables loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
