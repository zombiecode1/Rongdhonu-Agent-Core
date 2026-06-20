/**
 * SQL Database Toolkit
 * কাজ: Database query ও schema inspection
 * Note: Database adapters are interfaces - actual implementations use pg/better-sqlite3
 */

import { BaseTool, ToolDefinition, ToolResult } from "../tool-base";

// ============================================================
// Database Interface
// ============================================================
export interface DatabaseAdapter {
  name: string;
  query(sql: string): Promise<{ columns: string[]; rows: unknown[][] }>;
  getTableNames(): Promise<string[]>;
  getTableSchema(tableName: string): Promise<string>;
  getTableSample(tableName: string, limit?: number): Promise<{ columns: string[]; rows: unknown[][] }>;
}

// ============================================================
// In-Memory SQLite (for demo/testing)
// ============================================================
export class SQLiteAdapter implements DatabaseAdapter {
  name = "sqlite";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private db: any;

  constructor(private dbPath: string) {}

  private async getDb() {
    if (!this.db) {
      try {
        const sqlite3 = await import("better-sqlite3");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        this.db = new (sqlite3 as any).default(this.dbPath);
      } catch {
        throw new Error("better-sqlite3 not installed. Run: npm install better-sqlite3 @types/better-sqlite3");
      }
    }
    return this.db;
  }

  async query(sql: string) {
    const db = await this.getDb();
    const stmt = db.prepare(sql);
    const rows: Record<string, unknown>[] = stmt.all();
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { columns, rows: rows.map((r: Record<string, unknown>) => Object.values(r)) };
  }

  async getTableNames() {
    const result = await this.query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
    return result.rows.map((r) => String(r[0]));
  }

  async getTableSchema(tableName: string) {
    const result = await this.query(`PRAGMA table_info(${tableName})`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return result.rows.map((r: any[]) => `${r[1]} (${r[2]})${r[5] ? " PRIMARY KEY" : ""}`).join(", ");
  }

  async getTableSample(tableName: string, limit = 3) {
    return this.query(`SELECT * FROM ${tableName} LIMIT ${limit}`);
  }
}

// ============================================================
// MySQL/MariaDB Adapter (PHPMyAdmin compatible)
// ============================================================
export class MySQLAdapter implements DatabaseAdapter {
  name = "mysql";

  constructor(private config: { host: string; port: number; user: string; password: string; database: string }) {}

  private async getConnection() {
    try {
      const mysql = await import("mysql2/promise");
      const conn = await mysql.createConnection({
        host: this.config.host,
        port: this.config.port,
        user: this.config.user,
        password: this.config.password,
        database: this.config.database,
      });
      return conn;
    } catch {
      throw new Error("mysql2 not installed. Run: npm install mysql2");
    }
  }

  async query(sql: string) {
    const conn = await this.getConnection();
    try {
      const [rows, fields] = await conn.execute(sql);
      const columns = Array.isArray(fields) ? fields.map((f: any) => f.name) : [];
      const data = Array.isArray(rows) ? rows as any[] : [];
      return {
        columns,
        rows: data.map((r: any) => Object.values(r)),
      };
    } finally {
      await conn.end();
    }
  }

  async getTableNames() {
    const result = await this.query("SHOW TABLES");
    return result.rows.map((r) => String(r[0]));
  }

  async getTableSchema(tableName: string) {
    const result = await this.query(`DESCRIBE \`${tableName}\``);
    return result.rows.map((r: any[]) => `${r[0]} (${r[1]})${r[2] === "NO" ? " NOT NULL" : ""}${r[3] === "PRI" ? " PRIMARY KEY" : ""}`).join(", ");
  }

  async getTableSample(tableName: string, limit = 3) {
    return this.query(`SELECT * FROM \`${tableName}\` LIMIT ${limit}`);
  }
}

// ============================================================
// PostgreSQL Adapter
// ============================================================
export class PostgreSQLAdapter implements DatabaseAdapter {
  name = "postgresql";

  /**
   * @param config Either a connection string OR individual host/port/user/password/database params
   */
  constructor(
    private config:
      | string
      | { host: string; port: number; user: string; password: string; database: string }
  ) {}

  private getClientConfig(): { connectionString?: string; host?: string; port?: number; user?: string; password?: string; database?: string } {
    if (typeof this.config === "string") {
      return { connectionString: this.config };
    }
    return {
      host: this.config.host,
      port: this.config.port,
      user: this.config.user,
      password: this.config.password,
      database: this.config.database,
    };
  }

  async query(sql: string) {
    try {
      const { Client } = await import("pg");
      const client = new Client(this.getClientConfig());
      await client.connect();
      try {
        const result = await client.query(sql);
        return {
          columns: result.fields.map((f: { name: string }) => f.name),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rows: result.rows.map((r: Record<string, any>) => Object.values(r)),
        };
      } finally {
        await client.end();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`PostgreSQL query failed: ${msg}`);
    }
  }

  async getTableNames() {
    const result = await this.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    return result.rows.map((r) => String(r[0]));
  }

  async getTableSchema(tableName: string) {
    const result = await this.query(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = '${tableName}'`
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return result.rows.map((r: any[]) => `${r[0]} (${r[1]})${r[2] === "NO" ? " NOT NULL" : ""}`).join(", ");
  }

  async getTableSample(tableName: string, limit = 3) {
    return this.query(`SELECT * FROM ${tableName} LIMIT ${limit}`);
  }
}

// ============================================================
// SQL Tools
// ============================================================

export class QuerySqlTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "query_sql",
    description: "Execute a SQL query and return results.",
    parameters: {
      sql: { type: "string", description: "SQL query to execute", required: true },
    },
  };

  constructor(private db: DatabaseAdapter) { super(); }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const result = await this.db.query(String(input.sql));
      const header = result.columns.join(" | ");
      const rows = result.rows.map((r) => r.join(" | ")).join("\n");
      return { success: true, output: `${header}\n${"-".repeat(40)}\n${rows || "(no results)"}` };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

export class InfoSqlTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "info_sql",
    description: "Get schema information for a database table.",
    parameters: {
      table_name: { type: "string", description: "Table name to inspect", required: true },
    },
  };

  constructor(private db: DatabaseAdapter) { super(); }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const schema = await this.db.getTableSchema(String(input.table_name));
      return { success: true, output: `Schema:\n${schema}` };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

export class ListTablesSqlTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "list_tables_sql",
    description: "List all tables in the database.",
    parameters: {},
  };

  constructor(private db: DatabaseAdapter) { super(); }

  async execute(): Promise<ToolResult> {
    try {
      const tables = await this.db.getTableNames();
      return { success: true, output: tables.join("\n") || "(no tables)" };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

export class SampleSqlTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "sample_sql",
    description: "Get sample rows from a table.",
    parameters: {
      table_name: { type: "string", description: "Table name", required: true },
      limit: { type: "number", description: "Number of rows (default: 3)", required: false },
    },
  };

  constructor(private db: DatabaseAdapter) { super(); }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const result = await this.db.getTableSample(String(input.table_name), Number(input.limit) || 3);
      const header = result.columns.join(" | ");
      const rows = result.rows.map((r) => r.join(" | ")).join("\n");
      return { success: true, output: `${header}\n${"-".repeat(40)}\n${rows}` };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}
