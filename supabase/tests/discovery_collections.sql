BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(12);

SELECT has_table('public', 'discovery_collections', 'member discovery collections table exists');
SELECT has_table('public', 'discovery_collection_items', 'member discovery collection items table exists');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid='public.discovery_collections'::regclass), 'collections enforce row-level security');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid='public.discovery_collection_items'::regclass), 'collection items enforce row-level security');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_constraint
  WHERE conrelid='public.discovery_collections'::regclass
    AND conname='discovery_collections_user_name_key'
), 'collection names are unique per member');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_attrdef d
  JOIN pg_class c ON c.oid=d.adrelid
  JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=d.adnum
  WHERE c.oid='public.discovery_collections'::regclass
    AND a.attname='visibility'
    AND pg_get_expr(d.adbin,d.adrelid) LIKE '%private%'
), 'new collections default to private visibility');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_policies
  WHERE schemaname='public' AND tablename='discovery_collections'
    AND policyname='discovery_collections_insert_owner'
    AND cmd='INSERT'
), 'only the collection owner may create their collection');
SELECT ok(
  (SELECT count(DISTINCT name) FROM public.interests WHERE name IN (
    'Travel','New Places','Food & Dining','Nature & Wildlife','Sports','Culture',
    'Photography','Art & Design','Music','Local Experiences','Outdoor Activities',
    'Events & Festivals','Fashion','Fitness & Wellness','Comedy','Movies & TV',
    'Gaming','Board Games','Console Gaming','Esports','Business Networking',
    'Business Ventures','Entrepreneurship','Leadership','Marketing','Small Business',
    'Startups','DJing','Live Music','Music Production','Playing Instruments',
    'Singing','Songwriting','Friends Across the Globe'
  )) = 34,
  'every selectable discovery interest exists in the database catalogue'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM public.interests
    WHERE name IN (
      'Travel','New Places','Food & Dining','Nature & Wildlife','Sports','Culture',
      'Photography','Art & Design','Music','Local Experiences','Outdoor Activities',
      'Events & Festivals','Fashion','Fitness & Wellness','Comedy','Movies & TV',
      'Gaming','Board Games','Console Gaming','Esports','Business Networking',
      'Business Ventures','Entrepreneurship','Leadership','Marketing','Small Business',
      'Startups','DJing','Live Music','Music Production','Playing Instruments',
      'Singing','Songwriting','Friends Across the Globe'
    )
    AND category NOT IN ('Places & Travel','Art & Design','Local Experiences','Nature & Wildlife','Music','Games','Business','Fun & Entertainment')
  ),
  'all selectable interests feed supported discovery categories'
);
SELECT ok(EXISTS (
  SELECT 1 FROM pg_policies
  WHERE schemaname='public' AND tablename='discovery_collections'
    AND policyname='discovery_collections_update_owner'
    AND cmd='UPDATE'
), 'only the collection owner may update their collection');
SELECT ok(EXISTS (
  SELECT 1 FROM pg_policies
  WHERE schemaname='public' AND tablename='discovery_collection_items'
    AND policyname='discovery_collection_items_insert_owner_public_place'
    AND cmd='INSERT'
), 'saved entries require an owned collection and viewable public place');
SELECT ok(
  NOT has_table_privilege('anon','public.discovery_collections','SELECT')
  AND NOT has_table_privilege('anon','public.discovery_collection_items','SELECT')
  AND has_table_privilege('authenticated','public.discovery_collections','INSERT')
  AND has_table_privilege('authenticated','public.discovery_collection_items','INSERT'),
  'collection table grants are restricted to authenticated members'
);

SELECT * FROM finish();
ROLLBACK;
