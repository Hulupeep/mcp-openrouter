#!/usr/bin/env node

/**
 * Integration test for MCP OpenRouter Server
 * Tests the server by simulating MCP protocol communication
 */

import { spawn } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';

class MCPClient {
  constructor() {
    this.messageId = 0;
    this.responses = new Map();
    this.server = null;
  }

  async start() {
    console.log('🚀 Starting MCP server...');
    this.server = spawn('node', ['src/index.js'], {
      stdio: ['pipe', 'pipe', 'inherit']
    });

    this.server.stdout.on('data', (data) => {
      const lines = data.toString().split('\n').filter(line => line.trim());

      for (const line of lines) {
        try {
          const message = JSON.parse(line);
          if (message.id) {
            const resolve = this.responses.get(message.id);
            if (resolve) {
              resolve(message);
              this.responses.delete(message.id);
            }
          }
        } catch (e) {
          // Ignore non-JSON lines
        }
      }
    });

    this.server.on('error', (error) => {
      console.error('❌ Server error:', error);
    });

    await sleep(500); // Wait for server to start
    console.log('✅ Server started\n');
  }

  async sendRequest(method, params = {}) {
    const id = ++this.messageId;
    const request = {
      jsonrpc: '2.0',
      id,
      method,
      params
    };

    return new Promise((resolve, reject) => {
      this.responses.set(id, resolve);

      this.server.stdin.write(JSON.stringify(request) + '\n');

      // Timeout after 10 seconds
      setTimeout(() => {
        if (this.responses.has(id)) {
          this.responses.delete(id);
          reject(new Error(`Request timeout for ${method}`));
        }
      }, 10000);
    });
  }

  async stop() {
    if (this.server) {
      this.server.kill();
      console.log('\n🛑 Server stopped');
    }
  }
}

async function runTests() {
  const client = new MCPClient();
  let testsPassed = 0;
  let testsFailed = 0;

  try {
    await client.start();

    // Test 1: Initialize
    console.log('📝 Test 1: Initialize connection');
    try {
      const initResponse = await client.sendRequest('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: {
          name: 'test-client',
          version: '1.0.0'
        }
      });

      if (initResponse.result) {
        console.log('✅ Initialization successful');
        console.log('   Server:', initResponse.result.serverInfo?.name);
        console.log('   Version:', initResponse.result.serverInfo?.version);
        testsPassed++;
      } else {
        console.log('❌ Initialization failed - no result');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ Initialization failed:', error.message);
      testsFailed++;
    }

    // Test 2: List tools
    console.log('\n📝 Test 2: List available tools');
    try {
      const toolsResponse = await client.sendRequest('tools/list');

      if (toolsResponse.result && toolsResponse.result.tools) {
        const tools = toolsResponse.result.tools;
        console.log(`✅ Found ${tools.length} tools:`);
        tools.forEach(tool => {
          console.log(`   - ${tool.name}: ${tool.description}`);
        });
        testsPassed++;
      } else {
        console.log('❌ Failed to list tools');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ List tools failed:', error.message);
      testsFailed++;
    }

    // Test 3: List providers
    console.log('\n📝 Test 3: List providers');
    try {
      const providersResponse = await client.sendRequest('tools/call', {
        name: 'list_providers',
        arguments: {}
      });

      if (providersResponse.result) {
        const content = providersResponse.result.content[0].text;
        const data = JSON.parse(content);
        console.log(`✅ Found ${data.count} providers`);
        console.log('   Top 5 providers:');
        data.providers.slice(0, 5).forEach(p => {
          console.log(`   - ${p.name}: ${p.model_count} models`);
        });
        testsPassed++;
      } else {
        console.log('❌ Failed to list providers');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ List providers failed:', error.message);
      testsFailed++;
    }

    // Test 4: List models with filters
    console.log('\n📝 Test 4: List Anthropic models');
    try {
      const modelsResponse = await client.sendRequest('tools/call', {
        name: 'list_models',
        arguments: {
          provider: 'anthropic',
          sort_by: 'price',
          sort_order: 'asc'
        }
      });

      if (modelsResponse.result) {
        const content = modelsResponse.result.content[0].text;
        const data = JSON.parse(content);
        console.log(`✅ Found ${data.count} Anthropic models`);
        if (data.models.length > 0) {
          console.log('   Sample model:');
          const model = data.models[0];
          console.log(`   - Name: ${model.name}`);
          console.log(`   - ID: ${model.id}`);
          console.log(`   - Context: ${model.context_length?.toLocaleString()}`);
          console.log(`   - Price (1M input tokens): $${model.pricing_per_1m_tokens?.input}`);
        }
        testsPassed++;
      } else {
        console.log('❌ Failed to list models');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ List models failed:', error.message);
      testsFailed++;
    }

    // Test 5: Search models
    console.log('\n📝 Test 5: Search for vision models');
    try {
      const searchResponse = await client.sendRequest('tools/call', {
        name: 'search_models',
        arguments: {
          query: 'vision',
          search_in: 'both'
        }
      });

      if (searchResponse.result) {
        const content = searchResponse.result.content[0].text;
        const data = JSON.parse(content);
        console.log(`✅ Found ${data.count} vision-related models`);
        if (data.results.length > 0) {
          console.log('   First 3 results:');
          data.results.slice(0, 3).forEach(m => {
            console.log(`   - ${m.name} (${m.id})`);
          });
        }
        testsPassed++;
      } else {
        console.log('❌ Search failed');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ Search failed:', error.message);
      testsFailed++;
    }

    // Test 6: Get cheapest models
    console.log('\n📝 Test 6: Get cheapest models with 100K+ context');
    try {
      const cheapestResponse = await client.sendRequest('tools/call', {
        name: 'get_cheapest_models',
        arguments: {
          min_context_length: 100000,
          limit: 5
        }
      });

      if (cheapestResponse.result) {
        const content = cheapestResponse.result.content[0].text;
        const data = JSON.parse(content);
        console.log(`✅ Found ${data.count} cheap models with 100K+ context`);
        data.models.forEach((m, i) => {
          console.log(`   ${i + 1}. ${m.name}`);
          console.log(`      Price: $${m.pricing_per_1m_tokens?.input}/1M input tokens`);
          console.log(`      Context: ${m.context_length?.toLocaleString()}`);
        });
        testsPassed++;
      } else {
        console.log('❌ Get cheapest failed');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ Get cheapest failed:', error.message);
      testsFailed++;
    }

    // Test 7: Get specific model details
    console.log('\n📝 Test 7: Get Claude 3 Opus details');
    try {
      const modelResponse = await client.sendRequest('tools/call', {
        name: 'get_model',
        arguments: {
          model_id: 'anthropic/claude-3-opus'
        }
      });

      if (modelResponse.result) {
        const content = modelResponse.result.content[0].text;
        const data = JSON.parse(content);
        console.log('✅ Retrieved model details:');
        console.log(`   Name: ${data.name}`);
        console.log(`   Provider: ${data.provider}`);
        console.log(`   Context: ${data.context_length?.toLocaleString()}`);
        console.log(`   Input modalities: ${data.architecture?.input_modalities?.join(', ')}`);
        console.log(`   Has usage examples: ${!!data.usage_example}`);
        testsPassed++;
      } else {
        console.log('❌ Get model failed');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ Get model failed:', error.message);
      testsFailed++;
    }

    // Test 8: List resources
    console.log('\n📝 Test 8: List available resources');
    try {
      const resourcesResponse = await client.sendRequest('resources/list');

      if (resourcesResponse.result && resourcesResponse.result.resources) {
        const resources = resourcesResponse.result.resources;
        console.log(`✅ Found ${resources.length} resources:`);
        resources.forEach(r => {
          console.log(`   - ${r.uri}: ${r.name}`);
        });
        testsPassed++;
      } else {
        console.log('❌ Failed to list resources');
        testsFailed++;
      }
    } catch (error) {
      console.log('❌ List resources failed:', error.message);
      testsFailed++;
    }

  } catch (error) {
    console.error('❌ Test suite error:', error);
  } finally {
    await client.stop();
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📊 Test Summary');
  console.log('='.repeat(50));
  console.log(`✅ Passed: ${testsPassed}`);
  console.log(`❌ Failed: ${testsFailed}`);
  console.log(`📈 Success rate: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`);

  process.exit(testsFailed > 0 ? 1 : 0);
}

runTests().catch(console.error);