import alasql from 'alasql';

let dbInitialized = false;

export async function getDb() {
  if (dbInitialized) return alasql;

  try {
    alasql('CREATE TABLE IF NOT EXISTS sales_data');
    dbInitialized = true;
    return alasql;
  } catch (err) {
    console.error('Failed to initialize alasql:', err);
    throw new Error('Database initialization failed.');
  }
}

export async function initDbWithCsv(csvData: any[]) {
  if (!csvData || csvData.length === 0) return;
  
  try {
    alasql('DROP TABLE IF EXISTS sales_data');
    alasql('CREATE TABLE IF NOT EXISTS sales_data');
    alasql('SELECT * INTO sales_data FROM ?', [csvData]);
    dbInitialized = true;
    return alasql;
  } catch (err) {
    console.error('Failed to initialize alasql from CSV:', err);
    throw new Error('CSV Database initialization failed.');
  }
}

export function executeQuery(sql: string): any[] {
  try {
    // alasql returns an array of objects directly
    const result = alasql(sql);
    return Array.isArray(result) ? result : [result];
  } catch (err: any) {
    console.error('SQL Error:', err);
    throw err;
  }
}

export function getTableSchema(): string {
  try {
    // Try to get columns from the table metadata
    const res = alasql('SHOW COLUMNS FROM sales_data');
    if (Array.isArray(res) && res.length > 0) {
      return res.map((col: any) => col.columnid).join(', ');
    }
    
    // Fallback: Query one row and get keys
    const data = alasql('SELECT * FROM sales_data LIMIT 1');
    if (Array.isArray(data) && data.length > 0) {
      return Object.keys(data[0]).join(', ');
    }

    // Second Fallback: If table is empty but exists, try to find it in alasql.tables
    const table = (alasql as any).tables.sales_data;
    if (table && table.columns) {
      return (table.columns as any[]).map((c: any) => c.columnid).join(', ');
    }
    
    return '';
  } catch (err) {
    console.error('Error getting table schema:', err);
    return '';
  }
}

export function getStructuredSchema() {
  const schemaStr = getTableSchema();
  if (!schemaStr) return { columns: [] };
  
  const colNames = schemaStr.split(', ').filter(Boolean);
  const firstRow = executeQuery('SELECT * FROM sales_data LIMIT 1')[0];
  
  const columns = colNames.map(name => {
    const val = firstRow ? firstRow[name] : null;
    let type: 'categorical' | 'numeric' | 'datetime' | 'boolean' = 'categorical';
    
    if (typeof val === 'number') {
      type = 'numeric';
    } else if (typeof val === 'boolean') {
      type = 'boolean';
    } else if (typeof val === 'string') {
      // Basic check for date format YYYY-MM-DD or similar
      if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
        type = 'datetime';
      } else if (!isNaN(Date.parse(val)) && val.length > 8 && /\d/.test(val)) {
        // Only if it has digits and parses as date
        type = 'datetime';
      }
    }
    
    return { name, type };
  });
  
  return { columns };
}
