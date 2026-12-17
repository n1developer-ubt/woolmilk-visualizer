import { useUi, type Theme } from "../store/ui";

/** echarts needs literal colours, so chart chrome follows the theme through this table. */
export interface ChartTheme {
  tooltipBg: string;
  border: string;
  text: string;
  muted: string;
  split: string;
  sinkWork: string;
  strong: string;
}

const CHART_THEMES: Record<Theme, ChartTheme> = {
  light: {
    tooltipBg: "#ffffff",
    border: "#d5dde6",
    text: "#202529",
    muted: "#64616e",
    split: "rgba(0,47,99,0.08)",
    sinkWork: "rgba(0,47,99,0.6)",
    strong: "#002f63",
  },
  dark: {
    tooltipBg: "#001f42",
    border: "#0b3d70",
    text: "#e3eaf2",
    muted: "#abacae",
    split: "rgba(255,255,255,0.08)",
    sinkWork: "rgba(255,255,255,0.85)",
    strong: "#ffffff",
  },
};

export function useChartTheme(): ChartTheme {
  return CHART_THEMES[useUi((s) => s.theme)];
}
