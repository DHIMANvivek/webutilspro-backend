const fs = require('fs');
const path = require('path');
const axios = require('axios');
const HiggsfieldService = require('../services/higgsfield.service');
const BlogPost = require('../models/BlogPost');
const ToolMediaJob = require('../models/ToolMediaJob');
const ToolBlogGeneratorService = require('../services/tool-blog.service');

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
    { id: 'mcp-tester', name: 'MCP Tool Tester', description: 'Test and debug Model Context Protocol servers in a live sandbox.' },
    { id: 'schema-forge', name: 'Schema-Forge', description: 'Transform raw JSON into production-ready software components instantly.' },
    { id: 'iso-architect', name: 'ISO-Architect', description: 'Design stunning 3D isometric architecture diagrams with animated data flows.' }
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
     * Start all video jobs immediately
     */
    async generateAllVideos(req, res) {
        const { token, cookies } = req.body;
        const results = [];

        for (const tool of TOOLS_LIST) {
            try {
                // Find existing thumbnail to use as start image
                const imageJob = await ToolMediaJob.findOne({ toolId: tool.id, type: 'IMAGE', status: 'COMPLETED' });
                const startImageUrl = imageJob ? imageJob.imageUrl : null;

                // 1. Initiate on Higgsfield
                const jobId = await HiggsfieldService.initiateVideoGeneration(tool, startImageUrl, { token, cookies });

                // 2. Save Tracking record
                await ToolMediaJob.create({
                    toolId: tool.id,
                    jobId: jobId,
                    status: 'PENDING',
                    type: 'VIDEO',
                    token,
                    cookies
                });

                results.push({ tool: tool.id, jobId, status: 'INITIATED' });
            } catch (error) {
                results.push({ tool: tool.id, status: 'FAILED', error: error.message });
            }
        }

        return res.json({ message: 'All video generations initiated', results });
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
                const imageJob = completedJobs.find(j => j.toolId === tool.id && j.type === 'IMAGE');
                const videoJob = completedJobs.find(j => j.toolId === tool.id && j.type === 'VIDEO');

                return {
                    ...tool,
                    imageUrl: imageJob ? imageJob.imageUrl : null,
                    videoUrl: videoJob ? videoJob.videoUrl : null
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
                    job.status = 'COMPLETED';
                    if (job.type === 'VIDEO') {
                        job.videoUrl = url;
                    } else {
                        job.imageUrl = url;
                    }
                    await job.save();

                    // For images, we update the blog post. For videos, we just save the URL for now.
                    if (job.type === 'IMAGE') {
                        const tool = TOOLS_LIST.find(t => t.id === job.toolId);
                        if (tool) {
                            await this.createToolBlogPost(tool, url);
                        }
                    }

                    results.push({ tool: job.toolId, type: job.type, status: 'COMPLETED', url });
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
     * Sync status for a specific tool
     */
    async syncSpecificTool(req, res) {
        const { toolId } = req.params;
        const { token: overrideToken, cookies: overrideCookies } = req.body;

        const job = await ToolMediaJob.findOne({ toolId, status: 'PENDING' }).sort({ createdAt: -1 });
        if (!job) return res.status(404).json({ error: 'No pending job found for this tool' });

        try {
            const tokenToUse = overrideToken || job.token;
            const { status, url } = await HiggsfieldService.checkJobStatus(job.jobId, {
                token: tokenToUse,
                cookies: overrideCookies || job.cookies
            });

            if (status === 'COMPLETED' || status === 'SUCCEEDED' || url) {
                job.status = 'COMPLETED';
                if (job.type === 'VIDEO') {
                    job.videoUrl = url;
                } else {
                    job.imageUrl = url;
                }
                await job.save();

                if (job.type === 'IMAGE') {
                    const tool = TOOLS_LIST.find(t => t.id === job.toolId);
                    if (tool) {
                        await this.createToolBlogPost(tool, url);
                    }
                }

                return res.json({ success: true, tool: job.toolId, type: job.type, status: 'COMPLETED', url });
            } else if (status === 'FAILED' || status === 'ERROR') {
                job.status = 'FAILED';
                job.error = 'Higgsfield reported failure';
                await job.save();
                return res.json({ success: true, tool: job.toolId, status: 'FAILED' });
            } else {
                return res.json({ success: true, tool: job.toolId, status });
            }
        } catch (error) {
            console.error(`Sync error for ${toolId}:`, error.message);
            return res.status(500).json({ error: error.message });
        }
    }

    /**
     * One-time migration of existing external images to local storage
     */
    async migrateExistingImages(req, res) {
        const { token: overrideToken, cookies: overrideCookies } = req.body;

        try {
            // Find jobs that have local paths or are completed but maybe missing the actual CDN link
            const completedJobs = await ToolMediaJob.find({ status: 'COMPLETED' });

            console.log(`Starting CDN restoration for ${completedJobs.length} images...`);
            const results = [];

            for (const job of completedJobs) {
                try {
                    const tokenToUse = overrideToken || job.token;
                    const { status, url } = await HiggsfieldService.checkJobStatus(job.jobId, {
                        token: tokenToUse,
                        cookies: overrideCookies || job.cookies
                    });

                    if (url) {
                        job.imageUrl = url;
                        await job.save();

                        // Update Blog Post too
                        const tool = TOOLS_LIST.find(t => t.id === job.toolId);
                        if (tool) {
                            await this.createToolBlogPost(tool, url);
                        }
                        results.push({ toolId: job.toolId, success: true, url });
                    } else {
                        results.push({ toolId: job.toolId, success: false, error: 'Could not fetch CDN URL' });
                    }
                } catch (error) {
                    console.error(`Restoration failed for ${job.toolId}:`, error.message);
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

    async generateSingleToolVideo(req, res) {
        const { toolId } = req.params;
        const { token, cookies } = req.body;
        const tool = TOOLS_LIST.find(t => t.id === toolId);

        if (!tool) return res.status(404).json({ error: 'Tool not found' });

        try {
            // Find existing thumbnail to use as start image
            const imageJob = await ToolMediaJob.findOne({ toolId: tool.id, type: 'IMAGE', status: 'COMPLETED' });
            const startImageUrl = imageJob ? imageJob.imageUrl : null;

            const jobId = await HiggsfieldService.initiateVideoGeneration(tool, startImageUrl, { token, cookies });

            await ToolMediaJob.create({
                toolId,
                jobId,
                status: 'PENDING',
                type: 'VIDEO',
                token,
                cookies
            });

            return res.json({ message: 'Video generation initiated', jobId });
        } catch (error) {
            console.error(`Video Generation Initiation Error [${toolId}]:`, error.response?.data || error.message);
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

    async getWalletBalance(req, res) {
        const { token, cookies } = req.body;
        try {
            const balance = await HiggsfieldService.getWalletBalance({ token, cookies });
            return res.json(balance);
        } catch (error) {
            console.error('Wallet Fetch Error:', error.response?.data || error.message);
            return res.status(500).json({ error: error.message, details: error.response?.data });
        }
    }

    async updateWalletBalance(req, res) {
        const { token, cookies, payload } = req.body;
        try {
            const result = await HiggsfieldService.experimentalUpdateWallet(payload, { token, cookies });
            return res.json({ message: 'Experiment complete', result });
        } catch (error) {
            console.error('Wallet Post Error:', error.response?.data || error.message);
            // We return the error as data so the frontend can see the Higgsfield response (e.g. 405 Method Not Allowed)
            return res.status(error.response?.status || 500).json({
                error: error.message,
                details: error.response?.data,
                status: error.response?.status
            });
        }
    }

    async createToolBlogPost(tool, imageUrl, force = false) {
        const slug = `how-to-use-${tool.id}-pro-guide`;

        // Check if high-quality post already exists
        const existing = await BlogPost.findOne({ slug });
        if (existing && !force) {
            // Already exists and not forced, just update image if changed
            if (existing.mainImage !== imageUrl) {
                existing.mainImage = imageUrl;
                await existing.save();
            }
            return existing;
        }

        try {
            // Generate professional long-form content
            const { title, content, excerpt } = await ToolBlogGeneratorService.generateLongFormBlog(tool, imageUrl);

            if (existing) {
                existing.title = title;
                existing.content = content;
                existing.excerpt = excerpt;
                existing.mainImage = imageUrl;
                existing.isAIRevised = true;
                return await existing.save();
            }

            const newPost = new BlogPost({
                title,
                slug,
                mainImage: imageUrl,
                excerpt,
                content,
                sourceDomain: 'webutilspro.com',
                originalUrl: `https://webutilspro.com/tools/${tool.id}`, // Anchor for AdSense
                tags: ['Pro Tools', 'Developer Guide', tool.name.split(' ')[0]],
                isAIRevised: true
            });

            return await newPost.save();
        } catch (error) {
            console.error(`[MediaController] Blog generation failed for ${tool.id}:`, error.message);
            // Fallback to minimal post if AI fails
            if (!existing) {
                const fallbackPost = new BlogPost({
                    title: `Mastering the ${tool.name}`,
                    slug,
                    mainImage: imageUrl,
                    excerpt: `A professional guide to using ${tool.name} for development.`,
                    content: `<div class="prose dark:prose-invert"><p>Professional guide for ${tool.name} is being prepared. Check back soon for the full developer's guide.</p></div>`,
                    sourceDomain: 'webutilspro.com',
                    originalUrl: `https://webutilspro.com/tools/${tool.id}`,
                    tags: ['Tools'],
                    isAIRevised: false
                });
                return await fallbackPost.save();
            }
            return existing;
        }
    }

    /**
     * Route handler to manually regenerate a tool blog post
     */
    async regenerateToolBlog(req, res) {
        const { toolId } = req.params;
        const tool = TOOLS_LIST.find(t => t.id === toolId);

        if (!tool) return res.status(404).json({ error: 'Tool not found' });

        try {
            // Find an image for this tool
            const job = await ToolMediaJob.findOne({ toolId, status: 'COMPLETED', type: 'IMAGE' }).sort({ createdAt: -1 });
            const imageUrl = job ? job.imageUrl : 'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?auto=format&fit=crop&q=80&w=1000';

            const post = await this.createToolBlogPost(tool, imageUrl, true);
            return res.json({ success: true, post });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }

}

module.exports = new MediaController();
