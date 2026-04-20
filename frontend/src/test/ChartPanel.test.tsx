import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChartPanel } from "../features/chart/ChartPanel";


describe("ChartPanel", () => {
  it("falls back to a numeric column when yKey is not numeric", () => {
    render(
      <ChartPanel
        chart={{
          type: "line",
          title: "region vs quarter",
          description: "后端返回的复杂图表规格。",
          xKey: "region",
          yKey: "quarter",
          rows: [
            { region: "华东", quarter: "2024Q4", revenue: 182 },
            { region: "华南", quarter: "2025Q1", revenue: 164 },
          ],
        }}
      />,
    );

    expect(screen.getByText("横轴字段：region / 数值字段：revenue")).toBeInTheDocument();
    expect(screen.getByText("已根据返回数据自动修正图表字段映射。")).toBeInTheDocument();
    expect(screen.getByText("346")).toBeInTheDocument();
  });
});
