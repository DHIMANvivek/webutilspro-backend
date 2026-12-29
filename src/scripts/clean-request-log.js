/**
 * Until December 2026, the server wrote the IP address, the browser and the whole body of every request
 * into the collection "requests". This removes those three fields from the old entries. The counts stay.
 *
 *   node src/scripts/clean-request-log.js         shows how many entries there are
 *   node src/scripts/clean-request-log.js --yes   removes the fields for good
 */
require('dotenv').config();
const mongoose = require('mongoose');

const old = { $or: [{ ip: { $exists: true } }, { userAgent: { $exists: true } }, { requestBody: { $exists: true } }] };

(async () => {
    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME || 'webutilspro' });
    const requests = mongoose.connection.collection('requests');
    const count = await requests.countDocuments(old);
    if (!process.argv.includes('--yes')) {
        console.log(`${count} old entries contain an IP address, a browser or a body. Run this again with --yes to remove them.`);
    } else {
        const { modifiedCount } = await requests.updateMany(old, { $unset: { ip: '', userAgent: '', requestBody: '' } });
        console.log(`Cleaned ${modifiedCount} entries.`);
    }
    await mongoose.disconnect();
})().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
