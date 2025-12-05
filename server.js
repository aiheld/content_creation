
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, HarmCategory, HarmBlockThreshold } from "@google/genai";
import fs from 'fs/promises';
import path from 'path';

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Check API Key
if (!process.env.API_KEY) {
  console.error("❌ FATAL: API_KEY is missing in environment variables.");
  process.exit(1);
}

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// --- 📂 DATA STORAGE CONFIG ---
const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// Ensure data structure exists
async function ensureDataStructure() {
    // 1. Ensure Data Directory
    try {
        await fs.access(DATA_DIR);
    } catch {
        await fs.mkdir(DATA_DIR, { recursive: true });
    }

    // 2. Ensure Users File
    try {
        await fs.access(USERS_FILE);
    } catch {
        console.log("⚠️ users.json missing. Creating default users...");
        const defaultUsers = [
            { username: 'admin', password: 'password123', name: 'Admin User' },
            { username: 'demo', password: 'demo', name: 'Demo User' }
        ];
        await fs.writeFile(USERS_FILE, JSON.stringify(defaultUsers, null, 2));
        console.log("✅ Default users created: admin/password123");
    }
}

// Ensure specific user directory
async function ensureUserDir(username) {
    const userDir = path.join(DATA_DIR, username);
    const policyDir = path.join(userDir, 'policies');
    
    try {
        await fs.access(userDir);
    } catch {
        await fs.mkdir(userDir, { recursive: true });
        await fs.mkdir(policyDir, { recursive: true });
        
        // Create empty history
        await fs.writeFile(path.join(userDir, 'history.json'), '[]');

        // Copy default policies
        await fs.writeFile(path.join(policyDir, 'general_standards.txt'), "1. Be truthful.\n2. No illegal items.");
        await fs.writeFile(path.join(policyDir, 'blocked_terms.txt'), "explosives\nillegal drugs");
    }
    return { userDir, policyDir };
}

// --- 🛡️ USER POLICY LOADER ---
async function loadUserPolicies(username) {
    const { policyDir } = await ensureUserDir(username);
    
    let generalPolicies = "";
    let platformPolicies = {};
    let blockedTerms = [];

    try {
        const files = await fs.readdir(policyDir);
        for (const file of files) {
            const filePath = path.join(policyDir, file);
            const content = await fs.readFile(filePath, 'utf-8');

            if (file === 'blocked_terms.txt') {
                blockedTerms = content.split('\n').map(t => t.trim().toLowerCase()).filter(Boolean);
            } else if (file.endsWith('.json')) {
                try {
                    const parsed = JSON.parse(content);
                    platformPolicies = { ...platformPolicies, ...parsed };
                } catch (e) {
                    console.error(`Error parsing JSON policy ${file}:`, e.message);
                }
            } else if (file.endsWith('.txt') || file.endsWith('.md')) {
                generalPolicies += `\n\n--- SOURCE: ${file} ---\n${content}`;
            }
        }
    } catch (e) {
        console.error("Error loading user policies", e);
    }

    return { generalPolicies, platformPolicies, blockedTerms };
}

// Load on start to ensure structure
ensureDataStructure();

// --- 🤖 AGENT LOGIC (User Aware) ---

const parseGeminiResponse = (text) => {
  try {
    const json = JSON.parse(text);
    return json;
  } catch (e) {
    const match = text.match(/```json\n([\s\S]*?)\n```/);
    if (match) {
        return JSON.parse(match[1]);
    }
    throw new Error("Invalid response format from AI");
  }
};

async function inputValidationAgent(input, blockedTerms) {
    console.log("🔍 Validating input integrity...");
    
    // Quick Static Check
    const combinedText = `${input.productName} ${input.features} ${input.brand}`.toLowerCase();
    const foundTerm = blockedTerms.find(term => combinedText.includes(term));
    if (foundTerm) {
        return { isValid: false, issue: `Contains prohibited term: ${foundTerm}` };
    }

    const prompt = `
    You are a Data Integrity Officer.
    Analyze input. Rules:
    1. Image matches description.
    2. Product Name is real.
    3. Safety check.
    
    Input:
    Product Name: "${input.productName}"
    Brand: "${input.brand}"
    Features: "${input.features}"
    
    Return JSON: { "isValid": boolean, "issue": string | null }
    `;

    const parts = [{ text: prompt }];
    if (input.imageBase64 && input.imageMimeType) {
        const base64Data = input.imageBase64.includes('base64,') ? input.imageBase64.split('base64,')[1] : input.imageBase64;
        parts.push({ inlineData: { mimeType: input.imageMimeType, data: base64Data } });
    }

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: { parts: parts },
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: { isValid: { type: Type.BOOLEAN }, issue: { type: Type.STRING } },
                required: ["isValid"]
            }
        }
    });

    return parseGeminiResponse(response.text);
}

async function generateContentAgent(input, policies, feedback = null, marketDemand = null) {
    console.log(marketDemand ? "📈 Regenerating with Market Demand..." : "✨ Generating content...");

    let systemInstruction = `You are an expert e-commerce copywriter.
    Target Channel: ${input.channel}
    Tone: ${input.tone}
    Language: ${input.language}`;
    
    systemInstruction += `\n\n[USER DEFINED POLICIES]\n${policies.generalPolicies}`;

    if (feedback) {
        systemInstruction += `\n\n🔴 FIX PREVIOUS VIOLATIONS: ${JSON.stringify(feedback.violations)}`;
    }

    // Market Demand Context Injection
    if (marketDemand) {
        systemInstruction += `\n\n📢 MARKET DEMAND UPDATE: The user specifically requested to optimize this content for the following market trend: "${marketDemand}". Adjust the tone, keywords, and selling points to align heavily with this demand while maintaining accuracy.`;
    }

    const textPrompt = `
      Input Data:
      - Product: "${input.productName}"
      - Brand: "${input.brand}"
      - Features: "${input.features}"
      
      Output strictly in JSON format.
    `;

    const parts = [{ text: textPrompt }];
    if (input.imageBase64 && input.imageMimeType) {
        const base64Data = input.imageBase64.includes('base64,') ? input.imageBase64.split('base64,')[1] : input.imageBase64;
        parts.push({ inlineData: { mimeType: input.imageMimeType, data: base64Data } });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: { parts: parts },
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        safetySettings: [
            { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
            { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
        ],
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overview: { type: Type.STRING },
            title: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            longDescription: { type: Type.STRING },
            seoTitle: { type: Type.STRING },
            seoMetaDescription: { type: Type.STRING },
            seoKeywords: { type: Type.STRING },
            socialCopy: { type: Type.STRING },
          },
          required: ["overview", "title", "bullets", "longDescription"],
        },
      },
    });

    return parseGeminiResponse(response.text);
}

async function complianceAuditorAgent(generatedContent, input, policies) {
    const platformRules = policies.platformPolicies[input.channel] || policies.platformPolicies["Default"] || [];
    const auditPrompt = `
    Audit this content.
    Global Rules: ${policies.generalPolicies}
    Platform Rules: ${platformRules.join('\n')}
    Content: ${JSON.stringify(generatedContent)}
    Return JSON: { "status": "PASSED" | "FAILED", "violations": [] }
    `;

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: { parts: [{ text: auditPrompt }] },
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    status: { type: Type.STRING, enum: ["PASSED", "FAILED"] },
                    violations: { type: Type.ARRAY, items: { type: Type.STRING } },
                }
            }
        }
    });
    return parseGeminiResponse(response.text);
}


// --- API ROUTES ---

// Middleware to extract user from header
const requireUser = (req, res, next) => {
    const username = req.headers['x-user-id'];
    if (!username) return res.status(401).json({ error: "Unauthorized" });
    req.username = username;
    next();
};

app.get('/health', (req, res) => {
    res.json({ status: 'online', model: 'gemini-2.5-flash', timestamp: Date.now() });
});

// Login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    console.log(`🔐 Login attempt for user: ${username}`);
    
    try {
        await ensureDataStructure(); // Double check file exists
        const usersData = await fs.readFile(USERS_FILE, 'utf-8');
        const users = JSON.parse(usersData);
        
        const user = users.find(u => u.username === username && u.password === password);
        
        if (user) {
            console.log(`✅ Login successful for: ${username}`);
            await ensureUserDir(username); // Ensure their workspace exists
            res.json({ success: true, user: { username: user.username, name: user.name } });
        } else {
            console.log(`❌ Invalid credentials for: ${username}`);
            res.status(401).json({ error: "Invalid credentials" });
        }
    } catch (e) {
        console.error("💥 Login Error:", e);
        res.status(500).json({ error: "Server error during login" });
    }
});

// History Endpoints (File Persistence)
app.get('/api/history', requireUser, async (req, res) => {
    try {
        const historyPath = path.join(DATA_DIR, req.username, 'history.json');
        const data = await fs.readFile(historyPath, 'utf-8');
        res.json(JSON.parse(data));
    } catch (e) {
        res.json([]);
    }
});

app.post('/api/history', requireUser, async (req, res) => {
    try {
        const historyPath = path.join(DATA_DIR, req.username, 'history.json');
        const newItem = req.body;
        
        let history = [];
        try {
            const data = await fs.readFile(historyPath, 'utf-8');
            history = JSON.parse(data);
        } catch {}
        
        // Add to beginning
        history.unshift(newItem);
        await fs.writeFile(historyPath, JSON.stringify(history, null, 2));
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: "Failed to save history" });
    }
});

app.delete('/api/history/:id', requireUser, async (req, res) => {
    try {
        const historyPath = path.join(DATA_DIR, req.username, 'history.json');
        const id = req.params.id;
        
        const data = await fs.readFile(historyPath, 'utf-8');
        let history = JSON.parse(data);
        history = history.filter(item => item.id !== id);
        
        await fs.writeFile(historyPath, JSON.stringify(history, null, 2));
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: "Failed to delete" });
    }
});


// Policy Endpoints (User Isolated)
app.get('/api/policies', requireUser, async (req, res) => {
    try {
        const { policyDir } = await ensureUserDir(req.username);
        const files = await fs.readdir(policyDir);
        const policyList = [];
        
        for (const file of files) {
            const stats = await fs.stat(path.join(policyDir, file));
            const content = await fs.readFile(path.join(policyDir, file), 'utf-8');
            let type = 'general';
            if (file === 'blocked_terms.txt') type = 'blocked';
            else if (file.endsWith('.json')) type = 'platform';
            else type = 'custom';

            policyList.push({
                name: file,
                size: stats.size,
                type: type,
                contentPreview: content.substring(0, 100).replace(/\n/g, ' ')
            });
        }
        res.json(policyList);
    } catch (e) {
        res.status(500).json({ error: "Failed to list policies" });
    }
});

app.post('/api/policies', requireUser, async (req, res) => {
    try {
        const { filename, content } = req.body;
        const { policyDir } = await ensureUserDir(req.username);
        if (filename.includes('..') || filename.includes('/')) return res.status(400).json({ error: "Invalid filename" });

        await fs.writeFile(path.join(policyDir, filename), content);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: "Failed to save policy" });
    }
});

app.delete('/api/policies/:name', requireUser, async (req, res) => {
    try {
        const { policyDir } = await ensureUserDir(req.username);
        await fs.unlink(path.join(policyDir, req.params.name));
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: "Failed to delete policy" });
    }
});


// Generation Endpoints
app.post('/api/generate', requireUser, async (req, res) => {
    try {
        const input = req.body;
        const policies = await loadUserPolicies(req.username);

        const validation = await inputValidationAgent(input, policies.blockedTerms);
        if (!validation.isValid) {
            return res.status(422).json({ error: "Input Validation Failed", reason: validation.issue, type: 'VALIDATION_ERROR' });
        }

        let content = await generateContentAgent(input, policies);
        let audit = await complianceAuditorAgent(content, input, policies);

        if (audit.status === "FAILED") {
            console.log("♻️ Auto-correcting violations...");
            content = await generateContentAgent(input, policies, { violations: audit.violations });
        }

        res.json(content);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/regenerate-market', requireUser, async (req, res) => {
    try {
        const { input, marketDemand } = req.body;
        if(!marketDemand) return res.status(400).json({ error: "Market demand is required" });

        const policies = await loadUserPolicies(req.username);
        
        // Skip basic validation for regeneration as it was already valid once
        // Force regeneration with context
        const content = await generateContentAgent(input, policies, null, marketDemand);
        
        res.json(content);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

app.listen(port, () => {
  console.log(`
  🚀 Server running on http://localhost:${port}
  🟢 Health Check: http://localhost:${port}/health
  📂 Data Directory: ${DATA_DIR}
  `);
});
