import ModelClient from "@azure-rest/ai-inference";
import { AzureKeyCredential } from "@azure/core-auth";
import { OpenAI } from 'openai';
import axios from 'axios';

// AI Provider Configuration
const AI_PROVIDERS = {
  GITHUB: 'github',
  OPENAI: 'openai', 
  DEEPSEEK: 'deepseek',
  OLLAMA: 'ollama',
  ANTHROPIC: 'anthropic'
};

// Model configurations
const MODEL_CONFIGS = {
  // GitHub Models
  'github/gpt-4': { provider: AI_PROVIDERS.GITHUB, model: 'openai/gpt-4' },
  'github/gpt-3.5-turbo': { provider: AI_PROVIDERS.GITHUB, model: 'openai/gpt-3.5-turbo' },
  'github/llama-3.2-3b': { provider: AI_PROVIDERS.GITHUB, model: 'meta-llama/llama-3.2-3b' },
  
  // OpenAI
  'openai/gpt-4': { provider: AI_PROVIDERS.OPENAI, model: 'gpt-4' },
  'openai/gpt-3.5-turbo': { provider: AI_PROVIDERS.OPENAI, model: 'gpt-3.5-turbo' },
  
  // DeepSeek
  'deepseek/deepseek-chat': { provider: AI_PROVIDERS.DEEPSEEK, model: 'deepseek-chat' },
  'deepseek/deepseek-coder': { provider: AI_PROVIDERS.DEEPSEEK, model: 'deepseek-coder' },
  
  // Ollama (local)
  'ollama/llama2': { provider: AI_PROVIDERS.OLLAMA, model: 'llama2' },
  'ollama/mistral': { provider: AI_PROVIDERS.OLLAMA, model: 'mistral' },
  
  // Default fallback
  'default': { provider: AI_PROVIDERS.GITHUB, model: 'openai/gpt-3.5-turbo' }
};

class AIService {
  constructor() {
    // Initialize clients lazily
    this.clients = new Map();
  }

  // Get or create client for provider
  async getClient(provider) {
    if (this.clients.has(provider)) {
      return this.clients.get(provider);
    }

    let client;
    
    switch(provider) {
      case AI_PROVIDERS.GITHUB:
        client = ModelClient(
          process.env.GITHUB_MODELS_ENDPOINT || 'https://models.github.ai/inference',
          new AzureKeyCredential(process.env.GITHUB_MODELS_TOKEN)
        );
        break;
        
      case AI_PROVIDERS.OPENAI:
        client = new OpenAI({
          apiKey: process.env.OPENAI_API_KEY,
          baseURL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
        });
        break;
        
      case AI_PROVIDERS.DEEPSEEK:
        client = new OpenAI({
          apiKey: process.env.DEEPSEEK_API_KEY,
          baseURL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1'
        });
        break;
        
      case AI_PROVIDERS.OLLAMA:
        // Ollama uses local HTTP API
        client = {
          baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
          apiKey: 'ollama' // Not needed for local
        };
        break;
        
      default:
        throw new Error(`Unsupported AI provider: ${provider}`);
    }
    
    this.clients.set(provider, client);
    return client;
  }

  // Generate chat completion with fallback
  async generateChatCompletion(modelKey, messages, options = {}) {
    const config = MODEL_CONFIGS[modelKey] || MODEL_CONFIGS['default'];
    const { provider, model } = config;
    
    try {
      switch(provider) {
        case AI_PROVIDERS.GITHUB:
          return await this.generateWithGitHub(model, messages, options);
          
        case AI_PROVIDERS.OPENAI:
        case AI_PROVIDERS.DEEPSEEK:
          return await this.generateWithOpenAIFormat(provider, model, messages, options);
          
        case AI_PROVIDERS.OLLAMA:
          return await this.generateWithOllama(model, messages, options);
          
        default:
          return await this.generateWithGitHub('openai/gpt-3.5-turbo', messages, options);
      }
    } catch (error) {
      console.error(`Error with ${provider}/${model}:`, error);
      
      // Fallback to next available model
      return this.generateWithFallback(messages, options);
    }
  }

  // GitHub Models implementation
  async generateWithGitHub(model, messages, options) {
    const client = await this.getClient(AI_PROVIDERS.GITHUB);
    
    const response = await client.path("/chat/completions").post({
      body: {
        messages: messages,
        model: model,
        max_tokens: options.maxTokens || 500,
        temperature: options.temperature || 0.7,
        stream: options.stream || false
      }
    });

    // Check for errors (using @azure-rest/ai-inference error handling)
    if (response.status !== 200) {
      throw new Error(`GitHub Models error: ${JSON.stringify(response.body)}`);
    }

    return {
      content: response.body.choices[0]?.message?.content || '',
      model: model,
      provider: AI_PROVIDERS.GITHUB,
      usage: response.body.usage
    };
  }

  // OpenAI/DeepSeek compatible API
  async generateWithOpenAIFormat(provider, model, messages, options) {
    const client = await this.getClient(provider);
    
    // For DeepSeek/OpenAI using OpenAI SDK
    if (client instanceof OpenAI) {
      const completion = await client.chat.completions.create({
        model: model,
        messages: messages,
        max_tokens: options.maxTokens || 500,
        temperature: options.temperature || 0.7,
        stream: options.stream || false
      });

      return {
        content: completion.choices[0]?.message?.content || '',
        model: model,
        provider: provider,
        usage: completion.usage
      };
    }
    
    // For providers using OpenAI-compatible API but not the SDK
    const baseURL = provider === AI_PROVIDERS.DEEPSEEK 
      ? process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1'
      : process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
      
    const apiKey = provider === AI_PROVIDERS.DEEPSEEK
      ? process.env.DEEPSEEK_API_KEY
      : process.env.OPENAI_API_KEY;
    
    const response = await axios.post(
      `${baseURL}/chat/completions`,
      {
        model: model,
        messages: messages,
        max_tokens: options.maxTokens || 500,
        temperature: options.temperature || 0.7,
        stream: false
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return {
      content: response.data.choices[0]?.message?.content || '',
      model: model,
      provider: provider,
      usage: response.data.usage
    };
  }

  // Ollama local models
  async generateWithOllama(model, messages, options) {
    const response = await axios.post(
      `${process.env.OLLAMA_BASE_URL || 'http://localhost:11434'}/api/chat`,
      {
        model: model,
        messages: messages,
        options: {
          num_predict: options.maxTokens || 500,
          temperature: options.temperature || 0.7
        },
        stream: false
      }
    );

    return {
      content: response.data.message?.content || '',
      model: model,
      provider: AI_PROVIDERS.OLLAMA
    };
  }

  // Fallback to next available model
  async generateWithFallback(messages, options, attempts = 0) {
    const fallbackChain = [
      'github/gpt-3.5-turbo',
      'openai/gpt-3.5-turbo',
      'deepseek/deepseek-chat'
    ];
    
    if (attempts >= fallbackChain.length) {
      throw new Error('All AI models failed');
    }
    
    try {
      return await this.generateChatCompletion(fallbackChain[attempts], messages, options);
    } catch (error) {
      return this.generateWithFallback(messages, options, attempts + 1);
    }
  }

  // Get available models
  async getAvailableModels() {
    const models = [];
    
    // Check GitHub Models
    if (process.env.GITHUB_MODELS_TOKEN) {
      models.push(...Object.keys(MODEL_CONFIGS).filter(key => 
        MODEL_CONFIGS[key].provider === AI_PROVIDERS.GITHUB
      ));
    }
    
    // Check OpenAI
    if (process.env.OPENAI_API_KEY) {
      models.push(...Object.keys(MODEL_CONFIGS).filter(key => 
        MODEL_CONFIGS[key].provider === AI_PROVIDERS.OPENAI
      ));
    }
    
    // Check DeepSeek
    if (process.env.DEEPSEEK_API_KEY) {
      models.push(...Object.keys(MODEL_CONFIGS).filter(key => 
        MODEL_CONFIGS[key].provider === AI_PROVIDERS.DEEPSEEK
      ));
    }
    
    // Check Ollama (assume available if URL set)
    if (process.env.OLLAMA_BASE_URL) {
      models.push(...Object.keys(MODEL_CONFIGS).filter(key => 
        MODEL_CONFIGS[key].provider === AI_PROVIDERS.OLLAMA
      ));
    }
    
    return models;
  }

  // Select best model based on context
  selectModelForContext(context = 'general') {
    const modelPreferences = {
      'accounting': 'github/gpt-4', // Best for complex reasoning
      'coding': 'deepseek/deepseek-coder', // Best for code
      'general': 'github/gpt-3.5-turbo', // Balanced cost/performance
      'creative': 'openai/gpt-4', // Best for creative tasks
      'local': 'ollama/llama2', // Privacy-focused
      'fast': 'github/gpt-3.5-turbo' // Fastest response
    };
    
    return modelPreferences[context] || 'github/gpt-3.5-turbo';
  }
}

// Singleton instance
export const aiService = new AIService();