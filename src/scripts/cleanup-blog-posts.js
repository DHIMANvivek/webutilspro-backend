require('dotenv').config({ path: '../../.env' }); // Adjust path to root .env
const mongoose = require('mongoose');
const BlogPost = require('../models/BlogPost');
const connectDB = require('../config/database');

const cleanup = async () => {
    try {
        console.log('🔌 Connecting to database...');
        // Manually loading env if dotenv doesn't pick it up from relative path correctly
        // But usually running from root works if path is correct.
        // Let's assume running from project root: node src/scripts/cleanup-blog-posts.js
        // So dotenv path should be .env or just config() if in root.
        // Re-adjusting to assume running from root
        require('dotenv').config();

        await connectDB();

        console.log('🔍 Analyzing BlogPosts...');

        const filter = { sourceDomain: { $ne: 'webutilspro.com' } };
        const count = await BlogPost.countDocuments(filter);

        console.log(`Found ${count} posts to delete (sourceDomain != webutilspro.com)`);

        if (count > 0) {
            const result = await BlogPost.deleteMany(filter);
            console.log(`✅ Deleted ${result.deletedCount} posts.`);
        } else {
            console.log('✨ No posts to delete. Database is clean.');
        }

        // Verify remaining
        const remaining = await BlogPost.find({}, { title: 1, sourceDomain: 1, publishedAt: 1 });
        console.log('\n📉 Remaining Posts:');
        remaining.forEach(p => console.log(`- [${p.sourceDomain}] ${p.title} (${p.publishedAt})`));

    } catch (error) {
        console.error('❌ Error during cleanup:', error);
    } finally {
        await mongoose.disconnect();
        console.log('👋 Database disconnected');
        process.exit();
    }
};

cleanup();
