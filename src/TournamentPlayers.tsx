import { useMemo, useState } from 'react'

type Player = { name: string; fideId?: string; aicfId?: string; sex?: string; title?: string; rating?: number | null; ratingKind?: string; club?: string; category?: string; group?: string; ratings?: { standard?: number | null; rapid?: number | null; blitz?: number | null; source?: string; asOf?: string } | null; rank?: number | null; points?: number | null; tieBreaks?: { name: string; value: string }[] }
const input = 'mt-1 min-h-11 w-full min-w-0 rounded border border-rule bg-paper px-3 py-2 text-base'
function ratingText(player: Player) {
  if (player.rating != null) {
    const kind = player.ratingKind === 'standard' || player.ratingKind === 'classical' ? 'Standard' : player.ratingKind === 'rapid' ? 'Rapid' : player.ratingKind === 'blitz' ? 'Blitz' : player.ratingKind === 'online-unknown' ? 'Online · Chess.com' : player.ratingKind || 'Source reported'
    return `${player.rating} · ${kind}`
  }
  const ratings = [['Standard', player.ratings?.standard], ['Rapid', player.ratings?.rapid], ['Blitz', player.ratings?.blitz]].filter(([, value]) => value != null).map(([label, value]) => `${value} ${label}`)
  return ratings.length ? `${ratings.join(' · ')}${player.ratings?.source ? ` · ${player.ratings.source}` : ''}` : 'Unrated'
}

export function TournamentPlayers({ players, loading, error }: { players: Player[]; loading: boolean; error: string }) {
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [limit, setLimit] = useState(40)
  const groups = useMemo(() => [...new Set(players.map(player => player.group).filter((value): value is string => Boolean(value)))].sort(), [players])
  const filtered = useMemo(() => players.filter(player => (!group || player.group === group) && `${player.name} ${player.group || ''} ${player.category || ''}`.toLowerCase().includes(search.trim().toLowerCase())), [players, group, search])
  const visible = filtered.slice(0, limit)
  const message = error ? 'The player list could not be loaded. Please try again.' : loading ? 'Loading the player list…' : 'No player list has been published yet.'
  const hasRating = players.some(player => player.rating != null || player.ratings)
  const hasPlayedResults = players.some(player => player.points != null || Boolean(player.tieBreaks?.length))
  const hasRank = hasPlayedResults && players.some(player => player.rank != null)
  const hasSex = players.some(player => player.sex)
  const hasFide = players.some(player => player.fideId)
  const hasAicf = players.some(player => player.aicfId)
  const hasClub = players.some(player => player.club)
  return <div className="mt-4 min-w-0">
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(180px,.55fr)]">
      <label className="block min-w-0 text-sm font-bold">Find a player<input className={input} value={search} onChange={event => { setSearch(event.target.value); setLimit(40) }} placeholder="Name, section or age group" /></label>
      {groups.length > 1 && <label className="block min-w-0 text-sm font-bold">Section<select className={input} value={group} onChange={event => { setGroup(event.target.value); setLimit(40) }}><option value="">All sections</option>{groups.map(item => <option key={item}>{item}</option>)}</select></label>}
    </div>
    {!filtered.length ? <p role="status" className="mt-4 rounded border border-rule bg-white px-4 py-7 text-center text-muted">{search || group ? 'No matching players.' : message}</p> : <>
      <ul className="mt-4 grid gap-2 md:hidden" aria-label="Published players">
        {visible.map((player, index) => <li key={`${player.name}-${player.group}-${index}`} className="min-w-0 rounded border border-rule bg-white p-4">
          <div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{player.name}{player.title && <span className="ml-1 text-xs font-bold text-terracotta">{player.title}</span>}</p><p className="mt-1 text-sm text-muted">{[player.group, player.category].filter(Boolean).filter((item, index, array) => array.indexOf(item) === index).join(' · ') || 'Section not reported'}</p></div>{hasPlayedResults && (player.rank != null || player.points != null) && <p className="shrink-0 rounded bg-surface px-2 py-1 text-sm font-bold tabular-nums">{player.rank != null ? `#${player.rank}` : `${player.points} pts`}</p>}</div>
          {hasPlayedResults && player.points != null && player.rank != null && <p className="mt-2 text-sm">Points: <strong>{player.points}</strong></p>}
          {(player.sex || player.fideId || player.aicfId || player.club || player.rating != null || player.ratings || player.tieBreaks?.length) && <details className="mt-2 border-t border-rule pt-2"><summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold underline underline-offset-4">Player details</summary><dl className="grid grid-cols-2 gap-3 pt-2 text-sm">{player.sex && <Info label="Sex">{player.sex}</Info>}{player.fideId && <Info label="FIDE ID">{player.fideId}</Info>}{player.aicfId && <Info label="AICF ID">{player.aicfId}</Info>}{(player.rating != null || player.ratings) && <Info label="Rating">{ratingText(player)}</Info>}{player.club && <Info label="Club">{player.club}</Info>}{player.tieBreaks?.length ? <Info label="Tie-breaks">{player.tieBreaks.map(item => `${item.name}: ${item.value}`).join(' · ')}</Info> : null}</dl></details>}
        </li>)}
      </ul>
      <div className="mt-4 hidden min-w-0 rounded-lg border border-rule bg-white md:block">
        <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Published player table. Scroll horizontally for additional details.">
          <table className="w-full border-collapse text-left text-sm"><thead className="bg-ink text-white"><tr>{hasRank && <th scope="col" className="px-3 py-3">Rank</th>}<th scope="col" className="px-3 py-3">Player</th><th scope="col" className="px-3 py-3">Section</th><th scope="col" className="px-3 py-3">Age group</th>{hasSex && <th scope="col" className="px-3 py-3">Sex</th>}{hasFide && <th scope="col" className="px-3 py-3">FIDE ID</th>}{hasAicf && <th scope="col" className="px-3 py-3">AICF ID</th>}{hasRating && <th scope="col" className="px-3 py-3">Rating</th>}{hasPlayedResults && <th scope="col" className="px-3 py-3">Points / tie-breaks</th>}{hasClub && <th scope="col" className="px-3 py-3">Club</th>}</tr></thead>
            <tbody>{visible.map((player, index) => <tr key={`${player.name}-${player.group}-${index}`} className="border-b border-rule odd:bg-white even:bg-paper/70 hover:bg-gold/10">{hasRank && <td className="px-3 py-3 font-bold tabular-nums">{player.rank ?? '?'}</td>}<td className="px-3 py-3 font-semibold">{player.name}{player.title && <span className="ml-1 text-xs font-bold text-terracotta">{player.title}</span>}</td><td className="px-3 py-3">{player.group || '?'}</td><td className="px-3 py-3">{player.category || '?'}</td>{hasSex && <td className="px-3 py-3 capitalize">{player.sex || '?'}</td>}{hasFide && <td className="px-3 py-3 tabular-nums">{player.fideId || '?'}</td>}{hasAicf && <td className="px-3 py-3 tabular-nums">{player.aicfId || '?'}</td>}{hasRating && <td className="px-3 py-3">{ratingText(player)}</td>}{hasPlayedResults && <td className="px-3 py-3">{player.points ?? '?'}{player.tieBreaks?.length ? <span className="mt-1 block text-xs text-muted">{player.tieBreaks.map(item => `${item.name}: ${item.value}`).join(' ? ')}</span> : null}</td>}{hasClub && <td className="px-3 py-3">{player.club || '?'}</td>}</tr>)}</tbody>
          </table>
        </div>
      </div>
      {filtered.length > visible.length && <button type="button" className="mt-3 inline-flex min-h-11 rounded border border-rule px-4 font-semibold hover:bg-surface" onClick={() => setLimit(value => value + 40)}>Show 40 more players ({filtered.length - visible.length} remaining)</button>}
    </>}
  </div>
}
function Info({ label, children }: { label: string; children: React.ReactNode }) { return <div className="min-w-0"><dt className="text-xs font-bold uppercase tracking-wide text-terracotta">{label}</dt><dd className="mt-1 break-words">{children}</dd></div> }
