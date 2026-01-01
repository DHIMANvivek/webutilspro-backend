const Parser = require('rss-parser');
const parser = new Parser();

/**
 * RSS Service
 * Handles fetching and parsing of RSS feeds
 */
class RssService {

    /**
     * Fetch items from a list of feed URLs
     * @param {string[]} feedUrls - Array of RSS feed URLs
     * @returns {Promise<Array>} - Array of normalized feed items
     */
    async fetchFeeds(feedUrls) {
        const allItems = [];

        console.log(`[RSS] Starting to fetch ${feedUrls.length} feeds...`);

        for (const url of feedUrls) {
            try {
                console.log(`[RSS] Fetching: ${url}`);
                const feed = await parser.parseURL(url);

                // Get domain from link
                let domain = 'Unknown';
                try {
                    const urlObj = new URL(feed.link || url);
                    domain = urlObj.hostname.replace('www.', '');
                } catch (e) { /* ignore */ }

                const items = feed.items.map(item => {
                    // content:encoded is often where the full content lives
                    const fullContent = item['content:encoded'] || item.content || item.summary || item.description || '';

                    // 1. Try to get image from enclosure (standard RSS)
                    let imageUrl = item.enclosure?.url;

                    // 2. Try media:content (often used by news sites)
                    if (!imageUrl && item['media:content']) {
                        if (Array.isArray(item['media:content'])) {
                            imageUrl = item['media:content'][0]?.$.url;
                        } else {
                            imageUrl = item['media:content']?.$.url;
                        }
                    }

                    // 3. Try finding the first <img> tag in the content
                    if (!imageUrl) {
                        const imgMatch = fullContent.match(/<img[^>]+src="([^">]+)"/);
                        if (imgMatch) {
                            imageUrl = imgMatch[1];
                        }
                    }

                    // 4. Default fallback (optional, or handle in frontend)

                    return {
                        title: item.title,
                        link: item.link,
                        pubDate: item.pubDate ? new Date(item.pubDate) : new Date(),
                        content: fullContent,
                        author: item.creator || item.author || 'Editorial Team',
                        domain: domain,
                        sourceTitle: feed.title,
                        imageUrl: imageUrl // [NEW]
                    };
                });

                console.log(`[RSS] Fetched ${items.length} items from ${domain}`);
                allItems.push(...items);
            } catch (error) {
                console.error(`[RSS] Failed to fetch ${url}:`, error.message);
                // Continue to next feed even if one fails
            }
        }

        // Sort by date descending
        return allItems.sort((a, b) => b.pubDate - a.pubDate);
    }
}

module.exports = new RssService();
