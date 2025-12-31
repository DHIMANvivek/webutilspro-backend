const BlogPost = require('../models/BlogPost');
const hfService = require('../services/huggingface.service');
// const slugify = require('slugify');
function manualSlugify(text) {
    return text.toString().toLowerCase()
        .replace(/\s+/g, '-')           // Replace spaces with -
        .replace(/[^\w\-]+/g, '')       // Remove all non-word chars
        .replace(/\-\-+/g, '-')         // Replace multiple - with single -
        .replace(/^-+/, '')             // Trim - from start of text
        .replace(/-+$/, '');            // Trim - from end of text
}

// List of tools for AI to write about
const TOOLS_LIST = [
    { name: 'Regex Tester', href: '/tools/regex-tester', category: 'Dev' },
    { name: 'JSON ↔ CSV Converter', href: '/tools/json-to-csv', category: 'Data' },
    { name: 'AI Error Explainer', href: '/tools/ai-error-explainer', category: 'AI' },
    { name: 'Prompt Optimizer', href: '/tools/prompt-optimizer', category: 'AI' },
    { name: 'Image Compressor', href: '/tools/image-compressor', category: 'Media' },
    { name: 'Code Formatter', href: '/tools/code-formatter', category: 'Code' },
    { name: 'Base64 Codec', href: '/tools/base64', category: 'Security' },
    { name: 'WooCommerce Manager', href: '/tools/woocommerce', category: 'Ecommerce' }
];

exports.getAllPosts = async (req, res) => {
    try {
        const posts = await BlogPost.find({ status: 'published' }).sort({ createdAt: -1 });
        res.json(posts);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getPostBySlug = async (req, res) => {
    try {
        const post = await BlogPost.findOne({ slug: req.params.slug, status: 'published' });
        if (!post) return res.status(404).json({ message: 'Post not found' });
        res.json(post);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.generatePost = async (req, res) => {
    try {
        // Pick a random tool to write about
        const tool = TOOLS_LIST[Math.floor(Math.random() * TOOLS_LIST.length)];

        console.log(`📝 Generating blog post for tool: ${tool.name}`);

        const systemPrompt = "You are a professional technical tech blogger. Write a deep-dive, SEO-optimized article in Markdown format. The article should be engaging, informative, and provide real-world value to developers.";
        const userPrompt = `Write a 500-word blog post about "${tool.name}". 
        The post should include:
        1. A catchy title.
        2. A brief meta description (excerpt).
        3. 3-4 sections with headers focusing on why this tool is essential for developers.
        4. A "Pro Tips" section.
        5. A conclusion.
        
        Important: Return the response in this exact JSON format:
        {
            "title": "Article Title",
            "excerpt": "A short 150-character summary for SEO",
            "content": "Full markdown content goes here",
            "tags": ["tag1", "tag2"]
        }`;

        const aiResponse = await hfService.callAI({
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
            ],
            max_tokens: 1500,
            temperature: 0.8
        }, true);

        // Try to parse JSON from AI response
        let postData;
        try {
            // Find JSON block if AI added extra text
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
            postData = JSON.parse(jsonMatch ? jsonMatch[0] : aiResponse);
        } catch (e) {
            console.error('Failed to parse AI JSON, using raw response as backup.');
            postData = {
                title: `Mastering ${tool.name}: A Developer's Guide`,
                excerpt: `Discover how ${tool.name} can streamline your development workflow and boost productivity.`,
                content: aiResponse,
                tags: [tool.category.toLowerCase(), 'devtools']
            };
        }

        const slug = manualSlugify(postData.title) + '-' + Math.floor(Math.random() * 1000);

        const newPost = new BlogPost({
            ...postData,
            slug,
            category: tool.category,
            targetTool: tool.href
        });

        await newPost.save();
        res.status(201).json(newPost);
    } catch (error) {
        console.error('Generation failed:', error);
        res.status(500).json({ message: 'Failed to generate post', error: error.message });
    }
};
