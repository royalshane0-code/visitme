-- Run with: supabase test db
-- These fixtures and assertions are transaction-scoped and are rolled back.
begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(18);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data
) values
  ('a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'connection-test-a@visitme.invalid', 'test-only', now(),
   '{"display_name":"Connection Test A"}'::jsonb),
  ('b1000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'connection-test-b@visitme.invalid', 'test-only', now(),
   '{"display_name":"Connection Test B"}'::jsonb),
  ('c1000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'connection-test-c@visitme.invalid', 'test-only', now(),
   '{"display_name":"Connection Test C","visitme_preferences":{"notifications":{"connectionRequests":false,"connectionUpdates":true}}}'::jsonb)
on conflict (id) do nothing;

set local role authenticated;

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (public.request_connection('b1000000-0000-4000-8000-000000000002')).status,
  'pending',
  'requester can create a pending request'
);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='b1000000-0000-4000-8000-000000000002'
     and type='connection_request'),
  1::bigint,
  'recipient receives a database-generated request notification'
);

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.throws_ok(
  $$select public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='b1000000-0000-4000-8000-000000000002'),
    'accepted'
  )$$,
  '42501',
  'Only the recipient can accept or decline this request.',
  'requester cannot accept their own request'
);

select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000002', true);
select extensions.throws_ok(
  $$select public.request_connection('a1000000-0000-4000-8000-000000000001')$$,
  'P0001',
  'A connection request is already waiting for a response. Review your Connections.',
  'reciprocal pending request is rejected'
);
select extensions.throws_ok(
  $$select public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='b1000000-0000-4000-8000-000000000002'),
    'cancelled'
  )$$,
  '42501',
  'Only the requester can cancel this request.',
  'recipient cannot cancel another member request'
);
select extensions.is(
  (public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='b1000000-0000-4000-8000-000000000002'),
    'accepted'
  )).status,
  'accepted',
  'recipient can accept a pending request'
);

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.throws_ok(
  $$select public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='b1000000-0000-4000-8000-000000000002'),
    'accepted'
  )$$,
  'P0001',
  'This connection request is no longer pending.',
  'accepted request is terminal'
);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='a1000000-0000-4000-8000-000000000001'
     and type='connection_accepted'),
  1::bigint,
  'requester receives acceptance notification'
);

select (public.request_connection('c1000000-0000-4000-8000-000000000003')).status;
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='c1000000-0000-4000-8000-000000000003'
     and type='connection_request'),
  0::bigint,
  'request notification preference is respected'
);

select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select (public.respond_to_connection(
  (select id from public.connections
   where requester_id='a1000000-0000-4000-8000-000000000001'
     and recipient_id='c1000000-0000-4000-8000-000000000003'
     and status='pending'),
  'declined'
)).status;

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='a1000000-0000-4000-8000-000000000001'
     and type='connection_declined'),
  1::bigint,
  'requester receives decline notification'
);
select extensions.throws_ok(
  $$select public.request_connection('c1000000-0000-4000-8000-000000000003')$$,
  'P0001',
  'For member safety, you can send another request to this member 24 hours after the previous request was closed.',
  're-request is rate-limited for 24 hours after decline'
);
reset role;
alter table public.connections disable trigger set_updated_at;
update public.connections
set updated_at = now() - interval '25 hours'
where requester_id='a1000000-0000-4000-8000-000000000001'
  and recipient_id='c1000000-0000-4000-8000-000000000003'
  and status='declined';
alter table public.connections enable trigger set_updated_at;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (public.request_connection('c1000000-0000-4000-8000-000000000003')).status,
  'pending',
  'request can be sent again after the safety cooldown'
);
select extensions.is(
  (select count(*) from public.connections
   where (requester_id='a1000000-0000-4000-8000-000000000001'
          and recipient_id='c1000000-0000-4000-8000-000000000003')
      or (requester_id='c1000000-0000-4000-8000-000000000003'
          and recipient_id='a1000000-0000-4000-8000-000000000001')),
  2::bigint,
  'closed request history is preserved alongside the new pending request'
);
select extensions.throws_ok(
  $update public.connections set status='accepted'
    where requester_id='a1000000-0000-4000-8000-000000000001'
      and recipient_id='c1000000-0000-4000-8000-000000000003'
      and status='pending'$,
  '42501',
  'permission denied for table connections',
  'direct table status updates are denied'
);
select extensions.throws_ok(
  $insert into public.connections (requester_id, recipient_id)
    values ('a1000000-0000-4000-8000-000000000001',
            'c1000000-0000-4000-8000-000000000003')$,
  '42501',
  'permission denied for table connections',
  'direct connection inserts are denied'
);
select extensions.throws_ok(
  $insert into public.notifications (user_id, actor_id, type)
    values ('a1000000-0000-4000-8000-000000000001',
            'a1000000-0000-4000-8000-000000000001',
            'connection_request')$,
  '42501',
  'permission denied for table notifications',
  'direct notification inserts are denied'
);
select extensions.is(
  (public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='c1000000-0000-4000-8000-000000000003'
       and status='pending'),
    'cancelled'
  )).status,
  'cancelled',
  'requester can cancel a pending request'
);
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='c1000000-0000-4000-8000-000000000003'
     and type='connection_cancelled'),
  1::bigint,
  'recipient receives cancellation notification when updates are enabled'
);

select extensions.finish();
rollback;
