import { LegalPage, LegalSection } from "./LegalPage";

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="July 8, 2026">
      <LegalSection heading="1. Introduction">
        <p>
          This privacy policy ("policy") will help you understand how LeaguePlay ("us", "we",
          "our") uses and protects the data you provide to us when you visit and use
          leagueplay.gg ("service").
        </p>
        <p>
          We reserve the right to change this policy at any given time, of which you will be
          promptly updated. If you want to make sure that you are up to date with the latest
          changes, we advise you to frequently visit this page. Material changes will be
          reflected in the "Last updated" date above.
        </p>
      </LegalSection>

      <LegalSection heading="2. What User Data We Collect">
        <p>When you visit and use the service, we may collect the following data:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your IP address, browser/device type, and timestamps (standard web server logs).</li>
          <li>
            <span className="text-paper">Account information:</span> username, email address,
            password (stored as a salted hash, never in plain text), and optional gamertag,
            avatar, and header photo.
          </li>
          <li>
            <span className="text-paper">Activity data:</span> teams you join, matches you play
            or submit results for, ladder standings, disputes, and similar competitive activity.
          </li>
          <li>
            <span className="text-paper">Preferences:</span> interface choices such as your
            selected game, platform, and region.
          </li>
          <li>
            <span className="text-paper">Payment data:</span> if you purchase credits or a
            Premium subscription, payment is handled by our payment processor. We store a record
            of the transaction (amount, date, plan) and your resulting credit balance or
            subscription status — we do not store your full card number.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. Why We Collect Your Data">
        <p>We are collecting your data for several reasons:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>To operate core features: ladders, matches, disputes, rankings, and notifications.</li>
          <li>To authenticate you and keep your account secure.</li>
          <li>To better understand your needs and improve our services.</li>
          <li>To process credit purchases and Premium subscriptions.</li>
          <li>To detect and prevent cheating, fraud, and abuse.</li>
          <li>To communicate with you about your account or the service.</li>
          <li>
            To send you promotional emails containing information we think you will find
            interesting — only if you agree to receive them.
          </li>
          <li>To customize the service according to your preferences.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Safeguarding and Securing the Data">
        <p>
          LeaguePlay is committed to securing your data and keeping it confidential. We work to
          prevent data theft, unauthorized access, and disclosure using industry-standard
          measures: password hashing, encrypted connections, and access controls. No method of
          transmission or storage is completely secure, and we cannot guarantee absolute
          security.
        </p>
      </LegalSection>

      <LegalSection heading="5. Cookies & Local Storage">
        <p>
          We use a single httpOnly cookie to hold your refresh token, which keeps you signed in.
          We use your browser's local storage to remember interface preferences (like your
          selected game, platform, and region). We do not use third-party advertising or
          tracking cookies.
        </p>
        <p>
          Cookies do not allow us to gain control of your computer in any way. If you want to
          disable cookies, you can do so in your browser's settings — note that disabling the
          sign-in cookie will log you out.
        </p>
      </LegalSection>

      <LegalSection heading="6. Links to Other Websites">
        <p>
          The service may contain links that lead to other websites. If you click on these
          links, LeaguePlay is not responsible for your data and privacy protection on those
          sites — visiting them is not governed by this policy. Make sure to read the privacy
          policy of any website you go to from ours.
        </p>
      </LegalSection>

      <LegalSection heading="7. Sharing of Information">
        <p>
          LeaguePlay will not lease, sell, or distribute your personal information to third
          parties unless we have your permission or the law requires us to. We share data only
          with:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Service providers who help us operate the service (e.g. hosting, payment processing), under confidentiality obligations.</li>
          <li>Other users, to the extent you choose to make information public (username, gamertag, avatar, team, match history, dispute statements).</li>
          <li>Authorities, where required by law or to protect the rights, safety, or property of LeaguePlay or others.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="8. Restricting the Collection of Your Personal Data">
        <p>
          You might wish to restrict the use and collection of your personal data. You can:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Leave optional profile fields (gamertag, avatar, header photo) empty.</li>
          <li>Decline promotional email when given the choice.</li>
          <li>
            Contact us at privacy@leagueplay.gg if you have already agreed to share information
            and want to change that — we will be happy to do so.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="9. Data Retention">
        <p>
          We retain account and activity data for as long as your account is active, and for a
          reasonable period afterward to comply with legal obligations, resolve disputes, and
          enforce our agreements. You may request deletion as described below.
        </p>
      </LegalSection>

      <LegalSection heading="10. Your Rights">
        <p>
          Depending on your location, you may have the right to access, correct, export, or
          delete your personal information, or to object to certain processing. To exercise
          these rights, contact privacy@leagueplay.gg.
        </p>
      </LegalSection>

      <LegalSection heading="11. Children's Privacy">
        <p>
          The service is not directed at children under 13, and we do not knowingly collect
          personal information from them. If you believe a child has provided us information,
          contact us and we will delete it.
        </p>
      </LegalSection>

      <LegalSection heading="12. International Users">
        <p>
          Your information may be processed in countries other than your own, which may have
          different data protection laws than your jurisdiction.
        </p>
      </LegalSection>

      <LegalSection heading="13. Contact">
        <p>Questions about this policy? Contact privacy@leagueplay.gg.</p>
      </LegalSection>
    </LegalPage>
  );
}
