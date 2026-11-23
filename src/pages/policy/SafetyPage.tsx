import { Link } from 'react-router-dom'
import { hasOperatorContact } from '../../config/site'
import { FirstYppContact, OperatorContact, PolicyShell, Section } from './PolicyShell'

export function SafetyPage() {
  return (
    <PolicyShell eyebrow="Contact and report abuse" title="Safety & reporting" intro="How to raise a concern about a team, a message, a meeting or anything else on TeamBridge, and who to contact.">
      <Section id="emergency" title="If someone is in immediate danger">
        <p><strong>Contact your local emergency services first.</strong> Then tell a parent or guardian, your coach or another trusted adult. TeamBridge cannot respond to emergencies.</p>
      </Section>

      <Section id="report" title="Report something on TeamBridge">
        <ul>
          <li><strong>A message:</strong> open the conversation and choose <em>Report message</em> next to it, or <em>Report</em> at the top to report the team.</li>
          <li><strong>A team profile, Help Board post or event:</strong> use the <em>Report</em> button on that page.</li>
          <li><strong>To stop contact straight away:</strong> choose <em>Block</em>. Pending requests are withdrawn and no new messages can be sent in either direction.</li>
        </ul>
        <p>Reports go to TeamBridge moderators, never to the team you report. Moderators can see the item you reported so they can act on it.</p>
        {hasOperatorContact() && <p>You can also write to TeamBridge directly: <OperatorContact />.</p>}
      </Section>

      <Section id="youth-protection" title="Youth protection concerns">
        <p>If a concern involves an adult and a young person, such as private one-to-one contact, requests for personal contact details or photos, pressure to meet offline, or any suspected abuse, tell a parent or guardian, your coach and TeamBridge.</p>
        <p>Concerns that involve FIRST program activities can also be reported to FIRST directly. FIRST’s published contact (checked November 2026) is the <FirstYppContact />. TeamBridge is independent of FIRST, so a report on TeamBridge does not reach FIRST automatically.</p>
      </Section>

      <Section id="what-happens" title="What happens after a report">
        <ul>
          <li>A moderator reviews the report and may remove content, pause messaging, suspend a team or contact the team’s coach.</li>
          <li>Where there is a risk of harm to a young person, moderators may share the relevant information with the team’s coach, the appropriate authorities or FIRST Youth Protection.</li>
          <li>The reporting team is not named to the reported team.</li>
        </ul>
      </Section>

      <Section id="rules" title="The rules everyone agrees to">
        <p>Read the <Link to="/code-of-conduct" className="font-medium text-accent hover:underline">Code of Conduct</Link> and the <Link to="/privacy" className="font-medium text-accent hover:underline">Privacy Policy</Link>.</p>
      </Section>
    </PolicyShell>
  )
}
