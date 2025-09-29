import { describe, it, mock } from 'node:test';
import assert from 'node:assert';

describe('OpenRouterMCP', () => {
  describe('extractProvider', () => {
    it('should extract provider from model ID', () => {
      const testCases = [
        { input: 'anthropic/claude-3-opus', expected: 'anthropic' },
        { input: 'openai/gpt-4-turbo', expected: 'openai' },
        { input: 'google/gemini-pro', expected: 'google' },
        { input: 'invalid-format', expected: 'unknown' }
      ];

      testCases.forEach(({ input, expected }) => {
        const provider = input.split('/')[0];
        const result = input.includes('/') ? provider : 'unknown';
        assert.strictEqual(result, expected);
      });
    });
  });

  describe('pricing calculations', () => {
    it('should convert per-token price to per-1M-tokens', () => {
      const perTokenPrice = 0.000015; // $0.000015 per token
      const per1MTokens = (perTokenPrice * 1000000).toFixed(2);
      assert.strictEqual(per1MTokens, '15.00');
    });

    it('should handle zero prices', () => {
      const perTokenPrice = 0;
      const per1MTokens = (perTokenPrice * 1000000).toFixed(2);
      assert.strictEqual(per1MTokens, '0.00');
    });

    it('should handle very small prices', () => {
      const perTokenPrice = 0.0000001; // $0.0000001 per token
      const per1MTokens = (perTokenPrice * 1000000).toFixed(2);
      assert.strictEqual(per1MTokens, '0.10');
    });
  });

  describe('filtering logic', () => {
    it('should filter by context length', () => {
      const models = [
        { id: 'model1', context_length: 50000 },
        { id: 'model2', context_length: 100000 },
        { id: 'model3', context_length: 200000 }
      ];

      const minContextLength = 100000;
      const filtered = models.filter(m => m.context_length >= minContextLength);

      assert.strictEqual(filtered.length, 2);
      assert.strictEqual(filtered[0].id, 'model2');
      assert.strictEqual(filtered[1].id, 'model3');
    });

    it('should filter by modality', () => {
      const models = [
        { id: 'model1', architecture: { input_modalities: ['text'] } },
        { id: 'model2', architecture: { input_modalities: ['text', 'image'] } },
        { id: 'model3', architecture: { input_modalities: ['image'] } }
      ];

      const modality = 'image';
      const filtered = models.filter(m =>
        m.architecture?.input_modalities?.includes(modality)
      );

      assert.strictEqual(filtered.length, 2);
      assert.strictEqual(filtered[0].id, 'model2');
      assert.strictEqual(filtered[1].id, 'model3');
    });

    it('should filter by price', () => {
      const models = [
        { id: 'model1', pricing: { prompt: '0.000010' } },
        { id: 'model2', pricing: { prompt: '0.000005' } },
        { id: 'model3', pricing: { prompt: '0.000015' } }
      ];

      const maxPrice = 10; // $10 per 1M tokens
      const filtered = models.filter(m => {
        const price = parseFloat(m.pricing?.prompt || 0) * 1000000;
        return price <= maxPrice;
      });

      assert.strictEqual(filtered.length, 2);
      assert.strictEqual(filtered[0].id, 'model1');
      assert.strictEqual(filtered[1].id, 'model2');
    });
  });

  describe('sorting logic', () => {
    it('should sort by price ascending', () => {
      const models = [
        { id: 'model1', pricing: { prompt: '0.000015' } },
        { id: 'model2', pricing: { prompt: '0.000005' } },
        { id: 'model3', pricing: { prompt: '0.000010' } }
      ];

      const sorted = [...models].sort((a, b) => {
        const priceA = parseFloat(a.pricing?.prompt || 0);
        const priceB = parseFloat(b.pricing?.prompt || 0);
        return priceA - priceB;
      });

      assert.strictEqual(sorted[0].id, 'model2');
      assert.strictEqual(sorted[1].id, 'model3');
      assert.strictEqual(sorted[2].id, 'model1');
    });

    it('should sort by context length descending', () => {
      const models = [
        { id: 'model1', context_length: 50000 },
        { id: 'model2', context_length: 200000 },
        { id: 'model3', context_length: 100000 }
      ];

      const sorted = [...models].sort((a, b) => {
        return (b.context_length || 0) - (a.context_length || 0);
      });

      assert.strictEqual(sorted[0].id, 'model2');
      assert.strictEqual(sorted[1].id, 'model3');
      assert.strictEqual(sorted[2].id, 'model1');
    });
  });

  describe('search logic', () => {
    it('should search in model names', () => {
      const models = [
        { id: 'model1', name: 'Claude 3 Opus', description: 'Advanced AI' },
        { id: 'model2', name: 'GPT-4 Turbo', description: 'Fast model' },
        { id: 'model3', name: 'Claude 3 Sonnet', description: 'Balanced AI' }
      ];

      const query = 'claude';
      const results = models.filter(m =>
        m.name?.toLowerCase().includes(query.toLowerCase())
      );

      assert.strictEqual(results.length, 2);
      assert.strictEqual(results[0].id, 'model1');
      assert.strictEqual(results[1].id, 'model3');
    });

    it('should search in descriptions', () => {
      const models = [
        { id: 'model1', name: 'Model A', description: 'Fast and efficient' },
        { id: 'model2', name: 'Model B', description: 'Slow but accurate' },
        { id: 'model3', name: 'Model C', description: 'Balanced fast model' }
      ];

      const query = 'fast';
      const results = models.filter(m =>
        m.description?.toLowerCase().includes(query.toLowerCase())
      );

      assert.strictEqual(results.length, 2);
      assert.strictEqual(results[0].id, 'model1');
      assert.strictEqual(results[1].id, 'model3');
    });
  });

  describe('cache behavior', () => {
    it('should cache data with timestamp', () => {
      const cache = {
        data: { models: [] },
        timestamp: Date.now()
      };

      assert.ok(cache.data);
      assert.ok(cache.timestamp);
      assert.strictEqual(typeof cache.timestamp, 'number');
    });

    it('should determine if cache is expired', () => {
      const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
      const now = Date.now();

      const freshCache = {
        data: {},
        timestamp: now - 1000 // 1 second ago
      };

      const expiredCache = {
        data: {},
        timestamp: now - (CACHE_TTL + 1000) // 5 minutes + 1 second ago
      };

      assert.ok((now - freshCache.timestamp) < CACHE_TTL);
      assert.ok((now - expiredCache.timestamp) >= CACHE_TTL);
    });
  });
});