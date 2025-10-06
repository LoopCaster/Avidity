const ftp = require('basic-ftp');

async function findBaseData() {
    const client = new ftp.Client();
    
    try {
        console.log('🔌 Connecting to search for base data files...');
        await client.access({
            host: "pafdownload.afd.co.uk",
            user: "D141907-3214",
            password: "Mrfu430pVjT9PUVg",
            secure: false
        });
        
        console.log('✅ Connected - searching all directories...\n');
        
        // Search root directory for any large files
        const rootFiles = await client.list('/');
        console.log('📂 ROOT FILES:');
        for (const file of rootFiles) {
            if (file.type === 2 && file.size > 10000000) { // Files > 10MB
                console.log(`  📄 ${file.name} - ${(file.size / 1024 / 1024).toFixed(2)} MB`);
            }
        }
        
        // Check each monthly archive for large files
        console.log('\n📂 CHECKING MONTHLY ARCHIVES:');
        const archives = await client.list('/Archive');
        
        for (const archive of archives.filter(f => f.name.match(/Y\d{2}M\d{2}/))) {
            try {
                console.log(`\n📅 ${archive.name}:`);
                const monthFiles = await client.list(`/Archive/${archive.name}`);
                
                for (const file of monthFiles) {
                    if (file.type === 2) { // Regular file
                        const sizeMB = file.size / 1024 / 1024;
                        if (sizeMB > 1) { // Files > 1MB
                            console.log(`  📄 ${file.name} - ${sizeMB.toFixed(2)} MB`);
                            
                            // Check if it looks like raw data
                            if (file.name.toLowerCase().includes('csv') || 
                                file.name.toLowerCase().includes('data') ||
                                file.name.toLowerCase().includes('paf') ||
                                sizeMB > 100) {
                                console.log(`    🎯 POTENTIAL BASE DATA FILE!`);
                            }
                        }
                    }
                }
                
            } catch (err) {
                console.log(`  ❌ Cannot access ${archive.name}`);
            }
        }
        
        // Check Daily directory for any large files
        console.log('\n📂 DAILY DIRECTORY:');
        try {
            const dailyFiles = await client.list('/Daily');
            for (const file of dailyFiles) {
                if (file.type === 2 && file.size > 1000000) { // Files > 1MB
                    console.log(`  📄 ${file.name} - ${(file.size / 1024 / 1024).toFixed(2)} MB`);
                }
            }
        } catch (err) {
            console.log('  ❌ Cannot access Daily directory');
        }
        
        // Try some common base data file names
        console.log('\n🔍 CHECKING FOR COMMON BASE DATA FILES:');
        const commonNames = [
            '/PAF_FULL.csv',
            '/PAF_BASE.csv', 
            '/FULL_PAF.csv',
            '/paf_data.csv',
            '/addresses.csv',
            '/PAF.zip',
            '/FULL.zip',
            '/BASE.zip',
            '/paf_complete.zip'
        ];
        
        for (const fileName of commonNames) {
            try {
                const size = await client.size(fileName);
                console.log(`  ✅ FOUND: ${fileName} (${(size / 1024 / 1024).toFixed(2)} MB)`);
            } catch (err) {
                // File doesn't exist, continue
            }
        }
        
    } catch (err) {
        console.error('❌ Error:', err.message);
    } finally {
        client.close();
    }
}

findBaseData();
