import { Modal } from "./ui";
import { TargetPresetsPanel } from "./TargetPresets";
import type { TargetPreset } from "./types";

export function TargetPresetsModal({
  teamId,
  presets,
  loading,
  loadError,
  editable,
  attributes,
  initialDraft,
  reload,
  onApply,
  close,
}: {
  teamId: string;
  presets: TargetPreset[];
  loading?: boolean;
  loadError?: string;
  editable: boolean;
  attributes: string[];
  initialDraft?: { name: string; query: string };
  reload: () => void;
  onApply?: (preset: TargetPreset) => void;
  close: () => void;
}) {
  return (
    <Modal title="Target presets" close={close}>
      <p className="muted">
        Team-wide reusable audience queries stored in Studio. Applying a preset
        copies its query into a targeting rule; editing a preset later never
        changes existing flags.
      </p>
      <TargetPresetsPanel
        teamId={teamId}
        presets={presets}
        loading={loading}
        loadError={loadError}
        editable={editable}
        attributes={attributes}
        initialDraft={initialDraft}
        reload={reload}
        onApply={
          onApply
            ? (preset) => {
                onApply(preset);
                close();
              }
            : undefined
        }
      />
    </Modal>
  );
}
