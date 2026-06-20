/**
 * Basic Example: Chat with an Agent
 *
 * এই example দেখায় কীভাবে ZombieCoder Agent Workstation এর
 * API দিয়ে একটি agent এর সাথে chat করতে হয়।
 *
 * Prerequisites:
 * - Server running on port 15600
 * - A valid JWT token (login first)
 *
 * Usage:
 *   npx ts-node examples/basic/chat-with-agent.ts
 */

const BASE_URL = "http://localhost:15600";

async function main() {
  // Step 1: Login to get token
  console.log("1. Logging in...");
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: "admin",
      password: "admin123",
    }),
  });

  if (!loginRes.ok) {
    console.error("Login failed. Make sure you have registered a user.");
    console.log("Register first: POST /api/auth/register");
    return;
  }

  const { tokens } = await loginRes.json();
  const authToken = tokens.accessToken;
  console.log("   Login successful!");

  // Step 2: Chat with developer agent
  console.log("\n2. Chatting with developer agent...");
  const chatRes = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      agent: "developer",
      message: "What is the best practice for error handling in Node.js?",
      provider: "google",
    }),
  });

  const chatData = await chatRes.json();
  console.log("\n--- Agent Response ---");
  console.log(`Agent: ${chatData.agent}`);
  console.log(`Provider: ${chatData.provider}`);
  console.log(`Fallback Used: ${chatData.isFallback}`);
  console.log(`\nResponse:\n${chatData.output}`);

  // Step 3: Check agent identity (security)
  console.log("\n3. Agent Identity Verification:");
  console.log(`   Identity Signature: ${chatData.identity}`);
  console.log("   (This prevents metadata tampering)");
}

main().catch(console.error);
