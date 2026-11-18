import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import toast from "react-hot-toast";
import AppToaster from "../src/components/AppToaster";

beforeEach(() => {
    toast.remove();
    vi.stubGlobal("matchMedia", () => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { cleanup(); toast.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("announces success and lets the user dismiss it without stealing focus", async () => {
    render(<><button>Keep writing</button><AppToaster /></>);
    screen.getByText("Keep writing").focus();
    act(() => { toast.success("Account linked."); });
    expect(screen.getByRole("status").textContent).toBe("Account linked.");
    expect(document.activeElement).toBe(screen.getByText("Keep writing"));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    await waitFor(() => expect(screen.queryByText("Account linked.")).toBeNull(), { timeout: 2000 });
});

it("updates a pending action into one success notification", () => {
    vi.useFakeTimers();
    render(<AppToaster />);
    act(() => { toast.loading("Linking account...", { id: "link-test" }); });
    act(() => { vi.advanceTimersByTime(10000); });
    expect(screen.getByText("Linking account...")).toBeTruthy();
    act(() => { toast.success("Account linked.", { id: "link-test" }); });
    expect(screen.queryByText("Linking account...")).toBeNull();
    expect(screen.getAllByRole("status")).toHaveLength(1);
});

it("announces an operational error as an alert", () => {
    render(<AppToaster />);
    act(() => { toast.error("Unable to sign out. Please try again."); });
    expect(screen.getByRole("alert").textContent).toBe("Unable to sign out. Please try again.");
});
