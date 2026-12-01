do $$
declare
  public_job record;
  teaser record;
  unlocked_job record;
  row_count integer;
  test_device uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
begin
  select count(*) into row_count from public.vacancies;
  if row_count <> 2 then
    raise exception 'Expected two vacancies after edited locations and setup rerun; got %', row_count;
  end if;

  select * into public_job from public.list_vacancies(null,null)
    where id='11111111-1111-4111-8111-111111111111';
  if not found or public_job.locked or public_job.location <> 'Seattle'
    or public_job.description <> 'Public role details'
    or public_job.due_date <> '2027-03-15' or public_job.company <> 'Northwind' then
    raise exception 'Free listing must retain and return its public details and location';
  end if;

  select * into teaser from public.list_vacancies(null,null)
    where id='22222222-2222-4222-8222-222222222222';
  if not found or not teaser.locked or teaser.title <> 'Private designer'
    or teaser.description is not null or teaser.due_date is not null
    or teaser.company is not null or teaser.location is not null then
    raise exception 'Free Pro teaser must expose only the title, never protected details';
  end if;

  select * into unlocked_job from public.list_vacancies('PRO-TEST-KEY',test_device)
    where id='22222222-2222-4222-8222-222222222222';
  if not found or unlocked_job.locked or unlocked_job.location <> 'London'
    or unlocked_job.description <> 'Confidential Pro role'
    or unlocked_job.due_date <> '2027-04-30' or unlocked_job.company <> 'Contoso' then
    raise exception 'A valid Pro key must unlock the full listing, including its location';
  end if;
end
$$;
