import { networkInterfaces } from 'node:os';
import { execFile } from 'node:child_process';
import { createGameServer } from '../server/server.mjs';

const game=createGameServer();
const host=process.env.HOST||'0.0.0.0';
let port=Number(process.env.PORT||8080);
game.server.on('error',error=>{
  if(error.code==='EADDRINUSE'&&port&&!process.env.PORT){
    port=0;
    game.server.listen(port,host);
  }else{
    console.error(error.message);
    process.exitCode=1;
    game.stop();
  }
});
game.server.once('listening',()=>{
  const port=game.server.address().port;
  const local='http://localhost:'+port+'/';
  console.log('\n  TANK RUSH\n  Local   '+local);
  if(host==='0.0.0.0'){
    for(const address of Object.values(networkInterfaces()).flat()){
      if(address?.family==='IPv4'&&!address.internal)
        console.log('  LAN     http://'+address.address+':'+port+'/');
    }
  }
  console.log('\n  Keep this window open while playing. Press Ctrl+C to stop.\n');
  if(process.platform==='win32'&&!process.argv.includes('--no-open'))
    execFile('rundll32.exe',['url.dll,FileProtocolHandler',local],{windowsHide:true},
      error=>{if(error)console.log('Open '+local+' in your browser.')});
});
game.server.listen(port,host);
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>game.stop());
