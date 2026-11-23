import { Link } from 'react-router-dom'
import { SITE } from '../../config/site'
import { PolicyShell, Section } from './PolicyShell'

export function ConductPage() {
  return (
    <PolicyShell eyebrow="Community rules" title="Code of Conduct" intro="TeamBridge connects teams so they can learn from each other. These rules apply to every team, coach, mentor and student who uses it, in messages, meetings, posts and events arranged here.">
      <Section id="gp" title="Gracious Professionalism">
        <p>FTC teams already work by Gracious Professionalism®: compete hard, treat each other with respect and kindness, and help others even when you are rivals. We expect the same on TeamBridge.</p>
        <ul>
          <li>Be patient with rookie teams. Every question is a fair question.</li>
          <li>Share knowledge freely, and give credit when you use another team’s idea, code or design.</li>
          <li>Disagree about engineering, never about people.</li>
          <li>Be honest about what your team can offer, your availability and the results of your tests.</li>
        </ul>
      </Section>

      <Section id="youth-safety" title="Keeping young people safe">
        <p>Most people on TeamBridge are students under 18. Adults (coaches, mentors and volunteers) must follow the youth protection rules of their own program and organisation, including FIRST’s Youth Protection Program where it applies, as well as these rules:</p>
        <ul>
          <li><strong>No private one-to-one contact between an adult and a student.</strong> Keep conversations in team-to-team channels, with a coach or another adult able to see them.</li>
          <li><strong>Video calls that involve students include at least two adults</strong>, or take place in a team setting with a coach present.</li>
          <li>Keep conversations about robotics, team activities and logistics.</li>
          <li>Do not ask for, or share, a student’s personal phone number, personal email, social media, home address, school schedule or photos.</li>
          <li>Do not move a conversation off TeamBridge to private apps or disappearing messages.</li>
          <li>Never arrange to meet in person someone you only know online without the coaches of both teams arranging it.</li>
          <li>Get consent from a parent or guardian before posting photos or video of students.</li>
        </ul>
      </Section>

      <Section id="not-allowed" title="Not allowed">
        <ul>
          <li>Harassment, bullying, threats, discrimination or hateful content.</li>
          <li>Sexual content, or content promoting alcohol, drugs, vaping or gambling.</li>
          <li>Impersonating another team, a coach, FIRST or anyone else, or claiming to speak for FIRST.</li>
          <li>Spam, advertising, or collecting other teams’ information for purposes unrelated to helping teams.</li>
          <li>Sharing another person’s private information.</li>
          <li>Posting another team’s code, CAD or documents without permission.</li>
        </ul>
      </Section>

      <Section id="enforcement" title="If the rules are broken">
        <p>Moderators may remove content, pause messaging, suspend or remove a team, and contact the team’s coach. Where a young person may be at risk, we may also share information with the relevant authorities or with FIRST Youth Protection.</p>
        <p>Something wrong? <Link to="/safety" className="font-medium text-accent hover:underline">Report it here</Link>.</p>
      </Section>

      <p className="text-[13px] text-muted">{SITE.trademark}</p>
    </PolicyShell>
  )
}
