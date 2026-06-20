/**
 * Basic Example: Authentication Flow
 *
 * এই example দেখায় কীভাবে register, login, refresh, logout করতে হয়।
 *
 * Usage:
 *   npx ts-node examples/basic/auth-flow.ts
 */

const BASE_URL = "http://localhost:15600";

async function main() {
  console.log("=== ZombieCoder Authentication Flow ===\n");

  // Step 1: Register
  console.log("1. Registering new user...");
  const registerRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "testuser",
      email: "test@zombiecoder.my.id",
      password: "securepass123",
      displayName: "Test User",
    }),
  });

  const registerData = await registerRes.json();
  if (registerRes.ok) {
    console.log("   ✓ User registered:", registerData.user.username);
  } else {
    console.log("   ✗ Registration failed:", registerData.error);
  }

  // Step 2: Login
  console.log("\n2. Logging in...");
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: "testuser",
      password: "securepass123",
    }),
  });

  const loginData = await loginRes.json();
  if (!loginRes.ok) {
    console.log("   ✗ Login failed:", loginData.error);
    return;
  }

  console.log("   ✓ Login successful!");
  console.log("   Access Token:", loginData.tokens.accessToken.substring(0, 50) + "...");
  console.log("   Refresh Token:", loginData.tokens.refreshToken.substring(0, 50) + "...");
  console.log("   Expires In:", loginData.tokens.expiresIn, "seconds");

  const { accessToken, refreshToken } = loginData.tokens;

  // Step 3: Get current user
  console.log("\n3. Getting current user...");
  const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const meData = await meRes.json();
  if (meRes.ok) {
    console.log("   ✓ Current user:", meData.user.username);
    console.log("   Role:", meData.user.role);
  }

  // Step 4: Refresh token
  console.log("\n4. Refreshing token...");
  const refreshRes = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  const refreshData = await refreshRes.json();
  if (refreshRes.ok) {
    console.log("   ✓ Token refreshed!");
    console.log("   New Access Token:", refreshData.tokens.accessToken.substring(0, 50) + "...");
  }

  // Step 5: Logout
  console.log("\n5. Logging out...");
  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (logoutRes.ok) {
    console.log("   ✓ Logged out successfully!");
  }

  console.log("\n=== Flow Complete ===");
}

main().catch(console.error);
