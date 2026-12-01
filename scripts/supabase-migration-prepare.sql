do $$
declare
  row_count integer;
  test_device uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
begin
  select count(*) into row_count from public.vacancies;
  if row_count <> 2 then
    raise exception 'Expected two existing vacancies after rerunning setup; got %', row_count;
  end if;

  if exists (select 1 from public.vacancies where location is not null) then
    raise exception 'Locations on legacy vacancy rows must remain null until edited';
  end if;

  if not exists (
    select 1 from public.vacancies
    where id='11111111-1111-4111-8111-111111111111'
      and title='Public engineer' and description='Public role details'
      and due_date='2027-03-15' and company='Northwind' and show_on_free
  ) or not exists (
    select 1 from public.vacancies
    where id='22222222-2222-4222-8222-222222222222'
      and title='Private designer' and description='Confidential Pro role'
      and due_date='2027-04-30' and company='Contoso' and not show_on_free
  ) then
    raise exception 'An existing vacancy or one of its saved fields was changed';
  end if;

  update public.vacancies set location='Seattle'
    where id='11111111-1111-4111-8111-111111111111';
  update public.vacancies set location='London'
    where id='22222222-2222-4222-8222-222222222222';
  insert into public.pro_keys (
    activation_key,user_name,plan_type,expires_at,bound_device_id
  ) values ('PRO-TEST-KEY','Migration Test','1_month',now()+interval '30 days',test_device);
end
$$;
