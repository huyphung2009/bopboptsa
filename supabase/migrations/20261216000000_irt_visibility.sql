alter table public.exams add column if not exists irt_release_mode text;
alter table public.exams add column if not exists irt_release_at timestamptz;

create table if not exists public.app_settings (
  id integer primary key check (id = 1),
  hide_irt boolean not null default true
);
insert into public.app_settings (id, hide_irt) values (1, true) on conflict (id) do nothing;
alter table public.app_settings enable row level security;
create policy "Anyone can read app settings" on public.app_settings for select to anon, authenticated using (true);
create policy "Super admin can update app settings" on public.app_settings for update to authenticated
  using (lower(auth.jwt() ->> 'email') = 'kienphung15101981@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'kienphung15101981@gmail.com');
grant select on public.app_settings to anon, authenticated;
grant update (hide_irt) on public.app_settings to authenticated;
