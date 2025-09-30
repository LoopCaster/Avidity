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
	sfQuery = await conn.query('SELECT Id, itg_site_id__c, symbol_group_name__c, site_name__c, address_1__c, address_2__c, address_3__c, city__c, county__c, post_code1__c, post_code2__c, region__c FROM Pinpoint__c WHERE Matchstrings_Dirty__c = true ORDER BY Id ASC LIMIT 10');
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

			// Call LibPostal service
			const response = await fetch(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					address: addressForLP
				})
			});

			if (!response.ok) {
				console.error(`LibPostal error for record ${record.Id}: ${response.status}`);
				continue;
			}

			const libpostalResult = await response.json();
			
			// Generate matchstrings based on LibPostal components
			const matchstrings = generatePinpointMatchstrings(record, libpostalResult);

			// Prepare update record
			const updateRecord = {
				Id: record.Id,
				LibPostal_Result__c: JSON.stringify(libpostalResult),
				Matchstrings_Dirty__c: false,
				...matchstrings
			};

			updateBatch.push(updateRecord);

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
	
	// Extract components from LibPostal result
	const components = libpostalResult || {};
	const houseNumber = components.house_number || '';
	const road = components.road || record.address_1__c || '';
	const city = components.city || record.city__c || '';
	const postcode = components.postcode || ((record.post_code1__c || '') + ' ' + (record.post_code2__c || '')).trim() || '';
	const suburb = components.suburb || '';
	const county = components.state || record.county__c || '';

	// Generate 18 different matchstring combinations
	// These patterns are based on your existing AFS/PAF logic
	
	// Matchstring 1: Basic road + postcode
	matchstrings.Matchstring_1__c = metaphone(road.replace(/[^A-Z0-9]/g, '')) + postcode.replace(/[^A-Z0-9]/g, '');
	
	// Matchstring 2: Road + city
	matchstrings.Matchstring_2__c = metaphone(road.replace(/[^A-Z0-9]/g, '')) + metaphone(city.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 3: House number + road
	matchstrings.Matchstring_3__c = houseNumber.replace(/[^0-9]/g, '') + metaphone(road.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 4: Site name + postcode
	matchstrings.Matchstring_4__c = metaphone((record.site_name__c || '').replace(/[^A-Z0-9]/g, '')) + postcode.replace(/[^A-Z0-9]/g, '');
	
	// Matchstring 5: Road + county
	matchstrings.Matchstring_5__c = metaphone(road.replace(/[^A-Z0-9]/g, '')) + metaphone(county.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 6: First part of postcode + road
	const postcodeFirst = postcode.split(' ')[0] || postcode.substring(0, 4);
	matchstrings.Matchstring_6__c = postcodeFirst.replace(/[^A-Z0-9]/g, '') + metaphone(road.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 7: Symbol group + city
	matchstrings.Matchstring_7__c = metaphone((record.symbol_group_name__c || '').replace(/[^A-Z0-9]/g, '')) + metaphone(city.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 8: House number + city + postcode first part
	matchstrings.Matchstring_8__c = houseNumber.replace(/[^0-9]/g, '') + metaphone(city.replace(/[^A-Z0-9]/g, '')) + postcodeFirst.replace(/[^A-Z0-9]/g, '');
	
	// Matchstring 9: Road metaphone only
	matchstrings.Matchstring_9__c = metaphone(road.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 10: City metaphone only
	matchstrings.Matchstring_10__c = metaphone(city.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 11: Postcode digits only
	matchstrings.Matchstring_11__c = postcode.replace(/[^0-9]/g, '');
	
	// Matchstring 12: Road + suburb
	matchstrings.Matchstring_12__c = metaphone(road.replace(/[^A-Z0-9]/g, '')) + metaphone(suburb.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 13: Site name metaphone only
	matchstrings.Matchstring_13__c = metaphone((record.site_name__c || '').replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 14: Combined address metaphone
	const fullAddress = `${road} ${city}`.replace(/[^A-Z0-9]/g, '');
	matchstrings.Matchstring_14__c = metaphone(fullAddress);
	
	// Matchstring 15: House number + postcode
	matchstrings.Matchstring_15__c = houseNumber.replace(/[^0-9]/g, '') + postcode.replace(/[^A-Z0-9]/g, '');
	
	// Matchstring 16: Symbol group metaphone only
	matchstrings.Matchstring_16__c = metaphone((record.symbol_group_name__c || '').replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 17: County metaphone only
	matchstrings.Matchstring_17__c = metaphone(county.replace(/[^A-Z0-9]/g, ''));
	
	// Matchstring 18: ITG Site ID (for exact matching)
	matchstrings.Matchstring_18__c = (record.itg_site_id__c || '').replace(/[^A-Z0-9]/g, '');

	return matchstrings;
}

async function updateSalesforceRecords(records) {
	try {
		console.log(`Updating ${records.length} records in Salesforce...`);
		const result = await conn.sobject('Pinpoint__c').update(records);
		
		let successCount = 0;
		let errorCount = 0;
		
		if (Array.isArray(result)) {
			result.forEach((res, index) => {
				if (res.success) {
					successCount++;
				} else {
					errorCount++;
					console.error(`Update error for record ${records[index].Id}:`, res.errors);
				}
			});
		} else if (result.success) {
			successCount = 1;
		} else {
			errorCount = 1;
			console.error('Update error:', result.errors);
		}
		
		console.log(`Update complete: ${successCount} success, ${errorCount} errors`);
		
	} catch (error) {
		console.error('Batch update error:', error);
	}
}
