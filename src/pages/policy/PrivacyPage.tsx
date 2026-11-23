import { SITE } from '../../config/site'
import { IS_LIVE } from '../../live/mode'
import { OperatorContact, PolicyShell, Section } from './PolicyShell'

const Decision = ({ children }: { readonly children: string }) => <span className="rounded bg-danger/10 px-1.5 py-0.5 text-[14px] font-medium text-danger">Decision needed: {children}</span>

export function PrivacyPage() {
  return (
    <PolicyShell eyebrow="Your data" title="Privacy Policy" intro="What TeamBridge collects about teams, who can see it, and the choices you have.">
      <Section id="who" title="Who we are">
        <p>{SITE.disclaimer}</p>
        <p>Responsible for your data: {SITE.operatorName ? SITE.operatorName : <Decision>legal person or organisation operating TeamBridge</Decision>}. Contact: <OperatorContact />.</p>
      </Section>

      <Section id="accounts" title="Team accounts, not student accounts">
        <p>TeamBridge accounts belong to teams. A coach or adult team lead must approve the team’s contact address and is expected to be involved whenever mentorship is arranged. We do not ask for student names, birth dates, home addresses or personal phone numbers.</p>
      </Section>

      <Section id="collect" title="What we collect">
        <ul>
          <li><strong>Team profile:</strong> team name and number, country and city, time zone, languages, experience, skills offered and needed, equipment and software, weekly availability, mentoring capacity.</li>
          <li><strong>Private team contact:</strong> one team or coach-managed email address and the coach’s confirmation.</li>
          <li><strong>Workspace members:</strong> display names and roles your team chooses to add.</li>
          <li><strong>Activity:</strong> connection requests, messages and attachments, meeting proposals and links, Help Board posts, event registrations, reports and blocks.</li>
          <li><strong>Settings:</strong> notification and digest preferences, display settings.</li>
        </ul>
      </Section>

      <Section id="visibility" title="Who can see it">
        <ul>
          <li><strong>Everyone using TeamBridge:</strong> team profiles (city-level location only), Help Board posts and replies, approved events, and solutions a team chose to publish.</li>
          <li><strong>The two teams in a conversation or connection:</strong> messages, attachments, meeting details, shared goals and notes.</li>
          <li><strong>Your team only:</strong> the private contact address, workspace members, private notes and preferences.</li>
          <li><strong>Moderators:</strong> items that someone reports, so they can act on them.</li>
        </ul>
        <p>We do not sell data, show advertising or use data for purposes unrelated to helping teams. Awards and competition results are never used for matching.</p>
      </Section>

      <Section id="storage" title="Where data is kept and for how long">
        {IS_LIVE
          ? <p>Accounts, team profiles, messages, Help Board posts and reports are stored with Supabase, our database host, and the site is served by Vercel. Display settings and saved items stay in your browser. <Decision>database region, and retention periods for messages, reports and closed accounts</Decision></p>
          : <p>In this demo everything stays in your own browser and nothing is sent to a server.</p>}
      </Section>

      <Section id="choices" title="Your choices">
        <ul>
          <li>Edit your team profile and preferences at any time.</li>
          <li>Block another team, mute conversations and turn notifications off.</li>
          <li>Delete your account yourself under Team settings → Your account. A team where you are the only member is closed and hidden; its messages and any safety reports are kept so moderators can act on concerns.</li>
          <li>Ask for a copy of your team’s data through the contact above.</li>
        </ul>
        <p><Decision>which data-protection laws apply (for example GDPR, UK GDPR, COPPA, UAE PDPL) and the resulting rights, consent age and parental-consent process</Decision></p>
      </Section>

      <Section id="changes" title="Changes">
        <p>We will show the policy version ({SITE.policyVersion}) and ask teams to accept important changes.</p>
      </Section>
    </PolicyShell>
  )
}
