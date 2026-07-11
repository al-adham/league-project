import { LegalPage, LegalSection } from "./LegalPage";

export default function RefundPolicy() {
  return (
    <LegalPage title="Refund & Credits Policy" updated="July 6, 2026">
      <LegalSection heading="1. Virtual Credits">
        <p>
          Credits are a virtual license to access certain features (username changes, record
          resets, tournament entries, and similar) on LeaguePlay. Credits have no monetary value
          outside the Service, cannot be exchanged for cash, and cannot be transferred between
          accounts. Purchased credits are generally non-refundable once spent, except where
          required by law.
        </p>
      </LegalSection>

      <LegalSection heading="2. Premium Subscriptions">
        <p>
          Premium subscriptions bill on a recurring basis (monthly or quarterly, as selected) and
          renew automatically until cancelled. You can cancel anytime from Settings; your Premium
          benefits remain active until the end of the billing period you already paid for. We do
          not provide prorated refunds for the unused portion of a billing period, except where
          required by law.
        </p>
      </LegalSection>

      <LegalSection heading="3. Accidental or Erroneous Charges">
        <p>
          If you believe you were charged in error — a duplicate charge, an amount that doesn't
          match the plan you selected, or a purchase you did not authorize — contact
          billing@leagueplay.gg within 14 days of the charge. We will review and, where
          warranted, issue a refund or credit adjustment.
        </p>
      </LegalSection>

      <LegalSection heading="4. Chargebacks">
        <p>
          Please contact us before filing a chargeback with your bank or card issuer — we can
          usually resolve billing issues faster directly. Initiating a chargeback without
          contacting us first may result in a temporary hold on your account pending resolution.
        </p>
      </LegalSection>

      <LegalSection heading="5. Your Statutory Rights">
        <p>
          Nothing in this policy limits any refund or cancellation right you have under
          applicable consumer protection law in your jurisdiction, which takes precedence over
          the above where they conflict.
        </p>
      </LegalSection>

      <LegalSection heading="6. Contact">
        <p>Billing questions? Contact billing@leagueplay.gg.</p>
      </LegalSection>
    </LegalPage>
  );
}
