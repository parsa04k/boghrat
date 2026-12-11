import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';
const dir=process.env.DATA_DIR||'data';fs.mkdirSync(dir+'/backups',{recursive:true});
const out=`${dir}/backups/beer-${Date.now()}.db`;
new DatabaseSync(dir+'/beer.db').exec(`VACUUM INTO '${out.replaceAll("'","''")}'`);console.log(out);
