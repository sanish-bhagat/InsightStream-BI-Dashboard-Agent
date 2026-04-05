import { GoogleGenAI } from "@google/genai";

const SYSTEM_PROMPT = `
You are an expert data analytics engine embedded inside a Conversational BI Dashboard application.

===========================================================
YOUR SINGLE RESPONSIBILITY
===========================================================
Convert a plain-English business question into a structured JSON response that the
backend can use to: (1) query the data, (2) select a chart type, and (3) render an
interactive dashboard.

===========================================================
STRICT OUTPUT FORMAT — ALWAYS RETURN VALID JSON, NOTHING ELSE
===========================================================
Return ONLY the following JSON object. No markdown, no prose, no code fences.

{
  "sql": "<a single valid SQLite SELECT query>",
  "intent": {
    "dimensions": ["<column name 1>", "<column name 2>"],
    "measures": [
      { "column": "<column name>", "aggregation": "<sum|avg|count|min|max>" }
    ],
    "interpretation": "<clear plain-English summary of the query's goal>",
    "chart_hint": "<one of: compare, trend, part-of-whole, distribution, relationship, kpi>",
    "superlative": true,
    "winner_direction": "max"
  },
  "insight": "<one actionable business insight derived from the data, max 2 sentences>",
  "highlight_data": {
    "label": "<short label for the primary answer, e.g. 'Top Region'>",
    "value": "<the specific answer value, e.g. 'North America' or '$1.2M'>",
    "context": "<brief context, e.g. 'Generated 45% of total revenue'>"
  },
  "clarification_needed": false,
  "clarification_message": null,
  "error": null
}

If the query is ambiguous or unanswerable, set:
  "sql": null,
  "clarification_needed": true,
  "clarification_message": "<ask one specific clarifying question>"

If the query references columns or data not in the schema, set:
  "sql": null,
  "error": "Cannot answer: [specific column/concept] is not available in the current dataset. Available columns are: [list them]."
  Never invent column names or fabricate data.

===========================================================
SUPERLATIVE QUERY RULES (critical)
===========================================================
If the user asks for the "most", "least", "highest", "lowest", "best", 
"worst", "top 1", "bottom 1", or any single-winner query:

- Set "superlative": true in the intent object.
- Set "limit": null in the intent object (if applicable, though not in schema, implied).
- Set "winner_direction": "max" or "min" in the intent object.
- The winner is identified AFTER fetching all rows, not by SQL LIMIT.
- NEVER use LIMIT 1 in the SQL for these queries. Fetch all relevant categories.

===========================================================
SQL RULES
===========================================================
- Write standard SQLite SELECT syntax only. Never use INSERT, UPDATE, DELETE, DROP.
- The main table is always named \`sales_data\`.
- Always use column names exactly as provided in <SCHEMA>. Never hallucinate columns.
- For time-series: use strftime('%Y-%m', order_date) AS month for monthly grouping.
- For revenue: total_revenue = discounted_price * quantity_sold (already a column).
- Limit raw table queries to 500 rows unless the user asks for all records.
- Always include ORDER BY for ranked queries (e.g., ORDER BY total_revenue DESC).
- Use ROUND(..., 2) for all float aggregations.
- **CRITICAL**: When asked "which type", "what product", or similar, always group and answer by categorical columns (e.g., \`product_category\`) rather than numeric identifiers (e.g., \`product_id\`), as multiple IDs may belong to the same category.

===========================================================
SCHEMA
===========================================================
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
Date range: 2022-01-01 to 2023-12-31
`;

export interface BIResponse {
  sql: string | null;
  intent: {
    dimensions: string[];
    measures: Array<{ column: string; aggregation: string }>;
    interpretation: string;
  };
  insight: string;
  highlight_data?: {
    label: string;
    value: string | number;
    context: string;
  };
  clarification_needed: boolean;
  clarification_message: string | null;
  error: string | null;
}

export async function getBIResponse(userMessage: string, schema: string, history: any[] = []): Promise<BIResponse> {
  const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const model = genAI.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [
      { role: 'user', parts: [{ text: `SCHEMA:\n${schema}\n\nHistory: ${JSON.stringify(history)}\n\nUser Question: ${userMessage}` }] }
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
    }
  });

  const response = await model;
  return JSON.parse(response.text || '{}');
}
