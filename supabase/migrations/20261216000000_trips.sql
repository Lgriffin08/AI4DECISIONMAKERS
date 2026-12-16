-- Saved trips for signed-in travelers. The run itself lives in Netlify Blobs;
-- this table only remembers which runs belong to whom, for the "My trips" menu.
create table public.trips (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index trips_user_created_idx on public.trips (user_id, created_at desc);

alter table public.trips enable row level security;

create policy "Travelers see their own trips" on public.trips
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Travelers save their own trips" on public.trips
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Travelers remove their own trips" on public.trips
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.trips from anon;
grant select, insert, delete on public.trips to authenticated;
