create table if not exists public.tsa_question_bank (
  id integer primary key check (id between 100000 and 999999),
  section text not null check (section in ('TOAN', 'DOC_HIEU', 'KHOA_HOC')),
  topic text not null,
  difficulty text not null check (difficulty in ('M1', 'M2', 'M3')),
  question_type text not null,
  group_id text,
  group_title text,
  group_content text,
  group_images jsonb not null default '[]'::jsonb,
  prompt text not null,
  images jsonb not null default '[]'::jsonb,
  options jsonb not null default '[]'::jsonb,
  statements jsonb not null default '[]'::jsonb,
  word_bank jsonb not null default '[]'::jsonb,
  blanks jsonb not null default '[]'::jsonb,
  correct_answer jsonb not null,
  accepted_answers jsonb not null default '[]'::jsonb,
  explanation text not null,
  source_exam text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tsa_question_bank enable row level security;
create policy "Anyone can read TSA question bank" on public.tsa_question_bank
  for select to anon, authenticated using (true);
create policy "Super admin can write TSA question bank" on public.tsa_question_bank
  for all to authenticated
  using (lower(auth.jwt() ->> 'email') = 'kienphung15101981@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'kienphung15101981@gmail.com');
grant select on public.tsa_question_bank to anon, authenticated;
grant insert, update, delete on public.tsa_question_bank to authenticated;

create or replace function public.set_tsa_question_bank_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger tsa_question_bank_updated_at
before update on public.tsa_question_bank
for each row execute function public.set_tsa_question_bank_updated_at();
