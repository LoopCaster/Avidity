console.log("Loading modules...");
var fs = require("fs"), jsforce = require("jsforce"), _ = require("underscore"), conn = new jsforce.Connection();
eval(fs.readFileSync("Metaphone3.js") + ""); // Cannot read properties of undefined (reading 'toUpperCase') at Metaphone3.SetWord
var m3 = new Metaphone3();

var passwordlol = ""; // put your password in here then don't show it to anyone (we'll make it secure later)
{
	passwordlol = 'lol';
}

function textJoin(delimiter, ignoreEmpty, ...z) {
	if (ignoreEmpty) z = z.filter((text) => text !== null && text !== undefined && text !== "");
	return z.join(delimiter);
}

function lpTextJoinP(addr1, addr2, city, postcode) {
	// removed dist as there was one less param from PAF after combining building no, name & tf&d
	const sendLP = textJoin("\n", true, addr1, addr2, city);
	return sendLP + ", " + postcode;
}

function metaphone(input) {
	m3.SetWord(input);
	m3.Encode();
	return m3.GetMetaph();
	//altMetaph = m3.GetAlternateMetaph();
}

(async () => {
	console.log("Logging into Salesforce (might take a few seconds)...");
	await conn.login("rachel.colligan@mccurrach.co.uk", passwordlol);
	let sfQuery, sfData;

	console.log("Starting download of PAF data from Salesforce...");
	sfQuery = await conn.query(
		"SELECT Id, UDPRN__c, Building_Number__c, Building_Name__c, Thoroughfare_Descriptor__c, Dependent_Locality__c, Posttown__c, Postcode__c, Organisation_Name__c FROM PAF__c WHERE Matchstrings_Dirty__c='Y' ORDER BY Id ASC LIMIT 50000"
	);
	sfData = sfQuery.records;
	console.log("\tTotal records: ", sfQuery.totalSize);
	while (!sfQuery.done) {
		console.log("\tDownloaded so far: ", sfData.length);
		sfQuery = await conn.queryMore(sfQuery.nextRecordsUrl);
		sfData = sfData.concat(sfQuery.records);
	}
	//console.log(sfData);
	// Matchstring_1__c,Matchstring_2__c,Matchstring_3__c,Matchstring_4__c,Matchstring_5__c,Matchstring_6__c,Matchstring_7__c
	// WHERE Matchstrings_Dirty__c='Y'

	const url = "http://172.20.8.34:8080/parser";

	let options = {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: null, //JSON.stringify(data)
	};

	console.log("Generating Matchstrings...");
	let i = 0, response, result;
	//await sfData.forEach(async (a, i) => {
	for (let a of sfData) {
		i++;
		if (i % 1000 == 0) console.log("Generating Matchstrings " + i + " of " + sfData.length);
		try {
			options.body = JSON.stringify({
				query: lpTextJoinP(
					a["Building_Name__c"] + " " + a["Building_Number__c"] + " " + a["Thoroughfare_Descriptor__c"],
					a["Posttown__c"],
					a["Dependent_Locality__c"],
					a["Postcode__c"]
				)
			});
			response = await fetch(url, options);
			result = await response.json();
			//console.log('Success:', result);
			let output = result.reduce((acc, curr) => {
				acc[curr.label] = curr.value;
				return acc;
			}, {});
			//console.log("Success: ", output);

			a.LibPostal_Result__c = JSON.stringify(output);
			a.Matchstring_1__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_2__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_3__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_4__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_5__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_6__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_7__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (a['Postcode__c'] || "");
			a.Matchstring_8__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_9__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_10__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.suburb || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_11__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_12__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.house || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_13__c = (output.house_number || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (metaphone(output.suburb || ""));
			a.Matchstring_14__c = (output.house_number || "") + (metaphone(output.city || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_15__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_16__c = metaphone(a['Organisation_Name__c'] || "") + (metaphone(output.road || "")) + "|" + (metaphone(output.city || "")) + "|" + (a['Postcode__c'] || "");
			a.Matchstring_17__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (a['Postcode__c'] || "");
			a.Matchstring_18__c = metaphone(a['Organisation_Name__c'] || "") + "|" + (output.house_number || "") + "|" + (metaphone(output.road || ""));
			a.Matchstrings_Dirty__c = '';
		}
		catch (e) {
			console.log('Error ', a.Id, e);
		}
	}

	//if(sfUpdates.length>0){
	//console.log(sfData);
	console.log("Running Updates...");
	let cnk_upd = _(sfData).chunk(200), ct_upd = 0, t_upd = cnk_upd.length;
	console.log("\t" + t_upd + " chunk(s)");
	for (let z of cnk_upd) {
		ct_upd++;
		console.log("\t\tUpdate chunk " + ct_upd + " of " + t_upd);
		let run_sfUpdates = await conn.sobject("PAF__c").update(z);
		console.log("\t", run_sfUpdates);
	}
	console.log("Updates complete!");
	//}
	//else {
	//	console.log('No updates!');
	//}

	//metaphone(result);
})();
