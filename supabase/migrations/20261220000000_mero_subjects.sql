create table public.mero_subjects (
  user_id uuid not null references auth.users(id) on delete cascade,
  semester text not null check (semester ~ '^[0-9]{4}[.][12]$'),
  class_code text not null check (char_length(class_code) between 1 and 200),
  subject_key text not null check (char_length(subject_key) between 1 and 300),
  subject_name text not null check (char_length(subject_name) between 1 and 300),
  primary key (user_id, semester, class_code, subject_key)
);

alter table public.mero_subjects enable row level security;
revoke all on public.mero_subjects from public, anon, authenticated;
grant select, insert, delete on public.mero_subjects to authenticated;

create policy "Read own subjects" on public.mero_subjects
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Add own subjects" on public.mero_subjects
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Remove own subjects" on public.mero_subjects
  for delete to authenticated using ((select auth.uid()) = user_id);
