/**
 * Git Analysis Service
 * Rule-based commit quality analysis (NO AI costs!)
 * Analyzes commit messages, PR patterns, and code quality metrics
 */

class GitAnalysisService {
    /**
     * Analyze commit message quality
     * @param {string} message - Commit message
     * @returns {Object} Analysis result with score and feedback
     */
    analyzeCommitMessage(message) {
        let score = 50; // Baseline score
        const feedback = [];
        const warnings = [];

        // Trim message
        const msg = message.trim();
        const length = msg.length;

        // ✅ GOOD PATTERNS (Add points)

        // Conventional Commits format (feat, fix, docs, etc.)
        const conventionalCommitRegex = /^(feat|fix|docs|style|refactor|test|chore|perf|ci|build|revert)(\(.+\))?:/;
        if (conventionalCommitRegex.test(msg)) {
            score += 25;
            feedback.push('✅ Follows Conventional Commits format');
        } else {
            warnings.push('⚠️ Consider using Conventional Commits (feat:, fix:, docs:, etc.)');
        }

        // Optimal length (20-100 characters)
        if (length >= 20 && length <= 100) {
            score += 15;
            feedback.push('✅ Good message length');
        } else if (length < 20) {
            score -= 15;
            warnings.push('⚠️ Message too short (< 20 chars)');
        } else if (length > 100) {
            score -= 5;
            warnings.push('⚠️ Message too long (> 100 chars)');
        }

        // Capitalized first letter
        if (/^[A-Z]/.test(msg)) {
            score += 5;
            feedback.push('✅ Properly capitalized');
        } else {
            warnings.push('⚠️ Should start with capital letter');
        }

        // No trailing period (best practice)
        if (!/\.$/.test(msg)) {
            score += 5;
        } else {
            warnings.push('⚠️ Avoid trailing period');
        }

        // Has multiple words (descriptive)
        if (/\w+\s+\w+/.test(msg)) {
            score += 10;
            feedback.push('✅ Descriptive message');
        }

        // ❌ BAD PATTERNS (Subtract points)

        // Generic/lazy messages
        const genericPatterns = /^(wip|temp|test|asdf|fix|update|changes|stuff|things|misc|various)$/i;
        if (genericPatterns.test(msg)) {
            score -= 30;
            warnings.push('❌ Generic message - be more specific');
        }

        // Too short
        if (length < 10) {
            score -= 25;
            warnings.push('❌ Message too short');
        }

        // Profanity (unprofessional)
        const profanityRegex = /fuck|shit|damn|crap|hell/i;
        if (profanityRegex.test(msg)) {
            score -= 20;
            warnings.push('❌ Unprofessional language detected');
        }

        // All lowercase (lazy)
        if (msg === msg.toLowerCase() && msg.length > 5) {
            score -= 5;
        }

        // Ensure score is between 0-100
        score = Math.max(0, Math.min(100, score));

        // Determine quality level
        let quality = 'Poor';
        let color = 'red';
        if (score >= 80) {
            quality = 'Excellent';
            color = 'green';
        } else if (score >= 60) {
            quality = 'Good';
            color = 'blue';
        } else if (score >= 40) {
            quality = 'Fair';
            color = 'yellow';
        }

        return {
            score,
            quality,
            color,
            feedback,
            warnings,
            message: msg
        };
    }

    /**
     * Analyze multiple commits
     * @param {Array} commits - Array of commit objects
     * @returns {Object} Aggregate analysis
     */
    analyzeCommits(commits) {
        if (!commits || commits.length === 0) {
            return {
                totalCommits: 0,
                averageScore: 0,
                qualityDistribution: {},
                conventionalCommitsPercentage: 0,
                topContributors: []
            };
        }

        const analyses = commits.map(commit => {
            const message = commit.commit?.message || commit.message || '';
            return {
                ...this.analyzeCommitMessage(message),
                sha: commit.sha,
                parents: commit.parents || [],
                author: commit.commit?.author?.name || commit.author || 'Unknown',
                date: commit.commit?.author?.date || commit.date || new Date()
            };
        });

        // Calculate metrics
        const totalScore = analyses.reduce((sum, a) => sum + a.score, 0);
        const averageScore = Math.round(totalScore / analyses.length);

        // Quality distribution
        const qualityDistribution = {
            Excellent: analyses.filter(a => a.score >= 80).length,
            Good: analyses.filter(a => a.score >= 60 && a.score < 80).length,
            Fair: analyses.filter(a => a.score >= 40 && a.score < 60).length,
            Poor: analyses.filter(a => a.score < 40).length
        };

        // Conventional commits percentage
        const conventionalCount = analyses.filter(a =>
            a.feedback.some(f => f.includes('Conventional Commits'))
        ).length;
        const conventionalCommitsPercentage = Math.round((conventionalCount / analyses.length) * 100);

        // Top contributors
        const contributorMap = {};
        analyses.forEach(a => {
            if (!contributorMap[a.author]) {
                contributorMap[a.author] = { count: 0, totalScore: 0 };
            }
            contributorMap[a.author].count++;
            contributorMap[a.author].totalScore += a.score;
        });

        const topContributors = Object.entries(contributorMap)
            .map(([name, data]) => ({
                name,
                commits: data.count,
                averageScore: Math.round(data.totalScore / data.count)
            }))
            .sort((a, b) => b.commits - a.commits)
            .slice(0, 5);

        return {
            totalCommits: commits.length,
            averageScore,
            qualityDistribution,
            conventionalCommitsPercentage,
            topContributors,
            analyses
        };
    }

    /**
     * Analyze PR (Pull Request) metrics
     * @param {Array} prs - Array of PR objects
     * @returns {Object} PR analysis
     */
    analyzePullRequests(prs) {
        if (!prs || prs.length === 0) {
            return {
                totalPRs: 0,
                averageCycleTime: 0,
                mergeRate: 0,
                stalePRs: 0
            };
        }

        let totalCycleTime = 0;
        let mergedCount = 0;
        let stalePRs = 0;
        const now = new Date();

        prs.forEach(pr => {
            // Calculate cycle time (created to merged/closed)
            const created = new Date(pr.created_at);
            const closed = pr.closed_at ? new Date(pr.closed_at) : now;
            const cycleTime = Math.round((closed - created) / (1000 * 60 * 60 * 24)); // Days
            totalCycleTime += cycleTime;

            // Count merged PRs
            if (pr.merged_at) {
                mergedCount++;
            }

            // Detect stale PRs (open for > 30 days)
            if (pr.state === 'open') {
                const daysSinceCreated = Math.round((now - created) / (1000 * 60 * 60 * 24));
                if (daysSinceCreated > 30) {
                    stalePRs++;
                }
            }
        });

        const averageCycleTime = Math.round(totalCycleTime / prs.length);
        const mergeRate = Math.round((mergedCount / prs.length) * 100);

        return {
            totalPRs: prs.length,
            averageCycleTime,
            mergeRate,
            stalePRs,
            openPRs: prs.filter(pr => pr.state === 'open').length,
            closedPRs: prs.filter(pr => pr.state === 'closed').length,
            mergedPRs: mergedCount
        };
    }

    /**
     * Analyze branch health
     * @param {Array} branches - Array of branch objects
     * @returns {Object} Branch analysis
     */
    analyzeBranches(branches) {
        if (!branches || branches.length === 0) {
            return {
                totalBranches: 0,
                staleBranches: 0,
                namingCompliance: 0
            };
        }

        let staleBranches = 0;
        let compliantNames = 0;
        const now = new Date();

        // Common branch naming patterns
        const namingPatterns = /^(feature|feat|fix|hotfix|bugfix|release|develop|dev|main|master)\//;

        branches.forEach(branch => {
            // Check naming convention
            if (namingPatterns.test(branch.name)) {
                compliantNames++;
            }

            // Detect stale branches (no commits in 30+ days)
            if (branch.commit?.commit?.author?.date) {
                const lastCommit = new Date(branch.commit.commit.author.date);
                const daysSinceCommit = Math.round((now - lastCommit) / (1000 * 60 * 60 * 24));
                if (daysSinceCommit > 30) {
                    staleBranches++;
                }
            }
        });

        const namingCompliance = Math.round((compliantNames / branches.length) * 100);

        return {
            totalBranches: branches.length,
            staleBranches,
            namingCompliance,
            activeBranches: branches.length - staleBranches,
            allBranches: branches.map(b => b.name)
        };
    }
}

module.exports = new GitAnalysisService();
