
import { ProductInput, GeneratedContent, PolicyFile, HistoryItem } from "../types";

const API_URL = 'http://localhost:5000';

const getHeaders = () => {
    const userStr = localStorage.getItem('user');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (userStr) {
        const user = JSON.parse(userStr);
        headers['x-user-id'] = user.username;
    }
    return headers;
};

export const checkServerHealth = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${API_URL}/health`);
    return response.ok;
  } catch (e) {
    return false;
  }
};

// --- Auth ---
export const loginUser = async (username: string, password: string): Promise<any> => {
    try {
        const response = await fetch(`${API_URL}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        
        if (response.status === 401) {
             throw new Error("Invalid credentials");
        }
        
        if (!response.ok) {
             const errorData = await response.json().catch(() => ({}));
             throw new Error(errorData.error || "Server error occurred during login. Check server console.");
        }
        
        return response.json();
    } catch (error: any) {
        if (error.message.includes("Failed to fetch")) throw new Error("Cannot connect to Backend Server. Is it running?");
        throw error;
    }
};

// --- Product Generation ---

export const generateProductContent = async (input: ProductInput): Promise<GeneratedContent> => {
  try {
    const response = await fetch(`${API_URL}/api/generate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(input),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (response.status === 422 && errorData.type === 'VALIDATION_ERROR') {
          throw new Error(`VALIDATION_ERROR: ${errorData.reason}`);
      }
      throw new Error(errorData.error || `Server Error: ${response.statusText}`);
    }
    return await response.json();
  } catch (error: any) {
    if (error.message.includes("Failed to fetch")) throw new Error("Cannot connect to Backend Server.");
    throw error;
  }
};

export const regenerateWithMarketDemand = async (input: ProductInput, marketDemand: string): Promise<GeneratedContent> => {
    const response = await fetch(`${API_URL}/api/regenerate-market`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ input, marketDemand }),
    });
    if (!response.ok) throw new Error("Regeneration failed");
    return response.json();
};

// --- History Management (File System) ---

export const getHistory = async (): Promise<HistoryItem[]> => {
    const response = await fetch(`${API_URL}/api/history`, { headers: getHeaders() });
    if (!response.ok) return [];
    return response.json();
};

export const saveHistoryItem = async (item: HistoryItem): Promise<void> => {
    await fetch(`${API_URL}/api/history`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(item),
    });
};

export const deleteHistoryItem = async (id: string): Promise<void> => {
    await fetch(`${API_URL}/api/history/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
    });
};


// --- Policy Management ---

export const getPolicies = async (): Promise<PolicyFile[]> => {
  const response = await fetch(`${API_URL}/api/policies`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch policies");
  return response.json();
};

export const uploadPolicy = async (filename: string, content: string): Promise<void> => {
  const response = await fetch(`${API_URL}/api/policies`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ filename, content }),
  });
  if (!response.ok) throw new Error("Failed to upload policy");
};

export const deletePolicy = async (filename: string): Promise<void> => {
  const response = await fetch(`${API_URL}/api/policies/${filename}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete policy");
};
