const BlogPost = require('../models/BlogPost');

exports.getAllPosts = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 12;

        const skip = (page - 1) * limit;

        const posts = await BlogPost.find({})
            .sort({ publishedAt: -1 })
            .skip(skip)
            .limit(limit)
            .select('title slug excerpt publishedAt sourceDomain tags mainImage');

        const total = await BlogPost.countDocuments();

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
