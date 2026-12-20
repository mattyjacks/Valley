const http=require('http'); const fs=require('fs'); const os=require('os'); const path=require('path');
const auth=require('../electron-app/auth');
(async()=>{
  const srv=http.createServer((req,res)=>{
    if(req.headers.authorization==='Bearer givegigs-goodkey'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({agent:{name:'TestAgent',scopes:['read']}}));}
    else{res.writeHead(401);res.end('{}');}
  });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+srv.address().port;
  const bad=await auth.validateGiveGigsKey('givegigs-wrong',{baseUrl:base});
  const good=await auth.validateGiveGigsKey('givegigs-goodkey',{baseUrl:base});
  const fmt=await auth.validateGiveGigsKey('nope',{baseUrl:base});
  console.log('bad',bad.ok,bad.status); console.log('good',good.ok,good.identity.name); console.log('fmt',fmt.ok);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'valley-auth-'));
  const fake={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from('enc:'+s.split('').reverse().join('')),decryptString:b=>b.toString().slice(4).split('').reverse().join('')};
  const meta=auth.saveCredential(dir,'givegigs-goodkey',fake,good.identity);
  const raw=fs.readFileSync(path.join(dir,'givegigs-credential.bin'),'utf8');
  console.log('storage',meta.storage,'raw-contains-key',raw.includes('givegigs-goodkey'));
  console.log('roundtrip',auth.loadCredential(dir,fake)==='givegigs-goodkey');
  console.log('status',JSON.stringify(auth.credentialStatus(dir,fake)));
  srv.close();
  if(bad.ok||!good.ok||fmt.ok||raw.includes('givegigs-goodkey'))process.exit(1);
  console.log('AUTH TESTS PASS');
})();
