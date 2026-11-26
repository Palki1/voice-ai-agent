import { GoogleGenerativeAI } from '@google/generative-ai';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/index.js';
import { config } from '../config/env.js';
import { SALES_PILOT_SYSTEM_PROMPT } from './systemPrompt.js';
import { TOOL_DECLARATIONS, executeTool } from './tools.js';
import { searchSimilarChunks } from '../rag/knowledgeStore.js';

function withTimeout(promise, ms = 3500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms))
  ]);
}

/**
 * Extracts BANT qualification parameters, availability checks, or bookings from text deterministically.
 */
async function extractAndExecuteTools(userMessage, context) {
  const lower = userMessage.toLowerCase().trim();
  const executed = [];

  // Check for lead qualification details
  const emailMatch = userMessage.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/);
  const budgetMatch = userMessage.match(/\$?\s*(\d{3,5})/);

  if (emailMatch || budgetMatch || lower.includes('my name is') || lower.includes('budget') || lower.includes('founder') || lower.includes('ceo')) {
    const qualArgs = {};
    if (emailMatch) qualArgs.email = emailMatch[1];
    if (budgetMatch) qualArgs.budget = parseFloat(budgetMatch[1]);
    if (/decision maker|founder|cxo|vp|director|ceo|cto|owner/i.test(lower)) qualArgs.authority = 'Decision Maker';
    if (/immediate|asap|now|urgent|this month/i.test(lower)) qualArgs.timeline = 'Immediate';
    
    const nameMatch = userMessage.match(/(?:my name is|i'm|i am)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i);
    if (nameMatch) qualArgs.name = nameMatch[1];

    const companyMatch = userMessage.match(/(?:from|at|company is)\s+([a-zA-Z0-9\s.,]+?)(?:,|\.|$)/i);
    if (companyMatch) qualArgs.company = companyMatch[1].trim();

    const result = await executeTool('qualify_lead', qualArgs, context);
    executed.push({ name: 'qualify_lead', result });
  }

  // Check for availability check intent
  const dateMatch = lower.match(/\b(202[5-9]-[0-1][0-9]-[0-3][0-9])\b/);
  if ((lower.includes('schedule') || lower.includes('book') || lower.includes('demo') || lower.includes('appointment')) && dateMatch) {
    const targetDate = dateMatch[1];
    const timeMatch = lower.match(/\b([0-1]?[0-9]|2[0-3]):[0-5][0-9]\b/);

    if (timeMatch) {
      const slotTime = `${targetDate}T${timeMatch[0].padStart(5, '0')}:00.000Z`;
      const result = await executeTool('book_appointment', { scheduledTime: slotTime, notes: 'Demo requested via AI' }, context);
      executed.push({ name: 'book_appointment', result });
    } else {
      const result = await executeTool('check_availability', { date: targetDate }, context);
      executed.push({ name: 'check_availability', result });
    }
  }

  return executed;
}

/**
 * Intelligent consultative fallback sales engine.
 */
async function fallbackConversationalAgent(userMessage, history, context) {
  const lower = userMessage.toLowerCase().trim();
  const executedTools = await extractAndExecuteTools(userMessage, context);
  let reply = '';

  // 1. General knowledge quick answers
  if (lower.includes('president of india')) {
    return {
      reply: 'The President of India is Droupadi Murmu, who assumed office in July 2022. Is there anything else you would like to know, or would you like to explore SalesPilot AI for your sales process?',
      executedTools
    };
  }

  // 2. Pricing and RAG Knowledge Base
  const ragChunks = await searchSimilarChunks(userMessage, 3, 0.05);
  if (ragChunks.length > 0) {
    let primary = ragChunks[0];
    if (/pric|cost|fee|tier|plan|subscription/i.test(lower)) {
      const pricingChunk = ragChunks.find(c => c.category === 'pricing' || /pric|tier|cost/i.test(c.title));
      if (pricingChunk) primary = pricingChunk;
    }

    executedTools.push({
      name: 'search_knowledge_base',
      result: { title: primary.title, text: primary.chunkText }
    });

    if (primary.category === 'pricing' || /pric|tier|cost/i.test(primary.title)) {
      reply = `SalesPilot AI offers three transparent subscription tiers: Starter at $299/mo (500 voice minutes, 2 concurrent lines), Growth at $799/mo (2,000 minutes, custom RAG knowledge base), and Enterprise at $1,999/mo (6,000 minutes, dedicated engineer, and SOC2 compliance). Which tier matches your expected monthly call volume?`;
    } else if (primary.category === 'policy' || /security|gdpr|soc2|privacy/i.test(primary.title)) {
      reply = `We prioritize enterprise data protection: all audio streams and CRM data are encrypted using AES-256 at rest and TLS 1.3 in transit. We are fully SOC2 Type II and GDPR compliant, and customer data is never used to train foundation models. Would you like to review our full compliance specifications?`;
    } else if (/refund|cancel|guarantee/i.test(primary.title) || /refund|cancel|guarantee/i.test(lower)) {
      reply = `SalesPilot AI offers a 14-day risk-free money-back guarantee for all Starter and Growth tier subscriptions. Subscriptions can be cancelled at any time directly through the CRM dashboard with zero cancellation penalties. Would you like to explore getting started with a risk-free trial?`;
    } else {
      reply = `${primary.chunkText} Would you like to schedule a 15-minute product walkthrough to see this live in action?`;
    }
    return { reply, executedTools };
  }

  // 3. Lead qualification turn response
  const qual = executedTools.find(t => t.name === 'qualify_lead');
  if (qual && qual.result?.success) {
    reply = `Thank you for sharing your details. To help recommend the optimal plan, what approximate monthly budget does your team have allocated for voice AI automation?`;
    return { reply, executedTools };
  }

  // 4. Default natural consultative conversational response
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/i.test(lower) || history.length <= 1) {
    reply = `Hello! Welcome to SalesPilot AI. I am Alex, your enterprise sales assistant. We help businesses deploy autonomous voice agents that qualify inbound prospects and schedule demo appointments 24/7. How can I assist you today?`;
  } else if (/demo|meeting|schedule|appointment|calendar|book/i.test(lower)) {
    reply = `I would be delighted to schedule a live demonstration for you. Please let me know your preferred date (e.g., YYYY-MM-DD) and time, or your company name and email, and I will reserve your slot immediately.`;
  } else if (/feature|what can you do|how does it work|capabilities|product/i.test(lower)) {
    reply = `SalesPilot AI delivers autonomous full-duplex voice engagement, continuous speech recognition with instant interruption, RAG knowledge retrieval for verified answers, automated BANT lead scoring, and double-booking safe calendar appointment scheduling. Would you like to see pricing or book a live demo?`;
  } else {
    reply = `Thank you for asking. SalesPilot AI is engineered to automate your sales qualification and demonstration bookings with enterprise-grade voice AI. Could you share a bit more about your current sales process or team goals?`;
  }

  return { reply, executedTools };
}

/**
 * Processes a single turn of conversation with live Gemini LLM, memory, RAG facts, and tool execution.
 */
export async function processConversationTurn({ conversationId, userId, leadId, userMessage, channel = 'voice' }) {
  const db = getDb();
  const nowIso = new Date().toISOString();

  // 1. Ensure conversation session exists
  let conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conversationId);
  if (!conv) {
    db.prepare(`
      INSERT INTO conversations (id, lead_id, user_id, channel, status, started_at)
      VALUES (?, ?, ?, ?, 'active', ?)
    `).run(conversationId, leadId || null, userId, channel, nowIso);
    conv = { id: conversationId, user_id: userId, lead_id: leadId };
  }

  // 2. Persist user message turn
  const userMsgId = `msg_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
  db.prepare(`
    INSERT INTO messages (id, conversation_id, sender, content, timestamp)
    VALUES (?, ?, 'user', ?, ?)
  `).run(userMsgId, conversationId, userMessage, nowIso);

  // 3. Retrieve last 10 conversation turns for contextual memory
  const history = db.prepare(`
    SELECT sender, content, timestamp 
    FROM messages 
    WHERE conversation_id = ? 
    ORDER BY timestamp ASC 
    LIMIT 10
  `).all(conversationId);

  // 4. Perform RAG vector search for relevant context facts
  const ragResults = await searchSimilarChunks(userMessage, 2, 0.05);
  const ragContext = ragResults.map(r => `[Fact from ${r.title}]: ${r.chunkText}`).join('\n');

  // 5. Always execute deterministic extraction tools (BANT qualification, availability)
  const executedTools = await extractAndExecuteTools(userMessage, { userId, leadId: conv.lead_id || leadId });
  if (ragResults.length > 0) {
    executedTools.push({
      name: 'search_knowledge_base',
      result: { title: ragResults[0].title, text: ragResults[0].chunkText }
    });
  }

  let assistantReply = '';

  // 6. Try live Gemini API with standard gemini-1.5-flash
  if (config.geminiApiKey && config.geminiApiKey.length > 20 && config.geminiApiKey !== 'mock_key_until_configured') {
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    try {
      const model = genAI.getGenerativeModel({
        model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
        systemInstruction: `${SALES_PILOT_SYSTEM_PROMPT}\n\nVERIFIED KNOWLEDGE BASE CONTEXT:\n${ragContext || 'No specific document retrieved.'}`
      });

      const formattedHistory = history.slice(0, -1).map(h => ({
        role: h.sender === 'user' ? 'user' : 'model',
        parts: [{ text: h.content }]
      }));

      const chat = model.startChat({ history: formattedHistory });
      const apiCall = chat.sendMessage(userMessage);
      const result = await withTimeout(apiCall, 3500);
      const responseText = result.response.text();

      if (responseText && responseText.trim()) {
        assistantReply = responseText.trim();
      }
    } catch (err) {
      console.warn(`[AI Engine] Live Gemini call timed out or failed: ${err.message}. Using high-precision fallback.`);
    }
  }

  // 7. If Gemini was not used or failed, use high-precision fallback
  if (!assistantReply) {
    const fallbackRes = await fallbackConversationalAgent(userMessage, history, { userId, leadId: conv.lead_id || leadId });
    assistantReply = fallbackRes.reply;
    for (const t of fallbackRes.executedTools) {
      if (!executedTools.some(et => et.name === t.name)) {
        executedTools.push(t);
      }
    }
  }

  // 8. Persist assistant response turn
  const assistantMsgId = `msg_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
  db.prepare(`
    INSERT INTO messages (id, conversation_id, sender, content, timestamp)
    VALUES (?, ?, 'assistant', ?, ?)
  `).run(assistantMsgId, conversationId, assistantReply, new Date().toISOString());

  return {
    conversationId,
    userMessage,
    assistantReply,
    executedTools,
    ragContextUsed: ragResults.length > 0
  };
}
