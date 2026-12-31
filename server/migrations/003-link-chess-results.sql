UPDATE tournaments
SET results_a_url = 'https://s2.chess-results.com/tnr1572533.aspx?lan=1&SNode=S0'
WHERE slug = 'january-practice'
  AND results_a_url = '';
