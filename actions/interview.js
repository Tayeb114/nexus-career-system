"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { revalidatePath } from "next/cache";
import { industries } from "@/lib/constants";

// Use the stable, widely-available model name
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY, { apiVersion: "v1beta" });

const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" }, { apiVersion: "v1beta" });


// Parse the user's stored industry string to extract industry name and specialization
function parseIndustryString(industryString) {
  if (!industryString) return { industryName: null, specialization: null };
  for (const ind of industries) {
    if (industryString.startsWith(ind.id + "-")) {
      const subSlug = industryString.slice(ind.id.length + 1);
      const matchedSub = ind.subIndustries.find(
        (sub) => sub.toLowerCase().replace(/ /g, "-") === subSlug
      );
      if (matchedSub) return { industryName: ind.name, specialization: matchedSub };
    }
  }
  return { industryName: null, specialization: null };
}

// 12-second timeout wrapper — prevents the 22s+ hang
function withTimeout(promise, ms = 12000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("TIMEOUT")), ms);
    promise.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); }
    );
  });
}

// High-quality static fallback questions — keyed by difficulty
function getStaticFallback(role, difficulty, industry) {
  const ctx = industry ? `${industry} / ${role}` : role;
  const sets = {
    Beginner: [
      { question: `What does REST stand for in the context of web APIs used in ${ctx}?`, options: ["Representational State Transfer","Remote Execution Service Transfer","Robust Endpoint Security Technology","Recursive Element Serialization Toolkit"], correctAnswer: "Representational State Transfer", explanation: "REST (Representational State Transfer) is an architectural style for designing networked applications using stateless HTTP requests." },
      { question: `Which HTTP status code indicates a successful response?`, options: ["200 OK","404 Not Found","500 Internal Server Error","301 Moved Permanently"], correctAnswer: "200 OK", explanation: "HTTP 200 OK is the standard response for successful HTTP requests." },
      { question: `In ${ctx}, which data format is most commonly used for API responses?`, options: ["JSON","XML","CSV","Plain Text"], correctAnswer: "JSON", explanation: "JSON (JavaScript Object Notation) is lightweight, human-readable, and natively supported in most languages, making it the dominant API response format." },
      { question: `What is the purpose of version control systems like Git?`, options: ["Track and manage code changes over time","Speed up API response times","Encrypt user data","Manage cloud deployments"], correctAnswer: "Track and manage code changes over time", explanation: "Version control tracks changes, enables collaboration, and allows rollback to previous states — essential in any engineering role." },
      { question: `Which of the following best describes a database index?`, options: ["A data structure that speeds up queries","A backup of the database","A list of all tables","An encryption key"], correctAnswer: "A data structure that speeds up queries", explanation: "Indexes allow databases to find rows faster without scanning entire tables, significantly improving query performance." },
      { question: `What is the difference between SQL and NoSQL databases?`, options: ["SQL is relational with schemas; NoSQL is schema-flexible","SQL is faster; NoSQL is more secure","SQL runs in cloud; NoSQL runs on-premise","No difference — they are the same"], correctAnswer: "SQL is relational with schemas; NoSQL is schema-flexible", explanation: "SQL databases use structured tables with predefined schemas; NoSQL databases use flexible document, key-value, or graph structures." },
      { question: `What does CI/CD stand for?`, options: ["Continuous Integration / Continuous Deployment","Code Inspection / Code Delivery","Centralized Infrastructure / Cloud Deployment","Component Isolation / Component Detection"], correctAnswer: "Continuous Integration / Continuous Deployment", explanation: "CI/CD automates the build, test, and deployment pipeline, enabling teams to ship software faster and with more confidence." },
      { question: `In agile development, what is a sprint?`, options: ["A time-boxed iteration of work","A type of unit test","A deployment pipeline stage","A database migration"], correctAnswer: "A time-boxed iteration of work", explanation: "A sprint is a fixed-length period (usually 1-4 weeks) where a team completes a defined set of tasks." },
      { question: `Which principle does SOLID stand for in software engineering?`, options: ["Single responsibility, Open/closed, Liskov substitution, Interface segregation, Dependency inversion","Speed, Ordering, Latency, Integration, Design","Security, Optimization, Logging, Implementation, Deployment","Scalability, Optimization, Load-balancing, Isolation, Distribution"], correctAnswer: "Single responsibility, Open/closed, Liskov substitution, Interface segregation, Dependency inversion", explanation: "SOLID is a set of five design principles for writing maintainable, scalable, and testable object-oriented software." },
      { question: `What is a microservices architecture?`, options: ["An approach where an app is built as a suite of small, independent services","An architecture where the entire app runs in a single process","A design pattern for mobile apps","A type of database schema"], correctAnswer: "An approach where an app is built as a suite of small, independent services", explanation: "Microservices decompose a monolithic application into independently deployable services that communicate via APIs." },
    ],
    Intermediate: [
      { question: `In ${ctx}, what is the CAP theorem and why does it matter for distributed systems?`, options: ["Consistency, Availability, Partition tolerance — you can only guarantee two","Caching, API, Persistence — three core layers","Clustering, Authentication, Proxying — network concerns","Cryptography, Automation, Provisioning — DevOps triad"], correctAnswer: "Consistency, Availability, Partition tolerance — you can only guarantee two", explanation: "The CAP theorem states distributed systems can only simultaneously guarantee 2 of 3 properties: Consistency, Availability, and Partition tolerance." },
      { question: `What is database normalization and when would you denormalize?`, options: ["Organizing data to reduce redundancy; denormalize for read performance","Encrypting database fields; denormalize for security","Splitting databases across servers; denormalize for backups","Indexing all columns; denormalize for storage"], correctAnswer: "Organizing data to reduce redundancy; denormalize for read performance", explanation: "Normalization removes data duplication. Denormalization is used strategically to optimize read-heavy workloads at the cost of some redundancy." },
      { question: `How does OAuth 2.0 work in a ${ctx} application?`, options: ["Delegates authorization via access tokens without exposing credentials","Encrypts passwords in transit using SSL","Stores session data in cookies","Validates user identity using biometrics"], correctAnswer: "Delegates authorization via access tokens without exposing credentials", explanation: "OAuth 2.0 allows third-party apps to access resources on behalf of a user without the user sharing credentials, using scoped access tokens." },
      { question: `What is N+1 query problem and how do you fix it?`, options: ["Executing one query per related record; fix with eager loading or joins","Running N queries in parallel; fix with rate limiting","Caching N requests; fix with TTL","N database retries; fix with exponential backoff"], correctAnswer: "Executing one query per related record; fix with eager loading or joins", explanation: "The N+1 problem occurs when fetching N records triggers N additional queries. Eager loading (e.g., SQL JOIN or ORM include) solves this." },
      { question: `What is the difference between optimistic and pessimistic locking?`, options: ["Optimistic assumes no conflict and checks at commit; pessimistic locks the record upfront","Optimistic is slower; pessimistic is faster","Optimistic uses transactions; pessimistic uses caches","No difference in practice"], correctAnswer: "Optimistic assumes no conflict and checks at commit; pessimistic locks the record upfront", explanation: "Optimistic locking uses versioning to detect conflicts at save time; pessimistic locking prevents conflicts by locking records during the entire transaction." },
      { question: `In a ${ctx} context, what is event-driven architecture?`, options: ["System components communicate via events/messages asynchronously","Components call each other synchronously via REST","All logic runs in a single process","A frontend design pattern"], correctAnswer: "System components communicate via events/messages asynchronously", explanation: "Event-driven architecture decouples services — a producer emits events and consumers react independently, improving scalability and resilience." },
      { question: `What is the purpose of a message queue like RabbitMQ or Kafka?`, options: ["Decouple producers from consumers and buffer workload spikes","Encrypt API traffic","Cache database queries","Monitor application performance"], correctAnswer: "Decouple producers from consumers and buffer workload spikes", explanation: "Message queues allow asynchronous communication — producers send messages without waiting for consumers, absorbing traffic spikes and improving reliability." },
      { question: `What is the difference between blue-green and canary deployments?`, options: ["Blue-green switches all traffic at once; canary gradually routes a percentage","Blue-green is for frontend; canary is for backend","Blue-green requires downtime; canary is zero-downtime","No difference — both do full cutover"], correctAnswer: "Blue-green switches all traffic at once; canary gradually routes a percentage", explanation: "Blue-green maintains two identical environments and switches traffic instantly. Canary releases incrementally shift traffic to the new version to catch issues early." },
      { question: `What is memoization and when should you use it?`, options: ["Caching function results for identical inputs to avoid recomputation","Storing data in memory instead of disk","A type of garbage collection","An algorithm for sorting"], correctAnswer: "Caching function results for identical inputs to avoid recomputation", explanation: "Memoization stores the result of expensive function calls and returns the cached result when the same inputs occur again, trading memory for speed." },
      { question: `How would you design a rate limiter for a ${ctx} API?`, options: ["Token bucket or sliding window algorithm with Redis for distributed state","Add a sleep() call per request","Use a database counter per user per day","Reject every Nth request"], correctAnswer: "Token bucket or sliding window algorithm with Redis for distributed state", explanation: "Efficient rate limiters use token bucket or sliding window counters stored in Redis for fast, distributed enforcement across multiple API servers." },
    ],
    Advanced: [
      { question: `Design a distributed caching strategy for a high-traffic ${ctx} system with 10M daily users. What are the key trade-offs?`, options: ["Cache-aside with TTL and write-through for critical paths; trade-off: eventual consistency vs. latency","Use a single Redis instance; trade-off: simplicity vs. scale","Store everything in-memory on each server; trade-off: cost vs. speed","Disable caching for accuracy; trade-off: correctness vs. performance"], correctAnswer: "Cache-aside with TTL and write-through for critical paths; trade-off: eventual consistency vs. latency", explanation: "Cache-aside (lazy loading) with appropriate TTLs handles most reads. Write-through for critical data ensures consistency. The core trade-off is between stale data tolerance and performance gains." },
      { question: `In ${ctx}, how would you handle a database migration on a live production system with zero downtime?`, options: ["Expand-contract pattern: add new columns first, backfill data, deploy new code, then remove old columns","Take the system offline, run migration, redeploy","Use blue-green environments and swap after migration","Modify the production database schema directly in one transaction"], correctAnswer: "Expand-contract pattern: add new columns first, backfill data, deploy new code, then remove old columns", explanation: "The expand-contract (parallel change) pattern ensures backward compatibility during migration by maintaining both old and new schemas simultaneously until the transition is complete." },
      { question: `What is eventual consistency and how does it affect ${ctx} system design?`, options: ["Data converges to a consistent state over time; requires idempotent operations and conflict resolution","All nodes always have identical data instantly","Consistency is guaranteed within a single server only","Data is inconsistent permanently"], correctAnswer: "Data converges to a consistent state over time; requires idempotent operations and conflict resolution", explanation: "In eventually consistent systems, writes propagate asynchronously. Systems must handle conflict resolution (e.g., last-write-wins, vector clocks) and operations must be idempotent to tolerate retries." },
      { question: `How would you architect a real-time feature (e.g., live notifications) in a ${ctx} application at scale?`, options: ["WebSockets with a pub/sub broker (Redis, Kafka) + connection state in a distributed store","Long polling on the same server that handles API requests","HTTP requests every second from the client","Store notifications in a database and refresh the page every 30 seconds"], correctAnswer: "WebSockets with a pub/sub broker (Redis, Kafka) + connection state in a distributed store", explanation: "WebSockets provide persistent bidirectional connections. A pub/sub broker ensures events reach the correct server holding the client connection. Distributed state (Redis) tracks which server owns which connection." },
      { question: `Explain CQRS and when it's appropriate for a ${ctx} system.`, options: ["Command Query Responsibility Segregation — separate read and write models; appropriate when read/write scale requirements differ significantly","Create, Query, Run, Scale — a CI/CD pattern","A type of database indexing strategy","A frontend state management pattern"], correctAnswer: "Command Query Responsibility Segregation — separate read and write models; appropriate when read/write scale requirements differ significantly", explanation: "CQRS separates the model for handling commands (writes) from the model used for queries (reads). This enables independent scaling and optimization of each side, ideal for high-read or event-sourced systems." },
      { question: `What are the security implications of JWTs in a ${ctx} API and what are common vulnerabilities?`, options: ["Algorithm confusion (alg:none), insufficient signature validation, and overly long expiry times","JWTs are always secure if HTTPS is used","JWTs cannot be intercepted if base64-encoded","JWTs replace the need for authorization checks"], correctAnswer: "Algorithm confusion (alg:none), insufficient signature validation, and overly long expiry times", explanation: "Common JWT attacks include algorithm confusion (changing alg to 'none'), accepting arbitrary algorithms, and excessively long TTLs. Always validate the algorithm explicitly and use short-lived tokens with refresh token rotation." },
      { question: `How do you prevent the thundering herd problem in a production ${ctx} system?`, options: ["Cache stampede protection via probabilistic early expiration, request coalescing, or mutex locks","Increase server count proportionally to traffic","Add rate limiting to all requests","Use a database connection pool"], correctAnswer: "Cache stampede protection via probabilistic early expiration, request coalescing, or mutex locks", explanation: "When a cache key expires, many requests hit the database simultaneously. Prevention strategies include probabilistic early refresh, a 'dog-pile lock' that lets only one request regenerate the cache, or request coalescing." },
      { question: `What is the difference between horizontal and vertical scaling, and at what point does each approach reach its limits in ${ctx}?`, options: ["Vertical adds resources to one node (limited by hardware ceiling); horizontal adds nodes (limited by distributed state coordination complexity)","Vertical is always better for databases; horizontal for APIs","Horizontal means more CPUs on one machine; vertical means more separate machines","They are interchangeable terms"], correctAnswer: "Vertical adds resources to one node (limited by hardware ceiling); horizontal adds nodes (limited by distributed state coordination complexity)", explanation: "Vertical scaling is simpler but hits physical hardware limits. Horizontal scaling is theoretically unlimited but introduces distributed systems complexity: data consistency, service discovery, and load balancing." },
      { question: `In a ${ctx} system, how would you implement distributed tracing and why is it necessary?`, options: ["Propagate a trace ID across service boundaries via headers; necessary to debug latency and failures in microservices","Add console.log to every function","Use a centralized error log","Distributed tracing is only needed in monoliths"], correctAnswer: "Propagate a trace ID across service boundaries via headers; necessary to debug latency and failures in microservices", explanation: "Distributed tracing (e.g., OpenTelemetry, Jaeger) attaches a unique trace ID to each request, propagated across service calls. This reconstructs the full execution path, essential for diagnosing latency in complex, multi-service systems." },
      { question: `What is the two-phase commit protocol and when would you avoid it in a ${ctx} distributed system?`, options: ["A protocol ensuring all nodes commit or rollback together; avoid when high availability is more critical than strong consistency","A caching strategy for two data centers","A backup protocol for databases","A deployment strategy"], correctAnswer: "A protocol ensuring all nodes commit or rollback together; avoid when high availability is more critical than strong consistency", explanation: "2PC ensures distributed atomicity but introduces a blocking coordinator. If the coordinator fails mid-protocol, participants block indefinitely. Sagas or eventual consistency patterns are preferred in high-availability systems." },
      { question: `How would you design the data architecture for a multi-tenant SaaS ${ctx} platform?`, options: ["Evaluate shared schema (with tenant_id), separate schemas per tenant, or separate databases — choice depends on isolation, cost, and compliance requirements","Always use one database per tenant","Always use a shared table with no tenant columns","Multi-tenancy only works with NoSQL databases"], correctAnswer: "Evaluate shared schema (with tenant_id), separate schemas per tenant, or separate databases — choice depends on isolation, cost, and compliance requirements", explanation: "Multi-tenancy data isolation exists on a spectrum. Shared schemas are cheapest; separate databases offer maximum isolation and compliance. The right choice balances customer SLA requirements, regulatory constraints, and operational cost." },
    ],
  };

  return sets[difficulty] || sets["Beginner"];
}

export async function generateQuiz(
  role = "Full-stack Web Dev",
  difficulty = "Beginner",
  industry = null
) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  const { industryName } = parseIndustryString(user.industry);
  const activeIndustry = industry || industryName || "";

  // Short, strict prompt — no "chatty" explanations requested from the AI
  const industryHint = activeIndustry
    ? ` Focus on the intersection of ${activeIndustry} and ${role} (e.g., compliance, domain-specific tools, real-world scenarios).`
    : "";

  const prompt = `Generate exactly 10 ${difficulty}-level multiple-choice interview questions for a ${role} candidate.${industryHint}
Each question has exactly 4 options with one correct answer and a brief explanation.
Return ONLY this JSON, no extra text:
{"questions":[{"question":"string","options":["a","b","c","d"],"correctAnswer":"string","explanation":"string"}]}`;

  try {
    const result = await withTimeout(model.generateContent(prompt), 12000);
    const text = result.response.text();
    const cleaned = text.replace(/```(?:json)?\n?/g, "").trim();
    const quiz = JSON.parse(cleaned);
    if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      throw new Error("Empty questions");
    }
    return quiz.questions;
  } catch (error) {
    console.warn(`[generateQuiz] AI failed (${error.message}) — serving static fallback`);
    return getStaticFallback(role, difficulty, activeIndustry);
  }
}

export async function saveQuizResult(
  questions,
  answers,
  score,
  role = "Full-stack Web Dev",
  difficulty = "Beginner",
  industry = null
) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  const { industryName } = parseIndustryString(user.industry);
  const activeIndustryLabel = industry || industryName;
  const categoryLabel = activeIndustryLabel ? `${activeIndustryLabel} › ${role}` : role;

  const questionResults = questions.map((q, index) => ({
    question: q.question,
    answer: q.correctAnswer,
    userAnswer: answers[index],
    isCorrect: q.correctAnswer === answers[index],
    explanation: q.explanation,
  }));

  const wrongAnswers = questionResults.filter((q) => !q.isCorrect);
  let improvementTip = null;

  if (wrongAnswers.length > 0) {
    const wrongText = wrongAnswers
      .slice(0, 3) // limit to 3 to keep prompt short
      .map((q) => `Q: "${q.question}" | Correct: "${q.answer}" | Got: "${q.userAnswer}"`)
      .join("\n");

    const tipPrompt = `The candidate got these ${role} questions wrong:\n${wrongText}\nGive one encouraging improvement tip in 1-2 sentences. Focus on the knowledge gap.`;

    try {
      const tipResult = await withTimeout(model.generateContent(tipPrompt), 8000);
      improvementTip = tipResult.response.text().trim();
    } catch {
      // Tip generation failure is non-critical — silently skip
    }
  }

  try {
    const assessment = await db.assessment.create({
      data: {
        userId: user.id,
        quizScore: score,
        questions: questionResults,
        category: categoryLabel,
        difficulty,
        improvementTip,
      },
    });

    revalidatePath("/interview");
    return assessment;
  } catch (error) {
    console.error("PRISMA SAVE ERROR:", error);
    throw new Error("Failed to save quiz result");
  }
}

export async function getAssessments() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  try {
    return await db.assessment.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });
  } catch (error) {
    console.error("Error fetching assessments:", error);
    throw new Error("Failed to fetch assessments");
  }
}

export async function getUserIndustryDefaults() {
  const { userId } = await auth();
  if (!userId) return { industryName: null, specialization: null, industryId: null };

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: { industry: true },
  });

  const parsed = parseIndustryString(user?.industry);
  const industryId = user?.industry ? user.industry.split("-")[0] : null;

  return { ...parsed, industryId };
}
