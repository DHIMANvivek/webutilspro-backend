const gitlabService = require('../services/gitlab.service');

/**
 * GitLab Controller
 * Handles HTTP requests for GitLab integration
 */

exports.initiateOAuth = (req, res) => {
    try {
        const authUrl = gitlabService.getAuthorizationUrl();
        res.json({ authUrl });
    } catch (error) {
        console.error('GitLab OAuth initiation error:', error);
        res.status(500).json({ error: 'Failed to initiate GitLab OAuth' });
    }
};

exports.handleCallback = async (req, res) => {
    try {
        const { code } = req.query;
        if (!code) return res.status(400).json({ error: 'Missing OAuth code' });

        const tokenData = await gitlabService.exchangeCodeForToken(code);
        const accessToken = tokenData.access_token;
        const user = await gitlabService.getAuthenticatedUser(accessToken);

        req.session.gitlab = {
            accessToken,
            user: {
                id: user.id.toString(),
                login: user.username,
                name: user.name,
                avatar: user.avatar_url,
                email: user.email,
                publicRepos: 0 // GitLab doesn't provide this directly in simple user view
            }
        };

        req.session.save((err) => {
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
            if (err) return res.redirect(`${frontendUrl}/tools/git-insights?auth=error&platform=gitlab`);
            res.redirect(`${frontendUrl}/tools/git-insights?auth=success&platform=gitlab`);
        });
    } catch (error) {
        console.error('GitLab OAuth callback error:', error);
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
        res.redirect(`${frontendUrl}/tools/git-insights?auth=error&platform=gitlab`);
    }
};

exports.getStatus = (req, res) => {
    if (req.session.gitlab) {
        res.json({ authenticated: true, user: req.session.gitlab.user });
    } else {
        res.json({ authenticated: false });
    }
};

exports.logout = (req, res) => {
    req.session.gitlab = null;
    res.json({ success: true });
};

exports.getRepositories = async (req, res) => {
    try {
        if (!req.session.gitlab) return res.status(401).json({ error: 'Not authenticated' });
        const { page = 1, per_page = 30 } = req.query;
        const { accessToken, user } = req.session.gitlab;
        const repos = await gitlabService.getRepositories(user.id, accessToken, parseInt(page), parseInt(per_page));
        res.json(repos);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch GitLab projects' });
    }
};

exports.analyzeRepository = async (req, res) => {
    try {
        if (!req.session.gitlab) return res.status(401).json({ error: 'Not authenticated' });
        const { repoId } = req.params;
        const { branch = 'main' } = req.query;
        const { accessToken, user } = req.session.gitlab;
        const analysis = await gitlabService.analyzeRepository(user.id, accessToken, repoId, branch);
        res.json(analysis);
    } catch (error) {
        res.status(500).json({ error: 'Failed to analyze GitLab project' });
    }
};

exports.getCommitDetails = async (req, res) => {
    try {
        if (!req.session.gitlab) return res.status(401).json({ error: 'Not authenticated' });
        const { repoId, sha } = req.params;
        const { accessToken, user } = req.session.gitlab;
        const details = await gitlabService.getCommitDetails(user.id, accessToken, repoId, sha);
        res.json(details);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch GitLab commit details' });
    }
};
