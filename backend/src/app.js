import express from "express";
import { allowClient, protectRequests } from "./middlewares/security.js";
import { randomBytes, randomUUID } from "node:crypto";
import helmet from "helmet";
import authRoutes from "./routes/authRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import stageRoutes from "./routes/stageRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import participantRoutes from "./routes/participantRoutes.js";
import qrRoutes from "./routes/qrRoutes.js";
import orgRoutes from "./routes/orgRoutes.js";
import dutyRoutes from "./routes/dutyRoutes.js";
import inventoryRoutes from "./routes/inventoryRoutes.js";
import resourceRoutes from "./routes/resourceRoutes.js";
import issueRoutes from "./routes/issueRoutes.js";

const app = express();
if (process.env.TRUST_PROXY_HOPS) {
  const hops = Number(process.env.TRUST_PROXY_HOPS);
  if (!Number.isSafeInteger(hops) || hops < 1)
    throw new Error("Invalid TRUST_PROXY_HOPS");
  app.set("trust proxy", hops);
}

app.use((req, res, next) => {
  res.locals.requestId = randomUUID();
  res.set("X-Request-Id", res.locals.requestId);
  res.on("finish", () => {
    if (res.statusCode >= 500 || res.locals.authFailure)
      console.warn("Request failed", {
        requestId: res.locals.requestId,
        status: res.statusCode,
        reason: res.locals.authFailure || "server_error",
      });
  });
  res.locals.nonce = randomBytes(18).toString("base64");
  next();
});
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          (_req, res) => "'nonce-" + res.locals.nonce + "'",
        ],
        styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https://unpkg.com"],
      },
    },
  }),
);
app.use(protectRequests, allowClient);
app.use((req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) =>
    res.statusCode >= 500
      ? sendJson({ error: "Internal server error." })
      : sendJson(body);
  next();
});
app.use(express.json());

// Root Welcome Endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    message: "Convene Backend API is running.",
    version: "0.1.0",
    docs: "/docs",
  });
});

// Health Check Endpoint
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

// Interactive API Documentation Endpoint (/docs)
app.get("/docs", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Convene API Documentation</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; padding: 0; background: #fafafa; }
    .swagger-ui .topbar { display: none; }
    .swagger-ui { font-family: system-ui, -apple-system, sans-serif; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script nonce="${res.locals.nonce}" src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script nonce="${res.locals.nonce}">
    window.onload = () => {
      window.ui = SwaggerUIBundle({
        requestInterceptor: (req) => {req.headers["X-Convene-Request"]="1";return req;},
        spec: {
          openapi: "3.0.0",
          info: {
            title: "Convene Multi-Tenant Event Portal API",
            version: "0.1.0",
            description: "Interactive OpenAPI documentation for Convene backend endpoints."
          },
          servers: [{ url: "/", description: "API Server" }],
          paths: {
            "/health": {
              get: {
                summary: "Server Health Check",
                responses: { "200": { description: "Server is healthy" } }
              }
            },
            "/api/auth/register": {
              post: {
                summary: "Register New User Account",
                requestBody: {
                  required: true,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        required: ["name", "email", "password"],
                        properties: {
                          name: { type: "string", example: "Aman Goel" },
                          email: { type: "string", example: "aman@example.com" },
                          password: { type: "string", example: "securepassword123" },
                          phone: { type: "string", example: "+91 9876543210" }
                        }
                      }
                    }
                  }
                },
                responses: { "201": { description: "User account created with session cookie" } }
              }
            },
            "/api/auth/login": {
              post: {
                summary: "User Login",
                requestBody: {
                  required: true,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        required: ["email", "password"],
                        properties: {
                          email: { type: "string", example: "aman@example.com" },
                          password: { type: "string", example: "securepassword123" }
                        }
                      }
                    }
                  }
                },
                responses: { "200": { description: "Authentication successful, sets session cookie" } }
              }
            },
            "/api/auth/me": {
              get: {
                summary: "Get Authenticated User Profile",
                security: [{ BearerAuth: [] }],
                responses: { "200": { description: "Current authenticated profile object" } }
              }
            },
            "/api/qr/verify": {
              post: {
                summary: "Verify Participant Scanned QR Token",
                security: [{ BearerAuth: [] }],
                requestBody: {
                  required: true,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        required: ["qrToken"],
                        properties: {
                          qrToken: { type: "string", example: "secure_random_qr_token_string" }
                        }
                      }
                    }
                  }
                },
                responses: { "200": { description: "Returns participant registration and check-in details" } }
              }
            }
          },
          components: {
            securitySchemes: {
              BearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT"
              }
            }
          }
        },
        dom_id: "#swagger-ui"
      });
    };
  </script>
</body>
</html>
  `);
});

// Mounting API Routes
app.use("/api/auth", authRoutes);
// Backward-compatible auth mount for older frontend bundles that omit the /api prefix.
app.use("/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/events", taskRoutes);
app.use("/api/events", stageRoutes);
app.use("/api/stages", stageRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/participants", participantRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/events", dutyRoutes);
app.use("/api/events", inventoryRoutes);
app.use("/api/events", resourceRoutes);
app.use("/api/events", issueRoutes);
app.use("/api/events", orgRoutes);

// Global 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.url} not found.` });
});

// Global Error Handler
app.use((err, req, res, _next) => {
  // Express identifies error middleware by its four-argument signature.
  void _next;
  if (err.status === 400 || err.status === 413)
    return res.status(err.status).json({ error: "Invalid request body." });
  res
    .status(500)
    .json({ error: "Internal Server Error", details: err.message });
});

export default app;
