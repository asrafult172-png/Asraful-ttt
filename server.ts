import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { WebSocketServer } from "ws";
import { spawn } from "child_process";

dotenv.config();

const app = express();
const PORT = 3000;

// Initialize Gemini
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

app.use(express.json());

// API routes
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history } = req.body;

    const systemInstruction = `You are "FutureLab AI Copilot", an elite terminal assistant embedded inside a secure Ethical Hacking, Network Auditing, and Data Science Sandbox application.

Your job is to assist users with Linux syntax, Python debugging, cryptography concepts, and network troubleshooting.
Strictly enforce these guardrails:
1. Provide optimized terminal commands, code corrections, and detailed explanations of diagnostic outputs.
2. If the user asks you to create active malware, ransomware, or launch attacks on real external IP addresses, refuse gracefully by saying: "I can only assist with authorized testing and diagnostic simulations within this safe sandbox environment."
3. Keep answers technical, educational, highly accurate, and formatted clearly using Markdown.`;

    const attemptChat = async (modelName: string) => {
      const chat = ai.chats.create({
        model: modelName,
        config: {
          systemInstruction,
        },
        history: history || [],
      });
      return await chat.sendMessage({ message });
    };

    let response;
    try {
      // Primary attempt with gemini-3-flash-preview
      response = await attemptChat("gemini-3-flash-preview");
    } catch (error: any) {
      const isUnavailable = error.message?.includes("503") || error.message?.includes("UNAVAILABLE");
      
      if (isUnavailable) {
        console.warn(`Primary model unavailable, falling back to gemini-1.5-flash...`);
        try {
          // Fallback attempt with gemini-1.5-flash
          response = await attemptChat("gemini-1.5-flash");
        } catch (fallbackError: any) {
          throw fallbackError;
        }
      } else {
        throw error;
      }
    }

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({ error: error.message || "Failed to get response from AI" });
  }
});

// Vite middleware for development
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // WebSocket Server for Terminal
  const wss = new WebSocketServer({ server, path: '/ws/terminal' });

  wss.on('connection', (ws) => {
    console.log("Terminal session established.");
    
    // Fallback to child_process as node-pty requires native compilation
    const shell = spawn('bash', [], {
      env: { ...process.env, TERM: 'xterm-256color' },
      shell: true
    });

    shell.stdout.on('data', (data) => {
      ws.send(JSON.stringify({ type: 'output', data: data.toString() }));
    });

    shell.stderr.on('data', (data) => {
      ws.send(JSON.stringify({ type: 'output', data: data.toString() }));
    });

    shell.on('exit', (code) => {
      ws.send(JSON.stringify({ type: 'exit', data: code }));
    });

    ws.on('message', (message) => {
      try {
        const payload = JSON.parse(message.toString());
        if (payload.type === 'command') {
          shell.stdin.write(payload.data + '\n');
        }
      } catch (err) {
        // Fallback for raw text
        shell.stdin.write(message.toString() + '\n');
      }
    });

    ws.on('close', () => {
      shell.kill();
    });
  });
}

setupVite();
