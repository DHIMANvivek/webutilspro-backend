
const mongoose = require('mongoose');
const BlogPost = require('./src/models/BlogPost');
require('dotenv').config();

async function check() {
    await mongoose.connect(process.env.MONGODB_URI);
    const internalCount = await BlogPost.countDocuments({ sourceDomain: 'webutilspro.com' });
    const externalCount = await BlogPost.countDocuments({ sourceDomain: { $ne: 'webutilspro.com' } });
    const sample = await BlogPost.find().sort({ publishedAt: -1 }).limit(10).select('title sourceDomain publishedAt');

    console.log('Internal Posts:', internalCount);
    console.log('External Posts:', externalCount);
    console.log('Top 10 Latest:');
    sample.forEach(s => console.log(`- [${s.sourceDomain}] ${s.title} (${s.publishedAt})`));

    process.exit(0);
}

check();
