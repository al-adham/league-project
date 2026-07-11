import { Link } from "react-router-dom";
import { LegalPage, LegalSection } from "./LegalPage";

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="July 6, 2026">
      <LegalSection heading="1. Acceptance of Terms">
        <p>
          These Terms of Service ("Terms") govern your access to and use of LeaguePlay (the
          "Service"). By creating an account or otherwise using the Service, you agree to be
          bound by these Terms. If you do not agree, do not use the Service.
        </p>
      </LegalSection>

      <LegalSection heading="2. Eligibility">
        <p>
          You must be at least 13 years old to create an account. If you are under 18, you may
          only purchase credits or a Premium subscription with the consent of a parent or legal
          guardian who agrees to be bound by these Terms on your behalf.
        </p>
      </LegalSection>

      <LegalSection heading="3. Your Account">
        <p>
          You are responsible for maintaining the confidentiality of your login credentials and
          for all activity under your account. Notify us immediately of any unauthorized use.
          Accounts are personal to you; you may not sell, transfer, or share an account.
        </p>
      </LegalSection>

      <LegalSection heading="4. Competitive Conduct & Fair Play">
        <p>
          Ladders and matches are only meaningful if everyone plays straight. You agree not to:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Use cheats, exploits, aimbots, or unauthorized third-party software.</li>
          <li>Manipulate match results, collude with an opponent, or submit false results.</li>
          <li>Create or use alternate accounts to evade a ban, rating, or roster restriction.</li>
          <li>Abuse the dispute or voting system in bad faith.</li>
        </ul>
        <p>
          Violations may result in match forfeiture, rating adjustment, dispute losses, temporary
          suspension, or permanent termination of your account, at our discretion.
        </p>
      </LegalSection>

      <LegalSection heading="5. Virtual Credits & Premium Subscriptions">
        <p>
          Credits are a virtual, limited license to access certain features on the Service. They
          have no cash value, cannot be redeemed for money, and are non-transferable between
          accounts. We may adjust the credit cost of features or discontinue them at any time.
        </p>
        <p>
          Premium subscriptions renew automatically for the selected billing period until
          cancelled. You can cancel anytime from Settings; access continues until the end of the
          current billing period. See our{" "}
          <Link to="/refund-policy" className="text-paper underline">
            Refund Policy
          </Link>{" "}
          for details on payments, cancellations, and refunds.
        </p>
      </LegalSection>

      <LegalSection heading="6. User Content">
        <p>
          You retain ownership of content you submit (team names, tags, gamertag, avatar and
          header photos, dispute statements, and similar). By submitting content, you grant us a
          non-exclusive, worldwide license to host and display it as part of operating the
          Service. You are responsible for ensuring your content does not infringe anyone else's
          rights and does not violate Section 7.
        </p>
      </LegalSection>

      <LegalSection heading="7. Prohibited Conduct">
        <p>You agree not to use the Service to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Harass, threaten, or abuse other users.</li>
          <li>Upload unlawful, infringing, or sexually explicit content.</li>
          <li>Impersonate any person or organization.</li>
          <li>Interfere with or disrupt the Service, including via automated scraping or attacks.</li>
          <li>Attempt to gain unauthorized access to any account or system.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="8. Intellectual Property">
        <p>
          The Service, including its software, design, and branding, is owned by LeaguePlay and
          protected by intellectual property laws. These Terms do not grant you any rights to our
          trademarks or branding. Third-party game names referenced on the Service belong to
          their respective owners; LeaguePlay is not affiliated with or endorsed by them.
        </p>
      </LegalSection>

      <LegalSection heading="9. Termination">
        <p>
          We may suspend or terminate your account for violating these Terms or for conduct we
          reasonably believe is harmful to the Service or other users. You may stop using the
          Service and delete your account at any time by contacting support.
        </p>
      </LegalSection>

      <LegalSection heading="10. Disclaimers">
        <p>
          The Service is provided "as is" and "as available" without warranties of any kind,
          express or implied, including merchantability, fitness for a particular purpose, and
          non-infringement. We do not guarantee the Service will be uninterrupted, secure, or
          error-free.
        </p>
      </LegalSection>

      <LegalSection heading="11. Limitation of Liability">
        <p>
          To the fullest extent permitted by law, LeaguePlay is not liable for any indirect,
          incidental, special, consequential, or punitive damages, or any loss of data, profits,
          or virtual credits, arising from your use of the Service.
        </p>
      </LegalSection>

      <LegalSection heading="12. Governing Law">
        <p>
          These Terms are governed by the laws of [Governing Jurisdiction], without regard to its
          conflict of law provisions.
        </p>
      </LegalSection>

      <LegalSection heading="13. Changes to These Terms">
        <p>
          We may update these Terms from time to time. Material changes will be indicated by
          updating the "Last updated" date above. Continued use of the Service after changes take
          effect constitutes acceptance of the revised Terms.
        </p>
      </LegalSection>

      <LegalSection heading="14. Contact">
        <p>Questions about these Terms? Contact support@leagueplay.gg.</p>
      </LegalSection>
    </LegalPage>
  );
}
