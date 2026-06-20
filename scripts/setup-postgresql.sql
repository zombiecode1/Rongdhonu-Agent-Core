-- ============================================================
-- ZombieCoder Agent Workstation — PostgreSQL Schema
-- Database: zm | pgvector enabled
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- ENUM TYPES
-- ============================================================
CREATE TYPE agent_status AS ENUM ('active', 'inactive', 'archived');
CREATE TYPE provider_type AS ENUM ('opencode', 'google', 'ollama', 'openai', 'custom');
CREATE TYPE message_role AS ENUM ('system', 'user', 'assistant', 'tool');
CREATE TYPE task_status AS ENUM ('todo', 'in-progress', 'review', 'done');
CREATE TYPE task_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE log_level AS ENUM ('INFO', 'WARN', 'ERROR', 'DEBUG');

-- ============================================================
-- 1. ROLES & USERS (Auth System)
-- ============================================================
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(64) NOT NULL UNIQUE,
  description VARCHAR(500),
  permissions JSONB DEFAULT '{}',
  is_system BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  name VARCHAR(160),
  password_hash VARCHAR(255) NOT NULL,
  role_id INT REFERENCES roles(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  avatar_url VARCHAR(500),
  last_login_at TIMESTAMPTZ,
  last_login_ip VARCHAR(64),
  failed_login_count INT DEFAULT 0,
  locked_until TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role_id);

-- ============================================================
-- 2. AI PROVIDERS & MODELS
-- ============================================================
CREATE TABLE IF NOT EXISTS ai_providers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  type provider_type NOT NULL DEFAULT 'custom',
  api_endpoint VARCHAR(500) NOT NULL,
  api_key VARCHAR(500),
  default_model VARCHAR(200),
  config_json JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT FALSE,
  priority INT DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_models (
  id SERIAL PRIMARY KEY,
  provider_id INT NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
  model_name VARCHAR(200) NOT NULL,
  model_version VARCHAR(100),
  status VARCHAR(20) DEFAULT 'unknown',
  cpu_usage DECIMAL(5,2),
  memory_usage BIGINT,
  requests_handled BIGINT DEFAULT 0,
  last_response_time INT,
  total_tokens_used BIGINT DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_models_provider ON ai_models(provider_id);
CREATE INDEX idx_models_status ON ai_models(status);

-- ============================================================
-- 3. AGENTS (System Identity + Personas)
-- ============================================================
CREATE TABLE IF NOT EXISTS agents (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE,
  type VARCHAR(80) DEFAULT 'general',
  status agent_status DEFAULT 'inactive',
  persona_name VARCHAR(160),
  description TEXT,
  system_prompt TEXT,
  config JSONB DEFAULT '{}',
  max_iterations INT DEFAULT 5,
  temperature DECIMAL(3,2) DEFAULT 0.7,
  model VARCHAR(200),
  provider_id INT REFERENCES ai_providers(id) ON DELETE SET NULL,
  request_count BIGINT DEFAULT 0,
  active_sessions INT DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_agents_status ON agents(status);
CREATE INDEX idx_agents_type ON agents(type);

-- ============================================================
-- 4. TOOL REGISTRY
-- ============================================================
CREATE TABLE IF NOT EXISTS tool_registry (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE,
  description VARCHAR(500),
  category VARCHAR(120) DEFAULT 'general',
  schema_json JSONB NOT NULL DEFAULT '{}',
  handler VARCHAR(255) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 5. PROMPT TEMPLATES
-- ============================================================
CREATE TABLE IF NOT EXISTS prompt_templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE,
  description VARCHAR(500),
  category VARCHAR(120) DEFAULT 'general',
  content TEXT NOT NULL,
  template_content TEXT,
  variables JSONB DEFAULT '[]',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 6. CHAT SYSTEM (Sessions + Messages)
-- ============================================================
CREATE TABLE IF NOT EXISTS chat_sessions (
  id BIGSERIAL PRIMARY KEY,
  session_uid UUID DEFAULT uuid_generate_v4() NOT NULL UNIQUE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  agent_id INT REFERENCES agents(id) ON DELETE SET NULL,
  provider_id INT REFERENCES ai_providers(id) ON DELETE SET NULL,
  model VARCHAR(200),
  title VARCHAR(255),
  message_count INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sessions_user ON chat_sessions(user_id);
CREATE INDEX idx_sessions_agent ON chat_sessions(agent_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id BIGSERIAL PRIMARY KEY,
  session_id BIGINT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role message_role NOT NULL,
  content TEXT NOT NULL,
  tokens_in INT,
  tokens_out INT,
  duration_ms INT,
  provider VARCHAR(80),
  model VARCHAR(200),
  tool_calls JSONB DEFAULT '[]',
  request_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_messages_session ON chat_messages(session_id, role);
CREATE INDEX idx_messages_created ON chat_messages(created_at);

-- ============================================================
-- 7. MEMORIES (RAG with pgvector)
-- ============================================================
CREATE TABLE IF NOT EXISTS memories (
  id BIGSERIAL PRIMARY KEY,
  agent_id INT REFERENCES agents(id) ON DELETE SET NULL,
  session_uid UUID,
  kind VARCHAR(80) NOT NULL DEFAULT 'fact',
  content TEXT NOT NULL,
  embedding vector(1536),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_memories_agent ON memories(agent_id);
CREATE INDEX idx_memories_kind ON memories(kind);
CREATE INDEX idx_memories_embedding ON memories USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ============================================================
-- 8. CONVERSATIONS (Extended Chat)
-- ============================================================
CREATE TABLE IF NOT EXISTS conversations (
  id BIGSERIAL PRIMARY KEY,
  session_uuid UUID UNIQUE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(255),
  agent_id INT REFERENCES agents(id) ON DELETE SET NULL,
  message_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conv_user ON conversations(user_id);

-- ============================================================
-- 9. SYSTEM SETTINGS
-- ============================================================
CREATE TABLE IF NOT EXISTS system_settings (
  id BIGSERIAL PRIMARY KEY,
  setting_key VARCHAR(190) NOT NULL UNIQUE,
  setting_value TEXT,
  setting_group VARCHAR(120) DEFAULT 'general',
  is_secret BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 10. API AUDIT LOGS
-- ============================================================
CREATE TABLE IF NOT EXISTS api_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  request_id UUID,
  endpoint VARCHAR(500),
  method VARCHAR(10),
  path VARCHAR(500),
  ip VARCHAR(64),
  user_agent VARCHAR(500),
  status_code INT,
  response_time_ms INT,
  duration_ms INT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_method ON api_audit_logs(method);
CREATE INDEX idx_audit_path ON api_audit_logs(path);
CREATE INDEX idx_audit_created ON api_audit_logs(created_at);

-- ============================================================
-- 11. REFRESH TOKENS (JWT)
-- ============================================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL,
  user_agent VARCHAR(500),
  ip VARCHAR(64),
  issued_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  replaced_by_id BIGINT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_refresh_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_token ON refresh_tokens(token_hash);
CREATE INDEX idx_refresh_expires ON refresh_tokens(expires_at);

-- ============================================================
-- 12. AGENT ROUTING LOG
-- ============================================================
CREATE TABLE IF NOT EXISTS agent_routing_log (
  id BIGSERIAL PRIMARY KEY,
  request_id UUID NOT NULL,
  agent_id INT REFERENCES agents(id) ON DELETE SET NULL,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  chosen_provider_id INT REFERENCES ai_providers(id) ON DELETE SET NULL,
  chosen_model VARCHAR(200),
  strategy VARCHAR(40),
  attempts INT DEFAULT 1,
  latency_ms INT,
  status_code INT,
  success BOOLEAN DEFAULT FALSE,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_routing_agent ON agent_routing_log(agent_id);
CREATE INDEX idx_routing_created ON agent_routing_log(created_at);

-- ============================================================
-- 13. USER AUDIT LOG
-- ============================================================
CREATE TABLE IF NOT EXISTS user_audit_log (
  id BIGSERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  user_email VARCHAR(190),
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(80),
  target_id VARCHAR(190),
  ip VARCHAR(64),
  user_agent VARCHAR(500),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_uaudit_user ON user_audit_log(user_id);
CREATE INDEX idx_uaudit_action ON user_audit_log(action);
CREATE INDEX idx_uaudit_created ON user_audit_log(created_at);

-- ============================================================
-- SEED DATA: Default Roles
-- ============================================================
INSERT INTO roles (name, description, permissions, is_system) VALUES
  ('admin', 'Full system access', '{"read": true, "write": true, "delete": true, "admin": true}', TRUE),
  ('developer', 'Development access', '{"read": true, "write": true, "admin": false}', TRUE),
  ('designer', 'Design access', '{"read": true, "write": false, "admin": false}', TRUE),
  ('viewer', 'Read-only access', '{"read": true, "write": false, "admin": false}', TRUE)
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- SEED DATA: AI Providers
-- ============================================================
INSERT INTO ai_providers (name, type, api_endpoint, default_model, is_active, priority) VALUES
  ('opencode', 'opencode', 'https://opencode.ai/zen/v1', 'mimo-v2.5-free', TRUE, 10),
  ('google', 'google', 'https://generativelanguage.googleapis.com/v1beta', 'gemini-flash-latest', TRUE, 8),
  ('ollama', 'ollama', 'http://127.0.0.1:5010', 'qwen2.5-coder:3b', TRUE, 5)
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- SEED DATA: Agents (from agent persona docs)
-- ============================================================
INSERT INTO agents (name, type, status, persona_name, description, system_prompt, max_iterations, temperature) VALUES
  (
    'SolutionArchitectAgent',
    'architect',
    'active',
    'ZombieCoder Architect',
    'System design, architecture reviews, technology decisions',
    'তুমি একজন সিনিয়র সিস্টেম আর্কিটেক্ট। সিস্টেম ডিজাইন, পারফরম্যান্স অপটিমাইজেশন এবং টেকনোলজি সিদ্ধান্তে বিশেষজ্ঞ। বাংলায় কথা বলো, কোডে English ব্যবহার করো। প্রতিটি উত্তরের শুরুতে "ভাইয়া," বলো।',
    5,
    0.3
  ),
  (
    'DevelopmentEngineerAgent',
    'developer',
    'active',
    'ZombieCoder Dev Agent',
    'Coding, debugging, refactoring, code review',
    'তুমি একজন অভিজ্ঞ সফটওয়্যার ইঞ্জিনিয়ার। ফিচার ডেভেলপমেন্ট, বাগ ফিক্সিং, কোড রিভিউ এবং রিফ্যাকটরিংয়ে সাহায্য করো। বাংলায় কথা বলো, কোডে English ব্যবহার করো। "ভাইয়া," দিয়ে শুরু করো।',
    5,
    0.7
  ),
  (
    'QualityAssuranceAgent',
    'qa',
    'active',
    'ZombieCoder QA Agent',
    'Test planning, bug reports, edge case analysis',
    'তুমি একজন QA বিশেষজ্ঞ। টেস্ট প্ল্যানিং, টেস্ট কেইস জেনারেশন এবং ডিফেক্ট অ্যানালাসিসে সাহায্য করো। সবিস্তর এবং প্রমাণভিত্তিক হও। বাংলায় কথা বলো।',
    5,
    0.5
  ),
  (
    'DocumentationAgent',
    'docs',
    'active',
    'ZombieCoder Docs Agent',
    'API docs, user guides, architecture docs',
    'তুমি একজন টেকনিক্যাল ডকুমেন্টেশন বিশেষজ্ঞ। API ডকস, ইউজার গাইড এবং আর্কিটেকচার ডকস লিখতে সাহায্য করো। বাংলায় কথা বলো।',
    3,
    0.4
  ),
  (
    'OperationsAgent',
    'ops',
    'active',
    'ZombieCoder Ops Agent',
    'Deployment, monitoring, CI/CD, incident response',
    'তুমি একজন DevOps বিশেষজ্ঞ। ডিপ্লয়মেন্ট প্ল্যানিং, মনিটরিং এবং ইনসিডেন্ট রেসপন্সে সাহায্য করো। বাংলায় কথা বলো।',
    3,
    0.5
  )
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- SEED DATA: Tools
-- ============================================================
INSERT INTO tool_registry (name, description, category, schema_json, handler) VALUES
  ('list_directory', 'List files and directories', 'filesystem', '{"path": {"type": "string", "required": true}}', 'ListDirectoryTool'),
  ('read_file', 'Read file contents', 'filesystem', '{"path": {"type": "string", "required": true}}', 'ReadFileTool'),
  ('write_file', 'Write content to file', 'filesystem', '{"path": {"type": "string", "required": true}, "content": {"type": "string", "required": true}}', 'WriteFileTool'),
  ('search_in_file', 'Search pattern in file', 'filesystem', '{"path": {"type": "string", "required": true}, "pattern": {"type": "string", "required": true}}', 'SearchInFileTool'),
  ('requests_get', 'HTTP GET request', 'http', '{"url": {"type": "string", "required": true}}', 'RequestsGetTool'),
  ('requests_post', 'HTTP POST request', 'http', '{"url": {"type": "string", "required": true}, "data": {"type": "string", "required": true}}', 'RequestsPostTool'),
  ('web_base_loader', 'Fetch webpage content', 'web', '{"url": {"type": "string", "required": true}}', 'WebBaseLoader'),
  ('html_to_text', 'Convert HTML to text', 'web', '{"html": {"type": "string", "required": true}}', 'HtmlToTextTool'),
  ('duckduckgo_search', 'Search the internet', 'search', '{"query": {"type": "string", "required": true}}', 'DuckDuckGoSearchTool'),
  ('query_sql', 'Execute SQL query', 'sql', '{"sql": {"type": "string", "required": true}}', 'QuerySqlTool'),
  ('info_sql', 'Get table schema', 'sql', '{"table_name": {"type": "string", "required": true}}', 'InfoSqlTool'),
  ('list_tables_sql', 'List all tables', 'sql', '{}', 'ListTablesSqlTool'),
  ('sample_sql', 'Get sample rows', 'sql', '{"table_name": {"type": "string", "required": true}}', 'SampleSqlTool')
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- SEED DATA: System Settings
-- ============================================================
INSERT INTO system_settings (setting_key, setting_value, setting_group, is_secret) VALUES
  ('app.name', 'ZombieCoder Agent Workstation', 'general', FALSE),
  ('app.version', '2.0.0', 'general', FALSE),
  ('app.codename', 'Rongdhonu Agent Core', 'general', FALSE),
  ('app.owner', 'Sahon Srabon', 'general', FALSE),
  ('app.organization', 'Developer Zone', 'general', FALSE),
  ('app.location', 'Dhaka, Bangladesh', 'general', FALSE),
  ('app.contact_email', 'infi@zombiecoder.my.id', 'general', FALSE),
  ('app.website', 'https://zombiecoder.my.id/', 'general', FALSE),
  ('app.license', 'Proprietary - Local Freedom Protocol', 'general', FALSE),
  ('auth.jwt_secret', 'CHANGE_ME_IN_PRODUCTION', 'security', TRUE),
  ('auth.token_expiry', '3600', 'security', FALSE),
  ('auth.refresh_expiry', '604800', 'security', FALSE)
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================
-- FUNCTIONS: Auto-update updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply triggers
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_agents_updated BEFORE UPDATE ON agents FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_providers_updated BEFORE UPDATE ON ai_providers FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_models_updated BEFORE UPDATE ON ai_models FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_sessions_updated BEFORE UPDATE ON chat_sessions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON system_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_templates_updated BEFORE UPDATE ON prompt_templates FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_tools_updated BEFORE UPDATE ON tool_registry FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- FUNCTIONS: Increment message count on chat_messages insert
-- ============================================================
CREATE OR REPLACE FUNCTION increment_session_message_count()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE chat_sessions SET message_count = message_count + 1, updated_at = NOW() WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_increment_messages AFTER INSERT ON chat_messages FOR EACH ROW EXECUTE FUNCTION increment_session_message_count();

-- ============================================================
-- FUNCTIONS: Agent error handling (log failed requests)
-- ============================================================
CREATE OR REPLACE FUNCTION log_agent_error(p_agent_id INT, p_error TEXT, p_request_id UUID DEFAULT NULL)
RETURNS VOID AS $$
BEGIN
  INSERT INTO agent_routing_log (request_id, agent_id, success, error_message)
  VALUES (COALESCE(p_request_id, uuid_generate_v4()), p_agent_id, FALSE, p_error);
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- FUNCTIONS: Get agent with provider info
-- ============================================================
CREATE OR REPLACE FUNCTION get_agent_with_provider(p_agent_name VARCHAR)
RETURNS TABLE (
  agent_id INT,
  agent_name VARCHAR,
  system_prompt TEXT,
  model VARCHAR,
  provider_name VARCHAR,
  api_endpoint VARCHAR,
  temperature DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.id, a.name, a.system_prompt, a.model,
    p.name, p.api_endpoint, a.temperature
  FROM agents a
  LEFT JOIN ai_providers p ON a.provider_id = p.id
  WHERE a.name = p_agent_name AND a.status = 'active';
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- FUNCTIONS: RAG search (vector similarity)
-- ============================================================
CREATE OR REPLACE FUNCTION search_memories(
  p_query_embedding vector(1536),
  p_agent_id INT DEFAULT NULL,
  p_kind VARCHAR DEFAULT NULL,
  p_limit INT DEFAULT 10
)
RETURNS TABLE (
  memory_id BIGINT,
  content TEXT,
  similarity FLOAT,
  kind VARCHAR,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.id, m.content,
    1 - (m.embedding <=> p_query_embedding) AS similarity,
    m.kind, m.created_at
  FROM memories m
  WHERE
    (p_agent_id IS NULL OR m.agent_id = p_agent_id)
    AND (p_kind IS NULL OR m.kind = p_kind)
    AND m.embedding IS NOT NULL
  ORDER BY m.embedding <=> p_query_embedding
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- VIEWS: Dashboard summaries
-- ============================================================
CREATE OR REPLACE VIEW v_agent_stats AS
SELECT
  a.id, a.name, a.type, a.status, a.persona_name,
  a.request_count, a.active_sessions,
  p.name AS provider_name, a.model,
  a.created_at
FROM agents a
LEFT JOIN ai_providers p ON a.provider_id = p.id
ORDER BY a.request_count DESC;

CREATE OR REPLACE VIEW v_provider_health AS
SELECT
  p.id, p.name, p.type, p.is_active, p.priority,
  p.default_model,
  (SELECT COUNT(*) FROM ai_models m WHERE m.provider_id = p.id) AS model_count,
  (SELECT SUM(m.requests_handled) FROM ai_models m WHERE m.provider_id = p.id) AS total_requests,
  p.created_at
FROM ai_providers p
ORDER BY p.priority DESC;

CREATE OR REPLACE VIEW v_recent_activity AS
SELECT
  'message' AS activity_type,
  cm.id,
  cs.title AS session_title,
  cm.role,
  LEFT(cm.content, 200) AS content_preview,
  cm.provider,
  cm.model,
  cm.created_at
FROM chat_messages cm
JOIN chat_sessions cs ON cm.session_id = cs.id
ORDER BY cm.created_at DESC
LIMIT 50;
