
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
} from "chart.js";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

ChartJS.defaults.color = "oklch(70.5% 0.015 286.067)";
ChartJS.defaults.borderColor = "oklch(37% 0.013 285.805)";
ChartJS.defaults.font.family =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif';
ChartJS.defaults.font.size = 13;
ChartJS.defaults.font.weight = 400;

export { ChartJS };
