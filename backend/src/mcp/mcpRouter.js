import express from "express";
import { StreamableHTTPServerTransport } from
  "@modelcontextprotocol/sdk/server/streamableHttp.js";

import authenticate from "../middleware/authenticate.js";
import { createTwiggyMcpServer } from "./mcpServer.js";

const router = express.Router();

router.all("/", authenticate, async (req, res) => {
  try {
    // A fresh stateless transport per HTTP request.
    const server = createTwiggyMcpServer(req.user);

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);

  } catch (error) {
    console.error("MCP request failed:", error);

    if (!res.headersSent) {
      res.status(500).json({ error: "MCP server error" });
    }
  }
});

export default router;
