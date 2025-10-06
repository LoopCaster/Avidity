const ftp = require('basic-ftp');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// FTP Configuration - AFD PAF Download Service
const FTP_CONFIG = {
    host: "pafdownload.afd.co.uk",
    user: "D141907-3214",
    password: "Mrfu430pVjT9PUVg",
    secure: false // Set to true if using SFTP
};

// Directories
const DOWNLOAD_DIR = './downloads';
const PROCESSED_DIR = './processed';

// Ensure directories exist
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);
if (!fs.existsSync(PROCESSED_DIR)) fs.mkdirSync(PROCESSED_DIR);

function getDateString(date = new Date()) {
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `Y${year}M${month}D${day}`;
}

async function downloadPAFBase() {
    const client = new ftp.Client();
    client.ftp.verbose = true;
    
    try {
        console.log('🔌 Connecting to AFD PAF FTP server...');
        await client.access(FTP_CONFIG);
        
        console.log('📂 Listing available files...');
        const fileList = await client.list('/');
        console.log('Available directories/files:');
        fileList.forEach(file => {
            console.log(`  ${file.type === 1 ? '📁' : '📄'} ${file.name} (${file.size} bytes)`);
        });
        
        // Look for base PAF files (common patterns)
        const basePatterns = [
            'PAF_FULL',
            'FULL_PAF', 
            'BASE_PAF',
            'PAF_BASE',
            'paf_full',
            'full_paf'
        ];
        
        let baseFile = null;
        for (const file of fileList) {
            if (file.type === 2) { // Regular file
                for (const pattern of basePatterns) {
                    if (file.name.toUpperCase().includes(pattern.toUpperCase())) {
                        baseFile = file;
                        break;
                    }
                }
                if (baseFile) break;
            }
        }
        
        if (baseFile) {
            const localPath = path.join(DOWNLOAD_DIR, baseFile.name);
            console.log(`📥 Downloading base PAF file: ${baseFile.name} (${(baseFile.size / 1024 / 1024).toFixed(2)} MB)`);
            console.log('⚠️  This is a large file and may take several minutes...');
            
            await client.downloadTo(localPath, `/${baseFile.name}`);
            console.log(`✅ Base PAF downloaded: ${baseFile.name}`);
            return localPath;
        } else {
            console.log('❌ No base PAF file found. Available files:');
            fileList.forEach(file => console.log(`  - ${file.name}`));
            throw new Error('Base PAF file not found');
        }
        
    } catch (err) {
        console.error('❌ FTP Download Error:', err.message);
        throw err;
    } finally {
        client.close();
    }
}

async function listFTPContents(directory = '/') {
    const client = new ftp.Client();
    
    try {
        console.log('🔌 Connecting to AFD PAF FTP server...');
        await client.access(FTP_CONFIG);
        
        console.log(`📂 Contents of ${directory}:`);
        const fileList = await client.list(directory);
        
        fileList.forEach(file => {
            const type = file.type === 1 ? '📁 DIR ' : '📄 FILE';
            const size = file.type === 2 ? `(${(file.size / 1024 / 1024).toFixed(2)} MB)` : '';
            console.log(`  ${type} ${file.name} ${size}`);
        });
        
        return fileList;
        
    } catch (err) {
        console.error('❌ FTP List Error:', err.message);
        throw err;
    } finally {
        client.close();
    }

async function downloadPAFChanges(targetDate = new Date()) {
    const client = new ftp.Client();
    client.ftp.verbose = true; // Enable logging
    
    try {
        console.log('🔌 Connecting to AFD PAF FTP server...');
        await client.access(FTP_CONFIG);
        
        const dateStr = getDateString(targetDate);
        const filename = `${dateStr}_changes.zip`; // Adjust filename pattern as needed
        const localPath = path.join(DOWNLOAD_DIR, filename);
        const remotePath = `/changes/${filename}`; // Adjust remote path as needed
        
        console.log(`📥 Downloading ${filename}...`);
        await client.downloadTo(localPath, remotePath);
        
        console.log(`✅ Downloaded: ${filename}`);
        return localPath;
        
    } catch (err) {
        console.error('❌ FTP Download Error:', err.message);
        throw err;
    } finally {
        client.close();
    }
}

async function runCommand(command, cwd = process.cwd()) {
    return new Promise((resolve, reject) => {
        exec(command, { cwd }, (error, stdout, stderr) => {
            if (error) {
                console.error(`Command failed: ${command}`);
                console.error(stderr);
                reject(error);
            } else {
                console.log(stdout);
                resolve(stdout);
            }
        });
    });
}

async function processChanges(zipFilePath) {
    try {
        console.log('📦 Extracting ZIP file...');
        // Copy to working directory for processing
        const workingZip = path.join('.', path.basename(zipFilePath));
        fs.copyFileSync(zipFilePath, workingZip);
        
        // Run extraction
        await runCommand('node zip1.js');
        
        console.log('🔄 Processing changes...');
        // Run database updates
        await runCommand('node r2.js');
        
        // Move processed file
        const processedPath = path.join(PROCESSED_DIR, path.basename(zipFilePath));
        fs.renameSync(zipFilePath, processedPath);
        
        // Clean up working file
        if (fs.existsSync(workingZip)) {
            fs.unlinkSync(workingZip);
        }
        
        console.log('✅ Processing complete!');
        
    } catch (err) {
        console.error('❌ Processing Error:', err.message);
        throw err;
    }
}

async function exportToSalesforce() {
    // TODO: Add Salesforce export logic here
    console.log('📤 Exporting to Salesforce...');
    // This would query your SQLite database and upload to Salesforce
    // Similar to your Pinpoint matchstring script
}

// Main automation function
async function dailyPAFUpdate(targetDate = new Date()) {
    try {
        console.log(`🚀 Starting PAF update for ${targetDate.toDateString()}`);
        
        // Step 1: Download changes
        const zipFile = await downloadPAFChanges(targetDate);
        
        // Step 2: Process changes
        await processChanges(zipFile);
        
        // Step 3: Export to Salesforce (optional)
        // await exportToSalesforce();
        
        console.log('🎉 Daily PAF update completed successfully!');
        
    } catch (err) {
        console.error('💥 Daily PAF update failed:', err.message);
        process.exit(1);
    }
}

// Command line interface
if (require.main === module) {
    const args = process.argv.slice(2);
    const command = args[0];
    
    switch (command) {
        case 'list':
            // List FTP contents: node paf-automation.js list [directory]
            const directory = args[1] || '/';
            listFTPContents(directory);
            break;
            
        case 'base':
            // Download base PAF: node paf-automation.js base
            downloadPAFBase();
            break;
            
        case 'changes':
            // Download changes: node paf-automation.js changes [date]
            const targetDate = args[1] ? new Date(args[1]) : new Date();
            downloadPAFChanges(targetDate);
            break;
            
        case 'daily':
            // Full daily update: node paf-automation.js daily [date]
            const updateDate = args[1] ? new Date(args[1]) : new Date();
            dailyPAFUpdate(updateDate);
            break;
            
        default:
            console.log(`
🏠 PAF Automation Tool

Usage:
  node paf-automation.js list [directory]     - List FTP contents
  node paf-automation.js base                 - Download base PAF dataset
  node paf-automation.js changes [date]       - Download change files
  node paf-automation.js daily [date]         - Full daily update process

Examples:
  node paf-automation.js list                 - List root FTP directory
  node paf-automation.js list /changes        - List changes directory
  node paf-automation.js base                 - Download initial PAF database
  node paf-automation.js changes 2024-11-01   - Download specific date changes
  node paf-automation.js daily                - Process today's changes
            `);
            break;
    }
}

module.exports = {
    downloadPAFBase,
    downloadPAFChanges,
    processChanges,
    dailyPAFUpdate,
    listFTPContents
};
