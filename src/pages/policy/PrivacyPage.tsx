import { Link } from 'react-router-dom'
import { SITE, operatorLabel } from '../../config/site'
import { OperatorContact, PolicyShell, Section } from './PolicyShell'

export function PrivacyPage() {
  return (
    <PolicyShell eyebrow="Your data" title="Privacy Policy" intro="What TeamBridge collects, why, who can see it, how long we keep it and the rights you have. Written to the standard of the EU and UK General Data Protection Regulation (GDPR), which also meets the UAE Personal Data Protection Law.">
      <Section id="who" title="Who we are">
        <p>TeamBridge is run by {operatorLabel()}, which is responsible for (the “controller” of) the personal data described here. Contact: <OperatorContact />.</p>
      </Section>

      <Section id="accounts" title="Accounts are for adults; students take part through their team">
        <p>Only adults (18 or over) can create an account: coaches and adult mentors who confirm they follow their program’s youth protection rules. Students do not have accounts and we do not ask for student names, birth dates, home addresses or personal phone numbers. Please do not post personal information about students anywhere on TeamBridge. If we learn that an account belongs to someone under 18, we close it and delete its personal data.</p>
      </Section>

      <Section id="collect" title="What we collect">
        <ul>
          <li><strong>Your account:</strong> email address (used to sign in), display name, whether you are a coach or mentor, your confirmations that you are an adult and follow youth protection rules, and which version of these policies you accepted and when.</li>
          <li><strong>Team profile:</strong> team name and number, country and city (never a street address), time zone, languages, experience, skills offered and needed, equipment and software, weekly availability, mentoring capacity and workshop interests.</li>
          <li><strong>Private team contact:</strong> one team or coach-managed email address, and the coach’s confirmation.</li>
          <li><strong>Team members:</strong> which accounts belong to a team and their roles.</li>
          <li><strong>What your team does on TeamBridge:</strong> connection requests, messages and attachments, meeting proposals and links, Help Board posts, design reviews and feedback, Build Circle posts and meetings, workshop proposals and registrations, topic requests, follow-ups, your team journey, reports and blocks.</li>
          <li><strong>Parts Bank and letters:</strong> parts your team lists or needs, requests and handovers, a short description of your team’s situation if you ask for parts, and acknowledgement letters with their logos, the signer’s name, role and drawn or typed signature.</li>
          <li><strong>Technical data:</strong> our hosting and database providers keep short-lived security logs (such as IP address and time of a request) to run and protect the service.</li>
        </ul>
        <p>We do not use advertising, analytics or tracking tools, and we do not buy data about you.</p>
      </Section>

      <Section id="why" title="Why we use it, and our legal basis">
        <ul>
          <li><strong>To provide TeamBridge</strong> (sign-in, team profiles, matching, messages, meetings, reviews, circles, workshops): necessary to perform our agreement with you, the <Link to="/terms" className="font-medium link">Terms of Use</Link>.</li>
          <li><strong>To keep young people and teams safe</strong> (verifying teams, moderation, reports, blocks, rate limits, security logs): our legitimate interest, and yours, in a safe service, and where it applies our legal obligations.</li>
          <li><strong>To send sign-in links:</strong> necessary to perform our agreement with you. We do not send marketing email.</li>
        </ul>
        <p>Matching uses only what teams enter about themselves. Awards and competition results are never used, and no automated decision has legal or similar effects on anyone.</p>
      </Section>

      <Section id="visibility" title="Who can see it">
        <ul>
          <li><strong>Signed-in teams:</strong> verified team profiles (city-level location only), Help Board posts and replies, public design reviews and their feedback, Build Circle names and purposes, workshop topic requests, approved workshops and events, and follow-ups a team chose to publish.</li>
          <li><strong>The teams involved:</strong> messages, attachments, meeting details, shared goals and notes (the two teams in a conversation or connection); private design reviews (the team and the teams it invites); a circle’s discussion, resources and meetings (its member teams); workshop joining details (the host and teams with a confirmed place); acknowledgement letters (the two teams). Anyone with a signed letter’s verification code can see that letter’s text, team names and signer.</li>
          <li><strong>Your team only:</strong> the private contact address, team members, private actions, your Parts Bank situation description (also read by moderators acting as Parts Bank coordinators), your team journey, unpublished follow-ups and your preferences.</li>
          <li><strong>Moderators:</strong> teams waiting for verification (including their contact address, to confirm them with the coach), workshop proposals, and items that someone reports. Moderators cannot read conversations unless a message in them is reported.</li>
        </ul>
        <p>Visitors who are not signed in see only the home page and these policies. We never sell personal data or share it for advertising.</p>
      </Section>

      <Section id="providers" title="Service providers and international transfers">
        <p>We use <strong>Supabase</strong> to store data and handle sign-in (including sending sign-in emails) and <strong>Vercel</strong> to serve the website. They process data only on our instructions, under data processing agreements. Their servers may be outside your country; where data leaves the EU, UK or UAE, the transfer is protected by the European Commission’s standard contractual clauses or an equivalent safeguard.</p>
        <p>We may disclose information if the law requires it, or to protect someone from serious harm (for example to a team’s coach, the appropriate authorities or FIRST Youth Protection, as the <Link to="/safety" className="font-medium link">Safety page</Link> explains).</p>
      </Section>

      <Section id="retention" title="How long we keep it">
        <ul>
          <li><strong>Your account</strong> is kept until you delete it. Deleting it removes your profile, email address and team memberships straight away.</li>
          <li><strong>Team records</strong> (profile, messages, posts, reviews, circles, events) belong to the team and stay while the team exists, because the other teams in those conversations and projects rely on them. Messages you wrote stay in the team’s conversations but are no longer linked to your account.</li>
          <li><strong>A team whose last member leaves</strong> is closed and hidden at once. Its records are kept for up to 12 months so moderators can act on safety concerns, then deleted.</li>
          <li><strong>Reports and moderation records</strong> are kept for up to 2 years after a report is closed, or longer if needed for an ongoing safety concern or a legal claim.</li>
          <li><strong>Security logs</strong> kept by our providers are deleted on their own short schedules.</li>
          <li><strong>Settings stored in your browser</strong> stay until you sign out or clear your browser data.</li>
        </ul>
      </Section>

      <Section id="rights" title="Your rights">
        <p>You can ask to access, correct, delete or receive a copy of your personal data, to restrict or object to how we use it, and to withdraw any consent you gave. Many of these you can do yourself at any time:</p>
        <ul>
          <li>Edit your team profile under <strong>Preferences</strong> and your team’s members under <strong>Team settings</strong>.</li>
          <li>Download your data, or delete your account, under <strong>Team settings → Your account</strong>.</li>
          <li>Block another team, mute conversations and choose which notifications you see.</li>
        </ul>
        <p>For anything else, contact us (<OperatorContact />). We reply within one month. You also have the right to complain to a data protection authority, such as the one where you live or work.</p>
      </Section>

      <Section id="cookies" title="Cookies and storage on your device">
        <p>TeamBridge uses no cookies for advertising or analytics. It stores a few things in your browser that the service needs to work: your sign-in session, the team you were viewing, your display and notification preferences, saved items and your light or dark theme. Because these are strictly necessary or chosen by you, we do not show a cookie banner. Signing out removes your session.</p>
      </Section>

      <Section id="security" title="Security">
        <p>All traffic is encrypted. Every table in our database is protected by row-level security, so each request is checked against the signed-in person’s teams before any data is returned or changed. New teams are checked by a moderator before they can contact anyone, and sending is rate-limited to prevent abuse. No system is perfectly secure: if you find a vulnerability, please tell us privately (<OperatorContact />).</p>
      </Section>

      <Section id="changes" title="Changes to this policy">
        <p>This is version {SITE.policyVersion}, effective {SITE.policyEffectiveDate}. If we make an important change, we will show it in TeamBridge and ask you to accept the new version before you continue.</p>
      </Section>
    </PolicyShell>
  )
}
