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

                const items = feed.items.map(item => ({
                    title: item.title,
                    link: item.link,
                    pubDate: item.pubDate ? new Date(item.pubDate) : new Date(),
                    content: item['content:encoded'] || item.content || item.summary || item.description || '',
                    author: item.creator || item.author || 'Editorial Team',
                    domain: domain,
                    sourceTitle: feed.title
                }));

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
