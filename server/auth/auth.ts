/**
 * ZombieCoder Agent Workstation — Authentication Module
 *
 * JWT-based authentication system with PostgreSQL backend.
 *
 * Features:
 * - User registration (with password hashing)
 * - Login (returns access + refresh tokens)
 * - Token refresh
 * - Role-based access (admin, user)
 *
 * Security:
 * - Passwords hashed with PBKDF2 (similar to bcrypt)
 * - Tokens signed with HMAC-SHA256
 * - Refresh tokens stored in database
 *
 * Routes:
 * - POST /api/auth/register
 * - POST /api/auth/login
 * - POST /api/auth/refresh
 * - GET  /api/auth/me
 * - POST /api/auth/logout
 */

import * as crypto from "crypto";
import { Pool } from "pg";

// ============================================================
// Config
// ============================================================
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(64).toString("hex");
const ACCESS_TOKEN_EXPIRY = 15 * 60; // 15 minutes
const REFRESH_TOKEN_EXPIRY = 7 * 24 * 60 * 60; // 7 days
const PBKDF2_ITERATIONS = 10000;

// ============================================================
// Types
// ============================================================
export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: string;
  display_name?: string;
  is_active: boolean;
  created_at: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface JWTPayload {
  sub: string;
  username: string;
  email: string;
  role: string;
  type?: string;
  iat: number;
  exp: number;
}

// ============================================================
// Database Pool
// ============================================================
let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      host: process.env.POSTGRES_HOST || "localhost",
      port: parseInt(process.env.POSTGRES_PORT || "5432", 10),
      user: process.env.POSTGRES_USER || "postgres",
      password: process.env.POSTGRES_PASSWORD || "105585",
      database: process.env.POSTGRES_DATABASE || "zm",
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

// ============================================================
// Password Hashing
// ============================================================
function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.pbkdf2(password, salt, PBKDF2_ITERATIONS, 64, "sha512", (err, key) => {
      if (err) return reject(err);
      resolve(`${PBKDF2_ITERATIONS}.${salt}.${key.toString("hex")}`);
    });
  });
}

function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split(".");
    if (parts.length !== 3) return resolve(false);
    const iterations = parseInt(parts[0], 10);
    const salt = parts[1];
    const hash = parts[2];
    crypto.pbkdf2(password, salt, iterations, 64, "sha512", (err, key) => {
      if (err) return reject(err);
      resolve(key.toString("hex") === hash);
    });
  });
}

// ============================================================
// JWT
// ============================================================
function base64url(data: Buffer | string): string {
  const str = typeof data === "string" ? data : data.toString("base64");
  return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function createJWT(payload: Record<string, unknown>, expiresIn: number): string {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + expiresIn }));
  const signature = base64url(
    crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifyJWT(token: string): JWTPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expectedSig = base64url(
      crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest()
    );
    if (signature !== expectedSig) return null;
    const payload = JSON.parse(Buffer.from(body, "base64").toString()) as JWTPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

// ============================================================
// Auth Functions
// ============================================================
export async function registerUser(
  username: string,
  email: string,
  password: string,
  displayName?: string
): Promise<{ user: AuthUser; tokens: TokenPair }> {
  const client = await getPool().connect();
  try {
    const existing = await client.query(
      "SELECT id FROM users WHERE username = $1 OR email = $2",
      [username, email]
    );
    if (existing.rows.length > 0) {
      throw new Error("Username or email already exists");
    }

    const passwordHash = await hashPassword(password);
    const roleResult = await client.query("SELECT id FROM roles WHERE name = $1", ["user"]);
    const roleId = roleResult.rows[0]?.id;

    const result = await client.query(
      `INSERT INTO users (username, email, password_hash, role_id, display_name, is_active)
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING id, username, email, display_name, is_active, created_at`,
      [username, email, passwordHash, roleId, displayName || username]
    );

    const user = result.rows[0];
    const roleName = await client.query("SELECT name FROM roles WHERE id = $1", [roleId]);
    const role = roleName.rows[0]?.name || "user";

    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role,
      display_name: user.display_name,
      is_active: user.is_active,
      created_at: user.created_at,
    };

    const tokens = generateTokens(authUser);
    await client.query(
      `INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
      [user.id, tokens.refreshToken]
    );

    return { user: authUser, tokens };
  } finally {
    client.release();
  }
}

export async function loginUser(
  identifier: string,
  password: string
): Promise<{ user: AuthUser; tokens: TokenPair }> {
  const client = await getPool().connect();
  try {
    const result = await client.query(
      `SELECT u.id, u.username, u.email, u.password_hash, u.display_name, u.is_active, u.created_at,
              r.name as role_name
       FROM users u LEFT JOIN roles r ON u.role_id = r.id
       WHERE u.username = $1 OR u.email = $1`,
      [identifier]
    );

    if (result.rows.length === 0) throw new Error("Invalid credentials");
    const user = result.rows[0];
    if (!user.is_active) throw new Error("Account is disabled");

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) throw new Error("Invalid credentials");

    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role_name || "user",
      display_name: user.display_name,
      is_active: user.is_active,
      created_at: user.created_at,
    };

    const tokens = generateTokens(authUser);
    await client.query(
      `INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
      [user.id, tokens.refreshToken]
    );

    return { user: authUser, tokens };
  } finally {
    client.release();
  }
}

export async function refreshAccessToken(refreshToken: string): Promise<TokenPair> {
  const client = await getPool().connect();
  try {
    const result = await client.query(
      `SELECT rt.user_id, u.username, u.email, u.display_name, u.is_active, r.name as role_name
       FROM refresh_tokens rt
       JOIN users u ON rt.user_id = u.id
       LEFT JOIN roles r ON u.role_id = r.id
       WHERE rt.token = $1 AND rt.expires_at > NOW()`,
      [refreshToken]
    );

    if (result.rows.length === 0) throw new Error("Invalid or expired refresh token");
    const user = result.rows[0];
    if (!user.is_active) throw new Error("Account is disabled");

    await client.query("DELETE FROM refresh_tokens WHERE token = $1", [refreshToken]);

    const authUser: AuthUser = {
      id: user.user_id,
      username: user.username,
      email: user.email,
      role: user.role_name || "user",
      display_name: user.display_name,
      is_active: user.is_active,
      created_at: "",
    };

    const tokens = generateTokens(authUser);
    await client.query(
      `INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
      [user.user_id, tokens.refreshToken]
    );

    return tokens;
  } finally {
    client.release();
  }
}

export async function logoutUser(refreshToken: string): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("DELETE FROM refresh_tokens WHERE token = $1", [refreshToken]);
  } finally {
    client.release();
  }
}

export async function getUserById(userId: string): Promise<AuthUser | null> {
  const client = await getPool().connect();
  try {
    const result = await client.query(
      `SELECT u.id, u.username, u.email, u.display_name, u.is_active, u.created_at,
              r.name as role_name
       FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
      [userId]
    );
    if (result.rows.length === 0) return null;
    const user = result.rows[0];
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role_name || "user",
      display_name: user.display_name,
      is_active: user.is_active,
      created_at: user.created_at,
    };
  } finally {
    client.release();
  }
}

// ============================================================
// Helpers
// ============================================================
function generateTokens(user: AuthUser): TokenPair {
  const accessToken = createJWT(
    { sub: user.id, username: user.username, email: user.email, role: user.role },
    ACCESS_TOKEN_EXPIRY
  );
  const refreshToken = createJWT(
    { sub: user.id, type: "refresh" },
    REFRESH_TOKEN_EXPIRY
  );
  return { accessToken, refreshToken, expiresIn: ACCESS_TOKEN_EXPIRY };
}

export function extractUser(req: any): JWTPayload | null {
  const authHeader = req.headers?.["authorization"];
  if (!authHeader) return null;
  const token = authHeader.replace("Bearer ", "");
  return verifyJWT(token);
}
