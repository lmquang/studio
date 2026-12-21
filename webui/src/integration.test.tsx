import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { mockRequest, resetMockStore } from "./mockApi";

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
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  resetMockStore();
  window.location.hash = "#flags";
});

afterEach(cleanup);

describe("end-to-end UI workflows against mock API", () => {
  it("loads flags, opens FlagEditor tabs (Use in code, Review diff), publishes, and jumps to Audit Log", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Flags list loads seeded flags
    const flagBtn = (await screen.findAllByRole("button", { name: "new-checkout" }))[0];
    await user.click(flagBtn);

    // FlagEditor opens with visual controls and Use in code tab
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(within(dialog).getByLabelText(/Bucketing key/)).toBeTruthy();
    expect(within(dialog).getByText("Scheduled rollout")).toBeTruthy();

    // Switch to Use in code tab and verify TypeScript & Go snippets
    await user.click(within(dialog).getByRole("button", { name: "Use in code" }));
    expect(within(dialog).getByText(/getBooleanValue\("new-checkout"/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Go" }));
    expect(within(dialog).getByText(/BooleanValue\(ctx, "new-checkout"/)).toBeTruthy();

    // Edit bucketingKey -> Review changes -> see unified diff -> Publish
    await user.click(within(dialog).getByRole("button", { name: "Configuration" }));
    const bucket = within(dialog).getByLabelText(/Bucketing key/);
    await user.clear(bucket);
    await user.type(bucket, "orgId");
    await user.click(within(dialog).getByRole("button", { name: "Review changes" }));
    expect(within(dialog).getByLabelText("Configuration diff")).toBeTruthy();
    expect(within(dialog).getByText(/Bucketing key: companyId → orgId/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Publish changes" }));

    // Version increments to 3
    expect(await within(dialog).findByText("Version 3")).toBeTruthy();

    // Jump to Audit log directly from FlagEditor
    await user.click(within(dialog).getByRole("button", { name: "View audit log" }));
    expect(await screen.findByRole("heading", { name: "Audit log" })).toBeTruthy();
    const inspectBtns = await screen.findAllByRole("button", { name: "Inspect change" });
    await user.click(inspectBtns[0]);
    expect(screen.getByLabelText("Configuration diff")).toBeTruthy();
  });

  it("shows Flagset UUID and Relay Proxy YAML snippet in Flagsets view", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("link", { name: "Flagsets" }));
    expect(await screen.findByText("0194f000-0000-7000-8000-000000000101")).toBeTruthy();
    const settingsBtns = screen.getAllByRole("button", { name: /Settings & keys/i });
    await user.click(settingsBtns[0]);
    expect(await screen.findByText(/Connect Relay Proxy/)).toBeTruthy();
    expect(screen.getByText(/table: "goff_flags"/)).toBeTruthy();
  });

  it("compares staging vs production and promotes a missing flag", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("link", { name: "Compare & promote" }));
    expect(await screen.findByText("dark-mode-beta")).toBeTruthy();
    expect(screen.getByText("Missing in target")).toBeTruthy();

    const copyBtn = screen.getByRole("button", { name: /Copy to target/i });
    await user.click(copyBtn);
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(within(dialog).getByLabelText("Configuration diff")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Create in target flagset" }));

    // After promotion, dark-mode-beta is no longer "Missing in target"
    expect(await screen.findAllByText("Summary aligned")).toBeTruthy();
  });

  it("opens User Guide modal and closes it on outside backdrop click", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "User guide" }));
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(within(dialog).getByText("Studio User Guide")).toBeTruthy();

    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 100,
      right: 500,
      bottom: 400,
      width: 400,
      height: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });
    fireEvent.mouseDown(dialog, { clientX: 10, clientY: 10 });
    fireEvent.click(dialog, { clientX: 10, clientY: 10 });
    expect(screen.queryByText("Studio User Guide")).toBeNull();
  });

  it("creates a shared preset on the Target presets page and applies it to a flag", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Navigate to dedicated Target presets page
    await user.click(await screen.findByRole("link", { name: "Target presets" }));
    expect(await screen.findByText("Internal QA")).toBeTruthy();

    // Create a new shared preset in DB
    await user.type(screen.getByLabelText("Preset name"), "Canary Ring");
    await user.type(screen.getByLabelText("Query attribute"), "ring");
    await user.type(screen.getByLabelText("Condition 1 value"), "canary");
    await user.click(screen.getByRole("button", { name: /Save preset/i }));
    expect(await screen.findByText("Canary Ring")).toBeTruthy();

    // Go back to Feature flags, open banner-copy, and apply Canary Ring
    await user.click(screen.getByRole("link", { name: "Feature flags" }));
    await user.click((await screen.findAllByRole("button", { name: "banner-copy" }))[0]);
    const bannerDialog = screen.getByRole("dialog");
    await user.click(
      within(bannerDialog).getByRole("button", { name: /Manage presets/i }),
    );
    const dialogs = screen.getAllByRole("dialog");
    const presetDialog = dialogs[dialogs.length - 1];
    const canaryCard = (await within(presetDialog).findByText("Canary Ring")).closest(
      ".preset-row",
    )! as HTMLElement;
    await user.click(within(canaryCard).getByRole("button", { name: "Apply" }));

    // Review diff and publish
    await user.click(
      within(bannerDialog).getByRole("button", { name: "Review changes" }),
    );
    expect(
      within(bannerDialog).getByText(/Targeting rules: 0 → 1/),
    ).toBeTruthy();
    await user.click(
      within(bannerDialog).getByRole("button", { name: "Publish changes" }),
    );
    expect(await within(bannerDialog).findByText("Version 2")).toBeTruthy();
  });
});
