import { Router } from 'express';
import { body, param } from 'express-validator';
import { 
  getConversations,
  getConversation,
  createConversation,
  deleteConversation,
  sendMessage,
  getMessages,
  transcribeAudio,
  streamMessage
} from '../controllers/chatController.js';
import { protect } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.js';

const chatRouter = Router();

chatRouter.use(protect);

// Conversations
chatRouter.get('/conversations', getConversations);
chatRouter.post('/conversations', createConversation);

chatRouter.get('/conversations/:id',
  [param('id').isUUID()],
  validateRequest,
  getConversation
);

chatRouter.delete('/conversations/:id',
  [param('id').isUUID()],
  validateRequest,
  deleteConversation
);

// Messages
chatRouter.get('/conversations/:id/messages',
  [param('id').isUUID()],
  validateRequest,
  getMessages
);

chatRouter.post('/conversations/:id/messages',
  [
    param('id').isUUID(),
    body('content').notEmpty().trim()
  ],
  validateRequest,
  sendMessage
);

// AI Chat stream
chatRouter.post('/stream',
  [body('messages').isArray(), body('conversationId').optional().isUUID()],
  validateRequest,
  streamMessage
);

// Voice transcription
chatRouter.post('/transcribe',
  [body('audio').isString()], // base64 encoded audio
  validateRequest,
  transcribeAudio
);

export default chatRouter;