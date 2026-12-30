import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Form, Modal } from "./ui";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= vi.fn();
  HTMLDialogElement.prototype.close ??= vi.fn();
});

afterEach(cleanup);

function mockRect(el: HTMLElement) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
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
}

describe("Modal backdrop dismissal", () => {
  it("closes when clicking outside dialog bounds", () => {
    const close = vi.fn();
    const { container } = render(
      <Modal title="Edit flag" close={close}>
        <p>Body</p>
      </Modal>,
    );
    const dialog = container.querySelector("dialog")!;
    mockRect(dialog);
    fireEvent.mouseDown(dialog, { clientX: 20, clientY: 20 });
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("does not close when clicking inside dialog padding or content", () => {
    const close = vi.fn();
    const { container } = render(
      <Modal title="Edit flag" close={close}>
        <p>Body</p>
      </Modal>,
    );
    const dialog = container.querySelector("dialog")!;
    mockRect(dialog);
    fireEvent.mouseDown(dialog, { clientX: 110, clientY: 110 });
    fireEvent.click(dialog, { clientX: 110, clientY: 110 });
    expect(close).not.toHaveBeenCalled();
  });

  it("does not close when dragging from inside the dialog to outside", () => {
    const close = vi.fn();
    const { container, getByText } = render(
      <Modal title="Edit flag" close={close}>
        <p>Body</p>
      </Modal>,
    );
    const dialog = container.querySelector("dialog")!;
    mockRect(dialog);
    fireEvent.mouseDown(getByText("Body"), { clientX: 200, clientY: 200 });
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    expect(close).not.toHaveBeenCalled();
  });
});

describe("Form actions", () => {
  const tests = [
    { name: "pins the action bar", stickyActions: true },
    { name: "leaves the action bar in flow", stickyActions: false },
  ];
  tests.forEach((tt) => {
    it(tt.name, async () => {
      const { container, findByRole, getByRole } = render(
        <Form
          stickyActions={tt.stickyActions}
          submit={async () => {
            throw new Error("publish failed");
          }}
        >
          <input />
        </Form>,
      );
      fireEvent.click(getByRole("button", { name: "Save changes" }));
      const alert = await findByRole("alert");
      const form = container.querySelector("form")!;
      expect(form.classList.contains("sticky-actions")).toBe(tt.stickyActions);
      expect(alert.closest(".form-actions")).not.toBeNull();
    });
  });
});
