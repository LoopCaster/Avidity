console.log("Loading modules...");
var fs = require('fs'), jsforce = require('jsforce'), _ = require("underscore"), conn = new jsforce.Connection();
eval(fs.readFileSync('../Metaphone3.js') + '');
var m3 = new Metaphone3();

var passwordlol = ''; // put your password in here then don't show it to anyone (we'll make it secure later)
{
	passwordlol = 'Muvvv5789!2rO2wZ62NfI4MhQbeB9MpZzg1f'
}

function textJoin(delimiter, ignoreEmpty, ...z) {
	if (ignoreEmpty) {
		z = z.filter(text => text !== null && text !== undefined && text !== '');
	}
	return z.join(delimiter);
}

function lpTextJoinPinpoint(addr1, addr2, addr3, city, county, postcode) {
	addr1 = addr1 || "";
	addr2 = addr2 || "";
	addr3 = addr3 || "";
	city = city || "";
	county = county || "";
	
	const sendLP = textJoin("\n", true,
		addr1.startsWith('zz') ? addr1.slice(2) : addr1,
		(addr2 === 'NULL' || addr2 === city || addr2 === '0' || addr2 === 'Not Defined' || addr2 === undefined) ? '' : addr2,
		(addr3 === 'NULL' || addr3 === city || addr3 === '0' || addr3 === 'Not Defined' || addr3 === undefined) ? '' : addr3,
		city,
		(county === 'NULL' || county === city || county === '0' || county === 'Not Defined') ? '' : county);
	return sendLP + ", " + postcode;
}

function metaphone(input) {
	m3.SetWord(input);
	m3.Encode();
	return m3.GetMetaph();
}

(async () => {
	console.log('Logging into Salesforce (might take a few seconds)...')
	await conn.login('tony.reeder@weareavidity.com', passwordlol);
	let sfQuery, sfData;

	console.log('Starting download of Pinpoint data from Salesforce...');
	sfQuery = await conn.query('SELECT Id, itg_site_id__c, symbol_group_name__c, site_name__c, address_1__c, address_2__c, address_3__c, city__c, county__c, post_code1__c, post_code2__c, region__c FROM Pinpoint__c WHERE Matchstrings_Dirty__c = true AND address_1__c != null AND address_1__c != \'\' ORDER BY Id ASC LIMIT 10000');
	sfData = sfQuery.records;
	console.log('\tTotal records: ', sfQuery.totalSize);
	while (!sfQuery.done) {
		console.log('\tDownloaded so far: ', sfData.length);
		sfQuery = await conn.queryMore(sfQuery.nextRecordsUrl);
		sfData = sfData.concat(sfQuery.records)
	};

	// LibPostal service URL - update this to your actual service endpoint
	const url = "http://172.20.8.34:8080/parser";

	console.log('Starting LibPostal processing...');
	let processedCount = 0;
	let batchSize = 100;
	let updateBatch = [];

	for (let record of sfData) {
		try {
			// Build address string for LibPostal
			// Combine post_code1 and post_code2 into full postcode
			const fullPostcode = (record.post_code1__c || '') + ' ' + (record.post_code2__c || '');
			
			const addressForLP = lpTextJoinPinpoint(
				record.address_1__c,
				record.address_2__c, 
				record.address_3__c,
				record.city__c,
				record.county__c,
				fullPostcode.trim()
			);

			console.log(`Processing ${processedCount + 1}/${sfData.length}: ${record.itg_site_id__c} - ${addressForLP.substring(0, 50)}...`);
			console.log(`Full address sent to LibPostal: "${addressForLP}"`);

			// Call LibPostal service
			const response = await fetch(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					query: addressForLP
				})
			});

			if (!response.ok) {
				console.error(`LibPostal error for record ${record.Id}: ${response.status}`);
				continue;
			}

			const libpostalResult = await response.json();
			console.log(`LibPostal result:`, JSON.stringify(libpostalResult, null, 2));
			
			// Generate matchstrings based on LibPostal components
			const matchstrings = generatePinpointMatchstrings(record, libpostalResult);
			console.log(`Generated Matchstring_1__c: "${matchstrings.Matchstring_1__c}"`);

			// Update the record directly like AFS/PAF scripts
			record.Matchstrings_Dirty__c = '';
			Object.assign(record, matchstrings);

			updateBatch.push(record);

			// Update in batches
			if (updateBatch.length >= batchSize) {
				await updateSalesforceRecords(updateBatch);
				updateBatch = [];
			}

			processedCount++;

		} catch (error) {
			console.error(`Error processing record ${record.Id}:`, error);
		}
	}

	// Update remaining records
	if (updateBatch.length > 0) {
		await updateSalesforceRecords(updateBatch);
	}

	console.log(`Completed processing ${processedCount} Pinpoint records`);
})();

function generatePinpointMatchstrings(record, libpostalResult) {
	const matchstrings = {};
	
	// Extract components from LibPostal result - convert to object format like AFS/PAF
	let output = {};
	if (Array.isArray(libpostalResult)) {
		output = libpostalResult.reduce((acc, curr) => {
			acc[curr.label] = curr.value;
			return acc;
		}, {});
	} else {
		output = libpostalResult || {};
	}
	
	// Use similar pattern to AFS/PAF with pipe delimiters
	// Adapting the field mappings for Pinpoint data structure
	
	// Matchstring 1: Site name + house number + road + city + house + suburb + postcode (like AFS/PAF pattern 1)
	matchstrings.Matchstring_1__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 2: Site name + house number + road + city + suburb + postcode (like AFS/PAF pattern 2)
	matchstrings.Matchstring_2__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 3: Site name + house number + road + suburb + postcode (like AFS/PAF pattern 3)
	matchstrings.Matchstring_3__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 4: Site name + house number + road + postcode (like AFS/PAF pattern 4)
	matchstrings.Matchstring_4__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 5: Site name + house number + road + city + house + suburb (like AFS/PAF pattern 5)
	matchstrings.Matchstring_5__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || ""));
	
	// Matchstring 6: Site name + house number + road + city + suburb (like AFS/PAF pattern 6)
	matchstrings.Matchstring_6__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || ""));
	
	// Matchstring 7: Site name + house number + postcode (like AFS/PAF pattern 7)
	matchstrings.Matchstring_7__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 8: House number + road + city + house + suburb + postcode (like AFS/PAF pattern 8)
	matchstrings.Matchstring_8__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 9: House number + road + city + suburb + postcode (like AFS/PAF pattern 9)
	matchstrings.Matchstring_9__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 10: House number + road + suburb + postcode (like AFS/PAF pattern 10)
	matchstrings.Matchstring_10__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 11: House number + road + postcode (like AFS/PAF pattern 11)
	matchstrings.Matchstring_11__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 12: House number + road + city + house + suburb (like AFS/PAF pattern 12)
	matchstrings.Matchstring_12__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || ""));
	
	// Matchstring 13: House number + road + city + suburb (like AFS/PAF pattern 13)
	matchstrings.Matchstring_13__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || ""));
	
	// Matchstring 14: House number + city + postcode (like AFS/PAF pattern 14) - FIXED: Added missing pipe
	matchstrings.Matchstring_14__c = (output.house_number || "") + "|" + (metaphone(output.city || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 15: Site name + road + city + postcode (like AFS/PAF pattern 15)
	matchstrings.Matchstring_15__c = metaphone(record.site_name__c || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 16: Site name + road + city + postcode (like AFS/PAF pattern 16) - FIXED: Added missing pipe
	matchstrings.Matchstring_16__c = metaphone(record.site_name__c || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 17: Site name + postcode (like AFS/PAF pattern 17)
	matchstrings.Matchstring_17__c = metaphone(record.site_name__c || "") + "|" + (output.postcode || "").toUpperCase();
	
	// Matchstring 18: Site name + house number + road (like AFS/PAF pattern 18)
	matchstrings.Matchstring_18__c = metaphone(record.site_name__c || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || ""));

	return matchstrings;
}

async function updateSalesforceRecords(records) {
	try {
		console.log(`Updating ${records.length} records in Salesforce...`);
		// Use chunking like AFS/PAF scripts
		let cnk_upd = _(records).chunk(200);
		let ct_upd = 0;
		let t_upd = cnk_upd.length;
		console.log(`\t${t_upd} chunk(s)`);
		
		for (let z of cnk_upd) {
			ct_upd++;
			console.log(`\t\tUpdate chunk ${ct_upd} of ${t_upd}`);
			let run_sfUpdates = await conn.sobject("Pinpoint__c").update(z);
			console.log("\t", run_sfUpdates);
			
			// Log detailed errors like the original script did
			if (Array.isArray(run_sfUpdates)) {
				run_sfUpdates.forEach((res, index) => {
					if (!res.success) {
						console.error(`Update error for record ${z[index].Id}:`, res.errors);
					}
				});
			}
		}
		console.log("Updates complete!");
		
	} catch (error) {
		console.error('Batch update error:', error);
	}
}
