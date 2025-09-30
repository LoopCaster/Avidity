console.log("Loading modules...");
var fs = require('fs'), jsforce = require('jsforce'), _ = require("underscore"), conn = new jsforce.Connection();
eval(fs.readFileSync('Metaphone3.js') + '');
var m3 = new Metaphone3();

var passwordlol = ''; // put your password in here then don't show it to anyone (we'll make it secure later)
{
	passwordlol = 'lol'
}

function textJoin(delimiter, ignoreEmpty, ...z) {
	if (ignoreEmpty) {
		z = z.filter(text => text !== null && text !== undefined && text !== '');
	}
	return z.join(delimiter);
}

function lpTextJoin(addr1, addr2, city, dist, postcode) {
	addr1 = addr1 || "";
	const sendLP =
		textJoin("\n", true,
			addr1.startsWith('zz') ? addr1.slice(2) : (addr1.startsWith('MR ') ? '' : addr1),
			(addr2 === 'NULL' || addr2 === city || addr2 === '0' || addr2 === 'Not Defined' || addr2 === undefined) ? '' : addr2,
			city,
			(dist === 'NULL' || dist === city || dist === '0' || dist === 'Not Defined') ? '' : dist);
	return sendLP + ", " + postcode;
}

function metaphone(input) {
	m3.SetWord(input);
	m3.Encode();
	return m3.GetMetaph();
	//altMetaph = m3.GetAlternateMetaph();
}

(async () => {
	console.log('Logging into Salesforce (might take a few seconds)...')
	await conn.login('rachel.colligan@mccurrach.co.uk', passwordlol);
	let sfQuery, sfData;

	console.log('Starting download of AFS data from Salesforce...');
	sfQuery = await conn.query('SELECT Id, BranchRef__c, StoreName__c, CUS_Addr1__c, CUS_Addr2__c, CUS_City__c,	AFS_District__c, AFS_Postcode__c,CUS_Country__c FROM AFS__c WHERE Matchstrings_Dirty__c=\'Y\'');
	sfData = sfQuery.records;
	console.log('\tTotal records: ', sfQuery.totalSize);
	while (!sfQuery.done) {
		console.log('\tDownloaded so far: ', sfData.length);
		sfQuery = await conn.queryMore(sfQuery.nextRecordsUrl);
		sfData = sfData.concat(sfQuery.records)
	};
	//console.log(sfData);

	const url = 'http://172.20.8.34:8080/parser';

	let options = {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json'
		},
		body: null //JSON.stringify(data)
	};

	console.log("Generating Matchstrings...");
	let i = 0, response, result;
	for (let a of sfData) {
		i++;
		if (i % 1000 == 0) console.log("Generating Matchstrings " + i + " of " + sfData.length);
		try {
			options.body = JSON.stringify({
				query: lpTextJoin(a['CUS_Addr1__c'], a['CUS_Addr2__c'], a['CUS_City__c'], a['AFS_District__c'], a['AFS_Postcode__c'])
			});
			response = await fetch(url, options);
			result = await response.json();
			//console.log('Success:', result);
			let output = result.reduce((acc, curr) => {
				acc[curr.label] = curr.value;
				return acc;
			}, {});
			//console.log('Success: ',output);

			a.LibPostal_Result__c = JSON.stringify(output);
			a.Matchstring_1__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_2__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_3__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_4__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_5__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_6__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_7__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_8__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_9__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_10__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_11__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_12__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_13__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_14__c = (output.house_number || "") + (metaphone(output.city || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_15__c = metaphone(a['StoreName__c'] || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_16__c = metaphone(a['StoreName__c'] || "") + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_17__c = metaphone(a['StoreName__c'] || "") + "|" + (a['AFS_Postcode__c'] || "");
			a.Matchstring_18__c = metaphone(a['StoreName__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || ""));
			a.Matchstrings_Dirty__c = '';
		}
		catch (e) {
			console.log('Error ', a.id, e)
		}
	}

	console.log("Running Updates...");
	let cnk_upd = _(sfData).chunk(200),
		ct_upd = 0,
		t_upd = cnk_upd.length;
	console.log("\t" + t_upd + " chunk(s)");
	for (let z of cnk_upd) {
		ct_upd++;
		console.log("\t\tUpdate chunk " + ct_upd + " of " + t_upd);
		let run_sfUpdates = await conn.sobject("AFS__c").update(z);
		console.log("\t", run_sfUpdates);
	}
	console.log("Updates complete!");

})();