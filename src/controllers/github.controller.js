const githubService = require('../services/github.service');

/**
 * GitHub Controller
 * Handles HTTP requests for GitHub integration
 */

/**
 * Initiate GitHub OAuth flow
 */
exports.initiateOAuth = (req, res) => {
    try {
        const authUrl = githubService.getAuthorizationUrl();
        res.json({ authUrl });
    } catch (error) {
        console.error('OAuth initiation error:', error);
        res.status(500).json({ error: 'Failed to initiate OAuth' });
    }
};

/**
 * Handle OAuth callback
 */
exports.handleCallback = async (req, res) => {
    try {
        const { code } = req.query;

        if (!code) {
            return res.status(400).json({ error: 'Missing OAuth code' });
        }

        console.log('[GitHub OAuth] Callback received, exchanging code for token...');

        // Exchange code for token
        const tokenData = await githubService.exchangeCodeForToken(code);
        const accessToken = tokenData.access_token;

        // Get user info
        const user = await githubService.getAuthenticatedUser(accessToken);

        console.log('[GitHub OAuth] User authenticated:', {
            login: user.login,
            id: user.id
        });

        // Store in session
        req.session.github = {
            accessToken,
            user: {
                id: user.id.toString(),
                login: user.login,
                name: user.name,
                avatar: user.avatar_url,
                email: user.email,
                publicRepos: user.public_repos
            }
        };

        // Save session explicitly before redirect
        req.session.save((err) => {
            if (err) {
                console.error('[GitHub OAuth] Session save error:', err);
                const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
                return res.redirect(`${frontendUrl}/tools/git-insights?auth=error`);
            }

            console.log('[GitHub OAuth] Session saved successfully, redirecting to frontend...');

            // Redirect to frontend with success
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
            res.redirect(`${frontendUrl}/tools/git-insights?auth=success`);
        });
    } catch (error) {
        console.error('OAuth callback error:', error);
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
        res.redirect(`${frontendUrl}/tools/git-insights?auth=error`);
    }
};

/**
 * Get current session status
 */
exports.getStatus = (req, res) => {
    try {
        console.log('[GitHub Auth] Status check:', {
            hasSession: !!req.session,
            hasGitHubSession: !!req.session?.github,
            sessionID: req.sessionID,
            cookies: req.headers.cookie
        });

        if (req.session.github) {
            res.json({
                authenticated: true,
                user: req.session.github.user
            });
        } else {
            res.json({ authenticated: false });
        }
    } catch (error) {
        console.error('Status check error:', error);
        res.status(500).json({ error: 'Failed to check status' });
    }
};

/**
 * Logout (clear session)
 */
exports.logout = (req, res) => {
    try {
        req.session.github = null;
        res.json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ error: 'Failed to logout' });
    }
};

/**
 * Get user repositories
 */
exports.getRepositories = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { page = 1, per_page = 30 } = req.query;
        const { accessToken, user } = req.session.github;

        const repos = await githubService.getRepositories(
            user.id,
            accessToken,
            parseInt(page),
            parseInt(per_page)
        );

        res.json(repos);
    } catch (error) {
        console.error('Get repositories error:', error);
        res.status(500).json({ error: 'Failed to fetch repositories' });
    }
};

/**
 * Get repository commits
 */
exports.getCommits = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { owner, repo } = req.params;
        const { branch = 'main', per_page = 100 } = req.query;
        const { accessToken, user } = req.session.github;

        res.json(commits);
    } catch (error) {
        console.error('Get commits error:', error);
        res.status(500).json({ error: 'Failed to fetch commits' });
    }
};

/**
 * Get single commit details
 */
exports.getCommitDetails = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { owner, repo, ref } = req.params;
        const { accessToken, user } = req.session.github;

        const commitDetails = await githubService.getCommitDetails(
            user.id,
            accessToken,
            owner,
            repo,
            ref
        );

        res.json(commitDetails);
    } catch (error) {
        console.error('Get commit details error:', error);
        res.status(500).json({ error: 'Failed to fetch commit details' });
    }
};

/**
 * Compare two commits
 */
exports.compareCommits = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { owner, repo, base, head } = req.params;
        const { accessToken, user } = req.session.github;

        const comparison = await githubService.compareCommits(
            user.id,
            accessToken,
            owner,
            repo,
            base,
            head
        );

        res.json(comparison);
    } catch (error) {
        console.error('Compare commits error:', error);
        res.status(500).json({ error: 'Failed to compare commits' });
    }
};

/**
 * Get pull requests
 */
exports.getPullRequests = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { owner, repo } = req.params;
        const { state = 'all' } = req.query;
        const { accessToken, user } = req.session.github;

        const prs = await githubService.getPullRequests(
            user.id,
            accessToken,
            owner,
            repo,
            state
        );

        res.json(prs);
    } catch (error) {
        console.error('Get PRs error:', error);
        res.status(500).json({ error: 'Failed to fetch pull requests' });
    }
};

/**
 * Get branches
 */
exports.getBranches = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { owner, repo } = req.params;
        const { accessToken, user } = req.session.github;

        const branches = await githubService.getBranches(
            user.id,
            accessToken,
            owner,
            repo
        );

        res.json(branches);
    } catch (error) {
        console.error('Get branches error:', error);
        res.status(500).json({ error: 'Failed to fetch branches' });
    }
};

/**
 * Analyze repository (comprehensive)
 */
exports.analyzeRepository = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { owner, repo } = req.params;
        const { branch = 'main' } = req.query;
        const { accessToken, user } = req.session.github;

        const analysis = await githubService.analyzeRepository(
            user.id,
            accessToken,
            owner,
            repo,
            branch
        );

        res.json(analysis);
    } catch (error) {
        console.error('Analyze repository error:', error);
        res.status(500).json({ error: 'Failed to analyze repository' });
    }
};

/**
 * Get rate limit status
 */
exports.getRateLimit = async (req, res) => {
    try {
        if (!req.session.github) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        const { accessToken } = req.session.github;
        const rateLimit = await githubService.getRateLimit(accessToken);

        res.json(rateLimit);
    } catch (error) {
        console.error('Get rate limit error:', error);
        res.status(500).json({ error: 'Failed to fetch rate limit' });
    }
};
