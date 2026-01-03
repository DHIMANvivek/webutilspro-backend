const dns = require('dns');

console.log("--- Standard DNS Resolution (dns.lookup) ---");
dns.lookup('router.huggingface.co', (err, address, family) => {
    if (err) {
        console.error("❌ Standard Lookup Error:", err.code, err.message);
    } else {
        console.log("✅ Standard Lookup Success:", address, "(Family: IPv" + family + ")");
    }
});

console.log("\n--- System Native Resolution (dns.resolve4) ---");
dns.resolve4('router.huggingface.co', (err, addresses) => {
    if (err) {
        console.error("❌ Resolve4 Error:", err.code, err.message);
    } else {
        console.log("✅ Resolve4 Success:", addresses);
    }
});

console.log("\n--- Custom Google DNS (8.8.8.8) ---");
const resolver = new dns.Resolver();
resolver.setServers(['8.8.8.8']);
resolver.resolve4('router.huggingface.co', (err, addresses) => {
    if (err) {
        console.error("❌ Custom DNS Error:", err.code, err.message);
    } else {
        console.log("✅ Custom DNS Success:", addresses);
    }
});

console.log("\n--- Environment Check ---");
console.log("Architecture:", process.arch);
console.log("Platform:", process.platform);
console.log("Node Version:", process.version);
