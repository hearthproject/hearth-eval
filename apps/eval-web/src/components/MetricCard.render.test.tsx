import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MetricCard } from "./ui.tsx";

describe("MetricCard render harness", () => {
  it("renders label, value and detail", () => {
    render(<MetricCard label="Pass@1" value="42%" detail="21 / 50 scored" tone="success" />);

    expect(screen.getByText("Pass@1")).toBeInTheDocument();
    expect(screen.getByText("42%")).toBeInTheDocument();
    expect(screen.getByText("21 / 50 scored")).toBeInTheDocument();
  });
});
