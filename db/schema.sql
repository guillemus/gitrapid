create table if not exists sessions (
    id text primary key,
    token text not null,
    login text not null,
    name text,
    created_at timestamptz not null default now()
);
