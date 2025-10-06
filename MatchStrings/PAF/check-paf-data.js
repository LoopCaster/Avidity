const ftp = require('basic-ftp');

async function checkPAFData() {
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
        
        // Check the recent daily file
        console.log('📂 Checking Daily files:');
        try {
            const dailyFiles = await client.list('/Daily');
            
            // Look for the most recent ZIP file
            const zipFiles = dailyFiles.filter(f => f.name.includes('.zip'));
            if (zipFiles.length > 0) {
                const latestZip = zipFiles[zipFiles.length - 1]; // Assuming last is most recent
                console.log(`📦 Latest daily file: ${latestZip.name}`);
                
                // Try to get file info using SIZE command
                try {
                    await client.ensureDir('/Daily');
                    const size = await client.size(latestZip.name);
                    console.log(`📊 Size: ${(size / 1024 / 1024).toFixed(2)} MB`);
                    
                    // Estimate daily changes (typical daily changes are 1-10k records)
                    const estimatedChanges = Math.round(size / 200); // ~200 bytes per change record
                    console.log(`📈 Estimated daily changes: ~${estimatedChanges.toLocaleString()}`);
                    
                } catch (sizeErr) {
                    console.log('❌ Cannot get file size:', sizeErr.message);
                }
            }
        } catch (err) {
            console.log('❌ Cannot access Daily files:', err.message);
        }
        
        // Check Archive directories (these might contain base data)
        console.log('\n📂 Checking Archive structure:');
        try {
            const archiveFiles = await client.list('/Archive');
            
            // These look like monthly archives - let's check the latest one
            const monthlyDirs = archiveFiles.filter(f => f.name.match(/Y\d{2}M\d{2}/));
            if (monthlyDirs.length > 0) {
                const latestMonth = monthlyDirs[monthlyDirs.length - 1];
                console.log(`📅 Latest monthly archive: ${latestMonth.name}`);
                
                // Check what's inside the latest monthly directory
                try {
                    const monthlyContents = await client.list(`/Archive/${latestMonth.name}`);
                    console.log(`📁 Contents of ${latestMonth.name}:`);
                    
                    let totalSize = 0;
                    monthlyContents.forEach(file => {
                        const type = file.type === 1 ? '📁 DIR ' : '📄 FILE';
                        console.log(`  ${type} ${file.name}`);
                        
                        if (file.type === 2) { // Regular file
                            totalSize += file.size || 0;
                        }
                    });
                    
                    if (totalSize > 0) {
                        console.log(`📊 Total size in archive: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
                        // Estimate records in full dataset
                        const estimatedRecords = Math.round(totalSize / 100); // ~100 bytes per address
                        console.log(`📈 Estimated total records: ~${estimatedRecords.toLocaleString()}`);
                    }
                    
                } catch (monthErr) {
                    console.log(`❌ Cannot access ${latestMonth.name}:`, monthErr.message);
                }
            }
        } catch (err) {
            console.log('❌ Cannot access Archive:', err.message);
        }
        
        // Check the SetupRM.exe - might contain the base data
        console.log('\n📄 SetupRM.exe Analysis:');
        try {
            const size = await client.size('SetupRM.exe');
            console.log(`📊 Size: ${(size / 1024 / 1024).toFixed(2)} MB`);
            
            if (size > 300000000) { // > 300MB
                console.log('🏠 This could be the base PAF dataset installer!');
                console.log('   Typically contains the full UK address database');
                
                // Very rough estimate - executable might contain compressed data
                const estimatedRecords = Math.round(size / 50); // Compressed data ~50 bytes per record
                console.log(`📈 Potential records (if data file): ~${estimatedRecords.toLocaleString()}`);
            }
        } catch (err) {
            console.log('❌ Cannot get SetupRM.exe size:', err.message);
        }
        
    } catch (err) {
        console.error('❌ Connection failed:', err.message);
    } finally {
        client.close();
    }
}

checkPAFData();
