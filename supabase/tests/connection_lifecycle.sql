-- Run only in the isolated PostgreSQL harness in connection_lifecycle_setup.sql.
-- The test transaction is rolled back; never run this against production.
begin;

set local search_path = extensions, public;
create extension if not exists pgtap with schema extensions;
select extensions.plan(26);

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
select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000002', true);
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

-- Blocking a member must not prevent either side from closing a pending
-- request. Only acceptance is prohibited while a block exists.
reset role;
insert into public.user_blocks (blocker_id, blocked_id)
values ('c1000000-0000-4000-8000-000000000003',
        'a1000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select extensions.is(
  (select count(*) from public.connections
   where requester_id='a1000000-0000-4000-8000-000000000001'
     and recipient_id='c1000000-0000-4000-8000-000000000003'
     and status='pending'),
  1::bigint,
  'blocked recipient can still read the pending request to decline'
);
select extensions.is(
  (public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='c1000000-0000-4000-8000-000000000003'
       and status='pending'),
    'declined'
  )).status,
  'declined',
  'blocked recipient can still decline a pending request'
);
reset role;
delete from public.user_blocks
where blocker_id='c1000000-0000-4000-8000-000000000003'
  and blocked_id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select (public.request_connection('c1000000-0000-4000-8000-000000000003')).status;

reset role;
insert into public.user_blocks (blocker_id, blocked_id)
values ('c1000000-0000-4000-8000-000000000003',
        'a1000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (select count(*) from public.connections
   where requester_id='a1000000-0000-4000-8000-000000000001'
     and recipient_id='c1000000-0000-4000-8000-000000000003'
     and status='pending'),
  1::bigint,
  'blocked requester can still read the pending request to cancel'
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
  'blocked requester can still cancel a pending request'
);
reset role;
delete from public.user_blocks
where blocker_id='c1000000-0000-4000-8000-000000000003'
  and blocked_id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select (public.request_connection('c1000000-0000-4000-8000-000000000003')).status;

-- Suspend the requester temporarily: acceptance must fail, but decline
-- must remain available to the active recipient.
reset role;
insert into private.suspended_accounts (user_id, suspended_until, reason, actor_id)
values (
  'a1000000-0000-4000-8000-000000000001',
  now() + interval '1 day',
  'pgTAP connection lifecycle test',
  'c1000000-0000-4000-8000-000000000003'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (select count(*) from public.connections
   where requester_id='a1000000-0000-4000-8000-000000000001'
     and recipient_id='c1000000-0000-4000-8000-000000000003'
     and status='pending'),
  1::bigint,
  'suspended requester can still read the pending request to cancel'
);
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select extensions.throws_ok(
  $$select public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='c1000000-0000-4000-8000-000000000003'
       and status='pending'),
    'accepted'
  )$$,
  '42501',
  'A connection cannot be accepted while either member account is suspended.',
  'active recipient cannot accept while requester is suspended'
);
-- Also suspend the recipient: an authorized suspended recipient must
-- still be able to decline, even while the requester is suspended.
reset role;
insert into private.suspended_accounts (user_id, suspended_until, reason, actor_id)
values (
  'c1000000-0000-4000-8000-000000000003',
  now() + interval '1 day',
  'pgTAP connection lifecycle test',
  'a1000000-0000-4000-8000-000000000001'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select extensions.is(
  (select count(*) from public.connections
   where requester_id='a1000000-0000-4000-8000-000000000001'
     and recipient_id='c1000000-0000-4000-8000-000000000003'
     and status='pending'),
  1::bigint,
  'suspended recipient can still read the pending request to decline'
);
select extensions.is(
  (public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='c1000000-0000-4000-8000-000000000003'
       and status='pending'),
    'declined'
  )).status,
  'declined',
  'suspended recipient can still decline while requester is suspended'
);
reset role;
delete from private.suspended_accounts
where user_id in (
  'a1000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000003'
);
set local role authenticated;

select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='a1000000-0000-4000-8000-000000000001'
     and type='connection_declined'),
  2::bigint,
  'requester receives decline notifications'
);
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (public.request_connection('c1000000-0000-4000-8000-000000000003')).status,
  'pending',
  'request can be sent again after the previous request was declined'
);
select extensions.is(
  (select count(*) from public.connections
   where (requester_id='a1000000-0000-4000-8000-000000000001'
          and recipient_id='c1000000-0000-4000-8000-000000000003')
      or (requester_id='c1000000-0000-4000-8000-000000000003'
          and recipient_id='a1000000-0000-4000-8000-000000000001')),
  4::bigint,
  'closed request history is preserved alongside the new pending request'
);

-- A suspended requester must still be able to cancel their own pending
-- request when the recipient remains active.
reset role;
insert into private.suspended_accounts (user_id, suspended_until, reason, actor_id)
values (
  'a1000000-0000-4000-8000-000000000001',
  now() + interval '1 day',
  'pgTAP connection lifecycle test',
  'c1000000-0000-4000-8000-000000000003'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='c1000000-0000-4000-8000-000000000003'
       and status='pending'),
    'cancelled'
  )).status,
  'cancelled',
  'suspended requester can still cancel while recipient is active'
);
reset role;
delete from private.suspended_accounts
where user_id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select (public.request_connection('c1000000-0000-4000-8000-000000000003')).status;

select extensions.throws_ok(
  $$update public.connections set status='accepted'
    where requester_id='a1000000-0000-4000-8000-000000000001'
      and recipient_id='c1000000-0000-4000-8000-000000000003'
      and status='pending'$$,
  '42501',
  'permission denied for table connections',
  'direct table status updates are denied'
);
select extensions.throws_ok(
  $$insert into public.connections (requester_id, recipient_id)
    values ('a1000000-0000-4000-8000-000000000001',
            'c1000000-0000-4000-8000-000000000003')$$,
  '42501',
  'permission denied for table connections',
  'direct connection inserts are denied'
);
select extensions.throws_ok(
  $$insert into public.notifications (user_id, actor_id, type)
    values ('a1000000-0000-4000-8000-000000000001',
            'a1000000-0000-4000-8000-000000000001',
            'connection_request')$$,
  '42501',
  'permission denied for table notifications',
  'direct notification inserts are denied'
);
-- Suspend the recipient temporarily: the active requester must still
-- be able to cancel the pending request.
reset role;
insert into private.suspended_accounts (user_id, suspended_until, reason, actor_id)
values (
  'c1000000-0000-4000-8000-000000000003',
  now() + interval '1 day',
  'pgTAP connection lifecycle test',
  'a1000000-0000-4000-8000-000000000001'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.is(
  (public.respond_to_connection(
    (select id from public.connections
     where requester_id='a1000000-0000-4000-8000-000000000001'
       and recipient_id='c1000000-0000-4000-8000-000000000003'
       and status='pending'),
    'cancelled'
  )).status,
  'cancelled',
  'active requester can still cancel while recipient is suspended'
);
reset role;
delete from private.suspended_accounts
where user_id='c1000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
select extensions.is(
  (select count(*) from public.notifications
   where user_id='c1000000-0000-4000-8000-000000000003'
     and type='connection_cancelled'),
  3::bigint,
  'recipient receives cancellation notifications when updates are enabled'
);

select extensions.finish();
rollback;
