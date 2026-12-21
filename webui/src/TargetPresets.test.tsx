import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { PayloadEditor } from "./PayloadEditor";
import { initialPayload } from "./payload";
import { mockRequest, resetMockStore } from "./mockApi";
import { Form } from "./ui";
import { TargetPresets } from "./TargetPresets";

vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api")>();
  return {
    ...actual,
    request: vi.fn((path: string, method?: string, body?: unknown) =>
      mockRequest(path, method, body),
    ),
    api: vi.fn(async (path: string, method?: string, body?: unknown) => {
      const res = await mockRequest<{ data: unknown }>(path, method, body);
      return res?.data;
    }),
  };
});

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  // jsdom does not implement scrollIntoView.
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  resetMockStore();
});

afterEach(cleanup);

const TEAM_ID = "0194f000-0000-7000-8000-000000000020";

function Harness() {
  const [value, change] = useState(initialPayload("boolean"));
  return (
    <Form submit={async () => {}}>
      <PayloadEditor value={value} teamId={TEAM_ID} change={change} />
      <output data-testid="payload">{JSON.stringify(value)}</output>
    </Form>
  );
}

describe("DB-backed target presets in PayloadEditor", () => {
  it("creates a preset via API, applies it, and keeps the flag rule isolated when edited or deleted", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /Manage presets/i }));
    const modal = screen.getByRole("dialog");

    // Seeded presets load from API
    expect(await within(modal).findByText("Saved presets (2)")).toBeTruthy();

    // Validation error when empty
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(within(modal).getByRole("alert").textContent).toContain(
      "Preset name is required.",
    );

    // Create a new preset using QueryBuilder
    await user.type(within(modal).getByLabelText("Preset name"), "VIP Accounts");
    await user.type(
      within(modal).getByLabelText("Preset description"),
      "Enterprise orgs",
    );
    await user.type(within(modal).getByLabelText("Query attribute"), "tier");
    await user.type(
      within(modal).getByLabelText("Condition 1 value"),
      "enterprise",
    );
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(await within(modal).findByText("Saved presets (3)")).toBeTruthy();

    // Reject duplicate preset name from API (409)
    await user.type(within(modal).getByLabelText("Preset name"), "vip accounts");
    await user.type(within(modal).getByLabelText("Query attribute"), "plan");
    await user.type(within(modal).getByLabelText("Condition 1 value"), "pro");
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(await within(modal).findByRole("alert")).toBeTruthy();

    // Apply the new preset directly from modal
    const vipCard = within(modal).getByText("VIP Accounts").closest(".preset-row")! as HTMLElement;
    await user.click(within(vipCard).getByRole("button", { name: "Apply" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    const appliedPayload = JSON.parse(screen.getByTestId("payload").textContent!);
    expect(appliedPayload.targeting).toEqual([
      {
        name: "VIP Accounts",
        query: 'tier eq "enterprise"',
        variation: "on",
      },
    ]);

    // Edit and delete preset via API — flag rule stays untouched (copy-on-apply)
    await user.click(screen.getByRole("button", { name: /Manage presets/i }));
    const modal2 = screen.getByRole("dialog");
    await user.click(
      within(modal2).getByRole("button", { name: "Edit preset VIP Accounts" }),
    );
    const valInput = within(modal2).getByLabelText("Condition 1 value");
    await user.clear(valInput);
    await user.type(valInput, "gold");
    await user.click(
      within(modal2).getByRole("button", { name: /Update preset/i }),
    );
    await within(modal2).findByText(/Updated preset/);
    await user.click(
      within(modal2).getByRole("button", { name: "Delete preset VIP Accounts" }),
    );
    await within(modal2).findByText("Saved presets (2)");
    await user.click(within(modal2).getByRole("button", { name: "Close dialog" }));

    const afterPayload = JSON.parse(screen.getByTestId("payload").textContent!);
    expect(afterPayload.targeting[0].query).toBe('tier eq "enterprise"');
  });

  it("brings the edit form into view when editing from the presets page", async () => {
    const scrollIntoView = vi.mocked(HTMLElement.prototype.scrollIntoView);
    scrollIntoView.mockClear();
    const user = userEvent.setup();
    render(
      <TargetPresets
        team={{ id: TEAM_ID, name: "Mobile", companyId: "c-1", description: "" }}
        flagsets={[]}
        editable
      />,
    );

    await user.click(
      await screen.findByRole("button", { name: "Edit preset Internal QA" }),
    );

    const nameInput = screen.getByLabelText("Preset name") as HTMLInputElement;
    expect(screen.getByText("Edit target preset")).toBeTruthy();
    expect(nameInput.value).toBe("Internal QA");
    expect(scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(nameInput);

    await user.click(screen.getByRole("button", { name: /Update preset/i }));
    expect(await screen.findByText('Updated preset "Internal QA".')).toBeTruthy();
  });

  it("saves an existing targeting rule as a preset and imports presets JSON via API", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /Add targeting rule/i }));
    const savePresetBtn = screen.getByRole("button", {
      name: "Save rule 1 as preset",
    });
    expect((savePresetBtn as HTMLButtonElement).disabled).toBe(true);

    await user.type(screen.getByLabelText("Query attribute"), "country");
    await user.type(screen.getByLabelText("Condition 1 value"), "FR");
    expect((savePresetBtn as HTMLButtonElement).disabled).toBe(false);

    await user.click(savePresetBtn);
    const modal = screen.getByRole("dialog");
    expect((within(modal).getByLabelText("Preset name") as HTMLInputElement).value).toBe(
      "rule-1",
    );
    await user.click(within(modal).getByRole("button", { name: /Save preset/i }));
    expect(await within(modal).findByText("Saved presets (3)")).toBeTruthy();

    // Import another preset via JSON
    await user.click(within(modal).getByRole("button", { name: /Import JSON/i }));
    const jsonBox = within(modal).getByLabelText("Presets JSON");
    await user.type(
      jsonBox,
      JSON.stringify([
        { name: "Early Adopters", query: "beta eq true", description: "Opt-in" },
      ])
        .replaceAll("{", "{{")
        .replaceAll("[", "[["),
    );
    await user.click(within(modal).getByRole("button", { name: "Import presets" }));
    expect(await within(modal).findByText("Saved presets (4)")).toBeTruthy();
    expect(within(modal).getByText("Early Adopters")).toBeTruthy();
  });
});
