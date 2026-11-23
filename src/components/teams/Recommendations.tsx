import { useMemo, useState } from 'react'
import { SUBREGIONS, countryName, subregionOf } from '../../data/places'
import { recommend } from '../../lib/matching'
import type { MatchResult } from '../../lib/matching'
import { useDemo } from '../../state/DemoProvider'
import { discoverableTeams } from '../../state/selectors'
import { EmptyState } from '../ui/Layout'
import { ConnectionRequestModal } from './ConnectionRequestModal'
import { TeamCard } from './TeamCard'

function Group({ title, subtitle, matches, empty, onRequest }: { readonly title: string; readonly subtitle: string; readonly matches: readonly MatchResult[]; readonly empty: string; readonly onRequest: (id: string) => void }) {
  return (
    <section>
      <h3 className="text-xl font-semibold">{title}</h3>
      <p className="mt-0.5 mb-4 text-sm text-muted">{subtitle}</p>
      {matches.length === 0 ? (
        <EmptyState icon="globe" title="No matches in this group yet" body={empty} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {matches.map((m) => <TeamCard key={m.team.id} match={m} onRequest={onRequest} />)}
        </div>
      )}
    </section>
  )
}

export function Recommendations() {
  const { state, me } = useDemo()
  const [requestFor, setRequestFor] = useState<string | null>(null)
  const recs = useMemo(() => recommend(me, discoverableTeams(state)), [me, state])
  const region = subregionOf(me.country)

  return (
    <div className="space-y-10">
      <Group
        title="Near you"
        subtitle={`Teams in ${countryName(me.country)}${region ? ` or elsewhere in ${SUBREGIONS[region]}` : ''} who offer something you need.`}
        matches={recs.nearby}
        empty="No nearby demo teams offer what you need yet — international teams below can still help remotely."
        onRequest={setRequestFor}
      />
      <Group
        title="International matches"
        subtitle="Teams in other regions who can help remotely."
        matches={recs.international}
        empty="Try adding more areas where you need help."
        onRequest={setRequestFor}
      />
      <ConnectionRequestModal teamId={requestFor} onClose={() => setRequestFor(null)} />
    </div>
  )
}
