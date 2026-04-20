import type { ChartSpec } from "../../types/protocol";


interface ChartPanelProps {
  chart: ChartSpec | null;
}

interface ResolvedChartKeys {
  labelKey: string;
  valueKey: string;
}

function isNumericValue(value: string | number | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value === "string" && value.trim()) {
    return Number.isFinite(Number(value));
  }
  return false;
}

function getLabel(row: Record<string, string | number | null>, key: string) {
  return String(row[key] ?? "-");
}

function getValue(row: Record<string, string | number | null>, key: string) {
  const raw = row[key];
  return typeof raw === "number" ? raw : Number(raw ?? 0);
}

function resolveChartKeys(chart: ChartSpec): ResolvedChartKeys {
  const firstRow = chart.rows[0];
  if (!firstRow) {
    return { labelKey: chart.xKey, valueKey: chart.yKey };
  }

  const rowKeys = Object.keys(firstRow);
  const yKeyLooksNumeric = chart.rows.some((row) => isNumericValue(row[chart.yKey]));
  const fallbackValueKey =
    rowKeys.find((key) => key !== chart.xKey && chart.rows.some((row) => isNumericValue(row[key]))) ??
    chart.yKey;

  const valueKey = yKeyLooksNumeric ? chart.yKey : fallbackValueKey;
  const labelKey =
    rowKeys.find((key) => key === chart.xKey) ??
    rowKeys.find((key) => key !== valueKey) ??
    chart.xKey;

  return { labelKey, valueKey };
}

function getMaxValue(chart: ChartSpec, valueKey: string) {
  return Math.max(...chart.rows.map((row) => getValue(row, valueKey)), 1);
}

function renderChart(chart: ChartSpec) {
  const { labelKey, valueKey } = resolveChartKeys(chart);
  const max = getMaxValue(chart, valueKey);

  if (chart.type === "pie") {
    const total = chart.rows.reduce((sum, row) => sum + getValue(row, valueKey), 0);
    return (
      <div className="pie-legend">
        {chart.rows.map((row, index) => (
          <div key={getLabel(row, labelKey)} className="pie-row">
            <div className={`pie-dot tone-${index % 5}`} />
            <span>{getLabel(row, labelKey)}</span>
            <strong>{Math.round((getValue(row, valueKey) / Math.max(total, 1)) * 100)}%</strong>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`mini-chart ${chart.type}`}>
      {chart.rows.map((row, index) => (
        <div key={getLabel(row, labelKey)} className="chart-row">
          <span>{getLabel(row, labelKey)}</span>
          <div className="chart-track">
            <div
              className={`chart-fill tone-${index % 5}`}
              style={{ width: `${(getValue(row, valueKey) / max) * 100}%` }}
            />
          </div>
          <strong>{getValue(row, valueKey)}</strong>
        </div>
      ))}
    </div>
  );
}

export function ChartPanel({ chart }: ChartPanelProps) {
  if (!chart) {
    return (
      <aside className="panel chart-panel">
        <div className="panel-heading">
          <div>
            <p className="app-kicker">可视化图表</p>
            <h2>等待图表数据</h2>
          </div>
        </div>

        <div className="empty-state">
          <strong>暂无图表</strong>
          <span>发送一个分析问题，或者切换到已有会话查看最近一次图表回放。</span>
        </div>
      </aside>
    );
  }

  const { labelKey, valueKey } = resolveChartKeys(chart);
  const total = chart.rows.reduce((sum, row) => sum + getValue(row, valueKey), 0);
  const usingFallbackKeys = labelKey !== chart.xKey || valueKey !== chart.yKey;

  return (
    <aside className="panel chart-panel">
      <div className="panel-heading">
        <div>
          <p className="app-kicker">可视化图表</p>
          <h2>{chart.title}</h2>
        </div>
        <span className="pill">{chart.type.toUpperCase()}</span>
      </div>

      <p className="chart-description">{chart.description}</p>

      <div className="stat-grid">
        <div className="stat-card">
          <span>数据点</span>
          <strong>{chart.rows.length}</strong>
        </div>
        <div className="stat-card">
          <span>合计</span>
          <strong>{total}</strong>
        </div>
      </div>

      {renderChart(chart)}

      <div className="chart-footnote">
        <span>
          横轴字段：{labelKey} / 数值字段：{valueKey}
        </span>
        {usingFallbackKeys ? <span>已根据返回数据自动修正图表字段映射。</span> : null}
      </div>
    </aside>
  );
}
