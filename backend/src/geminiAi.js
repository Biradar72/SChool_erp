import { GoogleGenAI } from '@google/genai'

let cachedClient = null

export function isGeminiConfigured() {
  return Boolean(String(process.env.GEMINI_API_KEY || '').trim())
}

function getClient() {
  if (!isGeminiConfigured()) return null
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: String(process.env.GEMINI_API_KEY).trim() })
  }
  return cachedClient
}

export async function generateGeminiText({ prompt, systemInstruction = '', temperature = 0.6, jsonMode = false }) {
  const ai = getClient()
  if (!ai) return null
  const config = { temperature }
  if (systemInstruction) config.systemInstruction = systemInstruction
  if (jsonMode) config.responseMimeType = 'application/json'

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    contents: prompt,
    config,
  })
  return response?.text || null
}
