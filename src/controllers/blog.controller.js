const BlogPost = require('../models/BlogPost');

exports.getAllPosts = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 12;
        const internalPerPage = 2; // How many internal posts we want per page

        // 1. Fetch internal posts for this specific page
        const skipInternal = (page - 1) * internalPerPage;
        const internalPosts = await BlogPost.find({ sourceDomain: 'webutilspro.com' })
            .sort({ publishedAt: -1 })
            .skip(skipInternal)
            .limit(internalPerPage)
            .select('title slug excerpt publishedAt sourceDomain tags mainImage');

        // 2. Fetch external posts to fill the rest of the limit
        const externalLimit = limit - internalPosts.length;
        // Calculate skip for external posts based on how many external posts would have been on previous pages
        // Each page has (limit - internalPosts.length) external posts, but we need to consider the *potential* internal posts
        // If internalPosts.length < internalPerPage, it means we ran out of internal posts, so previous pages might have had more external posts.
        // A simpler approach for skipExternal: calculate total external posts needed for previous pages.
        const totalExternalPostsOnPreviousPages = (page - 1) * (limit - internalPerPage);
        const skipExternal = totalExternalPostsOnPreviousPages;

        const externalPosts = await BlogPost.find({ sourceDomain: { $ne: 'webutilspro.com' } })
            .sort({ publishedAt: -1 })
            .skip(skipExternal)
            .limit(externalLimit)
            .select('title slug excerpt publishedAt sourceDomain tags mainImage');

        // 3. Merging logic:
        // Pinned: The first internal post of THIS page (if it exists) should be at index 0.
        // The rest are sorted by date.
        let pinned = null;
        let rest = [];

        if (internalPosts.length > 0) {
            pinned = internalPosts[0];
            rest = [...internalPosts.slice(1), ...externalPosts].sort((a, b) =>
                new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
            );
        } else {
            rest = [...externalPosts].sort((a, b) =>
                new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
            );
        }

        const posts = pinned ? [pinned, ...rest] : rest;
        const total = await BlogPost.countDocuments(); // This total is for ALL posts, not just the mixed ones.

        res.json({
            posts,
            total,
            pages: Math.ceil(total / limit),
            currentPage: page
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getPostBySlug = async (req, res) => {
    try {
        const post = await BlogPost.findOne({ slug: req.params.slug });
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }
        res.json(post);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
