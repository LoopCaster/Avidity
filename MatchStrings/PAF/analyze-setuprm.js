const ftp = require('basic-ftp');
const fs = require('fs');

async function analyzeSetupRM() {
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
        
        // Try to download just the first 1MB to analyze file type
        console.log('📥 Downloading first 1MB of SetupRM.exe for analysis...');
        
        try {
            // Download partial file for analysis
            const stream = fs.createWriteStream('setuprm_sample.exe');
            await client.downloadTo(stream, '/SetupRM.exe', 0, 1048576); // First 1MB
            
            console.log('✅ Downloaded sample (1MB)');
            
            // Analyze file headers
            const buffer = fs.readFileSync('setuprm_sample.exe');
            
            console.log('\n🔍 File Analysis:');
            console.log('================');
            
            // Check for executable headers
            const dosHeader = buffer.toString('ascii', 0, 2);
            console.log(`DOS Header: ${dosHeader}`);
            
            if (dosHeader === 'MZ') {
                console.log('✅ This is a Windows executable (.exe)');
                
                // Look for common installer signatures
                const content = buffer.toString('ascii', 0, 1000);
                
                if (content.includes('WinRAR') || content.includes('7-Zip') || content.includes('NSIS')) {
                    console.log('📦 Appears to be a self-extracting archive');
                } else if (content.includes('InstallShield') || content.includes('Inno Setup')) {
                    console.log('🛠️  Appears to be a software installer');
                } else {
                    console.log('❓ Unknown executable type');
                }
                
                // Look for PAF/address-related strings
                const searchStrings = ['PAF', 'ADDRESS', 'POSTCODE', 'ROYAL MAIL', 'UDPRN'];
                const foundStrings = [];
                
                for (const searchStr of searchStrings) {
                    if (content.toUpperCase().includes(searchStr)) {
                        foundStrings.push(searchStr);
                    }
                }
                
                if (foundStrings.length > 0) {
                    console.log(`🎯 Found PAF-related content: ${foundStrings.join(', ')}`);
                    console.log('🏠 This likely contains PAF address data');
                } else {
                    console.log('❓ No obvious PAF content in header');
                }
                
            } else {
                console.log('❌ Not a standard Windows executable');
                // Check for other file types
                const zipHeader = buffer.toString('hex', 0, 4);
                if (zipHeader === '504b0304') {
                    console.log('📦 This appears to be a ZIP file disguised as .exe');
                }
            }
            
            // Get full file size from FTP
            const fullSize = await client.size('/SetupRM.exe');
            console.log(`\n📊 Full file size: ${(fullSize / 1024 / 1024).toFixed(2)} MB`);
            
            // Estimate what it might contain based on size
            if (fullSize > 100000000) { // > 100MB
                console.log('🏠 Size suggests this contains the full PAF database');
                const estimatedRecords = Math.round(fullSize / 100); // ~100 bytes per address
                console.log(`📈 Estimated addresses: ~${estimatedRecords.toLocaleString()}`);
            }
            
            // Clean up sample file
            fs.unlinkSync('setuprm_sample.exe');
            
        } catch (downloadErr) {
            console.log('❌ Cannot download SetupRM.exe:', downloadErr.message);
            
            // Try alternative locations
            console.log('\n🔍 Checking alternative locations...');
            const altPaths = [
                '/Archive/Y25M08/SetupRM.exe',
                '/Daily/SetupRM.exe',
                '/PAF.exe',
                '/RM_Setup.exe'
            ];
            
            for (const path of altPaths) {
                try {
                    const size = await client.size(path);
                    console.log(`✅ Found: ${path} (${(size / 1024 / 1024).toFixed(2)} MB)`);
                } catch (err) {
                    // File doesn't exist, continue
                }
            }
        }
        
    } catch (err) {
        console.error('❌ Error:', err.message);
    } finally {
        client.close();
    }
}

analyzeSetupRM();
