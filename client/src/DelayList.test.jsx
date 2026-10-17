import { render, screen, within } from "@testing-library/react";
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
    expect(screen.getByRole("heading", { name: "SAN" })).toBeInTheDocument();
    expect(screen.getByText("moderate")).toBeInTheDocument();
    expect(screen.getByText(/31–45 min, increasing/)).toBeInTheDocument();
  });

  it("shows one card per airport with all of its events", () => {
    render(
      <DelayList
        events={[
          { airportCode: "PHL", type: "ground_stop", severity: "severe", reason: "thunderstorms", endTime: "6:00 pm EDT" },
          { airportCode: "PHL", type: "ground_delay", severity: "moderate", reason: "thunderstorms", avgMinutes: 57, maxMinutes: 245 },
          { airportCode: "EWR", type: "delay", severity: "moderate", reason: "SWAP", minMinutes: 16, maxMinutes: 30 },
        ]}
      />,
    );
    expect(screen.getAllByRole("heading")).toHaveLength(2);
    const phl = screen.getByRole("heading", { name: "PHL" }).closest("li");
    expect(within(phl).getByText("Ground stop")).toBeInTheDocument();
    expect(within(phl).getByText("Ground delay")).toBeInTheDocument();
  });
});