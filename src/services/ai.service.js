/**
 * AI Service for natural language processing
 * Uses rule-based pattern matching for intent classification
 */
class AIService {
    constructor() {
        this.isInitialized = true; // No model loading required

        // Define intent patterns for classification
        this.intentPatterns = {
            search_products: [
                /\b(get|show|find|list|display|fetch|retrieve|give me|show me|search)\b.*\b(all\s+)?(products?|items?)\b/i,
                /\b(products?|items?)\b.*\b(list|all|available)\b/i,
                /\b(what|which)\s+(products?|items?)\b/i,
                /^(products?|items?)$/i
            ],
            get_product_details: [
                /\b(show|get|find|details?|info|information)\b.*\bproducts?\s*#?\d+/i,
                /\bproducts?\s*#?\d+/i,
                /\b(show|get|details?)\b.*\b(sku|code)\b/i
            ],
            create_product: [
                /\b(create|add|new|make)\b.*\bproducts?\b/i,
                /\bproducts?\b.*\b(create|add|new)\b/i,
                /\b(add|create)\b.*\b(called|named)\b/i
            ],
            update_product: [
                /\b(update|change|modify|edit|set)\b.*\bproducts?\b/i,
                /\bproducts?\s*#?\d+.*\b(update|change|modify|edit|set)\b/i,
                /\b(change|update)\b.*\b(price|name|title)\b/i
            ],
            delete_product: [
                /\b(delete|remove|trash|destroy)\b.*\bproducts?\b/i,
                /\bproducts?\s*#?\d+.*\b(delete|remove)\b/i
            ],
            list_orders: [
                /\b(get|show|find|list|display|fetch|retrieve|give me)\b.*\b(all\s+)?(orders?)\b/i,
                /\b(orders?)\b.*\b(list|all|recent|latest)\b/i,
                /^(orders?)$/i,
                /\b(show|list)\b.*\b(pending|processing|completed)\b.*\borders?\b/i
            ],
            get_order_details: [
                /\b(show|get|find|details?|info)\b.*\borders?\s*#?\d+/i,
                /\borders?\s*#?\d+/i
            ],
            create_order: [
                /\b(create|add|new|place)\b.*\borders?\b/i,
                /\borders?\b.*\b(create|add|new|place)\b/i
            ]
        };
    }

    /**
     * Initialize the service (no-op for rule-based system)
     */
    async initialize() {
        // No initialization needed for rule-based classifier
        this.isInitialized = true;
        console.log('✅ Rule-based intent classifier ready!');
    }

    /**
     * Classify user intent using rule-based pattern matching
     */
    async classifyIntent(userMessage) {
        const message = userMessage.trim();
        let bestIntent = null;
        let highestConfidence = 0;

        // Try to match against each intent's patterns
        for (const [intent, patterns] of Object.entries(this.intentPatterns)) {
            for (const pattern of patterns) {
                if (pattern.test(message)) {
                    // Found a match! Calculate confidence based on pattern specificity
                    let confidence = 0.95; // High confidence for direct matches

                    // Boost confidence if multiple keywords match
                    const keywords = this.getKeywordsForIntent(intent);
                    const matchedKeywords = keywords.filter(kw =>
                        new RegExp(`\\b${kw}\\b`, 'i').test(message)
                    ).length;

                    if (matchedKeywords > 1) {
                        confidence = 0.98;
                    }

                    if (confidence > highestConfidence) {
                        highestConfidence = confidence;
                        bestIntent = intent;
                    }
                    break; // Found a match for this intent
                }
            }
        }

        // If no pattern matched, try keyword-based fallback
        if (!bestIntent) {
            const result = this.keywordBasedClassification(message);
            bestIntent = result.intent;
            highestConfidence = result.confidence;
        }

        console.log(`[AI] Intent: ${bestIntent} (${(highestConfidence * 100).toFixed(1)}% confidence)`);

        return {
            intent: bestIntent,
            confidence: highestConfidence
        };
    }

    /**
     * Fallback keyword-based classification
     */
    keywordBasedClassification(message) {
        const lower = message.toLowerCase();

        // Check for action keywords
        if (/(create|add|new|make)/.test(lower)) {
            if (/product/i.test(lower)) return { intent: 'create_product', confidence: 0.7 };
            if (/order/i.test(lower)) return { intent: 'create_order', confidence: 0.7 };
        }

        if (/(update|change|modify|edit|set)/.test(lower)) {
            return { intent: 'update_product', confidence: 0.7 };
        }

        if (/(delete|remove|trash)/.test(lower)) {
            return { intent: 'delete_product', confidence: 0.7 };
        }

        // Check for entity keywords
        if (/product/i.test(lower)) {
            if (/#?\d+/.test(lower)) return { intent: 'get_product_details', confidence: 0.75 };
            return { intent: 'search_products', confidence: 0.8 };
        }

        if (/order/i.test(lower)) {
            if (/#?\d+/.test(lower)) return { intent: 'get_order_details', confidence: 0.75 };
            return { intent: 'list_orders', confidence: 0.8 };
        }

        // Default to search_products if unsure
        return { intent: 'search_products', confidence: 0.5 };
    }

    /**
     * Get keywords for an intent (for confidence boosting)
     */
    getKeywordsForIntent(intent) {
        const keywords = {
            search_products: ['get', 'show', 'list', 'find', 'products', 'all'],
            get_product_details: ['show', 'product', 'details', 'info'],
            create_product: ['create', 'add', 'new', 'product'],
            update_product: ['update', 'change', 'modify', 'product'],
            delete_product: ['delete', 'remove', 'product'],
            list_orders: ['orders', 'list', 'show', 'all'],
            get_order_details: ['order', 'show', 'details'],
            create_order: ['create', 'order', 'new']
        };
        return keywords[intent] || [];
    }

    /**
     * Extract parameters from user message based on intent
     */
    extractParameters(message, intent) {
        const params = {};
        const lowerMessage = message.toLowerCase();

        switch (intent) {
            case 'search_products':
                // Extract search terms - improved logic
                let searchTerm = null;

                // Pattern 1: "get/show/find all/the X" or "get/show/find X"
                let match = message.match(/(?:get|show|find|search|list)(?:\s+me)?(?:\s+all)?(?:\s+the)?(?:\s+my)?(?:\s+products?)?(?:\s+with)?(?:\s+named?)?(?:\s+called)?(?:\s+containing)?(?:\s+all)?\s+(?:the\s+)?([a-zA-Z0-9\s]+?)(?:\s*$|\s+products?|\s+items?)/i);
                if (match && match[1]) {
                    searchTerm = match[1].trim();
                    // Remove common words that shouldn't be search terms
                    const stopWords = ['all', 'the', 'my', 'products', 'product', 'items', 'item'];
                    const words = searchTerm.split(/\s+/).filter(word =>
                        !stopWords.includes(word.toLowerCase())
                    );
                    if (words.length > 0) {
                        searchTerm = words.join(' ');
                    }
                }

                // Pattern 2: Just a single word or phrase before "products"
                if (!searchTerm) {
                    match = message.match(/^([a-zA-Z0-9\s]+?)(?:\s+products?|\s+items?)/i);
                    if (match && match[1]) {
                        searchTerm = match[1].trim();
                    }
                }

                // Pattern 3: "products/items with/containing/named X"
                if (!searchTerm) {
                    match = message.match(/products?(?:\s+with|\s+containing|\s+named?|\s+called)\s+([a-zA-Z0-9\s]+)/i);
                    if (match && match[1]) {
                        searchTerm = match[1].trim();
                    }
                }

                // Only add search param if we found a meaningful term
                if (searchTerm && searchTerm.length > 0) {
                    params.search = searchTerm;
                }

                // Extract price filters
                const priceUnder = lowerMessage.match(/(?:under|below|less than|cheaper than)\s+\$?(\d+)/i);
                if (priceUnder) {
                    params.max_price = priceUnder[1];
                }

                const priceOver = lowerMessage.match(/(?:over|above|more than|expensive than)\s+\$?(\d+)/i);
                if (priceOver) {
                    params.min_price = priceOver[1];
                }

                // Extract stock status
                if (lowerMessage.includes('in stock') || lowerMessage.includes('available')) {
                    params.stock_status = 'instock';
                }
                if (lowerMessage.includes('out of stock')) {
                    params.stock_status = 'outofstock';
                }
                break;

            case 'get_product_details':
                // Extract product ID or SKU
                const idMatch = message.match(/(?:product|id|#)\s*(\d+)/i);
                if (idMatch) {
                    params.id = idMatch[1];
                }

                const skuMatch = message.match(/(?:sku|code)\s*([A-Za-z0-9-_]+)/i);
                if (skuMatch) {
                    params.sku = skuMatch[1];
                }
                break;

            case 'create_product':
                // Extract product name
                const namePatterns = [
                    /(?:called|named)\s+["']?([^"']+?)["']?(?:\s+(?:for|priced? at|at|costing))/i,
                    /(?:product|item)\s+["']?([^"']+?)["']?(?:\s+(?:for|priced? at))/i,
                    /(?:add|create)\s+(?:a|an)?\s*(?:product|item)?\s*["']?([^"']+?)["']?(?:\s+for)/i
                ];

                for (const pattern of namePatterns) {
                    const match = message.match(pattern);
                    if (match) {
                        params.name = match[1].trim();
                        break;
                    }
                }

                // Extract price
                const priceMatch = message.match(/(?:for|price|priced? at|costing?|at)\s+\$?(\d+(?:\.\d{2})?)/i);
                if (priceMatch) {
                    params.regular_price = priceMatch[1];
                }

                // Extract description
                const descMatch = message.match(/(?:description|desc|details?)\s+["'](.+?)["']/i);
                if (descMatch) {
                    params.description = descMatch[1];
                }
                break;

            case 'update_product':
                // Extract product ID
                const updateIdMatch = message.match(/(?:product|id|#)\s*(\d+)/i);
                if (updateIdMatch) {
                    params.id = updateIdMatch[1];
                }

                // Extract new price
                const newPriceMatch = message.match(/(?:price|cost)\s+(?:to|=)?\s*\$?(\d+(?:\.\d{2})?)/i);
                if (newPriceMatch) {
                    params.regular_price = newPriceMatch[1];
                }

                // Extract new name
                const newNameMatch = message.match(/(?:name|title)\s+(?:to|=)?\s+["']?([^"']+?)["']?$/i);
                if (newNameMatch) {
                    params.name = newNameMatch[1].trim();
                }
                break;

            case 'delete_product':
                // Extract product ID or SKU
                const deleteIdMatch = message.match(/(?:product|id|#)\s*(\d+)/i);
                if (deleteIdMatch) {
                    params.id = deleteIdMatch[1];
                }

                const deleteSkuMatch = message.match(/(?:sku|code)\s*([A-Za-z0-9-_]+)/i);
                if (deleteSkuMatch) {
                    params.sku = deleteSkuMatch[1];
                }
                break;

            case 'list_orders':
                // Extract status filter
                if (lowerMessage.includes('pending')) {
                    params.status = 'pending';
                } else if (lowerMessage.includes('processing')) {
                    params.status = 'processing';
                } else if (lowerMessage.includes('completed')) {
                    params.status = 'completed';
                }

                // Extract limit
                const limitMatch = message.match(/(?:last|recent|latest)\s+(\d+)/i);
                if (limitMatch) {
                    params.per_page = limitMatch[1];
                } else {
                    params.per_page = 10; // Default limit
                }
                break;

            case 'get_order_details':
                // Extract order ID
                const orderIdMatch = message.match(/(?:order|#)\s*(\d+)/i);
                if (orderIdMatch) {
                    params.id = orderIdMatch[1];
                }
                break;
        }

        console.log('[AI] Extracted parameters:', params);
        return params;
    }

    /**
     * Format response message based on intent and results
     */
    formatResponse(intent, data, params = {}) {
        switch (intent) {
            case 'search_products':
                if (!data || data.length === 0) {
                    return `I couldn't find any products matching "${params.search || 'your criteria'}".`;
                }

                const productList = data.slice(0, 5).map(p =>
                    `${p.name} - $${p.price} ${p.stock_status === 'instock' ? '✓' : '✗'}`
                ).join('\n');

                const moreText = data.length > 5 ? `\n\n...and ${data.length - 5} more products.` : '';
                return `I found ${data.length} product${data.length === 1 ? '' : 's'}:\n\n${productList}${moreText}`;

            case 'get_product_details':
                if (!data) {
                    return "I couldn't find that product.";
                }
                return `Product Details:\n\nName: ${data.name}\nPrice: $${data.price}\nSKU: ${data.sku || 'N/A'}\nStock: ${data.stock_status || 'N/A'}\nDescription: ${data.short_description || 'No description'}`;

            case 'create_product':
                return `✅ Product "${data.name}" created successfully! Product ID: ${data.id}`;

            case 'update_product':
                return `✅ Product #${data.id} "${data.name}" updated successfully!`;

            case 'delete_product':
                return `✅ Product deleted successfully.`;

            case 'list_orders':
                if (!data || data.length === 0) {
                    return "No orders found.";
                }

                const orderList = data.slice(0, 5).map(o =>
                    `Order #${o.id} - ${o.status} - $${o.total}`
                ).join('\n');

                const moreOrders = data.length > 5 ? `\n\n...and ${data.length - 5} more orders.` : '';
                return `I found ${data.length} order${data.length === 1 ? '' : 's'}:\n\n${orderList}${moreOrders}`;

            case 'get_order_details':
                if (!data) {
                    return "I couldn't find that order.";
                }
                return `Order #${data.id}\n\nStatus: ${data.status}\nTotal: $${data.total}\nCustomer: ${data.billing?.email || 'N/A'}\nDate: ${new Date(data.date_created).toLocaleDateString()}`;

            default:
                return "I've completed your request.";
        }
    }

    /**
     * Interpret MCP command for tool execution
     * Uses intelligent rule-based matching to pick the best tool
     */
    async interpretMCPCommand(message, availableTools = [], history = []) {
        try {
            console.log('[AI] Interpreting MCP command:', message);
            console.log('[AI] Available tools:', availableTools.map(t => t.name).join(', '));

            const lowerMessage = message.toLowerCase().trim();

            // Check if user wants to list tools
            if (/(list|show|what|which|available).*(tools?|commands?|functions?)/i.test(message)) {
                return {
                    intent: 'list_tools',
                    response: `Available tools:\n\n${availableTools.map(t => `• ${t.name}: ${t.description || 'No description'}`).join('\n')}`,
                    toolName: null,
                    arguments: {}
                };
            }

            if (availableTools.length === 0) {
                return {
                    intent: 'error',
                    response: 'No tools are available. Please connect to an MCP server first.',
                    toolName: null,
                    arguments: {}
                };
            }

            // Extract user intent and keywords from the message
            const userIntent = this.analyzeUserIntent(message);
            console.log('[AI] User intent analysis:', userIntent);

            // Score each tool based on how well it matches the user's intent
            const scoredTools = availableTools.map(tool => {
                const score = this.scoreToolMatch(tool, userIntent, message);
                return { tool, score };
            });

            // Sort by score (highest first)
            scoredTools.sort((a, b) => b.score - a.score);

            console.log('[AI] Tool scores:', scoredTools.map(st => `${st.tool.name}: ${st.score.toFixed(2)}`).join(', '));

            const bestMatch = scoredTools[0];

            // Only use the tool if confidence is high enough
            if (bestMatch.score < 0.3) {
                return {
                    intent: 'unknown',
                    response: `I'm not sure which tool to use for: "${message}"\n\nAvailable tools:\n${availableTools.map(t => `• ${t.name}: ${t.description || 'No description'}`).join('\n')}\n\nTry being more specific or mention the tool name directly.`,
                    toolName: null,
                    arguments: {}
                };
            }

            const matchedTool = bestMatch.tool;
            const matchedToolName = matchedTool.name;

            console.log('[AI] Selected tool:', matchedToolName, 'with score:', bestMatch.score.toFixed(2));

            // Extract arguments for the matched tool
            const toolArguments = this.extractToolArguments(message, matchedTool, userIntent);

            console.log('[AI] Extracted arguments:', toolArguments);

            return {
                intent: 'execute_tool',
                response: `Executing ${matchedToolName}...`,
                toolName: matchedToolName,
                arguments: toolArguments
            };
        } catch (error) {
            console.error('[AI] Error interpreting MCP command:', error);
            return {
                intent: 'error',
                response: `Error interpreting command: ${error.message}`,
                toolName: null,
                arguments: {}
            };
        }
    }

    /**
     * Analyze user intent from the message
     */
    analyzeUserIntent(message) {
        const lowerMessage = message.toLowerCase();
        const intent = {
            action: null,
            topic: null,
            keywords: [],
            rawQuery: message
        };

        // Detect action verbs
        const actionPatterns = {
            search: /(search|find|look up|lookup|google|query)/i,
            get: /(get|show|display|view|see|read|retrieve|fetch)/i,
            create: /(create|make|add|new|write|generate)/i,
            update: /(update|change|modify|edit|set)/i,
            delete: /(delete|remove|trash|destroy)/i,
            list: /(list|show all|display all)/i
        };

        for (const [action, pattern] of Object.entries(actionPatterns)) {
            if (pattern.test(message)) {
                intent.action = action;
                break;
            }
        }

        // Detect topic/domain from keywords
        const topicPatterns = {
            weather: /(weather|temperature|forecast|climate)/i,
            web_search: /(web|internet|online|search|information|info|news|article)/i,
            file: /(file|document|text|content|data)/i,
            directory: /(directory|folder|dir|path|files)/i,
            code: /(code|program|script|function)/i,
            database: /(database|db|record|query|sql)/i,
            api: /(api|endpoint|request|http)/i
        };

        for (const [topic, pattern] of Object.entries(topicPatterns)) {
            if (pattern.test(message)) {
                intent.topic = topic;
                break;
            }
        }

        // Extract important keywords (removing common stop words)
        const stopWords = ['the', 'a', 'an', 'is', 'are', 'was', 'were', 'what', 'when', 'where', 'who', 'why', 'how', 'can', 'you', 'me', 'my', 'i', 'to', 'for', 'of', 'in', 'on', 'at'];
        const words = lowerMessage.split(/\s+/).filter(word =>
            word.length > 2 && !stopWords.includes(word)
        );
        intent.keywords = words.slice(0, 10); // Limit to top 10 keywords

        return intent;
    }

    /**
     * Score how well a tool matches the user's intent
     */
    scoreToolMatch(tool, userIntent, message) {
        let score = 0;
        const toolName = tool.name.toLowerCase();
        const toolDesc = (tool.description || '').toLowerCase();
        const lowerMessage = message.toLowerCase();

        // 1. Exact tool name match in message (very high score)
        if (lowerMessage.includes(toolName) || lowerMessage.includes(toolName.replace(/_/g, ' '))) {
            score += 100;
            return score / 100; // Normalize
        }

        // 2. Action match
        if (userIntent.action) {
            if (toolName.includes(userIntent.action) || toolDesc.includes(userIntent.action)) {
                score += 30;
            }
        }

        // 3. Topic/domain match
        if (userIntent.topic) {
            if (toolName.includes(userIntent.topic) || toolDesc.includes(userIntent.topic)) {
                score += 40;
            }
        }

        // 4. Keyword matching
        for (const keyword of userIntent.keywords) {
            if (toolName.includes(keyword)) {
                score += 15;
            }
            if (toolDesc.includes(keyword)) {
                score += 10;
            }
        }

        // 5. Special patterns for common intents
        // Weather queries -> search tool
        if (/(weather|temperature|forecast)/.test(lowerMessage) &&
            (toolName.includes('search') || toolName.includes('web'))) {
            score += 35;
        }

        // Question words (what, who, where, when, why, how) -> search tool
        if (/(^what|^who|^where|^when|^why|^how)/.test(lowerMessage) &&
            (toolName.includes('search') || toolName.includes('web'))) {
            score += 30;
        }

        // News, info, articles -> search tool
        if (/(news|information|article|story)/.test(lowerMessage) &&
            (toolName.includes('search') || toolName.includes('web'))) {
            score += 25;
        }

        // File paths -> file tools
        if (/[\/\\][\w\/.\\-]+/.test(message) && toolName.includes('file')) {
            score += 20;
        }

        // Normalize score to 0-1 range
        return Math.min(score / 100, 1.0);
    }

    /**
     * Extract arguments for a specific tool based on its schema
     */
    extractToolArguments(message, tool, userIntent) {
        const toolArguments = {};
        const schema = tool.inputSchema || {};
        const properties = schema.properties || {};
        const requiredArgs = schema.required || [];

        console.log('[AI] Extracting arguments for tool:', tool.name);

        const allNumbers = (message.match(/\d+(\.\d+)?/g) || []).map(n => ({ val: n, used: false }));

        const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        // PASS 1: Keyword-based matching (Highest priority)
        for (const [argName, argSchema] of Object.entries(properties)) {
            const argType = argSchema.type;
            const argDesc = (argSchema.description || '').toLowerCase();

            // Numeric keyword match
            if (argType === 'number' || argType === 'integer') {
                const fieldKeywords = [argName, ...argDesc.split(/\s+/)].filter(k => k.length > 3);
                for (const kw of fieldKeywords) {
                    const escapedKw = escapeRegex(kw);
                    const regex = new RegExp(`${escapedKw}\\s*(?:is|:|=)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
                    const match = message.match(regex);
                    if (match) {
                        const matchedVal = match[1];
                        toolArguments[argName] = argType === 'integer' ? parseInt(matchedVal) : parseFloat(matchedVal);
                        const numObj = allNumbers.find(n => n.val === matchedVal && !n.used);
                        if (numObj) numObj.used = true;
                        break;
                    }
                }
            }
            // Boolean keyword match
            else if (argType === 'boolean') {
                const fieldKeywords = [argName, ...argDesc.split(/\s+/)].filter(k => k.length > 3);
                for (const kw of fieldKeywords) {
                    const escapedKw = escapeRegex(kw);
                    const regex = new RegExp(`${escapedKw}\\s*(?:is|:|=)?\\s*(true|false|yes|no|on|off|enable|disable)`, 'i');
                    const match = message.match(regex);
                    if (match) {
                        toolArguments[argName] = /(true|yes|on|enable)/i.test(match[1]);
                        break;
                    }
                }
            }
            // String content match (explicit quotes or keywords)
            else if (argType === 'string' || !argType) {
                const escapedName = escapeRegex(argName);
                const contentMatch = message.match(new RegExp(`(?:${escapedName}|text|content|thought)\\s*(?:is|:|=)?\\s*["']([^"']+)["']`, 'i'));
                if (contentMatch) {
                    toolArguments[argName] = contentMatch[1];
                }
            }
        }

        // PASS 2: Fallbacks and Positional assignment
        let numberIdx = 0;
        for (const [argName, argSchema] of Object.entries(properties)) {
            if (toolArguments[argName] !== undefined) continue;

            const argType = argSchema.type;

            // Numeric fallback
            if (argType === 'number' || argType === 'integer') {
                const availableNum = allNumbers.find((n, i) => i >= numberIdx && !n.used);
                if (availableNum) {
                    toolArguments[argName] = argType === 'integer' ? parseInt(availableNum.val) : parseFloat(availableNum.val);
                    availableNum.used = true;
                    if (allNumbers[numberIdx] === availableNum) numberIdx++;
                } else if (argSchema.default !== undefined) {
                    toolArguments[argName] = argSchema.default;
                } else if (requiredArgs.includes(argName)) {
                    toolArguments[argName] = 1;
                }
            }
            // Boolean fallback
            else if (argType === 'boolean') {
                if (/(yes|true|enable|on)/i.test(message)) {
                    toolArguments[argName] = true;
                } else if (/(no|false|disable|off)/i.test(message)) {
                    toolArguments[argName] = false;
                } else if (argSchema.default !== undefined) {
                    toolArguments[argName] = argSchema.default;
                } else if (requiredArgs.includes(argName)) {
                    toolArguments[argName] = false;
                }
            }
            // String fallback
            else if (argType === 'string' || !argType) {
                if (argName === 'query' || argName.includes('query') || argName.includes('search')) {
                    let query = message.replace(/^(search for|find|look up|what is|who is|where is|when is|how|why|get|show|how many|is there|are there|calculate|solve|think about|tell me)\s+/i, '');
                    query = query.replace(/^the\s+/i, '');
                    toolArguments[argName] = query.trim();
                } else if (argName.includes('path') || argName.includes('file') || argName.includes('uri')) {
                    let pathMatch = message.match(/["']([^"']+)["']/);
                    if (!pathMatch) pathMatch = message.match(/([\/\\][\w\/.\\-]+)/);
                    if (!pathMatch) pathMatch = message.match(/\s([^\s]+)$/);
                    if (pathMatch) toolArguments[argName] = pathMatch[1];
                } else if (requiredArgs.includes(argName)) {
                    let fallback = message.replace(/^(search for|find|look up|what is|who is|where is|when is|how|why|get|show|how many|is there|are there|calculate|solve|think about|tell me)\s+/i, '');
                    toolArguments[argName] = fallback.trim();
                } else if (argSchema.default !== undefined) {
                    toolArguments[argName] = argSchema.default;
                }
            }
        }

        console.log('[AI] Extracted arguments:', toolArguments);
        return toolArguments;
    }
}

module.exports = new AIService();

