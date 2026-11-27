-- Bilingual exercise catalogue built from free-exercise-db (The Unlicense / public domain).
-- Import exercises_final.csv into this table (Supabase: Table editor -> Import data from CSV,
-- or psql: \copy exercises (<columns>) from 'exercises_final.csv' with (format csv, header true)).

create extension if not exists pg_trgm;

create table if not exists exercises (
  id                   text primary key,
  name_en              text not null,
  name_he              text not null,
  instructions_en      jsonb not null default '[]'::jsonb,
  instructions_he      jsonb not null default '[]'::jsonb,
  level                text,
  level_he             text,
  equipment            text,
  equipment_he         text,
  category             text,
  category_he          text,
  force                text,
  force_he             text,
  mechanic             text,
  mechanic_he          text,
  primary_muscles      jsonb not null default '[]'::jsonb,
  primary_muscles_he   jsonb not null default '[]'::jsonb,
  secondary_muscles    jsonb not null default '[]'::jsonb,
  secondary_muscles_he jsonb not null default '[]'::jsonb,
  images               jsonb not null default '[]'::jsonb,
  -- Postgres has no Hebrew stemmer, so both languages use the 'simple' configuration:
  -- whole-word matching, no stemming. Names weigh more than instructions.
  search               tsvector generated always as (
                         setweight(to_tsvector('simple', coalesce(name_he, '') || ' ' || coalesce(name_en, '')), 'A') ||
                         setweight(to_tsvector('simple', coalesce(instructions_he::text, '') || ' ' || coalesce(instructions_en::text, '')), 'B')
                       ) stored
);

-- Typing part of a name ("לחיצ", "bench pr"): trigram indexes make ILIKE '%...%' and similarity() fast.
create index if not exists exercises_name_he_trgm on exercises using gin (name_he gin_trgm_ops);
create index if not exists exercises_name_en_trgm on exercises using gin (name_en gin_trgm_ops);
-- Whole-word search across names and instructions in both languages.
create index if not exists exercises_search_idx on exercises using gin (search);
-- Filters: "every chest exercise" -> primary_muscles @> '["chest"]'.
create index if not exists exercises_primary_muscles_idx on exercises using gin (primary_muscles);
create index if not exists exercises_equipment_idx on exercises (equipment);
create index if not exists exercises_level_idx on exercises (level);
create index if not exists exercises_category_idx on exercises (category);

-- Example queries:
--   select id, name_he from exercises where name_he ilike '%לחיצ%' order by similarity(name_he, 'לחיצ') desc limit 20;
--   select id, name_en, name_he from exercises where search @@ plainto_tsquery('simple', 'פולי') limit 20;
--   select id, name_he from exercises where primary_muscles @> '["chest"]' and equipment = 'dumbbell';
