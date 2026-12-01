-- Minimal Supabase-compatible baseline with the previous vacancies schema.
create role anon;
create role authenticated;
create schema auth;
create function auth.jwt() returns jsonb
language sql stable as $$ select '{}'::jsonb $$;

create table public.vacancies (
  id uuid primary key,
  title text not null,
  description text not null default '',
  due_date date,
  company text not null default '',
  show_on_free boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.vacancies (
  id,title,description,due_date,company,show_on_free,is_active,created_at
) values
  ('11111111-1111-4111-8111-111111111111','Public engineer',
   'Public role details','2027-03-15','Northwind',true,true,'2026-11-20T12:00:00Z'),
  ('22222222-2222-4222-8222-222222222222','Private designer',
   'Confidential Pro role','2027-04-30','Contoso',false,true,'2026-11-21T12:00:00Z');

-- The earlier RPC return shape did not include location.
create function public.list_vacancies(text,uuid)
returns table (
  id uuid,title text,description text,due_date date,company text,
  show_on_free boolean,created_at timestamptz,locked boolean
)
language sql stable as $$
  select v.id,v.title,v.description,v.due_date,v.company,v.show_on_free,v.created_at,false
  from public.vacancies v
$$;
