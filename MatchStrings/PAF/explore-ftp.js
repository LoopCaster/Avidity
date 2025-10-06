const ftp = require('basic-ftp');

async function exploreFTP() {
    const client = new ftp.Client();
    client.ftp.verbose = false; // Less verbose for cleaner output
    
    try {
        console.log('🔌 Connecting to AFD PAF FTP server...');
        await client.access({
            host: "pafdownload.afd.co.uk",
            user: "D141907-3214",
            password: "Mrfu430pVjT9PUVg",
            secure: false
        });
        
        console.log('✅ Connected successfully!\n');
        
        // Explore root
        console.log('📂 ROOT DIRECTORY:');
        const rootFiles = await client.list('/');
        rootFiles.forEach(file => {
            const type = file.type === 1 ? '📁 DIR ' : '📄 FILE';
            const size = file.type === 2 ? `(${(file.size / 1024 / 1024).toFixed(2)} MB)` : '';
            console.log(`  ${type} ${file.name} ${size}`);
        });
        
        // Explore Daily directory
        console.log('\n📂 /Daily DIRECTORY:');
        try {
            const dailyFiles = await client.list('/Daily');
            dailyFiles.forEach(file => {
                const type = file.type === 1 ? '📁 DIR ' : '📄 FILE';
                const size = file.type === 2 ? `(${(file.size / 1024 / 1024).toFixed(2)} MB)` : '';
                console.log(`  ${type} ${file.name} ${size}`);
            });
            
            // Count records in Daily files
            const csvFiles = dailyFiles.filter(f => f.name.toLowerCase().includes('.csv') || f.name.toLowerCase().includes('.zip'));
            if (csvFiles.length > 0) {
                console.log(`\n📊 Found ${csvFiles.length} potential data files in Daily/`);
            }
            
        } catch (err) {
            console.log('  ❌ Cannot access Daily directory:', err.message);
        }
        
        // Explore Archive directory
        console.log('\n📂 /Archive DIRECTORY:');
        try {
            const archiveFiles = await client.list('/Archive');
            archiveFiles.forEach(file => {
                const type = file.type === 1 ? '📁 DIR ' : '📄 FILE';
                const size = file.type === 2 ? `(${(file.size / 1024 / 1024).toFixed(2)} MB)` : '';
                console.log(`  ${type} ${file.name} ${size}`);
            });
            
            // Look for base PAF files in Archive
            const baseFiles = archiveFiles.filter(file => 
                file.type === 2 && 
                (file.name.toUpperCase().includes('PAF') || 
                 file.name.toUpperCase().includes('FULL') ||
                 file.name.toUpperCase().includes('BASE') ||
                 file.size > 100000000) // Files larger than 100MB likely base data
            );
            
            if (baseFiles.length > 0) {
                console.log('\n🏠 POTENTIAL BASE PAF FILES:');
                let totalRecords = 0;
                baseFiles.forEach(file => {
                    // Estimate records (rough calculation: ~100 bytes per address record)
                    const estimatedRecords = Math.round(file.size / 100);
                    totalRecords += estimatedRecords;
                    console.log(`  📄 ${file.name}`);
                    console.log(`     Size: ${(file.size / 1024 / 1024).toFixed(2)} MB`);
                    console.log(`     Estimated records: ~${estimatedRecords.toLocaleString()}`);
                });
                console.log(`\n📈 TOTAL ESTIMATED RECORDS: ~${totalRecords.toLocaleString()}`);
            }
            
        } catch (err) {
            console.log('  ❌ Cannot access Archive directory:', err.message);
        }
        
        // Check SetupRM.exe details
        console.log('\n📄 SetupRM.exe DETAILS:');
        const setupFile = rootFiles.find(f => f.name === 'SetupRM.exe');
        if (setupFile) {
            console.log(`  Size: ${(setupFile.size / 1024 / 1024).toFixed(2)} MB`);
            console.log('  This might be Royal Mail setup software or data installer');
        }
        
    } catch (err) {
        console.error('❌ Connection failed:', err.message);
    } finally {
        client.close();
    }
}

exploreFTP();
