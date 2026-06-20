/**
 * ZombieCoder Database Setup Script
 * ডাটাবেজ টেবিল তৈরি ও স্যাম্পল ডাটা যোগ করে
 */

import * as mysql from "mysql2/promise";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.join(__dirname, "..", ".env") });

async function setup() {
  const config = {
    host: process.env.MYSQL_HOST || "localhost",
    port: parseInt(process.env.MYSQL_PORT || "3306", 10),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "105585",
  };

  console.log("🔗 Connecting to MySQL...");
  const conn = await mysql.createConnection(config);

  // Create database if not exists
  const dbName = process.env.MYSQL_DATABASE || "zombiecoder";
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conn.query(`USE \`${dbName}\``);
  console.log(`✅ Database "${dbName}" ready`);

  // ============================================
  // Table: users
  // ============================================
  await conn.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) UNIQUE NOT NULL,
      role ENUM('admin', 'developer', 'designer', 'manager') DEFAULT 'developer',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  console.log("✅ Table 'users' created");

  // ============================================
  // Table: projects
  // ============================================
  await conn.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      description TEXT,
      status ENUM('active', 'completed', 'archived', 'on-hold') DEFAULT 'active',
      owner_id INT,
      budget DECIMAL(12, 2) DEFAULT 0,
      start_date DATE,
      end_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);
  console.log("✅ Table 'projects' created");

  // ============================================
  // Table: tasks
  // ============================================
  await conn.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      status ENUM('todo', 'in-progress', 'review', 'done') DEFAULT 'todo',
      priority ENUM('low', 'medium', 'high', 'critical') DEFAULT 'medium',
      project_id INT,
      assignee_id INT,
      estimated_hours DECIMAL(6, 2),
      actual_hours DECIMAL(6, 2),
      due_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);
  console.log("✅ Table 'tasks' created");

  // ============================================
  // Table: server_logs
  // ============================================
  await conn.query(`
    CREATE TABLE IF NOT EXISTS server_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      level ENUM('INFO', 'WARN', 'ERROR') DEFAULT 'INFO',
      method VARCHAR(10),
      endpoint VARCHAR(500),
      status_code INT,
      duration_ms INT,
      ip_address VARCHAR(50),
      message TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  console.log("✅ Table 'server_logs' created");

  // ============================================
  // Table: api_keys
  // ============================================
  await conn.query(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      key_hash VARCHAR(255) NOT NULL,
      user_id INT,
      permissions JSON,
      is_active BOOLEAN DEFAULT TRUE,
      expires_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log("✅ Table 'api_keys' created");

  // ============================================
  // Insert Sample Data
  // ============================================

  // Clear existing data (optional, for fresh start)
  await conn.query("DELETE FROM tasks");
  await conn.query("DELETE FROM projects");
  await conn.query("DELETE FROM api_keys");
  await conn.query("DELETE FROM users");
  await conn.query("DELETE FROM server_logs");

  // Users
  await conn.query(`
    INSERT INTO users (name, email, role) VALUES
    ('Sahon Srabon', 'infi@zombiecoder.my.id', 'admin'),
    ('Rahim Ahmed', 'rahim@devzone.com', 'developer'),
    ('Karim Hassan', 'karim@devzone.com', 'developer'),
    ('Fatima Begum', 'fatima@devzone.com', 'designer'),
    ('Jamal Uddin', 'jamal@devzone.com', 'manager')
  `);
  console.log("✅ 5 users inserted");

  // Projects
  await conn.query(`
    INSERT INTO projects (name, description, status, owner_id, budget, start_date, end_date) VALUES
    ('ZombieCoder Agent Workstation', 'Multi-agent AI workstation with tool execution', 'active', 1, 50000.00, '2026-01-15', '2026-12-31'),
    ('E-Commerce Platform', 'Full-stack e-commerce with React & Node.js', 'active', 2, 120000.00, '2026-03-01', '2026-09-30'),
    ('Mobile Banking App', 'Secure banking app with biometric auth', 'on-hold', 3, 200000.00, '2026-02-15', '2026-11-30'),
    ('Portfolio Website', 'Personal portfolio with blog', 'completed', 4, 15000.00, '2026-01-01', '2026-02-28'),
    ('AI Chatbot System', 'Customer support chatbot with RAG', 'active', 1, 75000.00, '2026-04-01', '2027-03-31')
  `);
  console.log("✅ 5 projects inserted");

  // Tasks
  await conn.query(`
    INSERT INTO tasks (title, description, status, priority, project_id, assignee_id, estimated_hours, actual_hours, due_date) VALUES
    ('Setup MySQL database', 'Configure MySQL and create tables', 'done', 'high', 1, 2, 4.00, 3.50, '2026-06-15'),
    ('Build REST API', 'Create all API endpoints', 'in-progress', 'high', 1, 2, 20.00, 12.00, '2026-06-30'),
    ('Design UI Dashboard', 'Create dashboard mockups', 'review', 'medium', 1, 4, 16.00, 14.00, '2026-06-25'),
    ('Write unit tests', 'Test all components', 'todo', 'high', 1, 3, 12.00, NULL, '2026-07-15'),
    ('Deploy to production', 'CI/CD pipeline setup', 'todo', 'critical', 1, 5, 8.00, NULL, '2026-07-30'),
    ('Product catalog page', 'Browse products with filters', 'in-progress', 'high', 2, 2, 16.00, 8.00, '2026-07-10'),
    ('Payment integration', 'Stripe payment gateway', 'todo', 'critical', 2, 3, 24.00, NULL, '2026-07-20'),
    ('User authentication', 'Login, register, forgot password', 'done', 'high', 2, 2, 12.00, 10.00, '2026-06-10'),
    ('Biometric login setup', 'Fingerprint & face recognition', 'in-progress', 'high', 3, 3, 30.00, 15.00, '2026-08-15'),
    ('Blog page design', 'Responsive blog layout', 'done', 'medium', 4, 4, 8.00, 7.00, '2026-02-15'),
    ('RAG knowledge base', 'Vector store for documents', 'in-progress', 'high', 5, 1, 40.00, 20.00, '2026-08-30'),
    ('Chat widget', 'Embeddable chat component', 'todo', 'medium', 5, 4, 16.00, NULL, '2026-09-15')
  `);
  console.log("✅ 12 tasks inserted");

  // Server logs
  await conn.query(`
    INSERT INTO server_logs (level, method, endpoint, status_code, duration_ms, ip_address, message) VALUES
    ('INFO', 'GET', '/health', 200, 5, '127.0.0.1', 'Server started successfully'),
    ('INFO', 'POST', '/api/chat', 200, 1250, '192.168.1.100', 'Agent chat completed'),
    ('WARN', 'POST', '/api/providers/test', 503, 5000, '192.168.1.101', 'Provider timeout'),
    ('ERROR', 'POST', '/api/tools/execute', 500, 200, '10.0.0.5', 'Tool execution failed: file not found'),
    ('INFO', 'GET', '/api/tools', 200, 15, '127.0.0.1', 'Listed 13 tools'),
    ('INFO', 'GET', '/api/agents', 200, 8, '127.0.0.1', 'Listed 5 agents'),
    ('INFO', 'POST', '/api/supervisor', 200, 3500, '192.168.1.100', 'Supervisor delegation completed')
  `);
  console.log("✅ 7 server logs inserted");

  // API Keys
  await conn.query(`
    INSERT INTO api_keys (name, key_hash, user_id, permissions, is_active) VALUES
    ('Development Key', 'zc_dev_a1b2c3d4e5f6', 1, '{"read": true, "write": true, "admin": true}', TRUE),
    ('Testing Key', 'zc_test_x7y8z9w0v1u2', 2, '{"read": true, "write": false, "admin": false}', TRUE),
    ('CI/CD Key', 'zc_ci_m3n4o5p6q7r8', 5, '{"read": true, "write": true, "admin": false}', TRUE)
  `);
  console.log("✅ 3 API keys inserted");

  console.log("\n🎉 Database setup complete!");
  console.log(`📊 Database: ${dbName}`);
  console.log("📋 Tables: users, projects, tasks, server_logs, api_keys");
  console.log("📝 Sample data: 5 users, 5 projects, 12 tasks, 7 logs, 3 API keys");

  await conn.end();
}

setup().catch((err) => {
  console.error("❌ Setup failed:", err.message);
  process.exit(1);
});
