import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DigitalPricingPicker } from "./DigitalPricingPicker";

afterEach(cleanup);
function choose(label: string, option: RegExp) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
}
describe("HTS digital invoice pricing", () => {
  it("loads website packages and fills editable package and add-on charges", () => {
    const onSelect = vi.fn();
    render(<DigitalPricingPicker onSelect={onSelect} />);
    choose("Service", /Business website/);
    choose("Package", /Website Growth/);
    fireEvent.click(screen.getByRole("button", { name: "Use package charge" }));
    expect(onSelect).toHaveBeenLastCalledWith({ description: "Website Growth · One-off", unitPrice: "45000", quantity: "1" });
    choose("Hosting (optional)", /Website Care/);
    fireEvent.click(screen.getByRole("button", { name: "Use hosting charge" }));
    expect(onSelect).toHaveBeenLastCalledWith({ description: "Website Care · Annual service, 1 year", unitPrice: "10000", quantity: "1" });
    choose("Add-on (optional)", /Additional pages/);
    fireEvent.change(screen.getByLabelText("Additional pages"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Use add-on charge" }));
    expect(onSelect).toHaveBeenLastCalledWith({ description: "Additional pages · One-off", unitPrice: "5000", quantity: "3" });
  });
  it("marks app prices as starting prices and clears packages when the service changes", () => {
    render(<DigitalPricingPicker onSelect={vi.fn()} />);
    choose("Service", /App \/ software/);
    choose("Package", /App Growth/);
    expect(screen.getByText(/Starting price. Confirm/)).toBeInTheDocument();
    choose("Service", /Business website/);
    expect(screen.queryByRole("button", { name: "Use package charge" })).not.toBeInTheDocument();
  });
});
