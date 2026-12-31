UPDATE tournaments
SET registration_mode = 'native',
    eligibility_cutoff = starts,
    updated_at = CURRENT_TIMESTAMP
WHERE slug = 'january-practice'
  AND status IN ('published', 'open');
