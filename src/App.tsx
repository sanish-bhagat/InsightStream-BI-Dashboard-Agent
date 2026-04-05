import React, { useState, useEffect, useRef } from 'react';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, 
  XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, ScatterChart, Scatter, ComposedChart
} from 'recharts';
import { 
  MessageSquare, Send, Database, BarChart3, 
  Table as TableIcon, Lightbulb, AlertCircle, 
  ChevronRight, History, Loader2, Maximize2, Upload, FileJson,
  LayoutDashboard, Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Papa from 'papaparse';
import { getDb, executeQuery, initDbWithCsv, getStructuredSchema } from './lib/db';
import { getBIResponse, type BIResponse } from './lib/gemini';
import { 
  selectChart, buildChartConfig, formatValue, detectFormat, CHART_TYPES,
  PieHighlight, BarHighlight
} from './lib/viz';
import { SchemaDiagram } from './components/SchemaDiagram';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'];

const DEFAULT_SCHEMA = `
Table: sales_data
Columns:
  order_id         INTEGER   — unique transaction ID
  order_date       TEXT      — format YYYY-MM-DD
  product_id       INTEGER   — product identifier
  product_category TEXT      — e.g. Books, Fashion, Electronics
  price            REAL      — base unit price
  discount_percent INTEGER   — 0–100
  quantity_sold    INTEGER   — units in this order
  customer_region  TEXT      — e.g. North America, Asia, Europe
  payment_method   TEXT      — e.g. UPI, Credit Card, Debit Card
  rating           REAL      — 0.0–5.0
  review_count     INTEGER   — number of reviews
  discounted_price REAL      — price after discount
  total_revenue    REAL      — discounted_price × quantity_sold
`;

// --- Components ---

const ChartRenderer = ({ type, data, config }: { type: string, data: any[], config: any }) => {
  if (!data || data.length === 0) return <div className="h-full flex items-center justify-center text-slate-400 font-serif italic">No data available</div>;

  // Robust key detection: if the specified yKey is missing, find the first numeric column
  const availableKeys = Object.keys(data[0]);
  let yKey = config.yKey;
  if (yKey && !availableKeys.includes(yKey)) {
    const numericKey = availableKeys.find(k => typeof data[0][k] === 'number');
    if (numericKey) yKey = numericKey;
  }
  
  const format = config.format || detectFormat(yKey);
  const winner = config.winner;
  const winnerRow = config.winnerRow;
  const isSuperlative = type === CHART_TYPES.PIE_HIGHLIGHT || type === CHART_TYPES.BAR_HIGHLIGHT;

  if (type === CHART_TYPES.KPI) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center">
        <div className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">{config.label}</div>
        <div className="text-6xl font-serif italic font-bold text-indigo-600">
          {formatValue(config.value || data[0][yKey], config.format)}
        </div>
        <div className="mt-4 text-slate-500 text-sm">{config.title}</div>
      </div>
    );
  }

  const renderChart = () => {
    // Use the resolved yKey for all charts
    const chartConfig = { ...config, yKey };
    
    switch (type) {
      case CHART_TYPES.PIE_HIGHLIGHT:
        return <PieHighlight data={data} config={chartConfig} />;
      case CHART_TYPES.BAR_HIGHLIGHT:
        return <BarHighlight data={data} config={chartConfig} />;
      case CHART_TYPES.LINE:
        return (
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <Tooltip 
              formatter={(v: any) => [formatValue(v, format), yKey]}
              contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} 
            />
            <Legend iconType="circle" />
            <Line 
              type="monotone" 
              dataKey={yKey} 
              stroke={config.colors[0]} 
              strokeWidth={config.strokeWidth} 
              dot={config.dot}
              activeDot={{ r: 8, strokeWidth: 0 }} 
            />
          </LineChart>
        );
      case CHART_TYPES.MULTI_LINE:
        return (
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <Tooltip 
              formatter={(v: any) => [formatValue(v, format), '']}
              contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} 
            />
            <Legend iconType="circle" />
            {config.series.map((s: string, i: number) => (
              <Line 
                key={s}
                type="monotone" 
                dataKey={yKey} 
                data={data.filter(d => d[config.groupKey] === s)}
                name={s}
                stroke={config.colors[i % config.colors.length]} 
                strokeWidth={config.strokeWidth} 
                dot={config.dot}
              />
            ))}
          </LineChart>
        );
      case CHART_TYPES.BAR:
      case CHART_TYPES.BAR_HORIZONTAL:
        const isHorizontal = type === CHART_TYPES.BAR_HORIZONTAL;
        return (
          <BarChart data={data} layout={isHorizontal ? 'vertical' : 'horizontal'}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            {isHorizontal ? (
              <>
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
                <YAxis type="category" dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={100} />
              </>
            ) : (
              <>
                <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
              </>
            )}
            <Tooltip 
              cursor={{ fill: '#f8fafc' }} 
              formatter={(v: any) => [formatValue(v, format), yKey]}
              contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} 
            />
            <Bar dataKey={yKey} radius={config.barRadius}>
              {data.map((_, index) => (
                <Cell key={`cell-${index}`} fill={config.colors[index % config.colors.length]} />
              ))}
            </Bar>
          </BarChart>
        );
      case CHART_TYPES.BAR_HIGHLIGHT:
        return <BarHighlight config={config} data={data} />;
      case CHART_TYPES.BAR_GROUPED:
        return (
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
            <Legend iconType="circle" />
            {config.measures.map((m: string, i: number) => (
              <Bar key={m} dataKey={m} fill={config.colors[i % config.colors.length]} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        );
      case CHART_TYPES.BAR_STACKED:
        return (
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
            <Legend iconType="circle" />
            {config.series.map((s: string, i: number) => (
              <Bar key={s} dataKey={s} stackId="a" fill={config.colors[i % config.colors.length]} />
            ))}
          </BarChart>
        );
      case CHART_TYPES.PIE:
      case CHART_TYPES.DONUT:
        return (
          <PieChart>
            <Pie
              data={data}
              dataKey={config.valueKey}
              nameKey={config.nameKey}
              cx="50%"
              cy="50%"
              innerRadius={config.innerRadius}
              outerRadius="80%"
              paddingAngle={4}
              stroke="none"
              label={config.label ? ({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%` : false}
            >
              {data.map((_, index) => (
                <Cell key={`cell-${index}`} fill={config.colors[index % config.colors.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v: any) => formatValue(v, format)} />
            <Legend verticalAlign="bottom" height={36} iconType="circle" />
          </PieChart>
        );
      case CHART_TYPES.PIE_HIGHLIGHT:
        return <PieHighlight config={config} data={data} />;
      case CHART_TYPES.AREA:
      case CHART_TYPES.STACKED_AREA:
        return (
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <Tooltip formatter={(v: any) => formatValue(v, format)} />
            <Legend iconType="circle" />
            {config.stacked ? (
              config.series.map((s: string, i: number) => (
                <Area 
                  key={s}
                  type="monotone" 
                  dataKey={config.yKey} 
                  stackId="1"
                  stroke={config.colors[i % config.colors.length]} 
                  fill={config.colors[i % config.colors.length]}
                  fillOpacity={config.fillOpacity}
                />
              ))
            ) : (
              <Area type="monotone" dataKey={config.yKey} stroke={config.colors[0]} fill={config.colors[0]} fillOpacity={config.fillOpacity} />
            )}
          </AreaChart>
        );
      case CHART_TYPES.COMBO:
        return (
          <ComposedChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <Tooltip contentStyle={{ borderRadius: '16px', border: 'none' }} />
            <Legend iconType="circle" />
            <Bar dataKey={config.barKey} fill={config.colors[0]} radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey={config.lineKey} stroke={config.colors[1]} strokeWidth={3} />
          </ComposedChart>
        );
      case CHART_TYPES.SCATTER:
      case CHART_TYPES.BUBBLE:
        return (
          <ScatterChart>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis type="number" dataKey={config.xKey} name={config.xKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            <YAxis type="number" dataKey={config.yKey} name={config.yKey} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => formatValue(v, format)} />
            {type === CHART_TYPES.BUBBLE && <ZAxis type="number" dataKey={config.zKey} range={[60, 400]} name={config.zKey} />}
            <Tooltip cursor={{ strokeDasharray: '3 3' }} />
            <Legend />
            <Scatter name={config.title} data={data}>
              {data.map((_, index) => (
                <Cell key={`cell-${index}`} fill={config.colors[index % config.colors.length]} />
              ))}
            </Scatter>
          </ScatterChart>
        );
      case CHART_TYPES.HISTOGRAM:
        return (
          <BarChart data={config.bins}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="range" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
            <Tooltip contentStyle={{ borderRadius: '16px', border: 'none' }} />
            <Bar dataKey="count" fill={config.colors[0]} radius={[4, 4, 0, 0]} />
          </BarChart>
        );
      case CHART_TYPES.RADIAL:
        return (
          <div className="h-full flex items-center justify-center">
            <div className="relative w-48 h-48">
              <svg className="w-full h-full" viewBox="0 0 100 100">
                <circle className="text-slate-100 stroke-current" strokeWidth="10" fill="transparent" r="40" cx="50" cy="50" />
                <circle 
                  className="text-indigo-600 stroke-current transition-all duration-1000 ease-out" 
                  strokeWidth="10" 
                  strokeDasharray={`${(config.value / config.max) * 251.2} 251.2`}
                  strokeLinecap="round" 
                  fill="transparent" 
                  r="40" cx="50" cy="50" 
                  transform="rotate(-90 50 50)"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold text-slate-900">{config.value}%</span>
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">{config.yKey}</span>
              </div>
            </div>
          </div>
        );
      default:
        return <div className="h-full flex items-center justify-center">Unsupported chart type: {type}</div>;
    }
  };

  return (
    <div className="w-full h-full min-h-[300px] flex flex-col">
      {isSuperlative && winner && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <Lightbulb className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest font-bold text-indigo-400">Top Result</div>
            <div className="text-xl font-serif italic font-bold text-indigo-900">
              {winner}
            </div>
            <div className="text-sm text-indigo-700 opacity-80">
              {formatValue(winnerRow[config.yKey], detectFormat(config.yKey))} total {config.yKey}
            </div>
          </div>
        </motion.div>
      )}
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          {renderChart()}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

const DataTable = ({ data }: { data: any[] }) => {
  if (!data || data.length === 0) return null;
  const columns = Object.keys(data[0]);

  return (
    <div className="overflow-x-auto border border-slate-100 bg-white">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/50">
            {columns.map(col => (
              <th key={col} className="p-4 text-[11px] font-bold uppercase tracking-widest text-slate-400 border-r border-slate-100 last:border-r-0">
                {col.replace(/_/g, ' ')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.slice(0, 10).map((row, i) => (
            <tr key={i} className="border-b border-slate-50 last:border-b-0 hover:bg-indigo-50/30 transition-colors">
              {columns.map(col => (
                <td key={col} className="p-4 text-[13px] font-mono text-slate-600 border-r border-slate-50 last:border-r-0">
                  {typeof row[col] === 'number' ? row[col].toLocaleString() : row[col]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {data.length > 10 && (
        <div className="p-3 text-[10px] text-center border-t border-slate-50 text-slate-400 font-bold uppercase tracking-widest bg-slate-50/30">
          Showing first 10 of {data.length} rows
        </div>
      )}
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [dbReady, setDbReady] = useState(false);
  const [isDatasetLoaded, setIsDatasetLoaded] = useState(false);
  const [activeDashboard, setActiveDashboard] = useState<any>(null);
  const [currentSchema, setCurrentSchema] = useState('');
  const [structuredSchema, setStructuredSchema] = useState<any>({ columns: [] });
  const [showSchema, setShowSchema] = useState(false);
  const [recordCount, setRecordCount] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getDb().then(() => setDbReady(true));
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    Papa.parse(file, {
      header: true,
      dynamicTyping: true,
      complete: async (results) => {
        try {
          // Filter out empty rows that PapaParse might include
          const cleanData = results.data.filter((row: any) => 
            Object.values(row).some(val => val !== null && val !== undefined && val !== '')
          );
          
          await initDbWithCsv(cleanData);
          const headers = results.meta.fields || [];
          const newSchema = `
Table: sales_data
Columns:
${headers.map(h => `  ${h} TEXT`).join('\n')}
          `;
          setCurrentSchema(newSchema);
          setStructuredSchema(getStructuredSchema());
          setRecordCount(cleanData.length);
          setDbReady(true);
          setIsDatasetLoaded(true);
          setMessages(prev => [...prev, { 
            role: 'assistant', 
            content: `Successfully loaded ${cleanData.length} records. You can now ask questions about this new dataset.`,
            type: 'system' 
          }]);
        } catch (err) {
          console.error(err);
          setMessages(prev => [...prev, { role: 'assistant', content: "Failed to process CSV file.", type: 'error' }]);
        } finally {
          setIsLoading(false);
        }
      }
    });
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg = input;
    setInput('');

    if (!isDatasetLoaded) {
      setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: "Please upload a dataset (CSV) first to begin analysis. You can use the upload button in the center of the dashboard.",
        type: 'system' 
      }]);
      return;
    }

    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsLoading(true);

    try {
      const history = messages.map(m => ({ role: m.role, content: m.content }));
      const response: BIResponse = await getBIResponse(userMsg, currentSchema || DEFAULT_SCHEMA, history);

      if (response.error) {
        setMessages(prev => [...prev, { role: 'assistant', content: response.error, type: 'error' }]);
      } else if (response.clarification_needed) {
        setMessages(prev => [...prev, { role: 'assistant', content: response.clarification_message, type: 'clarification' }]);
      } else {
        let resultData: any[] = [];
        if (response.sql) {
          resultData = executeQuery(response.sql);
        }

        const structuredSchema = getStructuredSchema();
        const selection = selectChart(response.intent, resultData, structuredSchema);
        const chartConfig = buildChartConfig(selection.chartType, response.intent, resultData, structuredSchema);

        const dashboardData = {
          title: response.intent.interpretation,
          insight: response.insight,
          chart_type: selection.chartType,
          chart_config: chartConfig,
          data: resultData,
          highlight_data: response.highlight_data
        };

        setMessages(prev => [...prev, { 
          role: 'assistant', 
          content: response.insight, 
          data: resultData,
          config: chartConfig,
          type: selection.chartType,
          sql: response.sql,
          highlight_data: response.highlight_data
        }]);
        
        setActiveDashboard(dashboardData);
      }
    } catch (err: any) {
      console.error(err);
      setMessages(prev => [...prev, { role: 'assistant', content: "I encountered an error processing your request. Please try again.", type: 'error' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-[#f8fafc] overflow-hidden">
      {/* Sidebar - Chat History & Controls */}
      <aside className="w-80 border-r border-slate-200 flex flex-col bg-white shadow-xl z-10">
        <div className="p-6 border-b border-slate-100 bg-gradient-to-br from-indigo-600 to-violet-700 text-white">
          <h1 className="text-2xl font-serif italic font-medium tracking-tight">InsightStream</h1>
          <p className="text-[10px] uppercase tracking-[0.2em] opacity-80 mt-1">Conversational BI Engine</p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50" ref={scrollRef}>
          <AnimatePresence initial={false}>
            {messages.length === 0 && (
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }}
                className="text-center py-10 space-y-4"
              >
                <Database className="w-8 h-8 mx-auto opacity-20" />
                <p className="text-xs opacity-50 italic">Ask a question about your sales data to begin analysis.</p>
                <div className="grid gap-2">
                  {["Show monthly revenue for this year", "Top 5 products by sales", "Revenue breakdown by region"].map(q => (
                    <button 
                      key={q}
                      onClick={() => { setInput(q); }}
                      className="text-[11px] text-left p-2 border border-[#141414]/10 hover:border-[#141414] transition-colors bg-white/50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
            {messages.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "p-3 text-[13px] rounded-xl shadow-sm border",
                  m.role === 'user' 
                    ? "bg-white border-slate-200 text-slate-900" 
                    : "bg-indigo-600 text-white border-indigo-500"
                )}
              >
                <div className="flex items-center gap-2 mb-1 opacity-50 text-[10px] uppercase tracking-wider">
                  {m.role === 'user' ? <MessageSquare size={10} /> : <BarChart3 size={10} />}
                  {m.role === 'user' ? 'Question' : 'Analysis'}
                </div>
                <div className={cn(m.role === 'assistant' && "font-serif italic text-sm")}>
                  {m.content}
                </div>
                {m.highlight_data && (
                  <div className="mt-3 p-3 bg-white/10 rounded-lg border border-white/10">
                    <div className="text-[10px] uppercase opacity-60 font-bold tracking-widest mb-1">{m.highlight_data.label}</div>
                    <div className="text-lg font-bold text-emerald-400">{m.highlight_data.value}</div>
                    <div className="text-[11px] opacity-70 italic">{m.highlight_data.context}</div>
                  </div>
                )}
                {m.type === 'error' && <AlertCircle size={14} className="mt-2 text-red-500" />}
              </motion.div>
            ))}
          </AnimatePresence>
          {isLoading && (
            <div className="flex items-center gap-2 p-3 text-[11px] opacity-50 italic">
              <Loader2 size={12} className="animate-spin" />
              Processing query...
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 bg-white">
          {isDatasetLoaded && (
            <button 
              onClick={() => setShowSchema(!showSchema)}
              className={cn(
                "w-full flex items-center justify-between p-3 rounded-xl mb-4 transition-all",
                showSchema ? "bg-indigo-50 text-indigo-700 border border-indigo-100" : "bg-slate-50 text-slate-600 border border-slate-100 hover:bg-slate-100"
              )}
            >
              <div className="flex items-center gap-2">
                <Info size={14} />
                <span className="text-xs font-bold uppercase tracking-widest">Dataset Schema</span>
                <span className="ml-1 px-1.5 py-0.5 bg-indigo-100 text-indigo-600 rounded-md text-[10px] font-mono">
                  {structuredSchema.columns.length}
                </span>
              </div>
              <ChevronRight size={14} className={cn("transition-transform", showSchema && "rotate-90")} />
            </button>
          )}
          <form onSubmit={handleSend} className="relative">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask about your data..."
              className="w-full bg-slate-50 border border-slate-200 rounded-full py-3 px-5 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:italic"
              disabled={!dbReady}
            />
            <button 
              type="submit" 
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
              disabled={isLoading || !dbReady}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content - Dashboard Area */}
      <main className="flex-1 flex flex-col bg-white overflow-y-auto relative">
        <AnimatePresence>
          {showSchema && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="absolute top-8 right-8 z-20"
            >
              <SchemaDiagram 
                tableName="sales_data" 
                columns={structuredSchema.columns} 
                onClose={() => setShowSchema(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {!activeDashboard ? (
          <div className="flex-1 flex items-center justify-center bg-slate-50">
            <div className="text-center space-y-6 max-w-md px-6">
              <div className="relative inline-block">
                <div className="w-24 h-24 bg-gradient-to-tr from-indigo-500 to-pink-500 rounded-3xl flex items-center justify-center shadow-2xl shadow-indigo-200 animate-pulse rotate-3">
                  <BarChart3 size={40} className="text-white" />
                </div>
                <div className="absolute -right-2 -top-2 w-10 h-10 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-lg border-4 border-white">
                  <Database size={16} />
                </div>
              </div>
              <h2 className="text-4xl font-serif italic font-bold text-slate-900">
                {isDatasetLoaded ? "Ready for Analysis" : "No Dataset Loaded"}
              </h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                {isDatasetLoaded 
                  ? "Your data is ready. Ask a question in the chat to begin generating insights and visualisations."
                  : "Connect your business questions to real-time data. Upload a CSV file to begin parsing natural language into precise SQL queries."
                }
              </p>
              {isDatasetLoaded && (
                <div className="pt-8 border-t border-slate-200 flex justify-center gap-8">
                  <div className="text-center">
                    <div className="text-2xl font-mono text-indigo-600">Active</div>
                    <div className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Dataset Status</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-mono text-pink-600">{recordCount}</div>
                    <div className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Records</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-mono text-emerald-600">{currentSchema.split('\n').filter(l => l.trim().startsWith(' ')).length}</div>
                    <div className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Dimensions</div>
                  </div>
                </div>
              )}
              <div className="pt-6">
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                  accept=".csv" 
                  className="hidden" 
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 mx-auto px-8 py-4 bg-slate-900 text-white rounded-2xl hover:bg-indigo-600 transition-all font-serif italic shadow-xl shadow-slate-200 group"
                >
                  <Upload size={18} className="group-hover:-translate-y-1 transition-transform" />
                  Upload Custom Dataset (CSV)
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 space-y-8 max-w-6xl mx-auto w-full">
            {/* Header */}
            <div className="flex justify-between items-end border-b border-slate-200 pb-6">
              <div>
                <h2 className="text-5xl font-serif italic font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-pink-600">
                  {activeDashboard.title || 'Data Analysis'}
                </h2>
                <p className="text-base text-slate-500 mt-2">{activeDashboard.insight}</p>
              </div>
            </div>
              

            {/* Insight Card */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-8">
                {/* Highlights Section */}
                {activeDashboard.highlight_data && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-gradient-to-br from-indigo-500 to-indigo-700 p-6 rounded-3xl text-white shadow-xl shadow-indigo-100 relative overflow-hidden group">
                      <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/10 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-700" />
                      <div className="text-[11px] uppercase tracking-[0.2em] font-bold opacity-60 mb-2">Primary Result</div>
                      <div className="text-3xl font-bold mb-1">{activeDashboard.highlight_data.value}</div>
                      <div className="text-sm font-serif italic opacity-80">{activeDashboard.highlight_data.label}</div>
                    </div>
                    <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100 flex flex-col justify-center">
                      <div className="text-[11px] uppercase tracking-[0.2em] font-bold text-slate-400 mb-2">Context</div>
                      <div className="text-slate-600 font-serif italic leading-relaxed">
                        {activeDashboard.highlight_data.context}
                      </div>
                    </div>
                  </div>
                )}

                {/* Chart Section */}
                <div className="space-y-8">
                  {activeDashboard.chart_type === 'multi' && activeDashboard.charts ? (
                    activeDashboard.charts.map((chart: any, idx: number) => (
                      <div key={idx} className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xl shadow-slate-200/50">
                        <div className="flex items-center justify-between mb-8">
                          <div className="text-[11px] uppercase tracking-[0.2em] font-bold text-slate-400 flex items-center gap-2">
                            <BarChart3 size={14} className="text-indigo-500" />
                            {chart.title}
                          </div>
                        </div>
                        <div className="h-[350px]">
                          <ChartRenderer 
                            type={chart.chart_type} 
                            data={executeQuery(chart.sql)} 
                            config={chart} 
                          />
                        </div>
                      </div>
                    ))
                  ) : activeDashboard.chart_type !== 'kpi' ? (
                    <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xl shadow-slate-200/50">
                      <div className="flex items-center justify-between mb-8">
                        <div className="text-[11px] uppercase tracking-[0.2em] font-bold text-slate-400 flex items-center gap-2">
                          <BarChart3 size={14} className="text-indigo-500" />
                          Visualisation
                        </div>
                      </div>
                      <div className="h-[450px]">
                        <ChartRenderer 
                          type={activeDashboard.chart_type} 
                          data={activeDashboard.data} 
                          config={activeDashboard.chart_config} 
                        />
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Table Section */}
                <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xl shadow-slate-200/50">
                  <div className="flex items-center justify-between mb-8">
                    <div className="text-[11px] uppercase tracking-[0.2em] font-bold text-slate-400 flex items-center gap-2">
                      <TableIcon size={14} className="text-pink-500" />
                      Raw Data Preview
                    </div>
                  </div>
                  <div className="rounded-2xl overflow-hidden border border-slate-100">
                    <DataTable data={activeDashboard.data} />
                  </div>
                </div>
              </div>

              <div className="space-y-8">
                {/* Insight Panel */}
                <div className="bg-gradient-to-br from-indigo-600 to-violet-700 text-white rounded-3xl p-8 space-y-8 shadow-2xl shadow-indigo-200 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
                  <div className="text-[11px] uppercase tracking-[0.2em] font-bold opacity-60 flex items-center gap-2">
                    <Lightbulb size={14} />
                    AI Insight
                  </div>
                  <p className="text-2xl font-serif italic leading-relaxed relative z-10">
                    "{activeDashboard.insight}"
                  </p>
                  <div className="pt-8 border-t border-white/10 relative z-10">
                    <div className="text-[10px] uppercase font-bold opacity-40 mb-4 tracking-widest">Generated SQL</div>
                    <div className="bg-black/20 rounded-xl p-4 font-mono text-[11px] break-all border border-white/5 text-indigo-100">
                      {activeDashboard.sql}
                    </div>
                  </div>
                </div>

                {/* Stats Summary */}
                <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xl shadow-slate-200/50 space-y-6">
                  <div className="text-[11px] uppercase tracking-[0.2em] font-bold text-slate-400">Summary</div>
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Total Rows</div>
                      <div className="text-3xl font-mono text-indigo-600">{activeDashboard.data.length}</div>
                    </div>
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Columns</div>
                      <div className="text-3xl font-mono text-pink-600">{Object.keys(activeDashboard.data[0] || {}).length}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
