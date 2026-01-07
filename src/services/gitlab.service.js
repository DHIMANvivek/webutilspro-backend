const axios = require('axios');
const GitCache = require('../models/GitCache');
const gitAnalysisService = require('./git-analysis.service');

/**
 * GitLab Service
 * Handles GitLab API integration with OAuth, caching, and rate limiting
 */
class GitLabService {
    constructor() {
        this.clientId = process.env.GITLAB_CLIENT_ID;
        this.clientSecret = process.env.GITLAB_CLIENT_SECRET;
        this.callbackUrl = process.env.GITLAB_CALLBACK_URL;
        this.baseUrl = 'https://gitlab.com/api/v4';
    }

    /**
     * Generate OAuth authorization URL
     * @returns {string} Authorization URL
     */
    getAuthorizationUrl() {
        const scopes = 'api read_user read_repository read_api';
        return `https://gitlab.com/oauth/authorize?client_id=${this.clientId}&redirect_uri=${this.callbackUrl}&response_type=code&scope=${scopes}`;
    }

    /**
     * Exchange OAuth code for access token
     * @param {string} code - OAuth code from callback
     * @returns {Promise<Object>} Token data
     */
    async exchangeCodeForToken(code) {
        try {
            if (!this.clientId || !this.clientSecret) {
                throw new Error('GitLab OAuth credentials (ID or Secret) are missing in environment variables');
            }

            const params = new URLSearchParams();
            params.append('client_id', this.clientId);
            params.append('client_secret', this.clientSecret);
            params.append('code', code);
            params.append('grant_type', 'authorization_code');
            params.append('redirect_uri', this.callbackUrl);

            const response = await axios.post(
                'https://gitlab.com/oauth/token',
                params.toString(),
                {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'Accept': 'application/json'
                    }
                }
            );

            return response.data;
        } catch (error) {
            const errorData = error.response?.data;
            console.error('GitLab OAuth error:', errorData || error.message);
            const detail = errorData?.error_description || errorData?.message || error.message;
            throw new Error(`Failed to authenticate with GitLab: ${detail}`);
        }
    }

    /**
     * Get authenticated user info
     * @param {string} accessToken - GitLab access token
     * @returns {Promise<Object>} User data
     */
    async getAuthenticatedUser(accessToken) {
        try {
            const response = await axios.get(`${this.baseUrl}/user`, {
                headers: {
                    Authorization: `Bearer ${accessToken}`
                }
            });

            return response.data;
        } catch (error) {
            console.error('Failed to fetch GitLab user:', error.message);
            throw new Error('Failed to fetch user data');
        }
    }

    /**
     * Get user projects (repositories) with caching
     * @param {string} userId - GitLab user ID
     * @param {string} accessToken - GitLab access token
     * @param {number} page - Page number
     * @param {number} perPage - Results per page
     * @returns {Promise<Array>} Projects
     */
    async getRepositories(userId, accessToken, page = 1, perPage = 30) {
        const cacheKey = `gitlab:repos:page:${page}:per_page:${perPage}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(`${this.baseUrl}/projects`, {
                    headers: {
                        Authorization: `Bearer ${accessToken}`
                    },
                    params: {
                        page,
                        per_page: perPage,
                        membership: true,
                        simple: true,
                        order_by: 'last_activity_at'
                    }
                });

                // Map GitLab project to a common repo format
                return response.data.map(p => ({
                    id: p.id,
                    name: p.name,
                    full_name: p.path_with_namespace,
                    description: p.description,
                    html_url: p.web_url,
                    avatar_url: p.avatar_url,
                    stargazers_count: p.star_count,
                    forks_count: p.forks_count,
                    language: null, // GitLab doesn't provide this in simple view
                    default_branch: p.default_branch,
                    updated_at: p.last_activity_at,
                    platform: 'gitlab'
                }));
            },
            3600 // 1 hour cache
        );
    }

    /**
     * Get commits for a project with caching
     */
    async getCommits(userId, accessToken, projectId, branch = 'main', perPage = 100) {
        const cacheKey = `gitlab:commits:${projectId}:${branch}:${perPage}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/repository/commits`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`
                        },
                        params: {
                            ref_name: branch,
                            per_page: perPage,
                            with_stats: true
                        }
                    }
                );

                // Map GitLab commits to common format
                return response.data.map(c => ({
                    sha: c.id,
                    commit: {
                        message: c.message,
                        author: {
                            name: c.author_name,
                            email: c.author_email,
                            date: c.authored_date
                        }
                    },
                    parents: c.parent_ids.map(id => ({ sha: id })),
                    html_url: `https://gitlab.com/${encodeURIComponent(projectId)}/-/commit/${c.id}`
                }));
            },
            3600
        );
    }

    /**
     * Get merge requests (PRs)
     */
    async getPullRequests(userId, accessToken, projectId, state = 'all') {
        const cacheKey = `gitlab:mrs:${projectId}:${state}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const response = await axios.get(
                    `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/merge_requests`,
                    {
                        headers: {
                            Authorization: `Bearer ${accessToken}`
                        },
                        params: {
                            state: state === 'all' ? 'all' : (state === 'open' ? 'opened' : state),
                            per_page: 50
                        }
                    }
                );

                return response.data.map(mr => ({
                    id: mr.id,
                    number: mr.iid,
                    title: mr.title,
                    state: mr.state === 'opened' ? 'open' : mr.state,
                    user: { login: mr.author.username, avatar_url: mr.author.avatar_url },
                    created_at: mr.created_at,
                    merged_at: mr.merged_at,
                    html_url: mr.web_url
                }));
            },
            3600
        );
    }

    /**
     * Analyze repository project
     */
    async analyzeRepository(userId, accessToken, projectId, branch = 'main') {
        try {
            // Fetch project metadata first
            const projectResp = await axios.get(`${this.baseUrl}/projects/${encodeURIComponent(projectId)}`, {
                headers: { Authorization: `Bearer ${accessToken}` },
                params: { statistics: true }
            });
            const project = projectResp.data;

            const [commits, mrs, branches] = await Promise.all([
                this.getCommits(userId, accessToken, projectId, branch),
                this.getPullRequests(userId, accessToken, projectId),
                this.getBranches(userId, accessToken, projectId)
            ]);

            const commitAnalysis = gitAnalysisService.analyzeCommits(commits);
            const prAnalysis = gitAnalysisService.analyzePullRequests(mrs);
            const branchAnalysis = gitAnalysisService.analyzeBranches(branches);

            return {
                repository: {
                    name: project.name,
                    fullName: project.path_with_namespace,
                    description: project.description,
                    stars: project.star_count,
                    forks: project.forks_count,
                    language: project.statistics?.languages?.[0]?.name || project.topic_list?.[0] || 'N/A', // Simple fallback
                    createdAt: project.created_at,
                    updatedAt: project.last_activity_at,
                    defaultBranch: project.default_branch
                },
                commits: commitAnalysis,
                pullRequests: prAnalysis,
                branches: branchAnalysis,
                analyzedAt: new Date().toISOString(),
                platform: 'gitlab'
            };
        } catch (error) {
            const errorData = error.response?.data;
            console.error('GitLab analysis error:', errorData || error.message);
            const detail = errorData?.message || errorData?.error || error.message;
            throw new Error(`Failed to analyze GitLab project: ${detail}`);
        }
    }

    /**
     * Get commit details (with files)
     */
    async getCommitDetails(userId, accessToken, projectId, sha) {
        const cacheKey = `gitlab:commit_details:${projectId}:${sha}`;

        return await GitCache.getOrSet(
            userId,
            cacheKey,
            async () => {
                const [commitResp, diffResp] = await Promise.all([
                    axios.get(`${this.baseUrl}/projects/${encodeURIComponent(projectId)}/repository/commits/${sha}`, {
                        headers: { Authorization: `Bearer ${accessToken}` }
                    }),
                    axios.get(`${this.baseUrl}/projects/${encodeURIComponent(projectId)}/repository/commits/${sha}/diff`, {
                        headers: { Authorization: `Bearer ${accessToken}` }
                    })
                ]);

                const c = commitResp.data;
                const diffs = diffResp.data;

                // Map to common format
                return {
                    sha: c.id,
                    commit: {
                        message: c.message,
                        author: { name: c.author_name, email: c.author_email, date: c.authored_date }
                    },
                    stats: {
                        additions: c.stats?.additions || 0,
                        deletions: c.stats?.deletions || 0,
                        total: c.stats?.total || 0
                    },
                    files: diffs.map(d => {
                        const { additions, deletions } = this._parseDiff(d.diff);
                        return {
                            filename: d.new_path,
                            status: d.new_file ? 'added' : (d.deleted_file ? 'removed' : 'modified'),
                            additions,
                            deletions,
                            patch: d.diff
                        };
                    }),
                    parents: c.parent_ids.map(id => ({ sha: id })),
                    html_url: `https://gitlab.com/${encodeURIComponent(projectId)}/-/commit/${c.id}`
                };
            },
            3600
        );
    }

    /**
     * Parse unified diff to get additions and deletions
     * @private
     */
    _parseDiff(diff) {
        let additions = 0;
        let deletions = 0;
        if (!diff) return { additions, deletions };

        const lines = diff.split('\n');
        for (const line of lines) {
            if (line.startsWith('+') && !line.startsWith('+++')) {
                additions++;
            } else if (line.startsWith('-') && !line.startsWith('---')) {
                deletions++;
            }
        }
        return { additions, deletions };
    }

    /**
     * Get branch info for GitLab (mirroring GitHub Service structure)
     */
    async getBranches(userId, accessToken, projectId) {
        const cacheKey = `gitlab:branches:${projectId}`;
        return await GitCache.getOrSet(userId, cacheKey, async () => {
            const response = await axios.get(`${this.baseUrl}/projects/${encodeURIComponent(projectId)}/repository/branches`, {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            return response.data;
        }, 3600);
    }
}

module.exports = new GitLabService();
