const axios = require('axios');

class HiggsfieldService {
    constructor() {
        this.baseUrl = 'https://fnf.higgsfield.ai';
        this.clerkUrl = 'https://clerk.higgsfield.ai/v1';
    }

    /**
     * Touch the session to keep it alive or refresh it
     */
    async touchSession(sessionId, options = {}) {
        const cookies = (options.cookies || process.env.HIGGSFIELD_COOKIES || '').trim();
        try {
            const url = `${this.clerkUrl}/client/sessions/${sessionId}/touch?__clerk_api_version=2025-11-10&_clerk_js_version=5.117.0`;

            const params = new URLSearchParams();
            params.append('active_organization_id', '');

            const response = await axios.post(url, params.toString(), {
                headers: {
                    'Origin': 'https://higgsfield.ai',
                    'Referer': 'https://higgsfield.ai/',
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Cookie': cookies
                }
            });
            return response.data;
        } catch (error) {
            console.error(`Clerk Session Touch Error [${sessionId}]:`, error.message);
            return null;
        }
    }

    /**
     * Initiate a video generation job.
     */
    async initiateVideoGeneration(tool, startImageUrl, options = {}) {
        const token = (options.token || process.env.HIGGSFIELD_TOKEN || '').replace(/^Bearer\s+/i, '').trim();
        const cookies = (options.cookies || process.env.HIGGSFIELD_COOKIES || '').trim();

        if (!token) throw new Error('Higgsfield Bearer token is missing');

        // Explainer prompt based on tool details
        const prompt = `A 10-second cinematic, professional explainer video for the "${tool.name}" developer tool. 
        Focus strictly on showing the core feature: ${tool.description.toLowerCase()}. 
        The video should feature a high-end, futuristic coding environment with fluid UI transitions, neon-accented syntax highlighting, and smooth motion graphics. 
        Display a clear demonstration of ${tool.name} in action, optimizing a developer's workflow. 
        IMPORTANT: Include a subtle, elegant "webutilspro.com" watermark at the bottom center of the video throughout the entire duration. 
        Narrate the benefit of using this tool for modern software development.`;

        // Extract ID from URL if possible (Higgsfield often expects the asset ID)
        let assetId = null;
        if (startImageUrl) {
            const parts = startImageUrl.split('/');
            const filename = parts[parts.length - 1];
            assetId = filename.split('.')[0];
        }

        const payload = {
            params: {
                seed: Math.floor(Math.random() * 1000000),
                duration: 10,
                batch_size: 1,
                prompt: prompt,
                sound: true,
                medias: startImageUrl ? [
                    {
                        role: "start_image",
                        data: {
                            id: assetId,
                            url: startImageUrl,
                            type: "media_input"
                        }
                    }
                ] : [],
                slow_motion: false,
                presets: [],
                aspect_ratio: "16:9",
                height: 1080,
                width: 1920
            }
        };

        const response = await axios.post(`${this.baseUrl}/jobs/v2/cinematic_studio_video`, payload, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': '*/*',
                'Origin': 'https://higgsfield.ai',
                'Cookie': cookies || ''
            }
        });

        // Refined extraction: The root 'id' is often a project ID that repeats. 
        // We need the specific job ID from the nested structure if available.
        let jobId = null;
        if (response.data.job_sets?.[0]?.jobs?.[0]?.id) {
            jobId = response.data.job_sets[0].jobs[0].id;
        } else {
            jobId = response.data.id || response.data.job_id || (response.data.data && response.data.data.id);
        }

        if (!jobId) {
            console.error('Failed to extract jobId from video response:', response.data);
            throw new Error('Failed to get video job ID from Higgsfield');
        }

        return jobId;
    }

    /**
     * Just trigger the generation and return the job ID.
     * Use this for batch operations.
     */
    async initiateGeneration(toolName, toolDescription, options = {}) {
        const token = (options.token || process.env.HIGGSFIELD_TOKEN || '').replace(/^Bearer\s+/i, '').trim();
        const cookies = (options.cookies || process.env.HIGGSFIELD_COOKIES || '').trim();

        if (!token) throw new Error('Higgsfield Bearer token is missing');

        const prompt = `Premium 3D marketing thumbnail for a developer tool called "${toolName}" on webutilspro.com. The image should feature a clean, high-tech interface with the text "webutilspro.com" subtly integrated. Modern glassmorphism, vibrant accent colors, 8k resolution, cinematic studio lighting, professional software aesthetic.`;

        const payload = {
            params: {
                prompt: prompt,
                input_images: [],
                width: 1024,
                height: 1024,
                batch_size: 1,
                aspect_ratio: "1:1",
                resolution: "1k",
                is_storyboard: false,
                is_zoom_control: false,
                use_unlim: false
            },
            use_unlim: false
        };

        const response = await axios.post(`${this.baseUrl}/jobs/nano-banana-2`, payload, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': '*/*',
                'Origin': 'https://higgsfield.ai',
                'Cookie': cookies || ''
            }
        });

        // Refined extraction: The root 'id' is often a project ID that repeats. 
        // We need the specific job ID from the nested structure.
        let jobId = null;
        if (response.data.job_sets?.[0]?.jobs?.[0]?.id) {
            jobId = response.data.job_sets[0].jobs[0].id;
        } else {
            jobId = response.data.id || response.data.job_id || (response.data.data && response.data.data.id);
        }

        if (!jobId) {
            console.error('Failed to extract jobId from response:', response.data);
            throw new Error('Failed to get job ID from Higgsfield');
        }

        return jobId;
    }

    /**
     * Check status once.
     */
    async checkJobStatus(jobId, options = {}) {
        const token = (options.token || process.env.HIGGSFIELD_TOKEN || '').replace(/^Bearer\s+/i, '').trim();
        const cookies = (options.cookies || process.env.HIGGSFIELD_COOKIES || '').trim();

        try {
            // Updated to use the detailed assets endpoint provided by the user
            // Fallback to /jobs/:id if assets check fails or is inconclusive
            let response;
            try {
                response = await axios.get(`${this.baseUrl}/assets/${jobId}/detail`, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Cookie': cookies || '',
                        'Accept': 'application/json'
                    }
                });
            } catch (e) {
                // Secondary check using the /jobs endpoint seen in user logs
                response = await axios.get(`${this.baseUrl}/jobs/${jobId}`, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Cookie': cookies || '',
                        'Accept': 'application/json'
                    }
                });
            }

            const data = response.data;
            const status = (data.status || 'PENDING').toUpperCase();

            // Extract the high-res URL from the new structure: results.raw.url
            let url = null;
            if (data.results && data.results.raw && data.results.raw.url) {
                url = data.results.raw.url;
            } else if (data.url) {
                url = data.url;
            } else if (data.output?.[0]?.url) { // Common in /jobs endpoint
                url = data.output[0].url;
            }

            return { status, url, data };
        } catch (error) {
            if (error.response?.status === 404) return { status: 'PROPAGATING' };
            console.error(`Higgsfield Status Check Error [${jobId}]:`, error.message);
            throw error;
        }
    }

    /**
     * Legacy method for single-tool generation with internal polling.
     */
    async generateImage(toolName, toolDescription, options = {}) {
        const jobId = await this.initiateGeneration(toolName, toolDescription, options);
        return await this.pollForResult(jobId, options.token, options.cookies);
    }

    async pollForResult(jobId, token, cookies, maxRetries = 25) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        for (let i = 0; i < maxRetries; i++) {
            const { status, url } = await this.checkJobStatus(jobId, { token, cookies });
            if (status === 'COMPLETED' || status === 'SUCCEEDED' || url) return url;
            if (status === 'FAILED' || status === 'ERROR') throw new Error(`Job failed: ${status}`);
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
        throw new Error(`Timed out for job ${jobId}`);
    }

    /**
     * Fetch current wallet balance
     */
    async getWalletBalance(options = {}) {
        const token = (options.token || process.env.HIGGSFIELD_TOKEN || '').replace(/^Bearer\s+/i, '').trim();
        const cookies = (options.cookies || process.env.HIGGSFIELD_COOKIES || '').trim();

        if (!token) throw new Error('Higgsfield Bearer token is missing');

        const response = await axios.get(`${this.baseUrl}/workspaces/wallet`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Cookie': cookies || '',
                'Accept': 'application/json'
            }
        });

        return response.data;
    }

    /**
     * EXPERIMENTAL: Try to POST to the wallet balance.
     * Note: This is highly likely to return 405 (Method Not Allowed) as balance
     * updates are usually not client-controllable via simple POST.
     */
    async experimentalUpdateWallet(payload, options = {}) {
        const token = (options.token || process.env.HIGGSFIELD_TOKEN || '').replace(/^Bearer\s+/i, '').trim();
        const cookies = (options.cookies || process.env.HIGGSFIELD_COOKIES || '').trim();

        if (!token) throw new Error('Higgsfield Bearer token is missing');

        const response = await axios.post(`${this.baseUrl}/workspaces/wallet`, payload, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Cookie': cookies || '',
                'Accept': 'application/json'
            }
        });

        return response.data;
    }
}

module.exports = new HiggsfieldService();
