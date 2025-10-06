console.log("Loading modules...");
const sql = require('mssql');
const { InteractiveBrowserCredential } = require('@azure/identity');

// Azure Fabric SQL connection config
const config = {
    server: 'yu2z3y5ysble3h5j6p2vvu2roy-jtdx45qg7ryevfppfaeiaj25wu.datawarehouse.fabric.microsoft.com',
    port: 1433,
    database: 'AI_Spotlight_Lakehouse_Test',
    authentication: {
        type: 'azure-active-directory-access-token',
        options: {
            token: null // Will be set dynamically
        }
    },
    options: {
        encrypt: true,
        trustServerCertificate: false,
        connectTimeout: 60000,
        requestTimeout: 60000
    }
};

(async () => {
    try {
        console.log('Connecting to Azure Fabric SQL...');
        console.log('This will open a browser window for authentication...\n');
        
        // Get Azure AD token
        const credential = new InteractiveBrowserCredential({
            tenantId: 'common' // Use 'common' for multi-tenant or your specific tenant ID
        });
        
        console.log('Getting access token...');
        const tokenResponse = await credential.getToken('https://database.windows.net/.default');
        config.authentication.options.token = tokenResponse.token;
        console.log('✓ Token acquired\n');
        
        // Connect to Azure Fabric
        const pool = await sql.connect(config);
        console.log('✓ Connected successfully!\n');
        
        // Test query - get first 10 records from Sites table
        console.log('Querying Sites table (first 10 records)...');
        const result = await pool.request()
            .query('SELECT TOP 10 * FROM AllClients.Sites');
        
        console.log(`\n✓ Found ${result.recordset.length} records\n`);
        
        // Display column names
        console.log('Available columns:');
        if (result.recordset.length > 0) {
            const columns = Object.keys(result.recordset[0]);
            columns.forEach((col, idx) => {
                console.log(`  ${idx + 1}. ${col}`);
            });
        }
        
        // Display first record as sample
        console.log('\n--- Sample Record (first row) ---');
        console.log(JSON.stringify(result.recordset[0], null, 2));
        
        // Get total count
        const countResult = await pool.request()
            .query('SELECT COUNT(*) as total FROM AllClients.Sites');
        console.log(`\n✓ Total records in Sites table: ${countResult.recordset[0].total.toLocaleString()}`);
        
        await pool.close();
        console.log('\n✓ Connection closed');
        
    } catch (err) {
        console.error('❌ Error:', err.message);
        console.error('\nFull error:', err);
    }
})();
