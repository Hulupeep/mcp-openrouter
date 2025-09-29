#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js';
import fetch from 'node-fetch';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/models';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

class OpenRouterMCP {
  constructor() {
    this.cache = {
      data: null,
      timestamp: null
    };
    this.server = new Server(
      {
        name: 'mcp-openrouter',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
          resources: {}
        },
      }
    );

    this.setupHandlers();
    this.setupErrorHandling();
  }

  async fetchModels(forceRefresh = false) {
    const now = Date.now();

    // Return cached data if valid
    if (!forceRefresh && this.cache.data && this.cache.timestamp &&
        (now - this.cache.timestamp < CACHE_TTL)) {
      return this.cache.data;
    }

    try {
      const response = await fetch(OPENROUTER_API_URL);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();

      // Cache the data
      this.cache.data = data;
      this.cache.timestamp = now;

      return data;
    } catch (error) {
      console.error('Error fetching models:', error);
      // Return cached data if available, even if expired
      if (this.cache.data) {
        return this.cache.data;
      }
      throw error;
    }
  }

  extractProvider(modelId) {
    // Extract provider from model ID (e.g., "anthropic/claude-3-opus" -> "anthropic")
    const parts = modelId.split('/');
    return parts.length > 1 ? parts[0] : 'unknown';
  }

  setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'list_models',
          description: 'List available models with optional filtering and pagination. Returns max 50 models by default to stay within token limits.',
          inputSchema: {
            type: 'object',
            properties: {
              provider: {
                type: 'string',
                description: 'Filter by provider (e.g., anthropic, openai, google)'
              },
              category: {
                type: 'string',
                description: 'Filter by category (e.g., programming, chat)'
              },
              max_price_per_1m_tokens: {
                type: 'number',
                description: 'Maximum price per 1M input tokens (USD)'
              },
              min_context_length: {
                type: 'number',
                description: 'Minimum context length required'
              },
              modality: {
                type: 'string',
                description: 'Filter by input modality (text, image, audio, video)',
                enum: ['text', 'image', 'audio', 'video']
              },
              sort_by: {
                type: 'string',
                description: 'Sort results by field',
                enum: ['price', 'context_length', 'name', 'created']
              },
              sort_order: {
                type: 'string',
                description: 'Sort order',
                enum: ['asc', 'desc'],
                default: 'asc'
              },
              limit: {
                type: 'number',
                description: 'Maximum number of models to return (default: 50, max: 200)',
                default: 50
              },
              offset: {
                type: 'number',
                description: 'Number of models to skip for pagination (default: 0)',
                default: 0
              }
            }
          }
        },
        {
          name: 'get_model',
          description: 'Get detailed information about a specific model',
          inputSchema: {
            type: 'object',
            properties: {
              model_id: {
                type: 'string',
                description: 'The model ID (e.g., anthropic/claude-3-opus)'
              }
            },
            required: ['model_id']
          }
        },
        {
          name: 'list_providers',
          description: 'List all unique providers with model counts',
          inputSchema: {
            type: 'object',
            properties: {}
          }
        },
        {
          name: 'compare_models',
          description: 'Compare multiple models side by side',
          inputSchema: {
            type: 'object',
            properties: {
              model_ids: {
                type: 'array',
                items: { type: 'string' },
                description: 'Array of model IDs to compare'
              }
            },
            required: ['model_ids']
          }
        },
        {
          name: 'search_models',
          description: 'Search models by name or description',
          inputSchema: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Search query string'
              },
              search_in: {
                type: 'string',
                description: 'Where to search',
                enum: ['name', 'description', 'both'],
                default: 'both'
              }
            },
            required: ['query']
          }
        },
        {
          name: 'get_cheapest_models',
          description: 'Get the cheapest models meeting specified criteria',
          inputSchema: {
            type: 'object',
            properties: {
              min_context_length: {
                type: 'number',
                description: 'Minimum context length required'
              },
              modality: {
                type: 'string',
                description: 'Required input modality'
              },
              limit: {
                type: 'number',
                description: 'Maximum number of results',
                default: 10
              }
            }
          }
        },
        {
          name: 'refresh_cache',
          description: 'Force refresh the model data cache',
          inputSchema: {
            type: 'object',
            properties: {}
          }
        }
      ]
    }));

    // List available resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => ({
      resources: [
        {
          uri: 'openrouter://models/all',
          mimeType: 'application/json',
          name: 'All OpenRouter Models',
          description: 'Complete list of all available models'
        },
        {
          uri: 'openrouter://providers/all',
          mimeType: 'application/json',
          name: 'All Providers',
          description: 'List of all model providers'
        }
      ]
    }));

    // Read resource
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const uri = request.params.uri;

      if (uri === 'openrouter://models/all') {
        const data = await this.fetchModels();
        return {
          contents: [{
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(data, null, 2)
          }]
        };
      }

      if (uri === 'openrouter://providers/all') {
        const data = await this.fetchModels();
        const providers = this.getProvidersList(data.data);
        return {
          contents: [{
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(providers, null, 2)
          }]
        };
      }

      throw new Error(`Unknown resource: ${uri}`);
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'list_models':
            return await this.listModels(args);
          case 'get_model':
            return await this.getModel(args);
          case 'list_providers':
            return await this.listProviders();
          case 'compare_models':
            return await this.compareModels(args);
          case 'search_models':
            return await this.searchModels(args);
          case 'get_cheapest_models':
            return await this.getCheapestModels(args);
          case 'refresh_cache':
            return await this.refreshCache();
          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: `Error: ${error.message}` }],
          isError: true
        };
      }
    });
  }

  async listModels(args) {
    const data = await this.fetchModels();
    let models = data.data;

    // Apply filters
    if (args.provider) {
      const providerLower = args.provider.toLowerCase();
      models = models.filter(m =>
        this.extractProvider(m.id).toLowerCase().includes(providerLower)
      );
    }

    if (args.category) {
      // Filter using category parameter in future API calls
      // For now, filter by description/name
      const categoryLower = args.category.toLowerCase();
      models = models.filter(m =>
        m.name?.toLowerCase().includes(categoryLower) ||
        m.description?.toLowerCase().includes(categoryLower)
      );
    }

    if (args.max_price_per_1m_tokens !== undefined) {
      models = models.filter(m => {
        const price = parseFloat(m.pricing?.prompt || 0) * 1000000;
        return price <= args.max_price_per_1m_tokens;
      });
    }

    if (args.min_context_length !== undefined) {
      models = models.filter(m =>
        (m.context_length || 0) >= args.min_context_length
      );
    }

    if (args.modality) {
      models = models.filter(m =>
        m.architecture?.input_modalities?.includes(args.modality)
      );
    }

    // Sort
    if (args.sort_by) {
      const order = args.sort_order === 'desc' ? -1 : 1;
      models.sort((a, b) => {
        let aVal, bVal;

        switch (args.sort_by) {
          case 'price':
            aVal = parseFloat(a.pricing?.prompt || 0);
            bVal = parseFloat(b.pricing?.prompt || 0);
            break;
          case 'context_length':
            aVal = a.context_length || 0;
            bVal = b.context_length || 0;
            break;
          case 'name':
            aVal = a.name || '';
            bVal = b.name || '';
            return order * aVal.localeCompare(bVal);
          case 'created':
            aVal = a.created || 0;
            bVal = b.created || 0;
            break;
          default:
            return 0;
        }

        return order * (aVal - bVal);
      });
    }

    // Apply pagination
    const totalCount = models.length;
    const limit = Math.min(args.limit || 50, 200); // Max 200 to prevent token overflow
    const offset = args.offset || 0;
    const paginatedModels = models.slice(offset, offset + limit);
    const hasMore = (offset + limit) < totalCount;

    const formatted = paginatedModels.map(m => ({
      id: m.id,
      name: m.name,
      provider: this.extractProvider(m.id),
      description: m.description,
      context_length: m.context_length,
      pricing_per_1m_tokens: {
        input: (parseFloat(m.pricing?.prompt || 0) * 1000000).toFixed(2),
        output: (parseFloat(m.pricing?.completion || 0) * 1000000).toFixed(2)
      },
      modalities: {
        input: m.architecture?.input_modalities || [],
        output: m.architecture?.output_modalities || []
      },
      created: m.created ? new Date(m.created * 1000).toISOString() : null
    }));

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          total_count: totalCount,
          count: formatted.length,
          offset: offset,
          limit: limit,
          has_more: hasMore,
          next_offset: hasMore ? offset + limit : null,
          models: formatted
        }, null, 2)
      }]
    };
  }

  async getModel(args) {
    const data = await this.fetchModels();
    const model = data.data.find(m => m.id === args.model_id);

    if (!model) {
      throw new Error(`Model not found: ${args.model_id}`);
    }

    const formatted = {
      id: model.id,
      name: model.name,
      provider: this.extractProvider(model.id),
      description: model.description,
      created: model.created ? new Date(model.created * 1000).toISOString() : null,
      architecture: model.architecture,
      context_length: model.context_length,
      pricing: {
        prompt_per_token: model.pricing?.prompt,
        completion_per_token: model.pricing?.completion,
        image_per_token: model.pricing?.image,
        request: model.pricing?.request,
        per_1m_tokens: {
          input: (parseFloat(model.pricing?.prompt || 0) * 1000000).toFixed(2),
          output: (parseFloat(model.pricing?.completion || 0) * 1000000).toFixed(2)
        }
      },
      top_provider: model.top_provider,
      supported_parameters: model.supported_parameters,
      default_parameters: model.default_parameters,
      usage_example: {
        curl: this.generateCurlExample(model.id),
        python: this.generatePythonExample(model.id),
        javascript: this.generateJavaScriptExample(model.id)
      }
    };

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(formatted, null, 2)
      }]
    };
  }

  getProvidersList(models) {
    const providers = {};

    models.forEach(model => {
      const provider = this.extractProvider(model.id);
      if (!providers[provider]) {
        providers[provider] = {
          name: provider,
          model_count: 0,
          models: []
        };
      }
      providers[provider].model_count++;
      providers[provider].models.push(model.id);
    });

    return Object.values(providers).sort((a, b) =>
      b.model_count - a.model_count
    );
  }

  async listProviders() {
    const data = await this.fetchModels();
    const providers = this.getProvidersList(data.data);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          count: providers.length,
          providers
        }, null, 2)
      }]
    };
  }

  async compareModels(args) {
    const data = await this.fetchModels();
    const models = args.model_ids.map(id => {
      const model = data.data.find(m => m.id === id);
      if (!model) return null;

      return {
        id: model.id,
        name: model.name,
        provider: this.extractProvider(model.id),
        context_length: model.context_length,
        pricing_per_1m_tokens: {
          input: (parseFloat(model.pricing?.prompt || 0) * 1000000).toFixed(2),
          output: (parseFloat(model.pricing?.completion || 0) * 1000000).toFixed(2)
        },
        modalities: model.architecture?.input_modalities || [],
        supported_parameters: model.supported_parameters
      };
    }).filter(Boolean);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ comparison: models }, null, 2)
      }]
    };
  }

  async searchModels(args) {
    const data = await this.fetchModels();
    const queryLower = args.query.toLowerCase();
    const searchIn = args.search_in || 'both';

    const results = data.data.filter(model => {
      const searchName = searchIn === 'name' || searchIn === 'both';
      const searchDesc = searchIn === 'description' || searchIn === 'both';

      const matchName = searchName && model.name?.toLowerCase().includes(queryLower);
      const matchDesc = searchDesc && model.description?.toLowerCase().includes(queryLower);

      return matchName || matchDesc;
    });

    const formatted = results.map(m => ({
      id: m.id,
      name: m.name,
      provider: this.extractProvider(m.id),
      description: m.description,
      context_length: m.context_length
    }));

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          query: args.query,
          count: formatted.length,
          results: formatted
        }, null, 2)
      }]
    };
  }

  async getCheapestModels(args) {
    const data = await this.fetchModels();
    let models = data.data;

    // Apply filters
    if (args.min_context_length) {
      models = models.filter(m =>
        (m.context_length || 0) >= args.min_context_length
      );
    }

    if (args.modality) {
      models = models.filter(m =>
        m.architecture?.input_modalities?.includes(args.modality)
      );
    }

    // Sort by price
    models.sort((a, b) => {
      const priceA = parseFloat(a.pricing?.prompt || 0);
      const priceB = parseFloat(b.pricing?.prompt || 0);
      return priceA - priceB;
    });

    // Limit results
    const limit = args.limit || 10;
    models = models.slice(0, limit);

    const formatted = models.map(m => ({
      id: m.id,
      name: m.name,
      provider: this.extractProvider(m.id),
      context_length: m.context_length,
      pricing_per_1m_tokens: {
        input: (parseFloat(m.pricing?.prompt || 0) * 1000000).toFixed(2),
        output: (parseFloat(m.pricing?.completion || 0) * 1000000).toFixed(2)
      }
    }));

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          count: formatted.length,
          models: formatted
        }, null, 2)
      }]
    };
  }

  async refreshCache() {
    await this.fetchModels(true);
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          status: 'success',
          message: 'Cache refreshed successfully',
          timestamp: new Date().toISOString()
        }, null, 2)
      }]
    };
  }

  generateCurlExample(modelId) {
    return `curl https://openrouter.ai/api/v1/chat/completions \\
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "messages": [
      {"role": "user", "content": "Hello, how are you?"}
    ]
  }'`;
  }

  generatePythonExample(modelId) {
    return `import requests

response = requests.post(
    url="https://openrouter.ai/api/v1/chat/completions",
    headers={
        "Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}",
        "Content-Type": "application/json"
    },
    json={
        "model": "${modelId}",
        "messages": [
            {"role": "user", "content": "Hello, how are you?"}
        ]
    }
)
print(response.json())`;
  }

  generateJavaScriptExample(modelId) {
    return `const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${process.env.OPENROUTER_API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: '${modelId}',
    messages: [
      { role: 'user', content: 'Hello, how are you?' }
    ]
  })
});
const data = await response.json();
console.log(data);`;
  }

  setupErrorHandling() {
    this.server.onerror = (error) => {
      console.error('[MCP Error]', error);
    };

    process.on('SIGINT', async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('OpenRouter MCP server running on stdio');
  }
}

// Start the server
const server = new OpenRouterMCP();
server.run().catch(console.error);