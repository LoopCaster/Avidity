var passwordlol = ''; // put your password in here then don't show it to anyone (we'll make it secure later)
{
	passwordlol = 'lol'; // appended security token to password
}
const jsforce = require('jsforce'), conn = new jsforce.Connection(), Database = require('better-sqlite3'), _ = require("underscore"), claParser = require("command-line-args"), fs = require('fs'), readline = require('readline'), { once } = require('events');
const dbFile = 'paf.sqlite';
function allReplace(s, o) { for (const x in o) s = s.replace(new RegExp(x, 'g'), o[x]); return s };
// read a large json file in by stream and return array
async function readLargeFile(filePath) {
	const readStream = fs.createReadStream(filePath);
	const rl = readline.createInterface({
		input: readStream,
		crlfDelay: Infinity
	});

	const data = [];
	let firstLine = true;

	rl.on('line', (line) => {
		if (firstLine) { // ignore opening bracket at beginning of file
			firstLine = false;
			if (line === '[') return;
		}
		if (line === ']') return; // ignore closing bracket at end of file (and anywhere else..!)
		if (line.endsWith(',')) line = line.slice(0, -1); // lose trailing comma if present
		// Process each line (assuming each line is a JSON object)
		try {
			const obj = JSON.parse(line);
			data.push(obj);
			if (data.length % 10000 == 0) console.log('Read: ', data.length);
		} catch (err) {
			console.error('Error parsing line:', err, line);
		}
	});

	await once(rl, 'close');
	return data;
}

const options = claParser([
	{ name: 'no-sf-changes', type: Boolean },
	{ name: 'output-jsons', type: Boolean },
	{ name: 'show-timers', type: Boolean },
	{ name: 'load-sf', type: String },
	{ name: 'save-sf', type: String },
	// { name: 'src', type: String, multiple: true, defaultOption: true },
	// { name: 'timeout', alias: 't', type: Number }
], { stopAtFirstUnknown: true });
if (Array.isArray(options._unknown)) {
	console.log('Unknown Options ', options._unknown);
	process.exit(1); // unknown option specified on command line
}
if (options['load-sf'] && options['save-sf']) {
	console.log('Can\'t load and save at the same time');
	process.exit(2); // we can only do one of load-sf OR save-sf; doesn't make sense otherwise
}

const translation = [{ s: 'Postcode__c', p: 'Postcode' }, { s: 'UDPRN__c', p: 'UDPRN', pk: true }, { s: 'Posttown__c', p: 'Post Town' }, { s: 'Dependent_Locality__c', p: 'Dependent Locality' }, { s: 'Double_Dependent_Locality__c', p: 'Double Dependent Locality' }, { s: 'Thoroughfare_Descriptor__c', p: 'Thoroughfare & Descriptor' }, { s: 'Dependent_Thoroughfare_Descriptor__c', p: 'Dependent Thoroughfare & Descriptor' }, { s: 'Building_Number__c', p: 'Building Number', M2L: 'IIF("Building Number"=\' \',null,"Building Number")' }, { s: 'Building_Name__c', p: 'Building Name' }, { s: 'Sub_Building_Name__c', p: 'Sub Building Name' }, { s: 'PO_Box__c', p: 'PO Box', M2L: 'REPLACE("PO Box",\' \',\'\')' }, { s: 'Department_Name__c', p: 'Department Name' }, { s: 'Organisation_Name__c', p: 'Organisation Name' }, { s: 'Postcode_Type__c', p: 'Postcode Type' }, { s: 'SU_Organisation_Indicator__c', p: 'SU Organisation Indicator', M2L: 'IIF("SU Organisation Indicator"=\' \',\'\',"SU Organisation Indicator")' }, { s: 'Delivery_Point_Suffix__c', p: 'Delivery Point Suffix' }];

console.log('Opening Databases...');

const dbAUE = new Database(':memory:', {}); // verbose: console.log
const dbMaster = new Database(dbFile, { fileMustExist: !0, readonly: !0 }); // verbose: console.log,

dbAUE.exec(`CREATE TABLE paf_fromSF (
	"sfId" VARCHAR(18),
	"Postcode" VARCHAR(8),
	"Post Town" VARCHAR(30), 
	"Dependent Locality" VARCHAR(35),
	"Double Dependent Locality" VARCHAR(35),
	"Thoroughfare & Descriptor" VARCHAR(80),
	"Dependent Thoroughfare & Descriptor" VARCHAR(80),
	"Building Number" INT,
	"Building Name" VARCHAR(50),
	"Sub Building Name" VARCHAR(30),
	"PO Box" VARCHAR(6),
	"Department Name" VARCHAR(60),
	"Organisation Name" VARCHAR(60),
	"UDPRN" INT,
	"Postcode Type" VARCHAR(1),
	"SU Organisation Indicator" VARCHAR(1),
	"Delivery Point Suffix" VARCHAR(2)
);
CREATE UNIQUE INDEX "paf_fromSF_udprn" ON "paf_fromSF" (
"UDPRN"
);

CREATE TABLE paf_fromMaster (
	"Postcode" VARCHAR(8),
	"Post Town" VARCHAR(30), 
	"Dependent Locality" VARCHAR(35),
	"Double Dependent Locality" VARCHAR(35),
	"Thoroughfare & Descriptor" VARCHAR(80),
	"Dependent Thoroughfare & Descriptor" VARCHAR(80),
	"Building Number" INT,
	"Building Name" VARCHAR(50),
	"Sub Building Name" VARCHAR(30),
	"PO Box" VARCHAR(6),
	"Department Name" VARCHAR(60),
	"Organisation Name" VARCHAR(60),
	"UDPRN" INT,
	"Postcode Type" VARCHAR(1),
	"SU Organisation Indicator" VARCHAR(1),
	"Delivery Point Suffix" VARCHAR(2)
);
CREATE UNIQUE INDEX "paf_fromMaster_udprn" ON "paf_fromMaster" (
"UDPRN"
);`);

const db_sf_insert = dbAUE.prepare('INSERT INTO paf_fromSF ("sfId","' + translation.map(x => x.p).join('","') + '") VALUES (:Id,:' + translation.map(x => x.s).join(',:') + ');');
const db_master_insert = dbAUE.prepare('INSERT INTO paf_fromMaster ("' + translation.map(x => x.p).join('","') + '") VALUES (:' + translation.map(x => allReplace(x.p, { ' ': '_', '&': '_' })).join(',:') + ');');

(async () => {
	console.log('Getting relevant data from Master (Organisation Name not blank)...');
	let masterData = dbMaster.prepare('SELECT ' + translation.map(x => { return (x.M2L ? x.M2L : '"' + x.p + '"') + ' ' + allReplace(x.p, { ' ': '_', '&': '_' }) }).join(',') + ' FROM paf WHERE "Organisation Name" NOT NULL AND "Organisation Name" != \'\'').all();
	dbMaster.close();

	console.log('Loading to processing database...');
	for (z of masterData) {
		db_master_insert.run(z);
	}

	//console.log('Patching Building Number (space to empty string, PAF quirk)...')
	//dbAUE.prepare(`UPDATE paf_fromMaster SET "Building Number"='' WHERE "Building Number"=' '`);

	console.log('Logging into Salesforce (might take a few seconds)...')
	let userInfo = await conn.login('rachel.colligan@mccurrach.co.uk', passwordlol), sfQuery, sfData;
	console.log(userInfo);

	if (options['load-sf']) {
		console.log('Loading Salesforce data from file ' + options['load-sf'] + '...');
		//sfData = JSON.parse(fs.readFileSync(options['load-sf'], 'utf8'));
		try {
			sfData = await readLargeFile(options['load-sf']);
			console.log('File has been read successfully.');
		}
		catch (err) {
			console.error('Error reading file:', err);
			process.exit(3); // some error reading load-sf file
		}
	}
	else { // ?
		console.log('Starting download of data from Salesforce...');
		sfQuery = await conn.query('SELECT Id, ' + translation.map(x => x.s).join(',') + ' FROM PAF__c');
		sfData = sfQuery.records;
		console.log('\tTotal records: ', sfQuery.totalSize);
		while (!sfQuery.done) {
			console.log('\tDownloaded so far: ', sfData.length);
			sfQuery = await conn.queryMore(sfQuery.nextRecordsUrl);
			sfData = sfData.concat(sfQuery.records);
		}
	}
	console.log('\tDone ', sfData.length);

	if (options['save-sf']) {
		console.log('Saving to ' + options['save-sf']);
		const writeStream = fs.createWriteStream(options['save-sf']);
		//fs.writeFileSync(options['save-sf'], JSON.stringify(sfData, null, 2));
		writeStream.on('error', err => { console.error('Error writing file:', err); });
		writeStream.write('[\n');
		sfData.forEach((o, i) => { writeStream.write(JSON.stringify(o) + (i < sfData.length - 1 ? ',\n' : '')); if (i % 10000 == 0) console.log('Writing: ' + i + '/' + sfData.length); });
		writeStream.write('\n]');
		writeStream.end();
		//console.log('Done queuing ',new Date());
		await once(writeStream, 'finish');
		//console.log('Done writing ',new Date());
		console.log('Saved to ' + options['save-sf']);
	}

	console.log('Loading to processing database...');
	for (z of sfData) {
		db_sf_insert.run(z);
	}

	let pk = translation.filter(x => x.pk)[0];

	// wrap in a timer if we have show timers = true
	if (options['show-timers']) console.time(runDeltes);
	console.log('Find records to delete...');
	let sfDeletes = dbAUE.prepare(`SELECT sfId FROM paf_fromSF
	WHERE NOT EXISTS (SELECT 1 FROM paf_fromMaster WHERE paf_fromMaster."`+ pk.p + `" = paf_fromSF."` + pk.p + `")`).all();
	if (options['show-timers']) console.endtime(runDeltes);

	console.log('Find records to update...');
	let sfUpdates = dbAUE.prepare(`SELECT paf_fromSF.sfId Id,` + translation.map(x => { return 'paf_fromMaster."' + x.p + '" ' + x.s }).join(',') + ` FROM paf_fromMaster
	JOIN paf_fromSF ON paf_fromMaster."`+ pk.p + `" = paf_fromSF."` + pk.p + `"
	WHERE (`+ translation.filter(x => !x.pk).map(x => { return 'paf_fromMaster."' + x.p + '" <> paf_fromSF."' + x.p + '"' }).join(') OR (') + `);`).all();

	console.log('Find records to insert...');
	let sfInserts = dbAUE.prepare(`SELECT ` + translation.map(x => { return '"' + x.p + '" ' + x.s }).join(',') + ` FROM paf_fromMaster 
	WHERE NOT EXISTS (SELECT 1 FROM paf_fromSF WHERE paf_fromMaster."`+ pk.p + `" = paf_fromSF."` + pk.p + `")`).all();

	console.log('\tSF Deletes: ', sfDeletes, '\n\tSF Updates: ', sfUpdates, '\n\tSF Inserts: ', sfInserts);
	console.log('\t# SF Deletes: ', sfDeletes.length, '\n\t# SF Updates: ', sfUpdates.length, '\n\t# SF Inserts: ', sfInserts.length);

	if (!options['output-jsons']) {
		console.log('--output-jsons NOT specified - not creating jsons');
	}
	else {
		fs.writeFileSync('sfDeletes.json', JSON.stringify(sfDeletes, null, 2));
		fs.writeFileSync('sfUpdates.json', JSON.stringify(sfUpdates, null, 2));
		fs.writeFileSync('sfInserts.json', JSON.stringify(sfInserts, null, 2));
	}

	if (options['no-sf-changes']) {
		console.log('--no-sf-changes specified - not making any changes');
	}
	else {
		if (sfDeletes.length > 0) {
			console.log('Running Deletes...');
			let cnk_del = _(sfDeletes).chunk(200), ct_del = 0, t_del = cnk_del.length;
			console.log('\t' + t_del + ' chunk(s)');
			for (let z of cnk_del) {
				ct_del++;
				console.log('\t\tDelete chunk ' + ct_del + ' of ' + t_del);
				let run_sfDeletes = await conn.sobject('PAF__c').delete(z.map(obj => obj.sfId));
				console.log('\t', run_sfDeletes);
			}
			console.log('Deletes complete!');
		}
		else {
			console.log('No deletes!');
		}

		if (sfUpdates.length > 0) {
			console.log('Running Updates...');
			let cnk_upd = _(sfUpdates).chunk(200), ct_upd = 0, t_upd = cnk_upd.length;
			console.log('\t' + t_upd + ' chunk(s)');
			for (let z of cnk_upd) {
				ct_upd++;
				console.log('\t\tUpdate chunk ' + ct_upd + ' of ' + t_upd);
				let run_sfUpdates = await conn.sobject('PAF__c').update(z);
				console.log('\t', run_sfUpdates);
			}
			console.log('Updates complete!');
		}
		else {
			console.log('No updates!');
		}

		if (sfInserts.length > 0) {
			console.log('Running Inserts...');
			let cnk_ins = _(sfInserts).chunk(200), ct_ins = 0, t_ins = cnk_ins.length;
			console.log('\t' + t_ins + ' chunk(s)');
			for (let z of cnk_ins) {
				ct_ins++;
				console.log('\t\tInsert chunk ' + ct_ins + ' of ' + t_ins);
				let run_sfInserts = await conn.sobject('PAF__c').create(z);
				console.log('\t', run_sfInserts);
			}
			console.log('Inserts complete!');
		}
		else {
			console.log('No inserts!');
		}
	}
	console.log('Normal Ran');
})();