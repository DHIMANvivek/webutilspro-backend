const fs = require('fs');
const path = require('path');
const axios = require('axios');
const HiggsfieldService = require('../services/higgsfield.service');
const BlogPost = require('../models/BlogPost');
const ToolMediaJob = require('../models/ToolMediaJob');

const TOOLS_LIST = [
    { id: 'regex-tester', name: 'Regex Tester', description: 'Test and debug regular expressions with real-time matching and highlighting.' },
    { id: 'json-to-csv', name: 'JSON ↔ CSV Converter', description: 'Convert between JSON and CSV formats instantly with validation.' },
    { id: 'markdown-to-html', name: 'Markdown → HTML', description: 'Convert Markdown to HTML with live preview and syntax highlighting.' },
    { id: 'ai-error-explainer', name: 'AI Error Explainer', description: 'Get AI-powered explanations and fixes for programming errors.' },
    { id: 'prompt-optimizer', name: 'Prompt Optimizer', description: 'Optimize your AI prompts for better results and clarity.' },
    { id: 'pdf-extractor', name: 'PDF Text Extractor', description: 'Extract text from complex PDFs containing images with AI.' },
    { id: 'code-formatter', name: 'Code Formatter', description: 'Beautify JavaScript, HTML, CSS, JSON, and SQL code instantly.' },
    { id: 'base64', name: 'Base64 Encoder/Decoder', description: 'Encode and decode Base64 strings for data transmission.' },
    { id: 'url-encoder', name: 'URL Encoder/Decoder', description: 'Convert URLs to safe encoded format and back.' },
    { id: 'color-picker', name: 'Color Picker & Gradients', description: 'Pick colors, convert formats, and generate CSS gradients.' },
    { id: 'jwt-decoder', name: 'JWT Decoder & Hash Generator', description: 'Decode JWT tokens and generate cryptographic hashes.' },
    { id: 'text-tools', name: 'Text Tools', description: 'Count characters/words, convert case, and clean up text.' },
    { id: 'qr-code-generator', name: 'QR Code Generator', description: 'Generate custom QR codes for URLs, text, and more.' },
    { id: 'password-generator', name: 'Password Generator', description: 'Create secure passwords and check password strength.' },
    { id: 'uuid-generator', name: 'UUID Generator', description: 'Generate unique identifiers (UUIDs) instantly.' },
    { id: 'lorem-ipsum-generator', name: 'Lorem Ipsum Generator', description: 'Generate placeholder text for designs and mockups.' },
    { id: 'timestamp-converter', name: 'Timestamp Converter', description: 'Convert Unix timestamps to dates and vice versa.' },
    { id: 'diff-checker', name: 'Diff Checker', description: 'Compare text files and highlight differences.' },
    { id: 'html-encoder', name: 'HTML Encoder/Decoder', description: 'Encode/decode HTML entities for security and display.' },
    { id: 'json-validator', name: 'JSON Validator', description: 'Validate, format, and minify JSON data instantly.' },
    { id: 'image-compressor', name: 'Image Compressor', description: 'Compress images to reduce file size and improve performance.' },
    { id: 'minifier', name: 'Minifier', description: 'Minify JavaScript, CSS, and HTML for production.' },
    { id: 'xml-formatter', name: 'XML Formatter', description: 'Format, validate, and convert XML documents.' },
    { id: 'yaml-tools', name: 'YAML Tools', description: 'Convert YAML ↔ JSON and validate YAML files.' },
    { id: 'sketch-board', name: 'Sketch Board', description: 'Real-time collaborative whiteboard for diagrams and ideas.' },
    { id: 'api-playground', name: 'API Playground', description: 'Professional REST API testing tool. Test APIs with code generation.' },
    { id: 'cron-job-generator', name: 'Cron Job Generator', description: 'Visual schedule builder for cron expressions with natural language.' },
    { id: 'og-image-generator', name: 'OG Image Generator', description: 'Design and preview Open Graph social sharing cards.' },
    { id: 'http-headers-analyzer', name: 'HTTP Headers Analyzer', description: 'Analyze website security headers and get a security grade.' },
    { id: 'push-notifications', name: 'Push Notifications', description: 'Add web push notifications to your site with powerful management dashboard.' },
    { id: 'woocommerce', name: 'WooCommerce', description: 'Secure store management with AI chat and full CRUD features.' },
    { id: 'mcp-tester', name: 'MCP Tool Tester', description: 'Test and debug Model Context Protocol servers in a live sandbox.' }
];

class MediaController {

    /**
     * Start all jobs immediately to burn a single valid token
     */
    async generateAllMedia(req, res) {
        const { token, cookies } = req.body;
        const results = [];

        for (const tool of TOOLS_LIST) {
            try {
                // 1. Initiate on Higgsfield
                const jobId = await HiggsfieldService.initiateGeneration(tool.name, tool.description, { token, cookies });

                // 2. Save Tracking record
                await ToolMediaJob.create({
                    toolId: tool.id,
                    jobId: jobId,
                    status: 'PENDING',
                    token,
                    cookies
                });

                results.push({ tool: tool.id, jobId, status: 'INITIATED' });
            } catch (error) {
                results.push({ tool: tool.id, status: 'FAILED', error: error.message });
            }
        }

        return res.json({ message: 'All generations initiated', results });
    }

    /**
     * Get status of all active/recent jobs
     */
    async getActiveJobs(req, res) {
        const jobs = await ToolMediaJob.find().sort({ createdAt: -1 }).limit(20);
        return res.json(jobs);
    }

    /**
     * Public endpoint for the frontend to get tool data with custom thumbnails
     */
    async getPublicTools(req, res) {
        try {
            const completedJobs = await ToolMediaJob.find({ status: 'COMPLETED' });

            const toolsWithImages = TOOLS_LIST.map(tool => {
                const job = completedJobs.find(j => j.toolId === tool.id);
                let imageUrl = job ? job.imageUrl : null;

                // Normalize imageUrl: if it's absolute but points to localhost, make it relative
                if (imageUrl && imageUrl.includes('localhost:4000')) {
                    imageUrl = imageUrl.split('localhost:4000')[1];
                }

                // If imageUrl is a local path (starts with /), prepend the dynamic server URL
                if (imageUrl && imageUrl.startsWith('/')) {
                    const protocol = req.protocol === 'http' && req.get('x-forwarded-proto') ? req.get('x-forwarded-proto') : req.protocol;
                    const host = req.get('host');
                    const serverUrl = process.env.SERVER_URL || `${protocol}://${host}`;
                    imageUrl = `${serverUrl}${imageUrl}`;
                }

                return {
                    ...tool,
                    imageUrl
                };
            });

            return res.json(toolsWithImages);
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }

    /**
     * Manually trigger a sync for all pending jobs
     */
    async syncJobsStatus(req, res) {
        const { token: overrideToken, cookies: overrideCookies } = req.body;
        const pendingJobs = await ToolMediaJob.find({ status: 'PENDING' });
        console.log(`Starting sync for ${pendingJobs.length} jobs. Override token provided: ${!!overrideToken}`);
        const results = [];

        for (const job of pendingJobs) {
            try {
                const tokenToUse = overrideToken || job.token;
                const { status, url } = await HiggsfieldService.checkJobStatus(job.jobId, {
                    token: tokenToUse,
                    cookies: overrideCookies || job.cookies
                });

                if (status === 'COMPLETED' || status === 'SUCCEEDED' || url) {
                    // Download image to local storage
                    const localPath = await this.downloadImage(url, job.toolId);

                    job.status = 'COMPLETED';
                    job.imageUrl = localPath;
                    await job.save();

                    // Create/Update Blog Post
                    const tool = TOOLS_LIST.find(t => t.id === job.toolId);
                    if (tool) {
                        const protocol = req.protocol === 'http' && req.get('x-forwarded-proto') ? req.get('x-forwarded-proto') : req.protocol;
                        const host = req.get('host');
                        const serverUrl = process.env.SERVER_URL || `${protocol}://${host}`;
                        await this.createToolBlogPost(tool, `${serverUrl}${localPath}`);
                    }

                    results.push({ tool: job.toolId, status: 'COMPLETED', url: localPath });
                } else if (status === 'FAILED' || status === 'ERROR') {
                    job.status = 'FAILED';
                    job.error = 'Higgsfield reported failure';
                    await job.save();
                    results.push({ tool: job.toolId, status: 'FAILED' });
                } else {
                    results.push({ tool: job.toolId, status });
                }
            } catch (error) {
                console.error(`Sync error for ${job.toolId}:`, error.message);
                results.push({ tool: job.toolId, status: 'ERROR', error: error.message });
            }
        }

        res.json({ success: true, results });
    }

    /**
     * One-time migration of existing external images to local storage
     */
    async migrateExistingImages(req, res) {
        try {
            // Find jobs with external URLs OR jobs with stale localhost URLs
            const jobsToFix = await ToolMediaJob.find({
                $or: [
                    { imageUrl: { $regex: /^http/i } },
                    { imageUrl: { $regex: /localhost:4000/i } }
                ]
            });

            console.log(`Starting migration/healing for ${jobsToFix.length} images...`);
            const results = [];

            for (const job of jobsToFix) {
                try {
                    let localPath = job.imageUrl;

                    // If it's a truly external URL, download it
                    if (job.imageUrl.startsWith('http') && !job.imageUrl.includes('localhost:4000')) {
                        console.log(`Downloading external image for ${job.toolId}...`);
                        localPath = await this.downloadImage(job.imageUrl, job.toolId);
                    } else if (job.imageUrl.includes('localhost:4000')) {
                        // Just strip the localhost part to make it relative
                        localPath = job.imageUrl.split('localhost:4000')[1];
                        console.log(`Self-healing localhost URL for ${job.toolId} -> ${localPath}`);
                    }

                    job.imageUrl = localPath;
                    job.status = 'COMPLETED'; // Ensure status is set to completed
                    await job.save();

                    // Update Blog Post too
                    const tool = TOOLS_LIST.find(t => t.id === job.toolId);
                    if (tool) {
                        const protocol = req.protocol === 'http' && req.get('x-forwarded-proto') ? req.get('x-forwarded-proto') : req.protocol;
                        const host = req.get('host');
                        const serverUrl = process.env.SERVER_URL || `${protocol}://${host}`;
                        await this.createToolBlogPost(tool, `${serverUrl}${localPath}`);
                    }

                    results.push({ toolId: job.toolId, success: true, localPath });
                } catch (error) {
                    console.error(`Migration failed for ${job.toolId}:`, error.message);
                    results.push({ toolId: job.toolId, success: false, error: error.message });
                }
            }

            res.json({ success: true, migratedCount: results.filter(r => r.success).length, results });
        } catch (error) {
            console.error('Migration endpoint failed:', error);
            res.status(500).json({ error: 'Migration failed', message: error.message });
        }
    }

    async generateSingleToolMedia(req, res) {
        const { toolId } = req.params;
        const { token, cookies } = req.body;
        const tool = TOOLS_LIST.find(t => t.id === toolId);

        if (!tool) return res.status(404).json({ error: 'Tool not found' });

        try {
            const jobId = await HiggsfieldService.initiateGeneration(tool.name, tool.description, { token, cookies });
            await ToolMediaJob.create({ toolId, jobId, status: 'PENDING', token, cookies });
            return res.json({ message: 'Generation initiated', jobId });
        } catch (error) {
            console.error(`Generation Initiation Error [${toolId}]:`, error.response?.data || error.message);
            return res.status(500).json({ error: error.message, details: error.response?.data });
        }
    }

    async touchHiggsfieldSession(req, res) {
        const { sessionId, cookies } = req.body;
        if (!sessionId) return res.status(400).json({ error: 'Session ID is required' });

        try {
            const data = await HiggsfieldService.touchSession(sessionId, { cookies });
            return res.json({ message: 'Session touched successfully', data });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }

    async createToolBlogPost(tool, imageUrl) {
        const slug = `how-to-use-${tool.id}-pro-guide`;
        const content = `
            <div class="prose dark:prose-invert max-w-none">
                <img src="${imageUrl}" alt="${tool.name}" class="w-full h-[400px] object-cover rounded-2xl shadow-xl mb-12" />
                <h2 class="text-3xl font-bold mt-12 mb-6">Mastering ${tool.name}</h2>
                <p>The ${tool.name} is a powerful addition to your workflow. Use it to ${tool.description.toLowerCase()}.</p>
            </div>
        `;

        const existing = await BlogPost.findOne({ slug });
        if (existing) {
            existing.mainImage = imageUrl;
            existing.content = content; // Refresh content to update internal image links
            return await existing.save();
        }

        const newPost = new BlogPost({
            title: `Mastering the ${tool.name}: A Complete Developer's Guide`,
            slug: slug,
            mainImage: imageUrl,
            excerpt: `Learn how to leverage our professional ${tool.name} to accelerate your development workflow.`,
            content: content,
            sourceDomain: 'webutilspro.com',
            originalUrl: `https://webutilspro.com/tools/${tool.id}`,
            tags: ['Tools', 'Development', tool.name.split(' ')[0]],
            isAIRevised: true
        });

        return await newPost.save();
    }

    /**
     * Download an image and save it locally
     */
    async downloadImage(url, toolId) {
        try {
            const fileName = `tool-${toolId}-${Date.now()}.png`;
            const uploadDir = path.join(__dirname, '../../public/uploads/tools');
            const filePath = path.join(uploadDir, fileName);
            const relativePath = `/uploads/tools/${fileName}`;

            // Ensure directory exists again just in case
            if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
            }

            const response = await axios({
                url,
                method: 'GET',
                responseType: 'stream'
            });

            return new Promise((resolve, reject) => {
                const writer = fs.createWriteStream(filePath);
                response.data.pipe(writer);
                writer.on('finish', () => resolve(relativePath));
                writer.on('error', (err) => {
                    console.error(`Write error for ${toolId}:`, err);
                    reject(err);
                });
            });
        } catch (error) {
            console.error(`Failed to download image for ${toolId}:`, error.message);
            throw error;
        }
    }
}

module.exports = new MediaController();
