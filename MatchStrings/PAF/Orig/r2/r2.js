const csv = require('csv-parser'), fs = require('fs'), Database = require('better-sqlite3');
const dbFile = 'paf.sqlite';
const changesFile = 'Y24M11D01 CSV PAF Changes Single.csv';

/*async function keypress(){
  process.stdin.setRawMode(true);
  return new Promise(resolve => process.stdin.once('data', () => {
    process.stdin.setRawMode(false);
    resolve();
  }))
}*/

function arrayPerHeaders(obj,headers){
	//for(let z of newData){
		console.log('in: ',obj,headers);
	 
		let nArr = [];
		for(let y of headers){
			nArr.push( obj[y] );
		}
		console.log('out: ',nArr);
		return nArr;
	//}
}

async function readCsv(file, options={}){
	return new Promise((resolve, reject) => {
		let results = [];
		fs.createReadStream(file)
			.pipe(csv(options))
			.on('data', (data) => results.push(data))
			.on('end', () => {
				//console.log(results);
				resolve(results);
			});
			//event.status ? resolve(result) : reject(event.message);
		;
	});
}

const pafHeaders = ["Date", "Time", "Amendment Type", "Reason for Amendment", "Postcode", "Post Town", "Dependent Locality", "Double Dependent Locality", "Thoroughfare & Descriptor", "Dependent Thoroughfare & Descriptor", "Building Number", "Building Name", "Sub Building Name", "PO Box", "Department Name", "Organisation Name", "UDPRN", "Postcode Type", "SU Organisation Indicator", "Delivery Point Suffix"];
const pafHeadersAdjustments = ["Date", "Time", "Amendment Type", "Reason for Amendment"]; // these headers from the Changes file will not appear on actual paf data

(async()=>{
	console.time('readCsv');
	let changesData = await readCsv(changesFile, {headers: pafHeaders});
	//console.log(changesData);
	console.log(changesData.length);
	console.timeEnd('readCsv');
	
	const db = new Database(dbFile, { verbose: console.log, fileMustExist: !0 });
	db.pragma('journal_mode = WAL');
	db.pragma('auto_vacuum = NONE');

	const db_change = db.prepare('UPDATE paf SET "'+pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x)).filter(x=>x!="UDPRN").join('"=?,"')+'"=? WHERE "UDPRN" = ?');
	const db_insert = db.prepare('INSERT INTO paf ("'+pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x)).join('","')+'") VALUES ('+'?,'.repeat(pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x)).length-1)+'?)');
	const db_delete = db.prepare('DELETE FROM paf WHERE "UDPRN" = ?');
	const db_vacuum = db.prepare('VACUUM');


	var changes=[], inserts=[], deletes=[];

	console.time('change data');
	for (let z of changesData){
		console.log(z['Amendment Type'], z.UDPRN);
		switch(z['Amendment Type']) {
			case 'I':
				//console.log(arrayPerHeaders(z,pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x))));
				console.log('...Inserting');
				inserts.push(arrayPerHeaders(z,pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x))));
				break;
			case 'B':
				console.log('...Ignoring');
				break;
			case 'C':
				//console.log(arrayPerHeaders(z,pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x)).filter(x=>x!="UDPRN")),z.UDPRN);
				console.log('...Changing');
				changes.push([...arrayPerHeaders(z,pafHeaders.filter(x=>!pafHeadersAdjustments.includes(x)).filter(x=>x!="UDPRN")),z.UDPRN]);
				break;
			case 'D': 
				//console.log(z.UDPRN);
				console.log('...Deleting');
				deletes.push([z.UDPRN]);
				break;
		}
	}
	console.timeEnd('change data');



	console.time('commit deletes');
	db.transaction(z=>{
		for(const r of z) db_delete.run(...r);
	})(deletes);
	console.timeEnd('commit deletes');

	console.time('commit changes');
	db.transaction(z=>{
		for(const r of z) db_change.run(...r);
	})(changes);
	console.timeEnd('commit changes');

	console.time('commit inserts');
	db.transaction(z=>{
		for(const r of z) db_insert.run(...r);
	})(inserts);
	console.timeEnd('commit inserts');


	console.time('close');
	await db.close();
	console.log('Db size before vacuum: ', fs.statSync(dbFile).size);
	console.timeEnd('close');
	console.time('vacuum');
	const db2 = new Database(dbFile, { verbose: console.log, fileMustExist: !0 });
	db2.exec('vacuum');
	await db2.close();
	console.log('Db size after vacuum: ', fs.statSync(dbFile).size);
	console.timeEnd('vacuum');
	
})();


