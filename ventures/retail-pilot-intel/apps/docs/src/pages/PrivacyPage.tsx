import { Link } from "react-router-dom";
import { Card, DataTable } from "../components/DocPrimitives";
import { DocLayout } from "../components/DocLayout";

export function PrivacyPage() {
  return (
    <DocLayout
      title="Privacy & GDPR (Italy / EU)"
      subtitle="Technical and organizational controls — not legal advice"
      footer={<Link to="/roadmap">Next: Roadmap →</Link>}
    >
      <Card variant="warn">
        <p>
          <strong>Important:</strong> Store video analytics typically processes
          personal data. This system minimizes risk via on-device aggregation and
          purpose limitation; controllers still need lawful basis, transparency,
          and often a DPIA. Consult qualified counsel and the Garante where
          required.
        </p>
      </Card>

      <h2>Design principles</h2>
      <ol>
        <li>Data minimization — counts in DB, not faces</li>
        <li>Purpose limitation — operations analytics only</li>
        <li>Storage limitation — no raw video by default</li>
        <li>Integrity & confidentiality — LAN segmentation, encryption</li>
      </ol>

      <h2>Prohibited</h2>
      <ul>
        <li>Facial recognition or persistent shopper ID</li>
        <li>Biometric profiling for marketing</li>
        <li>Sharing identifiable imagery without DPA</li>
      </ul>

      <h2>Technical controls</h2>
      <DataTable
        headers={["Control", "Implementation"]}
        rows={[
          ["On-device CV", "Inference on edge PC; RTSP not on internet"],
          ["Aggregation at source", "AggregateEvent only"],
          ["No identity linkage", "No join to loyalty/cardholder"],
          ["Signage", "Italian Art. 13 notice at entrance"],
        ]}
      />

      <h2>Workplace cameras (Italy): Statuto dei Lavoratori, art. 4</h2>
      <p>
        A door camera whose view also covers staff is equipment from which
        remote monitoring of employees can result, so art. 4 of the Statuto
        dei Lavoratori (Law 300/1970, as amended by Legislative Decree
        151/2015) applies even though the system stores only counts. Under it:
      </p>
      <ul>
        <li>
          The camera may be used only for organisational and production needs,
          workplace safety or the protection of company assets.
        </li>
        <li>
          It may be installed only after a collective agreement with the
          company's union representatives (RSU or RSA) or, where there is no
          agreement or no representatives, with authorisation from the local
          office of the Ispettorato Nazionale del Lavoro.
        </li>
        <li>
          Staff must be told how the equipment works and how checks may be
          made, in line with the GDPR (art. 13) and the Italian privacy code.
        </li>
      </ul>
      <p>
        A store with employees completes this before the camera is switched
        on; the pilot does not do it for you. Aiming the camera at the
        threshold only, away from the till and staff areas, reduces what it
        can see but does not by itself remove the need for the agreement or
        authorisation. Check the current text and your case with a labour
        lawyer or consulente del lavoro.
      </p>

      <h2>POS data</h2>
      <p>
        Operational fields only. No PAN; pseudonymous basket_id for funnel joins.
      </p>
    </DocLayout>
  );
}
