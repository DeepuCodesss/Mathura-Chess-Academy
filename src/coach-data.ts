export type CoachResult = {
  id: string
  year: number
  date: string
  competition: string
  category: string
  outcome: string
  score?: string
  note?: string
  evidence?: { label: string; url: string }[]
  featured?: boolean
}

export type Coach = {
  slug: string
  name: string
  role: string
  credential?: string
  photo: string
  width: number
  height: number
  shortBio: string
  shortBioEmphasis: string
  bio: string
  fideId: string
  fideUrl: string
  ratings: { month: string; standard: number; rapid: number; blitz: number }
  peaks: { through: string; standard: number; rapid: number; blitz: number }
  featuredResult: string
  highlights: CoachResult[]
  responsibilities: { date: string; event: string; role: string }[]
  credentialUrl?: string
  coachingExperience?: { years: number; reported: string; url: string }
}

const shivaResults: CoachResult[] = [
  { id: 'vrindavan-2023', year: 2023, date: '2023', competition: 'Vrindavan Chess Festival', category: 'Below 1600 FIDE Rating Tournament', outcome: 'Best Mathura player', score: '5½ points', note: '₹7,000 prize', evidence: [{ label: 'Prize list', url: 'https://www.scribd.com/document/743141919/Final-Standing-DCC-Below-1600' }] },
  { id: 'holi-cup-2024', year: 2024, date: '23 Mar 2024', competition: 'Mathura Vrindavan Holi Cup All India Rapid', category: '1401–1601 rating group', outcome: '1st in rating group · 5th overall', score: '5½ points', note: '₹1,500 and a trophy', evidence: [{ label: 'Prize list', url: 'https://www.scribd.com/document/1050902632/Final-Rapid-Prizes-List-2024' }] },
  { id: 'bareilly-2024', year: 2024, date: 'Aug 2024', competition: 'Shri Sanjay Agrawal Memorial Open, Bareilly', category: 'Open', outcome: 'Runner-up', score: '6/7 · ₹10,000', evidence: [{ label: 'Profile report', url: 'https://in.linkedin.com/in/shiva-gautam-00a031289' }, { label: 'Event history', url: 'https://www.snoopchess.com/snoop/otb/25174304' }] },
  { id: 'aktu-zonal-2024', year: 2024, date: 'Oct 2024', competition: 'AKTU Zonal Sports Fest', category: 'Chess · GL Bajaj, Mathura', outcome: 'Gold', evidence: [{ label: 'Local report', url: 'https://www.neowebnews.com/page/150/' }] },
  { id: 'aktu-state-2024', year: 2024, date: 'Nov 2024', competition: 'AKTU State Sports Fest, Lucknow', category: 'Boys’ state-level chess · GL Bajaj', outcome: 'Gold', evidence: [{ label: 'Local report', url: 'https://www.neowebnews.com/page/114/?%2F%3Faction=repository_opensearch&count=20&index_id=5166&order=7&pn=1' }, { label: 'Event history', url: 'https://www.snoopchess.com/snoop/otb/25174304' }] },
  { id: 'brij-bhumi-2025', year: 2025, date: '2–3 Aug 2025', competition: '5th Brij Bhumi Challenger Cup', category: 'All India Below 1800 Rapid · 5th among Mathura players', outcome: '4½ points', score: '₹6,000', evidence: [{ label: 'Prize list · page 4', url: 'https://chess-results.com/UploadData.aspx?SNode=S3&Uid=3&lan=1&tnr=1198431#page=4' }] },
  { id: 'osho-2025-shiva', year: 2025, date: '21 Sep 2025', competition: '3rd OSHO Ujhani Open', category: 'Open', outcome: '15th of 104', score: '5/7 · won first four rounds', evidence: [{ label: 'Final standings', url: 'https://s3.chess-results.com/tnr1254210.aspx?lan=1&art=4&SNode=S0' }] },
  { id: 'skillcraft-2026', year: 2026, date: '27–29 Mar 2026', competition: '2nd Skillcraft International, Delhi', category: 'Below 1800 FIDE Classical', outcome: '7th · unbeaten', score: '7½/9 · six wins, three draws', evidence: [{ label: 'Final standings', url: 'https://s3.chess-results.com/tnr1343488.aspx?lan=2&art=4&flag=30&SNode=S0' }, { label: 'Event history', url: 'https://www.snoopchess.com/snoop/otb/25174304' }] },
  { id: 'good-move-2026', year: 2026, date: '12 Apr 2026', competition: '4th Good Move Chess Club Rapid, Mathura', category: 'Open section', outcome: 'Winner', evidence: [{ label: 'Amar Ujala report', url: 'https://www.amarujala.com/uttar-pradesh/mathura/players-make-moves-in-chess-tournament-mathura-news-c-369-1-mt11018-144909-2026-04-13' }, { label: 'Brochure', url: 'https://chess-results.com/UploadData.aspx?SNode=S3&Uid=1&lan=1&tnr=1385856#page=3' }] },
  { id: 'shakti-2026', year: 2026, date: '20–24 Apr 2026', competition: 'Shakti Grandeur 9.0 Open FIDE Rating Tournament, Vadodara', category: 'Main prize list', outcome: '6½ points', score: '₹2,000', evidence: [{ label: 'Prize list', url: 'https://chess-results.com/UploadData.aspx?SNode=S3&Uid=1&lan=3&tnr=1352214#page=1' }] },
  { id: 'rule-chess-2026', year: 2026, date: 'Jun 2026', competition: '1st Rule Chess, Faridabad', category: 'Below 1800', outcome: '3rd · unbeaten', score: '7½/9 · six wins, three draws', evidence: [{ label: 'Final standings', url: 'https://s3.chess-results.com/tnr1430891.aspx?lan=2&art=4&SNode=S0' }] },
  { id: 'neuro-kids-2026', year: 2026, date: 'Aug 2026', competition: 'Neuro Kids Mind Masters Open Rapid, Bareilly', category: 'Open Rapid', outcome: '5th · unbeaten', score: '6/7', evidence: [{ label: 'Crosstable', url: 'https://s3.chess-results.com/tnr1458258.aspx?SNode=S0&art=5&fed=IND&lan=4&turdet=NO' }] },
  { id: 'poonam-team-2026', year: 2026, date: 'Sep 2026', competition: '1st Poonam Arora Memorial Team Championship, Agra', category: 'Team result · Chess Tapasya', outcome: 'Team champion', evidence: [{ label: 'Amar Ujala report', url: 'https://www.amarujala.com/uttar-pradesh/agra/the-chess-tapasya-team-emerged-victorious-in-chess-agra-news-c-365-1-sagr1044-109992-2026-09-23' }] },
  { id: 'poonam-blitz-2026', year: 2026, date: 'Sep 2026', competition: 'Late Poonam Arora Memorial Blitz', category: 'Individual Blitz', outcome: 'Runner-up · unbeaten', score: '4½/5', evidence: [{ label: 'Crosstable', url: 'https://s1.chess-results.com/tnr1501418.aspx?SNode=S0&art=5&lan=1&turdet=YES' }] },
  { id: 'eight-pawn-2026', year: 2026, date: '22 Nov 2026', competition: '1st Eight Pawn Rapid, Mathura', category: 'Rapid', outcome: '6th', score: '5/6', evidence: [{ label: 'Crosstable', url: 'https://s3.chess-results.com/test/tnr1543648.aspx?art=5&lan=15' }] },
  { id: 'dhaniram-2026', year: 2026, date: 'Reported 4 Dec 2026', competition: 'Dhaniram Memorial Open, Ujhani', category: 'Open section', outcome: 'Winner', evidence: [{ label: 'BDN India report', url: 'https://www.bdnindia.com/?p=700076' }] },
  { id: 'shivani-2026', year: 2026, date: '19–20 Dec 2026', competition: '50th Shivani All India Below 1800, Lucknow', category: 'Best Uttar Pradesh Player · 10th overall', outcome: '7 points', score: '₹11,111 and a trophy', evidence: [{ label: 'Prize list', url: 'https://chess-results.com/UploadData.aspx?SNode=S1&Uid=4&lan=28&tnr=1556033#page=4' }, { label: 'Times of India', url: 'https://timesofindia.indiatimes.com/city/lucknow/maharashtras-yash-wins-shivani-open-chess-tourney/articleshow/136903980.cms' }] },
]

const arjunResults: CoachResult[] = [
  { id: 'osho-2025-arjun', year: 2025, date: '21 Sep 2025', competition: '3rd OSHO Ujhani Open', category: 'Open', outcome: '6th of 104 · unbeaten', score: '5½/7', note: 'Four wins, three draws; Arjun and Shiva drew in the final round', evidence: [{ label: 'Final standings', url: 'https://s3.chess-results.com/tnr1254210.aspx?lan=1&art=4&SNode=S0' }], featured: true },
  { id: 'jabalpur-2026', year: 2026, date: '3–4 Jan 2026', competition: '2nd Jabalpur International Open FIDE Rapid', category: '1400–1600 rating group · 35th overall', outcome: '3rd in rating group', score: '6½ points · ₹1,500', evidence: [{ label: 'Prize list · page 2', url: 'https://chess-results.com/UploadData.aspx?SNode=S2&Uid=1&lan=14&tnr=1301095#page=2' }] },
  { id: 'chess-fighters-2026', year: 2026, date: '29 Aug 2026', competition: '1st Chess Fighters Below 1500 Rapid', category: '39 players', outcome: '3rd', score: '4/5 · won first four games', evidence: [{ label: 'Final standings', url: 'https://s3.chess-results.com/tnr1484605.aspx?lan=29&art=4&SNode=S0' }] },
  { id: 'poonam-blitz-arjun-2026', year: 2026, date: 'Sep 2026', competition: 'Late Poonam Arora Memorial Blitz, Agra', category: '35 players', outcome: '6th', score: '4/5 · four wins, one loss', evidence: [{ label: 'Crosstable', url: 'https://s1.chess-results.com/tnr1501418.aspx?SNode=S0&art=5&lan=1&turdet=YES' }] },
]

export const coachProfiles: Coach[] = [
  {
    slug: 'shiva-gautam', name: 'Shiva Gautam', role: 'Chess Coach & AICF Senior National Arbiter', credential: 'AICF Senior National Arbiter',
    photo: '/academy/optimized/02-Shiva-portrait.webp', width: 1102, height: 1427,
    shortBio: 'Winner of the 2026 Medha Manthan All India Below 1700 Rapid Chess Championship, with an undefeated score of 7.5/8.',
    shortBioEmphasis: 'undefeated score of 7.5/8',
    bio: 'Shiva teaches in Hindi and English. He helps students recognise tactics, plan their next move and learn from games they’ve played. His lessons cover openings, middlegame strategy, endgames and tournament preparation.',
    fideId: '25174304', fideUrl: 'https://ratings.fide.com/profile/25174304',
    ratings: { month: 'December 2026', standard: 1766, rapid: 1798, blitz: 1738 },
    peaks: { through: 'December 2026', standard: 1767, rapid: 1798, blitz: 1738 },
    featuredResult: 'medha-manthan-2026', highlights: shivaResults,
    responsibilities: [
      { date: 'Sep 2025', event: 'Good Move Vol. II', role: 'Senior National Arbiter' },
      { date: 'Apr 2026', event: '4th Good Move', role: 'Fair Play Officer' },
      { date: 'Nov 2026', event: '1st Eight Pawn Rapid', role: 'Registration Head' },
    ],
    credentialUrl: 'https://aicf.in/wp-content/uploads/2024/07/JK-2024-1-1-31.pdf',
    coachingExperience: { years: 4, reported: 'December 2026', url: 'https://in.linkedin.com/in/shiva-gautam-00a031289' },
  },
  {
    slug: 'arjun-arora', name: 'Arjun Arora', role: 'Chess Coach & Tournament Organiser', credential: 'Tournament organiser',
    photo: '/academy/optimized/03-Arjun-portrait.webp', width: 1136, height: 1385,
    shortBio: 'FIDE-rated chess player who finished unbeaten among the top six of 104 players at the 2025 OSHO Ujhani Open.',
    shortBioEmphasis: 'unbeaten among the top six of 104 players',
    bio: 'Arjun coaches at Mathura Chess Academy and helps run local chess tournaments, from registration to technical coordination.',
    fideId: '531092837', fideUrl: 'https://ratings.fide.com/profile/531092837',
    ratings: { month: 'December 2026', standard: 1501, rapid: 1468, blitz: 1571 },
    peaks: { through: 'December 2026', standard: 1565, rapid: 1571, blitz: 1571 },
    featuredResult: 'osho-2025-arjun', highlights: arjunResults,
    responsibilities: [
      { date: 'Sep 2025', event: 'Good Move Vol. II', role: 'Technical support' },
      { date: 'Apr 2026', event: '4th Good Move', role: 'Technical Head and judging panel member' },
      { date: 'Aug 2026', event: 'Gwalior practice event', role: 'Contact for updates and corrections' },
      { date: 'Nov 2026', event: '1st Eight Pawn Rapid', role: 'Head Member, organising committee' },
    ],
  },
]

const medhaFeatured: CoachResult = {
  id: 'medha-manthan-2026', year: 2026, date: '10–11 Jan 2026', competition: 'Medha Manthan Challenger Cup, Mathura',
  category: 'All India Below 1700 Rapid', outcome: 'Winner · undefeated', score: '7½/8',
  note: 'Field of over 300 · ₹1,00,111, trophy and medal',
  evidence: [
    { label: 'Tournament', url: 'https://s3.chess-results.com/tnr1307504.aspx?SNode=S0&lan=2' },
    { label: 'GL Bajaj announcement', url: 'https://in.linkedin.com/in/shiva-gautam-00a031289' },
    { label: 'Local report', url: 'https://www.neowebnews.com/page/30/?%2F%3Faction=repository_opensearch&count=20&index_id=187&order=17&pn=1' },
  ], featured: true,
}
coachProfiles[0].highlights.push(medhaFeatured)
const monthNumber: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, July: 7, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 }
function dateOrder(date: string) {
  const normalized = date.replace(/^Reported\s+/, '')
  const month = normalized.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|July|Aug|Sep|Oct|Nov|Dec)\b/)?.[0]
  const day = Number(normalized.match(/^(\d{1,2})\b/)?.[1] || 0)
  return (monthNumber[month || ''] || 0) * 100 + day
}
coachProfiles[0].highlights.sort((a,b)=>b.year-a.year || dateOrder(b.date)-dateOrder(a.date))
