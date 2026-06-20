/**
 * Advanced Example: Multi-Agent Workflow
 *
 * এই example দেখায় কীভাবে একাধিক agentকে একসাথে কাজ করাতে হয়।
 * Supervisor agent বিভিন্ন specialist agentদের মধ্যে কাজ ভাগ করে।
 *
 * Architecture:
 * - Supervisor → decides which agent handles what
 * - SolutionArchitect → system design
 * - DevelopmentEngineer → implementation
 * - QualityAssurance → testing
 * - Documentation → docs
 * - Operations → deployment
 *
 * Usage:
 *   npx ts-node examples/advanced/multi-agent-workflow.ts
 */

const BASE_URL = "http://localhost:15600";

async function getAuthToken(): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "admin", password: "admin123" }),
  });
  const data = await res.json();
  return data.tokens?.accessToken || "";
}

async function chatWithAgent(
  token: string,
  agent: string,
  message: string
): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ agent, message, provider: "google" }),
  });
  const data = await res.json();
  return data.output || data.error;
}

async function main() {
  console.log("=== Multi-Agent Workflow Example ===\n");

  const token = await getAuthToken();
  if (!token) {
    console.error("Failed to get auth token");
    return;
  }

  // Scenario: Build a simple REST API
  const project = "Build a simple REST API for user management with CRUD operations";

  console.log(`Project: ${project}\n`);

  // Step 1: Architect designs the system
  console.log("1. SolutionArchitectAgent designing system...");
  const architecture = await chatWithAgent(
    token,
    "architect",
    `Design the architecture for: ${project}. Provide: 1) Tech stack, 2) API endpoints, 3) Database schema, 4) Folder structure`
  );
  console.log("   Response:", architecture.substring(0, 300) + "...\n");

  // Step 2: Developer implements
  console.log("2. DevelopmentEngineerAgent implementing...");
  const implementation = await chatWithAgent(
    token,
    "developer",
    `Based on this architecture: ${architecture.substring(0, 500)}. Write the implementation code for the user CRUD API.`
  );
  console.log("   Response:", implementation.substring(0, 300) + "...\n");

  // Step 3: QA tests
  console.log("3. QualityAssuranceAgent testing...");
  const testing = await chatWithAgent(
    token,
    "qa",
    `Write test cases for: ${implementation.substring(0, 500)}. Include unit tests and integration tests.`
  );
  console.log("   Response:", testing.substring(0, 300) + "...\n");

  // Step 4: Documentation
  console.log("4. DocumentationAgent writing docs...");
  const docs = await chatWithAgent(
    token,
    "docs",
    `Write API documentation for: ${architecture.substring(0, 300)}. Include endpoint descriptions, request/response examples.`
  );
  console.log("   Response:", docs.substring(0, 300) + "...\n");

  // Step 5: Ops deployment
  console.log("5. OperationsAgent planning deployment...");
  const deployment = await chatWithAgent(
    token,
    "ops",
    `Create a Docker deployment plan for this Node.js API: ${architecture.substring(0, 300)}. Include Dockerfile, docker-compose.yml.`
  );
  console.log("   Response:", deployment.substring(0, 300) + "...\n");

  console.log("=== Workflow Complete ===");
  console.log("All agents collaborated to deliver a complete solution.");
}

main().catch(console.error);
