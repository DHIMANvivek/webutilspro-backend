const KEPT = 50;

/** The website shows the newest 50 entries of a temporary address. Deleting the older ones keeps the database small. */
module.exports = async function keepNewest(Model, bucketId) {
    try {
        const old = await Model.find({ bucketId }).sort({ receivedAt: -1, _id: -1 }).skip(KEPT).select('_id').lean();
        if (old.length) await Model.deleteMany({ _id: { $in: old.map(({ _id }) => _id) } });
    } catch (error) {
        console.error('Old entries could not be deleted:', error.message);
    }
};
