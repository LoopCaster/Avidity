// Y24M11D01_test1.zip

const unzipper = require('unzipper');


(async()=>{
	const directory = await unzipper.Open.file('Y24M11D01_test1.zip');
	//console.log('directory', directory);
	// for (let z of directory.files){
	// 	console.log(z.path, z.type);
	// }
	const scFile = directory.files.filter(x=>x.path=='CSV PAF Changes Single.csv' && x.type=='File');
	console.log(scFile);
	/*return new Promise( (resolve, reject) => {
		directory.files[0]
		.stream()
		.pipe(fs.createWriteStream('firstFile'))
		.on('error',reject)
		.on('finish',resolve)
	});*/
})();


