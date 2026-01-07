const axios = require('axios');
const GitCache = require('../models/GitCache');
const gitAnalysisService = require('./git-analysis.service');

/**
 * GitHub Service
 * Handles GitHub API integration with OAuth, caching, and rate limiting
 */
class GitHubService {
    constructor() {
        this.clientId = process.env.GITHUB_CLIENT_ID;
        this.clientSecret = process.env.GITHUB_CLIENT_SECRET;
        this.callbackUrl = process.env.GITHUB_CALLBACK_URL;
        this.baseUrl = 'https://api.github.com';
    }

    /**
     * Generate OAuth authorization URL
     * @returns {string} Authorization URL
     */
    getAuthorizationUrl() {
        const scopes = 'repo,read:user,read:org';
        return `https://github.com/login/oauth/authorize?client_id=${this.clientId}&scope=${scopes}&redirect_uri=${this.callbackUrl}`;
    }

    /**
     * Exchange OAuth code for access token
     * @param {string} code - OAuth code from callback
     * @returns {Promise<Object>} Token data
     */
    async exchangeCodeForToken(code) {
        try {
            const response = await axios.post(
                'https://github.com/login/oauth/access_token',
                {
                    client_id: this.clientId,
                    client_secret: this.clientSecret,
                    code,
                    redirect_uri: this.callbackUrl
                },
                {
                    headers: { Accept: 'application/json' }
                }
            );

            if (response.data.error) {
                throw new Error(response.data.error_description || 'OAuth error');
            }

            return response.data;
        } catch (error) {
            console.error('GitHub OAuth error:', error.message);
            throw new Error('Failed to authenticate with GitHub');
        }
    }

    /**
     * Get authenticated user info
     * @param {string} accessToken - GitHub access token
     * @returns {Promise<Object>} User data
     */
    async getAuthenticatedUser(accessToken) {
        try {
            const response = await axios.get(`${this.baseUrl}/user`, {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/vnd.github.v3+json'
                }
            });

            return response.data;
        } catch (error) {
            console.error('Failed to fetch user:', error.message);
            throw new Error('Failed to fetch user data');
        }
    }

    /**
     * Get user repositories with caching
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {number} page - Page number
     * @param {number} perPage - Results per page
     * @returns {Promise<Array>} Repositories
     */
    async getRepositories(userId, accessToken, page = 1, perPage = 30) {
        const cacheKey = `repos:page:${page}:per_page:${perPage}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(`${this.baseUrl}/user/repos`, {
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        Accept: 'application/vnd.github.v3+json'
                    },
                    params: {
                        page,
                        per_page: perPage,
                        sort: 'updated',
                        direction: 'desc'
                    }
                });

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Get commits for a repository with caching
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @param {string} branch - Branch name (default: main)
     * @param {number} perPage - Results per page
     * @returns {Promise<Array>} Commits
     */
    async getCommits(userId, accessToken, owner, repo, branch = 'main', perPage = 100) {
        const cacheKey = `commits:${owner}:${repo}:${branch}:${perPage}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/repos/${owner}/${repo}/commits`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/vnd.github.v3+json'
                        },
                        params: {
                            sha: branch,
                            per_page: perPage
                        }
                    }
                );

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Get pull requests for a repository
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @param {string} state - PR state (open, closed, all)
     * @returns {Promise<Array>} Pull requests
     */
    async getPullRequests(userId, accessToken, owner, repo, state = 'all') {
        const cacheKey = `prs:${owner}:${repo}:${state}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/repos/${owner}/${repo}/pulls`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/vnd.github.v3+json'
                        },
                        params: {
                            state,
                            per_page: 100
                        }
                    }
                );

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Get branches for a repository
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @returns {Promise<Array>} Branches
     */
    async getBranches(userId, accessToken, owner, repo) {
        const cacheKey = `branches:${owner}:${repo}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/repos/${owner}/${repo}/branches`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/vnd.github.v3+json'
                        },
                        params: {
                            per_page: 100
                        }
                    }
                );

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Get details for a single commit
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @param {string} ref - Commit SHA or branch/tag name
     * @returns {Promise<Object>} Commit details
     */
    async getCommitDetails(userId, accessToken, owner, repo, ref) {
        const cacheKey = `commit_details:${owner}:${repo}:${ref}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/repos/${owner}/${repo}/commits/${ref}`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/vnd.github.v3+json'
                        }
                    }
                );

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Compare two commits
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @param {string} base - Base commit SHA or ref
     * @param {string} head - Head commit SHA or ref
     * @returns {Promise<Object>} Comparison results
     */
    async compareCommits(userId, accessToken, owner, repo, base, head) {
        const cacheKey = `compare:${owner}:${repo}:${base}:${head}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/repos/${owner}/${repo}/compare/${base}...${head}`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/vnd.github.v3+json'
                        }
                    }
                );

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Get repository details
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @returns {Promise<Object>} Repository data
     */
    async getRepository(userId, accessToken, owner, repo) {
        const cacheKey = `repo:${owner}:${repo}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/repos/${owner}/${repo}`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/vnd.github.v3+json'
                        }
                    }
                );

                return response.data;
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Analyze repository (commits, PRs, branches)
     * @param {string} userId - GitHub user ID
     * @param {string} accessToken - GitHub access token
     * @param {string} owner - Repository owner
     * @param {string} repo - Repository name
     * @param {string} branch - Branch name
     * @returns {Promise<Object>} Complete analysis
     */
    async analyzeRepository(userId, accessToken, owner, repo, branch = 'main') {
        try {
            // Fetch all data in parallel
            const [repoData, commits, prs, branches] = await Promise.all([
                this.getRepository(userId, accessToken, owner, repo),
                this.getCommits(userId, accessToken, owner, repo, branch),
                this.getPullRequests(userId, accessToken, owner, repo),
                this.getBranches(userId, accessToken, owner, repo)
            ]);

            // Analyze using git-analysis service
            const commitAnalysis = gitAnalysisService.analyzeCommits(commits);
            const prAnalysis = gitAnalysisService.analyzePullRequests(prs);
            const branchAnalysis = gitAnalysisService.analyzeBranches(branches);

            return {
                repository: {
                    name: repoData.name,
                    fullName: repoData.full_name,
                    description: repoData.description,
                    stars: repoData.stargazers_count,
                    forks: repoData.forks_count,
                    language: repoData.language,
                    createdAt: repoData.created_at,
                    updatedAt: repoData.updated_at,
                    defaultBranch: repoData.default_branch
                },
                commits: commitAnalysis,
                pullRequests: prAnalysis,
                branches: branchAnalysis,
                analyzedAt: new Date().toISOString()
            };
        } catch (error) {
            console.error('Repository analysis error:', error.message);
            throw new Error('Failed to analyze repository');
        }
    }

    /**
     * Get rate limit status
     * @param {string} accessToken - GitHub access token
     * @returns {Promise<Object>} Rate limit info
     */
    async getRateLimit(accessToken) {
        try {
            const response = await axios.get(`${this.baseUrl}/rate_limit`, {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/vnd.github.v3+json'
                }
            });

            return response.data.rate;
        } catch (error) {
            console.error('Failed to fetch rate limit:', error.message);
            return null;
        }
    }
}

module.exports = new GitHubService();
