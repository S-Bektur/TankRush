process.env.TANKRUSH_ATLAS='1';
const {createGameServer}=await import('../server/server.mjs');
const game=createGameServer();
const port=Number(process.env.PORT||8080);
game.server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Tank Rush Atlas: http://localhost:'+game.server.address().port));
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>game.stop());
