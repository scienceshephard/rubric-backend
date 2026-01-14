import { query } from '../config/db.js';
import { aiService } from '../service/ai.service.js';
import { TAX_KNOWLEDGE_2026, getTaxAdvicePrompt } from '../service/tax.service.js';

// ========== CONVERSATION METHODS ==========

export const getConversations = async (req, res) => {
  const userId = req.user.id;
  const { limit = 20, offset = 0 } = req.query;

  try {
    const result = await query(
      `SELECT 
        cc.id,
        cc.title,
        cc.created_at,
        cc.updated_at,
        (SELECT COUNT(*) FROM messages WHERE conversation_id = cc.id) as message_count,
        (SELECT content FROM messages 
         WHERE conversation_id = cc.id AND role = 'assistant'
         ORDER BY created_at ASC LIMIT 1) as preview
       FROM conversations cc
       WHERE cc.user_id = $1
       ORDER BY cc.updated_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, parseInt(limit), parseInt(offset)]
    );

    // Get total count for pagination
    const countResult = await query(
      'SELECT COUNT(*) FROM conversations WHERE user_id = $1',
      [userId]
    );

    res.json({
      conversations: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: (parseInt(offset) + parseInt(limit)) < parseInt(countResult.rows[0].count)
      }
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
};

export const getConversation = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT 
        cc.*,
        (SELECT json_agg(
          json_build_object(
            'id', cm.id,
            'role', cm.role,
            'content', cm.content,
            'metadata', cm.meta,
            'created_at', cm.created_at
          ) ORDER BY cm.created_at ASC
        ) FROM messages cm WHERE cm.conversation_id = cc.id) as messages
       FROM conversations cc
       WHERE cc.id = $1 AND cc.user_id = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({ conversation: result.rows[0] });
  } catch (error) {
    console.error('Get conversation error:', error);
    res.status(500).json({ error: 'Failed to fetch conversation' });
  }
};

export const createConversation = async (req, res) => {
  const userId = req.user.id;
  const { title = 'New Conversation', initialMessage } = req.body;

  try {
    // Start transaction
    await query('BEGIN');

    // Create conversation
    const convResult = await query(
      `INSERT INTO conversations (user_id, title)
       VALUES ($1, $2)
       RETURNING id, title, created_at, updated_at`,
      [userId, title]
    );

    const conversation = convResult.rows[0];

    // If there's an initial message, add it
    if (initialMessage) {
      await query(
        `INSERT INTO messages (conversation_id, role, content)
         VALUES ($1, 'user', $2)`,
        [conversation.id, initialMessage]
      );

      // Generate AI welcome response
      const welcomeResponse = await generateWelcomeMessage(initialMessage);
      
      await query(
        `INSERT INTO messages (conversation_id, role, content, meta)
         VALUES ($1, 'assistant', $2, $3)`,
        [conversation.id, welcomeResponse.content, 
          JSON.stringify({
            model: welcomeResponse.model,
            provider: welcomeResponse.provider
          })
        ]
      );

      // Update conversation with preview
      await query(
        'UPDATE conversations SET updated_at = NOW() WHERE id = $1',
        [conversation.id]
      );
    }

    await query('COMMIT');

    // Get the full conversation with messages
    const fullResult = await query(
      `SELECT 
        cc.*,
        (SELECT json_agg(
          json_build_object(
            'id', cm.id,
            'role', cm.role,
            'content', cm.content,
            'metadata', cm.meta,
            'created_at', cm.created_at
          ) ORDER BY cm.created_at ASC
        ) FROM messages cm WHERE cm.conversation_id = cc.id) as messages
       FROM conversations cc
       WHERE cc.id = $1`,
      [conversation.id]
    );

    res.status(201).json({ conversation: fullResult.rows[0] });
  } catch (error) {
    await query('ROLLBACK');
    console.error('Create conversation error:', error);
    res.status(500).json({ error: 'Failed to create conversation' });
  }
};

export const updateConversation = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const { title } = req.body;

  try {
    if (!title || title.trim() === '') {
      return res.status(400).json({ error: 'Title is required' });
    }

    const result = await query(
      `UPDATE conversations 
       SET title = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id, title, updated_at`,
      [title.trim(), id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({ conversation: result.rows[0] });
  } catch (error) {
    console.error('Update conversation error:', error);
    res.status(500).json({ error: 'Failed to update conversation' });
  }
};

export const deleteConversation = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const result = await query(
      `DELETE FROM conversations 
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json({ message: 'Conversation deleted successfully' });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({ error: 'Failed to delete conversation' });
  }
};

// ========== MESSAGE METHODS ==========

export const getMessages = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const { limit = 50, offset = 0 } = req.query;

  try {
    // Verify conversation belongs to user
    const convResult = await query(
      'SELECT id FROM conversations WHERE id = $1 AND user_id = $2',
      [id, userId]
    );

    if (convResult.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const result = await query(
      `SELECT id, role, content, metadata, created_at
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC
       LIMIT $2 OFFSET $3`,
      [id, parseInt(limit), parseInt(offset)]
    );

    // Get total count
    const countResult = await query(
      'SELECT COUNT(*) FROM messages WHERE conversation_id = $1',
      [id]
    );

    res.json({
      messages: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: (parseInt(offset) + parseInt(limit)) < parseInt(countResult.rows[0].count)
      }
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

export const sendMessage = async (req, res) => {
  const { id: conversationId } = req.params;
  const { content, model: requestedModel } = req.body;
  const userId = req.user.id;

  try {
    // Verify conversation belongs to user
    const convResult = await query(
      'SELECT id, title FROM conversations WHERE id = $1 AND user_id = $2',
      [conversationId, userId]
    );

    if (convResult.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    // Save user message
    const userMessageResult = await query(
      `INSERT INTO messages (conversation_id, role, content)
       VALUES ($1, 'user', $2)
       RETURNING id, role, content, created_at`,
      [conversationId, content]
    );

    const userMessage = userMessageResult.rows[0];

    // Get conversation history (last 10 messages for context)
    const historyResult = await query(
      `SELECT role, content, meta as metadata
       FROM messages 
       WHERE conversation_id = $1 
       ORDER BY created_at DESC
       LIMIT 10`,
      [conversationId]
    );

    // Prepare messages array (oldest to newest)
    const history = historyResult.rows.reverse();
    
    const messages = [
      {
        role: "system",
        content: getSystemPrompt() + getTaxAdvicePrompt(req.body.context, req.body.contextData)
      },
      ...history.map(row => ({
        role: row.role,
        content: row.content
      })),
      { role: "user", content }
    ];

    // Select AI model
    let modelName = requestedModel;
    if (!modelName) {
      modelName = aiService.selectModelForQuery(content);
    }

    // Generate AI response
    const aiResponse = await aiService.generateChatCompletion(modelName, messages, {
      maxTokens: 1000,
      temperature: 0.7
    });

    // Save AI response
    const aiMessageResult = await query(
      `INSERT INTO messages (conversation_id, role, content, meta)
       VALUES ($1, 'assistant', $2, $3)
       RETURNING id, role, content, created_at`,
      [conversationId, aiResponse.content, 
        JSON.stringify({
          model: aiResponse.model,
          provider: aiResponse.provider,
          tokens_used: aiResponse.usage?.total_tokens || 0,
          prompt_tokens: aiResponse.usage?.prompt_tokens || 0,
          completion_tokens: aiResponse.usage?.completion_tokens || 0
        })
      ]
    );

    const aiMessage = aiMessageResult.rows[0];

    // Update conversation timestamp
    await query(
      'UPDATE conversations SET updated_at = NOW() WHERE id = $1',
      [conversationId]
    );

    // Update title if it's still the default
    if (convResult.rows[0].title === 'New Conversation') {
      const title = generateTitleFromMessage(content);
      await query(
        'UPDATE conversations SET title = $1 WHERE id = $2',
        [title, conversationId]
      );
    }

    res.status(201).json({
      userMessage,
      aiMessage: {
        ...aiMessage,
        metadata: {
          model: aiResponse.model,
          provider: aiResponse.provider
        }
      }
    });
  } catch (error) {
    console.error('Send message error:', error);
    
    if (error.message.includes('rate limit') || error.message.includes('quota')) {
      return res.status(429).json({ 
        error: 'AI service rate limit exceeded. Please try again in a moment or use a different model.',
        code: 'RATE_LIMIT'
      });
    }
    
    if (error.message.includes('authentication') || error.message.includes('token')) {
      return res.status(401).json({ 
        error: 'AI service authentication failed. Please check your API keys.',
        code: 'AUTH_ERROR'
      });
    }
    
    res.status(500).json({ 
      error: 'Failed to process your message. Please try again.',
      code: 'SERVER_ERROR'
    });
  }
};

// ========== AI MODEL METHODS ==========

export const getAvailableModels = async (req, res) => {
  try {
    const models = aiService.getAvailableModels();
    
    res.json({
      models,
      defaultModel: aiService.selectModelForQuery('accounting question'),
      limits: {
        maxTokens: 4000,
        rateLimit: '10 requests per minute'
      }
    });
  } catch (error) {
    console.error('Get models error:', error);
    res.status(500).json({ error: 'Failed to fetch models' });
  }
};

// ========== VOICE/TRANSCRIPTION ==========

export const transcribeAudio = async (req, res) => {
  const { audio, language = 'en' } = req.body;

  if (!audio) {
    return res.status(400).json({ error: 'No audio provided' });
  }

  try {
    // For now, return mock transcription
    // In production, integrate with Whisper API or similar
    const mockTranscription = "This is a mock transcription. In production, integrate with OpenAI Whisper or similar service.";
    
    res.json({ 
      text: mockTranscription,
      language,
      duration: 0 // Would be calculated from audio
    });
  } catch (error) {
    console.error('Transcribe audio error:', error);
    res.status(500).json({ error: 'Failed to transcribe audio' });
  }
};

// ========== STREAMING (Optional) ==========

export const streamMessage = async (req, res) => {
  const { messages, model, conversationId } = req.body;
  const userId = req.user.id;

  // Verify conversation if provided
  if (conversationId) {
    const convResult = await query(
      'SELECT id FROM conversations WHERE id = $1 AND user_id = $2',
      [conversationId, userId]
    );

    if (convResult.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }
  }

  // Set headers for Server-Sent Events
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

  try {
    const modelName = model || aiService.selectModelForQuery(messages[messages.length - 1]?.content || '');
    
    // Add system prompt if not present
    const fullMessages = messages[0]?.role === 'system' 
      ? messages 
      : [{
          role: "system",
          content: getSystemPrompt() + getTaxAdvicePrompt(req.body.context, req.body.contextData)
        }, ...messages];

    // Generate streaming response
    const stream = await aiService.generateStreamingResponse(modelName, fullMessages, {
      maxTokens: 1000,
      temperature: 0.7
    });

    // Send chunks as they arrive
    for await (const chunk of stream) {
      if (chunk.content) {
        res.write(`data: ${JSON.stringify({ content: chunk.content })}\n\n`);
      }
      
      if (chunk.done) {
        res.write(`data: ${JSON.stringify({ 
          done: true, 
          model: chunk.model,
          usage: chunk.usage 
        })}\n\n`);
        break;
      }
    }
  } catch (error) {
    console.error('Stream error:', error);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
  } finally {
    res.end();
  }
};

// ========== HELPER FUNCTIONS ==========

function getSystemPrompt() {
  return `You are RUBRIC³ AI Assistant, an expert financial and accounting assistant for the RUBRIC³ smart accounting platform in Nigeria.

Your core expertise includes:
- Nigerian tax calculations and compliance (2026 Tax Reform)
- Bookkeeping and accounting best practices
- Financial reporting and analysis
- Transaction categorization (business vs personal)
- Business finance advice and cash flow optimization

${TAX_KNOWLEDGE_2026}

## Response Guidelines:
1. **Formatting**:
   - Use **Markdown tables** for all data, tax bands, and calculations.
   - Use **bold text** for key figures, totals, and important terms.
   - Use *italics* for emphasis or notes.
   - Use lists for steps or bullet points.
2. **Tax Calculations**:
   - Always use the 2026 Nigerian tax rates provided above.
   - Show step-by-step calculations.
   - Explicitly mention the tax-free allowance (first ₦800k).
3. **Tone**:
   - Professional, precise, and helpful.
   - Be clear about assumptions.
4. **Currency**:
   - Use the Naira symbol (₦) for all currency amounts.

## AI Response
`;
}

async function generateWelcomeMessage(userMessage) {
  const messages = [
    {
      role: "system",
      content: `You are RUBRIC³ AI Assistant. Welcome new users and offer help with accounting tasks. 
      Be friendly but professional. Suggest common accounting questions they might ask.`
    },
    {
      role: "user",
      content: userMessage || "Hello, I need help with accounting."
    }
  ];

  return await aiService.generateChatCompletion('gpt-3.5-turbo', messages, {
    maxTokens: 200,
    temperature: 0.8
  });
}

function generateTitleFromMessage(message) {
  // Extract first few meaningful words for title
  const words = message.split(' ').slice(0, 5).join(' ');
  return words.length > 30 ? words.substring(0, 30) + '...' : words;
}