-- Point catalogue experiences at current official URLs (avoid redirect / dead hops).
UPDATE public.experiences
SET
  official_url = 'https://lulworth.com/visit/places-to-visit/durdle-door/',
  normalized_official_url = 'https://lulworth.com/visit/places-to-visit/durdle-door',
  updated_at = now()
WHERE slug = 'durdle-door';

UPDATE public.experiences
SET
  official_url = 'https://visitnorthyorkshire.com/whitby',
  normalized_official_url = 'https://visitnorthyorkshire.com/whitby',
  updated_at = now()
WHERE slug = 'whitby-fish-and-chips';

UPDATE public.experiences
SET
  official_url = 'https://lakedistrict.gov.uk/explore/',
  normalized_official_url = 'https://lakedistrict.gov.uk/explore',
  updated_at = now()
WHERE slug = 'lake-district-weekend';

UPDATE public.experiences
SET
  official_url = 'https://eryri.gov.wales/',
  normalized_official_url = 'https://eryri.gov.wales',
  updated_at = now()
WHERE slug = 'snowdonia-walk';
