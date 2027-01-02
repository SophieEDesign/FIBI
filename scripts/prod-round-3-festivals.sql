-- Round 3 re-check: 2027 dates or a usually-held note for 11 festivals.
-- Leaves the 8 festivals on Your 2027 festival bucket list unchanged.

UPDATE experiences SET
  start_date = '2027-08-04',
  end_date = '2027-08-08',
  recurrence_note = 'Usually held in early August.',
  updated_at = now()
WHERE slug = 'boardmasters';

UPDATE experiences SET
  start_date = '2027-08-19',
  end_date = '2027-08-22',
  recurrence_note = 'Usually held in August.',
  updated_at = now()
WHERE slug = 'purbeck-valley-folk-festival';

UPDATE experiences SET
  start_date = '2027-07-03',
  end_date = '2027-07-04',
  recurrence_note = 'Usually held in early July.',
  updated_at = now()
WHERE slug = 'dorset-seafood-festival';

UPDATE experiences SET
  start_date = '2027-07-29',
  end_date = '2027-08-01',
  recurrence_note = 'Usually held from late July into August.',
  updated_at = now()
WHERE slug = 'wickham-festival';

UPDATE experiences SET
  start_date = '2027-05-16',
  end_date = '2027-05-16',
  recurrence_note = 'Usually held on the third Sunday in May.',
  updated_at = now()
WHERE slug = 'alresford-watercress-festival';

UPDATE experiences SET
  start_date = '2027-03-15',
  end_date = '2027-03-19',
  recurrence_note = 'Main days usually 15–19 March; mascletàs from 1 March.',
  updated_at = now()
WHERE slug = 'las-fallas';

UPDATE experiences SET
  start_date = '2027-02-04',
  end_date = '2027-02-10',
  recurrence_note = 'Usually held in February.',
  updated_at = now()
WHERE slug = 'sitges-carnival';

UPDATE experiences SET
  start_date = '2027-04-13',
  end_date = '2027-04-18',
  recurrence_note = 'Usually held in April, two weeks after Holy Week.',
  updated_at = now()
WHERE slug = 'feria-de-abril';

UPDATE experiences SET
  start_date = '2027-01-23',
  end_date = '2027-02-09',
  recurrence_note = 'Usually held from late January into February.',
  updated_at = now()
WHERE slug = 'venice-carnival';

UPDATE experiences SET
  start_date = '2027-04-27',
  end_date = '2027-04-27',
  recurrence_note = 'Usually held on 27 April.',
  updated_at = now()
WHERE slug = 'amsterdam-king-s-day';

UPDATE experiences SET
  start_date = NULL,
  end_date = NULL,
  recurrence_note = 'Usually held from late November to just before Christmas.',
  updated_at = now()
WHERE slug = 'winchester-cathedral-christmas-market';

UPDATE saved_items si
SET
  event_start_date = e.start_date,
  event_end_date = e.end_date,
  recurrence_note = e.recurrence_note
FROM experiences e
WHERE si.experience_id = e.id
  AND e.slug IN (
    'boardmasters',
    'purbeck-valley-folk-festival',
    'dorset-seafood-festival',
    'wickham-festival',
    'alresford-watercress-festival',
    'las-fallas',
    'sitges-carnival',
    'feria-de-abril',
    'venice-carnival',
    'amsterdam-king-s-day',
    'winchester-cathedral-christmas-market'
  );
