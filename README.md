# InsightStream: Conversational BI Engine

InsightStream is a powerful, interactive Business Intelligence (BI) dashboard that allows users to analyze their data using natural language. By leveraging the power of Google's Gemini AI and an in-memory SQL engine, InsightStream transforms plain-English questions into precise data visualizations and actionable business insights.

## 🚀 Features

- **Natural Language Querying**: Ask questions about your data in plain English (e.g., "What are the top 5 products by revenue?").
- **AI-Powered SQL Generation**: Automatically converts user questions into optimized SQL queries using Google Gemini.
- **In-Memory Data Processing**: Executes queries instantly in the browser using AlaSQL, ensuring a fast and responsive experience.
- **Dynamic Visualizations**: Automatically selects the most appropriate chart type (Bar, Line, Pie, Area, Scatter, etc.) based on the data and query intent.
- **Actionable Insights**: Provides AI-generated summaries and business insights for every query.
- **CSV Data Support**: Upload your own datasets via CSV for immediate analysis.
- **Interactive Dashboard**: Features a polished, responsive UI with highlight cards, interactive charts, and detailed data tables.
- **Schema Exploration**: Visualize your dataset's structure with an interactive schema diagram.

## 🛠️ Tech Stack

- **Frontend**: React 18, Vite, TypeScript
- **Styling**: Tailwind CSS
- **AI/LLM**: Google Gemini API (@google/genai)
- **Database**: AlaSQL (In-memory SQL)
- **Charts**: Recharts
- **Animations**: Framer Motion (motion/react)
- **Icons**: Lucide React
- **CSV Parsing**: PapaParse

## 📁 Project Structure

- `src/App.tsx`: The main application component, managing state, chat interaction, and dashboard rendering.
- `src/lib/gemini.ts`: Handles communication with the Gemini API, including prompt engineering for SQL generation and insights.
- `src/lib/db.ts`: Manages the in-memory AlaSQL database, CSV initialization, and query execution.
- `src/lib/viz.tsx`: Contains the logic for dynamic chart selection and configuration.
- `src/components/`: Reusable UI components, including the `SchemaDiagram`.

## ⚙️ Setup & Configuration

### Environment Variables

To run this project, you will need to add the following environment variable:

- `GEMINI_API_KEY`: Your Google Gemini API key.

### Installation

1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## 📊 How It Works

1. **Upload**: The user uploads a CSV file.
2. **Initialize**: The data is parsed and loaded into an in-memory AlaSQL table.
3. **Ask**: The user types a question in the chat interface.
4. **Interpret**: Gemini interprets the question, generates a SQL query, and provides a business insight.
5. **Execute**: The SQL query is run against the local database.
6. **Visualize**: The system analyzes the result set and selects the best chart type to display the data.
7. **Insight**: The dashboard updates with the chart, the AI insight, and a raw data preview.

---

Built with ❤️ by the InsightStream Team.
