import { query } from '../config/database.js';
import { OpenAI } from 'openai';

// Initialize OpenAI (optional - can be moved to service)
const openai = process.env.OPENAI_API_KEY 
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

export const getConversations = async (req, res) => {
  const userId = req.user.id;

  try {
    const result = await query(
      `SELECT 
        id,
        title,
        created_at,
        updated_at,
        (SELECT COUNT(*) FROM chat_messages WHERE conversation_id = cc.id) as message_count
       FROM chat_conversations cc
       WHERE user_id = $1
       ORDER BY updated_at DESC`,
      [userId]
    );

    res.json({ conversations: result.rows });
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
            'created_at', cm.created_at
          ) ORDER BY cm.created_at ASC
        ) FROM chat_messages cm WHERE cm.conversation_id = cc.id) as messages
       FROM chat_conversations cc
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
  const { title = 'New Conversation' } = req.body;

  try {
    const result = await query(
      `INSERT INTO chat_conversations (user_id, title)
       VALUES ($1, $2)
       RETURNING id, title, created_at, updated_at`,
      [userId, title]
    );

    res.status(201).json({ conversation: result.rows[0] });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ error: 'Failed to create conversation' });
  }
};

export const deleteConversation = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const result = await query(
      `DELETE FROM chat_conversations 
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

export const getMessages = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    // Verify conversation belongs to user
    const convResult = await query(
      'SELECT id FROM chat_conversations WHERE id = $1 AND user_id = $2',
      [id, userId]
    );

    if (convResult.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const result = await query(
      `SELECT id, role, content, created_at
       FROM chat_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [id]
    );

    res.json({ messages: result.rows });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

export const sendMessage = async (req, res) => {
  const { id: conversationId } = req.params;
  const { content } = req.body;
  const userId = req.user.id;

  try {
    // Verify conversation belongs to user
    const convResult = await query(
      'SELECT id, title FROM chat_conversations WHERE id = $1 AND user_id = $2',
      [conversationId, userId]
    );

    if (convResult.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    // Save user message
    const userMessageResult = await query(
      `INSERT INTO chat_messages (conversation_id, role, content)
       VALUES ($1, 'user', $2)
       RETURNING id, role, content, created_at`,
      [conversationId, content]
    );

    const userMessage = userMessageResult.rows[0];

    // Generate AI response (simplified - in real app, use OpenAI)
    let aiResponse = `I received your message about "${content.substring(0, 50)}...". This is a mock response. In production, this would connect to OpenAI.`;

    if (openai) {
      // Get conversation history
      const historyResult = await query(
        `SELECT role, content 
         FROM chat_messages 
         WHERE conversation_id = $1 
         ORDER BY created_at ASC
         LIMIT 10`,
        [conversationId]
      );

      const messages = historyResult.rows.map(row => ({
        role: row.role,
        content: row.content
      }));

      // Add new user message
      messages.push({ role: 'user', content });

      try {
        const completion = await openai.chat.completions.create({
          model: "gpt-3.5-turbo",
          messages: [
            {
              role: "system",
              content: "You are an accounting assistant for RUBRIC³. Help users with tax calculations, bookkeeping, financial reports, and accounting questions. Be professional but friendly."
            },
            ...messages
          ],
          max_tokens: 500,
          temperature: 0.7
        });

        aiResponse = completion.choices[0].message.content;
      } catch (aiError) {
        console.error('OpenAI error:', aiError);
        aiResponse = "I'm having trouble connecting to the AI service. Please try again later.";
      }
    }

    // Save AI response
    const aiMessageResult = await query(
      `INSERT INTO chat_messages (conversation_id, role, content)
       VALUES ($1, 'assistant', $2)
       RETURNING id, role, content, created_at`,
      [conversationId, aiResponse]
    );

    const aiMessage = aiMessageResult.rows[0];

    // Update conversation timestamp
    await query(
      'UPDATE chat_conversations SET updated_at = NOW() WHERE id = $1',
      [conversationId]
    );

    // Update title if first message
    if (convResult.rows[0].title === 'New Conversation') {
      const title = content.substring(0, 50) + (content.length > 50 ? '...' : '');
      await query(
        'UPDATE chat_conversations SET title = $1 WHERE id = $2',
        [title, conversationId]
      );
    }

    res.status(201).json({
      userMessage,
      aiMessage
    });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
};

export const transcribeAudio = async (req, res) => {
  const { audio } = req.body; // base64 encoded audio

  if (!audio) {
    return res.status(400).json({ error: 'No audio provided' });
  }

  try {
    // Mock transcription - in real app, use Whisper API
    const mockTranscription = "This is a mock transcription of audio. In production, use OpenAI Whisper API.";

    if (openai) {
      try {
        // Convert base64 to buffer
        const audioBuffer = Buffer.from(audio, 'base64');
        
        // Create a file from buffer (OpenAI expects File object or buffer)
        // Note: This is simplified - actual implementation depends on OpenAI SDK version
        const transcription = await openai.audio.transcriptions.create({
          file: audioBuffer,
          model: "whisper-1",
        });

        res.json({ text: transcription.text });
        return;
      } catch (aiError) {
        console.error('OpenAI transcription error:', aiError);
      }
    }

    // Fallback to mock
    res.json({ text: mockTranscription });
  } catch (error) {
    console.error('Transcribe audio error:', error);
    res.status(500).json({ error: 'Failed to transcribe audio' });
  }
};