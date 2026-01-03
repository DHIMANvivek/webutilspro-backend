const axios = require('axios');
const dns = require('dns');
const BlogPost = require('../models/BlogPost');

class ToolBlogGeneratorService {
    constructor() {
        this.apiKey = process.env.HUGGINGFACE_API_KEY;
        this.baseUrl = 'https://router.huggingface.co/v1';
        this.model = 'Qwen/Qwen2.5-72B-Instruct'; // Verified working model on the router

        // Custom resolver for VPS DNS issues
        this.resolver = new dns.Resolver();
        this.resolver.setServers(['8.8.8.8', '1.1.1.1']);
    }

    /**
     * Generate a long-form, 1000+ word blog post for a specific tool
     */
    async generateLongFormBlog(tool, imageUrl) {
        console.log(`[ToolBlogGenerator] Generating long-form blog for: ${tool.name}`);

        try {
            // We use section-based generation to ensure high quality and token budget management
            const sectionPrompts = [
                {
                    name: "Introduction & Context",
                    prompt: "Write a 300-word deep-dive introduction about the historical problem and modern necessity of this tool. Explain how it fits into a professional developer's stack. Use an engaging, high-authority tone. Start with a bold hook."
                },
                {
                    name: "Technical Deep Dive & Interior Logic",
                    prompt: `Analyze the tool: "${tool.name}" (${tool.description}). Write a 350-word technical explanation of how it works "under the hood". Discuss data integrity, security (if applicable), and efficiency gains. Use bullet points for key technical features.`
                },
                {
                    name: "Professional Workflow Implementation",
                    prompt: `Provide a 300-word step-by-step tutorial on integrating this tool into a daily workflow. Include a "Pro Tip" section for advanced users. Format as a numbered list with detailed sub-explanations.`
                },
                {
                    name: "Developer FAQ",
                    prompt: "Generate 7 comprehensive, high-value FAQs about this tool. Every answer must be at least 60 words and provide technical depth or workflow advice."
                },
                {
                    name: "Strategic Conclusion",
                    prompt: "Write a 200-word closing summary that reinforces the value of using WebUtilsPro tools for career growth and project quality. Include a strong final call to action."
                }
            ];

            const sections = [];
            for (const section of sectionPrompts) {
                const content = await this.generateSection(tool, section.name, section.prompt);
                sections.push({ name: section.name, content });
            }

            // Construct full HTML
            const fullContent = `
                <div class="prose dark:prose-invert max-w-none">
                    <img src="${imageUrl}" alt="${tool.name}" class="w-full h-[500px] object-cover rounded-[3rem] shadow-2xl mb-20 border-8 border-white dark:border-white/5" />
                    
                    <div class="mb-16">
                        ${this.formatAsHtml(sections[0].content)}
                    </div>

                    <div class="my-16 bg-slate-50 dark:bg-slate-900/40 p-12 rounded-[3.5rem] border border-slate-100 dark:border-slate-800 shadow-inner">
                        <h2 class="text-4xl font-black mb-8 tracking-tight">${sections[1].name}</h2>
                        ${this.formatAsHtml(sections[1].content)}
                    </div>

                    <div class="my-16">
                        <h2 class="text-4xl font-black mb-8 tracking-tight">${sections[2].name}</h2>
                        ${this.formatAsHtml(sections[2].content)}
                    </div>

                    <div class="my-20 p-12 rounded-[3.5rem] bg-indigo-50/30 dark:bg-indigo-900/10 border border-indigo-100/50 dark:border-indigo-900/20">
                        <h2 class="text-4xl font-black mb-10 tracking-tight text-indigo-900 dark:text-indigo-400">Expert Q&A (FAQs)</h2>
                        ${this.formatAsHtml(sections[3].content)}
                    </div>

                    <div class="mt-20 border-t border-slate-100 dark:border-slate-800 pt-16 italic text-xl text-slate-600 dark:text-slate-400 leading-relaxed font-serif">
                        ${this.formatAsHtml(sections[4].content)}
                    </div>

                    <div class="mt-28 p-12 md:p-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-slate-900 via-indigo-950 to-slate-900 rounded-[3rem] text-center text-white shadow-[0_35px_60px_-15px_rgba(0,0,0,0.5)] border border-white/5 relative overflow-hidden group">
                        <div class="absolute inset-0 bg-grid-white/[0.02] bg-[size:20px_20px]"></div>
                        <div class="relative z-10">
                            <h3 class="text-4xl md:text-5xl font-black mb-6 tracking-tight leading-none text-white ring-white">
                                Revolutionize Your <span class="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">Workflow</span> Today
                            </h3>
                            <p class="mb-14 text-slate-400 text-xl max-w-2xl mx-auto leading-relaxed">
                                Stop wasting hours on manual tasks. Use our professional tools to ship higher quality code, faster and more securely.
                            </p>
                            <a href="https://webutilspro.com/tools/${tool.id}" class="inline-flex items-center gap-3 px-12 py-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xl font-black rounded-2xl hover:shadow-[0_0_40px_rgba(37,99,235,0.4)] hover:scale-105 transition-all duration-300 active:scale-95 border border-white/10 group">
                                Open ${tool.name} Pro
                                <svg class="w-6 h-6 transform group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M13 7l5 5m0 0l-5 5m5-5H6"></path></svg>
                            </a>
                        </div>
                    </div>
                </div>
            `;

            return {
                title: `Ultimate Guide to ${tool.name}: Boosting Developer Productivity with WebUtilsPro`,
                content: fullContent,
                excerpt: `Master the art of ${tool.name.toLowerCase()} with our professional, in-depth guide. Designed for modern software engineers looking to optimize their technical workflow.`
            };

        } catch (error) {
            console.error(`[ToolBlogGenerator] Final generation failed:`, error.message);
            throw error;
        }
    }

    async generateSection(tool, sectionName, specificPrompt) {
        console.log(`[ToolBlogGenerator] Querying Qwen-72B for: ${sectionName}`);

        const systemPrompt = `You are a world-class technical journalist and lead software architect at WebUtilsPro.com. 
        Your writing style is sophisticated, technical, and extremely helpful. 
        Format your response directly with HTML tags like <p>, <ul>, <li>, and <strong>. 
        Do NOT use Markdown. Do NOT include <html> or <body> tags. 
        The target audience is Senior Software Engineers. 
        Avoid generic AI filler words like "In conclusion" or "Let's dive in". 
        Be direct, technical, and authoritative.`;

        const userPrompt = `Tool: ${tool.name}\nContext: ${tool.description}\n\nTask: ${specificPrompt}`;

        let retries = 3;
        while (retries > 0) {
            try {
                // Pre-resolve hostname to bypass system DNS issues (ENOTFOUND)
                let targetUrl = `${this.baseUrl}/chat/completions`;
                const hostname = 'router.huggingface.co';

                try {
                    const addresses = await new Promise((resolve, reject) => {
                        this.resolver.resolve4(hostname, (err, addr) => err ? reject(err) : resolve(addr));
                    });
                    if (addresses && addresses.length > 0) {
                        // We use the IP but keep the Host header for SSL/Routing
                        targetUrl = targetUrl.replace(hostname, addresses[0]);
                    }
                } catch (dnsErr) {
                    console.warn(`[ToolBlogGenerator] Custom DNS resolution failed for ${hostname}:`, dnsErr.message);
                }

                const response = await axios.post(targetUrl, {
                    model: this.model,
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userPrompt }
                    ],
                    max_tokens: 1500, // Ample room for 300-400 words per section
                    temperature: 0.8
                }, {
                    headers: {
                        'Authorization': `Bearer ${this.apiKey}`,
                        'Content-Type': 'application/json',
                        'Host': hostname // Crucial when calling via IP
                    },
                    timeout: 120000 // 120s timeout for long generations
                });

                const text = response.data?.choices?.[0]?.message?.content;
                if (!text) throw new Error("Empty response from Qwen Router");

                return text.trim();
            } catch (error) {
                const errorMsg = error.response?.data?.error?.message || error.message;
                console.warn(`[ToolBlogGenerator] Qwen attempt failed for ${sectionName}:`, errorMsg);

                // Retry if it's a network error (ENOTFOUND, ETIMEDOUT) or 429/5xx
                const isNetworkError = !error.response;
                const isRetryableStatus = error.response?.status === 429 || error.response?.status >= 500;

                if ((isNetworkError || isRetryableStatus) && retries > 1) {
                    const delay = isNetworkError ? 5000 : 25000;
                    console.log(`[ToolBlogGenerator] ${isNetworkError ? 'Network issue' : 'Capacity issues'}... waiting ${delay / 1000}s. Retries left: ${retries - 1}`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                    retries--;
                    continue;
                }
                break;
            }
        }

        return `<p>Technical documentation for ${tool.name} is currently under synchronization. 
                Our AI architects are refining this section to ensure the highest quality insights. 
                Please revisit shortly for the complete technical breakdown.</p>`;
    }

    formatAsHtml(text) {
        if (!text) return '';
        // If it starts with < then we assume AI mostly followed HTML instructions
        if (text.trim().startsWith('<')) {
            return text;
        }

        // Fallback for plain text just in case
        return text
            .split('\n\n')
            .map(para => `<p class="mb-6 leading-relaxed text-lg text-slate-700 dark:text-slate-300">${para.trim()}</p>`)
            .join('');
    }
}

module.exports = new ToolBlogGeneratorService();
