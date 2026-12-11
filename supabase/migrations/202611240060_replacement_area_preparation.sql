begin;

create or replace function public.myco_review_bed_area_preparation(review jsonb) returns jsonb
language sql immutable set search_path='' as $$
  with proposals as (
    select proposal,n,proposal->>'bedId' as bed,
      proposal->'changes' as changes
    from jsonb_array_elements(review->'proposals') with ordinality as p(proposal,n)
  ), available as (
    select * from proposals p
    where p.proposal->>'type'='layout' and p.bed is not null and not exists (
      select 1 from jsonb_array_elements(review->'related') task
      cross join lateral jsonb_array_elements(task->'changes') pending
      cross join lateral jsonb_array_elements(proposal->'changes') proposed
      where task->>'status'='planned' and proposed->'bed'=pending->'bed' and proposed->'area'=pending->'area'
        and (proposed->>'facet'=pending->>'facet' or
          (proposed->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
    )
  ), layouts as (
    select p.n,p.bed,p.proposal,c.change,c.m
    from available p cross join lateral jsonb_array_elements(p.changes) with ordinality as c(change,m)
  ), replacements as (
    select bed,
      count(*) filter (where change->>'facet'='area' and change->'after'='null'::jsonb) as removals,
      count(*) filter (where change->>'facet'='area' and change->'before'='null'::jsonb) as additions,
      bool_or(change->>'facet'='area' and change->'after'='null'::jsonb and jsonb_array_length(proposal->'changes')>1) as grouped_removal
    from layouts group by bed
  ), preparation_proposals as (
    select distinct l.n
    from layouts l join replacements r using (bed)
    where l.change->>'facet'='prepare-area'
      or (l.change->>'facet'='area' and l.change->'after'='null'::jsonb)
      or (r.removals=1 and r.additions=1 and not r.grouped_removal
        and l.change->>'facet'='area' and l.change->'before'='null'::jsonb)
  ), bed_work as (
    select bed,min(n) as n,jsonb_agg(change order by n,m) as changes
    from layouts join preparation_proposals using (n) group by bed
  )
  select jsonb_set(review,'{proposals}',coalesce(jsonb_agg(proposal order by n),'[]'::jsonb))
  from (
    select n,proposal from proposals where n not in (select n from preparation_proposals)
    union all
    select n,jsonb_build_object('type','prepare_ground','bedId',bed,'preparationAreaChanges',true,'changes',changes)
    from bed_work
  ) revised
$$;
revoke all on function public.myco_review_bed_area_preparation(jsonb) from public,anon,authenticated;

create or replace function public.review_garden_draft_activities(p_garden_id uuid,p_draft_id uuid,p_version bigint,p_today date)
returns jsonb language sql security definer set search_path='' as $$
  select public.myco_review_draft_activities_before_preparation(p_garden_id,p_draft_id,p_version,p_today)
    || '{"bedPreparationPlanning":true,"bedPreparationAreaChanges":true,"replacementAreaPreparation":true}'::jsonb
$$;

notify pgrst, 'reload schema';
commit;
