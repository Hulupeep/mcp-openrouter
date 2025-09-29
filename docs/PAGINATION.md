# Pagination Guide

## Overview

The `list_models` tool implements pagination to prevent token overflow. By default, it returns 50 models per request with a maximum of 200.

## Why Pagination?

OpenRouter has 400+ models. Returning all at once generates ~101,000 tokens, which exceeds Claude Code's 25,000 token limit for MCP tool responses.

## Default Behavior

```javascript
// Without pagination parameters
list_models({ sort_by: "price" })

// Returns:
{
  total_count: 432,      // Total models matching filters
  count: 50,             // Models in this response
  offset: 0,             // Starting position
  limit: 50,             // Max models per page
  has_more: true,        // More results available
  next_offset: 50,       // Use this for next page
  models: [...]          // 50 models
}
```

## Pagination Examples

### Example 1: Get First 50 Models by Price

```javascript
list_models({
  sort_by: "price",
  sort_order: "asc"
})
// Returns models 0-49
```

### Example 2: Get Next 50 Models

```javascript
list_models({
  sort_by: "price",
  sort_order: "asc",
  offset: 50
})
// Returns models 50-99
```

### Example 3: Get Specific Page

```javascript
// Page 3 (models 100-149)
list_models({
  sort_by: "price",
  sort_order: "asc",
  offset: 100,
  limit: 50
})
```

### Example 4: Custom Page Size

```javascript
// Get 100 models at a time
list_models({
  sort_by: "price",
  sort_order: "asc",
  limit: 100
})
// Returns models 0-99
```

### Example 5: Iterate Through All Results

```javascript
let offset = 0;
let allModels = [];

do {
  const response = list_models({
    sort_by: "price",
    offset: offset
  });

  allModels.push(...response.models);
  offset = response.next_offset;
} while (response.has_more);
```

## Pagination with Filters

Pagination works seamlessly with all filters:

```javascript
// Get first 50 Anthropic models under $5
list_models({
  provider: "anthropic",
  max_price_per_1m_tokens: 5.0,
  sort_by: "price",
  offset: 0,
  limit: 50
})

// Get next 50
list_models({
  provider: "anthropic",
  max_price_per_1m_tokens: 5.0,
  sort_by: "price",
  offset: 50,
  limit: 50
})
```

## Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `total_count` | number | Total models matching filters (before pagination) |
| `count` | number | Number of models in this response |
| `offset` | number | Starting position (0-indexed) |
| `limit` | number | Maximum models per page |
| `has_more` | boolean | Whether more results are available |
| `next_offset` | number or null | Offset value for next page, null if no more |
| `models` | array | Array of model objects |

## Best Practices

### 1. Use Filters to Reduce Results

Instead of paginating through all 400+ models:

```javascript
// ❌ Bad: Paginate through everything
list_models({ offset: 0, limit: 50 })
list_models({ offset: 50, limit: 50 })
list_models({ offset: 100, limit: 50 })
// ... 8 more requests

// ✅ Good: Filter first
list_models({
  provider: "anthropic",
  min_context_length: 100000
})
// Returns 3 models, no pagination needed
```

### 2. Check `has_more` Before Next Request

```javascript
if (response.has_more) {
  // Fetch next page
  list_models({ offset: response.next_offset })
}
```

### 3. Limit Page Size for Quick Browsing

```javascript
// Show top 10 cheapest models
list_models({
  sort_by: "price",
  limit: 10
})
```

### 4. Combine with Other Tools

```javascript
// Step 1: Browse first page
const page1 = list_models({
  provider: "anthropic",
  sort_by: "price",
  limit: 10
})

// Step 2: Get details for interesting model
get_model({ model_id: page1.models[0].id })

// Step 3: Compare top candidates
compare_models({
  model_ids: page1.models.slice(0, 3).map(m => m.id)
})
```

## Natural Language Examples

When using Claude Code, you can request pagination naturally:

```
"Show me the first 20 cheapest models"
→ Uses: limit: 20, sort_by: "price"

"Show me models 50-100 sorted by context length"
→ Uses: offset: 50, limit: 50, sort_by: "context_length"

"List Anthropic models, 10 at a time"
→ Uses: provider: "anthropic", limit: 10

"Show me page 3 of OpenAI models"
→ Uses: provider: "openai", offset: 100, limit: 50
```

## Performance Considerations

- **Default (50 models)**: ~12,000 tokens
- **Max (200 models)**: ~48,000 tokens (still exceeds limit, use filters!)
- **With filters (5-10 models)**: ~2,400 tokens

**Recommendation**: Always combine filtering with pagination for best results.

## Troubleshooting

### "Response exceeds maximum tokens"

**Cause**: Trying to return too many models at once.

**Solutions**:
1. Reduce `limit` parameter (default is 50, try 20-30)
2. Add more filters to reduce total_count
3. Use specific provider filter
4. Add price or context length filters

### "No results returned"

**Cause**: Filters are too restrictive or offset is beyond results.

**Solutions**:
1. Check `total_count` in response
2. Ensure `offset` < `total_count`
3. Relax filter criteria
4. Try without filters first

### "Results not in expected order"

**Cause**: Missing or incorrect `sort_by` parameter.

**Solution**:
Always specify `sort_by` when you care about order:
```javascript
list_models({
  sort_by: "price",
  sort_order: "asc"  // or "desc"
})
```

## Advanced Patterns

### Pattern 1: Efficient Discovery

```javascript
// 1. Get total count and first few results
const sample = list_models({ limit: 5 })
console.log(`Found ${sample.total_count} models total`)

// 2. Narrow with filters
const filtered = list_models({
  max_price_per_1m_tokens: 1.0,
  min_context_length: 50000,
  limit: 20
})
```

### Pattern 2: Price Range Search

```javascript
// Find models in specific price range
list_models({
  max_price_per_1m_tokens: 5.0,
  sort_by: "price",
  sort_order: "asc",
  limit: 50
})
// Then filter out ones below minimum price manually
```

### Pattern 3: Provider Comparison

```javascript
// Compare providers at similar price points
const anthropic = list_models({
  provider: "anthropic",
  sort_by: "price",
  limit: 10
})

const openai = list_models({
  provider: "openai",
  sort_by: "price",
  limit: 10
})

const google = list_models({
  provider: "google",
  sort_by: "price",
  limit: 10
})
```

## Summary

- **Default**: 50 models per page
- **Maximum**: 200 models per page
- **Best practice**: Filter first, paginate second
- **Always check**: `has_more` and `next_offset`
- **Token-aware**: Smaller pages = faster responses
- **Natural language**: Claude Code handles pagination automatically