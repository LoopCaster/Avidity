const ftp = require('basic-ftp');

async function testFTP() {
    const client = new ftp.Client();
    client.ftp.verbose = true;
    
    try {
        console.log('🔌 Connecting to AFD PAF FTP server...');
        await client.access({
            host: "pafdownload.afd.co.uk",
            user: "D141907-3214",
            password: "Mrfu430pVjT9PUVg",
            secure: false
        });
        
        console.log('✅ Connected successfully!');
        console.log('📂 Listing root directory...');
        
        const fileList = await client.list('/');
        
        console.log('\n📋 Available files and directories:');
        console.log('=====================================');
        
        let totalSize = 0;
        fileList.forEach(file => {
            const type = file.type === 1 ? '📁 DIR ' : '📄 FILE';
            const size = file.type === 2 ? `(${(file.size / 1024 / 1024).toFixed(2)} MB)` : '';
            const sizeBytes = file.type === 2 ? file.size : 0;
            
            console.log(`${type} ${file.name.padEnd(30)} ${size}`);
            totalSize += sizeBytes;
        });
        
        console.log('=====================================');
        console.log(`📊 Total files: ${fileList.filter(f => f.type === 2).length}`);
        console.log(`📁 Total directories: ${fileList.filter(f => f.type === 1).length}`);
        console.log(`💾 Total size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
        
        // Look for base PAF files
        const baseFiles = fileList.filter(file => 
            file.type === 2 && 
            (file.name.toUpperCase().includes('PAF') || 
             file.name.toUpperCase().includes('FULL') ||
             file.name.toUpperCase().includes('BASE'))
        );
        
        if (baseFiles.length > 0) {
            console.log('\n🏠 Potential base PAF files found:');
            baseFiles.forEach(file => {
                console.log(`  📄 ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);
            });
        }
        
    } catch (err) {
        console.error('❌ Connection failed:', err.message);
    } finally {
        client.close();
    }
}

testFTP();
