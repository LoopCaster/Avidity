const ftp = require('basic-ftp');
const fs = require('fs');

async function downloadAndAnalyze() {
    const client = new ftp.Client();
    
    try {
        console.log('🔌 Connecting to AFD PAF FTP server...');
        await client.access({
            host: "pafdownload.afd.co.uk",
            user: "D141907-3214",
            password: "Mrfu430pVjT9PUVg",
            secure: false
        });
        
        console.log('✅ Connected successfully!\n');
        
        // Download the latest daily file for analysis
        console.log('📥 Downloading latest daily file...');
        await client.downloadTo('./sample_daily.zip', '/Daily/Y25M09D12.zip');
        
        const stats = fs.statSync('./sample_daily.zip');
        console.log(`✅ Downloaded: sample_daily.zip (${(stats.size / 1024).toFixed(2)} KB)`);
        
        // Try to find and download a base/full dataset
        console.log('\n🔍 Looking for base dataset...');
        
        // Check different possible locations
        const possiblePaths = [
            '/SetupRM.exe',
            '/Archive/Y25M08/SetupRM.exe',
            '/Archive/Y25M07/SetupRM.exe',
            '/Archive/Y25M06/SetupRM.exe',
            '/Daily/Archive',
            '/PAF_FULL.zip',
            '/FULL_PAF.zip',
            '/BASE_PAF.zip'
        ];
        
        for (const path of possiblePaths) {
            try {
                console.log(`🔍 Checking: ${path}`);
                const size = await client.size(path);
                console.log(`✅ Found: ${path} (${(size / 1024 / 1024).toFixed(2)} MB)`);
                
                if (size > 50000000) { // > 50MB likely contains significant data
                    console.log(`🏠 POTENTIAL BASE DATASET FOUND!`);
                    console.log(`   Path: ${path}`);
                    console.log(`   Size: ${(size / 1024 / 1024).toFixed(2)} MB`);
                    
                    // Estimate records
                    let estimatedRecords;
                    if (path.includes('.exe')) {
                        estimatedRecords = Math.round(size / 50); // Compressed executable
                    } else {
                        estimatedRecords = Math.round(size / 100); // Raw data
                    }
                    console.log(`   Estimated records: ~${estimatedRecords.toLocaleString()}`);
                    
                    // If it's reasonably sized, offer to download
                    if (size < 500000000) { // < 500MB
                        console.log(`   ⬇️  This file is downloadable (under 500MB)`);
                    } else {
                        console.log(`   ⚠️  Large file - would take significant time to download`);
                    }
                    
                    break; // Found a good candidate
                }
                
            } catch (err) {
                // File doesn't exist or can't access - continue searching
                continue;
            }
        }
        
        // List all available monthly archives to see full scope
        console.log('\n📅 Available monthly archives:');
        try {
            const archives = await client.list('/Archive');
            const months = archives.filter(f => f.name.match(/Y\d{2}M\d{2}/));
            console.log(`Found ${months.length} monthly archives:`);
            months.forEach(month => {
                console.log(`  📁 ${month.name}`);
            });
            
            if (months.length > 0) {
                console.log(`\n📊 Data coverage: ${months[0].name} to ${months[months.length-1].name}`);
                console.log(`   This suggests ${months.length} months of PAF data available`);
            }
        } catch (err) {
            console.log('❌ Cannot list archives');
        }
        
    } catch (err) {
        console.error('❌ Error:', err.message);
    } finally {
        client.close();
    }
}

downloadAndAnalyze();
