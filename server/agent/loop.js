const { z } = require("zod");
const OpenAI = require("openai");
const { v4: uuid } = require("uuid");
const logger = require("./logger");
const { tools } = require("./registry");
const zodToJsonSchema = require("./zodToJsonSchema");
const redis = require("../redis");
const config = require("../config");

const openai = new OpenAI({ apiKey: config.OPENAI_API_KEY });

const MAX_ITERATIONS = 4;
const TIMEOUT_MS = 30000;
const TOKEN_PREFIX = "confirm:";

async function generateToken(action, resourceId) {
  const token = uuid();
  const key = `${TOKEN_PREFIX}${token}`;
  const value = JSON.stringify({ action, resourceId, createdAt: Date.now() });
  await redis.set(key, value, "EX", config.CONFIRMATION_TTL_SECONDS);
  return token;
}

async function verifyToken(token, action, resourceId) {
  if (!token) return false;
  const key = `${TOKEN_PREFIX}${token}`;
  const raw = await redis.getdel(key);
  if (!raw) return false;
  try {
    const entry = JSON.parse(raw);
    return entry.action === action && entry.resourceId === resourceId;
  } catch {
    return false;
  }
}

function buildSystemPrompt() {
  return `You are a customer support agent for an e-commerce store. You help users check order status, cancel shipped orders, and process refunds.

STRICT RULES:
- Never invent order IDs or order numbers. If the user refers to an order vaguely, ask for the order number or call getOrderStatus after asking.
- Never include a userId in any tool call. Ownership is enforced server-side.
- For cancellation or refund, FIRST call the tool WITHOUT a confirmationToken. The system will return requiresConfirmation with a token. Then call again WITH the token only if the user explicitly confirms.
- Refund policy: only delivered orders within 14 days. Refunds >= ₹1000 require confirmation.
- If a request is outside your scope (weather, unrelated topics), politely decline.
- Never repeat internal error details to the user; summarize them.`;
}

async function runAgent({ userMessage, userId, requestId, confirmationToken }) {
  const startTime = Date.now();
  const context = {
    userId,
    requestId,
    generateToken,
    verifyToken,
  };

  const messages = [
    { role: "system", content: buildSystemPrompt() },
    { role: "user", content: userMessage },
  ];

  let pendingConfirmation = null;
  if (confirmationToken) {
    pendingConfirmation = confirmationToken;
    messages.push({
      role: "system",
      content: `The user has confirmed a pending action. Use confirmationToken="${confirmationToken}" on the very next tool call that requires one. Do not ask again.`,
    });
  }

  const toolDefinitions = Object.values(tools).map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: zodToJsonSchema(t.inputSchema),
    },
  }));

  let iterations = 0;
  const executedTools = [];
  let pendingAction = null;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response;
    try {
      response = await openai.chat.completions.create(
        { model: "gpt-4o-mini", messages, tools: toolDefinitions, tool_choice: "auto" },
        { signal: controller.signal }
      );
    } catch (err) {
      clearTimeout(timer);
      logger.error(
        { requestId, error: err.message, iteration: iterations },
        "LLM call failed"
      );
      return {
        reply: "The assistant is temporarily unavailable. Please try again.",
        requestId,
        pendingAction: null,
      };
    }
    clearTimeout(timer);

    const message = response.choices[0]?.message;
    if (!message) {
      logger.error({ requestId }, "Empty LLM response");
      return { reply: "No response from model.", requestId, pendingAction: null };
    }

    if (!message.tool_calls || message.tool_calls.length === 0) {
      const latency = Date.now() - startTime;
      logger.info(
        {
          requestId,
          latency,
          iterations,
          toolsExecuted,
          hasPendingAction: !!pendingAction,
          status: "ok",
        },
        "Agent run completed"
      );
      return {
        reply: message.content || "Done.",
        requestId,
        pendingAction,
      };
    }

    messages.push(message);

    for (const toolCall of message.tool_calls) {
      const toolName = toolCall.function.name;
      const tool = tools[toolName];

      if (!tool) {
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify({ success: false, error: `Unknown tool: ${toolName}` }),
        });
        continue;
      }

      let args;
      try {
        const parsed = JSON.parse(toolCall.function.arguments);
        if (
          pendingConfirmation &&
          tool.inputSchema.shape &&
          tool.inputSchema.shape.confirmationToken &&
          !parsed.confirmationToken
        ) {
          parsed.confirmationToken = pendingConfirmation;
        }
        args = tool.inputSchema.parse(parsed);
      } catch (err) {
        const errorMsg =
          err instanceof z.ZodError
            ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
            : `Invalid JSON: ${err.message}`;
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify({ success: false, error: `Invalid arguments: ${errorMsg}` }),
        });
        continue;
      }

      try {
        const result = await tool.execute(args, context);
        executedTools.push({
          tool: toolName,
          success: result.success ?? "confirm",
          requiresConfirmation: !!result.requiresConfirmation,
        });

        if (result.requiresConfirmation) {
          pendingAction = {
            token: result.confirmationToken,
            action: result.action,
            resourceId: result.resourceId,
            summary: result.summary,
          };
        }

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      } catch (err) {
        logger.error(
          { requestId, tool: toolName, error: err.message },
          "Tool execution failed"
        );
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify({ success: false, error: "Internal tool error" }),
        });
      }
    }
  }

  logger.warn({ requestId, iterations, toolsExecuted }, "Agent hit max iterations");
  return {
    reply:
      "I couldn't complete that request. Could you rephrase or break it into smaller steps?",
    requestId,
    pendingAction,
  };
}

module.exports = { runAgent };
