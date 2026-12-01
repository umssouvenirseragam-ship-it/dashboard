-- Sinkronisasi Pembukuan Souvenir & Seragam  |  jalankan SEKALI di Supabase > SQL Editor
-- Satu tabel generik: tiap baris = satu record (order, pengeluaran, pengguna, pengaturan, penghitung).
create table if not exists public.ums_records (
  collection text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists ums_records_updated_idx on public.ums_records (updated_at);

-- updated_at selalu diisi server (jam server = acuan sinkronisasi, bukan jam perangkat)
create or replace function public.ums_touch() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists ums_touch_trg on public.ums_records;
create trigger ums_touch_trg before insert or update on public.ums_records
  for each row execute function public.ums_touch();

-- Keamanan: hanya pengguna yang sudah login (Supabase Auth) yang boleh baca/tulis.
alter table public.ums_records enable row level security;
drop policy if exists ums_auth_all on public.ums_records;
create policy ums_auth_all on public.ums_records for all to authenticated using (true) with check (true);
revoke all on public.ums_records from anon;
grant select, insert, update, delete on public.ums_records to authenticated;
