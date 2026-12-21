import { Modal } from "./ui";

export function UserGuide({ close }: { close: () => void }) {
  return (
    <Modal title="Studio User Guide" close={close}>
      <div className="guide">
        <section>
          <h3>1. Flagsets &amp; Relay Proxy</h3>
          <p>
            Create separate <strong>Flagsets</strong> for environments like{" "}
            <code>staging</code> and <code>production</code>. Copy the Flagset
            UUID from a card or open <strong>Settings &amp; keys</strong> to
            manage API keys and copy a ready-to-paste{" "}
            <code>goff-proxy.yaml</code> snippet.
          </p>
        </section>
        <section>
          <h3>2. Editing Flags Visually</h3>
          <p>
            Click any flag to edit variations (rename keys inline to update all
            rule references), build <code>nikunjy/rules</code> or{" "}
            <code>JSONLogic</code> targeting queries, reuse saved{" "}
            <strong>Target presets</strong> (copy-on-apply), configure
            percentage or progressive rollouts, schedule future steps under{" "}
            <strong>Scheduled rollout</strong>, and set{" "}
            <code>bucketingKey</code>, <code>trackEvents</code>, experimentation
            windows, and metadata.
          </p>
        </section>
        <section>
          <h3>3. Review, Test, Rollback &amp; Code Snippets</h3>
          <p>
            Click <strong>Review changes</strong> for a highlighted line diff
            and change summary before publishing. Use{" "}
            <strong>Test evaluation</strong> to run the saved version through
            the GOFF engine, <strong>History</strong> to diff/restore versions,
            and <strong>Use in code</strong> for OpenFeature SDK and OFREP{" "}
            <code>curl</code> snippets.
          </p>
        </section>
        <section>
          <h3>4. Compare &amp; Promote</h3>
          <p>
            Open <strong>Compare &amp; promote</strong> to inspect drift between
            two flagsets and promote payloads with a diff preview and optional
            enabled/disabled status sync.
          </p>
        </section>
        <section>
          <h3>5. Shortcuts &amp; Deep Links</h3>
          <p>
            URLs encode your active team, view, open flag, tab, and filters so
            you can bookmark or share links directly. Press <code>Esc</code> or
            click outside any dialog to close it.
          </p>
        </section>
      </div>
    </Modal>
  );
}
