import { Link } from 'react-router-dom'
import { SITE, operatorLabel } from '../../config/site'
import { OperatorContact, PolicyShell, Section } from './PolicyShell'

export function TermsPage() {
  return (
    <PolicyShell eyebrow="The agreement" title="Terms of Use" intro="The terms you accept when you create a TeamBridge account. They sit alongside the Code of Conduct and the Privacy Policy.">
      <Section id="about" title="About TeamBridge">
        <p>TeamBridge helps FIRST Tech Challenge teams find each other for mentoring, technical help, design reviews, Build Circles and workshops. It is run by {operatorLabel()} and is free to use.</p>
        <p>{SITE.trademark}</p>
      </Section>

      <Section id="eligibility" title="Who can use it">
        <ul>
          <li>You must be 18 or over, and a coach, mentor or other adult volunteer working with an FTC team.</li>
          <li>You must follow the youth protection rules of your program and organisation, including FIRST’s Youth Protection Program where it applies.</li>
          <li>Give accurate information about yourself and your team, and keep your sign-in email secure. You are responsible for what happens under your account.</li>
          <li>Each person uses their own account. Students take part through their team, with adults present, never through an account of their own.</li>
        </ul>
      </Section>

      <Section id="teams" title="Teams and verification">
        <p>A team you register stays hidden until a moderator confirms it with the team’s coach. Team owners and coaches decide who joins the team on TeamBridge and must remove people who no longer work with the team. Records such as messages and posts belong to the team, so they stay with it when a member leaves.</p>
      </Section>

      <Section id="conduct" title="How you use it">
        <p>Follow the <Link to="/code-of-conduct" className="font-medium link">Code of Conduct</Link>. In particular, you must not:</p>
        <ul>
          <li>contact young people privately, ask for their personal contact details or photos, or move conversations to private channels;</li>
          <li>post personal information about students, or anything unlawful, harmful, harassing, misleading or that infringes someone else’s rights;</li>
          <li>send spam, advertise, or collect other users’ information;</li>
          <li>try to get around verification, blocks, rate limits or other safety and security measures, or access data that is not yours.</li>
        </ul>
      </Section>

      <Section id="content" title="What you post">
        <p>You keep ownership of what your team posts. You allow TeamBridge to store it and show it to the people it is shared with, as the Privacy Policy describes, for as long as it is kept there. Only post material your team has the right to share, and credit other teams whose ideas, code or designs you use.</p>
        <p>Advice from other teams, including on the Help Board and in design reviews, is community advice. It is not an official ruling, and you decide whether to use it. For game rules and inspection, the current official FIRST materials always apply.</p>
      </Section>

      <Section id="meetings" title="Meetings and events">
        <p>TeamBridge helps teams arrange calls, circle meetings and workshops but does not host them. Teams and hosts are responsible for running them safely, including having at least two adults present on calls with students and following the rules of any venue.</p>
      </Section>

      <Section id="moderation" title="Moderation">
        <p>Moderators may remove content, pause messaging, suspend a team or close an account that breaks these terms or the Code of Conduct, or that puts anyone at risk. Where it is safe to do so, we tell the team’s coach why. See <Link to="/safety" className="font-medium link">Safety &amp; reporting</Link>.</p>
      </Section>

      <Section id="service" title="The service">
        <p>We work to keep TeamBridge available, accurate and secure, but we provide it as it is and cannot promise it will always be available or error-free. We may change or end features, and will tell you in advance where we reasonably can. To the extent the law allows, TeamBridge is not liable for indirect losses or for what other teams do or say. Nothing in these terms limits any rights you have under the law where you live.</p>
      </Section>

      <Section id="ending" title="Ending your use">
        <p>You can stop using TeamBridge and delete your account at any time under Team settings → Your account. We may close accounts as described under Moderation.</p>
      </Section>

      <Section id="changes" title="Changes and contact">
        <p>This is version {SITE.policyVersion}, effective {SITE.policyEffectiveDate}. If we make an important change, we will ask you to accept the new version before you continue. Questions: <OperatorContact />.</p>
      </Section>
    </PolicyShell>
  )
}
