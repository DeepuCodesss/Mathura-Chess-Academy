UPDATE tournaments
SET categories_json = '[{"name":"Category A","ages":["U8","U11","U14"],"minAge":null,"maxAge":null,"ageRules":[{"label":"U8","minAge":0,"maxAge":7},{"label":"U11","minAge":8,"maxAge":10},{"label":"U14","minAge":11,"maxAge":13}]},{"name":"Category B","ages":["U17","U19"],"minAge":null,"maxAge":null,"ageRules":[{"label":"U17","minAge":14,"maxAge":16},{"label":"U19","minAge":17,"maxAge":18}]}]',
    updated_at = CURRENT_TIMESTAMP
WHERE slug = 'january-practice';
