-- CMS editorial identity only. No Sales financial credentials or copied campaigns.
begin;
create table public.sales_story_publications (
 story_id uuid primary key references public.stories(id),district_key text not null,
 published_at timestamptz not null,primary_category jsonb,tags text[] not null default '{}',
 frozen boolean not null,recorded_at timestamptz not null default clock_timestamp()
);
alter table public.sales_story_publications enable row level security;
revoke all on public.sales_story_publications from public,anon,authenticated;
grant select on public.sales_story_publications to service_role;
create function public.capture_sales_story_publication() returns trigger language plpgsql security definer set search_path='' as $$
declare original public.sales_story_publications;stamp timestamptz;begin
select * into original from public.sales_story_publications where story_id=new.id for update;
if original.frozen then return new;end if;
if original.story_id is not null and original.published_at<=clock_timestamp() then
 -- An edited scheduled article keeps the last metadata recorded before publication.
 update public.sales_story_publications set frozen=true where story_id=new.id;return new;end if;
if new.status<>'published' or new.published_at is null then
 delete from public.sales_story_publications where story_id=new.id and not frozen;return new;end if;
stamp=new.published_at at time zone 'UTC';
insert into public.sales_story_publications(story_id,district_key,published_at,primary_category,tags,frozen)
values(new.id,new.district_key,stamp,new.nrcs_category,coalesce(new.tags,'{}'),stamp<=clock_timestamp())
on conflict(story_id) do update set district_key=excluded.district_key,published_at=excluded.published_at,primary_category=excluded.primary_category,tags=excluded.tags,frozen=excluded.frozen;
return new;end$$;
revoke all on function public.capture_sales_story_publication() from public,anon,authenticated;
create trigger capture_sales_story_publication after insert or update on public.stories for each row execute function public.capture_sales_story_publication();
-- Legacy publication identity can be retained; Sales has no earlier eligibility
-- history and therefore never invents retroactive sponsorship for these articles.
insert into public.sales_story_publications(story_id,district_key,published_at,primary_category,tags,frozen)
select id,district_key,published_at at time zone 'UTC',nrcs_category,coalesce(tags,'{}'),published_at at time zone 'UTC'<=clock_timestamp()
from public.stories where status='published' and published_at is not null;
commit;
