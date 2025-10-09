#!/usr/bin/env node

console.log("PAF Sync - Comprehensive Management Script");
console.log("==========================================\n");

const ftp = require("basic-ftp");
const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");
const { promisify } = require("util");
const execAsync = promisify(exec);
const Database = require("better-sqlite3");
const readline = require("readline");

// Configuration
const FTP_CONFIG = {
  host: "pafdownload.afd.co.uk",
  user: "D141907-3214",
  password: "Mrfu430pVjT9PUVg",
  secure: false
};

const DB_PATH = path.join(__dirname, "paf-data.db");
const DATA_DIR = path.join(__dirname, "data");
const FTP_DOWNLOADS_DIR = path.join(DATA_DIR, "ftp-downloads");

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(FTP_DOWNLOADS_DIR))
  fs.mkdirSync(FTP_DOWNLOADS_DIR, { recursive: true });

//=============================================================================
// DATABASE SETUP
//=============================================================================

function initDatabase() {
  console.log("Initializing database...");
  const db = new Database(DB_PATH);

  // PAF records table
  db.exec(`
        CREATE TABLE IF NOT EXISTS paf_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            udprn TEXT UNIQUE NOT NULL,
            building_number TEXT,
            building_name TEXT,
            sub_building_name TEXT,
            thoroughfare TEXT,
            dependent_locality TEXT,
            double_dependent_locality TEXT,
            posttown TEXT,
            postcode TEXT,
            organisation_name TEXT,
            department_name TEXT,
            po_box TEXT,
            postcode_type TEXT,
            delivery_point_suffix TEXT,
            number_of_households INTEGER,
            source TEXT,
            source_date TEXT,
            imported_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    `);

  // FTP downloads tracking
  db.exec(`
        CREATE TABLE IF NOT EXISTS ftp_downloads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_name TEXT UNIQUE NOT NULL,
            file_modified TEXT NOT NULL,
            downloaded_at TEXT DEFAULT CURRENT_TIMESTAMP,
            applied_to_db INTEGER DEFAULT 0,
            applied_at TEXT
        )
    `);

  // Indexes
  db.exec(`CREATE INDEX IF NOT EXISTS idx_udprn ON paf_records(udprn)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_postcode ON paf_records(postcode)`);

  console.log("✓ Database initialized\n");
  return db;
}

//=============================================================================
// COMMAND 1: INIT - Load base data from CSV
//=============================================================================

async function cmdInit() {
  console.log("COMMAND: Initialize database from base data\n");

  const baseDataPath = path.join(DATA_DIR, "CSV PAF.csv");

  if (!fs.existsSync(baseDataPath)) {
    console.error(`❌ CSV PAF.csv not found at: ${baseDataPath}`);
    console.error(
      "Please place your PAF base data CSV in the data/ folder as 'CSV PAF.csv'\n"
    );
    process.exit(1);
  }

  const db = initDatabase();

  console.log("Reading BaseData.csv...");
  console.log("(This may take a while for large files)\n");

  const fileStream = fs.createReadStream(baseDataPath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  // Prepare insert statement
  const insertStmt = db.prepare(`
        INSERT OR REPLACE INTO paf_records (
            udprn, building_number, building_name, sub_building_name,
            thoroughfare, dependent_locality, double_dependent_locality,
            posttown, postcode, organisation_name, department_name,
            po_box, postcode_type, delivery_point_suffix, number_of_households,
            source, source_date
        ) VALUES (
            @udprn, @building_number, @building_name, @sub_building_name,
            @thoroughfare, @dependent_locality, @double_dependent_locality,
            @posttown, @postcode, @organisation_name, @department_name,
            @po_box, @postcode_type, @delivery_point_suffix, @number_of_households,
            'BaseData', @source_date
        )
    `);

  let recordCount = 0;
  let batch = [];
  const BATCH_SIZE = 10000;

  const insert = db.transaction((records) => {
    for (const record of records) {
      insertStmt.run(record);
    }
  });

  console.log("Parsing CSV PAF base data (no header, fixed format)...\n");

  for await (const line of rl) {
    const parts = line.split(",");

    if (parts.length < 13) continue; // Skip invalid lines

    // CSV PAF format (no header):
    // 0=Postcode, 1=PostTown, 2=DependentLocality, 3=DoubleDependentLocality,
    // 4=Thoroughfare, 5=?, 6=BuildingNumber?, 7=BuildingName, 8=SubBuildingName?,
    // 9=?, 10=DepartmentName, 11=OrganisationName, 12=UDPRN,
    // 13=PostcodeType, 14=DeliveryPointSuffix, 15=?
    const record = {
      udprn: parts[12] || null,
      building_number: parts[6] || null,
      building_name: parts[7] || null,
      sub_building_name: parts[8] || null,
      thoroughfare: parts[4] || null,
      dependent_locality: parts[2] || null,
      double_dependent_locality: parts[3] || null,
      posttown: parts[1] || null,
      postcode: parts[0] || null,
      organisation_name: parts[11] || null,
      department_name: parts[10] || null,
      po_box: null,
      postcode_type: parts[13] || null,
      delivery_point_suffix: parts[14] || null,
      number_of_households: null,
      source_date: new Date().toISOString()
    };

    // Skip if no UDPRN
    if (!record.udprn) continue;

    batch.push(record);
    recordCount++;

    if (batch.length >= BATCH_SIZE) {
      insert(batch);
      batch = [];
      console.log(`  Imported ${recordCount.toLocaleString()} records...`);
    }
  }

  // Insert remaining
  if (batch.length > 0) {
    insert(batch);
  }

  console.log(`\n✓ Base data import complete: ${recordCount} records\n`);
  db.close();
}

//=============================================================================
// COMMAND 2: DOWNLOAD - Download all FTP change files to local storage
//=============================================================================

async function cmdDownload() {
  console.log("COMMAND: Download FTP change files\n");

  const db = initDatabase();
  const client = new ftp.Client();

  try {
    console.log("Connecting to PAF FTP...");
    await client.access(FTP_CONFIG);
    console.log("✓ Connected\n");

    // Check which we already have
    const existing = db.prepare(`SELECT file_name FROM ftp_downloads`).all();
    const existingNames = new Set(existing.map((e) => e.file_name));

    const insertStmt = db.prepare(`
            INSERT INTO ftp_downloads (file_name, file_modified)
            VALUES (?, ?)
        `);

    let allFilesToDownload = [];

    // 1. Check Daily folder
    console.log("Checking Daily folder...");
    await client.cd("/Daily");
    let files = await client.list();
    let zipFiles = files.filter(
      (f) => !f.isDirectory && f.name.endsWith(".zip")
    );
    console.log(`  Found ${zipFiles.length} zip file(s)\n`);
    allFilesToDownload.push(
      ...zipFiles.map((f) => ({ ...f, folder: "Daily" }))
    );

    // 2. Check Daily/Archive folder
    console.log("Checking Daily/Archive folder...");
    await client.cd("/Daily/Archive");
    files = await client.list();
    const archiveMonths = files.filter((f) => f.isDirectory);
    console.log(`  Found ${archiveMonths.length} month folder(s)\n`);

    for (const month of archiveMonths) {
      console.log(`  Checking ${month.name}...`);
      await client.cd(`/Daily/Archive/${month.name}`);
      const monthFiles = await client.list();
      const monthZips = monthFiles.filter(
        (f) => !f.isDirectory && f.name.endsWith(".zip")
      );
      console.log(`    Found ${monthZips.length} zip file(s)`);
      allFilesToDownload.push(
        ...monthZips.map((f) => ({
          ...f,
          folder: `Daily/Archive/${month.name}`
        }))
      );
    }

    console.log();

    // Filter out already downloaded
    const toDownload = allFilesToDownload.filter(
      (f) => !existingNames.has(f.name)
    );

    if (toDownload.length === 0) {
      console.log("✓ All files already downloaded\n");
      db.close();
      client.close();
      return;
    }

    console.log(`Downloading ${toDownload.length} new file(s)...\n`);

    // Sort by modified date (oldest first)
    toDownload.sort((a, b) => a.modifiedAt - b.modifiedAt);

    for (const file of toDownload) {
      const localPath = path.join(FTP_DOWNLOADS_DIR, file.name);

      console.log(
        `  ${file.name} (${file.modifiedAt.toISOString().split("T")[0]})`
      );

      await client.cd(`/${file.folder}`);
      await client.downloadTo(localPath, file.name);

      // Record in database
      insertStmt.run(file.name, file.modifiedAt.toISOString());
      console.log(`    ✓ Saved\n`);
    }

    console.log("✓ All files downloaded\n");
  } catch (err) {
    console.error("❌ FTP Error:", err.message);
    throw err;
  } finally {
    client.close();
    db.close();
  }
}

//=============================================================================
// COMMAND 3: SYNC - Apply downloaded change files to database
//=============================================================================

async function cmdSync() {
  console.log("COMMAND: Sync FTP changes to database\n");

  const db = initDatabase();

  // Get unapplied files, sorted by modified date
  const unappliedFiles = db
    .prepare(
      `
        SELECT file_name, file_modified
        FROM ftp_downloads
        WHERE applied_to_db = 0
        ORDER BY file_modified ASC
    `
    )
    .all();

  if (unappliedFiles.length === 0) {
    console.log("✓ No changes to apply\n");
    db.close();
    return;
  }

  console.log(`Applying ${unappliedFiles.length} change file(s)...\n`);

  for (const fileInfo of unappliedFiles) {
    console.log(`Processing: ${fileInfo.file_name}`);
    console.log(`Modified: ${fileInfo.file_modified}\n`);

    const zipPath = path.join(FTP_DOWNLOADS_DIR, fileInfo.file_name);

    if (!fs.existsSync(zipPath)) {
      console.error(`  ❌ File not found: ${zipPath}`);
      continue;
    }

    // Extract zip
    const extractDir = path.join(FTP_DOWNLOADS_DIR, "temp_extract");
    if (fs.existsSync(extractDir)) {
      fs.rmSync(extractDir, { recursive: true, force: true });
    }
    fs.mkdirSync(extractDir, { recursive: true });

    console.log("  Extracting...");
    const extractCmd = `powershell -command "Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force"`;
    await execAsync(extractCmd);

    // Find CSV file
    const csvFile = path.join(extractDir, "CSV PAF Changes.csv");
    if (!fs.existsSync(csvFile)) {
      console.error(`  ❌ CSV not found in ${fileInfo.file_name}`);
      continue;
    }

    // Parse and apply changes
    const changesApplied = await applyChanges(
      db,
      csvFile,
      fileInfo.file_name,
      fileInfo.file_modified
    );

    // Mark as applied
    db.prepare(
      `
            UPDATE ftp_downloads
            SET applied_to_db = 1, applied_at = ?
            WHERE file_name = ?
        `
    ).run(new Date().toISOString(), fileInfo.file_name);

    console.log(`  ✓ Applied ${changesApplied} changes\n`);
  }

  console.log("✓ Sync complete\n");
  db.close();
}

/**
 * Apply changes from CSV to database
 */
async function applyChanges(db, csvPath, sourceFile, sourceDate) {
  const fileStream = fs.createReadStream(csvPath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const upsertStmt = db.prepare(`
        INSERT OR REPLACE INTO paf_records (
            udprn, building_number, building_name, sub_building_name,
            thoroughfare, dependent_locality, double_dependent_locality,
            posttown, postcode, organisation_name, department_name,
            po_box, postcode_type, delivery_point_suffix, number_of_households,
            source, source_date
        ) VALUES (
            @udprn, @building_number, @building_name, @sub_building_name,
            @thoroughfare, @dependent_locality, @double_dependent_locality,
            @posttown, @postcode, @organisation_name, @department_name,
            @po_box, @postcode_type, @delivery_point_suffix, @number_of_households,
            @source, @source_date
        )
    `);

  const deleteStmt = db.prepare(`DELETE FROM paf_records WHERE udprn = ?`);

  let changeCount = 0;
  let batch = [];
  const BATCH_SIZE = 1000;

  const upsert = db.transaction((records) => {
    for (const record of records) {
      if (record.action === "D") {
        deleteStmt.run(record.udprn);
      } else {
        upsertStmt.run(record);
      }
    }
  });

  for await (const line of rl) {
    const parts = line.split(",");

    if (parts.length < 16) continue;

    const record = {
      action: parts[2], // I, D, U
      udprn: parts[15],
      building_number: parts[9] || null,
      building_name: parts[11] || null,
      sub_building_name: parts[10] || null,
      thoroughfare: parts[8] || null,
      dependent_locality: parts[6] || null,
      double_dependent_locality: parts[7] || null,
      posttown: parts[5] || null,
      postcode: parts[4] || null,
      organisation_name: parts[12] || null,
      department_name: parts[13] || null,
      po_box: parts[14] || null,
      postcode_type: parts[16] || null,
      delivery_point_suffix: parts[17] || null,
      number_of_households: parts[18] ? parseInt(parts[18]) : null,
      source: sourceFile,
      source_date: sourceDate
    };

    batch.push(record);
    changeCount++;

    if (batch.length >= BATCH_SIZE) {
      upsert(batch);
      batch = [];
    }
  }

  if (batch.length > 0) {
    upsert(batch);
  }

  return changeCount;
}

//=============================================================================
// COMMAND 4: STATUS - Show database statistics
//=============================================================================

function cmdStatus() {
  console.log("COMMAND: Status\n");

  if (!fs.existsSync(DB_PATH)) {
    console.log("❌ Database not initialized. Run: node paf-sync.js init\n");
    return;
  }

  const db = new Database(DB_PATH);

  // PAF records count
  const totalRecords = db
    .prepare(`SELECT COUNT(*) as count FROM paf_records`)
    .get();
  console.log(`PAF Records: ${totalRecords.count.toLocaleString()}`);

  // Recent records
  const recent = db
    .prepare(
      `
        SELECT source, COUNT(*) as count
        FROM paf_records
        GROUP BY source
        ORDER BY source DESC
        LIMIT 10
    `
    )
    .all();

  console.log("\nRecent sources:");
  recent.forEach((r) => {
    console.log(`  ${r.source}: ${r.count.toLocaleString()}`);
  });

  // FTP downloads
  const downloads = db
    .prepare(
      `
        SELECT 
            COUNT(*) as total,
            SUM(applied_to_db) as applied,
            COUNT(*) - SUM(applied_to_db) as pending
        FROM ftp_downloads
    `
    )
    .get();

  console.log(`\nFTP Downloads:`);
  console.log(`  Total: ${downloads.total}`);
  console.log(`  Applied: ${downloads.applied}`);
  console.log(`  Pending: ${downloads.pending}`);

  console.log();
  db.close();
}

//=============================================================================
// MAIN
//=============================================================================

async function main() {
  const command = process.argv[2];

  try {
    switch (command) {
      case "init":
        await cmdInit();
        break;
      case "download":
        await cmdDownload();
        break;
      case "sync":
        await cmdSync();
        break;
      case "status":
        cmdStatus();
        break;
      default:
        console.log("Usage: node paf-sync.js <command>\n");
        console.log("Commands:");
        console.log("  init      - Load base data from data/BaseData.csv");
        console.log(
          "  download  - Download FTP change files to data/ftp-downloads/"
        );
        console.log("  sync      - Apply downloaded changes to database");
        console.log("  status    - Show database statistics\n");
        console.log("Typical workflow:");
        console.log("  1. node paf-sync.js init");
        console.log("  2. node paf-sync.js download");
        console.log("  3. node paf-sync.js sync");
        console.log("  4. node paf-sync.js status\n");
    }
  } catch (err) {
    console.error("\n❌ Error:", err.message);
    console.error(err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
