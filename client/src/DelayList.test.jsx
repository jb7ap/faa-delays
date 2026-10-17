import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DelayList from "./DelayList.jsx";

describe("DelayList", () => {
  it("shows an empty state", () => {
    render(<DelayList events={[]} />);
    expect(screen.getByText(/no delays match/i)).toBeInTheDocument();
  });

  it("renders airport, type, severity and detail", () => {
    render(
      <DelayList
        events={[{ airportCode: "SAN", type: "delay", severity: "moderate", reason: "Wind", minMinutes: 31, maxMinutes: 45, trend: "Increasing" }]}
      />,
    );
    expect(screen.getByText("SAN")).toBeInTheDocument();
    expect(screen.getByText("moderate")).toBeInTheDocument();
    expect(screen.getByText(/31–45 min, increasing/)).toBeInTheDocument();
  });
});