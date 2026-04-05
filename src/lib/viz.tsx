
import React from 'react';
import { 
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList
} from 'recharts';

export const CHART_TYPES = {
  KPI:              'kpi',
  LINE:             'line',
  AREA:             'area',
  MULTI_LINE:       'multi_line',
  STACKED_AREA:     'stacked_area',
  BAR:              'bar',
  BAR_HORIZONTAL:   'bar_horizontal',
  BAR_GROUPED:      'bar_grouped',
  BAR_STACKED:      'bar_stacked',
  PIE:              'pie',
  DONUT:            'donut',
  SCATTER:          'scatter',
  BUBBLE:           'bubble',
  HISTOGRAM:        'histogram',
  RADIAL:           'radial',
  COMBO:            'combo',
  PIE_HIGHLIGHT:    'pie_highlight',
  BAR_HIGHLIGHT:    'bar_highlight',
};

export function selectChart(intent: any, resultRows: any[], schema: any) {
  // SUPERLATIVE RULE — runs first, always wins
  if (intent.superlative === true && resultRows.length > 0) {
    const allRows = resultRows;  // all categories, not filtered
    const winnerDir = intent.winner_direction || 'max';
    const msr = intent.measures?.[0]?.column;

    if (msr) {
      // Find the winner row
      const winnerRow = allRows.reduce((best, row) =>
        winnerDir === 'max'
          ? (parseFloat(row[msr]) > parseFloat(best[msr]) ? row : best)
          : (parseFloat(row[msr]) < parseFloat(best[msr]) ? row : best)
      , allRows[0]);

      const winnerValue = winnerRow?.[intent.dimensions?.[0]];
      const categoryCount = allRows.length;

      // Attach winner metadata to intent for chart renderer
      intent._winner = winnerValue;
      intent._winnerRow = winnerRow;

      // Choose chart type based on category count
      if (categoryCount === 1) {
        return build(CHART_TYPES.KPI, 'high', 'Superlative with only one category → KPI');
      } else if (categoryCount <= 8) {
        return build(CHART_TYPES.PIE_HIGHLIGHT, 'high',
          `Superlative query — pie shows winner "${winnerValue}" in context`);
      } else {
        // Too many slices for pie → horizontal bar with winner highlighted
        return build(CHART_TYPES.BAR_HIGHLIGHT, 'high',
          `Superlative query — ${categoryCount} categories → bar with winner highlighted`);
      }
    }
  }

  // ── 1. Build a feature vector from the data ──────────────────
  const colMeta = Object.fromEntries(schema.columns.map((c: any) => [c.name, c]));

  const dims    = intent.dimensions || [];          // grouping columns
  const msrs    = intent.measures   || [];          // aggregated columns
  const query   = (intent.interpretation || '').toLowerCase();

  const dimCount = dims.length;
  const msrCount = msrs.length;
  const rowCount = resultRows.length;

  // Classify first dimension
  const dim0     = dims[0];
  const dim0Meta = dim0 ? colMeta[dim0] : null;
  const dim0Type = dim0Meta?.type;                  // numeric|categorical|datetime|boolean

  // Unique value count for the first dimension in the RESULT (not schema)
  const dim0Cardinality = dim0
    ? new Set(resultRows.map(r => r[dim0])).size
    : 0;

  // Is the first measure a percentage / ratio already?
  const msr0         = msrs[0]?.column;
  const msr0IsRatio  = msr0 && (msr0.toLowerCase().includes('percent')
                              || msr0.toLowerCase().includes('ratio')
                              || msr0.toLowerCase().includes('rate')
                              || msr0.toLowerCase().includes('share'));

  // ── 2. Intent keyword signals (boost chart type) ─────────────
  const intentSignals = {
    forceTime:    (intent.chart_hint === 'trend') || /trend|over time|monthly|weekly|daily|yearly|timeline|period|since|from \d{4}|by month|by year|by day/.test(query),
    forceCompare: (intent.chart_hint === 'compare') || /compare|vs\.?|versus|difference|gap|rank|top|bottom|best|worst|highest|lowest/.test(query),
    forcePart:    (intent.chart_hint === 'part-of-whole') || /share|percent|proportion|breakdown|split|composition|make up|distribution among|ratio/.test(query),
    forceRelation:(intent.chart_hint === 'relationship') || /correlation|relationship|impact|effect|affect|scatter|between/.test(query),
    forceDistrib: (intent.chart_hint === 'distribution') || /distribution|spread|range|histogram|how.*distributed|variance/.test(query),
    forceSingle:  (intent.chart_hint === 'kpi') || (/total|overall|sum|average|how many|how much|what is the/.test(query) && msrCount === 1 && dimCount === 0),
    forceTop:     /top \d+|bottom \d+|highest|lowest|most|least/.test(query),
    forceRanking: /rank|order|sorted|top|bottom/.test(query),
  };

  // ── 3. Decision tree ─────────────────────────────────────────

  // RULE 0: No dimensions, single measure → KPI card
  if (dimCount === 0 && msrCount === 1 && rowCount === 1) {
    return build(CHART_TYPES.KPI, 'high', 'Single aggregate — no grouping');
  }
  if (intentSignals.forceSingle) {
    return build(CHART_TYPES.KPI, 'high', 'Query asks for a single number');
  }

  // RULE 1: Part-of-whole intent or small cardinality categorical
  if ((intentSignals.forcePart || msr0IsRatio) && dim0Cardinality >= 2 && dim0Cardinality <= 6 && msrCount === 1) {
    return build(CHART_TYPES.DONUT, 'high', 'Part-of-whole intent + low cardinality → Donut');
  }

  // RULE 2: Datetime dimension → time series family
  if (dim0Type === 'datetime' || intentSignals.forceTime) {
    if (dimCount === 1 && msrCount === 1) {
      // If it's a "breakdown" or "share" over time, maybe area? 
      // But usually line is better for trends unless it's a sum of parts.
      if (intentSignals.forcePart) {
        return build(CHART_TYPES.AREA, 'high', 'Trend of share → Area');
      }
      return build(CHART_TYPES.LINE, 'high', 'Single measure over time → Line');
    }
    if (dimCount === 2) {
      if (intentSignals.forcePart) {
        return build(CHART_TYPES.STACKED_AREA, 'high', 'Time + category + part-of-whole → Stacked Area');
      }
      return build(CHART_TYPES.MULTI_LINE, 'high', 'Time + category grouping → Multi-line');
    }
    if (msrCount >= 2) {
      return build(CHART_TYPES.COMBO, 'medium', 'Multiple measures over time → Combo chart');
    }
  }

  // RULE 3: Relationship between two numeric columns → scatter family
  if (intentSignals.forceRelation || (msrCount >= 2 && dimCount === 0)) {
    if (msrCount === 3) {
      return build(CHART_TYPES.BUBBLE, 'high', '3 numerics → bubble (x, y, size)');
    }
    return build(CHART_TYPES.SCATTER, 'high', '2 numerics → scatter plot');
  }

  // RULE 4: Distribution of a single numeric column → histogram
  if (intentSignals.forceDistrib && dimCount === 1 && dim0Type === 'numeric') {
    return build(CHART_TYPES.HISTOGRAM, 'high', 'Distribution of numeric → histogram');
  }

  // RULE 5: Comparison intent → bar family (cardinality-aware)
  if (dimCount >= 1 && msrCount >= 1) {
    // Grouped bars for multiple measures
    if (msrCount >= 2 && dimCount === 1) {
      return build(CHART_TYPES.BAR_GROUPED, 'high', `${msrCount} measures → grouped bars`);
    }

    // Two dimensions
    if (dimCount === 2) {
      if (intentSignals.forcePart) {
        return build(CHART_TYPES.BAR_STACKED, 'high', 'Two dims + part intent → stacked bar');
      }
      return build(CHART_TYPES.BAR_GROUPED, 'high', 'Two grouping dimensions → grouped bar');
    }

    // Single dimension comparisons
    if (dim0Cardinality === 2 && msr0IsRatio) {
      return build(CHART_TYPES.RADIAL, 'medium', 'Binary + ratio → radial gauge');
    }
    if (dim0Cardinality === 2) {
      return build(CHART_TYPES.PIE, 'medium', 'Binary comparison → Pie');
    }
    
    if (dim0Cardinality <= 8) {
      if (intentSignals.forcePart) return build(CHART_TYPES.DONUT, 'high', 'Small set + part intent → Donut');
      return build(CHART_TYPES.BAR, 'high', 'Small set comparison → Vertical Bar');
    }

    if (dim0Cardinality <= 20) {
      // If labels are likely long (categorical), horizontal is better
      if (dim0Type === 'categorical' || intentSignals.forceRanking) {
        return build(CHART_TYPES.BAR_HORIZONTAL, 'high', 'Medium set or ranking → Horizontal Bar');
      }
      return build(CHART_TYPES.BAR, 'high', 'Medium set comparison → Vertical Bar');
    }

    if (dim0Cardinality > 20) {
      return build(CHART_TYPES.BAR_HORIZONTAL, 'high',
        `${dim0Cardinality} categories → horizontal bar for readability`);
    }
  }

  // RULE 6: Boolean dimension → side-by-side bar or donut
  if (dim0Type === 'boolean' && msrCount === 1) {
    return build(CHART_TYPES.DONUT, 'medium', 'Boolean split → donut');
  }

  return build(CHART_TYPES.BAR, 'low', 'Default fallback');
}

function build(type: string, confidence: string, reason: string) {
  return { chartType: type, confidence, reason };
}

export function buildChartConfig(chartType: string, intent: any, resultRows: any[], schema: any) {
  const dim0    = intent.dimensions?.[0];
  const msr0    = intent.measures?.[0]?.column;
  const msr1    = intent.measures?.[1]?.column;

  const COLORS  = ['#6366f1','#ec4899','#10b981','#f59e0b','#8b5cf6','#06b6d4','#f97316','#84cc16','#ef4444','#64748b'];

  const base = {
    data:   resultRows,
    xKey:   dim0,
    yKey:   msr0,
    colors: COLORS,
    title:  intent.interpretation,
  };

  const configs: any = {
    [CHART_TYPES.KPI]: {
      ...base,
      value:    resultRows[0]?.[msr0],
      label:    msr0,
      format:   detectFormat(msr0),
    },
    [CHART_TYPES.LINE]: {
      ...base,
      strokeWidth: 3,
      dot: resultRows.length <= 30,
    },
    [CHART_TYPES.AREA]: {
      ...base,
      fillOpacity: 0.2,
      strokeWidth: 3,
    },
    [CHART_TYPES.MULTI_LINE]: {
      ...base,
      groupKey: intent.dimensions[1],
      series: [...new Set(resultRows.map(r => r[intent.dimensions[1]]))],
    },
    [CHART_TYPES.STACKED_AREA]: {
      ...base,
      groupKey:  intent.dimensions[1],
      stacked:   true,
      fillOpacity: 0.6,
    },
    [CHART_TYPES.BAR]: {
      ...base,
      layout:    'horizontal', // Recharts layout 'horizontal' means XAxis is category
      barRadius: 6,
    },
    [CHART_TYPES.BAR_HORIZONTAL]: {
      ...base,
      layout:    'vertical', // Recharts layout 'vertical' means YAxis is category
      barRadius: 6,
    },
    [CHART_TYPES.BAR_GROUPED]: {
      ...base,
      measures:  intent.measures.map((m: any) => m.column),
      barRadius: 4,
    },
    [CHART_TYPES.BAR_STACKED]: {
      ...base,
      groupKey:  intent.dimensions[1] || msr1,
      stacked:   true,
      series:    intent.dimensions[1] ? [...new Set(resultRows.map(r => r[intent.dimensions[1]]))] : [],
    },
    [CHART_TYPES.PIE]: {
      ...base,
      nameKey:   dim0,
      valueKey:  msr0,
      innerRadius: 0,
      label: true,
    },
    [CHART_TYPES.DONUT]: {
      ...base,
      nameKey:    dim0,
      valueKey:   msr0,
      innerRadius: '65%',
      label:       true,
    },
    [CHART_TYPES.SCATTER]: {
      ...base,
      xKey:   msr0,
      yKey:   msr1,
      nameKey: dim0,
    },
    [CHART_TYPES.BUBBLE]: {
      ...base,
      xKey:    msr0,
      yKey:    msr1,
      zKey:    intent.measures[2]?.column,
    },
    [CHART_TYPES.HISTOGRAM]: {
      ...base,
      bins:  computeBins(resultRows, msr0),
    },
    [CHART_TYPES.RADIAL]: {
      ...base,
      value:   resultRows[0]?.[msr0],
      max:     100,
    },
    [CHART_TYPES.COMBO]: {
      ...base,
      barKey:  msr0,
      lineKey: msr1,
    },
    [CHART_TYPES.PIE_HIGHLIGHT]: {
      ...base,
      nameKey:   dim0,
      valueKey:  msr0,
      winner:    intent._winner,
      winnerRow: intent._winnerRow,
    },
    [CHART_TYPES.BAR_HIGHLIGHT]: {
      ...base,
      xKey:      dim0,
      yKey:      msr0,
      winner:    intent._winner,
      winnerRow: intent._winnerRow,
    },
  };

  return configs[chartType] || configs[CHART_TYPES.BAR];
}

export function detectFormat(colName: string) {
  const name = colName?.toLowerCase() || '';
  if (/revenue|price|sales|cost|profit|amount|value|spend/.test(name)) return 'currency';
  if (/percent|rate|ratio|share/.test(name)) return 'percent';
  return 'number';
}

export function formatValue(value: any, format: string) {
  if (typeof value !== 'number') return value;
  if (format === 'currency') return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
  if (format === 'percent') return `${value.toFixed(1)}%`;
  return value.toLocaleString();
}

function computeBins(rows: any[], col: string, binCount = 10) {
  const values = rows.map(r => parseFloat(r[col])).filter(v => !isNaN(v));
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const binSize = (max - min) / binCount || 1;

  const bins = Array.from({ length: binCount }, (_, i) => ({
    range: `${(min + i * binSize).toFixed(1)}–${(min + (i+1) * binSize).toFixed(1)}`,
    count: 0,
  }));

  values.forEach(v => {
    const i = Math.min(Math.floor((v - min) / binSize), binCount - 1);
    bins[i].count++;
  });

  return bins;
}

// ── HIGHLIGHT COMPONENTS ──────────────────────────────────────

export const PieHighlight = ({ data, config }: { data: any[], config: any }) => {
  const { nameKey, valueKey, winner, colors } = config;
  const format = detectFormat(valueKey);

  // Sort data to put winner first or just find it
  const winnerIndex = data.findIndex(d => d[nameKey] === winner);
  
  return (
    <PieChart>
      <Pie
        data={data}
        dataKey={valueKey}
        nameKey={nameKey}
        cx="50%"
        cy="50%"
        innerRadius="60%"
        outerRadius="85%"
        paddingAngle={5}
        stroke="none"
      >
        {data.map((entry, index) => {
          const isWinner = entry[nameKey] === winner;
          return (
            <Cell 
              key={`cell-${index}`} 
              fill={isWinner ? colors[0] : '#e2e8f0'} 
              opacity={isWinner ? 1 : 0.5}
              stroke={isWinner ? colors[0] : 'none'}
              strokeWidth={2}
            />
          );
        })}
      </Pie>
      <Tooltip 
        formatter={(v: any) => formatValue(v, format)}
        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
      />
      <Legend 
        verticalAlign="bottom" 
        height={36} 
        formatter={(value) => (
          <span className={value === winner ? "font-bold text-slate-900" : "text-slate-400"}>
            {value} {value === winner ? '(Winner)' : ''}
          </span>
        )}
      />
    </PieChart>
  );
};

export const BarHighlight = ({ data, config }: { data: any[], config: any }) => {
  const { xKey, yKey, winner, colors } = config;
  const format = detectFormat(yKey);

  // Sort data so winner is at the top for horizontal bars
  const sortedData = [...data].sort((a, b) => {
    if (a[xKey] === winner) return -1;
    if (b[xKey] === winner) return 1;
    return b[yKey] - a[yKey];
  }).slice(0, 15); // Limit to top 15 for readability

  return (
    <BarChart data={sortedData} layout="vertical" margin={{ left: 40, right: 40 }}>
      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
      <XAxis type="number" hide />
      <YAxis 
        type="category" 
        dataKey={xKey} 
        axisLine={false} 
        tickLine={false} 
        tick={{ fontSize: 11, fontWeight: 500 }}
        width={100}
      />
      <Tooltip 
        cursor={{ fill: '#f8fafc' }}
        formatter={(v: any) => [formatValue(v, format), yKey]}
        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
      />
      <Bar dataKey={yKey} radius={[0, 4, 4, 0]} barSize={32}>
        {sortedData.map((entry, index) => {
          const isWinner = entry[xKey] === winner;
          return (
            <Cell 
              key={`cell-${index}`} 
              fill={isWinner ? colors[0] : '#cbd5e1'} 
            />
          );
        })}
        <LabelList 
          dataKey={yKey} 
          position="right" 
          formatter={(v: any) => formatValue(v, format)}
          style={{ fontSize: 11, fontWeight: 600, fill: '#64748b' }}
        />
      </Bar>
    </BarChart>
  );
};
