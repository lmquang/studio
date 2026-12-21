import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { PayloadEditor } from "./PayloadEditor";
import { initialPayload } from "./payload";
import { resetMemoryPresets } from "./presets";
import { Form } from "./ui";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  resetMemoryPresets();
});

afterEach(cleanup);

function Harness({ teamId = "team-a" }: { teamId?: string }) {
  const [value, change] = useState(initialPayload("boolean"));
  return (
    <Form submit={async () => {}}>
      <PayloadEditor value={value} teamId={teamId} change={change} />
      <output data-testid="payload">{JSON.stringify(value)}</output>
    </Form>
  );
}

describe("target presets in PayloadEditor", () => {
  it("creates a preset, applies it, and keeps the flag rule isolated when the preset is later edited or deleted", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /Manage presets/i }));
    const modal = screen.getByRole("dialog");

    // Validation error when empty
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(within(modal).getByRole("alert").textContent).toContain(
      "Preset name is required.",
    );

    // Create preset using QueryBuilder
    await user.type(within(modal).getByLabelText("Preset name"), "Internal QA");
    await user.type(
      within(modal).getByLabelText("Preset description"),
      "Staff emails",
    );
    await user.type(within(modal).getByLabelText("Query attribute"), "email");
    await user.type(
      within(modal).getByLabelText("Condition 1 value"),
      "qa@acme.com",
    );
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(within(modal).getByText("Saved presets (1)")).toBeTruthy();

    // Reject duplicate preset name
    await user.type(within(modal).getByLabelText("Preset name"), "internal qa");
    await user.type(within(modal).getByLabelText("Query attribute"), "plan");
    await user.type(within(modal).getByLabelText("Condition 1 value"), "pro");
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(within(modal).getByRole("alert").textContent).toContain(
      'A preset named "internal qa" already exists.',
    );

    // Apply preset directly from modal
    await user.click(within(modal).getByRole("button", { name: "Apply" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    const appliedPayload = JSON.parse(screen.getByTestId("payload").textContent!);
    expect(appliedPayload.targeting).toEqual([
      {
        name: "Internal QA",
        query: 'email eq "qa@acme.com"',
        variation: "on",
      },
    ]);

    // Re-open presets modal, edit and then delete the preset
    await user.click(screen.getByRole("button", { name: /Manage presets/i }));
    const modal2 = screen.getByRole("dialog");
    await user.click(
      within(modal2).getByRole("button", { name: "Edit preset Internal QA" }),
    );
    const valInput = within(modal2).getByLabelText("Condition 1 value");
    await user.clear(valInput);
    await user.type(valInput, "changed@acme.com");
    await user.click(
      within(modal2).getByRole("button", { name: /Update preset/i }),
    );
    await user.click(
      within(modal2).getByRole("button", { name: "Delete preset Internal QA" }),
    );
    await user.click(within(modal2).getByRole("button", { name: "Close dialog" }));

    // Flag rule remains completely untouched (copy-on-apply guarantee)
    const afterPayload = JSON.parse(screen.getByTestId("payload").textContent!);
    expect(afterPayload.targeting[0].query).toBe('email eq "qa@acme.com"');
  });

  it("saves an existing targeting rule as a preset and imports presets JSON", async () => {
    const user = userEvent.setup();
    render(<Harness teamId="team-b" />);

    // Add a targeting rule and fill query
    await user.click(screen.getByRole("button", { name: /Add targeting rule/i }));
    const savePresetBtn = screen.getByRole("button", {
      name: "Save rule 1 as preset",
    });
    expect((savePresetBtn as HTMLButtonElement).disabled).toBe(true);

    await user.type(screen.getByLabelText("Query attribute"), "country");
    await user.type(screen.getByLabelText("Condition 1 value"), "FR");
    expect((savePresetBtn as HTMLButtonElement).disabled).toBe(false);

    // Save rule as preset
    await user.click(savePresetBtn);
    const modal = screen.getByRole("dialog");
    expect((within(modal).getByLabelText("Preset name") as HTMLInputElement).value).toBe(
      "rule-1",
    );
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(within(modal).getByText("Saved presets (1)")).toBeTruthy();

    // Import another preset via JSON
    await user.click(within(modal).getByRole("button", { name: /Import JSON/i }));
    const jsonBox = within(modal).getByLabelText("Presets JSON");
    await user.type(
      jsonBox,
      JSON.stringify([
        { name: "Beta Users", query: 'beta eq true', description: "Early access" },
      ])
        .replaceAll("{", "{{")
        .replaceAll("[", "[["),
    );
    await user.click(within(modal).getByRole("button", { name: "Import presets" }));
    expect(within(modal).getByText("Saved presets (2)")).toBeTruthy();
    expect(within(modal).getByText("Beta Users")).toBeTruthy();
  });
});
